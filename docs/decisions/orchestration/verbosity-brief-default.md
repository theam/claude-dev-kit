---
title: "How much the kit writes is one setting, `brief` by default, with its rules in one shared file"
topic: orchestration
status: accepted
date: 2026-12-18
stories: ["#227"]
supersedes: null
superseded_by: null
related: ["orchestration/skill-preload-every-run-only", "orchestration/verbosity-both-flags-ask"]
---

## Context

People read the kit's plans, PR descriptions, ticket comments and final reports, and they were long. #227 asked for a choice between a short and a long form without keeping two versions of each skill.

## Decision

- `verbosity` in `.claude/dev-kit.json` is `brief` (the default, also when the key is absent) or `full` (the longer output, each text in its skill's own shape). An unknown value uses `brief` with a one-line warning that names the value.
- `--brief` / `--full` on `work-story` override it for one story (both given: see `orchestration/verbosity-both-flags-ask`).
- The orchestrator settles the level once, at Context, names it on the plan's first line, and hands it to `create-pr` and `issue-update`. A skill run on its own reads the config and states the level it used in one line of its reply to the user (the warning, when the value is unknown), never in the PR or the ticket.
- The rules for each level, and the list neither level may cut, live only in `instructions/verbosity.md`. Agents and skills point to it. `scripts/verbosity.test.mjs` fails if a skill, agent or command restates them.
- Neither level cuts these: failed, skipped and N/A checks, security findings, risks, open questions, decisions the user must make (including opening the PR anyway when a gate fails, and the follow-ups offer), work done outside the plan, unmet criteria, the decisions recorded (in the PR and in the final report, so a run that opens no PR still shows them), and the PR's required parts (verification, closing line, Decisions recorded, AI badge and footer), each in the text that carries it: the ticket comment keeps its product-facing scope. The Cost section still follows `cost`.

## Reason and alternatives

- A shared instruction file changes the output without changing the skills. Rejected: a short and a long copy of each skill, which would have to be maintained twice.
- `brief` is the default because the goal is less to read. Teams that want the old output set `full`.

## Consequences

- With no config change, every team gets shorter plans, PR descriptions, ticket comments and reports.
- `full` is not byte-for-byte the output from before the setting: at both levels a failed gate is reported by name and error message, and `work-story` asks whether to open the PR anyway when a gate other than the security pass fails.
- A new text a person reads during a story should take the level from the same file, not define its own.

## History

- 2026-12-18 — #227: added.
- 2026-12-18 — #227: refined after a behaviour probe at `brief`: decisions recorded also go in the final report; a failed check is reported by name and error message, never raw output; more user decisions are never cut; both flags under a caller or `--auto-approve`.
- 2026-12-18 — #227: refined after review: "both flags → ask" split into its own record; no knowledge base chosen lists the decisions like recording off; the never-cut list applies per text; a standalone skill states its level in its reply.
