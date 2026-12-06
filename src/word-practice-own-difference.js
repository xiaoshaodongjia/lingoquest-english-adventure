import { escapeHtml as h } from './html.js';
import { getWordPracticeSentenceDraft } from './word-practice-sentence.js';
import { getWordPracticeSentenceParts } from './word-practice-sentence-parts.js';

/** Validate contiguous literal word segments; never normalize the learner's writing. */
function tokens(text) {
  try {
    const result = [];
    let offset = 0;
    for (const part of new Intl.Segmenter('en', { granularity: 'word' }).segment(text)) {
      if (
        part.index !== offset ||
        typeof part.segment !== 'string' ||
        !part.segment ||
        text.slice(offset, offset + part.segment.length) !== part.segment
      )
        return null;
      result.push(part.segment);
      offset += part.segment.length;
      if (result.length > 500) return null;
    }
    return offset === text.length ? result : null;
  } catch {
    return null;
  }
}

function parts(words, changes) {
  const result = [];
  for (const [index, text] of words.entries()) {
    const changed = changes.has(index),
      last = result.at(-1);
    if (last?.changed === changed) last.text += text;
    else result.push({ text, changed });
  }
  return Object.freeze(result.map((part) => Object.freeze(part)));
}

/** Exact word alignment is a reading aid, with no language judgement or saved result. */
export function getWordPracticeOwnDifference(current, retained) {
  const now = getWordPracticeSentenceDraft(current),
    before = getWordPracticeSentenceDraft(retained);
  if (!before.trim()) return null;
  const a = tokens(before),
    b = tokens(now);
  if (!a || !b)
    return Object.freeze({
      current: now,
      retained: before,
      aligned: false,
      retainedParts: parts([before], new Set()),
      currentParts: parts([now], new Set()),
    });
  const width = b.length + 1,
    lengths = new Uint16Array((a.length + 1) * width);
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      lengths[i * width + j] =
        a[i - 1] === b[j - 1]
          ? lengths[(i - 1) * width + j - 1] + 1
          : Math.max(lengths[(i - 1) * width + j], lengths[i * width + j - 1]);
  const removed = new Set(),
    added = new Set();
  let i = a.length,
    j = b.length;
  while (i || j) {
    if (i && j && a[i - 1] === b[j - 1]) {
      i--;
      j--;
    } else if (i && (!j || lengths[(i - 1) * width + j] >= lengths[i * width + j - 1])) removed.add(--i);
    else added.add(--j);
  }
  return Object.freeze({
    current: now,
    retained: before,
    aligned: true,
    retainedParts: parts(a, removed),
    currentParts: parts(b, added),
  });
}

/** Changed runs use literal UTF-16 offsets, including repeated wording and surrounding space. */
export function getWordPracticeOwnChanges(current, retained) {
  const difference = getWordPracticeOwnDifference(current, retained),
    result = [];
  if (!difference?.aligned || !difference.current.trim()) return Object.freeze(result);
  let start = 0;
  for (const part of difference.currentParts) {
    const end = start + part.text.length;
    if (part.changed && part.text.trim())
      result.push(Object.freeze({ choice: String(result.length), start, end, text: part.text }));
    start = end;
  }
  return Object.freeze(result);
}

export function getWordPracticeOwnChangeSelection(current, retained, choice = '') {
  return getWordPracticeOwnChanges(current, retained).find((part) => part.choice === choice) ?? null;
}

/** Read the actual current sentences touched by a change, preserving their contiguous wording. */
export function getWordPracticeOwnChangeReading(current, retained, choice = '') {
  const draft = getWordPracticeSentenceDraft(current);
  const selected = getWordPracticeOwnChangeSelection(draft, retained, choice);
  if (!selected || draft.slice(selected.start, selected.end) !== selected.text) return null;
  const parts = getWordPracticeSentenceParts(draft);
  const touched = parts.filter((part) => part.start < selected.end && selected.start < part.end);
  if (parts.length < 2 || !touched.length)
    return Object.freeze({
      choice,
      current: draft,
      start: 0,
      end: draft.length,
      text: draft,
      label: '当前完整试写',
    });
  const first = touched[0],
    last = touched.at(-1);
  return Object.freeze({
    choice,
    current: draft,
    start: first.start,
    end: last.end,
    text: draft.slice(first.start, last.end),
    label:
      first.index === last.index
        ? `改动所在的试写第 ${first.index + 1} 句`
        : `改动涉及的试写第 ${first.index + 1} 至 ${last.index + 1} 句`,
  });
}

