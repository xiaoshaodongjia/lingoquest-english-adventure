import { escapeHtml as h } from './html.js';
import { getWordPracticeSpellingCheck, normalizeWordPracticeSpelling } from './word-practice-spelling.js';

const MAX_ALIGNMENT_CHARACTERS = 512;

/** Map comparison characters back to intact, literal graphemes in each spelling. */
function spellingTokens(text) {
  try {
    if (typeof Intl?.Segmenter !== 'function') return null;
    const segments = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)];
    const raw = [],
      characters = [];
    let offset = 0;
    for (const segment of segments) {
      if (
        segment.index !== offset ||
        typeof segment.segment !== 'string' ||
        !segment.segment ||
        text.slice(offset, offset + segment.segment.length) !== segment.segment
      )
        return null;
      const index = raw.length;
      raw.push(segment.segment);
      offset += segment.segment.length;
      const comparable = segment.segment.normalize('NFKC').replace(/[’‘]/gu, "'").toLowerCase();
      for (const character of comparable) {
        const key = /\s/u.test(character) ? ' ' : character;
        const previous = characters.at(-1);
        if (key === ' ' && previous?.key === ' ') {
          if (!previous.sources.includes(index)) previous.sources.push(index);
        } else characters.push({ key, sources: [index] });
        if (characters.length > MAX_ALIGNMENT_CHARACTERS) return null;
      }
    }
    if (
      offset !== text.length ||
      !raw.length ||
      characters.map((character) => character.key).join('') !== normalizeWordPracticeSpelling(text)
    )
      return null;
    return { raw, characters };
  } catch {
    return null;
  }
}

function markedParts(raw, marked) {
  const result = [];
  for (const [index, text] of raw.entries()) {
    const different = marked.has(index),
      last = result.at(-1);
    if (last?.different === different) last.text += text;
    else result.push({ text, different });
  }
  return Object.freeze(result.map((part) => Object.freeze(part)));
}

/** Highlight a bounded character alignment, without producing a score or saved result. */
export function getWordPracticeSpellingDifference(input, original) {
  const check = getWordPracticeSpellingCheck(input, original);
  if (check.status !== 'different') return null;
  const entered = check.entered,
    reference = original.trim();
  const left = spellingTokens(entered),
    right = spellingTokens(reference);
  if (!left || !right)
    return Object.freeze({
      entered,
      original: reference,
      aligned: false,
      enteredParts: markedParts([entered], new Set()),
      originalParts: markedParts([reference], new Set()),
    });
  const a = left.characters,
    b = right.characters,
    width = b.length + 1;
  const costs = new Uint16Array((a.length + 1) * width);
  for (let i = 0; i <= a.length; i++) costs[i * width] = i;
  for (let j = 0; j <= b.length; j++) costs[j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      costs[i * width + j] = Math.min(
        costs[(i - 1) * width + j - 1] + (a[i - 1].key === b[j - 1].key ? 0 : 1),
        costs[(i - 1) * width + j] + 1,
        costs[i * width + j - 1] + 1,
      );
  const ownMarks = new Set(),
    originalMarks = new Set();
  let i = a.length,
    j = b.length;
  const mark = (set, character) => character.sources.forEach((index) => set.add(index));
  while (i || j) {
    const cost = costs[i * width + j];
    if (i && j && a[i - 1].key === b[j - 1].key && cost === costs[(i - 1) * width + j - 1]) {
      i--;
      j--;
    } else if (i && j && cost === costs[(i - 1) * width + j - 1] + 1) {
      mark(ownMarks, a[--i]);
      mark(originalMarks, b[--j]);
    } else if (i && cost === costs[(i - 1) * width + j] + 1) mark(ownMarks, a[--i]);
    else mark(originalMarks, b[--j]);
  }
  return Object.freeze({
    entered,
    original: reference,
    aligned: true,
    enteredParts: markedParts(left.raw, ownMarks),
    originalParts: markedParts(right.raw, originalMarks),
  });
}

export function renderWordPracticeSpellingDifference(input, original, { expanded = false } = {}) {
  const difference = getWordPracticeSpellingDifference(input, original);
  if (!difference) return '';
  const render = (parts) =>
    parts
      .map((part) =>
        part.different ? `<mark data-spelling-difference>${h(part.text)}</mark>` : h(part.text),
      )
      .join('');
  return `<details class="word-practice-spelling-difference" id="word-practice-spelling-difference"${expanded ? ' open' : ''}><summary>看看拼写的不同位置（可选）</summary><div class="word-practice-spelling-comparison" role="group" aria-label="你写的与原词卡拼写对照"><p><span>你写的</span><span lang="en" data-spelling-entered>${render(difference.enteredParts)}</span></p><p><span>原词卡</span><span lang="en" data-spelling-original>${render(difference.originalParts)}</span></p></div><p>${difference.aligned ? '标记显示两种写法中不同的字符；少写的字符会出现在原词卡这一行。' : '两行保留原写法，可以逐字对照。'}可以遮住词卡再试，或继续按自己的感受做自查。</p></details>`;
}
