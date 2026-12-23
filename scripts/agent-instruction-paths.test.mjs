/*
 * Where the kit's instruction files are (#253). A subagent starts in the user's repo, so a
 * bare `instructions/<file>.md` sends it looking there. Claude Code replaces
 * ${CLAUDE_PLUGIN_ROOT} with the plugin's folder in agent text, so every agent that names
 * one of these files must say they are under it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');
const LOCATOR = "The kit's `instructions/` files are in `${CLAUDE_PLUGIN_ROOT}/instructions/`, not in the user's repo.";

const agents = readdirSync(new URL('agents/', ROOT))
  .filter((file) => file.endsWith('.md'))
  .map((file) => ({ file, text: read(`agents/${file}`) }));
const naming = agents.filter(({ text }) => /instructions\/[a-z]/.test(text));

test('every agent that names a kit instruction file says where those files are', () => {
  assert.ok(naming.length >= 6, 'the scan found fewer agents than expected');
  for (const { file, text } of naming) {
    assert.ok(text.includes(LOCATOR), `agents/${file} names an instructions/ file but not where the kit keeps them`);
  }
});

test('the instruction files the agents name exist', () => {
  for (const { file, text } of naming) {
    for (const [path] of text.matchAll(/instructions\/[\w/-]+\.md/g)) {
      assert.ok(existsSync(new URL(path, ROOT)), `agents/${file} names ${path}, which does not exist`);
    }
  }
});

test('security-reviewer opens its rulebook by full path and reports when it cannot', () => {
  const text = read('agents/security-reviewer.md');
  assert.ok(text.includes('Your rulebook is the kit instruction file `${CLAUDE_PLUGIN_ROOT}/instructions/secure-coding.md`'));
  assert.ok(text.includes("If you couldn't read the rulebook, say so in the verdict line."));
});

test('coding-agent stops with no PR when the security pass could not read its rulebook', () => {
  const text = read('agents/coding-agent.md').replace(/\s+/g, ' ');
  assert.ok(text.includes("A verdict that says the rulebook couldn't be read is not a pass: don't fix and re-run. Stop before Ship with no PR"),
    'an unread rulebook must stop the story, or a clean-looking diff still passes the gate');
  assert.ok(text.includes('Give any subagent you delegate to the full path of the files it must follow.'),
    "the repo's own subagents don't get ${CLAUDE_PLUGIN_ROOT} replaced");
});
