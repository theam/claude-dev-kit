# tam-communication

A skill in the **fullstack-dev-kit** plugin, for **Claude Code** and **Codex**, that writes and reviews workplace messages so
they sound like you, follow The Agile Monkeys' async communication practices, and fit the reader.

- **AUTHOR**: "Tell my manager that…", "Draft a Slack message about…" → one ready-to-send message
  in your voice. It never sends anything.
- **REVIEW**: "Can you check this before I send it?" → a natural fix, a recommended version, and
  brief feedback that helps you improve your English and your communication.
- **LEARN**: "Don't use em dashes in my messages" → saved to your profile after you confirm.

It works with no setup and no network. Personalisation and audience knowledge are optional local
files that live **outside** the plugin, so updates never touch them. TAM-OS adds company context
when it's connected and allowed, but is never required.

Each proposed message is shown in its own copyable block, with feedback outside the block. If you
ask for the chosen version to be placed in a supported target, the skill can create an **unsent
draft** there. It never uses a send or post action as a draft workaround.

## Contents

| Path | What it is |
|---|---|
| `SKILL.md` | The skill: modes, knowledge resolution, learning |
| `references/policy.md` | Shared communication policy: essentials vs. configurable defaults |
| `references/roles/` | Generic role knowledge (engineer, manager, executive, client…) |
| `references/knowledge-contract.md` | Provider contract, layout, precedence, degradation, learning rules |
| `references/tamos-provider.md` | Optional TAM-OS adapter (experimental) |
| `references/security.md` | Data boundaries for client machines and restricted environments |
| `references/templates/` | Profile, person and role templates |
| `scripts/comms-knowledge.mjs` | Local provider CLI (zero dependencies, Node ≥ 18) |
| `../../scripts/install-tam-communication.mjs` | Standalone installer for dotfiles setups (repo checkout only) |

## Install

It ships with the **fullstack-dev-kit** plugin. If you already have the kit, you already have it.
Pick **one** method per agent; the plugin plus a standalone copy shows the skill twice.

### Claude Code (plugin)

```bash
claude plugin marketplace add theam/claude-dev-kit
claude plugin install fullstack-dev-kit@claude-dev-kit
```

### Codex (plugin)

```bash
codex plugin marketplace add theam/claude-dev-kit
codex plugin add fullstack-dev-kit@claude-dev-kit
```

### Dotfiles / standalone skill (both agents, without the rest of the kit)

Pin a checkout of this repo (a git submodule in your dotfiles works well) and run:

```bash
node <checkout>/scripts/install-tam-communication.mjs            # copies to both agents
node <checkout>/scripts/install-tam-communication.mjs --link     # symlinks; updates arrive with git pull
node <checkout>/scripts/install-tam-communication.mjs --agents codex
```

It installs to `~/.claude/skills/tam-communication` and `~/.agents/skills/tam-communication`. It's
idempotent, refuses to replace a directory it didn't create, and never reads or writes your
knowledge home.

## Verify discovery

Start a **new** session (skills load at session start), then:

- Claude Code: ask *"What skills do you have for writing messages?"*, or type `/` and look for
  `tam-communication` (the plugin shows it as `/fullstack-dev-kit:tam-communication`).
- Codex: type `$` or run `/skills` and look for `tam-communication`.

File presence is not proof; check that the agent lists or uses the skill.

## Invoke

- **Explicitly**: Claude Code `/fullstack-dev-kit:tam-communication draft a note to…` (plugin) or
  `/tam-communication …` (standalone); Codex `$tam-communication …`.
- **Implicitly**: just ask ("write a Slack message to Sam about…", "fix my English in this email").
  Both agents match the request against the skill's description and load it on their own. To turn
  implicit use off in Codex, set `policy.allow_implicit_invocation: false` in
  `skills/tam-communication/agents/openai.yaml` of your copy.

## Update

- Claude Code plugin: `claude plugin marketplace update claude-dev-kit` (or enable auto-update).
- Codex plugin: `codex plugin marketplace upgrade`.
- Dotfiles: `git pull` (with `--link`) or `git pull` + rerun `install-tam-communication.mjs`.

Updates replace only the skill. Your knowledge home is never modified.

## Personalise

