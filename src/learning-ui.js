import { escapeHtml as defaultEscape } from './html.js';
import { renderLearningJournalControls, renderLearningFilterActions } from './learning-journal-ui.js';
import {
  getLearningRecordPracticeModeDescription,
  getLearningRecordMarkedWords,
  getLearningRecordCoursePracticeFilters,
} from './learning-journal-state.js';
import { LEARNING_PRACTICE_LABELS, learningPracticeLabel } from './learning-practice-state.js';
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value : '');
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const kindLabels = Object.freeze({
  unit: '完整单元',
  'unit-word-review': '词卡回想',
  lesson: '正式关卡',
  warmup: '短热身',
  review: '回忆练习',
  conversation: '连续对话',
  'conversation-practice': '对话复练',
  foundation: '基础词句',
  'foundation-practice': '词句复练',
  'word-practice': '原词卡小练习',
});
const statuses = Object.freeze({ completed: '这次已完成', unfinished: '这次未完成', recorded: '有练习记录' });
const targetKinds = new Set([
  ...Object.keys(kindLabels).filter((kind) => kind !== 'word-practice'),
  'map',
  'paths',
]);
const validTimestamp = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8.64e15;
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function helpers(options = {}) {
  const source = isRecord(options) ? options : {};
  const escape = typeof source.escapeHtml === 'function' ? source.escapeHtml : defaultEscape;
  return {
    h: (value) => escape(String(value ?? '')),
    symbol: (name) => (typeof source.icon === 'function' ? source.icon(text(name)) || '' : ''),
    profileId: typeof source.profileId === 'string' ? source.profileId : '',
    summaryToken:
      typeof source.summaryToken === 'number' || typeof source.summaryToken === 'string'
        ? String(source.summaryToken)
        : '',
  };
}
function timeHtml(timestamp, h) {
  return validTimestamp(timestamp)
    ? `<time datetime="${new Date(timestamp).toISOString()}">${h(dateFormatter.format(timestamp))}</time>`
    : '';
}
function validTarget(kind, target) {
  if (
    !isRecord(target) ||
    target.kind !== kind ||
    !nonempty(target.id) ||
    ((kind === 'map' || kind === 'paths') && target.id !== kind) ||
    (kind === 'unit-word-review' && target.id !== 'due') ||
    (Object.hasOwn(target, 'variantId') && !nonempty(target.variantId))
  )
    return false;
  const practice = kind === 'foundation-practice' || kind === 'conversation-practice';
  const resume = Object.hasOwn(target, 'attemptId');
  if (
    resume &&
    (!['foundation', 'foundation-practice', 'conversation', 'conversation-practice'].includes(kind) ||
      !nonempty(target.attemptId))
  )
    return false;
  if (!practice) return !Object.hasOwn(target, 'targetIds');
  return (
    Array.isArray(target.targetIds) &&
    target.targetIds.length >= (resume ? 0 : 1) &&
    target.targetIds.length <= 2 &&
    Array.from(target.targetIds).every(nonempty) &&
    new Set(target.targetIds).size === target.targetIds.length
  );
}
function recommendationsOf(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : [])
    .filter((item) => {
      if (
        !isRecord(item) ||
        !['id', 'title', 'reason', 'cta'].every((key) => nonempty(item[key])) ||
        seen.has(item.id) ||
        !targetKinds.has(item.kind) ||
        !validTarget(item.kind, item.target)
      )
        return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, 3);
}
function suggestionCard(item, primary, { h, symbol, profileId }) {
  return `<article class="${primary ? 'learning-primary-suggestion' : 'learning-alternative-suggestion'}"><span class="learning-suggestion-icon" aria-hidden="true">${symbol(item.icon)}</span><div class="learning-suggestion-copy"><h3>${h(item.title)}</h3><p>${h(item.reason)}</p></div><button type="button" id="learning-start-${h(item.id)}" class="${primary ? 'learning-primary-action' : 'learning-secondary-action'}" data-action="learning-start" data-suggestion="${h(item.id)}" data-learning-profile="${h(profileId)}"${primary ? ' data-learning-primary="true"' : ''} aria-label="${h(`${item.cta}：${item.title}`)}">${h(item.cta)}<span aria-hidden="true">${symbol('arrow')}</span></button></article>`;
}
function suggestionBody(items, options) {
  if (!items.length) return '';
  const { h } = options;
  return `${suggestionCard(items[0], true, options)}${
    items.length > 1
      ? `<details class="learning-alternatives"><summary class="learning-alternative-toggle">也可以选别的练习<span>${h(items.length - 1)} 个备选</span></summary><div class="learning-alternative-list">${items
          .slice(1)
          .map((item) => suggestionCard(item, false, options))
          .join('')}</div></details>`
      : ''
  }`;
}

