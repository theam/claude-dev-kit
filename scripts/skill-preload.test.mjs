/*
 * Skill preload (#214). Claude Code injects the full text of every skill an agent lists
 * under `skills:` when the agent starts, and that text is re-read on every API call. An
 * agent preloads only the skills it runs on every invocation (and the gate skills it
 * checks on every run); any other skill it runs is loaded at the step that needs it.
 * These are prompts, so the test pins the lists and the load phrases, and checks that no
 * kit skill an agent names is left neither preloaded, loaded at its step, nor explained.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const flat = (text) => text.toLowerCase().replace(/\s+/g, ' ');

const KIT_SKILLS = new Set([...readdirSync(join(ROOT, 'skills')), ...readdirSync(join(ROOT, 'codex', 'skills'))]);

/* What each agent preloads. Changing a list needs a reason in the PR (see #214). */
const PRELOAD = {
  'backlog-delegator': ['delegate-backlog'],
  'backlog-planner': ['plan-backlog'],
  'coding-agent': ['coverage-check', 'e2e-generate', 'pr-review'],
  'coverage-guardian': ['coverage-check'],
  'e2e-author': ['e2e-generate'],
  'issue-fetcher': ['issue-fetch'],
  'issue-updater': ['issue-update'],
  'plan-definer': ['plan-definition'],
  'pr-creator': ['create-pr'],
  'pr-fixer': ['fix-pr', 'coverage-check', 'e2e-generate'],
  'pr-reviewer': ['pr-review', 'coverage-check'],
  'security-reviewer': [],
};

/* Skills an agent loads at the step that needs them. */
const LOAD_AT_STEP = {
  'backlog-delegator': ['dev-kit-setup', 'pr-review', 'fix-pr'],
  'backlog-planner': ['dev-kit-setup', 'figma-fetch'],
  'coding-agent': ['dev-kit-setup', 'figma-fetch', 'knowledge-base', 'follow-ups'],
  'plan-definer': ['figma-fetch'],
};

/* Skills an agent names but never runs itself: a step subagent runs them, or they are another flow. */
const NAMED_NOT_RUN = {
  'backlog-delegator': ['work-story', 'plan-backlog'],
  'coding-agent': ['issue-fetch', 'create-pr', 'issue-update', 'fix-pr', 'replay-story', 'work-story', 'plan-backlog'],
  'plan-definer': ['plan-backlog'],
  'pr-fixer': ['create-pr'],
};

const parse = (agent) => {
  const rel = `agents/${agent}.md`;
  const match = read(rel).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(match, `${rel} has no frontmatter`);
  const [, front, body] = match;
  const skills = front.split('skills:')[1]?.match(/^ {2}- (.+)$/gm)?.map((l) => l.trim().slice(2)) ?? [];
  return { rel, skills, body };
};

const loads = (body, skill) => {
  const text = flat(body);
  return text.includes(`load the \`${skill}\` skill`) || new RegExp(`load the (\`[a-z-]+\` and )?\`${skill}\`( and \`[a-z-]+\`)? skills`).test(text);
};

test('every agent is listed', () => {
  const agents = readdirSync(join(ROOT, 'agents')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  assert.deepEqual(agents, Object.keys(PRELOAD).sort());
});

for (const [agent, expected] of Object.entries(PRELOAD)) {
  test(`${agent}: preloads only the skills it runs on every invocation`, () => {
    const { rel, skills } = parse(agent);
    assert.deepEqual(skills, expected, `${rel} preload changed: keep only skills run on every invocation (#214)`);
  });

  test(`${agent}: every kit skill it names is preloaded, loaded at its step, or not run by it`, () => {
    const { rel, skills, body } = parse(agent);
    for (const skill of LOAD_AT_STEP[agent] ?? []) {
      assert.ok(loads(body, skill), `${rel} must say "load the \`${skill}\` skill" at the step that runs it`);
    }
    const named = new Set([...body.matchAll(/`([a-z-]+)`/g)].map((m) => m[1]).filter((n) => KIT_SKILLS.has(n)));
    for (const skill of named) {
      const covered = skills.includes(skill) || loads(body, skill) || (NAMED_NOT_RUN[agent] ?? []).includes(skill);
      assert.ok(covered, `${rel} names \`${skill}\`, which is neither preloaded, loaded at its step, nor listed as run elsewhere`);
    }
  });
}

test('coding-agent reads the posting skills for reference and never loads them', () => {
  const text = flat(read('agents/coding-agent.md'));
  for (const phrase of [
    'read `skills/create-pr/skill.md`',
    'section 1 of `skills/issue-update/skill.md`',
    "don't load them as skills: `pr-creator` and `issue-updater` run them, you don't",
    'decision recording is off for this run when `--no-record-decisions` is given',
  ]) {
    assert.ok(text.includes(phrase), `agents/coding-agent.md is missing ${JSON.stringify(phrase)}`);
  }
  assert.ok(!loads(read('agents/coding-agent.md'), 'create-pr') && !loads(read('agents/coding-agent.md'), 'issue-update'));
});

test('fix-pr loads knowledge-base only when recording is on', () => {
  assert.ok(flat(read('skills/fix-pr/SKILL.md')).includes('when recording is on, load the `knowledge-base` skill first'));
});
