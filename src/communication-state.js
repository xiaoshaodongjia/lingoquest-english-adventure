import { COMMUNICATION_TRACKS } from './communication-catalogue.js';

export const MAX_COMMUNICATION_ATTEMPTS = 80;
const tracks = new Map(COMMUNICATION_TRACKS.map((track) => [track.id, track]));
export const isCommunicationTrackId = (value) => tracks.has(value);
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
export const createCommunicationProgress = () => ({ version: 1, completed: {}, attempts: [] });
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
      'playbackRequested',
      'hints',
      'answers',
      'acknowledged',
    ])
  )
    return null;
  const track = tracks.get(own(value, 'trackId'));
  const id = own(value, 'id'),
    startedAt = own(value, 'startedAt'),
    lastAt = own(value, 'lastAt');
  const endedAt = own(value, 'endedAt'),
    revision = own(value, 'revision');
  const completed = own(value, 'completed'),
    playbackRequested = own(value, 'playbackRequested');
  const raw = arrayItems(own(value, 'answers'), 3),
    rawHints = arrayItems(own(value, 'hints'), 3);
  const acknowledged = own(value, 'acknowledged');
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
    typeof playbackRequested !== 'boolean' ||
    !raw ||
    !rawHints ||
    !Number.isInteger(acknowledged) ||
    acknowledged < 0 ||
    acknowledged > raw.length ||
    raw.length - acknowledged > 1 ||
    (completed ? acknowledged !== 3 || endedAt !== lastAt : acknowledged === 3 || endedAt !== null)
  )
    return null;
  const hints = [];
  let previousHint = -1,
    previousHintAt = startedAt;
  for (const hint of rawHints) {
    const index = track.turns.findIndex((turn) => turn.id === own(hint, 'turnId'));
    const at = own(hint, 'at');
    if (
      !fields(hint, ['turnId', 'at']) ||
      index <= previousHint ||
      index > acknowledged ||
      index >= 3 ||
      !stamp(at) ||
      at < previousHintAt ||
      at > lastAt
    )
      return null;
    hints.push({ turnId: track.turns[index].id, at });
    previousHint = index;
    previousHintAt = at;
  }
  const answers = [];
  let previousAt = startedAt;
  for (const [index, answer] of raw.entries()) {
    const turn = track.turns[index],
      at = own(answer, 'at'),
      hintSeen = own(answer, 'hintSeen');
    const hint = hints.find((item) => item.turnId === turn.id);
    if (
      !fields(answer, ['turnId', 'optionId', 'at', 'hintSeen']) ||
      own(answer, 'turnId') !== turn.id ||
      !turn.optionIds.includes(own(answer, 'optionId')) ||
      !stamp(at) ||
      at < previousAt ||
      at > lastAt ||
      typeof hintSeen !== 'boolean' ||
      hintSeen !== Boolean(hint) ||
      (hint && (hint.at < previousAt || hint.at > at))
    )
      return null;
    answers.push({ turnId: turn.id, optionId: own(answer, 'optionId'), at, hintSeen });
    previousAt = at;
  }
  const currentHint = hints.find((hint) => hint.turnId === track.turns[raw.length]?.id);
  if (currentHint && (acknowledged !== raw.length || currentHint.at < previousAt)) return null;
  return {
    id,
    trackId: track.id,
    startedAt,
    lastAt,
    endedAt,
    revision,
    completed,
    playbackRequested,
    hints,
    answers,
    acknowledged,
  };
}
function completeInto(completed, id, at) {
  const old = completed[id];
  completed[id] = {
    firstCompletedAt: Math.min(old?.firstCompletedAt ?? at, at),
    lastCompletedAt: Math.max(old?.lastCompletedAt ?? at, at),
  };
}
export function sanitizeCommunicationProgress(value, strict = false) {
  const fail = () => {
    if (strict) throw new TypeError('invalid-scenario-communication');
    return createCommunicationProgress();
  };
  if (value === undefined) return createCommunicationProgress();
  if (
    !fields(value, ['version', 'completed', 'attempts']) ||
    own(value, 'version') !== 1 ||
    !plain(own(value, 'completed'))
  )
    return fail();
  const items = arrayItems(own(value, 'attempts'), MAX_COMMUNICATION_ATTEMPTS);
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
export function hasCommunicationUpdate(saved, expected) {
  const a = attemptOf(saved),
    b = attemptOf(expected);
  return !a || !b || JSON.stringify(a) !== JSON.stringify(b);
}
function extendsAttempt(saved, incoming) {
  if (
    saved.trackId !== incoming.trackId ||
    saved.startedAt !== incoming.startedAt ||
    saved.completed ||
    incoming.lastAt < saved.lastAt ||
    incoming.revision <= saved.revision ||
    (saved.playbackRequested && !incoming.playbackRequested) ||
    !saved.answers.every(
      (answer, index) => JSON.stringify(answer) === JSON.stringify(incoming.answers[index]),
    ) ||
    !saved.hints.every((hint, index) => JSON.stringify(hint) === JSON.stringify(incoming.hints[index]))
  )
    return false;
  const answerDelta = incoming.answers.length - saved.answers.length;
  const hintDelta = incoming.hints.length - saved.hints.length;
  const ackDelta = incoming.acknowledged - saved.acknowledged;
  const changes = answerDelta + hintDelta + ackDelta;
  return (
    [answerDelta, hintDelta, ackDelta].every((delta) => delta >= 0) &&
    changes > 0 &&
    changes === incoming.revision - saved.revision
  );
}
export function canSaveCommunicationAttempt(saved, expected) {
  const incoming = attemptOf(expected);
  if (!incoming) return false;
  if (!saved)
    return (
      incoming.revision === 1 &&
      incoming.acknowledged === 0 &&
      incoming.answers.length + incoming.hints.length === 1
    );
  const current = attemptOf(saved);
  const answerDelta = incoming.answers.length - (current?.answers.length ?? 0);
  const hintDelta = incoming.hints.length - (current?.hints.length ?? 0);
  const ackDelta = incoming.acknowledged - (current?.acknowledged ?? 0);
  const oneAction =
    answerDelta || hintDelta
      ? current?.acknowledged === current?.answers.length
      : ackDelta === 1 && current?.answers.length === current?.acknowledged + 1;
  return Boolean(
    current &&
    (!hasCommunicationUpdate(current, incoming) ||
      (incoming.revision === current.revision + 1 && oneAction && extendsAttempt(current, incoming))),
  );
}
export function recordCommunicationAttempt(progress, value) {
  const clean = sanitizeCommunicationProgress(progress),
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
    attempts: [...attempts.values()].sort(recent).slice(0, MAX_COMMUNICATION_ATTEMPTS),
  };
}
export function mergeCommunicationProgress(latest, current) {
  let result = sanitizeCommunicationProgress(latest);
  const incoming = sanitizeCommunicationProgress(current);
  for (const [id, summary] of Object.entries(incoming.completed)) {
    completeInto(result.completed, id, summary.firstCompletedAt);
    completeInto(result.completed, id, summary.lastCompletedAt);
  }
  for (const attempt of incoming.attempts) result = recordCommunicationAttempt(result, attempt);
  return result;
}
export function getCommunicationHistory(progress, now = Date.now()) {
  return sanitizeCommunicationProgress(progress).attempts.filter((attempt) => attempt.lastAt <= now);
}
export function getLatestCommunicationAttempt(progress, trackId, now = Date.now()) {
  return (
    getCommunicationHistory(progress, now)
      .filter((attempt) => attempt.trackId === trackId)
      .sort((a, b) => b.startedAt - a.startedAt || recent(a, b))[0] ?? null
  );
}
export function getCommunicationContinuation(progress, trackId, now = Date.now()) {
  const latest = getLatestCommunicationAttempt(progress, trackId, now);
  return latest && !latest.completed ? latest : null;
}
export function getCommunicationScore(attempt) {
  const clean = attemptOf(attempt),
    track = tracks.get(clean?.trackId);
  return clean
    ? {
        correct: clean.answers.filter(
          (answer, index) => answer.optionId === track.turns[index].correctOptionId,
        ).length,
        total: 3,
        answered: clean.answers.length,
        withHints: clean.answers.filter((answer) => answer.hintSeen).length,
        acknowledged: clean.acknowledged,
      }
    : null;
}
export function getCommunicationTrackStates(progress, now = Date.now()) {
  const clean = sanitizeCommunicationProgress(progress),
    records = getCommunicationHistory(clean, now);
  return {
    records,
    tracks: COMMUNICATION_TRACKS.map((track) => {
      const latest = getLatestCommunicationAttempt(clean, track.id, now);
      const done = records.find((attempt) => attempt.trackId === track.id && attempt.completed);
      return {
        ...track,
        latest,
        continuation: latest && !latest.completed ? latest : null,
        completed: Boolean(clean.completed[track.id]?.firstCompletedAt <= now),
        needsPractice: Boolean(
          done && (getCommunicationScore(done).correct < 3 || getCommunicationScore(done).withHints > 0),
        ),
      };
    }),
  };
}
export function getCommunicationSummary(progress, now = Date.now()) {
  const model = getCommunicationTrackStates(progress, now);
  return {
    totalCount: 20,
    completedCount: model.tracks.filter((track) => track.completed).length,
    retainedCount: model.records.length,
    unfinishedCount: model.tracks.filter((track) => track.continuation).length,
  };
}
