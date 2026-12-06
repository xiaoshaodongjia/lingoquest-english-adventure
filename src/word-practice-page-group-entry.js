import { getWordPracticeTargets } from './word-practice-state.js';

export const WORD_PRACTICE_GROUP_MODES = Object.freeze([
  Object.freeze({ id: 'recall', label: '中文回想' }),
  Object.freeze({ id: 'dictation', label: '听词拼写' }),
  Object.freeze({ id: 'listening-sentence', label: '听句试写' }),
]);

export function resolveWordPracticeGroupEntry(input, unitId, currentIds) {
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
    const fields = Object.getOwnPropertyDescriptors(input);
    const keys = ['unitId', 'wordIds', 'mode', 'isCurrent'];
    if (keys.some((key) => !fields[key] || !Object.hasOwn(fields[key], 'value'))) return null;
    const data = Object.fromEntries(keys.map((key) => [key, fields[key].value]));
    const ids = getWordPracticeTargets(unitId, data.wordIds);
    if (
      data.unitId !== unitId ||
      !ids.length ||
      ids.join(',') !== getWordPracticeTargets(unitId, currentIds).join(',') ||
      !WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === data.mode) ||
      typeof data.isCurrent !== 'function'
    )
      return null;
    return Object.freeze({ unitId, wordIds: Object.freeze(ids), mode: data.mode, isCurrent: data.isCurrent });
  } catch {
    return null;
  }
}

export function resolveWordPracticePageGroupEntry(input, unitId, currentIds) {
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
    const fields = Object.getOwnPropertyDescriptors(input);
    const keys = [
      'unitId',
      'wordIds',
      'nextWordIds',
      'page',
      'nextPage',
      'groupIndex',
      'groupCount',
      'nextGroupIndex',
      'isCurrent',
      'advance',
    ];
    if (keys.some((key) => !fields[key] || !Object.hasOwn(fields[key], 'value'))) return null;
    const data = Object.fromEntries(keys.map((key) => [key, fields[key].value]));
    const ids = getWordPracticeTargets(unitId, data.wordIds);
    const expected = getWordPracticeTargets(unitId, currentIds);
    const nextIds = getWordPracticeTargets(unitId, data.nextWordIds);
    if (
      data.unitId !== unitId ||
      !ids.length ||
      ids.join(',') !== expected.join(',') ||
      !nextIds.length ||
      nextIds.some((id) => ids.includes(id)) ||
      !Number.isSafeInteger(data.groupIndex) ||
      data.groupIndex < 1 ||
      !Number.isSafeInteger(data.groupCount) ||
      data.groupIndex > data.groupCount ||
      !Number.isSafeInteger(data.page) ||
      data.page < 1 ||
      !Number.isSafeInteger(data.nextPage) ||
      !Number.isSafeInteger(data.nextGroupIndex) ||
      (data.nextPage === data.page
        ? data.nextGroupIndex !== data.groupIndex + 1 || data.nextGroupIndex > data.groupCount
        : data.nextPage !== data.page + 1 ||
          data.groupIndex !== data.groupCount ||
          data.nextGroupIndex !== 1) ||
      typeof data.isCurrent !== 'function' ||
      typeof data.advance !== 'function'
    )
      return null;
    return Object.freeze({
      unitId,
      wordIds: Object.freeze(ids),
      nextWordIds: Object.freeze(nextIds),
      page: data.page,
      nextPage: data.nextPage,
      groupIndex: data.groupIndex,
      groupCount: data.groupCount,
      nextGroupIndex: data.nextGroupIndex,
      isCurrent: data.isCurrent,
      advance: data.advance,
    });
  } catch {
    return null;
  }
}
