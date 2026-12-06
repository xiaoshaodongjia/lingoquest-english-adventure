import { escapeHtml as h } from './html.js';
import { loadUnit } from './unit-content.js';
import {
  getLearnedWord,
  WORD_LIBRARY_SORTS,
  WORD_LIBRARY_QUERY_MODES,
  WORD_LIBRARY_REVIEW_STATES,
  WORD_LIBRARY_PRACTICE_STATES,
} from './word-library-state.js';
import { getDisplayedEnglishWordIds } from './word-reference-state.js';
import { getWordPracticeResumeDescription } from './word-practice-state.js';
import {
  getLearnedWordPracticeTarget,
  getLearnedWordPracticeContinuation,
} from './word-library-practice-state.js';
import { getWordTrailModel } from './word-trail-state.js';
import { renderWordTrail, renderWordTrailBody, wordTrailSummary } from './word-trail-ui.js';
import { unitReviewScopeLabel } from './unit-review-scope-ui.js';
import { createWordCardReading, renderWordCardReading } from './word-card-reading.js';
import { getWordPracticeWordEntry, resolveWordPracticeWordEntry } from './word-practice-word-entry.js';
import {
  getWordPracticeExampleEntry,
  resolveWordPracticeExampleEntry,
} from './word-practice-example-entry.js';
import {
  getWordPracticeSentenceParts,
  getWordPracticeSentenceSelection,
  getWordPracticeSentenceEntry,
  resolveWordPracticeSentenceEntry,
} from './word-practice-sentence-parts.js';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const date = (value) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
    ? dateFormatter.format(new Date(value))
    : '尚无记录';
const dateTime = (value) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
    ? dateTimeFormatter.format(new Date(value))
    : '尚无记录';
const amount = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);
const symbol = (icon, name) => (typeof icon === 'function' ? icon(name) : '');

