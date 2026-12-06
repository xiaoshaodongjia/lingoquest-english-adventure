import { UNIT_CATALOGUE, UNIT_WORD_LABELS } from './unit-content.js';
import { LESSONS, ZONES } from './lessons.js';
import { WARMUPS, LEARNING_PATHS } from './curriculum.js';
import { sanitizeSave, getDueReviews, getPathProgress, isLessonUnlocked } from './state.js';
import { CONVERSATIONS } from './conversation-content.js';
import { getConversationDifficulties } from './conversation-state.js';
import { FOUNDATION_PACKS } from './foundation-content.js';
import { getFoundationDifficulties } from './foundation-state.js';
import { getConversationContinuations, getFoundationContinuations } from './practice-continuation-state.js';
import { getConversationRecordPractice, getFoundationRecordPractice } from './practice-resume-state.js';
import { getCourseRecommendations, getCourseProgress } from './course-ui.js';
import { getLearningJournalFilterModel } from './learning-journal-state.js';
import { getResumableUnitAttempts, getUnitAttemptResumePosition } from './unit-state.js';
import {
  getWordPracticeRecordPractice,
  getWordPracticeResumeDescription,
  getWordPracticeReplayDescription,
  WORD_PRACTICE_PROMPT_LABELS,
} from './word-practice-state.js';
import {
  getUnitReviewSummary,
  getUnitWordReviewHistory,
  MAX_UNIT_REVIEW_HISTORY,
} from './unit-review-state.js';

const DAY_MS = 86400000;
const MAX_TIMESTAMP = 8.64e15 - 14 * DAY_MS;
const lessonIds = LESSONS.map((lesson) => lesson.id);
const lessons = new Map(LESSONS.map((lesson) => [lesson.id, lesson]));
const zones = new Map(ZONES.map((zone) => [zone.id, zone]));
const conversations = new Map(CONVERSATIONS.map((item) => [item.id, item]));
const foundations = new Map(FOUNDATION_PACKS.map((item) => [item.id, item]));
const units = new Map(UNIT_CATALOGUE.map((item) => [item.id, item]));
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_TIMESTAMP;
const clockTime = (value) => (isTime(value) ? Math.floor(value) : Date.now());
const past = (value, now) => isTime(value) && value <= now;
const ownValue = (object, key) =>
  isRecord(object) ? Object.getOwnPropertyDescriptor(object, key)?.value : undefined;

function pastSummaries(value, now) {
  const summaries = {};
  if (!isRecord(value)) return summaries;
  for (const [id, record] of Object.entries(value)) {
    if (
      !isRecord(record) ||
      !past(record.firstCompletedAt, now) ||
      !isTime(record.lastCompletedAt) ||
      record.lastCompletedAt < record.firstCompletedAt
    )
      continue;
    summaries[id] = {
      firstCompletedAt: record.firstCompletedAt,
      lastCompletedAt:
        past(record.lastCompletedAt, now) && record.lastCompletedAt >= record.firstCompletedAt
          ? record.lastCompletedAt
          : record.firstCompletedAt,
    };
  }
  return summaries;
}

function pastAttempt(attempt, now) {
  return (
    isRecord(attempt) &&
    past(attempt.startedAt, now) &&
    !(typeof attempt.endedAt === 'number' && attempt.endedAt > now) &&
    !(
      Array.isArray(attempt.rounds) &&
      attempt.rounds.some(
        (round) => isRecord(round) && typeof round.lastAt === 'number' && round.lastAt > now,
      )
    )
  );
}

/** Derive an as-of view; nothing is written back to the original profile or its plan. */
function cleanAt(input, now) {
  // Audit duplicate scopes and derived summary boundaries before removing future observations.
  const clean = sanitizeSave(input, lessonIds);
  for (const [key, historyKey] of [
    ['conversations', 'stories'],
    ['foundations', 'packs'],
    ['units', 'completed'],
  ]) {
    clean[key][historyKey] = pastSummaries(clean[key][historyKey], now);
    clean[key].attempts = clean[key].attempts.filter((attempt) => pastAttempt(attempt, now));
  }
  clean.wordPractice.attempts = clean.wordPractice.attempts.filter((attempt) => pastAttempt(attempt, now));
  for (const [id, record] of Object.entries(clean.completed)) {
    if (!past(record.completedAt, now)) {
      delete clean.completed[id];
      delete clean.reviews[id];
    } else if (!past(record.lastCompletedAt, now)) record.lastCompletedAt = record.completedAt;
  }
  for (const [id, record] of Object.entries(clean.warmups)) {
    if (!past(record.completedAt, now)) delete clean.warmups[id];
    else if (!past(record.lastPlayedAt, now)) record.lastPlayedAt = record.completedAt;
  }
  return clean;
}

