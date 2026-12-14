---
title: A script writes the PR description's fixed text and checks it before the PR is created
topic: pull-requests
status: accepted
date: 2026-12-14
stories: ["#191"]
supersedes: null
superseded_by: null
related: ["pull-requests/github-closing-line", "pull-requests/pr-body-check-without-node"]
---

## Context

`create-pr` had the model copy a long template by hand: the AI badge, the title and section headings, the closing line, the Cost output and the three-line footer. Smaller models drop pieces of it (the footer was missing in 2 of 5 runs on a small model, #92), and #189 wants `create-pr` to run on a cheaper model.

## Decision

The model writes only the free-text sections, as a JSON file. `scripts/pr-body.mjs build` adds every fixed piece: badge, headings, the closing line (computed from `.claude/dev-kit.json` and the story's own number), the Cost section (it runs `session-cost.mjs`) and the footer. Before the PR is created, `scripts/pr-body.mjs check --fix` confirms the badge, every kit heading in order, the closing line as the last line before the footer, and the footer, and it flags any other closing keyword in the body (such as `Fixes #12` in a section), which GitHub would act on too. With `--fix`, a line that is only such a keyword is dropped (a wrong number, or `Closes` on a partial delivery); one inside prose stays reported, never rewritten. It adds each missing piece once, re-checks once and reports anything still missing. A miss that remains is reported and the PR is still opened. A repo's own PR-template sections are passed in and placed after the title heading, and every kit heading stays.

## Reason and alternatives

- Fixed text shouldn't depend on the model: a script writes it the same way every time, and a test pins it.
- The check runs before creation, so a fix costs nothing on the host. Rejected: fixing the body after creation (an extra edit, and the first version is already visible and notified).
- Rejected: keeping the model-written template and only adding a check. The model would still produce the text the check catches, every run.
- JSON input keeps free text and structure apart. Section text is inserted as given, without templating.
- Fix once, re-check once, never loop: the same bound as the closing-line read-back.

## Consequences

- Node is now also needed for the description's fixed text. Without it, see `pr-body-check-without-node`.
- A change to the badge, headings or footer is a change to the script's constants, and the skill's layout must follow (the parity test fails otherwise).
- With a repo PR template, the kit's Summary and other headings are always present, a small change from the earlier layout.

## History

- 2026-12-14 — #191: added.
- 2026-12-14 — #191 (review): the check also flags stray closing keywords, and a template section named like a kit heading is rejected.
