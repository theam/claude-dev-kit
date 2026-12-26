# Changelog

All notable changes to tam-dev-kit are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/); the project follows SemVer.

The `version` in `.claude-plugin/plugin.json` is what reaches installed clients.
The release job sets it: a release is live for users once its `chore(release)`
PR merges and the tag is published. Pull requests add entries under
`[Unreleased]` and never edit the version.

## [Unreleased]

### Changed
- **The repo and its marketplace are now called `tam-dev-kit` (#112).** The kit runs on several agents, not only Claude Code. The plugin is still `fullstack-dev-kit`, so its commands don't change.
  - **Claude Code:** existing installs keep working and updating. Each session shows how to switch, or how to remove the old copy if both are installed. The reminder is computed locally and sends nothing.
  - **Codex:** existing installs keep working, but Codex can't update them until you switch.
  - **Repos whose `.claude/settings.json` names `claude-dev-kit`:** a new machine doesn't load the kit until that file is updated once.
  - The setup wizard uses the new name and doesn't install a second copy next to an old one in Claude Code.
  - How to switch: [Moving from claude-dev-kit](README.md#moving-from-claude-dev-kit).
- **Long skills stay short through review, not a word cap (#241).** The test that kept `knowledge-base` and `create-pr` under 75% of their old size is removed: the cap was raised whenever a rule was added, so it didn't hold anything back. A PR that makes a skill noticeably longer now says why, and review weighs it. The test that pins the rules most likely to be lost in a shorter wording stays.

### Fixed
- **Decision titles that mention an issue number keep their full text (#241).** In a decision record's front matter, an unquoted ` #123` started a YAML comment, so anything reading the title, such as an index or a connector, got it cut short. `knowledge-base` now writes `title`, each `stories` item and any other free-text front-matter value in double quotes, escaping `"` and `\`, and the kit's two cut titles are quoted. The front-matter test now holds the kit's decision entries to that rule. For descriptions it also catches a value that starts with `#` or a YAML indicator such as a backtick or `[`, a ` #` on a later line, a value that starts on the next line, an unquoted `: `, text after a closing quote, an invalid escape and text on a block scalar header, and it lists every offending file at once.
- **Re-running the setup wizard preserves tracker settings (#222).** Selecting the same tracker keeps its existing settings. Switching trackers starts a fresh block, and selecting None for the tracker or PR host removes that setting instead of choosing a default.
- **`fix-pr` starts the late-feedback watcher from the plugin's own path (#248).** Its command read `$CLAUDE_PLUGIN_ROOT` in Bash, where Claude Code doesn't set it, so the path was wrong and late comments could go unchecked. It now uses `${CLAUDE_PLUGIN_ROOT}`, which Claude Code replaces with the real path when it loads the skill.
- **The late-feedback watcher no longer takes a failed GitHub call for a bot all-clear (#249).** `gh api` prints error bodies on stdout, and the watcher counted any output as an approval, so `fix-pr` could close out on an error such as a rate limit. It now needs both the reactions and the reviews calls to succeed; if one fails, it says so and keeps watching.
- **The PR footer no longer says a human approved the plan when nobody did (#255).** It was fixed text, so PRs from `--auto-approve` runs, and from `create-pr` with no plan, said it too. The footer now says that a human approved the plan, that it was auto-approved, or nothing about a plan. It still asks for human review before merge every time.

## [0.24.0] - 2026-12-22

### Added
- **Choose how much the kit writes: `brief` or `full` (#227).** Set `verbosity` in `.claude/dev-kit.json`, or pass `--brief` / `--full` to `work-story` for one story. It applies to the plan, the PR description, the ticket comment and the final report, on Claude Code and Codex. `full` writes each text in its skill's own shape, with no length limit. Neither level leaves out failed or skipped checks, security findings, risks, open questions, decisions you must make, the self-review and security-pass results, the decisions recorded (also in the final report, so they survive a run that opens no PR; with recording off or no knowledge base chosen yet, the PR lists the decisions taken and the final report points to it), or anything done that wasn't in the plan; each goes in the text that carries it, so the ticket comment stays product-facing. The PR always keeps its test results, closing line, Decisions recorded and AI footer. `brief` changes how much is written, not what is decided: a brief plan weighs the same tests, risks and options and says whether new code gets its own tests. An unknown value uses `brief`, with a warning that names it. When `create-pr` or `issue-update` runs on its own, its reply to you states the level it used in one line (or that warning), never in the PR or the ticket. If you pass both flags, the run asks which one to use (with `--auto-approve` it stops instead). A brief PR keeps its out-of-scope notes, which `follow-ups` reads, and its Summary leaves the decisions to Decisions recorded. The rules live in one file, `instructions/verbosity.md`, and a test checks that skills and agents point to it without restating it.
- **Plans and reviews can use a code graph the repo already has (#219).** Set `"codeGraph": "graphify"` in `.claude/dev-kit.json`, and the plan step of a story and `pr-review` look up callers, dependents and tests in the repo's Graphify graph through the new `code-graph` skill. Every hit is checked in the code before it shapes a plan or a finding, an empty answer never clears anything, and the plan or review says how old the graph is. It is off by default: a pilot found no saving and no better plans, and the decision record has the figures. The kit never installs Graphify and never builds or updates a graph. Lookups read only this working tree's graph (`--graph graphify-out/graph.json`, never `GRAPHIFY_OUT` or a symlinked graph) and don't let Graphify refresh its own files. Whether or not the switch is on, `pr-review` reads a PR's code changes without the large graph files, lists the folder's files with one `git diff --name-status` call and never puts a name from the PR into a command, treats only the files Graphify writes as generated and only when the base branch already tracks them or says so, always reads the diff of `GRAPH_REPORT.md`, and searches a changed `graph.json` for prose in its labels.

### Changed
- **`brief` is the new default (#227).** With no `verbosity` key, plans, PR descriptions, ticket comments and final reports get shorter. Set `"verbosity": "full"` for the longer form.
- **A failed gate is reported by name and error message (#227),** at both levels: the failing test or check names and the error, with repo-relative paths, instead of its raw output, which can carry local paths, usernames or environment values.
- **`work-story` asks whether to open the PR anyway when a gate fails (#227),** at both levels. With `--auto-approve` it opens none and reports the failed gate. A security pass with blocking findings is never offered this: it means no PR.
- **`knowledge-base` and `create-pr` are shorter (#227).** They were rewritten to at least 25% fewer words, with no rule removed: `knowledge-base` went from 4,011 to 3,003 words and `create-pr` from 1,619 to 1,209. A test keeps both under 75% of their old size (3,008 and 1,214 words) and pins the rules most likely to be lost in a shorter wording.
- **No knowledge base chosen yet now lists the decisions taken (#227),** in the PR's Decisions recorded section, as recording off does, so an `--auto-approve` run in a repo with no `knowledge` key doesn't lose them.

### Fixed
- **`coding-agent`, `issue-fetch` and Codex's `work-story` load their full description.** The `#123` example started a YAML comment, so Claude Code and Codex saw each description cut off at "ENG-42," and missed when to use it (for `coding-agent`, everything it does). The descriptions are now quoted, and a test fails on any unquoted description that holds ` #`.
- **`fix-pr` no longer triages settled comments again, and says when it couldn't watch for late feedback (#236).** The list of known comments it gives the feedback watcher held only the ones it was working on, so comments in threads resolved before the run came back as new after the push. It now lists every comment and review on the PR before it starts. And when `gh` is missing or signed out, it stops retrying and reports "feedback window: not checked" with the reason.

## [0.23.0] - 2026-12-18

### Added
- **`knowledge-base` follow-ups from the first end-to-end runs (#141).** A connector destination now stores an `audience` (a scope, never named people) chosen with the person at first use: it is passed on create, or the location's sharing is confirmed when documents inherit it, never left to the server's default, and it is checked on read-back, narrowing or flagging a document that came out wider. For inherited sharing only `inherit` is saved, so each run sanitizes from the sharing the server reports or the person confirms in that run, and as public otherwise. Repo visibility is checked through the configured `prHost` (GitHub, GitLab, Bitbucket, Azure DevOps); bare issue numbers are always kept, and only references that identify something are trimmed, so entries keep their story links and the trimmed note appears only when something was removed. A decision that depends on an unresolved conflict is held back with it. The generic MCP adapter has a fixed index document (`decisions-index`), adopts an index an earlier version generated under another name instead of creating a second one, and names documents `<topic>--<slug>` when the server forbids `/`. The PR's "Decisions recorded" section has an "all held" state for when every decision waits on a conflict.

### Changed
- **Agents preload only the skills they run every time (#214).** Claude Code puts every skill in an agent's `skills:` list into its starting context. Each list now holds only what the agent runs on every invocation; the rest load once, at their step. `coding-agent` reads `.claude/dev-kit.json` before loading anything else, loads `knowledge-base` only when decision recording is on, and loads `create-pr` and `issue-update` only after the gates and self-review. `fix-pr` loads `knowledge-base` itself when recording is on. The steps and gates don't change. A test pins the lists and the load instructions.

### Fixed
- **`fix-pr` watches for late feedback again after a push (#233).** Its step 9 passed the ledger's ids to `watch-pr-feedback.sh` as `BASELINE`, but the script reads `BASELINE` as the path of a file with one `kind<TAB>id` line per item, so it stopped at once with exit 1, which the step didn't list: the post-push window never ran and nobody saw it. Step 9 now writes the ledger's GitHub items to a temporary file and passes its path, and says why to always pass it. It also lists exit 1 (the watcher couldn't run): fix the call and re-run it, never read it as a quiet window. A test fails if step 9's `BASELINE` usage, its kinds, or its exit codes drift from the script's header.
- **`--no-record-decisions` now reaches the fixes made during a story's self-review (#214).** `pr-fixer` wasn't told about the flag and read only the config, so it could record decisions in a run where recording was switched off. `coding-agent` now decides the recording state once per story and tells `pr-fixer`; `fix-pr` reads the config only when its caller gives no state.
- **Agents get the kit's skills even when the repo has its own with the same name (#214).** A bare name, such as `pr-review` or `create-pr`, loaded the repo's skill instead of the kit's. Agents now use the full `fullstack-dev-kit:<skill>` name, both in their `skills:` list and when they load a skill at its step.

## [0.22.0] - 2026-12-16

### Added
- **The linked PR can be the review signal (#128).** Set `tracker.reviewState: false` in `.claude/dev-kit.json` when your team doesn't move tickets to a review status. `issue-update` then skips the transition on every tracker and reports "transition: none — linked PR is the review signal"; it still posts the comment and ensures an owner, and still moves a ticket when you name the status yourself. When no review status matches, its one-time question now offers "the linked PR is enough" and saves `false`, so it stops asking on every story. Repos with a saved or matching review status behave as before.

### Fixed
- **`.claude/dev-kit.json` is found from a subfolder (#152).** When `git` didn't answer (for example, it timed out inside a sandbox) and `session-cost` ran from a subfolder, it missed the repo's `cost` setting and printed the default dollar estimate. It now walks up to the closest config, stopping at the repo boundary (`.git`), the filesystem root, or before the home folder. Opt-in telemetry had the same gap whenever a session's folder was a subfolder: it now reports the repo's `tracker_type` and self-declared `org`, as TELEMETRY.md describes. Consent and the fields sent don't change.

## [0.21.0] - 2026-12-16

### Added
- **`replay-story` — replay a merged PR's story with the kit and compare (#116).** `/fullstack-dev-kit:replay-story <merged PR>` creates a detached worktree at the commit the PR started from, runs `work-story` on the same ticket with the plan gate, stops after self-review, and prints a side-by-side comparison with the original: diff size and shape, tests, gates, review findings, and which original review comments the gates caught. The replay stays blind to the original until it finishes: it records no decisions (it runs as `--no-record-decisions`), and it reads only the ticket comments made before the original PR opened. It never pushes, opens a PR, or touches the ticket; the summary is saved as Markdown only on request. `coding-agent` and the portable `work-story` honor the replay run, and a test pins that contract. The README gains "Compare it on your own repo".

## [0.20.1] - 2026-12-14

### Fixed
- **The kit's hooks no longer fail on machines without Node (#173).** The telemetry hooks (`SessionStart`, `Stop`, `SessionEnd`) ran `node` for every user, even with telemetry off, so without Node on `PATH` every turn ended with "Stop hook failed". Each hook now checks for `node` first and exits quietly when it is missing. The check is POSIX shell, so it runs in `sh` on macOS and Linux and in Git Bash on Windows; a test pins it on every hook, and a Windows CI job runs that test under Git Bash. The README now lists Node.js as a prerequisite, with what needs it, and adds the error to the troubleshooting table.
- **Commands are shown with their namespace (#174).** Claude Code registers a plugin command only as `/fullstack-dev-kit:<command>`, so typing the command name alone does not run it. Every `Usage -` line in the `/` menu, the README examples and tables, and the hand-off text of `plan-definition`, `plan-backlog`, and `backlog-planner` now show `/fullstack-dev-kit:<command>`, and the README says why. A skill still answers to its bare name while no other command uses it; for `plan-definition`, `plan-backlog`, `delegate-backlog`, and `guided-review`, which are both a command and a skill, the bare name runs the skill and skips the command, and the README now says so. A test fails if a usage line or the README, CONTRIBUTING, or a command file shows a command without the prefix.
- **A hung test run fails the gate instead of stalling the story (#178).** A story whose test run hung (for example a new test that loops forever) used to wait on it indefinitely. `instructions/testing-standards.md` now has a *Bounded test runs* rule: tests run non-interactively (no watch mode, `CI=true` where the runner reads it) and under a time limit — `gates.tests.timeout` (minutes) in `.claude/dev-kit.json`, else a test-run limit the repo declares, else about three times the suite's usual duration (never under 5 minutes), and 10 minutes when that is unknown. A timeout stops the run it started (by id, never by process name) and fails the gate; the agent re-runs the new or changed tests, then the tests covering the touched files, one at a time to find the hanging one, fixes it, and adds a test that would have caught it. A hang it can't resolve is escalated with the evidence instead of waited on; `create-pr` opens the PR only if the user chooses to, with that gate recorded as failed. `coverage-check`, `coverage-guardian`, `e2e-generate`, `e2e-author`, `fix-pr`, and the story orchestrator point to the rule instead of repeating it.
- **Story PRs close their GitHub issue on merge (#186).** With GitHub Issues as tracker and GitHub as PR host, `create-pr` puts exactly `Closes #<number>` on the last line before the footer of every story PR (`Closes <owner>/<repo>#<number>` for an issue in another repo) and reads it back through `closingIssuesReferences`; it used to end with `Issue: <link>`, which links the issue but leaves it open. A PR that delivers only part of the story uses `Refs #<number>` and says why in one sentence. Other trackers and hosts keep `Issue: <link>`. The read-back is skipped (and reported) for a PR whose base isn't the default branch, and retries once at most. `pr-review` blocks when the story's issue would stay open after merge — not in `closingIssuesReferences` and no `Refs` with a reason; another keyword such as `Fixes #N` is at most a nit, so PRs the kit didn't write aren't rewritten over wording. A test pins the rules.
- **`create-pr` opens the PR when the Cost section can't be computed (#177).** If `node` isn't on `PATH`, or `scripts/session-cost.mjs` exits non-zero, the PR leaves the Cost section out and says so in one line (for example "Cost: not available — Node.js isn't installed"). The agent no longer retries or estimates the figures, and the line never carries the error output. With `cost: off` nothing is added. With Node, nothing changes.
- **The `delegate-backlog` command says never to fabricate a trigger (#107).** The skill and the agent already did; the command now does too, so a host that loads only the command keeps the rule. The phrase test (now `scripts/trio-phrases.test.mjs`) covers the delegate-backlog trio: it fails if the skill, the command, or the agent drops a shared guardrail phrase (approved backlog, approval gate, `pr-review` / `fix-pr`, in-session gates, never scaffold a workflow, never report an unreturned PR number, never fabricate a trigger). The provider-contract phrases stay pinned in `delegation-provider.test.mjs`.

## [0.20.0] - 2026-12-08

### Added
- **Releases are cut from a release PR on `main` (#87).** Feature PRs no longer set the version. A release workflow derives it from the conventional-commit titles since the latest tag: `feat:` bumps the minor, anything else the patch, and before 1.0 a breaking change (`feat!:` or a `BREAKING CHANGE` footer) also bumps the minor and is flagged in the release PR. It keeps one `chore(release): X.Y.Z` PR open from `chore/release-next`, with the version, the `[Unreleased]` notes moved under the new heading, and the rebuilt manifests in one commit. Merging it tags `vX.Y.Z` and publishes the GitHub Release, after checking the version is newer than every tag and before confirming the tag carries it in every manifest. `node scripts/release.mjs prepare --dry-run` previews the next release without writing anything. The release PR is opened by a GitHub App, so the required checks run on it; without the App the job still pushes `chore/release-next` and a maintainer opens the PR by hand. Setup is in CONTRIBUTING.
- **Story PRs show what they cost (#115).** `create-pr` adds a Cost section: the models used, their input/output/cache tokens (subagents included) and an estimated API-equivalent cost from one dated price table (`scripts/lib/model-prices.json`). It is computed locally by `scripts/session-cost.mjs` from the session transcript (Claude Code or Codex), never sent anywhere, and works with telemetry off. A model missing from the table (including one released after the table's date) shows tokens only under "other models", never under its own name, and the section says when other sessions also worked the branch. `cost` in `.claude/dev-kit.json` sets `full` (default), `tokens` or `off`.
- **`knowledge-base` records a story's decisions (#120).** Answered plan questions, trade-offs, review outcomes, and root causes go into one living base: one entry per decision, grouped by topic, with status and the stories it came from, and an index rebuilt from the entries. A decision that changes an earlier one supersedes it, with links both ways, and an unresolved conflict becomes an open question at the plan gate. Recording is on by default and can be switched off (`knowledge.enabled: false`, or `--no-record-decisions` for one run). Destinations are detected by capability, not by product name: Markdown in the repo, Confluence, or any connected MCP server whose tools can search and write documents (`type: "mcp"`, tools mapped at runtime, never a guessed write). The choice is asked at the first story's plan gate, never in `dev-kit-setup`. Every entry is sanitized first, using the rules in `instructions/knowledge-sanitizing.md`, and the security review checks them. The PR lists what was recorded and where.
- **`delegate-backlog` takes its provider from the kit config (#95).** `delegation.provider` is `github-copilot` (the current assignment path) or `self-hosted-action` (a workflow the consuming repo already owns). The kit's contract is verify, enrich, trigger, and read-back: issue text is untrusted, a self-hosted trigger is `workflow_dispatch` from a maintainer and receives the issue number, and a missing provider stops instead of falling through to the other one. The kit ships no workflow, runner, or prompts. A self-hosted run is named `delegate #<issue>` and matches only when `displayTitle` is that name and `createdAt` is after this dispatch. The PR number comes only from the issue's linked PRs. The workflow contract names `contents: write`, `pull-requests: write`, and `issues: read`, and keeps the agent secret in an environment with required reviewers. Codex and Claude are examples of the self-hosted shape, not separate providers.
- **`guided-review` — prepare a human to review a PR (#113, #143).** A skill and a `/guided-review <PR>` command that prepare the reviewer instead of deciding for them: the 3 to 5 places to read first and why, what is safe to skim, how the change works, how to check it yourself, where each acceptance criterion lives, and questions for the author. Grounded in the diff, the PR body, the linked ticket, and existing review threads, with `file:line` citations; works on every supported PR host. It wraps `pr-review`: it reuses a result this session produced for the same head SHA or runs a review-only pass (the `pr-reviewer` subagent where the host has subagents, inline elsewhere; it never runs the PR's code), pins each finding to the reading-order stop that contains it, lists the rest under "Other findings" so none are dropped, and ends with the agent's verdict, labelled as its opinion. Where `pr-review` can't run (a PR host it doesn't support yet), the guide still runs and says no findings are available. It stays interactive for follow-ups and never approves, posts, or submits a review verdict on the reviewer's behalf.

### Fixed
- Telemetry no longer over-counts tokens. Claude Code repeats a message's `usage` on every content-block line, and each line was summed; each API message now counts once. Codex reasoning tokens, already part of `output_tokens`, were added a second time. `tokens_*` drop to their true values from this release on. Telemetry and the PR Cost section share one parser (`scripts/lib/session-usage.mjs`).
- The telemetry relay accepts `install_id` only when it is a UUID. An email, a path, or any other string is rejected and is not forwarded.

### Changed
- Pinned GitHub Actions are updated weekly. The setup-php pin comment names release 2.40.0, the commit it resolves to.
- Dependabot groups all GitHub Actions updates into one weekly PR, so the bumps no longer conflict with each other.
- **Plan commands and agents no longer restate the skill playbook.** The command keeps argument handling and the don't-delegate rule, the agent keeps the subagent contract, and the doctrine stays in the skill. A CI check pins the shared guardrail phrases across each plan trio, including the rule that the kit ships no workflow runner and must not scaffold a trigger.

## [0.19.18] - 2026-09-28
### Added
- **`delegate-backlog` — async fan-out to GitHub Copilot coding agent (#84, v1, experimental).** The async, throughput-first alternative to running `work-story` per story: hand an **approved** backlog to a real async agent so several stories are built in parallel (one branch/PR per issue), then **re-apply the kit's quality via `pr-review`/`fix-pr`** on each PR that comes back. Honest about the trade-off — the kit's **in-session gates don't run** on the delegated path (they're re-applied on review), it **verifies Copilot coding agent is actually enabled** before delegating (never fabricates a trigger — same doctrine as #82/#83), reads back the assignment and captures the real PR (never invents a number — #85), tracks issue→branch→PR in a run manifest, and **never auto-merges**. Ships as the portable `delegate-backlog` skill plus a Claude `/delegate-backlog` command and `backlog-delegator` agent. v1 is GitHub + Copilot only (other async targets later). From @hmamonk17's demand and the RFC in #84. Kit → **0.19.18**.
- **Jira REST fallback auto-activates when the MCP is blocked, and is documented up front.** Building on the REST fallback below: `issue-fetch` now checks the Atlassian MCP is actually usable first, and when it's **unavailable or blocked by policy** (e.g. an enterprise that disables third-party MCPs) and the `JIRA_*` env vars are present, it **uses REST automatically** and offers to **persist `authMode: "rest"`** so later runs skip the blocked MCP instead of retrying it. `dev-kit-setup` sets `authMode: "rest"` when it detects the MCP is blocked. The README's *Connect your tracker* section now documents the no-MCP path (the `.env` vars, where the token comes from) instead of leaving it in a footnote. Kit → **0.19.17**.
- **Jira REST + token fallback (no MCP required).** Clients without the Atlassian MCP can now use Jira by setting `"authMode": "rest"` in the tracker config: `issue-fetch` and `issue-update` call the Jira REST API directly with credentials from the **environment** — `JIRA_EMAIL` + `JIRA_API_TOKEN` (Cloud, Basic auth) or `JIRA_PAT` (Server/DC, Bearer), plus `JIRA_BASE_URL` — kept in a git-ignored `.env`, never in `.claude/dev-kit.json` (which stays secret-free). Default stays `"mcp"`, and the kit falls back to REST automatically if the MCP is unavailable but the `JIRA_*` vars are present. `dev-kit-setup` offers the mode and resolves field IDs via the REST field API when there's no MCP. Removes the "MCP-only" adoption barrier for Jira and matches the token pattern already used by the Bitbucket/GitLab PR hosts. Kit → **0.19.16**.

### Fixed
- **Never act on (or claim to post to) a closed/stale PR.** A user saw the agent send changes and report posting them to a PR that was already closed — it had carried a PR number over from earlier in the session and acted on it without checking. Added a PR-state guard: `fix-pr`/`pr-fixer` now **resolve the PR from the current branch and require `state == OPEN`** before gathering findings, pushing, commenting, or resolving threads — on a `CLOSED`/`MERGED` PR they stop and offer the real options (reopen / open a fresh PR / point at the right one) instead of a false "posted" report. `create-pr` now checks for an existing open PR on the branch (updates it rather than duplicating), refuses to reuse a closed PR's number, and reports **only the URL the create call actually returned**. `coding-agent` and the portable `work-story` ship step reinforced. Rule throughout: never trust a PR number from memory — re-resolve from the branch. Kit → **0.19.14**.
- **No fabricated automation to "start" a story.** A user with a freshly-created GitHub backlog asked the kit to build it; instead of routing to `work-story`, the agent **invented** an async mechanism — `/builder` issue comments, self-assignment, and a non-existent `codex-builder.yml` GitHub Actions workflow it then said was "missing". None of that is part of the kit. Added a **"how work is triggered"** guardrail to `coding-agent`, the portable `work-story` playbook, and the `plan-backlog` / `backlog-planner` handoffs: the kit works stories **interactively** via `work-story` (one session per story; `launch-story` to parallelize), has **no CI/comment/label/assignment trigger** and ships no workflow runner, and must **never invent or scaffold one**. If the repo genuinely has its own async coding agent (a real `.github/workflows` file, or GitHub Copilot's coding agent), the kit may point to *its actual trigger* — but only after verifying it exists, never a fabricated one. A real opt-in async delegation is tracked separately. Kit → **0.19.13**.

### Added
- **`plan-definition` — a guided discovery/definition phase upstream of `plan-backlog` (#73).** When an idea is still a rough spark (even a one-liner), this new step *defines the problem* before any backlog exists: a guided, Socratic pass that frames the problem (users, outcome, why-now, constraints, success metrics, risks, non-goals) with proposed answers to confirm/adjust, explores **2–4 solution directions** with trade-offs, and produces an approved **product definition** — a definition doc, **not tickets**. On hosts with artifacts it renders as a navigable artifact (reusing #74's doctrine); Markdown elsewhere. The definition then feeds `plan-backlog`, whose framing step is **lighter** when a definition is handed in — but only when the definition is genuinely **grounded**, not merely well-formed. Ships as the portable `plan-definition` skill plus a Claude `/plan-definition` command and `plan-definer` agent — same trio shape as `plan-backlog`. **Grounding & provenance model:** because a one-liner is a valid input, most content is generated — so the skill separates *generating options the PO chooses* (the job) from *asserting unverifiable facts as established* (fabrication), marks every claim's provenance (`[PO]`/`[spark]`/`[proposed]`/`[unverified]`), makes `risks/unknowns` a must-have, allows any must-have to be "not established" rather than invented, and adds a "what does this rest on that nobody verified?" question to the approval gate. Facilitate-never-decide, approval-gated. Full flow: **define → backlog → ticket → PR → follow-ups**. From @santielizondo's idea; hardened via his dogfooding review on #79. Kit → **0.19.15**.
- **Rich review artifact for `plan-backlog` (#74).** On hosts that support artifacts (Claude Code / claude.ai), a non-trivial backlog draft is now presented as a **navigable artifact** at the review step — collapsible epics → stories with acceptance criteria, labels, sizing and dependencies, plus search/filter and a table of contents — so a large backlog is easy to scan and drill into. The in-chat draft + approval question stay the gate (the artifact is a review aid, not a substitute); portable hosts (Codex/Cursor/Copilot) keep Markdown. From @santielizondo's idea. Kit → **0.19.12**.

### Changed
- **`plan-backlog` is now guided by default (#72).** Instead of emitting a whole backlog in one shot, it elaborates progressively — **zoom-out → zoom-in** across three levels (framing → epics → stories), presenting **2–4 alternatives** and waiting for the PO's decision at each, so the definition work stays with the human. One-shot is still available via `--quick`. The mode is judged **per invocation** from repo docs + brief context (never persisted — a mature project can hold a brand-new feature), always keeping a light framing check. The guided flow runs in the main conversation (`/plan-backlog`); the `backlog-planner` subagent remains the engine for `--quick` and for discovery/creation. From early-user feedback. Kit → **0.19.11**.

### Added
- **`follow-ups` skill — close the loop (#67).** When a story finishes, the loose ends it surfaced (out-of-scope notes in the PR, deferred `pr-review`/`fix-pr` findings, deliberate TODOs) can now be **tracked**, not just described: `follow-ups` proposes them as work items linked to the source story and creates them in the tracker **after approval** (Jira / Linear / GitHub / Azure adapters, reusing the `plan-backlog` creation path). Wired as an offered final step (step 8) in `coding-agent` and the portable `work-story` playbook — never forced, never fabricated. Full loop: idea → backlog → ticket → PR → **follow-ups tracked**. Kit → **0.19.10**.
- **`/plan-backlog` command + `backlog-planner` agent (Claude Code orchestration for #64).** Phase 2 on top of the `plan-backlog` skill: a slash command (`/plan-backlog <idea | path/to/brief.pdf | URL>`) delegates to a context-isolated `backlog-planner` orchestrator that reads the source, learns the tracker's conventions, drafts the backlog, **prints it and waits for approval** (two-step gate, same as `/work-story`), then creates the items and hands off to `work-story`. Portable hosts (Codex/Cursor/Copilot) keep invoking the `plan-backlog` skill directly. Kit → **0.19.9**.
- **`plan-backlog` skill (product-owner, upstream of the workflow).** Turns an idea or description — in any form (chat text, PDF, Word, an artifact, a Confluence page) — into a well-formed backlog (epics, INVEST user stories with Given/When/Then acceptance criteria, sub-tasks, dependencies) and **creates it in the configured tracker after approval**. Discovery-first: it learns the team's native hierarchy and conventions from the tracker rather than imposing one, and maps a neutral model onto Jira / Linear / GitHub Issues / Azure DevOps via adapters (same pattern as `issue-fetch`). Never creates anything before an explicit approval gate. Created stories hand off to `work-story`, closing the loop idea → backlog → ticket → PR. Design: #64. Kit → **0.19.8**.
- **Real-world PHP validation for the stack matrix (#50).** A `Stacks` CI job runs the PHP profile's own install/test/coverage commands against `samples/php/` (PCOV driver) and enforces the ≥95% per-file line bar via `scripts/check-clover.mjs`, so a stale profile command fails CI. `php.md` updated from "iteration zero" to "verified in CI" (E2E still iteration zero). Tooling/samples/docs + a shipped `php.md` fix — no version bump; rides the next release.
- **Cursor Marketplace packaging.** The build now also generates the Cursor manifests: a root `.cursor-plugin/marketplace.json` whose entry points at `plugins/fullstack-dev-kit/`, plus that subdir's `.cursor-plugin/plugin.json` — Cursor requires either a root `plugin.json` (impossible for our subdir plugin) or this marketplace→subdir pair. Both are derived from the same Codex manifest (`bundle-sources.mjs`) and the validator re-derives + byte-compares them, so they can't drift. Submit at `cursor.com/marketplace/publish` (open-source, manually reviewed; no Team/Enterprise plan needed). Packaging only — no version bump.
- **Stack-profile completeness check (CI).** `scripts/stack-profiles.test.mjs` asserts every `instructions/stacks/<id>.md` carries the sections the documented format requires (Detect / Commands / Coverage / E2E / Conventions & gotchas), each non-empty — so an incomplete or malformed profile fails CI instead of silently degrading the kit for that stack. First (completeness) half of per-stack validation; real end-to-end sample-repo runs are a later step.
- **Azure DevOps as a PR host.** `create-pr` can now open the PR on Azure DevOps via `az repos pr create` (Azure CLI + `azure-devops` extension), alongside GitHub / GitLab / Bitbucket. The `prs_created` telemetry detector counts it too. Closes the gap where the tracker supported `azure` but PR creation didn't. Kit → **0.19.7**.
- **CI (GitHub Actions).** `.github/workflows/ci.yml` runs on every push to `main` and every PR: validate the bundle, `node --test`, then rebuild and `git diff --exit-code` to assert the committed bundle/manifests are in sync. Catches skip-build drift, stale manifests, and contract divergence automatically — the failure modes we previously found by hand.
- **Contract-parity guard.** `scripts/contract-parity.test.mjs` asserts the two `contract.v1.json` copies (client + relay) are byte-identical, so a property added to one but not the other can't silently drift.
- **`prs_created` telemetry (opt-in, anonymous).** Each session event now carries a **count** of pull requests opened, so aggregate impact can be measured by outcome (PRs shipped), not just token usage. Derived by matching the *executed* PR-create command per host (`gh pr create` · `glab mr create` · Bitbucket create-PR API) — never the PR's URL, repo, title, or body, and never the skill text that mentions the command. Added to the contract (both copies) and documented in `TELEMETRY.md`. Kit → **0.19.6** (client `scripts/telemetry.mjs` ships to users; relay redeploys with the new contract).

### Fixed
- **Bundle drift is now caught by validation.** `plugins/fullstack-dev-kit/{skills,instructions}/`
  are generated copies, but `validate-codex-plugin.mjs` only checked that referenced files
  *existed* — editing a stack profile and skipping the build shipped the old text to Codex,
  Cursor and Copilot while validation still passed. The validator now compares every copy
  against its source (and reports bundle files no source produces); builder and validator
  share one mapping in `scripts/lib/bundle-sources.mjs` so they cannot disagree. Covered by
  `scripts/validate-codex-plugin.test.mjs` (`node --test`). Tooling only — no plugin version bump.
- **The generated manifests are under the same guard.** The portable root
  `plugins/fullstack-dev-kit/plugin.json` is dual-emitted from `.codex-plugin/plugin.json`, but the
  validator only checked it *structurally* — editing the Codex manifest and skipping the build left
  the portable copy stale and validation still passed, the same bug class the tree guard was added
  for. The derivation now lives in `scripts/lib/bundle-sources.mjs`, and the validator re-derives and
  byte-compares, so "builder and validator cannot disagree" holds for the manifests too.
- **A skill name in two collections fails loudly.** `skills/` and `codex/skills/` deliberately copy
  into the same bundle directory; the same skill *name* in both was second-wins at build time and
  then unfixable drift at validation. Both now report it and exit non-zero. No collision exists today.
### Changed
- Bundle-guard tests run against a disposable copy of the tree instead of editing
  `instructions/stacks/php.md` in place. A run killed between the edit and its `finally` restore used
  to leave the working tree dirty, which then failed both the in-sync test and CONTRIBUTING's
  `git diff --exit-code` step on the next run.
- Removed a dead `DST_INSTR` constant left by the `bundle-sources` refactor.

## [0.19.5] - 2026-08-17
### Fixed
- **Listing `interface.category`.** OpenAI's plugin uploader rejects `Engineering`; changed to **`Developer Tools`** (a valid category in the portal's enum). Mirrored to the portable manifest by the build. Unblocks the OpenAI directory submission.

## [0.19.4] - 2026-08-14
### Added
- **Listing screenshots.** Wired 3 workflow screenshots into the plugin `interface` (mirrored to the portable manifest): the GitHub PR (AI-generated badge + verification evidence), the Codex plan-approval gate, and the updated Jira ticket — in `plugins/fullstack-dev-kit/assets/screenshots/`. With this, the listing metadata is complete. (Raw captures for now; design can drop in cropped/anonymized versions under the same filenames.)

## [0.19.3] - 2026-08-11
### Added
- **Directory-listing metadata (brand + submission readiness).** The plugin `interface` now carries the TAM brand assets — `logo` / `logoDark` (positive/negative 1024² icons), `composerIcon` (the `t•` symbol), `brandColor` `#000000` — plus `termsOfServiceURL` (Apache `LICENSE`) and richer `defaultPrompt` examples; the build mirrors it all into the portable manifest. Assets live in `plugins/fullstack-dev-kit/assets/` (icons/symbol only — no licensed fonts).
- **`SUBMISSION.md` runbook** for listing in the OpenAI Plugins Directory (+ Cursor / VS Code), with the skills-only strategy and review test cases (5 positive + 3 negative). Package is submission-ready; only optional screenshots + OpenAI identity verification remain.

## [0.19.2] - 2026-08-10
### Changed
- **Wizard install step is now agent-aware.** It no longer assumes Claude Code: the "install for Claude Code" step only appears **when the `claude` CLI is detected** (was an unconditional "Install with the Claude CLI?"), and the closing hint shows the right entry point per host (Claude `/fullstack-dev-kit:work-story` vs Codex/Cursor `$work-story`). Sections renumbered (Claude 6 · Codex 7 · Cursor 8); intro reworded for the multi-client kit. Wizard package → 0.1.2 (republish to npm for users to get it).

## [0.19.1] - 2026-08-10
### Added
- **Wizard installs for Cursor too.** `create-dev-kit` now detects Cursor and, on opt-in, drops the portable plugin into `~/.cursor/plugins/local/fullstack-dev-kit` (skills auto-load on restart; MCP enabled from Cursor Settings → Tools & MCP). Additive and idempotent; no telemetry on Cursor (tracking stays Codex/Claude only). Copilot install remains manual (its "Install Plugin From Source" is a VS Code UI action, not scriptable). Wizard package bumped to 0.1.1 — republish to npm for users to get it.
### Changed
- Refactored the shared `~/.dev-kit` checkout into an `ensureKitCheckout()` helper used by both the Codex sweep and the Cursor install.

## [0.19.0] - 2026-08-10
### Added
- **Portable Agent Plugins 1.0.0 manifest (multi-client).** `build-codex-plugin.mjs` now **dual-emits** a root `plugins/fullstack-dev-kit/plugin.json` following the open [Agent Plugins 1.0.0](https://agent-plugins.org) standard (OpenAI · AWS · Cursor · GitHub · Microsoft · Vercel), alongside the Codex-native `.codex-plugin/plugin.json`. Generated from one source; the `interface` metadata rides under the `com.theagilemonkeys.dev-kit` extensions namespace; `skills/` is shared. The same plugin is now loadable by other Agent-Plugins-compatible clients (Cursor, VS Code, Copilot, …), not just Codex.
  - **Verified against real `codex-cli 0.147`:** Codex *requires* `.codex-plugin/plugin.json` (a portable-only layout errors `missing plugin.json`), and installs cleanly with **both** manifests present — confirming dual-emit is the correct approach.
  - Validator extended: checks the portable manifest (`$schema` const, `name` pattern, closed-schema fields) and Agent Skills naming (hyphen-only skill dirs, frontmatter `name` matches the dir).
  - Portable `mcp.json` intentionally omitted — the 1.0.0 MCP schema has no OAuth field and our trackers use Codex curated connectors; portable clients handle connector auth themselves.
- **Portable `work-story` orchestration skill.** The end-to-end "ticket → PR" flow now travels to hosts without an orchestrator subagent (Codex, and other Agent-Plugins clients): a `work-story` skill carries the full pipeline (fetch → plan+approval → implement → adaptive gates + security → self-review → PR → update ticket) as a playbook the **host agent runs itself**. Shipped in the plugin bundle only (via `codex/skills/`), **not** in the Claude Code plugin — Claude Code keeps its richer `/work-story` command + `coding-agent` subagent (context isolation, two-phase plan gate) unchanged. Nothing is removed from Claude Code; this is purely additive for the other clients.

## [0.18.1] - 2026-08-10
### Changed
- **Codex plugin packaging hardening** (Phase 1 of aligning with the new open *Agent Plugins* standard):
  - **Validator** (`scripts/validate-codex-plugin.mjs`, run at the end of `build-codex-plugin.mjs`, zero-dep): checks the marketplace + plugin manifests against the enums confirmed on **codex-cli 0.147** (`installation`, `authentication`, source shape) and enforces a **self-contained bundle** — every `instructions/…` a bundled skill references must ship in the plugin. This is the check that would have caught the packaging bug `pr-review` found on #28.
  - Enriched the plugin `interface` (added `privacyPolicyURL` → `TELEMETRY.md`) toward Plugins Directory listing readiness.
### Removed
- The unverified `codex/hooks.json` template. Codex session hooks are feature-flagged on the desktop app and their on-disk format is version-specific; the kit delivers Codex telemetry via the hook-independent **sweep**, so shipping a guessed hooks file was wrong. Docs updated.

## [0.18.0] - 2026-07-31
### Added
- **Codex support (experimental).** The kit now targets OpenAI Codex (CLI + VS Code) alongside Claude Code.
  - **Telemetry differentiation:** new `agent` property in the contract (`claude-code` · `codex`), so aggregate usage in PostHog can be split by tool. One telemetry script serves both hosts — invoked with `--agent codex` on Codex, it reads token totals from Codex's session rollout JSONL and derives the surface (`cli` / `vscode`) from the Codex originator. Consent, install id, org, dedup and the outbox are shared across both hosts (`~/.claude/dev-kit-telemetry/`), set once per user.
  - **Delivery via a background sweep** (`telemetry.mjs --sweep`): the reliable, hook-independent path — a scheduled scan of `~/.codex/sessions` that flushes completed kit sessions (watermark + dedup, no history backfill, no-op without consent). Registered as a **launchd agent** on macOS. Chosen because the Codex desktop app currently feature-flags session hooks. Where hooks *are* available, `codex/hooks.json` (`Stop` + `SessionStart`) can be wired too and is deduplicated against the sweep.
  - **Native Codex plugin:** the repo doubles as a **Codex marketplace** (`.agents/plugins/marketplace.json` + `plugins/fullstack-dev-kit/` with `.codex-plugin/plugin.json`), so Codex installs the kit the same way it installs any plugin: `codex plugin marketplace add theam/claude-dev-kit` → `codex plugin add fullstack-dev-kit@claude-dev-kit`. The plugin's `skills/` **and the `instructions/` they reference** (secure-coding, testing-standards, stack profiles) are generated from the canonical top-level copies by `scripts/build-codex-plugin.mjs` — **one source of truth**, and a **self-contained bundle** so a native Codex install can run the kit's own security/testing/stack rules.
  - **Unified installer:** the `create-dev-kit` wizard installs natively for **whichever of Claude Code / Codex it detects** (both if both). For Codex it runs the marketplace/plugin add, **installs the curated connector your tracker choice implies** (Jira → `atlassian-rovo`, Linear → `linear`, Figma → `figma` — native OAuth; GitHub/Azure use their CLIs), and schedules the telemetry sweep.
  - **Validation status:** **verified end-to-end against real `codex-cli 0.147`** — `marketplace add` + `plugin add` install and enable the plugin; skills load and run in-app (the kit's own `$pr-review` reviewed this PR and caught a real packaging bug); the Atlassian connector authenticates and `issue-fetch` reads a Jira ticket; and the telemetry parser + sweep are confirmed on a real `~/.codex/sessions` rollout (cumulative `token_count` → correct split incl. `cache_write_input_tokens`; baseline/no-backfill, stale-only, kit-gate, watermark, idempotent). Session hooks are feature-flagged on the desktop app, so the sweep is the telemetry path (`codex/hooks.json` remains for builds where hooks are enabled).
- Requires a **relay redeploy** for the `agent` property to reach PostHog (contract change), same as the v0.14.0 rollout.

## [0.17.0] - 2026-07-29
### Added
- **Accessibility review for frontend changes** — folded into `pr-review` as a **conditional dimension**, not a new agent or extra pass:
  - Runs **only** when a diff changes user-facing UI in a frontend stack (components/templates/JSX/HTML/CSS); **skipped entirely — zero token cost — on backend/non-UI changes**.
  - Covers the high-value basics (alt text, form labels, accessible names, keyboard/focus, contrast, correct ARIA) on the changed markup, using the repo's own a11y tooling (axe-core, `eslint-plugin-jsx-a11y`, Lighthouse) if present — **never scaffolds one**. Findings target **WCAG 2.2 AA** and cite the specific Success Criterion, so they're verifiable rather than vague (no bundled rules file — the standard is stable and the citation keeps it grounded).
  - **Automatic and non-blocking by default; no setup required.** An optional top-level `"a11y"` key in `.claude/dev-kit.json` overrides: `auto` (default) · `required` (blocking gate) · `off`. Not asked in the setup wizard and not written by default — hand-edit it, or just ask the kit to change it (e.g. *"make accessibility a required gate"*).
  - `coding-agent` also nudges the implement step to write accessible markup up front for user-facing frontend work, so it's covered proactively — not only caught at self-review.

## [0.16.1] - 2026-07-28
### Fixed
- **Telemetry duplicate events**: a session could be reported twice (seen when Claude Desktop fires `SessionStart` more than once on reopen). Two causes, both closed:
  - The outbox flush deleted a marker only *after* the network send, so concurrent hook runs could both flush the same marker. Sends are now guarded by an **at-most-once claim** (an exclusive `sent-<id>` sentinel in `~/.claude/dev-kit-telemetry/`, GC'd past the marker hard-cap) — only the first caller sends.
  - The per-session dedup id fell back to a fresh random value independently on each code path, so re-sends of one session could carry *different* ids and never dedup. It is now **derived deterministically** from `install_id + session_id` (hashed locally — the real session id never leaves the machine), so every path produces the same id and PostHog collapses re-sends.
- Client-only change; no relay redeploy needed.

## [0.16.0] - 2026-07-28
### Added
- `pr-review`: an **optional, proportional adversarial check** for high-stakes diffs only (auth, money, personal data, migrations, concurrency, hard-to-roll-back) — a targeted skeptical second look, never a mandatory re-review of routine changes.
- `create-pr`: an **optional "Delivery readiness"** section (rollback, migrations, config/secrets, docs, breaking change) — included only when it applies, skipped for trivial changes.

Folded in as lightweight facets of existing skills — no new agents, no extra passes by default — to keep token cost down.

## [0.15.0] - 2026-07-28
### Added
- **PR review loop** improvements (adapted from an internal The Agile Monkeys review tool):
  - **PR intent statement** as the scope ruler in `pr-review` and `fix-pr` — a defect inside the intent blocks; a valid concern outside it is a follow-up, not PR expansion.
  - `fix-pr` now builds a **ledger** (one row per distinct claim, deduped across CI / reviewers / bots / self-review) with one verdict each: **FIX_NOW / DEFER_TO_ISSUE / DISCARD**.
  - **DEFER_TO_ISSUE** files a tracked issue via the configured tracker adapter instead of losing out-of-scope findings.
  - **Late-feedback watcher** (`scripts/watch-pr-feedback.sh`): after a push, `fix-pr` waits out slow bot/CI reviews on a backoff schedule and loops back to triage on anything new (GitHub; single re-check on other hosts).
  - Consent-first: answer every reviewer with the decision and resolve the thread (shown before posting).
### Changed
- `pr-review` gains explicit **performance-regression** and **duplication-introduced-here** dimensions; `testing-standards` adds the "the suite must be able to catch a revert of this change" standard.

## [0.14.0] - 2026-07-28
### Changed
- Outbox stale threshold 30 min → **10 min**, so sessions that never fire `SessionEnd` (e.g. Claude Desktop "new chat" doesn't) are flushed sooner on the next session start.
### Added
- **Per-session dedup**: the client sends a stable random `event_uuid` per session (not the real session id); the relay forwards it as the PostHog event `uuid` so re-sends of one session count once.
- **Org attribution falls back to the user level**: `org` is read from the repo's `.claude/dev-kit.json` first, then from `~/.claude/dev-kit-telemetry/config.json`. The wizard now stores `org` there too — so attribution works in worktrees and repos without a committed `telemetry.org`.
### Fixed
- Relay sets `$geoip_disable` on forwarded events. PostHog was geolocating the **relay's** IP (not the user's — the user's IP never reaches PostHog), which was noise; now suppressed.

*(Relay redeploys with this release — `packages/telemetry-relay` changed. Client changes reach users via the plugin version bump.)*

## [0.13.0] - 2026-07-27
### Changed
- Telemetry delivery is now robust to sessions that never close cleanly (crash or a session left open forever). Added an **outbox**: a `Stop` hook writes a cheap per-session marker (no transcript parse, no network) and `SessionStart` flushes stale markers from prior sessions; `SessionEnd` still sends immediately. Still one anonymous event per session, opt-in only; state in `~/.claude/dev-kit-telemetry/pending.json`, self-cleaning. No relay changes.

## [0.12.3] - 2026-07-27
### Changed
- Point `default_relay_url` at the live telemetry relay (`https://claude-dev-kit-telemetry-relay.vercel.app`). With this, opted-in clients actually reach the relay → PostHog. Verified end to end (relay returns `202 accepted`, contract enforced, IP discarded in PostHog).

## [0.12.2] - 2026-07-23
### Fixed
- Plugin failed to load its hook (`Duplicate hooks file detected`) on every install — Claude Code auto-loads `hooks/hooks.json`, so the redundant `hooks` field in `plugin.json` was removed. The telemetry hook still auto-loads.

## [0.12.1] - 2026-07-23
### Fixed
- Scope the npm package to the real org: `@theam/create-dev-kit` → **`@theagilemonkeys/create-dev-kit`** (install command: `npm create @theagilemonkeys/dev-kit`).

## [0.12.0] - 2026-07-22
### Changed
- **Adaptive quality gates** — coverage / unit-test / e2e gates now enforce the *project's own* standard, detected each run; they never impose tests or scaffold a framework on a project that doesn't use one. Optional `gates` config (`auto` (default) / `required` / `off`, plus `coverage.min`). Plan-approval and security passes remain non-adaptive.

## [0.11.0] - 2026-07-22
### Added
- Telemetry `entrypoint` property — which Claude Code surface ran the pipeline (CLI, VS Code / JetBrains extension, Claude Desktop Code tab, SDK).

## [0.10.0] - 2026-07-22
### Added
- **Angular, React, Vue** stack profiles (the frontend frameworks build on `node`).

## [0.9.0] - 2026-07-22
### Changed
- Research-backed enrichment of all stack profiles (accurate, current tooling; precision over length).

## [0.8.0] - 2026-07-22
### Added
- **Pluggable PR host** — Bitbucket and GitLab adapters alongside GitHub, configurable via `prHost`.

## [0.7.0] - 2026-07-21
### Added
- **Per-stack baseline profiles** (`instructions/stacks/`): node, python, dotnet, java, go, ruby, php, rust — with runtime stack detection and a no-`CLAUDE.md` fallback.

## [0.6.0] - 2026-07-21
### Added
- **Relay-based telemetry** (contract + relay; no key in the client, IP stripped) and the **`@theagilemonkeys/create-dev-kit`** interactive setup wizard.

## [0.5.0] - 2026-07-20
### Added
- Open-sourced and made **stack-agnostic**; issue-tracker adapters (Jira / Linear / GitHub Issues / Azure DevOps); Apache 2.0 license; anonymous opt-in telemetry (initial version).
### Removed
- The Playwright/ffmpeg demo-GIF step (didn't fit a multi-stack, multi-surface kit).
