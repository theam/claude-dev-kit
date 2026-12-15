---
title: Story steps run as subagents of coding-agent, behind a Ship gate
topic: orchestration
status: accepted
date: 2026-12-14
stories: ["#190", "#194"]
supersedes: null
superseded_by: null
related: ["pull-requests/pr-body-built-by-script", "models/codex-spawn-override"]
---

## Context

#189 wants the mechanical story steps (fetching the ticket, opening the PR, updating the tracker) to run on a cheaper model. Only a subagent can run on a different model, and these steps ran inline in `coding-agent`. Once they are subagents, they can't ask the user, and a caller's message is not the user's consent, so what they post has to be approved before they start.

## Decision

`issue-fetch`, `create-pr` and `issue-update` run as subagents (`issue-fetcher`, `pr-creator`, `issue-updater`, `model: inherit` until tiers exist), launched by `coding-agent`. Before anything is posted, `coding-agent` stops and returns a Ship package: everything it will post (PR title, base, sections, closing line, label; tracker comment, owner and status; connector drafts), with any failed gate first. `work-story` prints it and asks (a Ship gate, the same two steps as the plan gate), then resumes the same `coding-agent`, which launches `pr-creator` and `issue-updater` with exactly the approved content. `--auto-approve` approves the Ship package and never a failed gate. The kit sets no nesting limit.

## Reason and alternatives

- Only subagents can change model.
- Claude Code nests subagents three levels below the main conversation by default (https://code.claude.com/docs/en/sub-agents#let-subagents-spawn-their-own-subagents), and the kit already depends on depth 2 (`security-reviewer` and `pr-fixer` under `coding-agent`). The step subagents are also at depth 2.
- Rejected: moving orchestration into the main conversation so the steps sit at depth 1. It was a larger change made for a Codex limit that doesn't apply: on Codex there is no `coding-agent`, the `work-story` playbook runs in the main session, and its steps would be at depth 1 anyway. Codex step subagents are deferred to #194.
- Codex's `agents.max_depth` is not enforced on its V2 runtime (openai/codex#32027, open), so nesting currently works there on most models, but only through an unfixed bug. Don't rely on it.
- One Ship gate for everything posted keeps interactive runs to one extra stop.

## Consequences

- Agent SDK documentation disagrees on whether subagents can nest. Accepted risk, the same as `security-reviewer` today.
- Interactive story runs have one more approval step before anything is posted.

## History

- 2026-12-14 — #190: added.
- 2026-12-15 — #194: on Codex, the `work-story` playbook spawns the step subagents itself, only when a tier is mapped for Codex, with its own Ship gate before a posting step (see `models/codex-spawn-override`).