Knowledge lives in `$TAM_KNOWLEDGE_HOME`, by default `~/.config/tam/knowledge` (or
`$XDG_CONFIG_HOME/tam/knowledge`). Create it:

```bash
K=<skill-dir>/scripts/comms-knowledge.mjs        # e.g. ~/.claude/skills/tam-communication/scripts/comms-knowledge.mjs
node $K init                                      # config.json + me/communication.md
node $K init --workspace tam --organization "The Agile Monkeys" --allow-tamos
node $K init --workspace client-x --organization "Client X" --local-only
node $K add-person --workspace tam --id ana-gil --name "Ana Gil" --role engineering-manager --aliases "Ana,@agil"
node $K resolve --to "Ana" --channel slack        # what the skill will see
node $K list                                      # learned preferences, with ids
node $K forget pref-1a2b3c4d
node $K doctor                                    # paths, mode, identity collisions
```

### Personal profile (`me/communication.md`)

Versioned Markdown (`schema: tam-knowledge/communication-profile@1`) with optional sections:
language and regional variant, voice and tone, formality, formatting, punctuation, emoji, preferred
structures, expressions to keep, expressions to avoid, AUTHOR/REVIEW output preferences, channels,
approved examples, learned preferences. See `references/templates/communication-profile.md`.

This file is about **you only**, so it can live in your dotfiles and follow you between machines.
Never put other people, client material or secrets in it.

### Audience knowledge (`workspaces/<ws>/`)

A **workspace** is an isolation boundary: one per organization or client. Each holds
`people/<id>.md` (professional context, stated preferences, and your relationship with them),
optional `roles/<id>.md` overrides, an optional `me/communication.md` overlay, and
`workspace.json` with its data policy. Person files carry `aliases`, `role`, `confidence`,
`source`, `last_reviewed` and `access`. A role change keeps the relationship notes.

Only one workspace is active per request: `--workspace`, then `$TAM_WORKSPACE`, then
`config.workspaceByPath` (e.g. `{"~/code/client-x": "client-x"}`), then `config.defaultWorkspace`.
Workspaces are machine-local: don't sync them to machines that shouldn't have them.

### Learning

The skill applies feedback immediately and saves it only when it's a lasting preference **and** you
confirm (or you set `learning.persistExplicitWithoutAsking: true` in `config.json`). Observed
patterns are proposed, never saved silently; one-off instructions and guesses about people are
never saved. Each saved line records its kind, channel, date and source. Edit or delete anything
by hand at any time.

## Knowledge providers

| Provider | When | Configure |
|---|---|---|
| Local files | always | nothing |
| TAM-OS (experimental) | `config.providers` includes `"tamos"`, the workspace has `dataPolicy.allowTamos: true`, not local-only, and TAM-OS MCP tools are connected | see `references/tamos-provider.md` |

Local files win over TAM-OS for the same kind of knowledge. TAM-OS writes are limited to your own
profile, opt-in and confirmed; person and client knowledge is never written to TAM-OS.

## Local-only mode (client machines)

Any of these makes the skill use local files only, with no TAM-OS or network lookups:

- `export TAM_KNOWLEDGE_LOCAL_ONLY=1`
- `"mode": "local-only"` in `config.json`
- `"dataPolicy": { "localOnly": true }` in the workspace's `workspace.json`

On a client machine, create only that client's workspace there. The skill never reads another
workspace, never uploads client information, and sends no telemetry. See `references/security.md`.

## Uninstall

- The skill goes away with the plugin (`claude plugin uninstall fullstack-dev-kit@claude-dev-kit`,
  `codex plugin remove fullstack-dev-kit@claude-dev-kit`). To keep the kit but not invoke this
  skill implicitly in Codex, set `allow_implicit_invocation: false` in `agents/openai.yaml`.
- Standalone: `node <checkout>/scripts/install-tam-communication.mjs --uninstall`

Your knowledge home stays. Delete `~/.config/tam/knowledge` yourself only if you want to lose it.

## Develop and evaluate

- Unit tests (CI): `node --test scripts/tam-communication.test.mjs` from the repo root.
- Behavioural evals: [`evals/communication/`](../../evals/communication/README.md).
- Ships via the kit's normal release: it reaches users when the kit version is bumped and rebuilt.
