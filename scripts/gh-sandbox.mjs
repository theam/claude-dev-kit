#!/usr/bin/env node
/*
 * gh-sandbox — a local stand-in for `gh`, for the #196 Ship check. Dev-only, not in the
 * bundle. Never touches the network: PRs, issues, comments, labels and assignees live in
 * $GH_SANDBOX_DIR/state.json, and every call is appended to $GH_SANDBOX_DIR/log.jsonl.
 *
 * Put it first on PATH as `gh` (ln -s <kit>/scripts/gh-sandbox.mjs <bin>/gh) in a clone
 * whose `origin` is a local bare repo. It covers the calls create-pr and issue-update make;
 * anything else fails with a "not available in this local sandbox" message.
 *
 *   GH_SANDBOX_DIR=<dir> [GH_SANDBOX_REPO=owner/name] gh <command> …
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const DIR = process.env.GH_SANDBOX_DIR;
if (!DIR) { process.stderr.write('GH_SANDBOX_DIR not set\n'); process.exit(2); }
const REPO = process.env.GH_SANDBOX_REPO || 'sandbox/dev-kit-ship-sandbox';
const ME = 'replay-bot';
const SF = join(DIR, 'state.json');
const st = existsSync(SF) ? JSON.parse(readFileSync(SF, 'utf8')) : { prs: [], issues: {}, labels: ['in-review', 'ai-generated'] };
const save = () => writeFileSync(SF, JSON.stringify(st, null, 2));

/* Options that take a value. */
const VAL = new Set(['--title', '-t', '--body', '-b', '--body-file', '-F', '--base', '-B', '--head', '-H', '--label', '-l',
  '--json', '--jq', '-q', '--repo', '-R', '--state', '-s', '--add-label', '--remove-label', '--add-assignee',
  '--remove-assignee', '--assignee', '-a', '--color', '-c', '--description', '--limit', '-L', '--template', '-T',
  '--milestone', '-m', '--reviewer', '-r', '--project', '-p', '--method', '-X', '--field', '-f', '--raw-field',
  '--input', '--hostname', '--search', '-S']);
