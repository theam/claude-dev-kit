/*
 * One marketplace name everywhere (#112). The three marketplace manifests must agree, and
 * the old name may appear only where it has a job: the live relay URL, telling old
 * installs apart, and explaining the move.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(ROOT, file), 'utf8');

const MAY_NAME_THE_OLD_ONE = new Set([
  '.claude-plugin/plugin.json', // its links redirect; forbid-version-file keeps feature PRs out of this file
  'CHANGELOG.md',
  'README.md', // how to move, troubleshooting
  'docs/decisions/distribution/marketplace-renamed-tam-dev-kit.md',
  'packages/create-dev-kit/README.md',
  'packages/create-dev-kit/index.mjs',
  'packages/create-dev-kit/old-name-install.mjs',
  'scripts/kit-name.test.mjs',
  'scripts/migration-hint.mjs',
  'scripts/migration-hint.test.mjs',
]);

test('every marketplace manifest is named tam-dev-kit', () => {
  for (const file of ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json', '.cursor-plugin/marketplace.json']) {
    assert.equal(JSON.parse(read(file)).name, 'tam-dev-kit', file);
  }
});

test('the old name is gone except where it is needed', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  const stale = files.filter((file) => !MAY_NAME_THE_OLD_ONE.has(file) &&
    /claude-dev-kit(?!-telemetry-relay)/.test(read(file)));
  assert.deepEqual(stale, []);
});

test('no install command or link uses the old repo', () => {
  for (const file of MAY_NAME_THE_OLD_ONE) {
    // The version file (see above), and files that say never to recreate the old repo or use its URL as test data.
    if (/^\.claude-plugin\/|^docs\/decisions\/|\.test\.mjs$|^CHANGELOG\.md$/.test(file)) continue;
    assert.doesNotMatch(read(file), /theam\/claude-dev-kit/, file);
  }
});
