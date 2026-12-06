import { escapeHtml as h } from './html.js';

function sentenceScope(sentenceCount, choice) {
  const count =
    Number.isSafeInteger(sentenceCount) && sentenceCount > 1 && sentenceCount <= 100 ? sentenceCount : 1;
  const index = typeof choice === 'string' && /^(?:0|[1-9][0-9]*)$/u.test(choice) ? Number(choice) : null;
  const chosen = Number.isSafeInteger(index) && index < count && count > 1 ? String(index) : 'all';
  return { count, index, chosen };
}

/** Only position labels enter the hidden-answer prompt, never an original English span. */
export function renderWordPracticeSentenceSequence({
  attributes = '',
  icon = '',
  sentenceCount = 1,
  choice = 'all',
} = {}) {
  const { count, index, chosen } = sentenceScope(sentenceCount, choice);
  const button = (direction, label, disabled) =>
    `<button type="button" class="ghost-button" data-action="word-practice-sentence-${direction}" data-practice-sentence-step="${direction}" ${attributes}${disabled ? ' disabled' : ''}>${icon} ${label}</button>`;
  return `<p id="word-practice-sentence-current" role="status" aria-live="polite">当前选听：${chosen === 'all' ? '整段原例句' : `第 ${index + 1} / ${count} 句`}</p><div class="word-card-reading-actions word-practice-sentence-steps" role="group" aria-label="按原句顺序选听">${button('previous', '听上一句', chosen === 'all' || index === 0)}${button('next', chosen === 'all' ? '从第 1 句开始听' : '听下一句', count < 2 || index === count - 1)}${button('all', '听完整原例句', chosen === 'all')}</div>`;
}

/** Keep the original English out of the listening prompt, including accessible labels. */
export function renderWordPracticeListening(
  word,
  { attributes = '', icon = '', part = 'word', sentenceCount = 1, choice = 'all' } = {},
) {
  const sentence = part === 'example';
  const { count, index, chosen } = sentenceScope(sentenceCount, choice);
  const summary = chosen === 'all' ? '分句听原例句（可选）' : `分句听原例句 · 第 ${index + 1} 句`;
  const parts =
    sentence && count > 1
      ? `<details class="word-practice-sentence-parts" id="word-practice-sentence-parts-options"><summary id="word-practice-sentence-parts-toggle">${summary}</summary><label for="word-practice-sentence-part">这次听哪一段</label><select id="word-practice-sentence-part" class="text-input" aria-describedby="word-practice-sentence-current word-practice-sentence-parts-note" ${attributes}><option value="all"${chosen === 'all' ? ' selected' : ''}>整段原例句</option>${Array.from({ length: count }, (_, partIndex) => `<option value="${partIndex}"${chosen === String(partIndex) ? ' selected' : ''}>第 ${partIndex + 1} 句</option>`).join('')}</select><div data-word-practice-sentence-sequence>${renderWordPracticeSentenceSequence({ attributes, icon, sentenceCount: count, choice: chosen })}</div><p id="word-practice-sentence-parts-note">换句会保留这张词卡的当前试写。续练会找回所选的原句；自己的试写只留在当前页面。中文提示为整段原翻译，展开原词卡后可以对照完整原例句。</p></details>`
      : '';
  const label = sentence ? (chosen === 'all' ? '听原例句' : `听原例句第 ${index + 1} 句`) : '听原单词';
  return `<section class="word-practice-listening" aria-label="${sentence ? '听原句试写' : '听词拼写'}"><div class="word-card-reading" data-word-card-reading data-reading-state="idle"><div class="word-card-reading-actions"><button type="button" class="secondary-button" data-action="word-practice-dictation-play" data-reading-part="${sentence ? 'example' : 'word'}" aria-pressed="false" ${attributes}>${icon} <span data-dictation-label>${label}</span></button><button type="button" class="ghost-button" data-action="word-practice-dictation-stop" data-reading-stop ${attributes} disabled>停止朗读</button></div><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div></div><p class="word-practice-listening-note">${sentence ? '按当前档案的语速听这张词卡的原例句，试写听到的一句。' : '按当前档案的语速听原单词，再试着写出来。'}声音不可用时，可以看中文提示或回到中文回想。</p>${parts}<details class="word-practice-meaning-hint" id="word-practice-meaning-hint"><summary>看看中文提示</summary><p class="word-practice-meaning">${h(word.translation)}</p><p class="context-line">${h(word.exampleTranslation)}</p></details><button type="button" class="ghost-button word-practice-prompt-toggle" data-action="word-practice-dictation-part" ${attributes}>${sentence ? '改成听词拼写' : '改成听句试写'}</button></section>`;
}

/** An explicit retry starts fresh writing for the same already-seen original card. */
export function renderWordPracticeRetryModes(attributes = '') {
  return `<details class="word-practice-sentence-comparison" data-word-practice-retry-modes><summary>换一种方式再回想（可选）</summary><p>选择后会遮住这张原词卡，并清空这张当前的拼写、试写和保留文字，重新听写。刚才已看过原词卡的练习事实仍保留。</p><div class="word-card-reading-actions" data-retry-mode-actions><button type="button" class="ghost-button" data-action="word-practice-retry-listening" data-retry-part="word" ${attributes}>遮住英文，听词拼写</button><button type="button" class="ghost-button" data-action="word-practice-retry-listening" data-retry-part="example" ${attributes}>遮住英文，听句试写</button></div></details>`;
}
