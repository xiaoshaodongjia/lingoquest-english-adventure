import { getOrderedUnits, COURSE_THEME_LABELS } from './course-ui.js';
import { normalizeUnitReviewScope, getUnitReviewScopeLabel } from './unit-review-scope.js';
import { normalizeCourseSearch } from './course-search.js';
import { WORD_PRACTICE_PROMPT_LABELS } from './word-practice-state.js';
import { UNIT_WORD_LABELS } from './unit-content.js';
import { getDisplayedEnglishWordIds } from './word-reference-state.js';

export const LEARNING_WORD_PRACTICE_MODES = Object.freeze({
  all: '全部保留方式',
  ...WORD_PRACTICE_PROMPT_LABELS,
  unrecorded: '无保留方式',
});

export const LEARNING_WORD_PRACTICE_STATES = Object.freeze({
  all: '全部小练习记录',
  unfinished: '尚未完成',
  completed: '已经完成',
  'needs-practice': '有词标为还想再练',
});
export const LEARNING_RECORD_SORTS = Object.freeze({
  'recent-first': '最近活动在前',
  'oldest-first': '最早活动在前',
});
export const LEARNING_RECORD_STATES = Object.freeze({
  all: '全部保留记录',
  unfinished: '只看未完成的练习',
});
export const LEARNING_FILTER_CONDITION_LABELS = Object.freeze({
  query: '清除查找',
  scope: '查看全部课程范围',
  outcome: '不限自查结果',
});

export function getLearningFilterConditions(input) {
  const filters = normalizeLearningJournalFilters(input);
  return [
    ...(normalizeCourseSearch(filters.query) ? ['query'] : []),
    ...(filters.scope.theme !== 'all' || filters.scope.unitId !== 'all' ? ['scope'] : []),
    ...(filters.outcome !== 'all' ? ['outcome'] : []),
  ];
}

/** Remove one current restriction without restoring or inventing a previous filter state. */
export function clearLearningFilterCondition(input, condition) {
  if (!getLearningFilterConditions(input).includes(condition)) return null;
  const filters = normalizeLearningJournalFilters(input);
  if (condition === 'scope') filters.scope = { theme: 'all', unitId: 'all' };
  else filters[condition] = condition === 'query' ? '' : 'all';
  return normalizeLearningJournalFilters(filters);
}

/** Sort the retained record time; this does not infer enrollment, duration or missing history. */
export function sortLearningRecords(entries, sort = 'recent-first') {
  const direction = sort === 'oldest-first' ? 1 : -1;
  return [...entries].sort(
    (left, right) => direction * (left.timestamp - right.timestamp) || left.id.localeCompare(right.id),
  );
}

