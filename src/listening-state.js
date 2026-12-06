import { LISTENING_TRACKS } from './listening-catalogue.js';

export const MAX_LISTENING_ATTEMPTS = 80;
const tracks = new Map(LISTENING_TRACKS.map((track) => [track.id, track]));
export const isListeningTrackId = (value) => tracks.has(value);
const plain = (value) => {
  try {
    return (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      [Object.prototype, null].includes(Object.getPrototypeOf(value))
    );
  } catch {
    return false;
  }
};
const own = (value, key) => {
  try {
    return Object.getOwnPropertyDescriptor(value, key)?.value;
  } catch {
    return undefined;
  }
};
const fields = (value, keys) => {
  try {
    return plain(value) && Object.keys(value).every((key) => keys.includes(key));
  } catch {
    return false;
  }
};
const stamp = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
const safeId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const recent = (a, b) => b.lastAt - a.lastAt || b.startedAt - a.startedAt || a.id.localeCompare(b.id);
function arrayItems(value, max) {
  if (!Array.isArray(value)) return null;
  try {
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (descriptors.length.value > max) return null;
    const items = [];
    for (let index = 0; index < descriptors.length.value; index++) {
      if (!descriptors[index] || !Object.hasOwn(descriptors[index], 'value')) return null;
      items.push(descriptors[index].value);
    }
    return items;
  } catch {
    return null;
  }
}
export const createListeningProgress = () => ({ version: 1, completed: {}, attempts: [] });
function attemptOf(value) {
  if (
    !fields(value, [
      'id',
      'trackId',
      'startedAt',
      'lastAt',
      'endedAt',
      'revision',
      'completed',
      'transcriptSeen',
      'playbackRequested',
      'answers',
    ])
  )
    return null;
  const track = tracks.get(own(value, 'trackId'));
  const id = own(value, 'id'),
    startedAt = own(value, 'startedAt'),
    lastAt = own(value, 'lastAt'),
    endedAt = own(value, 'endedAt');
  const revision = own(value, 'revision'),
    completed = own(value, 'completed'),
    transcriptSeen = own(value, 'transcriptSeen'),
    playbackRequested = own(value, 'playbackRequested');
  const raw = arrayItems(own(value, 'answers'), 3);
  if (
    !track ||
    !safeId(id) ||
    !stamp(startedAt) ||
    !stamp(lastAt) ||
    lastAt < startedAt ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    revision > 1e9 ||
    typeof completed !== 'boolean' ||
    typeof transcriptSeen !== 'boolean' ||
    typeof playbackRequested !== 'boolean' ||
    !raw ||
    (completed ? raw.length !== 3 || endedAt !== lastAt : raw.length === 3 || endedAt !== null)
  )
    return null;
  const answers = [];
  let previousAt = startedAt,
    seen = false;
  for (const [index, answer] of raw.entries()) {
    const question = track.questions[index],
      at = own(answer, 'at'),
      supported = own(answer, 'transcriptSeen');
    if (
      !fields(answer, ['questionId', 'optionId', 'at', 'transcriptSeen']) ||
      own(answer, 'questionId') !== question.id ||
      !question.optionIds.includes(own(answer, 'optionId')) ||
      !stamp(at) ||
      at < previousAt ||
      at > lastAt ||
      typeof supported !== 'boolean' ||
      (supported && !transcriptSeen) ||
      (seen && !supported)
    )
      return null;
    answers.push({
      questionId: question.id,
      optionId: own(answer, 'optionId'),
      at,
      transcriptSeen: supported,
    });
    previousAt = at;
    seen ||= supported;
  }
  return {
    id,
    trackId: track.id,
    startedAt,
    lastAt,
    endedAt,
    revision,
    completed,
    transcriptSeen,
    playbackRequested,
    answers,
  };
}
function completeInto(completed, id, at) {
  const old = completed[id];
  completed[id] = {
    firstCompletedAt: Math.min(old?.firstCompletedAt ?? at, at),
    lastCompletedAt: Math.max(old?.lastCompletedAt ?? at, at),
  };
}
export function sanitizeListeningProgress(value, strict = false) {
  const fail = () => {
    if (strict) throw new TypeError('invalid-scenario-listening');
    return createListeningProgress();
  };
  if (value === undefined) return createListeningProgress();
  if (
    !fields(value, ['version', 'completed', 'attempts']) ||
    own(value, 'version') !== 1 ||
    !plain(own(value, 'completed'))
  )
    return fail();
  const items = arrayItems(own(value, 'attempts'), MAX_LISTENING_ATTEMPTS);
  if (!items) return fail();
  const completed = {};
  for (const id of Object.keys(own(value, 'completed'))) {
    const summary = own(own(value, 'completed'), id),
      first = own(summary, 'firstCompletedAt'),
      last = own(summary, 'lastCompletedAt');
    if (
      !tracks.has(id) ||
      !fields(summary, ['firstCompletedAt', 'lastCompletedAt']) ||
      !stamp(first) ||
      !stamp(last) ||
      last < first
    ) {
      if (strict) return fail();
      continue;
    }
    completed[id] = { firstCompletedAt: first, lastCompletedAt: last };
  }
  const attempts = new Map();
  for (const item of items) {
    const attempt = attemptOf(item);
    if (!attempt || attempts.has(attempt.id)) {
      if (strict) return fail();
      continue;
    }
    attempts.set(attempt.id, attempt);
    if (attempt.completed) completeInto(completed, attempt.trackId, attempt.endedAt);
  }
  return { version: 1, completed, attempts: [...attempts.values()].sort(recent) };
}
export function hasListeningUpdate(saved, expected) {
  const a = attemptOf(saved),
    b = attemptOf(expected);
  return !a || !b || JSON.stringify(a) !== JSON.stringify(b);
}
function extendsAttempt(saved, incoming) {
  return (
    saved.trackId === incoming.trackId &&
    saved.startedAt === incoming.startedAt &&
    !saved.completed &&
    incoming.lastAt >= saved.lastAt &&
    incoming.revision > saved.revision &&
    (!saved.transcriptSeen || incoming.transcriptSeen) &&
    (!saved.playbackRequested || incoming.playbackRequested) &&
    incoming.answers.length >= saved.answers.length &&
    saved.answers.every((answer, index) => JSON.stringify(answer) === JSON.stringify(incoming.answers[index]))
  );
}
export function canSaveListeningAttempt(saved, expected) {
  const incoming = attemptOf(expected);
  if (!incoming) return false;
  if (!saved) return incoming.revision === 1;
  const current = attemptOf(saved);
  return Boolean(
    current &&
    (!hasListeningUpdate(current, incoming) ||
      (incoming.revision === current.revision + 1 && extendsAttempt(current, incoming))),
  );
}
export function recordListeningAttempt(progress, value) {
  const clean = sanitizeListeningProgress(progress),
    incoming = attemptOf(value);
  if (!incoming) return clean;
  const attempts = new Map(clean.attempts.map((attempt) => [attempt.id, attempt])),
    saved = attempts.get(incoming.id);
  const chosen = !saved || extendsAttempt(saved, incoming) ? incoming : saved;
  attempts.set(chosen.id, chosen);
  if (chosen.completed) completeInto(clean.completed, chosen.trackId, chosen.endedAt);
  return {
    version: 1,
    completed: clean.completed,
    attempts: [...attempts.values()].sort(recent).slice(0, MAX_LISTENING_ATTEMPTS),
  };
}
export function mergeListeningProgress(latest, current) {
  let result = sanitizeListeningProgress(latest);
  const incoming = sanitizeListeningProgress(current);
  for (const [id, summary] of Object.entries(incoming.completed)) {
    completeInto(result.completed, id, summary.firstCompletedAt);
    completeInto(result.completed, id, summary.lastCompletedAt);
  }
  for (const attempt of incoming.attempts) result = recordListeningAttempt(result, attempt);
  return result;
}
export function getListeningHistory(progress, now = Date.now()) {
  return sanitizeListeningProgress(progress).attempts.filter((attempt) => attempt.lastAt <= now);
}
export function getLatestListeningAttempt(progress, trackId, now = Date.now()) {
  return (
    getListeningHistory(progress, now)
      .filter((attempt) => attempt.trackId === trackId)
      .sort((a, b) => b.startedAt - a.startedAt || recent(a, b))[0] ?? null
  );
}
export function getListeningContinuation(progress, trackId, now = Date.now()) {
  const latest = getLatestListeningAttempt(progress, trackId, now);
  return latest && !latest.completed ? latest : null;
}
export function getListeningScore(attempt) {
  const clean = attemptOf(attempt),
    track = tracks.get(clean?.trackId);
  return clean
    ? {
        correct: clean.answers.filter(
          (answer, index) => answer.optionId === track.questions[index].correctOptionId,
        ).length,
        total: 3,
        answered: clean.answers.length,
        withText: clean.answers.filter((answer) => answer.transcriptSeen).length,
      }
    : null;
}
export function getListeningTrackStates(progress, now = Date.now()) {
  const clean = sanitizeListeningProgress(progress),
    records = getListeningHistory(clean, now);
  return {
    records,
    tracks: LISTENING_TRACKS.map((track) => {
      const latest = getLatestListeningAttempt(clean, track.id, now);
      const done = records.find((attempt) => attempt.trackId === track.id && attempt.completed);
      return {
        ...track,
        latest,
        continuation: latest && !latest.completed ? latest : null,
        completed: Boolean(clean.completed[track.id]?.firstCompletedAt <= now),
        needsPractice: Boolean(done && getListeningScore(done).correct < 3),
      };
    }),
  };
}
export function getListeningSummary(progress, now = Date.now()) {
  const model = getListeningTrackStates(progress, now);
  return {
    totalCount: 20,
    completedCount: model.tracks.filter((track) => track.completed).length,
    retainedCount: model.records.length,
    unfinishedCount: model.tracks.filter((track) => track.continuation).length,
  };
}
