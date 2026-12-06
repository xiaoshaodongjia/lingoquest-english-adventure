import { UNIT_CATALOGUE, UNIT_RECORD_INFO, getUnitMetadata } from './unit-content.js';

const MAX_ATTEMPTS = 50;
const MAX_TIME = 8.64e15;
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_TIME;
const count = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.floor(value))) : 0;
const safeId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const matches = (condition, context) =>
  Object.entries(condition).every(([key, value]) => context[key] === value);
const counterKeys = [
  'hintCount',
  'referenceCount',
  'textRevealCount',
  'audioRequestedCount',
  'clarificationCount',
  'retryCount',
];

// Backups may contain foreign objects. Read only bounded plain data descriptors.
function plainCopy(input, requireComplete = false) {
  const visited = new WeakSet();
  let nodes = 0;
  function copy(value, depth = 0) {
    if (++nodes > 50000 || depth > 15) {
      if (requireComplete) throw new RangeError('unit-data-limit');
      return null;
    }
    if (value === null || ['boolean', 'string'].includes(typeof value)) return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'object' || visited.has(value)) return null;
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return null;
    visited.add(value);
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const out = Array.isArray(value) ? [] : Object.create(null);
    if (Array.isArray(value)) {
      if (requireComplete && descriptors.length?.value > 2000) throw new RangeError('unit-data-limit');
      for (let index = 0; index < Math.min(descriptors.length?.value ?? 0, 2000); index += 1) {
        out.push(
          Object.hasOwn(descriptors[index] ?? {}, 'value') ? copy(descriptors[index].value, depth + 1) : null,
        );
      }
    } else {
      for (const [key, descriptor] of Object.entries(descriptors)) {
        if (
          descriptor.enumerable &&
          Object.hasOwn(descriptor, 'value') &&
          !['__proto__', 'constructor', 'prototype'].includes(key)
        )
          out[key] = copy(descriptor.value, depth + 1);
      }
    }
    visited.delete(value);
    return out;
  }
  try {
    return copy(input);
  } catch (error) {
    if (requireComplete) throw error;
    return null;
  }
}

export function isUnitRecordId(id) {
  return typeof id === 'string' && id.startsWith('unit-');
}
export function createUnitProgress() {
  return { version: 1, completed: {}, attempts: [] };
}

function mergeObservation(left, right) {
  const recent = right.lastAt >= left.lastAt ? right : left;
  const confirmed = left.answered ? left : right;
  const out = {
    ...recent,
    answered: left.answered || right.answered,
    optionId: confirmed.answered ? confirmed.optionId : null,
    responseKind: confirmed.answered ? confirmed.responseKind : recent.responseKind,
    wrongOptionIds: [...new Set([...left.wrongOptionIds, ...right.wrongOptionIds])],
    presentation: left.presentation === right.presentation ? left.presentation : 'mixed',
    lastAt: Math.max(left.lastAt, right.lastAt),
  };
  for (const key of counterKeys) out[key] = Math.max(left[key], right[key]);
  return out;
}