function renderSourceSentenceChoices(parts, choice) {
  return `<option value="all"${choice === 'all' ? ' selected' : ''}>完整原例句（默认）</option>${parts.length > 1 ? parts.map((part) => `<option value="${part.index}"${String(part.index) === choice ? ' selected' : ''}>原例句第 ${part.index + 1} 句</option>`).join('') : ''}`;
}
function sourceSentenceStep(word, choice, direction) {
  const parts = getWordPracticeSentenceParts(word.example),
    selected = getWordPracticeSentenceSelection(word.example, choice);
  if (parts.length < 2 || !selected || !['previous', 'next'].includes(direction)) return null;
  const index =
    selected.choice === 'all'
      ? direction === 'next'
        ? 0
        : -1
      : Number(selected.choice) + (direction === 'next' ? 1 : -1);
  return getWordPracticeSentenceSelection(word.example, String(index));
}
function renderSourceSentenceSelection(word, choice, attributes, icon, practiceEnabled = false) {
  const selected =
    getWordPracticeSentenceSelection(word.example, choice) ?? getWordPracticeSentenceSelection(word.example);
  if (!selected) return '';
  const full = selected.choice === 'all';
  const stepButton = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="word-card-sentence-${direction}" data-word-card-sentence-step="${direction}" ${attributes}${sourceSentenceStep(word, selected.choice, direction) ? '' : ' disabled'}>${symbol(icon, 'sound')} ${h(label)}</button>`;
  const practice = practiceEnabled
    ? `<div class="word-card-reading-actions"><button type="button" class="secondary-button" data-action="word-card-sentence-practice" data-word-card-sentence-practice ${attributes} aria-describedby="word-card-sentence-current word-card-sentence-note"${full ? ' disabled' : ''}>遮住这句，听句试写 ${symbol(icon, 'arrow')}</button></div>`
    : '';
  return `<p id="word-card-sentence-current" data-word-card-sentence-label role="status" aria-live="polite">当前听读：${full ? '完整原例句' : h(selected.label)}</p><p lang="en" data-word-card-selected-sentence${full ? ' hidden' : ''}>${full ? '' : h(selected.text)}</p><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="word-card-listen-sentence" data-reading-part="sentence" aria-pressed="false" ${attributes}>${symbol(icon, 'sound')} ${full ? '听完整原例句' : '听这句原例句'}</button></div><div class="word-card-reading-actions word-card-sentence-steps" role="group" aria-label="按原句顺序跟读">${stepButton('previous', '听上一句')}${stepButton('next', full ? '从第 1 句开始听' : '听下一句')}</div>${practice}`;
}
function renderSourceSentenceReading(word, choice, attributes, icon, practiceEnabled = false) {
  const parts = getWordPracticeSentenceParts(word.example);
  if (parts.length < 2) return '';
  return `<div class="word-card-sentence-reading"><label for="word-card-sentence-part">选一句原例句听读</label><select id="word-card-sentence-part" class="text-input" data-word-card-sentence-choice ${attributes} aria-describedby="word-card-sentence-current word-card-sentence-note">${renderSourceSentenceChoices(parts, choice)}</select><div data-word-card-sentence-selection>${renderSourceSentenceSelection(word, choice, attributes, icon, practiceEnabled)}</div><p id="word-card-sentence-note" class="word-card-reading-note">中文仍是上方整段原翻译，可以结合完整原例句理解。${practiceEnabled ? '选好一句后，可以遮住原句、听句试写，再自行对照。' : ''}</p></div>`;
}

const owner = (options) => `data-word-profile="${h(options.profileId ?? '')}"`;
const scopeAttributes = (model) =>
  `data-scope-theme="${h(model.scope?.theme ?? 'all')}" data-scope-unit="${h(model.scope?.unitId ?? 'all')}" data-review-state="${h(model.reviewState ?? 'all')}" data-practice-state="${h(model.practiceState ?? 'all')}" data-word-sort="${h(model.sort ?? 'english')}"`;
const isScoped = (model) =>
  Boolean(model.scope && (model.scope.theme !== 'all' || model.scope.unitId !== 'all'));

export function renderWordLibraryStats(model = {}) {
  model = model && typeof model === 'object' ? model : {};
  return `<div class="word-library-stats" id="word-library-stats"><span>${isScoped(model) ? '当前范围' : ''}已看过并安排回想 <strong>${amount(model.introducedCount)}</strong> 个去重词</span><span>到期 <strong>${amount(model.dueCount)}</strong> 个词</span>${isScoped(model) ? `<span>本档案全部已教词 <strong>${amount(model.globalIntroducedCount)}</strong> 个</span>` : ''}</div>`;
}

export function renderWordLibraryScopeControls(model = {}, options = {}) {
  const select = (id, label, entries, chosen) =>
    `<div class="course-select"><label for="${id}">${label}</label><select id="${id}" class="text-input" ${owner(options)} aria-controls="word-results">${entries.map(([value, title]) => `<option value="${h(value)}"${value === chosen ? ' selected' : ''}>${h(title)}</option>`).join('')}</select></div>`;
  const label = unitReviewScopeLabel(model.label || '全部已教词');
  const practiceSummary =
    model.practiceState && model.practiceState !== 'all'
      ? ' · 小练习：' + h(WORD_LIBRARY_PRACTICE_STATES[model.practiceState])
      : '';
  return `<details id="word-scope-controls" class="word-scope-tools"${options.scopeExpanded ? ' open' : ''}><summary id="word-scope-toggle">范围：${h(label)} · ${h(WORD_LIBRARY_SORTS[model.sort] || WORD_LIBRARY_SORTS.english)} · 查${h(WORD_LIBRARY_QUERY_MODES[model.queryMode] || WORD_LIBRARY_QUERY_MODES.words)}${model.reviewState && model.reviewState !== 'all' ? ' · 回想：' + h(WORD_LIBRARY_REVIEW_STATES[model.reviewState]) : ''}${practiceSummary}</summary><div class="word-scope-filters">${select('word-scope-theme', '生活主题', [['all', '全部主题'], ...(model.themeOptions || []).map((item) => [item.id, item.title + ' · 已教 ' + amount(item.enrolledCount) + ' 词'])], model.scope?.theme || 'all')}${select('word-scope-unit', '课程范围', [['all', '当前主题的全部课程'], ...(model.courseOptions || []).map((item) => [item.id, unitReviewScopeLabel(item.title) + ' · 已教 ' + amount(item.enrolledCount) + ' 词'])], model.scope?.unitId || 'all')}${select('word-sort', '显示顺序', Object.entries(WORD_LIBRARY_SORTS), model.sort || 'english')}${select('word-query-mode', '查询内容', Object.entries(WORD_LIBRARY_QUERY_MODES), model.queryMode || 'words')}${select(
    'word-review-state',
    '到期回想的最近自查',
    Object.entries(WORD_LIBRARY_REVIEW_STATES).map(([value, title]) => [
      value,
      title + (model.indexReady ? ' · ' + amount(model.reviewStateCounts?.[value]) + ' 词' : ''),
    ]),
    model.reviewState || 'all',
  )}${select(
    'word-practice-state',
    '小练习的最近保留自查',
    Object.entries(WORD_LIBRARY_PRACTICE_STATES).map(([value, title]) => [
      value,
      title + (model.indexReady ? ' · ' + amount(model.practiceStateCounts?.[value]) + ' 词' : ''),
    ]),
    model.practiceState || 'all',
  )}</div><p>共同词只计一次，词卡保留实际已学来源。小练习自查可来自同一词的其他原课程，只看仍保留且已确认的最近标记；“没有保留自查”不表示从未练过，也不表示掌握程度。两个自查筛选分别对应小练习与到期回想；词数按当前范围、到期选择和另一自查筛选计算，查词不改变选项词数。</p></details>`;
}

function renderPracticeCheck(item, withTime = false) {
  const check = item.practiceCheck;
  const label = WORD_LIBRARY_PRACTICE_STATES[check?.outcome] || WORD_LIBRARY_PRACTICE_STATES.unretained;
  return `<p class="word-entry-date word-entry-practice">小练习自查：${h(label)}${check ? ` · ${h((withTime ? dateTime : date)(check.at))} · 小练习来源：${h(check.sourceTitle)}` : ''}</p>`;
}

function renderCheckPractice(item, model, options) {
  const check = item.practiceCheck;
  if (
    !check ||
    !Number.isInteger(check.wordCount) ||
    check.wordCount < 1 ||
    check.wordCount > 3 ||
    !['resume', 'replay'].includes(check.mode) ||
    typeof check.revision !== 'string'
  )
    return '';
  const verb = check.mode === 'resume' ? '继续' : '再练';
  const description = check.mode === 'resume' ? check.resumeDescription : check.replayDescription;
  const note = typeof description === 'string' ? description : '';
  return `${note ? `<p class="word-entry-date">${h(note)}</p>` : ''}<button type="button" id="word-check-practice-${h(item.id)}" class="secondary-button" data-action="word-check-practice" data-word="${h(item.id)}" data-word-attempt="${h(check.attemptId)}" data-word-check-at="${h(check.at)}" data-word-check-unit="${h(check.unitId)}" data-word-check-revision="${h(check.revision)}" data-learned-source-unit="${h(item.sourceUnitId)}" data-word-introduced="${h(item.introducedAt)}" ${owner(options)} ${scopeAttributes(model)} aria-label="${h(verb + '《' + check.sourceTitle + '》的这次' + check.wordCount + '张原词卡小练习')}">${verb}这次小练习 · ${check.wordCount} 张</button>`;
}

export function renderWordLibraryResults(model = {}, options = {}) {
  model = model && typeof model === 'object' ? model : {};
  options = options && typeof options === 'object' ? options : {};
  const { loading = false, error = '', icon } = options;
  const learnedCount = model.globalIntroducedCount ?? model.introducedCount;
  const awaitingExamples =
    model.indexReady &&
    model.introducedCount &&
    (model.queryMode === 'examples' || model.queryMode === 'all') &&
    !model.examplesReady;
  const exampleNotice = awaitingExamples
    ? `<aside class="word-examples-status" id="word-examples-status" role="status"><p>${options.examplesLoading ? '正在打开原例句资料…' : h(options.examplesError || '原例句资料尚未打开，可以重新加载。')}${model.queryMode === 'all' ? ' 当前先显示词与词义的部分结果。' : ''}</p>${options.examplesLoading ? '' : `<button type="button" class="secondary-button" data-action="word-examples-retry" ${owner(options)}>重新打开原例句</button>`}<button type="button" class="ghost-button" data-action="word-search-basic" ${owner(options)}>先按词与词义查找</button></aside>`
    : '';
  const status = `<p id="word-result-count" class="notebook-result-count" role="status" aria-live="polite" tabindex="-1">${awaitingExamples && model.queryMode === 'examples' ? (options.examplesLoading ? '正在准备原例句查词…' : '原例句还没有完成查询') : model.indexReady ? `${awaitingExamples ? '词与词义先找到' : '找到'} ${amount(model.matchedCount)} / ${amount(model.totalCount)} 个已教词 · 第 ${amount(model.page)} / ${amount(model.pageCount)} 页${awaitingExamples ? ' · 原例句查询待完成' : ''}` : loading ? '正在准备词库…' : model.introducedCount ? '词句资料还没有打开' : '还没有完整课程的已教词记录'}</p>`;
  if (!model.indexReady && model.introducedCount)
    return (
      status +
      `<div class="empty-state"><h2>${loading ? '正在找回你的词句' : '词句资料暂时没打开'}</h2><p>${h(error || '保留原来的学习记录，可以重试或先回到课程。')}</p>${loading ? '' : `<button type="button" class="secondary-button" data-action="word-index-retry" ${owner(options)}>重新打开词库</button>`}</div>`
    );
  if (awaitingExamples && model.queryMode === 'examples') return status + exampleNotice;
  if (!model.items?.length) {
    const noScopeRecords = isScoped(model) && !model.introducedCount;
    return (
      status +
      exampleNotice +
      `<div class="empty-state">${symbol(icon, 'book')}<h2>${noScopeRecords ? '这个范围还没有已教词记录' : model.introducedCount ? '学过的词里暂时没有找到这项' : '从第一组词卡开始'}</h2><p>${noScopeRecords ? '这里只显示当前档案在完整课程里看过并保存的词卡。可以换一个范围，或继续学习这课。' : model.introducedCount ? '可以清除查询和范围，或在完整课程里接触新词句。' : '在完整课程里看过并保存的词卡，会留在这份档案的词库里。'}</p>${learnedCount || isScoped(model) ? `<button type="button" class="secondary-button" data-action="word-clear" ${owner(options)}>查看全部已教词</button>` : ''}<button type="button" class="ghost-button" data-action="browse-courses" ${owner(options)}>去完整课程看看</button></div>`
    );
  }
  const cards = model.items
    .map(
      (item) =>
        `<article class="word-entry-card" data-learned-word="${h(item.id)}"><div class="word-entry-heading"><h2 lang="en">${h(item.english)}</h2><span class="word-due-label${item.due ? ' is-due' : ''}">${item.due ? '到期可再练' : '已有复习安排'}</span></div><p class="word-entry-meaning">${h(item.translation)}</p><p class="word-entry-source">来源：${h(item.sourceTitle)}</p>${item.exampleMatched ? `<div class="word-entry-example"><p lang="en">${h(item.example)}</p><p>${h(item.exampleTranslation)}</p></div>` : ''}<p class="word-entry-date">下次安排：${h(date(item.dueAt))}${item.lastReviewedAt !== null ? ` · 回想最近自查：${h(date(item.lastReviewedAt))}，${item.lastOutcome === 'recalled' ? '先尝试后独立自查' : '借助词卡'}` : ''}</p>${renderPracticeCheck(item, model.sort === 'practice-checked')}<div class="word-entry-actions"><button type="button" id="word-card-open-${h(item.id)}" class="secondary-button" data-action="word-card-open" data-word="${h(item.id)}" ${owner(options)} ${scopeAttributes(model)}>查看词卡与例句</button>${renderCheckPractice(item, model, options)}${item.due ? `<button type="button" class="ghost-button" data-action="word-recall" data-word="${h(item.id)}" ${owner(options)} ${scopeAttributes(model)}>从这个词再练</button>` : ''}</div></article>`,
    )
    .join('');
  const pages =
    model.pageCount > 1
      ? `<nav class="course-pagination" aria-label="学过的词库翻页"><button type="button" class="secondary-button" data-action="word-page" data-page="${model.page - 1}" ${owner(options)} ${scopeAttributes(model)}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" class="secondary-button" data-action="word-page" data-page="${model.page + 1}" ${owner(options)} ${scopeAttributes(model)}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  const recall =
    model.dueCount &&
    (!model.reviewState || model.reviewState === 'all') &&
    (!model.practiceState || model.practiceState === 'all')
      ? `<div class="word-list-actions"><button type="button" class="secondary-button" data-action="word-recall" ${owner(options)} ${scopeAttributes(model)}>再练当前范围的 ${Math.min(5, model.dueCount)} 个到期词</button></div>`
      : '';
  return status + exampleNotice + recall + `<div class="word-library-grid">${cards}</div>` + pages;
}

