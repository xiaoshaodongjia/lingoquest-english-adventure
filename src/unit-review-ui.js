import { loadUnit } from './unit-content.js';
import { MAX_UNIT_REVIEW_WORDS, getUnitReviewSummary } from './unit-review-state.js';
import {
  getScopedDueUnitWordReviews,
  getUnitReviewScopeModel,
  getUnitReviewScopeLabel,
  normalizeUnitReviewScope,
} from './unit-review-scope.js';
import { renderUnitReviewScope, unitReviewScopeLabel } from './unit-review-scope-ui.js';
import { escapeHtml as defaultEscape } from './html.js';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const dateLabel = (at) => (Number.isSafeInteger(at) && at >= 0 ? dateFormatter.format(new Date(at)) : '');
const newId = () =>
  globalThis.crypto?.randomUUID?.() ??
  'unit-review-' + Date.now() + '-' + Math.random().toString(36).slice(2);
const dataValue = (object, key) =>
  object && typeof object === 'object' ? Object.getOwnPropertyDescriptor(object, key)?.value : undefined;

// Definitions can include English variants; the first cue must not give those variants away.
function chineseCue(value) {
  return String(value ?? '')
    .replace(/[（(][^（）()]*[A-Za-z][^（）()]*[）)]/gu, '')
    .replace(/[A-Za-z][A-Za-z'’.-]*(?:\s+[A-Za-z][A-Za-z'’.-]*)*/gu, '…')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function renderUnitReviewEntry(
  reviewProgress,
  { now = Date.now(), icon, escapeHtml = defaultEscape } = {},
) {
  const summary = getUnitReviewSummary(reviewProgress, now);
  const h = (value) => escapeHtml(String(value ?? ''));
  const count = Math.min(5, summary.dueCount);
  const description = !summary.enrolledCount
    ? '先在完整课程里看词卡，这里会安排后续回想。'
    : summary.dueCount
      ? '从已看过的词卡里，每轮回想最多5个到期词，再对照意思自查。'
      : '下一次安排：' + dateLabel(summary.nextDueAt) + '。这个日期表示复习安排。';
  return [
    '<section class="unit-review-entry" aria-label="词汇回想安排">',
    '<div class="unit-review-entry-heading">' + (icon?.('book') ?? '') + '<h2>回想学过的词</h2></div>',
    '<dl class="unit-review-entry-stats">',
    '<div><dt>已安排</dt><dd>' + summary.enrolledCount + ' 个词</dd></div>',
    '<div><dt>到期</dt><dd>' + summary.dueCount + ' 个词</dd></div>',
    '<div><dt>今日已记录</dt><dd>' + summary.reviewedTodayCount + ' 个词</dd></div></dl>',
    '<p>' + h(description) + '</p>',
    '<p class="unit-review-note">复习安排和本轮自查分别记录，不据此判断长期掌握。</p>',
    '<div class="unit-review-entry-actions">',
    count
      ? '<button type="button" class="primary-button" data-action="unit-review-open" data-limit="5">回想 ' +
        count +
        ' 个到期词</button>'
      : '<button type="button" class="secondary-button" data-action="browse-courses">去完整课程看看</button>',
    summary.enrolledCount
      ? '<button type="button" class="secondary-button" data-action="unit-review-scope-open">选择回想范围</button>'
      : '',
    '<button type="button" class="ghost-button" data-action="browse-words">看看学过的词库</button></div>',
    '</section>',
  ].join('');
}

