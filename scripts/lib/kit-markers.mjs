/*
 * kit-markers — how telemetry decides whether a session used the kit.
 *
 * A session is reported only when its transcript mentions one of these names: the
 * plugin itself, or any skill, agent, or command it ships. Hosts that invoke skills
 * without the plugin prefix (Codex, portable: `$guided-review`) only match on the
 * bare name, so every component must be listed. scripts/telemetry-markers.test.mjs
 * fails when one is missing or stale.
 *
 * The match only decides WHETHER a session is counted. Nothing from the transcript
 * is sent (see TELEMETRY.md).
 */
export const KIT_MARKERS = [
  'fullstack-dev-kit', 'work-story', 'launch-story', 'coding-agent',
  'coverage-check', 'coverage-guardian', 'issue-fetch', 'issue-update',
  'e2e-generate', 'e2e-author', 'pr-review', 'pr-reviewer', 'pr-fixer',
  'fix-pr', 'create-pr', 'security-reviewer', 'figma-fetch', 'dev-kit-setup',
  'guided-review', 'knowledge-base', 'follow-ups',
  'plan-backlog', 'backlog-planner', 'plan-definition', 'plan-definer',
  'delegate-backlog', 'backlog-delegator',
];

/** True when the text mentions any kit component. */
export const mentionsKit = (text) => KIT_MARKERS.some((m) => text.includes(m));
