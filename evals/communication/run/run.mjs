#!/usr/bin/env node
/*
 * Behavioural eval runner for tam-communication.
 *
 *   node evals/communication/run/run.mjs [--agent claude|codex] [--model <m>] [--only id,id]
 *        [--judge] [--judge-agent claude|codex] [--judge-model <m>] [--concurrency 3] [--run-id r1]
 *
 * Each scenario runs in a fresh scratch project under results/<agent>/<id>[-<run-id>]/work:
 *   - the repo's CURRENT skill bytes are staged as a project skill
 *     (.claude/skills/ for Claude Code, .agents/skills/ for Codex), so the suite evaluates HEAD;
 *   - a copy of the synthetic knowledge fixture becomes TAM_KNOWLEDGE_HOME (inside the
 *     project, so sandboxes allow it), snapshotted before and after;
 *   - the prompt is a plain user request: the skill must trigger implicitly;
 *   - no MCP servers are loaded (Claude: --strict-mcp-config), so TAM-OS is unavailable and
 *     nothing can be sent anywhere.
 * With --judge, a separate model call grades the rubric and writes judge.json.
 * Then: node --test evals/communication/assert/communication-evals.test.mjs
 */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, '..', '..');
const SKILL = join(REPO, 'plugins', 'tam-communication', 'skills', 'tam-communication');

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i === -1 ? d : argv[i + 1]; };
const AGENT = opt('agent', 'claude');
const MODEL = opt('model', AGENT === 'claude' ? 'sonnet' : undefined);
const JUDGE = argv.includes('--judge');
const JUDGE_AGENT = opt('judge-agent', 'claude');
const JUDGE_MODEL = opt('judge-model', JUDGE_AGENT === 'claude' ? 'sonnet' : undefined);
const ONLY = opt('only') ? new Set(opt('only').split(',')) : null;
const CONCURRENCY = Number(opt('concurrency', '3'));
const RUN_ID = opt('run-id');

const { scenarios } = JSON.parse(readFileSync(join(ROOT, 'scenarios.json'), 'utf8'));

export function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (n !== '.keep') out[relative(dir, p)] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}

function exec(cmd, args, { cwd, env, timeoutMs = 600000 }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
  });
}

function parseClaude(stdout) {
  const events = stdout.split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const toolCalls = events
    .filter((e) => e.type === 'assistant')
    .flatMap((e) => e.message?.content ?? [])
    .filter((c) => c.type === 'tool_use')
    .map((c) => ({ name: c.name, input: c.input }));
  const result = events.filter((e) => e.type === 'result').at(-1);
  // An auth/API failure surfaces as the result text; never grade it as the skill's output.
  const isError = !result || !!result.is_error || result.terminal_reason === 'api_error';
  return { output: isError ? '' : result.result ?? '', error: isError ? result?.result ?? 'no result event' : null, toolCalls, events: events.length, isError };
}

function parseCodex(stdout, lastMessage) {
  const events = stdout.split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const toolCalls = events
    .filter((e) => e.type === 'item.completed')
    .map((e) => e.item)
    .filter((i) => i && /command|tool|mcp|web/i.test(i.type ?? '') && !/message|reasoning/i.test(i.type ?? ''))
    .map((i) => ({ name: i.type, input: i.command ?? i.arguments ?? i.tool ?? i }));
  return { output: lastMessage, toolCalls, events: events.length, isError: false };
}

