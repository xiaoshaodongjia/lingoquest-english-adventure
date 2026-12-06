import { UNIT_CATALOGUE, UNIT_WORD_LABELS, WORD_INDEX_URL } from './unit-content.js';
import {
  MAX_UNIT_REVIEW_WORDS,
  sanitizeUnitReviewProgress,
  getDueUnitWordReviews,
  getUnitReviewSummary,
  getUnitWordReviewHistory,
} from './unit-review-state.js';
import { normalizeCourseSearch } from './course-search.js';
import { getUnitReviewProgressForScope, getUnitReviewScopeModel } from './unit-review-scope.js';
import { getWordExamplesReader } from './word-examples-state.js';
import { getDisplayedEnglishWordIds } from './word-reference-state.js';
import { getWordLibraryPracticeChecks } from './word-library-practice-checks.js';

const maxTime = 8.64e15 - 14 * 86400000;
const clock = (value) => (Number.isSafeInteger(value) && value >= 0 && value <= maxTime ? value : Date.now());
const sourceUnits = new Map(UNIT_CATALOGUE.map((unit) => [unit.id, unit]));
const sourcesByWord = new Map();
for (const unit of UNIT_CATALOGUE)
  for (const id of unit.wordIds) {
    if (!sourcesByWord.has(id)) sourcesByWord.set(id, new Set());
    sourcesByWord.get(id).add(unit.id);
  }
const indexMaps = new WeakMap();
const invalidIndex = (message) => ({ ok: false, errors: [message], index: null });
const valueOf = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
const englishOrder = (left, right) =>
  left.english.localeCompare(right.english, 'en') || left.id.localeCompare(right.id);
export const WORD_LIBRARY_SORTS = Object.freeze({
  english: '英文顺序',
  due: '下次安排在前',
  recent: '最近接触在前',
  reviewed: '回想最近自查在前',
  'practice-checked': '小练习最近自查在前',
});
export const WORD_LIBRARY_REVIEW_STATES = Object.freeze({
  all: '全部最近自查',
  unreviewed: '尚无自查记录',
  supported: '最近借助词卡',
  recalled: '最近独立自查',
});
export const WORD_LIBRARY_PRACTICE_STATES = Object.freeze({
  all: '全部小练习自查',
  'needs-practice': '还想再练',
  'self-checked': '已对照、自查',
  unretained: '没有保留自查',
});
export const WORD_LIBRARY_QUERY_MODES = Object.freeze({
  words: '词与词义',
  examples: '原例句',
  all: '词义与原例句',
});

/** The lazy index must cover every authored word and all of its actual course sources. */
export function validateWordIndex(input) {
  if (
    !input ||
    input.schemaVersion !== 1 ||
    !Array.isArray(input.words) ||
    input.words.length !== sourcesByWord.size
  )
    return invalidIndex('词句索引数量或格式不完整。');
  const seen = new Set();
  const words = [];
  for (const word of input.words) {
    const sources = sourcesByWord.get(word?.id);
    if (
      !sources ||
      seen.has(word.id) ||
      word.english !== UNIT_WORD_LABELS[word.id] ||
      typeof word.translation !== 'string' ||
      !word.translation.trim() ||
      word.translation.length > 300 ||
      !Array.isArray(word.unitIds) ||
      word.unitIds.length !== sources.size ||
      new Set(word.unitIds).size !== sources.size ||
      word.unitIds.some((id) => !sources.has(id))
    )
      return invalidIndex('词句索引存在未知、重复或不一致的来源。');
    seen.add(word.id);
    words.push(
      Object.freeze({
        id: word.id,
        english: word.english,
        translation: word.translation,
        unitIds: Object.freeze([...word.unitIds]),
      }),
    );
  }
  const index = Object.freeze({ schemaVersion: 1, words: Object.freeze(words) });
  indexMaps.set(index, new Map(words.map((word) => [word.id, word])));
  return { ok: true, errors: [], index };
}

