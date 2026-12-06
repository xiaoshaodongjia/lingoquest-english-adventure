import { getUnitMetadata } from './unit-content.js';

export const MAX_WORD_PRACTICE_ATTEMPTS = 50;
export const MAX_WORD_PRACTICE_WORDS = 3;
const MAX_TIME = 8.64e15;
export const WORD_PRACTICE_PROMPT_LABELS = Object.freeze({
  recall: '中文回想',
  dictation: '听词拼写',
  'listening-sentence': '听句试写',
});
const PROMPT_MODES = Object.keys(WORD_PRACTICE_PROMPT_LABELS);
function promptOf(input) {
  if (
    !PROMPT_MODES.includes(input?.promptMode) ||
    !Number.isSafeInteger(input?.promptVersion) ||
    input.promptVersion <= 0
  )
    return {};
  const index = input.promptSentenceIndex;
  return {
    promptMode: input.promptMode,
    promptVersion: input.promptVersion,
    ...(input.promptMode === 'listening-sentence' && Number.isSafeInteger(index) && index >= 0
      ? { promptSentenceIndex: index }
      : {}),
  };
}
function mergePrompt(...rounds) {
  const chosen = rounds
    .filter((round) => promptOf(round).promptMode)
    .sort(
      (a, b) =>
        b.promptVersion - a.promptVersion ||
        a.promptMode.localeCompare(b.promptMode) ||
        (promptOf(a).promptSentenceIndex ?? -1) - (promptOf(b).promptSentenceIndex ?? -1),
    )[0];
  return promptOf(chosen);
}
const time = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_TIME;
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => {
  try {
    return Object.getOwnPropertyDescriptor(value || {}, key)?.value;
  } catch {
    return undefined;
  }
};
function copyData(input, strict = false) {
  let nodes = 0;
  const visited = new WeakSet();
  function copy(value, depth = 0) {
    if (++nodes > 50000 || depth > 16) {
      if (strict) throw new RangeError('word-practice-data-limit');
      return null;
    }
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'object' || visited.has(value)) return null;
    if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
      return null;
    visited.add(value);
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const output = Array.isArray(value) ? [] : Object.create(null);
    if (Array.isArray(value)) {
      const length = descriptors.length?.value ?? 0;
      if (strict && length > 2000) throw new RangeError('word-practice-data-limit');
      for (let index = 0; index < Math.min(length, 2000); index++)
        output.push(copy(descriptors[index]?.value, depth + 1));
    } else
      for (const [key, descriptor] of Object.entries(descriptors)) {
        if (
          descriptor.enumerable &&
          Object.hasOwn(descriptor, 'value') &&
          !['constructor', 'prototype', '__proto__'].includes(key)
        )
          output[key] = copy(descriptor.value, depth + 1);
      }
    visited.delete(value);
    return output;
  }
  try {
    return copy(input);
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

export function getWordPracticeTargets(unitId, input) {
  if (typeof unitId !== 'string') return [];
  try {
    if (!Array.isArray(input)) return [];
  } catch {
    return [];
  }
  const unit = getUnitMetadata(unitId),
    length = own(input, 'length');
  if (
    !unit ||
    !Array.isArray(input) ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > MAX_WORD_PRACTICE_WORDS
  )
    return [];
  const ids = Array.from({ length }, (_, index) => own(input, String(index)));
  if (ids.some((id) => typeof id !== 'string' || !unit.wordIds.includes(id)) || new Set(ids).size !== length)
    return [];
  return unit.wordIds.filter((id) => ids.includes(id));
}
export function createWordPracticeProgress() {
  return { version: 1, attempts: [] };
}
function roundOf(input, ids, startedAt) {
  if (!record(input) || !ids.includes(input.wordId)) return null;
  const outcome = ['self-checked', 'needs-practice'].includes(input.outcome) ? input.outcome : null;
  const cardSeen = input.cardSeen === true;
  const confirmed = input.confirmed === true && cardSeen && outcome !== null;
  return {
    wordId: input.wordId,
    cardSeen,
    didTry: input.didTry === true,
    confirmed,
    outcome: confirmed ? outcome : null,
    lastAt: time(input.lastAt) ? Math.max(startedAt, Math.floor(input.lastAt)) : startedAt,
    ...promptOf(input),
  };
}
const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const recentFirst = (left, right) => activityAt(right) - activityAt(left) || left.id.localeCompare(right.id);
function complete(attempt) {
  return (
    attempt.completed &&
    attempt.endedAt !== null &&
    attempt.rounds.length === attempt.wordIds.length &&
    attempt.wordIds.every((id) =>
      attempt.rounds.some(
        (round) =>
          round.wordId === id && round.confirmed && round.cardSeen && round.lastAt <= attempt.endedAt,
      ),
    )
  );
}
function mergeRound(latest, current) {
  const confirmed = latest.confirmed ? latest : current.confirmed ? current : null;
  return {
    wordId: latest.wordId,
    cardSeen: latest.cardSeen || current.cardSeen,
    didTry: latest.didTry || current.didTry,
    confirmed: Boolean(confirmed),
    outcome: confirmed?.outcome ?? null,
    lastAt: Math.max(latest.lastAt, current.lastAt),
    ...mergePrompt(latest, current),
  };
}
function attemptOf(value) {
  if (
    !record(value) ||
    typeof value.id !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value.id) ||
    ['constructor', 'prototype', '__proto__'].includes(value.id) ||
    !time(value.startedAt)
  )
    return null;
  const ids = getWordPracticeTargets(value.unitId, value.wordIds);
  if (!ids.length) return null;
  const startedAt = Math.floor(value.startedAt);
  const rounds = new Map();
  for (const input of Array.isArray(value.rounds) ? value.rounds : []) {
    const round = roundOf(input, ids, startedAt);
    if (round)
      rounds.set(
        round.wordId,
        rounds.has(round.wordId) ? mergeRound(rounds.get(round.wordId), round) : round,
      );
  }
  const attempt = {
    id: value.id,
    unitId: value.unitId,
    wordIds: ids,
    startedAt,
    endedAt: time(value.endedAt) && value.endedAt >= startedAt ? Math.floor(value.endedAt) : null,
    completed: value.completed === true,
    rounds: ids.filter((id) => rounds.has(id)).map((id) => rounds.get(id)),
  };
  attempt.completed = Boolean(complete(attempt));
  return attempt;
}
function sameScope(latest, current) {
  return (
    latest.unitId === current.unitId &&
    latest.startedAt === current.startedAt &&
    latest.wordIds.join(',') === current.wordIds.join(',')
  );
}
function mergeAttempt(latest, current) {
  if (!sameScope(latest, current)) return latest;
  const rounds = new Map(latest.rounds.map((round) => [round.wordId, round]));
  for (const round of current.rounds)
    rounds.set(round.wordId, rounds.has(round.wordId) ? mergeRound(rounds.get(round.wordId), round) : round);
  const completed = latest.completed || current.completed;
  const endings = [latest, current]
    .filter((attempt) => attempt.endedAt !== null && (!completed || attempt.completed))
    .map((attempt) => attempt.endedAt);
  const endedAt = endings.length ? Math.max(...endings) : null;
  const attempt = {
    ...latest,
    completed,
    endedAt,
    rounds: latest.wordIds
      .filter((id) => rounds.has(id))
      .map((id) => {
        const round = rounds.get(id);
        if (!completed) return round;
        const result = { ...round, lastAt: Math.min(round.lastAt, endedAt) };
        delete result.promptMode;
        delete result.promptVersion;
        delete result.promptSentenceIndex;
        return {
          ...result,
          ...mergePrompt(
            ...[latest, current]
              .filter((attempt) => attempt.completed)
              .map((attempt) => attempt.rounds.find((item) => item.wordId === id))
              .filter(Boolean),
          ),
        };
      }),
  };
  attempt.completed = Boolean(complete(attempt));
  return attempt;
}
export function sanitizeWordPracticeProgress(input, strict = false) {
  const data = copyData(input, strict);
  if (!record(data) || data.version !== 1) return createWordPracticeProgress();
  const attempts = new Map();
  for (const value of Array.isArray(data.attempts) ? data.attempts : []) {
    const attempt = attemptOf(value);
    if (attempt)
      attempts.set(
        attempt.id,
        attempts.has(attempt.id) ? mergeAttempt(attempts.get(attempt.id), attempt) : attempt,
      );
  }
  return {
    version: 1,
    attempts: [...attempts.values()].sort(recentFirst).slice(0, MAX_WORD_PRACTICE_ATTEMPTS),
  };
}
export function recordWordPracticeAttempt(progress, input) {
  const clean = sanitizeWordPracticeProgress(progress),
    attempt = attemptOf(copyData(input));
  if (!attempt) return clean;
  const attempts = new Map(clean.attempts.map((attempt) => [attempt.id, attempt]));
  const stored = attempts.get(attempt.id);
  if (stored && !sameScope(stored, attempt)) return clean;
  attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  return {
    version: 1,
    attempts: [...attempts.values()].sort(recentFirst).slice(0, MAX_WORD_PRACTICE_ATTEMPTS),
  };
}
export function mergeWordPracticeProgress(latest, current) {
  let merged = sanitizeWordPracticeProgress(latest);
  for (const attempt of sanitizeWordPracticeProgress(current).attempts)
    merged = recordWordPracticeAttempt(merged, attempt);
  return merged;
}
export function hasWordPracticeActivity(progress) {
  return sanitizeWordPracticeProgress(progress).attempts.length > 0;
}

