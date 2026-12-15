---
title: The kit ships a default model per tier for each host it can verify
topic: models
status: accepted
date: 2026-12-15
stories: ["#192", "#193", "#194", "#196"]
supersedes: null
superseded_by: null
related: ["models/tier-defaults-from-replays", "models/tier-resolution-fallback", "models/claude-code-spawn-override", "models/codex-spawn-override", "orchestration/step-subagents-behind-ship-gate"]
---

## Context

#189 and #192 said the kit names tiers (`fast` / `balanced` / `deep`) and never vendor models, so each team would map every tier for its host. That leaves the feature doing nothing until someone writes a mapping.

## Decision

A user decision at #192's plan gate, which deliberately reverses that rule: the kit ships a default model per tier for each host where the values can be verified, in `scripts/lib/model-defaults.json` (`tiers`), next to the default tier per step (`steps`).

- **Claude Code:** `fast` → `haiku`, `balanced` → `sonnet`, `deep` → `opus`, with no default effort. These are Claude Code's version-agnostic aliases, so they don't go stale when a model version changes.
- **Codex:** no defaults. Codex's own model documentation (developers.openai.com/codex/models, which redirects to learn.chatgpt.com/docs/models, read 2026-12-15) lists only versioned names that retire within months and has no version-agnostic alias. It also says which models are available depends on plan and sign-in, and it gives a config value for only one reasoning effort (`low`). Codex steps use the session's model until a team maps them, or until a later story verifies defaults.
- A team's `models.tiers.<host>.<tier>` replaces the kit's entry for that host and tier only.

Default tier per step (still interim after #196's pilot on one PR, which moved nothing; see `models/tier-defaults-from-replays`): `issue-fetch`, `create-pr`, `issue-update` → `fast`; `coverage-check`, `e2e-generate`, `fix-pr` → `balanced`; `pr-review`, `security-review`, `work-story` → `deep`. Product orchestrators (`plan-definer`, `backlog-planner`, `backlog-delegator`) are not story steps and keep the session's model. `create-pr` stays `fast`: since #191 a script writes its fixed text, which was the drift a small model showed in #92.

## Reason and alternatives

- With shipped defaults, tiers work with no setup on the main host.
- Aliases over full model ids: the full ids would need a kit release each time a model changes.
- Rejected: Codex defaults taken from the listed names. They aren't verified for every plan and would go stale fast.

## Consequences

- With no `models` block, steps on Claude Code run on the shipped defaults, not on the session's model. #193 settled its acceptance criterion that way: with no `models` config, steps use the kit's shipped default tiers and models, and `models.steps.<step> = "session"` keeps a step on the session's model.
- The kit now names models. A change to Claude Code's aliases needs a kit update.

## History

- 2026-12-15 — #192: added.
- 2026-12-15 — #193: the conflict with #193's "no config, same behavior" criterion settled in favour of the defaults.
- 2026-12-15 — #194: Codex still has no defaults, so with no `models` config its steps run inline on the session's model, as before.
- 2026-12-15 — #196: pilot evidence. `issue-fetch`, `create-pr` and `issue-update` held on `fast` in one PR once an attribution conflict was removed. That is below the two-PR minimum, so the defaults stay interim.
