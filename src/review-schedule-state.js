import { getUnitMetadata } from './unit-content.js';
import { MAX_UNIT_REVIEW_WORDS, getDueUnitWordReviews } from './unit-review-state.js';
import { getUnitReviewProgressForScope, getUnitReviewScopeModel } from './unit-review-scope.js';

const DAY = 86400000,
  OFFSET = 8 * 3600000,
  MAX_TIME = 8.64e15 - 14 * DAY;
const labelFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
});
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const value = (input, key) => {
  try {
    return input && typeof input === 'object'
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
export function reviewScheduleDayKey(time) {
  if (!Number.isSafeInteger(time) || Math.abs(time) > 8.64e15) return '';
  const parts = Object.fromEntries(
    dayFormatter.formatToParts(new Date(time)).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** The calendar partitions existing next-due dates once. It never predicts later repetitions. */
export function getReviewScheduleModel(progress, options = {}) {
  const requested = value(options, 'now');
  const now =
    Number.isSafeInteger(requested) && requested >= 0 && requested <= MAX_TIME ? requested : Date.now();
  const input = value(options, 'scope');
  const scopeModel = getUnitReviewScopeModel(progress, {
    now,
    scope: { theme: value(input, 'theme'), unitId: value(input, 'unitId') },
  });
  const clean = getUnitReviewProgressForScope(progress, scopeModel.scope);
  const entries = Object.entries(clean.items)
    .filter(
      ([, entry]) =>
        entry.introducedAt <= now && (entry.lastReviewedAt === null || entry.lastReviewedAt <= now),
    )
    .map(([wordId, entry]) => ({ wordId, ...entry }));
  const dueEntries = getDueUnitWordReviews(clean, now, { limit: MAX_UNIT_REVIEW_WORDS });
  const horizon = value(options, 'horizon') === 14 ? 14 : 7;
  const today = reviewScheduleDayKey(now);
  const parts = today.split('-').map(Number);
  const civilStart = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  let todayStart = civilStart - OFFSET;
  for (let index = 0; index < 24 && reviewScheduleDayKey(todayStart) !== today; index++)
    todayStart += 3600000;
  for (let index = 0; index < 24 && reviewScheduleDayKey(todayStart - 3600000) === today; index++)
    todayStart -= 3600000;
  const due = {
    id: 'due',
    title: '现在到期待回想',
    entries: dueEntries,
    at: now,
    canStart: dueEntries.length > 0,
  };
  const days = Array.from({ length: horizon }, (_, index) => {
    const at = civilStart + index * DAY - OFFSET;
    return {
      id: reviewScheduleDayKey(at),
      at,
      title: index === 0 ? '今天稍后' : labelFormatter.format(new Date(at)),
      entries: [],
      canStart: false,
    };
  });
  const later = {
    id: 'later',
    title: '此后已保存的安排',
    entries: [],
    canStart: false,
    at: civilStart + horizon * DAY - OFFSET,
  };
  const byDay = new Map(days.map((day) => [day.id, day]));
  for (const entry of entries.filter((entry) => entry.dueAt > now))
    (byDay.get(reviewScheduleDayKey(entry.dueAt)) ?? later).entries.push(entry);
  const choices = [due, ...days, ...(later.entries.length ? [later] : [])];
  const selected = choices.find((day) => day.id === value(options, 'day')) ?? due;
  const grouped = new Map();
  for (const entry of selected.entries) {
    const unit = getUnitMetadata(entry.sourceUnitId);
    if (!unit) continue;
    if (!grouped.has(unit.id))
      grouped.set(unit.id, {
        unitId: unit.id,
        title: unit.title,
        order: unit.order,
        wordIds: [],
        nextDueAt: entry.dueAt,
      });
    const group = grouped.get(unit.id);
    group.wordIds.push(entry.wordId);
    group.nextDueAt = Math.min(group.nextDueAt, entry.dueAt);
  }
  const groups = [...grouped.values()].sort((a, b) => a.nextDueAt - b.nextDueAt || a.order - b.order);
  return {
    now,
    horizon,
    today,
    scope: scopeModel.scope,
    label: scopeModel.label,
    themeOptions: scopeModel.themeOptions,
    courseOptions: scopeModel.courseOptions,
    due,
    days,
    later,
    selected,
    groups,
    summary: {
      scheduled: entries.length,
      due: dueEntries.length,
      overdue: dueEntries.filter((entry) => entry.dueAt < todayStart).length,
      upcoming: days.reduce((sum, day) => sum + day.entries.length, 0),
      later: later.entries.length,
    },
  };
}
