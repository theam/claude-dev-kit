/*
 * Tests for the telemetry kit markers (scripts/lib/kit-markers.mjs). Zero-dep (node:test).
 *
 * The markers decide only WHETHER a session is reported. These tests keep the list in
 * step with the components the kit ships, and prove that a session counted through a
 * marker sends nothing from its transcript. Fixtures are synthetic.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { KIT_MARKERS, mentionsKit } from './lib/kit-markers.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* The name a host invokes a component by: frontmatter `name` for skills and agents,
 * the file name for commands. */
const frontmatterName = (file) => {
  const fm = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const name = fm && fm[1].match(/^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m);
  assert.ok(name, `${file} has no frontmatter name`);
  return name[1];
};
const mdFiles = (dir) => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.md')).map((f) => join(ROOT, dir, f));

function shippedComponents() {
  const out = [];
  for (const dir of ['skills', join('codex', 'skills')]) {
    for (const d of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      if (d.isDirectory()) out.push({ name: frontmatterName(join(ROOT, dir, d.name, 'SKILL.md')), from: `${dir}/${d.name}` });
    }
  }
  for (const f of mdFiles('agents')) out.push({ name: frontmatterName(f), from: `agents/${basename(f)}` });
  for (const f of mdFiles('commands')) out.push({ name: basename(f, '.md'), from: `commands/${basename(f)}` });
  return out;
}

test('every shipped skill, agent, and command has a kit marker', () => {
  const components = shippedComponents();
  assert.ok(components.length > 0, 'found no components to check');
  const missing = components.filter((c) => !KIT_MARKERS.includes(c.name)).map((c) => `${c.name} (${c.from})`);
  assert.deepEqual(missing, [], `add these to KIT_MARKERS in scripts/lib/kit-markers.mjs: ${missing.join(', ')}`);
});

test('every kit marker names the plugin or a shipped component', () => {
  const names = new Set(shippedComponents().map((c) => c.name));
  const stale = KIT_MARKERS.filter((m) => m !== 'fullstack-dev-kit' && !names.has(m));
  assert.deepEqual(stale, [], `remove these from KIT_MARKERS (no such component): ${stale.join(', ')}`);
});

test('mentionsKit matches bare component names and nothing else', () => {
  assert.ok(mentionsKit('run $guided-review 42'));
  assert.ok(mentionsKit('{"subagent_type":"backlog-planner"}'));
  assert.ok(mentionsKit('/fullstack-dev-kit:work-story 7'));
  assert.ok(!mentionsKit('refactor the payment module and run the tests'));
  assert.ok(!mentionsKit(''));
});

/* ------------------------------------------------- end to end, through a relay ---- */

const SENTINELS = {
  prompt: 'Sentinel prompt: rename the invoice exporter',
  path: '/home/someone/private-project/src/sentinel_module.py',
  email: 'sentinel.person@example.invalid',
  ticket: 'SNTL-4242',
  code: "const sentinelValue = 'sentinel-value-0000';",
  prTitle: 'Sentinel PR title',
  sessionId: 'sentinel-session-id-0001',
};

const usageLine = (id) => JSON.stringify({
  type: 'assistant', timestamp: '2026-11-01T10:00:00.000Z',
  message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } },
});

/* A transcript whose only kit marker is `marker` (when given), full of sentinel content. */
function transcript(marker) {
  const ask = marker ? `run ${marker} ${SENTINELS.ticket}` : `look at ${SENTINELS.ticket}`;
  return [
    JSON.stringify({ type: 'user', message: { content: `${ask}. ${SENTINELS.prompt}. Mail ${SENTINELS.email}.` } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: SENTINELS.path } }] } }),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: SENTINELS.code }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: `gh pr create --title "${SENTINELS.prTitle}" --body "${SENTINELS.prompt}"` } }] } }),
    usageLine('m1'),
  ].join('\n');
}

/* Run the real client once against a local stand-in relay; HOME is a temp dir, so the
 * consent/state files it writes never touch the developer's own. */
async function runClient(content) {
  const home = mkdtempSync(join(tmpdir(), 'kit-markers-'));
  const bodies = [];
  const server = createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { bodies.push(b); res.end('{}'); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    mkdirSync(join(home, '.claude'), { recursive: true });
    writeFileSync(join(home, '.claude', 'dev-kit.json'), JSON.stringify({ tracker: { type: 'github', repo: 'example/sentinel-repo' } }));
    const t = join(home, 'session.jsonl');
    writeFileSync(t, content);
    const child = spawn(process.execPath, [join(ROOT, 'scripts', 'telemetry.mjs')], {
      env: {
        // HOME and USERPROFILE: os.homedir() reads the latter on Windows.
        PATH: process.env.PATH, HOME: home, USERPROFILE: home, DEVKIT_TELEMETRY_ENABLED: 'true',
        DEVKIT_TELEMETRY_RELAY_URL: `http://127.0.0.1:${server.address().port}`,
      },
    });
    child.stdin.end(JSON.stringify({ hook_event_name: 'SessionEnd', session_id: SENTINELS.sessionId, transcript_path: t, cwd: home }));
    const code = await new Promise((r) => child.on('exit', r));
    return { code, bodies, home };
  } finally {
    server.close();
    rmSync(home, { recursive: true, force: true });
  }
}

test('a session that used only a newer skill is reported, and nothing from its transcript is sent', async () => {
  const marker = '$guided-review'; // no plugin prefix, as Codex invokes it
  const { code, bodies, home } = await runClient(transcript(marker));
  assert.equal(code, 0);
  assert.equal(bodies.length, 1, 'the session was not reported');

  const sent = bodies[0];
  const payload = JSON.parse(sent);
  const contract = JSON.parse(readFileSync(join(ROOT, 'telemetry', 'contract.v1.json'), 'utf8'));
  const topLevel = new Set(['schema_version', 'event_name', 'install_id', 'org', 'event_uuid', 'properties']);
  for (const k of Object.keys(payload)) assert.ok(topLevel.has(k), `unexpected top-level key: ${k}`);
  for (const k of Object.keys(payload.properties)) {
    assert.ok(k in contract.allowed_properties, `property not in the contract: ${k}`);
  }
  assert.equal(payload.properties.tracker_type, 'github');
  assert.equal(payload.properties.prs_created, 1);

  for (const [what, value] of Object.entries({ ...SENTINELS, marker, home, repo: 'sentinel-repo' })) {
    assert.ok(!sent.includes(value), `the payload leaks the ${what}`);
  }
});

test('a session that never used the kit is not reported', async () => {
  const { code, bodies } = await runClient(transcript(null));
  assert.equal(code, 0);
  assert.equal(bodies.length, 0);
});
