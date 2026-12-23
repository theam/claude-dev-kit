---
name: fix-pr
description: Resolve the findings on an existing pull request - review comments, CI failures, and self-review findings - driving each to a decision (fix / defer to a tracked issue / discard), re-verifying the gates, replying to each reviewer, and watching for late feedback. The counterpart to pr-review that closes the loop.
---

# Fix PR

Drive a PR's feedback to done: run a review, triage **every** item to a decision, fix what deserves fixing, file what deserves doing later, discard what deserves nothing, answer every reviewer, and re-check after pushing in case late feedback (bots, CI) arrives. The bar for correctness is high; the bar for new machinery is low — fix the defect, don't redesign around it.

## 0. Confirm the PR exists and is open (before anything else)

**Resolve the PR from the current branch — never trust a PR number carried over from earlier in the session** (it may be stale; acting on the wrong one, or claiming you did, is a false report). Run `gh pr view --json number,state,url,headRefName` (no argument = the current branch's PR), or `gh pr view <pr> --json number,state,url` when the user named one, and read `state`:

- **OPEN** → proceed.
- **CLOSED / MERGED** → **stop. Do not push commits, comment, resolve threads, or "post" anything to it** — a closed or merged PR won't take the work. Tell the user the PR is closed/merged and offer the real options: reopen it (if that's the intent), open a fresh PR from the current branch (`create-pr`), or point you at the correct open PR. Never claim you posted changes to it.
- **No PR for the branch** → there's nothing to fix; that's `create-pr`, not `fix-pr`.
- **Exception: a story's self-review.** When the caller says there is no PR yet, skip this check and work on the findings it hands you, with the story as the intent. Don't read feedback from the PR host, commit, push, reply, file issues or run the watcher: `create-pr` commits the work at Ship. Every other step applies, the decision record and the security pass included. Return the deferred items and your decision records (and any connector drafts) to the caller; report no PR URL or feedback window.

