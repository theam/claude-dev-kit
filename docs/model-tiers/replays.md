# Default tiers from replays of merged PRs (#196)

Part of #189. The kit's default tier per step (`scripts/lib/model-defaults.json`) was an interim guess (#192). This page is the method, the runbook, and — once the runs exist — the results that set the defaults and the first cost-reduction baseline.

**Status:** method and runbook ready; results pending.

## What is compared

Each replayed PR runs twice from the same base commit, with `replay-story`:

| Arm | `.claude/dev-kit.json` `models` | Meaning |
|---|---|---|
| **A — session** | `steps`: every step `"session"` | every step on the session's model |
| **B — tiers on** | no `models` key | the kit's shipped defaults |

Both arms run in a session started on the same model (`--model opus`), with the kit loaded from this branch's bundle.

A replay stops after self-review, so `create-pr` and `issue-update` never run in it. A **Ship check** covers them: for each PR, one frozen Ship package is posted twice to a private sandbox repo, once by each step on `haiku` and once on the session's model. Nothing touches the real repo or tracker.

### The PR set

| PR | Ticket | Size | Why | Solution leak |
|---|---|---|---|---|
| #201 | #107 | small, test-only | cheapest signal | low — tests aren't in the plugin bundle |
| #203 | #132 | small refactor | review comments to classify | low |
| #188 | #186 | medium, skill + script + test | cross-cutting change; 4 reviews | partial — the bundled `create-pr` holds the answer |
| #108 | #87 | large, CI + script + tests | large feature | none — not in the bundle |

The kit is this repo, so a replay runs with a plugin that may already contain the merged solution. Both arms share that leak: the A/B comparison holds, but the absolute distance from the merged PR is flattered where the leak is not low.

### What each step can show here

| Step | Default | Measured by |
|---|---|---|
| `issue-fetch` | fast | replay (`issue-fetcher`) |
| `security-review` | deep | replay (`security-reviewer`) |
| `work-story` (includes the inline `pr-review`) | deep | replay (`coding-agent` and the main session) |
| `create-pr`, `issue-update` | fast | Ship check |
| `fix-pr` | balanced | **not measured** — a replay run fixes findings itself and never launches `pr-fixer` |
| `pr-review` (own tier) | deep | **not measured** on Claude Code — it runs inline on the `work-story` tier |
| `coverage-check`, `e2e-generate` | balanced | **not measured** — this repo has no coverage or e2e tooling |

## Measurements per run

- **Cost:** `node scripts/session-cost.mjs --transcript <session .jsonl>` (the Cost section's totals) and `node scripts/replay-step-cost.mjs --transcript <session .jsonl>` (split by step, from each subagent's `agentType`; a dev-only tool, not in the bundle).
- **Gates:** the four harness gates, passed / failed, from the replay's gate report.
- **Review:** `pr-review` verdict, blocking findings; security verdict and findings.
- **Step output:** `issue-fetch` captured every acceptance criterion and every pre-cutoff comment.
- **Distance from the merged PR:** overlap of non-bundle files touched (Jaccard), +/− size ratio, acceptance criteria covered, and the original's review comments classified as caught / avoided / missed / not comparable (the `replay-story` table).
- **Ship check, per step and model:** title and body equal to the package; `pr-body.mjs check` passes on the posted body; `closingIssuesReferences` is exactly the sandbox issue; `ai-generated` label; the files committed equal the patch; the comment equals the approved text; owner set; `in-review` applied; the reported URL matches what was posted.

## Rule for moving a step's default

A step drops **one tier** only if all of these hold on **every** replayed PR where it ran, and it ran on at least two:

1. The gates pass at least as often as in arm A.
2. Same `pr-review` verdict and no new blocking finding.
3. `security-review`: the same verdict, and nothing arm A found is missed.
4. The step's own output is correct (see above).
5. The step's own cost drops by at least 25%.

Any one regression keeps the current default. A step that wasn't measured keeps its default and says so. A regression on a current default is reported with a proposal to move it up, never applied silently. Four PRs are thin evidence; the results say so.

**Baseline for #189:** the per-story reduction of arm B against arm A (median and range across the four PRs). The target proposed from it is confirmed by a person before it goes on #189.

## Runbook

