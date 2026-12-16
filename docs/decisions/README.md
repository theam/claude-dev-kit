# Decisions

Generated from the entries in this folder and rebuilt on every write. Do not edit by hand.

## models

- [Claude Code applies a step's tier through the subagent launch, checked against the aliases it accepts](models/claude-code-spawn-override.md) — accepted — #193
- [Codex applies a step's tier per spawn, and only when a tier is mapped for Codex](models/codex-spawn-override.md) — accepted — #194
- [The Cost section shows the tier each step ran on, as the launcher recorded it, and never a model name](models/cost-section-tier-line.md) — accepted — #195
- [The kit ships a default model per tier for each host it can verify](models/shipped-host-model-defaults.md) — accepted — #192, #193, #194, #196
- [A step's default tier moves down only when replays of merged PRs show its quality holds](models/tier-defaults-from-replays.md) — accepted — #196
- [Model tiers resolve by entry, and anything invalid uses the session's model](models/tier-resolution-fallback.md) — accepted — #192, #193, #194, #195

## orchestration

- [Agents preload only the skills they run on every invocation; other skills load at their step](orchestration/skill-preload-every-run-only.md) — accepted — #214
- [Story steps run as subagents of coding-agent, behind a Ship gate](orchestration/step-subagents-behind-ship-gate.md) — accepted — #190, #194

## pull-requests

- [A PR that delivers part of a story uses `Refs #<number>`](pull-requests/partial-delivery-refs.md) — accepted — #186
- [A script writes the PR description's fixed text and checks it before the PR is created](pull-requests/pr-body-built-by-script.md) — accepted — #191
- [Story PRs carry a `Closes #<number>` line when GitHub is both tracker and PR host](pull-requests/github-closing-line.md) — accepted — #186
- [Without Node, the PR description check is a list of `grep` commands pinned to the script](pull-requests/pr-body-check-without-node.md) — accepted — #191
- [The approved Ship package carries no commit attribution line; the step that commits adds its own](pull-requests/ship-package-no-attribution.md) — accepted — #196
