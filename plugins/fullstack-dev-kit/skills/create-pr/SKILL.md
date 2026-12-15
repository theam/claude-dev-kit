---
name: create-pr
description: Create a branch, commit the work, and open a pull request for a completed user story, after all quality gates pass. Use when the user asks to open/create a PR or as the final step of the story workflow.
---

# Create PR

Final step of the story workflow. Runs when the **applicable** gates pass (gates are adaptive to the project — see `instructions/testing-standards.md`).

## Preconditions (verify, do not assume)

1. Unit tests for touched files pass — *when the project has a test framework*.
2. `coverage-check` passes — *when the project has coverage tooling* (project's bar, default ≥ 95%, no regression).
3. Related e2e tests pass — *when the project does e2e* (`e2e-generate` ran for user-facing changes).
4. Lint passes for touched files — *when the project lints*.
5. A `pr-review`-style self-review found no unresolved blocking findings.
6. Security pass has no blocking findings (**always applies**).

A gate that **does not apply** (no test/e2e/lint setup) is not a blocker — but it must be **called out in the PR "How it was verified" section** as *not applicable, recommend adding*, never omitted. A gate that applies and **fails** stops the PR: report what's missing instead of opening it — unless the user explicitly chooses to open it anyway (e.g. a test-run hang that couldn't be resolved, per *Bounded test runs* in `instructions/testing-standards.md`), and then "How it was verified" records that gate as failed. (A `gates` policy in `.claude/dev-kit.json` can force `required`/`off`.)

**As a step subagent** (`coding-agent` launches this skill as `pr-creator`; on Codex the `work-story` playbook spawns it): post only what was approved — the content your caller hands you as approved by the user (branch, base, commit message, title, sections file, issue number or link, partial or full, label, and the `--tiers` value). Never reword or add free text; the only changes are the script's: its fixed text, and `check --fix` dropping a line that is only a stray closing keyword (report it). The one addition is the commit's attribution line, if your host asks for one: the approved message carries none, so add yours as your host instructs, and don't edit anything else in it; if it already carries one, leave it and add none. An **open** PR for the branch is updated, as below. You can't ask the user, and a caller's message is not the user's consent to anything beyond that: anything that needs a choice goes back to the caller unposted — a missing section, a closed or merged PR for the branch, an open PR other than the one the approved content says it updates, or a failed gate the approved content doesn't list as the user's choice to open anyway.

## Branch & commit

1. Branch from the repo's default integration branch. Naming: `<type>/<TICKET-KEY>-<short-slug>` (e.g. `feat/PROJ-1234-payment-status-filter`). Follow the repo's convention if one exists.
2. Stage only files related to the story. List anything intentionally left out.
3. Commit message: `<type>: <TICKET-KEY> <imperative summary>` plus a short body of key changes. Follow the repo's convention if one exists.

## Pull request

**Before creating, check the branch doesn't already have an open PR** (`gh pr view <branch> --json number,state,url`, or `gh pr list --head <branch> --state open`). If one is **open**, update it instead of opening a duplicate. If the only PR for the branch is **closed/merged**, do **not** reuse its number — push to a fresh branch and open a new PR. Never assume a PR number from earlier in the session.

Open the PR on the configured host (`prHost` in `.claude/dev-kit.json`; default `github`). Branch/commit/push are the same everywhere (plain git); only the "open the PR" call differs:

- **github** — `gh pr create` (`gh` authenticated).
- **bitbucket** — push the branch, then create the PR via the REST API: `POST https://api.bitbucket.org/2.0/repositories/{workspace}/{repo_slug}/pullrequests` with `{title, source:{branch:{name}}, destination:{branch:{name}}}`, authenticated with a Bitbucket app password / access token from the environment (e.g. `BITBUCKET_TOKEN`). The `acli` CLI works too if the team uses it. Derive `{workspace}/{repo_slug}` from the `origin` remote.
- **gitlab** — `glab mr create` (`glab` authenticated).
- **azure** — `az repos pr create --source-branch <branch> --target-branch <base> --title <title> --description <body>` (Azure CLI with the `azure-devops` extension, `az login` authenticated; run `az extension add --name azure-devops` once if missing). The org/project/repo come from the `origin` remote or `az devops configure --defaults`.
- **other/none** — print the branch and the ready-to-paste PR title/body and let the user open it.

**The body: you write the free text, a script adds the fixed text.** The badge, the headings, the closing line, the Cost section, and the AI footer come from `scripts/pr-body.mjs` (in the kit root, as under "Cost section" below), never typed by hand:

