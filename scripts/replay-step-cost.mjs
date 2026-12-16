#!/usr/bin/env node
/*
 * replay-step-cost — a dev-only tool for measuring model tiers (#196, part of #189).
 * Not shipped in the bundle: teams use the PR's Cost section, which splits by model.
 *
 * Splits one Claude Code session's usage by story step: each subagent transcript is
 * attributed through the `agentType` in its `<agent>.meta.json` (only that field is read),
 * and the main transcript is `main`. Priced with the kit's dated table, like the Cost
 * section. Reads only usage, model ids and agentType — never prompts or tool output —
 * and sends nothing anywhere.
 *
 *   node scripts/replay-step-cost.mjs --transcript <session main .jsonl> [--json]
 *
 * Each step also gets its API call count and its first context: the prompt tokens (input
 * plus cache read and write) of the step's first call, which is what an agent starts with
 * (its system prompt, preloaded skills and launch prompt) and re-reads on every call (#214).
 *
 * A message that appears in more than one file is counted once, for the subagent that
 * made it (subagent files are read before the main transcript). Exit 2 on bad arguments.
 */
import { readFileSync, existsSync } from 'node:fs';
import { claudeUsage, claudeSubagentFiles, mergeUsage, emptyUsage, usageTotals, totalTokens } from './lib/session-usage.mjs';
import { loadPriceTable, variantOfFor, estimate, formatUsd, formatCount } from './lib/pr-cost.mjs';
import { parseArgs, isMain } from './lib/cli.mjs';

/* The kit's agents, by the step id they run (step ids as in model-defaults.json). */
export const AGENT_STEPS = {
  'coding-agent': 'work-story',
  'issue-fetcher': 'issue-fetch',
  'security-reviewer': 'security-review',
  'pr-fixer': 'fix-pr',
  'pr-creator': 'create-pr',
  'issue-updater': 'issue-update',
  'pr-reviewer': 'pr-review',
  'coverage-guardian': 'coverage-check',
  'e2e-author': 'e2e-generate',
};
const STEP_ORDER = ['main', 'work-story', 'issue-fetch', 'security-review', 'fix-pr', 'pr-review', 'coverage-check', 'e2e-generate', 'create-pr', 'issue-update', 'other'];

class InputError extends Error {}

/* The step a subagent ran, from its meta file's agentType; anything unknown is `other`. */
export function stepOf(agentType) {
  if (typeof agentType !== 'string') return 'other';
  const name = agentType.includes(':') ? agentType.slice(agentType.lastIndexOf(':') + 1) : agentType;
  return Object.prototype.hasOwnProperty.call(AGENT_STEPS, name) ? AGENT_STEPS[name] : 'other';
}

export function agentTypeOf(transcriptPath) {
  const meta = transcriptPath.replace(/\.jsonl$/, '.meta.json');
  try { return JSON.parse(readFileSync(meta, 'utf8'))?.agentType; } catch { return undefined; }
}

const messageKey = (o) => o?.message?.id || o?.requestId;
const promptTokens = (u) => ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']
  .reduce((n, k) => n + (Number.isFinite(u?.[k]) ? u[k] : 0), 0);

/*
 * Calls and first context of one transcript's kept lines: the distinct messages that
 * carry usage, and the prompt tokens of the first of them, with its timestamp.
 */
export function callShape(lines) {
  const keys = new Set();
  let first = null;
  for (const line of lines) {
    let o; try { o = JSON.parse(line); } catch { continue; }
    const u = o?.message?.usage || o?.usage;
    if (!u || typeof u !== 'object' || o?.message?.model === '<synthetic>') continue;
    const context = promptTokens(u);
    if (context === 0 && !(u.output_tokens > 0)) continue;
    keys.add(messageKey(o) ?? `anon:${keys.size}`);
    if (!first) first = { context, at: typeof o.timestamp === 'string' ? o.timestamp : null };
  }
  return { calls: keys.size, first };
}

