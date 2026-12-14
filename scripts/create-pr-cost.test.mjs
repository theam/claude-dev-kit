/*
 * create-pr's Cost section: when the cost script can't run (no `node` on PATH, or a
 * non-zero exit), the PR is still opened, with one line saying the section was skipped
 * and why — never estimated figures, never the error output, and no line at all when
 * `cost` is `off`. With Node, the existing rules (modes, verbatim numbers, later
 * sessions) stay. Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = readFileSync(join(ROOT, 'skills', 'create-pr', 'SKILL.md'), 'utf8');

function costSection() {
  const start = SKILL.indexOf('**Cost section.**');
  const end = SKILL.indexOf('## After creation');
  assert.ok(start !== -1 && end > start, 'create-pr has no Cost section before "After creation"');
  return SKILL.slice(start, end);
}

test('create-pr: a cost script that cannot run skips the section with a one-line reason', () => {
  const text = costSection();
  for (const phrase of [
    "`node` isn't on `PATH`",
    'exits non-zero',
    'leave the Cost section out',
    'saying it was skipped and why',
    'Never paste the error output (it can carry local paths)',
    'no paths, usernames, or environment values',
    'never estimate or hand-compute the numbers',
    "don't retry or install Node",
    'With `cost` set to `off` (or any value other than `full` or `tokens`',
    'add no line',
    'never blocks the PR',
    'keep the Cost section it already has',
    'replace a `Cost: not available` line once the script runs',
  ]) assert.ok(text.includes(phrase), `Cost section lost: ${phrase}`);
});

test('create-pr: with Node, the Cost rules are unchanged', () => {
  const text = costSection();
  for (const phrase of [
    'scripts/session-cost.mjs',
    '`full` (default), `tokens`, or `off`',
    "Don't edit the numbers",
    '#### Later session',
  ]) assert.ok(text.includes(phrase), `Cost section lost: ${phrase}`);
});
