/*
 * The PR's AI badge and footer opening (#199): they name the harness that ran the story and
 * the model from its transcript, or a neutral "AI agent". Everything printed goes into a PR
 * body that can be public, so the harness is one of a fixed set and the model must be plain.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creditLines, mainModel, safeModel } from './pr-credit.mjs';
import { claudeProjectSlug } from './lib/session-usage.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = readFileSync(join(ROOT, 'skills', 'create-pr', 'SKILL.md'), 'utf8');
const SESSION = '11111111-2222-3333-4444-555555555555';
const THREAD = '99999999-8888-7777-6666-555555555555';

const badge = (label) => `![AI-generated](https://img.shields.io/badge/%F0%9F%A4%96_AI--generated-${label}_%C2%B7_fullstack--dev--kit-8A2BE2)`;
const CLAUDE = '[Claude Code](https://claude.com/claude-code)';
const CODEX = '[Codex](https://openai.com/codex)';
const body = (label, who) => `${badge(label)}\n\n🤖 Generated with ${who} via the\n`;
const CLAUDE_ONLY = body('Claude_Code', CLAUDE);
const CODEX_ONLY = body('Codex', CODEX);
const NEUTRAL = body('AI_agent', 'an AI agent');

const claudeLine = (model, output, id = model) => JSON.stringify({ type: 'assistant', message: { id, model, usage: { input_tokens: 5, output_tokens: output } } });

/** A home and repo with one Claude Code session and one Codex session, and a CLI bound to them. */
function sandbox(fn, { claude = [claudeLine('claude-opus-5-5', 10)], codexModel = 'gpt-5.5' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-credit-'));
  try {
    const repo = join(dir, 'repo');
    const projects = join(dir, '.claude', 'projects', claudeProjectSlug(repo));
    const rollouts = join(dir, '.codex', 'sessions', '2026', '12', '26');
    for (const d of [join(repo, '.claude'), projects, rollouts]) mkdirSync(d, { recursive: true });
    writeFileSync(join(projects, `${SESSION}.jsonl`), `${claude.join('\n')}\n`);
    writeFileSync(join(rollouts, `rollout-${THREAD}.jsonl`), [
      { type: 'session_meta', payload: { id: THREAD, cwd: repo } },
      { type: 'turn_context', payload: { model: codexModel } },
      { type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 9, output_tokens: 3 } } } },
    ].map((o) => JSON.stringify(o)).join('\n'));
    const run = (args = [], env = {}, script = join(ROOT, 'scripts', 'pr-credit.mjs')) => {
      const r = spawnSync(process.execPath, [script, '--cwd', repo, ...args], {
        encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, USERPROFILE: dir, ...env },
      });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout;
    };
    fn({ run, dir, config: (c) => writeFileSync(join(repo, '.claude', 'dev-kit.json'), typeof c === 'string' ? c : JSON.stringify(c)) });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const inClaude = { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: SESSION };
const inCodex = { CODEX_THREAD_ID: THREAD };

test('Claude Code: names the harness, and the model when its transcript is found', () => sandbox(({ run }) => {
  const named = body('Claude_Code_%C2%B7_claude--opus--5--5', `${CLAUDE} (claude-opus-5-5)`);
  assert.equal(run([], inClaude), named);
  assert.equal(run(['--agent', 'claude-code'], inClaude), named);
  // No id, or an id with no transcript: never another session's model.
  assert.equal(run([], { CLAUDECODE: '1' }), CLAUDE_ONLY);
  assert.equal(run([], { CLAUDE_CODE_SESSION_ID: 'not-a-session' }), CLAUDE_ONLY);
}));

test('Codex: names the harness and model, never Claude Code, even inside a Claude Code session', () => sandbox(({ run }) => {
  const named = body('Codex_%C2%B7_gpt--5.5', `${CODEX} (gpt-5.5)`);
  assert.equal(run([], inCodex), named);
  assert.equal(run(['--agent', 'codex'], { ...inClaude, ...inCodex }), named);
  assert.equal(run(['--agent', 'codex'], inClaude), CODEX_ONLY);
}));

test('an unknown harness is an AI agent with no model, whatever transcripts exist', () => sandbox(({ run, dir }) => {
  assert.equal(run(), NEUTRAL);
  assert.equal(run([], { CODEX_HOME: join(dir, '.codex') }), NEUTRAL, 'CODEX_HOME is not a sign of Codex');
  for (const agent of ['other', 'cursor', '__proto__', '](https://example.invalid)']) {
    assert.equal(run(['--agent', agent], inClaude), NEUTRAL, agent);
  }
  assert.equal(run(['--agent'], inClaude), NEUTRAL, 'a flag with no value');
}));

