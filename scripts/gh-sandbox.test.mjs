import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'gh-sandbox.mjs');

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'gh-sandbox-'));
  const gh = (args, input) => spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8', cwd: dir, input, env: { ...process.env, GH_SANDBOX_DIR: dir, GH_SANDBOX_REPO: 'o/r' },
  });
  return { dir, gh };
}

test('refuses to run without GH_SANDBOX_DIR', () => {
  const env = { ...process.env }; delete env.GH_SANDBOX_DIR;
  const r = spawnSync(process.execPath, [SCRIPT, 'auth', 'status'], { encoding: 'utf8', env });
  assert.equal(r.status, 2);
});

test('the issue-update calls: comment, assignee and label are kept and read back', () => {
  const { gh } = sandbox();
  assert.equal(gh(['issue', 'create', '--title', 'T', '--body-file', '-'], 'B').stdout.trim(), 'https://github.com/o/r/issues/1');
  assert.equal(gh(['issue', 'comment', '1', '--body-file', '-'], 'hello').status, 0);
  assert.equal(gh(['issue', 'edit', '1', '--add-assignee', '@me', '--add-label', 'in-review']).status, 0);
  const v = JSON.parse(gh(['issue', 'view', '1', '--json', 'assignees,labels,comments']).stdout);
  assert.deepEqual(v.assignees, [{ login: 'replay-bot' }]);
  assert.deepEqual(v.labels, [{ name: 'in-review' }]);
  assert.equal(v.comments[0].body, 'hello');
});

test('the create-pr calls: a PR with its label and closing reference; a duplicate is refused', () => {
  const { dir, gh } = sandbox();
  writeFileSync(join(dir, 'body.md'), 'Summary\n\nCloses #1\n');
  const url = gh(['pr', 'create', '--head', 'feat/x', '--title', 'feat: x', '--body-file', 'body.md', '--label', 'ai-generated']).stdout.trim();
  assert.equal(url, 'https://github.com/o/r/pull/1');
  const v = JSON.parse(gh(['pr', 'view', url, '--json', 'title,labels,closingIssuesReferences']).stdout);
  assert.equal(v.title, 'feat: x');
  assert.deepEqual(v.labels, [{ name: 'ai-generated' }]);
  assert.deepEqual(v.closingIssuesReferences.map((c) => c.number), [1]);
  assert.notEqual(gh(['pr', 'create', '--head', 'feat/x', '--title', 'again', '--body', 'b']).status, 0);
  const log = readFileSync(join(dir, 'log.jsonl'), 'utf8').trim().split('\n');
  assert.ok(log.length >= 3);
});

test('an unknown label and an unsupported command fail', () => {
  const { gh } = sandbox();
  gh(['issue', 'create', '--title', 'T', '--body', 'B']);
  assert.notEqual(gh(['issue', 'edit', '1', '--add-label', 'nope']).status, 0);
  const r = gh(['pr', 'merge', '1']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /not available in this local sandbox/);
});

test('a closing reference to another repo keeps that repo', () => {
  const { gh } = sandbox();
  gh(['pr', 'create', '--head', 'feat/y', '--title', 't', '--body', 'Closes other/repo#1\nFixes #2']);
  const v = JSON.parse(gh(['pr', 'view', '1', '--json', 'closingIssuesReferences']).stdout);
  assert.deepEqual(v.closingIssuesReferences.map((c) => `${c.repository.nameWithOwner}#${c.number}`), ['other/repo#1', 'o/r#2']);
});
