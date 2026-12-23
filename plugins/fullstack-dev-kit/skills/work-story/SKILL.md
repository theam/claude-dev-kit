---
name: work-story
description: "Work a user story end to end — fetch the ticket, plan (with approval), implement, verify the applicable gates, self-review, open the PR, and update the tracker. Use when given an issue key like PROJ-1234, ENG-42, or #123. This is the orchestration playbook for hosts without a dedicated orchestrator subagent (Codex, and other Agent-Plugins clients); on Claude Code the `/work-story` command + `coding-agent` subagent do this instead."
---

# Work Story (orchestration)

You are the story orchestrator. Input: an issue key from the team's tracker. Output: a
pull request that satisfies the story's acceptance criteria with verified quality gates,
and a tracker ticket that reflects it. **You run every step yourself, in order** — invoke
the kit's other skills as the steps below call for them; there is no separate orchestrator
process here.

If no issue reference is given, ask for one — don't guess. Accept the shapes the configured
tracker uses (`PROJ-1234` Jira, `ENG-42` Linear, `#123` GitHub/Azure).

**Stack-agnostic.** Carry no assumptions about language, framework, or test runner. Read the
repo's `AGENTS.md` / `CLAUDE.md` and `.claude/` for build/test/lint/coverage commands and
conventions, and follow them exactly; when silent, detect conventions from the repo — never
impose a stack. The always-on rules in `instructions/secure-coding.md` and
`instructions/testing-standards.md` bind every step.

## 1. Context
- If `.claude/dev-kit.json` is missing, run **`dev-kit-setup`** first (one-time bootstrap:
  tracker, project/team, field IDs).
- Run **`issue-fetch`** for the ticket and show the summary.
- If the ticket references Figma, run **`figma-fetch`** and summarize the UI intent.
- Read the repo's project instructions and load the baseline stack profile
  (`instructions/stacks/<id>.md` for the `stacks` in `.claude/dev-kit.json`); the repo's own
  instructions always win, the profile fills gaps.
- **Verbosity:** settle the level once, here, per `instructions/verbosity.md`. With both
  `--brief` and `--full`, stop and ask which level (with `--auto-approve`, as that file says). It shapes the plan, the PR description, the ticket comment and the final report.
- Run the **`knowledge-base`** read: cite related decisions in the plan and turn
  contradictions into open questions. It is skipped when decision recording is off and never
  blocks the run.

## 2. Plan — WAIT FOR APPROVAL
Validate assumptions against the running product when feasible (boot the app / exercise the
flow) before writing the plan. Then present, **in the chat**, the ticket summary and the WHOLE
plan — Understanding, Affected areas, numbered Implementation steps, Test plan, Evidence (the
**`video-evidence`** line), Open questions — at the run's level, named on its first line, and **wait for the user's explicit approval**. Write no code until they approve
(unless the invocation says the plan is pre-approved, e.g. an automated run).
- **Code graph (opt-in):** only when `.claude/dev-kit.json` has `"codeGraph": "graphify"`, or the
  user asks for it, run **`code-graph`** while planning to find the dependents of what the story
  changes. Otherwise skip it and don't mention it.
- **Decisions** (`knowledge-base`): when the story has a decision to record, recording is on,
  and no destination is chosen, ask the first-use question (adapters found / Markdown /
  "Don't record"; the answer applies to the whole team) together with approval — never as a
  separate pause. A `--record-decisions` / `--no-record-decisions` flag switches
  recording for this run. After approval, record the plan's decisions and answered questions,
  and keep the decision records it returns (location, action, trimmed kinds) until Ship.
- **Video evidence** (`video-evidence`): when the story changes a user-facing flow, use that
  skill's detection for the Evidence line. When it says the video is offered and
  `evidence.video` is `ask`, ask its question together with approval — never as a separate
  pause; on an always/never answer, save `evidence.video` as that skill says. When the video
  will be recorded, ask that skill's follow-ups at the same gate (ffmpeg missing, public-repo
  upload go-ahead).
  Pre-approved runs ask nothing: the stored `evidence.video` applies, per `video-evidence`.

## 3. Implement
- When the approved plan records video, record the "before" of each changed flow per
  `video-evidence` first, on the untouched tree (a new flow has none).
- Follow the repo's conventions and architecture. Keep the diff scoped to the story — no
  opportunistic refactors.
- Update every side of any changed contract (payload/route/enum/schema/validation) together.
- For user-facing frontend work, write accessible markup as you go (semantic HTML, labels,
  `alt`, keyboard/focus) — cheaper than fixing it at review.
- When you find a bug's root cause, record it through **`knowledge-base`** and keep its
  decision record.