/** The host owns events, profile storage and speech. Raw answers stay in this local session. */
export function createUnitReviewController({
  getSave,
  getProfileId,
  getReturnFocus,
  getExposedWordIds,
  onReview,
  onChange,
  onStale,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  icon,
  toast,
  loadContent = loadUnit,
} = {}) {
  let session = null;
  let generation = 0;
  let origin = null;
  let originKey = null;
  const h = (value) => defaultEscape(String(value ?? ''));
  const symbol = (name) => icon?.(name) ?? '';
  const $ = (id) => globalThis.document?.getElementById(id);
  const dialog = () => $('unit-review-dialog');
  const currentOwner = () => getProfileId?.() ?? null;
  const ownsProfile = () => session?.owner === currentOwner();
  const progress = () => getSave?.()?.unitReviews;
  const currentEntry = () => session?.queue[session.index] ?? null;

  function stop() {
    try {
      stopSpeaking?.();
    } catch {
      // Text, cancellation and saving remain available.
    }
  }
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
    if (!node || node.closest?.('#unit-review-dialog') || ['BODY', 'HTML'].includes(node.tagName)) return;
    origin = node;
    originKey = { id: node.id, action: node.dataset?.action, wordId: node.dataset?.wordId };
  }
  function restoreOrigin() {
    if (origin?.isConnected && (!origin.getClientRects || origin.getClientRects().length)) {
      focus(origin);
      return;
    }
    const replacement =
      (originKey?.id && $(originKey.id)) ||
      [...(globalThis.document?.querySelectorAll('[data-action]') ?? [])].find(
        (node) =>
          node.dataset.action === originKey?.action &&
          node.dataset.wordId === originKey?.wordId &&
          !node.closest?.('#unit-review-dialog') &&
          node.isConnected !== false &&
          !node.disabled &&
          (!node.getClientRects || node.getClientRects().length),
      );
    const visible =
      replacement &&
      !replacement.disabled &&
      (!replacement.getClientRects || replacement.getClientRects().length);
    focus(
      visible
        ? replacement
        : (getReturnFocus?.() ??
            globalThis.document?.querySelector('.main-nav [aria-current="page"]') ??
            $('main-view')),
    );
  }
  function openOwn() {
    const node = dialog();
    if (!node || node.open) return;
    if (openDialog) openDialog(node);
    else node.showModal?.();
  }
  function closeOwn() {
    const node = dialog();
    if (!node?.open) return;
    if (closeDialog) closeDialog(node);
    else node.close?.();
  }
  function storedEntry(wordId) {
    return dataValue(dataValue(progress(), 'items'), wordId);
  }
  function matchesStored(entry, ownedSnapshot = null, requireOwned = false) {
    const stored = storedEntry(entry.wordId);
    if (
      dataValue(stored, 'sourceUnitId') !== entry.sourceUnitId ||
      dataValue(stored, 'introducedAt') !== entry.introducedAt
    )
      return false;
    // An own optimistic event is not a peer revision; the save status still gates advancement.
    if (
      ownedSnapshot &&
      dataValue(stored, 'lastReviewId') === ownedSnapshot.id &&
      dataValue(stored, 'lastReviewedAt') === ownedSnapshot.at &&
      dataValue(stored, 'lastOutcome') === ownedSnapshot.outcome
    )
      return true;
    if (requireOwned) return false;
    // A failed save retains the original due-time event through a device clock rollback.
    const dueCheckAt = ownedSnapshot ? dataValue(ownedSnapshot, 'at') : Date.now();
    return (
      dataValue(stored, 'lastReviewId') === entry.lastReviewId &&
      dataValue(stored, 'lastReviewedAt') === entry.lastReviewedAt &&
      dataValue(stored, 'dueAt') === entry.dueAt &&
      Number.isSafeInteger(dueCheckAt) &&
      entry.dueAt <= dueCheckAt
    );
  }
  function cancel(eventOrOptions = {}) {
    const id = eventOrOptions?.target?.id ?? eventOrOptions?.id;
    if (id && id !== 'unit-review-dialog') return false;
    if (!session) return false;
    eventOrOptions?.preventDefault?.();
    const refreshEntry = session.phase === 'scope' && ownsProfile() && eventOrOptions.restore !== false;
    stop();
    session = null;
    generation += 1;
    if (eventOrOptions.close !== false) closeOwn();
    const node = dialog();
    if (node) {
      node.innerHTML = '';
      node.dataset.stage = 'closed';
      node.dataset.wordId = '';
    }
    if (refreshEntry) onChange?.();
    if (eventOrOptions.restore !== false) restoreOrigin();
    return true;
  }
  function stale() {
    cancel({ restore: false });
    onStale?.();
    restoreOrigin();
    toast?.('这张词的记录已在别处更新。重新打开，可以接着剩余的到期词回想。');
  }
  function valid() {
    if (!session) return false;
    if (!ownsProfile()) {
      cancel();
      return false;
    }
    if (session.phase === 'finished' || session.phase === 'scope') return true;
    const entry = currentEntry();
    if (!entry || !matchesStored(entry, session.card?.snapshot, session.card?.saveStatus === 'saved')) {
      stale();
      return false;
    }
    return true;
  }
  function captureInput() {
    const input = $('unit-review-answer');
    if (
      session?.phase === 'cue' &&
      input?.isConnected !== false &&
      input?.dataset?.wordId === currentEntry()?.wordId
    )
      session.card.draft = String(input.value ?? '').slice(0, 400);
  }
  function button(action, label, { primary = false, disabled = false } = {}) {
    return (
      '<button type="button" class="' +
      (primary ? 'primary-button' : 'secondary-button') +
      '" data-action="' +
      action +
      '" data-word-id="' +
      h(currentEntry()?.wordId) +
      '"' +
      (disabled ? ' disabled' : '') +
      '>' +
      label +
      '</button>'
    );
  }
  function statusHtml() {
    if (session.phase === 'scope') return '选择范围后再打开词卡，当前筛选只用于这次回想。';
    const card = session.card;
    if (card?.saveStatus === 'pending') return '正在保存这次自查…';
    if (card?.saveStatus === 'failed')
      return '这次记录还未保存，请保留当前卡片再试。' + button('unit-review-save-retry', '再试保存');
    if (card?.saveStatus === 'saved') {
      const next = dataValue(storedEntry(card.snapshot.wordId), 'dueAt');
      return '这次自查已保存。' + (next !== undefined ? '下一次安排：' + h(dateLabel(next)) + '。' : '');
    }
    return '先回想，再对照词卡；输入只留在本页。';
  }
  function cueHtml() {
    const card = session.card;
    const word = card.word;
    return [
      '<h2 id="unit-review-title" tabindex="-1">先回想这个词</h2>',
      '<div class="unit-review-cue"><span>中文词义</span><p>' + h(chineseCue(word.translation)) + '</p>',
      '<span>词卡例句意思</span><p>' + h(chineseCue(word.exampleTranslation)) + '</p></div>',
      '<p class="unit-review-note">可以写出想到的英文，也可以先自己口述，再对照词卡。</p>',
      '<form id="unit-review-form" class="unit-review-form" data-word-id="' + h(currentEntry().wordId) + '">',
      '<label for="unit-review-answer">你想到的英文</label>',
      '<textarea id="unit-review-answer" data-word-id="' +
        h(currentEntry().wordId) +
        '" maxlength="400" autocomplete="off" spellcheck="false" rows="2">' +
        h(card.draft) +
        '</textarea>',
      '<button type="submit" class="primary-button" data-action="unit-review-try" data-word-id="' +
        h(currentEntry().wordId) +
        '">对照我写的英文</button></form>',
      '<div class="unit-review-actions">',
      '<button type="button" class="secondary-button" data-action="unit-review-attempt" data-word-id="' +
        h(currentEntry().wordId) +
        '" aria-pressed="' +
        card.attemptedBeforeReveal +
        '">我已先口述</button>',
      button('unit-review-reveal', card.attemptedBeforeReveal ? '打开词卡对照' : '先看词卡'),
      button('unit-review-hint', '给我首字母提示', { disabled: card.hint }),
      button('unit-review-listen-cue', symbol('sound') + ' 听中文提示'),
      '</div>',
      card.hint
        ? '<p class="unit-review-hint" role="status">首字母提示：<strong lang="en">' +
          h(word.english.match(/[A-Za-z]/u)?.[0] ?? '…') +
          '</strong>。这次可按借助词卡复习记录。</p>'
        : '',
    ].join('');
  }
  function answerHtml() {
    const card = session.card;
    const word = card.word;
    const busy = card.saveStatus !== 'idle';
    const independent = card.attemptedBeforeReveal && !card.usedHint;
    return [
      '<h2 id="unit-review-title" tabindex="-1">对照这次回想</h2>',
      '<div class="unit-review-word"><strong lang="en">' + h(word.english) + '</strong>',
      '<p>' + h(word.translation) + '</p><p lang="en">' + h(word.example) + '</p>',
      '<p>' + h(word.exampleTranslation) + '</p>',
      button('unit-review-listen-word', symbol('sound') + ' 听词与例句') + '</div>',
      card.draft
        ? '<div class="unit-review-draft"><span>你这次写的英文</span><p lang="en">' +
          h(card.draft) +
          '</p><p>输入只留在本页，不写入档案。</p></div>'
        : card.attemptedBeforeReveal
          ? '<p class="unit-review-note">你选择了先口述，再对照词卡。</p>'
          : '',
      '<p class="unit-review-note">按这次自查选择；不同的自然说法也能参照意思判断，不自动判定所有英文。</p>',
      !independent ? '<p class="unit-review-hint">这次先看了提示或词卡，可记录为借助词卡复习。</p>' : '',
      '<div class="unit-review-outcomes">',
      button('unit-review-recalled', '这次自己想起来了', { primary: true, disabled: busy || !independent }),
      button('unit-review-supported', '还需对照，再安排一次', { disabled: busy }),
      '</div>',
    ].join('');
  }
  function finishedHtml() {
    const { summary } = getUnitReviewScopeModel(progress(), { scope: session.scope });
    const recalled = session.results.filter((item) => item.outcome === 'recalled').length;
    const next = summary.dueCount
      ? '这个范围还有 ' + summary.dueCount + ' 个词到期，可以继续开一轮。'
      : summary.nextDueAt !== null
        ? '下一次安排：' + h(dateLabel(summary.nextDueAt)) + '。'
        : '返回课程页面，继续按自己的节奏练习。';
    return [
      '<h2 id="unit-review-title" tabindex="-1">这一轮已记录</h2>',
      '<p>本轮记录 ' +
        session.results.length +
        ' 个词，其中 ' +
        recalled +
        ' 个由你自查为“先尝试后想起来”。</p>',
      '<p class="unit-review-note">这些是本轮自查记录，不据此判断长期掌握。</p>',
      '<p>' + next + '</p>',
      '<div class="unit-review-actions">',
      summary.dueCount
        ? '<button type="button" class="primary-button" data-action="unit-review-scope-again">再回想这个范围</button>'
        : '',
      '<button type="button" class="secondary-button" data-action="unit-review-scope-change">更换回想范围</button></div>',
    ].join('');
  }
  function render(focusAction = null) {
    if (!session || !ownsProfile() || !dialog()) return;
    const card = session.card;
    const content =
      session.phase === 'scope'
        ? (() => {
            const model = getUnitReviewScopeModel(progress(), { scope: session.scope });
            return renderUnitReviewScope(model, { nextDueLabel: dateLabel(model.summary.nextDueAt) });
          })()
        : session.phase === 'cue'
          ? cueHtml()
          : session.phase === 'answer'
            ? answerHtml()
            : session.phase === 'finished'
              ? finishedHtml()
              : session.phase === 'error'
                ? '<h2 id="unit-review-title" tabindex="-1">这张词卡暂时没有打开</h2><p>可以重新加载；这次还没有记录自查结果。</p>' +
                  button('unit-review-load-retry', '重新加载词卡', { primary: true })
                : '<h2 id="unit-review-title" tabindex="-1">正在打开这张词卡…</h2><p>只读取这次回想用到的课程素材。</p>';
    const node = dialog();
    node.dataset.stage = session.phase;
    node.dataset.wordId = ['cue', 'answer'].includes(session.phase) ? currentEntry().wordId : '';
    const count =
      session.phase === 'scope'
        ? '先选范围，再开始回想'
        : session.phase === 'finished'
          ? '本轮已记录 ' + session.results.length + ' 个词'
          : '第 ' +
            (session.index + 1) +
            ' / ' +
            session.queue.length +
            ' 个词 · 已记录 ' +
            session.results.length +
            ' 个';
    node.innerHTML = [
      '<div class="unit-review-shell">',
      '<div class="unit-review-topbar"><span>词汇回想</span><button type="button" class="icon-button" data-action="unit-review-close" aria-label="关闭词汇回想">' +
        symbol('close') +
        '</button></div>',
      '<p class="unit-review-progress">' + count + '</p>',
      session.phase !== 'scope'
        ? '<p class="unit-review-scope-label">范围：' +
          h(unitReviewScopeLabel(getUnitReviewScopeLabel(session.scope))) +
          '</p>'
        : '',
      content,
      card?.message ? '<p class="unit-review-message" role="status">' + h(card.message) + '</p>' : '',
      '<div id="unit-review-save-status" class="unit-review-save-status" data-state="' +
        h(card?.saveStatus ?? 'idle') +
        '" role="status" aria-live="polite">' +
        statusHtml() +
        '</div>',
      '<div class="unit-review-footer">',
      session.phase === 'answer'
        ? button('unit-review-next', session.index === session.queue.length - 1 ? '完成这一轮' : '下一个词', {
            primary: true,
            disabled: card.saveStatus !== 'saved',
          })
        : '',
      '<button type="button" class="ghost-button" data-action="unit-review-close">' +
        (session.phase === 'finished' ? '回到页面' : '先停在这里') +
        '</button></div></div>',
    ].join('');
    node.scrollTop = 0;
    if (focusAction) focus(actionNode(focusAction) ?? $(focusAction) ?? $('unit-review-title'));
  }
  async function loadCard() {
    if (!valid()) return false;
    stop();
    const token = session.token;
    const index = session.index;
    const entry = currentEntry();
    const card = {
      word: null,
      draft: '',
      attemptedBeforeReveal: false,
      usedHint: session.exposedWordIds.has(entry.wordId),
      hint: false,
      message: session.exposedWordIds.has(entry.wordId)
        ? '这次在预览、词库或手帐查看过英文，按借助词卡再练记录。'
        : '',
      saveStatus: 'idle',
      snapshot: null,
    };
    session.card = card;
    session.phase = 'loading';
    render('unit-review-title');
    try {
      const content = session.contents.get(entry.sourceUnitId) ?? (await loadContent(entry.sourceUnitId));
      if (session?.token !== token || session.index !== index || session.card !== card) return false;
      if (!ownsProfile()) {
        cancel();
        return false;
      }
      if (!matchesStored(entry)) {
        stale();
        return false;
      }
      const word = content?.words?.find((item) => item.id === entry.wordId);
      if (
        !word ||
        ['english', 'translation', 'example', 'exampleTranslation'].some(
          (key) => typeof word[key] !== 'string' || !word[key].trim(),
        )
      )
        throw new Error('missing-review-word');
      session.contents.set(entry.sourceUnitId, content);
      card.word = word;
      session.phase = 'cue';
      render('unit-review-title');
      return true;
    } catch {
      if (session?.token !== token || session.index !== index || session.card !== card) return false;
      if (!ownsProfile()) {
        cancel();
        return false;
      }
      session.phase = 'error';
      render('unit-review-load-retry');
      return false;
    }
  }
  async function open(
    button,
    { wordId, limit = 5, exposedWordIds = [], scope: inputScope, selectScope = false } = {},
  ) {
    if (!dialog() || button?.disabled || button?.isConnected === false) return false;
    const count = Number.isInteger(limit) ? Math.max(1, Math.min(5, limit)) : 5;
    const scope = normalizeUnitReviewScope(inputScope);
    const due = selectScope
      ? []
      : getScopedDueUnitWordReviews(progress(), Date.now(), {
          scope,
          limit: wordId ? MAX_UNIT_REVIEW_WORDS : count,
        });
    const chosen = wordId ? due.find((entry) => entry.wordId === wordId) : null;
    const queue = wordId
      ? chosen
        ? [chosen, ...due.filter((entry) => entry.wordId !== wordId)].slice(0, count)
        : []
      : due;
    if (!selectScope && !queue.length) {
      if (session) cancel();
      onChange?.();
      toast?.('目前没有这次可以回想的到期词。可以先去完整课程看词卡。');
      return false;
    }
    if (session) cancel({ restore: false });
    rememberOrigin(button);
    stop();
    const owner = currentOwner();
    let provided = [];
    try {
      provided = selectScope ? [] : (getExposedWordIds?.(owner) ?? []);
    } catch {
      /* The explicitly provided reference facts remain available. */
    }
    const seen = new Set();
    for (const ids of [exposedWordIds, provided]) {
      if (!Array.isArray(ids)) continue;
      for (const id of ids.slice(0, MAX_UNIT_REVIEW_WORDS))
        if (selectScope || queue.some((entry) => entry.wordId === id)) seen.add(id);
    }
    session = {
      token: ++generation,
      owner,
      scope,
      queue,
      index: 0,
      phase: selectScope ? 'scope' : 'loading',
      card: null,
      contents: new Map(),
      results: [],
      exposedWordIds: seen,
    };
    render('unit-review-title');
    openOwn();
    return selectScope ? true : loadCard();
  }
  function openScope(button, { scope } = {}) {
    return open(button, { scope, selectScope: true });
  }
  function startScope() {
    if (!valid() || session.phase !== 'scope') return false;
    const queue = getScopedDueUnitWordReviews(progress(), Date.now(), { scope: session.scope, limit: 5 });
    if (!queue.length) {
      render('unit-review-title');
      toast?.('这个范围目前没有到期词，可以换一个范围。');
      return false;
    }
    session.queue = queue;
    let provided = [];
    try {
      provided = getExposedWordIds?.(session.owner) ?? [];
    } catch {
      // Explicit reference facts already supplied to this scope remain available.
    }
    for (const id of Array.isArray(provided) ? provided.slice(0, MAX_UNIT_REVIEW_WORDS) : [])
      if (queue.some((entry) => entry.wordId === id)) session.exposedWordIds.add(id);
    session.index = 0;
    session.card = null;
    session.results = [];
    session.phase = 'loading';
    return loadCard();
  }
  function changeScope(input) {
    if (!valid() || session.phase !== 'scope') return false;
    session.scope = normalizeUnitReviewScope(input);
    return true;
  }
  function handleChange(eventOrInput) {
    const input = eventOrInput?.target ?? eventOrInput;
    if (
      !['unit-review-scope-theme', 'unit-review-scope-unit'].includes(input?.id) ||
      input.isConnected === false ||
      $(input.id) !== input
    )
      return false;
    if (!valid() || session.phase !== 'scope') return false;
    const themeChanged = input.id === 'unit-review-scope-theme';
    if (!changeScope(themeChanged ? { theme: input.value } : { ...session.scope, unitId: input.value }))
      return false;
    render(input.id);
    return true;
  }
  function refreshScope() {
    if (!session || !['scope', 'finished'].includes(session.phase) || !valid()) return false;
    const focused = globalThis.document?.activeElement;
    const focusId = focused?.closest?.('#unit-review-dialog') ? focused.id || focused.dataset?.action : null;
    render(focusId);
    return true;
  }
  function reveal() {
    if (!valid() || session.phase !== 'cue') return;
    captureInput();
    stop();
    if (!session.card.attemptedBeforeReveal) session.card.usedHint = true;
    session.card.message = '';
    session.phase = 'answer';
    render('unit-review-title');
  }
  function tryWritten() {
    if (!valid() || session.phase !== 'cue') return;
    captureInput();
    if (!session.card.draft.trim()) {
      session.card.message = '可以先写出想到的英文，或先口述再打开词卡。';
      render('unit-review-answer');
      return;
    }
    session.card.attemptedBeforeReveal = true;
    reveal();
  }
  function safeSpeak(text, language) {
    const token = session.token;
    const card = session.card;
    const fail = () => {
      if (session?.token === token && session.card === card && ownsProfile())
        toast?.('朗读暂时不可用，可以继续看文字对照。');
    };
    try {
      const result = speak?.(text, language);
      if (result?.then) Promise.resolve(result).then((value) => value === false && fail(), fail);
      else if (!result) fail();
    } catch {
      fail();
    }
  }
  function publish() {
    if (
      !valid() ||
      session.phase !== 'answer' ||
      !session.card.snapshot ||
      !['idle', 'failed'].includes(session.card.saveStatus)
    )
      return;
    const token = session.token;
    const card = session.card;
    const owner = session.owner;
    const snapshot = { ...card.snapshot };
    card.saveStatus = 'pending';
    render('unit-review-title');
    const settle = (result) => {
      if (session?.token !== token || session.card !== card) return;
      if (!ownsProfile()) {
        cancel();
        return;
      }
      if (['unit-review-updated', 'unit-review-stale', 'review-updated'].includes(result?.error)) {
        stale();
        return;
      }
      const ok = result === true || result?.ok === true;
      card.saveStatus = ok ? 'saved' : 'failed';
      if (ok) {
        session.results.push({
          wordId: card.snapshot.wordId,
          outcome: card.snapshot.outcome,
          id: card.snapshot.id,
        });
        render('unit-review-next');
        onChange?.();
      } else {
        render('unit-review-save-retry');
        toast?.('这次自查暂未保存，当前词卡还在，可以再试保存。');
      }
    };
    try {
      Promise.resolve(onReview?.(snapshot, owner)).then(settle, () => settle(false));
    } catch {
      settle(false);
    }
  }
  function chooseOutcome(outcome) {
    if (!valid() || session.phase !== 'answer' || session.card.saveStatus !== 'idle') return;
    const card = session.card;
    if (outcome === 'recalled' && (!card.attemptedBeforeReveal || card.usedHint)) return;
    card.snapshot = {
      wordId: currentEntry().wordId,
      id: newId(),
      at: Date.now(),
      outcome,
      attemptedBeforeReveal: card.attemptedBeforeReveal,
      usedHint: card.usedHint,
      expectedLastReviewId: currentEntry().lastReviewId,
    };
    publish();
  }
  function next() {
    if (!valid() || session.phase !== 'answer' || session.card.saveStatus !== 'saved') return;
    stop();
    session.index += 1;
    if (session.index === session.queue.length) {
      session.phase = 'finished';
      render('unit-review-title');
    } else {
      session.card = null;
      void loadCard();
    }
  }
  const actions = {
    'unit-review-open': (button) =>
      open(button, { wordId: button?.dataset?.wordId, limit: Number(button?.dataset?.limit) || 5 }),
    'unit-review-close': cancel,
    'unit-review-scope-open': (button) => openScope(button),
    'unit-review-scope-start': startScope,
    'unit-review-scope-clear': () => {
      if (changeScope({})) render('unit-review-scope-theme');
    },
    'unit-review-scope-change': () => {
      if (valid() && session.phase === 'finished') openScope(null, { scope: session.scope });
    },
    'unit-review-scope-again': () => {
      if (valid() && session.phase === 'finished') open(null, { scope: session.scope });
    },
    'unit-review-load-retry': () => session?.phase === 'error' && loadCard(),
    'unit-review-try': tryWritten,
    'unit-review-attempt': () => {
      if (!valid() || session.phase !== 'cue') return;
      captureInput();
      session.card.attemptedBeforeReveal = true;
      session.card.message = '已确认先口述，可以打开词卡自查。';
      render('unit-review-reveal');
    },
    'unit-review-hint': () => {
      if (!valid() || session.phase !== 'cue' || session.card.hint) return;
      captureInput();
      session.card.usedHint = true;
      session.card.hint = true;
      render('unit-review-reveal');
    },
    'unit-review-reveal': reveal,
    'unit-review-recalled': () => chooseOutcome('recalled'),
    'unit-review-supported': () => chooseOutcome('supported'),
    'unit-review-next': next,
    'unit-review-save-retry': publish,
    'unit-review-listen-cue': () => {
      if (valid() && session.phase === 'cue')
        safeSpeak(
          chineseCue(session.card.word.translation) + '。' + chineseCue(session.card.word.exampleTranslation),
          'zh-CN',
        );
    },
    'unit-review-listen-word': () => {
      if (valid() && session.phase === 'answer')
        safeSpeak(session.card.word.english + '. ' + session.card.word.example, 'en-US');
    },
  };
  function handleAction(action, button) {
    if (!Object.hasOwn(actions, action)) return false;
    if (
      button?.disabled ||
      button?.isConnected === false ||
      (button?.dataset?.wordId &&
        action !== 'unit-review-open' &&
        button.dataset.wordId !== currentEntry()?.wordId)
    )
      return true;
    actions[action](button);
    return true;
  }
  function handleInput(eventOrInput) {
    const input = eventOrInput?.target ?? eventOrInput;
    if (
      input?.id !== 'unit-review-answer' ||
      input.isConnected === false ||
      !valid() ||
      session.phase !== 'cue' ||
      input.dataset?.wordId !== currentEntry()?.wordId
    )
      return false;
    session.card.draft = String(input.value ?? '').slice(0, 400);
    return true;
  }
  function handleSubmit(eventOrForm) {
    const form = eventOrForm?.target ?? eventOrForm;
    if (form?.id !== 'unit-review-form') return false;
    eventOrForm?.preventDefault?.();
    if (
      form.isConnected === false ||
      (form.dataset?.wordId && form.dataset.wordId !== currentEntry()?.wordId)
    )
      return true;
    tryWritten();
    return true;
  }
  function onClosed(eventOrId) {
    const id = typeof eventOrId === 'string' ? eventOrId : eventOrId?.target?.id;
    return id === 'unit-review-dialog' && !dialog()?.open ? cancel({ close: false }) : false;
  }
  return {
    open,
    openScope,
    handleAction,
    handleInput,
    handleChange,
    refreshScope,
    handleSubmit,
    cancel,
    onClosed,
    isActive: () => Boolean(session),
  };
}
