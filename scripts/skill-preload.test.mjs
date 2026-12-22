/*
 * Skill preload (#214). Claude Code injects the full text of every skill an agent lists
 * under `skills:` when the agent starts, and re-reads it on every API call. An agent
 * preloads only the skills it runs on every invocation; any other skill it runs is loaded
 * at the step that needs it. These are prompts, so the test pins the lists and the load
 * phrases, and fails if an agent names a kit skill it has no way to get.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');
const flat = (text) => text.toLowerCase().replace(/\s+/g, ' ');

const KIT_SKILLS = new Set(['skills/', 'codex/skills/'].flatMap((dir) => readdirSync(new URL(dir, ROOT))));

/*
 * preload: run on every invocation. atStep: loaded once, by the step that needs it
 * (coding-agent's step numbers are in CODING_AGENT_STEPS).
 * notRun: named, but a subagent runs it or it is another flow.
 */
const AGENTS = {
  'backlog-delegator': {
    preload: ['delegate-backlog'],
    atStep: ['dev-kit-setup', 'pr-review', 'fix-pr'],
    notRun: ['work-story', 'plan-backlog'],
  },
  'backlog-planner': { preload: ['plan-backlog'], atStep: ['dev-kit-setup', 'figma-fetch'] },
  'coding-agent': {
    preload: ['issue-fetch', 'coverage-check', 'e2e-generate', 'pr-review'],
    atStep: ['dev-kit-setup', 'figma-fetch', 'knowledge-base', 'code-graph', 'fix-pr', 'create-pr', 'issue-update', 'follow-ups'],
    notRun: ['replay-story', 'work-story', 'plan-backlog'],
  },
  'coverage-guardian': { preload: ['coverage-check'] },
  'e2e-author': { preload: ['e2e-generate'] },
  'plan-definer': { preload: ['plan-definition'], atStep: ['figma-fetch'], notRun: ['plan-backlog'] },
  'pr-fixer': { preload: ['fix-pr', 'coverage-check', 'e2e-generate'], notRun: ['create-pr'] },
  'pr-reviewer': { preload: ['pr-review', 'coverage-check'] },
  'security-reviewer': { preload: [] },
};

const CODING_AGENT_STEPS = {
  'dev-kit-setup': 1,
  'figma-fetch': 1,
  'knowledge-base': 1,
  'code-graph': 2,
  'fix-pr': 5,
  'create-pr': 6,
  'issue-update': 7,
  'follow-ups': 8,
};

const parse = (agent) => {
  const match = read(`agents/${agent}.md`).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(match, `agents/${agent}.md has no frontmatter`);
  const list = match[1].match(/^skills:\n((?: {2}- .+\n?)*)/m)?.[1] ?? '';
  return { skills: [...list.matchAll(/- (\S+)/g)].map((m) => m[1]), body: match[2] };
};

/*
 * How many times the text says to load the skill; "never load" and "don't load" don't count.
 * Only the full plugin name counts: a bare name loads the repo's own skill when it has one.
 */
const loads = (text, skill) =>
  [...flat(text).matchAll(
    new RegExp(`(?<!never |don't )load the (\`[a-z0-9:-]+\` and )?\`fullstack-dev-kit:${skill}\`( and \`[a-z0-9:-]+\`)? skills?\\b`, 'g'),
  )].length;