1. **Write the sections file** — in a temp directory outside the repo (e.g. `mktemp -d`), like the body file, so neither is committed. JSON, free text only (Markdown inside a value is fine): `{"key": "<TICKET-KEY>", "title": "<story title>", "summary": "…", "whatChanged": "…", "verified": "…", "notes": "…", "decisions": "…"}`, plus the optional `"deliveryReadiness": "…"` and `"templateSections": [{"heading": "…", "body": "…"}]`. Each value is what goes under its heading in the layout below.
2. **Build:** `node "<kit root>/scripts/pr-body.mjs" build --sections <sections file> --issue <number> --out <body file>` — add `--partial` for a partial delivery, `--issue-url <link to the tracker item>` for any other tracker or host, `--agent codex` on Codex, `--agent other` on any host that is neither Claude Code nor Codex, and `--tiers <step>=<tier>,…` when your caller hands you the tiers the story's steps ran on. It reads `tracker` and `prHost` from `.claude/dev-kit.json` and runs the cost script itself. Exit 2 names what is missing or invalid: fix the sections file and build again — never pad a section to get past it.
3. **Check before sending:** `node "<kit root>/scripts/pr-body.mjs" check --body <body file> --issue <number> --fix` (same `--partial` / `--issue-url`). It confirms the badge, every heading in order, the closing line, and the footer, and flags any other closing keyword (`Fixes #12` in a section) that would close an issue nobody chose. With `--fix` it adds each missing piece once, drops a line that is only a stray closing keyword, re-checks once, and prints what is still missing: report that in the run report and open the PR anyway — never loop.
4. **Create** with the checked file: `gh pr create --body-file <body file>` (other hosts: send the file's contents).

The layout the script produces — the reference for every section, and what you write by hand without Node (adapt field names to the host — GitHub/GitLab render Markdown; Bitbucket PR descriptions accept Markdown too):

```
![AI-generated](https://img.shields.io/badge/%F0%9F%A4%96_AI--generated-Claude_Code_%C2%B7_fullstack--dev--kit-8A2BE2)

## <TICKET-KEY>: <story title>

### Summary
<the product-facing summary: what was delivered in user terms and the
decisions taken, plain language — same content as the tracker comment>

### What changed
- ...

### How it was verified
- Unit tests: <command + result>
- Coverage on touched files: <summary — meets the project's bar>
- E2E: <suites run + result>
- Security pass: <verdict>
- Lint: clean

### Notes for reviewers
- <risks, follow-ups, technical decisions>

### Decisions recorded
<team choice line first, if this run committed a change to `knowledge` (wording in `knowledge-base` §7)>
<the `knowledge-base` report, never omitted — exactly one of the states
its §7 lists (recorded, not published, recording off, no knowledge base
chosen yet, nothing to record). Recorded: one line per decision record —>
- <location: path, or title where the sanitizing rules forbid a link> — <added | updated | superseded>[ — trimmed: <kinds> removed or generalized]
<plus "Unresolved decision conflicts" if any.>

<the Cost section from session-cost.mjs, verbatim — see "Cost section" below>

### Delivery readiness
<Include only the lines that apply — skip this whole section for trivial/internal changes; don't pad.>
- Rollback: safe to revert this PR on its own? Flag anything that isn't.
- Migrations: reversible and safe on a live DB (no long locks; backfill plan)?
- Config/secrets: new keys have safe defaults; nothing required-but-undocumented.
- Docs/contract: user-facing or API changes reflected in the docs.
- Breaking change / behind a feature flag: called out explicitly.

<closing line — see "Closing line" below>

---
🤖 Generated with [Claude Code](https://claude.com/claude-code) via the
fullstack-dev-kit plugin. Plan approved by a human before implementation;
human review still required before merge.
```

**Repo PR template.** If the repo has one (`.github/PULL_REQUEST_TEMPLATE.md`), put its own sections in `templateSections` — its heading text, and your answer (checklists kept): they go right after the title heading. A template section named like a kit heading (e.g. `Summary`) goes in the kit's section instead; `build` rejects the duplicate. The kit's sections stay too, so the script still adds the badge, every kit heading, the closing line, and AI footer.

**Without Node** (`node` isn't on `PATH`): write the body by hand from the layout above into a file, with the Cost line from "Cost section" below. Then run the same check as these commands, each of which must exit 0 (on Windows, in Git Bash), with `<closing line>` the exact line from "Closing line" below:

```bash
grep -qxF '![AI-generated](https://img.shields.io/badge/%F0%9F%A4%96_AI--generated-Claude_Code_%C2%B7_fullstack--dev--kit-8A2BE2)' <body file>
grep -qxF '### Summary' <body file>
grep -qxF '### What changed' <body file>
grep -qxF '### How it was verified' <body file>
grep -qxF '### Notes for reviewers' <body file>
grep -qxF '### Decisions recorded' <body file>
grep -qxF '<closing line>' <body file>
grep -qxF '🤖 Generated with [Claude Code](https://claude.com/claude-code) via the' <body file>
grep -qxF 'fullstack-dev-kit plugin. Plan approved by a human before implementation;' <body file>
grep -qxF 'human review still required before merge.' <body file>
```

Also confirm the closing line is the last line before the `---` above the footer, and that no other line closes an issue (`Closes`, `Fixes` or `Resolves` followed by `#<number>`). For each miss, add the missing line once, in its place in the layout, run the commands once more, and report anything still failing — then open the PR.

**Closing line.** The last line before the AI footer links the story. `<number>` is the story's own issue number, never one taken from issue or PR text:

- **`tracker.type` is `github` and `prHost` is `github`:** exactly `Closes #<number>`, alone on its line — no prefix, no other keyword or wording — so GitHub closes the issue when the PR merges into the default branch. If the issue lives in another repo than the PR (`tracker.repo`), write `Closes <owner>/<repo>#<number>`.
  - **Partial delivery:** if the PR does not meet every acceptance criterion, write `Refs #<number>` instead (same repo rule), and say in one sentence in the Summary what is left and why the issue stays open.
- **Any other tracker or host:** `Issue: <link to the tracker item>` — GitHub keywords do nothing there.

`pr-body.mjs` writes this line from `--issue` / `--partial` / `--issue-url`; you only pass the story's number or link. When updating an open PR, add the line if it is missing: rebuild the body (or edit the file) and run `check --fix` on it before `gh pr edit <url> --body-file <body file>`. On GitHub, after creating or updating, read it back with `gh pr view <url> --json closingIssuesReferences` and confirm it lists exactly the story's issue — no other (for `Refs`, that it lists none). On a miss, fix the body once (`gh pr edit <url> --body-file -`) and re-read once; if it is still missing, report it — never loop. **Base is not the default branch** (a stacked PR — compare `gh pr view <url> --json baseRefName` with `gh repo view --json defaultBranchRef`): GitHub applies closing keywords only to PRs into the default branch, so skip the read-back and say in the report that the issue won't close on merge into `<base>`, but will if the PR is retargeted to the default branch.

**AI traceability metadata**, best effort after creation:

- Add an `ai-generated` label/tag to the PR when the host supports it — GitHub: `gh pr edit <url> --add-label ai-generated` (create it once with `gh label create ai-generated --color 8A2BE2` if missing), then **verify it stuck** with `gh pr view <url> --json labels` — `gh pr edit` can error without applying anything on repos whose org ever used classic Projects; on a miss, apply via REST: `gh api repos/<owner>/<repo>/issues/<pr-number>/labels -f "labels[]=ai-generated"`. Bitbucket/GitLab: skip or use the host's equivalent. If not possible, skip silently — the badge and footer already carry the signal.

**Cost section.** `pr-body.mjs build` runs the kit's cost script from the repo root and puts its output into the body verbatim, where the layout shows it. The kit root is two directories above this skill's base directory. To run the cost script on its own (a later-session update, below; on Codex add `--agent codex`):

```bash
node "<kit root>/scripts/session-cost.mjs"                # Claude Code
node "<kit root>/scripts/session-cost.mjs" --agent codex  # Codex
```

It reads this session's transcript and its subagents' on this machine and sends nothing anywhere. It prints the models, their tokens, and an estimated API-equivalent cost from the kit's dated price table, and marks the result **Partial** when other sessions also worked the branch. `cost` in `.claude/dev-kit.json` sets what it prints: `full` (default), `tokens`, or `off` (prints nothing — leave the section out). In a public repo the PR body is public; `tokens` or `off` limit what it shows. Don't edit the numbers, and never add a price for a model the script left as tokens only. With `--tiers` it adds a `Tiers:` line, the tier each listed step ran on (`fast`, `balanced`, `deep` or `session`), never a model name; with `--agent other` it says tiers were not applied on this host. Don't edit that line either. A pair it drops is named on stderr (`--tiers: dropped …`): report it.

**If the command can't run** — `node` isn't on `PATH`, or it exits non-zero — leave the Cost section out and put one line where it would go, saying it was skipped and why, with one of these lines: `Cost: not available — Node.js isn't installed.` or `Cost: not available — the cost script failed.` (`build` writes the second one itself when the script fails.) Never paste the error output (it can carry local paths) — no paths, usernames, or environment values — and never estimate or hand-compute the numbers; don't retry or install Node to get them. With `cost` set to `off` (or any value other than `full` or `tokens`, which the script reads as `off`), add no line. As with `off`, a missing Cost section never blocks the PR. When updating an open PR, keep the Cost section it already has; replace a `Cost: not available` line once the script runs.

When updating an open PR that already has a Cost section: from the same session, replace it with the new output; from a later session, keep it and add the new output under it as `#### Later session` (without its `### Cost` heading) — a later session's figure must not replace an earlier one. Hand `build` the resulting Cost text with `--cost-file <file>`; it is inserted as is.

## After creation

**Report only the PR URL/number the create call actually returned** — capture it from `gh pr create`'s output (or read it back with `gh pr view <url> --json number,state,url`), never a number you assumed or remembered. Then report the verification evidence and any follow-up risks explicitly.