For **bitbucket**/**gitlab**, do the equivalent state check (`/pullrequests/{id}` → `state`; `glab mr view <id>`). Never report having pushed to, commented on, or updated a PR you didn't first confirm is open.

## 1. Establish the PR intent (the scope ruler)
Write one or two sentences: **what this PR is for, and what it deliberately does not change** — derived from the title, body, linked issue, and the diff. Every scope call below is measured against it. If the intent is genuinely ambiguous, ask the author before triaging.

## 2. Gather the findings
Collect from every surface, deduplicated. Commands below are for `github` (`prHost` in `.claude/dev-kit.json`); for **bitbucket** use the REST API (`/pullrequests/{id}` comments, `/statuses`), for **gitlab** `glab mr view/checks`.

1. **CI failures**: `gh pr checks <pr>` — read the failing job logs, not just the status.
2. **Review feedback**: unresolved inline threads, review summary bodies, and PR conversation comments — bots included (`gh pr view <pr> --comments`, `gh api` for threads). Keep outdated threads: the code moved, the concern may not have.
3. **Self-review findings** handed over by the caller (the `pr-review` pass).

**On GitHub, first list every item already on the PR** — resolved and outdated threads, review bodies and conversation comments included — in the file step 9 passes as `BASELINE`. Do it before reading the feedback, so a comment that lands in between is reported later, not lost. Items outside the ledger are there only so the watcher skips them: don't triage them.
```bash
BASELINE="$(mktemp)" && echo "$BASELINE"   # keep this path for step 9
gh api --paginate "repos/{owner}/{repo}/pulls/<pr>/comments" -q '.[] | "inline\t\(.id)"' >"$BASELINE" &&
gh api --paginate "repos/{owner}/{repo}/issues/<pr>/comments" -q '.[] | "conversation\t\(.id)"' >>"$BASELINE" &&
gh api --paginate "repos/{owner}/{repo}/pulls/<pr>/reviews" -q '.[] | "review\t\(.id)"' >>"$BASELINE"
```
If a call fails, the list is incomplete: redo all three once. If it fails again, don't run the watcher in step 9; report `feedback window: not checked (could not list the PR's items: <reason>)` in step 10.

## 3. Build the ledger
One row per **distinct claim**, merging duplicates across sources (if the review pass and a human flagged the same defect, that's one row citing both — and the human's thread still gets a reply):

| id | source | file:line | claim | category | verdict |

Assign exactly one verdict per row — nothing stays undecided:
- **`FIX_NOW`** — fix it in this PR.
- **`DEFER_TO_ISSUE`** — real value, wrong moment → a tracked issue.
- **`DISCARD`** — not worth anyone's time; no fix, no issue.

**Never `DISCARD`** (from `instructions/secure-coding.md` + `instructions/testing-standards.md`): security/data-exposure, serious performance regressions, duplication this PR introduces, and missing test coverage for behavior it changes (when the project has tests). Only defer one of these when the fix is genuinely a separate project — and say so, treating the PR as blocked on the author's call, not quietly filing an issue.

Show the classified ledger before touching code — the cheapest moment to correct a bad call.

## 4. Ask about scope conflicts
Batch every fix that would push past the PR's intent into **one** round of questions (AskUserQuestion) with your recommendation. Don't widen scope silently.

## 5. Fix
Smallest correct change per `FIX_NOW`, following the repo's conventions and the kit instructions. Add/update the tests that prove each fix (a test that fails without it); keep touched files at the project's coverage bar (adaptive — see `testing-standards.md`). One commit per coherent group. No opportunistic refactors, no force-push/amend/rebase of remote commits.

**Record the decisions** (when recording is on): use the recording state your caller gives you (a story run's flag counts). If there is none, recording is on unless `knowledge.enabled` is `false` in `.claude/dev-kit.json`. When it is on, load the kit's `knowledge-base` skill first (`fullstack-dev-kit:knowledge-base` on Claude Code). Then, before committing, record the ledger's non-obvious fixes, deferrals, and discards, and why. Run the security pass on every entry and draft (against `instructions/knowledge-sanitizing.md`) before anything is pushed: a Markdown entry goes into the fix commit; a connector draft is published only after that pass — and never during a story's self-review, where the orchestrator publishes at Ship. The PR's "Decisions recorded" update — built from the `knowledge-base` decision records, trimmed kinds included — is shown and confirmed with the step-6 replies. With recording off, don't load it: that section says recording is off and lists these decisions inline in your own words, and any decision text in it or in a reply is sanitized per the same file.

**Then push to the PR branch** — only after the record step and its security pass when recording is on; otherwise right after the commits.

## 6. Answer every reviewer (consent-first)
Reply to each human/bot comment with the decision taken, then resolve the thread. **Show the exact replies and get confirmation before posting to GitHub** (in `--auto-approve` pipeline runs, post them and flag prominently in the report). Never resolve someone else's thread without a reply. A finding you believe is wrong gets a reasoned reply, not silence.

## 7. File deferred work
For each `DEFER_TO_ISSUE`, confirm the batch with the user, then create a tracked issue **via the configured tracker** (the `issue-*` adapters / `.claude/dev-kit.json`) — or the PR host's issues — and link it from the reply.

## 8. Re-verify the gates
Same as `create-pr`, adaptive to the project, every test run bounded per *Bounded test runs* in `testing-standards.md`: unit tests for touched files pass; `coverage-check` holds the project's bar with no regression; related e2e pass if user-facing and the project does e2e; lint clean; no suppressions to dodge a gate; the security pass, including any knowledge-base entries.

## 9. Watch for late feedback, then loop
Bots and CI often post minutes after a push. Right after pushing, run the bundled watcher in the background. It ships with the kit at `scripts/watch-pr-feedback.sh`; resolve its path from the kit install — `${CLAUDE_PLUGIN_ROOT}` on Claude Code, the kit checkout path on Codex.

Always pass `BASELINE`, the path of a file that lists every GitHub item known so far, one `kind<TAB>id` line per item: the file step 2 wrote, not a new one built now. `kind` is `inline` (a review-thread comment), `conversation` (a PR conversation comment) or `review` (a review's summary body); `id` is the item's numeric GitHub id. Without `BASELINE` the watcher snapshots the PR when it starts, so feedback posted between the push and the start counts as already triaged.
```bash
BASELINE="<path from step 2>" "${CLAUDE_PLUGIN_ROOT}"/scripts/watch-pr-feedback.sh <pr>   # Claude Code
# Codex: run the same script from the kit's install path (no $CLAUDE_PLUGIN_ROOT there)
```
Read its exit code: **10** = new feedback (printed) → append their `kind<TAB>id` to the `BASELINE` file, then back to step 3 with the new items; **20** = a bot signalled all-clear (👍 on the PR / approving review); **0** = ten quiet minutes; **30** = inconclusive → re-run it; **1** = the watcher couldn't run (the reason is on stderr); it never counts as a quiet window. If the call is wrong (no PR number), fix it and re-run it. If the `BASELINE` file is missing, don't build a new one or pass an empty one: redo step 2 (list first, then read the feedback again) and re-run the watcher. If it says `could not resolve owner/repo` (a network failure or rate limit, an expired token, or a run outside the checkout), retry once; if it repeats, go to step 10 and report the window as not checked with that message. If the call can't fix it (no `gh`, not signed in), don't retry: go to step 10 and report the window as not checked. Otherwise, only close out on **0** or **20** from a window covering the last push. (GitHub only; for other hosts, do a single post-push re-check instead.)

## 10. Report
Account for **every** ledger row (fixed / deferred+issue link / discarded+why / answered), the verification evidence, how the feedback window closed (or `feedback window: not checked (<reason>)` when the watcher couldn't run or step 2 couldn't list the PR's items), and the PR URL. Never report the PR clean while blocking threads remain open.
