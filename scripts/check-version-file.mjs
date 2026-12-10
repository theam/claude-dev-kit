#!/usr/bin/env node
/*
 * Feature pull requests must not change the kit version file. Two branches
 * can both claim the same number, and the merge still applies cleanly.
 * The release job on the default branch owns the file.
 *
 * Which file: the manifest the build script reads when it aligns bundle
 * versions. Derived manifests are rewritten from that file, so this check
 * does not watch them. The npm package versions on its own.
 *
 *   node scripts/check-version-file.mjs <base-revision>
 *
 * Exits 1 when that file is in the diff against the base revision.
 * A release is the exception: branch chore/release-* in this repository
 * (not a fork) and a commit subject that starts with chore(release):. All
 * three are required. Feature branches and fork PRs stay blocked. The
 * release job (scripts/release.mjs, .github/workflows/release.yml) opens
 * exactly that: chore/release-next with a chore(release): X.Y.Z commit.
 *
 * Same repository: on a pull_request event the check reads the event
 * payload GitHub Actions writes to GITHUB_EVENT_PATH and compares the head
 * repository with the base repository. A payload without a head repository
 * (a deleted fork) counts as a fork. Outside a pull request event (a local
 * run) the branch is local, so it counts as the same repository.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function versionFileFromBuildScript(source) {
  const match = source.match(/join\(ROOT,\s*'([^']+)',\s*'plugin\.json'\)/);
  if (!match) {
    throw new Error('The build script does not name a version file. The check cannot tell which file the release job owns.');
  }
  return `${match[1]}/plugin.json`;
}

export function changedPaths(repo, base) {
  const result = spawnSync('git', ['diff', '--name-only', `${base}...HEAD`], {
    cwd: repo,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error((result.stderr || 'Could not read the diff against the base revision.').trim());
  }
  return result.stdout.split('\n').filter(Boolean);
}

export function commitSubjects(repo, base) {
  // Two dots: commits reachable from HEAD and not from base. Three dots is
  // symmetric, so a release subject already on the base would count here.
  const result = spawnSync('git', ['log', '--format=%s', `${base}..HEAD`], {
    cwd: repo,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error((result.stderr || 'Could not read commit subjects against the base revision.').trim());
  }
  return result.stdout.split('\n').filter(Boolean);
}

export function headBranch(repo) {
  if (process.env.GITHUB_HEAD_REF) return process.env.GITHUB_HEAD_REF;
  const result = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: repo,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error((result.stderr || 'Could not read the branch name.').trim());
  }
  return result.stdout.trim();
}

/*
 * Whether the pull request's head branch lives in the base repository.
 * Fails closed: a pull_request event whose payload can't be read, or has no
 * head repository, is treated as a fork.
 */
export function isSameRepoPullRequest(env = process.env) {
  if (!String(env.GITHUB_EVENT_NAME ?? '').startsWith('pull_request')) return true;
  try {
    const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const head = event.pull_request?.head?.repo?.full_name;
    const base = event.pull_request?.base?.repo?.full_name;
    return Boolean(head) && Boolean(base) && head === base;
  } catch {
    return false;
  }
}

// The release PR is the one place the version file changes. The branch
// must be chore/release-* in this repository, and a commit subject must
// start with chore(release):. All three are required.
//
// The person opening a pull request chooses the branch name and the commit
// subject, so those two only stop accidental version collisions. The release
// job pushes only to this repository, so a fork PR claiming the exemption is
// never legitimate. Merging stays a human decision.
export function isReleaseExemption({ branch, subjects, sameRepo }) {
  const releaseBranch = /^chore\/release-/.test(branch);
  const releaseCommit = subjects.some((subject) => subject.startsWith('chore(release):'));
  return sameRepo === true && releaseBranch && releaseCommit;
}

export function checkVersionFile({ repo, base, env = process.env }) {
  const source = readFileSync(join(repo, 'scripts', 'build-codex-plugin.mjs'), 'utf8');
  const file = versionFileFromBuildScript(source);
  const paths = changedPaths(repo, base);
  const touched = paths.includes(file);
  const sameRepo = isSameRepoPullRequest(env);
  const exempt = touched && isReleaseExemption({
    branch: headBranch(repo),
    subjects: commitSubjects(repo, base),
    sameRepo,
  });
  return { file, touched, exempt, sameRepo };
}

function baseRevision() {
  if (process.argv[2]) return process.argv[2];
  if (process.env.GITHUB_BASE_REF) return `origin/${process.env.GITHUB_BASE_REF}`;
  return 'upstream/main';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { file, touched, exempt, sameRepo } = checkVersionFile({ repo: process.cwd(), base: baseRevision() });
    if (touched && !exempt) {
      console.error(`${file} is in this pull request diff.`);
      if (!sameRepo) {
        console.error('This pull request comes from a fork (or its head repository could not be read). Release PRs only come from the release job in this repository, so the release exemption does not apply.');
      }
      console.error('Feature work does not set the version. Drop that file from the branch.');
      console.error('Instead: use a conventional PR title and commit subjects (fix:, feat:, feat!:) and add your entry under CHANGELOG.md [Unreleased].');
      console.error('The release job derives the version and opens the release PR (a chore/release-* branch in this repository with a chore(release): commit).');
      process.exit(1);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
