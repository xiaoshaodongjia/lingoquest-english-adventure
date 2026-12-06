import { UNIT_CATALOGUE, UNIT_RECORD_INFO } from './unit-content.js';
import { sanitizeUnitProgress } from './unit-state.js';

const DAY_MS = 86400000;
const MAX_TIME = 8.64e15 - 14 * DAY_MS;
const MAX_DEPTH = 8;
const MAX_RECALLS = 100000;
export const MAX_UNIT_REVIEW_HISTORY = 150;
const SUCCESS_INTERVALS = [3, 7, 14];
const INTERVALS = [1, ...SUCCESS_INTERVALS];
const units = new Map(UNIT_CATALOGUE.map((unit) => [unit.id, unit]));
const wordIds = [...new Set(UNIT_CATALOGUE.flatMap((unit) => unit.wordIds))].sort();
export const MAX_UNIT_REVIEW_WORDS = wordIds.length;
const MAX_WORDS = MAX_UNIT_REVIEW_WORDS;
const MAX_KEYS = Math.max(2000, MAX_WORDS + 1);
const MAX_NODES = Math.max(25000, MAX_WORDS * 12 + MAX_UNIT_REVIEW_HISTORY * 10 + 1000);
const knownWords = new Set(wordIds);
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_TIME;
const safeId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const clockTime = (value) => (isTime(value) ? value : Date.now());
const dayOf = (time) => {
  const parts = Object.fromEntries(
    dayFormatter.formatToParts(new Date(time)).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const intervalAfterRecall = (intervalDays) =>
  SUCCESS_INTERVALS[Math.min(INTERVALS.indexOf(intervalDays), SUCCESS_INTERVALS.length - 1)];

/** Inspect data descriptors only; backups must never execute getters or retain foreign prototypes. */
function plainCopy(input, requireComplete = false) {
  const visited = new WeakSet();
  let nodes = 0;
  function bounded(value, depth = 0) {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) {
      if (requireComplete) throw new RangeError('unit-review-data-limit');
      return null;
    }
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      if (value.length <= 160) return value;
      if (requireComplete) throw new RangeError('unit-review-data-limit');
      return null;
    }
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'object' || visited.has(value)) return null;
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return null;
    visited.add(value);
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Object.keys(descriptors);
    if (keys.length > MAX_KEYS && requireComplete) throw new RangeError('unit-review-data-limit');
    const out = Array.isArray(value) ? [] : Object.create(null);
    if (Array.isArray(value)) {
      const length = descriptors.length?.value ?? 0;
      if (length > MAX_KEYS && requireComplete) throw new RangeError('unit-review-data-limit');
      for (let index = 0; index < Math.min(length, MAX_KEYS); index += 1) {
        out.push(
          Object.hasOwn(descriptors[index] ?? {}, 'value')
            ? bounded(descriptors[index].value, depth + 1)
            : null,
        );
      }
    } else {
      for (const key of keys.slice(0, MAX_KEYS)) {
        const descriptor = descriptors[key];
        if (
          descriptor.enumerable &&
          Object.hasOwn(descriptor, 'value') &&
          !['__proto__', 'constructor', 'prototype'].includes(key)
        )
          out[key] = bounded(descriptor.value, depth + 1);
      }
    }
    visited.delete(value);
    return out;
  }
  try {
    return bounded(input);
  } catch (error) {
    if (requireComplete && error instanceof RangeError) throw error;
    return null;
  }
}

export function createUnitReviewProgress() {
  return { version: 1, items: {} };
}

function sanitizeEntry(value, wordId) {
  if (!isRecord(value)) return null;
  const source = units.get(value.sourceUnitId);
  if (
    !source?.wordIds.includes(wordId) ||
    !isTime(value.introducedAt) ||
    !isTime(value.dueAt) ||
    !INTERVALS.includes(value.intervalDays) ||
    !Number.isInteger(value.successfulRecalls) ||
    value.successfulRecalls < 0 ||
    value.successfulRecalls > MAX_RECALLS
  )
    return null;
  const lastReviewedAt = value.lastReviewedAt;
  if (lastReviewedAt === null) {
    if (
      value.intervalDays !== 1 ||
      value.successfulRecalls !== 0 ||
      value.lastOutcome !== null ||
      value.lastReviewId !== null ||
      value.dueAt !== value.introducedAt + DAY_MS
    )
      return null;
  } else if (
    !isTime(lastReviewedAt) ||
    lastReviewedAt < value.introducedAt + DAY_MS ||
    !safeId(value.lastReviewId) ||
    !['recalled', 'supported'].includes(value.lastOutcome) ||
    (value.lastOutcome === 'supported'
      ? value.intervalDays !== 1
      : value.intervalDays === 1 || value.successfulRecalls < INTERVALS.indexOf(value.intervalDays)) ||
    value.dueAt !== lastReviewedAt + value.intervalDays * DAY_MS
  )
    return null;
  return {
    sourceUnitId: source.id,
    introducedAt: value.introducedAt,
    dueAt: value.dueAt,
    intervalDays: value.intervalDays,
    successfulRecalls: value.successfulRecalls,
    lastReviewedAt,
    lastOutcome: value.lastOutcome,
    lastReviewId: value.lastReviewId,
  };
}

