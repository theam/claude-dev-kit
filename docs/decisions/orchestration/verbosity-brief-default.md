---
title: "How much the kit writes is one setting, `brief` by default, with its rules in one shared file"
topic: orchestration
status: accepted
date: 2026-12-18
stories: ["#227"]
supersedes: null
superseded_by: null
related: ["orchestration/skill-preload-every-run-only"]
---

## Context

People read the kit's plans, PR descriptions, ticket comments and final reports, and they were long. #227 asked for a choice between a short and a long form without keeping two versions of each skill.

## Decision

- `verbosity` in `.claude/dev-kit.json` is `brief` (the default, also when the key is absent) or `full` (the output from before the setting). An unknown value uses `brief` with a one-line warning.
- `--brief` / `--full` on `work-story` override it for one story. If both are given, the run stops and asks which level to use.
- The orchestrator settles the level once, at Context, names it on the plan's first line, and hands it to `create-pr` and `issue-update`. A skill run on its own reads the config.
- The rules for each level, and the list neither level may cut, live only in `instructions/verbosity.md`. Agents and skills point to it. `scripts/verbosity.test.mjs` fails if a skill, agent or command restates them.
- Neither level cuts these: failed, skipped and N/A checks, security findings, risks, open questions, decisions the user must make, work done outside the plan, unmet criteria, and the PR's required parts (verification, closing line, Decisions recorded, AI badge and footer). The Cost section still follows `cost`.

## Reason and alternatives

- A shared instruction file changes the output without changing the skills. Rejected: a short and a long copy of each skill, which would have to be maintained twice.
- `brief` is the default because the goal is less to read. Teams that want the old output set `full`.
- Rejected: letting the last flag win when both are given. It silently picks one of two contradictory instructions.

## Consequences

- With no config change, every team gets shorter plans, PR descriptions, ticket comments and reports.
- A new text a person reads during a story should take the level from the same file, not define its own.

## History

- 2026-12-18 — #227: added.
