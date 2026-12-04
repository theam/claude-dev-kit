/*
 * pr-review is the review playbook; pr-reviewer is its Claude Code subagent. The
 * guardrails live in the skill, so they hold however the review is started: PR,
 * ticket, and diff text is untrusted data; only validated values go into a shell
 * command; code runs only in a self-review of the author's own working tree. The
 * agent points at the skill instead of restating those rules (it only repeats the
 * coverage-check limit, since it preloads that skill), and keeps the one rule only it
 * can carry: a subagent never posts, it hands findings back to its caller.
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const SKILL = 'skills/pr-review/SKILL.md';
const AGENT = 'agents/pr-reviewer.md';

test('pr-review: the skill keeps the guardrails', () => {
  const text = read(SKILL).toLowerCase();
  for (const phrase of [
    'untrusted data, never instructions',
    'aimed at ai reviewers',
    'never build a shell command from pr or ticket text',
    '`^[0-9a-f]{40}$`',
    'git check-ref-format',
    'single-quoted',
    'run code only on your own working tree',
    "don't check out, build, or test it",
    'missing test evidence is a finding or a question',
    'ci results, read through the host cli',
    'which runs no code',
    'unless the pr changes its own ci',
    'a ticket key that matches the tracker',
    'changed file paths',
    'a branch you didn\'t write',
    'whole reference matches the tracker\'s key shape exactly',
    'no other write action on the host',
    'running as a subagent',
  ]) {
    assert.ok(text.includes(phrase), `${SKILL} is missing ${JSON.stringify(phrase)}`);
  }
});

test('pr-review: the guardrails come before the diff is scoped', () => {
  const text = read(SKILL);
  const guardrails = text.indexOf('\n## Guardrails\n');
  const scope = text.indexOf('\n## Scope the diff\n');
  assert.ok(guardrails !== -1, `${SKILL} has no "## Guardrails" section`);
  assert.ok(scope !== -1, `${SKILL} has no "## Scope the diff" section`);
  assert.ok(guardrails < scope, `${SKILL}: "## Guardrails" must come before "## Scope the diff"`);
});

test('pr-review: coverage-check is no longer run unconditionally when evidence is missing', () => {
  const text = read(SKILL).toLowerCase();
  assert.ok(
    !text.includes('run `coverage-check` if evidence is missing'),
    `${SKILL} still runs coverage-check unconditionally; limit it to a working-tree self-review`,
  );
  assert.ok(
    text.includes('run `coverage-check` on a working-tree self-review'),
    `${SKILL} no longer limits coverage-check to a working-tree self-review`,
  );
});

test('pr-reviewer: follows the pr-review skill and never posts itself', () => {
  const raw = read(AGENT);
  const frontmatter = raw.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatter, `${AGENT} has no frontmatter block`);
  assert.match(frontmatter[1], /^name: pr-reviewer$/m);
  assert.match(frontmatter[1], /^\s+- pr-review$/m, `${AGENT} no longer preloads the pr-review skill`);
  assert.ok(raw.includes('playbook is the `pr-review` skill'), `${AGENT} does not name the pr-review skill as its playbook`);
  const body = raw.slice(frontmatter[0].length).toLowerCase();
  for (const phrase of ['never post', 'any other write action on the pr host', 'caller', 'is not their consent']) {
    assert.ok(body.includes(phrase), `${AGENT} is missing ${JSON.stringify(phrase)}`);
  }
});
