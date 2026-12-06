import { escapeHtml as h } from './html.js';
import { getWordPracticeSentenceParts } from './word-practice-sentence-parts.js';

export const MAX_WORD_PRACTICE_SENTENCE_LENGTH = 500;

/** Keep the learner's own wording; it is a local draft, never an automatic sentence grade. */
export function getWordPracticeSentenceDraft(value) {
  if (typeof value !== 'string') return '';
  let draft = value.slice(0, MAX_WORD_PRACTICE_SENTENCE_LENGTH);
  const last = draft.charCodeAt(draft.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) draft = draft.slice(0, -1);
  return draft;
}

function renderSentenceReading({ attributes = '', icon = '', disabled = false } = {}) {
  return `<div class="word-card-reading" data-word-practice-sentence-reading data-reading-state="idle"><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-sentence-listen" data-reading-part="draft" aria-pressed="false" ${attributes}${disabled ? ' disabled' : ''}>${icon} <span data-own-reading-label>听我的试写</span></button><button type="button" class="ghost-button" data-action="word-practice-sentence-listen-stop" data-reading-stop ${attributes} disabled>停止朗读</button></div><div data-word-practice-own-parts></div><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div></div>`;
}

/** Own choices carry exact spans of the bounded live draft, with no author labels or saved facts. */
export function getWordPracticeOwnSentenceSelection(value, choice = 'all') {
  const draft = getWordPracticeSentenceDraft(value);
  if (!draft.trim()) return null;
  if (choice === 'all')
    return Object.freeze({ choice, start: 0, end: draft.length, text: draft, label: '我的完整试写' });
  if (typeof choice !== 'string' || !/^(?:0|[1-9][0-9]*)$/u.test(choice)) return null;
  const parts = getWordPracticeSentenceParts(draft),
    index = Number(choice);
  if (!Number.isSafeInteger(index) || parts.length < 2 || index >= parts.length) return null;
  const part = parts[index];
  return Object.freeze({
    choice,
    start: part.start,
    end: part.end,
    text: part.text,
    label: `我的试写第 ${index + 1} 句`,
  });
}

/** Adjacent own listening follows the current exact spans and never wraps or invents a sentence. */
export function getWordPracticeOwnSentenceStep(value, choice, direction) {
  if (typeof choice !== 'string' || !['previous', 'next'].includes(direction)) return null;
  const parts = getWordPracticeSentenceParts(getWordPracticeSentenceDraft(value)),
    selected = getWordPracticeOwnSentenceSelection(value, choice);
  if (parts.length < 2 || !selected) return null;
  const index = selected.choice === 'all' ? -1 : Number(selected.choice);
  return getWordPracticeOwnSentenceSelection(value, String(index + (direction === 'next' ? 1 : -1)));
}

export function renderWordPracticeOwnSentenceSelection(
  value,
  choice = 'all',
  { attributes = '', icon = '' } = {},
) {
  const selected = getWordPracticeOwnSentenceSelection(value, choice);
  if (!selected) return '';
  const full = selected.choice === 'all',
    parts = getWordPracticeSentenceParts(getWordPracticeSentenceDraft(value));
  const button = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="word-practice-own-sentence-${direction}" data-practice-own-step="${direction}" ${attributes}${getWordPracticeOwnSentenceStep(value, selected.choice, direction) ? '' : ' disabled'}>${icon} ${label}</button>`;
  const steps =
    parts.length < 2
      ? ''
      : `<div class="word-card-reading-actions word-practice-sentence-steps" role="group" aria-label="按自己的试写顺序听读">${button('previous', '听我的上一句')}${button('next', full ? '从我的第 1 句开始听' : '听我的下一句')}</div>`;
  const whole =
    parts.length < 2
      ? ''
      : `<div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-own-sentence-all" data-practice-own-step="all" ${attributes}${full ? ' disabled' : ''}>${icon} 听我的完整试写</button></div>`;
  const edit = full
    ? ''
    : `<div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-own-sentence-edit" ${attributes}>回到这句修改</button></div>`;
  return `<p id="word-practice-own-sentence-current" role="status" aria-live="polite">当前听读：${full ? '我的完整试写' : `我的试写第 ${Number(selected.choice) + 1} / ${parts.length} 句`}</p>${full ? '' : `<p lang="en" data-own-selected-sentence>${h(selected.text)}</p>`}${edit}${steps}${whole}`;
}

