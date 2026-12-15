#!/usr/bin/env node
/*
 * model-tiers — which model a story step runs on (#192, part of #189).
 *
 * The kit names three tiers (fast / balanced / deep). It ships a default tier per step and
 * a default model per tier for each host it can map (scripts/lib/model-defaults.json). A
 * team's `models` block in .claude/dev-kit.json overrides those per entry:
 *
 *   "models": {
 *     "tiers": { "<host>": { "<tier>": { "model": "<host's model value>", "effort": "<optional>" } } },
 *     "steps": { "<step>": "<tier>" | "session" }
 *   }
 *
 * resolveStep() never fails: a missing mapping, an unknown host or an invalid entry means
 * "use the session's model", with a warning. A host with a `spawn` list in the defaults
 * (Claude Code, #193) also gets only the values it accepts when it starts a subagent: any
 * other model means the session's model, and any other effort is dropped, each with a
 * warning. The launcher passes the result as the subagent's model and effort (Claude Code:
 * coding-agent, work-story, guided-review; Codex: the work-story playbook, as spawn_agent's
 * model and reasoning_effort, #194). Zero deps.
 *
 *   node <kit>/scripts/model-tiers.mjs resolve --host <id> --step <id> [--cwd <dir>]
 *   node <kit>/scripts/model-tiers.mjs check [--cwd <dir>]
 *
 * resolve prints { step, host, tier, tierFrom, model, effort, modelFrom, warnings } as JSON;
 * model and effort are null when the step uses the session's model. check prints one
 * warning per line, or "ok". Exit codes: 0 always for resolve and check (a config problem
 * never fails a story) · 2 bad arguments, named on stderr.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, isMain } from './lib/cli.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

export const DEFAULTS = JSON.parse(readFileSync(join(HERE, 'lib', 'model-defaults.json'), 'utf8'));
export const TIERS = ['fast', 'balanced', 'deep'];
/* Hosts with an adapter that applies tiers (#193, #194). Any other host id is accepted in the config. */
export const KNOWN_HOSTS = ['claude-code', 'codex'];
export const STEPS = Object.keys(DEFAULTS.steps);
/* A step value that keeps the step on the session's model, without a warning. */
export const SESSION = 'session';

const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
/* The characters real model ids and aliases use (e.g. `opus`, `opus[1m]`, `org/model:tag`): no spaces, quotes or shell metacharacters. */
const MODEL_RE = /^[A-Za-z0-9._:/@\[\]-]{1,200}$/;
const EFFORT_RE = /^[a-z][a-z0-9-]{0,15}$/;
const ENTRY_KEYS = ['model', 'effort'];

export class InputError extends Error {}

/* What a host accepts when it starts a subagent, or null when the kit doesn't check it. Codex (#194): its models
 * depend on plan and sign-in, so its values are checked when the subagent is spawned, not here. */
