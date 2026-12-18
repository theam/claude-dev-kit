---
title: "`knowledge-base` and `create-pr` have word ceilings pinned by a test"
topic: skill-writing
status: accepted
date: 2026-12-18
stories: ["#227"]
supersedes: null
superseded_by: null
related: ["orchestration/verbosity-brief-default"]
---

## Context

#227 asked for `knowledge-base` and `create-pr` to be at least 25% shorter, with no rule removed.

## Decision

- Size is counted in words (`wc -w`), and bytes are reported alongside. The baseline is `main` at the start of #227: `knowledge-base` 4,011 words, `create-pr` 1,619.
- `scripts/verbosity.test.mjs` caps them at 75% of that baseline: 3,008 and 1,214 words. Raising a cap needs a reason in the PR.
- Shortening means tighter wording and removing repetition within the file. It never means moving rules into another file to meet the number. The existing phrase-pinning tests are the check that no rule was lost.

## Reason and alternatives

- Without a cap, the reduction would be a one-time claim and the files would grow back.
- Rejected: reporting the reduction only in the PR. Nothing would hold the files to it afterwards.

## Consequences

- A new rule in either skill has to fit under the cap, displace wording, or come with a reasoned raise of the cap.
- Both files start at or just under their caps.

## History

- 2026-12-18 — #227: added.
