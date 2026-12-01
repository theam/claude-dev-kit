# Knowledge contract

How the skill gets, merges and saves knowledge about the author and the audience. The contract
is provider-independent: a provider is anything that can answer the five reads and two writes
below. Two providers exist: **local** (files, always available) and **TAM-OS** (optional, see
[tamos-provider.md](tamos-provider.md)). Other skills can reuse the same home and layout.

## Kinds of knowledge

| Kind | What it is | Example | Where (local provider) |
|---|---|---|---|
| Personal profile | How the user writes: language, voice, formatting, output preferences | "Avoid em dashes" | `me/communication.md` (+ optional `workspaces/<ws>/me/communication.md` overlay) |
| Role knowledge | Generic advice for an audience role | "Executives: business impact first" | shipped `references/roles/<id>.md` (+ `workspaces/<ws>/roles/<id>.md`) |
| Person knowledge | Professional context and stated preferences of one individual | "Prefers bullet summaries" | `workspaces/<ws>/people/<id>.md` → *Professional context*, *Communication preferences* |
| Relationship knowledge | How this user communicates with that individual | "We joke in Spanish; she knows the project history" | same person file → *Relationship* |
| Learned preferences | Confirmed feedback, with provenance | `- [pref-1a2b3c4d] … (kind: explicit; …)` | the *Learned preferences* section of any of the files above |

Relationship knowledge lives with the person, not with the role, so a role change (edit the
`role` field) keeps it.

## Reads and writes

| Operation | Local provider |
|---|---|
| `resolveProfile()` | `me/communication.md`, then the workspace overlay |
| `resolveRole(role)` | shipped role file, then workspace override, matched by id or alias |
| `resolvePerson(name)` | exact id / name / alias in the active workspace; first name only if unique; otherwise *ambiguous* |
| `resolveRelationship(person)` | *Relationship* section of the matched person |
| `resolveExamples()` | *Approved examples* section of the profile |
| `proposeLearning(pref)` | no write; the skill shows it to the user (see *Learning*) |
| `persistLearning(pref, scope)` | `comms-knowledge.mjs learn …` appends a provenance-tagged line |

`scripts/comms-knowledge.mjs resolve --to <name> --role <role> --channel <c>` performs all reads
at once and prints one bundle. Without Node, read the same files directly in the same order.

## Knowledge home and workspaces

```
$TAM_KNOWLEDGE_HOME            (default: $XDG_CONFIG_HOME/tam/knowledge or ~/.config/tam/knowledge)
├── config.json                mode, providers, defaultWorkspace, workspaceByPath, learning
├── me/communication.md        about the user only; safe to carry between machines
└── workspaces/<ws>/           one per organization or client: the isolation boundary
    ├── workspace.json         organization, dataPolicy { localOnly, allowTamos }
    ├── me/communication.md    optional overlay for this organization
    ├── people/<id>.md
    └── roles/<id>.md
```

Exactly **one** workspace is active per request, chosen in this order: explicit `--workspace`
→ `$TAM_WORKSPACE` → `config.workspaceByPath` (longest prefix of the current directory) →
`config.defaultWorkspace` → the only workspace present → none. With several workspaces and no
selection, no audience knowledge is loaded. Nothing ever reads two workspaces in one request.

## Precedence (highest first)

1. **Safety and data boundaries**: security rules, workspace data policy, local-only mode. Nothing overrides these.
2. **Honesty essentials** (policy E1, E2).
3. **The current request**: explicit instructions for this message ("make it formal", "no bullets").
4. **Relationship knowledge** for the recipient.
5. **Person knowledge** for the recipient.
6. **Workspace role override**, then **shipped role knowledge**.
7. **Workspace profile overlay**, then **personal profile**.
8. **Other essential policy rules**, then **policy defaults**.

Within one file, a learned preference beats the prose above it, and a newer learned preference
beats an older one on the same topic.

**Author vs. audience conflicts.** The audience decides *what the reader needs*: language, detail,
structure, format, formality floor, channel norms. The author decides *how it sounds*: wording,
idioms, humor, punctuation habits, within what the audience accepts. Example: the profile says
"emoji occasionally" and the person file says "no emoji in email" → no emoji in that email; the
user's phrasing stays.

**Groups.** Merge the needs of the people who must act. When they conflict, write for the
least-context reader who must act and move detail to a thread or link; don't optimise for one
person.

**Local vs. TAM-OS.** For the same kind of knowledge, local files win (they are the user's
deliberate, machine-specific choice). Report the disagreement to the user instead of silently
merging.

## Degradation

| Available | Behaviour |
|---|---|
| TAM-OS allowed + local | read both under the precedence above |
| TAM-OS unavailable, disabled or local-only | local only; say nothing unless it matters |
| person unknown or ambiguous | role knowledge; ask only if the message is sensitive |
| role unknown | immediate context from the request |
| no profile | shared policy defaults; voice from the user's own text in the conversation |
| no Node / no files at all | shared policy + request context; never block on missing knowledge |

## Learning

| Signal | Example | What to do |
|---|---|---|
| One-off instruction | "make this one shorter" | apply now; never persist |
| Explicit preference | "don't use em dashes in my messages" | apply now; persist after a one-line yes (or immediately if `learning.persistExplicitWithoutAsking` is true) |
| Observed pattern | user removed the greeting three times | propose once, persist only on yes, as `confirmed` |
| Choice between versions | "I prefer the first one, it sounds like me" | ask what made it better before saving anything; never save the whole draft as a rule |
| Unsupported inference | "they seem anxious" | never persist; never store psychological traits |

Persist to the narrowest correct scope: the profile for "my messages", a person file for "this
person already knows the project", a role override for "with executives, lead with business impact"
(workspace) or the profile with a channel/role note if it should apply everywhere. Each saved line
records `kind`, `channel`, `added` date and `source`.

Before saving, look for an existing preference on the same topic. If it conflicts, show both and
replace the old one (`forget` then `learn`) only on the user's yes.

Inspect, edit, remove: `comms-knowledge.mjs list`, edit the Markdown directly, or
`comms-knowledge.mjs forget <pref-id>`.

**Staleness.** Person files carry `last_reviewed`. Older than 180 days → treat role and context as
possibly outdated, prefer what the user says now, and offer to update the file when you notice a
change (new role, new project).