function sanitizeAttempt(value) {
  if (!isRecord(value) || !safeId(value.id) || !isTime(value.startedAt)) return null;
  const meta = getUnitMetadata(value.unitId);
  if (!meta) return null;
  const startedAt = Math.floor(value.startedAt);
  const shown = new Set(Array.isArray(value.shownWordIds) ? value.shownWordIds : []);
  const attempt = {
    id: value.id,
    unitId: meta.id,
    startedAt,
    endedAt: isTime(value.endedAt) && value.endedAt >= startedAt ? Math.floor(value.endedAt) : null,
    completed: false,
    shownWordIds: meta.wordIds.filter((id) => shown.has(id)),
    rounds: [],
  };
  const context = { ...meta.contextDefaults };
  const inputRounds = new Map();
  for (const raw of Array.isArray(value.rounds) ? value.rounds : []) {
    if (!isRecord(raw) || !meta.stepIds.includes(raw.stepId)) continue;
    const info = UNIT_RECORD_INFO[raw.stepId];
    const observation = {
      stepId: raw.stepId,
      kind: info.kind,
      answered: raw.answered === true,
      optionId: typeof raw.optionId === 'string' ? raw.optionId : null,
      responseKind: ['materials', 'choice', 'ordered', 'recognized', 'self-check', 'reflection'].includes(
        raw.responseKind,
      )
        ? raw.responseKind
        : null,
      wrongOptionIds: [
        ...new Set(
          (Array.isArray(raw.wrongOptionIds) ? raw.wrongOptionIds : []).filter((id) =>
            info.options.some((option) => option.id === id && !option.acceptable),
          ),
        ),
      ],
      presentation: ['audio-requested', 'mixed'].includes(raw.presentation) ? raw.presentation : 'text',
      lastAt: isTime(raw.lastAt) ? Math.max(startedAt, Math.floor(raw.lastAt)) : startedAt,
    };
    for (const key of counterKeys) observation[key] = count(raw[key]);
    if (info.kind !== 'order') observation.retryCount = 0;
    if (!info.canClarify) observation.clarificationCount = 0;
    const stored = inputRounds.get(raw.stepId);
    // Conflicting confirmed choices cannot manufacture a different branch of a run.
    if (stored?.answered && observation.answered && stored.optionId !== observation.optionId) continue;
    inputRounds.set(raw.stepId, stored ? mergeObservation(stored, observation) : observation);
  }
  let prefixComplete = true;
  for (const stepId of meta.stepIds) {
    const info = UNIT_RECORD_INFO[stepId];
    const round = inputRounds.get(stepId);
    if (!round) {
      prefixComplete = false;
      continue;
    }
    const option = info.options.find(
      (item) => item.id === round.optionId && item.acceptable && matches(item.when, context),
    );
    const materialsReady = info.requiredWordIds.every((id) => attempt.shownWordIds.includes(id));
    const expectedKind = {
      teach: 'materials',
      recognize: 'choice',
      choice: 'choice',
      order: 'ordered',
      express: 'recognized',
      review: 'reflection',
    }[info.kind];
    const validResponse =
      info.kind === 'teach'
        ? info.taughtWordIds.every((id) => attempt.shownWordIds.includes(id)) &&
          round.responseKind === 'materials'
        : info.kind === 'express' && round.responseKind === 'self-check'
          ? round.optionId === null && round.referenceCount > 0
          : Boolean(option && round.responseKind === expectedKind);
    round.answered = round.answered && prefixComplete && materialsReady && validResponse;
    if (!round.answered) {
      round.optionId = null;
      round.responseKind = null;
      prefixComplete = false;
    } else if (option) Object.assign(context, option.effects);
    attempt.rounds.push(round);
  }
  attempt.completed =
    value.completed === true &&
    prefixComplete &&
    attempt.rounds.length === meta.stepIds.length &&
    attempt.endedAt !== null &&
    attempt.rounds.every((round) => round.lastAt <= attempt.endedAt);
  return attempt;
}

export function getUnitAttemptContext(input) {
  const attempt = sanitizeAttempt(plainCopy(input));
  const meta = attempt && getUnitMetadata(attempt.unitId);
  if (!meta) return {};
  const context = { ...meta.contextDefaults };
  for (const round of attempt.rounds) {
    if (!round.answered || !round.optionId) continue;
    const option = UNIT_RECORD_INFO[round.stepId].options.find(
      (item) => item.id === round.optionId && matches(item.when, context),
    );
    if (option) Object.assign(context, option.effects);
  }
  return context;
}

const sameScope = (left, right) => left.unitId === right.unitId && left.startedAt === right.startedAt;
function contradictoryChoices(left, right) {
  return left.rounds.some(
    (round) =>
      round.answered &&
      right.rounds.some(
        (incoming) =>
          incoming.stepId === round.stepId && incoming.answered && round.optionId !== incoming.optionId,
      ),
  );
}

/** Another page's confirmed answers take precedence over a stale view of the same run. */
export function hasNewerUnitAnswers(savedInput, currentInput) {
  const saved = sanitizeAttempt(plainCopy(savedInput));
  const current = sanitizeAttempt(plainCopy(currentInput));
  if (!saved || !current) return false;
  return (
    !sameScope(saved, current) ||
    contradictoryChoices(saved, current) ||
    (saved.completed && !current.completed) ||
    saved.rounds.some(
      (round) =>
        round.answered &&
        !current.rounds.some((previous) => previous.stepId === round.stepId && previous.answered),
    )
  );
}

function mergeAttempt(left, right) {
  if (!sameScope(left, right) || contradictoryChoices(left, right)) return left;
  const rounds = new Map(left.rounds.map((round) => [round.stepId, round]));
  for (const round of right.rounds)
    rounds.set(
      round.stepId,
      rounds.has(round.stepId) ? mergeObservation(rounds.get(round.stepId), round) : round,
    );
  const completions = [left, right].filter((attempt) => attempt.completed).map((attempt) => attempt.endedAt);
  const ends = [left.endedAt, right.endedAt].filter((value) => value !== null);
  const endedAt = completions.length ? Math.max(...completions) : ends.length ? Math.max(...ends) : null;
  const snapshot = {
    ...left,
    completed: left.completed || right.completed,
    endedAt,
    shownWordIds: [...new Set([...left.shownWordIds, ...right.shownWordIds])],
    rounds: [...rounds.values()].map((round) =>
      completions.length ? { ...round, lastAt: Math.min(round.lastAt, endedAt) } : round,
    ),
  };
  return sanitizeAttempt(snapshot);
}

