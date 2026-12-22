# Verbosity

How much the kit writes in the four texts a person reads during a story: the **plan**, the **PR description**, the **ticket comment**, and the **final report**. This file is the one place these rules live; skills and agents point here and don't restate them.

## The level

- `verbosity` in `.claude/dev-kit.json`: **`brief`** (the default, also when the key is absent) or **`full`** (the longer output: each text in its skill's own shape).
- **An unknown value** uses `brief`, with a one-line warning that names it: "`verbosity` is `<value>`, not `brief` or `full`; using `brief`". In a story it goes in the plan and in the final report.
- **`--brief` / `--full`** on `work-story` override it for that story only; they never change the config. **Both given: stop and ask which level** before planning. As a subagent, return that question to your caller instead of asking. With `--auto-approve`, ask nothing and guess nothing: stop and report that both flags were given.
- The orchestrator settles the level once, at Context, names it on the plan's first line, and hands it to every later step that writes one of the four texts. A skill run on its own, with no level from a caller, reads the config and states the level it used in one line of its reply to the user ("Verbosity: brief"); with an unknown value, that line is the warning above. That line goes only in the reply, never in the PR body or the ticket comment.
- Setup never asks it and never writes it; write the key only when the team asks, preserving the rest of the file.

## Never cut, at either level

- failed, skipped, and not-applicable checks, each with its reason or result. A failed check gives its name, the failing test or check names, and the error message, with repo-relative paths; never raw output carrying local paths, usernames, or environment values;
- security findings;
- the self-review (`pr-review`) verdict and the security-pass result, each on its own line in **How it was verified** and among the final report's gate lines;
- risks;
- open questions;
- decisions the user must make: the plan approval, the `knowledge-base` first-use question and decision conflicts, the review-status question, the choice to open the PR anyway when a gate fails (never offered for a security pass with blocking findings), and the `follow-ups` offer;
- anything done that wasn't in the plan, and any acceptance criterion not met;
- the decisions. With recording on: the decisions recorded, one line each, with any unresolved decision conflicts: in the PR and in the final report, so they survive a run that opens no PR. With recording off, or no knowledge base chosen yet: the PR's **Decisions recorded** section lists the decisions taken, one line each, and the final report says in one line why nothing was recorded and points to it (with no PR, the final report lists them);
- a video clip pending attachment: its hand-off steps (`video-evidence`), in the final report;
- the PR's required parts: **How it was verified** (the test and gate results, the self-review and security pass included) with its `Video:` line, the **closing line**, **Decisions recorded**, and the **AI badge and footer**. The Cost section follows `cost`, not this setting.

If a level would leave one of these out, write it anyway, in the text that carries it. The ticket comment keeps its product-facing scope (`issue-update`): checks, gate results and security detail stay in the PR.

## `brief`

`brief` changes how much is written, never what is decided: weigh the same tests, risks and options as at `full`, then write them shorter. Say each thing once, in the fewest words that keep it checkable. Don't restate the ticket, narrate the steps you took, or repeat what another section already says. A **line** is one bullet or one sentence.

- **Plan:** the same sections. Understanding in at most three sentences; affected areas as paths with a few words each; one line per implementation step and per test, and the tests say whether new code gets its own tests, with a reason when it doesn't; related decisions one line each. Open questions stay whole; risks, if any, follow them under **Risks**, one line each.
- **PR description:** Summary in at most three lines, saying what was delivered without repeating the decisions (they are in **Decisions recorded**); What changed, one line per area; How it was verified, one line per gate, the self-review and the security pass included; Notes for reviewers holds only risks, deviations ("Not in the plan: none." when nothing deviated), and out-of-scope notes or follow-ups, one line each; Delivery readiness only the lines that apply.
- **Ticket comment:** one bullet per user-facing criterion delivered (technical-only criteria, such as a changelog entry or a rebuilt bundle, are covered by the PR link, not listed); one line per decision, with its reason; out of scope, one line each.
- **Final report:** the PR URL (or why none was opened), one line per gate (the self-review and the security pass included), the ticket result, risks, the decisions recorded and any unresolved decision conflicts (recording off or no knowledge base chosen: one line saying so and pointing to the PR's decisions), any decision the user must make, and "Not in the plan: none." when nothing deviated. No recap of the plan or the diff.

## `full`

Each text in its skill's own shape, with no length limit. The never-cut list still holds.
