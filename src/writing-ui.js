import { WRITING_TASKS } from './writing-catalogue.js';
import { STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { loadWritingTask } from './writing-content.js';
import {
  getWritingTaskStates,
  getWritingHistory,
  getWritingContinuation,
  MAX_WRITING_TEXT,
} from './writing-state.js';
import { escapeHtml as h } from './html.js';

const date = (at) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));
const key = (value) => (typeof value === 'string' ? value.normalize('NFKC').toLowerCase().trim() : '');
export function getWritingPageModel(progress, options = {}) {
  const states = getWritingTaskStates(progress, options.now ?? Date.now());
  const stage = /^[1-5]$/u.test(String(options.stage)) ? Number(options.stage) : 'all';
  const filter = ['unfinished', 'completed', 'again'].includes(options.filter) ? options.filter : 'all';
  const view = options.view === 'records' ? 'records' : 'tasks';
  const query = typeof options.query === 'string' ? options.query.slice(0, 100) : '';
  const matches = (task, record) => {
    const haystack = key(
      [
        task.title,
        task.groupTitle,
        ...task.words.flatMap((word) => [word.english, word.translation]),
        ...(record ? [record.firstText, record.revisedText] : []),
      ].join(' '),
    );
    return (
      (stage === 'all' || task.stageNumber === stage) &&
      haystack.includes(key(query)) &&
      (filter === 'all' ||
        (filter === 'unfinished' && (record ? !record.completed : task.continuation)) ||
        (filter === 'completed' && (record ? record.completed : task.completed)) ||
        (filter === 'again' &&
          (record ? record.completed && Object.values(record.checks).includes('again') : task.needsPractice)))
    );
  };
  const byId = new Map(states.tasks.map((task) => [task.id, task]));
  const rows =
    view === 'records'
      ? states.records
          .map((record) => ({ task: byId.get(record.taskId), record }))
          .filter(({ task, record }) => matches(task, record))
      : states.tasks.filter((task) => matches(task)).map((task) => ({ task, record: null }));
  const pageCount = Math.max(1, Math.ceil(rows.length / 12));
  const page = Number.isInteger(options.page) ? Math.max(1, Math.min(options.page, pageCount)) : 1;
  return {
    stage,
    filter,
    view,
    query,
    rows: rows.slice((page - 1) * 12, page * 12),
    matchCount: rows.length,
    page,
    pageCount,
    completedCount: states.tasks.filter((task) => task.completed).length,
    retainedCount: states.records.length,
    unfinishedCount: states.tasks.filter((task) => task.continuation).length,
  };
}
export function renderWritingEntry(owner) {
  return `<aside class="scenario-entry writing-entry"><div><span class="eyebrow">20个场景 · 60个表达任务</span><h2>把想说的意思写成自己的英语</h2><p>先试写，再看双语参考、修改和自查；保存两稿，随时续写或再练。</p></div><button type="button" id="writing-browse" class="secondary-button" data-action="writing-browse" data-writing-owner="${h(owner)}">进入情境表达训练</button></aside>`;
}
export function renderWritingResults(progress, options = {}) {
  const model = getWritingPageModel(progress, options),
    owner = `data-writing-owner="${h(options.owner ?? '')}"`;
  return `<p id="writing-count" class="notebook-result-count" role="status" aria-live="polite">已完成自查 ${model.completedCount} / 60 项任务 · 当前保留 ${model.retainedCount} 次练习；找到 ${model.matchCount} ${model.view === 'records' ? '条记录' : '项任务'} · 第 ${model.page} / ${model.pageCount} 页</p><div class="writing-task-grid">${
    model.rows.length
      ? model.rows
          .map(({ task, record }) => {
            const pending = task.continuation;
            return `<article class="writing-task-card" data-writing-task="${h(task.id)}"><span class="eyebrow">阶段 ${task.stageNumber} · ${h(task.groupTitle)}</span><h2>${h(task.title)}</h2><p>${record ? `${h(date(record.lastAt))} · ${record.completed ? '已完成自查' : record.examplesSeen ? '已看参考，待自查' : '草稿已保存'}` : pending ? (pending.examplesSeen ? '这次已看参考，可以继续修改和自查。' : '这次已有草稿，可以接着写。') : task.completed ? '这项任务已经练过，可以再试一轮。' : '先试写自己的意思，再看参考。'}</p>${record ? `<p class="writing-record-preview" lang="en">${h((record.revisedText || record.firstText).slice(0, 100))}</p>` : ''}${task.needsPractice && !record ? '<p class="writing-again-note">最近一次自查有内容还想再练。</p>' : ''}<div class="writing-card-actions">${record ? `<button type="button" id="writing-record-${h(record.id)}" class="secondary-button" data-action="writing-record" data-record="${h(record.id)}" data-task="${h(task.id)}" ${owner}>查看这次记录</button>` : `<button type="button" id="writing-open-${h(task.id)}" class="secondary-button" data-action="writing-open" data-task="${h(task.id)}" ${owner}>${pending ? '继续这次练习' : task.completed ? '再练这项任务' : '开始这项任务'}</button>${task.latest ? `<button type="button" id="writing-latest-${h(task.id)}" class="ghost-button" data-action="writing-record" data-record="${h(task.latest.id)}" data-task="${h(task.id)}" ${owner}>查看最近记录</button>` : ''}`}</div></article>`;
          })
          .join('')
      : '<p class="empty-state">这个范围暂时没有任务或保留记录，可以调整阶段、状态或查找文字。</p>'
  }</div>${model.pageCount > 1 ? `<div class="writing-pagination"><button type="button" id="writing-page-prev" class="ghost-button" data-action="writing-page" data-page="${model.page - 1}" ${owner}${model.page === 1 ? ' disabled' : ''}>上一页</button><button type="button" id="writing-page-next" class="ghost-button" data-action="writing-page" data-page="${model.page + 1}" ${owner}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></div>` : ''}`;
}
export function renderWritingPage(progress, options = {}) {
  const model = getWritingPageModel(progress, options),
    owner = h(options.owner ?? '');
  return `<section id="writing-view" data-writing-owner="${owner}"><div class="page-intro"><span class="eyebrow">ENGLISH FOR YOUR OWN MESSAGE</span><h1 id="writing-page-title" tabindex="-1">先写自己的意思，<span>再把表达说清楚。</span></h1><p class="intro-copy">20个生活场景，60个表达任务。保留第一稿和修改稿，按这次任务的目标自查，再回看相关词卡或课程。</p><button type="button" id="writing-back" class="ghost-button" data-action="writing-back" data-writing-owner="${owner}">回到分阶段课程</button></div><div class="writing-tools"><label for="writing-search">查找场景、任务或保留文字<input id="writing-search" class="text-input" type="search" value="${h(model.query)}" maxlength="100" autocomplete="off" /></label><label for="writing-stage">学习阶段<select id="writing-stage"><option value="all"${model.stage === 'all' ? ' selected' : ''}>全部阶段</option>${STAGE_ASSESSMENTS.map((stage) => `<option value="${stage.number}"${stage.number === model.stage ? ' selected' : ''}>阶段 ${stage.number} · ${h(stage.title)}</option>`).join('')}</select></label><label for="writing-filter">查看状态<select id="writing-filter">${[
    ['all', '全部'],
    ['unfinished', '已保存未完成'],
    ['completed', '已完成自查'],
    ['again', '还想再练'],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}"${model.filter === value ? ' selected' : ''}>${label}</option>`,
    )
    .join(
      '',
    )}</select></label></div><div class="writing-view-switch" role="group" aria-label="选择任务或记录">${[
    ['tasks', '表达任务'],
    ['records', '练习记录'],
  ]
    .map(
      ([value, label]) =>
        `<button type="button" id="writing-view-${value}" class="filter-chip" data-action="writing-view" data-view="${value}" data-writing-owner="${owner}" aria-pressed="${model.view === value}">${label}</button>`,
    )
    .join(
      '',
    )}</div><div id="writing-results">${renderWritingResults(progress, options)}</div><p class="foundation-note">自查记录这次表达的练习情况。最多保留最近120次练习文字，任务完成数量分别保存；导出学习备份可带走当前记录。</p></section>`;
}

export function createWritingController({
  getSave,
  getProfileId,
  onProgress,
  onChange,
  onExpose,
  onCourse,
  onSource,
  getReturnFocus,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
  loadContent = loadWritingTask,
} = {}) {
  let session = null,
    generation = 0;
  const $ = (id) => document.getElementById(id),
    dialog = () => $('writing-dialog');
  const owns = () => session?.owner === getProfileId();
  const progress = () => getSave().scenarioWriting;
  const button = (action, label, extra = '', disabled = false) =>
    `<button type="button" id="writing-${action}-${session.token}${extra ? '-' + h(extra) : ''}" class="${['reference', 'finish', 'retry'].includes(action) ? 'primary-button' : 'ghost-button'}" data-action="writing-practice-${action}" data-writing-token="${session.token}" data-writing-owner="${h(session.owner)}"${extra ? ` data-value="${h(extra)}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;
  function capture() {
    const input = $('writing-draft');
    if (!input || !owns() || session.readOnly) return;
    if (session.base?.examplesSeen) session.revised = input.value.slice(0, MAX_WRITING_TEXT);
    else session.first = input.value.slice(0, MAX_WRITING_TEXT);
  }
  function references() {
    return `<section class="writing-reference"><h3>参考表达</h3><div class="writing-keywords">${session.content.words.map((word) => `<span data-writing-word="${h(word.id)}"><strong lang="en">${h(word.english)}</strong> ${h(word.translation)}</span>`).join('')}</div>${session.content.examples.map((example, index) => `<article><p lang="en">${h(example.english)}</p><p>${h(example.translation)}</p>${button('listen', '听这句参考', String(index))}</article>`).join('')}</section>`;
  }
  function observe() {
    if (!owns() || !dialog().open) return;
    const box = dialog().getBoundingClientRect();
    const ids = [...dialog().querySelectorAll('[data-writing-word]')]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom > Math.max(0, box.top) &&
          rect.top < Math.min(innerHeight, box.bottom)
        );
      })
      .map((node) => node.dataset.writingWord);
    if (ids.length) onExpose?.(ids, session.owner);
  }
  function render() {
    if (!owns()) return;
    dialog().dataset.stage = session.phase;
    dialog().dataset.task = session.meta.id;
    const saved = session.base;
    let body;
    if (session.phase === 'loading') body = '<p role="status">正在加载这个表达任务…</p>';
    else if (session.phase === 'error')
      body = `<p role="alert">${h(session.message)}</p>${button('reload', '重新加载任务')}`;
    else if (session.phase === 'conflict')
      body = `<p role="alert">这次练习已在其他页面更新。可以复制下面的文字，再关闭并从记录重新进入。</p><h3>刚才的第一稿</h3><p class="writing-own-text" lang="en">${h(session.first)}</p><h3>刚才的修改稿</h3><p class="writing-own-text" lang="en">${h(session.revised)}</p>${button('close', '关闭并看最新记录')}`;
    else if (session.phase === 'record') {
      const canResume =
        !saved.completed && getWritingContinuation(progress(), session.meta.id)?.id === saved.id;
      body = `<p class="writing-record-date">${h(date(saved.lastAt))} · ${saved.completed ? '已完成这次自查' : '这次尚未完成'}</p><section class="writing-comparison"><article><h3>第一稿</h3><p class="writing-own-text" lang="en">${h(saved.firstText)}</p></article><article><h3>修改稿</h3><p class="writing-own-text" lang="en">${h(saved.revisedText || '还没有保存修改稿。')}</p>${saved.examplesSeen && saved.firstText === saved.revisedText ? '<p class="foundation-note">这次保留了原来的表达。</p>' : ''}</article></section>${saved.examplesSeen ? `<h3>这次的自查</h3><ul class="writing-check-results">${session.content.checks.map((check) => `<li>${h(check.label)}：${saved.checks[check.id] === 'yes' ? '本次已经做到' : saved.checks[check.id] === 'again' ? '还想再练' : '尚未确认'}</li>`).join('')}</ul>${references()}` : '<p>这次还没有打开参考表达，可以从原草稿继续。</p>'}<div class="writing-result-actions">${canResume ? button('resume', '继续这次练习') : ''}${button('replay', '重新练一次')}${button('source', '回看相关原词卡')}${button('course', '学习相关课程')}${button('close', '回到任务与记录')}</div>`;
    } else {
      const comparing = Boolean(saved?.examplesSeen),
        pending = session.saveState === 'pending';
      const draft = comparing ? session.revised : session.first;
      body = `<div class="writing-situation"><h3>这次要表达的意思</h3><p>${h(session.content.situation)}</p><ul>${session.content.checks.map((check) => `<li>${h(check.label)}</li>`).join('')}</ul></div>${comparing ? references() + `<details class="writing-first-draft"><summary>回看自己的第一稿</summary><p class="writing-own-text" lang="en">${h(session.first)}</p></details>` : '<p>先用自己的英语试写一句或几句，再打开参考。</p>'}<label class="writing-draft-label" for="writing-draft">${comparing ? '修改自己的表达，也可以保留原来的写法' : '自己的第一稿'}</label><textarea id="writing-draft" class="text-input" lang="en" maxlength="400" rows="5" autocomplete="off" spellcheck="false"${pending ? ' disabled' : ''}>${h(draft)}</textarea>${
        comparing
          ? `<section class="writing-self-check"><h3>对照这次任务，自查三项</h3>${session.content.checks
              .map(
                (check) =>
                  `<fieldset><legend>${h(check.label)}</legend><div>${[
                    ['yes', '本次已经做到'],
                    ['again', '还想再练'],
                  ]
                    .map(
                      ([value, label]) =>
                        `<button type="button" id="writing-check-${session.token}-${check.id}-${value}" class="filter-chip" data-action="writing-practice-check" data-writing-token="${session.token}" data-writing-owner="${h(session.owner)}" data-check="${check.id}" data-value="${value}" aria-pressed="${session.checks[check.id] === value}"${pending ? ' disabled' : ''}>${label}</button>`,
                    )
                    .join('')}</div></fieldset>`,
              )
              .join('')}</section>`
          : ''
      }<p id="writing-save-status" role="status">${h(session.message || (pending ? '正在保存这次练习…' : session.saveState === 'failed' ? '这次暂未保存，文字仍在。可以重试保存。' : saved ? '已保存的文字可以在稍后继续，新的修改需要再保存。' : '这次还没有保存。保存后可从任务或记录续写。'))}</p><div class="writing-edit-actions">${session.saveState === 'failed' ? button('retry', '重试保存') : `${button('save', comparing ? '保存修改与当前自查' : '保存这次草稿', '', pending)}${button(comparing ? 'finish' : 'reference', comparing ? '保存并完成这次自查' : '保存并看参考', '', pending)}`}${button('listen-own', '听自己的表达', '', pending)}</div>`;
    }
    dialog().innerHTML = `<div class="foundation-shell writing-shell"><header class="writing-header"><div><span class="eyebrow">阶段 ${session.meta.stageNumber} · ${h(session.meta.groupTitle)}</span><h2 id="writing-title" tabindex="-1">${h(session.meta.title)}</h2></div>${button('close', '关闭', '', session.saveState === 'pending')}</header>${body}</div>`;
    observe();
  }
  function cancel({ restore = true, force = false } = {}) {
    if (!session) return;
    if (session.saveState === 'pending' && !force) return false;
    const closing = session,
      origin = $(closing.originId) || getReturnFocus?.();
    session = null;
    generation++;
    stopSpeaking?.();
    if (dialog().open) closeDialog(dialog());
    if (restore && closing.owner === getProfileId()) origin?.focus({ preventScroll: true });
  }
  function selected(id, mode) {
    return mode.restart
      ? null
      : mode.recordId
        ? (getWritingHistory(progress()).find(
            (attempt) => attempt.id === mode.recordId && attempt.taskId === id,
          ) ?? null)
        : getWritingContinuation(progress(), id);
  }
  async function open(id, origin, mode = {}) {
    const meta = WRITING_TASKS.find((task) => task.id === id);
    if (!meta || (document.querySelector('dialog[open]') && !dialog().open)) return false;
    const intended = selected(id, mode),
      owner = getProfileId(),
      originId = origin?.id || session?.originId;
    cancel({ restore: false });
    const token = ++generation;
    session = {
      token,
      owner,
      originId,
      meta,
      mode,
      phase: 'loading',
      base: null,
      first: '',
      revised: '',
      checks: {},
      saveState: 'idle',
      readOnly: Boolean(mode.recordId),
      createdAt: Date.now(),
    };
    render();
    openDialog(dialog());
    $('writing-title')?.focus({ preventScroll: true });
    try {
      const content = await loadContent(id);
      if (!session || session.token !== token || !owns()) return false;
      const record = selected(id, mode);
      if (record?.id !== intended?.id || (mode.recordId && !record))
        throw new Error('这次记录已更新，请从当前记录重新进入。');
      session.content = content;
      session.base = record;
      session.first = record?.firstText ?? '';
      session.revised = record?.revisedText ?? '';
      session.checks = { ...record?.checks };
      session.phase = mode.recordId ? 'record' : 'editing';
      render();
      dialog().scrollTop = 0;
      $(mode.recordId ? 'writing-title' : 'writing-draft')?.focus({ preventScroll: true });
      return true;
    } catch (error) {
      if (!session || session.token !== token || !owns()) return false;
      session.phase = 'error';
      session.message = error.message;
      render();
      return false;
    }
  }
  async function save(kind) {
    if (!owns() || session.phase !== 'editing' || session.readOnly || session.saveState === 'pending') return;
    capture();
    session.message = '';
    const comparing = Boolean(session.base?.examplesSeen);
    if (!(comparing ? session.revised : session.first).trim()) {
      session.message = '先写下想表达的意思，再保存。';
      render();
      $('writing-draft')?.focus();
      return;
    }
    if (
      kind === 'finish' &&
      session.content.checks.some((check) => !['yes', 'again'].includes(session.checks[check.id]))
    ) {
      session.message = '请先为三项任务目标选择自己的自查结果。';
      render();
      return;
    }
    const at = Math.max(Date.now(), session.base?.lastAt ?? 0, session.createdAt);
    const snapshot = session.pending || {
      id: session.base?.id ?? globalThis.crypto.randomUUID(),
      taskId: session.meta.id,
      startedAt: session.base?.startedAt ?? session.createdAt,
      lastAt: at,
      endedAt: kind === 'finish' ? at : null,
      revision: (session.base?.revision ?? 0) + 1,
      completed: kind === 'finish',
      firstText: session.first,
      revisedText: comparing ? session.revised : kind === 'reference' ? session.first : '',
      examplesSeen: comparing || kind === 'reference',
      checks: comparing ? { ...session.checks } : {},
    };
    session.pending = snapshot;
    session.saveState = 'pending';
    render();
    const token = session.token,
      owner = session.owner;
    let result;
    try {
      result = await onProgress(snapshot, owner);
    } catch {
      result = { ok: false };
    }
    if (!session || session.token !== token || !owns()) return;
    if (result?.error === 'writing-updated') {
      session.phase = 'conflict';
      session.saveState = 'idle';
      session.pending = null;
      render();
      onChange?.();
      return;
    }
    if (result === false || result?.ok === false) {
      session.saveState = 'failed';
      render();
      return;
    }
    session.base = snapshot;
    session.pending = null;
    session.saveState = 'saved';
    session.first = snapshot.firstText;
    session.revised = snapshot.revisedText;
    session.checks = { ...snapshot.checks };
    session.readOnly = snapshot.completed;
    session.phase = snapshot.completed ? 'record' : 'editing';
    render();
    if (kind === 'reference' || snapshot.completed) {
      dialog().scrollTop = 0;
      $('writing-title')?.focus({ preventScroll: true });
      observe();
    } else $('writing-draft')?.focus({ preventScroll: true });
    onChange?.();
  }
  function handleAction(action, node) {
    if (
      !owns() ||
      !dialog().open ||
      !dialog().contains(node) ||
      $(node.id) !== node ||
      node.dataset.writingToken !== String(session.token) ||
      node.dataset.writingOwner !== session.owner
    )
      return;
    const verb = action.slice('writing-practice-'.length);
    if (verb === 'close') {
      cancel();
      return;
    }
    if (verb === 'reload') {
      void open(session.meta.id, { id: session.originId }, session.mode);
      return;
    }
    if (verb === 'replay' && session.phase === 'record') {
      void open(session.meta.id, { id: session.originId }, { restart: true });
      return;
    }
    if (verb === 'resume' && session.phase === 'record') {
      if (getWritingContinuation(progress(), session.meta.id)?.id === session.base.id)
        void open(session.meta.id, { id: session.originId });
      else toast?.('当前续写记录已更新，请从任务列表重新进入。');
      return;
    }
    if (['source', 'course'].includes(verb) && session.phase === 'record') {
      const target = session.meta.sourceUnitId,
        origin = $(session.originId) || getReturnFocus?.();
      cancel({ restore: false });
      if (verb === 'source') onSource?.(target, origin);
      else onCourse?.(target, origin);
      return;
    }
    if (verb === 'listen' && session.base?.examplesSeen) {
      const example = session.content.examples[Number(node.dataset.value)];
      if (example) speak?.(example.english);
      return;
    }
    if (session.phase !== 'editing') return;
    if (verb === 'listen-own') {
      capture();
      const draft = session.base?.examplesSeen ? session.revised : session.first;
      if (draft.trim()) speak?.(draft);
      return;
    }
    if (
      verb === 'check' &&
      session.base?.examplesSeen &&
      session.saveState !== 'pending' &&
      session.content.checks.some((check) => check.id === node.dataset.check) &&
      ['yes', 'again'].includes(node.dataset.value)
    ) {
      capture();
      session.checks[node.dataset.check] = node.dataset.value;
      if (session.saveState === 'failed') {
        session.pending = null;
        session.saveState = 'idle';
      }
      render();
      $(node.id)?.focus({ preventScroll: true });
      return;
    }
    if (['save', 'reference', 'finish'].includes(verb)) void save(verb);
    else if (verb === 'retry') void save('retry');
  }
  function handleInput(node) {
    if (
      !owns() ||
      session.phase !== 'editing' ||
      node !== $('writing-draft') ||
      session.saveState === 'pending'
    )
      return false;
    capture();
    if (session.saveState === 'failed') {
      session.pending = null;
      session.saveState = 'idle';
    }
    session.message = '当前修改还没有保存。';
    const status = $('writing-save-status');
    if (status) status.textContent = session.message;
    return true;
  }
  return {
    open,
    cancel,
    handleAction,
    handleInput,
    observe,
    isActive: () => Boolean(session),
    onClosed: () => {
      if (session && !dialog().open) cancel({ force: true });
    },
  };
}
