/*
 * Pins the old-name hint (#112): who sees it, which of the three messages, and that it
 * stays silent and writes nothing everywhere else. Runs the real script against a
 * throwaway config folder.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasOldClaudeInstall, hasOldCodexMarketplace, repoNamesOldMarketplace } from '../packages/create-dev-kit/old-name-install.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'migration-hint.mjs');
const OLD = 'fullstack-dev-kit@claude-dev-kit';
const NEW = 'fullstack-dev-kit@tam-dev-kit';
const SWITCH = 'claude plugin marketplace add theam/tam-dev-kit && claude plugin install fullstack-dev-kit@tam-dev-kit && claude plugin marketplace remove claude-dev-kit';
const REMOVE = 'claude plugin marketplace remove claude-dev-kit';

/** A config folder with the given install list, and a project with the given settings. */
function sandbox(t, { installs, settings, userSettings } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'devkit hint '));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const config = join(base, 'config');
  const project = join(base, 'project');
  mkdirSync(join(config, 'plugins'), { recursive: true });
  mkdirSync(join(project, '.claude'), { recursive: true });
  const write = (path, value) => writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value));
  if (installs !== undefined) write(join(config, 'plugins', 'installed_plugins.json'), installs);
  if (settings !== undefined) write(join(project, '.claude', 'settings.json'), settings);
  if (userSettings !== undefined) write(join(config, 'settings.json'), userSettings);
  return { base, config, project };
}

function run({ config, project }, { marketplace = 'claude-dev-kit', root, env = {}, input } = {}) {
  const res = spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    input: input ?? JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: project }),
    env: {
      ...process.env,
      CLAUDECODE: '1',
      CLAUDE_PROJECT_DIR: project,
      CLAUDE_PLUGIN_ROOT: root ?? join(config, 'plugins', 'cache', marketplace, 'fullstack-dev-kit', '1.0.0'),
      ...env,
    },
  });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stderr, '');
  return res.stdout;
}

const message = (out) => {
  const json = JSON.parse(out);
  assert.deepEqual(Object.keys(json), ['systemMessage'], 'only systemMessage reaches the user, and nothing goes to the model');
  return json.systemMessage;
};
const plugins = (map) => ({ version: 2, plugins: map });
const user = [{ scope: 'user' }];
const on = (...ids) => ({ enabledPlugins: Object.fromEntries(ids.map((id) => [id, true])) });
const both = { installs: plugins({ [OLD]: user, [NEW]: user }), userSettings: on(OLD, NEW) };

test('an old-name install gets the switch command, old copy removed last', (t) => {
  const text = message(run(sandbox(t, { installs: plugins({ [OLD]: user }) })));
  assert.ok(text.includes(SWITCH), text);
  assert.match(text, /keeps working and updating/);
});

test('it still shows when the install list is missing or corrupt', (t) => {
  assert.ok(message(run(sandbox(t))).includes(SWITCH));
  assert.ok(message(run(sandbox(t, { installs: '{oops' }))).includes(SWITCH));
});

// Claude Code runs the hooks of only one of the two copies, and which one varies.
for (const marketplace of ['claude-dev-kit', 'tam-dev-kit']) {
  test(`both names installed, hook run from ${marketplace}: only the remove command`, (t) => {
    const text = message(run(sandbox(t, both), { marketplace }));
    assert.ok(text.includes(REMOVE));
    assert.doesNotMatch(text, /marketplace add|plugin install /);
    assert.doesNotMatch(text, /settings\.json/);
  });
}

test('a copy that is installed but switched off is not a duplicate', (t) => {
  const { installs } = both;
  assert.ok(message(run(sandbox(t, { installs, userSettings: on(OLD) }))).includes(SWITCH));
  // The old project install stays listed after the repo's settings move to the new name.
  assert.equal(run(sandbox(t, { installs, userSettings: on(NEW) }), { marketplace: 'tam-dev-kit' }), '');
  // The narrowest settings file wins.
  assert.equal(run(sandbox(t, { ...both, settings: { enabledPlugins: { [OLD]: false } } }), { marketplace: 'tam-dev-kit' }), '');
});

test('a new install that belongs to one project is a duplicate only there', (t) => {
  const box = sandbox(t, { userSettings: on(OLD, NEW) });
  const list = (projectPath) => writeFileSync(join(box.config, 'plugins', 'installed_plugins.json'),
    JSON.stringify(plugins({ [OLD]: user, [NEW]: [{ scope: 'project', projectPath }] })));
  list(join(box.base, 'elsewhere'));
  assert.ok(message(run(box)).includes(SWITCH));
  list(box.project);
  assert.match(message(run(box)), /installed twice/);
  if (process.platform !== 'win32') {
    symlinkSync(box.project, join(box.base, 'link'));
    list(join(box.base, 'link'));
    assert.match(message(run(box)), /installed twice/, 'same project through a symlink');
  }
});

