import { sanitizeConversationProgress } from './conversation-state.js';
import { sanitizeFoundationProgress } from './foundation-state.js';
import {
  getConversationRecordPractice,
  getFoundationRecordPractice,
  practiceClock,
} from './practice-resume-state.js';

const value = (input, key) => {
  try {
    return Object.getOwnPropertyDescriptor(input || {}, key)?.value;
  } catch {
    return undefined;
  }
};
const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const recentFirst = (left, right) =>
  right.timestamp - left.timestamp ||
  right.startedAt - left.startedAt ||
  left.attemptId.localeCompare(right.attemptId);

function continuations(progress, options, config) {
  const now = practiceClock(options);
  const clean = config.sanitize(progress);
  const requested = value(options, 'contentId');
  const valid = clean.attempts.filter(
    (attempt) =>
      attempt.startedAt <= now &&
      (attempt.endedAt === null || attempt.endedAt <= now) &&
      attempt.rounds.every((round) => round.lastAt <= now),
  );
  const completions = new Map();
  for (const attempt of valid.filter((attempt) => attempt.completed)) {
    const key = attempt[config.key] + ':' + attempt.mode;
    completions.set(key, Math.max(completions.get(key) ?? -1, attempt.endedAt));
  }
  const grouped = new Map();
  for (const attempt of valid) {
    if (attempt.completed || (typeof requested === 'string' && attempt[config.key] !== requested)) continue;
    const key = attempt[config.key] + ':' + attempt.mode;
    const history = clean[config.history][attempt[config.key]];
    const pastCompletion =
      attempt.mode === config.fullMode
        ? Math.max(
            -1,
            ...[history?.firstCompletedAt, history?.lastCompletedAt].filter(
              (time) => typeof time === 'number' && time <= now,
            ),
          )
        : -1;
    if (Math.max(pastCompletion, completions.get(key) ?? -1) >= attempt.startedAt) continue;
    const resolved = config.resolve(clean, attempt.id, { now });
    if (!resolved) continue;
    const model = Object.freeze({
      attemptId: attempt.id,
      contentId: attempt[config.key],
      kind: config.kind + (attempt.mode === 'practice' ? '-practice' : ''),
      mode: attempt.mode,
      ...(config.kind === 'conversation' ? { variantId: attempt.variantId } : {}),
      targetIds: Object.freeze([...(attempt.mode === 'practice' ? attempt[config.targets] : [])]),
      confirmedCount: resolved.answeredCount,
      totalCount: config.kind === 'conversation' ? resolved.roundIds.length : attempt.activityIds.length,
      startedAt: attempt.startedAt,
      timestamp: activityAt(attempt),
    });
    const previous = grouped.get(key);
    if (!previous || recentFirst(model, previous) < 0) grouped.set(key, model);
  }
  return Object.freeze([...grouped.values()].sort(recentFirst));
}

/** Only retained, recoverable attempts become automatic continuation suggestions. */
export function getConversationContinuations(progress, options = {}) {
  return continuations(progress, options, {
    sanitize: sanitizeConversationProgress,
    resolve: getConversationRecordPractice,
    key: 'conversationId',
    history: 'stories',
    fullMode: 'story',
    targets: 'targets',
    kind: 'conversation',
  });
}
export function getFoundationContinuations(progress, options = {}) {
  return continuations(progress, options, {
    sanitize: sanitizeFoundationProgress,
    resolve: getFoundationRecordPractice,
    key: 'packId',
    history: 'packs',
    fullMode: 'learn',
    targets: 'targetActivityIds',
    kind: 'foundation',
  });
}