function addSummary(target, id, first, last) {
  const previous = target[id];
  target[id] = {
    firstCompletedAt: previous ? Math.min(previous.firstCompletedAt, first) : first,
    lastCompletedAt: previous ? Math.max(previous.lastCompletedAt, last) : last,
  };
}

function sanitizeSummaries(value) {
  const out = {};
  if (!isRecord(value)) return out;
  for (const unit of UNIT_CATALOGUE) {
    const summary = value[unit.id];
    if (
      isRecord(summary) &&
      isTime(summary.firstCompletedAt) &&
      isTime(summary.lastCompletedAt) &&
      summary.lastCompletedAt >= summary.firstCompletedAt
    ) {
      addSummary(out, unit.id, Math.floor(summary.firstCompletedAt), Math.floor(summary.lastCompletedAt));
    }
  }
  return out;
}

const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const recentFirst = (left, right) => activityAt(right) - activityAt(left) || left.id.localeCompare(right.id);
function finishProgress(completed, attempts) {
  const all = [...attempts.values()];
  for (const attempt of all)
    if (attempt.completed) addSummary(completed, attempt.unitId, attempt.endedAt, attempt.endedAt);
  const ordered = {};
  for (const unit of UNIT_CATALOGUE) if (completed[unit.id]) ordered[unit.id] = completed[unit.id];
  return { version: 1, completed: ordered, attempts: all.sort(recentFirst).slice(0, MAX_ATTEMPTS) };
}

// A conflicting snapshot's derived end times must not grant completion through its summary.
function removeConflictingBoundaries(summaries, conflicts, attempts) {
  const out = { ...summaries };
  for (const rejected of conflicts) {
    const summary = out[rejected.unitId];
    if (!summary || rejected.endedAt === null) continue;
    const proven = [...attempts.values()]
      .filter((attempt) => attempt.unitId === rejected.unitId && attempt.completed)
      .map((attempt) => attempt.endedAt);
    const boundaries = [summary.firstCompletedAt, summary.lastCompletedAt].filter(
      (time) => time !== rejected.endedAt || proven.includes(time),
    );
    if (!boundaries.length) delete out[rejected.unitId];
    else
      out[rejected.unitId] = {
        firstCompletedAt: Math.min(...boundaries),
        lastCompletedAt: Math.max(...boundaries),
      };
  }
  return out;
}

export function sanitizeUnitProgress(input, requireCompleteCopy = false) {
  const value = plainCopy(input, requireCompleteCopy);
  if (!isRecord(value) || value.version !== 1) return createUnitProgress();
  const attempts = new Map();
  const conflicts = [];
  for (const raw of Array.isArray(value.attempts) ? value.attempts : []) {
    const attempt = sanitizeAttempt(raw);
    if (!attempt) continue;
    const stored = attempts.get(attempt.id);
    if (stored && (!sameScope(stored, attempt) || contradictoryChoices(stored, attempt))) {
      conflicts.push(attempt);
      continue;
    }
    attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  }
  const completed = removeConflictingBoundaries(sanitizeSummaries(value.completed), conflicts, attempts);
  return finishProgress(completed, attempts);
}

/** Restore only each unit's latest real attempt; later completions retire unfinished runs. */
export function getResumableUnitAttempts(progress, now = Date.now()) {
  const resumable = new Map();
  if (!isTime(now)) return resumable;
  const clean = sanitizeUnitProgress(progress);
  const seen = new Set();
  for (const attempt of clean.attempts) {
    if (
      seen.has(attempt.unitId) ||
      attempt.startedAt > now ||
      (attempt.endedAt !== null && attempt.endedAt > now) ||
      attempt.rounds.some((round) => round.lastAt > now)
    )
      continue;
    seen.add(attempt.unitId);
    const summary = clean.completed[attempt.unitId];
    const completedAt =
      summary?.firstCompletedAt <= now
        ? summary.lastCompletedAt <= now
          ? summary.lastCompletedAt
          : summary.firstCompletedAt
        : null;
    if (
      attempt.completed ||
      (!attempt.rounds.length && !attempt.shownWordIds.length) ||
      (completedAt !== null && completedAt > activityAt(attempt))
    )
      continue;
    resumable.set(attempt.unitId, attempt);
  }
  return resumable;
}

export function getResumableUnitAttempt(progress, unitId, now = Date.now()) {
  return getResumableUnitAttempts(progress, now).get(unitId) ?? null;
}

/** Use confirmed authored pages, including the last page awaiting final completion. */
export function getUnitAttemptResumePosition(value) {
  const attempt = sanitizeAttempt(plainCopy(value));
  if (!attempt || attempt.completed || (!attempt.rounds.length && !attempt.shownWordIds.length)) return null;
  const { stepIds } = getUnitMetadata(attempt.unitId);
  const answered = new Set(attempt.rounds.filter((round) => round.answered).map((round) => round.stepId));
  const pending = stepIds.findIndex((id) => !answered.has(id));
  return Object.freeze({
    page: pending < 0 ? stepIds.length : pending + 1,
    totalPages: stepIds.length,
    allPagesConfirmed: pending < 0,
  });
}