/** Buttons carry only stable suggestion IDs; the root resolves current targets on click. */
export function renderLearningSuggestion(recommendations, options = {}) {
  const items = recommendationsOf(recommendations);
  const shared = helpers(options);
  const { symbol } = shared;
  return `<section id="learning-suggestion-panel" class="learning-suggestion" aria-labelledby="learning-suggestion-title"><div class="learning-section-heading"><span class="learning-section-label">下一小步</span><h2 id="learning-suggestion-title">接下来，试这一项</h2><p>按这份档案的练习记录安排，也可以自己选。</p></div>${items.length ? suggestionBody(items, shared) : '<div class="learning-suggestion-empty"><p>暂时没有可开始的建议，可以回顾已有练习，再从地图选一个任务。</p></div>'}<button type="button" class="learning-text-action" data-action="learning-review">看看近期练习<span aria-hidden="true">${symbol('book')}</span></button></section>`;
}

/** Show recorded activity without turning it into a proficiency score or a new daily plan. */
export function renderLearningUnfinishedEntry(options = {}) {
  const { h, symbol, profileId } = helpers(options);
  const home = options.location !== 'review';
  return `<div class="learning-unfinished-entry"><button type="button" id="${home ? 'home' : 'review'}-unfinished-open" class="${home ? 'learning-text-action' : 'secondary-button'}" data-action="browse-unfinished" data-summary-profile="${h(profileId)}">找回未完成的练习 ${symbol('rotate')}</button><p>查看近30天保留的未完成练习，最早活动在前。</p></div>`;
}

export function renderLearningToday(summary = {}, options = {}) {
  const { h, profileId } = helpers(options);
  const amount = (key) => (Number.isInteger(summary?.[key]) && summary[key] >= 0 ? summary[key] : 0);
  return `<section id="learning-today-panel" class="learning-today" aria-labelledby="learning-today-title"><div class="learning-section-heading"><span class="learning-section-label">今天的练习</span><h2 id="learning-today-title">每一小步，都留在这里</h2><p>${h(summary?.date || '')} · 当前档案已保存的记录</p></div><dl class="learning-today-stats"><div><dt>今天完整练过</dt><dd>${amount('completedUnitsToday')} <span>个单元</span></dd></div><div><dt>今天回想过</dt><dd>${amount('reviewedWordsToday')} <span>个去重词</span></dd></div><div><dt>完整课程进度</dt><dd>${amount('completedUnits')} <span>/ ${amount('totalUnits')} 单元</span></dd></div><div><dt>已看过并安排回想</dt><dd>${amount('introducedWords')} <span>个去重词</span></dd></div></dl><p class="learning-today-note">今天回想：先尝试后独立自查 ${amount('recalledWordsToday')} 词，借助词卡自查 ${amount('supportedWordsToday')} 词。记录描述这次练习与安排。</p><div class="learning-today-actions"><button type="button" class="learning-text-action" data-action="learning-review">翻翻近期练习手帐</button><button type="button" class="learning-text-action" data-action="browse-footprints">查看课程足迹</button><button type="button" id="learning-calendar-open" class="learning-text-action" data-action="browse-calendar" data-calendar-profile="${h(profileId)}">查看学习日历</button><button type="button" id="learning-summary-open" class="learning-text-action" data-action="browse-summary" data-summary-profile="${h(profileId)}">查看阶段学习回顾</button></div>${renderLearningUnfinishedEntry(options)}</section>`;
}

