/*
 * knowledge-base is a prompt contract spread over the skill, both orchestrators, the
 * work-story command, fix-pr, create-pr, the security reviewer, and setup. A host that
 * loads only one of them must still keep the rules: recording on unless switched off,
 * off means no read and no write, one entry per decision with supersede instead of
 * duplicates, conflicts surfaced, and every entry sanitized by the one shared rulebook.
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const SKILL = 'skills/knowledge-base/SKILL.md';
const RULES = 'instructions/knowledge-sanitizing.md';

const has = (rel, phrases) => {
  const text = read(rel).toLowerCase();
  for (const phrase of phrases) {
    assert.ok(text.includes(phrase.toLowerCase()), `${rel} is missing ${JSON.stringify(phrase)}`);
  }
};

test('knowledge-base: the skill exists with name and description', () => {
  assert.ok(existsSync(join(ROOT, SKILL)), `${SKILL} is missing`);
  const front = read(SKILL).split('---')[1] || '';
  assert.match(front, /^name: knowledge-base$/m);
  assert.match(front, /^description: .+/m);
});

test('knowledge-base: the story flow and fix-pr call it', () => {
  assert.match(read('agents/coding-agent.md'), /^ {2}- knowledge-base$/m, 'coding-agent does not load the skill');
  for (const rel of [
    'agents/coding-agent.md',
    'codex/skills/work-story/SKILL.md',
    'commands/work-story.md',
    'skills/fix-pr/SKILL.md',
  ]) {
    has(rel, ['knowledge-base']);
  }
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md', 'commands/work-story.md']) {
    has(rel, ['--record-decisions', '--no-record-decisions', "Don't record"]);
  }
});

test('knowledge-base: the sanitizing rules live in one file that every writer and the security pass use', () => {
  has(RULES, [
    'secrets and credentials',
    'personal data',
    'customer and company data',
    'production data samples',
    "generalize, don't drop",
    'when in doubt, leave it out',
    'public repos raise the bar',
    'blocking',
  ]);
  for (const rel of [SKILL, 'agents/security-reviewer.md', 'codex/skills/work-story/SKILL.md']) {
    has(rel, [RULES]);
  }
  // One place: the skill points at the rulebook instead of restating it.
  assert.equal(read(SKILL).includes('connection strings'), false, 'the skill restates the sanitizing rules');
});

test('knowledge-base: recording is on unless switched off, and off means off', () => {
  has(SKILL, [
    'recording is on unless it is switched off',
    '`knowledge` absent',
    '"enabled": false',
    'off means off',
    'skip the context read and every write',
    '--record-decisions',
    '--no-record-decisions',
    'turn on decision recording',
    'stop recording decisions',
    '"record this decision" while off: do not record',
    '`knowledge.enabled: true`',
    'never block the run',
  ]);
});

test('knowledge-base: first use asks at the plan gate, with consent and a no-record option', () => {
  has(SKILL, [
    '`dev-kit-setup` never asks',
    'inside the plan gate',
    "\"don't record\"",
    'never without consent',
    'committed with the story\'s pr',
    'nothing is recorded',
  ]);
});

test('knowledge-base: one entry per decision by topic, superseded rather than duplicated', () => {
  has(SKILL, [
    'one entry per decision',
    'free-form',
    "named by the decision's slug",
    'status: accepted | superseded',
    '`stories`',
    '`supersedes`',
    '`superseded_by`',
    'look up the same topic first',
    'refine',
    'supersede',
    'never delete the old entry',
    'the index is rebuilt from them',
    'rebuild it instead of hand-merging',
    'contradictions become open questions',
    'unresolved decision conflicts',
  ]);
  // No story- or date-keyed entry names: they are what splits one decision into parallel copies.
  assert.equal(read(SKILL).includes('YYYY-MM-DD'), false, 'the skill names entries by date');
});

test('knowledge-base: writes at the three points, connector drafts after the security pass', () => {
  has(SKILL, [
    'after plan approval',
    'root cause found',
    'after `fix-pr`',
    'published only after it passes',
    'read-back',
  ]);
  has('skills/fix-pr/SKILL.md', ['decisions recorded']);
  has('agents/coding-agent.md', ['root cause', 'connector drafts']);
});

test('knowledge-base: the PR always states what was recorded', () => {
  has('skills/create-pr/SKILL.md', [
    '### Decisions recorded',
    'never omitted',
    'recording off',
    'no knowledge base chosen yet',
    'unresolved decision conflicts',
  ]);
});

test('knowledge-base: setup documents the key, on by default, never asked or written by default', () => {
  const setup = read('skills/dev-kit-setup/SKILL.md');
  const start = setup.indexOf('Optional top-level `knowledge`');
  assert.ok(start >= 0, 'setup has no knowledge section');
  const section = setup.slice(start, setup.indexOf('**If the repo has no `CLAUDE.md`:**', start));
  assert.match(section, /Do not ask this in setup and do not write it by default/);
  assert.match(section, /on when the key is absent/);
  assert.match(section, /"enabled": false/);
  assert.match(section, /"type": "markdown"/);
  assert.match(section, /"type": "confluence"/);
  const example = setup.slice(setup.indexOf('```json'), setup.indexOf('```', setup.indexOf('```json') + 3));
  assert.equal(example.includes('"knowledge"'), false, 'the main setup example writes knowledge by default');
});
