/*
 * Finds a kit installed under the marketplace's old name, `claude-dev-kit` (#112), so the
 * wizard doesn't add a second copy next to it. Reads local files only.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const real = (path) => { try { return realpathSync.native(path); } catch { return path; } };

/** True when Claude Code loads `fullstack-dev-kit@claude-dev-kit` in `cwd`. */
export function hasOldClaudeInstall(cwd, configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')) {
  try {
    const { plugins } = JSON.parse(readFileSync(join(configDir, 'plugins', 'installed_plugins.json'), 'utf8'));
    // A project or local install only loads in its own project.
    return plugins['fullstack-dev-kit@claude-dev-kit'].some((i) => !i.projectPath || real(i.projectPath) === real(cwd));
  } catch { return false; }
}

/** True when the repo's shared Claude Code settings name the old marketplace. */
export function repoNamesOldMarketplace(cwd) {
  try {
    const settings = JSON.parse(readFileSync(join(cwd, '.claude', 'settings.json'), 'utf8'));
    return settings.enabledPlugins?.['fullstack-dev-kit@claude-dev-kit'] !== undefined ||
      settings.extraKnownMarketplaces?.['claude-dev-kit'] !== undefined;
  } catch { return false; }
}

/** True when Codex has the old marketplace. Codex can't update it after the rename. */
export function hasOldCodexMarketplace(codexHome = process.env.CODEX_HOME || join(homedir(), '.codex')) {
  try { return /^\s*\[marketplaces\."?claude-dev-kit"?\]/m.test(readFileSync(join(codexHome, 'config.toml'), 'utf8')); }
  catch { return false; }
}