export const LEARNING_JOURNAL_KINDS = Object.freeze({
  all: '全部练习记录',
  unit: '完整课程',
  'unit-word-review': '词卡回想',
  lesson: '正式关卡',
  review: '短关回忆',
  warmup: '短热身',
  conversation: '连续对话',
  'conversation-practice': '对话复练',
  foundation: '基础词句',
  'foundation-practice': '词句复练',
  'word-practice': '原词卡小练习',
});
const units = getOrderedUnits();
const byId = new Map(units.map((unit) => [unit.id, unit]));
const value = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
/** Public labels follow this record's confirmed marks and actual source membership. */
export function getLearningRecordMarkedWords(entry) {
  if (value(entry, 'kind') !== 'word-practice') return Object.freeze([]);
  const unit = byId.get(value(entry, 'contentId'));
  const ids = value(entry, 'markedWordIds');
  const count = value(entry, 'markedWordCount');
  try {
    if (
      !unit ||
      !Array.isArray(ids) ||
      !Number.isSafeInteger(count) ||
      count < 1 ||
      count > 3 ||
      Object.getOwnPropertyDescriptor(ids, 'length')?.value !== count
    )
      return Object.freeze([]);
    const result = [],
      seen = new Set();
    for (let index = 0; index < count; index++) {
      const id = Object.getOwnPropertyDescriptor(ids, String(index))?.value;
      if (
        typeof id !== 'string' ||
        seen.has(id) ||
        !unit.wordIds.includes(id) ||
        !Object.hasOwn(UNIT_WORD_LABELS, id)
      )
        return Object.freeze([]);
      seen.add(id);
      result.push(Object.freeze({ id, english: UNIT_WORD_LABELS[id] }));
    }
    return Object.freeze(result);
  } catch {
    return Object.freeze([]);
  }
}
export function getLearningRecordMarkedDescription(entry) {
  const words = getLearningRecordMarkedWords(entry);
  return words.length ? '这次标记：' + words.map((word) => word.english).join('、') + '。' : '';
}
export function getLearningRecordExposedWordIds(entries) {
  return [
    ...new Set(
      entries.flatMap((entry) =>
        entry.kind === 'unit-word-review'
          ? [entry.contentId]
          : getDisplayedEnglishWordIds(getLearningRecordMarkedWords(entry).map((word) => word.english)),
      ),
    ),
  ];
}
export function getLearningRecordPracticeModes(entry) {
  const raw = value(entry, 'practiceModes');
  try {
    if (!Array.isArray(raw)) return Object.freeze([]);
    const length = Object.getOwnPropertyDescriptor(raw, 'length')?.value;
    if (!Number.isInteger(length) || length < 0 || length > 3) return Object.freeze([]);
    const present = new Set();
    for (let i = 0; i < length; i++) {
      const mode = Object.getOwnPropertyDescriptor(raw, String(i))?.value;
      if (typeof mode === 'string' && Object.hasOwn(WORD_PRACTICE_PROMPT_LABELS, mode)) present.add(mode);
    }
    return Object.freeze(Object.keys(WORD_PRACTICE_PROMPT_LABELS).filter((mode) => present.has(mode)));
  } catch {
    return Object.freeze([]);
  }
}
export function getLearningRecordPracticeModeDescription(entry) {
  if (value(entry, 'kind') !== 'word-practice') return '';
  const modes = getLearningRecordPracticeModes(entry);
  return modes.length
    ? '保留方式：' + modes.map((mode) => WORD_PRACTICE_PROMPT_LABELS[mode]).join('、') + '。'
    : '保留方式：无保留方式数据。';
}
export function normalizeLearningJournalFilters(input) {
  const proposedKind = value(input, 'kind');
  const result = value(input, 'outcome');
  const outcome = result === 'recalled' || result === 'supported' ? result : 'all';
  const proposedScope = value(input, 'scope');
  const kind =
    outcome !== 'all'
      ? 'unit-word-review'
      : typeof proposedKind === 'string' && Object.hasOwn(LEARNING_JOURNAL_KINDS, proposedKind)
        ? proposedKind
        : 'all';
  const proposedMode = value(input, 'wordPracticeMode');
  const proposedState = value(input, 'wordPracticeState');
  const recordState = value(input, 'recordState') === 'unfinished' ? 'unfinished' : 'all';
  return {
    query: typeof value(input, 'query') === 'string' ? value(input, 'query').slice(0, 100) : '',
    sort: value(input, 'sort') === 'oldest-first' ? 'oldest-first' : 'recent-first',
    kind,
    recordState,
    outcome,
    wordPracticeMode:
      kind === 'word-practice' &&
      typeof proposedMode === 'string' &&
      Object.hasOwn(LEARNING_WORD_PRACTICE_MODES, proposedMode)
        ? proposedMode
        : 'all',
    wordPracticeState:
      kind === 'word-practice' &&
      typeof proposedState === 'string' &&
      Object.hasOwn(LEARNING_WORD_PRACTICE_STATES, proposedState)
        ? recordState === 'unfinished' && proposedState !== 'needs-practice'
          ? 'all'
          : proposedState
        : 'all',
    scope: normalizeUnitReviewScope({
      theme: value(proposedScope, 'theme'),
      unitId: value(proposedScope, 'unitId'),
    }),
  };
}
/** A record can navigate only to small practices from its actual registered course. */
export function getLearningRecordCoursePracticeFilters(entry, currentFilters) {
  if (!['unit', 'word-practice'].includes(value(entry, 'kind'))) return null;
  const unit = byId.get(value(entry, 'contentId'));
  if (!unit) return null;
  return normalizeLearningJournalFilters({
    kind: 'word-practice',
    sort: normalizeLearningJournalFilters(currentFilters).sort,
    scope: { unitId: unit.id },
  });
}
/** Journal scopes intersect original membership; a shared word retains the recorded source. */
export function getLearningJournalFilterModel(entries, input) {
  const filters = normalizeLearningJournalFilters(input);
  const { scope } = filters;
  const selected =
    scope.unitId !== 'all'
      ? [byId.get(scope.unitId)]
      : units.filter((unit) => scope.theme === 'all' || unit.theme === scope.theme);
  const members = new Set(selected.flatMap((unit) => unit.wordIds));
  const scoped = scope.theme !== 'all' || scope.unitId !== 'all';
  const acceptsState = (entry) =>
    filters.wordPracticeState === 'all' ||
    (filters.wordPracticeState === 'needs-practice'
      ? Number.isSafeInteger(entry.markedWordCount) && entry.markedWordCount > 0
      : entry.status === filters.wordPracticeState);
  const terms = normalizeCourseSearch(filters.query).split(/\s+/u).filter(Boolean);
  const baseMatches = entries.filter((entry) => {
    if (filters.kind !== 'all' && entry.kind !== filters.kind) return false;
    if (filters.outcome !== 'all' && entry.outcome !== filters.outcome) return false;
    if (filters.recordState === 'unfinished' && entry.status !== 'unfinished') return false;
    if (scoped) {
      if (entry.kind === 'unit-word-review') {
        if (!members.has(entry.contentId)) return false;
      } else if (entry.kind === 'unit' || entry.kind === 'word-practice') {
        const unit = byId.get(entry.contentId);
        if (!unit || (scope.unitId !== 'all' ? unit.id !== scope.unitId : unit.theme !== scope.theme))
          return false;
      } else return false;
    }
    const searchable = normalizeCourseSearch(
      [
        entry.title,
        entry.detail,
        getLearningRecordPracticeModeDescription(entry),
        getLearningRecordMarkedDescription(entry),
      ].join(' '),
    );
    return terms.every((term) => searchable.includes(term));
  });
  const wordPracticeModeCounts = Object.fromEntries(
    Object.keys(LEARNING_WORD_PRACTICE_MODES).map((mode) => [mode, 0]),
  );
  const modesByEntry = new Map();
  for (const entry of baseMatches) {
    if (entry.kind !== 'word-practice') continue;
    const modes = getLearningRecordPracticeModes(entry);
    modesByEntry.set(entry, modes);
    if (!acceptsState(entry)) continue;
    wordPracticeModeCounts.all++;
    if (!modes.length) wordPracticeModeCounts.unrecorded++;
    else for (const mode of modes) wordPracticeModeCounts[mode]++;
  }
  const modeMatches =
    filters.wordPracticeMode === 'all'
      ? baseMatches
      : baseMatches.filter((entry) => {
          const modes = modesByEntry.get(entry) ?? [];
          return filters.wordPracticeMode === 'unrecorded'
            ? !modes.length
            : modes.includes(filters.wordPracticeMode);
        });
  const wordPracticeStateCounts = Object.fromEntries(
    Object.keys(LEARNING_WORD_PRACTICE_STATES).map((id) => [id, 0]),
  );
  for (const entry of modeMatches) {
    if (entry.kind !== 'word-practice') continue;
    wordPracticeStateCounts.all++;
    if (entry.status === 'unfinished' || entry.status === 'completed')
      wordPracticeStateCounts[entry.status]++;
    if (Number.isSafeInteger(entry.markedWordCount) && entry.markedWordCount > 0)
      wordPracticeStateCounts['needs-practice']++;
  }
  const matches = sortLearningRecords(modeMatches.filter(acceptsState), filters.sort);
  return {
    filters,
    matches,
    wordPracticeStateCounts,
    wordPracticeStateOptions: Object.entries(LEARNING_WORD_PRACTICE_STATES).map(([id, title]) => ({
      id,
      title,
      count: wordPracticeStateCounts[id],
    })),
    wordPracticeModeCounts,
    wordPracticeModeOptions: Object.entries(LEARNING_WORD_PRACTICE_MODES).map(([id, title]) => ({
      id,
      title,
      count: wordPracticeModeCounts[id],
    })),
    scoped,
    label: scoped ? getUnitReviewScopeLabel(scope) : '全部课程范围',
    themeOptions: Object.entries(COURSE_THEME_LABELS).map(([id, title]) => ({ id, title })),
    courseOptions: units
      .filter((unit) => scope.theme === 'all' || unit.theme === scope.theme)
      .map((unit) => ({ id: unit.id, title: unit.title })),
  };
}