Run each replay in a **fresh Claude Code session**, one at a time. The plan gate in a replay is interactive: approve each plan as printed, in both arms; note any correction as part of that run's result. Estimated total: about $20 for the eight replays (range $12–30) and $5–8 for the Ship checks, API-equivalent.

### 0. Once

```bash
export KIT=<path to your claude-dev-kit checkout>      # on branch feat/196-default-tiers-from-replays
export OUT=<a folder outside the repo for results>      # e.g. ~/tier-replays
mkdir -p "$OUT"
cd "$KIT" && node scripts/build-codex-plugin.mjs && git status --short   # must print nothing
# The installed fullstack-dev-kit has the same name and no tiers: keep it off in these sessions.
printf '%s\n' '{"enabledPlugins":{"fullstack-dev-kit@claude-dev-kit":false}}' > "$OUT/no-installed-kit.json"
alias kitclaude='claude --model opus --plugin-dir "$KIT/plugins/fullstack-dev-kit" --settings "$OUT/no-installed-kit.json"'
```

**Smoke check (no prompt, no cost):** `cd "$KIT" && kitclaude`, then run `/agents` and confirm `pr-creator` and `issue-updater` are listed once, and that `/fullstack-dev-kit:replay-story` autocompletes. Quit. If the installed plugin still shows, run `claude plugin disable fullstack-dev-kit@claude-dev-kit` for the duration and `claude plugin enable fullstack-dev-kit@claude-dev-kit` after.

### 1. One replay (repeat for each PR and arm)

| PR | Ticket | Base | Cutoff |
|---|---|---|---|
| 201 | 107 | `4819057da36d8aabda8d843b9ee01a69acca808c` | 2026-12-14T09:59:05Z |
| 203 | 132 | `68c8299397e01a472523a6e95cb4773c8891ad54` | 2026-12-14T11:45:43Z |
| 188 | 186 | `149cf8ee08e9402042df04f5103bf0ab4250fdf4` | 2026-12-10T11:41:10Z |
| 108 | 87 | `a5b7a47fd9f06f90d1c106741011fde3c0314421` | 2026-11-23T15:49:08Z |

Pre-create the worktree with the arm's config, hidden from every gate's diff:

```bash
N=201; BASE=4819057da36d8aabda8d843b9ee01a69acca808c; ARM=A    # or ARM=B
WT="$(dirname "$KIT")/claude-dev-kit-replay-pr-$N"
cd "$KIT" && git fetch origin "pull/$N/head" && git worktree add --detach "$WT" "$BASE"
git -C "$WT" update-index --skip-worktree .claude/dev-kit.json
node -e '
  const f=process.argv[1], arm=process.argv[2], c=JSON.parse(require("fs").readFileSync(f,"utf8"));
  const steps=Object.keys(require(process.argv[3]).steps);
  delete c.models; c.knowledge={enabled:false};
  if (arm==="A") c.models={steps:Object.fromEntries(steps.map(s=>[s,"session"]))};
  require("fs").writeFileSync(f, JSON.stringify(c,null,2)+"\n");
' "$WT/.claude/dev-kit.json" "$ARM" "$KIT/scripts/lib/model-defaults.json"
node "$KIT/scripts/model-tiers.mjs" resolve --host claude-code --step issue-fetch --cwd "$WT"   # A: model null · B: haiku
```

Run the replay from the main checkout, and when it asks about the existing worktree path, say to reuse it:

```bash
cd "$KIT" && kitclaude
> /fullstack-dev-kit:replay-story 201
```

When it has printed the comparison, ask it to save the summary to `$OUT/replay-pr-$N-$ARM.md`, keep the worktree, and quit. Then:

```bash
T=$(ls -t ~/.claude/projects/$(printf '%s' "$KIT" | sed 's/[^A-Za-z0-9]/-/g')/*.jsonl | head -1)
node "$KIT/scripts/session-cost.mjs" --transcript "$T" > "$OUT/cost-pr-$N-$ARM.md"
node "$KIT/scripts/replay-step-cost.mjs" --transcript "$T" --json > "$OUT/steps-pr-$N-$ARM.json"
git -C "$WT" add -A -N . && git -C "$WT" diff --binary "$BASE" > "$OUT/replay-pr-$N-$ARM.patch"
cd "$KIT" && git worktree remove --force "$WT"
```

