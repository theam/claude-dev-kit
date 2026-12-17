---
title: "Agents preload only the skills they run on every invocation; other skills load at their step"
topic: orchestration
status: accepted
date: 2026-12-17
stories: ["#214"]
supersedes: null
superseded_by: null
related: ["orchestration/model-tiers-dropped"]
---

## Context

Claude Code injects the full text of every skill in an agent's `skills:` list when the agent starts, and the agent re-reads it on every API call. `coding-agent` preloaded eleven skills, and several of them run only on some stories.

## Decision

- An agent's `skills:` lists only what it runs on every invocation. That includes the gate skills (`coverage-check`, `e2e-generate`), because their rules for when a gate doesn't apply live in them.
- Any other skill is loaded once, at the step that needs it, by its full name: "load the `fullstack-dev-kit:<skill>` skill". `create-pr` loads only after the gates and self-review, and `issue-update` only once the PR exists.
- `knowledge-base` loads only when decision recording is on. `coding-agent` decides that once and tells `pr-fixer`; `fix-pr` reads the config only when its caller gives no state.
- `scripts/skill-preload.test.mjs` pins each agent's list and where `coding-agent` loads each skill.

## Reason and alternatives

- On-demand loading works. On Claude Code 2.1.346, a plugin subagent loaded `issue-fetch` by its bare and its namespaced name and got the full text both times, then loaded `figma-fetch` and `follow-ups` when a probe described those steps (#215).
- The full name is needed. On Claude Code 2.1.348, in a repo with its own `create-pr` skill, the bare name loaded the repo's skill and the full name loaded the kit's.
- Rejected: moving the gate skills out of `pr-fixer` and `pr-reviewer` too. They re-check the gates on every run.

## Consequences

- A story pays for a conditional skill only from the step that loads it.
- The recording rule is stated in `knowledge-base`, `coding-agent` and `fix-pr`, and the three change together.
- The `skills:` lists still use bare names, as before this change. The same probe, repeated with a repo's own `pr-review` skill, preloaded the repo's skill instead of the kit's; a full name in the list preloaded the kit's.
- Adding a skill to an agent's `skills:` needs a matching change to the test, and a reason.
- Codex and the portable bundle ship no agents and have no preload. Only the shared skill wording reaches them.

## History

- 2026-12-17 — #214: added.
