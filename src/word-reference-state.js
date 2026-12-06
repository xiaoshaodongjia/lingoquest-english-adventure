import { UNIT_WORD_LABELS } from './unit-content.js';

const knownWords = new Set(Object.keys(UNIT_WORD_LABELS));
const englishTokens = (text) =>
  typeof text === 'string'
    ? (
        text
          .normalize('NFKC')
          .toLowerCase()
          .replace(/[’‘]/gu, "'")
          .match(/\p{Script=Latin}+(?:['-]\p{Script=Latin}+)*/gu) ?? []
      ).join(' ')
    : '';
const labels = Object.entries(UNIT_WORD_LABELS).map(([id, label]) => [id, englishTokens(label)]);
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const own = (value, key) => {
  try {
    return value && typeof value === 'object'
      ? Object.getOwnPropertyDescriptor(value, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};
const dateOf = (value) => {
  const time = Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15 ? value : Date.now();
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(time)).map((part) => [part.type, part.value]),
  );
  return parts.year + '-' + parts.month + '-' + parts.day;
};

/** Match actual displayed English faces, including words embedded in an original example. */
export function getDisplayedEnglishWordIds(texts) {
  if (!Array.isArray(texts)) return [];
  const length = own(texts, 'length');
  if (!Number.isSafeInteger(length) || length < 0) return [];
  const normalized = [];
  for (let index = 0; index < Math.min(length, 100); index++) {
    const text = own(texts, String(index));
    if (typeof text === 'string') normalized.push(englishTokens(text.slice(0, 4000)));
  }
  return labels
    .filter(([, label]) => label && normalized.some((text) => (' ' + text + ' ').includes(' ' + label + ' ')))
    .map(([id]) => id);
}

/** Transient reference facts only. No learner progress, input or timestamps enter a backup. */
export function createWordReferenceTracker() {
  let profileId = null;
  let date = null;
  const words = new Set();
  function clear() {
    profileId = null;
    date = null;
    words.clear();
  }
  function scope(owner, now) {
    if (typeof owner !== 'string' || !owner) {
      clear();
      return false;
    }
    const currentDate = dateOf(now);
    if (profileId !== owner || date !== currentDate) {
      words.clear();
      profileId = owner;
      date = currentDate;
    }
    return true;
  }
  function observe(owner, ids, now = Date.now()) {
    if (!scope(owner, now) || !Array.isArray(ids)) return false;
    const length = own(ids, 'length');
    if (!Number.isSafeInteger(length) || length < 0) return false;
    for (let index = 0; index < Math.min(length, knownWords.size); index++) {
      const id = own(ids, String(index));
      if (typeof id === 'string' && knownWords.has(id)) words.add(id);
    }
    return true;
  }
  function get(owner, now = Date.now()) {
    return scope(owner, now) ? [...words] : [];
  }
  return { observe, get, clear };
}
