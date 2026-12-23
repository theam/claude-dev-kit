/*
 * Frontmatter descriptions. Claude Code routes to an agent or skill by its `description`,
 * parsed as YAML. In an unquoted value, ` #` starts a comment, so `(e.g. PROJ-1234, #123)`
 * silently drops the rest of the description. Quote any description that holds one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const files = [
  ...readdirSync(new URL('agents/', ROOT)).filter((f) => f.endsWith('.md')).map((f) => `agents/${f}`),
  ...readdirSync(new URL('commands/', ROOT)).filter((f) => f.endsWith('.md')).map((f) => `commands/${f}`),
  ...['skills/', 'codex/skills/'].flatMap((dir) =>
    readdirSync(new URL(dir, ROOT))
      .map((name) => `${dir}${name}/SKILL.md`)
      .filter((rel) => existsSync(new URL(rel, ROOT))),
  ),
];

test('no unquoted description is cut short by a YAML comment', () => {
  assert.ok(files.length > 0, 'found no agent, command or skill files');
  for (const rel of files) {
    const line = readFileSync(new URL(rel, ROOT), 'utf8').match(/^description: (.*)$/m)?.[1];
    if (!line || /^["'>|]/.test(line)) continue;
    assert.ok(!/\s#/.test(line), `${rel}: quote the description — " #" starts a YAML comment and truncates it`);
  }
});
