#!/usr/bin/env node
/*
 * SessionStart hint for installs made under the marketplace's old name (#112).
 *
 * The marketplace was renamed from `claude-dev-kit` to `tam-dev-kit`. Claude Code keeps
 * the name an install was made with, so old installs keep working and updating; this only
 * says how to switch. It shows in every session by decision: no rate limit, no state file.
 *
 * Local reads only: the hook event, the install list and the user's and project's settings. It writes
 * nothing, sends nothing, and any error means no message.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const OLD_MARKETPLACE = 'claude-dev-kit';
const OLD_ID = `fullstack-dev-kit@${OLD_MARKETPLACE}`;
const NEW_ID = 'fullstack-dev-kit@tam-dev-kit';
const NEW_REPO = 'theam/tam-dev-kit';
const REMOVE = `claude plugin marketplace remove ${OLD_MARKETPLACE}`;
const GUIDE = `https://github.com/${NEW_REPO}#moving-from-claude-dev-kit`;

const readJson = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return undefined; } };
const real = (path) => { try { return realpathSync.native(path); } catch { return path; } };

/** The marketplace this copy was installed from and Claude Code's plugins folder, else undefined. */
function installOf(root = '') {
  const m = root.replaceAll('\\', '/').match(/^(.+)\/cache\/(claude-dev-kit|tam-dev-kit)\/fullstack-dev-kit\/[^/]+\/?$/);
  return m && { pluginsDir: m[1], marketplace: m[2] };
}

function hint(event) {
  // Other clients can run Claude Code hooks; these commands only make sense in Claude Code.
  if (process.env.CLAUDECODE !== '1' || event.hook_event_name !== 'SessionStart') return;
  const install = installOf(process.env.CLAUDE_PLUGIN_ROOT);
  if (!install) return;

  const configDir = dirname(install.pluginsDir);
  const project = process.env.CLAUDE_PROJECT_DIR || event.cwd;
  const projectSettings = (name) => (project ? readJson(join(project, '.claude', name)) : undefined);
  const team = projectSettings('settings.json');
  const installed = readJson(join(install.pluginsDir, 'installed_plugins.json'))?.plugins;

  /** Installed for this project and switched on; the narrowest settings file wins. */
  const loads = (id) => {
    const enabled = [projectSettings('settings.local.json'), team, readJson(join(configDir, 'settings.json'))]
      .map((settings) => settings?.enabledPlugins?.[id]).find((value) => value !== undefined);
    return Boolean(enabled) && Array.isArray(installed?.[id]) &&
      installed[id].some((i) => !i.projectPath || (project && real(i.projectPath) === real(project)));
  };

  // With both copies on, Claude Code runs the hooks of only one, so either must say it.
  const old = install.marketplace === OLD_MARKETPLACE;
  const duplicate = loads(old ? NEW_ID : OLD_ID);
  if (!old && !duplicate) return;

  // In a session started from the home folder, `.claude/settings.json` is the user's own file.
  const declared = project && real(join(project, '.claude')) !== real(configDir) &&
    (team?.enabledPlugins?.[OLD_ID] !== undefined || team?.extraKnownMarketplaces?.[OLD_MARKETPLACE] !== undefined);

  if (duplicate) {
    const twice = `The dev kit is installed twice, as ${OLD_MARKETPLACE} and as tam-dev-kit.`;
    if (!declared) return `${twice} Remove the old one:\n  ${REMOVE}`;
    return `${twice}\nFirst rename ${OLD_MARKETPLACE} in this repo's .claude/settings.json, or removing it deletes those entries for the whole team. How: ${GUIDE}\nThen remove the old one:\n  ${REMOVE}`;
  }
  const intro = `The dev kit's marketplace is now called tam-dev-kit. Your ${OLD_MARKETPLACE} install keeps working and updating.`;
  if (declared) {
    return `${intro}\nThis repo's .claude/settings.json still uses the old name, so the kit won't load on new machines. Rename it there for the whole team: ${GUIDE}`;
  }
  return `${intro} To switch:\n  claude plugin marketplace add ${NEW_REPO} && claude plugin install ${NEW_ID} && ${REMOVE}\nDetails: ${GUIDE}`;
}

try {
  const message = hint(JSON.parse(readFileSync(0, 'utf8')));
  if (message) process.stdout.write(JSON.stringify({ systemMessage: message }));
} catch { /* a hint must never disrupt a session */ }
