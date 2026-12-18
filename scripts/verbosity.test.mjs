/*
 * Verbosity (#227). `brief` (default) or `full` sets how much the kit writes in the plan,
 * the PR description, the ticket comment and the final report. The rules for each level
 * live in one file, instructions/verbosity.md; the orchestrators and skills point to it
 * and never restate it. `brief` never drops what a person must see. The two longest
 * skills were cut by at least 25% with no rule removed, and the ceilings below keep them
 * there. Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const flat = (text) => text.toLowerCase().replace(/\s+/g, ' ');
const RULES = 'instructions/verbosity.md';

const has = (rel, phrases) => {
  const text = flat(read(rel));
  for (const phrase of phrases) {
    assert.ok(text.includes(phrase.toLowerCase()), `${rel} is missing ${JSON.stringify(phrase)}`);
  }
};

const ORCHESTRATORS = ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md', 'commands/work-story.md'];
const WRITERS = ['skills/create-pr/SKILL.md', 'skills/issue-update/SKILL.md'];

test('verbosity: one file defines the levels, the default, the flags, and the unknown-value warning', () => {
  has(RULES, [
    '**`brief`** (the default, also when the key is absent)',
    '**`full`**',
    'an unknown value** uses `brief`, with a one-line warning',
    '"`verbosity` is `<value>`, not `brief` or `full`; using `brief`"',
    '**`--brief` / `--full`** on `work-story` override it for that story only',
    'never change the config',
    'both given: stop and ask which level',
    'as a subagent, return that question to your caller',
    'with `--auto-approve`, ask nothing and guess nothing',
    'the **plan**, the **pr description**, the **ticket comment**, and the **final report**',
  ]);
});

test('verbosity: brief never cuts what a person must see, and the PR keeps its required parts', () => {
  has(RULES, [
    '## never cut, at either level',
    'failed, skipped, and not-applicable checks',
    'a failed check gives its name, the failing test or check names, and the error message, with repo-relative paths',
    'security findings',
    'risks',
    'open questions',
    'decisions the user must make',
    'the choice to open the pr anyway when a gate fails',
    'the `follow-ups` offer',
    "anything done that wasn't in the plan",
    'any acceptance criterion not met',
    'in the pr and in the final report, so they survive a run that opens no pr',
    'a **line** is one bullet or one sentence',
    'under **risks**, one line each',
    '"not in the plan: none." when nothing deviated',
    'the decisions recorded and any unresolved decision conflicts',
    '**how it was verified**',
    '**closing line**',
    '**decisions recorded**',
    '**ai badge and footer**',
    'write it anyway',
  ]);
  // The template keeps every required part whatever the level.
  has('skills/create-pr/SKILL.md', ['### How it was verified', '### Decisions recorded', '<closing line', 'Generated with [Claude Code]', '![AI-generated]']);
});

test('verbosity: Claude Code and Codex settle the level once and apply it to all four texts', () => {
  for (const rel of ORCHESTRATORS) has(rel, ['--brief', '--full', RULES, "the run's level"]);
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    has(rel, [
      'stop and ask which level',
      'the plan, the pr description, the ticket comment and the final report',
      "write the final report at the run's level",
    ]);
  }
  has('agents/coding-agent.md', [
    'the plan names its level on its first line',
    "`fullstack-dev-kit:create-pr` skill and run it at the run's level",
    "`fullstack-dev-kit:issue-update` skill and run it at the run's level",
  ]);
  has('codex/skills/work-story/SKILL.md', [
    "at the run's level, named on its first line",
    "run **`create-pr`** at the run's level",
    "run **`issue-update`** at the run's level",
  ]);
  has('commands/work-story.md', ['[--brief | --full]', 'if both are given, ask the user which level', 'returns the level question']);
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    assert.equal(flat(read(rel)).includes('with output'), false, `${rel} still says a failed gate is reported "with output"`);
  }
  for (const rel of WRITERS) has(rel, [RULES, "the run's level"]);
  has('skills/dev-kit-setup/SKILL.md', ['optional top-level `verbosity` key', RULES]);
});

test('verbosity: a brief PR keeps the follow-ups source, says each decision once, and the open-anyway choice reaches the user', () => {
  has(RULES, [
    'saying what was delivered without repeating the decisions (they are in **decisions recorded**)',
    'notes for reviewers holds only risks, deviations',
    'and out-of-scope notes or follow-ups, one line each',
  ]);
  // coding-agent step 8 reads its loose ends from the PR's out-of-scope notes.
  has('agents/coding-agent.md', ['out-of-scope notes in the pr']);
  has('agents/coding-agent.md', [
    "the pr waits on the user's choice to open it anyway",
    'return that question with the failed gate to your caller',
    "with `--auto-approve`, don't ask and don't open the pr: stop and report the failed gate",
  ]);
  has('commands/work-story.md', [
    'returns the open-anyway question',
    'resume it with the answer',
    "with `--auto-approve` don't ask: no pr is opened",
  ]);
  has('codex/skills/work-story/SKILL.md', [
    'ask the user whether to open the pr anyway',
    "with `--auto-approve`, don't ask and don't open the pr: stop and report the failed gate",
  ]);
});

test('verbosity: the self-review and security pass are always reported, and decisions survive recording off', () => {
  has(RULES, [
    "the self-review (`pr-review`) verdict and the security-pass result, each on its own line in **how it was verified** and among the final report's gate lines",
    '**how it was verified** (the test and gate results, the self-review and security pass included)',
    'how it was verified, one line per gate, the self-review and the security pass included',
    'one line per gate (the self-review and the security pass included)',
    'with recording on: the decisions recorded, one line each',
    "with recording off: the pr's **decisions recorded** section lists the decisions taken, one line each",
    'the final report says in one line that recording was off and points to it (with no pr, the final report lists them)',
    "(recording off: one line saying so and pointing to the pr's decisions)",
  ]);
});

test('verbosity: brief shortens the writing, not the thinking', () => {
  has(RULES, [
    '`brief` changes how much is written, never what is decided: weigh the same tests, risks and options as at `full`, then write them shorter.',
    "the tests say whether new code gets its own tests, with a reason when it doesn't",
  ]);
});

test('verbosity: nothing outside the shared file restates the level rules', () => {
  const unique = [
    'say each thing once, in the fewest words that keep it checkable',
    'understanding in at most three sentences',
    'summary in at most three lines',
    'one bullet per user-facing criterion delivered',
    'no recap of the plan or the diff',
  ];
  has(RULES, unique);
  const files = [
    ...['agents', 'commands'].flatMap((d) => readdirSync(join(ROOT, d)).map((f) => `${d}/${f}`)),
    ...['skills', 'codex/skills'].flatMap((d) => readdirSync(join(ROOT, d)).map((s) => `${d}/${s}/SKILL.md`)),
  ];
  for (const rel of files) {
    const text = flat(read(rel));
    for (const phrase of unique) assert.equal(text.includes(phrase), false, `${rel} restates ${JSON.stringify(phrase)}`);
  }
});

test('verbosity: knowledge-base and create-pr stay at least 25% shorter than before #227', () => {
  // Word counts (wc -w) on main at 2098994: knowledge-base 4,011, create-pr 1,619.
  // Raising a ceiling needs a reason in the PR.
  const words = (rel) => read(rel).split(/\s+/).filter(Boolean).length;
  for (const [rel, ceiling] of [['skills/knowledge-base/SKILL.md', 3008], ['skills/create-pr/SKILL.md', 1214]]) {
    const n = words(rel);
    assert.ok(n <= ceiling, `${rel} has ${n} words; the ceiling is ${ceiling}`);
  }
});
