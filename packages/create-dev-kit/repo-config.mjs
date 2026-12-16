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