test('`cost` decides whether the model shows, as it does for the Cost section', () => sandbox(({ run, config }) => {
  for (const cost of ['full', 'tokens']) {
    config({ cost });
    assert.match(run([], inClaude), /claude-opus-5-5/, cost);
  }
  for (const cost of ['off', 'none', false, null]) {
    config({ cost });
    assert.equal(run([], inClaude), CLAUDE_ONLY, String(cost));
    assert.equal(run([], inCodex), CODEX_ONLY, String(cost));
  }
  config('{"cost":"off",}');
  assert.equal(run([], inClaude), CLAUDE_ONLY, 'a config that does not parse may say off');
}));

test('a corrupt or empty transcript leaves the harness alone', () => {
  for (const claude of [['{not json'], ['']]) sandbox(({ run }) => assert.equal(run([], inClaude), CLAUDE_ONLY), { claude });
});

const UNSAFE = [
  '/home/someone/models/x', 'C:\\models\\x', 'arn:aws:bedrock:us-east-1:123456789012:model/x', '@someone', 'a@b',
  '[x](https://example.invalid)', '<b>x</b>', '<synthetic>', 'a\nb', 'ok\n', 'a b', 'a_b', '`x`', '-x', '', 'WWW.example.invalid', 'unknown', 'x'.repeat(65),
];

test('the model is checked by format only: unfamiliar plain ids pass, unsafe ones never print', () => {
  for (const id of ['claude-opus-5-6', 'gpt-5.5', 'brand-new-model-9.1', 'acme-prod-gpt', 'o9']) assert.equal(safeModel(id), id);
  assert.equal(safeModel('claude-opus-4-5-20251101'), 'claude-opus-4-5');
  assert.equal(safeModel('claude-opus-4-5@20251101[1m]'), 'claude-opus-4-5');
  for (const id of UNSAFE) assert.equal(safeModel(id), undefined, JSON.stringify(id));
  assert.equal(safeModel(undefined), undefined);
});

test('an unsafe model from either transcript falls back to the harness', () => {
  for (const id of ['/home/someone/x', '@someone', '[x](https://example.invalid)', '<synthetic>', 'a\nb']) {
    sandbox(({ run }) => {
      assert.equal(run([], inClaude), CLAUDE_ONLY, id);
      assert.equal(run([], inCodex), CODEX_ONLY, id);
    }, { claude: [claudeLine(id, 10)], codexModel: id });
  }
});

test('with several models, the one that wrote the most output is named', () => {
  const usage = (o) => ({ models: Object.fromEntries(Object.entries(o).map(([k, output]) => [k, { output }])) });
  assert.equal(mainModel(usage({ a: 5, b: 9 })), 'b');
  assert.equal(mainModel(usage({ 'a-20251101': 5, 'a[1m]': 5, b: 9 })), 'a', 'variants of one model count together');
  assert.equal(mainModel(usage({ '/private/x': 9, b: 5 })), undefined, 'a lesser model is not named instead');
  assert.equal(mainModel(usage({})), undefined);
});

test('create-pr: fills both slots from the script, and without Node names the harness only', () => {
  const start = SKILL.indexOf('**AI badge and footer.**');
  const text = SKILL.slice(start, SKILL.indexOf('**Closing line.**', start));
  assert.ok(start !== -1, 'create-pr has no "AI badge and footer" rule');
  for (const phrase of [
    'scripts/pr-credit.mjs" --agent codex', 'scripts/pr-credit.mjs" --agent other', 'verbatim',
    'Never add or change a harness or model name yourself', 'with no model',
    'keep the badge and footer it already has',
  ]) assert.ok(text.includes(phrase), `lost: ${phrase}`);
  // The hand-written fallback gives exactly what the script prints without a model.
  for (const [harness, link, label] of [['claude-code', CLAUDE, 'Claude_Code'], ['codex', CODEX, 'Codex'], [undefined, 'an AI agent', 'AI_agent']]) {
    const lines = creditLines(harness);
    assert.ok(text.includes(`\`${link}\``), link);
    assert.ok(text.includes(`\`${lines.badge.replace(`-${label}_`, '-<Harness>_')}\``), `badge: ${label}`);
    assert.ok(text.includes(`\`${lines.footer.replace(link, '<harness>')}\``), `footer: ${label}`);
  }
});

test('the bundled copy runs', () => sandbox(({ run }) => {
  const bundled = join(ROOT, 'plugins', 'fullstack-dev-kit', 'scripts', 'pr-credit.mjs');
  assert.equal(run(['--agent', 'codex'], inCodex, bundled), run(['--agent', 'codex'], inCodex));
}));
