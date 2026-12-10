/*
 * The version-file guard. One case where the file changed (the script must
 * fail) and one where it did not (the script must pass), plus the release
 * exemption, which holds only for a branch in the same repository (#109).
 * The temp repo is the only place these commits exist.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { versionFileFromBuildScript } from './check-version-file.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'check-version-file.mjs');

function git(cwd, args) {
  const result = spawnSync(
    'git',
    ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', '-c', 'commit.gpgsign=false', ...args],
    { cwd, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
}

function repoWithVersionFile() {
  const dir = mkdtempSync(join(tmpdir(), 'version-file-'));
  const source = readFileSync(join(ROOT, 'scripts', 'build-codex-plugin.mjs'), 'utf8');
  const file = versionFileFromBuildScript(source);
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  mkdirSync(join(dir, dirname(file)), { recursive: true });
  writeFileSync(join(dir, 'scripts', 'build-codex-plugin.mjs'), source);
  writeFileSync(join(dir, file), '{"version":"0.0.1"}\n');
  writeFileSync(join(dir, 'README.md'), 'base\n');
  git(dir, ['init', '-b', 'main', '--template=']);
  git(dir, ['add', '.']);
  git(dir, ['commit', '-m', 'base']);
  return { dir, file };
}

/*
 * `event`: a pull_request payload to hand the script through GITHUB_EVENT_PATH, as
 * GitHub Actions does. Without one, the run is local. The CI run's own pull request
 * context never leaks in.
 */
function run(dir, base = 'main', { event } = {}) {
  const env = { ...process.env };
  for (const key of ['GITHUB_HEAD_REF', 'GITHUB_EVENT_NAME', 'GITHUB_EVENT_PATH']) delete env[key];
  if (event !== undefined) {
    const path = join(dir, '.git', 'event.json'); // removed with the repo, outside the work tree
    writeFileSync(path, typeof event === 'string' ? event : JSON.stringify(event));
    Object.assign(env, { GITHUB_EVENT_NAME: 'pull_request', GITHUB_EVENT_PATH: path });
  }
  return spawnSync(process.execPath, [SCRIPT, base], { cwd: dir, encoding: 'utf8', env });
}

const pullRequest = (head, base = 'owner/kit') => ({
  pull_request: { head: { repo: head === null ? null : { full_name: head } }, base: { repo: { full_name: base } } },
});

/* A release-shaped branch: chore/release-*, version changed, chore(release): subject. */
function releaseBranch(dir, file) {
  git(dir, ['checkout', '-b', 'chore/release-next']);
  writeFileSync(join(dir, file), '{"version":"0.0.2"}\n');
  git(dir, ['add', '.']);
  git(dir, ['commit', '-m', 'chore(release): 0.0.2']);
}

test('fails when the version file changed', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    git(dir, ['checkout', '-b', 'pr']);
    writeFileSync(join(dir, file), '{"version":"0.0.2"}\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'bump']);
    const result = run(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not set the version/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('passes when a release branch changes the version file', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    git(dir, ['checkout', '-b', 'chore/release-0.0.2']);
    writeFileSync(join(dir, file), '{"version":"0.0.2"}\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'chore(release): cut 0.0.2']);
    const result = run(dir);
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ignores a release subject that exists only on the base', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    git(dir, ['checkout', '-b', 'history']);
    writeFileSync(join(dir, 'README.md'), 'released\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'chore(release): cut 0.0.1']);
    git(dir, ['checkout', 'main']);
    git(dir, ['checkout', '-b', 'chore/release-spoof']);
    writeFileSync(join(dir, file), '{"version":"0.0.2"}\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'bump']);
    const result = run(dir, 'history');
    assert.notEqual(result.status, 0, result.stderr);
    assert.match(result.stderr, /does not set the version/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fails when the release commit subject is missing', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    git(dir, ['checkout', '-b', 'chore/release-0.0.2']);
    writeFileSync(join(dir, file), '{"version":"0.0.2"}\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'bump']);
    const result = run(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /chore\(release\):/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('passes when the version file did not change', () => {
  const { dir } = repoWithVersionFile();
  try {
    git(dir, ['checkout', '-b', 'pr']);
    writeFileSync(join(dir, 'README.md'), 'other\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'docs']);
    const result = run(dir);
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a fork PR claiming the release exemption fails (#109)', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    releaseBranch(dir, file);
    const result = run(dir, 'main', { event: pullRequest('someone/kit') });
    assert.notEqual(result.status, 0, 'a fork passed the release exemption');
    assert.match(result.stderr, /comes from a fork/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the same-repository release branch still passes on a pull_request event', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    releaseBranch(dir, file);
    const result = run(dir, 'main', { event: pullRequest('owner/kit') });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a pull_request event without a readable head repository counts as a fork', () => {
  const { dir, file } = repoWithVersionFile();
  try {
    releaseBranch(dir, file);
    for (const event of [pullRequest(null), { pull_request: {} }, 'not json']) {
      const result = run(dir, 'main', { event });
      assert.notEqual(result.status, 0, `passed with event ${JSON.stringify(event)}`);
      assert.match(result.stderr, /comes from a fork/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a fork PR that does not touch the version file still passes', () => {
  const { dir } = repoWithVersionFile();
  try {
    git(dir, ['checkout', '-b', 'pr']);
    writeFileSync(join(dir, 'README.md'), 'other\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-m', 'docs']);
    const result = run(dir, 'main', { event: pullRequest('someone/kit') });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
