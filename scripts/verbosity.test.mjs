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
    "the pr's **decisions recorded** section lists the decisions taken, one line each",
    'with recording off, or no knowledge base chosen yet: the pr',
    'the final report says in one line why nothing was recorded and points to it (with no pr, the final report lists them)',
    "(recording off or no knowledge base chosen: one line saying so and pointing to the pr's decisions)",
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
  // Raising a ceiling needs a reason in the PR. #241 raised knowledge-base by 17 words for the
  // front-matter quoting rule: every other cut considered removed a rule or a test-pinned phrase.
  const words = (rel) => read(rel).split(/\s+/).filter(Boolean).length;
  for (const [rel, ceiling] of [['skills/knowledge-base/SKILL.md', 3025], ['skills/create-pr/SKILL.md', 1214]]) {
    const n = words(rel);
    assert.ok(n <= ceiling, `${rel} has ${n} words; the ceiling is ${ceiling}`);
  }
});

const section = (rel, start, end) => {
  const text = flat(read(rel));
  const from = text.indexOf(start.toLowerCase());
  const to = end ? text.indexOf(end.toLowerCase(), from + 1) : text.length;
  assert.ok(from !== -1 && to > from, `${rel} has no section ${JSON.stringify(start)}`);
  return text.slice(from, to);
};
const inSection = (rel, start, end, phrases) => {
  const text = section(rel, start, end);
  for (const phrase of phrases) {
    assert.ok(text.includes(phrase.toLowerCase()), `${rel} ${JSON.stringify(start)} is missing ${JSON.stringify(phrase)}`);
  }
};

test('verbosity: each never-cut item sits in the never-cut list, and the list applies per text', () => {
  inSection(RULES, '## never cut, at either level', '## `brief`', [
    '- failed, skipped, and not-applicable checks',
    '- security findings;',
    "- the self-review (`pr-review`) verdict and the security-pass result",
    '- risks;',
    '- open questions;',
    '- decisions the user must make:',
    "- anything done that wasn't in the plan, and any acceptance criterion not met;",
    '- the decisions.',
    "- the pr's required parts:",
    'write it anyway, in the text that carries it',
    'the ticket comment keeps its product-facing scope (`issue-update`)',
  ]);
});

test('verbosity: a skill run on its own states its level in its reply only', () => {
  has(RULES, [
    'a skill run on its own, with no level from a caller, reads the config and states the level it used in one line of its reply to the user ("verbosity: brief")',
    'with an unknown value, that line is the warning above',
    'that line goes only in the reply, never in the pr body or the ticket comment',
    'in a story it goes in the plan and in the final report',
  ]);
});

test('verbosity: the orchestrators point to the shared file and never restate the order or the default', () => {
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    has(rel, ['settle the level once, here, per `instructions/verbosity.md`']);
  }
  for (const rel of ORCHESTRATORS) {
    const text = flat(read(rel));
    for (const chain of ['else `brief`', 'else `full`', 'else `verbosity`', 'else the config', 'else verbosity']) {
      assert.equal(text.includes(chain), false, `${rel} restates the resolution order (${JSON.stringify(chain)})`);
    }
    assert.doesNotMatch(text, /default[^.;\n]{0,40}`(brief|full)`|`(brief|full)`[^.;\n]{0,40}default/, `${rel} names a default level`);
  }
  // Writers name only the shared file, not the order.
  for (const rel of WRITERS) assert.equal(flat(read(rel)).includes("the caller's, else the config"), false, `${rel} restates the order`);
});

test('verbosity: the command hands the flags on, and every plan gate shows the WHOLE plan', () => {
  has('commands/work-story.md', ['pass `--brief` / `--full` from the arguments to the coding-agent']);
  has('agents/coding-agent.md', ["the whole plan (at the run's level)"]);
  has('codex/skills/work-story/SKILL.md', ['the ticket summary and the whole plan']);
  has('commands/work-story.md', ["the coding-agent's whole plan (at its level), verbatim"]);
  has('commands/replay-story.md', ['print the whole plan in the chat first']);
  for (const rel of [...ORCHESTRATORS, 'commands/replay-story.md']) {
    const text = flat(read(rel));
    for (const weak of ['a full plan', 'the full plan', 'summary of the plan']) {
      assert.equal(text.includes(weak), false, `${rel} weakens the plan gate (${JSON.stringify(weak)})`);
    }
  }
});

test('verbosity: a failed security pass means no PR and is never offered open-anyway', () => {
  has(RULES, ['never offered for a security pass with blocking findings']);
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    has(rel, ['a security pass with blocking findings means no pr, and no open-anyway choice']);
  }
  has('commands/work-story.md', ['never the security pass, which means no pr']);
  has('skills/create-pr/SKILL.md', ['never over blocking security findings', 'the security pass with no blocking findings (**always applies**)']);
});

test('verbosity: create-pr keeps its preconditions, closing-line read-back, Delivery readiness lines and label fallback', () => {
  const CP = 'skills/create-pr/SKILL.md';
  inSection(CP, '## preconditions', '## branch & commit', [
    'unit tests for touched files (*with a test framework*)',
    '`coverage-check` (*with coverage tooling*',
    '`e2e-generate` ran for user-facing changes',
    'lint on touched files',
    'self-review with no unresolved blocking findings',
    'the security pass with no blocking findings (**always applies**)',
    'not applicable, recommend adding',
  ]);
  inSection(CP, '### delivery readiness', '<closing line', [
    '<only the lines that apply',
    "- rollback: safe to revert alone? flag anything that isn't.",
    '- migrations: reversible and live-db safe?',
    '- config/secrets: safe defaults; nothing required-but-undocumented.',
    '- docs/contract:',
    '- breaking change / feature flag: called out.',
  ]);
  has(CP, [
    'on github, after creating or updating, read it back',
    'if it is still missing, report it — never loop',
    '**verify it stuck** (`gh pr view <url> --json labels`',
    'labels[]=ai-generated',
    'if none works, skip silently',
  ]);
});

test('verbosity: knowledge-base keeps the rules the shortening must not lose', () => {
  const KB = 'skills/knowledge-base/SKILL.md';
  has(KB, [
    // §1 on request
    'sets `knowledge.enabled: true` and, with no `type`, asks where right then (§2)',
    'say recording is off and how to turn it on',
    'while on, record it now through §6',
    // §2 exception to the plan gate
    'never a separate pause (a "turn on decision recording" request asks right then)',
    // §3
    'if nothing qualifies, record nothing and say so',
    // §4 ADR folder
    'leave its existing records as they are',
    // §6
    'same decision, more detail, no contradiction',
    'in the story flow, by the orchestrator at ship, never `fix-pr` during self-review',
    'choosing a connector is consent to publish sanitized entries',
    'in the main conversation, show the drafts first',
    'a subagent lists them in its report',
    // §7 no destination chosen lists the decisions
    '"nothing recorded — no knowledge base chosen yet", then list this story\'s decisions inline',
  ]);
  inSection(KB, '- **index.** one document named `decisions-index`', '- **publish**', [
    '(markdown when it takes markdown)',
    '`<title> — accepted — <stories> — <link or id>`',
    'superseded after with `superseded by <title>`',
  ]);
});