export function renderWordLibraryPage(model = {}, options = {}) {
  model = model && typeof model === 'object' ? model : {};
  options = options && typeof options === 'object' ? options : {};
  const returnLabel =
    {
      map: '返回地图',
      review: '返回回忆营地',
      units: '返回课程目录',
      footprints: '返回课程足迹',
      'study-list': '返回学习清单',
      schedule: '返回复习日程',
      calendar: '返回学习日历',
      summary: '返回阶段学习回顾',
    }[options.returnPage] || '返回回忆营地';
  return `<div id="word-library-view" class="word-library-view"><section class="page-intro word-library-intro"><button type="button" class="ghost-button" data-action="words-back" ${owner(options)}>${returnLabel} ${symbol(options.icon, 'book')}</button><span class="eyebrow">YOUR WORDS, READY TO FIND AGAIN</span><h1 id="word-library-title" tabindex="-1">学过的词，再找回来</h1><p class="intro-copy">按词义、原例句、主题或课程，找回这份档案在完整课程里看过的词卡。</p></section><section class="word-library-page" aria-label="学过的词库">${renderWordLibraryStats(model)}<div class="notebook-tools"><div class="notebook-search"><label for="word-search">按词义或所选的原例句查词</label><div>${symbol(options.icon, 'search')}<input id="word-search" class="text-input" type="search" maxlength="100" value="${h(model.query || '')}" ${owner(options)} placeholder="查找英文、中文意思或原例句…" autocomplete="off" aria-controls="word-results" aria-describedby="word-result-count" /></div></div><div class="notebook-filters" role="group" aria-label="按当前范围的词卡安排筛选">${[
    ['all', '全部已教词'],
    ['due', '到期可再练'],
  ]
    .map(
      ([value, label]) =>
        `<button type="button" class="filter-chip" data-action="word-filter" data-filter="${value}" ${owner(options)} aria-pressed="${(model.filter || 'all') === value}" aria-controls="word-results">${label}</button>`,
    )
    .join(
      '',
    )}</div></div>${renderWordLibraryScopeControls(model, options)}<p class="word-library-note">查词、看例句和朗读不会改变复习日期。本页显示过的英文及原例句中的词进入回想，会按借助词卡再练记录；每轮最多5词，始终从当前主题或课程范围里选择到期词。</p><div id="word-results">${renderWordLibraryResults(model, options)}</div></section></div>`;
}