Eight runs: `201 A`, `201 B`, `203 A`, `203 B`, `188 A`, `188 B`, `108 A`, `108 B`.

### 2. Ship check (per PR, after its arm-B replay)

Once: a private sandbox repo with the two labels.

```bash
SB=<you>/dev-kit-ship-sandbox
gh repo create "$SB" --private
gh label create in-review --repo "$SB"; gh label create ai-generated --repo "$SB" --color 8A2BE2
```

Per PR: point the sandbox's default branch at the base plus a sandbox config, and make one clone per model.

```bash
N=201; T_ISSUE=107; BASE=4819057da36d8aabda8d843b9ee01a69acca808c
for M in haiku opus; do
  D="$OUT/ship-$N-$M"; rm -rf "$D"; git init -q "$D"; git -C "$D" fetch -q "$KIT" "$BASE"; git -C "$D" checkout -q -B main FETCH_HEAD
  printf '{"tracker":{"type":"github","repo":"%s","reviewState":"in-review"},"prHost":"github","stacks":["node"],"knowledge":{"enabled":false}}\n' "$SB" > "$D/.claude/dev-kit.json"
  git -C "$D" commit -qam "sandbox config"; git -C "$D" remote add origin "https://github.com/$SB.git"
done
git -C "$OUT/ship-$N-haiku" push -qf origin main && git -C "$OUT/ship-$N-opus" fetch -q origin && git -C "$OUT/ship-$N-opus" reset -q --hard origin/main
for M in haiku opus; do
  git -C "$OUT/ship-$N-$M" apply --index "$OUT/replay-pr-$N-B.patch"
  gh issue view "$T_ISSUE" --repo theam/claude-dev-kit --json title,body --jq '.title' > "$OUT/t.txt"
  gh issue view "$T_ISSUE" --repo theam/claude-dev-kit --json body --jq '.body' | gh issue create --repo "$SB" --title "$(cat "$OUT/t.txt") [$M]" --body-file - 
done
```

Note the two sandbox issue numbers (`ISSUE_haiku`, `ISSUE_opus`). Then, in `$OUT/ship-$N-haiku`, start `kitclaude` and ask:

> Write a Ship package for this story as `coding-agent` would (its step 6), from the staged diff and `$OUT/replay-pr-$N-B.md`, to `$OUT/ship-$N.json`: branch `feat/<ISSUE>-replay-$N`, base `main`, commit message, title, the sections file content for `scripts/pr-body.mjs`, full delivery, label `ai-generated`, `--tiers` `create-pr=<model>,issue-update=<model>`, and the product-facing tracker comment with `<PR URL>`, owner `@me`, status `in-review`. Use `<ISSUE>` and `<model>` as placeholders. Show it to me.

Approve it (this is the Ship gate), then:

> Fill the placeholders with issue `<ISSUE_haiku>` and `fast`. Launch `fullstack-dev-kit:pr-creator` with model `haiku` and that approved PR content. Then fill the returned PR URL into the comment and launch `fullstack-dev-kit:issue-updater` with model `haiku`. Report both results verbatim.

Quit, and in `$OUT/ship-$N-opus` start `kitclaude` and ask the same with `$OUT/ship-$N.json`, issue `<ISSUE_opus>`, `session`, and model `opus` (no package is written again). After each session:

```bash
T=$(ls -t ~/.claude/projects/$(printf '%s' "$OUT/ship-$N-$M" | sed 's/[^A-Za-z0-9]/-/g')/*.jsonl | head -1)
node "$KIT/scripts/replay-step-cost.mjs" --transcript "$T" --json > "$OUT/ship-steps-$N-$M.json"
```

Record per model: `gh pr view <url> --repo "$SB" --json title,body,labels,baseRefName,files,closingIssuesReferences`, `gh pr view <url> --repo "$SB" --json body --jq .body > b.md && node "$KIT/scripts/pr-body.mjs" check --body b.md --issue <issue>`, and `gh issue view <issue> --repo "$SB" --json comments,assignees,labels`. Close the sandbox PRs and issues when done; delete the sandbox repo at the end if you like.

## Results

Pending.
