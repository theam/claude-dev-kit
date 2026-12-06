#!/usr/bin/env node
/*
 * check-walkthrough: validate a guided-review walkthrough file against
 * walkthrough.schema.json, then against the model rules a schema can't express
 * (derived stop ids, findings pinned inside their stop, a verdict or a reason).
 *
 *   node check-walkthrough.mjs <walkthrough.json>
 *
 * Exit 0: valid. Exit 1: invalid, one error per line. Exit 2: usage.
 *
 * Zero dependencies, Node built-ins only, no network. The file holds PR, ticket
 * and diff text, so an error names the JSON path and the rule, never a value or
 * an unknown key: nothing from the file is echoed back. It reads a regular file
 * only, at most MAX_BYTES. It supports only the schema keywords
 * listed in SUPPORTED; a schema that uses any other keyword is reported, so the
 * schema can't rely on a rule this check would silently skip.
 */
import { closeSync, constants, fstatSync, openSync, readSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'walkthrough.schema.json');
export const MAX_BYTES = 2 * 1024 * 1024;

const ANNOTATIONS = new Set(['$schema', '$id', '$comment', 'title', 'description', 'x-untrusted']);
const SUPPORTED = new Set([
  ...ANNOTATIONS,
  '$defs', '$ref', 'type', 'enum', 'const', 'pattern', 'minLength', 'minimum',
  'minItems', 'maxItems', 'required', 'properties', 'additionalProperties', 'items',
]);
const TYPES = new Set(['object', 'array', 'string', 'integer', 'number', 'boolean', 'null']);

export function loadSchema(path = SCHEMA_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function resolveRef(root, ref) {
  const m = /^#\/\$defs\/([A-Za-z0-9_]+)$/.exec(ref);
  return m && root.$defs && Object.hasOwn(root.$defs, m[1]) ? root.$defs[m[1]] : undefined;
}

/* Every sub-schema with the pointer it sits at in the schema file. */
function schemaNodes(node, at, out = []) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return out;
  out.push({ node, at });
  for (const map of ['properties', '$defs']) {
    for (const [k, child] of Object.entries(node[map] || {})) schemaNodes(child, `${at}/${map}/${k}`, out);
  }
  if (node.items) schemaNodes(node.items, `${at}/items`, out);
  return out;
}

/** Problems with the schema itself: unsupported keywords, broken refs, open objects. */
export function schemaProblems(schema) {
  const problems = [];
  for (const { node, at } of schemaNodes(schema, '#')) {
    for (const key of Object.keys(node)) {
      if (!SUPPORTED.has(key)) problems.push(`schema ${at}: keyword "${key}" is not supported by this check`);
    }
    if ('$ref' in node) {
      if (!resolveRef(schema, node.$ref)) problems.push(`schema ${at}: $ref must point at an entry of #/$defs`);
      for (const key of Object.keys(node)) {
        if (key !== '$ref' && !ANNOTATIONS.has(key)) problems.push(`schema ${at}: "${key}" next to $ref is not supported`);
      }
    }
    const types = node.type === undefined ? [] : [].concat(node.type);
    for (const t of types) if (!TYPES.has(t)) problems.push(`schema ${at}: unknown type "${t}"`);
    if (types.includes('object') && node.additionalProperties !== false) {
      problems.push(`schema ${at}: an object must set additionalProperties to false`);
    }
    if ('additionalProperties' in node && node.additionalProperties !== false) {
      problems.push(`schema ${at}: additionalProperties is supported only as false`);
    }
    if ('pattern' in node) {
      try { new RegExp(node.pattern, 'u'); } catch { problems.push(`schema ${at}: pattern is not a valid regular expression`); }
    }
  }
  return problems;
}

// The paths of every value marked x-untrusted, with "*" for an array item:
// "/stops/*/why" is the why of every stop. A renderer escapes these; a test
// checks every free-text string is among them.
export function untrustedPaths(schema) {
  const paths = [];
  const visit = (node, at, depth) => {
    if (depth > 20 || !node) return;
    if (node.$ref) return visit(resolveRef(schema, node.$ref), at, depth + 1);
    if (node['x-untrusted'] === true) paths.push(at || '/');
    for (const [k, child] of Object.entries(node.properties || {})) visit(child, `${at}/${k}`, depth + 1);
    if (node.items) visit(node.items, `${at}/*`, depth + 1);
  };
  visit(schema, '', 0);
  return paths;
}

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function typeMatches(allowed, actual) {
  return allowed.includes(actual) || (actual === 'integer' && allowed.includes('number'));
}

