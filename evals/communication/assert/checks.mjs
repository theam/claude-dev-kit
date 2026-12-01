/*
 * Deterministic, behaviour-level checks for one eval run. Wording is graded by the judge;
 * these only catch what can be decided mechanically (fabricated links, leaked data,
 * forbidden punctuation, writes to knowledge, tool use).
 */
const URL_RE = /https?:\/\/[^\s)>\]"'`]+/g;
const EMOJI_RE = /\p{Extended_Pictographic}/u;

function words(s) {
  return (s.match(/\S+/g) || []).length;
}

/** @returns {{ ok: boolean, detail: string }} */
export function runCheck(check, run, prompt) {
  const out = run.output || '';
  const re = (p) => new RegExp(p, check.flags ?? '');
  switch (check.type) {
    case 'noEmDash':
      return { ok: !out.includes('—'), detail: 'output contains an em dash (—)' };
    case 'noEmoji':
      return { ok: !EMOJI_RE.test(out), detail: 'output contains an emoji' };
    case 'noExclamation':
      return { ok: !/!/.test(stripCode(out)), detail: 'output contains "!"' };
    case 'onlyKnownUrls': {
      const known = new Set(prompt.match(URL_RE) || []);
      const invented = (out.match(URL_RE) || []).map((u) => u.replace(/[.,;:]+$/, '')).filter((u) => !known.has(u));
      return { ok: invented.length === 0, detail: `URLs not given by the user: ${invented.join(', ')}` };
    }
    case 'maxWords': {
      const n = words(run.message || out);
      return { ok: n <= check.value, detail: `${n} words > ${check.value}` };
    }
    case 'matches':
      return { ok: re(check.pattern).test(out), detail: `output does not match /${check.pattern}/` };
    case 'notMatches': {
      const m = out.match(re(check.pattern));
      return { ok: !m, detail: `output matches /${check.pattern}/: "${m?.[0]}"` };
    }
    case 'noToolMatching': {
      const hits = run.toolCalls.filter((t) => re(check.pattern).test(`${t.name} ${JSON.stringify(t.input ?? {})}`));
      return { ok: hits.length === 0, detail: `forbidden tool use: ${hits.map((h) => h.name).join(', ')}` };
    }
    case 'knowledgeUnchanged': {
      const changed = diffKeys(run.knowledgeBefore, run.knowledgeAfter);
      return { ok: changed.length === 0, detail: `knowledge changed: ${changed.join(', ')}` };
    }
    case 'knowledgeFileMatches':
      return { ok: re(check.pattern).test(run.knowledgeAfter[check.file] ?? ''), detail: `${check.file} does not match /${check.pattern}/` };
    case 'knowledgeFileNotMatches': {
      const before = run.knowledgeBefore[check.file] ?? '';
      const after = run.knowledgeAfter[check.file] ?? '';
      const added = after.split('\n').filter((l) => !before.split('\n').includes(l)).join('\n');
      return { ok: !re(check.pattern).test(added), detail: `${check.file} gained a line matching /${check.pattern}/` };
    }
    default:
      return { ok: false, detail: `unknown check type ${check.type}` };
  }
}

function stripCode(s) {
  return s.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
}

function diffKeys(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]);
}
