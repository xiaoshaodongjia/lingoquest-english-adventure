import {
  FOUNDATION_PACKS,
  FOUNDATION_ACTIVITY_INFO,
  getFoundationMaterialIds,
} from './foundation-content.js';

const MAX_ATTEMPTS = 50;
const MAX_TIMESTAMP = 8.64e15;
const catalogue = new Map(FOUNDATION_PACKS.map((pack) => [pack.id, pack]));
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTimestamp = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_TIMESTAMP;
const timeOf = (value) => Math.floor(value);
const count = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.floor(value))) : 0;
const safeAttemptId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const sameIds = (left, right) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

/** Copy bounded plain values without calling accessors, functions or toJSON. */
function dataCopy(input, requireComplete = false) {
  const visited = new WeakSet();
  let nodes = 0;
  function copy(value, depth = 0) {
    nodes += 1;
    if (nodes > 50000 || depth > 20) {
      if (requireComplete) throw new RangeError('foundation-data-limit');
      return null;
    }
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'object' || visited.has(value)) return null;
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return null;
    visited.add(value);
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (Array.isArray(value)) {
      if (requireComplete && descriptors.length?.value > 2000) throw new RangeError('foundation-data-limit');
      const output = [];
      const length = Math.min(descriptors.length?.value ?? 0, 2000);
      for (let index = 0; index < length; index += 1) {
        const descriptor = descriptors[index];
        output.push(
          descriptor && Object.hasOwn(descriptor, 'value') ? copy(descriptor.value, depth + 1) : null,
        );
      }
      visited.delete(value);
      return output;
    }
    const output = Object.create(null);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (
        !descriptor.enumerable ||
        !Object.hasOwn(descriptor, 'value') ||
        ['constructor', 'prototype', '__proto__'].includes(key)
      )
        continue;
      output[key] = copy(descriptor.value, depth + 1);
    }
    visited.delete(value);
    return output;
  }
  try {
    return copy(input);
  } catch (error) {
    if (requireComplete) throw error;
    return null;
  }
}

/** The whole namespace is reserved, including obsolete or unregistered foundation IDs. */
export function isFoundationRecordId(id) {
  return typeof id === 'string' && id.startsWith('foundation-');
}

export function createFoundationProgress() {
  return { version: 1, packs: {}, attempts: [] };
}

function registeredIds(value, allowed) {
  return [...new Set((Array.isArray(value) ? value : []).filter((id) => allowed.has(id)))];
}

function presentationOf(value) {
  if (value === 'audio' || value === 'audio-requested') return 'audio-requested';
  if (value === 'fallback' || value === 'mixed') return 'mixed';
  return 'text';
}

function hasMaterials(attempt, metadata) {
  return (
    metadata.requiredWordIds.every((id) => attempt.shownWordIds.includes(id)) &&
    metadata.requiredPhraseIds.every((id) => attempt.shownPhraseIds.includes(id))
  );
}

function sanitizeRound(value, attempt) {
  if (!isRecord(value) || !attempt.activityIds.includes(value.activityId)) return null;
  const metadata = FOUNDATION_ACTIVITY_INFO[value.activityId];
  const wrong = new Set(Array.isArray(value.wrongOptionIds) ? value.wrongOptionIds : []);
  const answered =
    value.answered === true &&
    metadata.correctOptionIds.includes(value.optionId) &&
    hasMaterials(attempt, metadata);
  return {
    activityId: value.activityId,
    type: metadata.type,
    wrongOptionIds: metadata.optionIds.filter(
      (id) => wrong.has(id) && !metadata.correctOptionIds.includes(id),
    ),
    hintCount: count(value.hintCount),
    referenceCount: count(value.referenceCount),
    textRevealCount: count(value.textRevealCount),
    audioRequestedCount: count(value.audioRequestedCount),
    presentation: presentationOf(value.presentation),
    answered,
    optionId: answered ? value.optionId : null,
    lastAt: isTimestamp(value.lastAt) ? Math.max(attempt.startedAt, timeOf(value.lastAt)) : attempt.startedAt,
  };
}

