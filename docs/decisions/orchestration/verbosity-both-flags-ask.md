---
title: "When both `--brief` and `--full` are given, the run asks which level to use"
topic: orchestration
status: accepted
date: 2026-12-18
stories: ["#227"]
supersedes: null
superseded_by: null
related: ["orchestration/verbosity-brief-default"]
---

## Context

`work-story` takes `--brief` and `--full` for one story. Someone can pass both, by mistake or from a script that appends a flag. This was an open question at #227's plan gate.

## Decision

- With both flags, the run stops before planning and asks which level to use.
- As a subagent, it returns that question to its caller, which asks the user and resumes it with the answer.
- With `--auto-approve` it asks nothing and guesses nothing: it stops and reports that both flags were given.

## Reason and alternatives

- Two flags that contradict each other are a mistake to surface, not a choice to make for the person.
- Rejected: the last flag wins. It silently picks one of two contradictory instructions, and the person only notices from the output's length.

## Consequences

- An automated run with both flags opens no PR until its invocation is fixed.

## History

- 2026-12-18 — #227: added, split out of `orchestration/verbosity-brief-default` after review.
