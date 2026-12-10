---
title: Run manifest updates in place need no new confirmation
topic: delegation
status: accepted
date: 2026-12-10
stories: ["#161"]
supersedes: null
superseded_by: null
related: ["delegation/run-manifest-consent-at-gate"]
---

## Context

Once the user confirms the first manifest comment, it changes many times as runs, PRs and reviews come back. Asking before every edit would make the manifest unusable on an async fan-out. Not asking at all would let new content reach the tracker unseen.

## Decision

Later updates edit the same comment, by the comment id the first post returned, and need no new confirmation, as long as they only fill or change the table's cells: values the API returned (branch, run or assignment link, PR link, PR state) and the review's verdict word. The provider chooses the branch name, so it is written as a code span with `|` escaped, and links are built only from URLs or numbers the API returned; a value that doesn't fit is confirmed again. Anything else is confirmed again, showing the new content: a new comment, another issue, a new column, a row for an issue the user didn't approve, or any free text. PR and issue text never go in the manifest. The review cell holds the verdict, not the findings. The user is told this when the first comment is confirmed.

## Reason and alternatives

- The first confirmation covers what the user saw: this table, on this issue, with these columns. Cell values from the API add no new kind of content.
- Rejected: confirming every update, which is too noisy for a long async run; and confirming only the first post with no limit on later edits, which would let untrusted text reach the tracker.

## Consequences

- The manifest carries only issue numbers, links, states and verdicts, so it stays low risk.

## History

- 2026-12-10 — #161: added.
