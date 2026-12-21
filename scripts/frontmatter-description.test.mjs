/*
 * Frontmatter free text. Claude Code routes to an agent or skill by its `description`, and
 * decision records (docs/decisions) carry a `title`, both parsed as YAML. In an unquoted
 * (plain) value, ` #` starts a comment, so `(e.g. PROJ-1234, #123)` silently drops the rest;
 * a value that starts with `#` is empty, and `: ` breaks the parse. Quote any such value.
 * The checker follows the value onto continuation lines and onto the next line, and the
 * test lists every offending file, not only the first.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const mdIn = (dir) => readdirSync(new URL(dir, ROOT)).filter((f) => f.endsWith('.md')).map((f) => `${dir}${f}`);

const descriptionFiles = [
  ...mdIn('agents/'),
  ...mdIn('commands/'),
  ...['skills/', 'codex/skills/'].flatMap((dir) =>
    readdirSync(new URL(dir, ROOT))
      .map((name) => `${dir}${name}/SKILL.md`)
      .filter((rel) => existsSync(new URL(rel, ROOT))),
  ),
];
// Decision entries live in topic folders; the index (README.md / INDEX.md) at the root is generated.
const decisionFiles = readdirSync(new URL('docs/decisions/', ROOT))
  .filter((name) => statSync(new URL(`docs/decisions/${name}`, ROOT)).isDirectory())
  .flatMap((topic) => mdIn(`docs/decisions/${topic}/`));

/** Why `key`'s plain value in `text`'s front matter is cut short or broken, or null when it is safe. */
function cutValue(text, key) {
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (front === undefined) return null;
  const lines = front.split(/\r?\n/);
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (at === -1) return null;
  const value = [lines[at].slice(key.length + 1).trim()];
  for (const l of lines.slice(at + 1)) {
    if (!/^\s/.test(l)) break; // the next key ends the value
    value.push(l.trim());
  }
  const body = value.filter(Boolean);
  if (body.length === 0) return null;
  if (/^["'>|]/.test(body[0])) return null; // quoted, or a block scalar
  if (body[0].startsWith('#')) return 'starts with "#", so YAML reads it as a comment and the value is empty';
  // On a continuation line the indentation is whitespace too, so a leading `#` is a comment there.
  if (body.some((l, i) => (i === 0 ? /\s#/ : /(^|\s)#/).test(l))) return '" #" starts a YAML comment and truncates it';
  if (body.some((l) => /:(\s|$)/.test(l))) return '": " is not allowed in a plain value and breaks the parse';
  return null;
}

/** One line per offending file, so a failure names all of them. */
function offenders(files, key) {
  return files.flatMap(({ rel, text }) => {
    const why = cutValue(text, key);
    return why ? [`${rel}: quote the ${key} — ${why}`] : [];
  });
}

const load = (rels) => rels.map((rel) => ({ rel, text: readFileSync(new URL(rel, ROOT), 'utf8') }));

test('no unquoted description is cut short by YAML', () => {
  assert.ok(descriptionFiles.length > 0, 'found no agent, command or skill files');
  const found = offenders(load(descriptionFiles), 'description');
  assert.deepEqual(found, [], `\n${found.join('\n')}`);
});

test('no unquoted decision title is cut short by YAML', () => {
  assert.ok(decisionFiles.length > 0, 'found no decision entries under docs/decisions/');
  const found = offenders(load(decisionFiles), 'title');
  assert.deepEqual(found, [], `\n${found.join('\n')}`);
});

const fm = (body) => `---\n${body}\ntopic: x\n---\n\n## Context\n`;

test('the checker flags every shape that cuts or breaks a plain value', () => {
  const cut = {
    'unquoted " #"': 'title: A PR uses `Refs #<number>`',
    'value starts with "#"': 'title: #123 is the story',
    '" #" on a continuation line': 'title: A long title\n  that cites #123 later',
    'continuation line starts with "#"': 'title: A long title\n  #123 on its own line',
    'value starts on the next line': 'title:\n  Closes #123 when merged',
    'value on the next line starts with "#"': 'title:\n  #123 first',
    'unquoted ": "': 'title: Scope: the PR body',
  };
  for (const [shape, body] of Object.entries(cut)) {
    assert.ok(cutValue(fm(body), 'title'), `not flagged: ${shape}`);
  }
});

test('the checker passes quoted values and block scalars', () => {
  for (const body of [
    'title: "A PR uses `Refs #<number>`"',
    "title: 'Scope: #123'",
    'title:\n  "Closes #123 when merged"',
    'title: >\n  folded, #123 kept: yes',
    'title: |-\n  literal #123',
    'title: Plain text with no hazard\n  and a continuation',
    'title: issue#123 has no space before the hash',
  ]) {
    assert.equal(cutValue(fm(body), 'title'), null, `flagged: ${JSON.stringify(body)}`);
  }
});

test('a failure names every offending file, not only the first', () => {
  const found = offenders(
    [
      { rel: 'a.md', text: fm('title: One #1') },
      { rel: 'ok.md', text: fm('title: "Fine #2"') },
      { rel: 'b.md', text: fm('title:\n  Two #3') },
    ],
    'title',
  );
  assert.equal(found.length, 2);
  assert.match(found[0], /^a\.md: /);
  assert.match(found[1], /^b\.md: /);
});