/*
 * Usage per step. `files` is [{ step, lines }] in claim order: a message id already
 * counted for an earlier file is skipped in later ones. When `shapes` is given, it is
 * filled with each step's { calls, firstContext }: the calls of all its transcripts, and
 * the first context of its earliest-starting one.
 */
export function usageBySteps(files, { variantOf, shapes } = {}) {
  const claimed = new Set();
  const out = {};
  for (const { step, lines } of files) {
    const keep = [];
    const mine = new Set();
    for (const line of lines) {
      if (!line) continue;
      let o; try { o = JSON.parse(line); } catch { continue; }
      const k = messageKey(o);
      if (k && claimed.has(k) && !mine.has(k)) continue;
      if (k) mine.add(k);
      keep.push(line);
    }
    for (const k of mine) claimed.add(k);
    mergeUsage((out[step] ||= emptyUsage()), claudeUsage([keep], { variantOf }));
    if (shapes) {
      const { calls, first } = callShape(keep);
      const s = (shapes[step] ||= { calls: 0, firstContext: null, firstAt: undefined });
      s.calls += calls;
      const earlier = first && (s.firstContext === null || (first.at && s.firstAt && first.at < s.firstAt));
      if (earlier) { s.firstContext = first.context; s.firstAt = first.at; }
    }
  }
  return out;
}

export function report(bySteps, table, shapes = {}) {
  const rows = [];
  let total = 0;
  let unpricedAny = false;
  for (const step of STEP_ORDER) {
    const u = bySteps[step];
    if (!u || !Object.keys(u.models).length) continue;
    const est = estimate(u, table);
    total += est.total;
    if (est.unpriced.length) unpricedAny = true;
    rows.push({
      step,
      models: Object.keys(u.models).sort(),
      tokens: totalTokens(usageTotals(u)),
      calls: shapes[step]?.calls ?? null,
      firstContext: shapes[step]?.firstContext ?? null,
      usd: est.unpriced.length ? null : est.total,
      unpriced: est.unpriced,
    });
  }
  return { rows, total, partial: unpricedAny };
}

export function formatReport({ rows, total, partial }) {
  const n = (v) => (v === null || v === undefined ? '—' : formatCount(v));
  const lines = ['| Step | Models | Tokens | Calls | First context | Est. cost |', '|---|---|---|---|---|---|'];
  for (const r of rows) lines.push(`| ${r.step} | ${r.models.join(', ')} | ${formatCount(r.tokens)} | ${n(r.calls)} | ${n(r.firstContext)} | ${r.usd === null ? 'not priced' : formatUsd(r.usd)} |`);
  lines.push(`| **total** | | | | | **${formatUsd(total)}**${partial ? ' (priced models only)' : ''} |`);
  return lines.join('\n') + '\n';
}

function main(argv) {
  const opts = parseArgs(argv, { flags: ['json'], InputError });
  const main = opts.transcript;
  if (typeof main !== 'string' || !main.endsWith('.jsonl')) throw new InputError('--transcript <session main .jsonl> is required');
  if (!existsSync(main)) throw new InputError('the transcript file does not exist');
  const read = (p) => readFileSync(p, 'utf8').split('\n');
  const files = claudeSubagentFiles(main).map((p) => ({ step: stepOf(agentTypeOf(p)), lines: read(p) }));
  files.push({ step: 'main', lines: read(main) });
  const table = loadPriceTable();
  const shapes = {};
  const r = report(usageBySteps(files, { variantOf: variantOfFor(table), shapes }), table, shapes);
  return opts.json ? JSON.stringify(r, null, 2) + '\n' : formatReport(r);
}

if (isMain(import.meta.url)) {
  try { process.stdout.write(main(process.argv.slice(2))); } catch (e) {
    if (e instanceof InputError) { process.stderr.write(`replay-step-cost: ${e.message}\n`); process.exit(2); }
    throw e;
  }
}
