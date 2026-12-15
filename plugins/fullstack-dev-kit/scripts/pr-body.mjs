#!/usr/bin/env node
/*
 * pr-body — build the description of a story PR, and check one before it is sent.
 *
 * create-pr writes only the free-text sections (a JSON file); this script adds every
 * fixed piece the model used to copy by hand: the AI badge, the title and section
 * headings, the closing line (#186), the Cost section (from session-cost.mjs) and the
 * AI footer. `check` confirms those pieces are in a body, and that no other closing
 * keyword would close a different issue; with `--fix` it adds each missing piece once
 * (and drops stray closing-keyword lines), re-checks once, and reports what is still
 * missing. Zero deps.
 *
 *   node <kit>/scripts/pr-body.mjs build --sections <file|-> [--issue <n>] [--partial]
 *        [--issue-url <url>] [--agent claude-code|codex|other] [--tiers <step>=<tier>,…]
 *        [--cost-file <file>]
 *        [--out <file>] [--cwd <dir>]
 *   node <kit>/scripts/pr-body.mjs check --body <file> [--issue <n>] [--partial]
 *        [--issue-url <url>] [--fix] [--cwd <dir>]
 *
 * Sections JSON: { key, title, summary, whatChanged, verified, notes, decisions,
 * deliveryReadiness?, templateSections?: [{ heading, body }] }. Text is inserted as is.
 * Exit codes: 0 ok · 1 check found something missing (after --fix: still missing) ·
 * 2 bad input (a missing section, an invalid --issue, …), named on stderr.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, isMain } from './lib/cli.mjs';

export const BADGE = '![AI-generated](https://img.shields.io/badge/%F0%9F%A4%96_AI--generated-Claude_Code_%C2%B7_fullstack--dev--kit-8A2BE2)';
export const FOOTER_LINES = [
  '🤖 Generated with [Claude Code](https://claude.com/claude-code) via the',
  'fullstack-dev-kit plugin. Plan approved by a human before implementation;',
  'human review still required before merge.',
];
export const FOOTER = FOOTER_LINES.join('\n');
export const SEPARATOR = '---';
/* The kit's headings, in order; every story PR has all of them. */
export const HEADINGS = [
  '### Summary',
  '### What changed',
  '### How it was verified',
  '### Notes for reviewers',
  '### Decisions recorded',
];
export const DELIVERY_HEADING = '### Delivery readiness';
export const COST_FAILED = 'Cost: not available — the cost script failed.';
export const NOT_PROVIDED = '_Not provided._';

const REQUIRED = [
  ['summary', HEADINGS[0]],
  ['whatChanged', HEADINGS[1]],
  ['verified', HEADINGS[2]],
  ['notes', HEADINGS[3]],
  ['decisions', HEADINGS[4]],
];
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
/* A GitHub closing keyword and the issue it closes (GitHub acts on these anywhere in a body). */
const KEYWORD_SRC = '\\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\\b:?\\s*(?:(?:[A-Za-z0-9_.-]+\\/[A-Za-z0-9_.-]+)?#|https?:\\/\\/[^\\s/]+\\/[^\\s/]+\\/[^\\s/]+\\/issues\\/)\\d+\\b';
const KEYWORD_LINE = new RegExp(`^\\s*${KEYWORD_SRC}\\s*$`, 'i');
const AGENTS = ['claude-code', 'codex', 'other'];
const HERE = dirname(fileURLToPath(import.meta.url));

export class InputError extends Error {}

const lf = (s) => String(s).replace(/\r\n?/g, '\n');
const oneLine = (s) => typeof s === 'string' && s.trim() !== '' && !/[\r\n]/.test(s);

/* The repo's GitHub `owner/name` from a remote URL (https, ssh, scp-style), or ''. */
export function repoFromRemote(url) {
  const m = /[:/]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(String(url || '').trim());
  return m ? `${m[1]}/${m[2]}` : '';
}

/*
 * The closing line (#186). GitHub as tracker and PR host: `Closes #<n>` (`Refs` when
 * partial), with `owner/name` when the tracker repo isn't the PR's repo or the PR's repo
 * is unknown. Anything else: `Issue: <url>`. `issue` comes from the caller (the story's
 * own key), never from issue or PR text.
 */
