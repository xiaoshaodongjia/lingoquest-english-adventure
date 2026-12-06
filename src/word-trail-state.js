import { UNIT_CATALOGUE, UNIT_WORD_LABELS } from './unit-content.js';
import {
  sanitizeUnitReviewProgress,
  getUnitWordReviewHistory,
  getDueUnitWordReviews,
  MAX_UNIT_REVIEW_WORDS,
  MAX_UNIT_REVIEW_HISTORY,
} from './unit-review-state.js';

const units = new Map(UNIT_CATALOGUE.map((unit) => [unit.id, unit]));
const MAX_TIME = 8.64e15 - 14 * 86400000;
const own = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
export const WORD_TRAIL_PAGE_SIZE = 6;

/** The trail shows retained detail and the known last summary, never inferred earlier reviews. */
export function getWordTrailModel(progress, wordId, options = {}) {
  if (typeof wordId !== 'string' || !Object.hasOwn(UNIT_WORD_LABELS, wordId)) return null;
  const requestedTime = own(options, 'now');
  const now =
    Number.isSafeInteger(requestedTime) && requestedTime >= 0 && requestedTime <= MAX_TIME
      ? requestedTime
      : Date.now();
  const clean = sanitizeUnitReviewProgress(progress),
    entry = clean.items[wordId];
  if (!entry || entry.introducedAt > now) return null;
  const source = units.get(entry.sourceUnitId);
  if (!source?.wordIds.includes(wordId)) return null;
  const records = getUnitWordReviewHistory(clean, now)
    .filter((record) => record.wordId === wordId)
    .map((record) => Object.freeze({ ...record, sourceTitle: units.get(record.sourceUnitId).title }));
  const pageCount = Math.max(1, Math.ceil(records.length / WORD_TRAIL_PAGE_SIZE));
  const requestedPage = own(options, 'page');
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pageCount) : 1;
  const retainedCount = records.filter((record) => record.retained).length;
  return Object.freeze({
    now,
    wordId,
    english: UNIT_WORD_LABELS[wordId],
    sourceUnitId: source.id,
    sourceTitle: source.title,
    introducedAt: entry.introducedAt,
    dueAt: entry.dueAt,
    due: getDueUnitWordReviews(clean, now, { limit: MAX_UNIT_REVIEW_WORDS }).some(
      (record) => record.wordId === wordId,
    ),
    latest: records[0] ?? null,
    page,
    pageCount,
    pageSize: WORD_TRAIL_PAGE_SIZE,
    totalCount: records.length,
    retainedCount,
    summaryCount: records.length - retainedCount,
    supportedCount: records.filter((record) => record.outcome === 'supported').length,
    recalledCount: records.filter((record) => record.outcome === 'recalled').length,
    coverage: retainedCount ? 'details' : records.length ? 'last-summary' : 'none',
    globalDetailLimit: MAX_UNIT_REVIEW_HISTORY,
    items: Object.freeze(records.slice((page - 1) * WORD_TRAIL_PAGE_SIZE, page * WORD_TRAIL_PAGE_SIZE)),
  });
}