function recentEntriesOf(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : [])
    .filter((entry) => {
      if (
        !isRecord(entry) ||
        !nonempty(entry.id) ||
        seen.has(entry.id) ||
        !nonempty(entry.title) ||
        !Object.hasOwn(kindLabels, entry.kind) ||
        !Object.hasOwn(statuses, entry.status) ||
        !validTimestamp(entry.timestamp)
      )
        return false;
      seen.add(entry.id);
      return true;
    })
    .slice(0, 12);
}
function recentEntryHtml(entry, { h, symbol, profileId, summaryToken }) {
  const action =
    entry.kind === 'unit-word-review'
      ? 'journal-words'
      : entry.kind === 'unit'
        ? 'journal-course-review'
        : Object.hasOwn(LEARNING_PRACTICE_LABELS, entry.kind)
          ? 'journal-practice'
          : null;
  let actionButtons = action
    ? `<button type="button" id="${action}-${h(entry.id)}" class="ghost-button" data-action="${action}" data-entry="${h(entry.id)}" data-journal-profile="${h(profileId)}"${summaryToken ? ` data-summary-token="${h(summaryToken)}"` : ''}>${action === 'journal-words' ? '查找这张已教词卡' : action === 'journal-course-review' ? '查看这课学习回顾' : h(learningPracticeLabel(entry))} ${symbol('book')}</button>`
    : '';
  if (entry.kind === 'unit' && entry.status === 'unfinished' && entry.canResumeUnit === true) {
    actionButtons =
      `<button type="button" id="journal-unit-resume-${h(entry.id)}" class="ghost-button" data-action="journal-unit-resume" data-entry="${h(entry.id)}" data-journal-profile="${h(profileId)}"${summaryToken ? ` data-summary-token="${h(summaryToken)}"` : ''}>继续这次课程 ${symbol('arrow')}</button>` +
      actionButtons;
  }
  if (
    entry.kind === 'word-practice' &&
    Number.isInteger(entry.markedWordCount) &&
    entry.markedWordCount > 0 &&
    entry.markedWordCount <= 3
  ) {
    actionButtons += `<button type="button" id="journal-marked-word-practice-${h(entry.id)}" class="ghost-button" data-action="journal-marked-word-practice" data-entry="${h(entry.id)}" data-marked-count="${entry.markedWordCount}" data-journal-profile="${h(profileId)}"${summaryToken ? ` data-summary-token="${h(summaryToken)}"` : ''}>只练这次标记的 ${entry.markedWordCount} 张词卡 ${symbol('rotate')}</button>`;
  }
  if (getLearningRecordCoursePracticeFilters(entry)) {
    actionButtons += `<button type="button" id="journal-course-practice-${h(entry.id)}" class="ghost-button" data-action="journal-course-practice" data-entry="${h(entry.id)}" data-journal-profile="${h(profileId)}"${summaryToken ? ` data-summary-token="${h(summaryToken)}"` : ''}>查看这课小练习 ${symbol('book')}</button>`;
  }
  const actions = actionButtons ? `<div class="journal-entry-actions">${actionButtons}</div>` : '';
  const position = entry.unitResumePosition;
  const resumeLine =
    entry.kind === 'unit' &&
    entry.status === 'unfinished' &&
    entry.canResumeUnit === true &&
    isRecord(position) &&
    Number.isInteger(position.page) &&
    Number.isInteger(position.totalPages) &&
    position.page > 0 &&
    position.page <= position.totalPages &&
    typeof position.allPagesConfirmed === 'boolean' &&
    (!position.allPagesConfirmed || position.page === position.totalPages)
      ? `<p class="learning-history-resume">续学位置：第 ${position.page} / ${position.totalPages} 页。${position.allPagesConfirmed ? '所有页面已确认，继续后可完成这次课程。' : '已确认的活动和选择会保留。'}</p>`
      : '';
  const modes = getLearningRecordPracticeModeDescription(entry);
  const marked = getLearningRecordMarkedWords(entry);
  const markedLine = marked.length
    ? `<p class="learning-history-marked">这次标记：${marked.map((word) => `<span lang="en">${h(word.english)}</span>`).join('、')}。</p>`
    : '';
  return `<li class="learning-history-entry" data-entry="${h(entry.id)}" data-kind="${h(entry.kind)}"><span class="learning-history-icon" aria-hidden="true">${symbol(entry.icon)}</span><div class="learning-history-copy"><div class="learning-history-meta"><span>${h(kindLabels[entry.kind])}</span>${timeHtml(entry.timestamp, h)}</div><h3>${h(entry.title)}</h3>${nonempty(entry.detail) ? `<p>${h(entry.detail)}</p>` : ''}${modes ? `<p class="learning-history-modes">${h(modes)}</p>` : ''}${markedLine}<span class="learning-history-status" data-status="${h(entry.status)}">${h(statuses[entry.status])}</span>${resumeLine}${actions}</div></li>`;
}

export function renderLearningRecordEntries(entries, options = {}) {
  const shared = helpers(options);
  return recentEntriesOf(entries)
    .map((entry) => recentEntryHtml(entry, shared))
    .join('');
}