export function closingLine({ config = {}, origin = '', issue, partial = false, issueUrl } = {}) {
  const tracker = config.tracker || {};
  const host = config.prHost || 'github';
  if (tracker.type === 'github' && host === 'github') {
    if (!/^\d+$/.test(String(issue ?? ''))) throw new InputError('--issue must be the story\'s issue number (digits only)');
    const repo = tracker.repo;
    if (repo !== undefined && !REPO_RE.test(String(repo))) throw new InputError('tracker.repo in .claude/dev-kit.json must be owner/name');
    const sameRepo = !repo || (origin && origin.toLowerCase() === String(repo).toLowerCase());
    return `${partial ? 'Refs' : 'Closes'} ${sameRepo ? '' : repo}#${issue}`;
  }
  if (!/^https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!&+,;=%]+$/.test(String(issueUrl ?? ''))) {
    throw new InputError('--issue-url must be the tracker item\'s http(s) link (no spaces) for this tracker/host');
  }
  return `Issue: ${issueUrl}`;
}

/* Validate the sections JSON; returns it with line endings normalised. */
export function validateSections(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new InputError('sections must be a JSON object');
  if (!oneLine(raw.key)) throw new InputError('missing section: key (one line)');
  if (!oneLine(raw.title)) throw new InputError('missing section: title (one line)');
  const out = { key: raw.key.trim(), title: raw.title.trim() };
  for (const [name] of REQUIRED) {
    if (typeof raw[name] !== 'string' || raw[name].trim() === '') throw new InputError(`missing section: ${name}`);
    out[name] = lf(raw[name]).trim();
  }
  if (raw.deliveryReadiness !== undefined) {
    if (typeof raw.deliveryReadiness !== 'string') throw new InputError('deliveryReadiness must be a string');
    if (raw.deliveryReadiness.trim()) out.deliveryReadiness = lf(raw.deliveryReadiness).trim();
  }
  out.templateSections = [];
  if (raw.templateSections !== undefined) {
    if (!Array.isArray(raw.templateSections)) throw new InputError('templateSections must be an array of { heading, body }');
    for (const s of raw.templateSections) {
      if (!s || !oneLine(s.heading) || typeof s.body !== 'string') {
        throw new InputError('each templateSections item needs a one-line heading and a string body');
      }
      const heading = s.heading.trim().replace(/^#+\s*/, '');
      if ([...HEADINGS, DELIVERY_HEADING].some((h) => h.slice(4).toLowerCase() === heading.toLowerCase())) {
        throw new InputError(`templateSections: "${heading}" is a kit heading — put that text in the kit's section instead`);
      }
      out.templateSections.push({ heading, body: lf(s.body).trim() });
    }
  }
  return out;
}

/* Assemble the body. `cost` is the Cost text to insert verbatim ('' leaves it out). */
export function assemble(sections, { closing, cost = '' }) {
  const s = validateSections(sections);
  const parts = [BADGE, `## ${s.key}: ${s.title}`];
  for (const t of s.templateSections) parts.push(`### ${t.heading}\n\n${t.body || NOT_PROVIDED}`);
  REQUIRED.forEach(([name, heading]) => parts.push(`${heading}\n${s[name]}`));
  const costText = lf(cost).trim();
  if (costText) parts.push(costText);
  if (s.deliveryReadiness) parts.push(`${DELIVERY_HEADING}\n${s.deliveryReadiness}`);
  parts.push(closing);
  parts.push(`${SEPARATOR}\n${FOOTER}`);
  return `${parts.join('\n\n')}\n`;
}

/* Where the footer block starts (its `---` line), or -1. */
function footerAt(lines) {
  for (let i = lines.length - FOOTER_LINES.length; i >= 1; i--) {
    if (lines[i - 1] === SEPARATOR && FOOTER_LINES.every((l, j) => lines[i + j] === l)) return i - 1;
  }
  return -1;
}

/* A body's lines without any stray footer lines or a trailing `---` (a half-written footer). */
function withoutFooterFragments(lines) {
  const out = lines.filter((l) => !FOOTER_LINES.includes(l));
  while (out.length && (out[out.length - 1].trim() === '' || out[out.length - 1] === SEPARATOR)) out.pop();
  return out;
}

/*
 * Closing keywords that would close an issue other than through the expected line. Code
 * spans and fences are not exempt: a false positive is only reported, and a missed one
 * closes an issue nobody chose.
 */
function strayKeywords(lines, expectedClosing) {
  // Naming the issue this PR already closes is harmless; with `Refs` (or `Issue:`) any close is stray.
  const same = /^Closes (\S+)$/.exec(expectedClosing)?.[1].toLowerCase();
  const found = [];
  for (const line of lines) {
    if (line === expectedClosing) continue;
    for (const m of line.matchAll(new RegExp(KEYWORD_SRC, 'gi'))) {
      const ref = m[0].replace(/^[a-z]+:?\s*/i, '').toLowerCase();
      if (same && ref === same) continue;
      found.push(m[0]);
    }
  }
  return found;
}

/* What a body lacks: a list of names ('badge', a heading, 'closing line: …', 'footer'). */
export function checkBody(body, expectedClosing) {
  const lines = lf(body).split('\n');
  const missing = [];
  if (!lines.includes(BADGE)) missing.push('badge');
  let last = -1;
  for (const h of HEADINGS) {
    const at = lines.indexOf(h);
    if (at === -1) missing.push(h);
    else if (at < last) missing.push(`${h} (out of order)`);
    else last = at;
  }
  const foot = footerAt(lines);
  if (foot === -1) missing.push('footer');
  const before = (foot === -1 ? withoutFooterFragments(lines) : lines.slice(0, foot)).filter((l) => l.trim() !== '');
  if (before[before.length - 1] !== expectedClosing) missing.push(`closing line: ${expectedClosing}`);
  if (lines.filter((l) => l === expectedClosing).length > 1) missing.push(`closing line: ${expectedClosing} (more than one copy)`);
  for (const k of strayKeywords(lines, expectedClosing)) missing.push(`stray closing keyword: ${k}`);
  return missing;
}

/*
 * Add each missing piece once, in its canonical place. Never reorders or rewrites what
 * is there (a heading out of order stays reported). Returns { body, added }.
 */
export function fixBody(body, expectedClosing) {
  let lines = lf(body).replace(/\n+$/, '').split('\n');
  const added = [];
  const missing = checkBody(body, expectedClosing);

  if (missing.includes('footer')) {
    // Drop stray footer lines, and a trailing `---`, so the block isn't half-duplicated.
    lines = withoutFooterFragments(lines);
    lines.push('', SEPARATOR, ...FOOTER_LINES);
    added.push('footer');
  }
  if (missing.some((m) => m.startsWith('stray closing keyword') || m.startsWith('closing line'))) {
    // A line that is only a closing keyword is the script's to write (even for this issue; the exact line is
    // dropped below and written once); one inside prose or a code fence (a quoted commit, say) is never
    // rewritten and stays reported.
    let fenced = false;
    const kept = lines.filter((l) => {
      if (/^\s*(```|~~~)/.test(l)) fenced = !fenced;
      return fenced || l === expectedClosing || !KEYWORD_LINE.test(l);
    });
    if (kept.length < lines.length) added.push(`removed ${lines.length - kept.length} stray closing-keyword line(s)`);
    lines = kept;
  }
  if (missing.some((m) => m.startsWith('closing line'))) {
    // Every copy goes, wherever it sits: the one line is written once, right above the footer.
    lines = lines.filter((l) => l !== expectedClosing);
    const foot = footerAt(lines);
    let at = foot;
    while (at > 0 && lines[at - 1].trim() === '') at--;
    lines.splice(at, foot - at, '', expectedClosing, '');
    added.push(`closing line: ${expectedClosing}`);
  }
  for (const h of HEADINGS) {
    if (!missing.includes(h)) continue;
    // Before the next kit heading present, else before Cost / Delivery readiness / the closing line.
    const next = HEADINGS.slice(HEADINGS.indexOf(h) + 1).map((n) => lines.indexOf(n)).find((i) => i !== -1);
    let at = next;
    if (at === undefined) {
      const tail = lines.findIndex((l) => l === '### Cost' || l.startsWith('Cost: not available') || l === DELIVERY_HEADING);
      at = tail !== -1 ? tail : lines.lastIndexOf(expectedClosing);
      if (at === -1) at = footerAt(lines);
      if (at === -1) at = lines.length;
    }
    lines.splice(at, 0, h, NOT_PROVIDED, '');
    added.push(h);
  }
  if (missing.includes('badge')) {
    lines.unshift(BADGE, '');
    added.push('badge');
  }
  return { body: `${lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '')}\n`, added };
}

/* ---------- CLI ---------- */

const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', timeout: 10_000 });
  return r.status === 0 ? r.stdout.trim() : '';
};

function repoContext(cwd) {
  const root = git(cwd, 'rev-parse', '--show-toplevel') || cwd;
  let config = {};
  try { config = JSON.parse(readFileSync(join(root, '.claude', 'dev-kit.json'), 'utf8')) || {}; } catch { /* no config */ }
  return { root, config, origin: repoFromRemote(git(root, 'remote', 'get-url', 'origin')) };
}

/* The Cost text: --cost-file verbatim, else session-cost.mjs's output, else the failure line. */
function costText(opts, root) {
  if (opts['cost-file'] !== undefined) return readFileSync(opts['cost-file'], 'utf8');
  if (opts.agent !== undefined && !AGENTS.includes(opts.agent)) throw new InputError(`--agent must be one of ${AGENTS.join(', ')}`);
  if (typeof opts.tiers === 'string' && opts.tiers.startsWith('-')) throw new InputError('--tiers must be <step>=<tier>,…');
  // One `--tiers=<value>` argument, so the value can never be read as another option.
  const args = [join(HERE, 'session-cost.mjs'), '--cwd', root, ...(opts.agent ? ['--agent', opts.agent] : []),
    ...(typeof opts.tiers === 'string' ? [`--tiers=${opts.tiers}`] : [])];
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 60_000, cwd: root });
  // Never the error output: it can carry local paths (#177).
  if (r.error || r.status !== 0) return COST_FAILED;
  // A dropped --tiers pair (#195) is passed on, so the caller can report it: it names a step id only.
  for (const line of String(r.stderr || '').split('\n')) {
    if (/^session-cost: --tiers: dropped (?:"[a-z0-9-]{1,40}" \(not a tier\)|an unrecognised entry)$/.test(line)) process.stderr.write(`${line}\n`);
  }
  return r.stdout;
}

function main(argv) {
  const opts = parseArgs(argv, { flags: ['partial', 'fix'], InputError });
  const cmd = opts._[0];
  const { root, config, origin } = repoContext(opts.cwd || process.cwd());
  const closing = closingLine({ config, origin, issue: opts.issue, partial: !!opts.partial, issueUrl: opts['issue-url'] });

  if (cmd === 'build') {
    if (!opts.sections) throw new InputError('build needs --sections <file|->');
    let raw;
    try { raw = JSON.parse(readFileSync(opts.sections === '-' ? 0 : opts.sections, 'utf8')); } catch (e) {
      throw new InputError(`sections is not valid JSON (${e instanceof SyntaxError ? 'syntax error' : 'unreadable'})`);
    }
    validateSections(raw);
    const body = assemble(raw, { closing, cost: costText(opts, root) });
    if (opts.out) writeFileSync(opts.out, body);
    else process.stdout.write(body);
    return 0;
  }
  if (cmd === 'check') {
    if (!opts.body) throw new InputError('check needs --body <file>');
    let body = readFileSync(opts.body, 'utf8');
    let missing = checkBody(body, closing);
    if (missing.length && opts.fix) {
      const fixed = fixBody(body, closing);
      body = fixed.body;
      writeFileSync(opts.body, body);
      for (const a of fixed.added) process.stdout.write(a.startsWith('removed ') ? `${a}\n` : `added: ${a}\n`);
      missing = checkBody(body, closing); // one re-check, never a loop
      for (const m of missing) process.stdout.write(`still missing: ${m}\n`);
    } else {
      for (const m of missing) process.stdout.write(`missing: ${m}\n`);
    }
    if (!missing.length) process.stdout.write('ok\n');
    return missing.length ? 1 : 0;
  }
  throw new InputError('usage: pr-body.mjs build|check … (see the header of scripts/pr-body.mjs)');
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    const why = e instanceof InputError ? e.message : e?.code === 'ENOENT' ? 'a file it was given does not exist' : 'unexpected error';
    process.stderr.write(`pr-body: ${why}\n`);
    process.exitCode = 2;
  }
}
