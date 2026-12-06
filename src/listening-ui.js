import { LISTENING_TRACKS } from './listening-catalogue.js';
import { STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { loadListeningTrack } from './listening-content.js';
import {
  getListeningTrackStates,
  getListeningContinuation,
  getListeningScore,
  hasListeningUpdate,
} from './listening-state.js';
import { escapeHtml as h } from './html.js';

const date = (at) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));
const normalized = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .trim();
export function getListeningPageModel(progress, options = {}) {
  const model = getListeningTrackStates(progress, options.now ?? Date.now());
  const stage = /^[1-5]$/u.test(String(options.stage)) ? Number(options.stage) : 'all';
  const filter = ['unfinished', 'completed', 'again'].includes(options.filter) ? options.filter : 'all';
  const view = options.view === 'records' ? 'records' : 'tracks',
    query = typeof options.query === 'string' ? options.query.slice(0, 100) : '';
  const matches = (track, record) =>
    (stage === 'all' || track.stageNumber === stage) &&
    normalized(track.title + ' ' + track.groupTitle).includes(normalized(query)) &&
    (filter === 'all' ||
      (filter === 'unfinished' && (record ? !record.completed : track.continuation)) ||
      (filter === 'completed' && (record ? record.completed : track.completed)) ||
      (filter === 'again' &&
        (record ? record.completed && getListeningScore(record).correct < 3 : track.needsPractice)));
  const byId = new Map(model.tracks.map((track) => [track.id, track]));
  const rows =
    view === 'records'
      ? model.records
          .map((record) => ({ track: byId.get(record.trackId), record }))
          .filter(({ track, record }) => matches(track, record))
      : model.tracks.filter((track) => matches(track)).map((track) => ({ track, record: null }));
  const pageCount = Math.max(1, Math.ceil(rows.length / 12)),
    page = Number.isInteger(options.page) ? Math.max(1, Math.min(options.page, pageCount)) : 1;
  return {
    stage,
    filter,
    view,
    query,
    page,
    pageCount,
    matchCount: rows.length,
    rows: rows.slice((page - 1) * 12, page * 12),
    completedCount: model.tracks.filter((track) => track.completed).length,
    retainedCount: model.records.length,
  };
}
export function renderListeningEntry(owner) {
  return `<aside class="scenario-entry listening-entry"><div><span class="eyebrow">20段场景对话 · 60道理解题</span><h2>听清生活对话里的关键信息</h2><p>先听再选答案，随时展开双语原文；保存续练，完成后逐题回顾。</p></div><button type="button" id="listening-browse" class="secondary-button" data-action="listening-browse" data-listening-owner="${h(owner)}">进入情境听力训练</button></aside>`;
}
export function renderListeningResults(progress, options = {}) {
  const model = getListeningPageModel(progress, options),
    owner = `data-listening-owner="${h(options.owner ?? '')}"`;
  return `<p id="listening-count" class="notebook-result-count" tabindex="-1" role="status">已完成 ${model.completedCount} / 20 个场景 · 保留 ${model.retainedCount} 次练习 · 找到 ${model.matchCount} ${model.view === 'records' ? '条记录' : '个场景'} · 第 ${model.page} / ${model.pageCount} 页</p><div class="writing-task-grid">${
    model.rows.length
      ? model.rows
          .map(({ track, record }) => {
            const item = record || track.latest,
              score = item ? getListeningScore(item) : null;
            return `<article class="writing-task-card" data-listening-track="${h(track.id)}"><span class="eyebrow">阶段 ${track.stageNumber} · ${h(track.groupTitle)}</span><h2>${h(track.title)}</h2><p>${item ? `${record ? h(date(item.lastAt)) + ' · ' : ''}${item.completed ? `这次答对 ${score.correct} / 3 题` : `已确认 ${item.answers.length} / 3 题，可继续原练习`}` : '听一段四句对话，再确认三道理解题。'}</p>${item ? `<p class="listening-support-note">${item.transcriptSeen ? '这次已展开双语原文' : '这次尚未展开双语原文'}</p>` : ''}<div class="writing-card-actions">${record ? `<button type="button" id="listening-record-${h(record.id)}" class="secondary-button" data-action="listening-record" data-record="${h(record.id)}" data-track="${h(track.id)}" ${owner}>查看这次记录</button>` : `<button type="button" id="listening-open-${h(track.id)}" class="secondary-button" data-action="listening-open" data-track="${h(track.id)}" ${owner}>${track.continuation ? '继续这次练习' : track.completed ? '再练这个场景' : '开始听力练习'}</button>${track.latest ? `<button type="button" id="listening-latest-${h(track.id)}" class="ghost-button" data-action="listening-record" data-record="${h(track.latest.id)}" data-track="${h(track.id)}" ${owner}>查看最近记录</button>` : ''}`}</div></article>`;
          })
          .join('')
      : '<p class="empty-state">这个范围暂无场景或记录，可以调整阶段、状态或查找文字。</p>'
  }</div>${model.pageCount > 1 ? `<div class="writing-pagination"><button type="button" id="listening-page-prev" class="ghost-button" data-action="listening-page" data-page="${model.page - 1}" ${owner}${model.page === 1 ? ' disabled' : ''}>上一页</button><button type="button" id="listening-page-next" class="ghost-button" data-action="listening-page" data-page="${model.page + 1}" ${owner}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></div>` : ''}`;
}
export function renderListeningPage(progress, options = {}) {
  const model = getListeningPageModel(progress, options),
    owner = h(options.owner ?? '');
  return `<section id="listening-view" data-listening-owner="${owner}"><div class="page-intro"><span class="eyebrow">LISTEN TO EVERYDAY ENGLISH</span><h1 id="listening-page-title" tabindex="-1">听清一段对话，<span>找到关键信息。</span></h1><p class="intro-copy">20个生活场景，80句双语对话，60道理解题。可以重听，也可以展开文字帮助理解；已确认的答案会随学习档案保存。</p><button type="button" id="listening-back" class="ghost-button" data-action="listening-back" data-listening-owner="${owner}">回到分阶段课程</button></div><div class="writing-tools"><label for="listening-search">查找场景<input id="listening-search" class="text-input" type="search" value="${h(model.query)}" maxlength="100" autocomplete="off" /></label><label for="listening-stage">学习阶段<select id="listening-stage"><option value="all">全部阶段</option>${STAGE_ASSESSMENTS.map((stage) => `<option value="${stage.number}"${model.stage === stage.number ? ' selected' : ''}>阶段 ${stage.number} · ${h(stage.title)}</option>`).join('')}</select></label><label for="listening-filter">查看状态<select id="listening-filter">${[
    ['all', '全部'],
    ['unfinished', '已保存未完成'],
    ['completed', '已完成'],
    ['again', '有题答错'],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}"${model.filter === value ? ' selected' : ''}>${label}</option>`,
    )
    .join(
      '',
    )}</select></label></div><div class="writing-view-switch" role="group" aria-label="选择场景或记录">${[
    ['tracks', '听力场景'],
    ['records', '练习记录'],
  ]
    .map(
      ([value, label]) =>
        `<button type="button" id="listening-view-${value}" class="filter-chip" data-action="listening-view" data-view="${value}" data-listening-owner="${owner}" aria-pressed="${model.view === value}">${label}</button>`,
    )
    .join(
      '',
    )}</div><div id="listening-results">${renderListeningResults(progress, options)}</div><p class="foundation-note">朗读使用当前设备的英文语音及档案语速。没有声音时可展开文字继续；记录保留这次答题和文字帮助情况。最多保留最近80次详细记录，场景完成数量分别保存。</p></section>`;
}

export function createListeningController({
  getSave,
  getProfileId,
  onProgress,
  onChange,
  onSource,
  onCourse,
  getReturnFocus,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
  loadContent = loadListeningTrack,
} = {}) {
  let session = null,
    generation = 0;
  const $ = (id) => document.getElementById(id),
    dialog = () => $('listening-dialog');
  const owns = () => session && session.owner === getProfileId(),
    progress = () => getSave().scenarioListening;
  const focus = (id) => $(id)?.focus({ preventScroll: true });
  function button(action, label, value = '', disabled = false) {
    return `<button type="button" id="listening-${action}-${session.token}${value ? '-' + h(value) : ''}" class="${['confirm', 'retry'].includes(action) ? 'primary-button' : 'ghost-button'}" data-action="listening-practice-${action}" data-listening-token="${session.token}" data-listening-owner="${h(session.owner)}"${value ? ` data-value="${h(value)}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;
  }
  function transcript() {
    return `<section class="listening-transcript"><h3 id="listening-transcript-title" tabindex="-1">对话原文与翻译</h3>${session.content.lines.map((line, index) => `<article><span class="eyebrow">第 ${index + 1} 句 · ${h(line.speaker)}</span><p lang="en">${h(line.english)}</p><p>${h(line.translation)}</p>${button('line', '听这一句', String(index))}</article>`).join('')}</section>`;
  }
  function record() {
    const attempt = session.base,
      score = getListeningScore(attempt);
    const canResume = getListeningContinuation(progress(), session.meta.id)?.id === attempt.id;
    return `<p class="assessment-question-count">${attempt.completed ? `这次答对 ${score.correct} / 3 题` : `这次已确认 ${score.answered} / 3 题`}</p><p>${h(date(attempt.lastAt))} · ${score.withText} 道已确认题目在展开原文后作答</p><p class="listening-support-note">${attempt.transcriptSeen ? '这次曾展开原文；收起文字会保留这项记录。' : '答题时未展开原文。'}${attempt.playbackRequested ? ' 这次有手动朗读请求。' : ' 这次未保存手动朗读请求。'}</p><div class="listening-player">${button('listen', '听完整对话')}${button('stop', '停止朗读')}</div>${
      attempt.completed
        ? `<section class="listening-feedback"><h3>逐题回顾</h3>${session.content.questions
            .map((question, index) => {
              const answer = attempt.answers[index],
                chosen = question.options.find((option) => option.id === answer.optionId),
                correct = question.options.find((option) => option.id === question.correctOptionId),
                line = session.content.lines[question.evidenceLine];
              return `<article><h4>${index + 1}. ${h(question.question)}</h4><p>${answer.optionId === question.correctOptionId ? '答对了' : '这题可以再听一遍'} · 当时${answer.transcriptSeen ? '已展开原文' : '未展开原文'}</p><p>你的选择：${h(chosen.label)}</p><p>参考答案：${h(correct.label)}</p><p>${h(question.explanation)}</p><blockquote lang="en">${h(line.english)}</blockquote>${button('line', '听这题的原句', String(question.evidenceLine))}</article>`;
            })
            .join('')}</section>`
        : '<p>未完成记录在继续答题后统一显示答案与解析。</p>'
    }${attempt.completed || attempt.transcriptSeen ? transcript() : '<p>这次尚未展开原文。继续练习后，可按需要展开双语文字。</p>'}<div class="listening-footer">${canResume ? button('resume', '继续这次练习') : ''}${button('replay', '重新听答三题')}${button('source', '查看相关课程词卡')}${button('course', '学习相关完整课程')}</div><p class="foundation-note">记录描述这次练习过程与答案；查看回顾和重新播放不会改变原成绩。</p>`;
  }
  function render() {
    if (!owns()) return;
    dialog().dataset.stage = session.phase;
    dialog().dataset.track = session.meta.id;
    let body;
    if (session.phase === 'loading') body = '<p role="status">正在加载这个场景的听力对话…</p>';
    else if (session.phase === 'error')
      body = `<p role="alert">${h(session.message)}</p>${button('reload', '重新加载内容')}`;
    else if (session.phase === 'conflict')
      body = '<p role="alert">这次练习已在其他页面更新。请关闭后从当前场景重新进入，查看最新记录。</p>';
    else if (session.phase === 'record') body = record();
    else {
      const count = session.base?.answers.length ?? 0,
        question = session.content.questions[count],
        pending = session.saveState === 'pending';
      body = `<p class="assessment-question-count">第 ${count + 1} / 3 题 · 已确认 ${count} 题</p><p>先听完整对话，再选择关键信息。可以手动重听；想看文字时展开双语原文。</p><div class="listening-player">${button('listen', '听完整对话', '', pending)}${button('stop', '停止朗读')}${button('transcript', session.showText ? '收起双语原文' : '展开双语原文', '', pending)}</div><p class="listening-support-note">${session.base?.transcriptSeen ? '这次已展开原文，后续答案会记录文字帮助。' : '原文暂时遮住，完成后统一查看答案。'}</p>${session.showText ? transcript() : ''}<h3 id="listening-question" tabindex="-1">${h(question.question)}</h3><div class="assessment-options" role="group" aria-labelledby="listening-question">${question.options.map((option) => `<button type="button" id="listening-option-${session.token}-${h(option.id)}" class="assessment-option" data-action="listening-practice-select" data-value="${h(option.id)}" data-listening-token="${session.token}" data-listening-owner="${h(session.owner)}" aria-pressed="${session.selected === option.id}"${pending ? ' disabled' : ''}>${h(option.label)}</button>`).join('')}</div><p id="listening-save-status" role="status">${pending ? '正在保存这次练习…' : session.saveState === 'failed' ? '暂未保存，原选择仍在。请重试保存。' : session.saveState === 'saved' ? '已保存，可以关闭后继续。' : '选择后手动确认，确认过的题目会保存。'}</p><div class="listening-footer">${session.saveState === 'failed' ? button('retry', '重试保存') : button('confirm', count === 2 ? '确认并完成听力练习' : '确认并下一题', '', pending || !session.selected)}</div>`;
    }
    dialog().innerHTML = `<div class="foundation-shell listening-shell"><header class="assessment-header"><div><span class="eyebrow">阶段 ${session.meta.stageNumber} · ${h(session.meta.groupTitle)}</span><h2 id="listening-title" tabindex="-1">${h(session.meta.title)}</h2></div>${button('close', '关闭')}</header>${body}</div>`;
    session.controls = new Map(
      [...dialog().querySelectorAll('button[data-listening-token]')].map((node) => [
        node,
        { id: node.id, action: node.dataset.action, value: node.dataset.value },
      ]),
    );
  }
  function cancel({ restore = true } = {}) {
    if (!session) return;
    const origin = $(session.originId) || getReturnFocus?.(),
      owner = session.owner;
    stopSpeaking?.();
    session = null;
    generation++;
    if (dialog().open) closeDialog(dialog());
    if (restore && owner === getProfileId()) origin?.focus({ preventScroll: true });
  }
  function selected(id, mode) {
    if (mode.restart) return null;
    if (mode.recordId)
      return (
        progress()?.attempts.find(
          (attempt) => attempt.trackId === id && attempt.id === mode.recordId && attempt.lastAt <= Date.now(),
        ) ?? null
      );
    return getListeningContinuation(progress(), id);
  }
  async function open(id, origin, mode = {}) {
    const meta = LISTENING_TRACKS.find((track) => track.id === id);
    if (!meta || (document.querySelector('dialog[open]') && !dialog().open)) return false;
    const intended = selected(id, mode),
      owner = getProfileId(),
      originId = origin?.id || session?.originId;
    cancel({ restore: false });
    const token = ++generation;
    session = {
      meta,
      owner,
      originId,
      token,
      mode,
      phase: 'loading',
      base: null,
      selected: null,
      showText: false,
      playbackRequested: false,
      saveState: 'idle',
      createdAt: Date.now(),
      controls: new Map(),
    };
    render();
    openDialog(dialog());
    focus('listening-title');
    try {
      const content = await loadContent(id);
      if (!owns() || session.token !== token) return false;
      const saved = selected(id, mode);
      if (
        saved?.id !== intended?.id ||
        (saved && hasListeningUpdate(saved, intended)) ||
        (mode.recordId && !saved)
      )
        throw new Error('这次记录已更新，请关闭后从当前列表重新进入。');
      session.content = content;
      session.base = saved;
      session.showText = Boolean(saved?.transcriptSeen);
      session.playbackRequested = Boolean(saved?.playbackRequested);
      session.phase = mode.recordId ? 'record' : 'question';
      render();
      dialog().scrollTop = 0;
      focus(mode.recordId ? 'listening-title' : 'listening-question');
      return true;
    } catch (error) {
      if (!owns() || session.token !== token) return false;
      session.phase = 'error';
      session.message = error.message;
      render();
      return false;
    }
  }
  async function save(kind) {
    if (!owns() || session.phase !== 'question' || session.saveState === 'pending') return;
    if (kind === 'confirm' && !session.selected) return;
    const at = Math.max(Date.now(), session.base?.lastAt ?? 0, session.createdAt);
    const answers = [...(session.base?.answers ?? [])];
    if (kind === 'confirm')
      answers.push({
        questionId: session.content.questions[answers.length].id,
        optionId: session.selected,
        at,
        transcriptSeen: Boolean(session.base?.transcriptSeen),
      });
    const snapshot = session.pending || {
      id: session.base?.id ?? globalThis.crypto.randomUUID(),
      trackId: session.meta.id,
      startedAt: session.base?.startedAt ?? session.createdAt,
      lastAt: at,
      endedAt: answers.length === 3 ? at : null,
      revision: (session.base?.revision ?? 0) + 1,
      completed: answers.length === 3,
      transcriptSeen: Boolean(session.base?.transcriptSeen) || kind === 'transcript',
      playbackRequested: session.playbackRequested,
      answers,
    };
    session.pending = snapshot;
    session.saveState = 'pending';
    const token = session.token,
      owner = session.owner;
    render();
    let result;
    try {
      result = await onProgress(snapshot, owner);
    } catch {
      result = { ok: false };
    }
    if (!owns() || session.token !== token) return;
    if (result?.error === 'listening-updated') {
      session.phase = 'conflict';
      session.pending = null;
      session.saveState = 'idle';
      render();
      onChange?.();
      return;
    }
    if (result === false || result?.ok === false) {
      session.saveState = 'failed';
      render();
      return;
    }
    const advanced = snapshot.answers.length > (session.base?.answers.length ?? 0);
    const revealed = snapshot.transcriptSeen && !session.base?.transcriptSeen;
    session.base = snapshot;
    session.pending = null;
    session.saveState = 'saved';
    if (advanced) session.selected = null;
    if (revealed) session.showText = true;
    if (snapshot.completed) session.phase = 'record';
    render();
    if (snapshot.completed) dialog().scrollTop = 0;
    focus(
      snapshot.completed ? 'listening-title' : revealed ? 'listening-transcript-title' : 'listening-question',
    );
    onChange?.();
  }
  function handleAction(action, node) {
    const binding = session?.controls.get(node);
    if (
      !owns() ||
      !dialog().open ||
      !binding ||
      node.id !== binding.id ||
      action !== binding.action ||
      node.dataset.value !== binding.value ||
      !dialog().contains(node) ||
      $(node.id) !== node ||
      node.dataset.action !== action ||
      node.dataset.listeningToken !== String(session.token) ||
      node.dataset.listeningOwner !== session.owner ||
      node.disabled
    )
      return;
    const verb = action.slice('listening-practice-'.length);
    if (verb === 'close') {
      cancel();
      return;
    }
    if (verb === 'stop') {
      stopSpeaking?.();
      return;
    }
    if (verb === 'reload' && session.phase === 'error') {
      void open(session.meta.id, { id: session.originId }, session.mode);
      return;
    }
    if (session.saveState === 'pending') return;
    if (verb === 'listen' && ['question', 'record'].includes(session.phase)) {
      if (session.phase === 'question') session.playbackRequested = true;
      speak?.(session.content.lines.map((line) => line.english).join(' '));
      return;
    }
    if (verb === 'line' && (session.phase === 'record' || session.showText)) {
      const index = Number(node.dataset.value);
      if (!Number.isInteger(index) || !session.content.lines[index]) return;
      if (session.phase === 'question') session.playbackRequested = true;
      speak?.(session.content.lines[index].english);
      return;
    }
    if (session.phase === 'record') {
      const origin = $(session.originId) || getReturnFocus?.(),
        id = session.meta.id;
      if (verb === 'resume' && getListeningContinuation(progress(), id)?.id === session.base.id)
        void open(id, origin);
      else if (verb === 'replay') void open(id, origin, { restart: true });
      else if (['source', 'course'].includes(verb)) {
        const unit = session.meta.sourceUnitId;
        cancel({ restore: false });
        if (verb === 'source') onSource?.(unit, origin);
        else onCourse?.(unit, origin);
      }
      return;
    }
    if (session.phase !== 'question') return;
    if (
      verb === 'select' &&
      session.content.questions[session.base?.answers.length ?? 0].options.some(
        (option) => option.id === node.dataset.value,
      )
    ) {
      session.selected = node.dataset.value;
      session.pending = null;
      session.saveState = 'idle';
      render();
      focus(node.id);
    } else if (verb === 'transcript') {
      if (session.base?.transcriptSeen) {
        session.showText = !session.showText;
        render();
        focus(node.id);
      } else {
        session.pending = null;
        void save('transcript');
      }
    } else if (verb === 'confirm') void save('confirm');
    else if (verb === 'retry' && session.pending) void save('retry');
  }
  function onClosed() {
    if (session && !dialog().open) cancel({ restore: true });
  }
  return { open, cancel, handleAction, onClosed, isOpen: () => Boolean(session) };
}