/** A bounded, readable journal of saved facts, without inventing lifetime totals. */
export function renderLearningReview(snapshot = {}, recommendations = [], options = {}) {
  const data = isRecord(snapshot) ? snapshot : {};
  const shared = helpers(options);
  const { h, symbol } = shared;
  const owner = `data-journal-profile="${h(shared.profileId)}"`;
  const entries = recentEntriesOf(data.recentEntries);
  const items = recommendationsOf(recommendations);
  const count =
    typeof data.recentCount === 'number' && Number.isFinite(data.recentCount)
      ? Math.max(entries.length, Math.floor(data.recentCount), 0)
      : entries.length;
  const label = isRecord(data.window) && nonempty(data.window.label) ? data.window.label : '最近 7 天';
  const lastKnown = validTimestamp(data.lastActivityAt) ? timeHtml(data.lastActivityAt, h) : '';
  const coverage = nonempty(data.coverageNote)
    ? data.coverageNote
    : '只展示这份档案当前保留的记录。旧关卡与短热身记录最后一次练习时间；近期记录不表示完整历史或已掌握的词汇。';
  const paginated =
    data.pageSize === 12 &&
    Number.isSafeInteger(data.page) &&
    Number.isSafeInteger(data.pageCount) &&
    data.page >= 1 &&
    data.page <= data.pageCount &&
    data.pageCount === Math.max(1, Math.ceil(count / 12));
  const start = paginated ? (data.page - 1) * 12 + 1 : 1;
  const end = start + entries.length - 1;
  const pagination =
    paginated && data.pageCount > 1
      ? `<nav class="course-pagination learning-journal-pagination" aria-label="近期练习手帐翻页"><button type="button" id="learning-journal-previous" class="secondary-button" data-action="learning-journal-page" data-page="${data.page - 1}" ${owner}${data.page === 1 ? ' disabled' : ''}>上一页</button><span aria-hidden="true">第 ${data.page} / ${data.pageCount} 页</span><button type="button" id="learning-journal-next" class="secondary-button" data-action="learning-journal-page" data-page="${data.page + 1}" ${owner}${data.page === data.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  const filteredEmpty = Boolean(
    data.filters &&
    (data.filters.query ||
      data.filters.recordState === 'unfinished' ||
      data.filters.kind !== 'all' ||
      data.filters.outcome !== 'all' ||
      data.scoped),
  );
  const history = entries.length
    ? `<ol class="learning-history-list" role="list" aria-label="${h(label)}的学习记录">${entries.map((entry) => recentEntryHtml(entry, shared)).join('')}</ol>${count > entries.length ? `<p class="learning-visible-count">${paginated ? `显示第 ${start}–${end} 条，共 ${h(count)} 条近期记录。` : `目前可查看 ${h(count)} 条近期记录，这里先列最近 ${entries.length} 条。`}</p>` : ''}${pagination}`
    : `<div class="learning-review-empty"><span class="learning-empty-icon" aria-hidden="true">${symbol('book')}</span><div><h3>${filteredEmpty ? '当前范围没有找到记录' : lastKnown ? (data.days && data.days !== 7 ? '这段日期还没有新的练习记录' : '这七天还没有新的练习记录') : '学习足迹，从下一次练习开始'}</h3><p>${filteredEmpty ? '可以清除筛选，或换一个日期范围，查看这份档案保留的记录。' : lastKnown ? '较早的记录仍在档案里。可以继续一个熟悉的任务，再回来看看。' : '选一个基础包或情境开始。完成或退出后的练习记录，会在这里留下具体内容。'}</p>${filteredEmpty ? `<button type="button" class="secondary-button" data-action="journal-clear" ${owner}>清除筛选</button>` : ''}</div></div>`;
  return `<section id="learning-review-panel" class="learning-review" ${owner} aria-labelledby="learning-review-title"><div class="learning-section-heading"><span class="learning-section-label">翻翻练习手帐</span><h2 id="learning-review-title" tabindex="-1">最近练过什么</h2><p id="learning-journal-result-count" role="status" aria-live="polite" tabindex="-1">${h(label)} · 当前${filteredEmpty ? '筛选' : '档案'}有 ${h(count)} 条近期记录${pagination ? ` · 第 ${data.page} / ${data.pageCount} 页` : ''}</p></div>${lastKnown ? `<p class="learning-last-known">全档案最后可查看的活动：${lastKnown}</p>` : ''}${renderLearningJournalControls(data, options)}<div id="learning-journal-entries">${renderLearningFilterActions(data, { prefix: 'journal', attributes: owner })}${history}</div><details id="learning-journal-coverage" class="learning-coverage"><summary id="learning-journal-coverage-toggle">这些记录怎样统计</summary><p>${h(coverage)}</p></details>${items.length ? `<div class="learning-review-next" aria-labelledby="learning-review-next-title"><h3 id="learning-review-next-title">接下来，可以这样继续</h3>${suggestionBody(items, shared)}</div>` : ''}</section>`;
}
