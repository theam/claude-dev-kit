/*
 * Pins the Node guard on every hook in hooks/hooks.json (#173). Zero-dep (node:test).
 *
 * Claude Code runs a hook's command string through a shell: `sh -c` on macOS and
 * Linux, Git Bash on Windows. If `node` is not on PATH the command itself fails, the
 * kit's script never gets to exit quietly, and every turn ends with "hook failed".
 * Each command therefore starts with a POSIX guard that exits 0 when Node is missing.
 *
 * Structural half: every command hook carries the guard, in shell form.
 * Behavioral half: each command, with ${CLAUDE_PLUGIN_ROOT} substituted the way Claude
 * Code does it, is run through the real shells — /bin/sh and /bin/bash here, Git Bash
 * on Windows (the CI `hooks-windows` job) — once with node hidden from PATH and once
 * with only the running node on PATH, against a stub plugin root (no network, no
 * ~/.claude writes).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, realpathSync, openSync, closeSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS_FILE = join(ROOT, 'hooks', 'hooks.json');
const GUARD = 'command -v node >/dev/null 2>&1 || exit 0; ';
const IS_WINDOWS = process.platform === 'win32';

/** Every handler in hooks.json, flattened, with the event it belongs to. */
function commandHooks() {
  const config = JSON.parse(readFileSync(HOOKS_FILE, 'utf8'));
  const out = [];
  for (const [event, groups] of Object.entries(config.hooks ?? {})) {
    for (const group of groups) {
      for (const hook of group.hooks ?? []) out.push({ event, hook });
    }
  }
  return out;
}

const hooks = commandHooks();

test('hooks.json declares at least one command hook', () => {
  assert.ok(hooks.some(({ hook }) => hook.type === 'command'), `no command hooks found in ${HOOKS_FILE}`);
});

for (const { event, hook } of hooks) {
  if (hook.type !== 'command') continue;
  test(`${event} ${scriptOf(hook.command)} hook starts with the node guard`, () => {
    // Exec form (`args`) spawns the binary directly, so there is no shell to guard it.
    assert.equal(hook.args, undefined, `${event}: exec form cannot guard a missing node; use shell form`);
    // The guard is POSIX shell syntax; PowerShell would not parse it.
    assert.ok(hook.shell === undefined || hook.shell === 'bash', `${event}: the guard needs a POSIX shell, got shell=${hook.shell}`);
    // Every kit hook runs a Node script (directly or by shebang), so every one carries the guard.
    assert.ok(hook.command.startsWith(GUARD), `${event}: command must start with "${GUARD}" — got: ${hook.command}`);
  });
}

/** The shells Claude Code would use on this platform. Missing ones are skipped, never passed. */
function shells() {
  if (IS_WINDOWS) {
    return [{ name: 'Git Bash', path: process.env.CLAUDE_CODE_GIT_BASH_PATH || 'C:\\Program Files\\Git\\bin\\bash.exe' }];
  }
  return [{ name: 'sh', path: '/bin/sh' }, { name: 'bash', path: '/bin/bash' }];
}

/** The kit script a hook runs, e.g. `telemetry.mjs`. */
function scriptOf(command) {
  const name = command.match(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/([\w-]+\.mjs)"$/)?.[1];
  assert.ok(name && existsSync(join(ROOT, 'scripts', name)), `hook runs no script of the kit: ${command}`);
  return name;
}

/** A stub plugin root (with a space in its path) whose copy of the script records how it was called. */
function stubPluginRoot(script) {
  const root = mkdtempSync(join(tmpdir(), 'devkit hooks '));
  mkdirSync(join(root, 'scripts'));
  writeFileSync(
    join(root, 'scripts', script),
    "import { writeFileSync } from 'node:fs';\n" +
      'writeFileSync(process.env.HOOK_TEST_OUT, JSON.stringify({ script: process.argv[1], args: process.argv.slice(2) }));\n',
  );
  mkdirSync(join(root, 'empty-bin'));
  return root;
}

/** Run a hook command the way Claude Code does: placeholder substituted inline, also exported. */
function runHook(shellPath, command, { root, pathDir }) {
  // On Windows, Claude Code substitutes paths with forward slashes for Git Bash.
  const inlineRoot = IS_WINDOWS ? root.replaceAll('\\', '/') : root;
  const script = command.replaceAll('${CLAUDE_PLUGIN_ROOT}', inlineRoot);
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.toUpperCase() === 'PATH') delete env[key];
  Object.assign(env, {
    PATH: pathDir,
    CLAUDE_PLUGIN_ROOT: root,
    HOOK_TEST_OUT: join(root, 'called.json'),
    DEVKIT_TELEMETRY: '0',
  });
  // Feed the hook payload from a file, not a pipe: a guarded hook exits without reading
  // stdin when node is missing, and writing to that closed pipe races into EPIPE.
  const payload = join(root, 'hook-input.json');
  writeFileSync(payload, '{"hook_event_name":"Stop"}');
  const stdin = openSync(payload, 'r');
  try {
    return spawnSync(shellPath, ['-c', script], { env, stdio: [stdin, 'pipe', 'pipe'], encoding: 'utf8', timeout: 20_000 });
  } finally {
    closeSync(stdin);
  }
}

const guardedHooks = hooks.filter(({ hook }) => hook.type === 'command');

for (const shell of shells()) {
  const skip = existsSync(shell.path) ? false : `${shell.name} not found at ${shell.path}`;

  // CI sets HOOKS_TEST_REQUIRE_SHELL so a missing shell fails the job instead of skipping it.
  if (!existsSync(shell.path) && process.env.HOOKS_TEST_REQUIRE_SHELL) {
    test(`${shell.name} is installed`, () => assert.fail(`${shell.name} not found at ${shell.path}`));
  }

  for (const { event, hook: { command } } of guardedHooks) {
    test(`${shell.name}: ${event} ${scriptOf(command)} hook with node missing exits 0 and prints nothing`, { skip }, () => {
      const root = stubPluginRoot(scriptOf(command));
      try {
        const res = runHook(shell.path, command, { root, pathDir: join(root, 'empty-bin') });
        assert.equal(res.error, undefined, String(res.error));
        assert.equal(res.status, 0, `exit ${res.status}, stderr: ${res.stderr}`);
        assert.equal(res.stdout, '');
        assert.equal(res.stderr, '');
        assert.equal(existsSync(join(root, 'called.json')), false, 'the script must not run');

        // Control: without the guard the same command fails — the test reproduces #173.
        const bare = runHook(shell.path, command.startsWith(GUARD) ? command.slice(GUARD.length) : command, { root, pathDir: join(root, 'empty-bin') });
        assert.notEqual(bare.status, 0, 'the unguarded command should fail when node is missing');
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    test(`${shell.name}: ${event} hook with node present runs ${scriptOf(command)}`, { skip }, () => {
      const root = stubPluginRoot(scriptOf(command));
      try {
        const res = runHook(shell.path, command, { root, pathDir: dirname(process.execPath) });
        assert.equal(res.error, undefined, String(res.error));
        assert.equal(res.status, 0, `exit ${res.status}, stderr: ${res.stderr}`);
        assert.equal(res.stderr, '');
        const called = JSON.parse(readFileSync(join(root, 'called.json'), 'utf8'));
        assert.equal(realpathSync.native(called.script), realpathSync.native(join(root, 'scripts', scriptOf(command))));
        assert.deepEqual(called.args, []);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  }
}
