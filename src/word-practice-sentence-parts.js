import { escapeHtml as h } from './html.js';

const fullPart = (text) => Object.freeze({ index: 0, start: 0, end: text.length, text });

/** Derive exact spans from the current author's text; uncertain boundaries keep the full example. */
export function getWordPracticeSentenceParts(example) {
  if (typeof example !== 'string' || !example.trim()) return Object.freeze([]);
  const fallback = Object.freeze([fullPart(example)]);
  try {
    const segments = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(example)];
    let cursor = 0;
    const parts = [];
    for (const item of segments) {
      if (
        !item ||
        typeof item.segment !== 'string' ||
        !item.segment.length ||
        item.index !== cursor ||
        example.slice(cursor, cursor + item.segment.length) !== item.segment
      )
        return fallback;
      cursor += item.segment.length;
      const text = item.segment.trim();
      if (!text) continue;
      const start = item.index + item.segment.length - item.segment.trimStart().length;
      const end = start + text.length;
      if (example.slice(start, end) !== text) return fallback;
      parts.push(Object.freeze({ index: parts.length, start, end, text }));
    }
    return cursor === example.length && parts.length > 1 ? Object.freeze(parts) : fallback;
  } catch {
    return fallback;
  }
}

/** An invalid selection is rejected; full-example fallback never invents a smaller sentence. */
export function getWordPracticeSentenceSelection(example, choice = 'all') {
  if (typeof example !== 'string' || !example.trim()) return null;
  if (choice === 'all') return Object.freeze({ choice, text: example, label: '原例句' });
  if (typeof choice !== 'string' || !/^(?:0|[1-9][0-9]*)$/u.test(choice)) return null;
  const index = Number(choice),
    parts = getWordPracticeSentenceParts(example);
  if (!Number.isSafeInteger(index) || parts.length < 2 || index >= parts.length) return null;
  return Object.freeze({ choice, text: parts[index].text, label: `原例句第 ${index + 1} 句` });
}

/** Reuse a public selection only for the same original word in an explicit repeat range. */
export function getWordPracticeReplaySentenceChoice(record, unitId, word) {
  if (
    typeof unitId !== 'string' ||
    !unitId ||
    !record ||
    !['replay', 'marked'].includes(record.mode) ||
    record.unitId !== unitId ||
    record.attempt?.unitId !== unitId ||
    typeof word?.id !== 'string' ||
    !Array.isArray(record.wordIds) ||
    !record.wordIds.includes(word.id) ||
    !Array.isArray(record.attempt.wordIds) ||
    !record.attempt.wordIds.includes(word.id) ||
    !Array.isArray(record.attempt.rounds)
  )
    return 'all';
  const round = record.attempt.rounds.find((item) => item.wordId === word.id);
  if (
    round?.promptMode !== 'listening-sentence' ||
    !Number.isSafeInteger(round.promptSentenceIndex) ||
    round.promptSentenceIndex < 0
  )
    return 'all';
  return getWordPracticeSentenceSelection(word.example, String(round.promptSentenceIndex))?.choice ?? 'all';
}

/** A direct practice entry carries the exact original card and span, only for this page session. */
export function getWordPracticeSentenceEntry(unitId, word, choice) {
  if (typeof unitId !== 'string' || !unitId || typeof word?.id !== 'string' || !word.id) return null;
  const selected = getWordPracticeSentenceSelection(word.example, choice);
  if (!selected || selected.choice === 'all') return null;
  const part = getWordPracticeSentenceParts(word.example)[Number(selected.choice)];
  if (!part || part.text !== selected.text) return null;
  return Object.freeze({
    unitId,
    wordId: word.id,
    english: word.english,
    translation: word.translation,
    example: word.example,
    exampleTranslation: word.exampleTranslation,
    choice: selected.choice,
    start: part.start,
    end: part.end,
    text: part.text,
  });
}

/** Reloading must recover the same author, full card and exact span, including repeated sentences. */
export function resolveWordPracticeSentenceEntry(entry, unitId, word) {
  if (!entry || entry.unitId !== unitId || entry.wordId !== word?.id) return null;
  const current = getWordPracticeSentenceEntry(unitId, word, entry.choice);
  return current && Object.keys(current).every((key) => current[key] === entry[key]) ? current : null;
}

/** Manual adjacent listening starts at the first exact span and keeps both end boundaries. */
export function getWordPracticeSentenceStep(example, choice, direction) {
  if (typeof choice !== 'string' || !['previous', 'next'].includes(direction)) return null;
  const parts = getWordPracticeSentenceParts(example),
    selected = getWordPracticeSentenceSelection(example, choice);
  if (parts.length < 2 || !selected) return null;
  const index = selected.choice === 'all' ? -1 : Number(selected.choice);
  return getWordPracticeSentenceSelection(example, String(index + (direction === 'next' ? 1 : -1)));
}

