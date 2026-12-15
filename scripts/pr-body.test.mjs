/*
 * pr-body (#191): the PR description's fixed text — badge, headings, closing line, Cost
 * and AI footer — comes from scripts/pr-body.mjs, and `check` confirms it before the PR
 * is created (adding a missing piece once, re-checking once). Pins the script's output,
 * the check (footer missing included), the skill's no-Node grep commands against the
 * script's constants, and the skill's rules. Zero-dep (node:test).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  BADGE, FOOTER, FOOTER_LINES, HEADINGS, COST_FAILED, NOT_PROVIDED,
  assemble, checkBody, fixBody, closingLine, repoFromRemote, validateSections,
} from './pr-body.mjs';
import { FILE_SOURCES } from './lib/bundle-sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SKILL = readFileSync(join(ROOT, 'skills', 'create-pr', 'SKILL.md'), 'utf8');
const SCRIPT = join(HERE, 'pr-body.mjs');

const SECTIONS = {
  key: '#42',
  title: 'Filter payments by status',
  summary: 'Payments can be filtered by status.',
  whatChanged: '- Added a status filter',
  verified: '- Unit tests: pass',
  notes: '- None',
  decisions: '- Nothing to record',
};
const COST = '### Cost\n\n- model-x: 10 input · 5 output\n';

const GOLDEN = `${BADGE}

## #42: Filter payments by status

### Summary
Payments can be filtered by status.

### What changed
- Added a status filter

### How it was verified
- Unit tests: pass

### Notes for reviewers
- None

### Decisions recorded
- Nothing to record

### Cost

- model-x: 10 input · 5 output

Closes #42

---
${FOOTER}
`;

/* A throwaway git repo with its own .claude/dev-kit.json and `origin`. */
function sandbox(config, { origin = 'git@github.com:acme/shop.git' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-body-'));
  spawnSync('git', ['init', '-q', dir]);
  if (origin) spawnSync('git', ['-C', dir, 'remote', 'add', 'origin', origin]);
  if (config) {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'dev-kit.json'), JSON.stringify(config));
  }
  writeFileSync(join(dir, 'sections.json'), JSON.stringify(SECTIONS));
  return dir;
}
const GH = { tracker: { type: 'github' }, prHost: 'github' };
const run = (args, { script = SCRIPT, cwd } = {}) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd, timeout: 60_000 });

