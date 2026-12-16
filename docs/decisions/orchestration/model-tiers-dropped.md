---
title: "Story steps stay inline on the session's model; model tiers were tried and dropped"
topic: orchestration
status: accepted
date: 2026-12-16
stories: ["#189", "#214"]
supersedes: null
superseded_by: null
related: []
---

## Context

#189 set out to cut a story's cost by choosing a model per step. On an integration branch, `issue-fetch`, `create-pr` and `issue-update` ran as subagents on cheaper tiers, with one extra approval before anything was posted. #220 then moved those steps back inline.

API-equivalent cost of a full `work-story`, from ticket to PR, in a local sandbox with an Opus session. One run per cell:

| Story | v0.21.0 | Tiers | Tiers, steps inline again |
|---|---|---|---|
| #203 | $1.35 | $1.80 | $1.89 |
| #201 | $1.48 | $1.83 | not run |

About $0.39 of the $1.89 came from a subagent's cache expiring after a 5-minute gap, during an elective extra test and a slow security review.

## Decision

Drop #189. Its issues are closed as not planned, and nothing from the branch was merged into `main`. `coding-agent` keeps running the small steps itself, on the session's model, with the plan approval as the story's gate.

Only on-demand skill loading was kept, rewritten for `main` in #214: agents preload what they run on every invocation and load other skills at their step.

## Reason and alternatives

- The small steps were already cheap inline, because `coding-agent` had the context they need.
- Handing work to subagents, and the extra approval, made Opus write more.
- Rejected: keeping the tiers with the steps inline. The one run cost more than v0.21.0, even without the expired cache.

## Consequences

- #214 claims no cost reduction. On-demand loading is estimated at $0.06–0.10 per story, and single runs vary by more than that.
- One run per cell shows a direction, not a precise difference.
- For the next cost idea: measure a full story early, and stop when the first number is bad.

## History

- 2026-12-16 — #214: added, after #189 was closed.
