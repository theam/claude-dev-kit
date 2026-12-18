---
title: "Planning and review can read an existing code graph, off by default; a pilot showed no gain over text search"
topic: orchestration
status: accepted
date: 2026-12-17
stories: ["#219"]
supersedes: null
superseded_by: null
related: ["orchestration/model-tiers-dropped"]
---

## Context

#219 proposed that `coding-agent` and `pr-review` read an existing code graph (Graphify's `graphify-out/`) to plan with fewer tokens and to list the dependents of a change. It asked for a measurement before any skill changed.

The pilot used Graphify 0.9.130 from [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) (PyPI `graphifyy`), built with `extract --code-only`, on a private TypeScript and SQL repo of about 7,300 tracked files.

**Plan phase.** Two merged stories, each planned blind from its base commit, with and without a current graph. The briefs differed only in the paragraph offering the graph. One run per cell, on Opus. The score compares the existing files each plan named with the existing files the merged PR changed.

The paragraph that offered the graph, with the paths shortened:

> The checkout also has a prebuilt code graph (functions, types, files, SQL tables; calls, imports, references), current for this commit. Query it from Bash, after cd into the checkout, with `<wrapper>` followed by one of: `callers NAME`, `affected NAME_OR_FILE --depth 1`, `importers FILE`, `def NAME`, `outline FILE`, `tests NAME`, `explain NAME`. Prefer it for "who depends on this symbol or file" and "what is in this file"; use text search for strings, SQL column names and docs. Never read graphify-out/ files directly (graph.json is 60 MB). The graph is a hint: confirm in the code what you rely on.

Both briefs told the planner to work read-only in the checkout, with no network, `gh`, MCP or subagents, to verify every file it named, and to end with a fenced `files` block: one repo-relative path per line, `NEW ` before a file to create. Scoring:

- **Truth**: the merged PR's changed files, minus those it added. A plan's `NEW ` files aren't scored.
- **Files found**: truth files the plan's `files` block names.
- **Precision**: of the paths in the block that exist at the base commit, the share that are truth files.
- **Cost**: the run's token usage (input, output, cache reads, and 5-minute and 1-hour cache writes, each counted once per message) at the model's list prices.

| Story | Graph | Cost | Files found | Precision |
|---|---|---|---|---|
| Focused feature (24 files) | no | $1.54 | 10 of 19 | 77% |
| | yes | $1.77 | 10 of 19 | 77% |
| Wide removal (147 files) | no | $2.30 | 127 of 138 | 98% |
| | yes | $2.18 | 127 of 138 | 98% |

On each story both plans missed the same files. With the graph on offer, the planner queried it in one or two commands and used text search for the rest.

**Dependents.** 240 exported symbols sampled at random, compared with the TypeScript compiler's references, by file:

| | Dependents found | Unrelated files listed |
|---|---|---|
| Graph | 906 of 908 | 4 |
| Whole-word text search | 908 of 908 | about 2,100 |

Most of that noise comes from a few very common names. Text search listed no unrelated file for 199 of the 240 symbols, and more than five for only 12.

## Decision

- **No-go as a default.** Without `"codeGraph": "graphify"` in `.claude/dev-kit.json`, no step reads or mentions a graph unless the user asks, and setup never offers it.
- **Available as an opt-in.** With it, the plan step and `pr-review` load the `code-graph` skill and look up dependents in a graph the repo already has. The kit never installs Graphify and never builds or updates a graph.
- This departs from #219's rule to ship only if cost drops. The opt-in is for teams that already keep a graph and want to try it on their own repo.

## Reason and alternatives

- Neither the cost nor the quality of the plan improved, so it can't be on by default.
- The graph's edges are accurate, but text search already finds every dependent, and the median symbol has two.
- Rejected: using the graph whenever `graphify-out/` exists, with a key to switch it off, as #219 proposed. Every repo with a graph would pay for lookups that showed no gain.
- Rejected: reading `GRAPH_REPORT.md` as a map, as #219 proposed. Here it was 191 KB, mostly unnamed communities, and `extract` doesn't write it.
- Rejected: asking the graph questions in plain language. In the one query tried, a code-only graph returned mostly unrelated nodes.
- The figures #219 quotes don't carry over. The article's "about 7x fewer tokens" compares with reading the whole repo, not with searching it, and reports no check of the answers. Its build and update costs come from a model-based pass: a code-only build used no tokens and took 92 seconds, an update took 22 seconds, and 1% of the edges were inferred, not half.

## Consequences

- An empty answer proves nothing: `graphify callers` on a type prints no callers and exits 0. The skill keeps the text search and checks every hit in the code.
- The graph has no fields. In a trial review of a planted field rename, the lookups listed who uses the type, and text search found the broken call sites.
- A git-ignored graph isn't in a new worktree, so `launch-story` and `replay-story` runs fall back to text search unless one is built there. Another checkout's graph is ruled out: it describes other code, and in a replay it can hold the original solution.
- Committing the graph is the team's call. In the pilot `graph.json` was 60 MB, and the repo changed 215 code files in a day.
- Not measured: a full story's cost, and `pr-review`'s findings with and without a graph. Two stories in one repo show a direction, not a precise difference.
- **Measurement owner:** the author of #219's pilot (`hmamonk17`), by **2027-01-15**. Replay one merged story at least twice per side from the same base commit, with and without the graph, scored as above, plus the full story's cost and the `pr-review` findings each side confirms in the code. #219 stays open for it.
- If no repo shows a gain by then, propose removing the opt-in. Reconsider the default if one does, or if a review misses a dependent that text search can't find.

## History

- 2026-12-17 — #219: added, after the pilot.
- 2026-12-18 — #219: the pilot's graph paragraph and scoring, and an owner and date for the measurement, added after review.
