import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stepOf, usageBySteps, report, AGENT_STEPS } from './replay-step-cost.mjs';
import { loadPriceTable } from './lib/pr-cost.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'replay-step-cost.mjs');
const line = (id, model, input, output) => JSON.stringify({ message: { id, model, usage: { input_tokens: input, output_tokens: output } } });

test('every step the agents map to is a step id the tier defaults know', () => {
  const steps = Object.keys(JSON.parse(readFileSync(join(HERE, 'lib', 'model-defaults.json'), 'utf8')).steps);
  for (const s of Object.values(AGENT_STEPS)) assert.ok(steps.includes(s), s);
});

test('agentType maps to a step, with or without the plugin prefix; anything else is other', () => {
  assert.equal(stepOf('fullstack-dev-kit:issue-fetcher'), 'issue-fetch');
  assert.equal(stepOf('pr-creator'), 'create-pr');
  assert.equal(stepOf('fullstack-dev-kit:coding-agent'), 'work-story');
  assert.equal(stepOf('general-purpose'), 'other');
  assert.equal(stepOf('constructor'), 'other');
  assert.equal(stepOf(undefined), 'other');
});

test('a message in two files is counted once, for the file that claims it first', () => {
  const shared = line('m1', 'claude-haiku-4-5', 100, 10);
  const by = usageBySteps([
    { step: 'issue-fetch', lines: [shared, shared] },
    { step: 'main', lines: [shared, line('m2', 'claude-opus-4-5', 1000, 100)] },
  ]);
  assert.deepEqual(Object.keys(by['issue-fetch'].models), ['claude-haiku-4-5']);
  assert.equal(by['issue-fetch'].models['claude-haiku-4-5'].input, 100);
  assert.deepEqual(Object.keys(by.main.models), ['claude-opus-4-5']);
});

test('the report prices each step with the kit table and totals them', () => {
  const table = loadPriceTable();
  const by = usageBySteps([{ step: 'issue-fetch', lines: [line('a', 'unknown-model-x', 5, 5)] }]);
  const r = report(by, table);
  assert.equal(r.rows[0].step, 'issue-fetch');
  assert.equal(r.rows[0].usd, null);
  assert.equal(r.partial, true);
});

test('the CLI reads subagent meta files and splits the session by step', () => {
  const dir = mkdtempSync(join(tmpdir(), 'replay-step-cost-'));
  const main = join(dir, 'sess.jsonl');
  const sub = join(dir, 'sess', 'subagents');
  mkdirSync(sub, { recursive: true });
  writeFileSync(main, [line('m', 'x-model', 10, 1)].join('\n'));
  writeFileSync(join(sub, 'agent-a.jsonl'), line('s', 'y-model', 20, 2));
  writeFileSync(join(sub, 'agent-a.meta.json'), JSON.stringify({ agentType: 'fullstack-dev-kit:security-reviewer', description: 'not read' }));
  const r = spawnSync(process.execPath, [SCRIPT, '--transcript', main, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.rows.map((x) => x.step), ['main', 'security-review']);
  assert.ok(!r.stdout.includes('not read'));
});

test('a missing --transcript exits 2', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(r.status, 2);
});

const call = (id, at, usage) => JSON.stringify({ timestamp: at, message: { id, model: 'claude-opus-4-5', usage } });

test('each step reports its calls and the context of its earliest first call (#214)', () => {
  const shapes = {};
  const first = call('w1', '2026-01-01T00:00:02Z', { input_tokens: 2, cache_read_input_tokens: 15000, cache_creation_input_tokens: 45000, output_tokens: 9 });
  usageBySteps([
    { step: 'work-story', lines: [first, first, call('w2', '2026-01-01T00:00:05Z', { input_tokens: 1, cache_read_input_tokens: 60500, output_tokens: 3 })] },
    { step: 'work-story', lines: [call('r1', '2026-01-01T00:00:01Z', { input_tokens: 5, cache_read_input_tokens: 40000, output_tokens: 1 })] },
    { step: 'main', lines: [first, call('m1', '2026-01-01T00:00:00Z', { input_tokens: 10, output_tokens: 1 })] },
  ], { shapes });
  assert.equal(shapes['work-story'].calls, 3);
  assert.equal(shapes['work-story'].firstContext, 40005, 'the earliest-starting transcript wins');
  assert.equal(shapes.main.calls, 1, 'a message claimed by a subagent is not counted again');
  assert.equal(shapes.main.firstContext, 10);
  const r = report(usageBySteps([{ step: 'main', lines: [call('x', null, { input_tokens: 3, output_tokens: 1 })] }]), loadPriceTable(), { main: { calls: 1, firstContext: 3 } });
  assert.equal(r.rows[0].calls, 1);
  assert.equal(r.rows[0].firstContext, 3);
});

test('the CLI prints calls and first context in both outputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'replay-step-cost-'));
  const main = join(dir, 'sess.jsonl');
  writeFileSync(main, [line('m', 'x-model', 10, 1), line('n', 'x-model', 30, 1)].join('\n'));
  const j = spawnSync(process.execPath, [SCRIPT, '--transcript', main, '--json'], { encoding: 'utf8' });
  assert.equal(j.status, 0, j.stderr);
  const row = JSON.parse(j.stdout).rows[0];
  assert.equal(row.calls, 2);
  assert.equal(row.firstContext, 10);
  const md = spawnSync(process.execPath, [SCRIPT, '--transcript', main], { encoding: 'utf8' });
  assert.match(md.stdout, /\| Step \| Models \| Tokens \| Calls \| First context \| Est\. cost \|/);
  assert.match(md.stdout, /\| main \| x-model \| \d+ \| 2 \| 10 \|/);
});
