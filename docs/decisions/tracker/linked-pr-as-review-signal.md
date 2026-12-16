---
title: "`tracker.reviewState: false` means the linked PR is the review signal"
topic: tracker
status: accepted
date: 2026-12-16
stories: ["#128"]
supersedes: null
superseded_by: null
related: ["pull-requests/github-closing-line"]
---

## Context

Some teams don't move a ticket to a review status: the PR that links it is the signal. `tracker.reviewState` could only hold a label, state, or transition ID to apply, so with nothing to apply `issue-update` asked again on every story.

## Decision

The boolean `tracker.reviewState: false` means no review transition. `issue-update` skips that step on every tracker and reports it as skipped; the comment and owner steps still run. The one-time question offers it only when no status matches, and only a person chooses it.

## Reason and alternatives

- A boolean can't be mistaken for a label or state name. Rejected: a string such as `"none"`, which would be applied as a label.
- A run that can't ask reports the transition as not done and saves nothing: a saved `false` applies to the whole team. A subagent returns the question to its caller, which asks it.
- Rejected: asking even when a status clearly matches. It adds a prompt for teams whose transition already works; a team that has a review status but doesn't use it sets `false` by hand.

## Consequences

- `false` stops the automatic transition only: when a person names a status for a ticket, it is applied that once and the setting stays.
- `null`, an empty string, or absent still means "not chosen yet", so configs with a saved or matching status behave as before.
- This repo has no review label and sets `false`.

## History

- 2026-12-16 — #128: added, including the named-status exception raised in review of the PR.