/** The selected source sentence stays distinct from both the full card and the learner's draft. */
export function renderWordPracticeSelectedSentence(example, choice, { attributes = '', icon = '' } = {}) {
  const selected = getWordPracticeSentenceSelection(example, choice);
  if (!selected || selected.choice === 'all') return '';
  return `<section class="word-practice-selected-sentence" aria-label="选中的原句对照"><h3>选中的${h(selected.label)}</h3><p lang="en" data-selected-original-sentence>${h(selected.text)}</p><p>这句来自上方完整原例句，可以与自己的试写对照。</p>${renderSelectedReading(attributes, icon)}</section>`;
}

function renderSelectedReading(attributes, icon, full = false) {
  return `<div class="word-card-reading" data-word-practice-selected-sentence-reading data-reading-state="idle"><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-selected-sentence-listen" data-reading-part="example" aria-pressed="false" ${attributes}>${icon} ${full ? '听完整原例句' : '再听这句原例句'}</button><button type="button" class="ghost-button" data-action="word-practice-selected-sentence-listen-stop" data-reading-stop ${attributes} disabled>停止朗读</button></div><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div></div>`;
}

/** Refresh only the author's comparison fragment, keeping the live learner editor outside it. */
export function renderWordPracticeComparisonSelection(example, choice, { attributes = '', icon = '' } = {}) {
  const selected =
    getWordPracticeSentenceSelection(example, choice) ?? getWordPracticeSentenceSelection(example);
  if (!selected) return '';
  const full = selected.choice === 'all',
    parts = getWordPracticeSentenceParts(example);
  const reference = full
    ? `<section class="word-practice-selected-sentence" aria-label="完整原例句听读"><h3>听上方完整原例句</h3><p>可以先听完整原例句，或选一句跟读，再对照自己的试写。</p>${renderSelectedReading(attributes, icon, true)}</section>`
    : renderWordPracticeSelectedSentence(example, selected.choice, { attributes, icon });
  const button = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="word-practice-compare-sentence-${direction}" data-practice-compare-step="${direction}" ${attributes}${getWordPracticeSentenceStep(example, selected.choice, direction) ? '' : ' disabled'}>${icon} ${label}</button>`;
  return `${reference}<p id="word-practice-compare-sentence-current" role="status" aria-live="polite">当前跟读：${full ? '完整原例句' : `第 ${Number(selected.choice) + 1} / ${parts.length} 句`}</p><div class="word-card-reading-actions word-practice-sentence-steps" role="group" aria-label="按原句顺序跟读">${button('previous', '听上一句')}${button('next', full ? '从第 1 句开始听' : '听下一句')}</div>`;
}

/** This optional path is shown only after the complete original card has been revealed. */
export function renderWordPracticeSentenceComparison(
  example,
  choice = 'all',
  { attributes = '', icon = '', expanded } = {},
) {
  const parts = getWordPracticeSentenceParts(example),
    selected = getWordPracticeSentenceSelection(example, choice) ?? getWordPracticeSentenceSelection(example);
  if (parts.length < 2 || !selected) return '';
  const open = typeof expanded === 'boolean' ? expanded : selected.choice !== 'all';
  const summary =
    selected.choice === 'all'
      ? '分句跟读原例句（可选）'
      : `分句跟读原例句 · 第 ${Number(selected.choice) + 1} 句`;
  return `<details id="word-practice-compare-sentence-options" class="word-practice-sentence-comparison"${open ? ' open' : ''}><summary id="word-practice-compare-sentence-toggle">${summary}</summary><label for="word-practice-compare-sentence-part">选一句原例句对照、跟读</label><select id="word-practice-compare-sentence-part" class="text-input" aria-describedby="word-practice-compare-sentence-current word-practice-compare-sentence-note" ${attributes}><option value="all"${selected.choice === 'all' ? ' selected' : ''}>完整原例句（默认）</option>${parts.map((part) => `<option value="${part.index}"${selected.choice === String(part.index) ? ' selected' : ''}>原例句第 ${part.index + 1} 句</option>`).join('')}</select><div data-word-practice-compare-selection>${renderWordPracticeComparisonSelection(example, selected.choice, { attributes, icon })}</div><p id="word-practice-compare-sentence-note">换句会保留自己的当前试写。中文仍为上方整段原翻译，可以结合完整原例句理解。</p></details>`;
}