function reviewRecord(wordId, entry) {
  return entry?.lastReviewedAt === null || !entry
    ? null
    : {
        id: entry.lastReviewId,
        wordId,
        sourceUnitId: entry.sourceUnitId,
        at: entry.lastReviewedAt,
        outcome: entry.lastOutcome,
      };
}

const historyIdentity = (record) => `${record.wordId}:${record.id}`;
const historyDay = (record) => `${record.wordId}:${dayOf(record.at)}`;
const historyFirst = (left, right) =>
  right.at - left.at || left.wordId.localeCompare(right.wordId) || left.id.localeCompare(right.id);

function sanitizeHistory(input, items, requireComplete = false) {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    if (requireComplete) throw new RangeError('unit-review-history-invalid');
    return [];
  }
  if (input.length > MAX_UNIT_REVIEW_HISTORY && requireComplete)
    throw new RangeError('unit-review-history-limit');
  const records = [];
  const identities = new Map();
  const days = new Map();
  for (const value of input) {
    const entry = isRecord(value) && knownWords.has(value.wordId) ? items[value.wordId] : null;
    const source = isRecord(value) ? units.get(value.sourceUnitId) : null;
    if (
      !entry ||
      entry.lastReviewedAt === null ||
      !source?.wordIds.includes(value.wordId) ||
      !safeId(value.id) ||
      !isTime(value.at) ||
      value.at < entry.introducedAt + DAY_MS ||
      value.at > entry.lastReviewedAt ||
      !['recalled', 'supported'].includes(value.outcome) ||
      (value.id === entry.lastReviewId &&
        (value.at !== entry.lastReviewedAt || value.outcome !== entry.lastOutcome)) ||
      (dayOf(value.at) === dayOf(entry.lastReviewedAt) &&
        (value.id !== entry.lastReviewId ||
          value.at !== entry.lastReviewedAt ||
          value.outcome !== entry.lastOutcome))
    ) {
      if (requireComplete) throw new RangeError('unit-review-history-invalid');
      continue;
    }
    const record = {
      id: value.id,
      wordId: value.wordId,
      sourceUnitId: source.id,
      at: value.at,
      outcome: value.outcome,
    };
    const identity = historyIdentity(record);
    const date = historyDay(record);
    const previous = identities.get(identity) ?? days.get(date);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(record) && requireComplete)
        throw new RangeError('unit-review-history-conflict');
      continue;
    }
    identities.set(identity, record);
    days.set(date, record);
    records.push(record);
  }
  return records.sort(historyFirst).slice(0, MAX_UNIT_REVIEW_HISTORY);
}

function orderedProgress(items, history, requireComplete = false) {
  const ordered = {};
  let count = 0;
  for (const wordId of wordIds) {
    if (!Object.hasOwn(items, wordId)) continue;
    ordered[wordId] = items[wordId];
    if (++count >= MAX_WORDS) break;
  }
  const records = sanitizeHistory(history, ordered, requireComplete);
  return records.length ? { version: 1, items: ordered, history: records } : { version: 1, items: ordered };
}

/** Sanitation is independent of the wall clock; strict imports reject oversized sections atomically. */
export function sanitizeUnitReviewProgress(input, requireComplete = false) {
  const value = plainCopy(input, requireComplete);
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.items)) return createUnitReviewProgress();
  if (Object.keys(value.items).length > MAX_WORDS && requireComplete)
    throw new RangeError('unit-review-item-limit');
  const items = {};
  let count = 0;
  for (const wordId of wordIds) {
    if (!Object.hasOwn(value.items, wordId)) continue;
    const entry = sanitizeEntry(value.items[wordId], wordId);
    if (!entry) continue;
    items[wordId] = entry;
    if (++count >= MAX_WORDS) break;
  }
  return orderedProgress(items, value.history, requireComplete);
}

