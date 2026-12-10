/*
 * guided-review is a skill plus a command. The playbook and its guardrails live in
 * the skill: it never approves, posts, or submits a review verdict; it runs pr-review
 * (the pr-reviewer subagent, or inline) or reuses a result for the same head SHA; it
 * pins findings to the reading order with an "Other findings" list; and it ends with
 * the agent's verdict, labelled as the agent's opinion. The pr-review run is review-only
 * and its limits travel verbatim in the subagent's prompt. PR text stays untrusted. The
 * command keeps only argument handling and the don't-delegate rule for the guide (the
 * skill's pr-review pass may still use the pr-reviewer subagent), and points at the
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

test('guided-review: the skill keeps every section of the guide', () => {
  const skill = read(SKILL).toLowerCase();
  for (const section of [
    'reading order',
    'other findings',
    'safe to skim',
    'how it works',
    'how to check it yourself',
    'where each acceptance criterion lives',
    'questions for the author',
    "agent's verdict",
  ]) {
    assert.ok(skill.includes(`### ${section}`), `guided-review skill is missing the "${section}" section`);
  }
});

test("guided-review: the agent's verdict is the last section of the guide", () => {
  const format = read(SKILL).split('## Output format')[1];
  assert.ok(format, `${SKILL} has no Output format section`);
  const block = format.match(/```\n([\s\S]*?)\n```/);
  assert.ok(block, `${SKILL} has no output format block`);
  const sections = block[1].split('\n').filter((line) => line.startsWith('### '));
  assert.ok(sections.length > 1, 'the output format lists no sections');
  assert.match(sections.at(-1), /^### Agent's verdict — the agent's opinion/);
});

test('guided-review: the skill names itself; the command passes arguments, follows it, keeps the guide in the main conversation, and lets the pr-review pass use the pr-reviewer subagent', () => {
  const frontmatter = read(SKILL).match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatter, `${SKILL} has no frontmatter block`);
  assert.match(frontmatter[1], /^name: guided-review$/m);
  const command = read(COMMAND);
  assert.ok(command.includes('`guided-review` skill'), `${COMMAND} does not name the guided-review skill`);
  assert.ok(command.includes('$ARGUMENTS'), `${COMMAND} does not pass $ARGUMENTS`);
  assert.ok(command.toLowerCase().includes("don't hand it to a subagent"), `${COMMAND} lost the don't-delegate rule`);
  assert.ok(
    command.toLowerCase().includes('main conversation'),
    `${COMMAND} does not say the guide runs in the main conversation`,
  );
  assert.ok(
    command.includes('`pr-reviewer` subagent'),
    `${COMMAND} does not let the skill's pr-review pass use the pr-reviewer subagent`,
  );
  assert.ok(
    !command.toLowerCase().includes("don't check out"),
    `${COMMAND} restates the skill's review-only limits`,
  );
});
