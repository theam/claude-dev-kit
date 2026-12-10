---
title: Confirm the run manifest at the approval gate
topic: delegation
status: accepted
date: 2026-12-10
stories: ["#161"]
supersedes: null
superseded_by: null
related: ["delegation/run-manifest-in-place-updates"]
---

## Context

`delegate-backlog` keeps a run manifest, a table of issue, provider, branch, run, PR, PR state and review verdict, as a comment on the parent issue. It used to post and update that comment with no confirmation, while the kit's other outward writes show the content and wait for a yes. After the gate, the command can hand later writes to the `backlog-delegator` subagent, and a subagent cannot ask the user anything.

## Decision

The approval gate also shows the manifest's first comment (the approved issues and the provider, every other cell `pending`) and the issue it goes on, and offers the `docs/` file instead. Delegation and the manifest are separate answers. The confirmed comment is posted from the main conversation right after the gate. The subagent never posts a manifest comment. It only updates the one its caller posted.

## Reason and alternatives

- Asking at the gate keeps the consent and the first post in the conversation where the user is, so the subagent hand-off still works.
- Rejected: asking at the first post after read-back, when the cells are filled. That needs the user present mid-run and does not fit the subagent hand-off.

## Consequences

- The manifest goes up before any trigger, with `pending` cells, so it is useful and resumable from the start.
- With no parent issue, the kit asks where the manifest goes. Without a yes, it stays in the conversation or the `docs/` file.

## History

- 2026-12-10 — #161: added.