const declarations = {
  enabledPlugins: { enabledPlugins: { [OLD]: true } },
  extraKnownMarketplaces: { extraKnownMarketplaces: { 'claude-dev-kit': { source: {} } } },
};
for (const [key, settings] of Object.entries(declarations)) {
  test(`old name in the repo's ${key}: edit the file, no command that would strip it`, (t) => {
    const text = message(run(sandbox(t, { installs: plugins({ [OLD]: user }), settings })));
    assert.match(text, /\.claude\/settings\.json still uses the old name/);
    assert.doesNotMatch(text, /claude plugin/);
  });
}

test('both installed and the repo names the old one: remove, after editing the file', (t) => {
  const text = message(run(sandbox(t, { ...both, settings: declarations.enabledPlugins })));
  assert.ok(text.includes(REMOVE));
  assert.match(text, /First rename claude-dev-kit in this repo's \.claude\/settings\.json/);
});

test("a session in the home folder doesn't take the user's own settings for a repo's", (t) => {
  const box = sandbox(t, { settings: declarations.enabledPlugins });
  const own = { config: join(box.project, '.claude'), project: box.project };
  mkdirSync(join(own.config, 'plugins'));
  assert.ok(message(run(own)).includes(SWITCH));
});

test('Windows-style plugin paths are recognized', (t) => {
  const root = 'C:\\Users\\dev\\.claude\\plugins\\cache\\claude-dev-kit\\fullstack-dev-kit\\1.0.0';
  assert.ok(message(run(sandbox(t), { root })).includes(SWITCH));
});

test('silent for new installs, other plugins, checkouts, other clients, events and bad input', (t) => {
  assert.equal(run(sandbox(t, { installs: plugins({ [NEW]: user }), userSettings: on(NEW) }), { marketplace: 'tam-dev-kit' }), '');
  const box = sandbox(t, { ...both, settings: declarations.enabledPlugins });
  assert.equal(run(box, { root: join(box.config, 'plugins', 'cache', 'claude-dev-kit', 'other-plugin', '1.0.0') }), '');
  assert.equal(run(box, { root: join(box.base, 'src', 'claude-dev-kit') }), '');
  assert.equal(run(box, { env: { CLAUDE_PLUGIN_ROOT: '' } }), '');
  assert.equal(run(box, { env: { CLAUDECODE: '' } }), '');
  assert.equal(run(box, { input: '{"hook_event_name":"sessionStart"}' }), '');
  assert.equal(run(box, { input: '' }), '');
});

test('it writes nothing', (t) => {
  const box = sandbox(t, { installs: plugins({ [OLD]: user }) });
  const before = readdirSync(box.base, { recursive: true }).sort();
  run(box);
  assert.deepEqual(readdirSync(box.base, { recursive: true }).sort(), before);
});

test('wizard: finds an old Claude Code install that loads in this folder', (t) => {
  const box = sandbox(t);
  assert.equal(hasOldClaudeInstall(box.project, box.config), false, 'no install list');
  const list = (map) => writeFileSync(join(box.config, 'plugins', 'installed_plugins.json'), JSON.stringify(plugins(map)));
  list({ [NEW]: user });
  assert.equal(hasOldClaudeInstall(box.project, box.config), false);
  list({ [OLD]: user });
  assert.equal(hasOldClaudeInstall(box.project, box.config), true);
  list({ [OLD]: [{ scope: 'project', projectPath: join(box.base, 'elsewhere') }] });
  assert.equal(hasOldClaudeInstall(box.project, box.config), false);
  list({ [OLD]: [{ scope: 'project', projectPath: box.project }] });
  assert.equal(hasOldClaudeInstall(box.project, box.config), true);
});

test("wizard: sees the old name in the repo's shared settings", (t) => {
  assert.equal(repoNamesOldMarketplace(sandbox(t).project), false, 'no settings file');
  assert.equal(repoNamesOldMarketplace(sandbox(t, { settings: on(NEW) }).project), false);
  for (const settings of Object.values(declarations)) assert.equal(repoNamesOldMarketplace(sandbox(t, { settings }).project), true);
});

test('wizard: finds the old Codex marketplace', (t) => {
  const { config } = sandbox(t);
  assert.equal(hasOldCodexMarketplace(config), false, 'no config.toml');
  writeFileSync(join(config, 'config.toml'), '[marketplaces.tam-dev-kit]\nsource = "https://github.com/theam/claude-dev-kit.git"\n');
  assert.equal(hasOldCodexMarketplace(config), false);
  writeFileSync(join(config, 'config.toml'), 'model = "x"\n\n[marketplaces.claude-dev-kit]\nsource_type = "git"\n');
  assert.equal(hasOldCodexMarketplace(config), true);
});