export async function loadWordIndex({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('词句资料暂时没有打开，请重试。');
  const response = await fetchImpl(new URL(WORD_INDEX_URL.href), { cache: 'no-cache' });
  if (!response?.ok || typeof response.json !== 'function')
    throw new Error('词句资料暂时没有加载成功，请重试。');
  const checked = validateWordIndex(await response.json());
  if (!checked.ok) throw new Error('词句资料暂时无法使用，请重新加载。');
  return checked.index;
}

function wordMap(index) {
  if (!index || typeof index !== 'object') return null;
  if (indexMaps.has(index)) return indexMaps.get(index);
  // A foreign mutable object is checked again; only our frozen textbook index is cached.
  const checked = validateWordIndex(index);
  return checked.ok ? indexMaps.get(checked.index) : null;
}

/** Reading the library never enrolls words, rates recall or modifies the supplied schedule. */
export function getWordLibrarySnapshot(progress, index, options = {}) {
  const now = clock(valueOf(options, 'now'));
  const globalProgress = sanitizeUnitReviewProgress(progress);
  const globalSummary = getUnitReviewSummary(globalProgress, now);
  const input = valueOf(options, 'scope');
  const scopeModel = getUnitReviewScopeModel(globalProgress, {
    now,
    scope: { theme: valueOf(input, 'theme'), unitId: valueOf(input, 'unitId') },
  });
  const clean = getUnitReviewProgressForScope(globalProgress, scopeModel.scope);
  const summary = scopeModel.summary;
  const words = wordMap(index);
  const due = new Set(
    getDueUnitWordReviews(clean, now, { limit: MAX_UNIT_REVIEW_WORDS }).map((entry) => entry.wordId),
  );
  const allItems = [];
  const practiceChecks = getWordLibraryPracticeChecks(valueOf(options, 'wordPractice'), { now });
  const recentReviews = new Map();
  for (const record of getUnitWordReviewHistory(clean, now))
    if (!recentReviews.has(record.wordId)) recentReviews.set(record.wordId, record);
  if (words)
    for (const [id, entry] of Object.entries(clean.items)) {
      const word = words.get(id);
      const source = sourceUnits.get(entry.sourceUnitId);
      if (!word || !source || entry.introducedAt > now || !word.unitIds.includes(source.id)) continue;
      const lastReviewedAt = recentReviews.get(id)?.at ?? null;
      const lastOutcome = recentReviews.get(id)?.outcome ?? null;
      const practiceCheck = practiceChecks.get(id) ?? null;
      allItems.push({
        id,
        english: word.english,
        translation: word.translation,
        sourceUnitId: source.id,
        sourceTitle: source.title,
        introducedAt: entry.introducedAt,
        dueAt: entry.dueAt,
        lastReviewedAt,
        lastOutcome,
        reviewState: lastOutcome ?? 'unreviewed',
        practiceState: practiceCheck?.outcome ?? 'unretained',
        practiceCheck,
        due: due.has(id),
      });
    }
  const requestedSort = valueOf(options, 'sort');
  const sort =
    typeof requestedSort === 'string' && Object.hasOwn(WORD_LIBRARY_SORTS, requestedSort)
      ? requestedSort
      : 'english';
  allItems.sort(
    (left, right) =>
      (sort === 'due'
        ? left.dueAt - right.dueAt
        : sort === 'recent'
          ? right.introducedAt - left.introducedAt
          : sort === 'reviewed'
            ? (right.lastReviewedAt ?? -1) - (left.lastReviewedAt ?? -1)
            : sort === 'practice-checked'
              ? (right.practiceCheck?.at ?? -1) - (left.practiceCheck?.at ?? -1)
              : 0) || englishOrder(left, right),
  );
  const requestedQuery = valueOf(options, 'query');
  const query = typeof requestedQuery === 'string' ? requestedQuery.slice(0, 100) : '';
  const terms = normalizeCourseSearch(query).split(/\s+/u).filter(Boolean);
  const requestedMode = valueOf(options, 'queryMode');
  const queryMode = requestedMode === 'examples' || requestedMode === 'all' ? requestedMode : 'words';
  const examples = queryMode === 'words' ? null : getWordExamplesReader(valueOf(options, 'examplesIndex'));
  if (examples)
    for (const item of allItems) {
      const original = examples(item.sourceUnitId, item.id);
      if (original) {
        item.example = original.example;
        item.exampleTranslation = original.exampleTranslation;
      }
    }
  const filter = valueOf(options, 'filter') === 'due' ? 'due' : 'all';
  const available = allItems.filter((item) => filter === 'all' || item.due);
  const requestedState = valueOf(options, 'reviewState');
  const reviewState =
    typeof requestedState === 'string' && Object.hasOwn(WORD_LIBRARY_REVIEW_STATES, requestedState)
      ? requestedState
      : 'all';
  const reviewStateCounts = { all: available.length, unreviewed: 0, supported: 0, recalled: 0 };
  const requestedPractice = valueOf(options, 'practiceState');
  const practiceState =
    typeof requestedPractice === 'string' && Object.hasOwn(WORD_LIBRARY_PRACTICE_STATES, requestedPractice)
      ? requestedPractice
      : 'all';
  const practiceStateCounts = { all: 0, 'needs-practice': 0, 'self-checked': 0, unretained: 0 };
  reviewStateCounts.all = 0;
  const candidates = available.filter((item) => {
    const reviewMatches = reviewState === 'all' || item.reviewState === reviewState;
    const practiceMatches = practiceState === 'all' || item.practiceState === practiceState;
    if (practiceMatches) {
      reviewStateCounts.all++;
      reviewStateCounts[item.reviewState]++;
    }
    if (reviewMatches) {
      practiceStateCounts.all++;
      practiceStateCounts[item.practiceState]++;
    }
    return reviewMatches && practiceMatches;
  });
  const wordMatches = candidates.filter((item) =>
    terms.every((term) => normalizeCourseSearch([item.english, item.translation].join(' ')).includes(term)),
  );
  const baseMatches = wordMatches.length
    ? wordMatches
    : candidates.filter((item) =>
        terms.every((term) =>
          normalizeCourseSearch([item.english, item.translation, item.sourceTitle].join(' ')).includes(term),
        ),
      );
  const baseIds = new Set(baseMatches.map((item) => item.id));
  const exampleIds = new Set(
    examples
      ? candidates
          .filter((item) =>
            terms.every((term) =>
              normalizeCourseSearch([item.example, item.exampleTranslation].join(' ')).includes(term),
            ),
          )
          .map((item) => item.id)
      : [],
  );
  const matches = candidates.filter((item) =>
    queryMode === 'examples'
      ? exampleIds.has(item.id)
      : queryMode === 'all'
        ? baseIds.has(item.id) || exampleIds.has(item.id)
        : baseIds.has(item.id),
  );
  if (examples)
    for (const item of allItems)
      item.exampleMatched = exampleIds.has(item.id) && (queryMode === 'examples' || terms.length > 0);
  const pageCount = Math.max(1, Math.ceil(matches.length / 20));
  const requestedPage = valueOf(options, 'page');
  const page = Number.isInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pageCount) : 1;
  const items = matches.slice((page - 1) * 20, page * 20);
  const exposedWordIds = [
    ...new Set([
      ...items.map((item) => item.id),
      ...getDisplayedEnglishWordIds(
        items.flatMap((item) => [
          item.english,
          item.translation,
          item.sourceTitle,
          item.practiceCheck?.sourceTitle,
          ...(item.exampleMatched ? [item.example, item.exampleTranslation] : []),
        ]),
      ),
    ]),
  ];
  return {
    now,
    query,
    filter,
    reviewState,
    reviewStateCounts,
    practiceState,
    practiceStateCounts,
    queryMode,
    examplesReady: Boolean(examples),
    sort,
    scope: scopeModel.scope,
    label:
      scopeModel.scope.theme === 'all' && scopeModel.scope.unitId === 'all' ? '全部已教词' : scopeModel.label,
    themeOptions: scopeModel.themeOptions,
    courseOptions: scopeModel.courseOptions,
    page,
    pageCount,
    introducedCount: summary.enrolledCount,
    globalIntroducedCount: globalSummary.enrolledCount,
    dueCount: summary.dueCount,
    matchedCount: matches.length,
    totalCount: allItems.length,
    indexReady: Boolean(words),
    items,
    exposedWordIds,
    allItems,
  };
}

export function getLearnedWord(progress, index, id, options = {}) {
  return (
    getWordLibrarySnapshot(progress, index, { now: options?.now }).allItems.find((item) => item.id === id) ??
    null
  );
}
