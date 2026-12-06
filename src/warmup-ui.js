import { WARMUPS } from './curriculum.js';
import { completeWarmup, getWarmupProgress } from './state.js';

/** Independent, delegated UI for supported warmups; no document listeners are installed. */
export function createWarmupController({
  getSave,
  updateSave,
  getReturnFocus,
  onBridge,
  onMap,
  speak,
  stopSpeaking,
  icon,
  escapeHtml,
  openDialog,
  closeDialog,
} = {}) {
  let session = null;
  let origin = null;
  let originKey = null;
  const h = (value) => escapeHtml(String(value ?? ''));
  const byId = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
  const gameDialog = () => byId('warmup-dialog');
  const pickerDialog = () => byId('warmup-picker-dialog');
  const currentWarmup = () => session && WARMUPS.find((warmup) => warmup.id === session.warmupId);
  const currentStep = () => currentWarmup()?.steps[session.stepIndex];
  const wordById = (id) => currentWarmup()?.words.find((word) => word.id === id);
  const image = (word) => `<img src="assets/warmup/${h(word.imageKey)}.svg" alt="" aria-hidden="true" />`;
  const stop = () => stopSpeaking?.();

  function focus(element, preventScroll = true) {
    if (element && typeof element.focus === 'function') element.focus({ preventScroll });
  }
  function rememberOrigin() {
    if (typeof document === 'undefined') return;
    const active = document.activeElement;
    if (
      !active ||
      ['BODY', 'HTML'].includes(active.tagName) ||
      active.closest?.('#warmup-dialog, #warmup-picker-dialog')
    )
      return;
    origin = active;
    originKey = {
      id: active.id,
      action: active.dataset?.action,
      warmup: active.dataset?.warmup,
      page: active.dataset?.page,
      entry: active.dataset?.entry,
    };
  }
  function restoreOrigin() {
    if (origin?.isConnected) return focus(origin);
    if (typeof document === 'undefined') return;
    const sameId = originKey?.id && byId(originKey.id);
    if (sameId) return focus(sameId);
    const replacement =
      originKey?.action &&
      [...document.querySelectorAll('[data-action]')].find(
        (element) =>
          element.dataset.action === originKey.action &&
          element.dataset.warmup === originKey.warmup &&
          element.dataset.page === originKey.page &&
          (!originKey.entry || element.dataset.entry === originKey.entry),
      );
    const target =
      replacement || getReturnFocus?.() || document.querySelector('.main-nav [aria-current="page"]');
    target?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    focus(target);
  }
  function closeOwn(dialog) {
    if (dialog?.open) closeDialog(dialog);
  }
  function cancel() {
    stop();
    session = null;
    closeOwn(gameDialog());
    closeOwn(pickerDialog());
    restoreOrigin();
  }

  function openPicker() {
    const dialog = pickerDialog();
    if (!dialog) return false;
    rememberOrigin();
    stop();
    session = null;
    closeOwn(gameDialog());
    const progress = getWarmupProgress(getSave());
    dialog.innerHTML = `<div class="game-topbar"><div><span class="eyebrow">A GENTLE FIRST STEP</span><h2 id="warmup-picker-title" tabindex="-1">先热热身，从认识词句开始</h2></div><button type="button" class="close-button icon-button" data-action="warmup-picker-close" aria-label="关闭热身选择">${icon('close')}</button></div><p class="context-line">选一组词卡，先听和看，再在熟悉的情境中试选一句。</p><div class="warmup-grid">${WARMUPS.map(
      (warmup) => {
        const done = progress.completedIds.includes(warmup.id);
        return `<button type="button" class="warmup-card" data-action="warmup-start" data-warmup="${h(warmup.id)}" data-done="${done}" aria-label="${h(warmup.title)}，约 ${warmup.minutes} 分钟，${done ? '可以再热身一次' : '可以开始'}">${image(warmup.words[0])}<h3>${h(warmup.title)}</h3><p>${h(warmup.subtitle)}</p><p>${h(warmup.description)}</p><span class="warmup-meta">${icon('clock')} 约 ${warmup.minutes} 分钟 · ${warmup.words.length} 张词卡</span><span class="warmup-status">${done ? '已经热身过 · 再来一次' : '从这组开始'} ${icon(done ? 'rotate' : 'arrow')}</span></button>`;
      },
    ).join(
      '',
    )}</div><p class="warmup-help">听不出也可以看文字和中文提示。准备好了，再到正式关卡里继续练习。</p>`;
    if (!dialog.open) openDialog(dialog);
    dialog.scrollTop = 0;
    focus(byId('warmup-picker-title'));
    return true;
  }

  function begin(warmupId) {
    const warmup = WARMUPS.find((item) => item.id === warmupId);
    const dialog = gameDialog();
    if (!warmup || !dialog) return false;
    rememberOrigin();
    stop();
    closeOwn(pickerDialog());
    session = {
      warmupId: warmup.id,
      stepIndex: 0,
      discoverRendered: false,
      answered: false,
      tried: new Set(),
      reaction: null,
      finished: false,
    };
    renderGame();
    if (!dialog.open) openDialog(dialog);
    dialog.scrollTop = 0;
    focus(byId('warmup-game-title'));
    return true;
  }

  function header(warmup) {
    return `<div class="game-topbar"><div><span class="game-region">${icon(warmup.icon)} 先热热身</span><span class="game-header-label">${h(warmup.title)}</span></div><button type="button" class="close-button icon-button" data-action="warmup-close" aria-label="关闭这次热身">${icon('close')}</button></div>`;
  }
  function track() {
    const labels = ['认识', '找到意思', '试选一句'];
    return `<div class="step-track" aria-label="热身进度">${labels.map((label, index) => `<span class="step-dot" data-state="${index < session.stepIndex ? 'done' : index === session.stepIndex ? 'active' : 'pending'}">${index < session.stepIndex ? icon('check') : index + 1}<span>${label}</span></span>`).join('')}</div>`;
  }
  function discover(warmup) {
    return `<div class="warmup-word-grid">${warmup.words.map((word) => `<article class="warmup-word-card">${image(word)}<strong lang="en">${h(word.english)}</strong><p>${h(word.translation)}</p><button type="button" class="audio-button" data-action="warmup-listen-word" data-word="${h(word.id)}" aria-label="朗读 ${h(word.english)}">${icon('sound')}</button></article>`).join('')}</div><p class="warmup-help">所有词卡都在这里。可以点听，也可以先看英文和中文，再继续。</p>`;
  }
  function picture(warmup, step) {
    const target = warmup.words.find((word) => word.id === step.targetWordId);
    const targetHtml = target
      ? `<div class="lesson-audio"><button type="button" class="audio-button" data-action="warmup-listen-target" aria-label="朗读目标词 ${h(target.english)}">${icon('sound')}</button><span class="audio-text" lang="en">${h(target.english)}</span></div>`
      : '';
    return `${targetHtml}<div class="warmup-picture-options" style="grid-template-columns:repeat(${step.options.length},minmax(0,1fr))" aria-label="选择图片旁对应的中文意思">${step.options
      .map((option, index) => {
        const word = warmup.words.find((item) => item.id === option.wordId);
        return `<button type="button" class="warmup-picture-option" data-action="warmup-choose" data-index="${index}" data-result="">${image(word)}<span>${h(word.translation)}</span></button>`;
      })
      .join('')}</div>`;
  }
  function use(step) {
    const npc = step.english
      ? `<div class="dialogue-bubble"><span lang="en">${h(step.english)}</span><button type="button" class="audio-button" data-action="warmup-listen-target" data-source="scene" aria-label="朗读 ${h(step.speaker)} 的话">${icon('sound')}</button></div>`
      : '';
    return `${npc}<div class="answer-options" aria-label="选一句刚认识的回应">${step.options.map((option, index) => `<div class="answer-row"><button type="button" class="answer-option" data-action="warmup-choose" data-index="${index}" data-result=""><span class="option-index">${String.fromCharCode(65 + index)}</span><span><span class="reference-phrase" lang="en">${h(option.text)}</span><span class="text-small">${h(option.translation)}</span></span></button><button type="button" class="option-listen icon-button" data-action="warmup-listen-option" data-index="${index}" aria-label="朗读选项 ${h(option.text)}">${icon('sound')}</button></div>`).join('')}</div>`;
  }
  function renderGame() {
    const warmup = currentWarmup();
    const step = currentStep();
    const dialog = gameDialog();
    if (!warmup || !step || !dialog) return;
    const content =
      step.type === 'discover'
        ? discover(warmup)
        : step.type === 'picture'
          ? picture(warmup, step)
          : use(step);
    dialog.innerHTML = `${header(warmup)}${track()}<div class="game-content"><div class="game-scene"><span class="speaker-avatar">${icon(warmup.icon)}</span><div><span class="speaker-name">${h(step.speaker)}</span><p class="context-line">${h(step.context)}</p></div></div><div class="prompt-heading"><h2 class="game-prompt" id="warmup-game-title" tabindex="-1">${h(step.shortPrompt || step.prompt)}</h2><button type="button" class="prompt-listen ghost-button" data-action="warmup-listen-instruction" aria-label="朗读完整中文说明">${icon('sound')} 听中文</button></div>${content}<div id="warmup-feedback" class="feedback" data-tone="neutral" role="status" aria-live="polite" aria-atomic="true"></div><div id="warmup-reaction"></div></div><div class="game-footer"><div class="game-helper"><span>${step.type === 'discover' ? '看过这些卡，就可以继续' : '卡片里的中文意思可以帮你选择'}</span>${step.type !== 'discover' ? `<button type="button" class="ghost-button" data-action="warmup-restart">${icon('rotate')} 再看词卡</button>` : ''}</div><div class="game-actions"><button type="button" class="primary-button" data-action="warmup-next" ${step.type === 'discover' ? '' : 'disabled'}>${step.type === 'discover' ? '看过词卡，继续' : session.stepIndex === warmup.steps.length - 1 ? '完成这次热身' : '继续下一步'} ${icon('arrow')}</button></div></div>`;
    // Recognition tasks only follow a page that rendered the complete taught card set.
    if (step.type === 'discover') {
      session.discoverRendered = dialog.querySelectorAll('.warmup-word-card').length === warmup.words.length;
    }
  }

  function showReaction(response) {
    const container = byId('warmup-reaction');
    if (!container || !response) return;
    container.innerHTML = `<div class="npc-reaction"><span class="speaker-avatar">${icon(currentWarmup().icon)}</span><div><span class="speaker-name">${h(response.speaker)}</span><p lang="en">${h(response.english)}</p><p class="text-small">${h(response.translation)}</p></div><button type="button" class="ghost-button" data-action="warmup-listen-target" data-source="response">${icon('sound')} 听听回应</button></div>`;
  }
  function choose(index, button) {
    const step = currentStep();
    if (
      !session ||
      session.finished ||
      session.answered ||
      !step ||
      !['picture', 'use'].includes(step.type) ||
      !Number.isInteger(index) ||
      !step.options[index]
    )
      return;
    const option = step.options[index];
    session.tried.add(index);
    session.answered = option.correct === true;
    gameDialog()
      .querySelectorAll('[data-action="warmup-choose"]')
      .forEach((element) => {
        const optionIndex = Number(element.dataset.index);
        const item = step.options[optionIndex];
        const result =
          session.answered && item.correct
            ? 'correct'
            : session.tried.has(optionIndex) && !item.correct
              ? 'wrong'
              : '';
        element.dataset.result = result;
        element.disabled = session.answered;
      });
    const feedback = byId('warmup-feedback');
    feedback.dataset.tone = session.answered ? 'success' : 'hint';
    feedback.textContent = option.feedback;
    const next = gameDialog().querySelector('[data-action="warmup-next"]');
    next.disabled = !session.answered;
    if (session.answered) {
      const target = wordById(step.targetWordId);
      session.reaction =
        step.response ||
        (target
          ? {
              english: target.english,
              translation: target.translation,
              speaker: step.speaker,
            }
          : null);
      if (session.reaction) showReaction(session.reaction);
      focus(next, false);
    } else {
      focus(button);
    }
  }
  function next() {
    const warmup = currentWarmup();
    const step = currentStep();
    if (!warmup || !step || session.finished) return;
    if (step.type === 'discover' && !session.discoverRendered) return;
    if (step.type !== 'discover' && !session.answered) return;
    stop();
    if (session.stepIndex === warmup.steps.length - 1) {
      session.finished = true;
      updateSave(completeWarmup(getSave(), warmup.id));
      renderFinished();
      return;
    }
    session.stepIndex += 1;
    session.answered = false;
    session.tried = new Set();
    session.reaction = null;
    renderGame();
    gameDialog().scrollTop = 0;
    focus(byId('warmup-game-title'));
  }
  function renderFinished() {
    const warmup = currentWarmup();
    const dialog = gameDialog();
    if (!warmup || !dialog) return;
    const progress = getWarmupProgress(getSave());
    const response = warmup.steps.at(-1).response;
    session.reaction = response || null;
    dialog.innerHTML = `${header(warmup)}<div class="game-content warmup-reward"><span class="eyebrow">ONE SMALL START</span><h2 id="warmup-game-title" tabindex="-1">这次热身，走完了</h2><p>你认识了这组词句，也在提示下选过情境里的回应。准备好了，再到正式关卡试着用一用。</p><div class="pocket-words">${warmup.words.map((word) => `<span class="pocket-word"><strong lang="en">${h(word.english)}</strong> ${h(word.translation)}</span>`).join('')}</div>${response ? `<div id="warmup-reaction"></div>` : ''}<p class="quiet-note">热身记录 ${progress.completedCount} / ${progress.totalCount} · 可以随时回来再看</p><button type="button" class="primary-button" data-action="warmup-bridge" data-lesson="${h(warmup.nextLessonId)}">去试正式第一关 ${icon('arrow')}</button><button type="button" class="secondary-button" data-action="warmup-start">返回热身选择</button><button type="button" class="ghost-button" data-action="warmup-map">${icon('compass')} 回到地图</button></div>`;
    if (response) showReaction(response);
    dialog.scrollTop = 0;
    focus(dialog.querySelector('[data-action="warmup-bridge"]'));
  }

  const actions = {
    'warmup-start': (button) => (button?.dataset?.warmup ? begin(button.dataset.warmup) : openPicker()),
    'warmup-close': cancel,
    'warmup-picker-close': cancel,
    'warmup-next': next,
    'warmup-choose': (button) => choose(Number(button?.dataset?.index), button),
    'warmup-listen-word': (button) => {
      const word = wordById(button?.dataset?.word);
      if (word) speak(word.english);
    },
    'warmup-listen-target': (button) => {
      const step = currentStep();
      if (!step) return;
      const source = button?.dataset?.source;
      const text =
        source === 'response'
          ? session.reaction?.english
          : source === 'scene'
            ? step.english
            : wordById(step.targetWordId)?.english;
      if (text) speak(text);
    },
    'warmup-listen-option': (button) => {
      const step = currentStep();
      const index = Number(button?.dataset?.index);
      if (step?.type === 'use' && Number.isInteger(index) && step.options[index])
        speak(step.options[index].text);
    },
    'warmup-listen-instruction': () => {
      const step = currentStep();
      if (step) speak(`${step.context}。${step.prompt}`, 'zh-CN');
    },
    'warmup-bridge': () => {
      const warmup = currentWarmup();
      if (!warmup || !session.finished) return;
      const lessonId = warmup.nextLessonId;
      cancel();
      onBridge(lessonId);
    },
    'warmup-restart': () => {
      const warmupId = session?.warmupId;
      if (warmupId) begin(warmupId);
      else openPicker();
    },
    'warmup-map': () => {
      cancel();
      onMap();
    },
  };

  function handleAction(action, button) {
    if (!Object.prototype.hasOwnProperty.call(actions, action)) return false;
    if (!button?.disabled) actions[action](button);
    return true;
  }
  function isActive() {
    return Boolean(session || gameDialog()?.open || pickerDialog()?.open);
  }
  return { openPicker, begin, handleAction, cancel, isActive };
}
