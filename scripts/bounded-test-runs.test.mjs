/*
 * The bounded-test-runs rule (#178) lives once, in instructions/testing-standards.md:
 * test runs are non-interactive and time-limited, and a hang is a failing gate. Every
 * skill and agent that runs tests points to that section instead of restating it, so
 * the limit and the on-timeout steps cannot drift apart between files.
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const RULE = 'instructions/testing-standards.md';
const SETUP = 'skills/dev-kit-setup/SKILL.md';
const POINTERS = [
  'skills/coverage-check/SKILL.md',
  'agents/coverage-guardian.md',
  'skills/e2e-generate/SKILL.md',
  'agents/e2e-author.md',
  'agents/coding-agent.md',
  'codex/skills/work-story/SKILL.md',
  'skills/fix-pr/SKILL.md',
];

const has = (rel, phrases) => {
  const text = read(rel).toLowerCase();
  for (const phrase of phrases) {
    assert.ok(text.includes(phrase.toLowerCase()), `${rel} is missing ${JSON.stringify(phrase)}`);
  }
};

test('bounded test runs: the rule lives in testing-standards', () => {
  has(RULE, [
    '## Bounded test runs',
    'a test run that hangs is a failing gate',
    'no watch mode',
    '`CI=true`',
    '`gates.tests.timeout`',
    'positive number',
    'never under 5 minutes',
    'never by name',
    'the tests that cover the touched files',
    '**10 minutes**',
    'three times the suite',
    'never in the background without a limit',
    'timed out after',
    'one at a time',
    'a test that would have caught it',
    'forbidden shortcut',
    "can't resolve it",
  ]);
});

test('bounded test runs: every skill and agent that runs tests points to the rule', () => {
  for (const rel of POINTERS) has(rel, ['*Bounded test runs*', 'testing-standards.md']);
});

test('bounded test runs: the pointers do not restate the default limit', () => {
  for (const rel of [...POINTERS, SETUP]) {
    const text = read(rel).toLowerCase();
    for (const phrase of ['10 minutes', 'three times']) {
      assert.ok(
        !text.includes(phrase),
        `${rel} restates ${JSON.stringify(phrase)}; point to *Bounded test runs* in ${RULE} instead`,
      );
    }
  }
});

test('bounded test runs: dev-kit-setup documents the optional key without writing it by default', () => {
  has(SETUP, ['`tests.timeout`', '"tests"', '*Bounded test runs*', "don't ask it in setup"]);
  const body = read(SETUP);
  const persist = body.slice(body.indexOf('## 4. Persist'), body.indexOf('Shape of `tracker` per type'));
  assert.ok(persist.length > 0, `${SETUP}: could not find the persisted example`);
  assert.ok(!persist.includes('"tests"'), `${SETUP}: the persisted example must not write gates.tests`);
});

test('bounded test runs: create-pr lets the user open a PR over an unresolved hang, recorded as failed', () => {
  has('skills/create-pr/SKILL.md', ['unless the user explicitly chooses to open it anyway', '*Bounded test runs*']);
});

test('bounded test runs: the README documents the key', () => {
  has('README.md', ['`gates.tests.timeout`']);
});
