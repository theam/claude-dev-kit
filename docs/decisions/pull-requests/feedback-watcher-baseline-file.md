---
title: "`fix-pr` adapts to the feedback watcher's `BASELINE` file, not the other way round"
topic: pull-requests
status: accepted
date: 2026-12-17
stories: ["#233", "#236"]
supersedes: null
superseded_by: null
related: []
---

## Context

`fix-pr` step 9 starts `scripts/watch-pr-feedback.sh` after a push to catch late bot and CI feedback. It passed the ledger's ids as `BASELINE`, but the script reads `BASELINE` as the path of a file with one `kind<TAB>id` line per already-triaged item. The script stopped at once with exit 1, which step 9 didn't list, so the post-push window was skipped without anyone noticing.

## Decision

Fix the instruction, not the script. Step 2 writes every GitHub item already on the PR, settled ones included, to a temporary file before it reads the feedback; step 9 passes that path as `BASELINE`, always. Exit 1 (the watcher couldn't run) is never a quiet window: a wrong call is fixed and re-run, and without `gh` or a sign-in the run stops retrying and reports the window as not checked. A test reads the script's header (the `BASELINE` format, the kinds its row check accepts, the `# Exit:` line) and fails when `fix-pr` drifts from it.

## Reason and alternatives

- The script's contract is documented in its header and sound; the skill was the side that drifted. Rejected: teaching the script to also accept a list of ids, which widens a working contract to fit one wrong caller.
- `BASELINE` is always passed: without it the watcher snapshots the PR when it starts, so feedback posted between the push and the start would count as already triaged.
- The list holds every item, not only the ledger's: the watcher reports whatever is missing from it, so comments in threads resolved before the run came back as new. It is written before the feedback is read, so a comment that lands in between is reported again rather than lost.
- The script's header is the source of truth for the test, so a new exit code or kind there fails the test until step 9 names it and step 2 writes it from the same endpoint, paginated, into `BASELINE`.

## Consequences

- Changing the watcher's exit codes, kinds or `BASELINE` format means updating `fix-pr` steps 2 and 9 in the same PR; the tests enforce it.
- An exit 1 is never mistaken for a clean feedback window.

## History

- 2026-12-17 — #233: added.
- 2026-12-19 — #236: the list covers settled items too, and exit 1 without `gh` stops instead of retrying. A test pins step 2's commands to the watcher's endpoints and kinds, and each exit 1 has a stated way out.