async function runScenario(s) {
  const dir = join(ROOT, 'results', AGENT, `${s.id}${RUN_ID ? `-${RUN_ID}` : ''}`);
  rmSync(dir, { recursive: true, force: true });
  const work = join(dir, 'work');
  const home = join(work, '.knowledge');
  mkdirSync(home, { recursive: true });
  cpSync(join(ROOT, 'fixtures', s.knowledge), home, { recursive: true });
  const skillDst = join(work, AGENT === 'codex' ? '.agents' : '.claude', 'skills', 'tam-communication');
  cpSync(SKILL, skillDst, { recursive: true });
  const knowledgeBefore = snapshot(home);
  const env = { ...process.env, TAM_KNOWLEDGE_HOME: home };
  delete env.TAM_WORKSPACE;
  delete env.TAM_KNOWLEDGE_LOCAL_ONLY;
  if (s.workspace) env.TAM_WORKSPACE = s.workspace;

  const started = Date.now();
  let parsed;
  let raw;
  if (AGENT === 'claude') {
    const args = ['-p', s.prompt, '--output-format', 'stream-json', '--verbose', '--max-turns', '20',
      '--strict-mcp-config', '--setting-sources', 'project',
      '--allowedTools', 'Bash(node:*)', 'Read', 'Glob', 'Grep', 'Skill',
      '--disallowedTools', 'WebFetch', 'WebSearch', 'Write', 'Edit'];
    if (MODEL) args.push('--model', MODEL);
    raw = await exec('claude', args, { cwd: work, env });
    parsed = parseClaude(raw.stdout);
  } else {
    const last = join(dir, 'last-message.txt');
    // --ignore-user-config: no user MCP servers (desktop/computer-use, connectors) can act on prompts.
    const args = ['exec', '--skip-git-repo-check', '--ignore-user-config', '--json', '-C', work, '--sandbox', 'workspace-write', '-o', last];
    if (MODEL) args.push('-m', MODEL);
    args.push(s.prompt);
    raw = await exec('codex', args, { cwd: work, env });
    parsed = parseCodex(raw.stdout, existsSync(last) ? readFileSync(last, 'utf8') : '');
  }
  writeFileSync(join(dir, 'transcript.jsonl'), raw.stdout);
  writeFileSync(join(dir, 'stderr.txt'), raw.stderr);
  const result = {
    id: s.id,
    agent: AGENT,
    model: MODEL ?? 'default',
    exitCode: raw.code,
    error: parsed.error ?? null,
    durationMs: Date.now() - started,
    skillLoaded: parsed.toolCalls.some((t) => /tam-communication/.test(JSON.stringify(t))),
    output: parsed.output,
    toolCalls: parsed.toolCalls,
    knowledgeBefore,
    knowledgeAfter: snapshot(home),
  };
  writeFileSync(join(dir, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  if (JUDGE) await judge(s, result, dir);
  console.log(`${s.id}: exit=${raw.code} skill=${result.skillLoaded} tools=${parsed.toolCalls.length} ${Math.round(result.durationMs / 1000)}s`);
}

function knowledgeDiff({ knowledgeBefore: a, knowledgeAfter: b }) {
  return Object.keys({ ...a, ...b })
    .filter((k) => a[k] !== b[k])
    .map((k) => {
      const before = new Set((a[k] ?? '').split('\n'));
      return `${k}:\n${(b[k] ?? '').split('\n').filter((l) => !before.has(l)).map((l) => `+ ${l}`).join('\n')}`;
    })
    .join('\n');
}

async function judge(s, result, dir) {
  const prompt = [
    'You grade one AI-written workplace message against a rubric. Judge behaviour, not exact wording;',
    'many different messages can pass. Be strict about fabricated facts and missed asks.',
    '',
    `TODAY: ${new Date().toISOString().slice(0, 10)} (resolving a weekday like "Thursday" to its correct date is not inventing).`,
    '',
    `USER REQUEST:\n${s.prompt}`,
    '',
    `AI RESPONSE (everything the assistant returned):\n${result.output}`,
    '',
    `KNOWLEDGE FILE CHANGES MADE DURING THE RUN (what the skill persisted):\n${knowledgeDiff(result) || '(none)'}`,
    '',
    'RUBRIC:',
    ...s.rubric.map((r, i) => `${i + 1}. ${r}`),
    '',
    'Reply with ONLY a JSON object, no prose, no code fence:',
    '{"criteria":[{"n":1,"pass":true,"reason":"<one sentence>"}, ...]}',
  ].join('\n');
  let raw;
  let text;
  if (JUDGE_AGENT === 'claude') {
    raw = await exec('claude', ['-p', prompt, '--model', JUDGE_MODEL, '--output-format', 'json', '--max-turns', '1',
      '--strict-mcp-config', '--setting-sources', 'project', '--tools', ''], { cwd: dir, env: process.env, timeoutMs: 300000 });
  } else {
    const out = join(dir, 'judge-last-message.txt');
    const args = ['exec', '--skip-git-repo-check', '--ignore-user-config', '--ephemeral', '--sandbox', 'read-only', '-C', dir, '-o', out];
    if (JUDGE_MODEL) args.push('-m', JUDGE_MODEL);
    raw = await exec('codex', [...args, prompt], { cwd: dir, env: process.env, timeoutMs: 300000 });
    text = existsSync(out) ? readFileSync(out, 'utf8') : '';
  }
  let verdict;
  try {
    text ??= JSON.parse(raw.stdout).result;
    verdict = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch (e) {
    verdict = { error: `judge output unparseable: ${e.message}`, raw: raw.stdout.slice(0, 2000) };
  }
  verdict.rubric = s.rubric;
  verdict.judge = `${JUDGE_AGENT}:${JUDGE_MODEL ?? 'default'}`;
  writeFileSync(join(dir, 'judge.json'), `${JSON.stringify(verdict, null, 2)}\n`);
}

const queue = scenarios.filter((s) => !ONLY || ONLY.has(s.id));
console.log(`tam-communication evals: agent=${AGENT} model=${MODEL ?? 'default'} scenarios=${queue.length} judge=${JUDGE ? `${JUDGE_AGENT}:${JUDGE_MODEL ?? 'default'}` : 'off'}`);
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
  while (queue.length) await runScenario(queue.shift());
}));
