import { STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { loadAssessment, validateAssessmentContent } from './assessment-content.js';
import { renderAssessmentHistory, renderAssessmentResults } from './assessment-results-ui.js';
import {
  getAssessmentContinuation,
  getAssessmentSummary,
  hasNewerAssessmentAnswers,
  sanitizeAssessmentProgress,
  getAssessmentAttempt,
  getAssessmentReviewContinuation,
  getAssessmentMistakeIds,
} from './assessment-state.js';
import { escapeHtml as h } from './html.js';

export function createAssessmentController({
  getSave,
  getProfileId,
  onProgress,
  onChange,
  openDialog,
  closeDialog,
  getReturnFocus,
  onReview,
  onCourse,
  speak,
  stopSpeaking,
  toast,
  loadContent = loadAssessment,
} = {}) {
  let session = null,
    generation = 0;
  const $ = (id) => document.getElementById(id);
  const dialog = () => $('assessment-dialog');
  const owns = () => session && session.owner === getProfileId();
  const focus = (id) => $(id)?.focus({ preventScroll: true });
  const progress = () => sanitizeAssessmentProgress(getSave().assessments);
  const questions = () =>
    session.review
      ? session.attempt.questionIds.map((id) =>
          session.content.questions.find((question) => question.id === id),
        )
      : session.content.questions;
  const stamp = () =>
    Math.max(Date.now(), session?.attempt?.startedAt ?? 0, session?.attempt?.answers.at(-1)?.at ?? 0);
  function button(action, label, extra = '', disabled = false) {
    return `<button type="button" id="${h(action)}-${session.token}${extra ? '-' + h(extra) : ''}" class="${action === 'assessment-confirm' || action === 'assessment-retry-save' ? 'primary-button' : 'ghost-button'}" data-action="${h(action)}" data-assessment-token="${session.token}" data-assessment-owner="${h(session.owner)}"${extra ? ` data-value="${h(extra)}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;
  }
  function restore() {
    const node = $(session?.originId) || getReturnFocus?.();
    node?.focus({ preventScroll: true });
  }
  function shell(body) {
    dialog().dataset.stage = session.phase;
    dialog().dataset.assessment = session.meta.id;
    dialog().dataset.mode = session.review ? 'review' : session.mode.history ? 'history' : 'full';
    dialog().innerHTML = `<div class="foundation-shell assessment-shell"><header class="assessment-header"><div><span class="eyebrow">阶段 ${session.meta.number} · ${session.review ? '错题复练' : session.mode.history ? '测验记录' : '10题情境理解'}</span><h2 id="assessment-title" tabindex="-1">${h(session.meta.title)}</h2></div>${button('assessment-close', '关闭')}</header>${body}</div>`;
  }
  function render() {
    if (!owns()) return;
    if (session.phase === 'loading') {
      shell('<p role="status">正在加载本阶段的测验题目…</p>');
      return;
    }
    if (session.phase === 'error') {
      shell(`<p role="alert">${h(session.error)}</p>${button('assessment-retry-load', '重新加载题目')}`);
      return;
    }
    if (session.phase === 'history') {
      shell(renderAssessmentHistory(session.content, progress(), button));
      return;
    }
    if (session.phase === 'result') {
      shell(renderAssessmentResults(session.content, session.attempt, progress(), session.source, button));
      return;
    }
    const allQuestions = questions();
    const question = allQuestions[session.attempt.answers.length];
    const saving = session.saveState === 'pending';
    shell(
      `<p class="assessment-question-count">第 ${session.attempt.answers.length + 1} / ${allQuestions.length} 题 · 已确认 ${session.attempt.answers.length} 题${session.review ? ' · 错题复练' : ''}</p><p class="assessment-instructions">读题或手动听题后选择意思。${session.review ? '完成后查看这次复练结果。' : '交卷后统一显示答案与解析。'}</p><div class="assessment-stimulus"><p lang="en">${h(question.prompt)}</p>${button('assessment-listen', '听英文题目')}</div><h3 id="assessment-question" tabindex="-1">${h(question.question)}</h3><div class="assessment-options" role="group" aria-labelledby="assessment-question">${question.options.map((option) => `<button type="button" id="assessment-option-${session.token}-${h(option.id)}" class="assessment-option" data-action="assessment-select" data-assessment-token="${session.token}" data-assessment-owner="${h(session.owner)}" data-value="${h(option.id)}" aria-pressed="${session.selected === option.id}"${saving ? ' disabled' : ''}>${h(option.label)}</button>`).join('')}</div><p id="assessment-save-status" role="status">${saving ? '正在保存这题…' : session.saveState === 'failed' ? '这题暂未保存，选择仍在。请重试保存。' : '选择后点击确认，已确认的题目可以在稍后继续。'}</p><div class="assessment-footer">${session.saveState === 'failed' ? button('assessment-retry-save', '重试保存') : button('assessment-confirm', session.attempt.answers.length + 1 === allQuestions.length ? (session.review ? '确认并完成复练' : '确认并交卷') : '确认并下一题', '', !session.selected || saving)}</div>`,
    );
  }
  function cancel({ restoreFocus = true } = {}) {
    if (!session) return;
    stopSpeaking?.();
    if (dialog().open) closeDialog(dialog());
    if (restoreFocus && owns()) restore();
    session = null;
    generation++;
  }
  function stale() {
    toast?.('这次测验已在其他页面更新，请从当前阶段重新进入。');
    onChange?.();
    cancel();
  }
  function chosenAttempt(assessmentId, mode) {
    const saved = progress();
    if (mode.history || mode.restart || mode.restartReview) return null;
    if (mode.pastReviewId)
      return (
        saved.reviews?.find(
          (review) =>
            review.id === mode.pastReviewId &&
            review.assessmentId === assessmentId &&
            review.completed &&
            review.endedAt <= Date.now(),
        ) ?? null
      );
    if (mode.reviewSourceId) return getAssessmentReviewContinuation(saved, mode.reviewSourceId);
    if (mode.past)
      return mode.attemptId
        ? getAssessmentAttempt(saved, assessmentId, mode.attemptId)
        : getAssessmentSummary(saved, assessmentId).latestCompleted;
    return getAssessmentContinuation(saved, assessmentId);
  }
  async function open(assessmentId, origin, mode = {}) {
    const meta = STAGE_ASSESSMENTS.find((stage) => stage.id === assessmentId);
    if (!meta || (document.querySelector('dialog[open]') && !dialog().open)) return false;
    const { past = false, history = false, reviewSourceId, pastReviewId } = mode;
    const owner = getProfileId(),
      originId = origin?.id || session?.originId;
    const intended = chosenAttempt(assessmentId, mode);
    const sourceId = reviewSourceId || intended?.sourceAttemptId;
    const intendedSource = sourceId ? getAssessmentAttempt(progress(), assessmentId, sourceId) : null;
    cancel({ restoreFocus: false });
    const token = ++generation;
    session = {
      token,
      owner,
      originId,
      meta,
      mode,
      review: Boolean(reviewSourceId || pastReviewId),
      phase: 'loading',
      selected: null,
      saveState: 'saved',
    };
    render();
    openDialog(dialog());
    focus('assessment-title');
    try {
      const content = await loadContent(assessmentId);
      if (!session || session.token !== token || !owns()) return false;
      if (!validateAssessmentContent(content, assessmentId)) throw new Error('测验题目不完整。');
      const attempt = chosenAttempt(assessmentId, mode);
      if (attempt?.id !== intended?.id) {
        stale();
        return false;
      }
      if ((past || pastReviewId) && !attempt) throw new Error('没有可查看的已完成测验。');
      const source = sourceId ? getAssessmentAttempt(progress(), assessmentId, sourceId) : null;
      if (
        session.review &&
        (!source || source.id !== intendedSource?.id || !getAssessmentMistakeIds(source).length)
      )
        throw new Error('这次测验没有可复练的错题，请重新从记录进入。');
      session.content = content;
      session.source = source;
      session.attempt = attempt || {
        id: globalThis.crypto.randomUUID(),
        assessmentId,
        startedAt: Date.now(),
        endedAt: null,
        completed: false,
        answers: [],
        ...(source ? { sourceAttemptId: source.id, questionIds: getAssessmentMistakeIds(source) } : {}),
      };
      session.phase = history ? 'history' : past || pastReviewId ? 'result' : 'playing';
      render();
      focus('assessment-title');
      return true;
    } catch (error) {
      if (!session || session.token !== token || !owns()) return false;
      session.phase = 'error';
      session.error = error.message;
      render();
      focus('assessment-title');
      return false;
    }
  }
  async function saveAnswer() {
    if (!owns() || session.saveState === 'pending') return;
    const saved = (session.review ? progress().reviews : progress().attempts)?.find(
      (attempt) => attempt.id === session.attempt.id,
    );
    if (saved && hasNewerAssessmentAnswers(saved, session.attempt) && !session.pending) {
      stale();
      return;
    }
    const question = questions()[session.attempt.answers.length];
    if (!session.pending && !question.options.some((option) => option.id === session.selected)) return;
    const at = stamp();
    const answers = [...session.attempt.answers, { questionId: question.id, optionId: session.selected, at }];
    const snapshot = session.pending || {
      ...session.attempt,
      answers,
      endedAt: at,
      completed: answers.length === questions().length,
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
    if (!session || session.token !== token || !owns()) return;
    if (result?.error === 'assessment-updated') {
      stale();
      return;
    }
    if (result === false || result?.ok === false) {
      session.saveState = 'failed';
      render();
      focus('assessment-retry-save-' + token);
      return;
    }
    session.attempt = snapshot;
    session.pending = null;
    session.selected = null;
    session.saveState = 'saved';
    session.phase = snapshot.completed ? 'result' : 'playing';
    stopSpeaking?.();
    render();
    focus(snapshot.completed ? 'assessment-title' : 'assessment-question');
    onChange?.();
  }
  function handleAction(action, node) {
    if (
      !owns() ||
      !dialog().open ||
      !dialog().contains(node) ||
      $(node.id) !== node ||
      node.dataset.assessmentToken !== String(session.token) ||
      node.dataset.assessmentOwner !== session.owner
    )
      return;
    if (action === 'assessment-close') {
      cancel();
      return;
    }
    if (action === 'assessment-retry-load') {
      void open(session.meta.id, { id: session.originId }, session.mode);
      return;
    }
    if (action === 'assessment-replay' && ['result', 'history'].includes(session.phase)) {
      void open(session.meta.id, { id: session.originId }, { restart: true });
      return;
    }
    if (action === 'assessment-history' && session.phase === 'result') {
      void open(session.meta.id, { id: session.originId }, { history: true });
      return;
    }
    if (action === 'assessment-open-result' && ['history', 'result'].includes(session.phase)) {
      if (getAssessmentAttempt(progress(), session.meta.id, node.dataset.value))
        void open(session.meta.id, { id: session.originId }, { past: true, attemptId: node.dataset.value });
      return;
    }
    if (action === 'assessment-open-review-result' && session.phase === 'result') {
      void open(session.meta.id, { id: session.originId }, { pastReviewId: node.dataset.value });
      return;
    }
    if (action === 'assessment-practice-mistakes' && session.phase === 'result') {
      const sourceId = session.review ? session.source.id : session.attempt.id;
      if (node.dataset.value !== sourceId) return;
      void open(
        session.meta.id,
        { id: session.originId },
        { reviewSourceId: sourceId, restartReview: session.review },
      );
      return;
    }
    if (
      ['assessment-review-source', 'assessment-review-course'].includes(action) &&
      session.phase === 'result'
    ) {
      const question = questions().find((question) => question.id === node.dataset.value);
      if (!question) return;
      const origin = $(session.originId) || getReturnFocus?.();
      cancel({ restoreFocus: false });
      if (action === 'assessment-review-course') onCourse?.(question.sourceUnitId, origin);
      else onReview?.(question.sourceUnitId, origin);
      return;
    }
    if (session.phase !== 'playing') return;
    const question = questions()[session.attempt.answers.length];
    if (
      action === 'assessment-select' &&
      session.saveState !== 'pending' &&
      !session.pending &&
      question.options.some((option) => option.id === node.dataset.value)
    ) {
      session.selected = node.dataset.value;
      render();
      focus('assessment-option-' + session.token + '-' + session.selected);
    } else if (action === 'assessment-confirm' || action === 'assessment-retry-save') {
      void saveAnswer();
    } else if (action === 'assessment-listen') {
      speak?.(question.prompt);
    }
  }
  return {
    open,
    cancel,
    handleAction,
    isActive: () => Boolean(session),
    onClosed: () => {
      if (session && !dialog().open) cancel();
    },
  };
}