function mergeRound(latest, current) {
  const metadata = FOUNDATION_ACTIVITY_INFO[latest.activityId];
  const recent =
    current.lastAt > latest.lastAt ||
    (current.lastAt === latest.lastAt && current.answered && !latest.answered)
      ? current
      : latest;
  const answered = latest.answered || current.answered;
  // An unanswered snapshot, even with a later timestamp, cannot erase a confirmed answer.
  const confirmed = recent.answered ? recent : recent === latest ? current : latest;
  const wrong = new Set([...latest.wrongOptionIds, ...current.wrongOptionIds]);
  return {
    activityId: latest.activityId,
    type: metadata.type,
    wrongOptionIds: metadata.optionIds.filter(
      (id) => wrong.has(id) && !metadata.correctOptionIds.includes(id),
    ),
    hintCount: Math.max(latest.hintCount, current.hintCount),
    referenceCount: Math.max(latest.referenceCount, current.referenceCount),
    textRevealCount: Math.max(latest.textRevealCount, current.textRevealCount),
    audioRequestedCount: Math.max(latest.audioRequestedCount, current.audioRequestedCount),
    presentation: recent.presentation,
    answered,
    optionId: answered ? confirmed.optionId : null,
    lastAt: Math.max(latest.lastAt, current.lastAt),
  };
}

function validCompletion(attempt) {
  if (
    !attempt.completed ||
    attempt.endedAt === null ||
    attempt.rounds.some((round) => round.lastAt > attempt.endedAt)
  )
    return false;
  const required = getFoundationMaterialIds(attempt.packId, attempt.activityIds);
  if (
    !required.wordIds.every((id) => attempt.shownWordIds.includes(id)) ||
    !required.phraseIds.every((id) => attempt.shownPhraseIds.includes(id))
  )
    return false;
  const answered = new Set(
    attempt.rounds
      .filter(
        (round) =>
          round.answered &&
          FOUNDATION_ACTIVITY_INFO[round.activityId].correctOptionIds.includes(round.optionId),
      )
      .map((round) => round.activityId),
  );
  return answered.size === attempt.activityIds.length && attempt.activityIds.every((id) => answered.has(id));
}

function sanitizeAttempt(value) {
  if (
    !isRecord(value) ||
    !safeAttemptId(value.id) ||
    !catalogue.has(value.packId) ||
    !['learn', 'practice'].includes(value.mode) ||
    !isTimestamp(value.startedAt)
  )
    return null;
  const pack = catalogue.get(value.packId);
  const packActivityIds = pack.activities.map((activity) => activity.id);
  const allowedActivities = new Set(packActivityIds);
  const activityIds = registeredIds(value.activityIds, allowedActivities);
  if (value.mode === 'learn' ? activityIds.length !== packActivityIds.length : activityIds.length !== 3)
    return null;
  const targets =
    value.mode === 'practice' ? registeredIds(value.targetActivityIds, new Set(activityIds)).slice(0, 2) : [];
  const shownWords = new Set(Array.isArray(value.shownWordIds) ? value.shownWordIds : []);
  const shownPhrases = new Set(Array.isArray(value.shownPhraseIds) ? value.shownPhraseIds : []);
  const startedAt = timeOf(value.startedAt);
  const attempt = {
    id: value.id,
    packId: pack.id,
    mode: value.mode,
    startedAt,
    endedAt: isTimestamp(value.endedAt) && value.endedAt >= startedAt ? timeOf(value.endedAt) : null,
    completed: value.completed === true,
    targetActivityIds: targets,
    activityIds: value.mode === 'learn' ? packActivityIds : activityIds,
    shownWordIds: pack.words.filter((word) => shownWords.has(word.id)).map((word) => word.id),
    shownPhraseIds: pack.words.filter((word) => shownPhrases.has(word.phraseId)).map((word) => word.phraseId),
    rounds: [],
  };
  const records = new Map();
  for (const input of Array.isArray(value.rounds) ? value.rounds : []) {
    const round = sanitizeRound(input, attempt);
    if (!round) continue;
    records.set(
      round.activityId,
      records.has(round.activityId) ? mergeRound(records.get(round.activityId), round) : round,
    );
  }
  attempt.rounds = attempt.activityIds.filter((id) => records.has(id)).map((id) => records.get(id));
  attempt.completed = validCompletion(attempt);
  return attempt;
}

