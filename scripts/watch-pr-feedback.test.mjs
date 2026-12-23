/*
 * fix-pr §9 must call the feedback watcher the way the script reads its input (#233).
 * The script's header is the contract: BASELINE is a file of `kind<TAB>id` lines, the
 * kinds are the ones its row check accepts, and `# Exit:` lists every exit code.
 * A §9 that drifts from it (ids passed inline, an exit code left out) silently skips
 * the post-push feedback window.
 * §2 writes that file: it must list every item on the PR, not only the ledger's (#236).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SCRIPT = read('scripts/watch-pr-feedback.sh');
const SKILL = read('skills/fix-pr/SKILL.md');

const sectionOf = (n) => {
  const start = SKILL.indexOf(`## ${n}.`);
  assert.ok(start >= 0, `skills/fix-pr/SKILL.md lost its "## ${n}." section`);
  const end = SKILL.indexOf('\n## ', start + 1);
  return SKILL.slice(start, end < 0 ? undefined : end);
};
const flatten = (text) => text.replace(/\s+/g, ' ');
const section = sectionOf(9);
const flat = flatten(section);
const gather = sectionOf(2);

test('§9 lists every exit code on the script header', () => {
  const line = SCRIPT.match(/^# Exit:(.*)$/m);
  assert.ok(line, 'watch-pr-feedback.sh lost its "# Exit:" header line');
  const codes = [...line[1].matchAll(/(\d+) [a-z]/g)].map((m) => m[1]);
  assert.ok(codes.length > 0, 'no exit codes parsed from the "# Exit:" line');
  for (const code of codes) {
    assert.ok(flat.includes(`**${code}**`), `fix-pr §9 does not list exit **${code}**`);
  }
});

test('§9 says exit 1 never closes the feedback window', () => {
  assert.match(flat, /\*\*1\*\* = [^;]*couldn't run/);
  assert.ok(flat.includes('it never counts as a quiet window'), 'fix-pr §9 must say exit 1 is never a quiet window');
});

test('§9 passes BASELINE as a file in the format the script reads', () => {
  const header = SCRIPT.match(/^#\s+BASELINE\s+file of .*"([^"]+)" per line/m);
  assert.ok(header, 'watch-pr-feedback.sh lost its BASELINE header line');
  const format = header[1];
  assert.equal(format, 'kind<TAB>id');
  assert.ok(flat.includes('`BASELINE`, the path of a file'), 'fix-pr §9 must say BASELINE is a file path');
  assert.ok(flat.includes(`one \`${format}\` line per item`), `fix-pr §9 must give the \`${format}\` line format`);
  assert.match(section, /BASELINE="<path from step 2>" [^\n]*watch-pr-feedback\.sh/, 'the §9 example must pass the file §2 wrote');
  assert.ok(!section.includes('<ledger github ids>'), 'fix-pr §9 passes ids where the script expects a file');
});

test('§9 starts the watcher with the form Claude Code replaces, not a shell variable (#248)', () => {
  const line = section.split('\n').find((l) => l.startsWith('BASELINE='));
  assert.ok(line, 'fix-pr §9 lost its Claude Code command');
  assert.ok(line.includes('"${CLAUDE_PLUGIN_ROOT}"/scripts/watch-pr-feedback.sh'), 'Bash has no CLAUDE_PLUGIN_ROOT: §9 must use ${CLAUDE_PLUGIN_ROOT}, which Claude Code replaces with the real path');
});

test('§9 names exactly the kinds the script accepts', () => {
  const accepted = SCRIPT.match(/\$1 !~ \/\^\(([a-z|]+)\)\$\//);
  assert.ok(accepted, 'could not find the kind check in watch-pr-feedback.sh');
  const kinds = accepted[1].split('|').sort();

  const sentence = flat.match(/`kind` is (.*?)[;.] /);
  assert.ok(sentence, 'fix-pr §9 must say what `kind` is');
  const named = [...sentence[1].matchAll(/`([a-z]+)`/g)].map((m) => m[1]).sort();
  assert.deepEqual(named, kinds, 'fix-pr §9 and the script disagree on the BASELINE kinds');

  const used = [...gather.matchAll(/"([a-z]+)\\t\\\(\.id\)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(used, kinds, 'the §2 commands must write exactly the kinds the script accepts');
});

test('§2 lists every item on the PR before reading the feedback, and §9 reuses that file (#236)', () => {
  const text = flatten(gather);
  assert.ok(text.includes('first list every item already on the PR'), 'fix-pr §2 must list every item, not only the ledger');
  assert.ok(text.includes('resolved and outdated threads, review bodies and conversation comments included'), 'fix-pr §2 must include settled items');
  assert.ok(text.includes('before reading the feedback'), 'a list made after reading can hide a comment nobody read');
  assert.ok(text.includes("don't triage them"), 'items outside the ledger are only there to be skipped');
  // The same three endpoints the watcher reads, so nothing it sees is missing from the list.
  for (const path of ['pulls/<pr>/comments', 'issues/<pr>/comments', 'pulls/<pr>/reviews']) {
    assert.ok(gather.includes(path), `fix-pr §2 does not list ${path}`);
    assert.ok(SCRIPT.includes(path.replace('<pr>', '$PR')), `the watcher no longer reads ${path}`);
  }
  assert.ok(flat.includes('the file step 2 wrote, not a new one built now'), 'fix-pr §9 must reuse the §2 file');
  assert.ok(flat.includes('append their `kind<TAB>id` to the `BASELINE` file'), 'a second round must not report the same items again');
});

test('§9 stops when the call cannot fix exit 1, and §10 reports the window as not checked (#236)', () => {
  assert.ok(flat.includes("(no `gh`, not signed in), don't retry"), 'fix-pr §9 must not loop without gh');
  assert.ok(flatten(sectionOf(10)).includes('`feedback window: not checked (<reason>)`'), 'fix-pr §10 must report the unchecked window');
});

test('§2 writes each endpoint the watcher reads under the same kind, paginated, into BASELINE (#236)', () => {
  const pairs = SCRIPT.split('\n').filter((l) => l.includes('(.id|tostring)'))
    .map((l) => [l.match(/\$REPO\/([a-z]+\/\$PR\/[a-z]+)"/)[1].replace('$PR', '<pr>'), l.match(/\[\\"([a-z]+)\\",\(\.id\|tostring\)/)[1]]);
  assert.equal(pairs.length, 3, "could not read the watcher's endpoints");
  for (const [path, kind] of pairs) {
    const line = gather.split('\n').find((l) => l.includes(`/${path}"`));
    assert.ok(line, `fix-pr §2 does not list ${path}`);
    assert.match(line, /^gh api --paginate /, `${path} must be read with --paginate`);
    assert.ok(line.includes(`'.[] | "${kind}\\t\\(.id)"'`), `${path} must be written as ${kind}, every item`);
    assert.match(line, />>?"\$BASELINE"/, `${path} must be written into the BASELINE file`);
  }
});

test('§2 and §9 give every exit 1 a way out instead of a retry loop (#236)', () => {
  const text = flatten(gather);
  assert.ok(text.includes('redo all three once. If it fails again, don\'t run the watcher'), 'fix-pr §2 must not loop on a failed list');
  assert.ok(text.includes("`feedback window: not checked (could not list the PR's items: <reason>)`"), 'fix-pr §2 must report why the window was not checked');
  assert.ok(flat.includes('If the `BASELINE` file is missing, don\'t build a new one or pass an empty one: redo step 2'), 'fix-pr §9 must recover a lost BASELINE through step 2');
  assert.ok(flat.includes('`could not resolve owner/repo`'), 'fix-pr §9 must say what to do with the watcher\'s owner/repo error');
  assert.ok(SCRIPT.includes('could not resolve owner/repo'), 'the watcher no longer prints that message');
});
