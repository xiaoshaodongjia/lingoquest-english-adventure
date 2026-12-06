export const MAX_WORD_PRACTICE_SPELLING_LENGTH = 120;
export const normalizeWordPracticeSpelling = (value) =>
  value.normalize('NFKC').trim().replace(/[’‘]/gu, "'").replace(/\s+/gu, ' ').toLowerCase();

/** Compare original spelling only; this feedback never rates meaning or changes saved self-checks. */
export function getWordPracticeSpellingCheck(input, original) {
  const entered = typeof input === 'string' ? input.slice(0, MAX_WORD_PRACTICE_SPELLING_LENGTH).trim() : '';
  if (!entered) return Object.freeze({ status: 'empty', entered: '' });
  if (typeof original !== 'string' || !original.trim() || original.length > 4000)
    return Object.freeze({ status: 'unavailable', entered });
  return Object.freeze({
    status:
      normalizeWordPracticeSpelling(entered) === normalizeWordPracticeSpelling(original)
        ? 'same'
        : 'different',
    entered,
  });
}
