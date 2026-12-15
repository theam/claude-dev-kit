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
