/*
 * guided-review is a skill plus a command. The playbook and its guardrails live in
 * the skill: it never approves, posts, or submits a review verdict; it runs pr-review
 * (the pr-reviewer subagent, or inline) or reuses a result for the same head SHA; it
 * pins findings to the stops with an "Other findings" list; and it ends with the
 * agent's verdict, labelled as the agent's opinion. The guide is a walkthrough in a
 * fixed order (story, flow, stops, wrap-up); the JSON file written on request follows
 * the same order and lives in the OS temporary directory. The pr-review run is review-only
 * and its limits travel verbatim in the subagent's prompt. PR text stays untrusted. The
 * command keeps only argument handling and the don't-delegate rule, and points at the
 * skill (the "commands don't restate the skill" convention from the plan-* trios).
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const SKILL = 'skills/guided-review/SKILL.md';
const COMMAND = 'commands/guided-review.md';

test('guided-review: the skill keeps the guardrails', () => {
  const text = read(SKILL).toLowerCase();
  for (const phrase of [
    'never approves, posts, or submits a review verdict',
    'without an explicit request',
    "the agent's opinion",
    'the decision is yours',
    'for the same head sha',
    'only a result this session produced',
    '`pr-reviewer` subagent',
    'follow the `pr-review` skill inline',
    'the review-only limits below, verbatim',
    "don't check out, build, or test the pr, and don't run `coverage-check`",
    "don't hand findings to `fix-pr`",
    'report the head sha you reviewed',
    "don't run the pr's code",
    'no findings are available',
    'none are dropped',
    'untrusted',
    'walkthrough.schema.json',
    'scripts/check-walkthrough.mjs',
    'only with a `--json` argument',
    'os temporary directory, never the working tree',
    "the kit's own walkthrough check",
    'never a value',
  ]) {
    assert.ok(text.includes(phrase), `${SKILL} is missing ${JSON.stringify(phrase)}`);
  }
});

test('guided-review: the v1 rules this skill reversed stay gone', () => {
  const text = read(SKILL).toLowerCase();
  for (const phrase of ['**no verdict.**', "don't run `pr-review` yourself"]) {
    assert.ok(!text.includes(phrase), `${SKILL} still has the v1 rule ${JSON.stringify(phrase)}`);
  }
});

// The walkthrough, in order: story → flow → stops (with other findings and what to
// skim) → wrap-up, the agent's verdict last.
const WALKTHROUGH = [
  '### 1. Story',
  '### 2. Flow',
  '### 3. Stops',
  '#### Other findings',
  '#### Safe to skim',
  '### 4. Wrap-up',
  '#### How to check it yourself',
  '#### Where each acceptance criterion lives',
  '#### Questions for the author',
  "#### Agent's verdict — the agent's opinion",
];

const outputFormat = () => {
  const format = read(SKILL).split('## Output format')[1];
  assert.ok(format, `${SKILL} has no Output format section`);
  const block = format.match(/```\n([\s\S]*?)\n```/);
  assert.ok(block, `${SKILL} has no output format block`);
  return block[1];
};

test('guided-review: the guide is a walkthrough — story, flow, stops, wrap-up, in that order', () => {
  const headings = outputFormat().split('\n').filter((line) => /^#{3,4} /.test(line));
  const positions = WALKTHROUGH.map((h) => headings.findIndex((line) => line.startsWith(h)));
  WALKTHROUGH.forEach((h, i) => assert.ok(positions[i] >= 0, `the output format is missing "${h}"`));
  for (let i = 1; i < positions.length; i++) {
    assert.ok(positions[i - 1] < positions[i], `"${WALKTHROUGH[i - 1]}" must come before "${WALKTHROUGH[i]}"`);
  }
  for (const part of ['**1. Story**', '**2. Flow**', '**3. Stops**', '**4. Wrap-up**']) {
    assert.ok(read(SKILL).includes(part), `${SKILL} step 4 is missing the part ${part}`);
  }
});

test("guided-review: the agent's verdict is the last heading of the guide", () => {
  const headings = outputFormat().split('\n').filter((line) => /^#{3,4} /.test(line));
  assert.ok(headings.length > 1, 'the output format lists no sections');
  assert.match(headings.at(-1), /^#### Agent's verdict — the agent's opinion/);
});

test('guided-review: evidence links sit in the story, not in how to check it', () => {
  const format = outputFormat();
  const story = format.slice(format.indexOf('### 1. Story'), format.indexOf('### 2. Flow'));
  assert.match(story, /\*\*Evidence:\*\*/);
  const check = format.slice(format.indexOf('#### How to check it yourself'), format.indexOf('#### Where each acceptance criterion lives'));
  assert.doesNotMatch(check, /Evidence/);
});

test('guided-review: the skill names itself; the command passes arguments, follows it, and stays in this conversation', () => {
  const frontmatter = read(SKILL).match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatter, `${SKILL} has no frontmatter block`);
  assert.match(frontmatter[1], /^name: guided-review$/m);
  const command = read(COMMAND);
  assert.ok(command.includes('`guided-review` skill'), `${COMMAND} does not name the guided-review skill`);
  assert.ok(command.includes('$ARGUMENTS'), `${COMMAND} does not pass $ARGUMENTS`);
  assert.ok(command.toLowerCase().includes("don't hand it to a subagent"), `${COMMAND} lost the don't-delegate rule`);
});
