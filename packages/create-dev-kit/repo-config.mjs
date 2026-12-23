export const TRACKER_OPTIONS = { 1: 'jira', 2: 'linear', 3: 'github', 4: 'azure', 5: null };
export const PR_HOST_OPTIONS = { 1: 'github', 2: 'bitbucket', 3: 'gitlab', 4: null };

export function selectOption(options, answer, fallback) {
  return Object.hasOwn(options, answer) ? options[answer] : fallback;
}

export function mergeRepoConfig(current, { tracker, prHost, ...patch }) {
  const next = { ...current, ...patch };
  if (tracker === null) delete next.tracker;
  else if (current?.tracker?.type !== tracker) next.tracker = { type: tracker };

  if (prHost === null) delete next.prHost;
  else next.prHost = prHost;

  return next;
}
