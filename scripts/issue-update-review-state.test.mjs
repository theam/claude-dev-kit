/*
 * `tracker.reviewState: false` (#128): the linked PR is the review signal, so
 * issue-update skips the transition on every tracker and says so, while the comment
 * and owner steps still run. Only a person chooses it, when no status matches.
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPhraseAssertions } from './lib/pinned-phrases.mjs';

const SKILL = 'skills/issue-update/SKILL.md';
const has = (path, ...phrases) =>
  readPhraseAssertions(path, { collapseWhitespace: true, phraseLabel: 'reviewState phrase' })(...phrases);

test('issue-update: `false` skips only the transition, and the report says so', () => {
  has(SKILL,
    '**`false`** — no review transition: the linked pr is the review signal',
    "don't discover states, ask, apply a label, or move a board card",
    'the comment and owner steps still run',
    'with `tracker.reviewstate: false`, the third reads "transition: none — linked pr is the review signal"',
    'with `reviewstate: false` there is no label to check',
  );
});

test('issue-update: `false` still honors a status the person names, for that run only', () => {
  has(SKILL,
    'when the person names a status for this item',
    'apply it this once and leave the setting as it is',
    'unless the person named a status and you applied it',
  );
});

test('issue-update: an empty string counts as not configured', () => {
  has(SKILL, '**`null`, `""`, or absent** — discover the available states');
});

test('issue-update: the rule comes before the adapters, so it binds all of them', () => {
  const text = readFileSync(new URL(`../${SKILL}`, import.meta.url), 'utf8');
  const rule = text.indexOf('decides, for every adapter below');
  assert.ok(rule > text.indexOf('## 3. Transition to review'), 'the reviewState rule left §3');
  assert.ok(rule < text.indexOf('## Adapters'), 'the reviewState rule must come before the adapters');
});

test('issue-update: a saved or matching status still transitions without asking', () => {
  has(SKILL,
    '**a label, state, or transition id** — move the item there',
    'discover the available states and pick the target named like',
    'if none matches, ask the user once',
    "if none matches and you can't ask",
  );
});

test('a subagent returns the question, and the command asks it', () => {
  has(SKILL, '**as a subagent**, also return the question with its options', "don't repeat the comment");
  has('commands/work-story.md',
    'returns the review-status question',
    'then resume it to apply and save the answer',
    'changed and needs committing',
    "with `--auto-approve` don't ask: report the transition as not done",
  );
});

test('this repo opts in with the boolean, not a string', () => {
  const config = JSON.parse(readFileSync(new URL('../.claude/dev-kit.json', import.meta.url), 'utf8'));
  assert.strictEqual(config.tracker.reviewState, false);
});

test('issue-update: the question offers the linked PR, and only a person chooses it', () => {
  has(SKILL,
    '"the linked pr is enough (no review status)"',
    'as the boolean `false`, never a string',
    'only a person chooses `false`',
    'apply no transition, save nothing, and report it as not done',
    'the answer applies to the whole team',
    'including "the linked pr is enough"',
  );
});

test('dev-kit-setup documents `reviewState: false`', () => {
  has('skills/dev-kit-setup/SKILL.md',
    'the boolean **`false`** means "no review transition; the linked pr is enough"',
  );
});

test('the story flow does not promise an unconditional transition', () => {
  has('agents/coding-agent.md', '(unless `tracker.reviewstate` is `false`: then report the skip)');
  has('codex/skills/work-story/SKILL.md', '(unless `tracker.reviewstate` is `false`: then report the skip)');
  has('commands/work-story.md', '(or skipped by `tracker.reviewstate: false`)');
});
