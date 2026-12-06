import { escapeHtml as h } from './html.js';
import {
  getWordPracticeSentenceDraft,
  getWordPracticeOwnSentenceSelection,
  getWordPracticeOwnSentenceStep,
} from './word-practice-sentence.js';
import { getWordPracticeSentenceParts } from './word-practice-sentence-parts.js';

/** Retained wording uses its own exact spans and remains independent of the live draft. */
export function getWordPracticeRetainedSentenceSelection(value, choice = 'all') {
  const selected = getWordPracticeOwnSentenceSelection(value, choice);
  return selected
    ? Object.freeze({
        ...selected,
        label: choice === 'all' ? '保留的完整试写' : `保留的试写第 ${Number(choice) + 1} 句`,
      })
    : null;
}

/** Retained neighbors follow the exact bounded wording, with no wrap at either end. */
export function getWordPracticeRetainedSentenceStep(value, choice, direction) {
  const next = getWordPracticeOwnSentenceStep(value, choice, direction);
  return next ? getWordPracticeRetainedSentenceSelection(value, next.choice) : null;
}

export function renderWordPracticeRetainedSentenceSelection(
  value,
  choice = 'all',
  { attributes = '', icon = '' } = {},
) {
  const selected = getWordPracticeRetainedSentenceSelection(value, choice);
  if (!selected) return '';
  const parts = getWordPracticeSentenceParts(getWordPracticeSentenceDraft(value));
  const button = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="word-practice-retained-sentence-${direction}" data-practice-retained-step="${direction}" ${attributes}${getWordPracticeRetainedSentenceStep(value, choice, direction) ? '' : ' disabled'}>${icon} ${label}</button>`;
  const steps =
    parts.length < 2
      ? ''
      : `<div class="word-card-reading-actions word-practice-sentence-steps" role="group" aria-label="按保留的试写顺序听读">${button('previous', '听保留的上一句')}${button('next', choice === 'all' ? '从保留的第 1 句开始听' : '听保留的下一句')}<button type="button" class="ghost-button" data-action="word-practice-retained-sentence-all" data-practice-retained-step="all" ${attributes}${choice === 'all' ? ' disabled' : ''}>${icon} 听保留的完整试写</button></div>`;
  return `<p id="word-practice-retained-sentence-current" role="status" aria-live="polite">当前听读：${h(selected.label)}</p>${choice === 'all' ? '' : `<p lang="en" data-retained-selected-sentence>${h(selected.text)}</p>`}${steps}`;
}

export function renderWordPracticeRetainedSentenceParts(
  value,
  choice = 'all',
  { attributes = '', expanded = false, icon = '' } = {},
) {
  const draft = getWordPracticeSentenceDraft(value),
    parts = getWordPracticeSentenceParts(draft),
    selected =
      getWordPracticeRetainedSentenceSelection(draft, choice) ??
      getWordPracticeRetainedSentenceSelection(draft);
  if (parts.length < 2 || !selected) return '';
  return `<details id="word-practice-retained-sentence-options" class="word-practice-sentence-comparison"${expanded ? ' open' : ''}><summary>分句听保留的试写（可选）</summary><label for="word-practice-retained-sentence-part">选保留的试写中的一句听读</label><select id="word-practice-retained-sentence-part" class="text-input" aria-describedby="word-practice-retained-sentence-current word-practice-retained-sentence-note" ${attributes}><option value="all"${selected.choice === 'all' ? ' selected' : ''}>保留的完整试写（默认）</option>${parts.map((part) => `<option value="${part.index}"${selected.choice === String(part.index) ? ' selected' : ''}>保留的试写第 ${part.index + 1} 句</option>`).join('')}</select><div data-word-practice-retained-selection>${renderWordPracticeRetainedSentenceSelection(draft, selected.choice, { attributes, icon })}</div><p id="word-practice-retained-sentence-note">选好后手动听读，听完保留当前句。修改现在的输入会保留这句；更新或清除保留文字后回到全文。</p></details>`;
}

/** Exact local wording comparison, without a language grade or a learning fact. */
export function getWordPracticeOwnComparison(current, retained) {
  const now = getWordPracticeSentenceDraft(current);
  const before = getWordPracticeSentenceDraft(retained);
  return Object.freeze({
    current: now,
    retained: before,
    status: !before.trim() ? 'none' : now === before ? 'same' : 'different',
  });
}

export function renderWordPracticeOwnComparison(current, retained, { attributes = '', icon = '' } = {}) {
  const model = getWordPracticeOwnComparison(current, retained);
  const button = (action, label, extra = '') =>
    `<button type="button" class="ghost-button" data-action="word-practice-own-compare-${action}" ${attributes} ${extra}>${label}</button>`;
  const reading = (part, label, text) =>
    `<div class="word-card-reading" data-own-compare-reading="${part}" data-reading-state="idle"><div class="word-card-reading-actions">${button(part + '-listen', icon + ' ' + (part === 'retained' ? `<span data-retained-reading-label>${label}</span>` : label), `data-reading-part="${part}" aria-pressed="false"${text.trim() ? '' : ' disabled'}`)}${button(part + '-stop', '停止朗读', 'data-reading-stop disabled')}</div>${part === 'retained' ? '<div data-word-practice-retained-parts></div>' : ''}<div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div></div>`;
  return `<h3>自己的修改前后对照</h3><div class="word-card-reading-actions">${button('keep', model.status === 'none' ? '保留这次试写作对照' : '用现在的试写更新对照', model.current.trim() ? '' : 'disabled')}${button('clear', '清除保留的试写', model.status === 'none' ? 'disabled' : '')}</div><div data-own-compare-content${model.status === 'none' ? ' hidden' : ''}><h4>保留的试写</h4><p lang="en" data-own-compare-retained>${h(model.retained)}</p>${reading('retained', '听保留的完整试写', model.retained)}<h4>现在的试写</h4><p lang="en" data-own-compare-current>${h(model.current)}</p><p data-own-compare-empty${model.current.trim() ? ' hidden' : ''}>现在的输入为空，保留的试写仍可查看。</p>${reading('current', '听现在的完整试写', model.current)}<p data-own-compare-status role="status" aria-live="polite"></p><div class="word-card-reading-actions" data-own-compare-return><button type="button" class="ghost-button" data-action="word-practice-comparison-return-to-writing" ${attributes}>回到现在的试写修改</button></div></div><div data-own-compare-difference></div><p>修改前可以手动保留自己的完整试写，再对照和听读修改前后的文字。只留在当前词卡，遮答再试、换词或退出后清理，不写入档案。</p>`;
}