test('build: golden output for GitHub tracker and host', () => {
  const dir = sandbox(GH);
  try {
    writeFileSync(join(dir, 'cost.md'), COST);
    const r = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--cost-file', join(dir, 'cost.md'), '--cwd', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, GOLDEN);
    assert.deepEqual(checkBody(r.stdout, 'Closes #42'), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build: --out writes the file, and check passes on it', () => {
  const dir = sandbox(GH);
  try {
    writeFileSync(join(dir, 'cost.md'), COST);
    const out = join(dir, 'body.md');
    assert.equal(run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--cost-file', join(dir, 'cost.md'), '--out', out, '--cwd', dir]).status, 0);
    assert.equal(readFileSync(out, 'utf8'), GOLDEN);
    const c = run(['check', '--body', out, '--issue', '42', '--cwd', dir]);
    assert.equal(c.status, 0, c.stdout);
    assert.equal(c.stdout, 'ok\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('closing line: same repo, cross repo, partial, other trackers', () => {
  assert.equal(closingLine({ config: GH, origin: 'acme/shop', issue: '7' }), 'Closes #7');
  assert.equal(closingLine({ config: { ...GH, tracker: { type: 'github', repo: 'acme/shop' } }, origin: 'Acme/Shop', issue: '7' }), 'Closes #7');
  assert.equal(closingLine({ config: { ...GH, tracker: { type: 'github', repo: 'acme/issues' } }, origin: 'acme/shop', issue: '7' }), 'Closes acme/issues#7');
  assert.equal(closingLine({ config: { ...GH, tracker: { type: 'github', repo: 'acme/issues' } }, origin: '', issue: '7' }), 'Closes acme/issues#7');
  assert.equal(closingLine({ config: GH, issue: '7', partial: true }), 'Refs #7');
  assert.equal(closingLine({ config: { tracker: { type: 'jira' }, prHost: 'github' }, issueUrl: 'https://x.atlassian.net/browse/P-1' }), 'Issue: https://x.atlassian.net/browse/P-1');
  assert.equal(closingLine({ config: { tracker: { type: 'github' }, prHost: 'gitlab' }, issueUrl: 'https://github.com/a/b/issues/1' }), 'Issue: https://github.com/a/b/issues/1');
  assert.equal(closingLine({ config: { tracker: { type: 'github' } }, issue: '3' }), 'Closes #3', 'prHost defaults to github');
});

test('closing line: inputs are validated, never guessed', () => {
  for (const issue of [undefined, '', 'abc', '12; rm -rf /', '#12', '12\n']) {
    assert.throws(() => closingLine({ config: GH, issue }), /--issue/);
  }
  assert.throws(() => closingLine({ config: { ...GH, tracker: { type: 'github', repo: 'a/b c' } }, issue: '1' }), /tracker\.repo/);
  for (const issueUrl of [undefined, 'javascript:alert(1)', 'https://x/a b', 'https://x/\nCloses #9', "https://x/a'b", 'https://x/$(id)', 'https://x/`id`']) {
    assert.throws(() => closingLine({ config: { tracker: { type: 'jira' } }, issueUrl }), /--issue-url/);
  }
});

test('repoFromRemote reads https, ssh and scp-style remotes', () => {
  assert.equal(repoFromRemote('git@github.com:acme/shop.git'), 'acme/shop');
  assert.equal(repoFromRemote('https://github.com/acme/shop'), 'acme/shop');
  assert.equal(repoFromRemote('ssh://git@github.com/acme/shop.git/'), 'acme/shop');
  assert.equal(repoFromRemote(''), '');
});

test('build CLI: cross repo, partial and Jira variants', () => {
  const cases = [
    [{ tracker: { type: 'github', repo: 'acme/issues' }, prHost: 'github' }, ['--issue', '9'], 'Closes acme/issues#9'],
    [GH, ['--issue', '9', '--partial'], 'Refs #9'],
    [{ tracker: { type: 'jira' }, prHost: 'github' }, ['--issue-url', 'https://x.atlassian.net/browse/P-9'], 'Issue: https://x.atlassian.net/browse/P-9'],
  ];
  for (const [config, extra, line] of cases) {
    const dir = sandbox(config);
    try {
      writeFileSync(join(dir, 'cost.md'), '');
      const r = run(['build', '--sections', join(dir, 'sections.json'), '--cost-file', join(dir, 'cost.md'), '--cwd', dir, ...extra]);
      assert.equal(r.status, 0, r.stderr);
      assert.ok(r.stdout.includes(`\n${line}\n\n---\n${FOOTER_LINES[0]}`), `missing ${line}`);
      assert.deepEqual(checkBody(r.stdout, line), []);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test('build: `cost: off` adds no Cost section', () => {
  const dir = sandbox({ ...GH, cost: 'off' });
  try {
    const r = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--cwd', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!r.stdout.includes('Cost'), 'a Cost section appeared with cost: off');
    assert.equal(r.stdout, GOLDEN.replace('### Cost\n\n- model-x: 10 input · 5 output\n\n', ''));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build: a failing cost script gives the one "not available" line, never its error output', () => {
  const dir = sandbox(GH);
  const kit = mkdtempSync(join(tmpdir(), 'pr-body-kit-'));
  try {
    copyFileSync(SCRIPT, join(kit, 'pr-body.mjs'));
    mkdirSync(join(kit, 'lib'));
    copyFileSync(join(HERE, 'lib', 'cli.mjs'), join(kit, 'lib', 'cli.mjs'));
    writeFileSync(join(kit, 'session-cost.mjs'), "process.stderr.write('boom /home/someone/secret');\nprocess.exit(3);\n");
    const r = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--cwd', dir], { script: join(kit, 'pr-body.mjs') });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes(`\n${COST_FAILED}\n`));
    assert.ok(!r.stdout.includes('boom') && !r.stdout.includes('/home/'), 'error output leaked into the body');
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(kit, { recursive: true, force: true });
  }
});

test('build: section text is inserted literally', () => {
  const tricky = { ...SECTIONS, summary: '${process.env.HOME} `$(whoami)` {{x}} $&' };
  const body = assemble(tricky, { closing: 'Closes #42' });
  assert.ok(body.includes('### Summary\n${process.env.HOME} `$(whoami)` {{x}} $&\n'));
});

test('build: template sections go right after the title, kit headings stay', () => {
  const body = assemble({ ...SECTIONS, templateSections: [{ heading: '## What & why', body: 'Because.' }, { heading: 'Type', body: '' }] }, { closing: 'Closes #42' });
  const title = body.indexOf('## #42: Filter payments by status');
  const why = body.indexOf('### What & why\n\nBecause.');
  const type = body.indexOf(`### Type\n\n${NOT_PROVIDED}`);
  assert.ok(title < why && why < type && type < body.indexOf('### Summary'));
  assert.deepEqual(checkBody(body, 'Closes #42'), []);
});

test('build: a missing or invalid input exits 2 and names it', () => {
  const dir = sandbox(GH);
  try {
    for (const name of ['summary', 'whatChanged', 'verified', 'notes', 'decisions', 'key', 'title']) {
      writeFileSync(join(dir, 'bad.json'), JSON.stringify({ ...SECTIONS, [name]: '  ' }));
      const r = run(['build', '--sections', join(dir, 'bad.json'), '--issue', '42', '--cost-file', join(dir, 'sections.json'), '--cwd', dir]);
      assert.equal(r.status, 2, `${name}: ${r.stdout}`);
      assert.match(r.stderr, new RegExp(`missing section: ${name}`));
      assert.equal(r.stdout, '', 'a body was printed despite the error');
    }
    const notNumber = run(['build', '--sections', join(dir, 'sections.json'), '--issue', 'abc', '--cwd', dir]);
    assert.equal(notNumber.status, 2);
    assert.match(notNumber.stderr, /--issue must be/);
    const noIssue = run(['build', '--sections', join(dir, 'sections.json'), '--cwd', dir]);
    assert.equal(noIssue.status, 2);
    writeFileSync(join(dir, 'broken.json'), '{ not json');
    assert.equal(run(['build', '--sections', join(dir, 'broken.json'), '--issue', '1', '--cwd', dir]).status, 2);
    assert.throws(() => validateSections({ ...SECTIONS, templateSections: [{ heading: 'a\nb', body: '' }] }), /templateSections/);
    assert.throws(() => validateSections({ ...SECTIONS, key: 'a\nb' }), /key/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const WITHOUT_FOOTER = GOLDEN.slice(0, GOLDEN.indexOf('\n---\n') + 1);

test('check: a body without the footer fails, naming it; --fix restores it once and passes', () => {
  const dir = sandbox(GH);
  try {
    const file = join(dir, 'body.md');
    writeFileSync(file, WITHOUT_FOOTER);
    const c = run(['check', '--body', file, '--issue', '42', '--cwd', dir]);
    assert.equal(c.status, 1);
    assert.equal(c.stdout, 'missing: footer\n');
    assert.equal(readFileSync(file, 'utf8'), WITHOUT_FOOTER, 'check without --fix changed the file');
    const f = run(['check', '--body', file, '--issue', '42', '--fix', '--cwd', dir]);
    assert.equal(f.status, 0, f.stdout);
    assert.equal(f.stdout, 'added: footer\nok\n');
    assert.equal(readFileSync(file, 'utf8'), GOLDEN);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('check: a half-written footer is replaced, not duplicated', () => {
  const half = `${WITHOUT_FOOTER}\n---\n${FOOTER_LINES[0]}\n`;
  const { body, added } = fixBody(half, 'Closes #42');
  assert.deepEqual(added, ['footer']);
  assert.equal(body, GOLDEN);
});

test('check: a wrong keyword or a closing line after the footer is flagged and fixed', () => {
  const wrong = GOLDEN.replace('Closes #42', 'Fixes #42');
  assert.deepEqual(checkBody(wrong, 'Closes #42'), ['closing line: Closes #42']);
  const fixed = fixBody(wrong, 'Closes #42');
  assert.equal(fixed.body, GOLDEN, 'the wrong keyword line was kept beside the right one');

  const after = `${GOLDEN.replace('Closes #42\n\n', '')}\nCloses #42\n`;
  assert.deepEqual(checkBody(after, 'Closes #42'), ['closing line: Closes #42']);
  const moved = fixBody(after, 'Closes #42');
  assert.equal(moved.body, GOLDEN, 'the copy after the footer was kept');
});

test('check: a missing heading is flagged and added once in its place', () => {
  const noNotes = GOLDEN.replace('### Notes for reviewers\n- None\n\n', '');
  assert.deepEqual(checkBody(noNotes, 'Closes #42'), ['### Notes for reviewers']);
  const { body, added } = fixBody(noNotes, 'Closes #42');
  assert.deepEqual(added, ['### Notes for reviewers']);
  assert.ok(body.includes(`- Unit tests: pass\n\n### Notes for reviewers\n${NOT_PROVIDED}\n\n### Decisions recorded`));
  assert.deepEqual(checkBody(body, 'Closes #42'), []);

  const noDecisions = GOLDEN.replace('### Decisions recorded\n- Nothing to record\n\n', '');
  const d = fixBody(noDecisions, 'Closes #42');
  assert.ok(d.body.includes(`### Decisions recorded\n${NOT_PROVIDED}\n\n### Cost`));
});

test('check: everything missing is added, and an out-of-order heading stays reported', () => {
  const { body, added } = fixBody('Just some text.\n', 'Closes #42');
  assert.deepEqual(added, ['footer', 'closing line: Closes #42', ...HEADINGS, 'badge']);
  assert.deepEqual(checkBody(body, 'Closes #42'), []);

  const swapped = GOLDEN.replace('### Summary', '### TMP').replace('### What changed', '### Summary').replace('### TMP', '### What changed');
  assert.deepEqual(checkBody(swapped, 'Closes #42'), ['### What changed (out of order)']);
  const dir = sandbox(GH);
  try {
    const file = join(dir, 'body.md');
    writeFileSync(file, swapped);
    const f = run(['check', '--body', file, '--issue', '42', '--fix', '--cwd', dir]);
    assert.equal(f.status, 1, 'a miss left after one fix must fail');
    assert.equal(f.stdout, 'still missing: ### What changed (out of order)\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build: a closing line inside a section is a second copy; check flags it and --fix leaves one', () => {
  const dir = sandbox(GH);
  try {
    writeFileSync(join(dir, 'sections.json'), JSON.stringify({ ...SECTIONS, summary: `${SECTIONS.summary}\nCloses #42` }));
    writeFileSync(join(dir, 'cost.md'), COST);
    const r = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--cost-file', join(dir, 'cost.md'), '--cwd', dir]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(checkBody(r.stdout, 'Closes #42'), ['closing line: Closes #42 (more than one copy)']);
    const fixed = fixBody(r.stdout, 'Closes #42');
    assert.equal(fixed.body.split('\n').filter((l) => l === 'Closes #42').length, 1);
    assert.deepEqual(checkBody(fixed.body, 'Closes #42'), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('check: a closing line present but not last is moved, not copied', () => {
  const midBody = GOLDEN.replace('Closes #42\n\n', '').replace('### What changed', 'Closes #42\n\n### What changed');
  assert.deepEqual(checkBody(midBody, 'Closes #42'), ['closing line: Closes #42']);
  const fixed = fixBody(midBody, 'Closes #42');
  assert.equal(fixed.body, GOLDEN, 'the mid-body copy was kept beside the new one');
  assert.deepEqual(checkBody(fixed.body, 'Closes #42'), []);
});

test('check: a wrong number or a `Closes` on a partial delivery is dropped, not kept beside the right line', () => {
  const wrongNumber = GOLDEN.replace('Closes #42', 'Closes #41');
  assert.deepEqual(checkBody(wrongNumber, 'Closes #42'), ['closing line: Closes #42', 'stray closing keyword: Closes #41']);
  const fixed = fixBody(wrongNumber, 'Closes #42');
  assert.equal(fixed.body, GOLDEN);

  const partial = fixBody(GOLDEN, 'Refs #42');
  assert.equal(partial.body, GOLDEN.replace('Closes #42', 'Refs #42'));
  assert.deepEqual(checkBody(partial.body, 'Refs #42'), []);
});

test('check: a closing keyword anywhere in a section is reported; only keyword-only lines outside fences are dropped', () => {
  const inProse = GOLDEN.replace('- None', '- This also fixes #12.');
  assert.deepEqual(checkBody(inProse, 'Closes #42'), ['stray closing keyword: fixes #12']);
  const { body, added } = fixBody(inProse, 'Closes #42');
  assert.deepEqual(added, [], 'reported a removal that did not happen');
  assert.ok(body.includes('fixes #12'), 'prose was rewritten');
  assert.deepEqual(checkBody(body, 'Closes #42'), ['stray closing keyword: fixes #12'], 'a stray keyword in prose stays reported');
  const inCode = GOLDEN.replace('- None', '- The old body ended `Fixes #12`.\n```\nCloses #13\n```');
  assert.deepEqual(checkBody(inCode, 'Closes #42'), ['stray closing keyword: Fixes #12', 'stray closing keyword: Closes #13']);
  assert.ok(fixBody(inCode, 'Closes #42').body.includes('```\nCloses #13\n```'), 'a line inside a fence was dropped');
  for (const [text, hit] of [
    ['```x``` inline, then Fixes #5', 'Fixes #5'],
    ['\\`Fixes #6\\`', 'Fixes #6'],
    ['Fixes https://github.com/o/r/issues/7', 'Fixes https://github.com/o/r/issues/7'],
    ['Closes:#8', 'Closes:#8'],
  ]) assert.deepEqual(checkBody(GOLDEN.replace('- None', text), 'Closes #42'), [`stray closing keyword: ${hit}`], text);
  const own = GOLDEN.replace('- None', 'Resolves acme/other#5');
  assert.deepEqual(fixBody(own, 'Closes #42').body, GOLDEN.replace('- None\n', ''));
});

test('check: naming the issue this PR closes is fine, but not on a partial delivery', () => {
  const mention = GOLDEN.replace('- None', "- `Closes #42` won't close it on merge into a non-default base.");
  assert.deepEqual(checkBody(mention, 'Closes #42'), []);
  assert.deepEqual(checkBody(mention.replace('\nCloses #42\n', '\nRefs #42\n'), 'Refs #42'), ['stray closing keyword: Closes #42']);
  assert.deepEqual(checkBody(GOLDEN.replace('- None', 'fixes acme/shop#42'), 'Closes #42'), ['stray closing keyword: fixes acme/shop#42']);
});

test('build: a template section named like a kit heading, or a bad --agent, is rejected', () => {
  assert.throws(() => validateSections({ ...SECTIONS, templateSections: [{ heading: '## Summary', body: 'x' }] }), /kit heading/);
  const dir = sandbox(GH);
  try {
    const r = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--agent', 'cursor', '--cwd', dir]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--agent must be one of/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build: --agent other says in the Cost section that tiers were not applied (#195)', () => {
  const dir = sandbox(GH);
  try {
    const other = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--agent', 'other', '--tiers', 'create-pr=fast', '--cwd', dir]);
    assert.equal(other.status, 0, other.stderr);
    assert.ok(other.stdout.includes("### Cost\n\nNot available: the kit can't read this host's session transcript.\n- Tiers: not applied on this host; every step used the session's model.\n"));
    assert.deepEqual(checkBody(other.stdout, 'Closes #42'), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build: --tiers and --agent are handed to the cost script as given (#195)', () => {
  const dir = sandbox(GH);
  const kit = mkdtempSync(join(tmpdir(), 'pr-body-kit-'));
  try {
    copyFileSync(SCRIPT, join(kit, 'pr-body.mjs'));
    mkdirSync(join(kit, 'lib'));
    copyFileSync(join(HERE, 'lib', 'cli.mjs'), join(kit, 'lib', 'cli.mjs'));
    writeFileSync(join(kit, 'session-cost.mjs'), "const a = process.argv.slice(2); const v = (n) => a[a.indexOf(n) + 1];\nconst t = a.find((x) => x.startsWith('--tiers=')).slice(8);\nprocess.stderr.write('session-cost: --tiers: dropped \"fix-pr\" (not a tier)\\nsession-cost: /home/someone\\n');\nprocess.stdout.write(`### Cost\\n\\nagent=${v('--agent')} tiers=${t}\\n`);\n");
    const r = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--agent', 'codex', '--tiers', 'create-pr=fast,fix-pr=session', '--cwd', dir], { script: join(kit, 'pr-body.mjs') });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes('\nagent=codex tiers=create-pr=fast,fix-pr=session\n'));
    // A dropped-pair warning is passed on (it names only a step id); any other stderr is not.
    assert.match(r.stderr, /^session-cost: --tiers: dropped "fix-pr" \(not a tier\)$/m);
    assert.ok(!r.stderr.includes('/home/'), 'cost-script stderr leaked');
    const sneak = run(['build', '--sections', join(dir, 'sections.json'), '--issue', '42', '--tiers', '--agent=other', '--cwd', dir], { script: join(kit, 'pr-body.mjs') });
    assert.equal(sneak.status, 2);
    assert.match(sneak.stderr, /--tiers must be/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(kit, { recursive: true, force: true });
  }
});

test('check: CRLF bodies are read as LF', () => {
  assert.deepEqual(checkBody(GOLDEN.replace(/\n/g, '\r\n'), 'Closes #42'), []);
});

test('the script ships in the bundle', () => {
  assert.ok(FILE_SOURCES.some((f) => f.src.split(/[\\/]/).join('/') === 'scripts/pr-body.mjs'));
});

test('parity: the skill uses the script constants, in the layout and in the no-Node grep check', () => {
  const greps = [...SKILL.matchAll(/^grep -qxF '([^']*)' <body file>$/gm)].map((m) => m[1]);
  assert.deepEqual(greps, [BADGE, ...HEADINGS, '<closing line>', ...FOOTER_LINES]);
  const start = SKILL.indexOf(BADGE);
  const layout = SKILL.slice(start, SKILL.indexOf('```', start));
  let last = -1;
  for (const h of HEADINGS) {
    const at = layout.split('\n').indexOf(h);
    assert.ok(at > last, `layout lost or misordered ${h}`);
    last = at;
  }
  assert.ok(layout.includes(`---\n${FOOTER}\n`), 'layout footer differs from the script');
});

test('create-pr: build, check once, then create; the no-Node fallback runs the same check', () => {
  for (const phrase of [
    '**The body: you write the free text, a script adds the fixed text.**',
    'never typed by hand',
    'scripts/pr-body.mjs" build --sections',
    '--issue <number>',
    '--partial',
    '--issue-url <link to the tracker item>',
    '--agent codex',
    'never pad a section to get past it',
    '**Check before sending:**',
    'check --body <body file> --issue <number> --fix',
    'adds each missing piece once',
    're-checks once',
    'would close an issue nobody chose',
    'in a temp directory outside the repo',
    "goes in the kit's section instead",
    'no other line closes an issue',
    'open the PR anyway — never loop',
    'gh pr create --body-file <body file>',
    '`templateSections`',
    'every kit heading',
    '**Without Node**',
    'write the body by hand from the layout above',
    'Also confirm the closing line is the last line before the `---` above the footer',
    'add the missing line once',
    'run the commands once more',
    "`pr-body.mjs` writes this line",
    'run `check --fix` on it before `gh pr edit',
    '--cost-file <file>',
  ]) assert.ok(SKILL.includes(phrase), `create-pr lost: ${phrase}`);
});
