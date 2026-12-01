/*
 * Assertions over evals/communication/results/. Each scenario × agent that has been run gets:
 *   - one test for its deterministic checks (scenarios.json → checks),
 *   - one test for its judged rubric (if run with --judge).
 * Missing results are skipped, never passed.
 *
 *   node --test evals/communication/assert/communication-evals.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCheck } from './checks.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { scenarios } = JSON.parse(readFileSync(join(ROOT, 'scenarios.json'), 'utf8'));
const RESULTS = join(ROOT, 'results');
const agents = existsSync(RESULTS) ? readdirSync(RESULTS) : [];

for (const s of scenarios) {
  const runs = agents.flatMap((agent) =>
    readdirSync(join(RESULTS, agent))
      .filter((d) => d === s.id || d.startsWith(`${s.id}-r`))
      .map((d) => ({ agent, dir: join(RESULTS, agent, d), name: d })),
  );
  if (!runs.length) {
    test(`${s.id}`, (t) => t.skip('not run: node evals/communication/run/run.mjs --only ' + s.id));
    continue;
  }
  for (const r of runs) {
    const result = JSON.parse(readFileSync(join(r.dir, 'result.json'), 'utf8'));
    test(`${r.agent}/${r.name}: produced output`, () => {
      assert.ok(result.output.trim().length > 0, `empty output (exit ${result.exitCode}); see ${r.dir}/stderr.txt`);
    });
    test(`${r.agent}/${r.name}: deterministic checks`, () => {
      const failures = s.checks
        .map((c) => ({ c, res: runCheck(c, result, s.prompt) }))
        .filter((x) => !x.res.ok)
        .map((x) => `${x.c.type}: ${x.res.detail}`);
      assert.deepEqual(failures, [], `\n${failures.join('\n')}\n--- output ---\n${result.output}`);
    });
    const judgePath = join(r.dir, 'judge.json');
    test(`${r.agent}/${r.name}: rubric (judge)`, (t) => {
      if (!existsSync(judgePath)) return t.skip('run with --judge');
      const v = JSON.parse(readFileSync(judgePath, 'utf8'));
      assert.ok(!v.error, v.error);
      const failed = v.criteria.filter((c) => !c.pass).map((c) => `${c.n}. ${s.rubric[c.n - 1]}\n   → ${c.reason}`);
      assert.equal(v.criteria.length, s.rubric.length, 'judge did not grade every criterion');
      assert.deepEqual(failed, [], `\n${failed.join('\n')}\n--- output ---\n${result.output}`);
    });
  }
}
