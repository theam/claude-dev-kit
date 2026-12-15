/*
 * The CLI helpers the kit's shipped scripts share (pr-body, model-tiers). Zero deps.
 */
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * `--name value` / `--name=value` options plus positionals in `_`. A name in `flags` is a
 * boolean (`true`, never consumes the next argument). A missing value throws the caller's
 * InputError, so its own message prefix and exit code apply.
 */
export function parseArgs(argv, { flags = [], InputError = Error } = {}) {
  const opts = { _: [] };
  const booleans = new Set(flags);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { opts._.push(a); continue; }
    const eq = a.indexOf('=');
    const name = a.slice(2, eq === -1 ? undefined : eq);
    if (booleans.has(name)) opts[name] = true;
    else if (eq !== -1) opts[name] = a.slice(eq + 1);
    else if (i + 1 < argv.length) opts[name] = argv[++i];
    else throw new InputError(`--${name} needs a value`);
  }
  return opts;
}

/** True when the module at `importMetaUrl` is the script node was started with (symlinks resolved). */
export function isMain(importMetaUrl) {
  try { return !!process.argv[1] && importMetaUrl === pathToFileURL(realpathSync(process.argv[1])).href; } catch { return false; }
}