const freezeRecord = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const part of Object.values(value)) freezeRecord(part);
    Object.freeze(value);
  }
  return value;
};

function recordPracticeOf(attempt, now) {
  if (
    !attempt ||
    attempt.startedAt > now ||
    (attempt.endedAt !== null && attempt.endedAt > now) ||
    attempt.rounds.some((round) => round.lastAt > now)
  )
    return null;
  const rounds = new Map(attempt.rounds.map((round) => [round.wordId, round]));
  const firstUnconfirmed = attempt.wordIds.findIndex((id) => !rounds.get(id)?.confirmed);
  const wordIndex = firstUnconfirmed === -1 ? attempt.wordIds.length - 1 : firstUnconfirmed;
  const laterObserved = attempt.wordIds.slice(wordIndex + 1).some((id) => rounds.get(id)?.cardSeen);
  const mode = attempt.completed || laterObserved ? 'replay' : 'resume';
  const promptMode =
    mode === 'resume'
      ? (promptOf(rounds.get(attempt.wordIds[wordIndex])).promptMode ??
        promptOf(rounds.get(attempt.wordIds[wordIndex - 1])).promptMode ??
        'recall')
      : ([...attempt.wordIds]
          .reverse()
          .map((id) => promptOf(rounds.get(id)).promptMode)
          .find(Boolean) ?? 'recall');
  const promptSentenceIndex = promptOf(rounds.get(attempt.wordIds[wordIndex])).promptSentenceIndex;
  return freezeRecord({
    mode,
    promptMode,
    ...(mode === 'resume'
      ? {
          ...(promptMode === 'listening-sentence' && promptSentenceIndex !== undefined
            ? { promptSentenceIndex }
            : {}),
        }
      : {}),
    attempt,
    wordIds: [...attempt.wordIds],
    unitId: attempt.unitId,
    wordIndex: mode === 'resume' ? wordIndex : 0,
    confirmedCount: attempt.rounds.filter((round) => round.confirmed).length,
    phase: mode === 'resume' && rounds.get(attempt.wordIds[wordIndex])?.cardSeen ? 'card' : 'try',
  });
}

