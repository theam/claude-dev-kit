/*
 * The plan line in the PR footer (#255). The footer used to say "Plan approved by a human"
 * on every PR, --auto-approve runs and plan-less ones included. create-pr now picks the line
 * from the run, so each caller has to tell it how the plan was approved. These are prompts:
 * the test pins the three cases and every place that passes the fact on.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const flat = (text) => text.replace(/\s+/g, ' ');
const has = (rel, phrase) => assert.ok(flat(read(rel)).includes(phrase), `${rel} is missing ${JSON.stringify(phrase)}`);

test('the footer picks the plan line from the run and always asks for human review', () => {
  const footer = read('skills/create-pr/SKILL.md').match(/^---\n<footer opening line from pr-credit\.mjs[\s\S]*?^```$/m)?.[0];
  assert.ok(footer, 'create-pr has no footer template');
  const slot = footer.match(/<plan line: [^>]*>/)?.[0];
  assert.ok(slot, 'the footer has no plan line slot');
  for (const phrase of [
    '"Plan approved by a human before implementation." if a person approved it',
    '"Plan auto-approved, not reviewed by a human." if auto- or pre-approved',
    'nothing if no plan or unknown',
  ]) assert.ok(flat(slot).includes(phrase), `the plan line is missing ${JSON.stringify(phrase)}`);
  // Outside the slot, the footer claims nothing about the plan.
  const fixed = footer.replace(slot, '');
  assert.doesNotMatch(fixed, /approved/i);
  assert.ok(fixed.includes('Human review still required before merge.'));
});

test('every caller says how the plan was approved', () => {
  has('commands/work-story.md', 'say which: approved by the user, or auto-approved');
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    has(rel, 'whether a person approved the plan or it was auto-approved');
  }
});
