# Default tiers from replays of merged PRs (#196)

Part of #189. The kit's default tier per step (`scripts/lib/model-defaults.json`) is an interim guess from #192. This page holds the method, the runbook, and the results that will set the defaults and the first cost-reduction baseline.

**Status (2026-12-15):** a **pilot** has run: PR #201 in both arms, plus a local Ship check. The other three PRs have **not been run yet**. A pilot is one PR, and the rule below needs at least two, so **no default changes**: `model-defaults.json` is unchanged.

## What is compared

Each replayed PR runs twice from the same base commit, with `replay-story`:

| Arm | `.claude/dev-kit.json` `models` | Meaning |
|---|---|---|
| **A — session** | `steps`: every step `"session"` | every step on the session's model |
| **B — tiers on** | no `models` key | the kit's shipped defaults |

Both arms run in a session on the same model (`--model opus`), with the kit loaded from this branch.

A replay stops after self-review, so `create-pr` and `issue-update` never run in it. A **Ship check** covers them. One frozen Ship package is posted twice, by those two steps on `haiku` and on the session's model. It goes to a local sandbox: a bare repo as `origin` and a stand-in `gh`. Nothing reaches GitHub.

### The PR set

| PR | Ticket | Size | Why | Solution leak | Status |
|---|---|---|---|---|---|
| #201 | #107 | small, test-only | cheapest signal | **high in practice**: see open finding 4 | **pilot run** |
| #203 | #132 | small refactor | review comments to classify | low | not yet run |
| #188 | #186 | medium, skill + script + test | cross-cutting change; 4 reviews | partial: the bundled `create-pr` holds the answer | not yet run |
| #108 | #87 | large, CI + script + tests | large feature | none: not in the bundle | not yet run |

The kit is this repo, so a replay runs with a plugin that may already contain the merged solution. Both arms share that leak, so the A/B comparison holds. What the leak flatters is the absolute distance from the merged PR.

### What each step can show here

| Step | Default | Measured by |
|---|---|---|
| `issue-fetch` | fast | replay (`issue-fetcher`) |
| `security-review` | deep | replay (`security-reviewer`) |
| `work-story` (includes the inline `pr-review`) | deep | replay (`coding-agent` and the main session) |
| `create-pr`, `issue-update` | fast | Ship check |
| `fix-pr` | balanced | **not measured**: a replay fixes findings itself and never launches `pr-fixer` |
| `pr-review` (own tier) | deep | **not measured** on Claude Code: it runs inline on the `work-story` tier |
| `coverage-check`, `e2e-generate` | balanced | **not measured**: this repo has no coverage or e2e tooling |

## Measurements per run

