import { STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { ASSESSMENT_ANSWER_KEYS } from './assessment-answer-key.js';

const MAX_ATTEMPTS = 50;
const MAX_TIME = 8.64e15;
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
const time = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_TIME;
const id = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const metadata = new Map(STAGE_ASSESSMENTS.map((stage) => [stage.id, stage]));
const fields = (value, keys) => {
  try {
    return plain(value) && Object.keys(value).every((key) => keys.includes(key));
  } catch {
    return false;
  }
};
function array(value, limit) {
  if (!Array.isArray(value)) return null;
  try {
    const descriptors = Object.getOwnPropertyDescriptors(value),
      length = descriptors.length.value;
    if (length > limit) return null;
    return Array.from({ length }, (_, index) => descriptors[index]?.value);
  } catch {
    return null;
  }
}
export const createAssessmentProgress = () => ({ version: 1, attempts: [] });
function attemptOf(value) {
  if (!fields(value, ['id', 'assessmentId', 'startedAt', 'endedAt', 'completed', 'answers'])) return null;
  const assessmentId = own(value, 'assessmentId'),
    meta = metadata.get(assessmentId);
  const startedAt = own(value, 'startedAt'),
    endedAt = own(value, 'endedAt');
  if (
    !meta ||
    !id(own(value, 'id')) ||
    !time(startedAt) ||
    !(endedAt === null || (time(endedAt) && endedAt >= startedAt)) ||
    typeof own(value, 'completed') !== 'boolean'
  )
    return null;
  const answers = array(own(value, 'answers'), meta.questionCount);
  if (!answers) return null;
  const clean = [];
  for (const [index, answer] of answers.entries()) {
    const question = meta.questions[index];
    if (
      !fields(answer, ['questionId', 'optionId', 'at']) ||
      own(answer, 'questionId') !== question.id ||
      !question.optionIds.includes(own(answer, 'optionId')) ||
      !time(own(answer, 'at')) ||
      own(answer, 'at') < (clean.at(-1)?.at ?? startedAt) ||
      (endedAt !== null && own(answer, 'at') > endedAt)
    )
      return null;
    clean.push({ questionId: question.id, optionId: own(answer, 'optionId'), at: own(answer, 'at') });
  }
  const completed = own(value, 'completed');
  if (completed && (clean.length !== meta.questionCount || endedAt === null)) return null;
  return { id: own(value, 'id'), assessmentId, startedAt, endedAt, completed, answers: clean };
}
const activity = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, attempt.answers.at(-1)?.at ?? 0);
const recentFirst = (left, right) =>
  activity(right) - activity(left) || right.startedAt - left.startedAt || left.id.localeCompare(right.id);
