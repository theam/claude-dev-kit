# Decisions

Generated from the entries in this folder and rebuilt on every write. Do not edit by hand.

## config

- [`.claude/dev-kit.json` is looked up by walking up, within the repo](config/dev-kit-json-lookup.md) — accepted — #152

## distribution

- [The marketplace is `tam-dev-kit`; old installs keep their name and get a hint in every session](distribution/marketplace-renamed-tam-dev-kit.md) — accepted — #112

## knowledge-base

- [Free-text front matter in Markdown decision entries is always double-quoted](knowledge-base/front-matter-double-quoted.md) — accepted — #241
- [An inherited connector audience is sanitized from the sharing known in the run](knowledge-base/inherited-audience-per-run.md) — accepted — #141

## orchestration

- [Planning and review can read an existing code graph, off by default; a pilot showed no gain over text search](orchestration/code-graph-opt-in.md) — accepted — #219
- [Story steps stay inline on the session's model; model tiers were tried and dropped](orchestration/model-tiers-dropped.md) — accepted — #189, #214
- [Agents preload only the skills they run on every invocation; other skills load at their step](orchestration/skill-preload-every-run-only.md) — accepted — #214
- [When both `--brief` and `--full` are given, the run asks which level to use](orchestration/verbosity-both-flags-ask.md) — accepted — #227
- [How much the kit writes is one setting, `brief` by default, with its rules in one shared file](orchestration/verbosity-brief-default.md) — accepted — #227

## pull-requests

- [`fix-pr` adapts to the feedback watcher's `BASELINE` file, not the other way round](pull-requests/feedback-watcher-baseline-file.md) — accepted — #233, #236
- [Story PRs carry a `Closes #<number>` line when GitHub is both tracker and PR host](pull-requests/github-closing-line.md) — accepted — #186
- [A PR that delivers part of a story uses `Refs #<number>`](pull-requests/partial-delivery-refs.md) — accepted — #186

## skill-writing

- [Long skills stay concise through review, not a word cap](skill-writing/long-skills-concise-by-review.md) — accepted — #241
- [`knowledge-base` and `create-pr` have word ceilings pinned by a test](skill-writing/longest-skills-word-ceiling.md) — superseded by [long-skills-concise-by-review](skill-writing/long-skills-concise-by-review.md) — #227

## tracker

- [`tracker.reviewState: false` means the linked PR is the review signal](tracker/linked-pr-as-review-signal.md) — accepted — #128
