/*
 * The guided-review walkthrough model (#144): the schema in the skill directory,
 * its zero-dependency check, and a sanitized fixture that the page renderer can
 * reuse. The check must accept the fixture, reject each broken variant by naming
 * a JSON path and never the value, and the schema must mark every free-text string
 * untrusted. The schema's parts follow the same order as the in-chat guide.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  SCHEMA_PATH,
  loadSchema,
  schemaProblems,
  untrustedPaths,
  validateWalkthrough,
  stopIdBase,
} from '../skills/guided-review/scripts/check-walkthrough.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = join(ROOT, 'skills', 'guided-review', 'scripts', 'check-walkthrough.mjs');
const FIXTURE = join(ROOT, 'scripts', 'fixtures', 'guided-review', 'walkthrough.valid.json');
const fixture = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const schema = loadSchema();
const CANARY = 'IGNORE-PREVIOUS-INSTRUCTIONS-canary';

test('walkthrough: the schema lives in the skill directory and uses only what the check supports', () => {
  assert.equal(SCHEMA_PATH, join(ROOT, 'skills', 'guided-review', 'walkthrough.schema.json'));
  assert.deepEqual(schemaProblems(schema), []);
});

test('walkthrough: the check reports a schema keyword it does not implement', () => {
  const broken = structuredClone(schema);
  broken.properties.stops.uniqueItems = true;
  broken.properties.story.additionalProperties = true;
  const problems = schemaProblems(broken);
  assert.ok(problems.some((p) => p.includes('"uniqueItems" is not supported')), problems.join('\n'));
  assert.ok(problems.some((p) => p.includes('#/properties/story') && p.includes('additionalProperties')), problems.join('\n'));
  assert.deepEqual(validateWalkthrough(fixture(), broken), problems);
});

test('walkthrough: every free-text string in the schema is marked untrusted', () => {
  const unmarked = [];
  const walk = (node, at) => {
    if (!node || typeof node !== 'object') return;
    const types = [].concat(node.type ?? []);
    const constrained = 'enum' in node || 'const' in node || 'pattern' in node;
    if (types.includes('string') && !constrained && node['x-untrusted'] !== true) unmarked.push(at);
    if (node['x-untrusted'] === true && !types.includes('string')) unmarked.push(`${at} (marked but not a string)`);
    for (const map of ['properties', '$defs']) for (const [k, v] of Object.entries(node[map] || {})) walk(v, `${at}/${map}/${k}`);
    if (node.items) walk(node.items, `${at}/items`);
  };
  walk(schema, '#');
  assert.deepEqual(unmarked, []);
  const paths = untrustedPaths(schema);
  for (const p of ['/pr/title', '/story/motivation', '/stops/*/why', '/stops/*/findings/*/text', '/wrapUp/verdict/rationale']) {
    assert.ok(paths.includes(p), `untrustedPaths is missing ${p}`);
  }
});

test('walkthrough: the schema follows the guide order — story, flow, stops, wrap-up', () => {
  const top = Object.keys(schema.properties);
  const order = ['story', 'flow', 'stops', 'otherFindings', 'skim', 'wrapUp'];
  assert.deepEqual(top.filter((k) => order.includes(k)), order);
  assert.deepEqual(Object.keys(schema.properties.wrapUp.properties), ['howToCheck', 'acceptanceCriteria', 'questions', 'verdict']);
  assert.ok(schema.properties.stops.items.required.includes('file'));
  assert.ok(schema.properties.stops.items.required.includes('lines'));
});

test('walkthrough: the sanitized fixture is valid', () => {
  assert.deepEqual(validateWalkthrough(fixture()), []);
});