export function recordUnitAttempt(progress, snapshot) {
  const clean = sanitizeUnitProgress(progress);
  const attempt = sanitizeAttempt(plainCopy(snapshot));
  if (!attempt) return clean;
  const attempts = new Map(clean.attempts.map((item) => [item.id, item]));
  const previous = attempts.get(attempt.id);
  if (previous && (!sameScope(previous, attempt) || contradictoryChoices(previous, attempt))) return clean;
  attempts.set(attempt.id, previous ? mergeAttempt(previous, attempt) : attempt);
  return finishProgress(clean.completed, attempts);
}

export function mergeUnitProgress(latestProgress, currentProgress) {
  const latest = sanitizeUnitProgress(latestProgress);
  const current = sanitizeUnitProgress(currentProgress);
  const attempts = new Map(latest.attempts.map((attempt) => [attempt.id, attempt]));
  const conflicts = [];
  for (const attempt of current.attempts) {
    const stored = attempts.get(attempt.id);
    if (stored && (!sameScope(stored, attempt) || contradictoryChoices(stored, attempt))) {
      conflicts.push(attempt);
      continue;
    }
    attempts.set(attempt.id, stored ? mergeAttempt(stored, attempt) : attempt);
  }
  const incoming = removeConflictingBoundaries(current.completed, conflicts, attempts);
  for (const [id, summary] of Object.entries(incoming))
    addSummary(latest.completed, id, summary.firstCompletedAt, summary.lastCompletedAt);
  return finishProgress(latest.completed, attempts);
}

export function getUnitSummary(progress, unitId) {
  const clean = sanitizeUnitProgress(progress);
  const selected = UNIT_CATALOGUE.filter((unit) => unitId === undefined || unit.id === unitId);
  const ids = new Set(selected.map((unit) => unit.id));
  const attempts = clean.attempts.filter((attempt) => ids.has(attempt.unitId));
  return {
    completedCount: selected.filter((unit) => Object.hasOwn(clean.completed, unit.id)).length,
    totalCount: selected.length,
    attemptCount: attempts.length,
    shownWordCount: new Set(attempts.flatMap((attempt) => attempt.shownWordIds)).size,
    answeredActivityCount: attempts.reduce(
      (sum, attempt) =>
        sum + attempt.rounds.filter((round) => round.kind !== 'teach' && round.answered).length,
      0,
    ),
  };
}

/** Text, normal listening, legitimate clarification and post-expression self-check are ordinary paths. */
export function getUnitDifficulties(progress, unitId) {
  const clean = sanitizeUnitProgress(progress);
  const cards = [];
  for (const [stepId, info] of Object.entries(UNIT_RECORD_INFO)) {
    if (unitId !== undefined && info.unitId !== unitId) continue;
    const observed = clean.attempts
      .flatMap((attempt) =>
        attempt.unitId === info.unitId
          ? attempt.rounds.filter((round) => round.stepId === stepId).map((round) => ({ attempt, round }))
          : [],
      )
      .sort(
        (left, right) => right.round.lastAt - left.round.lastAt || recentFirst(left.attempt, right.attempt),
      );
    const source = observed.find(
      ({ round }) => round.wrongOptionIds.length || round.hintCount || round.retryCount,
    );
    if (!source) continue;
    const later = observed.find(
      ({ attempt, round }) => attempt.completed && round.answered && attempt.startedAt > source.round.lastAt,
    );
    cards.push({
      unitId: info.unitId,
      stepId,
      title: info.title,
      reason: source.round.wrongOptionIds.length
        ? '这项曾选择其他意思，可以回看已教词句再试。'
        : source.round.retryCount
          ? '这项词块顺序曾调整过，可以回看句型再试。'
          : '这项主动查看过提示，可以再试一次。',
      wrongCount: observed.reduce((sum, { round }) => sum + round.wrongOptionIds.length, 0),
      hintCount: observed.reduce((sum, { round }) => sum + round.hintCount, 0),
      lastAt: source.round.lastAt,
      retryCount: observed.reduce((sum, { round }) => sum + round.retryCount, 0),
      sourceAttemptId: source.attempt.id,
      practiceStatus: !later
        ? 'unpracticed'
        : later.round.wrongOptionIds.length || later.round.hintCount || later.round.retryCount
          ? 'needs-support'
          : 'smooth',
    });
  }
  return cards.sort((left, right) => right.lastAt - left.lastAt || left.stepId.localeCompare(right.stepId));
}
