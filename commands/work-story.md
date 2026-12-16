---
description: Work a user story end to end — fetch the ticket, plan, implement, verify gates, and open the PR. Usage - /fullstack-dev-kit:work-story PROJ-1234 [--auto-approve] [--record-decisions | --no-record-decisions]
---

Work the user story given in the arguments: $ARGUMENTS

Delegate the workflow to the `coding-agent` subagent in two phases, passing the issue key and any extra instructions from the arguments.

Rules:

- If no issue reference is present in the arguments, ask for one — do not guess. Accept the reference shapes the configured tracker uses (e.g. `PROJ-1234` for Jira, `ENG-42` for Linear, `#123` for GitHub Issues / Azure DevOps).

The story is worked **in the current directory** — no worktree is created here. To run several stories in parallel, use `/fullstack-dev-kit:launch-story` first: it prepares a dedicated worktree and opens a new window, and this command runs inside it.

**Phase 1 — context and plan.** Instruct the coding-agent to fetch the ticket (and any linked designs), build its implementation plan, and RETURN the ticket summary and the full plan as its result — telling it explicitly NOT to ask for approval itself and NOT to write any code yet.

**Plan-approval gate — two separate steps, in this exact order:**

1. **FIRST, print the plan**: write a normal assistant message to the conversation containing the ticket summary and the coding-agent's FULL plan, verbatim. This message is a hard requirement — a selection dialog is NOT a substitute for it, and putting the plan only inside a dialog's option text does not count: the user must be able to read the complete plan in the chat before any question appears.
2. **THEN, and only after that message is visible**, ask the user to approve, adjust, or cancel (plain question or dialog — either is fine at this point).

Never collapse these two steps into one dialog. Only if the arguments contain `--auto-approve` (for automated/pipeline runs), skip the gate and proceed directly.

**Decisions.** When the plan carries the `knowledge-base` first-use question (a decision to record, recording on, no destination chosen), ask it in this same gate: the adapters found, Markdown in the repo, or "Don't record" — saying the answer applies to the whole team and is committed with the PR. With `--auto-approve` ask nothing — nothing is recorded until someone has chosen. Pass `--record-decisions` / `--no-record-decisions` from the arguments to the coding-agent; they switch recording for this run only.

**Phase 2 — execution.** On approval (or auto-approve), continue the SAME coding-agent (resume it with the approval, the decisions answer if one was asked, and any user adjustments) so it keeps its context, and let it run the remaining workflow: implement, verify gates, self-review, create the PR, and update the tracker ticket.

- **Self-review gate.** If the coding-agent returns blocking findings it discarded or "Learning candidates" instead of a PR, print them in a normal message, then ask the user to decide each one, with their own reason. For each row they want learned, draft the bullet from that reason per `fix-pr`, show its exact text and path, and pass only the approved text. Resume the SAME coding-agent with the answers. With `--auto-approve` it never stops here.
- Relay the coding-agent's final report to the user: PR URL, verification evidence (unit tests, coverage table, e2e results, lint, security pass), tracker transition applied, and follow-up risks.
- If the current directory is a `/fullstack-dev-kit:launch-story` worktree, remind the user to remove it (`git worktree remove <path>`) once the PR merges.
