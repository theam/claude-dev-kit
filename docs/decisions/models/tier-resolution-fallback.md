---
title: Model tiers resolve by entry, and anything invalid uses the session's model
topic: models
status: accepted
date: 2026-12-15
stories: ["#192", "#193", "#194", "#195"]
supersedes: null
superseded_by: null
related: ["models/shipped-host-model-defaults", "models/claude-code-spawn-override", "models/codex-spawn-override", "models/cost-section-tier-line"]
---

## Context

#192 adds `models.tiers.<host>.<tier>` and `models.steps.<step>` to `.claude/dev-kit.json`, on top of the kit's own defaults. A config mistake must never fail a story.

## Decision

`scripts/model-tiers.mjs` resolves a step for a host:

- The tier is the team's `steps` entry, else the kit's default.
- The model is the team's `tiers.<host>.<tier>` entry, else the kit's default for that host and tier.
- `"session"` as a `steps` value keeps that step on the session's model, with no warning.
- A missing mapping, an unmapped host, an unknown step or an invalid entry uses the session's model, with a warning. An invalid team entry does **not** use the kit's default instead.
- Any host id is accepted in the config. Only `claude-code` and `codex` are applied, and others get a "not applied on this host yet" note.
- `model` may hold only the characters model ids and aliases use (letters, digits and `. _ : / @ [ ] -`), so a committed config can't carry quotes or shell metacharacters into the host adapters. `effort` is checked only for shape (a short lowercase word). Whether a host accepts a value is up to the host adapters: for `claude-code` (#193) a model other than its launch aliases uses the session's model, and an effort it doesn't take is dropped with the model kept, each with a warning. Codex (#194) has no static list: a value Codex rejects when the subagent is spawned uses the session's model (an effort alone is dropped), with a warning.
- `resolve` and `check` always exit 0. Warnings name a key only when it looks like an id.

Step ids are skill names (`create-pr`, `pr-review`…), not agent names, so they're the same on Codex, which has no agents.

## Reason and alternatives

- An invalid entry shows the team meant to change something. Silently using the kit default would hide that, so the result is the session's model plus a warning.
- Rejected: failing setup or the story on a bad entry. Model choice is a cost setting, not a gate.
- `"session"` avoids a warning on every run for a team that wants one step to stay on the session's model.

## Consequences

- `dev-kit-setup` asks once, showing the defaults. Keeping or skipping writes nothing.

## History

- 2026-12-15 — #192: added.
- 2026-12-15 — #193: Claude Code's accepted values added to the fallback.
- 2026-12-15 — #194: Codex's fallback is applied at spawn time.
- 2026-12-15 — #195: the not-applied case also shows in the PR's Cost section (`models/cost-section-tier-line`).
