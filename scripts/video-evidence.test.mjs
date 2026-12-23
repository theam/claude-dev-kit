/*
 * The video-evidence contract is shared by the skill, the agent, the command, and
 * the portable playbook. A host that loads only one of them must still know the
 * step exists, where its setting lives, and that it never blocks a PR.
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const CALLERS = [
  'skills/video-evidence/SKILL.md',
  'agents/coding-agent.md',
  'commands/work-story.md',
  'codex/skills/work-story/SKILL.md',
];

test('video-evidence: the skill and every caller name the step and its setting', () => {
  for (const rel of CALLERS) {
    const text = read(rel);
    assert.ok(text.includes('video-evidence'), `${rel} is missing "video-evidence"`);
    assert.ok(text.includes('evidence.video'), `${rel} is missing "evidence.video"`);
  }
});

test('video-evidence: the agent loads the skill at the plan step, never preloads it (#214)', () => {
  const [, frontmatter, body] = read('agents/coding-agent.md').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.equal(frontmatter.includes('video-evidence'), false, 'video-evidence is optional: load it at its step');
  const plan = body.slice(body.indexOf('### 2. Plan'), body.indexOf('### 3. Implement'));
  assert.ok(plan.includes('load the `fullstack-dev-kit:video-evidence` skill'), 'the plan step does not load video-evidence');
});

test('video-evidence: the skill keeps its guardrails', () => {
  const skill = read('skills/video-evidence/SKILL.md').toLowerCase();
  for (const phrase of [
    'never a gate',
    'never a gif',
    'never claim an attachment',
    'never edit the committed tests',
    'never commit video files',
    '`ask`',
    '`always`',
    '`never`',
    'non-interactive',
    'libx264',
  ]) {
    assert.ok(skill.includes(phrase), `video-evidence skill is missing ${JSON.stringify(phrase)}`);
  }
});

test('video-evidence: create-pr carries the Video line and commits the setting on its own', () => {
  const createPr = read('skills/create-pr/SKILL.md');
  assert.match(createPr, /^- Video: /m);
  assert.match(createPr, /chore: <TICKET-KEY> set evidence\.video/);
});

test('video-evidence: the attached line is reachable after the hand-off', () => {
  const skill = read('skills/video-evidence/SKILL.md');
  assert.match(skill, /update the `Video:` line in the PR body to `attached`/);
});

test('video-evidence: setup documents the key and does not default it', () => {
  const setup = read('skills/dev-kit-setup/SKILL.md');
  const start = setup.indexOf('Optional top-level `evidence`');
  assert.ok(start >= 0, 'setup has no evidence section');
  const section = setup.slice(start, setup.indexOf('**Optional top-level', start + 1));
  assert.match(section, /evidence\.video/);
  assert.match(section, /not ask this in setup/i);
  assert.match(section, /not write it by default/i);
  const firstJson = setup.indexOf('```json');
  const example = setup.slice(firstJson, setup.indexOf('```', firstJson + 3));
  assert.equal(example.includes('"evidence"'), false);
});

test('video-evidence: brief never cuts the Video line or a pending hand-off (#227)', () => {
  const rules = read('instructions/verbosity.md');
  const neverCut = rules.slice(rules.indexOf('## Never cut'), rules.indexOf('## `brief`'));
  assert.ok(neverCut.includes('**How it was verified** (the test and gate results, the self-review and security pass included) with its `Video:` line'));
  assert.ok(neverCut.includes('a video clip pending attachment: its hand-off steps (`video-evidence`), in the final report'));
});

test('video-evidence: a replay run records no video', () => {
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    assert.ok(read(rel).includes('It records no video: the Evidence line is `Evidence: Video not offered (replay run)`'), `${rel} lets a replay run record video`);
  }
});

test('video-evidence: a new flow gets an after-only demo', () => {
  const skill = read('skills/video-evidence/SKILL.md');
  assert.ok(skill.includes('**new** when none does (an after-only **demo**)'), 'the skill does not tell a new flow from a changed one');
  assert.ok(skill.includes('`Evidence: Video offered — demo of <new flow> (…)`'), 'the Evidence line has no demo form');
  assert.ok(skill.includes('a new flow has none, so skip it (no base-branch worktree, no failing run)'), 'a new flow still records a "before"');
  assert.ok(skill.includes('a **Demo** heading per new flow'), 'the hand-off has no Demo heading');
  assert.match(skill, /^- `Video: attached \(before\/after\)`, `Video: attached \(demo\)`/m);
  for (const rel of ['agents/coding-agent.md', 'codex/skills/work-story/SKILL.md']) {
    assert.ok(read(rel).replace(/\s+/g, ' ').includes('(a new flow has none)'), `${rel} records a "before" for a new flow`);
  }
});

test('video-evidence: the GitLab token never reaches the command line', () => {
  const skill = read('skills/video-evidence/SKILL.md');
  assert.ok(skill.includes('`curl --header @- --form "file=@<clip>" "<gitlab>/api/v4/projects/<id>/uploads" <<< "PRIVATE-TOKEN: $GITLAB_TOKEN"`'), 'the upload does not pass the token header on stdin');
  assert.ok(skill.includes('a `mktemp` file created under `umask 077` (mode 0600), pass `--header @<file>`, and delete the file right after'), 'the fallback is not a private temp file');
  assert.doesNotMatch(skill, /(--header|-H) ["']?PRIVATE-TOKEN/, 'the token header is a curl argument');
});