const argv = process.argv.slice(2);
const pos = [];
const fl = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--') && a.includes('=')) { const [k, ...v] = a.split('='); (fl[k] ||= []).push(v.join('=')); }
  else if (VAL.has(a)) (fl[a] ||= []).push(argv[++i]);
  else if (a.startsWith('-') && a !== '-') (fl[a] ||= []).push(true);
  else pos.push(a);
}
const f1 = (...ks) => { for (const k of ks) if (fl[k]) return fl[k][fl[k].length - 1]; return undefined; };
const fall = (...ks) => ks.flatMap((k) => fl[k] || []).flatMap((v) => String(v).split(',')).map((s) => s.trim()).filter(Boolean);
const readBody = () => {
  const bf = f1('--body-file', '-F');
  if (bf === '-') { try { return readFileSync(0, 'utf8'); } catch { return ''; } }
  if (bf) return readFileSync(bf, 'utf8');
  const b = f1('--body', '-b');
  return b === undefined ? undefined : String(b);
};
const log = (extra) => appendFileSync(join(DIR, 'log.jsonl'), JSON.stringify({ t: new Date().toISOString(), argv, ...extra }) + '\n');
const fail = (msg, code = 1) => { log({ result: 'error', msg }); process.stderr.write(msg + '\n'); process.exit(code); };
const out = (obj) => {
  const fields = f1('--json');
  let o = obj;
  if (typeof fields === 'string') {
    const pick = (x) => Object.fromEntries(fields.split(',').map((k) => [k, x[k] ?? null]));
    o = Array.isArray(obj) ? obj.map(pick) : pick(obj);
  }
  const s = JSON.stringify(o);
  const jq = f1('--jq', '-q');
  if (typeof jq !== 'string') { process.stdout.write(s + '\n'); return; }
  try { process.stdout.write(execFileSync('jq', ['-r', jq], { input: s }).toString()); } catch { fail('gh sandbox: --jq failed (is jq installed?)'); }
};
/* Closing references, each with the repo it names (this sandbox's when it names none). */
const closing = (body) => {
  const refs = new Map();
  for (const m of (body || '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+([\w.-]+\/[\w.-]+)?#(\d+)/gi)) {
    const repo = m[1] || REPO;
    refs.set(`${repo}#${m[2]}`, { number: +m[2], repository: { nameWithOwner: repo } });
  }
  return [...refs.values()];
};
const git = (args) => { try { return execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const prView = (p) => ({
  number: p.number, url: `https://github.com/${REPO}/pull/${p.number}`, state: p.state, title: p.title, body: p.body,
  baseRefName: p.base, headRefName: p.head, isDraft: !!p.draft, labels: p.labels.map((name) => ({ name })),
  closingIssuesReferences: closing(p.body), files: p.files.map((path) => ({ path })), author: { login: ME },
});
const findPr = (sel) => {
  if (sel === undefined) { const h = git(['rev-parse', '--abbrev-ref', 'HEAD']); return st.prs.find((p) => p.head === h); }
  const m = String(sel).match(/(\d+)$/);
  return st.prs.find((p) => p.head === sel) || (m && st.prs.find((p) => p.number === +m[1]));
};
const issue = (n) => (Object.hasOwn(st.issues, String(n)) ? st.issues[n] : fail(`GraphQL: Could not resolve to an issue or pull request with the number of ${n}.`));
const issueView = (n, i) => ({
  number: +n, url: `https://github.com/${REPO}/issues/${n}`, title: i.title, body: i.body, state: i.state || 'OPEN',
  labels: i.labels.map((name) => ({ name })), assignees: i.assignees.map((login) => ({ login })),
  comments: i.comments.map((c) => ({ author: { login: ME }, body: c.body, createdAt: c.at })),
});
const addLabels = (list, names) => { for (const l of names) { if (!st.labels.includes(l)) fail(`'${l}' not found`); if (!list.includes(l)) list.push(l); } };

const [g, cmd, arg] = pos;
if (g === 'auth') { log({}); process.stdout.write(`github.com\n  ✓ Logged in to github.com account ${ME}\n`); }
else if (g === 'api' && /^user\b/.test(cmd || '')) { log({}); out({ login: ME }); }
else if (g === 'repo' && cmd === 'view') {
  log({});
  out({ nameWithOwner: REPO, name: REPO.split('/')[1], owner: { login: REPO.split('/')[0] }, url: `https://github.com/${REPO}`, visibility: 'PRIVATE', isPrivate: true, defaultBranchRef: { name: 'main' } });
}
else if (g === 'label' && cmd === 'create') { if (!st.labels.includes(arg)) st.labels.push(arg); save(); log({}); }
else if (g === 'label' && cmd === 'list') { log({}); out(st.labels.map((name) => ({ name }))); }
else if (g === 'pr' && cmd === 'create') {
  const body = readBody();
  const head = f1('--head', '-H') || git(['rev-parse', '--abbrev-ref', 'HEAD']);
  const base = f1('--base', '-B') || 'main';
  if (st.prs.find((p) => p.head === head && p.state === 'OPEN')) fail(`a pull request for branch "${head}" into branch "${base}" already exists`);
  const files = git(['diff', '--name-only', `origin/${base}...origin/${head}`]).split('\n').filter(Boolean);
  const p = { number: st.prs.length + 1, title: f1('--title', '-t'), body, base, head, draft: !!fl['--draft'], labels: [], files, state: 'OPEN' };
  addLabels(p.labels, fall('--label', '-l'));
  st.prs.push(p); save(); log({ body });
  process.stdout.write(`https://github.com/${REPO}/pull/${p.number}\n`);
}
else if (g === 'pr' && cmd === 'view') { const p = findPr(arg); log({}); if (!p) fail(`no pull requests found for branch "${arg ?? 'HEAD'}"`); out(prView(p)); }
else if (g === 'pr' && cmd === 'list') {
  const h = f1('--head', '-H');
  const s = String(f1('--state', '-s') || 'open').toUpperCase();
  log({}); out(st.prs.filter((p) => (!h || p.head === h) && (s === 'ALL' || p.state === s)).map(prView));
}
else if (g === 'pr' && cmd === 'edit') {
  const p = findPr(arg); if (!p) fail(`no pull request found for "${arg}"`);
  const body = readBody(); if (body !== undefined) p.body = body;
  const t = f1('--title', '-t'); if (t) p.title = t;
  addLabels(p.labels, fall('--add-label'));
  p.labels = p.labels.filter((l) => !fall('--remove-label').includes(l));
  save(); log({ body }); process.stdout.write(`https://github.com/${REPO}/pull/${p.number}\n`);
}
else if (g === 'issue' && cmd === 'create') {
  const n = String(Object.keys(st.issues).length + 1);
  st.issues[n] = { title: f1('--title', '-t'), body: readBody() ?? '', labels: [], assignees: [], comments: [] };
  save(); log({}); process.stdout.write(`https://github.com/${REPO}/issues/${n}\n`);
}
else if (g === 'issue' && cmd === 'view') { const i = issue(arg); log({}); out(issueView(arg, i)); }
else if (g === 'issue' && cmd === 'comment') {
  const i = issue(arg); const body = readBody();
  i.comments.push({ body, at: new Date().toISOString() }); save(); log({ body });
  process.stdout.write(`https://github.com/${REPO}/issues/${arg}#issuecomment-${1000 + i.comments.length}\n`);
}
else if (g === 'issue' && cmd === 'edit') {
  const i = issue(arg);
  addLabels(i.labels, fall('--add-label'));
  i.labels = i.labels.filter((l) => !fall('--remove-label').includes(l));
  const who = (a) => (a === '@me' ? ME : a);
  for (const a of fall('--add-assignee')) if (!i.assignees.includes(who(a))) i.assignees.push(who(a));
  i.assignees = i.assignees.filter((a) => !fall('--remove-assignee').map(who).includes(a));
  save(); log({}); process.stdout.write(`https://github.com/${REPO}/issues/${arg}\n`);
}
else fail(`gh sandbox: "${pos.join(' ')}" is not available in this local sandbox`);
