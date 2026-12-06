import { escapeHtml as h } from './html.js';
import { UNIT_WORD_LABELS } from './unit-content.js';
import { getDisplayedEnglishWordIds } from './word-reference-state.js';
import { getWordPracticeSentenceDraft } from './word-practice-sentence.js';
import {
  getWordPracticeSentenceParts,
  getWordPracticeSentenceSelection,
  getWordPracticeSentenceStep,
} from './word-practice-sentence-parts.js';

const own = (value, key) => {
  try {
    return value && typeof value === 'object'
      ? Object.getOwnPropertyDescriptor(value, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};

/** Only actual displayed word faces from the bounded draft, in this authored course's order. */
export function getWordPracticeCourseReferences(value, courseWords) {
  const ids = new Set(getDisplayedEnglishWordIds([getWordPracticeSentenceDraft(value)]));
  const words = [],
    seen = new Set();
  if (!Array.isArray(courseWords)) return Object.freeze(words);
  const length = own(courseWords, 'length');
  if (!Number.isSafeInteger(length) || length < 0 || length > 100) return Object.freeze(words);
  for (let index = 0; index < length; index++) {
    const source = own(courseWords, String(index)),
      word = {};
    for (const key of ['id', 'english', 'translation', 'example', 'exampleTranslation'])
      word[key] = own(source, key);
    if (
      !ids.has(word.id) ||
      seen.has(word.id) ||
      word.english !== UNIT_WORD_LABELS[word.id] ||
      !['translation', 'example', 'exampleTranslation'].every(
        (key) => typeof word[key] === 'string' && word[key].trim() && word[key].length <= 4000,
      )
    )
      continue;
    seen.add(word.id);
    words.push(Object.freeze(word));
  }
  return Object.freeze(words);
}

export function renderWordPracticeCourseReferenceOptions(words, choice = '') {
  return `<option value=""${choice ? '' : ' selected'}>选择本课的一个词</option>${words.map((word) => `<option value="${h(word.id)}"${word.id === choice ? ' selected' : ''}>${h(word.english)}</option>`).join('')}`;
}

export function renderWordPracticeCourseReferenceCard(word) {
  return word
    ? `<article class="word-practice-card" data-course-reference-word="${h(word.id)}"><h4 lang="en">${h(word.english)}</h4><p>${h(word.translation)}</p><p lang="en">${h(word.example)}</p><p>${h(word.exampleTranslation)}</p></article>`
    : '<p>选择一个词，看本课词义和完整原例句。</p>';
}

export function renderWordPracticeCourseReference(attributes = '') {
  return `<details id="word-practice-course-reference-options" class="word-practice-sentence-comparison" ${attributes}><summary>查这课的词（可选）</summary><p data-course-reference-status role="status" aria-live="polite"></p><label for="word-practice-course-reference-word">在当前试写里找到的本课词</label><select id="word-practice-course-reference-word" class="text-input" aria-describedby="word-practice-course-reference-note" ${attributes}></select><div data-course-reference-card ${attributes}></div><div data-course-reference-reading-host></div><p id="word-practice-course-reference-note">仅查这课的原词卡，按教材顺序列出实际词面。可以对照词义和完整原例句，再修改自己的表达；查阅不评分。选词后可以按当前档案的朗读速度听原词或完整原例句，跟着读。修改文字后可以重新选词，输入与查阅只留在这次练习。</p><div data-course-reference-location-host></div><button type="button" class="ghost-button word-practice-reference-return" data-action="word-practice-reference-return-to-writing" ${attributes} hidden disabled>继续修改自己的试写</button></details>`;
}

const normalizeToken = (text) => text.normalize('NFKC').toLowerCase().replace(/[’‘]/gu, "'");
const latinToken = /\p{Script=Latin}+(?:['’‘-]\p{Script=Latin}+)*/gu;
const normalizedToken = /^\p{Script=Latin}+(?:['-]\p{Script=Latin}+)*$/u;
const unsafeBoundary = /[\p{L}\p{M}\p{N}\p{Pc}\p{Pd}\p{Cf}'’‘]/u;

/** Match whole raw tokens. Normalization compares faces; all indexes stay in the original UTF-16 input. */
export function getWordPracticeReferenceWordSpans(value, english) {
  const empty = () => Object.freeze([]);
  if (
    typeof value !== 'string' ||
    value !== getWordPracticeSentenceDraft(value) ||
    /\p{Surrogate}/u.test(value) ||
    typeof english !== 'string' ||
    !english.trim() ||
    english.length > 500
  )
    return empty();
  const label = english.trim(),
    faces = [...label.matchAll(latinToken)];
  if (
    !faces.length ||
    faces[0].index !== 0 ||
    faces.at(-1).index + faces.at(-1)[0].length !== label.length ||
    faces.some(
      (face, index) =>
        index > 0 &&
        !/^\s+$/u.test(label.slice(faces[index - 1].index + faces[index - 1][0].length, face.index)),
    )
  )
    return empty();
  const wanted = faces.map((face) => normalizeToken(face[0]));
  if (wanted.some((face) => !normalizedToken.test(face))) return empty();
  const tokens = [...value.matchAll(latinToken)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    face: normalizeToken(match[0]),
  }));
  const spans = [];
  for (let index = 0; index <= tokens.length - wanted.length; index++) {
    const group = tokens.slice(index, index + wanted.length),
      start = group[0].start,
      end = group.at(-1).end;
    if (
      group.some((token, offset) => token.face !== wanted[offset] || !normalizedToken.test(token.face)) ||
      (start > 0 && unsafeBoundary.test(normalizeToken([...value.slice(0, start)].at(-1)))) ||
      (end < value.length && unsafeBoundary.test(normalizeToken([...value.slice(end)][0]))) ||
      group.some(
        (token, offset) => offset > 0 && !/^\s+$/u.test(value.slice(group[offset - 1].end, token.start)),
      )
    )
      continue;
    spans.push(Object.freeze({ start, end, text: value.slice(start, end) }));
  }
  return Object.freeze(spans);
}

/** Every reliable occurrence belongs to this exact draft and selected original card. */
export function getWordPracticeCourseReferenceLocation(unitId, value, word, choice = '0') {
  if (
    typeof unitId !== 'string' ||
    !unitId ||
    typeof choice !== 'string' ||
    !/^(?:0|[1-9][0-9]*)$/u.test(choice)
  )
    return null;
  const selected = getWordPracticeCourseReferences(value, [word])[0];
  if (!selected) return null;
  const spans = getWordPracticeReferenceWordSpans(value, selected.english),
    index = Number(choice),
    span = Number.isSafeInteger(index) ? spans[index] : null;
  return span
    ? Object.freeze({
        unitId,
        wordId: selected.id,
        ...selected,
        draft: value,
        choice,
        count: spans.length,
        ...span,
      })
    : null;
}

export function getWordPracticeCourseReferenceLocationStep(unitId, value, word, choice, direction) {
  if (typeof choice !== 'string' || !['previous', 'next'].includes(direction)) return null;
  const current = getWordPracticeCourseReferenceLocation(unitId, value, word, choice);
  return current
    ? getWordPracticeCourseReferenceLocation(
        unitId,
        value,
        word,
        String(Number(current.choice) + (direction === 'next' ? 1 : -1)),
      )
    : null;
}

/** The exact occurrence's own sentence stays separate from the authored example. */
export function getWordPracticeCourseReferenceLocationSentence(unitId, value, word, choice = '0') {
  const scope = getWordPracticeCourseReferenceLocation(unitId, value, word, choice);
  if (!scope) return null;
  const parts = getWordPracticeSentenceParts(scope.draft);
  let cursor = 0;
  const reliable =
    parts.length > 1 &&
    parts.every((part, index) => {
      if (
        part.index !== index ||
        !Number.isSafeInteger(part.start) ||
        !Number.isSafeInteger(part.end) ||
        part.start < cursor ||
        part.end <= part.start ||
        part.end > scope.draft.length ||
        scope.draft.slice(part.start, part.end) !== part.text ||
        !/^\s*$/u.test(scope.draft.slice(cursor, part.start))
      )
        return false;
      cursor = part.end;
      return true;
    }) &&
    /^\s*$/u.test(scope.draft.slice(cursor));
  const containing = reliable
    ? parts.filter((part) => part.start <= scope.start && part.end >= scope.end)
    : [];
  const part = containing.length === 1 ? containing[0] : null,
    sentenceStart = part?.start ?? 0,
    sentenceEnd = part?.end ?? scope.draft.length,
    sentenceText = scope.draft.slice(sentenceStart, sentenceEnd),
    wordSentenceStart = scope.start - sentenceStart,
    wordSentenceEnd = scope.end - sentenceStart;
  if (
    wordSentenceStart < 0 ||
    wordSentenceEnd > sentenceText.length ||
    sentenceText.slice(wordSentenceStart, wordSentenceEnd) !== scope.text
  )
    return null;
  return Object.freeze({
    ...scope,
    sentenceStart,
    sentenceEnd,
    sentenceText,
    wordSentenceStart,
    wordSentenceEnd,
    sentenceLabel: part ? '这个词所在的自己的试写句子' : '这个词所在的当前完整试写',
  });
}

/** Select the exact original word or its own sentence; never copy an authored example into the draft. */
export function getWordPracticeCourseReferenceLocationEdit(unitId, value, word, choice, part = 'word') {
  if (!['word', 'sentence'].includes(part)) return null;
  const scope = getWordPracticeCourseReferenceLocationSentence(unitId, value, word, choice);
  if (!scope) return null;
  const editStart = part === 'word' ? scope.start : scope.sentenceStart,
    editEnd = part === 'word' ? scope.end : scope.sentenceEnd,
    editText = part === 'word' ? scope.text : scope.sentenceText;
  if (scope.draft.slice(editStart, editEnd) !== editText) return null;
  return Object.freeze({ ...scope, editPart: part, editStart, editEnd, editText });
}

export function renderWordPracticeCourseReferenceLocation(scope, { attributes = '' } = {}) {
  if (!scope) return '';
  const step = (direction, label, disabled) =>
    `<button type="button" class="ghost-button word-practice-reference-location" data-action="word-practice-reference-locate-${direction}" data-reference-location-step="${direction}" ${attributes}${disabled ? ' disabled' : ''}>${label}</button>`;
  const steps =
    scope.count > 1
      ? `<div class="word-card-reading-actions" role="group" aria-label="逐处定位试写中查阅的词">${step('previous', '定位上一处', scope.choice === '0')}${step('next', '定位下一处', Number(scope.choice) === scope.count - 1)}</div>`
      : '';
  const sentence =
    typeof scope.sentenceText === 'string' &&
    scope.sentenceText.slice(scope.wordSentenceStart, scope.wordSentenceEnd) === scope.text
      ? `<section class="word-practice-reference-context" data-course-reference-location-sentence aria-label="查阅词在自己的试写中的上下文"><p data-course-reference-location-sentence-label>${h(scope.sentenceLabel)}</p><p lang="en" data-course-reference-location-sentence-text>${h(scope.sentenceText.slice(0, scope.wordSentenceStart))}<mark data-course-reference-location-sentence-word>${h(scope.text)}</mark>${h(scope.sentenceText.slice(scope.wordSentenceEnd))}</p></section>`
      : '';
  const edit = sentence
    ? `<button type="button" class="ghost-button word-practice-reference-location" data-action="word-practice-reference-locate-sentence" ${attributes}>${scope.sentenceStart === 0 && scope.sentenceEnd === scope.draft.length ? '修改当前完整试写' : '修改自己的这句试写'}</button>`
    : '';
  return `<div data-course-reference-location ${attributes}><p data-course-reference-location-current role="status" aria-live="polite">${scope.count > 1 ? `试写中这个词：第 ${Number(scope.choice) + 1} / ${scope.count} 处。可以逐处定位，修改表达。` : '试写中这个词的第一处：选中后可以修改表达。'}</p><p lang="en" data-course-reference-location-text>${h(scope.text)}</p>${sentence}<div data-course-reference-context-reading-host></div>${steps}${edit}<button type="button" class="ghost-button word-practice-reference-location" data-action="word-practice-reference-locate-word" ${attributes}>修改试写中的这个词</button></div>`;
}

/** This read region belongs to the literal own context, separately from the author's reference. */
export function renderWordPracticeCourseReferenceContextReading(scope, { attributes = '', icon = '' } = {}) {
  if (
    !scope ||
    typeof scope.draft !== 'string' ||
    typeof scope.sentenceText !== 'string' ||
    !scope.sentenceText.trim() ||
    !Number.isSafeInteger(scope.sentenceStart) ||
    !Number.isSafeInteger(scope.sentenceEnd) ||
    scope.sentenceStart < 0 ||
    scope.sentenceEnd <= scope.sentenceStart ||
    scope.sentenceEnd > scope.draft.length ||
    scope.draft.slice(scope.sentenceStart, scope.sentenceEnd) !== scope.sentenceText
  )
    return '';
  const label =
    scope.sentenceStart === 0 && scope.sentenceEnd === scope.draft.length
      ? '听当前完整试写'
      : '听自己的这句试写';
  return `<div class="word-card-reading word-practice-reference-context-reading" data-course-reference-context-reading data-reading-state="idle" ${attributes}><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-reference-context-listen" data-reading-part="context" aria-pressed="false" ${attributes}>${icon} <span>${label}</span></button><button type="button" class="ghost-button" data-action="word-practice-reference-context-listen-stop" data-reading-stop ${attributes} disabled>停止这段试写朗读</button></div><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div><p>按当前档案的朗读速度听自己的文字，可以再听上方原例句对照。换位置后手动再听。</p></div>`;
}

/** Source identity and precise UTF-16 span belong to the selected original course card. */
export function getWordPracticeCourseReferenceSentenceSelection(unitId, word, choice = 'all') {
  if (typeof unitId !== 'string' || !unitId) return null;
  const fields = {};
  for (const key of ['id', 'english', 'translation', 'example', 'exampleTranslation']) {
    fields[key] = own(word, key);
    if (typeof fields[key] !== 'string' || !fields[key].trim()) return null;
  }
  const selected = getWordPracticeSentenceSelection(fields.example, choice);
  if (!selected) return null;
  const part = choice === 'all' ? null : getWordPracticeSentenceParts(fields.example)[Number(choice)];
  if (choice !== 'all' && (!part || part.text !== selected.text)) return null;
  const start = part?.start ?? 0,
    end = part?.end ?? fields.example.length;
  if (fields.example.slice(start, end) !== selected.text) return null;
  return Object.freeze({
    unitId,
    wordId: fields.id,
    english: fields.english,
    translation: fields.translation,
    example: fields.example,
    exampleTranslation: fields.exampleTranslation,
    choice,
    start,
    end,
    text: selected.text,
    label: choice === 'all' ? '查阅的完整原例句' : `查阅原例句第 ${Number(choice) + 1} 句`,
  });
}

export function getWordPracticeCourseReferenceSentenceStep(unitId, word, choice, direction) {
  const current = getWordPracticeCourseReferenceSentenceSelection(unitId, word, choice);
  const next = current && getWordPracticeSentenceStep(current.example, choice, direction);
  return next ? getWordPracticeCourseReferenceSentenceSelection(unitId, word, next.choice) : null;
}

export function renderWordPracticeCourseReferenceSentenceSelection(
  example,
  choice = 'all',
  { attributes = '' } = {},
) {
  const selected = getWordPracticeSentenceSelection(example, choice);
  if (!selected) return '';
  const button = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="word-practice-reference-sentence-${direction}" data-reference-sentence-step="${direction}" ${attributes}${getWordPracticeSentenceStep(example, choice, direction) ? '' : ' disabled'}>${label}</button>`;
  const steps =
    getWordPracticeSentenceParts(example).length > 1
      ? `<div class="word-card-reading-actions word-practice-sentence-steps" role="group" aria-label="按查阅原句顺序跟读">${button('previous', '听上一句')}${button('next', choice === 'all' ? '从第 1 句开始听' : '听下一句')}</div>`
      : '';
  return `<p id="word-practice-reference-sentence-current" role="status" aria-live="polite">当前查阅听读：${choice === 'all' ? '完整原例句' : `原例句第 ${Number(choice) + 1} 句`}</p><p lang="en" data-course-reference-sentence-text>${h(selected.text)}</p>${steps}`;
}

export function renderWordPracticeCourseReferenceReading({ attributes = '', icon = '', example = '' } = {}) {
  const parts = getWordPracticeSentenceParts(example);
  const options =
    parts.length > 1
      ? `<details id="word-practice-reference-sentence-options" class="word-practice-sentence-comparison" ${attributes}><summary>分句听查阅原例句（可选）</summary><label for="word-practice-reference-sentence-part">选查阅原例句中的一句听读</label><select id="word-practice-reference-sentence-part" class="text-input" aria-describedby="word-practice-reference-sentence-current word-practice-reference-sentence-note" ${attributes}><option value="all" selected>完整原例句（默认）</option>${parts.map((part) => `<option value="${part.index}">${part.index + 1} · ${h(part.text)}</option>`).join('')}</select><div data-course-reference-sentence-selection ${attributes}>${renderWordPracticeCourseReferenceSentenceSelection(example, 'all', { attributes })}</div><p id="word-practice-reference-sentence-note">选好后手动听读，也可以按原句顺序听上一句或下一句，每次点击只听一句。完整英文与整段中文在上方原词卡；折叠这里回到完整原例句，可以继续修改自己的试写。</p></details>`
      : '';
  return `<div class="word-card-reading" data-course-reference-reading data-reading-state="idle" ${attributes}><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-reference-listen-word" data-reading-part="word" ${attributes}>${icon} <span>听查阅的词</span></button><button type="button" class="ghost-button" data-action="word-practice-reference-listen-example" data-reading-part="example" ${attributes}>${icon} <span>听查阅的完整原例句</span></button><button type="button" class="ghost-button" data-action="word-practice-reference-listen-stop" data-reading-stop ${attributes} disabled>停止查阅朗读</button></div><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div>${options}</div>`;
}
