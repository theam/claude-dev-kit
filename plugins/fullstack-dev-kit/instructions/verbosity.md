# Verbosity

How much the kit writes in the four texts a person reads during a story: the **plan**, the **PR description**, the **ticket comment**, and the **final report**. This file is the one place these rules live; skills and agents point here and don't restate them.

## The level

- `verbosity` in `.claude/dev-kit.json`: **`brief`** (the default, also when the key is absent) or **`full`** (the longer output the kit wrote before this setting existed).
- **An unknown value** uses `brief`, with a one-line warning in the plan and in the final report: "`verbosity` is not `brief` or `full`; using `brief`".
- **`--brief` / `--full`** on `work-story` override it for that story only; they never change the config. **Both given: stop and ask which level** before planning.
- The orchestrator settles the level once, at Context, names it on the plan's first line, and hands it to every later step that writes one of the four texts. A skill run on its own, with no level from a caller, reads the config.
- Setup never asks it and never writes it; write the key only when the team asks, preserving the rest of the file.

## Never cut, at either level

- failed, skipped, and not-applicable checks, each with its reason or result (never raw output carrying local paths, usernames, or environment values);
- security findings;
- risks;
- open questions;
- decisions the user must make: the plan approval, the `knowledge-base` first-use question and decision conflicts, the review-status question;
- anything done that wasn't in the plan, and any acceptance criterion not met;
- the PR's required parts: **How it was verified** (the test and gate results), the **closing line**, **Decisions recorded**, and the **AI badge and footer**. The Cost section follows `cost`, not this setting.

If a level would leave one of these out, write it anyway.

## `brief`

Say each thing once, in the fewest words that keep it checkable. Don't restate the ticket, narrate the steps you took, or repeat what another section already says.

- **Plan:** the same sections. Understanding in at most three sentences; affected areas as paths with a few words each; one line per implementation step and per test; related decisions one line each. Open questions stay whole.
- **PR description:** Summary in at most three lines; What changed, one line per area; How it was verified, one line per gate; Notes for reviewers holds only risks and deviations; Delivery readiness only the lines that apply.
- **Ticket comment:** one bullet per criterion delivered; one line per decision, with its reason; out of scope, one line each.
- **Final report:** the PR URL, one line per gate, the ticket result, and risks. No recap of the plan or the diff.

## `full`

Each text in its skill's own shape, with no length limit: the kit's output before this setting existed. The never-cut list still holds.
