import { getWordPracticeWordEntry } from './word-practice-word-entry.js';

/** Full-example entry is independent of optional sentence segmentation. */
export function getWordPracticeExampleEntry(unitId, word) {
  const card = getWordPracticeWordEntry(unitId, word);
  return card ? Object.freeze({ ...card, start: 0, end: card.example.length, text: card.example }) : null;
}

/** A reload must preserve the whole original card and untrimmed example bytes. */
export function resolveWordPracticeExampleEntry(entry, unitId, word) {
  if (!entry || entry.unitId !== unitId || entry.wordId !== word?.id) return null;
  const current = getWordPracticeExampleEntry(unitId, word);
  return current && Object.keys(current).every((key) => current[key] === entry[key]) ? current : null;
}
