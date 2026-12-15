/*
 * Each trio is a skill, a command, and an agent (plan-definition, plan-backlog,
 * delegate-backlog). The playbook lives in the skill. The command and the agent
 * still have to carry the same guardrail phrases, or a host that loads only one
 * of the files drops the rule.
 *
 * Byte-identical text is the wrong check for this prose. The phrases already differ
 * in capitalization, and the FigJam caveat is not one shared sentence. What fails
 * the build is a file that no longer contains the phrase. Phrases are pinned only
 * when they already occur in all three files of that trio.
 */
import { test } from 'node:test';
import { readPhraseAssertions } from './lib/pinned-phrases.mjs';

const TRIOS = [
  {
    name: 'plan-definition',
    files: [
      'skills/plan-definition/SKILL.md',
      'commands/plan-definition.md',
      'agents/plan-definer.md',
    ],
    // "approval gate" is "Approval gate" in the skill. "FigJam" / "/board/" /
    // "board's content" are the caveat tokens all three files actually share.
    phrases: [
      'facilitate, never decide',
      'no tickets',
      'approval gate',
      'figjam',
      '/board/',
      "board's content",
      'navigable artifact',
    ],
  },
  {
    name: 'plan-backlog',
    files: [
      'skills/plan-backlog/SKILL.md',
      'commands/plan-backlog.md',
      'agents/backlog-planner.md',
    ],
    // The definition-only phrases (facilitate / never decide, no tickets, FigJam)
    // are not in this trio. The trigger phrases are the ones a dropped rule
    // would lose: the kit ships no workflow runner, and it does not scaffold one.
    phrases: [
      'approval gate',
      'navigable artifact',
      'ships no workflow runner',
      'no `/builder` comments, no `codex-builder.yml`',
    ],
  },
  {
    name: 'delegate-backlog',
    files: [
      'skills/delegate-backlog/SKILL.md',
      'commands/delegate-backlog.md',
      'agents/backlog-delegator.md',
    ],
    // The provider-contract phrases ("never auto-merge", "read-back", "do not fall
    // through", "ships no workflow", "untrusted", "workflow_dispatch", ...) are pinned
    // in delegation-provider.test.mjs and are not repeated here.
    // Left unpinned on purpose: "verify" is too generic to pin (read-back and "do not
    // fall through" carry it); the run "manifest" is post-approval progress tracking
    // the skill and agent run, not a safety rule; "one branch" per issue is what the
    // provider produces, not something the command enforces.
    phrases: [
      'approved backlog',
      'approval gate',
      'pr-review',
      'fix-pr',
      'in-session gates',
      'never scaffold one',
      'never report a pr number the api did not return',
      'never fabricate a trigger',
    ],
  },
];

for (const trio of TRIOS) {
  test(`${trio.name}: shared guardrail phrases are in the skill, the command, and the agent`, () => {
    const assertInFiles = trio.files.map((relativePath) =>
      readPhraseAssertions(relativePath, { phraseLabel: 'shared guardrail phrase' }),
    );
    for (const phrase of trio.phrases) {
      for (const assertInFile of assertInFiles) {
        assertInFile(phrase);
      }
    }
  });
}
