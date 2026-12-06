import { LESSONS } from './lessons.js';
import { WARMUPS } from './curriculum.js';
import { getRetainedLearningEntries } from './learning-state.js';
import { CONVERSATIONS } from './conversation-content.js';
import { FOUNDATION_PACKS } from './foundation-content.js';
import { getConversationRecordPractice, getFoundationRecordPractice } from './practice-resume-state.js';
import { getWordPracticeRecordPractice, getWordPracticeMarkedPractice } from './word-practice-state.js';

const lessons = new Map(LESSONS.map((lesson) => [lesson.id, lesson]));
const warmups = new Map(WARMUPS.map((warmup) => [warmup.id, warmup]));
const conversations = new Map(CONVERSATIONS.map((item) => [item.id, item]));
const foundations = new Map(FOUNDATION_PACKS.map((item) => [item.id, item]));
const MAX_TIME = 8.64e15 - 14 * 86400000;
const value = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};

export const LEARNING_PRACTICE_LABELS = Object.freeze({
  lesson: '再练这一关',
  review: '再回忆这句短关表达',
  warmup: '再练这个短热身',
  conversation: '再练这段对话',
  'conversation-practice': '再练这三轮对话',
  foundation: '再练这组基础词句',
  'foundation-practice': '再练这三项词句',
  'word-practice': '再练这几张原词卡',
});

export function learningPracticeLabel(entry) {
  if (entry?.status === 'unfinished') {
    if (entry.kind === 'conversation' || entry.kind === 'conversation-practice') return '继续这次对话';
    if (entry.kind === 'foundation' || entry.kind === 'foundation-practice') return '继续这次词句练习';
    if (entry.kind === 'word-practice' && entry.practiceMode !== 'replay') return '继续这次原词卡练习';
  }
  return LEARNING_PRACTICE_LABELS[entry?.kind] || '';
}

/** Only an actual retained record can resolve a practice; record buttons carry no target IDs. */
export function resolveLearningPractice(save, entryId, options = {}) {
  if (typeof entryId !== 'string' || !entryId || entryId.length > 512) return null;
  const requestedTime = value(options, 'now');
  const now =
    typeof requestedTime === 'number' &&
    Number.isFinite(requestedTime) &&
    requestedTime >= 0 &&
    requestedTime <= MAX_TIME
      ? Math.floor(requestedTime)
      : Date.now();
  const entry = getRetainedLearningEntries(save, { now }).find((entry) => entry.id === entryId);
  if (!entry || !Object.hasOwn(LEARNING_PRACTICE_LABELS, entry.kind)) return null;
  const target = { kind: entry.kind, id: entry.contentId };
  if (entry.kind === 'word-practice') {
    const prefix = 'word-practice:attempt:';
    if (!entry.id.startsWith(prefix)) return null;
    const attemptId = entry.id.slice(prefix.length);
    const record = getWordPracticeRecordPractice(value(save, 'wordPractice'), attemptId, { now });
    if (!record || record.unitId !== entry.contentId) return null;
    target.attemptId = attemptId;
  } else if (entry.kind.startsWith('conversation') || entry.kind.startsWith('foundation')) {
    const conversation = entry.kind.startsWith('conversation');
    if (!(conversation ? conversations : foundations).has(entry.contentId)) return null;
    const prefix = (conversation ? 'conversation' : 'foundation') + ':attempt:';
    if (entry.id.startsWith(prefix)) {
      const attemptId = entry.id.slice(prefix.length);
      const resolved = (conversation ? getConversationRecordPractice : getFoundationRecordPractice)(
        value(save, conversation ? 'conversations' : 'foundations'),
        attemptId,
        { now },
      );
      if (!resolved) return null;
      target.attemptId = attemptId;
    } else if (entry.kind.endsWith('-practice')) return null;
  } else if (!(entry.kind === 'warmup' ? warmups.has(entry.contentId) : lessons.has(entry.contentId)))
    return null;
  return Object.freeze({
    entryId: entry.id,
    kind: entry.kind,
    contentId: entry.contentId,
    title: entry.title,
    timestamp: entry.timestamp,
    label: learningPracticeLabel(entry),
    target: Object.freeze(target),
  });
}

export function resolveLearningMarkedWordPractice(save, entryId, options = {}) {
  const practice = resolveLearningPractice(save, entryId, options);
  if (!practice || practice.kind !== 'word-practice') return null;
  const marked = getWordPracticeMarkedPractice(
    value(save, 'wordPractice'),
    practice.target.attemptId,
    options,
  );
  if (!marked || marked.unitId !== practice.contentId) return null;
  return Object.freeze({
    ...practice,
    label: `只练这次标记的 ${marked.wordIds.length} 张词卡`,
    target: Object.freeze({ ...practice.target, mode: 'marked' }),
  });
}
