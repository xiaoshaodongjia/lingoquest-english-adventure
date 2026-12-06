import {
  CONVERSATIONS,
  createConversationContext,
  resolveConversationRound,
  applyConversationChoice,
  getPracticeRoundIds,
} from './conversation-content.js';
import { sanitizeConversationProgress } from './conversation-state.js';
import { sanitizeFoundationProgress } from './foundation-state.js';

const MAX_TIME = 8.64e15 - 14 * 86400000;
export function practiceClock(options) {
  let proposed;
  try {
    proposed = Object.getOwnPropertyDescriptor(options || {}, 'now')?.value;
  } catch {
    proposed = undefined;
  }
  return typeof proposed === 'number' && Number.isFinite(proposed) && proposed >= 0 && proposed <= MAX_TIME
    ? Math.floor(proposed)
    : Date.now();
}
function retainedAttempt(progress, id, sanitize, now) {
  if (typeof id !== 'string' || !id || id.length > 160) return null;
  const attempt = sanitize(progress).attempts.find((item) => item.id === id);
  if (
    !attempt ||
    attempt.startedAt > now ||
    (attempt.endedAt !== null && attempt.endedAt > now) ||
    attempt.rounds.some((round) => round.lastAt > now)
  )
    return null;
  return attempt;
}
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

/** A second page may confirm the same saved attempt while this dialog is open. */
export function hasNewerPracticeAnswers(saved, current, key) {
  if (!saved || (saved.completed && !current.completed)) return true;
  return saved.rounds.some((round) => {
    if (!round.answered) return false;
    const local = current.rounds.find((item) => item[key] === round[key]);
    return !local?.answered || local.optionId !== round.optionId;
  });
}

/** Rebuild a saved conversation from its confirmed choices in the original order. */
export function getConversationRecordPractice(progress, id, options = {}) {
  const attempt = retainedAttempt(progress, id, sanitizeConversationProgress, practiceClock(options));
  if (!attempt) return null;
  const item = CONVERSATIONS.find((item) => item.id === attempt.conversationId);
  const roundIds =
    attempt.mode === 'practice' ? getPracticeRoundIds(item.id, attempt.targets) : [...item.roundIds];
  if (attempt.rounds.some((round) => !roundIds.includes(round.roundId))) return null;
  const records = new Map(attempt.rounds.map((round) => [round.roundId, round]));
  const firstPending = roundIds.findIndex((id) => !records.get(id)?.answered);
  const roundIndex = firstPending < 0 ? roundIds.length - 1 : firstPending;
  let context = createConversationContext(item.id, attempt.variantId, attempt.mode);
  let response = null;
  for (const [index, roundId] of roundIds.entries()) {
    const record = records.get(roundId);
    if (!record?.answered) continue;
    if (firstPending >= 0 && index > firstPending) return null;
    const round = resolveConversationRound(item.id, attempt.variantId, roundId, context, {
      mode: attempt.mode,
    });
    const choice = round?.options.find((option) => option.id === record.optionId && option.correct);
    if (!choice) return null;
    context = applyConversationChoice(context, round, choice.id);
    if (index === roundIndex) response = choice.response;
  }
  return freeze({
    attempt,
    roundIds,
    roundIndex,
    context,
    response,
    answeredCount: attempt.rounds.filter((round) => round.answered).length,
  });
}

/** Foundation pair activities can be answered in any order; keep the whole fixed set. */
export function getFoundationRecordPractice(progress, id, options = {}) {
  const attempt = retainedAttempt(progress, id, sanitizeFoundationProgress, practiceClock(options));
  if (!attempt) return null;
  const records = new Map(attempt.rounds.map((round) => [round.activityId, round]));
  const firstPending = attempt.activityIds.findIndex((id) => !records.get(id)?.answered);
  return freeze({
    attempt,
    activityIndex: firstPending < 0 ? attempt.activityIds.length - 1 : firstPending,
    answeredCount: attempt.rounds.filter((round) => round.answered).length,
  });
}
