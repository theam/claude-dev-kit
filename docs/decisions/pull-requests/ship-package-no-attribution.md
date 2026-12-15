---
title: The approved Ship package carries no commit attribution line; the step that commits adds its own
topic: pull-requests
status: accepted
date: 2026-12-15
stories: ["#196"]
supersedes: null
superseded_by: null
related: ["orchestration/step-subagents-behind-ship-gate", "pull-requests/pr-body-built-by-script", "models/tier-defaults-from-replays"]
---

## Context

In #196's Ship check, the Opus `coding-agent` put its own `Co-Authored-By` line into the approved commit message, following its host's reminder. The Haiku `pr-creator` was told to sign as Haiku and also not to rewrite the package. It rewrote the trailer in every run, and Claude Code's auto-mode permission check blocked the commit 2 times out of 3. The kit itself never sets a trailer.

## Decision

The Ship package's commit message has no `Co-Authored-By` or other attribution line, on Claude Code (`coding-agent`) and on Codex (the `work-story` playbook). The step that commits (`create-pr` / `pr-creator`) adds its own line as its host instructs, and changes nothing else in the approved message.

## Reason and alternatives

- The attribution belongs to whoever makes the commit. Approved text that names another model sets two instructions against each other.
- Rejected for now: a fixed host-level line. Claude Code documents an `attribution.commit` setting in user, project, local or managed settings, but not whether a plugin can ship it. `dev-kit-setup` could offer it later as a project setting.

## Consequences

- Commits made by a step subagent name the step's model, not the orchestrator's.

## History

- 2026-12-15 — #196: added.
