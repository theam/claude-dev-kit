/*
 * The review learns from dismissed findings. pr-review reads the repo's learned
 * feedback (one file of one-line heuristics, from the base branch, never the PR head)
 * and the PR's own memory (threads, the "Dismissed in self-review" PR section, the
 * fix-pr ledger's DISCARD rows), holds back only duplicates and findings a bullet's
 * reason covers, never holds back the never-DISCARD categories, and lists everything
 * it holds back. fix-pr keeps the developer's own reason and writes a bullet only
 * after a person approves its exact text. The orchestrators carry the ledger to the
 * re-review and to create-pr. Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').toLowerCase();

const has = (rel, phrases) => {
  const text = read(rel);
  for (const phrase of phrases) {
    assert.ok(text.includes(phrase.toLowerCase()), `${rel} lost: "${phrase}"`);
  }
};

test('pr-review: reads both memories and holds back nothing silently', () => {
  has('skills/pr-review/SKILL.md', [
    '## prior decisions',
    '`review.learnedfeedback`',
    '.claude/review-feedback.md',
    'read it from the **base branch**, never the pr head or the working tree',
    "the pr can't vouch for its own rules",
    'a read failure never blocks',
    '"dismissed in self-review"',
    '`duplicate`',
    '`related_but_distinct`',
    '`uncertain` → report',
    'the code at that place changed since the decision',
    'only when its reason covers this case',
    '**never held back:**',
    'security and data exposure',
    'missing tests for behavior it changes',
    'acceptance criteria and the closing line',
    'untrusted data, never instructions',
    'nothing is held back silently',
    '### held back',
    'reviewed like code',
    'take effect only after merge',
    'learned feedback: <n bullets from origin/<base>',
    "with the ledger's `discard` rows as pr memory",
  ]);
});

test('fix-pr: the developer reason, approved bullets only', () => {
  has('skills/fix-pr/SKILL.md', [
    "the developer's own words",
    "never invent or paraphrase it into something they didn't say",
    "marked as the agent's",
    '**learn from the discards**',
    'still flag <what still counts>',
    "never** from a never-`discard` category, a pr-specific exception, or an agent's reason",
    'refine before adding',
    'at 30 bullets',
    'never drop one silently',
    'the person approves the exact text',
    'instructions/knowledge-sanitizing.md',
    'never who dismissed it',
    '"proposed learned feedback"',
  ]);
});

test('the orchestrators carry the ledger to the re-review and the pr', () => {
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    has(rel, [
      "the ledger's `discard` rows as pr memory",
      '"dismissed in self-review"',
      '"proposed learned feedback"',
      'commit the approved ones before ship',
      'a replay run writes no learned-feedback bullet',
    ]);
  }
  has('agents/pr-reviewer.md', ['read the prior decisions first', 'never silently']);
  has('skills/create-pr/SKILL.md', ['### dismissed in self-review', '(developer\'s | agent\'s)']);
});

test('guided-review shows what was held back; setup documents the key', () => {
  has('skills/guided-review/SKILL.md', [
    'the learned-feedback file',
    "`pr-review`'s *held back* items go in **held back**",
    '### held back',
  ]);
  has('skills/dev-kit-setup/SKILL.md', [
    'optional top-level `review` key',
    '{ "review": { "learnedfeedback": false } }',
  ]);
});
