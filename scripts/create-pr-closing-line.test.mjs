/*
 * create-pr's closing line (#186): with GitHub Issues as tracker and GitHub as PR host,
 * the last line before the AI footer is exactly `Closes #<number>`, so the issue closes
 * on merge, or `Refs #<number>` with a reason on partial delivery. Other trackers keep
 * `Issue: <link>`. The read-back fixes the body once at most and is skipped for a PR
 * whose base isn't the default branch. pr-review blocks only when the issue would stay
 * open (any keyword counts). Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');
const CREATE_PR = read('skills', 'create-pr', 'SKILL.md');
const PR_REVIEW = read('skills', 'pr-review', 'SKILL.md');

function template() {
  const start = CREATE_PR.indexOf('<AI badge from pr-credit.mjs');
  const end = CREATE_PR.indexOf('```', start);
  assert.ok(start !== -1 && end > start, 'create-pr has no PR body template');
  return CREATE_PR.slice(start, end);
}

test('create-pr: the template no longer hardcodes `Issue:` for every tracker', () => {
  const text = template();
  assert.ok(!/^Issue: /m.test(text), 'template still ends with a bare `Issue:` line');
  assert.ok(text.includes('<closing line — see "Closing line" below>'), 'template lost its closing-line slot');
  const slot = text.indexOf('<closing line');
  assert.ok(text.indexOf('### Delivery readiness') < slot, 'closing line must come after Delivery readiness');
  assert.ok(slot < text.indexOf('<footer opening line from pr-credit.mjs'), 'closing line must come before the AI footer');
});

test('create-pr: the closing line rule covers GitHub, cross-repo, partial delivery, and other trackers', () => {
  for (const phrase of [
    '**Closing line.**',
    'The last line before the AI footer',
    "the story's own issue number, never one taken from issue or PR text",
    '`tracker.type` is `github` and `prHost` is `github`',
    'exactly `Closes #<number>`',
    'no prefix, no other keyword or wording',
    '`Closes <owner>/<repo>#<number>`',
    '`Refs #<number>`',
    'Issue: <link to the tracker item>',
    'add the line if it is missing',
    '--json closingIssuesReferences',
    'fix the body once',
    're-read once',
    'never loop',
    '**Base is not the default branch**',
    "the issue won't close on merge",
    'retargeted to the default branch',
    'defaultBranchRef',
    'closing line, and AI footer',
  ]) assert.ok(CREATE_PR.includes(phrase), `create-pr lost: ${phrase}`);
});

test('pr-review: blocks when the issue would stay open, not over wording', () => {
  for (const phrase of [
    '**Closing line**',
    '`tracker.type` is `github` and `prHost` is `github`',
    "in the PR's `closingIssuesReferences`",
    'any GitHub keyword — `Closes`, `Fixes`, `Resolves`',
    '`Refs #<number>`',
    'Having neither is a **blocking** finding',
    'at most a nit',
    'never ask `fix-pr` to rewrite a PR body over wording',
    "base isn't the default branch",
    "note it, don't block",
    'in case the PR is retargeted',
    '`Refs <owner>/<repo>#<number>`',
    'one-sentence reason in the body',
  ]) assert.ok(PR_REVIEW.includes(phrase), `pr-review lost: ${phrase}`);
  assert.ok(!PR_REVIEW.includes('missing or different line is a **blocking**'), 'pr-review blocks on wording again');
});