/** List current retained attempts through the same original-scope resolver. */
export function getWordPracticeRecords(progress, options = {}) {
  const requestedTime = own(options, 'now');
  const now = time(requestedTime) ? Math.floor(requestedTime) : Date.now();
  return sanitizeWordPracticeProgress(progress)
    .attempts.map((attempt) => recordPracticeOf(attempt, now))
    .filter(Boolean);
}

/** Resolve only a real retained attempt; never infer completion from a confirmed draft. */
export function getWordPracticeRecordPractice(progress, attemptId, options = {}) {
  if (typeof attemptId !== 'string' || !attemptId || attemptId.length > 160) return null;
  const requestedTime = own(options, 'now');
  const now = time(requestedTime) ? Math.floor(requestedTime) : Date.now();
  return recordPracticeOf(
    sanitizeWordPracticeProgress(progress).attempts.find((item) => item.id === attemptId),
    now,
  );
}

/** Describe only a resolved original-scope continuation, without exposing the answer. */
export function getWordPracticeResumeDescription(record) {
  if (own(record, 'mode') !== 'resume') return '';
  const wordIds = own(record, 'wordIds'),
    count = own(wordIds, 'length'),
    index = own(record, 'wordIndex'),
    confirmed = own(record, 'confirmedCount'),
    phase = own(record, 'phase'),
    promptMode = own(record, 'promptMode'),
    label = typeof promptMode === 'string' ? own(WORD_PRACTICE_PROMPT_LABELS, promptMode) : undefined;
  let array = false;
  try {
    array = Array.isArray(wordIds);
  } catch {
    return '';
  }
  if (
    !array ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > MAX_WORD_PRACTICE_WORDS ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= count ||
    !Number.isInteger(confirmed) ||
    confirmed < 0 ||
    confirmed > count ||
    !['try', 'card'].includes(phase) ||
    typeof label !== 'string'
  )
    return '';
  if (confirmed === count) return '回到最后一张，确认完成这次小练习。';
  return `续练方式：${label} · 第 ${index + 1} / ${count} 张词卡。${phase === 'card' ? '这张已看过原卡，继续对照和自查。' : '继续上次的原范围和位置。'}`;
}