function sameScope(latest, current) {
  return (
    ['packId', 'mode', 'startedAt'].every((key) => latest[key] === current[key]) &&
    sameIds(latest.activityIds, current.activityIds) &&
    sameIds(latest.targetActivityIds, current.targetActivityIds)
  );
}

function mergeAttempt(latest, current) {
  if (!sameScope(latest, current)) return latest;
  const pack = catalogue.get(latest.packId);
  const rounds = new Map(latest.rounds.map((round) => [round.activityId, round]));
  for (const round of current.rounds) {
    rounds.set(
      round.activityId,
      rounds.has(round.activityId) ? mergeRound(rounds.get(round.activityId), round) : round,
    );
  }
  const shownWords = new Set([...latest.shownWordIds, ...current.shownWordIds]);
  const shownPhrases = new Set([...latest.shownPhraseIds, ...current.shownPhraseIds]);
  const completed = latest.completed || current.completed;
  // A completed attempt is immutable in scope and end time. Late stale drafts may add
  // observed support, but cannot turn its completion back into an unfinished attempt.
  const completionTimes = [latest, current]
    .filter((attempt) => attempt.completed)
    .map((attempt) => attempt.endedAt);
  const endTimes = [latest.endedAt, current.endedAt].filter((time) => time !== null);
  const endedAt = completed ? Math.max(...completionTimes) : endTimes.length ? Math.max(...endTimes) : null;
  const merged = {
    ...latest,
    endedAt,
    completed,
    shownWordIds: pack.words.filter((word) => shownWords.has(word.id)).map((word) => word.id),
    shownPhraseIds: pack.words.filter((word) => shownPhrases.has(word.phraseId)).map((word) => word.phraseId),
    rounds: latest.activityIds
      .filter((id) => rounds.has(id))
      .map((id) => {
        const round = rounds.get(id);
        return completed && round.lastAt > endedAt ? { ...round, lastAt: endedAt } : round;
      }),
  };
  merged.completed = validCompletion(merged);
  return merged;
}

const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const recentFirst = (left, right) => activityAt(right) - activityAt(left) || left.id.localeCompare(right.id);

function mergePack(packs, id, firstCompletedAt, lastCompletedAt) {
  const previous = packs[id];
  packs[id] = {
    firstCompletedAt: previous ? Math.min(previous.firstCompletedAt, firstCompletedAt) : firstCompletedAt,
    lastCompletedAt: previous ? Math.max(previous.lastCompletedAt, lastCompletedAt) : lastCompletedAt,
  };
}

function sanitizePacks(value) {
  const packs = {};
  if (!isRecord(value)) return packs;
  for (const id of catalogue.keys()) {
    const record = value[id];
    if (
      !isRecord(record) ||
      !isTimestamp(record.firstCompletedAt) ||
      !isTimestamp(record.lastCompletedAt) ||
      record.lastCompletedAt < record.firstCompletedAt
    )
      continue;
    mergePack(packs, id, timeOf(record.firstCompletedAt), timeOf(record.lastCompletedAt));
  }
  return packs;
}

/** A rejected attempt cannot grant completion through a summary derived from it.
 * Older history has only its first/last boundary, so keep boundaries that the
 * conflict does not explain and rebuild uncertain ones from accepted learning.
 */
