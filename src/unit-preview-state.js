import { getUnitMetadata, UNIT_RECORD_INFO, UNIT_WORD_LABELS } from './unit-content.js';
import { sanitizeUnitProgress, getResumableUnitAttempt } from './unit-state.js';
import { normalizeCourseSearch } from './course-search.js';
import { getWordPracticeTargets, sanitizeWordPracticeProgress } from './word-practice-state.js';
import { getWordLibraryPracticeChecks } from './word-library-practice-checks.js';

export const UNIT_PREVIEW_QUERY_MODES = Object.freeze({ words: '词与词义', all: '词义与原例句' });

const own = (value, key) => {
  try {
    return value && typeof value === 'object'
      ? Object.getOwnPropertyDescriptor(value, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 4000;
const timeOf = (options) => {
  const value = own(options, 'now');
  return Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15 ? value : Date.now();
};

export function getUnitPreviewStatus(id, progress, options = {}) {
  const metadata = getUnitMetadata(id);
  if (!metadata) return null;
  const now = timeOf(options);
  const clean = sanitizeUnitProgress(progress);
  const resume = getResumableUnitAttempt(clean, id, now);
  const completed = (clean.completed[id]?.firstCompletedAt ?? Infinity) <= now;
  const answered = resume?.rounds.filter((round) => round.kind !== 'teach' && round.answered).length ?? 0;
  return Object.freeze({
    completed,
    resumable: Boolean(resume),
    actionLabel: resume ? '继续这个单元' : completed ? '再完整练一次' : '开始这个单元',
    progressText: resume
      ? '已完成 ' + answered + ' / ' + metadata.activityCount + ' 项活动，可以从上次进度继续。'
      : completed
        ? '这份档案已有完整完成记录，也可以再练一次。'
        : '这份档案还没有这个单元的完整完成记录。',
  });
}

/** Use real authored fields, preserving order and context; never create an attempt while previewing. */
export function getUnitPreviewModel(content, progress, options = {}) {
  const metadata = getUnitMetadata(own(content, 'id'));
  if (
    !metadata ||
    own(content, 'type') !== metadata.type ||
    own(content, 'title') !== metadata.title ||
    !nonempty(own(content, 'description'))
  )
    return null;
  const sourceWords = own(content, 'words');
  const sourceSteps = own(content, 'steps');
  if (
    !Array.isArray(sourceWords) ||
    !Array.isArray(sourceSteps) ||
    own(sourceWords, 'length') !== metadata.wordIds.length ||
    own(sourceSteps, 'length') !== metadata.stepIds.length
  )
    return null;
  const words = [];
  for (const [index, id] of metadata.wordIds.entries()) {
    const source = own(sourceWords, String(index));
    const word = {
      id: own(source, 'id'),
      english: own(source, 'english'),
      translation: own(source, 'translation'),
      example: own(source, 'example'),
      exampleTranslation: own(source, 'exampleTranslation'),
    };
    if (
      word.id !== id ||
      word.english !== UNIT_WORD_LABELS[id] ||
      !['translation', 'example', 'exampleTranslation'].every((key) => nonempty(word[key]))
    )
      return null;
    words.push(Object.freeze(word));
  }
  const steps = [];
  for (const [index, id] of metadata.stepIds.entries()) {
    const source = own(sourceSteps, String(index));
    const kind = own(source, 'kind');
    const title = own(source, 'title');
    if (own(source, 'id') !== id || kind !== UNIT_RECORD_INFO[id]?.kind || !nonempty(title)) return null;
    steps.push({ kind, title });
  }
  const materialCount = steps.filter((step) => step.kind === 'teach').length;
  if (steps.length - materialCount !== metadata.activityCount) return null;
  return Object.freeze({
    id: metadata.id,
    type: metadata.type,
    title: metadata.title,
    description: own(content, 'description'),
    icon: metadata.icon,
    wordCount: words.length,
    materialCount,
    activityCount: metadata.activityCount,
    words: Object.freeze(words),
    activities: Object.freeze(
      steps
        .filter((step) => !['teach', 'review'].includes(step.kind))
        .slice(0, 3)
        .map((step) => step.title),
    ),
    status: getUnitPreviewStatus(metadata.id, progress, options),
  });
}

export function getUnitPreviewPage(model, requested = 1, options = {}) {
  const metadata = getUnitMetadata(own(model, 'id'));
  const sourceWords = own(model, 'words');
  let sourceReady = Boolean(
    metadata && Array.isArray(sourceWords) && own(sourceWords, 'length') === metadata.wordIds.length,
  );
  const original = [];
  if (sourceReady)
    for (const [index, id] of metadata.wordIds.entries()) {
      const source = own(sourceWords, String(index));
      const word = {
        id: own(source, 'id'),
        english: own(source, 'english'),
        translation: own(source, 'translation'),
        example: own(source, 'example'),
        exampleTranslation: own(source, 'exampleTranslation'),
      };
      if (
        word.id !== id ||
        word.english !== UNIT_WORD_LABELS[id] ||
        !['translation', 'example', 'exampleTranslation'].every((key) => nonempty(word[key]))
      ) {
        sourceReady = false;
        break;
      }
      original.push(Object.freeze(word));
    }
  if (!sourceReady) original.length = 0;
  const viewInput = own(options, 'viewWordIds');
  const viewApplied = viewInput !== undefined;
  const viewIds = [];
  let viewValid = !viewApplied;
  try {
    if (viewApplied) viewValid = Array.isArray(viewInput);
  } catch {
    viewValid = false;
  }
  if (viewApplied && viewValid) {
    const length = own(viewInput, 'length');
    viewValid = Number.isSafeInteger(length) && length >= 0 && length <= original.length;
    if (viewValid)
      for (let index = 0; index < length; index++) {
        const id = own(viewInput, String(index));
        if (!metadata?.wordIds.includes(id) || viewIds.includes(id)) {
          viewValid = false;
          break;
        }
        viewIds.push(id);
      }
  }
  const viewed = !viewApplied
    ? original
    : viewValid
      ? original.filter((word) => viewIds.includes(word.id))
      : [];
  const proposedQuery = own(options, 'query');
  const query = typeof proposedQuery === 'string' ? proposedQuery.slice(0, 100) : '';
  const queryMode = own(options, 'queryMode') === 'all' ? 'all' : 'words';
  const terms = normalizeCourseSearch(query).split(/\s+/u).filter(Boolean);
  const matches = (texts) => terms.every((term) => normalizeCourseSearch(texts.join(' ')).includes(term));
  const exampleMatchIds =
    terms.length && queryMode === 'all'
      ? viewed.filter((word) => matches([word.example, word.exampleTranslation])).map((word) => word.id)
      : [];
  const words = viewed.filter(
    (word) => matches([word.english, word.translation]) || exampleMatchIds.includes(word.id),
  );
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(words.length / pageSize));
  const page = Number.isSafeInteger(requested) && requested >= 1 ? Math.min(requested, pageCount) : 1;
  return {
    page,
    pageSize,
    pageCount,
    query,
    queryMode,
    viewApplied,
    viewValid,
    viewCount: viewed.length,
    sourceReady,
    totalCount: original.length,
    matchedCount: words.length,
    exampleMatchIds,
    start: words.length ? (page - 1) * pageSize + 1 : 0,
    end: Math.min(page * pageSize, words.length),
    words: words.slice((page - 1) * pageSize, page * pageSize),
  };
}

/** Page choices describe only the current original-card query and fixed viewing scope. */
export function getUnitPreviewPageChoices(model, requested = 1, options = {}) {
  try {
    if (!options || typeof options !== 'object') return null;
    for (const key of ['query', 'queryMode', 'viewWordIds']) {
      const descriptor = Object.getOwnPropertyDescriptor(options, key);
      if (descriptor && !Object.hasOwn(descriptor, 'value')) return null;
    }
    const page =
      typeof requested === 'string' && /^[1-9]\d*$/u.test(requested) ? Number(requested) : requested;
    if (!Number.isSafeInteger(page) || page < 1) return null;
    const result = getUnitPreviewPage(model, page, options);
    if (!result.sourceReady || !result.viewValid || result.page !== page) return null;
    const choices = [];
    if (result.matchedCount)
      for (let index = 1; index <= result.pageCount; index++) {
        const current = getUnitPreviewPage(model, index, options);
        if (!current.sourceReady || !current.viewValid || current.matchedCount !== result.matchedCount)
          return null;
        choices.push(
          Object.freeze({
            page: index,
            start: current.start,
            end: current.end,
            wordIds: Object.freeze(current.words.map((word) => word.id)),
            words: Object.freeze(current.words),
          }),
        );
      }
    return Object.freeze({
      unitId: own(model, 'id'),
      page,
      pageCount: result.pageCount,
      pageSize: result.pageSize,
      query: result.query,
      queryMode: result.queryMode,
      viewApplied: result.viewApplied,
      viewCount: result.viewCount,
      totalCount: result.totalCount,
      matchedCount: result.matchedCount,
      start: result.start,
      end: result.end,
      choices: Object.freeze(choices),
    });
  } catch {
    return null;
  }
}

/** This session's hidden meanings describe original cards across the whole course. */
export function getUnitPreviewHiddenWords(model, options = {}) {
  try {
    if (!options || typeof options !== 'object') return null;
    const descriptor = Object.getOwnPropertyDescriptor(options, 'hiddenMeaningWordIds');
    if (descriptor && !Object.hasOwn(descriptor, 'value')) return null;
    const ids = descriptor ? descriptor.value : [];
    if (!Array.isArray(ids)) return null;
    const result = getUnitPreviewPageChoices(model, 1, { viewWordIds: ids });
    if (!result) return null;
    const words = Object.freeze(result.choices.flatMap((choice) => choice.words));
    const wordIds = Object.freeze(words.map((word) => word.id));
    const groupDescriptor = Object.getOwnPropertyDescriptor(options, 'group');
    if (groupDescriptor && !Object.hasOwn(groupDescriptor, 'value')) return null;
    const requested = groupDescriptor?.value === undefined ? 1 : groupDescriptor.value;
    const groupIndex =
      typeof requested === 'string' && /^[1-9]\d*$/u.test(requested) ? Number(requested) : requested;
    const groupCount = Math.ceil(words.length / 3);
    if (!Number.isSafeInteger(groupIndex) || groupIndex < 1 || groupIndex > Math.max(1, groupCount))
      return null;
    const groups = Object.freeze(
      Array.from({ length: groupCount }, (_, i) =>
        Object.freeze({
          groupIndex: i + 1,
          wordIds: Object.freeze(wordIds.slice(i * 3, i * 3 + 3)),
          words: Object.freeze(words.slice(i * 3, i * 3 + 3)),
        }),
      ),
    );
    const group = groups[groupIndex - 1];
    return Object.freeze({
      unitId: result.unitId,
      totalCount: words.length,
      words,
      wordIds,
      groups,
      groupCount,
      groupIndex: group?.groupIndex ?? 0,
      groupWordIds: group?.wordIds ?? Object.freeze([]),
      groupWords: group?.words ?? Object.freeze([]),
      revision: JSON.stringify(wordIds),
    });
  } catch {
    return null;
  }
}

/** Short practice groups cover only this page's current query and fixed original-card scope. */
export function getUnitPreviewPagePracticeGroups(model, requested = 1, options = {}) {
  try {
    if (!options || typeof options !== 'object') return null;
    for (const key of ['query', 'queryMode', 'viewWordIds', 'pagePracticeGroup']) {
      const descriptor = Object.getOwnPropertyDescriptor(options, key);
      if (descriptor && !Object.hasOwn(descriptor, 'value')) return null;
    }
    const page =
      typeof requested === 'string' && /^[1-9]\d*$/u.test(requested) ? Number(requested) : requested;
    if (!Number.isSafeInteger(page) || page < 1) return null;
    const result = getUnitPreviewPage(model, page, options);
    if (!result.sourceReady || !result.viewValid || result.page !== page) return null;
    const supplied = own(options, 'pagePracticeGroup');
    const value = supplied === undefined ? 1 : supplied;
    const index = typeof value === 'string' && /^[1-9]\d*$/u.test(value) ? Number(value) : value;
    const groupCount = Math.ceil(result.words.length / 3);
    if (!Number.isSafeInteger(index) || index < 1 || index > Math.max(1, groupCount)) return null;
    const groups = Object.freeze(
      Array.from({ length: groupCount }, (_, offset) => {
        const words = Object.freeze(result.words.slice(offset * 3, offset * 3 + 3));
        return Object.freeze({
          groupIndex: offset + 1,
          start: offset * 3 + 1,
          end: offset * 3 + words.length,
          words,
          wordIds: Object.freeze(words.map((word) => word.id)),
        });
      }),
    );
    const group = groups[index - 1];
    return Object.freeze({
      unitId: own(model, 'id'),
      page,
      query: result.query,
      queryMode: result.queryMode,
      wordCount: result.words.length,
      groups,
      groupCount,
      groupIndex: group?.groupIndex ?? 0,
      wordIds: group?.wordIds ?? Object.freeze([]),
      words: group?.words ?? Object.freeze([]),
    });
  } catch {
    return null;
  }
}

/** Selection stays within this original course; an invalid selection never guesses another scope. */
export function getUnitPreviewPracticeTargets(model, page = 1, options = {}) {
  const result = getUnitPreviewPage(model, page, options);
  const input = own(options, 'selectedWordIds');
  let empty = input === undefined;
  if (!empty) {
    try {
      empty = Array.isArray(input) && own(input, 'length') === 0;
    } catch {
      /* Invalid selections stay empty. */
    }
  }
  const selected = empty ? [] : getWordPracticeTargets(own(model, 'id'), input);
  const groups = empty ? getUnitPreviewPagePracticeGroups(model, result.page, options) : null;
  const valid = result.sourceReady && (empty ? Boolean(groups) : selected.length > 0);
  const wordIds = valid ? (selected.length ? selected : groups.wordIds) : [];
  const words =
    valid && selected.length
      ? Array.from({ length: own(own(model, 'words'), 'length') }, (_, index) =>
          own(own(model, 'words'), String(index)),
        )
          .filter((word) => selected.includes(own(word, 'id')))
          .map((word) => Object.freeze({ id: own(word, 'id'), english: own(word, 'english') }))
      : [];
  return Object.freeze({
    sourceReady: result.sourceReady,
    valid,
    selected: selected.length > 0,
    wordIds: Object.freeze(wordIds),
    words: Object.freeze(words),
  });
}

function courseChecks(model, progress, options) {
  const source = getUnitPreviewPracticeTargets(model);
  const metadata = getUnitMetadata(own(model, 'id'));
  if (!metadata || !source.sourceReady) return null;
  const clean = sanitizeWordPracticeProgress(progress);
  const checks = getWordLibraryPracticeChecks(
    {
      version: 1,
      attempts: clean.attempts.filter((attempt) => attempt.unitId === metadata.id),
    },
    options,
  );
  return { metadata, checks };
}

/** Retained manual checks belong to this original course, including shared words. */
export function getUnitPreviewWordChecks(model, progress, options = {}) {
  const source = courseChecks(model, progress, options);
  if (!source) return null;
  const { metadata, checks } = source;
  return Object.freeze({
    unitId: metadata.id,
    words: Object.freeze(
      metadata.wordIds.map((wordId) => {
        const check = checks.get(wordId) ?? null;
        return Object.freeze({
          wordId,
          check,
          label: !check
            ? ''
            : check.outcome === 'needs-practice'
              ? '本课最近自查：还想再练'
              : '本课最近自查：已自行对照',
        });
      }),
    ),
    revision: JSON.stringify([...checks.values()]),
  });
}

/** This course's latest retained manual comparisons preserve the complete original cards. */
export function getUnitPreviewSelfCheckedWords(model, progress, options = {}) {
  let checks;
  try {
    checks = getUnitPreviewWordChecks(model, progress, options);
  } catch {
    return null;
  }
  if (!checks) return null;
  const source = own(model, 'words');
  const words = checks.words
    .map((entry, index) => ({ entry, word: own(source, String(index)) }))
    .filter(({ entry }) => entry.check?.outcome === 'self-checked')
    .map(({ word }) =>
      Object.freeze(
        Object.fromEntries(
          ['id', 'english', 'translation', 'example', 'exampleTranslation'].map((key) => [
            key,
            own(word, key),
          ]),
        ),
      ),
    );
  let requested = 1;
  try {
    const descriptor =
      options && typeof options === 'object' ? Object.getOwnPropertyDescriptor(options, 'group') : undefined;
    if (descriptor && !Object.hasOwn(descriptor, 'value')) return null;
    if (descriptor?.value !== undefined) requested = descriptor.value;
  } catch {
    return null;
  }
  const wordIds = words.map((word) => word.id);
  const groupCount = Math.ceil(words.length / 3);
  const groupIndex =
    typeof requested === 'string' && /^[1-9]\d*$/u.test(requested) ? Number(requested) : requested;
  if (!Number.isSafeInteger(groupIndex) || groupIndex < 1 || groupIndex > Math.max(1, groupCount))
    return null;
  const groups = Object.freeze(
    Array.from({ length: groupCount }, (_, index) =>
      Object.freeze({
        groupIndex: index + 1,
        wordIds: Object.freeze(wordIds.slice(index * 3, index * 3 + 3)),
        words: Object.freeze(words.slice(index * 3, index * 3 + 3)),
      }),
    ),
  );
  const group = groups[groupIndex - 1];
  return Object.freeze({
    unitId: checks.unitId,
    totalCount: words.length,
    wordIds: Object.freeze(wordIds),
    words: Object.freeze(words),
    groups,
    groupCount,
    groupIndex: group?.groupIndex ?? 0,
    groupWordIds: group?.wordIds ?? Object.freeze([]),
    groupWords: group?.words ?? Object.freeze([]),
    revision: checks.revision,
  });
}

/** Missing retained checks describe this course's archive, never the learner's knowledge. */
export function getUnitPreviewUnrecordedWords(model, progress, options = {}) {
  let checks;
  try {
    checks = getUnitPreviewWordChecks(model, progress, options);
  } catch {
    return null;
  }
  if (!checks) return null;
  const missing = checks.words.filter((entry) => !entry.check).map((entry) => entry.wordId);
  const source = own(model, 'words');
  const words = checks.words
    .map((entry, index) => ({ entry, word: own(source, String(index)) }))
    .filter(({ entry }) => missing.includes(entry.wordId))
    .map(({ word }) =>
      Object.freeze(
        Object.fromEntries(
          ['id', 'english', 'translation', 'example', 'exampleTranslation'].map((key) => [
            key,
            own(word, key),
          ]),
        ),
      ),
    );
  let requested = 1;
  try {
    const descriptor =
      options && typeof options === 'object' ? Object.getOwnPropertyDescriptor(options, 'group') : undefined;
    if (descriptor && !Object.hasOwn(descriptor, 'value')) return null;
    if (descriptor?.value !== undefined) requested = descriptor.value;
  } catch {
    return null;
  }
  const groupCount = Math.ceil(missing.length / 3);
  const groupIndex =
    typeof requested === 'string' && /^[1-9]\d*$/u.test(requested) ? Number(requested) : requested;
  if (!Number.isSafeInteger(groupIndex) || groupIndex < 1 || groupIndex > Math.max(1, groupCount))
    return null;
  const groups = Object.freeze(
    Array.from({ length: groupCount }, (_, index) =>
      Object.freeze({
        groupIndex: index + 1,
        wordIds: Object.freeze(missing.slice(index * 3, index * 3 + 3)),
        words: Object.freeze(words.slice(index * 3, index * 3 + 3)),
      }),
    ),
  );
  const group = groups[groupIndex - 1];
  return Object.freeze({
    unitId: checks.unitId,
    totalCount: missing.length,
    wordIds: Object.freeze(missing),
    words: Object.freeze(words),
    groups,
    groupCount,
    groupIndex: group?.groupIndex ?? 0,
    groupWordIds: group?.wordIds ?? Object.freeze([]),
    groupWords: group?.words ?? Object.freeze([]),
    revision: checks.revision,
  });
}

/** Only this course's most recent retained self-checks select its original cards. */
export function getUnitPreviewMarkedWords(model, progress, options = {}) {
  const source = courseChecks(model, progress, options);
  if (!source) return null;
  const { metadata, checks } = source;
  const marked = metadata.wordIds.filter((id) => checks.get(id)?.outcome === 'needs-practice');
  const groupCount = Math.ceil(marked.length / 3);
  const requested = options.group === undefined ? 1 : options.group;
  const groupIndex =
    typeof requested === 'string' && /^[1-9]\d*$/u.test(requested) ? Number(requested) : requested;
  if (!Number.isSafeInteger(groupIndex) || groupIndex < 1 || groupIndex > Math.max(1, groupCount))
    return null;
  const groups = Object.freeze(
    Array.from({ length: groupCount }, (_, index) => {
      const targets = getUnitPreviewPracticeTargets(model, 1, {
        selectedWordIds: marked.slice(index * 3, index * 3 + 3),
      });
      return Object.freeze({ groupIndex: index + 1, wordIds: targets.wordIds, words: targets.words });
    }),
  );
  const selected = groups[groupIndex - 1];
  return Object.freeze({
    totalCount: marked.length,
    groupCount,
    groupIndex: selected ? groupIndex : 0,
    groups,
    wordIds: selected?.wordIds ?? Object.freeze([]),
    words: selected?.words ?? Object.freeze([]),
    revision: JSON.stringify([...checks.values()]),
  });
}
