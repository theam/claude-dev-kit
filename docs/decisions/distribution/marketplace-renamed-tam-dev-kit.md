---
title: "The marketplace is `tam-dev-kit`; old installs keep their name and get a hint in every session"
topic: distribution
status: accepted
date: 2026-12-26
stories: ["#112"]
supersedes: null
superseded_by: null
related: ["pull-requests/partial-delivery-refs"]
---

## Context

The kit runs on several agents, but its repo and marketplace were called `claude-dev-kit`. Claude Code stores the marketplace name when it is added, so old installs don't follow a rename. A marketplace has one name, so both can't be served at once.

## Decision

- The marketplace is `tam-dev-kit` for every client. The plugin name `fullstack-dev-kit` and the telemetry relay URL stay.
- On a Claude Code install under the old name, a SessionStart hook shows how to switch in every session, with no rate limit and no state file. With both names on, it gives only the `remove` command; Claude Code then runs the hooks of one copy only, so either copy can say it.
- The switch runs in the order add, install, remove.
- When a repo's committed settings name the old marketplace, the hint says to edit that file instead of giving the commands.

## Reason and alternatives

- `marketplace remove` uninstalls the plugin at once. With remove first, a failed add leaves no kit.
- `marketplace remove` also deletes the entries from a repo's committed settings, for the whole team.
- Rejected: a rate-limited hint, which needs a state file.

## Consequences

- A new machine doesn't load the kit from a repo whose committed settings still name `claude-dev-kit` until that file is edited once.
- Codex refuses to update a marketplace whose name changed, so its old installs stay on their version until the user switches. The kit has no hook there to tell them.
- `theam/claude-dev-kit` must never be created again: old installs rely on GitHub's redirect.

## History

- 2026-12-26 — #112: added.
