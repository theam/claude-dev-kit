---
title: Codex applies a step's tier per spawn, and only when a tier is mapped for Codex
topic: models
status: accepted
date: 2026-12-15
stories: ["#194"]
supersedes: null
superseded_by: null
related: ["models/claude-code-spawn-override", "models/tier-resolution-fallback", "models/shipped-host-model-defaults", "orchestration/step-subagents-behind-ship-gate"]
---

## Context

On Codex there is no `coding-agent`: the `work-story` playbook runs in the main session and ran every step inline. Codex offers two ways to set a subagent's model and effort. One is a custom agent file (`.codex/agents/*.toml` or `~/.codex/agents/`) with `model` and `model_reasoning_effort`. The other is explicit spawn values. Codex's subagent documentation (learn.chatgpt.com/docs/agent-configuration/subagents, read 2026-12-15) says a custom agent file's value takes precedence, and that explicit spawn values override `agents.default_subagent_model` and `agents.default_subagent_reasoning_effort`. Its plugin documentation (developers.openai.com/plugins/build/plugins) lists skills, MCP config, assets and hooks as what a plugin bundles, with no agents. Codex's source (openai/codex) gives `spawn_agent` optional `model` and `reasoning_effort` arguments, and fails a spawn on an unknown model or an effort the model doesn't support. No live Codex run was made.

## Decision

- The Codex playbook resolves `issue-fetch`, `security-review`, `fix-pr`, `create-pr` and `issue-update` once with `scripts/model-tiers.mjs resolve --host codex`, before any code is written. These are the same five steps Claude Code launches.
- A step runs as a subagent only when its `model` or `effort` resolved. `spawn_agent` gets them as `model` and `reasoning_effort`. Otherwise the step runs inline. Codex ships no defaults, so with no config every step runs inline, as before.
- Codex values are not checked against a static list (`spawn.codex` is absent), because Codex's models depend on plan and sign-in. They are checked when the subagent is spawned. If `spawn_agent` takes no such argument, or the model isn't among those it lists, the spawn goes ahead without them. If the spawn fails on the effort, it is retried with the model only, and if it fails on the model, with neither. A spawn that still fails runs the step inline. Each case gives a warning. A spawn without a model takes Codex's subagent default: the session's model unless the team's `[agents]` config sets one.
- Before spawning `create-pr` or `issue-update`, the playbook shows what they will post and waits for approval (a Ship gate), because a subagent can't take the user's consent.
- The section applies only on Codex: on a host without `spawn_agent` (the same playbook serves Cursor and Copilot), every step runs inline.
- `work-story` (the session itself), `pr-review`, `coverage-check` and `e2e-generate` stay on the session's model.

## Reason and alternatives

- Rejected: shipping `.codex/agents/*.toml`. A plugin can't carry agents, so the kit would have to write files into the team's repo or home directory. A file's model would also override the spawn value, so a team's later change in `.claude/dev-kit.json` would sit behind a stale file.
- Inline when nothing resolved: a subagent re-reads its context, which costs more (#190), and with no mapping it would run on the same model anyway.
- Rejected: a static Codex allowlist like Claude Code's. It would go stale and differ by plan. The cost is that `check` can't flag a bad Codex value ahead of time.
- Spawns stay one level below the main session and run one at a time, so neither nesting nor Codex's concurrent-thread cap (`agents.max_concurrent_threads_per_session`) should get in the way; a spawn that still fails runs the step inline, with a warning.

## Consequences

- A team's Codex mapping takes effect with no other setup. Interactive runs with spawned posting steps have one more approval step.
- If Codex renames or removes `spawn_agent`'s `model` / `reasoning_effort` arguments, steps fall back to the session's model with a warning until the playbook is updated.

## History

- 2026-12-15 — #194: added.
