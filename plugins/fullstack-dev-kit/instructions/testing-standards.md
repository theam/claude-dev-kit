# Testing Standards — Always-On Rules

Language-agnostic testing rules for every change the kit delivers. Stack-specific commands and frameworks live in the consuming repo's `CLAUDE.md`.

## The gates (adaptive to the project)

The kit enforces the project's **own** testing standard — it never imposes tests on a project that doesn't have them, and never scaffolds a test or e2e framework unprompted. **Detect what the repo actually has on every run** (it can change over time) and apply accordingly:

- **Coverage** — *if the project has a test suite with coverage tooling:* files touched by the change must not regress coverage and must meet the project's bar (default **≥ 95%** line/branch/function when the project sets none), verified with `coverage-check`. *If it has no test/coverage setup:* do not block — write tests for the changed behavior when a framework exists; if none exists, flag the gap and offer to set one up. Never invent infrastructure silently.
- **Behavioral tests** — every behavioral change gets a test that fails without it, **when the project has a test framework**. The standard is simple: **the suite must be able to catch a revert of this change** — a bug fix needs a regression test that fails when the fix is reverted; a test that passes regardless of the change asserts nothing. If there is no test framework and the user hasn't asked for one, recommend it — don't force it.
- **E2E** — user-facing changes get e2e coverage **when the project already does e2e** (`e2e-generate`), including edge cases: empty states, API failures/timeouts, validation errors, role differences, navigation/back-flow. No e2e setup → note the recommendation; don't scaffold a framework.
- **Suites pass** — every suite the project *does* have passes locally before a PR is created or updated.

**Never *silently* skip a gate.** When one doesn't apply (no test/e2e setup), report it plainly with a recommendation — a skipped gate is surfaced, not hidden. Teams that want a hard bar can set a `gates` policy in `.claude/dev-kit.json` (`coverage` / `e2e`: `auto` (default) · `required` · `off`); absent that, the kit auto-detects each run.

The **plan-approval gate** and the **security pass** are *not* adaptive — they always apply.

## Bounded test runs

A test run that hangs is a failing gate, never a run "still in progress". Every test run — unit, coverage, e2e, and any re-run while fixing — follows these rules:

- **Non-interactive.** No watch mode and no prompts: use the runner's single-run flag (e.g. `--no-watch`, `--watch=false`, `--run`) and set `CI=true` where the runner reads it.
- **Bounded.** Give every run a time limit: `gates.tests.timeout` in `.claude/dev-kit.json` when set to a positive number (minutes); otherwise a test-run limit the repo declares (its `CLAUDE.md`, or its CI test step's timeout — not the whole job's); otherwise about three times the suite's usual duration, never under 5 minutes, and **10 minutes** when that is unknown. A value that isn't a positive number is ignored, never passed into a command. Enforce it so the process actually stops — the host's command timeout, a `timeout` wrapper, or the runner's own global-timeout option.
- **Never in the background without a limit.** A background run carries the same limit and gets checked; a run with no output for the whole limit is hung.
- **On a timeout:** stop the run and its child processes (the ones you started, by task or process id — never by name with `pkill`/`killall`) and report the gate as failed: `TIMED OUT after <N> min`. Then find the cause: re-run the new or changed tests first, then the tests that cover the touched files, one at a time, each with a short per-test limit (the runner's per-test timeout where it has one); fix the cause and add a test that would have caught it. Skipping or deleting the hanging test is a forbidden shortcut (below).
- **Can't resolve it?** Stop waiting and escalate with the evidence: the command, the limit, and the suspect test go in the final report — and in the PR's "How it was verified", as a failed gate, if the user decides to open it anyway.

## Test quality

- Tests assert behavior, not implementation: a rename or refactor that preserves behavior should not break them.
- No assertion-free tests, no tests written only to move the coverage number — every test states a scenario a reviewer can read.
- Deterministic by construction: no real clocks, no unseeded randomness, no order dependence, no shared mutable fixtures across tests (clone or rebuild per test).
- One behavior per test; the name describes the scenario and expected outcome, not the method under test.
- Preserve existing test names when updating a file — history and review tooling depend on them.

## Test doubles

- Mock at architectural boundaries (HTTP, persistence, message bus, clock), not between collaborators of the same layer.
- Prefer real implementations in-memory over mocks when the framework provides them.
- A mock that mirrors the entire implementation is a smell — test one level higher instead.

## Forbidden shortcuts

Never, to make a gate pass: exclude files from coverage, add lint/coverage suppressions, weaken assertions, delete failing tests, or mark tests skipped. If a gate genuinely cannot be met (e.g. unreachable defensive code), remove the dead code or escalate the decision to the user — with the evidence.
