import { UNIT_CATALOGUE, UNIT_WORD_LABELS } from './unit-content.js';

export const WORD_EXAMPLES_URL = new URL('../content/word-examples-index.json', import.meta.url);
const units = new Map(UNIT_CATALOGUE.map((unit) => [unit.id, unit]));
const maps = new WeakMap();
const value = (input, key) => {
  try {
    return input && typeof input === 'object'
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
const invalid = () => ({ ok: false, errors: ['原例句索引的数量、词句或来源不完整。'], index: null });
/** Full canonical membership is checked before any source-specific example is searchable. */
export function validateWordExamplesIndex(input) {
  const sources = value(input, 'units');
  if (
    value(input, 'schemaVersion') !== 1 ||
    !Array.isArray(sources) ||
    value(sources, 'length') !== units.size
  )
    return invalid();
  const seen = new Set(),
    indexed = [],
    sourceMap = new Map();
  for (let i = 0; i < units.size; i++) {
    const source = value(sources, String(i)),
      id = value(source, 'id'),
      unit = units.get(id),
      words = value(source, 'words');
    if (!unit || seen.has(id) || !Array.isArray(words) || value(words, 'length') !== unit.wordIds.length)
      return invalid();
    seen.add(id);
    const ids = new Set(),
      rows = [],
      byWord = new Map();
    for (let position = 0; position < unit.wordIds.length; position++) {
      const proposed = value(words, String(position)),
        wordId = value(proposed, 'id');
      const english = value(proposed, 'english'),
        example = value(proposed, 'example'),
        translation = value(proposed, 'exampleTranslation');
      if (
        !unit.wordIds.includes(wordId) ||
        ids.has(wordId) ||
        english !== UNIT_WORD_LABELS[wordId] ||
        typeof example !== 'string' ||
        !example.trim() ||
        example.length > 4000 ||
        typeof translation !== 'string' ||
        !translation.trim() ||
        translation.length > 4000
      )
        return invalid();
      ids.add(wordId);
      const row = Object.freeze({ id: wordId, english, example, exampleTranslation: translation });
      rows.push(row);
      byWord.set(wordId, row);
    }
    indexed.push(Object.freeze({ id, words: Object.freeze(rows) }));
    sourceMap.set(id, byWord);
  }
  const index = Object.freeze({ schemaVersion: 1, units: Object.freeze(indexed) });
  maps.set(index, sourceMap);
  return { ok: true, errors: [], index };
}
export function getWordExamplesReader(index) {
  let sourceMap = index && typeof index === 'object' ? maps.get(index) : null;
  if (!sourceMap) {
    const checked = validateWordExamplesIndex(index);
    if (!checked.ok) return null;
    sourceMap = maps.get(checked.index);
  }
  return (unitId, wordId) => sourceMap.get(unitId)?.get(wordId) ?? null;
}
export async function loadWordExamples({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('原例句资料暂时没有打开。');
  const response = await fetchImpl(new URL(WORD_EXAMPLES_URL.href), { cache: 'no-cache' });
  if (!response?.ok || typeof response.json !== 'function') throw new Error('原例句资料暂时没有加载成功。');
  const checked = validateWordExamplesIndex(await response.json());
  if (!checked.ok) throw new Error('原例句资料暂时无法使用，可以先按词与词义查找。');
  return checked.index;
}
