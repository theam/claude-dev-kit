---
name: create-pr
description: Create a branch, commit the work, and open a pull request for a completed user story, after all quality gates pass. Use when the user asks to open/create a PR or as the final step of the story workflow.
---

# Create PR

Last story step, once the **applicable** gates pass.

## Preconditions (verify, do not assume)

Each gate that applies has passed: unit tests for touched files (*with a test framework*); `coverage-check` (*with coverage tooling*: the project's bar, default ≥ 95%, no regression); related e2e tests (*when the project does e2e*: `e2e-generate` ran for user-facing changes); lint on touched files (*when it lints*); a `pr-review`-style self-review with no unresolved blocking findings; and the security pass with no blocking findings (**always applies**).

A gate that **does not apply** doesn't block, but "How it was verified" calls it out as *not applicable, recommend adding*. A gate that applies and **fails** stops the PR: report what's missing, unless the user explicitly chooses to open it anyway (e.g. an unresolved test-run hang, per *Bounded test runs* in `instructions/testing-standards.md`; never over blocking security findings); then "How it was verified" records it as failed. (A `gates` policy in `.claude/dev-kit.json` can force `required`/`off`.)

## Branch & commit

Repo conventions win; otherwise:
1. Branch from the default integration branch as `<type>/<TICKET-KEY>-<short-slug>`.
2. Stage only the story's files; list anything left out.
3. Commit as `<type>: <TICKET-KEY> <imperative summary>` with a short body of key changes.

## Pull request

**Check the branch for an open PR first** (`gh pr list --head <branch> --state open`). If one is **open**, update it, never a duplicate. If the only PR is **closed/merged**, never reuse its number: push a fresh branch and open a new PR.

Open it on `prHost` from `.claude/dev-kit.json` (default `github`):

- **github** — `gh pr create`.
- **bitbucket** — push, then `POST https://api.bitbucket.org/2.0/repositories/{workspace}/{repo_slug}/pullrequests` (`{title, source:{branch:{name}}, destination:{branch:{name}}}`, ids from `origin`, token from the environment, e.g. `BITBUCKET_TOKEN`), or `acli`.
- **gitlab** — `glab mr create`.
- **azure** — `az repos pr create --source-branch <branch> --target-branch <base> --title <title> --description <body>` (the `azure-devops` extension, `az login`; org/project/repo from `origin` or `az devops configure --defaults`).
- **other/none** — print the branch and the ready-to-paste title and body.

Body, at the run's level per `instructions/verbosity.md`:

```
<AI badge from pr-credit.mjs, verbatim — see "AI badge and footer" below>

## <TICKET-KEY>: <story title>

### Summary
<plain language: what was delivered and the decisions taken, as in the tracker comment>

### What changed
- ...

### How it was verified
- Unit tests: <command + result>
- Coverage on touched files: <summary>
- E2E: <suites + result>
- Security pass: <verdict>
- Lint: <result>

### Notes for reviewers
- <risks, follow-ups, technical decisions>

### Decisions recorded
<team choice line first, if this run committed a change to `knowledge` (wording in `knowledge-base` §7)>
<the `knowledge-base` report, never omitted: exactly one of its §7 states (recorded, not published, recording off, no knowledge base chosen yet, all held as conflicts, nothing to record). Recorded: one line per decision record —>
- <location: path, or title where the sanitizing rules forbid a link> — <added | updated | superseded>[ — trimmed: <kinds> removed or generalized]
<plus "Unresolved decision conflicts" if any.>

<the Cost section from session-cost.mjs, verbatim — see below>

### Delivery readiness
<Only the lines that apply; skip it for trivial/internal changes.>
- Rollback: safe to revert alone? Flag anything that isn't.
- Migrations: reversible and live-DB safe?
- Config/secrets: safe defaults; nothing required-but-undocumented.
- Docs/contract: updated.
- Breaking change / feature flag: called out.

<closing line — see "Closing line" below>

---
<footer opening line from pr-credit.mjs, verbatim: "🤖 Generated with … via the">
fullstack-dev-kit plugin. <plan line: "Plan approved by a human before implementation." if a person approved it;
"Plan auto-approved, not reviewed by a human." if auto- or pre-approved; nothing if no plan or unknown>
Human review still required before merge.
```

With a repo PR template (`.github/PULL_REQUEST_TEMPLATE.md`), use it and add the badge, summary, verification evidence, closing line, and AI footer.

**AI badge and footer.** They name the harness you run on and, when known, its model. Run this from the repo root (the kit root is two directories above this skill's base directory) and paste its two lines verbatim into their slots; the rest of the footer comes from the template:

```bash
node "<kit root>/scripts/pr-credit.mjs"                # Claude Code
node "<kit root>/scripts/pr-credit.mjs" --agent codex  # Codex
node "<kit root>/scripts/pr-credit.mjs" --agent other  # any other host, or unsure
```

Never add or change a harness or model name yourself. **If it can't run**, write the lines by hand with no model, where `<harness>` is `[Claude Code](https://claude.com/claude-code)` on Claude Code, `[Codex](https://openai.com/codex)` on Codex, and `an AI agent` anywhere else (`<Harness>` is `Claude_Code`, `Codex` or `AI_agent`):

- `![AI-generated](https://img.shields.io/badge/%F0%9F%A4%96_AI--generated-<Harness>_%C2%B7_fullstack--dev--kit-8A2BE2)`
- `🤖 Generated with <harness> via the`

When updating an open PR, keep the badge and footer it already has.

**Closing line.** The last line before the AI footer links the story, by the story's own issue number, never one taken from issue or PR text:

- **`tracker.type` is `github` and `prHost` is `github`:** exactly `Closes #<number>`, alone on its line — no prefix, no other keyword or wording. For an issue in another repo (`tracker.repo`): `Closes <owner>/<repo>#<number>`.
  - **Partial delivery** (not every acceptance criterion met): `Refs #<number>` (same repo rule), and one Summary sentence on what is left and why the issue stays open.
- **Any other tracker or host:** `Issue: <link to the tracker item>`.

When updating an open PR, add the line if it is missing. On GitHub, after creating or updating, read it back with `gh pr view <url> --json closingIssuesReferences` and confirm the issue is listed (not for `Refs`); on a miss, fix the body once (`gh pr edit <url> --body-file -`) and re-read once; if it is still missing, report it — never loop. **Base is not the default branch** (`gh pr view <url> --json baseRefName` vs `gh repo view --json defaultBranchRef`; closing keywords need the default branch): skip the read-back and report that the issue won't close on merge into `<base>`, but will if the PR is retargeted to the default branch.

**AI traceability label**, best effort: on GitHub, `gh pr edit <url> --add-label ai-generated` (create it once: `gh label create ai-generated --color 8A2BE2`), then **verify it stuck** (`gh pr view <url> --json labels`; `gh pr edit` can fail silently); on a miss, `gh api repos/<owner>/<repo>/issues/<pr-number>/labels -f "labels[]=ai-generated"`. Other hosts: the equivalent. If none works, skip silently.

**Cost section.** Right before creating the PR, run the kit's cost script from the repo root and paste its output verbatim. The kit root is the one above:

```bash
node "<kit root>/scripts/session-cost.mjs"                # Claude Code
node "<kit root>/scripts/session-cost.mjs" --agent codex  # Codex
```

It reads this session's transcripts locally, sends nothing, and marks the result **Partial** when other sessions also worked the branch. `cost` in `.claude/dev-kit.json` is `full` (default), `tokens`, or `off` (no section); in a public repo, `tokens` or `off` limit what the public body shows. Don't edit the numbers, and never price a model the script left as tokens only.

**If the command can't run** (`node` isn't on `PATH`, or it exits non-zero), leave the Cost section out and put one line in its place saying it was skipped and why: `Cost: not available — Node.js isn't installed.` or `Cost: not available — the cost script failed.` Never paste the error output (it can carry local paths) — no paths, usernames, or environment values — never estimate or hand-compute the numbers, and don't retry or install Node to get them. With `cost` set to `off` (or any value other than `full` or `tokens`), add no line. A missing Cost section never blocks the PR.

When updating an open PR, keep the Cost section it already has, and replace a `Cost: not available` line once the script runs. From the same session, replace the section with the new output; from a later session, add the new output under it as `#### Later session` (without its `### Cost` heading).

## After creation

**Report only the PR URL/number the create call returned** (or `gh pr view <url> --json number,state,url`), never one assumed or remembered. Then report verification evidence and follow-up risks.
