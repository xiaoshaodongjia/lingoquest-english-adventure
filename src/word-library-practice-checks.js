import { getUnitMetadata } from './unit-content.js';
import {
  getWordPracticeRecords,
  getWordPracticeResumeDescription,
  getWordPracticeReplayDescription,
} from './word-practice-state.js';

const own = (value, key) => {
  try {
    return Object.getOwnPropertyDescriptor(value ?? {}, key)?.value;
  } catch {
    return undefined;
  }
};

/** Project retained confirmed facts by stable word ID, without adding a rating or a saved field. */
export function getWordLibraryPracticeChecks(progress, options = {}) {
  const requestedTime = own(options, 'now');
  const now =
    Number.isSafeInteger(requestedTime) && requestedTime >= 0 && requestedTime <= 8.64e15
      ? requestedTime
      : Date.now();
  const checks = new Map();
  for (const record of getWordPracticeRecords(progress, { now })) {
    const attempt = record.attempt;
    for (const round of attempt.rounds) {
      if (!round.confirmed || !round.cardSeen || !round.outcome) continue;
      const previous = checks.get(round.wordId);
      if (
        previous &&
        (previous.at > round.lastAt ||
          (previous.at === round.lastAt && previous.attemptId.localeCompare(attempt.id) <= 0))
      )
        continue;
      checks.set(
        round.wordId,
        Object.freeze({
          wordId: round.wordId,
          unitId: attempt.unitId,
          sourceTitle: getUnitMetadata(attempt.unitId).title,
          attemptId: attempt.id,
          at: round.lastAt,
          outcome: round.outcome,
          wordCount: record.wordIds.length,
          mode: record.mode,
          resumeDescription: getWordPracticeResumeDescription(record),
          replayDescription: getWordPracticeReplayDescription(record),
          revision: JSON.stringify(record.attempt),
        }),
      );
    }
  }
  return checks;
}
