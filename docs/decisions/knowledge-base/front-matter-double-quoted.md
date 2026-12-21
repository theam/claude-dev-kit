---
title: "Free-text front matter in Markdown decision entries is always double-quoted"
topic: knowledge-base
status: accepted
date: 2026-12-21
stories: ["#241"]
supersedes: null
superseded_by: null
related: ["skill-writing/longest-skills-word-ceiling"]
---

## Context

Two of the kit's own decision titles held an issue reference after a space. In an unquoted YAML value that starts a comment, so any tool that reads the front matter got a title cut short. The Markdown adapter of `knowledge-base` gave no quoting rule, so consuming repos could get the same cut, or a parse error from a colon followed by a space.

## Decision

- The Markdown adapter writes `title` and any other free-text front-matter value double-quoted, escaping `"` and `\`.
- `scripts/frontmatter-description.test.mjs` checks decision titles as well as agent, command and skill descriptions. It follows a plain value onto continuation lines and onto the next line, flags a value that starts with `#`, an unquoted ` #`, and an unquoted `: `, and lists every offending file.

## Reason and alternatives

- Always quoting is a rule a writer can follow without judging each value.
- Rejected: quoting only values that hold a hazard. Each writer would have to spot every YAML hazard, and a missed one fails silently.
- Rejected: a YAML parser in the test. The harness has no dependencies, and the checker only needs the shapes that cut or break a plain value.

## Consequences

- Existing entries with plain titles that parse correctly are not rewritten; the guard flags only the shapes that cut or break a value.

## History

- 2026-12-21 — #241: added.
