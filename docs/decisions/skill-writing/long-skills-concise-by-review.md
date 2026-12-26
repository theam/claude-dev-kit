---
title: "Long skills stay concise through review, not a word cap"
topic: skill-writing
status: accepted
date: 2026-12-21
stories: ["#241"]
supersedes: "skill-writing/longest-skills-word-ceiling"
superseded_by: null
related: ["orchestration/verbosity-brief-default"]
---

## Context

#227 cut `knowledge-base` and `create-pr` by at least 25% and pinned their size with word ceilings in `scripts/verbosity.test.mjs`. The first new rule after that, #241's front-matter quoting rule, didn't fit: the only wording left to trim was a rule or a phrase a test pins, so the cap had to be raised to the file's new count.

## Decision

- No word cap on any skill. The ceiling test is removed.
- A PR that makes a skill noticeably longer says why, and review weighs whether the new wording earns its place (`CLAUDE.md` → Writing conventions).
- The phrase-pinning tests in `scripts/verbosity.test.mjs` stay: they check that no rule is lost when a skill is reworded.

## Reason and alternatives

- A fixed number gets bumped to the current count whenever a rule is added, so the test stops meaning anything and only adds churn.
- Rejected: a round cap with headroom. It moves the same problem a few rules later.
- Rejected: keeping the exact cap and raising it per PR (what #241 first did). It produces arbitrary numbers and records them as decisions.

## Consequences

- Nothing automatic stops slow growth; review has to notice it.
- Shortening still means tighter wording within the file, never moving rules elsewhere.

## History

- 2026-12-21 — #241: added, superseding `skill-writing/longest-skills-word-ceiling`.
