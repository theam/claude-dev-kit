# claude-dev-kit

[![CI](https://github.com/theam/claude-dev-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/theam/claude-dev-kit/actions/workflows/ci.yml)
[![Stacks](https://github.com/theam/claude-dev-kit/actions/workflows/stacks.yml/badge.svg)](https://github.com/theam/claude-dev-kit/actions/workflows/stacks.yml)
[![Release](https://img.shields.io/github/v/release/theam/claude-dev-kit)](https://github.com/theam/claude-dev-kit/releases)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![OpenAI Plugins Directory](https://img.shields.io/badge/OpenAI-Plugins_Directory-black)](https://chatgpt.com/plugins/plugins_6a82e3d1df508191bfffcec222b18433)

An open-source [Claude Code](https://code.claude.com) plugin by [The Agile Monkeys](https://www.theagilemonkeys.com): a **stack-agnostic issue-to-PR workflow** with enforced quality gates. Also runs on **OpenAI Codex**, **Cursor**, and other [Agent Plugins 1.0.0](https://agent-plugins.org) clients.

## Demo

The kit taking a ticket all the way to an opened PR (test project *yardflow*):

https://github.com/user-attachments/assets/21afb5ab-b52b-4418-bf01-d247e8d73208

---

# What it does

## The issue-to-PR flow

Give the `coding-agent` a user story ID from your tracker and it orchestrates the whole flow:

```
/fullstack-dev-kit:work-story PROJ-1234
   │
   ├─ issue-fetcher       → subagent: issue-fetch → ticket summary + acceptance criteria + comments
   ├─ figma-fetch         → design context (if the ticket links Figma)
   ├─ PLAN + user approval (mandatory gate)
   ├─ implement           → follows the consuming repo's conventions & subagents
   ├─ coverage-check      → touched files meet the project's bar (default ≥ 95%)
   ├─ e2e-generate        → e2e tests (repo's framework) incl. edge cases
   ├─ security-reviewer   → authorization / secrets / input / exposure pass (gate)
   ├─ pr-review → pr-fixer → self-review, then fix the blocking findings
   ├─ SHIP GATE           → everything to be posted is shown; user approves (mandatory gate)
   ├─ pr-creator          → subagent: create-pr → branch + commit + PR with verification evidence and cost
   ├─ issue-updater       → subagent: issue-update → comment PR link on the ticket + move it to review
   └─ follow-ups          → offer to track leftover loose ends as linked tickets
```

Claude Code registers a plugin's commands only under its namespace, so type `/fullstack-dev-kit:work-story`, not the command name alone.

## From idea to backlog (product owners)

Before there's a ticket, **`plan-backlog`** turns an idea or brief — chat text, a PDF, a Word doc, an artifact — into a well-formed backlog (epics, INVEST user stories with acceptance criteria, sub-tasks, dependencies) and **creates it in your tracker after you approve it**. It's discovery-first (mirrors your team's existing hierarchy and conventions rather than imposing one) and speaks Jira / Linear / GitHub Issues / Azure DevOps via the same adapters. The stories it creates feed straight into `/fullstack-dev-kit:work-story` — closing the loop **idea → backlog → ticket → PR**.

It's **guided by default** — it elaborates progressively (framing → epics → stories), offering alternatives and asking for your decision at each level, so the definition stays yours; add `--quick` for a one-shot draft. On Claude, a non-trivial backlog is shown as a **navigable artifact** for review (approval still happens in the chat). In **Claude Code**, run `/fullstack-dev-kit:plan-backlog <idea | path/to/brief.pdf | URL> [--quick]`. On **Codex / Cursor / Copilot**, invoke the `plan-backlog` skill directly.

**Even earlier — defining the problem.** When the idea is still a rough spark, **`plan-definition`** runs the discovery phase *before* the backlog: a guided, Socratic pass that frames the problem (users, outcome, why-now, constraints, success metrics, non-goals), explores 2–4 directions with trade-offs, and produces an approved **product definition** — a definition doc, not tickets. That definition then feeds `plan-backlog`, whose framing is lighter because the problem is already defined. Run `/fullstack-dev-kit:plan-definition <idea | brief>` (or invoke the `plan-definition` skill). It facilitates your thinking; it never decides the product for you.

## Quality gates

**Always apply** (regardless of stack or test setup):

- No code before the plan is approved (unless `--auto-approve` for pipelines).
- Security pass (`security-reviewer`) with no blocking findings.
- Nothing is posted (PR, tracker comment, status change) before the Ship gate approves it.
- PR body carries the verification evidence; the ticket gets the PR link and moves to review.

**Adaptive — enforce the project's *own* standard, detected each run** (the kit never imposes tests or scaffolds a framework on a project that doesn't use one):

- If the project has tests/coverage: touched files meet its bar (default ≥ 95%) and don't regress; suites pass; lint clean.
- Every test run is non-interactive and time-limited (`gates.tests.timeout` in `.claude/dev-kit.json`, in minutes, or a limit derived from the suite): a run that hangs is stopped and fails the gate instead of stalling the story.
- User-facing changes get e2e **when the project already does e2e**.
- No test/e2e/lint setup → the kit **recommends** it and says so in the PR — it doesn't block. Teams wanting a hard bar set a `gates` policy (`auto` (default) · `required` · `off`) in `.claude/dev-kit.json`.
- **Accessibility (frontend only):** when a change touches user-facing UI in a frontend stack, the review automatically covers the a11y basics (alt text, labels, accessible names, keyboard/focus, contrast, correct ARIA) — using the repo's own a11y tooling if it has any, never scaffolding one. It's **automatic and non-blocking by default**, costs nothing on backend/non-UI changes, and needs no setup. To change it, set `"a11y"` in `.claude/dev-kit.json` to `auto` (default) · `required` (make it a blocking gate) · `off` (never run) — edit it by hand, or just **ask the kit to do it** (e.g. *"make accessibility a required gate"*) and it updates the file for you.

Either way, a skipped gate is **reported, never hidden**.

## Choosing a model per step

Every step that runs as a subagent has a **tier**: `fast`, `balanced` or `deep`. Mechanical steps (fetching the ticket, opening the PR, updating the ticket) default to `fast`; tests and fixes to `balanced`; review, the security pass and the story itself (plan and implement) to `deep`. The kit ships a model for each tier per host:

| Host | `fast` | `balanced` | `deep` |
|---|---|---|---|
| Claude Code | `haiku` | `sonnet` | `opus` |
| Codex | session model | session model | session model |

The Claude Code values are its version-agnostic aliases, so they don't go stale. Codex has no shipped mapping yet: its model names are versioned and retire within months, so its steps use the session's model until a team maps them. A `models` block in `.claude/dev-kit.json` overrides any entry:

```json
{ "models": {
    "tiers": { "codex": { "fast": { "model": "<a model Codex accepts>", "effort": "low" } } },
    "steps": { "create-pr": "balanced", "pr-review": "session" }
} }
```

- `tiers.<host>.<tier>` = `{ model, effort? }`, in the values your host accepts. It replaces the kit's entry for that host and tier only.
- `steps.<step>` = a tier, or `"session"` to keep that step on the session's model. Steps: `issue-fetch`, `create-pr`, `issue-update`, `coverage-check`, `e2e-generate`, `fix-pr`, `pr-review`, `security-review`, `work-story`.
- On Codex a tier's `model` is a model name your Codex plan offers, and its `effort` a reasoning effort that model supports (such as `low`, `medium`, `high`, `xhigh`).
- On Claude Code a tier's `model` is an alias (`haiku`, `sonnet`, `opus`, `fable`) and its `effort` one of `low`, `medium`, `high`, `xhigh`, `max`: the kit passes them when it starts the step's subagent, and that launch takes aliases only. A full model id uses the session's model, and an effort it doesn't take is dropped, each with a warning.
- A missing mapping, an unmapped host or an invalid entry uses the session's model, with a warning. It never fails a story. Check your block with `node <kit>/scripts/model-tiers.mjs check`.
- `dev-kit-setup` shows the defaults and asks once whether to keep or override them; keeping (or skipping) writes nothing.

**On Claude Code** the tiers apply with no setup: `/fullstack-dev-kit:work-story` starts `coding-agent` on the `work-story` tier, and `coding-agent` starts each step subagent (`issue-fetcher`, `security-reviewer`, `pr-fixer`, `pr-creator`, `issue-updater`) on its step's tier; `/fullstack-dev-kit:guided-review` starts `pr-reviewer` on the `pr-review` tier. Steps `coding-agent` runs itself (the self-review, `coverage-check`, `e2e-generate`) use its model. The run report and the Ship package list each step's model and any warning, and the PR's Cost section shows each launched step's tier. Claude Code's own settings still win: `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` or a mod's spawn hook replaces the model, and `CLAUDE_CODE_EFFORT_LEVEL` the effort; per-step effort needs Claude Code v2.1.292 or later. Without Node, steps use the session's model.

**On Codex** the `work-story` playbook runs in your session, so the story itself stays on the session's model. Each of `issue-fetch`, `security-review`, `fix-pr`, `create-pr` and `issue-update` runs as a Codex subagent when a tier is mapped for Codex, with the tier's `model` and `effort` passed as `spawn_agent`'s `model` and `reasoning_effort` ([Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents): explicit spawn values override the `[agents]` defaults). With no Codex mapping, which is the default, those steps run inline on the session's model, as before. Codex's models depend on your plan and sign-in, so the kit checks them when it spawns, not in `check`: a model or effort Codex rejects uses the session's model (or the subagent default your `[agents]` config sets; an effort alone is dropped), with a warning. The PR's Cost section shows each step's tier (`session` for a step that ran inline). Other hosts that use the playbook run every step inline, and the Cost section says tiers were not applied on that host. Before spawning `create-pr` or `issue-update`, the playbook shows what they will post and asks. `pr-review`, `coverage-check` and `e2e-generate` stay on the session's model.

## Stack-agnostic by design

The kit carries **no assumptions about language, framework, or test runner**. It reads everything stack-specific — build/test/lint/coverage commands, architecture conventions, and any implementer subagents — from the **consuming repo's instructions file (`CLAUDE.md`, or `AGENTS.md` on Codex) and `.claude/`**, and detects conventions from the project when they aren't declared.

It ships **baseline "iteration zero" profiles** for common stacks in [`instructions/stacks/`](instructions/stacks/) — **node, angular, react, vue, python, dotnet, java, go, ruby, php, rust** — giving each one usable coverage/e2e/lint commands out of the box. These travel with the plugin, so they work the same on every host. Your project's instructions file always overrides them (`CLAUDE.md` on Claude, `AGENTS.md` on Codex, `.github/copilot-instructions.md` on Copilot), and adding a stack is one markdown file (see [CONTRIBUTING](CONTRIBUTING.md#adding-or-improving-a-stack-profile)). These profiles are early and community-refined — treat an unlisted or unverified stack as "should work, help us confirm" rather than guaranteed.

It integrates with your tools through **adapters**, not hardcoded dependencies:

| Concern | Supported | How it's chosen |
|---|---|---|
| Issue tracker | Jira, Linear, GitHub Issues, Azure DevOps | Detected/asked once by `dev-kit-setup`, stored in `.claude/dev-kit.json` |
| PR host | GitHub (`gh`), Bitbucket (REST), GitLab (`glab`), Azure DevOps (`az repos`) | Detected from the `origin` remote, stored as `prHost` |
| Design (optional) | Figma | Activated when a ticket links a Figma URL |
| Decisions (knowledge base) | Markdown in the repo, Confluence, any connected MCP server that can search and write documents | Detected by capability, asked at the first story's plan gate (or "Don't record"), stored as `knowledge` |

---

# Getting started

## Installation

The kit is a Claude Code **plugin** (and an [Agent Plugins 1.0.0](https://agent-plugins.org) plugin for other clients). Install it once per developer; it then loads in every session across every surface — the [CLI](https://code.claude.com), the desktop app, the VS Code / JetBrains extensions, and the web app (claude.ai/code).

**Prerequisites:** [Claude Code](https://code.claude.com) (`claude --version`) and the [GitHub CLI](https://cli.github.com) authenticated (`gh auth status`).

[Node.js](https://nodejs.org) 18 or later (the current LTS is recommended; `node --version`) runs the setup wizard (`npm create`), the PR description's fixed text and its Cost section (`create-pr` runs `scripts/pr-body.mjs`, which runs `scripts/session-cost.mjs`; without Node the agent writes that text by hand and runs the same check with `grep`), and opt-in telemetry. Without Node on `PATH`, the kit's session hooks exit quietly. On Windows, Claude Code runs those hooks through Git Bash, so install [Git for Windows](https://gitforwindows.org).

### Recommended: the setup wizard

```bash
npm create @theagilemonkeys/dev-kit
```

Interactive setup — tracker, Figma, telemetry consent, org — then it installs the plugin for whichever agents you have (Claude Code / Codex / Cursor). The wizard picks your issue tracker and whether you use Figma, **shows exactly what anonymous telemetry would be collected and lets you opt in or out**, sets your organisation label, writes `.claude/dev-kit.json`, and runs the plugin install for you. Then authorize your connectors ([below](#connect-your-tracker-one-time)) and you're done.

### Or install directly on your host

| Host | One-liner |
|---|---|
| **Claude Code** | `claude plugin marketplace add theam/claude-dev-kit && claude plugin install fullstack-dev-kit@claude-dev-kit` |
| **OpenAI Codex / ChatGPT** | `codex plugin marketplace add theam/claude-dev-kit && codex plugin add fullstack-dev-kit@claude-dev-kit` — then `$work-story PROJ-1234`. Or add it from the [OpenAI Plugins Directory](https://chatgpt.com/plugins/plugins_6a82e3d1df508191bfffcec222b18433). |
| **Cursor** | the wizard above — it detects Cursor and drops the portable plugin into `~/.cursor/plugins/local/` ([details](#cursor)) |
| **Copilot (VS Code)** | Command Palette → **"Chat: Install Plugin From Source"** → `https://github.com/theam/claude-dev-kit` |

Per-host details and caveats follow.

### Claude Code

**Manual install (what the wizard automates)** — from a **terminal** (plugin management is CLI-only; the VS Code / JetBrains chat panels reject `/plugin` commands):

```bash
claude plugin marketplace add theam/claude-dev-kit
claude plugin install fullstack-dev-kit@claude-dev-kit
```

Installation is **user-level and permanent** — every future session (CLI or IDE extension) loads the kit automatically, no reinstall per session or project. Verify with `claude plugin list`, or type `/` in a session and search `fullstack-dev-kit:` (you should see `work-story`, `launch-story`, and the skills; agents show under `/agents`).

**Enable auto-update:** `/plugin` → **Marketplaces** tab → `claude-dev-kit` → **Enable auto-update**. New versions then arrive at session startup. To pull manually instead:

```bash
claude plugin marketplace update claude-dev-kit
```

**Team-wide install (optional — one config for everyone).** Instead of each developer running the two install commands, a consuming repo can commit the marketplace + plugin to its own `.claude/settings.json`. Teammates then get the kit when they open and **trust** the repo — in the CLI and the Desktop app's Code tab alike:

```json
{
  "extraKnownMarketplaces": {
    "claude-dev-kit": {
      "source": { "source": "github", "repo": "theam/claude-dev-kit" }
    }
  },
  "enabledPlugins": {
    "fullstack-dev-kit@claude-dev-kit": true
  }
}
```

Pin to a release by adding `"ref": "v0.5.0"` (or a `"sha"`) to `source`; omit it to always track the default branch. Requires the marketplace repo to be public (or teammates to have git access to it).

> Heads-up: auto-load on folder-trust is the intended behavior, but a known Claude Code issue ([#32606](https://github.com/anthropics/claude-code/issues/32606)) means some setups still need a one-time manual `claude plugin install fullstack-dev-kit@claude-dev-kit`. Test with one teammate before rolling out to everyone.

### OpenAI Codex

Validated on codex-cli 0.147.

```bash
codex plugin marketplace add theam/claude-dev-kit
codex plugin add fullstack-dev-kit@claude-dev-kit
```

Then invoke `$work-story PROJ-1234` (or any single skill like `$pr-review`). The `npm create` wizard also installs the **connector your tracker implies** (Jira → `atlassian-rovo`, Linear → `linear`, Figma → `figma`; GitHub/Azure use their CLIs) and schedules the telemetry sweep. Details: [`codex/README.md`](./codex/README.md).

### GitHub Copilot (VS Code)

*Experimental in VS Code.* Command Palette → **"Chat: Install Plugin From Source"** → paste `https://github.com/theam/claude-dev-kit`. VS Code clones and installs it; skills load from the plugin's `skills/` and any `mcp.json` starts automatically. Add your tracker's MCP via **MCP: Add Server** (or `.vscode/mcp.json`). *Feature is labeled Experimental — behavior may shift.*

### Cursor

*No git-URL installer yet.* Cursor has no "install from git URL" command today, so:

- **Easiest:** run **`npm create @theagilemonkeys/dev-kit`** — the wizard detects Cursor and drops the portable plugin into `~/.cursor/plugins/local/fullstack-dev-kit` for you, or
- clone it yourself: `git clone https://github.com/theam/claude-dev-kit ~/.cursor/plugins/local/claude-dev-kit`, or
- (Teams/Enterprise) an admin imports the repo: Dashboard → Plugins → **Add Marketplace → Import from Repo**.

Restart Cursor; skills then auto-load. Enable MCP under **Cursor Settings → Tools & MCP** (`~/.cursor/mcp.json`). No telemetry on Cursor.

### How it works across clients

Beyond Claude Code, the kit ships as a plugin for **any [Agent Plugins 1.0.0](https://agent-plugins.org) client**. This repo doubles as the plugin: a Codex marketplace ([`.agents/plugins/marketplace.json`](./.agents/plugins/marketplace.json)) plus a portable plugin at [`plugins/fullstack-dev-kit/`](./plugins/fullstack-dev-kit/) that carries **both** a Codex-native `.codex-plugin/plugin.json` **and** a portable root `plugin.json`. The same `skills/` (generated from the canonical top-level `skills/`) serve every client.

**What travels:** the skills, including a portable **`work-story`** orchestration playbook the host agent runs end to end (fetch → plan → implement → gates → review → PR → ticket). **What doesn't:** Claude Code's `coding-agent` subagent and curated Codex connectors are host-specific; each client uses its own agent + its own MCP/connector auth.

> **Telemetry note:** the anonymous usage sweep is set up **only by the `npm create` wizard** (Codex). A plain plugin install — and any install on Cursor/Copilot — carries **no telemetry**. If you want usage attributed, install via the wizard.

> **Status, honestly:** the Agent Plugins standard is days old (published 2026-08-06) and client support is early. We've **validated Codex 0.147 end to end**; **Cursor and Copilot are not yet verified by us** — the plugin is format-compliant, but confirm install + skill invocation on your client version.

## Connect your tracker (one-time)

**The easiest way is to just ask the kit** — tell it, in plain language, what you want:

> *"Connect my Jira"* · *"Set up the Atlassian connector"* · *"Hook up Linear so you can read tickets"*

The kit knows the right connector for your tracker and runs the setup for you (installing/authorizing the MCP or connector), then walks you through the one browser sign-in. Get in the habit of delegating this kind of chore to it — that's the point of the kit.

If you'd rather do it by hand, here's what it runs under the covers:

**Claude Code** — the plugin **declares** the MCP servers (`atlassian`, `linear`, `figma`); you just authorize the ones you use:
- In a session: `/mcp` → pick the server → complete the browser OAuth. From the terminal: `claude mcp login atlassian`. Already in Claude Desktop? `claude mcp add-from-claude-desktop`.

**Codex** — install the matching **curated connector** (native OAuth), then sign in from the app:
- `codex plugin add atlassian-rovo@openai-curated` (Jira/Confluence) · `linear@openai-curated` · `figma@openai-curated`.

| Tool | Claude Code | Codex |
|---|---|---|
| Jira | `atlassian` MCP (`claude mcp login atlassian`) | `atlassian-rovo@openai-curated` |
| Linear | `linear` MCP (`claude mcp login linear`) | `linear@openai-curated` |
| GitHub Issues | — (uses `gh auth login`) | — (uses `gh`) |
| Azure DevOps | — (uses `az login`) | — (uses `az`) |
| Figma *(optional)* | `figma` MCP | `figma@openai-curated` |

Authorization is **per developer, one-time** — it persists across sessions. The kit then discovers the rest (Jira site, project key, field IDs) automatically on first use via `dev-kit-setup`.

> When authorizing an MCP via OAuth, complete the browser flow **immediately** — the link is tied to a live local callback and expires with it. Don't reuse old tabs or restart the session mid-flow.

**No Atlassian MCP? (enterprise-blocked, or you just don't use it.)** Jira also works over its **REST API** with a token — no MCP required. Set `"authMode": "rest"` in the tracker block of `.claude/dev-kit.json` and put the credentials in a **git-ignored `.env`** (never in the committed config):

```bash
# Jira Cloud
JIRA_BASE_URL=https://<org>.atlassian.net
JIRA_EMAIL=you@company.com
JIRA_API_TOKEN=<create at id.atlassian.com/manage-profile/security/api-tokens>

# Jira Server / Data Center (instead of the two above)
# JIRA_PAT=<personal access token>
```

The kit also **detects this for you**: if the Atlassian MCP is unavailable or blocked and those `JIRA_*` vars are present, it uses REST automatically and offers to persist `authMode: "rest"` so later runs skip the blocked MCP. `dev-kit-setup` will set it up if you ask (*"connect Jira over REST"*).

---

# Using it

## First use — zero config

There is nothing to configure by hand. On first use in a repo, just ask for a ticket:

```
fetch PROJ-1234
```

The kit runs `dev-kit-setup`: it detects your tracker, discovers what it can (site/project/team/fields), asks only genuine choices, and persists the result to `.claude/dev-kit.json` — **no secrets, safe to commit**, so one setup serves the whole team. If that works, everything works.

## Day-to-day

| You want to… | Type |
|---|---|
| Work a story end to end (current window) | `/fullstack-dev-kit:work-story PROJ-1234` |
| Define a problem before there's a backlog | `/fullstack-dev-kit:plan-definition <idea \| brief>` |
| Draft & create a backlog from an idea/brief | `/fullstack-dev-kit:plan-backlog <idea \| brief.pdf>` |
| Fan an approved backlog out to the configured async provider | `/fullstack-dev-kit:delegate-backlog <issues>` |
| Prepare a story worktree + new VS Code window | `/fullstack-dev-kit:launch-story PROJ-1234` |
| Unattended run (no plan gate — pipelines only) | append `--auto-approve` |
| Review a PR or your current diff | `/fullstack-dev-kit:pr-review #42` |
| Fix the findings on an existing PR | `/fullstack-dev-kit:fix-pr #42` |
| Prepare to review a PR yourself (reading order with the agent's findings pinned, flow, how to check it) | `/fullstack-dev-kit:guided-review #42` |
| Anything else | plain language — e.g. *"use the pr-reviewer agent on PR #42"* |

Notes:

- Plugin **commands and skills** are namespaced under `/fullstack-dev-kit:` (type `/` and search). A skill also answers to its bare name (`/pr-review`) unless a separate command already has that bare name; a command never does. `plan-definition`, `plan-backlog`, `delegate-backlog`, `guided-review`, and `replay-story` are both a command and a skill: the bare name runs the skill and skips the command. Type the namespaced form. **Agents** never appear in that list — invoke them in plain language or let the orchestrator delegate to them (`/agents` shows them).
- `work-story` presents its implementation plan **in the chat** and waits for your explicit approval before writing any code.
- Reviews report in the conversation; nothing is approved or commented on the tracker/GitHub without your confirmation.

## Try it without a ticket

You don't need a tracker (or a ticket) to use the kit — the ticket integration is a convenience for auto-reading acceptance criteria and updating status, not a requirement. The fastest ways to try it in ~30 seconds, no tracker/MCP setup:

- **Review your current work:** `/fullstack-dev-kit:pr-review` on your working diff (or `/fullstack-dev-kit:pr-review #42` on a PR).
- **Drive the orchestrator from a description:** in plain language, e.g. *"use the coding-agent to add a `--dry-run` flag to the export command"* — it plans (you approve), implements, runs the applicable gates, shows you what it will post, and opens the PR once you approve, skipping the fetch/update-ticket steps.
- **Use a single skill:** `coverage-check`, `e2e-generate`, or the `security-reviewer` agent on the change you have in progress.

Full **`/fullstack-dev-kit:work-story <TICKET>`** flow is ticket-first (it fetches the story and moves it to review); everything else works ticketless. Teams with no tracker can set `tracker: none` in `dev-kit-setup`.

## Compare it on your own repo

A demo project won't answer your objections; your own merged work can. `/fullstack-dev-kit:replay-story <merged PR>` creates a temporary worktree at the commit that PR started from, runs `work-story` on the same ticket (plan gate as usual), and prints a side-by-side comparison with the original. **Nothing is pushed, no PR is opened, and the ticket is not touched**; the worktree is removed at the end unless you keep it.

To do it by hand: run a task once with your usual prompt and once with `/fullstack-dev-kit:work-story`, from the same commit. Then compare:

- diff size and scope: files touched, lines, unrelated changes;
- tests added, and whether they would fail without the change;
- gates run and their results, and what `pr-review` and the security pass found;
- which of the original PR's review comments the gates would have caught;
- time, and tokens when you have them.

One run is an anecdote, the ticket may have changed since, and the original's token cost is usually unknown — the summary says so.

## Parallel stories — one worktree per story

`/fullstack-dev-kit:work-story` works **in the current directory**. To work several stories at once, use `/fullstack-dev-kit:launch-story PROJ-1234` per story: it creates a dedicated git worktree, opens a **new VS Code window on it**, and hands you `/fullstack-dev-kit:work-story <TICKET-KEY>` to paste there.

> Caveat: stories whose e2e gates boot dev servers on fixed ports can collide if run at the exact same time — stagger them, or parameterize ports in the consuming repo.

**Fully async (experimental): `/fullstack-dev-kit:delegate-backlog`.** For maximum throughput on GitHub, `/fullstack-dev-kit:delegate-backlog` fans an **approved** backlog out to the provider in `delegation.provider` — one branch/PR per issue — then re-applies the kit's quality with `pr-review`/`fix-pr` on each PR that comes back. `github-copilot` assigns the issue to GitHub Copilot coding agent. `self-hosted-action` dispatches a workflow the repo already owns (`workflow_dispatch`, from a maintainer). Codex and Claude are examples of that second shape. The kit does not ship the workflow. It's the async alternative to running `work-story` per story, and it's honest about the trade-off: the kit's **in-session gates don't run** on the delegated path (they're re-applied on review), and it **never auto-merges**. If the provider isn't set, the kit detects what is available and asks. It does not pick one, and it does not fall through to the other.

---

# Reference

## What's inside

| Component | Type | Purpose |
|---|---|---|
| `coding-agent` | agent | Orchestrator: story ID → PR → updated ticket, with plan-approval and Ship gates; starts each step subagent on its tier's model |
| `issue-fetcher` | agent | Step subagent launched by `coding-agent`: runs `issue-fetch`, read-only |
| `pr-creator` | agent | Step subagent launched by `coding-agent`: runs `create-pr` with only the approved content |
| `issue-updater` | agent | Step subagent launched by `coding-agent`: runs `issue-update` with only the approved comment and status |
| `plan-definer` | agent | Product-owner discovery orchestrator: spark → approved product definition (no tickets) |
| `backlog-planner` | agent | Product-owner orchestrator: idea/brief → approved backlog created in the tracker |
| `backlog-delegator` | agent | Fans an approved backlog out to the configured async provider, then reviews the PRs with the kit |
| `pr-reviewer` | agent | High-signal diff review: correctness, contract drift, security, tests (started on the `pr-review` tier by `guided-review`) |
| `pr-fixer` | agent | Resolves review/CI findings, re-verifies gates, pushes |
| `security-reviewer` | agent | Focused security pass: auth, secrets, input, exposure (gate) |
| `coverage-guardian` | agent | Finds files under 95% and writes the missing tests |
| `e2e-author` | agent | E2e tests in the repo's framework, with realistic edge cases |
| `dev-kit-setup` | skill | First-use bootstrap: detects the tracker, writes `.claude/dev-kit.json`; shows the model tiers per step and lets you keep or override them |
| `issue-fetch` | skill | Ticket + acceptance criteria + comments (Jira/Linear/GitHub/Azure) |
| `issue-update` | skill | Comment PR + evidence on the ticket, transition to review |
| `plan-definition` | skill | Spark → guided discovery → approved product definition (feeds `plan-backlog`) |
| `plan-backlog` | skill | Idea/brief → well-formed backlog, created in the tracker after approval |
| `delegate-backlog` | skill | Fan an approved backlog out to `github-copilot` or a repo-owned `self-hosted-action`, then re-apply quality via `pr-review`/`fix-pr` |
| `follow-ups` | skill | Track a story's loose ends as linked tickets, after approval |
| `knowledge-base` | skill | Records a story's decisions, sanitized, in one living base: one entry per decision by topic, superseded rather than duplicated, cited in later plans. On by default, can be switched off; Markdown in the repo, Confluence, or any capable MCP server |
| `figma-fetch` | skill | Frame hierarchy + text content from a Figma URL |
| `coverage-check` | skill | Runs the repo's coverage command (non-interactive, time-limited), enforces the project's coverage bar (default 95%) when it has one |
| `e2e-generate` | skill | Playbook for creating/updating e2e tests, run non-interactively under a time limit |
| `create-pr` | skill | Branch, commit, and PR — only after all gates pass. The agent writes only the free text; `scripts/pr-body.mjs` adds the badge, headings, closing line, Cost section (tokens + estimated cost, computed locally, and the tier each step ran on) and AI footer, and checks they're all there before the PR is created; with GitHub Issues it ends `Closes #N`, so the issue closes on merge |
| `pr-review` | skill | Review playbook: findings by dimension, verdict, AC check (incl. whether a GitHub-tracked story PR closes its issue) |
| `fix-pr` | skill | Playbook: findings → fixes → re-verified gates → push |
| `guided-review` | skill | Prepares a human reviewer: reading order, what to skim, the flow, how to check it, questions for the author. Runs or reuses `pr-review`, pins each finding to its stop, and ends with the agent's verdict as its opinion. Never approves, posts, or submits a verdict |
| `replay-story` | skill | Replay a merged PR's story from its starting commit and compare side by side; never pushes or opens a PR |
| `instructions/` | rules | Always-on, language-agnostic: secure coding, testing standards |
| `/fullstack-dev-kit:work-story` | command | Entry point: `/fullstack-dev-kit:work-story PROJ-1234` |
| `/fullstack-dev-kit:replay-story` | command | Entry point: `/fullstack-dev-kit:replay-story <merged PR>` (replay + comparison, nothing shipped) |
| `/fullstack-dev-kit:plan-definition` | command | Entry point: `/fullstack-dev-kit:plan-definition <idea \| brief>` (define before backlog) |
| `/fullstack-dev-kit:plan-backlog` | command | Entry point: `/fullstack-dev-kit:plan-backlog <idea \| brief.pdf>` |
| `/fullstack-dev-kit:delegate-backlog` | command | Entry point: `/fullstack-dev-kit:delegate-backlog <issues>` (async fan-out to the configured provider + review) |
| `/fullstack-dev-kit:guided-review` | command | Entry point: `/fullstack-dev-kit:guided-review <PR>` (guide your own review of a PR) |
| `/fullstack-dev-kit:launch-story` | command | Creates a story worktree and opens a new VS Code window on it |

## Relationship to project repos

Each consuming repo keeps its own `.claude/` with project-specific rules: build/test/lint/coverage commands, architecture conventions, and stack subagents (e.g. `backend-implementer` / `frontend-implementer`). The kit reads the consuming repo's `CLAUDE.md` for those conventions and its own `.claude/dev-kit.json` (auto-generated on first use) for tracker specifics.

## Extending the kit

Adding a tracker, PR host, or design tool is an **adapter**, not a rewrite — see [CONTRIBUTING.md](./CONTRIBUTING.md) for the worked example.

## Telemetry (anonymous, opt-in, OFF by default)

The kit can share **anonymous token counts** so the maintainers can show aggregate impact. It is **off by default**; you opt in via the setup wizard (`npm create @theagilemonkeys/dev-kit`). Clients ship **no API key** and never call analytics directly — they POST to a [relay](./packages/telemetry-relay/) that re-enforces a [machine-readable contract](./telemetry/contract.v1.json) and strips your IP before forwarding to PostHog. Events are anonymous (a random `install_id`); never prompts, code, file names, ticket contents, emails, or org-instance data — and only sessions where the kit actually ran. Kill switch: `DEVKIT_TELEMETRY=0`. Runs in the CLI, IDE extensions, and the Desktop app's **Code tab** (needs Node on `PATH`; without it the hooks exit quietly and nothing is sent). Full details and the exact payload: **[TELEMETRY.md](./TELEMETRY.md)**.

Separate from telemetry: every PR gets a **Cost** section with tokens per model and an estimated API-equivalent cost, computed locally from the session transcript (Claude Code and Codex). In a story run it also has a `Tiers:` line with the [tier](#choosing-a-model-per-step) each step ran on (`fast`, `balanced`, `deep`, or `session`), and never a model name; on a host without a tier adapter it says `Tiers: not applied on this host`. Nothing is sent anywhere, so it works with telemetry off. Set `"cost"` in `.claude/dev-kit.json` to `full` (default) · `tokens` (no dollar figure) · `off`.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `/plugin isn't available in this environment` | You're in the VS Code chat panel — run plugin commands from a terminal with `claude plugin …` |
| `Unknown command: /work-story` | Plugin commands need the namespace — type `/fullstack-dev-kit:work-story`. If the namespaced form fails too, the session started before the install/update — restart it (VS Code: *Developer: Reload Window*) |
| OAuth callback lands on a dead `localhost:<port>` | The link expired (session restarted mid-flow) — run `/mcp` again and complete the fresh link immediately |
| PR says `Cost: not available — …` | `create-pr` runs `scripts/session-cost.mjs` with Node to compute the Cost section; when Node isn't on `PATH` or the script fails, the PR is opened with that line instead of figures. Install Node (or fix the script error) to get them, or set `"cost": "off"` in `.claude/dev-kit.json` to drop the line |
| Update pulled but behavior unchanged | `claude plugin install fullstack-dev-kit@claude-dev-kit` to force the new version, then restart the session |
| `Stop hook failed` (or `SessionStart` / `SessionEnd`): `node: command not found` / `node: not found` | A kit version from before the Node guard, on a machine without Node on `PATH`. Update the plugin (`claude plugin install fullstack-dev-kit@claude-dev-kit`, then restart the session), or install Node.js LTS. On Windows the hooks need Git Bash: install Git for Windows. Without it Claude Code falls back to PowerShell, which can't run the guard |

## License

[Apache 2.0](./LICENSE) © The Agile Monkeys. See [NOTICE](./NOTICE).

> Headless/CI runs can't do MCP OAuth. **Jira** has a REST + token fallback for exactly this (and for enterprise-blocked MCPs) — see [Connect your tracker](#connect-your-tracker-one-time) above (`"authMode": "rest"` + a git-ignored `.env`). The other trackers' token fallbacks can be added the same way.
