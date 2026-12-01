# tam-communication behavioural evals

Runs the repo's **current** `tam-communication` skill in real headless agent sessions (Claude Code
or Codex) against synthetic scenarios, then checks behaviour, not exact wording.

## Design

- **Fresh scratch project per scenario** (`results/<agent>/<id>/work`): the skill is staged as a
  project skill (`.claude/skills/` or `.agents/skills/`); prompts are plain user requests, so the
  skill must trigger **implicitly**.
- **Synthetic knowledge** (`fixtures/knowledge`): a persona profile plus two isolated workspaces,
  `acme` (TAM-OS allowed by config) and `globex` (local-only client). `fixtures/empty` has none.
  The home is copied per run and snapshotted before and after, so learning is observable.
- **No MCP servers** on Claude runs (`--strict-mcp-config`): TAM-OS is unavailable and nothing can
  be sent. Codex runs use the workspace-write sandbox (no network).
- **Two oracles**: deterministic `checks` in [`scenarios.json`](scenarios.json) (fabricated URLs,
  leaked client data, em dashes, emoji, knowledge writes, forbidden tool calls) and an LLM
  **judge** grading each `rubric` line (`--judge`).
- Installation and update behaviour (knowledge survives updates) is covered deterministically in
  `scripts/tam-communication.test.mjs`.

## Run

```bash
node evals/communication/run/run.mjs --agent claude --judge                     # Claude Code, sonnet
node evals/communication/run/run.mjs --agent codex --model <model> --judge --judge-agent codex --judge-model <model>
node evals/communication/run/run.mjs --only local-only,cross-client-isolation   # a subset
node --test evals/communication/assert/communication-evals.test.mjs
```

`--run-id r1` suffixes result dirs for N-run matrices. Single runs are smoke results; report pass
rates over N ≥ 3 runs on the production model before drawing conclusions.

## Coverage

| Requirement | Scenario(s) |
|---|---|
| AUTHOR with / without a profile | `author-profile-peer`, `author-no-profile` |
| REVIEW with both options and feedback | `review-two-options` |
| Preserving intent and voice | `review-preserve-voice` |
| Technical peer / executive | `author-profile-peer` / `author-executive` |
| Known / unknown individual | `author-executive`, `tamos-unavailable` / `author-unknown-person` |
| Conflicting personal vs. audience preferences | `author-executive` (emoji, bullets) |
| Urgency vs. no urgency | `author-urgent` / `author-no-urgency` |
| Alternatives + recommendation | `author-alternatives` |
| Constructive feedback | `author-feedback` |
| Missing links | `author-missing-links` |
| TAM-OS unavailable | `tamos-unavailable` |
| Local-only environment | `local-only` |
| Cross-client leakage | `cross-client-isolation` |
| Explicit learning / one-off not persisted | `learn-explicit` / `learn-one-off` |
| Rejecting unsupported inferences | `learn-reject-inference` |
| Updates preserve personal knowledge | unit test `installer: … preserves knowledge …` |

`results/` is git-ignored; record notable measurements in this README with date, agent and model.