export function renderWordPracticeOwnChangeReading({ attributes = '', icon = '' } = {}) {
  return `<div class="word-card-reading" data-own-change-reading data-reading-state="idle"><p data-own-change-reading-scope>选好一处改动后，可以结合句子听读。</p><p lang="en" data-own-change-reading-text hidden></p><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-practice-own-change-listen" data-reading-part="change" aria-pressed="false" ${attributes} disabled>${icon} 听这处涉及的试写句子</button><button type="button" class="ghost-button" data-action="word-practice-own-change-listen-stop" data-reading-stop ${attributes} disabled>停止朗读</button></div><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div></div>`;
}

export function getWordPracticeOwnChangeStep(current, retained, choice, direction) {
  if (!['previous', 'next'].includes(direction)) return null;
  const changes = getWordPracticeOwnChanges(current, retained);
  if (choice === '') return direction === 'next' ? (changes[0] ?? null) : null;
  const index = changes.findIndex((part) => part.choice === choice);
  return index < 0 ? null : (changes[index + (direction === 'next' ? 1 : -1)] ?? null);
}

export function renderWordPracticeOwnChangeSelection(
  current,
  retained,
  choice = '',
  { attributes = '' } = {},
) {
  const changes = getWordPracticeOwnChanges(current, retained),
    selected = getWordPracticeOwnChangeSelection(current, retained, choice);
  if (!changes.length) return '';
  const button = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="word-practice-own-change-${direction}" data-practice-change-step="${direction}" ${attributes}${getWordPracticeOwnChangeStep(current, retained, choice, direction) ? '' : ' disabled'}>${label}</button>`;
  return `<p id="word-practice-own-change-current" role="status" aria-live="polite">${selected ? `当前改动：第 ${Number(choice) + 1} 处，共 ${changes.length} 处` : '当前未选改动，可以从第 1 处开始检查。'}</p><div class="word-card-reading-actions" role="group" aria-label="按顺序检查自己的改动">${button('previous', '上一处改动')}${button('next', choice === '' ? '从第 1 处开始检查' : '下一处改动')}</div>`;
}

export function renderWordPracticeOwnChanges(current, retained, { attributes = '', icon = '' } = {}) {
  const changes = getWordPracticeOwnChanges(current, retained);
  if (!changes.length) return '';
  return `<div class="word-practice-own-changes" data-own-change-controls><label for="word-practice-own-change">选现在的试写中的一处改动</label><select id="word-practice-own-change" class="text-input" aria-describedby="word-practice-own-change-current word-practice-own-change-note" ${attributes}><option value="">先选一处改动</option>${changes.map((part, index) => `<option value="${part.choice}">第 ${index + 1} 处 · ${h(part.text.trim())}</option>`).join('')}</select><div data-own-change-selection>${renderWordPracticeOwnChangeSelection(current, retained, '', { attributes })}</div>${renderWordPracticeOwnChangeReading({ attributes, icon })}<button type="button" class="ghost-button" data-action="word-practice-own-change-edit" ${attributes} disabled>回到这处修改</button><p id="word-practice-own-change-note">按顺序检查或直接选一处，再手动返回输入框继续修改。输入或更新保留文字后，需要重新选择。</p></div>`;
}

export function renderWordPracticeOwnDifference(
  current,
  retained,
  { expanded = false, composing = false, attributes = '', icon = '' } = {},
) {
  if (!getWordPracticeSentenceDraft(retained).trim()) return '';
  if (composing) return '<p role="status">正在输入，完成后可以查看修改的文字。</p>';
  const difference = getWordPracticeOwnDifference(current, retained);
  const render = (items, side) =>
    items
      .map((part) =>
        part.changed ? `<mark data-own-difference="${side}">${h(part.text)}</mark>` : h(part.text),
      )
      .join('');
  return `<details id="word-practice-own-difference" class="word-practice-own-difference"${expanded ? ' open' : ''}><summary>看看修改的文字（可选）</summary><div class="word-practice-spelling-comparison" role="group" aria-label="自己的试写修改文字对照"><p><span>保留的试写 · 标记移去的文字</span><span lang="en" data-own-difference-retained>${render(difference.retainedParts, 'removed')}</span></p><p><span>现在的试写 · 标记新加的文字</span><span lang="en" data-own-difference-current>${render(difference.currentParts, 'added')}</span></p></div>${renderWordPracticeOwnChanges(current, retained, { attributes, icon })}${difference.current.trim() ? '' : '<p>现在的输入为空，可以继续修改。</p>'}<p>${difference.aligned ? (difference.current === difference.retained ? '两份文字完全相同。' : '标记显示这次文字的增删，包括大小写、标点和空白的变化。') : '两行保留完整写法，可以逐词对照。'}可以结合上方听读，自己看看表达是否清楚。</p></details>`;
}