export function renderWordPracticeOwnSentenceParts(
  value,
  choice = 'all',
  { attributes = '', expanded = false, icon = '' } = {},
) {
  const draft = getWordPracticeSentenceDraft(value),
    parts = getWordPracticeSentenceParts(draft),
    selected =
      getWordPracticeOwnSentenceSelection(draft, choice) ?? getWordPracticeOwnSentenceSelection(draft);
  if (parts.length < 2 || !selected) return '';
  const full = selected.choice === 'all';
  return `<details id="word-practice-own-sentence-options" class="word-practice-sentence-comparison"${expanded ? ' open' : ''}><summary>分句听自己的试写（可选）</summary><label for="word-practice-own-sentence-part">选自己当前试写的一句听读</label><select id="word-practice-own-sentence-part" class="text-input" aria-describedby="word-practice-own-sentence-current word-practice-own-sentence-note" ${attributes}><option value="all"${full ? ' selected' : ''}>我的完整试写（默认）</option>${parts.map((part) => `<option value="${part.index}"${selected.choice === String(part.index) ? ' selected' : ''}>我的试写第 ${part.index + 1} 句</option>`).join('')}</select><div data-word-practice-own-selection>${renderWordPracticeOwnSentenceSelection(draft, selected.choice, { attributes, icon })}</div><p id="word-practice-own-sentence-note">只听自己的当前文字，听完保留当前句。修改文字后回到完整试写，可以重新选句；原例句对照保留。</p></details>`;
}

export function renderWordPracticeSentenceInput(attributes = '', { listening = false, icon = '' } = {}) {
  return `<details class="word-practice-sentence" id="word-practice-sentence-options"><summary>${listening ? '听后试写一句英文（可选）' : '先试写一句英文（可选）'}</summary><label for="word-practice-sentence">${listening ? '试写你听到的一句' : '试着表达上面的一句意思'}</label><textarea id="word-practice-sentence" class="text-input" lang="en" rows="3" maxlength="${MAX_WORD_PRACTICE_SENTENCE_LENGTH}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="word-practice-sentence-note" ${attributes}></textarea><p id="word-practice-sentence-note">例句较长时，可以只试写其中一句，也可以试着写自己的表达。可以先听自己的试写、修改，再展开原词卡。输入只用于这次对照，不写入档案。</p>${renderSentenceReading({ attributes, icon, disabled: true })}<section class="word-practice-own-comparison" data-word-practice-own-compare aria-label="自己的修改前后对照"></section></details>`;
}

export function renderWordPracticeSentenceFeedback(
  value,
  { attributes = '', icon = '', retained = '' } = {},
) {
  const draft = getWordPracticeSentenceDraft(value).trim();
  if (!draft && !getWordPracticeSentenceDraft(retained).trim()) return '';
  return `<section class="word-practice-sentence-feedback" aria-label="对照你试写的句子"><h3>你试写的句子</h3><p lang="en" data-word-practice-sentence-draft>${h(draft)}</p><p>可以与上方原例句对照，修改自己的表达，再听一次，自己看看意思是否清楚后做自查。</p><details class="word-practice-sentence" id="word-practice-sentence-edit-options"><summary>修改自己的试写（可选）</summary><label for="word-practice-sentence-edit">这句现在想怎么表达</label><textarea id="word-practice-sentence-edit" class="text-input" lang="en" rows="3" maxlength="${MAX_WORD_PRACTICE_SENTENCE_LENGTH}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="word-practice-sentence-edit-note" ${attributes}></textarea><p id="word-practice-sentence-edit-note">可以改写或重新组织自己的句子。修改只用于当前对照，不写入档案。</p></details>${renderSentenceReading({ attributes, icon })}<section class="word-practice-own-comparison" data-word-practice-own-compare aria-label="自己的修改前后对照"></section><section class="word-practice-course-reference" data-word-practice-course-reference aria-label="查当前试写里本课的词"></section></section>`;
}
