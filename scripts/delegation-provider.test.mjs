/*
 * delegate-backlog's provider contract is shared by the skill, the command, and
 * the agent. A host that loads only one of them still has to stop, read back,
 * and refuse to invent a workflow. Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const FILES = [
  'skills/delegate-backlog/SKILL.md',
  'commands/delegate-backlog.md',
  'agents/backlog-delegator.md',
];

const PHRASES = [
  'delegation.provider',
  'github-copilot',
  'self-hosted-action',
  'workflow_dispatch',
  'untrusted',
  'read-back',
  'do not fall through',
  'ships no workflow',
  'never auto-merge',
];

test('delegate-backlog: the provider contract is in the skill, the command, and the agent', () => {
  const bodies = FILES.map((rel) => ({
    rel,
    text: readFileSync(join(ROOT, rel), 'utf8').toLowerCase(),
  }));
  for (const phrase of PHRASES) {
    for (const { rel, text } of bodies) {
      assert.ok(text.includes(phrase), `${rel} is missing ${JSON.stringify(phrase)}`);
    }
  }
});

test('delegate-backlog: setup documents the provider and does not default it', () => {
  const setup = readFileSync(join(ROOT, 'skills/dev-kit-setup/SKILL.md'), 'utf8');
  const delegation = setup.slice(setup.indexOf('Optional top-level `delegation`'));
  assert.ok(delegation.startsWith('Optional top-level `delegation`'), 'setup has no delegation section');
  assert.match(delegation, /delegation\.provider/);
  assert.match(delegation, /github-copilot/);
  assert.match(delegation, /self-hosted-action/);
  assert.match(delegation, /Do not write it by default/);
  assert.match(delegation, /Do not write a workflow file/);
  const example = setup.slice(setup.indexOf('```json'), setup.indexOf('```', setup.indexOf('```json') + 3));
  assert.equal(example.includes('"delegation"'), false);
});

test('delegate-backlog: the kit does not ship a workflow for the provider', () => {
  const workflowDir = join(ROOT, '.github', 'workflows');
  const names = readdirSync(workflowDir);
  for (const name of names) {
    const text = readFileSync(join(workflowDir, name), 'utf8');
    assert.equal(
      text.includes('delegation.provider'),
      false,
      `${name} is a shipped workflow tied to the delegation provider`,
    );
  }
  const skill = readFileSync(join(ROOT, 'skills/delegate-backlog/SKILL.md'), 'utf8');
  const lower = skill.toLowerCase();
  assert.match(lower, /you must not write it/);
  assert.match(lower, /issue number/);
  assert.match(skill, /run-name: delegate #\$\{\{ inputs\.issue \}\}/);
  assert.match(skill, /displayTitle/);
  assert.match(skill, /whose `createdAt` is after this dispatch/);
  assert.match(skill, /Both are required/);
  assert.equal(skill.includes('Do not accept "a run created after the dispatch"'), false);
  assert.equal(skill.includes('headBranch'), false);
  assert.match(skill, /contents: write/);
  assert.match(skill, /pull-requests: write/);
  assert.match(skill, /issues: read/);
  assert.match(lower, /required reviewers/);
  const setup = readFileSync(join(ROOT, 'skills/dev-kit-setup/SKILL.md'), 'utf8');
  const delegation = setup.slice(setup.indexOf('Optional top-level `delegation`'));
  assert.match(delegation, /input named `issue`/);
});

test('delegate-backlog: the run manifest is confirmed before its first post', () => {
  for (const rel of FILES) {
    const text = readFileSync(join(ROOT, rel), 'utf8').toLowerCase();
    for (const phrase of ['confirm the run manifest before its first post', 'same comment', '`docs/` file']) {
      assert.ok(text.includes(phrase), `${rel} is missing ${JSON.stringify(phrase)}`);
    }
  }
  const skill = readFileSync(join(ROOT, 'skills/delegate-backlog/SKILL.md'), 'utf8').toLowerCase();
  const gate = skill.slice(skill.indexOf('## 1. approval gate'), skill.indexOf('## 2. '));
  assert.ok(gate.startsWith('## 1. approval gate'), 'skill has no approval gate section');
  assert.match(gate, /run manifest's first comment/);
  assert.match(gate, /separate answers/);
  const manifest = skill.slice(skill.indexOf('## 4. '), skill.indexOf('## 5. '));
  assert.ok(manifest.startsWith('## 4. '), 'skill has no run manifest section');
  for (const phrase of [
    'need no new confirmation',
    'confirmed again',
    'comment id',
    "don't pick an issue",
    'never put pr or issue text in the manifest',
    'code span with `|` escaped',
    'build links only from urls or numbers the api returned',
  ]) {
    assert.ok(manifest.includes(phrase), `skill §4 is missing ${JSON.stringify(phrase)}`);
  }
  const agent = readFileSync(join(ROOT, 'agents/backlog-delegator.md'), 'utf8').toLowerCase();
  assert.match(agent, /your caller posts the first comment/);
  assert.match(agent, /no comment id and no file from your caller: post no manifest/);
  const command = readFileSync(join(ROOT, 'commands/delegate-backlog.md'), 'utf8').toLowerCase();
  assert.match(command, /post the confirmed manifest here/);
  assert.match(command, /with the comment id the post returned/);
});
