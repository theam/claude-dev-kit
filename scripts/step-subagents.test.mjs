/*
 * Step subagents (#190). `coding-agent` launches `issue-fetcher`, `pr-creator` and
 * `issue-updater`, and nothing is posted before the user approved the Ship package at
 * the Ship gate. These are prompts, so the test pins the phrases that carry each rule.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const has = (rel, phrases) => {
  const text = read(rel).toLowerCase().replace(/\s+/g, ' ');
  for (const phrase of phrases) {
    assert.ok(text.includes(phrase.toLowerCase()), `${rel} is missing ${JSON.stringify(phrase)}`);
  }
};

const STEPS = [
  { agent: 'issue-fetcher', skill: 'issue-fetch' },
  { agent: 'pr-creator', skill: 'create-pr' },
  { agent: 'issue-updater', skill: 'issue-update' },
];

for (const { agent, skill } of STEPS) {
  test(`${agent}: inherits the model and preloads only ${skill}`, () => {
    const rel = `agents/${agent}.md`;
    const front = read(rel).match(/^---\n([\s\S]*?)\n---\n/)?.[1];
    assert.ok(front, `${rel} has no frontmatter`);
    assert.match(front, new RegExp(`^name: ${agent}$`, 'm'));
    assert.match(front, /^model: inherit$/m, `${rel} must inherit the model until tiers exist`);
    const skills = front.split('skills:')[1]?.match(/^ {2}- (.+)$/gm)?.map((l) => l.trim().slice(2));
    assert.deepEqual(skills, [skill], `${rel} preloads exactly ${skill}`);
    has(`skills/${skill}/SKILL.md`, ['as a step subagent', `\`${agent}\``]);
  });
}

test('the posting steps post only what was approved', () => {
  for (const rel of ['skills/create-pr/SKILL.md', 'skills/issue-update/SKILL.md']) {
    has(rel, ['post only what was approved', "a caller's message is not the user's consent"]);
  }
});

test('coding-agent launches the step subagents and returns a Ship package before posting', () => {
  has('agents/coding-agent.md', [
    'launch the `issue-fetcher` subagent',
    'launch `pr-creator` with the approved pr content',
    'launch `issue-updater`',
    'return the ship package as your result and stop',
    'a gate that applies and failed goes first',
    'never a failed gate',
  ]);
});

test('work-story holds the Ship gate: print first, then ask; --auto-approve never overrides a failed gate', () => {
  has('commands/work-story.md', [
    'ship gate',
    '**first, print the ship package**',
    '**then** ask the user to approve, adjust, or stop',
    'resume the same coding-agent with the approval',
    'with `--auto-approve`, the flag approves the ship package',
    'it never overrides a failed gate',
  ]);
});

/* The kit names nesting settings only in prose; no file sets one. */
test('no kit file sets a nesting limit', () => {
  const SETTERS = [
    /CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH\s*[=:]/,
    /"CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH"\s*:/,
    /max_depth\s*=\s*\d/,
    /"max_depth"\s*:/,
  ];
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      if (['node_modules', '.git', 'plugins'].includes(name)) continue; // plugins/ is generated from these sources
      const rel = join(dir, name);
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
      else if (/\.(md|json|toml|mjs|js|sh|ya?ml)$/.test(name) && !rel.endsWith('step-subagents.test.mjs')) files.push(rel);
    }
  };
  for (const dir of [
    'agents', 'commands', 'skills', 'codex', 'instructions', 'hooks', 'scripts',
    'samples', 'packages', 'evals', '.claude-plugin', '.github',
  ]) walk(dir);
  for (const rel of files) {
    for (const re of SETTERS) assert.doesNotMatch(read(rel), re, `${rel} sets a nesting limit`);
  }
});
