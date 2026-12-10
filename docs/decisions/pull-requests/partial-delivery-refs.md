---
title: A PR that delivers part of a story uses `Refs #<number>`
topic: pull-requests
status: accepted
date: 2026-12-10
stories: ["#186"]
supersedes: null
superseded_by: null
related: ["pull-requests/github-closing-line"]
---

## Context

With `Closes #<number>` on every GitHub-tracked story PR, a PR that does not meet every acceptance criterion would still close the issue on merge and hide the remaining work.

## Decision

Such a PR ends with `Refs #<number>` instead, and its Summary says in one sentence what is left and why the issue stays open. `pr-review` accepts `Refs` only with that reason.

## Reason and alternatives

- The issue's open state keeps tracking the unfinished criteria.
- Rejected: always `Closes`, then reopening by hand — the same manual step the closing line removes.

## Consequences

- The person merging sees from the last line whether the story is complete.

## History

- 2026-12-10 — #186: added.
