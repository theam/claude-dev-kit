---
title: The Cost section shows the tier each step ran on, as the launcher recorded it, and never a model name
topic: models
status: accepted
date: 2026-12-15
stories: ["#195"]
supersedes: null
superseded_by: null
related: ["models/tier-resolution-fallback", "models/claude-code-spawn-override", "models/codex-spawn-override", "pull-requests/pr-body-built-by-script"]
---

## Context

#195 asks the PR's Cost section to show which tier each step used, and to say when tiers weren't applied. The section is script output (`session-cost.mjs`, inserted by `pr-body.mjs`). It goes into a PR body, which is public in a public repo, so it prints only model ids the kit's price table knows (#115).

## Decision

- The launcher passes the tier each step **actually ran on** as `--tiers <step>=<tier>,…`: `coding-agent` (with the `work-story` tier `/work-story` hands it) on Claude Code, and the `work-story` playbook on Codex. A step that launched without a model, or ran inline on Codex, is `session`. Steps run inline on Claude Code are not listed. The line says they ran on the story's own model.
- `session-cost.mjs` keeps only the kit's step ids and the words `fast`, `balanced`, `deep` and `session`. Anything else is dropped with a stderr warning that names a known step id, never the value. The line prints tiers only, never a model name.
- One line after the model rows: `- Tiers: <step> <tier> · …` in the kit's step order. If every listed step is `session`, it says `- Tiers: not applied; every step used the session's model.`
- A host without a tier adapter is `--agent other`. The playbook passes it on any host that is neither Claude Code nor Codex. No transcript is read, and the section says `- Tiers: not applied on this host; every step used the session's model.` The auto-detect default stays `claude-code`.
- No `--tiers` (a standalone `create-pr`, a later session) means no line, and the section is byte-identical to before.
- No token split per step: only the tier line, next to the per-model rows.

## Reason and alternatives

- The launcher is the only one that knows what ran, including fallbacks: a launch the host rejected, or a Codex spawn retried without a model. Rejected: having the script re-resolve every step from the config at PR time. That shows the configured tier, not what ran, and needs a per-host list of launched steps.
- Rejected: reading Claude Code's subagent metadata files. The format is undocumented and doesn't exist on Codex.
- A closed vocabulary keeps the model's input out of the PR text: the model only picks words the script already knows.
- Changing the auto-detect default to `other` would be safer on unknown hosts, but it risks a Claude Code run that lacks its environment variable. The explicit flag is enough.
- A token split per step would only be possible on Claude Code (one transcript per subagent) and is bigger than the story.

## Consequences

- When the launcher records a tier wrong, the line is wrong too. The run report and the verification evidence still list each launch's model, and those can be checked against it.
- On Cursor and Copilot the Cost section no longer looks for a Claude transcript when the playbook passes `--agent other`.

## History

- 2026-12-15 — #195: added.
