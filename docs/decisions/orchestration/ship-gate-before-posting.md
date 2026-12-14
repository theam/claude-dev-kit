---
title: One Ship gate approves everything posted outside before a subagent posts it
topic: orchestration
status: accepted
date: 2026-12-14
stories: ["#190"]
supersedes: null
superseded_by: null
related: ["orchestration/step-subagents-from-main-conversation"]
---

## Context

A subagent can't ask the user, and a message from its caller is not the user's consent. Once `create-pr` and `issue-update` run as subagents, whatever they post has to be approved before they start.

## Decision

After `coding-agent` returns the Ship package, the main conversation holds one **Ship gate**: it first prints the PR title, base, closing line, every free-text section and label, the tracker comment, owner and status, and any knowledge-base connector drafts, then asks to approve, edit, or stop. The PR URL is filled into the approved tracker comment mechanically once the PR exists. `pr-creator` and `issue-updater` post only the approved content and return anything that needs a choice (for example a review status that doesn't exist, after posting the comment). With `--auto-approve`, the flag is the approval and the report lists exactly what was posted. `follow-ups` and connector-draft publishing run in the main conversation.

## Reason and alternatives

- One gate keeps interactive runs to a single extra stop.
- Rejected: two gates (PR, then tracker comment once the URL exists). The URL is the only difference, and it is filled in mechanically.
- Rejected: always stopping at the gate, even with `--auto-approve`. It would break pipeline runs, and `fix-pr` already treats the flag this way.

## Consequences

- Interactive story runs have one more approval step before anything is posted.
- The step subagents can later run on a smaller model without the risk of posting text nobody saw.

## History

- 2026-12-14 — #190: added.
