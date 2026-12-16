---
title: A step's default tier moves down only when replays of merged PRs show its quality holds
topic: models
status: accepted
date: 2026-12-15
stories: ["#196"]
supersedes: null
superseded_by: null
related: ["models/shipped-host-model-defaults", "models/cost-section-tier-line", "orchestration/step-subagents-behind-ship-gate"]
---

## Context

#192 shipped interim default tiers per step. #196 replaces the guess with evidence from replays of merged PRs, and will record the first cost-reduction baseline for #189.

## Decision

- Four merged PRs of this repo (#201, #203, #188, #108) are to be replayed with `replay-story` in two arms from the same base: every step on the session's model, and the shipped defaults.
- `create-pr` and `issue-update` never run in a replay, so a Ship check posts one frozen Ship package twice, by each step on `haiku` and on the session's model, to a local sandbox: a bare repo as the clone's `origin`, and `scripts/gh-sandbox.mjs` (dev-only) as `gh`. The kit needed no change for it: the PR goes to the clone's `origin`, the tracker to `tracker.repo`, and the step subagents take the approved content from their caller.
- A step drops one tier only if, on every PR where it ran (at least two), the gates pass as often, the review verdict holds with no new blocking finding, security misses nothing, the step's own output is correct, and its cost drops at least 25%. One regression keeps the default; an unmeasured step keeps it and says so.
- Per-step cost comes from a dev-only script, `scripts/replay-step-cost.mjs`, outside the bundle. It reads each subagent's `agentType` from Claude Code's `.meta.json` files.
- **Pilot (2026-12-15):** #201 in both arms, plus the Ship check. That is n=1, below the rule's minimum of two PRs, so no default moved. Results are in `docs/model-tiers/replays.md`. The other three PRs are not yet run.

## Reason and alternatives

- A cheaper default that regresses even once on four PRs would show up in real stories; the bar is unanimous because the sample is small.
- Reading `.meta.json` was rejected for the PR's Cost section (`models/cost-section-tier-line`): its format is undocumented and Codex has none. A local measurement tool can live with that; the product can't.
- Rejected: a third arm one tier down (deferred; not approved for now).

## Consequences

- `fix-pr`, the inline `pr-review`, `coverage-check` and `e2e-generate` are not measured in this repo and keep their defaults.
- The kit is this repo, so replays run with a plugin that may hold the merged answer. Both arms share it; the absolute distance from the merged PR is flattered.

## History

- 2026-12-15 — #196: added.
- 2026-12-15 — #196: pilot run on #201; the Ship check moved to a local sandbox; no default moved.