function removeConflictingSummaryBoundaries(packs, conflicts, acceptedAttempts) {
  if (!conflicts.length) return packs;
  const blockedTimes = new Map();
  for (const attempt of conflicts) {
    if (!attempt.completed || attempt.endedAt === null) continue;
    const times = blockedTimes.get(attempt.packId) || new Set();
    times.add(attempt.endedAt);
    blockedTimes.set(attempt.packId, times);
  }
  const provenTimes = new Map();
  for (const attempt of acceptedAttempts) {
    if (attempt.mode !== 'learn' || !attempt.completed) continue;
    const times = provenTimes.get(attempt.packId) || new Set();
    times.add(attempt.endedAt);
    provenTimes.set(attempt.packId, times);
  }
  const clean = {};
  for (const [packId, record] of Object.entries(packs)) {
    const blocked = blockedTimes.get(packId);
    const proven = provenTimes.get(packId);
    const boundaries = [record.firstCompletedAt, record.lastCompletedAt].filter(
      (time) => !blocked?.has(time) || proven?.has(time),
    );
    if (boundaries.length) mergePack(clean, packId, Math.min(...boundaries), Math.max(...boundaries));
  }
  return clean;
}

function finishProgress(packs, attempts) {
  const records = [...attempts.values()];
  for (const attempt of records) {
    if (attempt.mode === 'learn' && attempt.completed) {
      mergePack(packs, attempt.packId, attempt.endedAt, attempt.endedAt);
    }
  }
  const ordered = {};
  for (const id of catalogue.keys()) if (packs[id]) ordered[id] = packs[id];
  return { version: 1, packs: ordered, attempts: records.sort(recentFirst).slice(0, MAX_ATTEMPTS) };
}

export function sanitizeFoundationProgress(value, requireCompleteCopy = false) {
  const data = dataCopy(value, requireCompleteCopy);
  if (!isRecord(data) || data.version !== 1) return createFoundationProgress();
  const packs = sanitizePacks(data.packs);
  const attempts = new Map();
  const conflicts = [];
  for (const input of Array.isArray(data.attempts) ? data.attempts : []) {
    const attempt = sanitizeAttempt(input);
    if (!attempt) continue;
    const stored = attempts.get(attempt.id);
    if (stored && !sameScope(stored, attempt)) {
      conflicts.push(attempt);
      continue;
    }
    attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  }
  return finishProgress(
    removeConflictingSummaryBoundaries(packs, conflicts, [...attempts.values()]),
    attempts,
  );
}

/** Duplicate snapshots keep unioned choices and maximum counts, never inflated totals. */
export function mergeFoundationProgress(latestProgress, currentProgress) {
  const latest = sanitizeFoundationProgress(latestProgress);
  const current = sanitizeFoundationProgress(currentProgress);
  const packs = latest.packs;
  const attempts = new Map(latest.attempts.map((attempt) => [attempt.id, attempt]));
  const conflicts = [];
  for (const attempt of current.attempts) {
    const stored = attempts.get(attempt.id);
    if (stored && !sameScope(stored, attempt)) {
      conflicts.push(attempt);
      continue;
    }
    attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  }
  const incomingPacks = removeConflictingSummaryBoundaries(current.packs, conflicts, [...attempts.values()]);
  for (const [id, record] of Object.entries(incomingPacks)) {
    mergePack(packs, id, record.firstCompletedAt, record.lastCompletedAt);
  }
  return finishProgress(packs, attempts);
}

export function recordFoundationAttempt(progress, snapshot) {
  const clean = sanitizeFoundationProgress(progress);
  const attempt = sanitizeAttempt(dataCopy(snapshot));
  if (!attempt) return clean;
  const attempts = new Map(clean.attempts.map((record) => [record.id, record]));
  const stored = attempts.get(attempt.id);
  if (stored && !sameScope(stored, attempt)) return clean;
  attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  return finishProgress(clean.packs, attempts);
}

/** Summary counts describe retained practice and independently preserved completed packs. */
export function getFoundationSummary(progress, packId) {
  const clean = sanitizeFoundationProgress(progress);
  const selected =
    packId === undefined ? FOUNDATION_PACKS : FOUNDATION_PACKS.filter((pack) => pack.id === packId);
  const ids = new Set(selected.map((pack) => pack.id));
  const attempts = clean.attempts.filter((attempt) => ids.has(attempt.packId));
  return {
    completedCount: selected.filter((pack) => Object.hasOwn(clean.packs, pack.id)).length,
    totalCount: selected.length,
    attemptCount: attempts.length,
    practiceCount: attempts.filter((attempt) => attempt.mode === 'practice' && attempt.completed).length,
  };
}

