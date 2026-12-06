import { escapeHtml as defaultEscape } from './html.js';
import {
  FOUNDATION_PACKS,
  getFoundationPack,
  getFoundationActivity,
  getFoundationMaterialIds,
  getFoundationPracticeActivityIds,
} from './foundation-content.js';
import { getFoundationSummary, getFoundationDifficulties } from './foundation-state.js';
import { getFoundationCoachFeedback } from './learning-feedback.js';
import { getFoundationRecordPractice, hasNewerPracticeAnswers } from './practice-resume-state.js';
import { getFoundationContinuations } from './practice-continuation-state.js';

const copy = (value) => JSON.parse(JSON.stringify(value));
const increment = (value) => Math.min(100, value + 1);

function attemptId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return `foundation-${[...bytes].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/** Delegated dialog UI. Learning records remain detached from the active save. */
export function createFoundationController({
  getSave,
  getSavedProgress,
  getProfileId,
  onProgress,
  onBridge,
  onMap,
  onClose,
  getBridge,
  speak,
  stopSpeaking,
  icon,
  escapeHtml = defaultEscape,
  openDialog,
  closeDialog,
  toast,
} = {}) {
  let session = null;
  let origin = null;
  let originKey = null;
  let pickerToken = 0;
  const h = (value) => escapeHtml(String(value ?? ''));
  const symbol = (name) => icon?.(name) || '';
  const $ = (id) => globalThis.document?.getElementById(id);
  const game = () => $('foundation-dialog');
  const picker = () => $('foundation-picker-dialog');
  const pack = () => session && getFoundationPack(session.packId);
  const current = () => session && getFoundationActivity(session.attempt.activityIds[session.activityIndex]);
  const stop = () => stopSpeaking?.();

  function focus(element) {
    if (!element || element.isConnected === false || typeof element.focus !== 'function') return;
    if (typeof element.getClientRects === 'function' && !element.getClientRects().length) return;
    element.focus({ preventScroll: true });
  }
  function actionElement(action, data = {}) {
    return [...(game()?.querySelectorAll('[data-action]') || [])].find(
      (element) =>
        element.dataset.action === action &&
        Object.entries(data).every(([key, value]) => element.dataset[key] === value),
    );
  }
  function focusAction(action, data = {}) {
    focus(actionElement(action, data));
  }
  function rememberOrigin(button) {
    const element = button || globalThis.document?.activeElement;
    if (
      !element ||
      ['BODY', 'HTML'].includes(element.tagName) ||
      element.closest?.('#foundation-dialog, #foundation-picker-dialog')
    )
      return;
    origin = element;
    originKey = {
      id: element.id,
      action: element.dataset?.action,
      pack: element.dataset?.pack,
      targets: element.dataset?.targets,
      page: element.dataset?.page,
    };
  }
  function restoreOrigin() {
    if (origin?.isConnected && (!origin.getClientRects || origin.getClientRects().length)) {
      focus(origin);
      return;
    }
    const sameId = originKey?.id && $(originKey.id);
    if (sameId) {
      focus(sameId);
      return;
    }
    const replacement =
      originKey?.action &&
      [...(globalThis.document?.querySelectorAll('[data-action]') || [])].find((element) =>
        ['action', 'pack', 'targets', 'page'].every((key) => element.dataset[key] === originKey[key]),
      );
    focus(
      replacement || globalThis.document?.querySelector('.main-nav [aria-current="page"]') || $('main-view'),
    );
  }
  function openOwn(dialog) {
    if (!dialog || dialog.open) return;
    if (openDialog) openDialog(dialog);
    else dialog.showModal?.();
  }
  function closeOwn(dialog) {
    if (!dialog?.open) return;
    if (closeDialog) closeDialog(dialog);
    else dialog.close?.();
  }
  function ownsProfile() {
    return !session || session.profileId === (getProfileId?.() ?? null);
  }
  function validSession() {
    if (!session) return false;
    if (!ownsProfile()) {
      cancel({ record: false });
      return false;
    }
    if (session.resumedCount !== undefined) {
      const latest = getFoundationRecordPractice(
        getSavedProgress?.() ?? getSave?.()?.foundations,
        session.attempt.id,
      );
      if (hasNewerPracticeAnswers(latest?.attempt, session.attempt, 'activityId')) {
        toast?.('这次词句练习已在另一个页面更新，请从当前记录继续。');
        cancel({ record: false });
        return false;
      }
    }
    return true;
  }
  function timestamp() {
    return Math.max(
      0,
      Date.now(),
      session?.attempt.startedAt || 0,
      ...(session?.attempt.rounds.map((record) => record.lastAt || 0) || []),
    );
  }
  function isCurrent(attempt, activityId) {
    return (
      session?.attempt.id === attempt &&
      ownsProfile() &&
      current()?.id === activityId &&
      session.phase === 'picture'
    );
  }
  function statusHtml() {
    if (!session) return '';
    const text =
      session.saveStatus === 'failed'
        ? '这次记录暂时未保存。页面里的练习还在，可以继续或再试保存。'
        : session.saveStatus === 'pending'
          ? '正在保存学习记录…'
          : '学习记录已保存到当前档案。';
    return `<span>${h(text)}</span>${session.saveStatus === 'failed' ? '<button type="button" class="ghost-button" data-action="foundation-save-retry">再试保存</button>' : ''}`;
  }
  function updateSaveStatus() {
    const area = $('foundation-save-status');
    if (!area || !session) return;
    const wasRetry = globalThis.document?.activeElement?.dataset?.action === 'foundation-save-retry';
    area.dataset.state = session.saveStatus;
    area.innerHTML = statusHtml();
    if (wasRetry) {
      if (session.saveStatus === 'failed') focusAction('foundation-save-retry');
      else
        focus(
          actionElement('foundation-continue') || actionElement('foundation-bridge') || $('foundation-title'),
        );
    }
  }
  function publish() {
    if (!session || !ownsProfile()) return;
    const id = session.attempt.id;
    const revision = ++session.saveRevision;
    session.saveStatus = 'pending';
    updateSaveStatus();
    const settle = (success) => {
      if (session?.attempt.id !== id || !ownsProfile()) return;
      if (success) session.savedRevision = Math.max(session.savedRevision, revision);
      if (revision !== session.saveRevision) return;
      session.saveStatus = success ? 'saved' : 'failed';
      updateSaveStatus();
      if (!success) toast?.('这次记录暂时未保存，保持页面打开可以继续练习或重试。');
    };
    try {
      const result = onProgress?.(copy(session.attempt), session.profileId);
      if (result?.then)
        Promise.resolve(result).then(
          (value) => settle(value !== false && value?.ok !== false),
          () => settle(false),
        );
      else settle(result !== false && result?.ok !== false);
    } catch {
      settle(false);
    }
  }
  function cancel(eventOrOptions = {}) {
    const dialogId = eventOrOptions?.target?.id || eventOrOptions?.id;
    if (dialogId && !['foundation-dialog', 'foundation-picker-dialog'].includes(dialogId)) return false;
    if (!isActive()) return false;
    eventOrOptions?.preventDefault?.();
    if (session && !session.attempt.completed && eventOrOptions?.record !== false && ownsProfile()) {
      session.attempt.endedAt = timestamp();
      publish();
    }
    stop();
    session = null;
    closeOwn(game());
    closeOwn(picker());
    if (!onClose?.()) restoreOrigin();
    return true;
  }
  function image(word) {
    return `<img src="${h(word.image)}" alt="" aria-hidden="true" />`;
  }
  function wordById(id) {
    return pack()?.words.find((word) => word.id === id);
  }
  function phraseById(id) {
    return pack()?.words.find((word) => word.phraseId === id);
  }
  function meaningById(id) {
    return pack()?.words.find((word) => word.meaningId === id);
  }
  function intro(item) {
    const mode = getSave?.()?.profile?.mode;
    if (mode === 'interest')
      return `一起${item.id === 'foundation-food' ? '准备午餐' : item.id === 'foundation-places' ? '挑一个目的地' : '认认纪念品的价牌'}。${item.description}`;
    return mode === 'practical' ? item.description : `先看意思，再试着选择。${item.description}`;
  }
  function openPicker(button) {
    const dialog = picker();
    if (!dialog) return false;
    rememberOrigin(button);
    if (session) cancel();
    stop();
    pickerToken++;
    const progress = getSave?.()?.foundations;
    const continuations = getFoundationContinuations(getSavedProgress?.() ?? progress);
    const summary = getFoundationSummary(progress);
    const difficulties = getFoundationDifficulties(progress);
    dialog.innerHTML = `<div class="game-topbar"><div><span class="eyebrow">WORDS FOR A SMALL TASK</span><h2 id="foundation-picker-title" tabindex="-1">先认词句，再把它们用起来</h2></div><button type="button" class="close-button icon-button" data-action="foundation-picker-close" aria-label="关闭基础包选择">${symbol('close')}</button></div><p class="context-line">基础包有词卡、找图、短句配对和一次情境选择。短热身与基础包分别记录。</p><div class="foundation-picker-grid">${FOUNDATION_PACKS.map(
      (item) => {
        const done = Boolean(progress?.packs?.[item.id]);
        const hasContinuation = continuations.some((model) => model.contentId === item.id);
        const targets = difficulties
          .filter((card) => card.packId === item.id && card.practiceStatus !== 'smooth')
          .slice(0, 2);
        return `<article class="foundation-pack-card" data-pack="${h(item.id)}" data-completed="${done}">${image(item.words[0])}<h3>${h(item.title)}</h3><p>${h(item.subtitle)}</p><p class="foundation-pack-meta">${item.words.length} 张词卡 · 6 项练习 · 约 ${item.minutes} 分钟</p>${continuationHtml(item, continuations)}<button type="button" class="${done || hasContinuation ? 'secondary' : 'primary'}-button" data-action="foundation-start" data-pack="${h(item.id)}">${done ? '完整再练一遍' : hasContinuation ? '重新从词卡开始' : '从这组开始'} ${symbol(done ? 'rotate' : 'arrow')}</button>${targets.length ? `<button type="button" class="ghost-button" data-action="foundation-practice" data-pack="${h(item.id)}" data-targets="${h(targets.map((card) => card.activityId).join(','))}">把近期卡点再练 3 项</button>` : ''}</article>`;
      },
    ).join(
      '',
    )}</div><p class="foundation-note">基础包完成 ${summary.completedCount} / ${summary.totalCount}。听不清或声音不可用时，可以看英文继续。</p>`;
    openOwn(dialog);
    dialog.scrollTop = 0;
    focus($('foundation-picker-title'));
    return true;
  }
  function continuationHtml(item, models) {
    const model = models.find((model) => model.contentId === item.id);
    if (!model) return '';
    return `<div class="practice-continuation"><p>上次已确认 ${model.confirmedCount} / ${model.totalCount} 项，原来的答案会保留。</p><button type="button" id="foundation-resume-${h(model.attemptId)}" class="primary-button" data-action="foundation-resume" data-pack="${h(item.id)}" data-attempt="${h(model.attemptId)}" data-continuation-profile="${h(getProfileId?.() ?? '')}" data-continuation-token="${pickerToken}">${model.mode === 'practice' ? '继续这次三项复练' : '继续这次词句练习'} ${symbol('arrow')}</button></div>`;
  }
  function resumeFromPicker(button) {
    const dialog = picker();
    if (
      !dialog?.open ||
      button?.isConnected === false ||
      !dialog.contains(button) ||
      button.dataset.continuationProfile !== (getProfileId?.() ?? '') ||
      button.dataset.continuationToken !== String(pickerToken)
    )
      return false;
    const latest = getFoundationContinuations(getSavedProgress?.() ?? getSave?.()?.foundations).find(
      (model) => model.contentId === button.dataset.pack,
    );
    if (
      !latest ||
      latest.attemptId !== button.dataset.attempt ||
      !begin(latest.contentId, { savedAttemptId: latest.attemptId })
    ) {
      toast?.('上次词句练习记录已更新，可以从当前基础包重新选择。');
      openPicker();
      return false;
    }
    return true;
  }
  function begin(packId, { mode = 'learn', targetActivityIds = [], savedAttemptId } = {}) {
    const item = getFoundationPack(packId);
    if (!item || !['learn', 'practice'].includes(mode) || !game()) return false;
    const recorded = savedAttemptId
      ? getFoundationRecordPractice(getSavedProgress?.() ?? getSave?.()?.foundations, savedAttemptId)
      : null;
    if (savedAttemptId && (!recorded || recorded.attempt.packId !== packId)) return false;
    if (recorded) {
      mode = recorded.attempt.mode;
      targetActivityIds = recorded.attempt.targetActivityIds;
    }
    rememberOrigin();
    if (session) cancel();
    const requested = new Set(Array.isArray(targetActivityIds) ? targetActivityIds : []);
    const targets =
      mode === 'practice'
        ? item.activities
            .filter((activity) => requested.has(activity.id))
            .slice(0, 2)
            .map((activity) => activity.id)
        : [];
    const activityIds =
      recorded?.attempt.activityIds ||
      (mode === 'practice'
        ? getFoundationPracticeActivityIds(item.id, targets)
        : item.activities.map((activity) => activity.id));
    if (mode === 'practice' && activityIds.length !== 3) return false;
    stop();
    closeOwn(picker());
    session = {
      packId: item.id,
      mode,
      profileId: getProfileId?.() ?? null,
      activityIndex: 0,
      phase: 'vocabulary',
      returnPhase: null,
      selectedPairId: null,
      preferredPresentation: 'text',
      ui: new Map(),
      feedback: '',
      tone: 'neutral',
      coachEvent: null,
      coachActivityId: null,
      saveStatus: 'pending',
      saveRevision: 0,
      savedRevision: 0,
      materialsRendered: false,
      attempt: {
        id: attemptId(),
        packId: item.id,
        mode,
        startedAt: timestamp(),
        endedAt: null,
        completed: false,
        targetActivityIds: targets,
        activityIds: [...activityIds],
        shownWordIds: [],
        shownPhraseIds: [],
        rounds: [],
      },
    };
    if (recorded && !recorded.attempt.completed) {
      session.attempt = copy(recorded.attempt);
      session.attempt.endedAt = null;
      session.activityIndex = recorded.activityIndex;
      session.resumedCount = recorded.answeredCount;
      const pending = session.attempt.rounds.find((round) => round.activityId === current()?.id);
      session.preferredPresentation = pending?.presentation === 'audio-requested' ? 'audio' : 'text';
    }
    renderVocabulary();
    openOwn(game());
    focus($('foundation-title'));
    return true;
  }
  function header() {
    const item = pack();
    return `<div class="game-topbar"><div><span class="game-region">${symbol(item.icon)} ${session.mode === 'practice' ? '基础卡点再练 · 3 项' : '基础词卡与配对'}</span><span class="game-header-label">${h(item.title)}</span></div><button type="button" class="close-button icon-button" data-action="foundation-close" aria-label="退出这次基础练习">${symbol('close')}</button></div>`;
  }
  function track() {
    const count = session.attempt.rounds.filter((record) => record.answered).length;
    const labels =
      session.mode === 'practice'
        ? ['先看词句', '再练三项', '完成回顾']
        : ['认识', '找图', '配对', '试选一句'];
    const active =
      session.phase === 'vocabulary'
        ? 0
        : session.phase === 'finished'
          ? labels.length
          : session.mode === 'practice'
            ? 1
            : session.phase === 'picture'
              ? 1
              : session.phase === 'pair'
                ? 2
                : 3;
    return `<div class="foundation-track" aria-label="基础练习进度">${labels.map((label, index) => `<span data-state="${index < active ? 'done' : index === active ? 'active' : 'pending'}"><b aria-hidden="true">${index < active ? symbol('check') : index + 1}</b>${label}</span>`).join('')}</div><p class="foundation-progress-count">已完成 ${count} / ${session.attempt.activityIds.length} 项${session.mode === 'practice' ? ' · 本次三项已固定' : ''}</p>`;
  }
  function shell(content, footer = '') {
    const dialog = game();
    dialog.dataset.stage = session.phase;
    dialog.dataset.mode = session.mode;
    dialog.dataset.pack = session.packId;
    dialog.dataset.activityId = ['picture', 'pair', 'use'].includes(session.phase)
      ? session.selectedPairId || current()?.id || ''
      : '';
    return `<div class="foundation-shell" data-stage="${h(session.phase)}">${header()}${track()}<div class="game-content">${content}<div id="foundation-save-status" class="foundation-save-status" data-state="${h(session.saveStatus)}" role="status" aria-live="polite">${statusHtml()}</div></div>${footer}</div>`;
  }
  function materialsReady() {
    const required = getFoundationMaterialIds(session.packId, session.attempt.activityIds);
    return (
      required.wordIds.every((id) => session.attempt.shownWordIds.includes(id)) &&
      required.phraseIds.every((id) => session.attempt.shownPhraseIds.includes(id))
    );
  }
  function titleHtml(text) {
    return `<div class="foundation-prompt-heading"><h2 id="foundation-title" class="game-prompt" tabindex="-1">${h(text)}</h2><button type="button" class="ghost-button" data-action="foundation-listen-instruction" aria-label="朗读完整中文说明">${symbol('sound')} 听中文</button></div>`;
  }
  function renderVocabulary() {
    session.phase = 'vocabulary';
    const item = pack();
    const practice =
      session.mode === 'practice'
        ? `<p class="foundation-practice-note">这次只练 3 项：${session.attempt.activityIds.map((id) => h(getFoundationActivity(id).title)).join('、')}。先对照这些词句，目标不会因回看或重听改变。</p>`
        : '';
    game().innerHTML = shell(
      `${titleHtml('先看这些词和用法')}<p class="context-line">${h(intro(item))}</p>${practice}${session.resumedCount !== undefined ? `<p class="foundation-practice-note" data-practice-resumed="true">已恢复这次词句练习，保留已确认的 ${session.resumedCount} / ${session.attempt.activityIds.length} 项。${session.resumedCount === session.attempt.activityIds.length ? '继续后可以完成这次练习。' : '看过词句后，接着未完成的一项练。'}</p>` : ''}<div class="foundation-word-grid">${item.words.map((word) => `<article class="foundation-word-card" data-foundation-word="${h(word.id)}">${image(word)}<div class="foundation-word-name"><strong lang="en">${h(word.english)}</strong><span>${h(word.translation)}</span></div><p class="foundation-card-phrase" data-foundation-phrase="${h(word.phraseId)}" lang="en">${h(word.phrase)}</p><p>${h(word.phraseTranslation)}</p><div class="foundation-word-audio"><button type="button" class="ghost-button" data-action="foundation-listen-word" data-word="${h(word.id)}" data-source="word">${symbol('sound')} 听单词</button><button type="button" class="ghost-button" data-action="foundation-listen-word" data-word="${h(word.id)}" data-source="phrase">${symbol('sound')} 听例句</button></div></article>`).join('')}</div><p class="foundation-note">可以先看中英文，也可以点朗读。回到练习时，已配对的内容会保留。</p>${!session.returnPhase ? presentationPicker() : ''}`,
      `<div class="game-footer"><div class="game-actions"><button type="button" class="primary-button" data-action="foundation-continue">${session.returnPhase ? '回到刚才的页面' : session.resumedCount !== undefined ? '继续这次词句练习' : '看过词句，开始练习'} ${symbol('arrow')}</button></div></div>`,
    );
    const shownWords = new Set(
      [...(game().querySelectorAll('[data-foundation-word]') || [])].map(
        (element) => element.dataset.foundationWord,
      ),
    );
    const shownPhrases = new Set(
      [...(game().querySelectorAll('[data-foundation-phrase]') || [])].map(
        (element) => element.dataset.foundationPhrase,
      ),
    );
    session.materialsRendered = item.words.every(
      (word) => shownWords.has(word.id) && shownPhrases.has(word.phraseId),
    );
    if (session.materialsRendered) {
      const previous = session.attempt.shownWordIds.length + session.attempt.shownPhraseIds.length;
      session.attempt.shownWordIds = item.words.map((word) => word.id);
      session.attempt.shownPhraseIds = item.words.map((word) => word.phraseId);
      if (previous !== item.words.length * 2) publish();
    }
    game().scrollTop = 0;
    focus($('foundation-title'));
  }
  function presentationPicker() {
    const selected =
      session.phase === 'vocabulary' ? session.preferredPresentation : uiFor(current().id).presentationMode;
    return `<div class="foundation-presentation" role="group" aria-label="选择找图的呈现方式"><button type="button" class="ghost-button" data-action="foundation-presentation" data-presentation="audio" aria-pressed="${selected === 'audio'}">${symbol('sound')} 先听再找</button><button type="button" class="ghost-button" data-action="foundation-presentation" data-presentation="text" aria-pressed="${selected === 'text'}">看英文找图</button></div>`;
  }
  function uiFor(activityId) {
    if (!session.ui.has(activityId))
      session.ui.set(activityId, {
        hintVisible: false,
        referenceVisible: false,
        presentationMode: session.preferredPresentation,
        targetVisible: session.preferredPresentation !== 'audio',
        textWasDisplayed: session.preferredPresentation !== 'audio',
        lastWrongOptionId: null,
      });
    return session.ui.get(activityId);
  }
  function recordFor(activityId) {
    let record = session.attempt.rounds.find((item) => item.activityId === activityId);
    if (!record) {
      const activity = getFoundationActivity(activityId);
      record = {
        activityId,
        type: activity.type,
        wrongOptionIds: [],
        hintCount: 0,
        referenceCount: 0,
        textRevealCount: 0,
        audioRequestedCount: 0,
        presentation: 'text',
        answered: false,
        optionId: null,
        lastAt: timestamp(),
      };
      session.attempt.rounds.push(record);
    }
    return record;
  }
  function pairIds() {
    return session.mode === 'learn'
      ? session.attempt.activityIds.filter((id) => getFoundationActivity(id).type === 'pair')
      : [current().id];
  }
  function supportActivity() {
    if (session.phase !== 'pair') return current();
    if (session.mode === 'practice') return current();
    return session.selectedPairId ? getFoundationActivity(session.selectedPairId) : null;
  }
  function answeredStage() {
    return session.phase === 'pair'
      ? pairIds().every((id) => recordFor(id).answered)
      : recordFor(current().id).answered;
  }
  function feedbackHtml() {
    return `<div id="foundation-feedback" class="feedback" data-tone="${h(session.tone)}" role="status" aria-live="polite" aria-atomic="true">${h(session.feedback)}</div>${coachHtml()}`;
  }
  function coachFeedback() {
    if (!session || session.phase === 'vocabulary') return null;
    return getFoundationCoachFeedback({
      packId: session.packId,
      mode: session.mode,
      activityId: session.coachActivityId,
      attempt: session.attempt,
      event: session.phase === 'finished' ? 'complete' : session.coachEvent,
    });
  }
  function coachHtml() {
    const coach = coachFeedback();
    return coach
      ? `<aside class="learning-coach" aria-label="${h(coach.speaker)}的回应"><span class="learning-coach-speaker">${h(coach.speaker)}</span><p class="learning-coach-english" lang="en">${h(coach.english)}</p><p class="learning-coach-translation">${h(coach.translation)}</p><button type="button" class="ghost-button learning-coach-audio" data-action="foundation-listen-coach">${symbol('sound')} 听角色回应</button></aside>`
      : '';
  }
  function listenCoach() {
    if (!validSession()) return;
    const coach = coachFeedback();
    if (!coach) return;
    const id = session.attempt.id;
    let warned = false;
    const unavailable = () => {
      if (warned || session?.attempt.id !== id || !ownsProfile()) return;
      warned = true;
      toast?.('角色回应暂时无法朗读，可以直接看中英文。');
    };
    stop();
    try {
      const requested = speak?.(coach.english, 'en-US', { onError: unavailable });
      if (requested?.then)
        Promise.resolve(requested).then((success) => {
          if (success === false) unavailable();
        }, unavailable);
      else if (!requested) unavailable();
    } catch {
      unavailable();
    }
  }
  function supportHtml() {
    const activity = supportActivity();
    if (!activity || recordFor(activity.id).answered) return '';
    const ui = uiFor(activity.id);
    const reference = activity.correctOptionIds
      .map((id) =>
        activity.type === 'picture'
          ? `${wordById(id).english} · ${wordById(id).translation}`
          : activity.type === 'pair'
            ? `${phraseById(activity.phraseId).phrase} → ${meaningById(id).meaning}`
            : `${phraseById(id).phrase} · ${phraseById(id).phraseTranslation}`,
      )
      .join(' / ');
    return `${ui.hintVisible ? `<p class="foundation-hint" id="foundation-hint">${h(activity.hint)}</p>` : ''}${ui.referenceVisible ? `<div class="foundation-reference" id="foundation-reference"><span>这次可以这样对应，仍要自己选择：</span><p>${h(reference)}</p></div>` : ''}`;
  }
  function footer() {
    const activity = supportActivity();
    const ui = activity && uiFor(activity.id);
    const canSupport = activity && !recordFor(activity.id).answered;
    return `<div class="game-footer"><div class="game-helper"><button type="button" class="ghost-button" data-action="foundation-review-cards">${symbol('book')} 回看词句卡</button>${canSupport ? `<button type="button" class="ghost-button" data-action="${ui.hintVisible ? 'foundation-hide-hint' : 'foundation-hint'}">${ui.hintVisible ? '收起提示' : '给我一点提示'}</button><button type="button" class="ghost-button" data-action="${ui.referenceVisible ? 'foundation-hide-reference' : 'foundation-reference'}">${ui.referenceVisible ? '收起参考' : '看直接参考'}</button>` : ''}</div><div class="game-actions"><button type="button" class="primary-button" data-action="foundation-continue" ${answeredStage() ? '' : 'disabled'}>${session.activityIndex === session.attempt.activityIds.length - 1 ? '完成这次练习' : '继续下一步'} ${symbol('arrow')}</button></div></div>`;
  }
  function pictureHtml(activity) {
    const ui = uiFor(activity.id);
    const record = recordFor(activity.id);
    const target = wordById(activity.targetWordId);
    return `${titleHtml(ui.targetVisible ? '对照目标词，找到对应图片' : '听听目标词，找到对应图片')}<p class="context-line">${h(activity.prompt)}</p>${presentationPicker()}<div class="foundation-target"><button type="button" class="audio-button" data-action="foundation-listen-target" aria-label="重听目标词">${symbol('sound')}</button>${ui.targetVisible ? `<span lang="en" data-target-visible="true">${h(target.english)}</span>` : '<span class="foundation-target-hidden">先听目标词，再选择图片旁的意思</span>'}${!ui.targetVisible ? '<button type="button" class="ghost-button" data-action="foundation-reveal-target">看目标词</button>' : ''}</div><div class="foundation-picture-options" aria-label="选择对应的图片和中文意思">${activity.optionWordIds
      .map((id) => {
        const word = wordById(id);
        const result =
          record.answered && record.optionId === id
            ? 'correct'
            : record.wrongOptionIds.includes(id)
              ? 'wrong'
              : '';
        return `<button type="button" class="foundation-picture-option" data-action="foundation-choose" data-option="${h(id)}" data-result="${result}" ${record.answered ? 'disabled' : ''}>${image(word)}<span>${h(word.translation)}</span>${ui.targetVisible ? `<span class="foundation-option-english" lang="en">${h(word.english)}</span>` : ''}</button>`;
      })
      .join(
        '',
      )}</div><p class="foundation-note">图片旁保留中文帮助理解。声音或图片不可用时，也可以看英文和文字继续选择。</p>`;
  }
  function pairHtml() {
    const ids = pairIds();
    const selected = session.mode === 'practice' ? current().id : session.selectedPairId;
    const rightIds = [...new Set(ids.flatMap((id) => getFoundationActivity(id).optionMeaningIds))];
    // Numbers follow the content IDs, so practice and card review keep the same pairs.
    const numbers = new Map(
      pack()
        .activities.filter((activity) => activity.type === 'pair')
        .map((activity, index) => [activity.id, index + 1]),
    );
    const locked = new Map(
      ids.filter((id) => recordFor(id).answered).map((id) => [recordFor(id).optionId, id]),
    );
    return `${titleHtml(session.mode === 'practice' ? '把这句和中文意思再对一次' : '把三句英文和中文意思配好')}<p class="context-line">${session.mode === 'practice' ? '英文短句已固定。选它对应的中文意思，选错可以继续。' : '先点左边一句英文，再点右边的中文意思。可以改选英文；配好的会保留。'}配好后，相同编号是一对。</p><div class="foundation-pair-columns"><div class="foundation-pair-column"><h3>英文短句</h3>${ids
      .map((id) => {
        const activity = getFoundationActivity(id);
        const record = recordFor(id);
        const word = phraseById(activity.phraseId);
        return `<button type="button" class="foundation-pair-option" data-action="foundation-pair-left" data-activity="${h(id)}"${record.answered ? ` data-pair-number="${numbers.get(id)}"` : ''} data-selected="${selected === id}" data-result="${record.answered ? 'correct' : ''}" aria-pressed="${selected === id}" ${record.answered || session.mode === 'practice' ? 'disabled' : ''}><span lang="en">${h(word.phrase)}</span><span class="foundation-pair-state">${record.answered ? `已配对 ${numbers.get(id)}` : selected === id ? '已选中' : '选择这句'}</span></button>`;
      })
      .join('')}</div><div class="foundation-pair-column"><h3>中文意思</h3>${rightIds
      .map((id) => {
        const word = meaningById(id);
        const ui = selected && uiFor(selected);
        const result = locked.has(id) ? 'correct' : ui?.lastWrongOptionId === id ? 'wrong' : '';
        const number = numbers.get(locked.get(id));
        return `<button type="button" class="foundation-pair-option" data-action="foundation-pair-right" data-option="${h(id)}"${locked.has(id) ? ` data-pair-number="${number}"` : ''} data-result="${result}" ${locked.has(id) || !selected ? 'disabled' : ''}><span>${h(word.meaning)}</span><span class="foundation-pair-state">${locked.has(id) ? `已配对 ${number}` : '对应这句'}</span></button>`;
      })
      .join(
        '',
      )}</div></div><p id="foundation-pair-selection" class="foundation-pair-selection" role="status" aria-live="polite">${ids.every((id) => recordFor(id).answered) ? '这页的配对已完成，相同编号是一对，可以继续。' : selected ? `已选：${h(phraseById(getFoundationActivity(selected).phraseId).phrase)}。再选对应的中文意思。` : `还剩 ${ids.filter((id) => !recordFor(id).answered).length} 对。先选择一句英文。`}</p>${selected && !recordFor(selected).answered ? `<button type="button" class="ghost-button foundation-listen-selected" data-action="foundation-listen-target">${symbol('sound')} 听选中的英文短句</button>` : ''}`;
  }
  function useHtml(activity) {
    const record = recordFor(activity.id);
    return `${titleHtml(activity.title)}<p class="context-line">${h(activity.prompt)}</p><div class="foundation-use-options" aria-label="选择刚才词卡中的一句英文">${activity.optionPhraseIds
      .map((id) => {
        const word = phraseById(id);
        const result =
          record.answered && record.optionId === id
            ? 'correct'
            : record.wrongOptionIds.includes(id)
              ? 'wrong'
              : '';
        return `<button type="button" class="answer-option" data-action="foundation-choose" data-option="${h(id)}" data-result="${result}" ${record.answered ? 'disabled' : ''}><span lang="en">${h(word.phrase)}</span></button>`;
      })
      .join('')}</div>`;
  }
  function renderScene() {
    const activity = current();
    if (!activity || !game()) return;
    const content =
      session.phase === 'picture'
        ? pictureHtml(activity)
        : session.phase === 'pair'
          ? pairHtml()
          : useHtml(activity);
    game().innerHTML = shell(`${content}${supportHtml()}${feedbackHtml()}`, footer());
  }
  function enterActivity() {
    const activity = current();
    session.phase = activity.type;
    session.feedback = '';
    session.tone = 'neutral';
    session.coachEvent = null;
    session.coachActivityId = null;
    session.selectedPairId = session.mode === 'practice' && activity.type === 'pair' ? activity.id : null;
    if (activity.type === 'pair') pairIds().forEach((id) => recordFor(id));
    else recordFor(activity.id);
    renderScene();
    game().scrollTop = 0;
    publish();
    focus($('foundation-title'));
    if (activity.type === 'picture' && uiFor(activity.id).presentationMode === 'audio') requestAudio();
  }
  function choose(optionId) {
    if (!validSession() || !['picture', 'use'].includes(session.phase) || session.attempt.completed) return;
    const activity = current();
    const record = recordFor(activity.id);
    if (record.answered || !activity.optionIds.includes(optionId)) return;
    answer(activity, optionId);
    renderScene();
    publish();
    if (record.answered) focusAction('foundation-continue');
    else focusAction('foundation-choose', { option: optionId });
  }
  function answer(activity, optionId) {
    const record = recordFor(activity.id);
    const ui = uiFor(activity.id);
    record.lastAt = timestamp();
    if (activity.correctOptionIds.includes(optionId)) {
      record.answered = true;
      record.optionId = optionId;
      session.feedback = activity.feedback;
      session.tone = 'success';
      session.coachEvent = 'correct';
      session.coachActivityId = activity.id;
      return;
    }
    if (!record.wrongOptionIds.includes(optionId)) record.wrongOptionIds.push(optionId);
    ui.lastWrongOptionId = optionId;
    const selected =
      activity.type === 'picture'
        ? wordById(optionId).translation
        : activity.type === 'pair'
          ? meaningById(optionId).meaning
          : phraseById(optionId).phraseTranslation;
    session.feedback = `你选的是“${selected}”。${activity.type === 'picture' ? '再听或看看目标词，对照词卡里的名字。' : activity.type === 'pair' ? '这句和所选意思还没有对应上，英文仍保持选中，可以换一个中文意思。' : '再对照这次情境里想要的内容，可以换一句回应。'}`;
    session.tone = 'hint';
    session.coachEvent = 'retry';
    session.coachActivityId = activity.id;
  }
  function selectPair(activityId) {
    if (
      !validSession() ||
      session.phase !== 'pair' ||
      session.mode !== 'learn' ||
      !pairIds().includes(activityId) ||
      recordFor(activityId).answered
    )
      return;
    session.selectedPairId = activityId;
    session.feedback = '';
    session.tone = 'neutral';
    session.coachEvent = null;
    session.coachActivityId = null;
    renderScene();
    focusAction('foundation-pair-left', { activity: activityId });
  }
  function pairRight(optionId) {
    if (!validSession() || session.phase !== 'pair' || session.attempt.completed) return;
    const activity = supportActivity();
    if (
      !activity ||
      recordFor(activity.id).answered ||
      !activity.optionIds.includes(optionId) ||
      pairIds().some((id) => recordFor(id).answered && recordFor(id).optionId === optionId)
    )
      return;
    answer(activity, optionId);
    const answered = recordFor(activity.id).answered;
    if (answered && session.mode === 'learn') session.selectedPairId = null;
    renderScene();
    publish();
    if (answeredStage()) focusAction('foundation-continue');
    else if (answered && session.mode === 'learn') {
      const next = pairIds().find((id) => !recordFor(id).answered);
      focusAction('foundation-pair-left', { activity: next });
    } else focusAction('foundation-pair-right', { option: optionId });
  }
  function continueLearning() {
    if (!validSession()) return;
    stop();
    if (session.phase === 'vocabulary') {
      if (!session.materialsRendered || !materialsReady()) return;
      if (session.returnPhase) {
        session.phase = session.returnPhase;
        session.returnPhase = null;
        if (session.phase === 'finished') renderFinished();
        else {
          renderScene();
          focus($('foundation-title'));
        }
      } else enterActivity();
      return;
    }
    if (session.attempt.completed || !['picture', 'pair', 'use'].includes(session.phase) || !answeredStage())
      return;
    if (session.phase === 'pair' && session.mode === 'learn') {
      session.activityIndex = session.attempt.activityIds.findIndex(
        (id) => getFoundationActivity(id).type === 'use',
      );
      enterActivity();
      return;
    }
    if (session.activityIndex < session.attempt.activityIds.length - 1) {
      session.activityIndex += 1;
      enterActivity();
      return;
    }
    if (!session.attempt.activityIds.every((id) => recordFor(id).answered) || !materialsReady()) return;
    session.attempt.completed = true;
    session.attempt.endedAt = timestamp();
    session.phase = 'finished';
    renderFinished();
    publish();
  }
  function showCards() {
    if (!validSession() || session.phase === 'vocabulary') return;
    session.returnPhase = session.phase;
    stop();
    renderVocabulary();
  }
  function showSupport(kind, visible = true) {
    if (!validSession() || !['picture', 'pair', 'use'].includes(session.phase) || session.attempt.completed)
      return;
    const activity = supportActivity();
    if (!activity || recordFor(activity.id).answered) return;
    const ui = uiFor(activity.id);
    const field = `${kind}Visible`;
    if (ui[field] === visible) return;
    ui[field] = visible;
    if (visible) {
      const record = recordFor(activity.id);
      const count = `${kind}Count`;
      record[count] = increment(record[count]);
      record.lastAt = timestamp();
      session.coachEvent = 'support';
      session.coachActivityId = activity.id;
      publish();
    }
    renderScene();
    focusAction(visible ? `foundation-hide-${kind}` : `foundation-${kind}`);
  }
  function updatePresentationRecord(activity, ui) {
    const record = recordFor(activity.id);
    record.presentation = record.audioRequestedCount
      ? ui.textWasDisplayed
        ? 'mixed'
        : 'audio-requested'
      : 'text';
    record.lastAt = timestamp();
  }
  function revealTarget({ automatic = false } = {}) {
    if (!validSession() || session.phase !== 'picture' || session.attempt.completed) return;
    const activity = current();
    const ui = uiFor(activity.id);
    const record = recordFor(activity.id);
    if (!automatic && ui.targetVisible) return;
    ui.targetVisible = true;
    ui.textWasDisplayed = true;
    ui.presentationMode = 'text';
    if (!automatic) {
      record.textRevealCount = increment(record.textRevealCount);
      session.coachEvent = 'support';
      session.coachActivityId = activity.id;
    } else {
      session.feedback = '朗读暂时不可用，目标英文已经显示。可以对照文字和中文继续选择。';
      session.tone = 'neutral';
    }
    updatePresentationRecord(activity, ui);
    renderScene();
    publish();
    if (!automatic) focusAction('foundation-presentation', { presentation: 'text' });
  }
  function requestAudio() {
    if (!validSession() || !['picture', 'pair'].includes(session.phase) || session.attempt.completed) return;
    const activity = supportActivity();
    if (!activity) return;
    const text =
      activity.type === 'picture'
        ? wordById(activity.targetWordId).english
        : phraseById(activity.phraseId).phrase;
    const record = recordFor(activity.id);
    record.audioRequestedCount = increment(record.audioRequestedCount);
    const ui = uiFor(activity.id);
    if (activity.type === 'pair') ui.textWasDisplayed = true;
    updatePresentationRecord(activity, ui);
    const id = session.attempt.id;
    let requested = false;
    try {
      requested = speak?.(text, 'en-US', {
        onError: () => {
          if (isCurrent(id, activity.id)) revealTarget({ automatic: true });
        },
      });
    } catch {
      requested = false;
    }
    if (requested?.then)
      Promise.resolve(requested).then(
        (success) => {
          if (success === false && isCurrent(id, activity.id)) revealTarget({ automatic: true });
        },
        () => {
          if (isCurrent(id, activity.id)) revealTarget({ automatic: true });
        },
      );
    else if (!requested && activity.type === 'picture') {
      revealTarget({ automatic: true });
      return;
    }
    publish();
  }
  function setPresentation(value) {
    if (!validSession() || !['audio', 'text'].includes(value)) return;
    if (session.phase === 'vocabulary' && !session.returnPhase) {
      session.preferredPresentation = value;
      renderVocabulary();
      focusAction('foundation-presentation', { presentation: value });
      return;
    }
    if (session.phase !== 'picture' || session.attempt.completed) return;
    const ui = uiFor(current().id);
    if (value === 'text') {
      revealTarget();
      return;
    }
    if (ui.presentationMode === 'audio' && !ui.targetVisible) return;
    ui.presentationMode = 'audio';
    ui.targetVisible = false;
    renderScene();
    requestAudio();
    focusAction('foundation-presentation', { presentation: ui.presentationMode });
  }
  function bridgeForPack() {
    const item = pack();
    let result;
    try {
      result = getBridge?.(item.id);
    } catch {
      result = null;
    }
    return result && ['lesson', 'conversation'].includes(result.kind) && typeof result.id === 'string'
      ? result
      : {
          kind: 'conversation',
          id: item.bridge.conversationId,
          label: '把词句用进一段对话',
          reason: item.bridge.reason,
        };
  }
  function renderFinished() {
    const records = session.attempt.rounds;
    const difficult = records
      .filter((record) => record.wrongOptionIds.length || record.hintCount || record.referenceCount)
      .map((record) => record.activityId)
      .slice(0, 2);
    const bridge = bridgeForPack();
    const practiceNote =
      session.mode === 'practice'
        ? `这次练了三项：${session.attempt.activityIds.map((id) => getFoundationActivity(id).title).join('、')}。`
        : '你看过词句卡，完成两次听或看词识别、三对句义配对，并在情境中选过一句回应。';
    game().innerHTML = shell(
      `<div class="foundation-result learning-complete"><span class="eyebrow">A SMALL TASK COMPLETED</span><h2 id="foundation-title" tabindex="-1">${session.mode === 'practice' ? '这次基础卡点，再练过了' : '这组词句，用过一遍了'}</h2><p>${h(practiceNote)}</p><div class="foundation-result-facts"><p>${records.filter((record) => record.wrongOptionIds.length).length} 项曾试选其他意思 · ${records.filter((record) => record.hintCount || record.referenceCount).length} 项主动看过提示或参考</p><p>${records.filter((record) => record.audioRequestedCount).length} 项请求过朗读 · ${records.filter((record) => record.presentation !== 'audio-requested').length} 项对照过文字</p><p>${session.mode === 'practice' ? '这次三项复练单独记录，完整基础包需要走完六项。' : '基础包记录与短热身、正式关卡分别保存。'}</p></div>${coachHtml()}<p class="foundation-bridge-reason">${h(bridge.reason)}</p><div class="foundation-result-actions"><button type="button" class="primary-button" data-action="foundation-bridge">${h(bridge.label || '去试对应的正式任务')} ${symbol('arrow')}</button>${difficult.length ? `<button type="button" class="secondary-button" data-action="foundation-practice" data-pack="${h(session.packId)}" data-targets="${h(difficult.join(','))}">把这几项再练一次 ${symbol('rotate')}</button>` : ''}<button type="button" class="secondary-button" data-action="foundation-review-cards">回看本组词句卡</button><button type="button" class="ghost-button" data-action="foundation-start">再选一个基础包</button><button type="button" class="ghost-button" data-action="foundation-map">回到地图 ${symbol('compass')}</button></div></div>`,
    );
    game().scrollTop = 0;
    focus($('foundation-title'));
  }
  const actions = {
    'foundation-resume': resumeFromPicker,
    'foundation-start': (button) => (button?.dataset?.pack ? begin(button.dataset.pack) : openPicker(button)),
    'foundation-practice': (button) =>
      begin(button?.dataset?.pack, {
        mode: 'practice',
        targetActivityIds: String(button?.dataset?.targets || '')
          .split(',')
          .filter(Boolean),
      }),
    'foundation-close': cancel,
    'foundation-picker-close': cancel,
    'foundation-continue': continueLearning,
    'foundation-choose': (button) => choose(button?.dataset?.option),
    'foundation-pair-left': (button) => selectPair(button?.dataset?.activity),
    'foundation-pair-right': (button) => pairRight(button?.dataset?.option),
    'foundation-review-cards': showCards,
    'foundation-presentation': (button) => setPresentation(button?.dataset?.presentation),
    'foundation-reveal-target': () => revealTarget(),
    'foundation-listen-target': requestAudio,
    'foundation-listen-coach': listenCoach,
    'foundation-listen-word': (button) => {
      if (!validSession() || session.phase !== 'vocabulary') return;
      const word = wordById(button?.dataset?.word);
      if (word) {
        try {
          speak?.(button?.dataset?.source === 'phrase' ? word.phrase : word.english, 'en-US');
        } catch {
          toast?.('朗读暂时不可用，可以对照卡片上的文字继续。');
        }
      }
    },
    'foundation-listen-instruction': () => {
      if (!validSession()) return;
      try {
        speak?.(
          session.phase === 'vocabulary'
            ? intro(pack())
            : supportActivity()?.prompt || '先选一句英文，再选对应的中文意思。',
          'zh-CN',
        );
      } catch {
        toast?.('可以直接阅读页面上的中文说明。');
      }
    },
    'foundation-hint': () => showSupport('hint'),
    'foundation-hide-hint': () => showSupport('hint', false),
    'foundation-reference': () => showSupport('reference'),
    'foundation-hide-reference': () => showSupport('reference', false),
    'foundation-save-retry': () => {
      if (validSession()) publish();
    },
    'foundation-bridge': () => {
      if (!validSession() || !session.attempt.completed || session.phase !== 'finished') return;
      const bridge = bridgeForPack();
      cancel();
      onBridge?.({ kind: bridge.kind, id: bridge.id });
    },
    'foundation-map': () => {
      cancel();
      onMap?.();
    },
  };
  function handleAction(action, button) {
    if (!Object.hasOwn(actions, action)) return false;
    if (!button?.disabled) actions[action](button);
    return true;
  }
  function isActive() {
    return Boolean(session || game()?.open || picker()?.open);
  }
  return { openPicker, begin, handleAction, cancel, isActive };
}
