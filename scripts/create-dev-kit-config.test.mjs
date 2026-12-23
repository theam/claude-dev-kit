import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeRepoConfig, selectOption, TRACKER_OPTIONS, PR_HOST_OPTIONS } from '../packages/create-dev-kit/repo-config.mjs';

const existing = {
  tracker: { type: 'github', repo: 'acme/app', reviewState: false },
  prHost: 'github',
  stacks: ['node'],
  knowledge: { type: 'markdown', path: 'docs/decisions' },
  gates: { tests: 'npm test' },
  models: { default: 'inherit' },
};

test('rerunning setup with the same tracker keeps every tracker key and unrelated config', () => {
  assert.deepEqual(mergeRepoConfig(existing, { tracker: 'github', prHost: 'gitlab', figma: true }), {
    ...existing, prHost: 'gitlab', figma: true,
  });
});

test('changing tracker replaces old provider settings', () => {
  assert.deepEqual(mergeRepoConfig(existing, { tracker: 'linear', prHost: 'github' }), {
    ...existing, tracker: { type: 'linear' },
  });
});

test('None removes an existing tracker and is independent of the PR host choice', () => {
  const { tracker: _, ...withoutTracker } = existing;
  assert.deepEqual(mergeRepoConfig(existing, { tracker: null, prHost: 'github' }), withoutTracker);
});

test('Other / none removes an existing PR host and is independent of the tracker choice', () => {
  const { prHost: _, ...withoutHost } = existing;
  assert.deepEqual(mergeRepoConfig(existing, { tracker: 'github', prHost: null }), withoutHost);
});

test('None leaves no integration key in a fresh config', () => {
  assert.deepEqual(mergeRepoConfig({}, { tracker: null, prHost: null, figma: false }), { figma: false });
});

test('explicit None is distinct from Enter and unknown answers', () => {
  for (const [options, none, fallback] of [
    [TRACKER_OPTIONS, '5', 'jira'],
    [PR_HOST_OPTIONS, '4', 'github'],
  ]) {
    assert.equal(selectOption(options, none, fallback), null);
    assert.equal(selectOption(options, '1', fallback), fallback);
    assert.equal(selectOption(options, '', fallback), fallback);
    assert.equal(selectOption(options, 'bogus', fallback), fallback);
  }
});
