/*
 * repo-config — find the consuming repo's `.claude/dev-kit.json` without `git`.
 * Shared by session-cost (when git can't answer) and telemetry. Zero-dep.
 */
import { existsSync, realpathSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

// Real paths with the on-disk casing, so a symlinked or differently cased home still compares
// equal. A folder that is gone is resolved from its closest existing parent.
function real(p) {
  const path = resolve(p);
  try { return realpathSync.native(path); } catch {
    const parent = dirname(path);
    return parent === path ? path : join(real(parent), basename(path));
  }
}

/** The user's home, taken from the account when `HOME` is empty; '' when neither gives one. */
export function userHome(home = homedir(), accountHome = () => userInfo().homedir) {
  if (home) return home;
  try { return accountHome() || ''; } catch { return ''; } // a container user may have no account
}

/**
 * The closest folder, from `cwd` up, that holds `.claude/dev-kit.json`, or null.
 * Stops at the repo boundary (a folder with `.git`), at the filesystem root, and before
 * the home: a stray `~/.claude/dev-kit.json` must not apply to every project. `cwd`
 * itself is always checked, even when it is the home.
 */
export function findConfigRoot(cwd, home = userHome()) {
  const homeDir = home ? real(home) : null; // '' is no home, not the current folder
  let dir = real(cwd);
  for (;;) {
    if (existsSync(join(dir, '.claude/dev-kit.json'))) return dir;
    const parent = dirname(dir);
    if (dir === homeDir || parent === homeDir || parent === dir || existsSync(join(dir, '.git'))) return null;
    dir = parent;
  }
}