/* The text of coding-agent's step `n`, up to the next step or section. */
const step = (n) => {
  const part = parse('coding-agent').body.split(/^#{2,3} /m).find((s) => s.startsWith(`${n}. `));
  assert.ok(part, `coding-agent has no step ${n}`);
  return part;
};

test('every agent is listed', () => {
  const files = readdirSync(new URL('agents/', ROOT)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  assert.deepEqual(files.sort(), Object.keys(AGENTS).sort());
});

for (const [agent, { preload, atStep = [], notRun = [] }] of Object.entries(AGENTS)) {
  test(`${agent}: preloads only what it runs every time and loads the rest at its step`, () => {
    const { skills, body } = parse(agent);
    // Full names: a bare one preloads the repo's own skill when it has one with that name.
    assert.deepEqual(skills, preload.map((s) => `fullstack-dev-kit:${s}`), `agents/${agent}.md: preload only skills run on every invocation, by full name (#214)`);
    for (const skill of atStep) {
      assert.equal(loads(body, skill), 1, `agents/${agent}.md must say "load the \`fullstack-dev-kit:${skill}\` skill" once, at the step that runs it`);
    }
    const named = new Set([...body.matchAll(/`(?:fullstack-dev-kit:)?([a-z0-9-]+)`/g)].map((m) => m[1]).filter((n) => KIT_SKILLS.has(n)));
    for (const skill of named) {
      assert.ok(
        [...preload, ...atStep, ...notRun].includes(skill),
        `agents/${agent}.md names \`${skill}\`, which is neither preloaded, loaded at its step, nor listed as run elsewhere`,
      );
    }
  });
}

test('coding-agent reads the config before it loads any skill', () => {
  const context = flat(step(1));
  const config = context.indexOf('first, on its own, read `.claude/dev-kit.json`');
  assert.ok(config >= 0, 'step 1 does not read the config first');
  assert.ok(context.indexOf('load the `fullstack-dev-kit:') > config, 'step 1 loads a skill before reading the config');
});

test('coding-agent loads knowledge-base only when recording is on, and still reports when it is off', () => {
  const context = flat(step(1));
  for (const phrase of [
    'decide it once, here; after this only the user changes it',
    'it is off for this run with `--no-record-decisions`, in a replay run, or when the config has `knowledge.enabled: false` and `--record-decisions` wasn\'t given',
    'otherwise it is on, even with no `knowledge` key',
    '**on:** load the `fullstack-dev-kit:knowledge-base` skill',
    "**off:** don't load it",
    'related decisions: not checked — decision recording is off',
    'listed inline',
    'sanitize any decision text in the pr or the tracker comment per `instructions/knowledge-sanitizing.md`',
  ]) {
    assert.ok(context.includes(phrase), `step 1 is missing ${JSON.stringify(phrase)}`);
  }
});

test('coding-agent loads each skill at its own step, never earlier', () => {
  // The per-agent test allows one load in the whole body, so finding it here rules out any other place.
  assert.deepEqual(Object.keys(CODING_AGENT_STEPS).sort(), [...AGENTS['coding-agent'].atStep].sort());
  for (const [skill, n] of Object.entries(CODING_AGENT_STEPS)) {
    assert.equal(loads(step(n), skill), 1, `coding-agent must load \`${skill}\` in step ${n}`);
  }
  assert.ok(flat(parse('coding-agent').body).includes('at the step below that calls for it: once, and never earlier'));
  assert.ok(flat(step(6)).includes('with steps 4 and 5 finished, load the `fullstack-dev-kit:create-pr` skill'));
  assert.ok(flat(step(7)).includes('once the pr exists, load the `fullstack-dev-kit:issue-update` skill'));
});

test('fix-pr loads knowledge-base only when recording is on, and is told the state of the run', () => {
  const fix = flat(read('skills/fix-pr/SKILL.md'));
  assert.equal([...fix.matchAll(/(?<!never |don't )load (the |the kit's )?`[a-z0-9:-]*knowledge-base`/g)].length, 1, 'fix-pr must load knowledge-base once, at its record step');
  // Shared with hosts that have no plugin namespace, so it names the skill both ways.
  for (const phrase of [
    'use the recording state your caller gives you (a story run\'s flag counts). if there is none, recording is on unless `knowledge.enabled` is `false` in `.claude/dev-kit.json`',
    "when it is on, load the kit's `knowledge-base` skill first (`fullstack-dev-kit:knowledge-base` on claude code)",
    "with recording off, don't load it: that section says recording is off and lists these decisions inline in your own words",
    'any decision text in it or in a reply is sanitized',
  ]) {
    assert.ok(fix.includes(phrase), `fix-pr is missing ${JSON.stringify(phrase)}`);
  }
  assert.ok(flat(step(5)).includes('telling it whether decision recording is on or off for this run'));
  assert.ok(flat(step(3)).includes("root cause and recording is on, record it"));
  assert.ok(flat(step(2)).includes("after approval, when recording is on, record the plan's decisions"));
  assert.ok(flat(read('skills/knowledge-base/SKILL.md')).includes('when your caller says recording is on or off for this run, use that, not the config'));
});

test('coding-agent fixes findings with the fix-pr rules when pr-fixer does not, without its PR steps', () => {
  const review = flat(step(5));
  for (const phrase of [
    "in a replay run, or when `pr-fixer` can't be launched, load the `fullstack-dev-kit:fix-pr` skill",
    'ledger, verdict, fix and re-verify rules (re-run the step 4 gates the fixes affect, the security pass always)',
    'no pr check, push, reply or issue filing, and no commit in a replay run',
  ]) {
    assert.ok(review.includes(phrase), `step 5 is missing ${JSON.stringify(phrase)}`);
  }
});

test('a story\'s self-review fixes findings with no PR yet, and every other run still needs one (#247)', () => {
  const fixPr = flat(read('skills/fix-pr/SKILL.md'));
  const fixer = flat(parse('pr-fixer').body);
  // The caller says there is no PR yet; the fixer accepts that only from a self-review.
  for (const [where, text, phrases] of [
    ['coding-agent step 5', flat(step(5)), ['that this is a self-review with no pr yet', 'any item it deferred']],
    ['codex work-story', flat(read('codex/skills/work-story/SKILL.md')), ['tell it this is a self-review with no pr yet', 'any item it deferred']],
    ['fix-pr', fixPr, [
      "**exception: a story's self-review.** when the caller says there is no pr yet",
      "don't read feedback from the pr host, push, reply, file issues or run the watcher",
      'the decision record and the security pass included',
      'return the deferred items to the caller',
      // The rule itself stays.
      "**no pr for the branch** → there's nothing to fix",
      '**closed / merged** → **stop.',
    ]],
    ['pr-fixer', fixer, [
      "**exception: a story's self-review.** when the caller says there is no pr yet",
      'no push, reply, issue filing or watcher',
      'return the deferred items to the caller',
      'no pr for the branch → that\'s `create-pr`, not this',
    ]],
  ]) {
    for (const phrase of phrases) assert.ok(text.includes(phrase), `${where} is missing ${JSON.stringify(phrase)}`);
  }
});
