import { escapeHtml as h } from './html.js';
import { LEARNING_JOURNAL_KINDS } from './learning-journal-state.js';
import { unitReviewScopeLabel } from './unit-review-scope-ui.js';
import { renderLearningRecordEntries } from './learning-ui.js';
import {
  renderLearningRecordFilterSummary,
  renderLearningFilterActions,
  renderLearningRecordStateControl,
  renderLearningRecordSortControl,
  renderLearningWordPracticeModeControl,
  renderLearningWordPracticeStateControl,
  renderLearningWordPracticeModeNotice,
} from './learning-journal-ui.js';

const owner = (options) => `data-calendar-profile="${h(options.profileId ?? '')}"`;
const symbol = (options, name) => (typeof options.icon === 'function' ? options.icon(name) : '');
export function renderLearningCalendarControls(model, options = {}) {
  const select = (id, title, entries, chosen) =>
    `<div class="course-select"><label for="${id}">${title}</label><select id="${id}" class="text-input" ${owner(options)} aria-controls="learning-calendar-results">${entries.map(([value, label]) => `<option value="${h(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${h(label)}</option>`).join('')}</select></div>`;
  const filters = model.filters;
  return `<details id="learning-calendar-controls" class="learning-journal-tools"${options.controlsExpanded ? ' open' : ''}><summary id="learning-calendar-controls-toggle">${renderLearningRecordFilterSummary(model)}</summary><div class="learning-journal-filters"><div class="notebook-search"><label for="calendar-search">查找保留的词句或记录</label><div>${symbol(options, 'search')}<input id="calendar-search" class="text-input" type="search" maxlength="100" autocomplete="off" value="${h(filters.query)}" ${owner(options)} aria-controls="learning-calendar-results" /></div></div>${select(
    'calendar-horizon',
    '查看日期',
    [
      [7, '近7天'],
      [14, '近14天'],
      [30, '近30天'],
    ],
    model.horizon,
  )}${select('calendar-kind', '练习类型', Object.entries(LEARNING_JOURNAL_KINDS), filters.kind)}${renderLearningRecordStateControl(model, { prefix: 'calendar', attributes: owner(options), resultsId: 'learning-calendar-results' })}${renderLearningRecordSortControl(model, { prefix: 'calendar', attributes: owner(options), resultsId: 'learning-calendar-results' })}${renderLearningWordPracticeModeControl(model, { prefix: 'calendar', attributes: owner(options), resultsId: 'learning-calendar-results' })}${renderLearningWordPracticeStateControl(model, { prefix: 'calendar', attributes: owner(options), resultsId: 'learning-calendar-results' })}${select(
    'calendar-outcome',
    '词卡自查结果',
    [
      ['all', '全部自查结果'],
      ['recalled', '先尝试后独立自查'],
      ['supported', '借助词卡后自查'],
    ],
    filters.outcome,
  )}${select('calendar-theme', '课程生活主题', [['all', '全部主题'], ...model.themeOptions.map((item) => [item.id, item.title])], filters.scope.theme)}${select('calendar-unit', '课程范围', [['all', '当前主题全部课程'], ...model.courseOptions.map((item) => [item.id, unitReviewScopeLabel(item.title)])], filters.scope.unitId)}</div>${renderLearningWordPracticeModeNotice(model, 'calendar')}<button type="button" class="learning-text-action" data-action="calendar-clear" ${owner(options)}>清除筛选，回到今天</button></details>`;
}
export function renderLearningCalendarResults(model, options = {}) {
  const dates = model.days
    .map(
      (day) =>
        `<button type="button" id="learning-calendar-day-${h(day.id)}" class="learning-calendar-day" data-action="calendar-day" data-day="${h(day.id)}" ${owner(options)} aria-pressed="${day.id === model.selected.id}" aria-controls="learning-calendar-details"><span>${h(day.title)}</span><strong>${day.entries.length}</strong><span>条保留记录</span></button>`,
    )
    .join('');
  const pagination =
    model.pageCount > 1
      ? `<nav class="course-pagination" aria-label="当日学习记录翻页"><button type="button" class="secondary-button" data-action="calendar-page" data-page="${model.page - 1}" ${owner(options)}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" class="secondary-button" data-action="calendar-page" data-page="${model.page + 1}" ${owner(options)}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  return `<details id="learning-calendar-dates" class="learning-journal-tools"${options.datesExpanded ? ' open' : ''}><summary id="learning-calendar-dates-toggle">选择日期：${h(model.selected.id)} · 近${model.horizon}天</summary><div class="learning-calendar-days">${dates}</div></details><section id="learning-calendar-details" class="learning-calendar-details">${renderLearningFilterActions(model, { prefix: 'calendar', attributes: owner(options) })}<h2 id="learning-calendar-date-title" tabindex="-1">${h(model.selected.id)}的学习足迹</h2><p id="learning-calendar-count" role="status" aria-live="polite" tabindex="-1">当天保留 ${model.selected.entries.length} 条记录 · 第 ${model.page} / ${model.pageCount} 页</p>${model.items.length ? `<ol class="learning-history-list" role="list">${renderLearningRecordEntries(model.items, options)}</ol>${pagination}` : '<div class="course-footprints-empty"><h3>这一天没有可显示的保留记录</h3><p>可以换一天或修改筛选。较早明细可能已裁剪，空白日期不代表从未练习。</p></div>'}</section>`;
}
export function renderLearningCalendarPage(model, options = {}) {
  return `<section id="learning-calendar-view" class="learning-calendar-view"><div class="page-intro"><button type="button" class="ghost-button" data-action="calendar-back" ${owner(options)}>${options.returnPage === 'summary' ? '返回阶段学习回顾' : options.returnPage === 'review' ? '返回回忆营地' : '返回地图'} ${symbol(options, 'book')}</button><h1 id="learning-calendar-title" tabindex="-1">学习日历</h1><p class="intro-copy">按保留记录，找回每一天练过的课程、词卡和情境。</p></div><dl class="learning-calendar-summary"><div><dt>所看日期内的记录</dt><dd>${model.summary.records}</dd></div><div><dt>有保留记录的日期</dt><dd>${model.summary.activeDays}</dd></div><div><dt>查看最近</dt><dd>${model.horizon} <span>天</span></dd></div></dl><p class="course-footprints-note">按上海日期分组。日历沿用手帐保留事实：课程、对话与基础包按保留尝试最后活动／完成时间记录；旧关卡与热身只有最近一次，词卡保留现有自查明细及已知最后记录。这里不推算时长或完整历史。</p>${renderLearningCalendarControls(model, options)}<div id="learning-calendar-results">${renderLearningCalendarResults(model, options)}</div></section>`;
}
