#!/usr/bin/env node
/*
 * pr-credit — print the AI badge and the AI footer's opening line for the PR that
 * create-pr is opening, naming the harness that ran the story and, when known, the model.
 *
 *   node <kit>/scripts/pr-credit.mjs [--agent claude-code|codex|other] [--cwd <dir>]
 *
 * Prints the badge, an empty line, and the footer line. Without `--agent`, the harness
 * comes from the session id variables the host sets; anything else is "AI agent".
 * The model is read from this session's transcript, found only by its id: a guessed
 * transcript could name another session's model. `cost: off` in .claude/dev-kit.json
 * keeps models out of the PR, so it leaves the model out here too.
 * Nothing is sent anywhere. Always exits 0: without a model, only the harness is named.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { findClaudeSession, findCodexSession, sessionUsage } from './lib/session-usage.mjs';
import { findConfigRoot } from './lib/repo-config.mjs';
import { MODEL_SUFFIX, MODES } from './lib/pr-cost.mjs';

const HARNESSES = {
  'claude-code': { name: 'Claude Code', link: '[Claude Code](https://claude.com/claude-code)' },
  codex: { name: 'Codex', link: '[Codex](https://openai.com/codex)' },
};
const UNKNOWN_HARNESS = { name: 'AI agent', link: 'an AI agent' };

/** The harness id, or undefined. CODEX_HOME is no signal: people export it everywhere. */
export function harnessOf(agent, env) {
  if (agent !== undefined) return Object.hasOwn(HARNESSES, agent) ? agent : undefined;
  if (env.CLAUDECODE || env.CLAUDE_CODE_SESSION_ID) return 'claude-code';
  return env.CODEX_THREAD_ID ? 'codex' : undefined;
}

/*
 * A host lets people set any string as the model (a path, a cloud ARN, an @-mention), and
 * the PR body can be public. Checked by format only, so new models need no change here.
 */
const SAFE_MODEL = /^(?!www\.)[A-Za-z0-9][A-Za-z0-9.-]{0,63}$/i; // GitHub links a bare `www.`

/** The id without its date or `[1m]` suffix, or undefined when it isn't safe to print. */
export function safeModel(id) {
  let model = String(id ?? '');
  while (MODEL_SUFFIX.test(model)) model = model.replace(MODEL_SUFFIX, '');
  return SAFE_MODEL.test(model) && model !== 'unknown' ? model : undefined; // `unknown`: the parser's own placeholder
}

/** The model that wrote the most output in the session and its subagents, or undefined. */
export function mainModel(usage) {
  const output = new Map();
  for (const [id, m] of Object.entries(usage.models)) {
    const model = safeModel(id);
    output.set(model, (output.get(model) || 0) + m.output);
  }
  return [...output].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** The two lines create-pr pastes. `model` is already safe. */
export function creditLines(harness, model) {
  const { name, link } = HARNESSES[harness] || UNKNOWN_HARNESS;
  // shields.io: `_` is a space, `--` a hyphen.
  const label = [name.replaceAll(' ', '_'), ...(model ? [model.replaceAll('-', '--')] : []), 'fullstack--dev--kit'].join('_%C2%B7_');
  return {
    badge: `![AI-generated](https://img.shields.io/badge/%F0%9F%A4%96_AI--generated-${label}-8A2BE2)`,
    footer: `🤖 Generated with ${link}${model ? ` (${model})` : ''} via the`,
  };
}

/*
 * Same reading of `cost` as session-cost: unset shows the model, `off` or an unknown value
 * doesn't. A config that exists but can't be read may say `off`, so it doesn't either.
 */
function modelAllowed(cwd) {
  const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', timeout: 10_000 });
  const root = (r.status === 0 && r.stdout.trim()) || findConfigRoot(cwd) || cwd;
  let cost;
  try { cost = JSON.parse(readFileSync(join(root, '.claude', 'dev-kit.json'), 'utf8'))?.cost; } catch (e) { if (e?.code !== 'ENOENT') return false; }
  return cost === undefined || (MODES.includes(cost) && cost !== 'off');
}

function sessionModel(harness, cwd, env) {
  if (!harness || !modelAllowed(cwd)) return undefined;
  const session = harness === 'codex'
    ? findCodexSession({ threadId: env.CODEX_THREAD_ID })
    : findClaudeSession({ sessionId: env.CLAUDE_CODE_SESSION_ID });
  return session ? mainModel(sessionUsage(session, harness)) : undefined;
}

function main() {
  const { values } = parseArgs({ strict: false, options: { agent: { type: 'string' }, cwd: { type: 'string' } } });
  const harness = harnessOf(values.agent, process.env);
  let model;
  try { model = sessionModel(harness, typeof values.cwd === 'string' ? values.cwd : process.cwd(), process.env); } catch { /* harness only */ }
  const { badge, footer } = creditLines(harness, model);
  process.stdout.write(`${badge}\n\n${footer}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