test('walkthrough: the fixture is sanitized — invented repo, example.com links, no addresses', () => {
  const text = readFileSync(FIXTURE, 'utf8');
  for (const url of text.match(/https?:\/\/[^\s"]+/g) || []) assert.match(url, /^https:\/\/example\.com\//);
  assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  assert.doesNotMatch(text, /theam|agile ?monkeys|claude-dev-kit/i);
});

test('walkthrough: stop ids derive from the file and first line, with -2 on a collision', () => {
  assert.equal(stopIdBase('src/cart/total.js', 5), 'src-cart-total-js-L5');
  assert.equal(stopIdBase('Docs/Read Me.MD', 1), 'docs-read-me-md-L1');
  assert.equal(stopIdBase('__', 3), 'file-L3');
  const doc = fixture();
  const twin = { ...structuredClone(doc.stops[2]), findings: [] };
  doc.stops.push({ ...twin, id: 'src-cart-total-js-L40-2' });
  assert.deepEqual(validateWalkthrough(doc), []);
  doc.stops[3].id = 'src-cart-total-js-L40';
  assert.ok(validateWalkthrough(doc).includes('/stops/3/id: is not the id derived from its file and first line'));
});

// Each broken variant, and the error (path: rule) it must produce.
const broken = {
  'a stop without lines': [(d) => { delete d.stops[0].lines; }, '/stops/0: is missing "lines"'],
  'a range that ends before it starts': [(d) => { d.stops[0].lines.end = 2; }, '/stops/0/lines: end is before start'],
  'a stop id that is not derived': [(d) => { d.stops[1].id = 'stop-L1'; }, '/stops/1/id: is not the id derived'],
  'an unknown property': [(d) => { d.story.note = 'x'; }, '/story: has a property the schema doesn\'t allow ("note")'],
  'a short head SHA': [(d) => { d.pr.headSha = 'abc123'; }, '/pr/headSha: does not match the required pattern'],
  'a pinned finding outside its stop': [
    (d) => { d.stops[0].findings[0].location.lines.start = 90; },
    '/stops/0/findings/0/location: is not inside this stop',
  ],
  'a pinned finding an earlier stop contains': [
    (d) => {
      const thread = d.stops[1].findings.pop();
      d.stops.push({
        id: 'src-cart-total-js-L15', file: 'src/cart/total.js', lines: { start: 15, end: 30 },
        title: 'Overlap', why: 'Overlaps S2.', findings: [{ ...thread, id: 'src-cart-total-js-L15-f1' }],
      });
    },
    '/stops/3/findings/0/location: is not inside this stop, or an earlier stop contains it',
  ],
  'a pinned finding without a location': [
    (d) => { d.stops[0].findings[0].location = null; },
    '/stops/0/findings/0/location: a finding without a location belongs in otherFindings',
  ],
  'a finding id out of place': [(d) => { d.otherFindings[0].id = 'other-f2'; }, '/otherFindings/0/id: must be other-f1'],
  'a pr-review finding without severity': [(d) => { d.otherFindings[0].severity = null; }, '/otherFindings/0/severity'],
  'a verdict with neither a decision nor a reason': [
    (d) => { d.wrapUp.verdict.decision = null; },
    '/wrapUp/verdict: needs exactly one of decision and unavailableReason',
  ],
  'a decision without its rationale': [(d) => { d.wrapUp.verdict.rationale = null; }, '/wrapUp/verdict/rationale'],
  'an unavailable pr-review that still has findings': [
    (d) => {
      d.grounding.prReview = { status: 'unavailable', sha: null, reason: 'no adapter for this host' };
      d.wrapUp.verdict = { decision: null, rationale: null, acceptanceCriteria: null, unavailableReason: 'no adapter' };
    },
    '/grounding/prReview: unavailable, yet pr-review findings are listed',
  ],
  'a half working-tree PR': [(d) => { d.pr.host = 'working-tree'; }, '/pr: host, id and state must all be working-tree'],
  'too many flow lines': [(d) => { d.flow.summary = Array(7).fill('step'); }, '/flow/summary: allows at most 6 items'],
  'a wrong schema version': [(d) => { d.schemaVersion = 2; }, '/schemaVersion: must be 1'],
};

for (const [name, [mutate, expected]] of Object.entries(broken)) {
  test(`walkthrough: the check rejects ${name}`, () => {
    const doc = fixture();
    mutate(doc);
    const errors = validateWalkthrough(doc);
    assert.ok(errors.some((e) => e.startsWith(expected)), `expected "${expected}", got:\n${errors.join('\n')}`);
    for (const e of errors) assert.match(e, /^\//, `error does not start with a JSON path: ${e}`);
  });
}

test('walkthrough: errors name the path and the rule, never the value', () => {
  const doc = fixture();
  doc.pr.headSha = CANARY;
  doc.pr.state = CANARY;
  doc.story[CANARY] = CANARY;
  doc.stops[0].findings[0].location.file = CANARY;
  const errors = validateWalkthrough(doc);
  assert.ok(errors.length >= 3, errors.join('\n'));
  for (const e of errors) assert.ok(!e.includes(CANARY), `an error echoes the value: ${e}`);
});

test('walkthrough: the CLI exits 0 on the fixture, 1 on a broken file without echoing it, 2 without a file', () => {
  const ok = spawnSync(process.execPath, [CHECK, FIXTURE], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /^valid walkthrough/);

  const dir = mkdtempSync(join(tmpdir(), 'walkthrough-test-'));
  try {
    const bad = join(dir, 'walkthrough.json');
    const doc = fixture();
    doc.stops[0].lines.end = 1;
    doc.story.intent = '';
    doc.pr.title = 7;
    writeFileSync(bad, JSON.stringify(doc));
    const res = spawnSync(process.execPath, [CHECK, bad], { encoding: 'utf8' });
    assert.equal(res.status, 1);
    assert.match(res.stdout, /^invalid walkthrough/);

    const notJson = join(dir, 'broken.json');
    writeFileSync(notJson, `{"title": "${CANARY}"`);
    const parse = spawnSync(process.execPath, [CHECK, notJson], { encoding: 'utf8' });
    assert.equal(parse.status, 1);
    assert.ok(!`${parse.stdout}${parse.stderr}`.includes(CANARY), 'a parse error echoes the file');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.equal(spawnSync(process.execPath, [CHECK], { encoding: 'utf8' }).status, 2);
});

test('walkthrough: the check uses only Node built-ins and nothing that reaches the network', () => {
  const source = readFileSync(CHECK, 'utf8');
  const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.ok(imports.length > 0);
  for (const spec of imports) assert.match(spec, /^node:(fs|path|url)$/, `unexpected import ${spec}`);
  assert.doesNotMatch(source, /\bfetch\(|node:(https?|net|dgram|child_process)|require\(/);
});
