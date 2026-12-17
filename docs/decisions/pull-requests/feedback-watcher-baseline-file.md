---
title: "`fix-pr` adapts to the feedback watcher's `BASELINE` file, not the other way round"
topic: pull-requests
status: accepted
date: 2026-12-17
stories: ["#233"]
supersedes: null
superseded_by: null
related: []
---

## Context

`fix-pr` step 9 starts `scripts/watch-pr-feedback.sh` after a push to catch late bot and CI feedback. It passed the ledger's ids as `BASELINE`, but the script reads `BASELINE` as the path of a file with one `kind<TAB>id` line per already-triaged item. The script stopped at once with exit 1, which step 9 didn't list, so the post-push window was skipped without anyone noticing.

## Decision

Fix the instruction, not the script. Step 9 writes the ledger's GitHub items to a temporary file and passes its path as `BASELINE`, always. It lists exit 1 (the watcher couldn't run) as "fix the call and re-run", never as a quiet window. A test reads the script's header (the `BASELINE` format, the kinds its row check accepts, the `# Exit:` line) and fails when step 9 drifts from it.

## Reason and alternatives

- The script's contract is documented in its header and sound; the skill was the side that drifted. Rejected: teaching the script to also accept a list of ids, which widens a working contract to fit one wrong caller.
- `BASELINE` is always passed: without it the watcher snapshots the PR when it starts, so feedback posted between the push and the start would count as already triaged.
- The script's header is the source of truth for the test, so a new exit code or kind there fails the test until step 9 names it.

## Consequences

- Changing the watcher's exit codes, kinds or `BASELINE` format means updating `fix-pr` step 9 in the same PR; the test enforces it.
- An exit 1 is never mistaken for a clean feedback window.

## History

- 2026-12-17 — #233: added.
