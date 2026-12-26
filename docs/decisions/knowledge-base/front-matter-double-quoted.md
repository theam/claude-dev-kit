---
title: "Free-text front matter in Markdown decision entries is always double-quoted"
topic: knowledge-base
status: accepted
date: 2026-12-21
stories: ["#241"]
supersedes: null
superseded_by: null
related: []
---

## Context

Two of the kit's own decision titles held an issue reference after a space. In an unquoted YAML value that starts a comment, so any tool that reads the front matter got a title cut short. The Markdown adapter of `knowledge-base` gave no quoting rule, so consuming repos could get the same cut, or a parse error from a colon followed by a space.

## Decision

- The Markdown adapter writes `title`, each `stories` item and any other free-text front-matter value double-quoted, escaping `"` and `\`.
- `scripts/frontmatter-description.test.mjs` holds the kit's own decision entries to the rule itself: a one-line, double-quoted `title` with only `\"` and `\\` escapes, and double-quoted `stories` items.
- For agent, command and skill descriptions, which may stay plain, it flags the shapes that cut or break a value: a plain value that starts with `#` or a YAML indicator, an unquoted ` #` or `: ` on any line, a quoted value with text after its closing quote or an invalid escape, and a block scalar header with text on it. It lists every offending file. Flow collections and anchors as intended values are out of its scope.

## Reason and alternatives

- Always quoting is a rule a writer can follow without judging each value.
- Rejected: quoting only values that hold a hazard. Each writer would have to spot every YAML hazard, and a missed one fails silently.
- Rejected: a YAML parser in the test. The harness has no dependencies; the checker covers the shapes above, and its fixtures were checked against a real YAML parser.

## Consequences

- Existing entries with plain titles that parse correctly are not rewritten; the guard flags only the shapes that cut or break a value.

## History

- 2026-12-21 — #241: added.
- 2026-12-23 — #241 review: `stories` items named in the rule; the guard enforces the rule on decision entries and catches indicators, text after a closing quote, invalid escapes and block scalar headers.
