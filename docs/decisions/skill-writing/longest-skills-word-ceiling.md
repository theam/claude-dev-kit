---
title: "`knowledge-base` and `create-pr` have word ceilings pinned by a test"
topic: skill-writing
status: superseded
date: 2026-12-18
stories: ["#227"]
supersedes: null
superseded_by: "skill-writing/long-skills-concise-by-review"
related: ["orchestration/verbosity-brief-default"]
---

## Context

#227 asked for `knowledge-base` and `create-pr` to be at least 25% shorter, with no rule removed.

## Decision

- Size is counted in words (`wc -w`), and bytes are reported alongside. The baseline is `main` at the start of #227: `knowledge-base` 4,011 words, `create-pr` 1,619.
- `scripts/verbosity.test.mjs` caps them at 75% of that baseline: 3,008 and 1,214 words. Raising a cap needs a reason in the PR.
- Shortening means tighter wording and removing repetition within the file. It never means moving rules into another file to meet the number. Phrase-pinning tests are the check that no rule was lost; the rules review found lost in the first cut are restored and pinned in `scripts/verbosity.test.mjs`, and the caps did not rise.

## Reason and alternatives

- Without a cap, the reduction would be a one-time claim and the files would grow back.
- Rejected: reporting the reduction only in the PR. Nothing would hold the files to it afterwards.

## Consequences

- A new rule in either skill has to fit under the cap, displace wording, or come with a reasoned raise of the cap.
- Both files start just under their caps (3,003 of 3,008 and 1,209 of 1,214 words).

## History

- 2026-12-18 — #227: added.
- 2026-12-18 — #227: refined after review: rules lost in the cut restored by trimming other wording; caps unchanged.
- 2026-12-21 — #241: superseded by `skill-writing/long-skills-concise-by-review`: the first new rule needed a cap raise, so the cap would only ever be bumped to the current count.
