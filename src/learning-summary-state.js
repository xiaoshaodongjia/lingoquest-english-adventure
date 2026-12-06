import { getLearningCalendarModel } from './learning-calendar-state.js';
import { LEARNING_JOURNAL_KINDS, sortLearningRecords } from './learning-journal-state.js';
import { reviewScheduleDayKey } from './review-schedule-state.js';

export const LEARNING_SUMMARY_PAGE_SIZE = 12;
export const LEARNING_SUMMARY_FORMAT = 'lingoquest-learning-summary';
export const LEARNING_SUMMARY_SCHEMA_VERSION = 1;
export const LEARNING_SUMMARY_COVERAGE =
  '正式关卡、短热身和短关回忆各保留最近一次；完整课程、对话和基础包使用保留的尝试及完成摘要；词卡使用现有自查明细和已知最后记录。较早明细可能已裁剪，这份回顾不表示完整历史、学习时长或掌握程度。';

const value = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
const freezeRows = (rows) => Object.freeze(rows.map((row) => Object.freeze({ ...row })));

/** Summaries reuse the calendar's retained facts and civil dates, before pagination. */
export function getLearningSummaryModel(save, options = {}) {
  const calendar = getLearningCalendarModel(save, {
    now: value(options, 'now'),
    horizon: value(options, 'horizon'),
    filters: value(options, 'filters'),
  });
  const entries = freezeRows(
    sortLearningRecords(
      calendar.days.flatMap((day) => day.entries),
      calendar.filters.sort,
    ),
  );
  const pageCount = Math.max(1, Math.ceil(entries.length / LEARNING_SUMMARY_PAGE_SIZE));
  const requestedPage = value(options, 'page');
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pageCount) : 1;
  const wordChecks = entries.filter((entry) => entry.kind === 'unit-word-review');
  const days = freezeRows(
    calendar.days.map((day) => ({ id: day.id, title: day.title, records: day.entries.length })),
  );
  return Object.freeze({
    now: calendar.now,
    horizon: calendar.horizon,
    fromDate: days.at(-1).id,
    toDate: calendar.today,
    filters: Object.freeze({
      ...calendar.filters,
      scope: Object.freeze({ ...calendar.filters.scope }),
    }),
    scoped: calendar.scoped,
    scopeLabel: calendar.scopeLabel,
    themeOptions: freezeRows(calendar.themeOptions),
    courseOptions: freezeRows(calendar.courseOptions),
    wordPracticeModeCounts: Object.freeze({ ...calendar.wordPracticeModeCounts }),
    wordPracticeModeOptions: freezeRows(calendar.wordPracticeModeOptions),
    wordPracticeStateCounts: Object.freeze({ ...calendar.wordPracticeStateCounts }),
    wordPracticeStateOptions: freezeRows(calendar.wordPracticeStateOptions),
    days,
    kinds: freezeRows(
      Object.entries(LEARNING_JOURNAL_KINDS)
        .filter(([id]) => id !== 'all')
        .map(([id, title]) => ({ id, title, records: entries.filter((entry) => entry.kind === id).length })),
    ),
    counts: Object.freeze({
      records: entries.length,
      activeDays: days.filter((day) => day.records).length,
      practiceKinds: new Set(entries.map((entry) => entry.kind)).size,
      wordChecks: wordChecks.length,
      recalled: wordChecks.filter((entry) => entry.outcome === 'recalled').length,
      supported: wordChecks.filter((entry) => entry.outcome === 'supported').length,
      detailChecks: wordChecks.filter((entry) => entry.retained).length,
      summaryChecks: wordChecks.filter((entry) => !entry.retained).length,
    }),
    page,
    pageCount,
    pageSize: LEARNING_SUMMARY_PAGE_SIZE,
    items: Object.freeze(
      entries.slice((page - 1) * LEARNING_SUMMARY_PAGE_SIZE, page * LEARNING_SUMMARY_PAGE_SIZE),
    ),
    allEntries: entries,
    coverageNote: LEARNING_SUMMARY_COVERAGE,
  });
}

/** An explicit local report format; only matching retained records join the export. */
export function buildLearningSummaryExport(save, options = {}) {
  const model = getLearningSummaryModel(save, options);
  const name = value(options, 'profileName');
  const records = model.allEntries.map((entry) => {
    const record = {
      id: entry.id,
      kind: entry.kind,
      contentId: entry.contentId,
      title: entry.title,
      timestamp: entry.timestamp,
      date: reviewScheduleDayKey(Math.floor(entry.timestamp)),
      status: entry.status,
      detail: entry.detail,
    };
    if (entry.kind === 'unit-word-review') {
      record.sourceUnitId = entry.sourceUnitId;
      record.outcome = entry.outcome;
      record.retained = entry.retained;
    }
    if (entry.kind === 'word-practice') {
      record.practiceModes = [...entry.practiceModes];
      record.markedWordIds = [...entry.markedWordIds];
    }
    return record;
  });
  const data = {
    format: LEARNING_SUMMARY_FORMAT,
    schemaVersion: LEARNING_SUMMARY_SCHEMA_VERSION,
    profileName: typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : '当前学习档案',
    generatedAt: model.now,
    timeZone: 'Asia/Shanghai',
    period: { days: model.horizon, fromDate: model.fromDate, toDate: model.toDate },
    filters: model.filters,
    scopeLabel: model.scopeLabel,
    coverageNote: model.coverageNote,
    counts: model.counts,
    kinds: model.kinds,
    dates: model.days.map((day) => ({ date: day.id, records: day.records })),
    records,
  };
  return {
    data,
    filename: `lingoquest-learning-summary-${model.fromDate}-${model.toDate}.json`,
    text: JSON.stringify(data, null, 2) + '\n',
  };
}
