---
title: "`.claude/dev-kit.json` is looked up by walking up, within the repo"
topic: config
status: accepted
date: 2026-12-16
stories: ["#152"]
supersedes: null
superseded_by: null
related: []
---

## Context

`session-cost` finds the repo root with `git`, and telemetry read the config only from the session's folder. From a subfolder, `session-cost` without `git` and telemetry in every case missed the repo's settings.

## Decision

Both scripts share `findConfigRoot` (`scripts/lib/repo-config.mjs`). It returns the closest folder, from the current one up, that holds `.claude/dev-kit.json`. It stops at a folder with `.git`, at the filesystem root, and before the home; the starting folder is always checked, even when it is the home. With an empty `HOME`, the home comes from the user's account; if there is none, only the other stops apply. `session-cost` still asks `git` first and uses the walk only for the config. Telemetry uses the walk alone.

## Reason and alternatives

- Stopping at `.git` keeps one repo from inheriting the config of the repo around it, which could report the wrong `org`.
- Leaving out the home keeps a stray `~/.claude/dev-kit.json` from applying to every project.
- Rejected: `git` in telemetry. The `SessionEnd` hook has little time, and `git` is what fails in a sandbox.
- Rejected: using the found folder as `session-cost`'s root for everything. Without `git`'s worktree list, it could pick the Codex session of another worktree.

## Consequences

- Opted-in sessions in a subfolder now report the repo's `tracker_type` and `org`. Consent and the fields sent don't change.
- If a subfolder has its own config, `session-cost` uses the repo root's with `git` and the closest one without it. Configs are not merged: a setting missing from the closest one takes its default.
- An event sent late for a folder that was deleted is resolved from its closest existing parent. That is right for a deleted worktree inside its repo; a deleted separate clone inside another repo would take the outer repo's `org`. Accepted as rare.

## History

- 2026-12-16 — #152: added.
- 2026-12-16 — #152 (review): unmerged configs and deleted folders noted.
- 2026-12-16 — #152 (review): an empty `HOME` falls back to the account's home.
