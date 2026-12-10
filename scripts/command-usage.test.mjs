/*
 * Claude Code registers a plugin command only as `/<plugin>:<command>`. A bare
 * `/work-story` is not a command, so any text that tells a user what to type has to
 * show the prefix (#174). The plugin name comes from the manifest and the command
 * names from `commands/`, so a new command or a rename is covered with no edit here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).name;
const COMMANDS = readdirSync(join(ROOT, 'commands'))
  .filter((f) => f.endsWith('.md'))
  .map((f) => f.slice(0, -'.md'.length));

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function description(rel) {
  const text = readFileSync(join(ROOT, rel), 'utf8');
  const front = /^---\n([\s\S]*?)\n---/.exec(text);
  assert.ok(front, `${rel} has no frontmatter`);
  const line = /^description: (.+)$/m.exec(front[1]);
  assert.ok(line, `${rel} has no description`);
  return line[1];
}

test('command usage lines show the namespaced form', () => {
  assert.ok(COMMANDS.length > 0, 'no commands found');
  for (const cmd of COMMANDS) {
    const rel = `commands/${cmd}.md`;
    const desc = description(rel);
    assert.ok(
      desc.includes(`Usage - /${PLUGIN}:${cmd}`),
      `${rel}: the usage line must read "Usage - /${PLUGIN}:${cmd} …", got: ${desc}`,
    );
    const bare = /Usage - \/(?![\w-]+:)/.exec(desc);
    assert.equal(bare, null, `${rel}: the usage line shows an unprefixed command: ${desc}`);
  }
});

/*
 * Sweep the docs a user reads for a command name typed without the prefix. A path
 * such as `commands/work-story.md` or `skills/plan-backlog/` is not a match: the
 * slash follows a word character. EXCEPTIONS holds text that quotes the bare form
 * on purpose; keep it short and say why each entry is there.
 */
const SWEPT = ['README.md', 'CONTRIBUTING.md', ...COMMANDS.map((c) => `commands/${c}.md`)];
const EXCEPTIONS = [
  // The error message a user sees when they type the bare form: the symptom, not advice.
  'Unknown command: /work-story',
];

/*
 * A name that is both a command and a skill runs the skill when typed bare and the
 * command when namespaced. The README lists those names; a new pair must join it.
 */
test('README lists every name that is both a command and a skill', () => {
  const skills = new Set(readdirSync(join(ROOT, 'skills')));
  const both = COMMANDS.filter((c) => skills.has(c));
  const note = readFileSync(join(ROOT, 'README.md'), 'utf8')
    .split('\n')
    .find((line) => line.includes('are both a command and a skill'));
  assert.ok(note, 'README.md lost the note on names that are both a command and a skill');
  for (const name of both) {
    assert.ok(note.includes(`\`${name}\``), `README.md: the both-a-command-and-a-skill note is missing \`${name}\``);
  }
});

test('docs show every command with its namespace', () => {
  const bare = new RegExp(`(?<![\\w:./-])/(${COMMANDS.map(escape).join('|')})(?![\\w-])`, 'g');
  const found = [];
  for (const rel of SWEPT) {
    readFileSync(join(ROOT, rel), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        let rest = line;
        for (const ok of EXCEPTIONS) rest = rest.split(ok).join('');
        for (const m of rest.matchAll(bare)) found.push(`${rel}:${i + 1}: /${m[1]} → /${PLUGIN}:${m[1]}`);
      });
  }
  assert.deepEqual(found, [], `unprefixed commands:\n${found.join('\n')}`);
});