const dateParts = (time) =>
  Object.fromEntries(dateFormatter.formatToParts(new Date(time)).map((part) => [part.type, part.value]));
const dateKey = (parts) => `${parts.year}-${parts.month}-${parts.day}`;

function shanghaiMidnight(calendarTime) {
  let time = calendarTime - 8 * 3600000;
  // Use the actual timezone offset, including Shanghai's historical summer time.
  for (let index = 0; index < 3; index += 1) {
    const parts = dateParts(time);
    const observed = Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute,
      +parts.second,
    );
    const difference = calendarTime - observed;
    if (!difference) break;
    time += difference;
  }
  return time;
}

function recentWindow(now, requestedDays) {
  const days =
    Number.isInteger(requestedDays) && requestedDays >= 1 && requestedDays <= 365 ? requestedDays : 7;
  const today = dateParts(now);
  const calendarStart = Date.UTC(+today.year, +today.month - 1, +today.day) - (days - 1) * DAY_MS;
  const start = new Date(calendarStart);
  const startDate = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-${String(start.getUTCDate()).padStart(2, '0')}`;
  return {
    from: shanghaiMidnight(calendarStart),
    to: now,
    startDate,
    endDate: dateKey(today),
    label: `近${days}天`,
  };
}

const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const recentFirst = (left, right) => right.timestamp - left.timestamp || left.id.localeCompare(right.id);
const lessonIcon = (lesson) => zones.get(lesson.zoneId)?.icon ?? 'book';

function traceableEntries(save, now) {
  const entries = [];
  const resumableUnits = getResumableUnitAttempts(save.units, now);
  for (const lesson of LESSONS) {
    const completion = save.completed[lesson.id];
    if (!completion) continue;
    const timestamp = completion.lastCompletedAt;
    if (past(timestamp, now))
      entries.push({
        id: `lesson:${lesson.id}:${timestamp}`,
        kind: 'lesson',
        contentId: lesson.id,
        title: lesson.title,
        timestamp,
        status: 'completed',
        detail: '最近一次完整正式课完成记录',
        icon: lessonIcon(lesson),
      });
    const reviewedAt = save.reviews[lesson.id]?.lastReviewedAt;
    if (past(reviewedAt, now) && reviewedAt >= completion.completedAt)
      entries.push({
        id: `review:${lesson.id}:${reviewedAt}`,
        kind: 'review',
        contentId: lesson.id,
        title: lesson.title,
        timestamp: reviewedAt,
        status: 'recorded',
        detail: '最近回忆记录；记录未区分这次是否顺利回想起',
        icon: lessonIcon(lesson),
      });
  }
  for (const warmup of WARMUPS) {
    const timestamp = save.warmups[warmup.id]?.lastPlayedAt;
    if (past(timestamp, now))
      entries.push({
        id: `warmup:${warmup.id}:${timestamp}`,
        kind: 'warmup',
        contentId: warmup.id,
        title: warmup.title,
        timestamp,
        status: 'completed',
        detail: '最近一次完整短热身完成记录',
        icon: warmup.icon,
      });
  }
  for (const config of [
    {
      progress: save.conversations,
      catalogue: conversations,
      key: 'conversationId',
      history: 'stories',
      fullMode: 'story',
      kind: 'conversation',
    },
    {
      progress: save.foundations,
      catalogue: foundations,
      key: 'packId',
      history: 'packs',
      fullMode: 'learn',
      kind: 'foundation',
    },
    {
      progress: save.units,
      catalogue: units,
      key: 'unitId',
      history: 'completed',
      fullMode: null,
      kind: 'unit',
    },
  ]) {
    const completedEvents = new Set();
    for (const attempt of config.progress.attempts) {
      const content = config.catalogue.get(attempt[config.key]);
      if (!content) continue;
      const practice = attempt.mode === 'practice';
      const timestamp = attempt.completed ? attempt.endedAt : activityAt(attempt);
      if (!past(timestamp, now)) continue;
      if (attempt.completed && !practice) completedEvents.add(`${content.id}:${attempt.endedAt}`);
      const label =
        config.kind === 'unit'
          ? content.type === 'teaching'
            ? '教学单元'
            : '综合应用单元'
          : practice
            ? config.kind === 'foundation'
              ? '三项针对性复练'
              : '三轮针对性复练'
            : config.kind === 'foundation'
              ? '六项基础学习'
              : '五轮完整对话';
      entries.push({
        id: `${config.kind}:attempt:${attempt.id}`,
        kind: practice ? `${config.kind}-practice` : config.kind,
        contentId: content.id,
        title: content.title,
        timestamp,
        status: attempt.completed ? 'completed' : 'unfinished',
        ...(config.kind === 'unit' && resumableUnits.get(content.id)?.id === attempt.id
          ? { canResumeUnit: true, unitResumePosition: getUnitAttemptResumePosition(attempt) }
          : {}),
        detail: attempt.completed
          ? `本次完成${label}`
          : attempt.endedAt !== null
            ? `本次退出时尚未完成${label}`
            : `本次${label}尚未完成`,
        icon: content.icon,
      });
    }
    for (const [id, summary] of Object.entries(config.progress[config.history])) {
      const content = config.catalogue.get(id);
      const timestamp = summary.lastCompletedAt;
      if (!content || !past(timestamp, now) || completedEvents.has(`${id}:${timestamp}`)) continue;
      entries.push({
        id: `${config.kind}:summary:${id}:${timestamp}`,
        kind: config.kind,
        contentId: id,
        title: content.title,
        timestamp,
        status: 'completed',
        detail: '最近完整完成摘要；对应尝试明细未保留',
        icon: content.icon,
      });
    }
  }
  for (const record of getUnitWordReviewHistory(save.unitReviews, now)) {
    const source = units.get(record.sourceUnitId);
    const wordId = record.wordId;
    if (!source) continue;
    entries.push({
      id: `unit-word-review:${wordId}:${record.id}`,
      kind: 'unit-word-review',
      contentId: wordId,
      sourceUnitId: record.sourceUnitId,
      outcome: record.outcome,
      retained: record.retained,
      title: `词卡回想：${UNIT_WORD_LABELS[wordId] ?? wordId.replace(/^word-/u, '')}`,
      timestamp: record.at,
      status: 'recorded',
      detail:
        (record.outcome === 'recalled' ? '先尝试后独立自查' : '借助词卡后自查') +
        ` · 来源：${source.title}；${record.retained ? '已保留的自查记录' : '旧记录仅保留这个词最近一次自查'}`,
      icon: source.icon,
    });
  }
  for (const attempt of save.wordPractice.attempts) {
    const content = units.get(attempt.unitId);
    const timestamp = attempt.completed ? attempt.endedAt : activityAt(attempt);
    if (!content || !past(timestamp, now)) continue;
    const checked = attempt.rounds.filter((round) => round.confirmed).length;
    const needs = attempt.rounds.filter((round) => round.outcome === 'needs-practice').length;
    const marked = new Set(
      attempt.rounds
        .filter((round) => round.confirmed && round.outcome === 'needs-practice')
        .map((round) => round.wordId),
    );
    const practice = getWordPracticeRecordPractice(save.wordPractice, attempt.id, { now });
    const resumeNote =
      getWordPracticeResumeDescription(practice) || getWordPracticeReplayDescription(practice);
    entries.push({
      id: `word-practice:attempt:${attempt.id}`,
      kind: 'word-practice',
      practiceMode: practice?.mode,
      practiceModes: Object.freeze([
        ...new Set(
          attempt.rounds
            .map((round) => round.promptMode)
            .filter((mode) => typeof mode === 'string' && Object.hasOwn(WORD_PRACTICE_PROMPT_LABELS, mode)),
        ),
      ]),
      markedWordCount: needs,
      markedWordIds: Object.freeze(attempt.wordIds.filter((id) => marked.has(id))),
      contentId: attempt.unitId,
      title: `${content.title} · 原词卡小练习`,
      timestamp,
      status: attempt.completed ? 'completed' : 'unfinished',
      detail: `这次已对照、自查 ${checked} / ${attempt.wordIds.length} 张原词卡${needs ? `，${needs} 张标为还想再练` : ''}。${attempt.completed ? '本次小练习完成。' : '本次小练习尚未完成。'}${resumeNote ? ' ' + resumeNote : ''}`,
      icon: 'book',
    });
  }
  return entries.sort(recentFirst);
}

/** A bounded footprint of retained facts, rather than an inferred full learning history. */
export function getLearningSnapshot(save, options = {}) {
  const now = clockTime(ownValue(options, 'now'));
  const window = recentWindow(now, ownValue(options, 'days') ?? 7);
  const entries = traceableEntries(cleanAt(save, now), now);
  const inWindow = entries.filter((entry) => entry.timestamp >= window.from && entry.timestamp <= window.to);
  const filtered = getLearningJournalFilterModel(inWindow, ownValue(options, 'filters'));
  const recent = filtered.matches;
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(recent.length / pageSize));
  const requestedPage = ownValue(options, 'page');
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pageCount) : 1;
  return {
    window,
    days: Number(window.label.match(/\d+/u)[0]),
    filters: filtered.filters,
    scoped: filtered.scoped,
    scopeLabel: filtered.label,
    themeOptions: filtered.themeOptions,
    courseOptions: filtered.courseOptions,
    wordPracticeModeCounts: filtered.wordPracticeModeCounts,
    wordPracticeModeOptions: filtered.wordPracticeModeOptions,
    wordPracticeStateCounts: filtered.wordPracticeStateCounts,
    wordPracticeStateOptions: filtered.wordPracticeStateOptions,
    unfilteredRecentCount: inWindow.length,
    recentEntries: recent.slice((page - 1) * pageSize, page * pageSize),
    recentCount: recent.length,
    page,
    pageCount,
    pageSize,
    lastActivityAt: entries[0]?.timestamp ?? null,
    coverageNote: `依据档案当前保留的记录展示，每页12条。正式课、短热身和回忆各取最近一次；对话、基础包与完整单元保留近期尝试及完成摘要；原词卡小练习保留最近50次尝试；词卡回想保留最近${MAX_UNIT_REVIEW_HISTORY}条自查明细，旧档案另展示已有的每词最后记录，不补造更早次数。明细裁剪不重置排程，不能据此计算学习时长、掌握词数或完整历史。`,
  };
}

/** Shared retained facts for date views; no event or elapsed time is inferred. */
export function getRetainedLearningEntries(save, options = {}) {
  const now = clockTime(ownValue(options, 'now'));
  return traceableEntries(cleanAt(save, now), now);
}

/** Daily facts are deduplicated before the journal's twelve-entry display limit. */
export function getTodayLearningSummary(save, options = {}) {
  const now = clockTime(ownValue(options, 'now'));
  const current = cleanAt(save, now);
  const window = recentWindow(now, 1);
  const entries = traceableEntries(current, now).filter((entry) => entry.timestamp >= window.from);
  const unitIds = new Set(
    entries
      .filter((entry) => entry.kind === 'unit' && entry.status === 'completed')
      .map((entry) => entry.contentId),
  );
  const reviews = getUnitReviewSummary(current.unitReviews, now);
  const courses = getCourseProgress(current.units, { now });
  return {
    date: window.endDate,
    completedUnitsToday: unitIds.size,
    reviewedWordsToday: reviews.reviewedTodayCount,
    recalledWordsToday: reviews.recalledTodayCount,
    supportedWordsToday: reviews.reviewedTodayCount - reviews.recalledTodayCount,
    completedUnits: courses.completedCount,
    totalUnits: courses.totalCount,
    introducedWords: reviews.enrolledCount,
    dueWords: reviews.dueCount,
  };
}

const foundationSupport = (round) =>
  round.wrongOptionIds.length > 0 || round.hintCount > 0 || round.referenceCount > 0;
const conversationSupport = (round) =>
  round.wrongOptionIds.length > 0 || round.hintCount > 0 || (round.referenceCount > 0 && round.assisted);
const difficultyRank = (card) =>
  card.practiceStatus === 'unpracticed' && card.wrongCount
    ? 0
    : card.practiceStatus === 'needs-support'
      ? 1
      : 2;

function resolvedLater(card, config) {
  return config.progress.attempts.some(
    (attempt) =>
      attempt[config.key] === card[config.key] &&
      attempt.completed &&
      attempt.startedAt >= card.lastAt &&
      (attempt.mode === config.fullMode || attempt[config.targetKey].includes(card[config.roundKey])) &&
      attempt.rounds.some(
        (round) =>
          round[config.roundKey] === card[config.roundKey] &&
          round.answered &&
          round.lastAt >= card.lastAt &&
          !config.support(round),
      ),
  );
}

function difficultyCandidates(save) {
  const groups = [];
  for (const config of [
    {
      progress: save.foundations,
      catalogue: foundations,
      cards: getFoundationDifficulties(save.foundations),
      key: 'packId',
      roundKey: 'activityId',
      targetKey: 'targetActivityIds',
      fullMode: 'learn',
      kind: 'foundation-practice',
      support: foundationSupport,
    },
    {
      progress: save.conversations,
      catalogue: conversations,
      cards: getConversationDifficulties(save.conversations),
      key: 'conversationId',
      roundKey: 'roundId',
      targetKey: 'targets',
      fullMode: 'story',
      kind: 'conversation-practice',
      support: conversationSupport,
    },
  ]) {
    const grouped = new Map();
    const unresolved = config.cards
      .filter((card) => !resolvedLater(card, config))
      .map((card) => (card.practiceStatus === 'smooth' ? { ...card, practiceStatus: 'unpracticed' } : card))
      .sort(
        (left, right) =>
          difficultyRank(left) - difficultyRank(right) ||
          right.lastAt - left.lastAt ||
          left[config.roundKey].localeCompare(right[config.roundKey]),
      );
    for (const card of unresolved) {
      const content = config.catalogue.get(card[config.key]);
      if (!content) continue;
      if (!grouped.has(content.id)) grouped.set(content.id, []);
      grouped.get(content.id).push(card);
    }
    for (const [id, cards] of grouped) {
      const content = config.catalogue.get(id);
      const first = cards[0];
      const target = {
        kind: config.kind,
        id,
        targetIds: cards.slice(0, 2).map((card) => card[config.roundKey]),
      };
      if (config.kind === 'conversation-practice') target.variantId = first.variantId;
      groups.push({
        contentKey: `${config.key}:${id}`,
        rank: difficultyRank(first),
        timestamp: Math.max(...cards.map((card) => card.lastAt)),
        recommendation: {
          id: `${config.kind}:${id}`,
          kind: config.kind,
          title: `再练：${content.title}`,
          reason: `${first.title}：${first.reason}`,
          cta: config.kind === 'conversation-practice' ? '练这三轮' : '练这三项',
          icon: content.icon,
          target,
        },
      });
    }
  }
  return groups.sort(
    (left, right) =>
      left.rank - right.rank ||
      right.timestamp - left.timestamp ||
      left.recommendation.id.localeCompare(right.recommendation.id),
  );
}

function continuationCandidates(save, now) {
  const candidates = [];
  for (const config of [
    {
      models: getFoundationContinuations(save.foundations, { now }),
      catalogue: foundations,
      key: 'packId',
      noun: '项',
      title: '词句练习',
    },
    {
      models: getConversationContinuations(save.conversations, { now }),
      catalogue: conversations,
      key: 'conversationId',
      noun: '轮',
      title: '对话',
    },
  ])
    for (const model of config.models) {
      const content = config.catalogue.get(model.contentId);
      const target = { kind: model.kind, id: model.contentId, attemptId: model.attemptId };
      if (model.variantId) target.variantId = model.variantId;
      if (model.mode === 'practice') target.targetIds = [...model.targetIds];
      candidates.push({
        contentKey: `${config.key}:${model.contentId}`,
        timestamp: model.timestamp,
        recommendation: {
          id: `${model.kind}:resume:${model.attemptId}`,
          kind: model.kind,
          title: `继续：${content.title}`,
          reason: `上次已确认 ${model.confirmedCount} / ${model.totalCount} ${config.noun}。先对照原词句卡，再接着这次${config.title}练，已确认的答案会保留。`,
          cta: `继续这次${config.title}`,
          icon: content.icon,
          target,
        },
      });
    }
  return candidates.sort(
    (left, right) =>
      right.timestamp - left.timestamp || left.recommendation.id.localeCompare(right.recommendation.id),
  );
}
function unfinishedCandidates(save, now) {
  const candidates = [];
  for (const config of [
    {
      progress: save.foundations,
      catalogue: foundations,
      key: 'packId',
      history: 'packs',
      fullMode: 'learn',
      kind: 'foundation',
      resolve: getFoundationRecordPractice,
    },
    {
      progress: save.conversations,
      catalogue: conversations,
      key: 'conversationId',
      history: 'stories',
      fullMode: 'story',
      kind: 'conversation',
      resolve: getConversationRecordPractice,
    },
  ]) {
    const grouped = new Map();
    for (const attempt of config.progress.attempts) {
      if (
        attempt.mode !== config.fullMode ||
        attempt.completed ||
        config.resolve(config.progress, attempt.id, { now }) ||
        (config.progress[config.history][attempt[config.key]]?.lastCompletedAt ?? -1) >= attempt.startedAt
      )
        continue;
      const previous = grouped.get(attempt[config.key]);
      if (!previous || activityAt(attempt) > activityAt(previous)) grouped.set(attempt[config.key], attempt);
    }
    for (const [id, attempt] of grouped) {
      const content = config.catalogue.get(id);
      if (!content) continue;
      const target = { kind: config.kind, id };
      if (config.kind === 'conversation') target.variantId = attempt.variantId;
      candidates.push({
        contentKey: `${config.key}:${id}`,
        timestamp: activityAt(attempt),
        recommendation: {
          id: `${config.kind}:${id}`,
          kind: config.kind,
          title: `再开始：${content.title}`,
          reason:
            config.kind === 'foundation'
              ? '这包有未完成的学习记录。再开始会先看词卡，再做完整六项。'
              : '这组有未完成的完整对话记录。再开始会先看词卡，并从第一轮开始。',
          cta: '从词卡开始',
          icon: content.icon,
          target,
        },
      });
    }
  }
  return candidates.sort(
    (left, right) =>
      right.timestamp - left.timestamp || left.recommendation.id.localeCompare(right.recommendation.id),
  );
}

function startingWarmup(save) {
  const path = save.profile.pathId;
  const id = ['work', 'study'].includes(path)
    ? 'warmup-polite'
    : ['travel', 'everyday'].includes(path) || (path === 'free' && save.profile.mode === 'practical')
      ? 'warmup-drinks'
      : 'warmup-hello';
  const content = WARMUPS.find((item) => item.id === id);
  const reasons = {
    'warmup-polite': '你选择了学习或工作方向，先看看请求与感谢的三句表达。',
    'warmup-drinks': '先用三张词卡认认饮料名字，再选择点单等完整任务。',
    'warmup-hello': '从第一句开始，先用三张词卡认识问候与告别。',
  };
  return {
    id: `warmup:${id}`,
    kind: 'warmup',
    title: content.title,
    reason: reasons[id],
    cta: '开始短热身',
    icon: content.icon,
    target: { kind: 'warmup', id },
  };
}

/** Recompute by stable recommendation ID at click time; preferences and daily work stay untouched. */
export function getLearningRecommendations(save, options = {}) {
  const now = clockTime(ownValue(options, 'now'));
  const current = cleanAt(save, now);
  const persistedInput = ownValue(options, 'persistedSave');
  const persisted =
    persistedInput === undefined || persistedInput === null ? null : cleanAt(persistedInput, now);
  const allowedLesson = (id) =>
    lessons.has(id) &&
    isLessonUnlocked(lessons.get(id), LESSONS, current) &&
    (!persisted || isLessonUnlocked(lessons.get(id), LESSONS, persisted));
  const recommendations = [];
  const used = new Set();
  function add(recommendation, contentKey = `${recommendation.kind}:${recommendation.target.id}`) {
    if (recommendations.length >= 3 || used.has(contentKey)) return;
    used.add(contentKey);
    recommendations.push(recommendation);
  }
  const retained = persisted ?? current;
  for (const item of continuationCandidates(retained, now)) add(item.recommendation, item.contentKey);
  for (const item of difficultyCandidates(current)) add(item.recommendation, item.contentKey);
  for (const item of unfinishedCandidates(retained, now)) add(item.recommendation, item.contentKey);
  for (const id of getDueReviews(current, now)) {
    const lesson = lessons.get(id);
    const review = current.reviews[id];
    if (
      !lesson ||
      !allowedLesson(id) ||
      review.dueAt < current.completed[id].completedAt ||
      (review.lastReviewedAt !== null &&
        (!past(review.lastReviewedAt, now) || review.dueAt < review.lastReviewedAt))
    )
      continue;
    add(
      {
        id: `review:${id}`,
        kind: 'review',
        title: `回忆：${lesson.title}`,
        reason: '这关已有完整完成记录，档案中的回忆日期已到。先试着回想一句，再按需要看提示。',
        cta: '做一次回忆',
        icon: lessonIcon(lesson),
        target: { kind: 'review', id },
      },
      `lesson:${id}`,
    );
  }
  if (current.profile.level === 'starter' && !traceableEntries(current, now).length)
    add(startingWarmup(current));
  const path = LEARNING_PATHS.find((item) => item.id === current.profile.pathId);
  const progress = path ? getPathProgress(current, LESSONS, path.id) : null;
  if (progress?.nextLessonId && allowedLesson(progress.nextLessonId)) {
    const lesson = lessons.get(progress.nextLessonId);
    add(
      {
        id: `lesson:${lesson.id}`,
        kind: 'lesson',
        title: `下一站：${lesson.title}`,
        reason: `这是“${path.title}”路线按当前英语起点可开始的下一站。`,
        cta: '开始这一关',
        icon: lessonIcon(lesson),
        target: { kind: 'lesson', id: lesson.id },
      },
      `lesson:${lesson.id}`,
    );
  } else {
    add({
      id: 'paths:paths',
      kind: 'paths',
      title: progress?.isComplete ? '选一条新的用途路线' : '按用途选练习路线',
      reason: progress?.isComplete
        ? `“${path.title}”路线已有全部完整完成记录，可以选择下一条路线。`
        : '按生活、旅行、兴趣、学习或工作用途选择路线，再查看当前可开始的任务。',
      cta: '看看用途路线',
      icon: 'compass',
      target: { kind: 'paths', id: 'paths' },
    });
    add({
      id: 'map:map',
      kind: 'map',
      title: '回地图自主选择',
      reason: '在地图选择已开放的正式关卡，也可以重练熟悉的内容。',
      cta: '打开地图',
      icon: 'map',
      target: { kind: 'map', id: 'map' },
    });
  }
  return recommendations;
}

/** One home panel combines the legacy providers with complete courses and word recall. */
export function getNextLearningRecommendations(save, options = {}) {
  const now = clockTime(ownValue(options, 'now'));
  const current = cleanAt(save, now);
  const legacy = getLearningRecommendations(current, {
    now,
    persistedSave: ownValue(options, 'persistedSave'),
  });
  const courses = getCourseRecommendations(current.units, { now, limit: UNIT_CATALOGUE.length });
  const reviews = getUnitReviewSummary(current.unitReviews, now);
  const candidates = [];
  const seen = new Set();
  function add(item, key = `${item.kind.replace(/-practice$/u, '')}:${item.target.id}`) {
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(item);
  }
  function addCourse(item) {
    add({
      id: `unit:${item.unit.id}`,
      kind: 'unit',
      title: `${item.category === 'resume' ? '继续' : item.replay ? '再练' : '完整课程'}：${item.unit.title}`,
      reason: item.reason,
      cta: item.category === 'resume' ? '继续这个单元' : item.replay ? '再完整练一次' : '开始这个单元',
      icon: item.unit.icon,
      target: { kind: 'unit', id: item.unit.id },
    });
  }
  for (const item of legacy.filter((item) => item.kind.endsWith('-practice'))) add(item);
  for (const item of courses.filter((item) => ['resume', 'difficulty'].includes(item.category)))
    addCourse(item);
  for (const item of legacy.filter((item) => ['foundation', 'conversation'].includes(item.kind))) add(item);
  const wordRecall = reviews.dueCount
    ? {
        id: 'unit-word-review:due',
        kind: 'unit-word-review',
        title: `回想 ${Math.min(5, reviews.dueCount)} 个学过的词`,
        reason: `这份档案有 ${reviews.dueCount} 个到期词。先自己尝试，再对照原词卡，每轮最多5个。`,
        cta: '开始词卡回想',
        icon: 'book',
        target: { kind: 'unit-word-review', id: 'due' },
      }
    : null;
  if (wordRecall) add(wordRecall);
  for (const item of legacy.filter((item) => ['review', 'warmup'].includes(item.kind))) add(item);
  const next =
    courses.find((item) => item.category === 'new') ?? courses.find((item) => item.category === 'replay');
  if (next) addCourse(next);
  for (const item of legacy.filter((item) => ['lesson', 'paths', 'map'].includes(item.kind))) add(item);
  const selected = candidates.slice(0, 3);
  if (wordRecall && !selected.some((item) => item.id === wordRecall.id)) selected[2] = wordRecall;
  return selected;
}