export function spawnAccepts(host) {
  const s = DEFAULTS.spawn;
  return s && Object.prototype.hasOwnProperty.call(s, host) ? s[host] : null;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/* Config values are data: a warning names a key only when it looks like an id. */
const label = (k) => (typeof k === 'string' && ID_RE.test(k) ? `"${k}"` : 'an unrecognised key');
/* A model value is quoted only when it is short enough to be a model name, never a sentence. */
const modelLabel = (m) => (m.length <= 40 ? `"${m}"` : 'an unrecognised model');

/* Why a tier entry is invalid, or null when it is valid. */
export function entryProblem(entry) {
  if (!isObject(entry)) return 'is not an object';
  if (typeof entry.model !== 'string' || !MODEL_RE.test(entry.model)) return 'needs a "model" string (letters, digits and . _ : / @ [ ] -, at most 200 characters)';
  if (has(entry, 'effort') && (typeof entry.effort !== 'string' || !EFFORT_RE.test(entry.effort))) return 'has an "effort" that is not a short lowercase word';
  const extra = Object.keys(entry).filter((k) => !ENTRY_KEYS.includes(k));
  if (extra.length) return `has a field the kit doesn't know (${extra.map(label).join(', ')})`;
  return null;
}

/*
 * A valid entry checked against what the host accepts when it starts a subagent:
 * { model, effort } warnings (null when fine). Values already passed entryProblem's
 * character checks; a model is quoted only up to 40 characters, an effort is a short word.
 */
export function spawnProblems(host, tier, entry) {
  const accepts = spawnAccepts(host);
  const out = { model: null, effort: null };
  if (!accepts) return out;
  const where = `models.tiers.${host}.${tier}`;
  if (!accepts.models.includes(entry.model)) {
    out.model = `${where}: ${modelLabel(entry.model)} is not a model ${host} accepts when it starts a subagent (${accepts.models.join(', ')}); steps on this tier use the session's model`;
  }
  if (entry.effort !== undefined && !accepts.efforts.includes(entry.effort)) {
    out.effort = `${where}: effort "${entry.effort}" is not one ${host} accepts (${accepts.efforts.join(', ')}); steps on this tier run without it`;
  }
  return out;
}

/* Every problem in a team's `models` block, as warnings. Never throws. */
export function validateModels(models) {
  const warnings = [];
  if (models === undefined) return { warnings };
  if (!isObject(models)) return { warnings: ['models: must be an object; every step uses the session\'s model'] };
  for (const k of Object.keys(models)) if (k !== 'tiers' && k !== 'steps') warnings.push(`models: ${label(k)} is not a models key (use "tiers" and "steps")`);
  if (has(models, 'tiers')) {
    if (!isObject(models.tiers)) warnings.push('models.tiers: must be an object of hosts');
    else for (const [host, tiers] of Object.entries(models.tiers)) {
      if (!ID_RE.test(host)) { warnings.push(`models.tiers: ${label(host)} is not a valid host id`); continue; }
      if (!KNOWN_HOSTS.includes(host)) warnings.push(`models.tiers.${host}: tiers are not applied on this host yet; its steps use the session's model`);
      if (!isObject(tiers)) { warnings.push(`models.tiers.${host}: must be an object of tiers`); continue; }
      for (const [tier, entry] of Object.entries(tiers)) {
        if (!TIERS.includes(tier)) { warnings.push(`models.tiers.${host}: ${label(tier)} is not a tier (use ${TIERS.join(', ')})`); continue; }
        const problem = entryProblem(entry);
        if (problem) { warnings.push(`models.tiers.${host}.${tier}: ${problem}; steps on this tier use the session's model`); continue; }
        const spawn = spawnProblems(host, tier, entry);
        if (spawn.model) warnings.push(spawn.model);
        else if (spawn.effort) warnings.push(spawn.effort);
      }
    }
  }
  if (has(models, 'steps')) {
    if (!isObject(models.steps)) warnings.push('models.steps: must be an object of steps');
    else for (const [step, tier] of Object.entries(models.steps)) {
      if (!STEPS.includes(step)) warnings.push(`models.steps: ${label(step)} is not a step that can switch models (${STEPS.join(', ')})`);
      else if (tier !== SESSION && !TIERS.includes(tier)) warnings.push(`models.steps.${step}: must be ${TIERS.join(', ')} or "${SESSION}"; the step uses the session's model`);
    }
  }
  return { warnings };
}

/*
 * The model a step runs on for a host. Tier: the team's `steps` entry, else the kit's
 * default. Model: the team's `tiers.<host>.<tier>` entry, else the kit's default for that
 * host and tier. Anything missing or invalid on the way means the session's model.
 */
export function resolveStep({ config, host, step }) {
  const out = { step, host, tier: null, tierFrom: null, model: null, effort: null, modelFrom: 'session', warnings: [] };
  const session = (why) => { if (why) out.warnings.push(why); return out; };
  if (!STEPS.includes(step)) return session(`${label(step)} is not a step that can switch models; using the session's model`);
  if (typeof host !== 'string' || !ID_RE.test(host)) return session(`${label(host)} is not a valid host id; using the session's model`);

  const models = isObject(config) ? config.models : undefined;
  if (models !== undefined && !isObject(models)) return session('models in .claude/dev-kit.json is not an object; using the session\'s model');

  const teamSteps = models?.steps;
  if (teamSteps !== undefined && !isObject(teamSteps)) return session('models.steps is not an object; using the session\'s model');
  if (teamSteps && has(teamSteps, step)) {
    const t = teamSteps[step];
    if (t === SESSION) { out.tierFrom = 'team'; return session(); }
    if (!TIERS.includes(t)) return session(`models.steps.${step} is not a tier; using the session's model`);
    out.tier = t; out.tierFrom = 'team';
  } else {
    out.tier = DEFAULTS.steps[step]; out.tierFrom = 'kit';
  }

  const teamTiers = models?.tiers;
  if (teamTiers !== undefined && !isObject(teamTiers)) return session('models.tiers is not an object; using the session\'s model');
  const teamHost = teamTiers && has(teamTiers, host) ? teamTiers[host] : undefined;
  if (teamHost !== undefined && !isObject(teamHost)) return session(`models.tiers.${host} is not an object; using the session's model`);
  let entry; let from;
  if (teamHost && has(teamHost, out.tier)) {
    entry = teamHost[out.tier]; from = 'team';
    const problem = entryProblem(entry);
    if (problem) return session(`models.tiers.${host}.${out.tier} ${problem}; using the session's model`);
  } else if (DEFAULTS.tiers[host] && has(DEFAULTS.tiers[host], out.tier)) {
    entry = DEFAULTS.tiers[host][out.tier]; from = 'kit';
  } else {
    return session(KNOWN_HOSTS.includes(host)
      ? `no model is mapped to tier "${out.tier}" on ${host} (set models.tiers.${host}.${out.tier}); using the session's model`
      : `tiers are not applied on host "${host}" yet; using the session's model`);
  }
  if (!KNOWN_HOSTS.includes(host)) return session(`tiers are not applied on host "${host}" yet; using the session's model`);
  const spawn = spawnProblems(host, out.tier, entry);
  if (spawn.model) return session(spawn.model);
  out.model = entry.model; out.effort = entry.effort ?? null; out.modelFrom = from;
  if (spawn.effort) { out.effort = null; out.warnings.push(spawn.effort); }
  return out;
}

/* .claude/dev-kit.json at the repo root: { config, warnings, unparsed }. A missing file is no config. */
export function readConfig(cwd) {
  const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', timeout: 10_000 });
  const root = r.status === 0 ? r.stdout.trim() : cwd;
  let text;
  try { text = readFileSync(join(root, '.claude', 'dev-kit.json'), 'utf8'); } catch { return { config: {}, warnings: [], unparsed: false }; }
  try { return { config: JSON.parse(text) ?? {}, warnings: [], unparsed: false }; } catch {
    return { config: {}, warnings: ['.claude/dev-kit.json is not valid JSON; using the session\'s model'], unparsed: true };
  }
}

function main(argv) {
  const opts = parseArgs(argv, { InputError });
  const cmd = opts._[0];
  if (cmd === 'resolve') {
    if (!opts.host || !opts.step) throw new InputError('resolve needs --host <id> and --step <id>');
    const { config, warnings, unparsed } = readConfig(opts.cwd || process.cwd());
    const out = unparsed
      ? { step: opts.step, host: opts.host, tier: null, tierFrom: null, model: null, effort: null, modelFrom: 'session', warnings }
      : resolveStep({ config, host: opts.host, step: opts.step });
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    return 0;
  }
  if (cmd === 'check') {
    const { config, warnings, unparsed } = readConfig(opts.cwd || process.cwd());
    const all = unparsed ? warnings : validateModels(isObject(config) ? config.models : undefined).warnings;
    process.stdout.write(all.length ? `${all.join('\n')}\n` : 'ok\n');
    return 0;
  }
  throw new InputError('usage: model-tiers.mjs resolve|check … (see the header of scripts/model-tiers.mjs)');
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`model-tiers: ${e instanceof InputError ? e.message : 'unexpected error'}\n`);
    process.exitCode = 2;
  }
}