/** Only the host can start a course or a review. Source lookup itself writes no progress. */
export function createWordCardController({
  getReviewProgress,
  getWordPractice,
  getWordIndex,
  getProfileId,
  getReturnFocus,
  onCourse,
  onRecall,
  onPractice,
  onResumePractice,
  isPracticeActive,
  onClose,
  onExpose,
  loadContent = loadUnit,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  icon,
  toast,
} = {}) {
  let session = null;
  let generation = 0;
  let origin = null;
  let originId = null;
  const $ = (id) => globalThis.document?.getElementById(id);
  const dialog = () => $('word-library-dialog');
  const owner = () => getProfileId?.() ?? null;
  const entry = (id) => getLearnedWord(getReviewProgress?.(), getWordIndex?.(), id);
  const cardAttributes = () =>
    `data-word-profile="${h(session?.owner ?? '')}" data-word-card-token="${h(session?.token ?? '')}" data-word="${h(session?.entry.id ?? '')}"`;
  const readingAttributes = () =>
    `${cardAttributes()} data-word-source="${h(session.entry.sourceUnitId)}" data-word-introduced="${h(session.entry.introducedAt)}"`;
  const sentenceAttributes = () =>
    `${readingAttributes()} data-word-sentence-view="${h(session.sentenceView)}"`;
  const foregroundPractice = () => Boolean(isPracticeActive?.() || $('word-practice-dialog')?.open);
  function currentControl(node) {
    const data = node?.dataset ?? {};
    return (
      Boolean(session) &&
      (!Object.hasOwn(data, 'wordProfile') || data.wordProfile === (session.owner ?? '')) &&
      (!Object.hasOwn(data, 'wordCardToken') || data.wordCardToken === String(session.token)) &&
      (!Object.hasOwn(data, 'word') || data.word === session.entry.id)
    );
  }
  const reading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.readingRoot,
  });
  const stop = reading.stop;
  function sameSource(active) {
    const current = active && entry(active.entry.id);
    return Boolean(
      active &&
      active.owner === owner() &&
      current &&
      current.sourceUnitId === active.entry.sourceUnitId &&
      current.introducedAt === active.entry.introducedAt,
    );
  }
  function bindReadingControls() {
    const root = dialog()?.querySelector('[data-word-card-reading]');
    session.readingRoot = root ?? null;
    session.readingOptions = root?.querySelector('[data-reading-options]');
    session.sentenceSelect = root?.querySelector('[data-word-card-sentence-choice]');
    session.sentenceRegion = root?.querySelector('[data-word-card-sentence-selection]');
    session.sentenceButton = root?.querySelector('[data-action="word-card-listen-sentence"]');
    session.sentenceSteps = new Map(
      ['previous', 'next'].map((direction) => [
        direction,
        root?.querySelector('[data-word-card-sentence-step="' + direction + '"]'),
      ]),
    );
    session.readingControls = new Set([
      ...(root?.querySelectorAll('[data-reading-part]') ?? []),
      ...(root?.querySelectorAll('[data-reading-stop]') ?? []),
      ...(session.sentenceSelect ? [session.sentenceSelect] : []),
      ...[...session.sentenceSteps.values()].filter(Boolean),
    ]);
    bindSentencePracticeEntry();
    bindWordPracticeEntry();
  }
  function bindWordPracticeEntry() {
    bindStaticPracticeEntry('word');
    bindStaticPracticeEntry('example');
  }
  function bindStaticPracticeEntry(kind) {
    const root = dialog(),
      actions = root?.querySelector('#word-card-actions'),
      button = actions?.querySelector('[data-word-card-' + kind + '-practice]'),
      card = root?.querySelector('.word-card-reference');
    session[kind + 'PracticeEntry'] =
      button && card
        ? Object.freeze({
            root,
            actions,
            button,
            card,
            rootChildren: [...root.childNodes],
            parent: button.parentNode,
            siblings: [...actions.childNodes],
            markup: button.outerHTML,
            children: [...button.childNodes],
            word: session.word,
            selection: (kind === 'word' ? getWordPracticeWordEntry : getWordPracticeExampleEntry)(
              session.entry.sourceUnitId,
              session.word,
            ),
            cardNodes: [...card.children].slice(0, 4).map((node) =>
              Object.freeze({
                node,
                markup: node.outerHTML,
                children: [...node.childNodes],
              }),
            ),
          })
        : null;
  }
  function wordPracticeContext(button, allowForeground = false, kind = 'word') {
    if (!session || (!allowForeground && foregroundPractice()) || !sameSource(session)) return null;
    const active = session,
      issued = active[kind + 'PracticeEntry'];
    if (!issued || issued.button !== button) return null;
    const { root, actions, card, word } = issued,
      target = getLearnedWordPracticeTarget(getReviewProgress?.(), getWordIndex?.(), active.entry.id);
    const sameNodes = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => actual[i] === node);
    if (
      !target ||
      typeof onPractice !== 'function' ||
      active.phase !== 'ready' ||
      dialog() !== root ||
      !root.open ||
      !root.isConnected ||
      !sameNodes([...root.childNodes], issued.rootChildren) ||
      active.word !== word ||
      !button.isConnected ||
      button.disabled ||
      root.querySelector('#word-card-actions') !== actions ||
      actions.parentNode !== root ||
      root.querySelector('.word-card-reference') !== card ||
      card.parentNode !== root ||
      actions.querySelector('[data-word-card-' + kind + '-practice]') !== button ||
      button.parentNode !== issued.parent ||
      issued.parent !== actions ||
      !sameNodes([...actions.childNodes], issued.siblings) ||
      button.outerHTML !== issued.markup ||
      !sameNodes([...button.childNodes], issued.children) ||
      issued.cardNodes.length !== 4 ||
      !issued.cardNodes.every(
        ({ node, markup, children }, i) =>
          card.children[i] === node &&
          node.parentNode === card &&
          node.outerHTML === markup &&
          sameNodes([...node.childNodes], children),
      ) ||
      button.dataset.action !== 'word-card-' + kind + '-practice' ||
      button.dataset[kind === 'word' ? 'wordCardWordPractice' : 'wordCardExamplePractice'] !== '' ||
      button.dataset.wordProfile !== (active.owner ?? '') ||
      button.dataset.wordCardToken !== String(active.token) ||
      button.dataset.word !== target.wordId ||
      button.dataset.wordSource !== target.unitId ||
      button.dataset.wordIntroduced !== String(target.introducedAt) ||
      target.unitId !== active.entry.sourceUnitId ||
      target.introducedAt !== active.entry.introducedAt ||
      target.wordId !== word.id ||
      target.wordIds.length !== 1 ||
      target.wordIds[0] !== word.id
    )
      return null;
    const selection = (kind === 'word' ? resolveWordPracticeWordEntry : resolveWordPracticeExampleEntry)(
      issued.selection,
      target.unitId,
      word,
    );
    return selection ? { active, issued, target, selection } : null;
  }
  function sentencePracticeEnabled() {
    const target =
      session && getLearnedWordPracticeTarget(getReviewProgress?.(), getWordIndex?.(), session.entry.id);
    return (
      typeof onPractice === 'function' &&
      Boolean(target) &&
      target.unitId === session.entry.sourceUnitId &&
      target.introducedAt === session.entry.introducedAt
    );
  }
  function bindSentencePracticeEntry() {
    const button = session.sentenceRegion?.querySelector('[data-word-card-sentence-practice]');
    session.sentencePracticeButton = button ?? null;
    session.sentencePracticeEntry = button
      ? Object.freeze({
          button,
          root: session.readingRoot,
          options: session.readingOptions,
          select: session.sentenceSelect,
          region: session.sentenceRegion,
          word: session.word,
          view: session.sentenceView,
          introducedAt: session.entry.introducedAt,
          selection: getWordPracticeSentenceEntry(
            session.entry.sourceUnitId,
            session.word,
            session.sentenceChoice,
          ),
        })
      : null;
  }
  function sentencePracticeContext(button, allowForeground = false) {
    if (!session || (!allowForeground && foregroundPractice()) || !sameSource(session)) return null;
    const active = session,
      entry = active.sentencePracticeEntry;
    if (!entry || entry.button !== button || active.sentencePracticeButton !== button) return null;
    const { root, options, select, region, word } = entry;
    const target = getLearnedWordPracticeTarget(getReviewProgress?.(), getWordIndex?.(), active.entry.id);
    if (
      !target ||
      active.phase !== 'ready' ||
      !dialog()?.open ||
      !root ||
      !options?.open ||
      !select ||
      !region ||
      button.isConnected === false ||
      button.disabled ||
      root.isConnected === false ||
      select.isConnected === false ||
      active.readingRoot !== root ||
      active.word !== word ||
      active.readingOptions !== options ||
      active.sentenceSelect !== select ||
      active.sentenceRegion !== region ||
      dialog().querySelector('[data-word-card-reading]') !== root ||
      root.querySelector('[data-reading-options]') !== options ||
      root.querySelector('[data-word-card-sentence-choice]') !== select ||
      root.querySelector('[data-word-card-sentence-selection]') !== region ||
      !options.contains(select) ||
      !options.contains(region) ||
      region.querySelector('[data-word-card-sentence-practice]') !== button ||
      button.dataset.action !== 'word-card-sentence-practice' ||
      button.dataset.wordCardSentencePractice !== '' ||
      entry.view !== active.sentenceView ||
      entry.introducedAt !== target.introducedAt ||
      target.unitId !== active.entry.sourceUnitId ||
      target.wordId !== word.id ||
      select.value !== active.sentenceChoice ||
      ![button, select].every(
        (node) =>
          node.dataset.wordProfile === (active.owner ?? '') &&
          node.dataset.wordCardToken === String(active.token) &&
          node.dataset.word === target.wordId &&
          node.dataset.wordSource === target.unitId &&
          node.dataset.wordIntroduced === String(target.introducedAt) &&
          node.dataset.wordSentenceView === String(active.sentenceView),
      )
    )
      return null;
    const selection =
      entry.selection?.choice === active.sentenceChoice
        ? resolveWordPracticeSentenceEntry(entry.selection, target.unitId, word)
        : null;
    return { active, entry, target, selection };
  }
  function readingContext(node, part) {
    if (foregroundPractice() || !valid()) return null;
    const active = session,
      root = active.readingRoot,
      selecting = node === active.sentenceSelect,
      sentence = selecting || part === 'sentence' || [...active.sentenceSteps.values()].includes(node);
    if (
      active.phase !== 'ready' ||
      !dialog()?.open ||
      !active.readingControls.has(node) ||
      node.isConnected === false ||
      node.disabled ||
      !root ||
      root.isConnected === false ||
      !dialog().contains(root) ||
      !root.contains(node) ||
      node.closest?.('[data-word-card-reading]') !== root ||
      node.dataset.wordProfile !== (active.owner ?? '') ||
      node.dataset.wordCardToken !== String(active.token) ||
      node.dataset.word !== active.entry.id ||
      node.dataset.wordSource !== active.entry.sourceUnitId ||
      node.dataset.wordIntroduced !== String(active.entry.introducedAt) ||
      (part && node.dataset.readingPart !== part) ||
      ((sentence || (part && part !== 'combined')) && !active.readingOptions?.open) ||
      (sentence && node.dataset.wordSentenceView !== String(active.sentenceView))
    )
      return null;
    return { active, root, word: active.word };
  }
  function changeSentenceChoice(choice) {
    const active = session;
    stop({ onlyIfPlaying: true });
    if (session !== active || !sameSource(active) || foregroundPractice() || !dialog()?.open) return false;
    active.sentenceChoice = choice;
    active.sentenceView++;
    const select = active.sentenceSelect,
      parts = getWordPracticeSentenceParts(active.word.example);
    select.dataset.wordSentenceView = String(active.sentenceView);
    // Preserve the native select and its options for ordinary choice changes.
    if (parts.length < 2) select.innerHTML = renderSourceSentenceChoices(parts, 'all');
    select.value = choice;
    active.readingControls.delete(active.sentenceButton);
    for (const step of active.sentenceSteps.values()) active.readingControls.delete(step);
    active.sentenceRegion.innerHTML = renderSourceSentenceSelection(
      active.word,
      choice,
      sentenceAttributes(),
      icon,
      sentencePracticeEnabled(),
    );
    active.sentenceButton = active.sentenceRegion.querySelector('[data-action="word-card-listen-sentence"]');
    if (active.sentenceButton) active.readingControls.add(active.sentenceButton);
    for (const direction of ['previous', 'next']) {
      const step = active.sentenceRegion.querySelector('[data-word-card-sentence-step="' + direction + '"]');
      active.sentenceSteps.set(direction, step);
      if (step) active.readingControls.add(step);
    }
    bindSentencePracticeEntry();
    return true;
  }
  function handleInput(event) {
    const node = event?.target;
    if (node?.id !== 'word-card-sentence-part') return false;
    if (foregroundPractice()) {
      if (sameSource(session) && node === session.sentenceSelect) node.value = session.sentenceChoice;
      return true;
    }
    const context = readingContext(node);
    if (!context || node !== session.sentenceSelect || event.isComposing) return true;
    const selected = getWordPracticeSentenceSelection(context.word.example, node.value);
    if (!selected) {
      if (!getWordPracticeSentenceSelection(context.word.example, session.sentenceChoice))
        changeSentenceChoice('all');
      else node.value = session.sentenceChoice;
      return true;
    }
    if (selected.choice !== session.sentenceChoice) changeSentenceChoice(selected.choice);
    return true;
  }
  function handleToggle(event) {
    const node = event?.target;
    if (!session || node !== session.readingOptions) return false;
    if (foregroundPractice()) return true;
    if (!valid() || session.phase !== 'ready' || !dialog()?.open || node.isConnected === false) return false;
    if (!node.open) stop({ onlyIfPlaying: true });
    return true;
  }
  function focus(node) {
    if (
      node?.isConnected !== false &&
      !node?.disabled &&
      node?.focus &&
      (!node.getClientRects || node.getClientRects().length)
    )
      node.focus({ preventScroll: true });
  }
  function originNode() {
    return origin?.isConnected ? origin : originId ? $(originId) : null;
  }
  function restoreOrigin() {
    const target = originNode();
    focus(
      target && (!target.getClientRects || target.getClientRects().length)
        ? target
        : (getReturnFocus?.() ?? $('word-search') ?? $('main-view')),
    );
  }
  function cancel(options = {}) {
    if (!session) return false;
    options.preventDefault?.();
    session = null;
    generation++;
    stop();
    const node = dialog();
    if (options.close !== false && node?.open) {
      if (closeDialog) closeDialog(node);
      else node.close?.();
    }
    if (node) {
      node.innerHTML = '';
      node.dataset.stage = 'closed';
      node.dataset.wordId = '';
    }
    if (options.notify !== false) onClose?.();
    if (options.restore !== false) restoreOrigin();
    return true;
  }
  function valid() {
    if (!session) return false;
    const current = entry(session.entry.id);
    if (
      session.owner !== owner() ||
      !current ||
      current.sourceUnitId !== session.entry.sourceUnitId ||
      current.introducedAt !== session.entry.introducedAt
    ) {
      cancel();
      toast?.('这张词卡的来源记录已更新，可以重新打开查看。');
      return false;
    }
    session.entry = current;
    return true;
  }
  function trailModel() {
    const model = getWordTrailModel(getReviewProgress?.(), session.entry.id, { page: session.trailPage });
    if (model) session.trailPage = model.page;
    return model;
  }
  function actionsHtml() {
    const target = getLearnedWordPracticeTarget(getReviewProgress?.(), getWordIndex?.(), session.entry.id);
    const continuation =
      target && typeof onResumePractice === 'function'
        ? getLearnedWordPracticeContinuation(getWordPractice?.(), target)
        : null;
    const resume = continuation
      ? `<div class="word-card-continuation"><p>这张词卡有上次未完成的小练习，已对照、自查 ${continuation.confirmedCount} / 1 张。${h(getWordPracticeResumeDescription(continuation))}</p><button type="button" class="secondary-button" data-action="word-card-resume-practice" data-word-source="${h(target.unitId)}" data-word-introduced="${target.introducedAt}" data-word-attempt="${h(continuation.attempt.id)}" data-word-practice-phase="${continuation.phase}" data-word-confirmed="${continuation.confirmedCount}" ${cardAttributes()}>${continuation.confirmedCount ? '完成上次这张词卡练习' : '继续上次这张词卡练习'}</button></div>`
      : '';
    const practice =
      typeof onPractice === 'function' && target
        ? `<button type="button" class="secondary-button" data-action="word-card-practice" data-word-source="${h(target.unitId)}" data-word-introduced="${target.introducedAt}" ${cardAttributes()}>${continuation ? '另开一次小练习' : '用这张原词卡练一练'}</button>`
        : '';
    const wordPractice =
      typeof onPractice === 'function' && target && getWordPracticeWordEntry(target.unitId, session.word)
        ? `<button type="button" class="secondary-button" data-action="word-card-word-practice" data-word-card-word-practice data-word-source="${h(target.unitId)}" data-word-introduced="${target.introducedAt}" ${cardAttributes()}>遮住原词，听词拼写 ${symbol(icon, 'arrow')}</button>`
        : '';
    const examplePractice =
      typeof onPractice === 'function' && target && getWordPracticeExampleEntry(target.unitId, session.word)
        ? `<button type="button" class="secondary-button" data-action="word-card-example-practice" data-word-card-example-practice data-word-source="${h(target.unitId)}" data-word-introduced="${target.introducedAt}" ${cardAttributes()}>遮住完整原例句，听句试写 ${symbol(icon, 'arrow')}</button>`
        : '';
    return `${resume}${practice}${wordPractice}${examplePractice}<button type="button" class="secondary-button" data-action="word-card-course" ${cardAttributes()}>打开来源课程</button>${session.entry.due ? `<button type="button" class="ghost-button" data-action="word-card-recall" ${cardAttributes()}>借助词卡再练</button>` : ''}`;
  }
  function refreshTrail(focusCount = false) {
    const body = $('word-trail-body');
    if (!body || !session || session.phase !== 'ready') return false;
    const active = globalThis.document?.activeElement;
    const inside = body.contains?.(active);
    const actionFocus = $('word-card-actions')?.contains?.(active);
    const model = trailModel();
    body.innerHTML = renderWordTrailBody(model, { profileId: session.owner, token: session.token });
    if ($('word-trail-summary')) $('word-trail-summary').textContent = wordTrailSummary(model);
    const actionBody = $('word-card-actions'),
      actions = actionsHtml();
    if (actionBody && actionBody.innerHTML !== actions) {
      actionBody.innerHTML = actions;
      bindWordPracticeEntry();
    }
    if (focusCount) {
      $('word-trail-details').open = true;
      $('word-trail-count')?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    }
    if (focusCount) focus($('word-trail-count'));
    else if (inside) {
      const target =
        (active.id && $(active.id)) ||
        [...(body.querySelectorAll?.('[data-action]') ?? [])].find(
          (node) =>
            active.dataset?.action &&
            node.dataset.action === active.dataset.action &&
            node.dataset.page === active.dataset.page,
        );
      focus(target && !target.disabled ? target : $('word-trail-count'));
    } else if (actionFocus && active?.isConnected === false) {
      const target = [...(actionBody?.querySelectorAll?.('[data-action]') ?? [])].find(
        (node) => node.dataset.action === active.dataset?.action,
      );
      focus(target ?? $('word-card-title'));
    }
    return true;
  }
  function refresh() {
    return valid() && session.phase === 'ready' ? refreshTrail() : false;
  }
  function top() {
    return `<div class="word-card-top"><span class="eyebrow">来源词卡</span><button type="button" class="icon-button" data-action="word-card-close" aria-label="关闭来源词卡" ${cardAttributes()}>${symbol(icon, 'close')}</button></div>`;
  }
  function render() {
    const node = dialog();
    if (!node || !session) return;
    node.dataset.stage = session.phase;
    node.dataset.wordId = session.entry.id;
    const word = session.word;
    const body =
      session.phase === 'ready'
        ? `<p class="word-card-source">来自：${h(session.entry.sourceTitle)}</p><article class="word-card-reference"><h2 id="word-card-title" tabindex="-1" lang="en">${h(word.english)}</h2><p class="word-entry-meaning">${h(word.translation)}</p><p class="word-card-example" lang="en">${h(word.example)}</p><p>${h(word.exampleTranslation)}</p>${renderWordCardReading({ action: 'word-card-listen', attributes: readingAttributes(), icon: symbol(icon, 'sound'), combinedLabel: '听词与例句', optionsContent: renderSourceSentenceReading(word, session.sentenceChoice, sentenceAttributes(), icon, sentencePracticeEnabled()) })}</article>${renderWordTrail(trailModel(), { profileId: session.owner, token: session.token })}<p class="word-library-note">这里是原课程的词卡。查阅、轨迹和朗读不会记成一次回想。</p><div id="word-card-actions" class="word-card-actions">${actionsHtml()}</div>`
        : `<h2 id="word-card-title" tabindex="-1">${session.phase === 'loading' ? '正在打开来源词卡…' : '来源词卡暂时没有打开'}</h2><p>学习记录和复习安排仍保留。${session.phase === 'error' ? '可以重新打开这张词卡。' : ''}</p>${session.phase === 'error' ? `<button type="button" class="secondary-button" data-action="word-card-retry" ${cardAttributes()}>再试一次</button>` : ''}`;
    node.innerHTML = top() + body;
    if (session.phase === 'ready') bindReadingControls();
    if (session.phase === 'ready' && session.owner === owner())
      onExpose?.(
        [
          ...new Set([
            session.entry.id,
            ...getDisplayedEnglishWordIds([
              word.english,
              word.translation,
              word.example,
              word.exampleTranslation,
              session.entry.sourceTitle,
            ]),
          ]),
        ],
        session.owner,
      );
    focus($('word-card-title'));
  }
  async function open(id, button) {
    if (!dialog() || button?.disabled || button?.isConnected === false || isPracticeActive?.()) return false;
    const word = entry(id);
    if (!word) {
      onClose?.();
      toast?.('当前档案没有这张已教词卡，可以重新查找。');
      return false;
    }
    if (session) cancel({ restore: false, notify: false });
    origin = button ?? globalThis.document?.activeElement;
    originId = origin?.id ?? null;
    session = {
      token: ++generation,
      owner: owner(),
      entry: word,
      phase: 'loading',
      word: null,
      trailPage: 1,
      sentenceChoice: 'all',
      sentenceView: 0,
      readingRoot: null,
      readingControls: new Set(),
      sentenceSteps: new Map(),
      sentencePracticeButton: null,
      sentencePracticeEntry: null,
      wordPracticeEntry: null,
    };
    stop();
    const token = session.token;
    render();
    if (!dialog().open) {
      if (openDialog) openDialog(dialog());
      else dialog().showModal?.();
    }
    try {
      const content = await loadContent(word.sourceUnitId);
      if (!session || session.token !== token || !valid()) return false;
      const sourceWord = content?.words?.find((item) => item.id === word.id);
      if (
        content.id !== word.sourceUnitId ||
        !sourceWord ||
        sourceWord.english !== word.english ||
        sourceWord.translation !== word.translation
      )
        throw new Error('source-word-mismatch');
      session.word = sourceWord;
      session.phase = 'ready';
      render();
      return true;
    } catch {
      if (!session || session.token !== token || !valid()) return false;
      session.phase = 'error';
      render();
      return false;
    }
  }
  function handleAction(action, button) {
    if (button?.disabled || button?.isConnected === false || foregroundPractice()) return true;
    if (
      button &&
      (button === session?.examplePracticeEntry?.button ||
        Object.hasOwn(button?.dataset ?? {}, 'wordCardExamplePractice')) &&
      (action !== 'word-card-example-practice' || button.dataset.action !== action)
    )
      return false;
    if (
      button &&
      (button === session?.wordPracticeEntry?.button ||
        Object.hasOwn(button?.dataset ?? {}, 'wordCardWordPractice')) &&
      (action !== 'word-card-word-practice' || button.dataset.action !== action)
    )
      return false;
    if (
      button &&
      (button === session?.sentencePracticeButton ||
        Object.hasOwn(button?.dataset ?? {}, 'wordCardSentencePractice')) &&
      (action !== 'word-card-sentence-practice' || button.dataset.action !== action)
    )
      return false;
    if (action === 'word-card-open') {
      void open(button?.dataset?.word, button);
      return true;
    }
    if (!currentControl(button)) return false;
    if (action === 'word-card-close') return cancel();
    if (!valid()) return false;
    if (action === 'word-card-retry') {
      void open(session.entry.id, (originId && $(originId)) || button);
      return true;
    }
    if (session.phase !== 'ready') return false;
    if (action === 'word-card-word-practice' || action === 'word-card-example-practice') {
      const kind = action === 'word-card-word-practice' ? 'word' : 'example';
      const context = wordPracticeContext(button, false, kind);
      if (!context) return false;
      const { active, issued, target, selection } = context;
      onExpose?.(
        kind === 'example'
          ? [...new Set([target.wordId, ...getDisplayedEnglishWordIds([selection.text])])]
          : [target.wordId],
        active.owner,
      );
      if (session !== active || wordPracticeContext(button, false, kind)?.issued !== issued) return false;
      stop({ onlyIfPlaying: true });
      if (session !== active || wordPracticeContext(button, false, kind)?.issued !== issued) return false;
      const entry = Object.freeze({
        ...selection,
        isCurrent: () => session === active && wordPracticeContext(button, true, kind)?.issued === issued,
      });
      return onPractice(target, button, active.owner, { [kind + 'Entry']: entry }) !== false;
    }
    if (action === 'word-card-sentence-practice') {
      const context = sentencePracticeContext(button);
      if (!context) return false;
      const { active, entry, target, selection } = context;
      if (!selection) {
        changeSentenceChoice('all');
        return false;
      }
      onExpose?.(
        [...new Set([target.wordId, ...getDisplayedEnglishWordIds([selection.text])])],
        active.owner,
      );
      if (session !== active || sentencePracticeContext(button)?.entry !== entry) return false;
      stop({ onlyIfPlaying: true });
      if (session !== active || sentencePracticeContext(button)?.entry !== entry) return false;
      const sentenceEntry = Object.freeze({
        ...selection,
        isCurrent: () => {
          const current = session === active && sentencePracticeContext(button, true);
          return current?.entry === entry && Boolean(current.selection);
        },
      });
      return onPractice?.(target, button, active.owner, { sentenceEntry }) !== false;
    }
    if (action === 'word-card-resume-practice') {
      const target = getLearnedWordPracticeTarget(getReviewProgress?.(), getWordIndex?.(), session.entry.id);
      const record = target && getLearnedWordPracticeContinuation(getWordPractice?.(), target);
      if (
        !record ||
        !dialog()?.open ||
        button !== $('word-card-actions')?.querySelector('[data-action="word-card-resume-practice"]') ||
        button.dataset.wordProfile !== session.owner ||
        button.dataset.wordCardToken !== String(session.token) ||
        button.dataset.word !== target.wordId ||
        button.dataset.wordSource !== target.unitId ||
        button.dataset.wordIntroduced !== String(target.introducedAt) ||
        button.dataset.wordAttempt !== record.attempt.id ||
        button.dataset.wordPracticePhase !== record.phase ||
        button.dataset.wordConfirmed !== String(record.confirmedCount) ||
        typeof onResumePractice !== 'function'
      ) {
        refreshTrail();
        return false;
      }
      stop();
      return onResumePractice(record, target, button, session.owner) !== false;
    }
    if (action === 'word-card-practice') {
      const target = getLearnedWordPracticeTarget(getReviewProgress?.(), getWordIndex?.(), session.entry.id);
      if (
        !target ||
        !dialog()?.open ||
        button !== $('word-card-actions')?.querySelector('[data-action="word-card-practice"]') ||
        button.dataset.wordProfile !== session.owner ||
        button.dataset.wordCardToken !== String(session.token) ||
        button.dataset.word !== target.wordId ||
        button.dataset.wordSource !== target.unitId ||
        button.dataset.wordIntroduced !== String(target.introducedAt) ||
        typeof onPractice !== 'function'
      )
        return false;
      stop();
      return onPractice(target, button, session.owner) !== false;
    }
    if (action === 'word-card-trail-page') {
      const page = Number(button?.dataset?.page);
      if (!Number.isSafeInteger(page) || page < 1) return false;
      session.trailPage = page;
      return refreshTrail(true);
    }
    const steps = {
      'word-card-sentence-previous': 'previous',
      'word-card-sentence-next': 'next',
    };
    if (Object.hasOwn(steps, action)) {
      const direction = steps[action];
      if (
        !button ||
        session.sentenceSteps.get(direction) !== button ||
        button.dataset.wordCardSentenceStep !== direction ||
        button.dataset.action !== action
      )
        return false;
      const context = readingContext(button);
      if (!context) return false;
      const selected = sourceSentenceStep(context.word, session.sentenceChoice, direction);
      if (!selected) {
        if (getWordPracticeSentenceParts(context.word.example).length < 2) changeSentenceChoice('all');
        return false;
      }
      const active = session;
      if (!changeSentenceChoice(selected.choice)) return false;
      const play = active.sentenceButton,
        played = handleAction('word-card-listen-sentence', play);
      if (session === active) {
        const step = active.sentenceSteps.get(direction);
        focus(step?.disabled ? play : step);
      }
      return played;
    }
    const readingParts = {
      'word-card-listen': 'combined',
      'word-card-listen-word': 'word',
      'word-card-listen-example': 'example',
      'word-card-listen-sentence': 'sentence',
    };
    if (Object.hasOwn(readingParts, action) || action === 'word-card-listen-stop') {
      const part = readingParts[action],
        context = readingContext(button, part);
      if (!context || button.dataset.action !== action) return false;
      if (action === 'word-card-listen-stop') stop({ onlyIfPlaying: true });
      else {
        const { active, root, word } = context,
          view = active.sentenceView;
        const selected =
          part === 'sentence' ? getWordPracticeSentenceSelection(word.example, active.sentenceChoice) : null;
        if (part === 'sentence' && !selected) {
          changeSentenceChoice('all');
          return false;
        }
        const isCurrent = () =>
          session === active &&
          sameSource(active) &&
          active.phase === 'ready' &&
          active.readingRoot === root &&
          active.readingControls.has(button) &&
          root.isConnected !== false &&
          dialog()?.open &&
          dialog().contains(root) &&
          !foregroundPractice() &&
          (part === 'combined' || active.readingOptions?.open) &&
          (part !== 'sentence' ||
            (active.sentenceView === view &&
              getWordPracticeSentenceSelection(word.example, active.sentenceChoice)?.text === selected.text));
        return selected
          ? reading.playText(selected.text, 'sentence', selected.label, isCurrent)
          : reading.play(word, part, isCurrent);
      }
      return true;
    }
    if (action === 'word-card-course' || action === 'word-card-recall') {
      if (action === 'word-card-recall' && !session.entry.due) {
        refreshTrail();
        toast?.('这词已有新的复习安排，可以先查看记录。');
        return false;
      }
      const current = session.entry;
      const previousOrigin = origin;
      cancel({ restore: false });
      if (action === 'word-card-course') onCourse?.(current.sourceUnitId, previousOrigin);
      else onRecall?.(current.id, previousOrigin);
      return true;
    }
    return false;
  }
  function onClosed(event) {
    return event?.target?.id === 'word-library-dialog' && !dialog()?.open ? cancel({ close: false }) : false;
  }
  return {
    open,
    cancel,
    getReturnOrigin: originNode,
    refresh,
    handleAction,
    handleInput,
    handleToggle,
    onClosed,
    isActive: () => Boolean(session),
  };
}
