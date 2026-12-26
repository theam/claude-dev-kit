---
title: "The PR badge and footer name the harness and the model from the transcript, else \"AI agent\""
topic: pull-requests
status: accepted
date: 2026-12-26
stories: ["#199"]
supersedes: null
superseded_by: null
related: ["orchestration/model-tiers-dropped"]
---

## Context

The AI badge and footer were fixed text naming Claude Code, also on Codex, on other hosts and with other models. The ticket was written against a script that builds and checks the whole PR body, which was dropped with #189 and never reached `main`.

## Decision

`scripts/pr-credit.mjs` prints the badge and the footer's opening line, and `create-pr` pastes them.

- **Harness:** a fixed set, Claude Code and Codex; anything else is "AI agent". The flag the skill passes wins over the session variables the host sets.
- **Model:** the one that wrote the most output in the session and its subagents, read from the transcript found by the session's id. Without that id, no model is named.
- **Model check:** by format only (letters, digits, dots and hyphens, up to 64), after removing date and `[1m]` suffixes. If it fails, only the harness is named.
- **`cost: off`,** an unknown `cost` value, or a config that can't be read leaves the model out.
- No check of the finished body was added: the ticket's `check` criterion doesn't apply on `main`.

## Reason and alternatives

- The transcript records which model ran; an agent asked for its own model can be wrong.
- Rejected: a list or pattern of known models, or printing only models in the price table. Each new model would need a kit change, and the newest ones would go unnamed until then.
- Rejected: guessing the transcript from the working directory. Another session there could have used another model.
- `cost: off` already kept model names out of the PR, so a team that chose it doesn't start publishing them.
- Rejected: bringing back a script that builds and checks the whole body, which belongs to the dropped #189 work.

## Consequences

- Accepted: a private deployment name, or a host name or account number used as one, is printed when it has only allowed characters. `cost: off` avoids it. The Cost section stays stricter and prints only models in the price table.
- Another agent started inside a Claude Code session is credited as Claude Code unless it passes `--agent`; the skill tells other hosts to pass `--agent other`.
- Without Node, the agent writes the lines by hand and names only the harness.

## History

- 2026-12-26 — #199: added.