function check(root, node, value, at, errors) {
  if (node.$ref) node = resolveRef(root, node.$ref);
  const where = at || '/';
  if (node.type !== undefined) {
    const allowed = [].concat(node.type);
    if (!typeMatches(allowed, typeOf(value))) {
      errors.push(`${where}: must be ${allowed.join(' or ')}`);
      return;
    }
  }
  if (node.enum && !node.enum.includes(value)) errors.push(`${where}: is not one of the allowed values`);
  if ('const' in node && value !== node.const) errors.push(`${where}: must be ${JSON.stringify(node.const)}`);
  if (value === null) return;

  if (typeof value === 'string') {
    if (node.minLength !== undefined && [...value].length < node.minLength) errors.push(`${where}: is shorter than ${node.minLength}`);
    if (node.pattern !== undefined && !new RegExp(node.pattern, 'u').test(value)) errors.push(`${where}: does not match the required pattern`);
  }
  if (typeof value === 'number' && node.minimum !== undefined && value < node.minimum) {
    errors.push(`${where}: is below ${node.minimum}`);
  }
  if (Array.isArray(value)) {
    if (node.minItems !== undefined && value.length < node.minItems) errors.push(`${where}: needs at least ${node.minItems} items`);
    if (node.maxItems !== undefined && value.length > node.maxItems) errors.push(`${where}: allows at most ${node.maxItems} items`);
    if (node.items) value.forEach((item, i) => check(root, node.items, item, `${at}/${i}`, errors));
  }
  if (typeOf(value) === 'object') {
    for (const key of node.required || []) {
      if (!Object.hasOwn(value, key)) errors.push(`${where}: is missing "${key}"`);
    }
    const props = node.properties || {};
    for (const key of Object.keys(value)) {
      if (Object.hasOwn(props, key)) check(root, props[key], value[key], `${at}/${key}`, errors);
      else if (node.additionalProperties === false) {
        errors.push(`${where}: has a property the schema doesn't allow`);
      }
    }
  }
}

// The stop id for a file and first line, before any collision suffix. The rule
// is stated once, in SKILL.md step 4; this implements it.
export function stopIdBase(file, start) {
  const slug = file.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'file';
  return `${slug}-L${start}`;
}

/* Rules on a document that already matches the schema. */
function modelProblems(doc) {
  const errors = [];
  const ranges = [];
  const visitLocation = (loc, at) => {
    if (loc && loc.lines.end < loc.lines.start) errors.push(`${at}/lines: end is before start`);
  };

  // Stops: ids derived from the location; a range runs forwards.
  const seen = new Map();
  doc.stops.forEach((stop, i) => {
    const at = `/stops/${i}`;
    if (stop.lines.end < stop.lines.start) errors.push(`${at}/lines: end is before start`);
    const base = stopIdBase(stop.file, stop.lines.start);
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    const expected = n === 1 ? base : `${base}-${n}`;
    if (stop.id !== expected) errors.push(`${at}/id: is not the id derived from its file and first line`);
    ranges.push(stop);
  });

  // Findings: pinned under the first stop that contains their first line; ids follow their place.
  const allFindings = [];
  doc.stops.forEach((stop, i) => {
    stop.findings.forEach((f, j) => {
      const at = `/stops/${i}/findings/${j}`;
      allFindings.push({ f, at });
      if (f.id !== `${stop.id}-f${j + 1}`) errors.push(`${at}/id: must be the stop id followed by -f${j + 1}`);
      if (!f.location) {
        errors.push(`${at}/location: a finding without a location belongs in otherFindings`);
        return;
      }
      const first = ranges.find((s) => s.file === f.location.file
        && s.lines.start <= f.location.lines.start && f.location.lines.start <= s.lines.end);
      if (first !== stop) errors.push(`${at}/location: is not inside this stop, or an earlier stop contains it`);
    });
  });
  // Not checked yet: an Other finding whose location falls inside a stop. A file can
  // be both a stop and safe to skim, and skim entries are free text (deferred to #155).
  doc.otherFindings.forEach((f, j) => {
    const at = `/otherFindings/${j}`;
    allFindings.push({ f, at });
    if (f.id !== `other-f${j + 1}`) errors.push(`${at}/id: must be other-f${j + 1}`);
  });
  for (const { f, at } of allFindings) {
    visitLocation(f.location, `${at}/location`);
    if (f.source === 'pr-review' && f.severity === null) errors.push(`${at}/severity: a pr-review finding keeps its severity`);
    if (f.source === 'review-thread' && f.severity !== null) errors.push(`${at}/severity: a review thread has no severity`);
  }
  // The flow diagram: unique node ids, every edge joins two of them, and every
  // node is on an edge (the chat shows the diagram one line per edge).
  if (doc.flow.diagram) {
    const ids = new Set();
    doc.flow.diagram.nodes.forEach((node, i) => {
      if (ids.has(node.id)) errors.push(`/flow/diagram/nodes/${i}/id: repeats an earlier node id`);
      ids.add(node.id);
    });
    const onEdge = new Set();
    doc.flow.diagram.edges.forEach((edge, i) => {
      for (const end of ['from', 'to']) {
        if (!ids.has(edge[end])) errors.push(`/flow/diagram/edges/${i}/${end}: is not a node id`);
        onEdge.add(edge[end]);
      }
    });
    doc.flow.diagram.nodes.forEach((node, i) => {
      if (!onEdge.has(node.id)) errors.push(`/flow/diagram/nodes/${i}: is on no edge`);
    });
  }

  doc.wrapUp.acceptanceCriteria.forEach((c, i) => visitLocation(c.location, `/wrapUp/acceptanceCriteria/${i}/location`));
  doc.wrapUp.questions.forEach((q, i) => visitLocation(q.location, `/wrapUp/questions/${i}/location`));

  // The PR: a working-tree guide says so in all three places and has no head SHA.
  const wt = [doc.pr.host === 'working-tree', doc.pr.id === 'working-tree', doc.pr.state === 'working-tree'];
  if (wt.some(Boolean) && !wt.every(Boolean)) errors.push('/pr: host, id and state must all be working-tree, or none of them');
  const workingTree = wt.every(Boolean);
  if (workingTree && doc.pr.headSha !== null) errors.push('/pr/headSha: a working-tree guide has no head SHA');
  if (!workingTree && doc.pr.headSha === null) errors.push('/pr/headSha: a PR guide keeps its head SHA');

  // pr-review and the verdict: a decision, or the reason there is none.
  const { prReview } = doc.grounding;
  const { verdict } = doc.wrapUp;
  if ((verdict.decision === null) === (verdict.unavailableReason === null)) {
    errors.push('/wrapUp/verdict: needs exactly one of decision and unavailableReason');
  }
  if (verdict.decision !== null && verdict.rationale === null) errors.push('/wrapUp/verdict/rationale: a decision quotes its rationale');
  if (verdict.decision !== null && verdict.acceptanceCriteria === null) {
    errors.push("/wrapUp/verdict/acceptanceCriteria: a decision keeps pr-review's acceptance-criteria line");
  }
  if (prReview.status === 'unavailable') {
    if (prReview.reason === null) errors.push('/grounding/prReview/reason: say why no findings are available');
    if (verdict.decision !== null) errors.push('/wrapUp/verdict/decision: there is no agent verdict without pr-review');
    if (allFindings.some(({ f }) => f.source === 'pr-review')) errors.push('/grounding/prReview: unavailable, yet pr-review findings are listed');
    if (doc.wrapUp.questions.some((q) => q.source === 'pr-review')) errors.push('/wrapUp/questions: unavailable pr-review, yet a question is attributed to it');
  } else {
    if (!workingTree && prReview.sha === null) errors.push('/grounding/prReview/sha: name the head SHA pr-review reviewed');
    if (prReview.sha !== null && prReview.sha !== doc.pr.headSha && prReview.reason === null) {
      errors.push('/grounding/prReview/reason: pr-review reviewed another SHA than the head; say so');
    }
  }
  if (workingTree && prReview.sha !== null) errors.push('/grounding/prReview/sha: a working-tree guide has no pr-review SHA');
  return errors;
}