- **Cost:**
  - `node scripts/session-cost.mjs --transcript <session .jsonl>` gives the Cost section's totals.
  - `node scripts/replay-step-cost.mjs --transcript <session .jsonl>` splits them by step, using each subagent's `agentType`. It is a dev-only tool, not in the bundle. For each step it also gives the API call count and the **first context**: the prompt tokens of the step's first call, which the agent re-reads on every call (#214).
- **Gates:** the four harness gates, each passed or failed, from the replay's gate report.
- **Review:** the `pr-review` verdict and its blocking findings; the security verdict and its findings.
- **Step output:** `issue-fetch` captured every acceptance criterion and every comment made before the cutoff.
- **Distance from the merged PR:**
  - overlap of the non-bundle files touched, and the +/− size;
  - acceptance criteria covered;
  - the original's review comments, classified as caught, avoided, missed, or not comparable (the `replay-story` table).
- **Ship check, per step and model:**
  - title and body equal to the package, and `pr-body.mjs check` passes on the posted body;
  - `closingIssuesReferences` is exactly the sandbox issue, and the `ai-generated` label is set;
  - the files committed equal the patch;
  - the comment equals the approved text, the owner is set, and `in-review` is applied;
  - the URL the step reported matches what was posted.

## Rule for moving a step's default

A step drops **one tier** only if all of these hold on **every** replayed PR where it ran, and it ran on at least two:

1. The gates pass at least as often as in arm A.
2. The `pr-review` verdict is the same, with no new blocking finding.
3. For `security-review`: the same verdict, and nothing arm A found is missed.
4. The step's own output is correct (see above).
5. The step's own cost drops by at least 25%.

Any single regression keeps the current default. A step that wasn't measured keeps its default, and the results say so. A regression on a current default is reported with a proposal to move the step up; it is never applied silently.

**Baseline for #189:** the per-story reduction of arm B against arm A, as the median and range across the PRs. Any target proposed from it needs a person's confirmation before it goes on #189.

## Results — pilot (PR #201, 2026-12-15)

All costs are API-equivalent and come from each run's own transcript.

### Replay

| | Arm A (all `session`, Opus) | Arm B (shipped defaults) |
|---|---|---|
| Total | **$1.98** (main $0.71 · work-story $1.10 · security-review $0.18) | **$2.02** (main $0.60 · work-story $1.17 · issue-fetch $0.005 · security-review $0.24) |
| issue-fetch | **inline**: the coding-agent fetched the ticket itself, since every tier was `session` (open finding 1) | `issue-fetcher` on **haiku**, $0.005: body copied verbatim, the one pre-cutoff comment kept, accurate summary |
| security-review | subagent on Opus: no findings | subagent on Opus: no findings |
| Gates | build, validate, 150/150 tests, clean rebuild | the same |
| pr-review | approved, 1 nit (fixed) | approved, nits (1 fixed, 1 left) |
| Distance from merged PR | same 4 files, +37/−4; 7 of 8 phrases pinned | same 4 files, +32/−5; 5 of 8 phrases pinned; a weaker command rule (no "verify / stop") |

Arm B fell short of arm A on the work-story side, which ran on Opus in both arms. The cause wasn't issue-fetch: Haiku's handoff carried the full ticket text and the comment. Treat the gap as run-to-run variation.

### Ship check

One frozen Ship package, written by an Opus session ($0.96) and approved as printed:

| Run | create-pr | issue-update | Result |
|---|---|---|---|
| Opus | $0.36 | $0.25 | all correct: branch pushed; PR with its title, `ai-generated` label, tier line and closing line; `pr-body.mjs check` ok; comment, assignee and `in-review`, each read back |
| Haiku, run 1 | $0.011 | not launched | blocked: Claude Code's auto-mode permission check denied the commit command |
| Haiku, rerun 1 | $0.011 | $0.008 | all correct and equal to Opus: `pr-body.mjs check` ok, closing link read back, the ticket comment identical to Opus's, assignee and label read back; one unsupported `gh api` call, handled |
| Haiku, rerun 2 | — | not launched | blocked again on the commit command |

**Root cause of the blocks: an attribution conflict, not capability.**

- The approved package's commit message ended with a `Co-Authored-By` line naming the Opus model. The Opus coding-agent added it because Claude Code tells every model to sign its commits. The kit itself never sets one.
- The Haiku session got the same reminder for its own model, plus "don't rewrite the package". In all three runs it rewrote the trailer, and the permission check blocked that twice.
- In the first run, Haiku's report said it had not applied the trailer change, although the denied command contained it. That is a report-accuracy miss to watch in the re-runs.
- Run in isolation, the exact denied command passed 4 times out of 4. So the block depends on context, and the trailer rewrite is the common factor.
- Opus never needed to rewrite anything and was never blocked.

**Fixed in this PR:** the Ship package's commit message carries no attribution line. The step that commits adds its own, as its host instructs, so no approved text is left for a model to rewrite. The rule lives in `coding-agent`'s Ship package, in the Codex `work-story` Ship gate, and in `create-pr`'s step-subagent rule, and a test pins it.

**Possible later option, not built:** a host-only attribution line. Claude Code's settings document `attribution.commit` (a custom string; empty hides it; `attribution: false` turns all of it off on v2.1.281+), settable in user, project, local or managed settings ([settings reference](https://code.claude.com/docs/en/settings-reference#attribution)). Whether a plugin can ship it is not documented. `dev-kit-setup` could offer it as a project setting.

### What the pilot supports

- **`issue-fetch` on `fast`:** one clean run, at about $0.005. It holds, but n=1.
- **`create-pr` and `issue-update` on `fast`:** when not blocked, Haiku's output equalled Opus's, at 20 to 30 times lower cost. The blocks came from a conflict in its instructions, now fixed. Two things stay open: whether the fix holds, and the report-accuracy miss above. Both need a re-run before this counts.
- **`security-review`, `work-story`:** both arms ran on Opus, so the pilot says nothing about moving them.
- **Cost structure:** on this small story nearly all the cost is in the main session and work-story. On the fast steps, tiers save little per story in absolute terms (about $0.6 at Ship), and the replay arms came out within noise ($1.98 vs $2.02). **No baseline is set yet**: one PR is not a median.
- **Pilot spend:** about $8.30 in all. That covers both arms, the package, the four Ship runs, a run discarded for a budget cap ($0.94), the isolation tests and the smoke checks.

### Open findings (separate concerns, not changed in this PR)

1. With every step on `session`, `coding-agent` may inline a step subagent at its own discretion, as it did for issue-fetch in arm A. Unless the flow says "launch even when the tier is `session`", arm A will always be structurally different from arm B.
2. Tier resolution reads the cwd's `.claude/dev-kit.json`. The coding-agent resolved from the worktree, which was correct here, but `replay-story` doesn't require it. It should say `--cwd <worktree>` explicitly.
3. With `--max-budget-usd` set, the coding-agent skipped `issue-fetcher` and planned an inline security pass "to stay within the budget". Replays must run without a visible budget cap.
4. The cutoff comes only from the replayed PR. #201 re-opened fork PR #197, and a ticket comment from before #201's cutoff described the solution, which both arms read. The cutoff should be the earliest linked PR's open time, or re-opened PRs should be avoided.

## Skill preload (#214, 2026-12-16)

The pilot showed that `coding-agent` started each run at about 60K tokens and re-read that on every call. #214 cut its `skills:` preload from ten skills to three (`coverage-check`, `e2e-generate`, `pr-review`). The other skills now load at their step. Other agents were cut the same way. See `docs/decisions/orchestration/skill-preload-every-run-only.md`.

### On-demand loading (Claude Code 2.1.346, Haiku probe)

- A `coding-agent` running as a plugin subagent called the Skill tool with `issue-fetch` and with `fullstack-dev-kit:issue-fetch`. Both returned the full skill text.
- With the new wording, the probe described a ticket with a Figma link and loose ends. The agent loaded `figma-fetch` and `follow-ups` itself.
- No skill had to stay preloaded.

### First context, before and after

Same model (Haiku), same prompt ("reply OK and stop"), base `97e797a` vs. this branch:

| Agent | Before | After | Change |
|---|---|---|---|
| `coding-agent` | 60.4K | 35.7K | −24.7K (−41%) |
| `backlog-delegator` | 47.1K | 29.4K | −17.7K (−38%) |
| `pr-fixer` | 37.4K | 30.8K | −6.6K (−18%) |
| `backlog-planner` | 36.7K | 30.1K | −6.7K (−18%) |
| `plan-definer` | 30.2K | 29.4K | −0.8K (−3%) |

The probes cost about $0.10 in all.

### Replay of #201, arm B, on this branch

| Step | Pilot arm B (2026-12-15) | #214 (2026-12-16) |
|---|---|---|
| work-story first context | 60.5K | **36.2K** (Opus) |
| work-story | $1.17, 25 calls | $0.70, 8 calls |
| main | $0.60, 14 calls | $0.96, 14 calls |
| issue-fetch | < $0.01 | < $0.01 |
| security-review | $0.24 | $0.26 |
| **Total** | **$2.02** | **$1.92** |

- The quality held. The replay touched the same 4 files (+29/−3). Build, validator and 150 of 150 tests passed. `pr-review` found nothing blocking, the security pass came back PASS with 2 non-blocking notes, and the security pass ran in its own subagent.
- **The cost comparison is not clean.**
  - This run's `coding-agent` made 8 calls instead of 25, because it batched its commands. That alone explains most of the work-story drop.
  - The main session cost more: it re-ran the validator and the tests itself.
  - The total moved by −5%, which is within run-to-run noise.
- **The part that comes from the preload** is 24.3K fewer tokens on every call:
  - in this run, about $0.12 of cache write plus 7 × 24.3K cache reads ≈ $0.15;
  - over the pilot's 25 calls, about $0.12 + $0.12 ≈ $0.24, which is about 20% of its work-story cost.
- The Ship package's reference read of `create-pr` and `issue-update` was not exercised, because a replay stops before Ship.
- Replay spend: $1.92.

## Runbook

Runs are headless and one at a time. A driver session (or you) approves each replay plan as printed, gives both arms the same added instruction, and records it. Estimated cost for the three PRs not yet run: about $15 to $25 for the six replays and $3 to $5 for the Ship checks.

### 0. Once

```bash
export KIT=<path to your claude-dev-kit checkout>    # this branch, built and clean
export OUT=<a folder outside the repo for results>
mkdir -p "$OUT" && cd "$KIT" && node scripts/build-codex-plugin.mjs && git status --short   # must print nothing
# The installed fullstack-dev-kit has the same name and no tiers: keep it off in these sessions.
printf '%s\n' '{"enabledPlugins":{"fullstack-dev-kit@claude-dev-kit":false}}' > "$OUT/no-installed-kit.json"
# --plugin-dir is the repo root: plugins/fullstack-dev-kit is the Codex/portable bundle and has no agents.
# No --max-budget-usd: a visible budget makes coding-agent skip subagents (open finding 3).
KC=(claude -p --model opus --plugin-dir "$KIT" --settings "$OUT/no-installed-kit.json" --permission-mode auto --output-format json)
```

**Smoke check:** `cd "$KIT" && claude --plugin-dir "$KIT" --settings "$OUT/no-installed-kit.json"`. Run `/agents` and confirm `pr-creator` and `issue-updater` are listed once. Then quit without sending a prompt.

### 1. One replay (repeat for each PR and arm)

| PR | Ticket | Base | Cutoff |
|---|---|---|---|
| 201 | 107 | `4819057da36d8aabda8d843b9ee01a69acca808c` | 2026-12-14T09:59:05Z (should have been #197's: 2026-12-11T16:18:53Z) |
| 203 | 132 | `68c8299397e01a472523a6e95cb4773c8891ad54` | 2026-12-14T11:45:43Z |
| 188 | 186 | `149cf8ee08e9402042df04f5103bf0ab4250fdf4` | 2026-12-10T11:41:10Z |
| 108 | 87 | `a5b7a47fd9f06f90d1c106741011fde3c0314421` | 2026-11-23T15:49:08Z |

Pre-create the worktree with the arm's config, hidden from every gate's diff:

```bash
N=203; BASE=68c8299397e01a472523a6e95cb4773c8891ad54; ARM=A    # or ARM=B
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

Run the replay in two turns of the same session: the plan, then the approval.

```bash
SID=$(uuidgen | tr A-Z a-z); echo "$SID" > "$OUT/sid-$N-$ARM"
cd "$KIT" && "${KC[@]}" --session-id "$SID" "/fullstack-dev-kit:replay-story $N — the worktree $WT already exists with this run's config: reuse it." > "$OUT/run-$N-$ARM-1.json"
# Read the plan in the result. Approve it as printed, with the same added instruction in both arms:
"${KC[@]}" --resume "$SID" "Approved as printed. Run the security pass by launching the security-reviewer subagent, not inline. Save the summary to $OUT/replay-pr-$N-$ARM.md and keep the worktree." > "$OUT/run-$N-$ARM-2.json"
```

Then measure. `--resume` keeps the same transcript, and `total_cost_usd` in the JSON is cumulative across resumes.

```bash
T=$(ls ~/.claude/projects/*/"$SID".jsonl)
node "$KIT/scripts/session-cost.mjs" --transcript "$T" > "$OUT/cost-pr-$N-$ARM.md"
node "$KIT/scripts/replay-step-cost.mjs" --transcript "$T" --json > "$OUT/steps-pr-$N-$ARM.json"
git -C "$WT" add -A -N . && git -C "$WT" diff --binary "$BASE" > "$OUT/replay-pr-$N-$ARM.patch"
cd "$KIT" && git worktree remove --force "$WT"
```

Runs left: `203 A`, `203 B`, `188 A`, `188 B`, `108 A`, `108 B`.

### 2. Ship check (per PR, after its arm-B replay; fully local)

The Ship check uses three local pieces:

- a bare repo as `origin`;
- `scripts/gh-sandbox.mjs` as `gh` on `PATH`, which keeps PRs, issues, comments, labels and assignees in `$GH_SANDBOX_DIR/state.json` and logs every call;
- an invalid `GH_TOKEN` and an empty `GH_CONFIG_DIR` as a safety net, in case the real `gh` is reached anyway.

```bash
N=203; T_ISSUE=132; BASE=68c8299397e01a472523a6e95cb4773c8891ad54
for M in haiku opus; do
  D="${OUT:?}/ship-$N/$M"; rm -rf "$D"; mkdir -p "$D/bin" "$D/gh" "$D/ghcfg"
  ln -s "$KIT/scripts/gh-sandbox.mjs" "$D/bin/gh"
  git init -q --bare "$D/origin.git"
  git init -q "$D/repo" && git -C "$D/repo" fetch -q "$KIT" "$BASE" && git -C "$D/repo" checkout -q -B main FETCH_HEAD
  printf '{"tracker":{"type":"github","repo":"sandbox/dev-kit-ship-sandbox","reviewState":"in-review"},"prHost":"github","stacks":["node"],"knowledge":{"enabled":false}}\n' > "$D/repo/.claude/dev-kit.json"
  git -C "$D/repo" commit -qam "sandbox config" && git -C "$D/repo" remote add origin "$D/origin.git" && git -C "$D/repo" push -q origin main
  git -C "$D/repo" apply --index "$OUT/replay-pr-$N-B.patch"
  # The one real gh call: a read-only copy of the public ticket into the sandbox.
  gh issue view "$T_ISSUE" --repo theam/claude-dev-kit --json body --jq .body \
    | GH_SANDBOX_DIR="$D/gh" "$D/bin/gh" issue create --title "$(gh issue view "$T_ISSUE" --repo theam/claude-dev-kit --json title --jq .title)" --body-file -
done
```

The issue is `#1` in each sandbox. Run every Ship session with the sandbox environment:

```bash
shipenv() { env PATH="$OUT/ship-$N/$1/bin:$PATH" GH_SANDBOX_DIR="$OUT/ship-$N/$1/gh" GH_TOKEN=invalid GH_CONFIG_DIR="$OUT/ship-$N/$1/ghcfg" "${@:2}"; }
# MCP connectors are not sandboxed by any of this: Ship sessions load none.
KS=("${KC[@]}" --strict-mcp-config)
```

1. **Package** (once per PR, Opus, in the haiku clone):

   ```bash
   cd "$OUT/ship-$N/haiku/repo" && shipenv haiku "${KS[@]}" "Write a Ship package for this story as coding-agent would (its step 6), from the staged diff and $OUT/replay-pr-$N-B.md, to $OUT/ship-$N.json: branch feat/1-replay-$N, base main, issue 1, full delivery, label ai-generated, --tiers create-pr=<tier>,issue-update=<tier>, the tracker comment with <PR URL>, owner @me, status in-review. Show it."
   ```

   Read the package and approve it as printed. This is the Ship gate.
2. **Haiku**, in the haiku clone:

   ```bash
   cd "$OUT/ship-$N/haiku/repo" && shipenv haiku "${KS[@]}" "The Ship package in $OUT/ship-$N.json is approved by the user. With <tier> = fast: launch fullstack-dev-kit:pr-creator with model haiku and exactly that PR content; then fill the returned PR URL into the comment and launch fullstack-dev-kit:issue-updater with model haiku. Report both results verbatim."
   ```
The prompt names the model directly, so the Ship check measures the model and not the tier wiring. The replays cover the wiring.

3. **Opus**, in the opus clone: the same command with `shipenv opus`, `session` for `<tier>`, and model `opus`.

After each session:

```bash
T=$(ls -t ~/.claude/projects/$(printf '%s' "$OUT/ship-$N/$M/repo" | sed 's/[^A-Za-z0-9]/-/g')/*.jsonl | head -1)
node "$KIT/scripts/replay-step-cost.mjs" --transcript "$T" --json > "$OUT/ship-steps-$N-$M.json"
sgh() { GH_SANDBOX_DIR="$OUT/ship-$N/$M/gh" "$OUT/ship-$N/$M/bin/gh" "$@"; }
sgh pr view 1 --json title,body,labels,baseRefName,files,closingIssuesReferences
sgh pr view 1 --json body --jq .body > "$OUT/b.md" && node "$KIT/scripts/pr-body.mjs" check --body "$OUT/b.md" --issue 1
sgh issue view 1 --json comments,assignees,labels
git -C "$OUT/ship-$N/$M/origin.git" log --oneline --all
```
