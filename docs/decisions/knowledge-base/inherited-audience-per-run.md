---
title: "An inherited connector audience is sanitized from the sharing known in the run"
topic: knowledge-base
status: accepted
date: 2026-12-17
stories: ["#141"]
supersedes: null
superseded_by: null
related: []
---

## Context

A connector destination saves an `audience`. When the create tool has no visibility parameter (always the case for Confluence), documents inherit the location's sharing and the config saves only `"audience": "inherit"`. A draft of #141 sanitized such writes at "the sharing the person confirmed at first use", but that level is never saved: a later run, or a teammate's, can't tell whether the location was public.

## Decision

`inherit` follows the location's sharing as known in the current run: what the server reports, or what the person confirms, in this run (the wider of the two when there are both). With neither, the write is sanitized as public. The safeguard "if a connector location's sharing can't be determined, sanitize as public" stays in the sanitizing rules. The rules, the Confluence adapter, and the generic adapter's Audience rule say the same thing, and a test pins all three.

## Reason and alternatives

- Nothing between runs depends on a value the config doesn't hold, and the unknown case falls back to the strictest level.
- Rejected for now: saving the confirmed level next to `inherit`. It would go stale when the location's sharing changes, and it adds a field to a config that may be committed to a public repo.

## Consequences

- A run that can't learn the sharing sanitizes as public, so it may trim references a private space could have kept. A person can confirm the sharing in that run to avoid it.
- No config change: existing `"audience": "inherit"` values keep working.

## History

- 2026-12-17 — #141: added after review of the PR found the first-use confirmation was never saved.
