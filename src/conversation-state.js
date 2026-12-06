import { CONVERSATIONS, CONVERSATION_ROUND_INFO } from './conversation-content.js';

const MAX_ATTEMPTS = 50;
const MAX_TIMESTAMP = 8.64e15;
const catalogue = new Map(CONVERSATIONS.map((item) => [item.id, item]));
const conversationRecordIds = new Set([...catalogue.keys(), ...Object.keys(CONVERSATION_ROUND_INFO)]);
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

/** Read bounded plain data without invoking getters, functions, or toJSON. */
function dataCopy(input, requireComplete = false) {
  const visited = new WeakSet();
  let nodes = 0;
  function copy(value, depth = 0) {
    nodes += 1;
    if (nodes > 50000 || depth > 16) {
      if (requireComplete) throw new RangeError('conversation-data-limit');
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
      if (requireComplete && descriptors.length?.value > 2000)
        throw new RangeError('conversation-data-limit');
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

export function isConversationRecordId(id) {
  return conversationRecordIds.has(id);
}

export function createConversationProgress() {
  return { version: 1, stories: {}, attempts: [] };
}

function sanitizeRound(value, conversation, startedAt) {
  if (!isRecord(value) || !conversation.roundIds.includes(value.roundId)) return null;
  const metadata = CONVERSATION_ROUND_INFO[value.roundId];
  const wrong = new Set(Array.isArray(value.wrongOptionIds) ? value.wrongOptionIds : []);
  const round = {
    roundId: value.roundId,
    wrongOptionIds: metadata.optionIds.filter((id) => wrong.has(id)),
    hintCount: count(value.hintCount),
    referenceCount: count(value.referenceCount),
    selfCheckCount: count(value.selfCheckCount),
    method: ['choice', 'typed', 'oral'].includes(value.method) ? value.method : 'choice',
    answered: value.answered === true,
    assisted: value.assisted === true,
    lastAt: isTimestamp(value.lastAt) ? Math.max(startedAt, timeOf(value.lastAt)) : startedAt,
  };
  if (metadata.optionIds.includes(value.optionId)) round.optionId = value.optionId;
  return round;
}

function mergeRound(latest, current) {
  const recent =
    current.lastAt > latest.lastAt ||
    (current.lastAt === latest.lastAt && current.answered && !latest.answered)
      ? current
      : latest;
  const older = recent === current ? latest : current;
  const wrong = new Set([...latest.wrongOptionIds, ...current.wrongOptionIds]);
  const merged = {
    roundId: latest.roundId,
    wrongOptionIds: CONVERSATION_ROUND_INFO[latest.roundId].optionIds.filter((id) => wrong.has(id)),
    hintCount: Math.max(latest.hintCount, current.hintCount),
    referenceCount: Math.max(latest.referenceCount, current.referenceCount),
    selfCheckCount: Math.max(latest.selfCheckCount, current.selfCheckCount),
    method: recent.method,
    answered: latest.answered || current.answered,
    assisted: latest.assisted || current.assisted,
    lastAt: Math.max(latest.lastAt, current.lastAt),
  };
  const optionId = recent.optionId ?? older.optionId;
  if (optionId) merged.optionId = optionId;
  return merged;
}

function validCompletion(attempt) {
  if (
    !attempt.completed ||
    attempt.endedAt === null ||
    attempt.rounds.some((round) => round.lastAt > attempt.endedAt)
  )
    return false;
  const answered = new Set(attempt.rounds.filter((round) => round.answered).map((round) => round.roundId));
  return attempt.mode === 'story'
    ? catalogue.get(attempt.conversationId).roundIds.every((id) => answered.has(id))
    : attempt.rounds.length === 3 && answered.size === 3 && attempt.targets.every((id) => answered.has(id));
}

function sanitizeAttempt(value) {
  if (
    !isRecord(value) ||
    !safeAttemptId(value.id) ||
    !catalogue.has(value.conversationId) ||
    !['story', 'practice'].includes(value.mode) ||
    !isTimestamp(value.startedAt)
  )
    return null;
  const conversation = catalogue.get(value.conversationId);
  if (!conversation.variants.some((variant) => variant.id === value.variantId)) return null;
  const startedAt = timeOf(value.startedAt);
  const records = new Map();
  for (const valueRound of Array.isArray(value.rounds) ? value.rounds : []) {
    const round = sanitizeRound(valueRound, conversation, startedAt);
    if (!round) continue;
    records.set(
      round.roundId,
      records.has(round.roundId) ? mergeRound(records.get(round.roundId), round) : round,
    );
  }
  const rounds = conversation.roundIds.filter((id) => records.has(id)).map((id) => records.get(id));
  const targetIds = new Set(Array.isArray(value.targets) ? value.targets : []);
  const attempt = {
    id: value.id,
    conversationId: conversation.id,
    variantId: value.variantId,
    mode: value.mode,
    startedAt,
    endedAt: isTimestamp(value.endedAt) && value.endedAt >= startedAt ? timeOf(value.endedAt) : null,
    completed: value.completed === true,
    targets:
      value.mode === 'practice' ? conversation.roundIds.filter((id) => targetIds.has(id)).slice(0, 2) : [],
    rounds,
  };
  attempt.completed = validCompletion(attempt);
  return attempt;
}

function sameScope(latest, current) {
  return ['conversationId', 'variantId', 'mode', 'startedAt'].every((key) => latest[key] === current[key]);
}

function mergeAttempt(latest, current) {
  if (!sameScope(latest, current)) return latest;
  const conversation = catalogue.get(latest.conversationId);
  const rounds = new Map(latest.rounds.map((round) => [round.roundId, round]));
  for (const round of current.rounds) {
    rounds.set(
      round.roundId,
      rounds.has(round.roundId) ? mergeRound(rounds.get(round.roundId), round) : round,
    );
  }
  const targets = new Set([...latest.targets, ...current.targets]);
  const endedAt =
    latest.endedAt === null
      ? current.endedAt
      : current.endedAt === null
        ? latest.endedAt
        : Math.max(latest.endedAt, current.endedAt);
  const merged = {
    ...latest,
    endedAt,
    completed: latest.completed || current.completed,
    targets: conversation.roundIds.filter((id) => targets.has(id)).slice(0, 2),
    rounds: conversation.roundIds.filter((id) => rounds.has(id)).map((id) => rounds.get(id)),
  };
  merged.completed = validCompletion(merged);
  return merged;
}

const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const recentFirst = (left, right) => activityAt(right) - activityAt(left) || left.id.localeCompare(right.id);

function mergeStory(stories, id, firstCompletedAt, lastCompletedAt) {
  const previous = stories[id];
  stories[id] = {
    firstCompletedAt: previous ? Math.min(previous.firstCompletedAt, firstCompletedAt) : firstCompletedAt,
    lastCompletedAt: previous ? Math.max(previous.lastCompletedAt, lastCompletedAt) : lastCompletedAt,
  };
}

function sanitizeStories(value) {
  const stories = {};
  if (!isRecord(value)) return stories;
  for (const id of catalogue.keys()) {
    const record = value[id];
    if (
      !isRecord(record) ||
      !isTimestamp(record.firstCompletedAt) ||
      !isTimestamp(record.lastCompletedAt) ||
      record.lastCompletedAt < record.firstCompletedAt
    )
      continue;
    mergeStory(stories, id, timeOf(record.firstCompletedAt), timeOf(record.lastCompletedAt));
  }
  return stories;
}

function finishProgress(stories, attempts) {
  const records = [...attempts.values()];
  for (const attempt of records) {
    if (attempt.mode === 'story' && attempt.completed) {
      mergeStory(stories, attempt.conversationId, attempt.endedAt, attempt.endedAt);
    }
  }
  const orderedStories = {};
  for (const id of catalogue.keys()) if (stories[id]) orderedStories[id] = stories[id];
  return { version: 1, stories: orderedStories, attempts: records.sort(recentFirst).slice(0, MAX_ATTEMPTS) };
}

/** Private expressions and runtime context are never fields in the saved snapshot. */
export function sanitizeConversationProgress(value, requireCompleteCopy = false) {
  const data = dataCopy(value, requireCompleteCopy);
  if (!isRecord(data) || data.version !== 1) return createConversationProgress();
  const stories = sanitizeStories(data.stories);
  const attempts = new Map();
  for (const valueAttempt of Array.isArray(data.attempts) ? data.attempts : []) {
    const attempt = sanitizeAttempt(valueAttempt);
    if (!attempt) continue;
    attempts.set(
      attempt.id,
      attempts.has(attempt.id) ? mergeAttempt(attempts.get(attempt.id), attempt) : attempt,
    );
  }
  return finishProgress(stories, attempts);
}

/** Stored snapshots win scope conflicts; the same attempt's counts are maxima, never sums. */
export function mergeConversationProgress(latestProgress, currentProgress) {
  const latest = sanitizeConversationProgress(latestProgress);
  const current = sanitizeConversationProgress(currentProgress);
  const stories = latest.stories;
  for (const [id, record] of Object.entries(current.stories)) {
    mergeStory(stories, id, record.firstCompletedAt, record.lastCompletedAt);
  }
  const attempts = new Map(latest.attempts.map((attempt) => [attempt.id, attempt]));
  for (const attempt of current.attempts) {
    attempts.set(
      attempt.id,
      attempts.has(attempt.id) ? mergeAttempt(attempts.get(attempt.id), attempt) : attempt,
    );
  }
  return finishProgress(stories, attempts);
}

export function recordConversationAttempt(progress, snapshot) {
  const clean = sanitizeConversationProgress(progress);
  const attempt = sanitizeAttempt(dataCopy(snapshot));
  if (!attempt) return clean;
  const attempts = new Map(clean.attempts.map((record) => [record.id, record]));
  const stored = attempts.get(attempt.id);
  if (stored && !sameScope(stored, attempt)) return clean;
  attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  return finishProgress(clean.stories, attempts);
}

/** Counts cover retained recent records; completed story history survives detail pruning. */
export function getConversationSummary(progress, conversationId) {
  const clean = sanitizeConversationProgress(progress);
  const selected =
    conversationId === undefined ? CONVERSATIONS : CONVERSATIONS.filter((item) => item.id === conversationId);
  const ids = new Set(selected.map((item) => item.id));
  const attempts = clean.attempts.filter((attempt) => ids.has(attempt.conversationId));
  return {
    completedCount: selected.filter((item) => Object.hasOwn(clean.stories, item.id)).length,
    totalCount: selected.length,
    attemptCount: attempts.length,
    practiceCount: attempts.filter((attempt) => attempt.mode === 'practice' && attempt.completed).length,
  };
}

const needsSupport = (round) =>
  round.wrongOptionIds.length > 0 || round.hintCount > 0 || (round.referenceCount > 0 && round.assisted);
const hasRoundActivity = (round) => round.answered || needsSupport(round) || round.selfCheckCount > 0;
const latestRoundFirst = (left, right) =>
  right.round.lastAt - left.round.lastAt || recentFirst(left.attempt, right.attempt);

function supportReason(wrongCount, hintCount, referenceCount, metadata) {
  if (wrongCount) return metadata.reason;
  if (hintCount && referenceCount) return '这轮主动使用过提示和参考，可以再独立试一次';
  return hintCount ? '这轮主动使用过提示，可以再独立试一次' : '这轮主动查看过参考，可以再独立试一次';
}

/** Cards describe observed support and choices, never a proficiency or pronunciation score. */
export function getConversationDifficulties(progress, conversationId) {
  const clean = sanitizeConversationProgress(progress);
  const cards = [];
  for (const [roundId, metadata] of Object.entries(CONVERSATION_ROUND_INFO)) {
    if (conversationId !== undefined && conversationId !== metadata.conversationId) continue;
    const records = clean.attempts
      .filter((attempt) => attempt.conversationId === metadata.conversationId)
      .flatMap((attempt) =>
        attempt.rounds.filter((round) => round.roundId === roundId).map((round) => ({ attempt, round })),
      );
    const difficulties = records.filter(({ round }) => needsSupport(round)).sort(latestRoundFirst);
    if (!difficulties.length) continue;
    const storySource = difficulties.find(({ attempt }) => attempt.mode === 'story');
    const source = storySource || difficulties[0];
    const wrongCount = records.reduce((sum, { round }) => sum + round.wrongOptionIds.length, 0);
    const hintCount = records.reduce((sum, { round }) => sum + round.hintCount, 0);
    const referenceCount = records.reduce(
      (sum, { round }) => sum + (round.assisted ? round.referenceCount : 0),
      0,
    );
    const practices = records
      .filter(
        ({ attempt, round }) =>
          attempt.mode === 'practice' && attempt.targets.includes(roundId) && hasRoundActivity(round),
      )
      .sort(latestRoundFirst);
    const eligible = practices.filter(
      ({ attempt, round }) =>
        (!storySource ||
          (attempt.startedAt >= storySource.round.lastAt && round.lastAt >= storySource.round.lastAt)) &&
        (needsSupport(round) || (attempt.completed && round.answered)),
    );
    const latestPractice = eligible[0];
    cards.push({
      conversationId: metadata.conversationId,
      roundId,
      title: metadata.title,
      reason: supportReason(wrongCount, hintCount, referenceCount, metadata),
      wrongCount,
      hintCount,
      referenceCount,
      lastAt: difficulties[0].round.lastAt,
      practiceStatus: !latestPractice
        ? 'unpracticed'
        : needsSupport(latestPractice.round)
          ? 'needs-support'
          : 'smooth',
      lastPracticedAt: practices[0]?.round.lastAt ?? null,
      sourceAttemptId: source.attempt.id,
      variantId: source.attempt.variantId,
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
      rank(left) - rank(right) || right.lastAt - left.lastAt || left.roundId.localeCompare(right.roundId),
  );
}

export function hasConversationActivity(progress) {
  const clean = sanitizeConversationProgress(progress);
  return clean.attempts.length > 0 || Object.keys(clean.stories).length > 0;
}
