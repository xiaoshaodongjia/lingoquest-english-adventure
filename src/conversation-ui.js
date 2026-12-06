import { escapeHtml as defaultEscape } from './html.js';
import {
  CONVERSATIONS,
  CONVERSATION_ROUND_INFO,
  createConversationContext,
  resolveConversationRound,
  applyConversationChoice,
  getConversationResult,
  getPracticeRoundIds,
} from './conversation-content.js';
import { getConversationCoachFeedback } from './learning-feedback.js';
import { getConversationRecordPractice, hasNewerPracticeAnswers } from './practice-resume-state.js';
import { getConversationContinuations } from './practice-continuation-state.js';

const copy = (value) => JSON.parse(JSON.stringify(value));
const shortLabels = {
  cafe: ['点单', '改点', '午餐', '带走', '核对'],
  directions: ['问路', '问清', '路口', '地标', '到达'],
  shop: ['问价', '数量', '预算', '价格', '核对'],
};
function attemptId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Dialog UI only. Root delegates events and persists detached primitive snapshots. */
export function createConversationController({
  getSave,
  getSavedProgress,
  getProfileId,
  onProgress,
  onMap,
  onClose,
  speak,
  stopSpeaking,
  icon,
  escapeHtml = defaultEscape,
  openDialog,
  closeDialog,
  evaluateRecall,
  normalizeAnswer,
  toast,
} = {}) {
  let session = null;
  let origin = null;
  let originKey = null;
  let pickerToken = 0;
  const h = (value) => escapeHtml(String(value ?? ''));
  const symbol = (name) => icon?.(name) || '';
  const $ = (id) => globalThis.document?.getElementById(id);
  const game = () => $('conversation-dialog');
  const picker = () => $('conversation-picker-dialog');
  const conversation = () => session && CONVERSATIONS.find((item) => item.id === session.conversationId);
  const currentRound = () =>
    session &&
    resolveConversationRound(
      session.conversationId,
      session.variantId,
      session.roundIds[session.roundIndex],
      session.context,
      { mode: session.mode },
    );
  const stop = () => stopSpeaking?.();
  const normalized = (value) =>
    normalizeAnswer
      ? normalizeAnswer(value)
      : String(value ?? '')
          .normalize('NFKC')
          .toLowerCase()
          .replace(/[’']/gu, '')
          .replace(/[\p{P}]+/gu, ' ')
          .replace(/\s+/gu, ' ')
          .trim();

  function focus(element) {
    if (!element || element.isConnected === false || typeof element.focus !== 'function') return;
    if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return;
    element.focus({ preventScroll: true });
  }
  function rememberOrigin(button) {
    const element = button || globalThis.document?.activeElement;
    if (
      !element ||
      ['BODY', 'HTML'].includes(element.tagName) ||
      element.closest?.('#conversation-dialog, #conversation-picker-dialog')
    )
      return;
    origin = element;
    originKey = {
      id: element.id,
      action: element.dataset?.action,
      conversation: element.dataset?.conversation,
      variant: element.dataset?.variant,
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
        ['action', 'conversation', 'variant', 'targets', 'page'].every(
          (key) => element.dataset[key] === originKey[key],
        ),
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
  function timestamp() {
    return Math.max(
      Date.now(),
      session?.attempt.startedAt || 0,
      ...(session?.attempt.rounds.map((item) => item.lastAt || 0) || []),
    );
  }
  function publish() {
    if (!session || !ownsProfile()) return;
    const id = session.attempt.id;
    try {
      const pending = onProgress?.(copy(session.attempt), session.profileId);
      if (pending?.catch)
        pending.catch(() => {
          if (session?.attempt.id === id && ownsProfile())
            toast?.('这次记录暂时无法保存，保持页面打开可以继续练。');
        });
    } catch {
      toast?.('这次记录暂时无法保存，保持页面打开可以继续练。');
    }
  }
  function cancel(eventOrOptions = {}) {
    const dialogId = eventOrOptions?.target?.id || eventOrOptions?.id;
    if (dialogId && !['conversation-dialog', 'conversation-picker-dialog'].includes(dialogId)) return false;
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
  function validSession() {
    if (!session) return false;
    if (!ownsProfile()) {
      cancel({ record: false });
      return false;
    }
    if (session.resumedCount !== undefined) {
      const latest = getConversationRecordPractice(
        getSavedProgress?.() ?? getSave?.()?.conversations,
        session.attempt.id,
      );
      if (hasNewerPracticeAnswers(latest?.attempt, session.attempt, 'roundId')) {
        toast?.('这次对话已在另一个页面更新，请从当前记录继续。');
        cancel({ record: false });
        return false;
      }
    }
    return true;
  }

  function chooseVariant(item, requested) {
    if (item.variants.some((variant) => variant.id === requested)) return requested;
    const attempts = getSave?.()?.conversations?.attempts || [];
    const previous = (Array.isArray(attempts) ? attempts : [])
      .filter((attempt) => attempt.conversationId === item.id)
      .reduce(
        (latest, attempt) => (!latest || attempt.startedAt >= latest.startedAt ? attempt : latest),
        null,
      );
    const previousIndex = item.variants.findIndex((variant) => variant.id === previous?.variantId);
    return item.variants[(previousIndex + 1) % item.variants.length].id;
  }
  function openPicker(button) {
    const dialog = picker();
    if (!dialog) return false;
    rememberOrigin(button);
    if (session) cancel();
    stop();
    pickerToken++;
    const continuations = getConversationContinuations(getSavedProgress?.() ?? getSave?.()?.conversations);
    const stories = getSave?.()?.conversations?.stories || {};
    dialog.innerHTML = `<div class="game-topbar"><div><span class="eyebrow">KEEP THE CONVERSATION GOING</span><h2 id="conversation-picker-title" tabindex="-1">把一句话，接成一段对话</h2></div><button type="button" class="close-button icon-button" data-action="conversation-picker-close" aria-label="关闭连续对话选择">${symbol('close')}</button></div><p class="context-line">先看词句卡，再跟着对方的回答继续聊。可以选句，也可以自己表达后对照。</p><div class="conversation-picker-grid">${CONVERSATIONS.map((item) => `<article class="conversation-card" data-conversation="${h(item.id)}" data-completed="${Boolean(stories[item.id])}"><span class="conversation-card-icon">${symbol(item.icon)}</span><h3>${h(item.title)}</h3><p>${h(item.subtitle)}</p><span class="conversation-card-meta">5 轮对话 · 约 ${item.minutes} 分钟${stories[item.id] ? ' · 已走过，可以再练' : ''}</span>${continuationHtml(item, continuations)}<div class="conversation-variant-options" role="group" aria-label="${h(item.title)}的两个情境">${item.variants.map((variant) => `<button type="button" class="secondary-button" data-action="conversation-start" data-conversation="${h(item.id)}" data-variant="${h(variant.id)}">${h(variant.title)} ${symbol('arrow')}</button>`).join('')}</div></article>`).join('')}</div><p class="conversation-practice-note">卡点再练可以从学习记录进入。每次只练 3 轮，换一个熟悉的小情境。</p>`;
    openOwn(dialog);
    dialog.scrollTop = 0;
    focus($('conversation-picker-title'));
    return true;
  }
  function resetRoundUi() {
    Object.assign(session, {
      input: '',
      hintVisible: false,
      referenceVisible: false,
      selfCheckOpen: false,
      selfCheckMethod: null,
      feedback: '',
      tone: 'neutral',
      response: null,
    });
  }
  function continuationHtml(item, models) {
    const model = models.find((model) => model.contentId === item.id);
    if (!model) return '';
    const variant = item.variants.find((variant) => variant.id === model.variantId);
    return `<div class="practice-continuation"><p>${h(variant.title)} · 上次已确认 ${model.confirmedCount} / ${model.totalCount} 轮。</p><button type="button" id="conversation-resume-${h(model.attemptId)}" class="primary-button" data-action="conversation-resume" data-conversation="${h(item.id)}" data-attempt="${h(model.attemptId)}" data-continuation-profile="${h(getProfileId?.() ?? '')}" data-continuation-token="${pickerToken}">${model.mode === 'practice' ? '继续这次三轮复练' : '继续这次对话'} ${symbol('arrow')}</button></div>`;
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
    const latest = getConversationContinuations(getSavedProgress?.() ?? getSave?.()?.conversations).find(
      (model) => model.contentId === button.dataset.conversation,
    );
    if (
      !latest ||
      latest.attemptId !== button.dataset.attempt ||
      !begin(latest.contentId, { savedAttemptId: latest.attemptId })
    ) {
      toast?.('上次对话记录已更新，可以从当前情境重新选择。');
      openPicker();
      return false;
    }
    return true;
  }
  function begin(id, { variantId, mode = 'story', targetRoundIds = [], savedAttemptId } = {}) {
    const item = CONVERSATIONS.find((value) => value.id === id);
    if (!item || !['story', 'practice'].includes(mode) || !game()) return false;
    const recorded = savedAttemptId
      ? getConversationRecordPractice(getSavedProgress?.() ?? getSave?.()?.conversations, savedAttemptId)
      : null;
    if (savedAttemptId && (!recorded || recorded.attempt.conversationId !== id)) return false;
    if (recorded) {
      variantId = recorded.attempt.variantId;
      mode = recorded.attempt.mode;
      targetRoundIds = recorded.attempt.targets;
    }
    if (variantId && !item.variants.some((variant) => variant.id === variantId)) return false;
    rememberOrigin();
    if (session) cancel();
    const variant = chooseVariant(item, variantId);
    const targets =
      mode === 'practice'
        ? [...new Set(Array.isArray(targetRoundIds) ? targetRoundIds : [])]
            .filter((roundId) => item.roundIds.includes(roundId))
            .slice(0, 2)
        : [];
    stop();
    closeOwn(picker());
    session = {
      conversationId: id,
      variantId: variant,
      mode,
      profileId: getProfileId?.() ?? null,
      context: createConversationContext(id, variant, mode),
      roundIds: mode === 'practice' ? getPracticeRoundIds(id, targets) : [...item.roundIds],
      roundIndex: 0,
      phase: 'vocabulary',
      returningToRound: false,
      method: 'choice',
      attempt: {
        id: attemptId(),
        conversationId: id,
        variantId: variant,
        mode,
        startedAt: Date.now(),
        endedAt: null,
        completed: false,
        targets,
        rounds: [],
      },
    };
    resetRoundUi();
    if (recorded && !recorded.attempt.completed) {
      session.attempt = copy(recorded.attempt);
      session.attempt.endedAt = null;
      session.context = copy(recorded.context);
      session.roundIds = [...recorded.roundIds];
      session.roundIndex = recorded.roundIndex;
      session.method =
        session.attempt.rounds.find((round) => round.roundId === session.roundIds[session.roundIndex])
          ?.method || 'choice';
      session.response = copy(recorded.response);
      session.resumedCount = recorded.answeredCount;
    }
    renderVocabulary();
    openOwn(game());
    focus($('conversation-title'));
    return true;
  }
  function recordRound() {
    const roundId = session.roundIds[session.roundIndex];
    let record = session.attempt.rounds.find((item) => item.roundId === roundId);
    if (!record) {
      record = {
        roundId,
        wrongOptionIds: [],
        hintCount: 0,
        referenceCount: 0,
        selfCheckCount: 0,
        method: session.method,
        answered: false,
        assisted: false,
        lastAt: timestamp(),
      };
      session.attempt.rounds.push(record);
    }
    return record;
  }
  function header() {
    const item = conversation();
    const variant = item.variants.find((value) => value.id === session.variantId);
    return `<div class="game-topbar"><div><span class="game-region">${symbol(item.icon)} ${session.mode === 'practice' ? '卡点再练 · 3 轮' : '连续对话 · 5 轮'}</span><span class="game-header-label">${h(item.title)} · ${h(variant.title)}</span></div><button type="button" class="close-button icon-button" data-action="conversation-close" aria-label="退出这次对话">${symbol('close')}</button></div>`;
  }
  function stage(stageName) {
    session.phase = stageName;
    const dialog = game();
    if (!dialog) return;
    dialog.dataset.stage = stageName;
    dialog.dataset.mode = session.mode;
    dialog.dataset.conversation = session.conversationId;
    dialog.dataset.variant = session.variantId;
    dialog.dataset.roundId = ['round', 'feedback'].includes(stageName)
      ? session.roundIds[session.roundIndex]
      : '';
  }
  function shell(content) {
    return `<div class="conversation-shell" data-stage="${h(session.phase)}" data-round-id="${h(['round', 'feedback'].includes(session.phase) ? session.roundIds[session.roundIndex] : '')}" data-mode="${h(session.mode)}">${header()}${content}</div>`;
  }
  function goal() {
    return `<div class="mission-brief conversation-goal">${symbol('flag')}<p>${h(session.context.goal)}</p></div>${session.mode === 'practice' ? `<p class="conversation-practice-note">这次只练 3 轮。${session.attempt.targets.length ? `重点是：${session.attempt.targets.map((id) => h(CONVERSATION_ROUND_INFO[id].title)).join('、')}。` : '中间步骤由情境承接。'}其余条件由情境提供。</p>` : ''}`;
  }
  function renderVocabulary() {
    stage('vocabulary');
    const item = conversation();
    game().innerHTML = shell(
      `<div class="game-content">${goal()}<h2 id="conversation-title" class="game-prompt" tabindex="-1">先看这些词句，再开始聊</h2><p class="context-line">英文和中文都在卡片上。可以点朗读，也可以直接看；进入对话后还能随时回来。</p>${session.resumedCount !== undefined ? `<p class="conversation-practice-note" data-practice-resumed="true">已恢复这次对话，保留已确认的 ${session.resumedCount} / ${session.roundIds.length} 轮。${session.resumedCount === session.roundIds.length ? '继续后可以完成这次练习。' : '看过词卡后，接着未完成的一轮聊。'}</p>` : ''}<div class="conversation-word-grid">${item.vocabulary.map((word, index) => `<article class="conversation-word-card">${wordVisual(word)}<strong lang="en">${h(word.english).replace(/\n/gu, '<br>')}</strong><p>${h(word.translation)}</p><button type="button" class="audio-button" data-action="conversation-listen-word" data-index="${index}" aria-label="朗读词句卡 ${index + 1}">${symbol('sound')}</button></article>`).join('')}</div></div><div class="game-footer"><p class="game-action-note">先对照词卡，再继续自己的表达。</p><div class="game-actions"><button type="button" class="primary-button" data-action="conversation-continue">${session.returningToRound ? '回到这一轮' : session.resumedCount !== undefined ? '继续这次对话' : '看过词卡，开始对话'} ${symbol('arrow')}</button></div></div>`,
    );
    game().scrollTop = 0;
    focus($('conversation-title'));
  }
  function wordVisual(word) {
    if (word.english === 'Left · right · straight')
      return `<div class="conversation-direction-cards" aria-label="方向图卡"><span><b aria-hidden="true">←</b>Left · 左</span><span><b aria-hidden="true">→</b>Right · 右</span><span><b aria-hidden="true">↑</b>Straight · 直</span></div>`;
    if (word.english.startsWith('Five (5)'))
      return `<div class="conversation-number-cards" aria-label="金额图卡">${[
        [5, '五'],
        [8, '八'],
        [10, '十'],
        [12, '十二'],
      ]
        .map(([amount, label]) => `<span><b>${amount}</b><small>${label}</small></span>`)
        .join('')}</div>`;
    return '';
  }
  function progress() {
    return `<div class="step-track conversation-progress" data-total="${session.roundIds.length}" aria-label="${session.mode === 'practice' ? '复练' : '对话'}进度">${session.roundIds
      .map((roundId, index) => {
        const state =
          index < session.roundIndex ? 'done' : index === session.roundIndex ? 'active' : 'pending';
        const original = conversation().roundIds.indexOf(roundId);
        return `<span class="step-dot conversation-step" data-state="${state}"${state === 'active' ? ' aria-current="step"' : ''}><span class="conversation-step-number">${state === 'done' ? symbol('check') : index + 1}</span><span class="conversation-step-label">${h(shortLabels[session.conversationId][original])}</span></span>`;
      })
      .join('')}</div>`;
  }
  function mapHtml(map) {
    if (!map) return '';
    const points = (path) => path.map((point) => point.join(',')).join(' ');
    return `<figure class="conversation-map"><svg viewBox="0 0 ${map.width} ${map.height}" role="img" aria-label="${h(map.label)}"><rect x="0" y="0" width="${map.width}" height="${map.height}" rx="18" fill="#f4f5e8"/>${map.roads.map((road) => `<polyline points="${points(road)}" fill="none" stroke="#d1d7bf" stroke-width="14" stroke-linecap="round"/>`).join('')}${map.travelled.length ? `<polyline points="${points(map.travelled)}" fill="none" stroke="#789260" stroke-width="5" stroke-linecap="round"/>` : ''}${['start', 'library', 'station'].map((key) => `<g class="conversation-map-place" data-place="${key}"><circle cx="${map[key].x}" cy="${map[key].y}" r="8" fill="${key === 'station' ? '#b5814a' : '#697c59'}"/><text x="${Math.max(28, map[key].x)}" y="${map[key].y + 24}" text-anchor="middle" fill="#45583d" font-size="12">${h(map[key].label)}</text></g>`).join('')}<circle cx="${map.player.x}" cy="${map.player.y}" r="5" fill="#fff" stroke="#b5814a" stroke-width="3"/></svg><figcaption>空心圆是你现在的位置；图书馆是地标，车站是终点。</figcaption></figure>`;
  }
  function receiptHtml(receipt) {
    if (!receipt) return '';
    return `<section class="conversation-receipt" aria-label="${h(receipt.title)}"><h3>${h(receipt.title)}</h3><dl>${receipt.items.map((item) => `<div><dt>${h(item.label)}</dt><dd>${h(item.value)}</dd></div>`).join('')}</dl></section>`;
  }
  function renderRound() {
    const round = currentRound();
    if (!round) return cancel({ record: false });
    const record = recordRound();
    stage(record.answered ? 'feedback' : 'round');
    game().innerHTML = shell(
      `${progress()}<div class="game-content">${goal()}<div class="game-scene"><span class="speaker-avatar">${symbol(conversation().icon)}</span><div><span class="speaker-name">${h(round.speaker)}</span><p class="context-line">${h(round.context)}</p></div></div><div class="prompt-heading"><h2 id="conversation-title" class="game-prompt" tabindex="-1">${h(round.prompt)}</h2><button type="button" class="prompt-listen ghost-button" data-action="conversation-listen-instruction">${symbol('sound')} 听中文</button></div><div class="dialogue-bubble conversation-dialogue"><div><p lang="en">${h(round.english)}</p><p class="text-small">${h(round.translation)}</p></div><button type="button" class="audio-button" data-action="conversation-listen-scene" aria-label="朗读${h(round.speaker)}的话">${symbol('sound')}</button></div>${mapHtml(round.map)}${receiptHtml(round.receipt)}${round.clarifications ? `<div class="conversation-clarifications" role="group" aria-label="用英语把这一段问清楚"><p>这段还没明白，也可以先用英语问一句：</p>${round.clarifications.map((item) => `<button type="button" class="ghost-button conversation-clarify-button" data-action="conversation-clarify" data-option="${h(item.id)}"><span lang="en">${h(item.text)}</span><span class="text-small">${h(item.translation)}</span></button>`).join('')}</div>` : ''}<div class="conversation-methods" role="group" aria-label="这轮怎样回应">${[
        ['choice', '选一句'],
        ['typed', '写一句'],
        ['oral', '自己说，再自查'],
      ]
        .map(
          ([method, label]) =>
            `<button type="button" class="ghost-button conversation-method" data-action="conversation-method" data-method="${method}" aria-pressed="${session.method === method}"${record.answered ? ' disabled' : ''}>${label}</button>`,
        )
        .join(
          '',
        )}</div><div id="conversation-choice-area"${session.method !== 'choice' ? ' hidden' : ''}><div class="answer-options conversation-options" aria-label="选择合适的回应">${round.options.map((option, index) => `<div class="answer-row"><button type="button" class="answer-option" data-action="conversation-choose" data-option="${h(option.id)}" data-result=""><span class="option-index">${String.fromCharCode(65 + index)}</span><span><span class="reference-phrase" lang="en">${h(option.text)}</span><span class="text-small">${h(option.translation)}</span></span></button><button type="button" class="option-listen icon-button" data-action="conversation-listen-option" data-option="${h(option.id)}" aria-label="朗读选项 ${h(option.text)}">${symbol('sound')}</button></div>`).join('')}</div></div><form id="conversation-form" class="recall-area conversation-form"${session.method !== 'typed' ? ' hidden' : ''}><label for="conversation-answer">写一句自己的回应，再对照意思</label><input id="conversation-answer" name="answer" class="text-input" type="text" lang="en" autocomplete="off" spellcheck="false" maxlength="400" value="${h(session.input)}"${record.answered ? ' disabled' : ''}><button type="submit" class="secondary-button"${record.answered ? ' disabled' : ''}>核对这句表达</button><p class="text-small">只核对已收录的表达，其他自然说法可以自己对照。</p></form><div id="conversation-oral-area" class="conversation-oral-area"${session.method !== 'oral' ? ' hidden' : ''}><p>先自己说一句，再打开参考对照。这里不录音，也不判发音。</p><button type="button" class="secondary-button" data-action="conversation-oral-check"${record.answered ? ' disabled' : ''}>我说过了，打开自查</button></div><div id="conversation-hint" class="conversation-hint"${session.hintVisible ? '' : ' hidden'}>${h(round.hint)}</div><div id="conversation-reference"></div><div id="conversation-feedback" class="feedback" data-tone="${h(session.tone)}" role="status" aria-live="polite" aria-atomic="true">${h(session.feedback)}</div><div id="conversation-reaction"></div></div><div class="game-footer"><div class="game-helper"><button type="button" class="ghost-button" data-action="conversation-vocabulary">${symbol('book')} 再看词卡</button><button type="button" class="ghost-button" data-action="conversation-hint"${record.answered ? ' disabled' : ''}>${symbol('leaf')} ${session.hintVisible ? '收起提示' : '给我一点提示'}</button><button type="button" class="ghost-button" data-action="${session.referenceVisible ? 'conversation-hide-reference' : 'conversation-show-reference'}"${record.answered ? ' disabled' : ''}>${session.referenceVisible ? '收起参考' : '先看可用表达'}</button></div><div class="game-actions"><button type="button" class="primary-button" data-action="conversation-continue"${record.answered ? '' : ' disabled'}>${session.roundIndex === session.roundIds.length - 1 ? '完成这次练习' : '继续下一轮'} ${symbol('arrow')}</button></div></div>`,
    );
    renderReference();
    renderReaction();
    markChoices();
    game().scrollTop = 0;
    focus($('conversation-title'));
  }
  function markChoices() {
    const record = recordRound();
    const round = currentRound();
    game()
      ?.querySelectorAll('[data-action="conversation-choose"]')
      .forEach((button) => {
        const option = round.options.find((value) => value.id === button.dataset.option);
        button.dataset.result =
          record.answered && option?.correct
            ? 'correct'
            : record.wrongOptionIds.includes(button.dataset.option)
              ? 'wrong'
              : '';
        button.disabled = record.answered;
      });
    game()
      ?.querySelectorAll(
        '[data-action="conversation-method"], [data-action="conversation-oral-check"], [data-action="conversation-self-confirm"], [data-action="conversation-clarify"]',
      )
      .forEach((button) => {
        button.disabled = record.answered;
      });
    const input = $('conversation-answer');
    if (input) input.disabled = record.answered;
    const submit = $('conversation-form')?.querySelector('[type="submit"]');
    if (submit) submit.disabled = record.answered;
    const next = game()?.querySelector('[data-action="conversation-continue"]');
    if (next) next.disabled = !record.answered;
    for (const action of [
      'conversation-hint',
      'conversation-show-reference',
      'conversation-hide-reference',
    ]) {
      const button = game()?.querySelector(`[data-action="${action}"]`);
      if (button) button.disabled = record.answered;
    }
  }
  function renderReference() {
    const container = $('conversation-reference');
    if (!container || !session) return;
    if (!session.referenceVisible) {
      container.innerHTML = '';
      return;
    }
    const record = recordRound();
    container.innerHTML = `<div class="reference-box conversation-reference-box"><span class="reference-label">${session.selfCheckOpen ? '对照刚才自己的表达，选意思相同的一句' : '这些表达都可以完成当前任务'}</span>${currentRound()
      .options.filter((option) => option.correct)
      .map(
        (option) =>
          `<div class="conversation-reference-option"><p lang="en">${h(option.text)}</p><p class="text-small">${h(option.translation)}</p><button type="button" class="ghost-button" data-action="conversation-listen-option" data-option="${h(option.id)}">${symbol('sound')} 听一句</button>${session.selfCheckOpen && !record.answered ? `<button type="button" class="secondary-button" data-action="conversation-self-confirm" data-option="${h(option.id)}">意思对应这句，我已对照</button>` : ''}</div>`,
      )
      .join(
        '',
      )}<p class="text-small">${session.selfCheckOpen ? '这是自己的对照记录，系统不会评判录音或所有自由表达。' : '看过参考后仍可以自己说、写，或改用选句。'}</p></div>`;
  }
  function renderReaction() {
    const container = $('conversation-reaction');
    if (!container) return;
    const npc = session.response;
    container.innerHTML = npc
      ? `<div class="npc-reaction"><span class="npc-reaction-speaker">${h(npc.speaker)} 回应你</span><p lang="en">${h(npc.english)}</p><span>${h(npc.translation)}</span><button type="button" class="ghost-button" data-action="conversation-listen-response">${symbol('sound')} 听听回应</button></div>`
      : '';
  }
  function feedback(message, tone) {
    session.feedback = message;
    session.tone = tone;
    const element = $('conversation-feedback');
    if (element) {
      element.textContent = message;
      element.dataset.tone = tone;
    }
  }
  function captureInput() {
    const input = $('conversation-answer');
    if (input) session.input = String(input.value || '').slice(0, 400);
  }
  function setMethod(method) {
    if (
      !validSession() ||
      session.phase === 'vocabulary' ||
      !['choice', 'typed', 'oral'].includes(method) ||
      recordRound().answered
    )
      return;
    captureInput();
    session.method = method;
    recordRound().method = method;
    for (const [value, id] of [
      ['choice', 'conversation-choice-area'],
      ['typed', 'conversation-form'],
      ['oral', 'conversation-oral-area'],
    ]) {
      const area = $(id);
      if (area) area.hidden = value !== method;
    }
    game()
      ?.querySelectorAll('[data-action="conversation-method"]')
      .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.method === method)));
    focus(
      method === 'typed'
        ? $('conversation-answer')
        : game()?.querySelector(
            method === 'oral'
              ? '[data-action="conversation-oral-check"]'
              : '[data-action="conversation-choose"]',
          ),
    );
  }
  function accept(option, method, selfChecked = false) {
    const record = recordRound();
    if (record.answered || !option?.correct) return;
    session.context = applyConversationChoice(session.context, currentRound(), option.id);
    const receipt = game()?.querySelector('.conversation-receipt');
    const updatedReceipt = currentRound()?.receipt;
    if (receipt && updatedReceipt) receipt.outerHTML = receiptHtml(updatedReceipt);
    record.method = method;
    record.optionId = option.id;
    record.answered = true;
    if (selfChecked) record.selfCheckCount = Math.min(100, record.selfCheckCount + 1);
    record.lastAt = timestamp();
    session.response = option.response;
    stage('feedback');
    game()?.querySelector('.conversation-shell')?.setAttribute('data-stage', 'feedback');
    feedback(
      selfChecked ? '你对照了自己刚才的表达，意思对应这句。接着听听对方的回应。' : option.feedback,
      'success',
    );
    renderReference();
    renderReaction();
    markChoices();
    publish();
    focus(game()?.querySelector('[data-action="conversation-continue"]'));
  }
  function rejectOption(option, method) {
    const record = recordRound();
    record.method = method;
    if (!record.wrongOptionIds.includes(option.id)) record.wrongOptionIds.push(option.id);
    record.lastAt = timestamp();
    feedback(option.feedback, 'hint');
    markChoices();
    publish();
  }
  function choose(optionId) {
    if (
      !validSession() ||
      session.phase === 'vocabulary' ||
      session.attempt.completed ||
      recordRound().answered
    )
      return;
    const option = currentRound().options.find((item) => item.id === optionId);
    if (!option) return;
    if (option.correct) accept(option, 'choice');
    else rejectOption(option, 'choice');
  }
  function clarify(optionId) {
    if (!validSession() || session.phase !== 'round' || recordRound().answered) return;
    const item = currentRound().clarifications?.find((option) => option.id === optionId);
    if (!item) return;
    session.context = { ...session.context, ...copy(item.patch || {}) };
    session.response = item.response;
    feedback('你用英语把这一段问清楚了。听听丹的回答，再继续选路。', 'neutral');
    renderReaction();
  }
  function showReference(countAsSupport = true) {
    if (!validSession() || session.phase === 'vocabulary' || recordRound().answered) return;
    const record = recordRound();
    if (countAsSupport && !session.referenceVisible) {
      record.referenceCount = Math.min(100, record.referenceCount + 1);
      record.assisted = true;
      record.lastAt = timestamp();
      publish();
    }
    session.referenceVisible = true;
    renderReference();
    const button = game()?.querySelector('[data-action="conversation-show-reference"]');
    if (button) {
      button.dataset.action = 'conversation-hide-reference';
      button.textContent = '收起参考';
    }
  }
  function hideReference() {
    if (
      !validSession() ||
      session.phase === 'vocabulary' ||
      session.attempt.completed ||
      recordRound().answered
    )
      return;
    session.referenceVisible = false;
    session.selfCheckOpen = false;
    renderReference();
    const button = game()?.querySelector('[data-action="conversation-hide-reference"]');
    if (button) {
      button.dataset.action = 'conversation-show-reference';
      button.textContent = '先看可用表达';
    }
  }
  function hint() {
    if (!validSession() || session.phase === 'vocabulary' || recordRound().answered) return;
    const record = recordRound();
    session.hintVisible = !session.hintVisible;
    if (session.hintVisible) {
      record.hintCount = Math.min(100, record.hintCount + 1);
      record.assisted = true;
      record.lastAt = timestamp();
      publish();
    }
    const area = $('conversation-hint');
    if (area) area.hidden = !session.hintVisible;
    const button = game()?.querySelector('[data-action="conversation-hint"]');
    if (button) button.textContent = session.hintVisible ? '收起提示' : '给我一点提示';
  }
  function startSelfCheck(method) {
    if (!validSession() || session.phase === 'vocabulary' || recordRound().answered) return;
    setMethod(method);
    session.selfCheckOpen = true;
    session.selfCheckMethod = method;
    recordRound().method = method;
    showReference(false);
    feedback('对照你刚才自己的表达，选择意思对应的一句。可以保留自己的自然说法。', 'neutral');
    focus(game()?.querySelector('[data-action="conversation-self-confirm"]'));
  }
  function checkTyped() {
    if (!validSession() || session.phase === 'vocabulary' || recordRound().answered) return;
    captureInput();
    if (!normalized(session.input)) {
      feedback('先写一句回应，也可以选一句或自己说后再对照。', 'neutral');
      focus($('conversation-answer'));
      return;
    }
    const options = currentRound().options;
    const matching = options.find((option) => {
      const forms = [option.text, ...(option.accepted || [])];
      const result = evaluateRecall?.(session.input, { reference: option.text, accepted: forms });
      return (
        result?.status === 'correct' || forms.some((form) => normalized(form) === normalized(session.input))
      );
    });
    if (matching?.correct) accept(matching, 'typed');
    else if (matching) {
      rejectOption(matching, 'typed');
      focus($('conversation-answer'));
    } else {
      startSelfCheck('typed');
      focus($('conversation-answer'));
    }
  }
  function selfConfirm(optionId) {
    if (!validSession() || !session.selfCheckOpen || recordRound().answered) return;
    const option = currentRound().options.find((item) => item.id === optionId && item.correct);
    if (option) accept(option, session.selfCheckMethod || 'oral', true);
  }
  function continueConversation() {
    if (!validSession() || session.attempt.completed) return;
    stop();
    if (session.phase === 'vocabulary') {
      const returning = session.returningToRound;
      session.returningToRound = false;
      stage('round');
      recordRound();
      renderRound();
      if (!returning) publish();
      return;
    }
    if (!recordRound().answered) return;
    if (session.roundIndex === session.roundIds.length - 1) {
      session.attempt.completed = true;
      session.attempt.endedAt = timestamp();
      stage('finished');
      publish();
      renderFinished();
      return;
    }
    session.roundIndex += 1;
    resetRoundUi();
    stage('round');
    recordRound();
    renderRound();
    publish();
  }
  function renderFinished() {
    const result = getConversationResult(session.conversationId, session.variantId, session.context);
    const records = session.attempt.rounds;
    const difficult = records
      .filter((item) => item.wrongOptionIds.length || item.hintCount || item.referenceCount)
      .map((item) => item.roundId)
      .slice(0, 2);
    const note =
      session.mode === 'practice'
        ? `走完了 ${records.length} 轮卡点练习：${session.roundIds.map((id) => CONVERSATION_ROUND_INFO[id].title).join('、')}。`
        : result.summary;
    game().innerHTML = shell(
      `<div class="game-content conversation-result learning-complete"><span class="eyebrow">ONE CONVERSATION AT A TIME</span><h2 id="conversation-title" tabindex="-1">${session.mode === 'practice' ? '这次卡点练习，走完了' : h(result.title)}</h2><p>${h(note)}</p><div class="reference-box"><span class="reference-label">这次情境里的表达</span><p lang="en">${h(result.english)}</p><span>${h(result.translation)}</span></div>${coachHtml()}<div class="conversation-result-stats"><p>${records.filter((item) => item.wrongOptionIds.length).length} 轮曾试选其他回应 · ${records.filter((item) => item.hintCount || item.referenceCount).length} 轮主动看过提示或参考</p><p>${records.filter((item) => item.selfCheckCount).length} 轮自己表达后对照 · 可以随时回来继续练</p></div>${difficult.length ? `<button type="button" class="secondary-button" data-action="conversation-practice" data-conversation="${h(session.conversationId)}" data-targets="${h(difficult.join(','))}">把这几个卡点再练一遍 ${symbol('rotate')}</button>` : ''}<button type="button" class="primary-button" data-action="conversation-map">回到地图 ${symbol('compass')}</button><button type="button" class="ghost-button" data-action="conversation-start">再选一段对话</button></div>`,
    );
    game().scrollTop = 0;
    focus($('conversation-title'));
  }
  function coachFeedback() {
    if (!session || session.phase !== 'finished') return null;
    return getConversationCoachFeedback({
      conversationId: session.conversationId,
      variantId: session.variantId,
      mode: session.mode,
      context: session.context,
      attempt: session.attempt,
    });
  }
  function coachHtml() {
    const coach = coachFeedback();
    return coach
      ? `<aside class="learning-coach" aria-label="${h(coach.speaker)}的回应"><span class="learning-coach-speaker">${h(coach.speaker)}</span><p class="learning-coach-english" lang="en">${h(coach.english)}</p><p class="learning-coach-translation">${h(coach.translation)}</p><button type="button" class="ghost-button learning-coach-audio" data-action="conversation-listen-coach">${symbol('sound')} 听角色回应</button></aside>`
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
  function showVocabulary() {
    if (!validSession() || session.attempt.completed || session.phase === 'vocabulary') return;
    captureInput();
    session.returningToRound = true;
    stop();
    renderVocabulary();
  }
  const actions = {
    'conversation-resume': resumeFromPicker,
    'conversation-start': (button) =>
      button?.dataset?.conversation
        ? begin(button.dataset.conversation, { variantId: button.dataset.variant })
        : openPicker(button),
    'conversation-practice': (button) =>
      begin(button?.dataset?.conversation || session?.conversationId, {
        mode: 'practice',
        targetRoundIds: (button?.dataset?.targets || '').split(',').filter(Boolean),
        variantId: button?.dataset?.variant,
      }),
    'conversation-close': cancel,
    'conversation-picker-close': cancel,
    'conversation-continue': continueConversation,
    'conversation-choose': (button) => choose(button?.dataset?.option),
    'conversation-clarify': (button) => clarify(button?.dataset?.option),
    'conversation-method': (button) => setMethod(button?.dataset?.method),
    'conversation-vocabulary': showVocabulary,
    'conversation-hint': hint,
    'conversation-show-reference': () => showReference(true),
    'conversation-hide-reference': hideReference,
    'conversation-check-typed': checkTyped,
    'conversation-oral-check': () => startSelfCheck('oral'),
    'conversation-self-confirm': (button) => selfConfirm(button?.dataset?.option),
    'conversation-listen-word': (button) => {
      if (!validSession()) return;
      const word = conversation().vocabulary[Number(button?.dataset?.index)];
      if (word) speak?.(word.english.replace(/\n| · | \/ /gu, '. '));
    },
    'conversation-listen-scene': () => {
      if (validSession()) speak?.(currentRound()?.english);
    },
    'conversation-listen-instruction': () => {
      if (validSession()) {
        const round = currentRound();
        if (round) speak?.(`${round.context}。${round.prompt}`, 'zh-CN');
      }
    },
    'conversation-listen-option': (button) => {
      if (validSession()) {
        const option = currentRound()?.options.find((item) => item.id === button?.dataset?.option);
        if (option) speak?.(option.text);
      }
    },
    'conversation-listen-response': () => {
      if (validSession() && session.response) speak?.(session.response.english);
    },
    'conversation-listen-coach': listenCoach,
    'conversation-map': () => {
      cancel();
      onMap?.();
    },
  };
  function handleAction(action, button) {
    if (!Object.hasOwn(actions, action)) return false;
    if (!button?.disabled) actions[action](button);
    return true;
  }
  function handleSubmit(formOrEvent) {
    const form = formOrEvent?.target || formOrEvent;
    if (form?.id !== 'conversation-form') return false;
    formOrEvent?.preventDefault?.();
    checkTyped();
    return true;
  }
  function handleInput(inputOrEvent) {
    const input = inputOrEvent?.target || inputOrEvent;
    if (input?.id !== 'conversation-answer') return false;
    if (
      validSession() &&
      session.phase !== 'vocabulary' &&
      !session.attempt.completed &&
      !recordRound().answered
    )
      session.input = String(input.value || '').slice(0, 400);
    return true;
  }
  function isActive() {
    return Boolean(session || game()?.open || picker()?.open);
  }
  return { openPicker, begin, handleAction, handleSubmit, handleInput, cancel, isActive };
}
