---
title: "Story steps stay inline on the session's model; model tiers were tried and dropped"
topic: orchestration
status: accepted
date: 2026-12-16
stories: ["#189", "#214"]
supersedes: null
superseded_by: null
related: ["orchestration/skill-preload-every-run-only"]
---

## Context

#189 set out to cut a story's cost by choosing a model per step. On an integration branch, `issue-fetch`, `create-pr` and `issue-update` ran as subagents on cheaper tiers, with one extra approval before anything was posted. #220, a variant with those steps inline, was only tried locally and never pushed.

API-equivalent cost of a full `work-story`, from ticket to PR, with an Opus session. One run per cell:

| Story | v0.21.0 | Tiers |
|---|---|---|
| #203 | $1.35 | $1.80 |
| #201 | $1.48 | $1.83 |

## Decision

Drop #189. Its issues are closed as not planned, and nothing from the branch was merged into `main`. `coding-agent` keeps running the small steps itself, on the session's model, with the plan approval as the story's gate.

Only on-demand skill loading was kept, rewritten for `main` in #214: see [on-demand skill loading](skill-preload-every-run-only.md).

## Reason and alternatives

- The small steps were already cheap inline, because `coding-agent` had the context they need.
- Handing work to subagents, and the extra approval, made Opus do more work than the cheaper model saved.

## Consequences

- #214 claims no cost reduction.
- One run per cell shows a direction, not a precise difference.
- For the next cost idea: measure a full story early, and stop when the first number is bad.

## History

- 2026-12-16 — #214: added, after #189 was closed.
