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

// YAML counts only space and tab as whitespace, so `[ \t]`, never `\s` (which also matches a no-break space).
const COMMENT = String.raw`(?:[ \t]+#.*)?`;
// A double-quoted value: any `\` starts an escape, and only YAML's escapes are valid.
const ESCAPE = String.raw`\\(?:[0abtnvfre "/\\N_LP\t]|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8})`;
// A quoted value ends at its closing quote: a ` #` after it parses, but drops that text as silently as a plain ` #`.
const DOUBLE = new RegExp(String.raw`^"(?:[^"\\]|${ESCAPE})*"$`);
const SINGLE = new RegExp(String.raw`^'(?:[^']|'')*'$`);
const BLOCK = new RegExp(String.raw`^[>|][-+1-9]{0,2}${COMMENT}$`);

/** The trimmed lines of `key`'s value in `text`'s front matter, or null when the key is absent. */
function valueLines(text, key) {
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (front === undefined) return null;
  const lines = front.split(/\r?\n/);
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (at === -1) return null;
  const value = [lines[at].slice(key.length + 1).trim()];
  for (const l of lines.slice(at + 1)) {
    if (!/^[ \t]/.test(l)) break; // the next key ends the value
    value.push(l.trim());
  }
  return value;
}

/** Why `key`'s value in `text`'s front matter is cut short or broken, or null when it is safe. */
function cutValue(text, key) {
  const value = valueLines(text, key);
  if (value === null) return null;
  const body = value.filter(Boolean);
  if (body.length === 0) return null;
  const first = body[0];
  if (/^[>|]/.test(value[0])) {
    // A block scalar: the header line holds only the indicator, its modifiers and a comment.
    return BLOCK.test(value[0]) ? null : 'a block scalar header ("|" or ">") holds only its indicator, so the text breaks the parse';
  }
  if (first.startsWith('"')) {
    return DOUBLE.test(body.join(' '))
      ? null
      : 'the double-quoted value must end at its closing quote, with every `"` inside escaped as `\\"` and every `\\` as `\\\\`';
  }
  if (first.startsWith("'")) {
    return SINGLE.test(body.join(' ')) ? null : "the single-quoted value must end at its closing quote, with every `'` inside doubled";
  }
  if (first.startsWith('#')) return 'starts with "#", so YAML reads it as a comment and the value is empty';
  if (/^(?:[`@[{*&!%,]|[-?:](?:[ \t]|$))/.test(first)) {
    return `starts with "${first[0]}", a YAML indicator, so the plain value breaks the parse`;
  }
  // On a continuation line the indentation is whitespace too, so a leading `#` is a comment there.
  if (body.some((l, i) => (i === 0 ? /[ \t]#/ : /(^|[ \t])#/).test(l))) return '" #" starts a YAML comment and truncates it';
  if (body.some((l) => /:([ \t]|$)/.test(l))) return '": " is not allowed in a plain value and breaks the parse';
  return null;
}

// Decision entries follow knowledge-base's rule itself: a one-line title and each `stories` item, double-quoted.
const QUOTED = String.raw`"(?:[^"\\]|\\["\\])*"`;
const TITLE = new RegExp(String.raw`^${QUOTED}$`);
const STORIES = new RegExp(String.raw`^\[(?:${QUOTED}(?:, ?${QUOTED})*)?\]$`);

/** Why a decision entry's front matter breaks knowledge-base's quoting rule, or null when it follows it. */
function unquotedDecision(text) {
  const title = valueLines(text, 'title');
  if (title === null) return 'has no title';
  if (title.length > 1 || !TITLE.test(title[0])) {
    return 'write the title on one line, double-quoted, escaping `"` and `\\`';
  }
  const stories = valueLines(text, 'stories');
  if (stories !== null && (stories.length > 1 || !STORIES.test(stories[0]))) {
    return 'write stories on one line as a list of double-quoted items, such as ["#241"]: unquoted, "#" starts a comment';
  }
  return null;
}

/** One line per offending file, so a failure names all of them. */
function offenders(files, key, check = (text) => cutValue(text, key)) {
  return files.flatMap(({ rel, text }) => {
    const why = check(text);
    return why ? [`${rel}: quote the ${key} — ${why}`] : [];
  });
}

const load = (rels) => rels.map((rel) => ({ rel, text: readFileSync(new URL(rel, ROOT), 'utf8') }));

test('no unquoted description is cut short by YAML', () => {
  assert.ok(descriptionFiles.length > 0, 'found no agent, command or skill files');
  const found = offenders(load(descriptionFiles), 'description');
  assert.deepEqual(found, [], `\n${found.join('\n')}`);
});

test('every decision title and stories item is double-quoted, as knowledge-base writes them', () => {
  assert.ok(decisionFiles.length > 0, 'found no decision entries under docs/decisions/');
  const found = offenders(load(decisionFiles), 'front matter', unquotedDecision);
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
    'starts with a backtick': 'title: `create-pr` reads back closingIssuesReferences',
    'starts with "["': 'title: [Breaking] verbosity defaults to brief',
    'starts with "@"': 'title: @mentions are trimmed',
    'starts with "*"': 'title: *Never* skip the gate',
    'starts with "- "': 'title: - a list item',
    'text after a closing double quote': 'title: "Don\'t record" turns recording off',
    '" #" after a closing double quote': 'title: "Closes" #12 ok',
    'a comment after a closing quote': 'title: "Quoted" # dropped text',
    'text on a block scalar header': 'title: > 50% faster',
    'unescaped " inside double quotes': 'title: "The "Decisions recorded" section"',
    'invalid escape inside double quotes': 'title: "C:\\Users\\me"',
    'text after a closing single quote': "title: 'one' two",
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
    'title: "Escaped \\"quote\\" and \\\\ backslash"',
    "title: 'It''s quoted'",
    'title: "A quoted value\n  over two lines"',
    'title: >- # a comment\n  folded',
    'title: Plain with a no-break space\u00a0#1 and:\u00a0kept',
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

test('decision entries must double-quote the title and every stories item', () => {
  const entry = (title, stories = '["#1"]') => `---\ntitle: ${title}\ntopic: x\nstories: ${stories}\n---\n`;
  assert.equal(unquotedDecision(entry('"Fine #1 \\"quoted\\""')), null);
  assert.equal(unquotedDecision(entry('"Fine"', '[]')), null);
  assert.equal(unquotedDecision(entry('"Fine"', '["#1", "#2"]')), null);
  for (const [shape, text] of Object.entries({
    'plain title': entry('Plain title'),
    'single-quoted title': entry("'Single'"),
    'unescaped quote in title': entry('"The "x" title"'),
    'title over two lines': '---\ntitle: "One\n  two"\n---\n',
    'unquoted stories item': entry('"Fine"', '[#241]'),
    'one stories item unquoted': entry('"Fine"', '["#1", #2]'),
  })) {
    assert.ok(unquotedDecision(text), `not flagged: ${shape}`);
  }
});
