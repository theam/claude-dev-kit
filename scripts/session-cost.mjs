#!/usr/bin/env node
/*
 * session-cost — print the "### Cost" section for the PR that create-pr is opening.
 *
 * Reads the current agent session's transcript, and its subagents', from this machine
 * (Claude Code or Codex), counts tokens per model, and prices them with the kit's dated
 * table. Nothing is sent anywhere, so it works with telemetry off.
 *
 *   node <kit>/scripts/session-cost.mjs [--agent claude-code|codex] [--cwd <dir>]
 *        [--base <ref>] [--mode full|tokens|off] [--transcript <file>]
 *
 * The mode comes from `cost` in the repo's .claude/dev-kit.json (default `full`); `off`
 * prints nothing. `--transcript` names the session's main transcript instead of finding it;
 * without it, the session is found only by the id the host exposes (CLAUDE_CODE_SESSION_ID,
 * CODEX_THREAD_ID) — never guessed.
 * Always exits 0: a missing transcript prints a "not available" line, never an error.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  findClaudeSession, findCodexSession, claudeSubagentFiles, otherClaudeSessions,
  otherCodexSessions, sessionUsage, usageWithRetry,
} from './lib/session-usage.mjs';
import { MODES, DEFAULT_MODE, loadPriceTable, variantOfFor, partiality, formatCostSection } from './lib/pr-cost.mjs';

function arg(name) {
  const argv = process.argv.slice(2);
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  return i !== -1 ? argv[i + 1] : undefined;
}

/*
 * git, bounded. A sandbox (Codex's, for one) can make git hang rather than fail, so
 * each call gets a short timeout, and after one call times out the rest are skipped:
 * the section is still printed, without the checks that need git.
 */
const GIT_TIMEOUT_MS = 3_000;
let gitStalled = false;
const git = (cwd, ...args) => {
  if (gitStalled) return '';
  const r = spawnSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    timeout: GIT_TIMEOUT_MS,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  if (r.error?.code === 'ETIMEDOUT' || r.signal) gitStalled = true;
  return r.status === 0 ? r.stdout.trim() : '';
};

const notAvailable = (why) => `### Cost\n\nNot available: ${why}.\n`;
const NOT_AVAILABLE = notAvailable('no session transcript for this work was found on this machine');
const NO_SESSION_ID = notAvailable('the host did not report a session id, so no transcript was guessed');

function main() {
  const cwd = arg('cwd') || process.cwd();
  // One call for the top level, HEAD and the branch name.
  const [top, head, branchName] = git(cwd, 'rev-parse', '--show-toplevel', 'HEAD', '--abbrev-ref', 'HEAD').split('\n');
  const root = top || cwd;

  let configured;
  try { configured = JSON.parse(readFileSync(join(root, '.claude', 'dev-kit.json'), 'utf8'))?.cost; } catch { /* no config */ }
  const requested = arg('mode') ?? configured;
  // Unset means the default. Anything set but unrecognised fails closed: someone who wrote
  // "none" or false was most likely opting out, so print nothing rather than a full cost.
  let mode = requested === undefined ? DEFAULT_MODE : requested;
  if (!MODES.includes(mode)) {
    process.stderr.write(`session-cost: unknown cost mode ${JSON.stringify(mode)} (use ${MODES.join(', ')}); printing nothing\n`);
    mode = 'off';
  }
  if (mode === 'off') return '';

  const env = process.env;
  const agent = arg('agent') || (env.CLAUDE_CODE_SESSION_ID || env.CLAUDECODE ? 'claude-code'
    : Object.keys(env).some((k) => k.startsWith('CODEX_')) ? 'codex' : 'claude-code');

  const branch = branchName || '';
  const worktrees = git(root, 'worktree', 'list', '--porcelain')
    .split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));
  const roots = worktrees.length ? worktrees : [root];

  const transcript = arg('transcript');
  const sessionId = agent === 'codex' ? env.CODEX_THREAD_ID : env.CLAUDE_CODE_SESSION_ID;
  if (!transcript && !sessionId) return NO_SESSION_ID;
  let session;
  let otherSessions = 0;
  if (agent === 'codex') {
    session = findCodexSession({ threadId: sessionId, mainPath: transcript });
    if (session) otherSessions = otherCodexSessions({ roots, branch, excludeRootId: session.rootId });
  } else {
    session = transcript
      ? { main: transcript, subagents: claudeSubagentFiles(transcript) }
      : findClaudeSession({ sessionId });
    if (session) otherSessions = otherClaudeSessions({ dirs: roots, branch, exclude: session.main });
  }
  if (!session) return NOT_AVAILABLE;

  const table = loadPriceTable();
  const read = () => sessionUsage(session, agent, { variantOf: variantOfFor(table) });
  // Codex writes a response's token counts only once it completes; wait briefly for them.
  const usage = agent === 'codex' ? usageWithRetry(read) : read();

  // Commits on this branch that predate the session were made in work this line can't see.
  let commitTimes = [];
  const base = arg('base') || git(root, 'symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD') || 'origin/main';
  const mergeBase = base.startsWith('-') ? '' : git(root, 'merge-base', '--end-of-options', base, 'HEAD');
  if (mergeBase && mergeBase !== head) {
    commitTimes = git(root, 'log', '--format=%at', `${mergeBase}..HEAD`).split('\n').filter(Boolean).map(Number);
  }
  const partial = partiality({ sessionStart: usage.firstTs, commitTimes, otherSessions });

  return formatCostSection({ usage, mode, table, subagents: session.subagents.length, partial });
}

let out;
try { out = main(); } catch { out = NOT_AVAILABLE; }
process.stdout.write(out);
process.exitCode = 0; // never fail the PR step: let stdout drain, then exit cleanly