/** New materials enroll once. Replays and evicted detailed histories cannot reset existing schedules. */
export function syncUnitReviewProgress(progress, unitProgress, now = Date.now()) {
  const clean = sanitizeUnitReviewProgress(progress);
  const history = sanitizeUnitProgress(unitProgress);
  const cutoff = clockTime(now);
  const candidates = new Map();
  function offer(wordId, sourceUnitId, introducedAt) {
    if (!knownWords.has(wordId) || !isTime(introducedAt) || introducedAt > cutoff) return;
    const previous = candidates.get(wordId);
    if (
      !previous ||
      introducedAt < previous.introducedAt ||
      (introducedAt === previous.introducedAt && sourceUnitId.localeCompare(previous.sourceUnitId) < 0)
    )
      candidates.set(wordId, { sourceUnitId, introducedAt });
  }
  for (const unit of UNIT_CATALOGUE) {
    const completedAt = history.completed[unit.id]?.firstCompletedAt;
    if (!isTime(completedAt) || completedAt > cutoff) continue;
    for (const wordId of unit.wordIds) offer(wordId, unit.id, completedAt);
  }
  for (const attempt of history.attempts) {
    if (
      attempt.startedAt > cutoff ||
      (attempt.endedAt !== null && attempt.endedAt > cutoff) ||
      attempt.rounds.some((round) => round.lastAt > cutoff)
    )
      continue;
    const shown = new Set(attempt.shownWordIds);
    for (const round of attempt.rounds) {
      const info = UNIT_RECORD_INFO[round.stepId];
      if (info?.kind !== 'teach' || info.unitId !== attempt.unitId) continue;
      for (const wordId of info.taughtWordIds)
        if (shown.has(wordId)) offer(wordId, attempt.unitId, round.lastAt);
    }
  }
  for (const [wordId, source] of candidates) {
    if (Object.hasOwn(clean.items, wordId)) continue;
    clean.items[wordId] = {
      ...source,
      dueAt: source.introducedAt + DAY_MS,
      intervalDays: 1,
      successfulRecalls: 0,
      lastReviewedAt: null,
      lastOutcome: null,
      lastReviewId: null,
    };
  }
  return orderedProgress(clean.items, clean.history);
}

/** A recall is a self-report after trying first; revealed answers always schedule another supported try. */
export function recordUnitWordReview(progress, input) {
  const clean = sanitizeUnitReviewProgress(progress);
  const event = plainCopy(input);
  if (
    !isRecord(event) ||
    !knownWords.has(event.wordId) ||
    !safeId(event.id) ||
    !isTime(event.at) ||
    !['recalled', 'supported'].includes(event.outcome)
  )
    return clean;
  const previous = clean.items[event.wordId];
  if (
    !previous ||
    event.at < previous.dueAt ||
    event.id === previous.lastReviewId ||
    clean.history?.some((record) => record.wordId === event.wordId && record.id === event.id) ||
    (previous.lastReviewedAt !== null &&
      (event.at <= previous.lastReviewedAt || dayOf(event.at) === dayOf(previous.lastReviewedAt)))
  )
    return clean;
  const outcome =
    event.outcome === 'recalled' && event.attemptedBeforeReveal === true && event.usedHint === false
      ? 'recalled'
      : 'supported';
  const successfulRecalls = Math.min(
    MAX_RECALLS,
    previous.successfulRecalls + (outcome === 'recalled' ? 1 : 0),
  );
  const intervalDays = outcome === 'recalled' ? intervalAfterRecall(previous.intervalDays) : 1;
  clean.items[event.wordId] = {
    ...previous,
    dueAt: event.at + intervalDays * DAY_MS,
    intervalDays,
    successfulRecalls,
    lastReviewedAt: event.at,
    lastOutcome: outcome,
    lastReviewId: event.id,
  };
  const history = [...(clean.history ?? [])];
  const previousRecord = reviewRecord(event.wordId, previous);
  if (previousRecord) history.push(previousRecord);
  history.push(reviewRecord(event.wordId, clean.items[event.wordId]));
  return orderedProgress(clean.items, history);
}

function mergeEntry(saved, incoming) {
  if (incoming.lastReviewedAt === null) return saved;
  if (
    incoming.lastReviewId === saved.lastReviewId ||
    (saved.lastReviewedAt !== null &&
      (incoming.lastReviewedAt <= saved.lastReviewedAt ||
        dayOf(incoming.lastReviewedAt) === dayOf(saved.lastReviewedAt))) ||
    incoming.lastReviewedAt < saved.dueAt
  )
    return saved;
  const recalled = incoming.lastOutcome === 'recalled';
  const successfulRecalls = Math.min(
    MAX_RECALLS,
    Math.max(saved.successfulRecalls + (recalled ? 1 : 0), incoming.successfulRecalls),
  );
  const intervalDays = !recalled
    ? 1
    : incoming.successfulRecalls > saved.successfulRecalls
      ? incoming.intervalDays
      : intervalAfterRecall(saved.intervalDays);
  return {
    ...saved,
    dueAt: incoming.lastReviewedAt + intervalDays * DAY_MS,
    intervalDays,
    successfulRecalls,
    lastReviewedAt: incoming.lastReviewedAt,
    lastOutcome: incoming.lastOutcome,
    lastReviewId: incoming.lastReviewId,
  };
}

