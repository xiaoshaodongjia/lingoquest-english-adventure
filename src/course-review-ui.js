import { escapeHtml as h } from './html.js';
import { getUnitMetadata, loadUnit, validateUnitContent } from './unit-content.js';
import { getCourseReview, getCourseReviewPage } from './course-review-state.js';

const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const date = (time) => timeFormatter.format(new Date(time));
const symbol = (icon, name) => (typeof icon === 'function' ? icon(name) : '');
const states = { completed: '已完整练过', resumable: '可继续', fragment: '已保存的学习片段' };
const kinds = {
  teach: '材料',
  recognize: '辨认',
  choice: '选择',
  order: '拼句',
  express: '表达',
  review: '回顾',
};
const responses = {
  materials: '已确认材料',
  choice: '已确认选择',
  ordered: '已确认词块顺序',
  recognized: '已确认表达的意思',
  'self-check': '对照参考后完成自查',
  reflection: '已确认下一步想法',
};

export function renderCourseReview(
  model,
  { content = null, page = 1, phase = 'ready', profileId = '', summaryExpanded = false, icon } = {},
) {
  if (!model) return '';
  const owner = `data-course-review-profile="${h(profileId)}" data-course-review-unit="${h(model.id)}"`;
  const result = getCourseReviewPage(model, content, page);
  const completionDates = model.completion
    ? date(model.completion.firstCompletedAt) === date(model.completion.lastCompletedAt)
      ? `完整练过：${h(date(model.completion.lastCompletedAt))}`
      : `首次完整练过：${h(date(model.completion.firstCompletedAt))}<br />上次完整练过：${h(date(model.completion.lastCompletedAt))}`
    : '';
  const attemptDates = model.selected
    ? date(model.selected.startedAt) === date(model.selected.lastAt)
      ? `本次记录：${h(date(model.selected.lastAt))}`
      : `开始：${h(date(model.selected.startedAt))} · 最近保存：${h(date(model.selected.lastAt))}`
    : '';
  const button = (action, label, className = 'secondary-button', id = '', ariaLabel = '') =>
    `<button type="button"${id ? ` id="${id}"` : ''}${ariaLabel ? ` aria-label="${h(ariaLabel)}"` : ''} class="${className}" data-action="course-review-${action}" ${owner}>${label}</button>`;
  const selection = model.selected
    ? `<div class="course-review-picker"><label for="course-review-attempt">选择保留的学习记录</label><select id="course-review-attempt" class="text-input" ${owner} aria-controls="course-review-record">${model.attempts.map((attempt, index) => `<option value="${h(attempt.id)}"${attempt.id === model.selected.id ? ' selected' : ''}>${h(date(attempt.lastAt))} · ${states[attempt.status]} · 记录 ${index + 1}</option>`).join('')}</select><p>当前保留这课 ${model.attempts.length} 次有内容的记录。全档案最多保留最近 50 次学习明细。</p></div>`
    : '';
  const summary = model.summary
    ? `<dl class="course-review-stats"><div><dt>确认过的页面</dt><dd>${model.summary.confirmedPages} <span>/ ${model.totalPages}</span></dd></div><div><dt>确认过的活动</dt><dd>${model.summary.answeredActivities} <span>/ ${model.totalActivities}</span></dd></div><div><dt>看过的词卡</dt><dd>${model.summary.shownWords} <span>/ ${model.totalWords}</span></dd></div><div><dt>提示或调整的活动</dt><dd>${model.summary.supportedActivities}</dd></div></dl>`
    : '';
  const overview = summary
    ? `<details class="course-review-overview"${summaryExpanded ? ' open' : ''}><summary id="course-review-overview-toggle">这次记录摘要 · ${model.summary.confirmedPages} / ${model.totalPages} 页已确认</summary>${summary}</details>`
    : '';
  const loading =
    phase === 'loading'
      ? '<p id="course-review-load-status" class="course-review-load-status" role="status">正在读取这课的活动中文说明…</p>'
      : phase === 'error'
        ? `<div class="course-review-load-status" role="status"><p>活动中文说明暂时没有打开，已保存的记录仍可查看。</p>${button('retry', '重新读取活动说明', 'secondary-button', 'course-review-retry')}</div>`
        : '';
  const records = model.selected
    ? `<section id="course-review-record" class="course-review-record" aria-labelledby="course-review-record-title"><h3 id="course-review-record-title">${states[model.selected.status]}</h3><p class="course-review-date">${attemptDates}</p>${overview}<p id="course-review-count" class="course-review-count" role="status" aria-live="polite" tabindex="-1">活动记录 ${result.start}–${result.end} / ${result.total} · 第 ${result.page} / ${result.pageCount} 页</p>${result.rows.length ? `<ol class="course-review-rounds" start="${result.start}">${result.rows.map((row) => `<li data-course-review-step="${h(row.stepId)}" data-confirmed="${row.answered}"><div class="course-review-round-heading"><span>课程第 ${row.pageNumber} 页 · ${kinds[row.kind]}</span><span>${row.answered ? '已确认' : '尚未确认'}</span></div><h4>${h(row.title)}</h4><p>${row.answered ? h(responses[row.responseKind] ?? '已确认这一页') + (row.selectedMeaning ? `：<strong>${h(row.selectedMeaning)}</strong>` : '。') : '保留了这页的学习记录，可以继续完成。'}</p>${row.support.length ? `<ul class="course-review-support" aria-label="这页使用过的帮助与调整">${row.support.map((item) => `<li>${h(item)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>` : '<p>这次保留了词卡展示记录，尚无可显示的活动明细。</p>'}${result.pageCount > 1 ? `<nav class="course-pagination" aria-label="课程学习回顾翻页"><button type="button" id="course-review-previous" class="secondary-button" data-action="course-review-page" data-page="${result.page - 1}" ${owner}${result.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${result.page} / ${result.pageCount} 页</span><button type="button" id="course-review-next" class="secondary-button" data-action="course-review-page" data-page="${result.page + 1}" ${owner}${result.page === result.pageCount ? ' disabled' : ''}>下一页</button></nav>` : ''}<p class="course-review-note">表达回顾显示已确认结果对应的中文意思；未确认的输入不保存。提示、朗读和澄清描述当时的操作。续学使用这课的最新进度。</p></section>`
    : `<section class="course-review-empty"><h3>${model.completion ? '完整完成日期仍保留' : '还没有这课的学习记录'}</h3><p>${model.completion ? '当前没有这课可显示的活动明细。全档案只保留最近 50 次学习明细，已有完成日期继续保留。' : '开始课程并保存后，就能在这里回看确认过的活动。'}</p></section>`;
  return `<div class="course-review-top"><span class="eyebrow">课程学习回顾 · ${model.type === 'application' ? '综合应用' : '教学'}</span>${button('close', symbol(icon, 'close'), 'icon-button', 'course-review-close', '关闭课程学习回顾')}</div><h2 id="course-review-title" tabindex="-1">${h(model.title)}</h2>${completionDates ? `<p class="course-review-completion">${completionDates}</p>` : ''}${selection}${loading}${records}<div class="course-review-actions">${button('preview', `预览词句 ${symbol(icon, 'book')}`, 'secondary-button', 'course-review-preview')}${button('words', '查找这课已教词', 'ghost-button', 'course-review-words')}${button('start', `${h(model.actionLabel)} ${symbol(icon, 'arrow')}`, 'primary-button', 'course-review-start')}</div>`;
}

/** The dialog reads saved facts; every learning action remains owned by the existing host flow. */
export function createCourseReviewController({
  getProgress,
  getProfileId,
  getReturnFocus,
  getTime = Date.now,
  onStart,
  onPreview,
  onWords,
  onClose,
  loadContent = loadUnit,
  openDialog,
  closeDialog,
  icon,
} = {}) {
  let session = null;
  let generation = 0;
  let origin = null;
  let originId = null;
  const $ = (id) => globalThis.document?.getElementById(id);
  const dialog = () => $('course-review-dialog');
  const owner = () => getProfileId?.() ?? null;
  const focus = (node) => {
    if (
      node?.focus &&
      node.isConnected !== false &&
      !node.disabled &&
      (!node.getClientRects || node.getClientRects().length)
    )
      node.focus({ preventScroll: true });
  };
  function originNode() {
    const node = origin?.isConnected ? origin : originId ? $(originId) : null;
    return node && !node.disabled && (!node.getClientRects || node.getClientRects().length)
      ? node
      : (getReturnFocus?.() ?? $('course-footprints-search') ?? $('main-view'));
  }
  function cancel({ restore = true, close = true, notify = true } = {}) {
    if (!session) return false;
    session = null;
    generation++;
    const node = dialog();
    if (close && node?.open) {
      if (closeDialog) closeDialog(node);
      else node.close?.();
    }
    if (node) {
      node.innerHTML = '';
      node.dataset.stage = 'closed';
      node.dataset.unitId = '';
      node.dataset.profileId = '';
    }
    if (notify) onClose?.();
    if (restore) focus(originNode());
    return true;
  }
  function valid() {
    if (!session) return false;
    if (session.owner !== owner()) {
      cancel({ restore: false });
      return false;
    }
    return true;
  }
  function updateModel() {
    const previousId = session.model.selected?.id;
    session.model = getCourseReview(getProgress?.(), session.id, {
      now: getTime(),
      attemptId: previousId,
    });
    if (session.model.selected?.id !== previousId) session.page = 1;
    session.page = getCourseReviewPage(session.model, session.content, session.page).page;
  }
  function render(focusId = null) {
    const node = dialog();
    if (!node || !session) return;
    const active = globalThis.document?.activeElement;
    const previousFocusId = node.contains?.(active) ? active?.id : null;
    const scrollTop = node.scrollTop;
    session.summaryExpanded =
      node.querySelector?.('.course-review-overview')?.open ?? session.summaryExpanded;
    node.dataset.stage = session.phase;
    node.dataset.unitId = session.id;
    node.dataset.profileId = session.owner;
    node.innerHTML = renderCourseReview(session.model, {
      content: session.content,
      phase: session.phase,
      page: session.page,
      profileId: session.owner,
      summaryExpanded: session.summaryExpanded,
      icon,
    });
    node.scrollTop = scrollTop;
    if (focusId || previousFocusId) focus($(focusId || previousFocusId) ?? $('course-review-title'));
  }
  async function load() {
    if (!valid()) return false;
    if (!session.model.selected) {
      session.phase = 'ready';
      render();
      return true;
    }
    const token = ++generation;
    session.token = token;
    session.phase = 'loading';
    render();
    try {
      const content = await loadContent(session.id);
      if (!session || session.token !== token || !valid()) return false;
      if (!validateUnitContent(content, session.id).ok) throw new Error('course-review-content-mismatch');
      session.content = content;
      session.phase = 'ready';
      updateModel();
      render();
      return true;
    } catch {
      if (!session || session.token !== token || !valid()) return false;
      session.phase = 'error';
      updateModel();
      render();
      return false;
    }
  }
  async function open(id, button) {
    if (!getUnitMetadata(id) || !dialog() || button?.disabled || button?.isConnected === false) return false;
    if (session) cancel({ restore: false, notify: false });
    origin = button ?? globalThis.document?.activeElement;
    originId = origin?.id ?? null;
    session = {
      token: ++generation,
      id,
      owner: owner(),
      phase: 'ready',
      model: getCourseReview(getProgress?.(), id, { now: getTime() }),
      content: null,
      page: 1,
      summaryExpanded: false,
    };
    render();
    if (!dialog().open) {
      if (openDialog) openDialog(dialog());
      else dialog().showModal?.();
    }
    focus($('course-review-title'));
    return load();
  }
  function refresh() {
    if (!valid()) return false;
    const before = JSON.stringify(session.model);
    updateModel();
    if (JSON.stringify(session.model) !== before) render();
    if (session.model.selected && !session.content && session.phase === 'ready') void load();
    return true;
  }
  function accepts(button) {
    return (
      button?.disabled !== true &&
      button?.isConnected !== false &&
      (!button?.dataset?.courseReviewProfile || button.dataset.courseReviewProfile === owner()) &&
      (!session || !button?.dataset?.courseReviewUnit || button.dataset.courseReviewUnit === session.id)
    );
  }
  function handleAction(action, button) {
    if (!accepts(button)) return false;
    if (action === 'course-review-open') {
      void open(button?.dataset?.unit, button);
      return true;
    }
    if (!valid()) return false;
    if (action === 'course-review-close') return cancel();
    if (action === 'course-review-retry') {
      void load();
      return true;
    }
    refresh();
    if (action === 'course-review-page') {
      const page = Number(button?.dataset?.page);
      if (!Number.isSafeInteger(page) || page < 1) return false;
      session.page = getCourseReviewPage(session.model, session.content, page).page;
      render('course-review-count');
      $('course-review-count')?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      return true;
    }
    if (['course-review-start', 'course-review-preview', 'course-review-words'].includes(action)) {
      const { id, owner: profileId } = session;
      cancel({ restore: false });
      const callback =
        action === 'course-review-start' ? onStart : action === 'course-review-words' ? onWords : onPreview;
      void callback?.(id, profileId, originNode());
      return true;
    }
    return false;
  }
  function handleChange(event) {
    const control = event?.target;
    if (control?.id !== 'course-review-attempt' || !accepts(control) || !valid()) return false;
    const next = getCourseReview(getProgress?.(), session.id, { now: getTime(), attemptId: control.value });
    if (!next.attempts.some((attempt) => attempt.id === control.value)) return refresh();
    session.model = next;
    session.page = 1;
    render('course-review-attempt');
    return true;
  }
  return {
    open,
    cancel,
    refresh,
    handleAction,
    handleChange,
    onClosed: () => (dialog()?.open ? false : cancel({ close: false })),
    isActive: () => Boolean(session),
  };
}
