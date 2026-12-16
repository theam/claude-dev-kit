---
title: Agents preload only the skills they run on every invocation; other skills load at their step
topic: orchestration
status: accepted
date: 2026-12-16
stories: ["#214"]
supersedes: null
superseded_by: null
related: ["orchestration/step-subagents-behind-ship-gate", "models/tier-defaults-from-replays"]
---

## Context

Claude Code injects the full text of every skill an agent lists under `skills:` when the agent starts. Each skill arrives as its own message, and the agent re-reads it on every API call. In #196's pilot, `coding-agent` started each run at about 60K tokens, and its ten preloaded skills were about 85K characters of that. Since #190, three of those skills (`create-pr`, `issue-update`, `fix-pr`) run in their own step subagents. Others are needed only on some stories.

## Decision

- An agent's `skills:` lists only the skills it runs on every invocation. That includes the gate skills it checks on every run (`coverage-check`, `e2e-generate`), because their rules for when a gate doesn't apply live in the skills.
- Any other skill an agent runs is loaded at the step that needs it, with the plain wording "load the `<skill>` skill".
- `coding-agent` keeps `pr-review`, `coverage-check` and `e2e-generate`. It loads `dev-kit-setup`, `figma-fetch`, `knowledge-base` (only when decision recording is on for the run) and `follow-ups` at their steps.
- To build the Ship package, `coding-agent` reads `create-pr` and `issue-update` as files, for reference only. It doesn't load them as skills, so it can't start running them in place of `pr-creator` and `issue-updater`.
- `pr-fixer` and `pr-reviewer` keep their gate skills. `fix-pr` loads `knowledge-base` itself when recording is on. `backlog-delegator`, `backlog-planner` and `plan-definer` keep only their own playbook.
- A test pins each agent's list and its load phrases. It also checks that every kit skill an agent names is preloaded, loaded at its step, or run by another agent.

## Reason and alternatives

- A probe confirmed on-demand loading on Claude Code 2.1.346. A `coding-agent` running as a plugin subagent called the Skill tool with both the bare name (`issue-fetch`) and the namespaced name (`fullstack-dev-kit:issue-fetch`), and got the full skill text both times. With the new wording, it loaded `figma-fetch` and `follow-ups` when the probe described those steps.
- Codex and the portable bundle have no preload. The bundle ships no agents, and those hosts load skills as each step calls for them. So nothing there changed, except the shared `fix-pr` wording.
- Rejected: loading `create-pr` and `issue-update` with the Skill tool at Ship. A loaded skill reads as instructions to follow, which risks `coding-agent` posting the PR itself.
- Rejected: moving the gate skills out of `pr-fixer` and `pr-reviewer` too. They re-check the gates on every run, and the savings are small.

## Consequences

- An agent's starting context drops by the size of the skills it no longer preloads. Measured first-call context, Haiku probe: `coding-agent` from 60.4K to 35.7K tokens; `backlog-delegator` from 47.1K to 29.4K; `pr-fixer` from 37.4K to 30.8K; `backlog-planner` from 36.7K to 30.1K; `plan-definer` from 30.2K to 29.4K. The replay result is in `docs/model-tiers/replays.md`.
- A story that reaches a conditional step pays for that skill only from that step on.
- Adding a skill to an agent's `skills:` now needs a matching change to the test, and a reason.

## History

- 2026-12-16 — #214: added.
