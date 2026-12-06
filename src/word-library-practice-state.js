import { getLearnedWord } from './word-library-state.js';
import { getWordLibraryPracticeChecks } from './word-library-practice-checks.js';
import {
  getWordPracticeTargets,
  getWordPracticeContinuation,
  sanitizeWordPracticeProgress,
  getWordPracticeRecordPractice,
} from './word-practice-state.js';

const own = (value, key) => {
  try {
    return Object.getOwnPropertyDescriptor(value ?? {}, key)?.value;
  } catch {
    return undefined;
  }
};

/** A library practice uses the learner's actual source course, including words not yet due. */
export function getLearnedWordPracticeTarget(progress, index, wordId, options = {}) {
  if (typeof wordId !== 'string') return null;
  try {
    const now = Object.getOwnPropertyDescriptor(options ?? {}, 'now')?.value;
    const entry = getLearnedWord(progress, index, wordId, { now });
    if (!entry) return null;
    const wordIds = getWordPracticeTargets(entry.sourceUnitId, [entry.id]);
    if (wordIds.length !== 1) return null;
    return Object.freeze({
      unitId: entry.sourceUnitId,
      wordId: entry.id,
      wordIds: Object.freeze(wordIds),
      introducedAt: entry.introducedAt,
    });
  } catch {
    return null;
  }
}

/** A retained check links its complete original attempt while preserving the learned card's source. */
export function getLearnedWordCheckPractice(progress, index, wordId, practiceProgress, options = {}) {
  if (typeof wordId !== 'string') return null;
  try {
    const requestedTime = own(options, 'now');
    const now =
      Number.isSafeInteger(requestedTime) && requestedTime >= 0 && requestedTime <= 8.64e15 - 14 * 86400000
        ? requestedTime
        : Date.now();
    const entry = getLearnedWord(progress, index, wordId, { now });
    if (!entry) return null;
    const check = getWordLibraryPracticeChecks(practiceProgress, { now }).get(wordId);
    if (!check) return null;
    const record = getWordPracticeRecordPractice(practiceProgress, check.attemptId, { now });
    if (
      !record ||
      record.unitId !== check.unitId ||
      !record.wordIds.includes(entry.id) ||
      JSON.stringify(record.attempt) !== check.revision
    )
      return null;
    return Object.freeze({
      wordId: entry.id,
      sourceUnitId: entry.sourceUnitId,
      introducedAt: entry.introducedAt,
      check,
      record,
    });
  } catch {
    return null;
  }
}

/** Resume only this source's complete one-card scope; never clip a larger original practice. */
export function getLearnedWordPracticeContinuation(progress, target, options = {}) {
  const unitId = own(target, 'unitId'),
    wordId = own(target, 'wordId'),
    wordIds = own(target, 'wordIds');
  try {
    if (
      typeof unitId !== 'string' ||
      typeof wordId !== 'string' ||
      !Array.isArray(wordIds) ||
      own(wordIds, 'length') !== 1 ||
      own(wordIds, '0') !== wordId ||
      getWordPracticeTargets(unitId, wordIds).length !== 1
    )
      return null;
    const attempts = sanitizeWordPracticeProgress(progress).attempts.filter(
      (attempt) => attempt.unitId === unitId && attempt.wordIds.length === 1 && attempt.wordIds[0] === wordId,
    );
    return getWordPracticeContinuation({ version: 1, attempts }, unitId, options);
  } catch {
    return null;
  }
}
