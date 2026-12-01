#!/usr/bin/env node
/*
 * install-tam-communication — install the tam-communication skill as a standalone personal skill,
 * for people who want it without the full fullstack-dev-kit plugin (e.g. managed from dotfiles).
 * Pin a checkout of this repo, then run this idempotently.
 *
 *   node scripts/install-tam-communication.mjs [--agents claude,codex] [--link] [--uninstall] [--dry-run]
 *
 *   claude → ~/.claude/skills/tam-communication   (Claude Code personal skills)
 *   codex  → ~/.agents/skills/tam-communication   (Codex user skills)
 *
 * --link    symlink to this checkout instead of copying (updates arrive with `git pull`)
 * --uninstall remove only what this script installed (marker file or symlink to this skill)
 *
 * It NEVER reads or writes the knowledge home (~/.config/tam/knowledge or $TAM_KNOWLEDGE_HOME):
 * personal profiles and audience knowledge survive install, update and uninstall.
 * It refuses to replace a directory it did not create.
 */
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SKILL_NAME = 'tam-communication';
export const SKILL_SRC = join(ROOT, 'skills', SKILL_NAME);
export const MARKER = '.tam-communication-install.json';

export function targets(home, agents) {
  const all = { claude: join(home, '.claude', 'skills', SKILL_NAME), codex: join(home, '.agents', 'skills', SKILL_NAME) };
  return agents.map((a) => {
    if (!all[a]) throw new Error(`unknown agent "${a}" (claude, codex)`);
    return { agent: a, dir: all[a] };
  });
}

function ownedBy(dir) {
  let st;
  try { st = lstatSync(dir); } catch { return 'absent'; }
  if (st.isSymbolicLink()) return resolve(dirname(dir), readlinkSync(dir)) === resolve(SKILL_SRC) ? 'ours' : 'foreign';
  return existsSync(join(dir, MARKER)) ? 'ours' : 'foreign';
}

function version() {
  return JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).version;
}

export function install({ home = process.env.HOME || homedir(), agents = ['claude', 'codex'], link = false, dryRun = false, log = console.log } = {}) {
  const results = [];
  for (const { agent, dir } of targets(home, agents)) {
    const owner = ownedBy(dir);
    if (owner === 'foreign') throw new Error(`${dir} exists and was not installed by this script; remove or rename it first`);
    const action = owner === 'absent' ? 'install' : 'update';
    if (!dryRun) {
      mkdirSync(dirname(dir), { recursive: true });
      if (link) {
        rmSync(dir, { recursive: true, force: true });
        symlinkSync(SKILL_SRC, dir, 'dir');
      } else {
        const tmp = `${dir}.tmp-${process.pid}`;
        rmSync(tmp, { recursive: true, force: true });
        cpSync(SKILL_SRC, tmp, { recursive: true });
        writeFileSync(join(tmp, MARKER), `${JSON.stringify({ skill: SKILL_NAME, version: version(), source: SKILL_SRC }, null, 2)}\n`);
        rmSync(dir, { recursive: true, force: true });
        renameSync(tmp, dir);
      }
    }
    results.push({ agent, dir, action: `${action}${link ? ' (link)' : ''}` });
    log(`${dryRun ? '[dry-run] ' : ''}${action} ${agent}: ${dir}${link ? ` -> ${SKILL_SRC}` : ''}`);
  }
  log('knowledge home untouched (profiles and audience knowledge are never modified by install/update/uninstall)');
  return results;
}

export function uninstall({ home = process.env.HOME || homedir(), agents = ['claude', 'codex'], dryRun = false, log = console.log } = {}) {
  const results = [];
  for (const { agent, dir } of targets(home, agents)) {
    const owner = ownedBy(dir);
    if (owner === 'absent') { log(`not installed for ${agent}`); continue; }
    if (owner === 'foreign') { log(`skipping ${dir}: not installed by this script`); continue; }
    if (!dryRun) rmSync(dir, { recursive: true, force: true });
    results.push({ agent, dir, action: 'removed' });
    log(`${dryRun ? '[dry-run] ' : ''}removed ${agent}: ${dir}`);
  }
  log('knowledge home kept; delete it yourself only if you really want to lose your profile and audience knowledge');
  return results;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? undefined : argv[i + 1]; };
  const agents = (opt('--agents') || 'claude,codex').split(',').map((s) => s.trim()).filter(Boolean);
  try {
    if (argv.includes('--uninstall')) uninstall({ agents, dryRun: argv.includes('--dry-run') });
    else install({ agents, link: argv.includes('--link'), dryRun: argv.includes('--dry-run') });
  } catch (e) {
    console.error(`install: ${e.message}`);
    process.exitCode = 1;
  }
}