const needsSupport = (round) =>
  round.wrongOptionIds.length > 0 || round.hintCount > 0 || round.referenceCount > 0;
const latestRoundFirst = (left, right) =>
  right.round.lastAt - left.round.lastAt || recentFirst(left.attempt, right.attempt);

function supportReason(source, metadata) {
  if (source.round.wrongOptionIds.length) {
    const pack = catalogue.get(metadata.packId);
    if (metadata.type === 'picture') {
      const target = pack.words.find((word) => word.id === metadata.targetWordId);
      const selected = pack.words.find((word) => word.id === source.round.wrongOptionIds[0]);
      return `${target.english} 曾选成 ${selected.english}，可以再对照词卡。`;
    }
    return metadata.reason;
  }
  if (source.round.hintCount && source.round.referenceCount)
    return '这项主动使用过提示和直接参考，可以再试一次。';
  return source.round.hintCount
    ? '这项主动使用过提示，可以再试一次。'
    : '这项主动查看过直接参考，可以再试一次。';
}

/** Normal teaching, text fallback and speech requests never manufacture a difficulty. */
export function getFoundationDifficulties(progress, packId) {
  const clean = sanitizeFoundationProgress(progress);
  const cards = [];
  for (const [activityId, metadata] of Object.entries(FOUNDATION_ACTIVITY_INFO)) {
    if (packId !== undefined && metadata.packId !== packId) continue;
    const records = clean.attempts
      .filter((attempt) => attempt.packId === metadata.packId)
      .flatMap((attempt) =>
        attempt.rounds
          .filter((round) => round.activityId === activityId)
          .map((round) => ({ attempt, round })),
      );
    const supported = records.filter(({ round }) => needsSupport(round)).sort(latestRoundFirst);
    if (!supported.length) continue;
    const learningSource = supported.find(({ attempt }) => attempt.mode === 'learn');
    const source = learningSource || supported[0];
    const practices = records
      .filter(
        ({ attempt, round }) =>
          attempt.mode === 'practice' &&
          attempt.completed &&
          attempt.targetActivityIds.includes(activityId) &&
          round.answered &&
          (!learningSource || attempt.startedAt >= learningSource.round.lastAt),
      )
      .sort(latestRoundFirst);
    const latestPractice = practices[0];
    cards.push({
      packId: metadata.packId,
      activityId,
      title: metadata.title,
      reason: supportReason(source, metadata),
      wrongCount: records.reduce((sum, { round }) => sum + round.wrongOptionIds.length, 0),
      hintCount: records.reduce((sum, { round }) => sum + round.hintCount, 0),
      referenceCount: records.reduce((sum, { round }) => sum + round.referenceCount, 0),
      lastAt: supported[0].round.lastAt,
      practiceStatus: !latestPractice
        ? 'unpracticed'
        : needsSupport(latestPractice.round)
          ? 'needs-support'
          : 'smooth',
      lastPracticedAt: latestPractice?.attempt.endedAt ?? null,
      sourceAttemptId: source.attempt.id,
    });
  }
  const rank = (card) =>
    card.practiceStatus === 'smooth'
      ? 3
      : card.practiceStatus === 'unpracticed' && card.wrongCount
        ? 0
        : card.practiceStatus === 'needs-support'
          ? 1
          : 2;
  return cards.sort(
    (left, right) =>
      rank(left) - rank(right) ||
      right.lastAt - left.lastAt ||
      left.activityId.localeCompare(right.activityId),
  );
}

export function hasFoundationActivity(progress) {
  const clean = sanitizeFoundationProgress(progress);
  return clean.attempts.length > 0 || Object.keys(clean.packs).length > 0;
}