/** The stored result wins same-day conflicts; independent words are combined without adding counters. */
export function mergeUnitReviewProgress(latest, current) {
  const saved = sanitizeUnitReviewProgress(latest);
  const incoming = sanitizeUnitReviewProgress(current);
  const history = [...(saved.history ?? [])];
  const storedDays = new Map(history.map((record) => [historyDay(record), record.id]));
  const storedEvents = new Map(history.map((record) => [historyIdentity(record), record]));
  for (const [wordId, entry] of Object.entries(saved.items)) {
    const record = reviewRecord(wordId, entry);
    if (record) {
      storedDays.set(historyDay(record), record.id);
      storedEvents.set(historyIdentity(record), record);
    }
  }
  for (const [wordId, entry] of Object.entries(incoming.items)) {
    const previous = saved.items[wordId];
    const known = storedEvents.get(`${wordId}:${entry.lastReviewId}`);
    const replayed = known && (known.at !== entry.lastReviewedAt || known.outcome !== entry.lastOutcome);
    const merged = previous ? (replayed ? previous : mergeEntry(previous, entry)) : entry;
    saved.items[wordId] = merged;
    if (merged.lastReviewedAt !== null && merged.lastReviewId !== previous?.lastReviewId) {
      const previousRecord = reviewRecord(wordId, previous);
      if (previousRecord) history.push(previousRecord);
      history.push(reviewRecord(wordId, merged));
    }
  }
  for (const record of incoming.history ?? []) {
    const storedId = storedDays.get(historyDay(record));
    if (!storedId || storedId === record.id) history.push(record);
  }
  return orderedProgress(saved.items, history);
}

function reviewFacts(progress, now) {
  const records = new Map();
  for (const record of progress.history ?? [])
    if (record.at <= now) records.set(historyIdentity(record), { ...record, retained: true });
  for (const [wordId, entry] of Object.entries(progress.items)) {
    const record = reviewRecord(wordId, entry);
    if (record && record.at <= now && !records.has(historyIdentity(record)))
      records.set(historyIdentity(record), { ...record, retained: false });
  }
  return [...records.values()].sort(historyFirst);
}

/** Retained details plus each legacy word's known last record; older events are never inferred. */
export function getUnitWordReviewHistory(progress, now = Date.now()) {
  return reviewFacts(sanitizeUnitReviewProgress(progress), clockTime(now));
}

function visibleDueEntries(items, now) {
  return Object.entries(items)
    .filter(
      ([, entry]) =>
        entry.introducedAt <= now &&
        (entry.lastReviewedAt === null || entry.lastReviewedAt <= now) &&
        entry.dueAt <= now,
    )
    .sort(
      ([leftId, left], [rightId, right]) =>
        left.dueAt - right.dueAt || left.introducedAt - right.introducedAt || leftId.localeCompare(rightId),
    );
}

export function getDueUnitWordReviews(progress, now = Date.now(), options = {}) {
  const clean = sanitizeUnitReviewProgress(progress);
  const time = clockTime(now);
  const requestedLimit = Object.getOwnPropertyDescriptor(plainCopy(options) ?? {}, 'limit')?.value;
  const limit =
    Number.isInteger(requestedLimit) && requestedLimit >= 0 && requestedLimit <= MAX_WORDS
      ? requestedLimit
      : 5;
  return visibleDueEntries(clean.items, time)
    .slice(0, limit)
    .map(([wordId, entry]) => ({ wordId, ...entry }));
}

export function getUnitReviewSummary(progress, now = Date.now()) {
  const clean = sanitizeUnitReviewProgress(progress);
  const time = clockTime(now);
  const today = dayOf(time);
  const entries = Object.values(clean.items).filter((entry) => entry.introducedAt <= time);
  const byWord = new Map();
  for (const record of reviewFacts(clean, time))
    if (dayOf(record.at) === today && !byWord.has(record.wordId)) byWord.set(record.wordId, record);
  const reviewedToday = [...byWord.values()];
  return {
    enrolledCount: entries.length,
    dueCount: visibleDueEntries(clean.items, time).length,
    reviewedTodayCount: reviewedToday.length,
    recalledTodayCount: reviewedToday.filter((entry) => entry.outcome === 'recalled').length,
    nextDueAt: entries.length ? Math.min(...entries.map((entry) => entry.dueAt)) : null,
  };
}
