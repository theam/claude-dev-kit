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

/*
 * Usage per step. `files` is [{ step, lines }] in claim order: a message id already
 * counted for an earlier file is skipped in later ones.
 */
export function usageBySteps(files, { variantOf } = {}) {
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
  }
  return out;
}

export function report(bySteps, table) {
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
      usd: est.unpriced.length ? null : est.total,
      unpriced: est.unpriced,
    });
  }
  return { rows, total, partial: unpricedAny };
}

export function formatReport({ rows, total, partial }) {
  const lines = ['| Step | Models | Tokens | Est. cost |', '|---|---|---|---|'];
  for (const r of rows) lines.push(`| ${r.step} | ${r.models.join(', ')} | ${formatCount(r.tokens)} | ${r.usd === null ? 'not priced' : formatUsd(r.usd)} |`);
  lines.push(`| **total** | | | **${formatUsd(total)}**${partial ? ' (priced models only)' : ''} |`);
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
  const r = report(usageBySteps(files, { variantOf: variantOfFor(table) }), table);
  return opts.json ? JSON.stringify(r, null, 2) + '\n' : formatReport(r);
}

if (isMain(import.meta.url)) {
  try { process.stdout.write(main(process.argv.slice(2))); } catch (e) {
    if (e instanceof InputError) { process.stderr.write(`replay-step-cost: ${e.message}\n`); process.exit(2); }
    throw e;
  }
}
