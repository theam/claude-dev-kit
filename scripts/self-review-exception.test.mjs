/*
 * A story's self-review runs before the PR exists (#247). coding-agent (and Codex's
 * work-story) tell the fixer there is no PR yet; pr-fixer and fix-pr accept that one
 * exception and skip every step that needs a PR, commits included: create-pr commits the
 * work at Ship. Any other run still needs an open PR. A side that drops its phrase drops
 * the rule, so pin it in every file. Whitespace is collapsed because the portable
 * playbook wraps its lines.
 */
import { test } from 'node:test';
import { readPhraseAssertions } from './lib/pinned-phrases.mjs';

const pinned = (file) => readPhraseAssertions(file, { collapseWhitespace: true, phraseLabel: 'self-review phrase' });

test('fix-pr takes the exception only on the caller\'s say-so, and skips every PR step (#247)', () => {
  pinned('skills/fix-pr/SKILL.md')(
    // "only when the caller says": widening the trigger breaks this phrase.
    "**exception: a story's self-review.** when the caller says there is no pr yet, skip this check",
    "don't read feedback from the pr host, commit, push, reply, file issues or run the watcher",
    '`create-pr` commits the work at ship',
    'the decision record and the security pass included',
    'return the deferred items and your decision records (and any connector drafts) to the caller',
    'report no pr url or feedback window',
  );
});

test('pr-fixer follows the same exception (#247)', () => {
  pinned('agents/pr-fixer.md')(
    "**exception: a story's self-review.** when the caller says there is no pr yet, skip this check",
    'no commit, push, reply, issue filing or watcher',
    'return the deferred items and your decision records to the caller, with no pr url',
  );
});

test('every other run still needs an open PR (#247)', () => {
  pinned('skills/fix-pr/SKILL.md')(
    "**no pr for the branch** → there's nothing to fix",
    '**closed / merged** → **stop.',
  );
  pinned('agents/pr-fixer.md')(
    "if it's `closed`/`merged`, **stop**: don't push, comment, or claim you posted to it",
    "no pr for the branch → that's `create-pr`, not this",
  );
});

test('both orchestrators say there is no PR yet and keep what the fixer hands back (#247)', () => {
  pinned('agents/coding-agent.md')(
    'that this is a self-review with no pr yet',
    'keep its decision records until ship',
    "give `create-pr` the deferred items for the pr's notes for reviewers",
    'under its self-review exception (§0)',
  );
  pinned('codex/skills/work-story/SKILL.md')(
    'run **`fix-pr`** under its self-review exception (§0), since there is no pr yet',
    'keep its decision records until ship',
    "give `create-pr` the deferred items for the pr's notes for reviewers",
  );
});
