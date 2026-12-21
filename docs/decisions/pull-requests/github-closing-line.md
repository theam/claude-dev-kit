---
title: "Story PRs carry a `Closes #<number>` line when GitHub is both tracker and PR host"
topic: pull-requests
status: accepted
date: 2026-12-10
stories: ["#186"]
supersedes: null
superseded_by: null
related: ["pull-requests/partial-delivery-refs"]
---

## Context

GitHub closes an issue on merge only when the PR body has a closing keyword. `create-pr`'s template ended with `Issue: <link>`, which links the issue but leaves it open, so whether a story's issue closed depended on the agent adding a keyword on its own, in whatever wording.

## Decision

When `tracker.type` is `github` and `prHost` is `github`, the PR body's last line before the AI footer is exactly `Closes #<number>` (`Closes <owner>/<repo>#<number>` for an issue in another repo), and `create-pr` confirms it by reading back `closingIssuesReferences`. Every other tracker or host keeps `Issue: <link>`. `pr-review` blocks only when the issue would not close: it is not in `closingIssuesReferences` (any GitHub keyword counts) and there is no `Refs #<number>` with a reason. A different wording that still closes the issue is at most a nit.

## Reason and alternatives

- One fixed keyword makes every PR look the same and is easy to pin in a test. `Fixes` and `Resolves` work too, but mixing them is what the issue reported.
- Both conditions are needed: GitHub keywords do nothing in a Jira, Linear or Azure ticket, nor in a PR hosted outside GitHub.
- Blocking on the outcome, not the wording: an issue left open looks like unfinished work, but `pr-review` also reviews PRs the kit didn't write (delegated agents, colleagues), and `Fixes #N` closes the issue just as well. Rejected: blocking on the exact wording, which would make `fix-pr` rewrite an external PR body.

## Consequences

- Merging a story PR into the default branch closes its issue with no manual step.
- Self-review runs before the PR body exists, so the check there is `create-pr`'s read-back (one body fix and one re-read at most); `pr-review` enforces it when reviewing an existing PR.
- A PR into a branch other than the default one doesn't close its issue unless it is retargeted to the default branch: `create-pr` skips the read-back and reports it, and `pr-review` notes it without blocking.

## History

- 2026-12-10 — #186: added.
- 2026-12-10 — #186 (review): severity narrowed to "issue would not close"; wording only a nit; stacked-PR and bounded read-back rules added.