function combine(saved, incoming) {
  if (!saved) return incoming;
  if (
    saved.assessmentId !== incoming.assessmentId ||
    saved.startedAt !== incoming.startedAt ||
    saved.sourceAttemptId !== incoming.sourceAttemptId ||
    saved.answers.some(
      (answer, index) => incoming.answers[index] && incoming.answers[index].optionId !== answer.optionId,
    )
  )
    return saved;
  if (saved.completed) return saved;
  const longest = saved.answers.length >= incoming.answers.length ? saved : incoming;
  const endedAt =
    saved.endedAt === null && incoming.endedAt === null
      ? null
      : Math.max(saved.endedAt ?? 0, incoming.endedAt ?? 0, longest.answers.at(-1)?.at ?? longest.startedAt);
  return { ...longest, completed: saved.completed || incoming.completed, endedAt };
}
export function getAssessmentMistakeIds(value) {
  const attempt = attemptOf(value);
  if (!attempt?.completed) return [];
  const answers = ASSESSMENT_ANSWER_KEYS[attempt.assessmentId];
  return attempt.answers
    .filter((answer) => answers?.[answer.questionId] !== answer.optionId)
    .map((answer) => answer.questionId);
}
function reviewOf(value, parents) {
  if (
    !fields(value, [
      'id',
      'assessmentId',
      'sourceAttemptId',
      'questionIds',
      'startedAt',
      'endedAt',
      'completed',
      'answers',
    ])
  )
    return null;
  const source = parents.get(own(value, 'sourceAttemptId'));
  const startedAt = own(value, 'startedAt'),
    endedAt = own(value, 'endedAt');
  if (
    !source?.completed ||
    source.assessmentId !== own(value, 'assessmentId') ||
    !id(own(value, 'id')) ||
    own(value, 'id') === source.id ||
    !time(startedAt) ||
    startedAt < source.endedAt ||
    !(endedAt === null || (time(endedAt) && endedAt >= startedAt)) ||
    typeof own(value, 'completed') !== 'boolean'
  )
    return null;
  const expected = getAssessmentMistakeIds(source);
  const questionIds = array(own(value, 'questionIds'), 10);
  if (
    !expected.length ||
    !questionIds ||
    questionIds.length !== expected.length ||
    !questionIds.every((questionId, index) => questionId === expected[index])
  )
    return null;
  const answers = array(own(value, 'answers'), questionIds.length),
    meta = metadata.get(source.assessmentId);
  if (!answers) return null;
  const clean = [];
  for (const [index, answer] of answers.entries()) {
    const question = meta.questions.find((question) => question.id === questionIds[index]);
    if (
      !fields(answer, ['questionId', 'optionId', 'at']) ||
      own(answer, 'questionId') !== question.id ||
      !question.optionIds.includes(own(answer, 'optionId')) ||
      !time(own(answer, 'at')) ||
      own(answer, 'at') < (clean.at(-1)?.at ?? startedAt) ||
      (endedAt !== null && own(answer, 'at') > endedAt)
    )
      return null;
    clean.push({ questionId: question.id, optionId: own(answer, 'optionId'), at: own(answer, 'at') });
  }
  const completed = own(value, 'completed');
  if (completed && (clean.length !== questionIds.length || endedAt === null)) return null;
  return {
    id: own(value, 'id'),
    assessmentId: source.assessmentId,
    sourceAttemptId: source.id,
    questionIds,
    startedAt,
    endedAt,
    completed,
    answers: clean,
  };
}
function progressOf(attempts, reviews = []) {
  return {
    version: 1,
    attempts: [...attempts].sort(recentFirst),
    ...(reviews.length ? { reviews: [...reviews].sort(recentFirst) } : {}),
  };
}
export function sanitizeAssessmentProgress(value, strict = false) {
  const fail = () => {
    if (strict) throw new TypeError('invalid-assessment-progress');
    return createAssessmentProgress();
  };
  if (value === undefined) return createAssessmentProgress();
  if (!fields(value, ['version', 'attempts', 'reviews']) || own(value, 'version') !== 1) return fail();
  const raw = array(own(value, 'attempts'), MAX_ATTEMPTS);
  if (!raw) return fail();
  const attempts = new Map();
  for (const entry of raw) {
    const attempt = attemptOf(entry);
    if (!attempt || attempts.has(attempt.id)) return fail();
    attempts.set(attempt.id, attempt);
  }
  const rawReviews = own(value, 'reviews') === undefined ? [] : array(own(value, 'reviews'), MAX_ATTEMPTS);
  const reviewFail = () => (strict ? fail() : progressOf(attempts.values()));
  if (!rawReviews) return reviewFail();
  const reviews = new Map();
  for (const entry of rawReviews) {
    const review = reviewOf(entry, attempts);
    if (!review || attempts.has(review.id) || reviews.has(review.id)) return reviewFail();
    reviews.set(review.id, review);
  }
  return progressOf(attempts.values(), [...reviews.values()]);
}
export function recordAssessmentAttempt(progress, value) {
  const clean = sanitizeAssessmentProgress(progress),
    attempt = attemptOf(value);
  if (!attempt) return clean;
  if (clean.reviews?.some((review) => review.id === attempt.id)) return clean;
  const attempts = new Map(clean.attempts.map((attempt) => [attempt.id, attempt]));
  attempts.set(attempt.id, combine(attempts.get(attempt.id), attempt));
  const retained = [...attempts.values()].sort(recentFirst).slice(0, MAX_ATTEMPTS);
  const parentIds = new Set(retained.map((attempt) => attempt.id));
  return progressOf(
    retained,
    (clean.reviews ?? []).filter((review) => parentIds.has(review.sourceAttemptId)),
  );
}
export function recordAssessmentReview(progress, value) {
  const clean = sanitizeAssessmentProgress(progress),
    parents = new Map(clean.attempts.map((attempt) => [attempt.id, attempt]));
  const review = reviewOf(value, parents);
  if (!review || parents.has(review.id)) return clean;
  const reviews = new Map((clean.reviews ?? []).map((review) => [review.id, review]));
  reviews.set(review.id, combine(reviews.get(review.id), review));
  return progressOf(clean.attempts, [...reviews.values()].sort(recentFirst).slice(0, MAX_ATTEMPTS));
}
export function mergeAssessmentProgress(latest, current) {
  let result = sanitizeAssessmentProgress(latest);
  for (const attempt of sanitizeAssessmentProgress(current).attempts)
    result = recordAssessmentAttempt(result, attempt);
  for (const review of [
    ...(sanitizeAssessmentProgress(latest).reviews ?? []),
    ...(sanitizeAssessmentProgress(current).reviews ?? []),
  ])
    result = recordAssessmentReview(result, review);
  return result;
}
export function hasNewerAssessmentAnswers(saved, current) {
  return (
    !saved ||
    saved.assessmentId !== current.assessmentId ||
    saved.startedAt !== current.startedAt ||
    saved.sourceAttemptId !== current.sourceAttemptId ||
    (saved.completed && !current.completed) ||
    saved.answers.some((answer, index) => current.answers[index]?.optionId !== answer.optionId)
  );
}
export function getLatestAssessmentAttempt(progress, assessmentId, now = Date.now()) {
  return (
    sanitizeAssessmentProgress(progress)
      .attempts.filter((attempt) => attempt.assessmentId === assessmentId && activity(attempt) <= now)
      .sort((left, right) => right.startedAt - left.startedAt || recentFirst(left, right))[0] ?? null
  );
}
export function getAssessmentContinuation(progress, assessmentId, now = Date.now()) {
  const latest = getLatestAssessmentAttempt(progress, assessmentId, now);
  return latest && !latest.completed && latest.answers.length ? latest : null;
}
export function getAssessmentSummary(progress, assessmentId, now = Date.now()) {
  const attempts = sanitizeAssessmentProgress(progress).attempts.filter(
    (attempt) => attempt.assessmentId === assessmentId && activity(attempt) <= now,
  );
  return {
    completedCount: attempts.filter((attempt) => attempt.completed).length,
    latestCompleted: attempts.find((attempt) => attempt.completed) ?? null,
    continuation: getAssessmentContinuation(progress, assessmentId, now),
  };
}
export function getAssessmentHistory(progress, assessmentId, now = Date.now()) {
  return sanitizeAssessmentProgress(progress).attempts.filter(
    (attempt) => attempt.assessmentId === assessmentId && attempt.completed && activity(attempt) <= now,
  );
}
export function getAssessmentAttempt(progress, assessmentId, attemptId, now = Date.now()) {
  return (
    getAssessmentHistory(progress, assessmentId, now).find((attempt) => attempt.id === attemptId) ?? null
  );
}
export function getLatestAssessmentReview(progress, sourceAttemptId, now = Date.now()) {
  return (
    (sanitizeAssessmentProgress(progress).reviews ?? [])
      .filter((review) => review.sourceAttemptId === sourceAttemptId && activity(review) <= now)
      .sort((left, right) => right.startedAt - left.startedAt || recentFirst(left, right))[0] ?? null
  );
}
export function getAssessmentReviewContinuation(progress, sourceAttemptId, now = Date.now()) {
  const latest = getLatestAssessmentReview(progress, sourceAttemptId, now);
  return latest && !latest.completed && latest.answers.length ? latest : null;
}
export function getAssessmentScore(attempt) {
  const clean = attemptOf(attempt);
  if (!clean?.completed) return null;
  return {
    correct: clean.answers.length - getAssessmentMistakeIds(clean).length,
    total: clean.answers.length,
  };
}
