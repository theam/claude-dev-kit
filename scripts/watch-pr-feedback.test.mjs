/*
 * fix-pr §9 must call the feedback watcher the way the script reads its input (#233).
 * The script's header is the contract: BASELINE is a file of `kind<TAB>id` lines, the
 * kinds are the ones its row check accepts, and `# Exit:` lists every exit code.
 * A §9 that drifts from it (ids passed inline, an exit code left out) silently skips
 * the post-push feedback window.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SCRIPT = read('scripts/watch-pr-feedback.sh');
const SKILL = read('skills/fix-pr/SKILL.md');

const section = (() => {
  const start = SKILL.indexOf('## 9.');
  assert.ok(start >= 0, 'skills/fix-pr/SKILL.md lost its "## 9." section');
  const end = SKILL.indexOf('\n## ', start + 1);
  return SKILL.slice(start, end < 0 ? undefined : end);
})();
const flat = section.replace(/\s+/g, ' ');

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
  assert.match(section, /BASELINE="\$BASELINE" [^\n]*watch-pr-feedback\.sh/, 'the §9 example must pass the file path');
  assert.ok(!section.includes('<ledger github ids>'), 'fix-pr §9 passes ids where the script expects a file');
});

test('§9 names exactly the kinds the script accepts', () => {
  const accepted = SCRIPT.match(/\$1 !~ \/\^\(([a-z|]+)\)\$\//);
  assert.ok(accepted, 'could not find the kind check in watch-pr-feedback.sh');
  const kinds = accepted[1].split('|').sort();

  const sentence = flat.match(/`kind` is (.*?)[;.] /);
  assert.ok(sentence, 'fix-pr §9 must say what `kind` is');
  const named = [...sentence[1].matchAll(/`([a-z]+)`/g)].map((m) => m[1]).sort();
  assert.deepEqual(named, kinds, 'fix-pr §9 and the script disagree on the BASELINE kinds');

  const example = section.match(/printf '%s\\t%s\\n' (.*?) >/);
  assert.ok(example, 'the §9 example must write the BASELINE file');
  const used = [...example[1].matchAll(/\b([a-z]+) <id>/g)].map((m) => m[1]).sort();
  assert.deepEqual(used, kinds, 'the §9 example writes kinds the script does not accept');
});
