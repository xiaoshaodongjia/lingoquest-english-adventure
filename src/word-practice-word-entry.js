/** Direct word listening keeps the complete original card only in this page session. */
export function getWordPracticeWordEntry(unitId, word) {
  if (
    typeof unitId !== 'string' ||
    !unitId ||
    !['id', 'english', 'translation', 'example', 'exampleTranslation'].every(
      (key) => typeof word?.[key] === 'string' && word[key].trim(),
    )
  )
    return null;
  return Object.freeze({
    unitId,
    wordId: word.id,
    english: word.english,
    translation: word.translation,
    example: word.example,
    exampleTranslation: word.exampleTranslation,
  });
}

/** Loading must recover all original bytes, including this course's own example. */
export function resolveWordPracticeWordEntry(entry, unitId, word) {
  if (!entry || entry.unitId !== unitId || entry.wordId !== word?.id) return null;
  const current = getWordPracticeWordEntry(unitId, word);
  return current && Object.keys(current).every((key) => current[key] === entry[key]) ? current : null;
}
