---
title: Without Node, the PR description check is a list of `grep` commands pinned to the script
topic: pull-requests
status: accepted
date: 2026-12-14
stories: ["#191"]
supersedes: null
superseded_by: null
related: ["pull-requests/pr-body-built-by-script"]
---

## Context

`create-pr` builds the PR description's fixed text with `scripts/pr-body.mjs`, and the check must still run where Node isn't installed.

## Decision

Without Node the model writes the layout by hand, as before, and runs the check as fixed `grep -qxF` commands listed in the skill: the badge, each kit heading, the exact closing line and the footer lines. It also confirms by reading that the closing line is the last line before the footer. A miss is added once, the commands run once more, and anything still failing is reported. A test compares the skill's `grep` strings with the script's exported constants.

## Reason and alternatives

- Rejected: a second checker in shell. Two implementations of the same rules drift apart, and one shell script doesn't run the same on macOS, Linux and Windows.
- `grep -F -x` with literal strings needs no regex escaping and is in every POSIX shell, including Git Bash on Windows.
- The parity test keeps the two paths on the same strings.

## Consequences

- The fallback checks presence, not order: the order of headings and the closing line's place are confirmed by reading.

## History

- 2026-12-14 — #191: added.