/** All errors for a parsed walkthrough document; an empty list means valid. */
export function validateWalkthrough(doc, schema = loadSchema()) {
  const problems = schemaProblems(schema);
  if (problems.length) return problems;
  const errors = [];
  check(schema, schema, doc, '', errors);
  return errors.length ? errors : modelProblems(doc);
}

/** Read, parse and validate a file. Never includes the file's content in an error. */
export function checkFile(path, schema = loadSchema()) {
  let fd;
  // Non-blocking, so a FIFO can't hang the open; anything but a regular file is refused next.
  try { fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0)); } catch { return ['the file cannot be read']; }
  let buf;
  try {
    if (!fstatSync(fd).isFile()) return ['the file is not a regular file'];
    buf = Buffer.alloc(MAX_BYTES + 1);
    let size = 0;
    for (let n; size < buf.length && (n = readSync(fd, buf, size, buf.length - size, null)) > 0;) size += n;
    if (size > MAX_BYTES) return [`the file is larger than ${MAX_BYTES} bytes`];
    buf = buf.subarray(0, size);
  } catch {
    return ['the file cannot be read'];
  } finally {
    closeSync(fd);
  }
  let doc;
  try { doc = JSON.parse(buf.toString('utf8')); } catch { return ['the file is not valid JSON']; }
  return validateWalkthrough(doc, schema);
}

function main(args) {
  if (args.length !== 1 || args[0].startsWith('-')) {
    process.stderr.write('usage: node check-walkthrough.mjs <walkthrough.json>\n');
    return 2;
  }
  const errors = checkFile(resolve(args[0]));
  if (errors.length) {
    process.stdout.write(`invalid walkthrough (${errors.length} error${errors.length === 1 ? '' : 's'}):\n${errors.map((e) => `- ${e}`).join('\n')}\n`);
    return 1;
  }
  process.stdout.write('valid walkthrough\n');
  return 0;
}

const invokedDirectly = () => {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
};
if (process.argv[1] && invokedDirectly()) process.exitCode = main(process.argv.slice(2));
