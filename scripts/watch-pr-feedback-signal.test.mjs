/*
 * The feedback watcher must never read a failed GitHub call as a bot all-clear (#249).
 * `gh api` prints error bodies on stdout, so output alone proves nothing: exit 20 needs
 * both signal calls to succeed. Runs the real script with a fake `gh`: no network, no waits.
 * The fake returns rows already filtered, so the script's jq filters are not covered here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./watch-pr-feedback.sh', import.meta.url));
const BASH = process.platform === 'win32'
  ? process.env.CLAUDE_CODE_GIT_BASH_PATH || 'C:\\Program Files\\Git\\bin\\bash.exe'
  : 'bash';
const skip = process.platform === 'win32' && !existsSync(BASH) ? 'Git Bash is not installed' : false;

/*
 * The feedback and signal calls both read `pulls/<pr>/reviews`; only the signal one filters on APPROVED.
 * FAKE_FAIL names the signal call that prints an error body and fails.
 */
const FAKE_GH = `#!/usr/bin/env bash
fail() { echo '{"message":"API rate limit exceeded","status":"403"}'; exit 1; }
case "$1 $2" in
  "auth status") exit 0 ;;
  "repo view") echo "acme widgets"; exit 0 ;;
esac
case "$*" in
  *issues/7/reactions*) [ "\${FAKE_FAIL:-}" = reactions ] && fail; printf '%s' "\${FAKE_REACTION:-}" ;;
  *pulls/7/reviews*APPROVED*) [ "\${FAKE_FAIL:-}" = reviews ] && fail; printf '%s' "\${FAKE_APPROVAL:-}" ;;
  *pulls/7/comments*) printf '%s' "\${FAKE_COMMENT:-}" ;;
  *issues/7/comments*|*pulls/7/reviews*) ;;
  *) echo "unexpected gh call: $*" >&2; exit 2 ;;
esac
`;

function watch(fake = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'watch-signal-'));
  try {
    writeFileSync(join(dir, 'gh'), FAKE_GH);
    chmodSync(join(dir, 'gh'), 0o755);
    writeFileSync(join(dir, 'baseline'), '');
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
    const r = spawnSync(BASH, [SCRIPT, '7'], {
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        [pathKey]: `${dir}${delimiter}${process.env[pathKey]}`,
        BASELINE: join(dir, 'baseline'),
        SINCE: '2026-01-01T00:00:00Z',
        EXCLUDE_AUTHORS: '',
        WATCH_SCHEDULE: '0',
        SETTLE_SECONDS: '0',
        ...fake,
      },
    });
    assert.equal(r.error, undefined, `could not run the watcher: ${r.error}`);
    return r;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const call of ['reactions', 'reviews']) {
  test(`a failed ${call} call is not a bot all-clear`, { skip }, () => {
    const r = watch({ FAKE_FAIL: call });
    assert.equal(r.status, 0, `expected a quiet window, got ${r.status}: ${r.stderr}`);
    assert.match(r.stderr, /Completion signal could not be read/);
  });
}

test('a bot 👍 or approving review is still an all-clear', { skip }, () => {
  for (const fake of [{ FAKE_REACTION: '👍 by review[bot]' }, { FAKE_APPROVAL: 'approving review by review[bot]' }]) {
    const r = watch(fake);
    assert.equal(r.status, 20, r.stderr);
    assert.ok(r.stderr.includes(Object.values(fake)[0]), 'the signal must be shown');
  }
});

test('no signal is a quiet window, without a warning', { skip }, () => {
  const r = watch();
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /could not be read/);
});

test('a failed signal call does not hide new feedback', { skip }, () => {
  const row = 'inline\t42\treview[bot]\t2026-01-02T00:00:00Z\thttps://example.com/42';
  const r = watch({ FAKE_FAIL: 'reactions', FAKE_COMMENT: row });
  assert.equal(r.status, 10, r.stderr);
  assert.equal(r.stdout.trim(), row);
});
