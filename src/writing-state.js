import { WRITING_TASKS } from './writing-catalogue.js';

export const MAX_WRITING_ATTEMPTS = 120;
export const MAX_WRITING_TEXT = 400;
const tasks = new Map(WRITING_TASKS.map((task) => [task.id, task]));
export const isWritingTaskId = (value) => tasks.has(value);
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
    return plain(value) ? Object.getOwnPropertyDescriptor(value, key)?.value : undefined;
  } catch {
    return undefined;
  }
};
const fields = (value, allowed) => {
  try {
    return plain(value) && Object.keys(value).every((key) => allowed.includes(key));
  } catch {
    return false;
  }
};
const stamp = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
const safeId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const text = (value) =>
  typeof value === 'string' &&
  value.length <= MAX_WRITING_TEXT &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
const recent = (left, right) =>
  right.lastAt - left.lastAt || right.startedAt - left.startedAt || left.id.localeCompare(right.id);
export const createWritingProgress = () => ({ version: 1, completed: {}, attempts: [] });
function attemptOf(value) {
  if (
    !fields(value, [
      'id',
      'taskId',
      'startedAt',
      'lastAt',
      'endedAt',
      'revision',
      'completed',
      'firstText',
      'revisedText',
      'examplesSeen',
      'checks',
    ])
  )
    return null;
  const task = tasks.get(own(value, 'taskId')),
    startedAt = own(value, 'startedAt'),
    lastAt = own(value, 'lastAt'),
    endedAt = own(value, 'endedAt');
  const completed = own(value, 'completed'),
    examplesSeen = own(value, 'examplesSeen'),
    revision = own(value, 'revision');
  const firstText = own(value, 'firstText'),
    revisedText = own(value, 'revisedText'),
    rawChecks = own(value, 'checks');
  if (
    !task ||
    !safeId(own(value, 'id')) ||
    !stamp(startedAt) ||
    !stamp(lastAt) ||
    lastAt < startedAt ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    revision > 1e9 ||
    typeof completed !== 'boolean' ||
    typeof examplesSeen !== 'boolean' ||
    !text(firstText) ||
    !firstText.trim() ||
    !text(revisedText) ||
    !(completed ? endedAt === lastAt : endedAt === null) ||
    !fields(
      rawChecks,
      task.checks.map((check) => check.id),
    )
  )
    return null;
  const checks = {};
  for (const check of task.checks) {
    const value = own(rawChecks, check.id);
    if (value !== undefined) {
      if (!['yes', 'again'].includes(value)) return null;
      checks[check.id] = value;
    }
  }
  if (
    (!examplesSeen && (revisedText !== '' || Object.keys(checks).length)) ||
    (completed && (!examplesSeen || !revisedText.trim() || Object.keys(checks).length !== task.checks.length))
  )
    return null;
  return {
    id: own(value, 'id'),
    taskId: task.id,
    startedAt,
    lastAt,
    endedAt,
    revision,
    completed,
    firstText,
    revisedText,
    examplesSeen,
    checks,
  };
}
function summaryOf(value) {
  if (!fields(value, ['firstCompletedAt', 'lastCompletedAt'])) return null;
  const firstCompletedAt = own(value, 'firstCompletedAt'),
    lastCompletedAt = own(value, 'lastCompletedAt');
  return stamp(firstCompletedAt) && stamp(lastCompletedAt) && lastCompletedAt >= firstCompletedAt
    ? { firstCompletedAt, lastCompletedAt }
    : null;
}
function completeInto(completed, taskId, at) {
  const old = completed[taskId];
  completed[taskId] = {
    firstCompletedAt: Math.min(old?.firstCompletedAt ?? at, at),
    lastCompletedAt: Math.max(old?.lastCompletedAt ?? at, at),
  };
}
export function sanitizeWritingProgress(value, strict = false) {
  const fail = () => {
    if (strict) throw new TypeError('invalid-scenario-writing');
    return createWritingProgress();
  };
  if (value === undefined) return createWritingProgress();
  if (
    !fields(value, ['version', 'completed', 'attempts']) ||
    own(value, 'version') !== 1 ||
    !plain(own(value, 'completed'))
  )
    return fail();
  const raw = own(value, 'attempts');
  if (!Array.isArray(raw)) return fail();
  let descriptors;
  try {
    descriptors = Object.getOwnPropertyDescriptors(raw);
  } catch {
    return fail();
  }
  if (descriptors.length.value > MAX_WRITING_ATTEMPTS) return fail();
  const completed = {};
  for (const id of Object.keys(own(value, 'completed'))) {
    const summary = tasks.has(id) ? summaryOf(own(own(value, 'completed'), id)) : null;
    if (!summary) {
      if (strict) return fail();
      continue;
    }
    completed[id] = summary;
  }
  const attempts = new Map();
  for (let index = 0; index < descriptors.length.value; index++) {
    const attempt = attemptOf(descriptors[index]?.value);
    if (!attempt || attempts.has(attempt.id)) {
      if (strict) return fail();
      continue;
    }
    attempts.set(attempt.id, attempt);
    if (attempt.completed) completeInto(completed, attempt.taskId, attempt.endedAt);
  }
  return { version: 1, completed, attempts: [...attempts.values()].sort(recent) };
}
function newer(saved, incoming) {
  if (!saved) return incoming;
  if (
    saved.taskId !== incoming.taskId ||
    saved.startedAt !== incoming.startedAt ||
    saved.completed ||
    incoming.revision <= saved.revision ||
    incoming.lastAt < saved.lastAt ||
    (saved.examplesSeen && (!incoming.examplesSeen || incoming.firstText !== saved.firstText))
  )
    return saved;
  return incoming;
}
export function recordWritingAttempt(progress, value) {
  const clean = sanitizeWritingProgress(progress),
    attempt = attemptOf(value);
  if (!attempt) return clean;
  const attempts = new Map(clean.attempts.map((attempt) => [attempt.id, attempt]));
  const chosen = newer(attempts.get(attempt.id), attempt);
  attempts.set(chosen.id, chosen);
  if (chosen.completed) completeInto(clean.completed, chosen.taskId, chosen.endedAt);
  return {
    version: 1,
    completed: clean.completed,
    attempts: [...attempts.values()].sort(recent).slice(0, MAX_WRITING_ATTEMPTS),
  };
}
export function mergeWritingProgress(latest, current) {
  let result = sanitizeWritingProgress(latest),
    incoming = sanitizeWritingProgress(current);
  for (const [id, summary] of Object.entries(incoming.completed)) {
    completeInto(result.completed, id, summary.firstCompletedAt);
    completeInto(result.completed, id, summary.lastCompletedAt);
  }
  for (const attempt of incoming.attempts) result = recordWritingAttempt(result, attempt);
  return result;
}
export function hasWritingUpdate(saved, expected) {
  const left = attemptOf(saved),
    right = attemptOf(expected);
  return !left || !right || JSON.stringify(left) !== JSON.stringify(right);
}
export function canSaveWritingAttempt(saved, expected) {
  const incoming = attemptOf(expected);
  if (!incoming) return false;
  if (!saved) return incoming.revision === 1;
  const current = attemptOf(saved);
  if (!current) return false;
  if (!hasWritingUpdate(current, incoming)) return true;
  return incoming.revision === current.revision + 1 && newer(current, incoming) === incoming;
}
export function getWritingHistory(progress, now = Date.now()) {
  return sanitizeWritingProgress(progress).attempts.filter((attempt) => attempt.lastAt <= now);
}
export function getLatestWritingAttempt(progress, taskId, now = Date.now()) {
  return (
    getWritingHistory(progress, now)
      .filter((attempt) => attempt.taskId === taskId)
      .sort((left, right) => right.startedAt - left.startedAt || recent(left, right))[0] ?? null
  );
}
export function getWritingContinuation(progress, taskId, now = Date.now()) {
  const latest = getLatestWritingAttempt(progress, taskId, now);
  return latest && !latest.completed ? latest : null;
}
export function getWritingSummary(progress, now = Date.now()) {
  const model = getWritingTaskStates(progress, now);
  return {
    totalCount: model.tasks.length,
    completedCount: model.tasks.filter((task) => task.completed).length,
    retainedCount: model.records.length,
    unfinishedCount: model.tasks.filter((task) => task.continuation).length,
  };
}
export function getWritingTaskStates(progress, now = Date.now()) {
  const clean = sanitizeWritingProgress(progress),
    records = clean.attempts.filter((attempt) => attempt.lastAt <= now);
  const latest = new Map(),
    completed = new Map();
  for (const attempt of [...records].sort((a, b) => b.startedAt - a.startedAt || recent(a, b))) {
    if (!latest.has(attempt.taskId)) latest.set(attempt.taskId, attempt);
    if (attempt.completed && !completed.has(attempt.taskId)) completed.set(attempt.taskId, attempt);
  }
  return {
    records,
    tasks: WRITING_TASKS.map((task) => {
      const last = latest.get(task.id) ?? null,
        done = completed.get(task.id) ?? null;
      return {
        ...task,
        latest: last,
        continuation: last && !last.completed ? last : null,
        completed: Boolean(clean.completed[task.id]?.firstCompletedAt <= now),
        latestCompleted: done,
        needsPractice: Boolean(done && Object.values(done.checks).includes('again')),
      };
    }),
  };
}
