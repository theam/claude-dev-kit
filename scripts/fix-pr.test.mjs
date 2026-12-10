/*
 * fix-pr is the playbook that resolves a PR's feedback; pr-fixer is its Claude Code
 * subagent. A subagent can't ask the user, and a caller saying the user agreed (or
 * relaying `--auto-approve`) is not the user's consent. So, running as a subagent,
 * fix-pr writes nothing to the PR host or tracker but its fix commits: it returns the
 * replies, the PR body update, and the proposed issues to its caller, which asks the user. `--auto-approve` lets it
 * post only when the user started the run in their own session. pr-fixer always runs
 * as a subagent, so it carries the rule unconditionally; pushing its fix commits is the
 * one write it keeps. A caller that is itself a subagent passes the content up unposted.
 * Phrase presence, not byte-identical prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const SKILL = 'skills/fix-pr/SKILL.md';
const AGENT = 'agents/pr-fixer.md';

// The text of one "## N. ..." step, up to the next step heading.
const step = (n) => {
  const text = read(SKILL);
  const start = text.indexOf(`\n## ${n}. `);
  assert.ok(start !== -1, `${SKILL} has no step ${n}`);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? undefined : end).toLowerCase();
};

test('fix-pr: running as a subagent, it returns replies instead of posting', () => {
  const answer = step(6);
  for (const phrase of [
    "running as a subagent, you can't get that confirmation",
    "is not the user's consent",
    'relaying `--auto-approve`',
    'write nothing to the pr host or tracker except pushing your fix commits',
    'thread resolution, review action, pr title/body/label edit, or issue',
    'a caller that is itself a subagent passes them up unposted',
    'return the exact replies',
    'the "decisions recorded" update',
    'posts only on their explicit confirmation',
  ]) {
    assert.ok(answer.includes(phrase), `${SKILL} step 6 is missing ${JSON.stringify(phrase)}`);
  }
  assert.ok(
    step(7).includes('running as a subagent, file none: return the proposed issues to your caller')
      && step(7).includes('placeholder for its issue link'),
    `${SKILL} step 7 still files deferred issues when running as a subagent`,
  );
  assert.ok(
    step(10).includes('proposed, not posted'),
    `${SKILL} step 10 does not report unposted replies as proposed`,
  );
});

test('fix-pr: --auto-approve is decided explicitly, not inherited from a caller', () => {
  const answer = step(6);
  assert.ok(
    !answer.includes('in `--auto-approve` pipeline runs, post them'),
    `${SKILL} step 6 still posts under any --auto-approve, including one a caller relays`,
  );
  assert.ok(
    answer.includes('`--auto-approve` run the user started in your own session'),
    `${SKILL} step 6 no longer limits --auto-approve posting to the user's own session`,
  );
});

test('pr-fixer: follows fix-pr and never posts itself', () => {
  const raw = read(AGENT);
  const frontmatter = raw.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatter, `${AGENT} has no frontmatter block`);
  assert.match(frontmatter[1], /^name: pr-fixer$/m);
  assert.match(frontmatter[1], /^\s+- fix-pr$/m, `${AGENT} no longer preloads the fix-pr skill`);
  assert.ok(raw.includes('playbook is the `fix-pr` skill'), `${AGENT} does not name the fix-pr skill as its playbook`);
  const body = raw.slice(frontmatter[0].length).toLowerCase();
  for (const phrase of [
    "you can't ask the user",
    'passing `--auto-approve`, is not their consent',
    'write nothing to the pr host or tracker except pushing your fix commits to the pr branch',
    'to your caller, which shows the user the exact content',
    'posts only on their explicit confirmation',
    'the proposed issues to your caller',
  ]) {
    assert.ok(body.includes(phrase), `${AGENT} is missing ${JSON.stringify(phrase)}`);
  }
  assert.ok(!body.includes('consent-first: show replies before posting'), `${AGENT} still assumes it can show replies to the user`);
});
