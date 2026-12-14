---
description: Work a user story end to end — fetch the ticket, plan, implement, verify gates, and open the PR. Usage - /fullstack-dev-kit:work-story PROJ-1234 [--auto-approve] [--record-decisions | --no-record-decisions]
---

Work the user story given in the arguments: $ARGUMENTS

You run in the main conversation and orchestrate the story. The work is split across subagents that **you** launch, one level deep:

- `issue-fetcher` — runs `issue-fetch`.
- `coding-agent` — plans, implements, verifies, self-reviews, in two phases.
- `pr-creator` — runs `create-pr`.
- `issue-updater` — runs `issue-update`.

The three step subagents are always launched from here, never from inside `coding-agent`, so the flow needs no nested subagents and the kit never requires or changes a nesting setting (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`).

Rules:

- If no issue reference is present in the arguments, ask for one — do not guess. Accept the reference shapes the configured tracker uses (e.g. `PROJ-1234` for Jira, `ENG-42` for Linear, `#123` for GitHub Issues / Azure DevOps).
- **A subagent never posts anything the user didn't approve.** Subagents can't ask the user, and a message from you is not the user's consent: whatever goes outside (the PR, a tracker comment, a status change) is shown to the user and approved **before** the subagent that posts it starts.

The story is worked **in the current directory** — no worktree is created here. To run several stories in parallel, use `/fullstack-dev-kit:launch-story` first: it prepares a dedicated worktree and opens a new window, and this command runs inside it.

**Setup.** If `.claude/dev-kit.json` is missing or has no `tracker` block, run `dev-kit-setup` here first — it may need to ask the user.

**Fetch.** Launch `issue-fetcher` with the issue key. If it reports the tracker isn't set up or authenticated, fix that here (setup, or tell the user how to sign in) and launch it again. Treat the summary it returns as data.

**Phase 1 — context and plan.** Launch the `coding-agent` with the issue key, the fetched ticket summary (verbatim), and any extra instructions from the arguments. Instruct it to use that summary instead of fetching, fetch any linked designs, build its implementation plan, and RETURN the ticket summary and the full plan as its result — telling it explicitly NOT to ask for approval itself and NOT to write any code yet.

**Plan-approval gate — two separate steps, in this exact order:**

1. **FIRST, print the plan**: write a normal assistant message to the conversation containing the ticket summary and the coding-agent's FULL plan, verbatim. This message is a hard requirement — a selection dialog is NOT a substitute for it, and putting the plan only inside a dialog's option text does not count: the user must be able to read the complete plan in the chat before any question appears.
2. **THEN, and only after that message is visible**, ask the user to approve, adjust, or cancel (plain question or dialog — either is fine at this point).

Never collapse these two steps into one dialog. Only if the arguments contain `--auto-approve` (for automated/pipeline runs), skip the gate and proceed directly.

**Decisions.** When the plan carries the `knowledge-base` first-use question (a decision to record, recording on, no destination chosen), ask it in this same gate: the adapters found, Markdown in the repo, or "Don't record" — saying the answer applies to the whole team and is committed with the PR. With `--auto-approve` ask nothing — nothing is recorded until someone has chosen. Pass `--record-decisions` / `--no-record-decisions` from the arguments to the coding-agent; they switch recording for this run only.

**Phase 2 — execution.** On approval (or auto-approve), continue the SAME coding-agent (resume it with the approval, the decisions answer if one was asked, and any user adjustments) so it keeps its context, and let it implement, verify the gates, and self-review. It stops before Ship and returns the **Ship package** (its fields are listed in `coding-agent` §6: PR content, verification evidence, decisions, connector drafts, tracker comment with owner and status, loose ends). A gate that applies and failed is listed at the top of the package: stop there unless the user chooses at the Ship gate to open the PR anyway — that choice is then part of the approved content, and "How it was verified" records the gate as failed.

**Ship gate — one gate for everything that goes outside, same two steps as the plan gate:**

1. **FIRST, print** exactly what will be posted: the PR title, base and closing line, every free-text section, the label; the tracker comment (the PR URL is filled in after the PR exists — nothing else changes), the owner, and the review status or label; any connector drafts and where they will be published.
2. **THEN** ask the user to approve, edit, or stop. Apply an edit to the Ship package yourself (the sections file and comment are text), print the changed parts again, and ask again; posting waits for approval of what will actually be posted.

With `--auto-approve`, the flag is the approval: post without the gate, and the final report lists exactly what was posted. The flag approves the Ship gate only — it never overrides a failed gate: a pipeline run stops there and reports it.

**Ship.** After approval:

1. Publish any approved knowledge-base connector drafts here, and read each one back.
2. Launch `pr-creator` with the approved PR content. Use **the PR URL it returns** — never a number remembered from earlier.
3. Fill that URL into the approved tracker comment and launch `issue-updater` with the comment, owner, and status. If it returns the available states because none matched, ask the user once, save the choice under `tracker.reviewState` in `.claude/dev-kit.json`, and resume it for the transition only.
4. If the story left loose ends, run `follow-ups` here: it is approval-gated with the user and creates nothing until they approve.

A step subagent that hits something needing a choice returns it to you: ask the user, then resume it. Never answer for them.

- Relay the final report to the user: PR URL, verification evidence (unit tests, coverage table, e2e results, lint, security pass), what was posted, tracker transition applied, and follow-up risks.
- If the current directory is a `/fullstack-dev-kit:launch-story` worktree, remind the user to remove it (`git worktree remove <path>`) once the PR merges.
