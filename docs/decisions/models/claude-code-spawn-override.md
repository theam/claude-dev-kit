---
title: Claude Code applies a step's tier through the subagent launch, checked against the aliases it accepts
topic: models
status: accepted
date: 2026-12-15
stories: ["#193"]
supersedes: null
superseded_by: null
related: ["models/tier-resolution-fallback", "models/shipped-host-model-defaults", "orchestration/step-subagents-behind-ship-gate"]
---

## Context

#192 resolves a model and effort per step. On Claude Code a subagent's model can come from its definition's frontmatter, from `CLAUDE_CODE_SUBAGENT_MODEL`, or from the `model` and `effort` passed when it is launched. Claude Code's subagent documentation (code.claude.com/docs/en/sub-agents, read 2026-12-15) says the launch's `model` takes an alias only (`sonnet`, `opus`, `haiku`, `fable`), not a full model id or `inherit`, and that the launch's `effort` needs Claude Code v2.1.292 or later.

## Decision

- Every launcher of a step subagent runs `scripts/model-tiers.mjs resolve --host claude-code --step <step>` first and passes the non-null `model` and `effort` to the launch. The launchers are `coding-agent` for its five step subagents, `/work-story` for `coding-agent` and `guided-review` for `pr-reviewer`. The agents keep `model: inherit`, so the session's model stays the fallback.
- The accepted values live in `scripts/lib/model-defaults.json` (`spawn.claude-code`), next to the defaults: the four aliases, and the efforts `low` to `max`. A model outside the list uses the session's model; an effort outside it is dropped and the model kept. Each case gives a warning, and `check` shows the same warning. A runtime fallback is the second net: if Node is missing or the launch rejects a value, the step launches without them.
- Steps `coding-agent` runs inline (the self-review, `coverage-check`, `e2e-generate`) stay on its model.

## Reason and alternatives

- The launch parameter is the only place a team's config can reach. Frontmatter is static, and `CLAUDE_CODE_SUBAGENT_MODEL` is one model for every step.
- A shipped list makes the fallback scripted, tested and visible in `check`, at the cost of a kit update when Claude Code adds an alias. Rejected: relying only on the launch rejecting a value, which is untestable and lets `check` pass a full id.
- Rejected for now: making the inline steps subagents so they get their own tier. That is a separate change, like #190.

## Consequences

- With no `models` block, Claude Code story runs now use the shipped defaults, including `opus` for `coding-agent`.
- `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1`, a mod's spawn hook and `CLAUDE_CODE_EFFORT_LEVEL` still override the kit.

## History

- 2026-12-15 — #193: added.
