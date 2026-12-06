import { getNextCourse } from './course-ui.js';
import { getUnitMetadata, loadUnit, resolveUnitStep, recognizeUnitExpression } from './unit-content.js';
import {
  recordUnitAttempt,
  getUnitAttemptContext,
  getResumableUnitAttempt,
  getUnitAttemptResumePosition,
  hasNewerUnitAnswers,
  sanitizeUnitProgress,
} from './unit-state.js';
import { escapeHtml as defaultEscape } from './html.js';

const copy = (value) => JSON.parse(JSON.stringify(value));
const increment = (value) => Math.min(100, value + 1);
const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `unit-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function shuffledTokenIndices(step, seed) {
  const indices = step.tokens.map((_, index) => index);
  let hash = 2166136261;
  for (const letter of seed) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0;
  for (let index = indices.length - 1; index > 0; index -= 1) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    const pick = hash % (index + 1);
    [indices[index], indices[pick]] = [indices[pick], indices[index]];
  }
  if (indices.every((index, position) => index === position)) indices.push(indices.shift());
  // Avoid presenting an already complete authored phrase from left to right.
  for (
    let count = 0;
    count < indices.length &&
    recognizeUnitExpression(indices.map((index) => step.tokens[index]).join(' '), step);
    count += 1
  ) {
    indices.push(indices.shift());
  }
  return indices;
}

/** JSON units share the host's dialog, persistence and event delegation boundaries. */
export function createUnitController({
  getSave,
  getSavedProgress,
  getProfileId,
  getReturnFocus,
  onProgress,
  applySave,
  onChange,
  onStale,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  icon,
  escapeHtml = defaultEscape,
  toast,
  onMap,
  onPreview,
  loadContent = loadUnit,
} = {}) {
  let session = null;
  let generation = 0;
  let origin = null;
  let originKey = null;
  const h = (value) => escapeHtml(String(value ?? ''));
  const symbol = (name) => icon?.(name) ?? '';
  const $ = (id) => globalThis.document?.getElementById(id);
  const dialog = () => $('unit-dialog');
  const ownsProfile = () => !session || session.profileId === (getProfileId?.() ?? null);
  const current = () =>
    session?.content
      ? resolveUnitStep(session.content, session.content.steps[session.index]?.id, session.context)
      : null;
  const time = () =>
    Math.max(
      Date.now(),
      session?.attempt?.startedAt ?? 0,
      ...(session?.attempt?.rounds.map((round) => round.lastAt) ?? []),
    );
  const stop = () => {
    try {
      stopSpeaking?.();
    } catch {
      /* Text and exit stay available. */
    }
  };

  function focus(node) {
    if (!node || node.isConnected === false || node.disabled || typeof node.focus !== 'function') return;
    if (node.getClientRects && !node.getClientRects().length) return;
    node.focus({ preventScroll: true });
  }
  function actionNode(action) {
    return [...(dialog()?.querySelectorAll('[data-action]') ?? [])].find(
      (node) => node.dataset.action === action && !node.disabled && node.isConnected !== false,
    );
  }
  function rememberOrigin(button) {
    const node = button ?? globalThis.document?.activeElement;
    if (!node || node.closest?.('#unit-dialog') || ['BODY', 'HTML'].includes(node.tagName)) return;
    origin = node;
    originKey = {
      id: node.id,
      action: node.dataset?.action,
      unit: node.dataset?.unit,
      entry: node.dataset?.entry,
    };
  }
  function returnOrigin() {
    const visible = (node) =>
      node &&
      node.isConnected !== false &&
      !node.disabled &&
      (!node.getClientRects || node.getClientRects().length);
    if (visible(origin)) return origin;
    const byId = originKey?.id && $(originKey.id);
    const replacement = visible(byId)
      ? byId
      : originKey?.action &&
        [...(globalThis.document?.querySelectorAll('[data-action]') ?? [])].find(
          (node) =>
            node.dataset.action === originKey.action &&
            node.dataset.unit === originKey.unit &&
            node.dataset.entry === originKey.entry &&
            visible(node),
        );
    return visible(replacement)
      ? replacement
      : [
          getReturnFocus?.(),
          globalThis.document?.querySelector('.main-nav [aria-current="page"]'),
          $('main-view'),
        ].find(visible);
  }
  function restoreOrigin() {
    const node = returnOrigin();
    node?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    focus(node);
  }
  function finishedAttempt() {
    if (
      session?.phase !== 'finished' ||
      !ownsProfile() ||
      session.saveStatus !== 'saved' ||
      !session.attempt?.completed ||
      typeof getSavedProgress !== 'function'
    )
      return null;
    const expected = recordUnitAttempt(null, session.attempt).attempts[0];
    const saved = sanitizeUnitProgress(getSavedProgress()).attempts.find(
      (attempt) => attempt.id === session.attempt.id,
    );
    return expected?.completed && saved?.completed && JSON.stringify(saved) === JSON.stringify(expected)
      ? saved
      : null;
  }
  function openOwn() {
    if (!dialog() || dialog().open) return;
    if (openDialog) openDialog(dialog());
    else dialog().showModal?.();
  }
  function closeOwn() {
    if (!dialog()?.open) return;
    if (closeDialog) closeDialog(dialog());
    else dialog().close?.();
  }
  function valid() {
    if (!session?.attempt || !ownsProfile()) {
      if (session && !ownsProfile()) cancel({ record: false });
      return false;
    }
    const saved = getSave?.()?.units?.attempts?.find((attempt) => attempt.id === session.attempt.id);
    if (saved && hasNewerUnitAnswers(saved, session.attempt)) {
      staleSession();
      return false;
    }
    return session.phase === 'playing' || session.phase === 'finished';
  }
  function staleSession() {
    cancel({ record: false, restore: false });
    onStale?.();
    restoreOrigin();
    toast?.('这次进度已在另一个页面继续。重新打开单元，可以接着已保存的进度练。');
  }
  function uiFor(stepId = current()?.id) {
    if (!session.ui.has(stepId)) {
      const step = resolveUnitStep(session.content, stepId, session.context);
      const previous = session.attempt.rounds.find((round) => round.stepId === stepId);
      session.ui.set(stepId, {
        textVisible: session.presentation !== 'audio',
        textWasDisplayed: previous ? previous.presentation !== 'audio-requested' : false,
        examples: Boolean(previous?.referenceCount),
        hint: Boolean(previous?.hintCount),
        clarification: Boolean(previous?.clarificationCount),
        picked: [],
        draft: '',
        bankOrder: step.kind === 'order' ? shuffledTokenIndices(step, `${session.attempt.id}:${stepId}`) : [],
      });
    }
    return session.ui.get(stepId);
  }
  function recordFor(stepId = current()?.id) {
    let round = session.attempt.rounds.find((item) => item.stepId === stepId);
    if (!round) {
      const kind = session.content.steps.find((step) => step.id === stepId).kind;
      round = {
        stepId,
        kind,
        answered: false,
        optionId: null,
        responseKind: null,
        wrongOptionIds: [],
        hintCount: 0,
        referenceCount: 0,
        textRevealCount: 0,
        audioRequestedCount: 0,
        clarificationCount: 0,
        retryCount: 0,
        presentation: 'text',
        lastAt: time(),
      };
      session.attempt.rounds.push(round);
    }
    return round;
  }
  function captureInput() {
    const input = $('unit-answer');
    if (session?.attempt && input && current()?.kind === 'express' && input.dataset.step === current().id) {
      uiFor().draft = String(input.value).slice(0, 400);
    }
  }
  function statusHtml() {
    const text =
      session.saveStatus === 'failed'
        ? '这次记录暂未保存，页面里的练习还在。可以继续或再试保存。'
        : session.saveStatus === 'pending'
          ? '正在保存这次练习…'
          : '这次活动已保存到当前学习档案。';
    return `<span>${h(text)}</span>${
      session.saveStatus === 'failed'
        ? '<button type="button" class="ghost-button" data-action="unit-save-retry">再试保存</button>'
        : ''
    }`;
  }
  function updateStatus() {
    const node = $('unit-save-status');
    if (!node || !session?.attempt) return;
    const wasRetry = globalThis.document?.activeElement?.dataset?.action === 'unit-save-retry';
    node.innerHTML = statusHtml();
    node.dataset.state = session.saveStatus;
    const preview = session.previewControl;
    if (preview) preview.disabled = !finishedAttempt();
    if (wasRetry)
      focus(
        actionNode(
          session.saveStatus === 'failed'
            ? 'unit-save-retry'
            : session.phase === 'finished'
              ? 'unit-original-cards'
              : 'unit-next',
        ) ?? $('unit-title'),
      );
  }
  function publish() {
    if (!session?.attempt || !ownsProfile()) return;
    const attemptId = session.attempt.id;
    const token = session.token;
    const revision = ++session.revision;
    const owner = session.profileId;
    const snapshot = copy(session.attempt);
    session.saveStatus = 'pending';
    updateStatus();
    const settle = (success, error) => {
      if (
        session?.token !== token ||
        session?.attempt?.id !== attemptId ||
        !ownsProfile() ||
        session.revision !== revision
      )
        return;
      if (error === 'unit-updated') {
        staleSession();
        return;
      }
      session.saveStatus = success ? 'saved' : 'failed';
      updateStatus();
      if (!success) toast?.('这次活动暂未保存。保持页面打开，可以再试保存。');
    };
    try {
      let result;
      if (onProgress) result = onProgress(snapshot, owner);
      else if (applySave) {
        const save = getSave?.() ?? {};
        result = applySave({ ...save, units: recordUnitAttempt(save.units, snapshot) }, owner);
      } else result = false;
      if (result?.then)
        Promise.resolve(result).then(
          (value) => {
            const ok = value !== false && value?.ok !== false;
            settle(ok, value?.error);
            if (ok) onChange?.();
          },
          () => settle(false),
        );
      else {
        const ok = result !== false && result?.ok !== false;
        settle(ok, result?.error);
        if (ok) onChange?.();
      }
    } catch {
      settle(false);
    }
  }
  function header() {
    const meta = getUnitMetadata(session.unitId);
    return `<div class="game-topbar"><div><span class="game-region">${symbol(meta.icon)} ${meta.type === 'teaching' ? '教学单元' : '综合应用单元'}</span><span class="game-header-label">${h(meta.title)}</span></div><button type="button" class="close-button icon-button" data-action="unit-close" aria-label="退出这次单元练习">${symbol('close')}</button></div>`;
  }
  function presentationHtml() {
    const selected =
      current()?.kind === 'teach' ? session.presentation : uiFor().textVisible ? 'text' : 'audio';
    return `<div class="foundation-presentation" role="group" aria-label="选择回应的呈现方式"><button type="button" class="ghost-button" data-action="unit-presentation" data-presentation="text" aria-pressed="${selected === 'text'}">看文字继续</button><button type="button" class="ghost-button" data-action="unit-presentation" data-presentation="audio" aria-pressed="${selected === 'audio'}">先听回应</button></div><p class="foundation-note">可以随时看文字。文字、重听和问清楚都是正常练习方式，不扣星，也不自动记为卡点。</p>`;
  }
  function shell(content, footer = '') {
    const step = current();
    dialog().dataset.stage = session.phase === 'finished' ? 'finished' : (step?.kind ?? session.phase);
    dialog().dataset.unit = session.unitId;
    dialog().dataset.stepId = step?.id ?? '';
    const progress =
      session.attempt?.rounds.filter((round) => round.kind !== 'teach' && round.answered).length ?? 0;
    return `<div class="foundation-shell unit-shell">${header()}${
      session.content
        ? `<p class="foundation-progress-count">${session.phase === 'finished' ? '本次单元已完成' : `第 ${session.index + 1} / ${session.content.steps.length} 页`} · 已完成 ${progress} / ${getUnitMetadata(session.unitId).activityCount} 项活动</p>`
        : ''
    }<div class="game-content">${
      session.resumed && session.phase === 'playing' && session.index === session.resumeIndex
        ? `<p class="foundation-note unit-resume-note" role="status">${session.resumeAllPagesConfirmed ? '本次所有页面都已确认，继续下一步即可完成这次课程。' : '已恢复上次完成的活动和选择。未完成的输入可以重新写，或先口述再对照。'}</p>`
        : ''
    }${content}${
      session.attempt
        ? `<div id="unit-save-status" class="foundation-save-status" data-state="${h(session.saveStatus)}" role="status" aria-live="polite">${statusHtml()}</div>`
        : ''
    }</div>${footer}</div>`;
  }
  function titleHtml(step) {
    return `<div class="foundation-prompt-heading"><h2 id="unit-title" class="game-prompt" tabindex="-1">${h(step.title)}</h2><button type="button" class="ghost-button" data-action="unit-listen-instruction" aria-label="用中文朗读本页说明">${symbol('sound')} 听中文</button></div><p class="context-line">${h(step.prompt)}</p>`;
  }
  function feedbackHtml() {
    return session.feedback
      ? `<div class="game-feedback" data-tone="${h(session.tone)}" role="status" aria-live="polite">${h(session.feedback)}</div>`
      : '';
  }
  function examplesHtml(step, ui) {
    if (!ui.examples) return '';
    return `<div class="reference-box"><span class="reference-label">可以这样说，也允许别的自然说法</span>${step.options
      .filter((option) => option.acceptable)
      .map((option) => {
        const examples = [...new Set([option.english, ...(option.accepted ?? [])])].slice(0, 3);
        return `${examples.map((phrase) => `<p lang="en">${h(phrase)}</p>`).join('')}<span>${h(option.translation)}</span><button type="button" class="ghost-button" data-action="unit-listen-example" data-option="${h(option.id)}">${symbol('sound')} 听示例</button>`;
      })
      .join('')}</div>`;
  }
  function lineHtml(step, ui) {
    if (!step.line) return '';
    if (ui.textVisible) ui.textWasDisplayed = true;
    const record = recordFor();
    record.presentation = record.audioRequestedCount
      ? ui.textWasDisplayed
        ? 'mixed'
        : 'audio-requested'
      : 'text';
    return `<div class="foundation-target"><button type="button" class="audio-button" data-action="unit-listen-target" aria-label="重听对方的回应">${symbol('sound')}</button>${
      ui.textVisible
        ? `<div><p lang="en" data-unit-target="true">${h(step.line)}</p><p>${h(step.lineTranslation ?? '')}</p></div>`
        : '<span class="foundation-target-hidden">先听对方的回应；想对照时随时看文字。</span>'
    }<button type="button" class="ghost-button" data-action="unit-presentation" data-presentation="text">${ui.textVisible ? '文字已显示' : '看目标英文与意思'}</button></div>`;
  }
  function renderTeaching(step) {
    const group = session.content.groups.find((item) => item.id === step.groupId);
    const words = group.wordIds.map((id) => session.content.words.find((word) => word.id === id));
    dialog().innerHTML = shell(
      `${titleHtml(step)}<div class="foundation-word-grid">${words.map((word) => `<article class="foundation-word-card" data-unit-word="${h(word.id)}"><div class="foundation-word-name"><strong lang="en">${h(word.english)}</strong><span>${h(word.translation)}</span></div><p class="foundation-card-phrase" lang="en">${h(word.example)}</p><p>${h(word.exampleTranslation)}</p><div class="foundation-word-audio"><button type="button" class="ghost-button" data-action="unit-listen-word" data-word="${h(word.id)}">${symbol('sound')} 听词句</button></div></article>`).join('')}</div>${presentationHtml()}${feedbackHtml()}`,
      '<div class="game-footer"><div class="game-actions"><button type="button" class="primary-button" data-action="unit-next">看过这一组，继续</button></div></div>',
    );
    const shown = new Set(
      [...(dialog().querySelectorAll('[data-unit-word]') ?? [])].map((node) => node.dataset.unitWord),
    );
    session.materialsReady = group.wordIds.every((id) => shown.has(id));
    if (session.materialsReady) {
      session.attempt.shownWordIds = [...new Set([...session.attempt.shownWordIds, ...group.wordIds])];
      recordFor().lastAt = time();
      publish();
    }
  }
  function renderPlaying(focusAction) {
    if (!valid() || session.phase !== 'playing') return;
    captureInput();
    const step = current();
    const ui = uiFor();
    const record = recordFor();
    if (step.kind === 'teach') {
      renderTeaching(step);
      focus($('unit-title'));
      return;
    }
    let interaction;
    if (['recognize', 'choice', 'review'].includes(step.kind)) {
      interaction = `<div class="answer-options" aria-label="选择这次的回应">${step.options.map((option, index) => `<div class="answer-row"><button type="button" class="answer-option" data-action="unit-choose" data-option="${h(option.id)}" data-result="${record.answered && record.optionId === option.id ? 'correct' : record.wrongOptionIds.includes(option.id) ? 'wrong' : ''}" ${record.answered ? 'disabled' : ''}><span class="option-index">${String.fromCharCode(65 + index)}</span><span${step.kind === 'review' ? '' : ' lang="en"'}>${h(option.english)}</span><span>${h(option.translation)}</span></button>${step.kind !== 'review' ? `<button type="button" class="option-listen icon-button" data-action="unit-listen-option" data-option="${h(option.id)}" aria-label="听选项 ${String.fromCharCode(65 + index)}">${symbol('sound')}</button>` : ''}</div>`).join('')}</div>`;
    } else if (step.kind === 'order') {
      interaction = `<div class="sentence-tray" aria-label="已拼出的请求">${ui.picked.length ? ui.picked.map((index, position) => `<button type="button" class="selected-token" data-action="unit-unpick" data-position="${position}" aria-label="撤回 ${h(step.tokens[index])}" ${record.answered ? 'disabled' : ''}><span lang="en">${h(step.tokens[index])}</span>${symbol('close')}</button>`).join('') : '<span class="sentence-placeholder">点下面的词块，把请求拼出来</span>'}</div><div class="word-bank" aria-label="可用的词块">${ui.bankOrder.map((index) => `<button type="button" class="word-token" data-action="unit-pick" data-index="${index}" lang="en" ${ui.picked.includes(index) || record.answered ? 'disabled' : ''}>${h(step.tokens[index])}</button>`).join('')}</div>${examplesHtml(step, ui)}`;
    } else {
      interaction = `<form id="unit-expression-form" class="recall-area"><label for="unit-answer">写一句自己的英语，或先口述再自查</label><input class="text-input" id="unit-answer" data-step="${h(step.id)}" name="answer" type="text" lang="en" maxlength="400" autocomplete="off" autocapitalize="sentences" spellcheck="false" placeholder="在这里写一句英语…" value="${h(ui.draft)}" ${record.answered ? 'disabled' : ''} /><button type="submit" hidden ${record.answered ? 'disabled' : ''}>对照我的表达</button></form>${!record.answered ? `<div class="oral-option"><button type="button" class="secondary-button" data-action="unit-oral-check">先自己说完，再对照</button><span>本页输入只留在当前练习页面，不写入存档。</span></div>` : ''}${examplesHtml(step, ui)}`;
    }
    const clarification = step.clarification
      ? `<div class="oral-option"><button type="button" class="secondary-button" data-action="unit-clarify">${h(step.clarification.english)}</button><span>${h(step.clarification.translation)}</span></div>${ui.clarification ? `<div class="reference-box"><p lang="en">${h(step.clarification.reply)}</p><span>${h(step.clarification.replyTranslation)}</span></div>` : ''}`
      : '';
    const hint =
      ui.hint && step.pitfall ? `<div class="reference-box"><span>${h(step.pitfall)}</span></div>` : '';
    const primary = record.answered
      ? '<button type="button" class="primary-button" data-action="unit-next">继续下一步</button>'
      : step.kind === 'order'
        ? '<button type="button" class="primary-button" data-action="unit-check-order">试试这句请求</button>'
        : step.kind === 'express'
          ? `<button type="button" class="primary-button" data-action="unit-check-expression">对照我的表达</button>${ui.examples ? '<button type="button" class="secondary-button" data-action="unit-self-confirm">我已对照意思，完成这次表达</button>' : ''}`
          : '';
    const helpers = !record.answered
      ? `${['order', 'express'].includes(step.kind) ? '<button type="button" class="ghost-button" data-action="unit-reference">按需要看多种示例</button>' : ''}${step.pitfall ? '<button type="button" class="ghost-button" data-action="unit-hint">看一个小窍门</button>' : ''}`
      : '';
    dialog().innerHTML = shell(
      `${titleHtml(step)}${step.line ? presentationHtml() : ''}${lineHtml(step, ui)}${interaction}${clarification}${hint}${feedbackHtml()}`,
      `<div class="game-footer"><div class="game-helper">${helpers}</div><div class="game-actions">${primary}</div></div>`,
    );
    if (focusAction) focus(actionNode(focusAction) ?? $('unit-title'));
  }
  function fallback(id, stepId, token) {
    if (
      session?.token !== token ||
      session?.attempt?.id !== id ||
      current()?.id !== stepId ||
      !ownsProfile() ||
      session.phase !== 'playing'
    )
      return;
    const ui = uiFor();
    ui.textVisible = true;
    ui.textWasDisplayed = true;
    recordFor().presentation = 'mixed';
    recordFor().lastAt = time();
    session.feedback = '朗读暂时不可用，目标文字已经显示。可以看文字继续。';
    session.tone = 'neutral';
    renderPlaying('unit-presentation');
    publish();
  }
  function requestTarget() {
    if (!valid() || session.phase !== 'playing' || !current()?.line) return;
    captureInput();
    const step = current();
    const id = session.attempt.id;
    const token = session.token;
    const record = recordFor();
    record.audioRequestedCount = increment(record.audioRequestedCount);
    record.lastAt = time();
    record.presentation = uiFor().textWasDisplayed ? 'mixed' : 'audio-requested';
    try {
      const result = speak?.(step.line, 'en-US', { onError: () => fallback(id, step.id, token) });
      if (result?.then)
        Promise.resolve(result).then(
          (value) => {
            if (value === false) fallback(id, step.id, token);
          },
          () => fallback(id, step.id, token),
        );
      else if (!result) {
        fallback(id, step.id, token);
        return;
      }
    } catch {
      fallback(id, step.id, token);
      return;
    }
    publish();
  }
  function enterStep() {
    renderPlaying();
    if (!session?.attempt || !ownsProfile() || session.phase !== 'playing') return;
    dialog().scrollTop = 0;
    focus($('unit-title'));
    if (session.presentation === 'audio' && current()?.line) requestTarget();
  }
  function completedResponse(option, responseKind) {
    const round = recordFor();
    round.answered = true;
    round.optionId = option?.id ?? null;
    round.responseKind = responseKind;
    round.lastAt = time();
    if (option?.effects) Object.assign(session.context, option.effects);
    session.feedback = option?.feedback ?? '你已对照示例的意思，记录了这次自主表达。';
    session.tone = 'success';
    publish();
    renderPlaying('unit-next');
  }
  function choose(optionId) {
    if (
      !valid() ||
      session.phase !== 'playing' ||
      !['recognize', 'choice', 'review'].includes(current()?.kind) ||
      recordFor().answered
    )
      return;
    const option = current().options.find((item) => item.id === optionId);
    if (!option) return;
    if (option.acceptable) {
      completedResponse(option, current().kind === 'review' ? 'reflection' : 'choice');
      return;
    }
    const record = recordFor();
    if (!record.wrongOptionIds.includes(optionId)) record.wrongOptionIds.push(optionId);
    record.lastAt = time();
    session.feedback = option.feedback;
    session.tone = 'hint';
    publish();
    renderPlaying();
    focus(actionNode('unit-choose'));
  }
  function showReference() {
    if (
      !valid() ||
      session.phase !== 'playing' ||
      !['express', 'order'].includes(current()?.kind) ||
      recordFor().answered
    )
      return;
    captureInput();
    if (!uiFor().examples) {
      uiFor().examples = true;
      recordFor().referenceCount = increment(recordFor().referenceCount);
    }
    recordFor().lastAt = time();
    publish();
    renderPlaying(current()?.kind === 'express' ? 'unit-self-confirm' : 'unit-check-order');
  }
  function checkExpression() {
    if (!valid() || session.phase !== 'playing' || current()?.kind !== 'express' || recordFor().answered)
      return;
    captureInput();
    const draft = uiFor().draft.trim();
    if (!draft) {
      session.feedback = '可以先写一句，或先自己说完再对照。';
      session.tone = 'neutral';
      renderPlaying();
      focus($('unit-answer'));
      return;
    }
    const option = recognizeUnitExpression(draft, current());
    session.responses.set(current().id, draft);
    if (option) {
      completedResponse(option, 'recognized');
      return;
    }
    session.feedback = '可能还有别的自然说法。对照示例看看是否传达了这次需求；也可以修改后再试。';
    session.tone = 'neutral';
    showReference();
  }
  function checkOrder() {
    if (!valid() || session.phase !== 'playing' || current()?.kind !== 'order' || recordFor().answered)
      return;
    const step = current();
    const ui = uiFor();
    const answer = ui.picked.map((index) => step.tokens[index]).join(' ');
    const option = recognizeUnitExpression(answer, step);
    if (option && ui.picked.length === step.tokens.length) {
      session.responses.set(step.id, answer);
      completedResponse(option, 'ordered');
      return;
    }
    if (!ui.picked.length) {
      session.feedback = '先选一个词块，就开始了。';
    } else {
      recordFor().retryCount = increment(recordFor().retryCount);
      recordFor().lastAt = time();
      publish();
      if (!valid() || session.phase !== 'playing') return;
      session.feedback = '再调整一下词块顺序。点已选词块可以撤回，也可以看示例。';
    }
    session.tone = 'hint';
    renderPlaying('unit-check-order');
  }
  function finish() {
    session.attempt.completed = true;
    session.attempt.endedAt = time();
    session.context = getUnitAttemptContext(session.attempt);
    session.phase = 'finished';
    publish();
    renderFinished();
  }
  function next() {
    if (!valid() || session.phase !== 'playing') return;
    if (current().kind === 'teach') {
      if (!session.materialsReady) {
        session.feedback = '词卡还未完整显示，请重新打开这一组。';
        session.tone = 'neutral';
        renderPlaying();
        return;
      }
      recordFor().answered = true;
      recordFor().responseKind = 'materials';
      recordFor().lastAt = time();
      publish();
      if (!valid() || session.phase !== 'playing') return;
    } else if (!recordFor().answered) return;
    stop();
    if (session.index === session.content.steps.length - 1) {
      finish();
      return;
    }
    captureInput();
    session.index += 1;
    session.feedback = '';
    session.tone = 'neutral';
    session.materialsReady = false;
    enterStep();
  }
  function renderFinished() {
    if (!session?.attempt || session.phase !== 'finished' || !ownsProfile()) return;
    const rounds = session.attempt.rounds;
    const results = session.content.resultFields
      .map(
        (field) => `<p>${h(field.title)}：${h(field.values[session.context[field.key]] ?? '本次未选择')}</p>`,
      )
      .join('');
    const expressions = session.content.steps
      .filter((step) => step.kind === 'express')
      .map((step) => {
        const round = rounds.find((item) => item.stepId === step.id);
        const drafted = session.responses.get(step.id);
        return `<article class="phrase-card"><h3>${h(step.title)}</h3>${drafted ? `<p lang="en">${h(drafted)}</p><span>这是本页保留的输入，不写入存档。</span>` : `<p>${round?.responseKind === 'self-check' ? '本次先表达，后对照意思完成。' : '本次对照过这项表达。'}</p>`}</article>`;
      })
      .join('');
    const next = getNextCourse(getSave?.()?.units, session.unitId);
    const other = next?.unit;
    const resumeNext = other && getResumableUnitAttempt(getSave?.()?.units, other.id);
    const preview =
      typeof onPreview === 'function' && typeof getSavedProgress === 'function'
        ? `<button type="button" id="unit-original-cards" class="secondary-button" data-action="unit-original-cards" data-unit="${h(session.unitId)}" data-unit-profile="${h(session.profileId)}" data-unit-token="${session.token}" data-unit-attempt="${h(session.attempt.id)}"${finishedAttempt() ? '' : ' disabled'}>回看这课原词卡</button><p class="foundation-note">查看这课的原词、词义与例句，也可以选几张做小练习。</p>`
        : '';
    dialog().innerHTML = shell(
      `<div class="foundation-result learning-complete"><span class="eyebrow">A UNIT USED IN A REAL TASK</span><h2 id="unit-title" tabindex="-1">这次小任务，走完了</h2><p>${h(session.content.description)}</p><div class="foundation-result-facts">${results}<p>${rounds.filter((round) => round.audioRequestedCount).length} 页请求过目标或词卡朗读 · ${rounds.reduce((sum, round) => sum + round.clarificationCount, 0)} 次主动用英语问清楚</p><p>${session.attempt.shownWordIds.length} 个登记词提供过词卡；本次完成不等于独立听懂或已经掌握。</p><p>单元记录与原十八关、星数和每日任务分别保存。重听、看文字和合法澄清都可以正常使用。</p></div><div class="notebook-grid">${expressions}</div><div class="foundation-result-actions">${preview}${other ? `<button type="button" class="primary-button" data-action="unit-open" data-unit="${h(other.id)}">${h(`${resumeNext ? '继续上次' : '接着练'}：${other.title}`)}</button>` : ''}<button type="button" class="secondary-button" data-action="unit-replay">再完整练一次</button><button type="button" class="ghost-button" data-action="unit-map">回到地图</button></div></div>`,
    );
    session.previewControl = $('unit-original-cards');
    dialog().scrollTop = 0;
    focus($('unit-title'));
  }
  async function open(unitId, button, { restart = false, expectedAttemptId } = {}) {
    if (!getUnitMetadata(unitId) || !dialog()) return false;
    if (
      expectedAttemptId !== undefined &&
      (restart ||
        typeof expectedAttemptId !== 'string' ||
        getResumableUnitAttempt(getSave?.()?.units, unitId)?.id !== expectedAttemptId)
    ) {
      if (session?.unitId === unitId && session.expectedAttemptId === expectedAttemptId)
        cancel({ record: false });
      onStale?.();
      toast?.('这次课程记录已更新，请从当前学习记录重新选择。');
      return false;
    }
    if (isActive()) cancel({ restore: false });
    rememberOrigin(button);
    stop();
    const token = ++generation;
    session = {
      unitId,
      expectedAttemptId,
      profileId: getProfileId?.() ?? null,
      token,
      phase: 'loading',
      resumed: false,
      resumeIndex: 0,
      resumeAllPagesConfirmed: false,
      attempt: null,
      content: null,
      index: 0,
      context: {},
      ui: new Map(),
      responses: new Map(),
      presentation: 'text',
      feedback: '',
      tone: 'neutral',
      materialsReady: false,
      saveStatus: 'pending',
      revision: 0,
    };
    dialog().innerHTML = shell(
      '<h2 id="unit-title" tabindex="-1">正在打开这组词句…</h2><p>只加载你选择的这个单元。</p>',
    );
    openOwn();
    focus($('unit-title'));
    try {
      const content = await loadContent(unitId);
      if (!session || session.token !== token || !ownsProfile()) {
        if (session?.token === token) cancel({ record: false });
        return false;
      }
      session.content = content;
      session.phase = 'playing';
      const resume = !restart && getResumableUnitAttempt(getSave?.()?.units, unitId);
      if (expectedAttemptId !== undefined && resume?.id !== expectedAttemptId) {
        cancel({ record: false, restore: false });
        onStale?.();
        restoreOrigin();
        toast?.('这次课程记录已更新，请从当前学习记录重新选择。');
        return false;
      }
      if (resume) {
        session.attempt = { ...resume, endedAt: null };
        session.context = getUnitAttemptContext(resume);
        const position = getUnitAttemptResumePosition(resume);
        session.index = position.page - 1;
        session.resumeAllPagesConfirmed = position.allPagesConfirmed;
        session.resumeIndex = session.index;
        session.resumed = true;
        recordFor().lastAt = time();
      } else {
        session.context = { ...content.contextDefaults };
        session.attempt = {
          id: newId(),
          unitId,
          startedAt: time(),
          endedAt: null,
          completed: false,
          shownWordIds: [],
          rounds: [],
        };
      }
      enterStep();
      if (!session || session.token !== token || !ownsProfile()) return false;
      if (resume && current()?.kind !== 'teach') publish();
      return session?.token === token && ownsProfile();
    } catch (error) {
      if (!session || session.token !== token || !ownsProfile()) return false;
      session.phase = 'error';
      dialog().innerHTML = shell(
        `<h2 id="unit-title" tabindex="-1">这组内容暂时没有打开</h2><p>${h(error?.message ?? '请重新加载后再试。')}</p><button type="button" class="primary-button" data-action="${restart ? 'unit-restart' : 'unit-open'}" data-unit="${h(unitId)}"${expectedAttemptId !== undefined ? ` data-expected-attempt="${h(expectedAttemptId)}"` : ''}>重新打开这组</button>`,
      );
      focus($('unit-title'));
      return false;
    }
  }
  function cancel(eventOrOptions = {}) {
    const id = eventOrOptions?.target?.id ?? eventOrOptions?.id;
    if (id && id !== 'unit-dialog') return false;
    if (!isActive()) return false;
    eventOrOptions?.preventDefault?.();
    if (session?.attempt && !session.attempt.completed && eventOrOptions.record !== false && ownsProfile()) {
      captureInput();
      session.attempt.endedAt = time();
      publish();
    }
    stop();
    session = null;
    generation += 1;
    if (eventOrOptions.close !== false) closeOwn();
    if (eventOrOptions.restore !== false) restoreOrigin();
    return true;
  }
  function setPresentation(value) {
    if (!valid() || session.phase !== 'playing' || !['text', 'audio'].includes(value)) return;
    captureInput();
    session.presentation = value;
    if (current().kind === 'teach') {
      renderPlaying('unit-presentation');
      return;
    }
    const ui = uiFor();
    if (value === 'text') {
      if (!ui.textVisible) recordFor().textRevealCount = increment(recordFor().textRevealCount);
      ui.textVisible = true;
      ui.textWasDisplayed = true;
      recordFor().presentation = recordFor().audioRequestedCount ? 'mixed' : 'text';
      recordFor().lastAt = time();
      renderPlaying('unit-presentation');
      publish();
    } else {
      ui.textVisible = false;
      renderPlaying('unit-listen-target');
      requestTarget();
    }
  }
  function safeSpeak(text, language = 'en-US') {
    const failed = () => toast?.('可以直接对照页面上的文字继续。');
    try {
      const result = speak?.(text, language);
      if (result?.then)
        Promise.resolve(result).then((value) => {
          if (value === false) failed();
        }, failed);
      else if (!result) failed();
    } catch {
      toast?.('朗读暂时不可用，文字仍可使用。');
    }
  }
  const actions = {
    'unit-open': (button) =>
      open(button?.dataset?.unit, button, { expectedAttemptId: button?.dataset?.expectedAttempt }),
    'unit-start': (button) => open(button?.dataset?.unit, button),
    'unit-restart': (button) => open(button?.dataset?.unit, button, { restart: true }),
    'unit-close': cancel,
    'unit-map': () => {
      cancel();
      onMap?.();
    },
    'unit-next': next,
    'unit-choose': (button) => choose(button?.dataset?.option),
    'unit-presentation': (button) => setPresentation(button?.dataset?.presentation),
    'unit-listen-target': requestTarget,
    'unit-check-expression': checkExpression,
    'unit-check-order': checkOrder,
    'unit-reference': showReference,
    'unit-oral-check': showReference,
    'unit-self-confirm': () => {
      if (
        !valid() ||
        session.phase !== 'playing' ||
        current()?.kind !== 'express' ||
        recordFor().answered ||
        !uiFor().examples
      )
        return;
      captureInput();
      if (uiFor().draft.trim()) session.responses.set(current().id, uiFor().draft.trim());
      completedResponse(null, 'self-check');
    },
    'unit-pick': (button) => {
      if (!valid() || session.phase !== 'playing' || current()?.kind !== 'order' || recordFor().answered)
        return;
      const index = Number(button?.dataset?.index);
      const ui = uiFor();
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= current().tokens.length ||
        ui.picked.includes(index)
      )
        return;
      ui.picked.push(index);
      session.feedback = '';
      renderPlaying();
      focus(actionNode(ui.picked.length === current().tokens.length ? 'unit-check-order' : 'unit-pick'));
    },
    'unit-unpick': (button) => {
      if (!valid() || session.phase !== 'playing' || current()?.kind !== 'order' || recordFor().answered)
        return;
      const index = Number(button?.dataset?.position);
      if (!Number.isInteger(index) || index < 0 || index >= uiFor().picked.length) return;
      uiFor().picked.splice(index, 1);
      renderPlaying('unit-pick');
    },
    'unit-hint': () => {
      if (!valid() || session.phase !== 'playing' || !current()?.pitfall || recordFor().answered) return;
      captureInput();
      if (!uiFor().hint) recordFor().hintCount = increment(recordFor().hintCount);
      uiFor().hint = true;
      recordFor().lastAt = time();
      publish();
      renderPlaying('unit-hint');
    },
    'unit-clarify': () => {
      if (!valid() || session.phase !== 'playing' || !current()?.clarification) return;
      captureInput();
      uiFor().clarification = true;
      recordFor().clarificationCount = increment(recordFor().clarificationCount);
      recordFor().lastAt = time();
      safeSpeak(current().clarification.reply);
      publish();
      renderPlaying('unit-clarify');
    },
    'unit-listen-option': (button) => {
      if (!valid() || session.phase !== 'playing') return;
      const option = current()?.options?.find((item) => item.id === button?.dataset?.option);
      if (option) safeSpeak(option.english);
    },
    'unit-listen-example': (button) => {
      if (!valid() || session.phase !== 'playing' || !uiFor().examples) return;
      const option = current()?.options?.find((item) => item.id === button?.dataset?.option);
      if (option) safeSpeak(option.english);
    },
    'unit-listen-word': (button) => {
      if (!valid() || session.phase !== 'playing' || current()?.kind !== 'teach') return;
      const group = session.content.groups.find((item) => item.id === current().groupId);
      const word = session.content.words.find(
        (item) => item.id === button?.dataset?.word && group.wordIds.includes(item.id),
      );
      if (word) {
        recordFor().audioRequestedCount = increment(recordFor().audioRequestedCount);
        recordFor().lastAt = time();
        safeSpeak(`${word.english}. ${word.example}`);
        publish();
      }
    },
    'unit-listen-instruction': () => {
      if (valid() && current()) safeSpeak(`${current().title}。${current().prompt}`, 'zh-CN');
    },
    'unit-save-retry': () => {
      if (valid()) publish();
    },
    'unit-original-cards': (button) => {
      if (
        typeof onPreview !== 'function' ||
        !button ||
        button !== session?.previewControl ||
        button?.isConnected === false ||
        !dialog()?.open ||
        dialog().dataset.stage !== 'finished' ||
        button.dataset?.unitProfile !== String(session?.profileId ?? '') ||
        button.dataset?.unitToken !== String(session?.token) ||
        button.dataset?.unitAttempt !== session?.attempt?.id ||
        button.dataset?.unit !== session?.unitId ||
        !valid() ||
        session.phase !== 'finished'
      )
        return;
      const attempt = finishedAttempt();
      if (!attempt) {
        updateStatus();
        toast?.('这次课程的保留记录已更新，可以从当前课程记录重新选择。');
        return;
      }
      void onPreview(attempt, session.profileId, returnOrigin());
    },
    'unit-replay': () => {
      if (valid() && session.phase === 'finished') open(session.unitId, undefined, { restart: true });
    },
  };
  function handleAction(action, button) {
    if (!Object.hasOwn(actions, action)) return false;
    if (!button?.disabled) actions[action](button);
    return true;
  }
  function submit(eventOrForm) {
    const form = eventOrForm?.target ?? eventOrForm;
    if (form?.id !== 'unit-expression-form') return false;
    eventOrForm?.preventDefault?.();
    checkExpression();
    return true;
  }
  function onClosed(eventOrId) {
    const id = typeof eventOrId === 'string' ? eventOrId : eventOrId?.target?.id;
    return id === 'unit-dialog' ? cancel() : false;
  }
  function handleInput(eventOrInput) {
    const input = eventOrInput?.target ?? eventOrInput;
    if (
      input?.id !== 'unit-answer' ||
      !valid() ||
      session.phase !== 'playing' ||
      current()?.kind !== 'express' ||
      input.dataset?.step !== current().id
    )
      return false;
    uiFor().draft = String(input.value).slice(0, 400);
    return true;
  }
  function isActive() {
    return Boolean(session || dialog()?.open);
  }
  return {
    open,
    begin: open,
    handleAction,
    handle: handleAction,
    submit,
    handleSubmit: submit,
    handleInput,
    cancel,
    onClosed,
    getReturnOrigin: returnOrigin,
    isActive,
  };
}
