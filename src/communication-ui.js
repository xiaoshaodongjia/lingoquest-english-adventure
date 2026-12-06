import { COMMUNICATION_TRACKS } from './communication-catalogue.js';
import { STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { loadCommunicationTrack } from './communication-content.js';
import {
  getCommunicationTrackStates,
  getCommunicationContinuation,
  getCommunicationScore,
  hasCommunicationUpdate,
} from './communication-state.js';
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
export function getCommunicationPageModel(progress, options = {}) {
  const model = getCommunicationTrackStates(progress, options.now ?? Date.now());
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
        (record
          ? record.completed &&
            (getCommunicationScore(record).correct < 3 || getCommunicationScore(record).withHints > 0)
          : track.needsPractice)));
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
export function renderCommunicationEntry(owner) {
  return `<aside class="scenario-entry communication-entry"><div><span class="eyebrow">20个生活场景 · 60轮回应</span><h2>把需求说清，和对方接着聊</h2><p>说明需求、澄清信息、确认下一步；逐轮回应，保存续练，回顾对方反应。</p></div><button type="button" id="communication-browse" class="secondary-button" data-action="communication-browse" data-communication-owner="${h(owner)}">进入多轮情境沟通</button></aside>`;
}
export function renderCommunicationResults(progress, options = {}) {
  const model = getCommunicationPageModel(progress, options),
    owner = `data-communication-owner="${h(options.owner ?? '')}"`;
  return `<p id="communication-count" class="notebook-result-count" tabindex="-1" role="status">已完成 ${model.completedCount} / 20 个场景 · 保留 ${model.retainedCount} 次练习 · 找到 ${model.matchCount} ${model.view === 'records' ? '条记录' : '个场景'} · 第 ${model.page} / ${model.pageCount} 页</p><div class="writing-task-grid">${
    model.rows.length
      ? model.rows
          .map(({ track, record }) => {
            const item = record || track.latest,
              score = item ? getCommunicationScore(item) : null;
            return `<article class="writing-task-card" data-communication-track="${h(track.id)}"><span class="eyebrow">阶段 ${track.stageNumber} · ${h(track.groupTitle)}</span><h2>${h(track.title)}</h2><p>${item ? `${record ? h(date(item.lastAt)) + ' · ' : ''}${item.completed ? `这次 ${score.correct} / 3 轮符合目标` : `已回应 ${item.answers.length} / 3 轮，${item.acknowledged < item.answers.length ? '继续看本轮反馈' : '继续下一轮'}`}` : '在同一个生活场景里，连续回应三轮。'}</p>${item ? `<p class="communication-support-note">${`已回应的 ${score.withHints} 轮使用过参考`}</p>` : ''}<div class="writing-card-actions">${record ? `<button type="button" id="communication-record-${h(record.id)}" class="secondary-button" data-action="communication-record" data-record="${h(record.id)}" data-track="${h(track.id)}" ${owner}>查看这次记录</button>` : `<button type="button" id="communication-open-${h(track.id)}" class="secondary-button" data-action="communication-open" data-track="${h(track.id)}" ${owner}>${track.continuation ? '继续这次练习' : track.completed ? '再练这个场景' : '开始三轮沟通'}</button>${track.latest ? `<button type="button" id="communication-latest-${h(track.id)}" class="ghost-button" data-action="communication-record" data-record="${h(track.latest.id)}" data-track="${h(track.id)}" ${owner}>查看最近记录</button>` : ''}`}</div></article>`;
          })
          .join('')
      : '<p class="empty-state">这个范围暂无场景或记录，可以调整阶段、状态或查找文字。</p>'
  }</div>${model.pageCount > 1 ? `<div class="writing-pagination"><button type="button" id="communication-page-prev" class="ghost-button" data-action="communication-page" data-page="${model.page - 1}" ${owner}${model.page === 1 ? ' disabled' : ''}>上一页</button><button type="button" id="communication-page-next" class="ghost-button" data-action="communication-page" data-page="${model.page + 1}" ${owner}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></div>` : ''}`;
}
export function renderCommunicationPage(progress, options = {}) {
  const model = getCommunicationPageModel(progress, options),
    owner = h(options.owner ?? '');
  return `<section id="communication-view" data-communication-owner="${owner}"><div class="page-intro"><span class="eyebrow">KEEP THE CONVERSATION GOING</span><h1 id="communication-page-title" tabindex="-1">说清自己的需要，<span>接着聊下去。</span></h1><p class="intro-copy">20个生活场景，每个场景连续三轮回应。先看对方说的话，再根据本轮目标选择回应；逐轮反馈和参考使用情况随档案保存。</p><button type="button" id="communication-back" class="ghost-button" data-action="communication-back" data-communication-owner="${owner}">回到分阶段课程</button></div><div class="writing-tools"><label for="communication-search">查找场景<input id="communication-search" class="text-input" type="search" value="${h(model.query)}" maxlength="100" autocomplete="off" /></label><label for="communication-stage">学习阶段<select id="communication-stage"><option value="all">全部阶段</option>${STAGE_ASSESSMENTS.map((stage) => `<option value="${stage.number}"${model.stage === stage.number ? ' selected' : ''}>阶段 ${stage.number} · ${h(stage.title)}</option>`).join('')}</select></label><label for="communication-filter">查看状态<select id="communication-filter">${[
    ['all', '全部'],
    ['unfinished', '已保存未完成'],
    ['completed', '已完成'],
    ['again', '有需再练轮次'],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}"${model.filter === value ? ' selected' : ''}>${label}</option>`,
    )
    .join(
      '',
    )}</select></label></div><div class="writing-view-switch" role="group" aria-label="选择场景或记录">${[
    ['tracks', '沟通场景'],
    ['records', '练习记录'],
  ]
    .map(
      ([value, label]) =>
        `<button type="button" id="communication-view-${value}" class="filter-chip" data-action="communication-view" data-view="${value}" data-communication-owner="${owner}" aria-pressed="${model.view === value}">${label}</button>`,
    )
    .join(
      '',
    )}</div><div id="communication-results">${renderCommunicationResults(progress, options)}</div><p class="foundation-note">可以手动朗读对方的话、选项和回应；使用当前设备的英文语音及档案语速。符合目标指选项符合给定沟通目标。最多保留最近80次详细记录，场景完成数量分别保存。</p></section>`;
}

export function createCommunicationController({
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
  loadContent = loadCommunicationTrack,
} = {}) {
  let session = null,
    generation = 0;
  const $ = (id) => document.getElementById(id),
    dialog = () => $('communication-dialog');
  const owns = () => session && session.owner === getProfileId();
  const progress = () => getSave().scenarioCommunication;
  const focus = (id) => $(id)?.focus({ preventScroll: true });
  const phaseOf = (attempt) =>
    attempt?.completed
      ? 'record'
      : attempt && attempt.acknowledged < attempt.answers.length
        ? 'feedback'
        : 'turn';
  const indexOf = () => session.base?.acknowledged ?? 0;
  function button(action, label, value = '', disabled = false) {
    return `<button type="button" id="communication-${action}-${session.token}${value ? '-' + h(value) : ''}" class="${['confirm', 'next', 'retry'].includes(action) ? 'primary-button' : 'ghost-button'}" data-action="communication-practice-${action}" data-communication-token="${session.token}" data-communication-owner="${h(session.owner)}"${value ? ` data-value="${h(value)}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;
  }
  function prompt(turn, index) {
    return `<article class="communication-bubble"><span class="eyebrow">第 ${index + 1} 轮 · ${h(turn.prompt.speaker)}</span><p lang="en">${h(turn.prompt.english)}</p><p>${h(turn.prompt.translation)}</p>${button('audio', '听对方的话', 'prompt-' + index)}</article>`;
  }
  function feedback(index) {
    const turn = session.content.turns[index],
      answer = session.base.answers[index];
    const chosen = turn.options.find((option) => option.id === answer.optionId);
    const reference = turn.options.find((option) => option.id === turn.correctOptionId);
    const matched = answer.optionId === turn.correctOptionId;
    return `<article class="communication-feedback" data-matched="${matched}"><h3 id="communication-feedback-${index}" tabindex="-1">第 ${index + 1} 轮回应回顾</h3><p class="communication-goal">本轮目标：${h(turn.goal)}</p>${prompt(turn, index)}<div class="communication-own"><span class="eyebrow">你选择的回应 · 当时${answer.hintSeen ? '使用过参考' : '未使用参考'}</span><p lang="en">${h(chosen.english)}</p><p>${h(chosen.translation)}</p>${button('audio', '听自己的选择', 'chosen-' + index)}</div><div class="communication-reaction"><span class="eyebrow">${h(turn.prompt.speaker)} 回应你</span><p lang="en">${h(chosen.response.english)}</p><p>${h(chosen.response.translation)}</p>${button('audio', '听对方的回应', 'response-' + index)}</div><p class="communication-feedback-note">${h(chosen.feedback)}</p>${matched ? '' : `<div class="reference-box"><span class="reference-label">符合本轮目标的参考</span><p lang="en">${h(reference.english)}</p><p>${h(reference.translation)}</p>${button('audio', '听参考回应', 'reference-' + index)}</div>`}</article>`;
  }
  function saveStatus() {
    return `<p id="communication-save-status" role="status" data-state="${session.saveState}">${session.saveState === 'pending' ? '正在保存这次回应…' : session.saveState === 'failed' ? '暂未保存，原选择和反馈位置仍在。请重试保存。' : session.saveState === 'saved' ? '已保存，可以关闭后继续。' : '选择后手动确认，原回应会保留。'}</p>`;
  }
  function record() {
    const attempt = session.base,
      score = getCommunicationScore(attempt);
    const canResume = getCommunicationContinuation(progress(), session.meta.id)?.id === attempt.id;
    return `<p class="assessment-question-count">${attempt.completed ? `这次 ${score.correct} / 3 轮符合目标` : `这次已回应 ${score.answered} / 3 轮`}</p><p>${h(date(attempt.lastAt))} · ${score.withHints} 轮在使用参考后回应</p>${attempt.completed ? '' : `<p>原位置：${attempt.acknowledged < attempt.answers.length ? '第 ' + (attempt.acknowledged + 1) + ' 轮反馈，仍需确认继续' : '第 ' + (attempt.acknowledged + 1) + ' 轮待回应'}。</p>`}<section class="communication-history"><h3>这次沟通过程</h3>${attempt.answers.map((_, index) => feedback(index)).join('') || '<p>这次尚未确认回应，已保存的参考使用情况会在续练时保留。</p>'}</section><div class="communication-footer">${canResume ? button('resume', '继续这次沟通') : ''}${button('replay', '重新练习三轮')}${button('source', '查看相关课程词卡')}${button('course', '学习相关完整课程')}</div><p class="foundation-note">原选择、参考使用和完成事实分别保留。查看回顾或重听不改写原记录，重新练习会另建尝试。</p>`;
  }
  function render() {
    if (!owns()) return;
    dialog().dataset.stage = session.phase;
    dialog().dataset.track = session.meta.id;
    dialog().dataset.turn = String(indexOf());
    let body;
    if (session.phase === 'loading') body = '<p role="status">正在加载这个场景的三轮沟通…</p>';
    else if (session.phase === 'error')
      body = `<p role="alert">${h(session.message)}</p>${button('reload', '重新加载内容')}`;
    else if (session.phase === 'conflict')
      body = '<p role="alert">这次沟通已在其他页面更新。请关闭后从当前场景重新进入，查看最新记录。</p>';
    else if (session.phase === 'record') body = record();
    else if (session.phase === 'feedback') {
      const index = indexOf(),
        disabled = session.saveState === 'pending';
      body = `<p class="assessment-question-count">第 ${index + 1} / 3 轮 · 看清对方的回应，再继续</p>${feedback(index)}${saveStatus()}<div class="communication-footer">${session.saveState === 'failed' ? button('retry', '重试保存') : button('next', index === 2 ? '确认反馈并完成沟通' : '看完反馈，进入下一轮', '', disabled)}</div>`;
    } else {
      const index = indexOf(),
        turn = session.content.turns[index];
      const blocked = ['pending', 'failed'].includes(session.saveState);
      const hinted = session.base?.hints.some((hint) => hint.turnId === turn.id);
      const reference = turn.options.find((option) => option.id === turn.correctOptionId);
      body = `<p class="assessment-question-count">第 ${index + 1} / 3 轮 · 已回应 ${session.base?.answers.length ?? 0} 轮</p><p class="communication-context">${h(session.meta.context)}</p>${prompt(turn, index)}<h3 id="communication-goal" tabindex="-1">本轮目标：${h(turn.goal)}</h3><p>根据目标选择你的回应，确认后查看对方反应。</p><div class="communication-options" role="group" aria-labelledby="communication-goal">${turn.options.map((option, n) => `<div class="communication-option-row"><button type="button" id="communication-option-${session.token}-${h(option.id)}" class="assessment-option" data-action="communication-practice-select" data-value="${h(option.id)}" data-communication-token="${session.token}" data-communication-owner="${h(session.owner)}" aria-pressed="${session.selected === option.id}"${blocked ? ' disabled' : ''}><span class="eyebrow">${String.fromCharCode(65 + n)}</span><span lang="en">${h(option.english)}</span><span>${h(option.translation)}</span></button>${button('option-audio', '听选项 ' + String.fromCharCode(65 + n), option.id)}</div>`).join('')}</div><div class="communication-help">${button('hint', session.showHint ? '收起参考回应' : '看看参考回应', '', blocked)}<p>${hinted ? '这轮已使用过参考，收起后仍保留事实。' : '需要时可以看参考，使用情况分别保留。'}</p></div>${session.showHint ? `<div class="reference-box"><h3 id="communication-hint" tabindex="-1">可以这样回应</h3><p lang="en">${h(reference.english)}</p><p>${h(reference.translation)}</p>${button('audio', '听参考回应', 'reference-' + index)}</div>` : ''}${saveStatus()}<div class="communication-footer">${session.saveState === 'failed' ? button('retry', '重试保存') : button('confirm', '确认这句回应', '', blocked || !session.selected)}</div>`;
    }
    dialog().innerHTML = `<div class="foundation-shell communication-shell"><header class="assessment-header"><div><span class="eyebrow">阶段 ${session.meta.stageNumber} · ${h(session.meta.groupTitle)}</span><h2 id="communication-title" tabindex="-1">${h(session.meta.title)}</h2></div>${button('close', '关闭')}</header>${body}<div class="communication-stop">${button('stop', '停止朗读')}</div></div>`;
    session.controls = new Map(
      [...dialog().querySelectorAll('button[data-communication-token]')].map((node) => [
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
    return getCommunicationContinuation(progress(), id);
  }
  async function open(id, origin, mode = {}) {
    const meta = COMMUNICATION_TRACKS.find((track) => track.id === id);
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
      showHint: false,
      playbackRequested: false,
      saveState: 'idle',
      createdAt: Date.now(),
      controls: new Map(),
    };
    render();
    openDialog(dialog());
    focus('communication-title');
    try {
      const content = await loadContent(id);
      if (!owns() || session.token !== token) return false;
      const saved = selected(id, mode);
      if (
        saved?.id !== intended?.id ||
        (saved && hasCommunicationUpdate(saved, intended)) ||
        (mode.recordId && !saved)
      )
        throw new Error('这次记录已更新，请关闭后从当前列表重新进入。');
      session.content = content;
      session.base = saved;
      session.playbackRequested = Boolean(saved?.playbackRequested);
      session.phase = mode.recordId ? 'record' : phaseOf(saved);
      session.showHint = Boolean(
        saved?.hints.some((hint) => hint.turnId === meta.turns[saved.acknowledged]?.id),
      );
      render();
      dialog().scrollTop = 0;
      focus(
        session.phase === 'turn'
          ? 'communication-goal'
          : session.phase === 'feedback'
            ? 'communication-feedback-' + indexOf()
            : 'communication-title',
      );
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
    if (!owns() || !['turn', 'feedback'].includes(session.phase) || session.saveState === 'pending') return;
    if (
      !session.pending &&
      ((kind === 'confirm' && (!session.selected || session.phase !== 'turn')) ||
        (kind === 'next' && session.phase !== 'feedback'))
    )
      return;
    const at = Math.max(Date.now(), session.base?.lastAt ?? 0, session.createdAt);
    const answers = [...(session.base?.answers ?? [])],
      hints = [...(session.base?.hints ?? [])];
    let acknowledged = session.base?.acknowledged ?? 0;
    if (!session.pending) {
      const turn = session.meta.turns[acknowledged];
      if (kind === 'confirm')
        answers.push({
          turnId: turn.id,
          optionId: session.selected,
          at,
          hintSeen: hints.some((hint) => hint.turnId === turn.id),
        });
      else if (kind === 'hint') hints.push({ turnId: turn.id, at });
      else if (kind === 'next') acknowledged++;
    }
    const snapshot = session.pending || {
      id: session.base?.id ?? globalThis.crypto.randomUUID(),
      trackId: session.meta.id,
      startedAt: session.base?.startedAt ?? session.createdAt,
      lastAt: at,
      endedAt: acknowledged === 3 ? at : null,
      revision: (session.base?.revision ?? 0) + 1,
      completed: acknowledged === 3,
      playbackRequested: session.playbackRequested,
      hints,
      answers,
      acknowledged,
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
    if (result?.error === 'communication-updated') {
      session.phase = 'conflict';
      session.pending = null;
      session.saveState = 'idle';
      render();
      onChange?.();
      focus('communication-title');
      return;
    }
    if (result === false || result?.ok === false) {
      session.saveState = 'failed';
      render();
      focus('communication-retry-' + token);
      return;
    }
    const advanced = snapshot.acknowledged > (session.base?.acknowledged ?? 0);
    const answered = snapshot.answers.length > (session.base?.answers.length ?? 0);
    const revealed = snapshot.hints.length > (session.base?.hints.length ?? 0);
    session.base = snapshot;
    session.pending = null;
    session.saveState = 'saved';
    if (advanced || answered) {
      stopSpeaking?.();
      session.selected = null;
      session.showHint = false;
    }
    if (revealed) session.showHint = true;
    session.phase = phaseOf(snapshot);
    render();
    if (advanced || answered) dialog().scrollTop = 0;
    focus(
      revealed
        ? 'communication-hint'
        : session.phase === 'turn'
          ? 'communication-goal'
          : session.phase === 'feedback'
            ? 'communication-feedback-' + indexOf()
            : 'communication-title',
    );
    onChange?.();
  }
  function audio(value) {
    const match = /^(prompt|chosen|response|reference)-([0-2])$/u.exec(value ?? '');
    if (!match) return;
    const index = Number(match[2]),
      kind = match[1],
      turn = session.content.turns[index];
    const answer = session.base?.answers[index];
    if (session.phase === 'record' ? !answer : index !== indexOf()) return;
    if (kind === 'reference' && !answer && !session.showHint) return;
    let english;
    if (kind === 'prompt') english = turn.prompt.english;
    else if (kind === 'reference')
      english = turn.options.find((option) => option.id === turn.correctOptionId).english;
    else {
      const chosen = turn.options.find((option) => option.id === answer?.optionId);
      if (!chosen) return;
      english = kind === 'chosen' ? chosen.english : chosen.response.english;
    }
    if (!['record', 'conflict', 'error'].includes(session.phase)) session.playbackRequested = true;
    speak?.(english);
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
      node.dataset.communicationToken !== String(session.token) ||
      node.dataset.communicationOwner !== session.owner ||
      node.disabled
    )
      return;
    const verb = action.slice('communication-practice-'.length);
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
    if (verb === 'audio' && ['turn', 'feedback', 'record'].includes(session.phase)) {
      audio(node.dataset.value);
      return;
    }
    if (session.saveState === 'pending') return;
    if (verb === 'retry' && session.pending) {
      void save('retry');
      return;
    }
    if (session.saveState === 'failed') return;
    if (session.phase === 'record') {
      const origin = $(session.originId) || getReturnFocus?.(),
        id = session.meta.id;
      if (verb === 'resume' && getCommunicationContinuation(progress(), id)?.id === session.base.id)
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
    if (session.phase === 'feedback') {
      if (verb === 'next') void save('next');
      return;
    }
    if (session.phase !== 'turn') return;
    const turn = session.content.turns[indexOf()];
    if (verb === 'option-audio') {
      const option = turn.options.find((option) => option.id === node.dataset.value);
      if (option) {
        session.playbackRequested = true;
        speak?.(option.english);
      }
    } else if (verb === 'select' && turn.options.some((option) => option.id === node.dataset.value)) {
      session.selected = node.dataset.value;
      session.saveState = 'idle';
      render();
      focus(node.id);
    } else if (verb === 'hint') {
      if (session.base?.hints.some((hint) => hint.turnId === turn.id)) {
        session.showHint = !session.showHint;
        render();
        focus(session.showHint ? 'communication-hint' : node.id);
      } else void save('hint');
    } else if (verb === 'confirm') void save('confirm');
  }
  function onClosed() {
    if (session && !dialog().open) cancel();
  }
  return { open, cancel, handleAction, onClosed, isOpen: () => Boolean(session) };
}
