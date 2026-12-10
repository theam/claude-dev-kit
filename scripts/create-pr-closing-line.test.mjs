/*
 * create-pr's closing line (#186): with GitHub Issues as tracker and GitHub as PR host,
 * a story PR ends with exactly `Closes #<number>` so the issue closes on merge — or
 * `Refs #<number>` with a reason on partial delivery. Other trackers keep
 * `Issue: <link>`. pr-review treats a missing line as blocking. Phrase presence, not
 * byte-identical prose.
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
  const start = CREATE_PR.indexOf('![AI-generated]');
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
  assert.ok(slot < text.indexOf('Generated with [Claude Code]'), 'closing line must come before the AI footer');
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
    'closing line, and AI footer',
  ]) assert.ok(CREATE_PR.includes(phrase), `create-pr lost: ${phrase}`);
});

test('pr-review: a missing closing line on a GitHub-tracked story PR is blocking', () => {
  for (const phrase of [
    '**Closing line**',
    '`tracker.type` is `github` and `prHost` is `github`',
    '`Closes #<number>`',
    'last line before the AI footer',
    '`Refs #<number>`',
    'one-sentence reason in the Summary',
    'closingIssuesReferences',
    '**blocking** finding',
  ]) assert.ok(PR_REVIEW.includes(phrase), `pr-review lost: ${phrase}`);
});
