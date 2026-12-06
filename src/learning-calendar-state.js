import { getRetainedLearningEntries } from './learning-state.js';
import { getLearningJournalFilterModel } from './learning-journal-state.js';
import { reviewScheduleDayKey } from './review-schedule-state.js';

const DAY = 86400000,
  HOUR = 3600000,
  MAX_TIME = 8.64e15 - 14 * DAY;
const formatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
});
const value = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
/** Calendar days group retained facts once; missing history never becomes inferred activity. */
export function getLearningCalendarModel(save, options = {}) {
  const requestedTime = value(options, 'now');
  const now =
    typeof requestedTime === 'number' &&
    Number.isFinite(requestedTime) &&
    requestedTime >= 0 &&
    requestedTime <= MAX_TIME
      ? Math.floor(requestedTime)
      : Date.now();
  const horizon = [7, 14, 30].includes(value(options, 'horizon')) ? value(options, 'horizon') : 14;
  const today = reviewScheduleDayKey(now);
  const [year, month, date] = today.split('-').map(Number);
  // Civil noon stays on the requested date across historical Shanghai daylight saving.
  const civilNoon = Date.UTC(year, month - 1, date, 12) - 8 * HOUR;
  const days = Array.from({ length: horizon }, (_, index) => {
    const at = civilNoon - index * DAY;
    return {
      id: reviewScheduleDayKey(at),
      title: index ? formatter.format(new Date(at)) : '今天',
      at,
      entries: [],
    };
  });
  const byDay = new Map(days.map((day) => [day.id, day]));
  const filtered = getLearningJournalFilterModel(
    getRetainedLearningEntries(save, { now }).filter((entry) =>
      byDay.has(reviewScheduleDayKey(Math.floor(entry.timestamp))),
    ),
    value(options, 'filters'),
  );
  for (const entry of filtered.matches)
    byDay.get(reviewScheduleDayKey(Math.floor(entry.timestamp)))?.entries.push(entry);
  const selected = byDay.get(value(options, 'day')) ?? days[0];
  const pageCount = Math.max(1, Math.ceil(selected.entries.length / 12));
  const requestedPage = value(options, 'page');
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pageCount) : 1;
  return {
    now,
    today,
    horizon,
    days,
    selected,
    page,
    pageCount,
    filters: filtered.filters,
    scoped: filtered.scoped,
    scopeLabel: filtered.label,
    themeOptions: filtered.themeOptions,
    courseOptions: filtered.courseOptions,
    wordPracticeModeCounts: filtered.wordPracticeModeCounts,
    wordPracticeModeOptions: filtered.wordPracticeModeOptions,
    wordPracticeStateCounts: filtered.wordPracticeStateCounts,
    wordPracticeStateOptions: filtered.wordPracticeStateOptions,
    items: selected.entries.slice((page - 1) * 12, page * 12),
    summary: {
      records: days.reduce((sum, day) => sum + day.entries.length, 0),
      activeDays: days.filter((day) => day.entries.length).length,
      horizon,
    },
  };
}
