---
title: Story step subagents are launched from the main conversation, never nested
topic: orchestration
status: accepted
date: 2026-12-14
stories: ["#190"]
supersedes: null
superseded_by: null
related: ["orchestration/ship-gate-before-posting", "pull-requests/pr-body-built-by-script"]
---

## Context

#189 wants mechanical steps (fetching the ticket, opening the PR, updating the tracker) to run on a cheaper model, and only a subagent can run on a different model. These steps ran inside `coding-agent`, itself a subagent, so moving them into subagents there would need two levels of nesting. Claude Code allows three levels by default, Codex allows one (`agents.max_depth = 1`), and the Agent SDK documentation disagrees with itself on whether nesting works at all.

## Decision

`issue-fetch`, `create-pr` and `issue-update` run as their own subagents (`issue-fetcher`, `pr-creator`, `issue-updater`), launched by `work-story` from the main conversation. `coding-agent` never launches them as a subagent; it stops after self-review and returns a Ship package. When `coding-agent` is itself the main conversation, it launches them. On Codex, the `work-story` playbook spawns one subagent per step and runs the step inline when subagents aren't available. The kit never sets a nesting limit.

## Reason and alternatives

- One level below the main conversation fits every host's default, so nothing needs configuring.
- Rejected: launching them from inside `coding-agent`. Works on Claude Code only, and would need users to raise Codex's `agents.max_depth`.
- Rejected: shipping Codex custom agent files. They live in the user's or project's `.codex/agents/`, and no documented way for a plugin to ship them was found; a spawned subagent told to use the kit skill does the same.
- All three use `model: inherit` until tiers exist, so the output is the same as before.

## Consequences

- Each step subagent reads its own context, so a story may cost a little more until tiers make these steps cheaper.
- `coding-agent` still delegates to `security-reviewer` and `pr-fixer` one level further down. Fine on Claude Code; on a host that can't nest, that part is unchanged by this decision.

## History

- 2026-12-14 — #190: added.
