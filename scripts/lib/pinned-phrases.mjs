import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);

export function readPhraseAssertions(
  relativePath,
  { collapseWhitespace = false, phraseLabel = 'guardrail phrase' } = {},
) {
  const lowerCaseText = readFileSync(new URL(relativePath, ROOT), 'utf8').toLowerCase();
  const text = collapseWhitespace ? lowerCaseText.replace(/\s+/g, ' ') : lowerCaseText;

  return (...phrases) => {
    for (const phrase of phrases) {
      assert.ok(
        text.includes(phrase),
        `${relativePath} is missing the ${phraseLabel} ${JSON.stringify(phrase)}`,
      );
    }
  };
}
