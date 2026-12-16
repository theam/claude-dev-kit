/*
 * Tests for the config lookup shared by session-cost and telemetry (#152): which folder's
 * .claude/dev-kit.json applies, and where the walk up stops. Zero-dep (node:test).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, symlinkSync } from 'node:fs';
import { join, parse } from 'node:path';
import { tmpdir } from 'node:os';
import { findConfigRoot, userHome } from './lib/repo-config.mjs';

/** Run `fn` in a temp dir with helpers to make folders and configs inside it. */
function sandbox(fn) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'dev-kit-config-')));
  const folder = (...p) => { const d = join(dir, ...p); mkdirSync(d, { recursive: true }); return d; };
  const config = (...p) => { writeFileSync(join(folder(...p, '.claude'), 'dev-kit.json'), '{}'); return join(dir, ...p); };
  try { fn({ dir, folder, config }); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('finds the config in the folder itself and in a parent, closest first', () => sandbox(({ folder, config }) => {
  const home = folder('home');
  const repo = config('home', 'repo');
  assert.equal(findConfigRoot(repo, home), repo);
  assert.equal(findConfigRoot(folder('home', 'repo', 'src', 'deep'), home), repo);
  const pkg = config('home', 'repo', 'packages', 'a');
  assert.equal(findConfigRoot(folder('home', 'repo', 'packages', 'a', 'src'), home), pkg);
}));

test('the home config is ignored on the way up, but used when run from the home', () => sandbox(({ folder, config }) => {
  const home = config('home');
  assert.equal(findConfigRoot(folder('home', 'projects', 'app'), home), null);
  assert.equal(findConfigRoot(home, home), home);
}));

test('never climbs past the home', () => sandbox(({ dir, folder, config }) => {
  config();
  const home = folder('home');
  assert.equal(findConfigRoot(home, home), null);
  assert.equal(findConfigRoot(folder('home', 'app'), home), null);
  assert.equal(findConfigRoot(folder('workspace', 'app'), home), dir, 'a folder outside the home keeps climbing');
}));

test('an empty HOME falls back to the account home, so the boundary stays', () => sandbox(({ folder, config }) => {
  const home = config('home');
  assert.equal(userHome(home, () => 'unused'), home);
  assert.equal(findConfigRoot(folder('home', 'app'), userHome('', () => home)), null);
  assert.equal(userHome('', () => { throw new Error('no such user'); }), '');
}));

test('the walk ends at the filesystem root', () => sandbox(({ dir, folder }) => {
  // In a child process: a synchronous endless loop can only be stopped from outside.
  const lib = new URL('./lib/repo-config.mjs', import.meta.url).href;
  const code = `import { findConfigRoot } from ${JSON.stringify(lib)};
    findConfigRoot(${JSON.stringify(parse(dir).root)}, ${JSON.stringify(folder('home'))});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
}));

test('with no home at all there is no boundary, and the current folder is not taken for it', () => sandbox(({ folder, config }) => {
  const repo = config('repo');
  const sub = folder('repo', 'src', 'deep');
  const before = process.cwd();
  process.chdir(sub); // an empty path resolves to the process's folder, so it must be on the way up
  try { assert.equal(findConfigRoot(sub, ''), repo); } finally { process.chdir(before); }
}));

test('stops at the repo boundary: .git as a folder or as a file', () => sandbox(({ folder, config }) => {
  const home = folder('home');
  const outer = config('outer');
  folder('outer', '.git');
  const nested = folder('outer', 'nested');
  folder('outer', 'nested', '.git');
  assert.equal(findConfigRoot(folder('outer', 'nested', 'src'), home), null);
  const worktree = folder('outer', 'worktree');
  writeFileSync(join(worktree, '.git'), 'gitdir: elsewhere\n');
  assert.equal(findConfigRoot(worktree, home), null);
  assert.equal(findConfigRoot(folder('outer', 'src'), home), outer, 'the repo root itself is checked');
  config('outer', 'nested');
  assert.equal(findConfigRoot(folder('outer', 'nested', 'src'), home), nested);
}));

test('symlinks resolve to the real folder, for the start and for the home', () => sandbox(({ dir, folder, config }) => {
  const home = config('home');
  const repo = config('repo');
  // 'junction' only matters on Windows, where it needs no extra privilege.
  symlinkSync(folder('repo', 'src'), join(dir, 'src-link'), 'junction');
  assert.equal(findConfigRoot(join(dir, 'src-link'), home), repo);
  symlinkSync(home, join(dir, 'home-link'), 'junction');
  assert.equal(findConfigRoot(folder('home', 'app'), join(dir, 'home-link')), null);
  assert.equal(findConfigRoot(join(dir, 'home-link', 'gone', 'x'), join(dir, 'home-link')), null, 'also from a deleted folder');
}));

test('the home is recognised whatever its casing, on a case-insensitive filesystem', (t) => sandbox(({ dir, folder, config }) => {
  const home = config('home');
  folder('home', 'app');
  if (!existsSync(join(dir, 'HOME'))) return t.skip('case-sensitive filesystem');
  assert.equal(findConfigRoot(join(dir, 'HOME', 'app'), home), null);
}));

test('a folder that no longer exists still resolves through its parents; no config gives null', () => sandbox(({ dir, folder, config }) => {
  const home = folder('home');
  const repo = config('repo');
  assert.equal(findConfigRoot(join(repo, 'gone', 'deeper'), home), repo);
  rmSync(join(repo, '.claude'), { recursive: true });
  folder('repo', '.git');
  assert.equal(findConfigRoot(join(dir, 'repo'), home), null);
}));