/** A repeat default is an upcoming choice, never an inferred historical practice fact. */
export function getWordPracticeReplayDescription(record) {
  if (own(record, 'mode') !== 'replay') return '';
  const promptMode = own(record, 'promptMode');
  const label = typeof promptMode === 'string' ? own(WORD_PRACTICE_PROMPT_LABELS, promptMode) : undefined;
  if (typeof label !== 'string') return '';
  return `再练默认：${label}；从所选范围的第一张开始，原记录保留。`;
}

/** A later complete practice shadows an older inactive draft only in the same original scope. */
export function getWordPracticeContinuation(progress, unitId, options = {}) {
  if (typeof unitId !== 'string' || !getUnitMetadata(unitId)) return null;
  const requestedTime = own(options, 'now');
  const now = time(requestedTime) ? Math.floor(requestedTime) : Date.now();
  const records = sanitizeWordPracticeProgress(progress)
    .attempts.filter((attempt) => attempt.unitId === unitId)
    .map((attempt) => recordPracticeOf(attempt, now))
    .filter(Boolean);
  return (
    records.find(
      (record) =>
        record.mode === 'resume' &&
        !records.some(
          (other) =>
            other.attempt.completed &&
            other.attempt.startedAt >= record.attempt.startedAt &&
            other.attempt.endedAt >= activityAt(record.attempt) &&
            other.wordIds.join(',') === record.wordIds.join(','),
        ),
    ) || null
  );
}

/** This attempt's confirmed requests select a fresh practice, never a mastery or recall queue. */
export function getWordPracticeMarkedPractice(progress, attemptId, options = {}) {
  const record = getWordPracticeRecordPractice(progress, attemptId, options);
  if (!record) return null;
  const wordIds = record.wordIds.filter((id) =>
    record.attempt.rounds.some(
      (round) =>
        round.wordId === id && round.cardSeen && round.confirmed && round.outcome === 'needs-practice',
    ),
  );
  if (!wordIds.length) return null;
  return freezeRecord({
    mode: 'marked',
    promptMode: record.promptMode,
    attempt: record.attempt,
    unitId: record.unitId,
    wordIds,
    sourceWordCount: record.wordIds.length,
  });
}
