# Decisions

Generated from the entries in this folder and rebuilt on every write. Do not edit by hand.

## config

- [`.claude/dev-kit.json` is looked up by walking up, within the repo](config/dev-kit-json-lookup.md) — accepted — #152

## orchestration

- [Planning and review can read an existing code graph, off by default; a pilot showed no gain over text search](orchestration/code-graph-opt-in.md) — accepted — #219
- [Story steps stay inline on the session's model; model tiers were tried and dropped](orchestration/model-tiers-dropped.md) — accepted — #189, #214
- [Agents preload only the skills they run on every invocation; other skills load at their step](orchestration/skill-preload-every-run-only.md) — accepted — #214

## pull-requests

- [A PR that delivers part of a story uses `Refs #<number>`](pull-requests/partial-delivery-refs.md) — accepted — #186
- [Story PRs carry a `Closes #<number>` line when GitHub is both tracker and PR host](pull-requests/github-closing-line.md) — accepted — #186

## tracker

- [`tracker.reviewState: false` means the linked PR is the review signal](tracker/linked-pr-as-review-signal.md) — accepted — #128