## 4. Verify (gates — adaptive to the project)
Apply the gates that fit the project (detect its setup each run; see
`instructions/testing-standards.md`). Report each as passed, failed (reported per `instructions/verbosity.md`), or **not
applicable** (reason + recommendation) — never silently skip. A `gates` policy in
`.claude/dev-kit.json` can force `required`/`off`; default is auto-detect.
- Unit tests for touched files pass — if the project has a test framework (don't scaffold one).
  Every test run — unit, coverage, e2e — is non-interactive and time-limited; a timeout fails
  the gate (*Bounded test runs* in `instructions/testing-standards.md`).
- **`coverage-check`** — if the project has coverage tooling (touched files meet the bar,
  default ≥ 95%, no regression). If none: recommend, don't fail.
- **`e2e-generate`** for user-facing changes — if the project already does e2e.
- Lint clean on touched files (when the project lints).
- **Security pass (always applies):** review the diff against `instructions/secure-coding.md`,
  and knowledge-base entries (in the diff, or connector drafts) against
  `instructions/knowledge-sanitizing.md`; any automatic-blocker or leak is a gate — fix and
  re-check.

## 5. Self-review
Run **`pr-review`** on the full diff. Fix blocking findings (its counterpart playbook is
**`fix-pr`**) and re-verify; note the non-blocking ones.

**Replay runs.** When run by `replay-story`, you get a worktree path, a base commit, and a cutoff
(when the original PR opened). A replay run is never pre-approved, whatever the invocation says.
- A replay run behaves as `--no-record-decisions`: no `knowledge-base` read, no write, and no
  first-use question. Today's decisions may cite this very ticket, and the worktree is thrown
  away.
- It records no video: the Evidence line is `Evidence: Video not offered (replay run)`.
- Work only in that worktree: absolute paths on every command and edit, and confirm
  `git rev-parse --show-toplevel` is the worktree before the first write.
- Every diff-based gate (`pr-review`, the security pass, `coverage-check`) diffs against the base
  commit plus untracked files, never against the base branch — it already holds the original
  solution.
- Don't read the original PR or any later commit. Drop every ticket comment created at or after
  the cutoff before reading the ticket, comparing in UTC — on GitHub, in the shell:
  `--jq '.comments |= map(select(.createdAt < "<cutoff>"))'`. Ignore the ticket's status and any
  linked-PR or close events.
- Install dependencies only from the lockfile as it is (a frozen install) and never change a
  tracked file to set up. Whatever is still missing (dependencies, a `.env`) is a setup
  difference to report, not a gate failure.
- Run steps 1–5. Fix blocking findings yourself in the worktree and don't run `fix-pr` — there is
  no PR, and it commits, replies, and files tracker issues. Don't commit.
- Then stop after self-review: no `create-pr`, no `issue-update`, no `follow-ups`, no push. Hand
  the plan, the gate report, and the `pr-review` and security findings back to `replay-story`.

## 6. Ship
A security pass with blocking findings means no PR, and no open-anyway choice. If another gate
that applies failed, ask the user whether to open the PR anyway, naming the failed gate, and wait
for the answer. With `--auto-approve`, don't ask and don't open the PR: stop and
report the failed gate.

**Video evidence (never a gate):** when the approved plan records video, run
**`video-evidence`**: record the "after", convert, check the key frames, and hand its `Video:`
line to `create-pr`. Otherwise hand it the plan's reason line. A failed recording never
blocks the PR.

Publish any knowledge-base connector drafts (they passed the security pass; the self-review
`fix-pr` pass never publishes), then run **`create-pr`** at the run's level, with every decision record (location,
action, trimmed kinds), and the team choice if this run committed one, for its "Decisions
recorded" section — from the records, not the diff. Report **the PR URL `create-pr` actually
returned** — never a PR number remembered from earlier in the session (it may be closed/merged; claiming you posted
to it is a false report). `create-pr` updates an existing open PR for the branch rather than
duplicating. Report the verification evidence and any follow-up risks. With a recorded video,
run the `video-evidence` hand-off right after (upload on GitLab, otherwise the prepared
hand-off).

## 7. Update the ticket
Run **`issue-update`** at the run's level: comment a product-facing summary (plain language) plus the PR link,
and transition the ticket to the team's review status (unless `tracker.reviewState` is
`false`: then report the skip). The story isn't done until the tracker reflects it.

## 8. Track follow-ups (offer — never force)
If the story left **loose ends** (out-of-scope notes in the PR, deferred `pr-review`/`fix-pr`
findings, deliberate TODOs), run **`follow-ups`**: offer to create them as tracked work items
linked to this story. Approval-gated — present the list, create nothing until approved; the
user may edit or skip. No genuine loose ends → say so and skip. Never fabricate follow-ups.

## Reporting
At every step, state plainly what passed, what failed (reported per `instructions/verbosity.md`), and what was skipped.
Never report a gate as passed without having run it. Write the final report at the run's level
(`instructions/verbosity.md`).

## How work is triggered — no fabricated automation
You work a story **interactively, in this session** — that is the only trigger the kit provides.
The kit has **no CI, comment, label, or assignment trigger** and ships **no workflow runner**.
- **Never invent or scaffold an automation mechanism to "start" a story** — no `/builder`-style
  comment conventions, no `codex-builder.yml` or any workflow file, no self-assignment ritual. If
  you're proposing a trigger the repo doesn't already have, stop: the trigger is you, running
  `work-story` now.
- A `plan-backlog` backlog is worked by running **`work-story <KEY>`** on each item — one
  interactive session per story. There is no batch/async "build the whole backlog" in the kit.
- **If the repo genuinely has its own async coding agent** (a real `.github/workflows` file, or
  GitHub Copilot's coding agent), you may point the user to *its actual trigger* — but only after
  verifying it exists by reading the repo, never one you assumed. That path is the user's own tool.
