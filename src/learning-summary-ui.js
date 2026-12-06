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

const owner = (options) =>
  `data-summary-profile="${h(options.profileId ?? '')}" data-summary-token="${h(options.token ?? '')}"`;
const symbol = (options, name) => (typeof options.icon === 'function' ? options.icon(name) : '');

export function renderLearningSummaryOverview(model, options = {}) {
  return `<div class="learning-summary-periods" role="group" aria-label="阶段回顾日期范围">${[7, 14, 30]
    .map(
      (days) =>
        `<button type="button" class="secondary-button" data-action="summary-horizon" data-horizon="${days}" ${owner(options)} aria-pressed="${days === model.horizon}" aria-controls="learning-summary-results">近${days}天</button>`,
    )
    .join(
      '',
    )}</div><p class="learning-summary-range">${h(model.fromDate)} 至 ${h(model.toDate)} · 上海日期</p><dl class="learning-summary-counts"><div><dt>保留记录</dt><dd>${model.counts.records}<span> 条</span></dd></div><div><dt>有记录的日期</dt><dd>${model.counts.activeDays}<span> 天</span></dd></div><div><dt>练习类型</dt><dd>${model.counts.practiceKinds}<span> 种</span></dd></div></dl>`;
}

export function renderLearningSummaryControls(model, options = {}) {
  const filters = model.filters;
  const select = (id, title, entries, chosen) =>
    `<div class="course-select"><label for="${id}">${title}</label><select id="${id}" class="text-input" ${owner(options)} aria-controls="learning-summary-results">${entries.map(([value, label]) => `<option value="${h(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${h(label)}</option>`).join('')}</select></div>`;
  return `<details id="learning-summary-controls" class="learning-journal-tools"${options.controlsExpanded ? ' open' : ''}><summary id="learning-summary-controls-toggle">${renderLearningRecordFilterSummary(model)}</summary><div class="learning-journal-filters"><div class="notebook-search"><label for="summary-search">查找保留的词句或记录</label><div>${symbol(options, 'search')}<input id="summary-search" class="text-input" type="search" maxlength="100" autocomplete="off" value="${h(filters.query)}" ${owner(options)} aria-controls="learning-summary-results" /></div></div>${select('summary-kind', '练习类型', Object.entries(LEARNING_JOURNAL_KINDS), filters.kind)}${renderLearningRecordStateControl(model, { prefix: 'summary', attributes: owner(options), resultsId: 'learning-summary-results' })}${renderLearningRecordSortControl(model, { prefix: 'summary', attributes: owner(options), resultsId: 'learning-summary-results' })}${renderLearningWordPracticeModeControl(model, { prefix: 'summary', attributes: owner(options), resultsId: 'learning-summary-results' })}${renderLearningWordPracticeStateControl(model, { prefix: 'summary', attributes: owner(options), resultsId: 'learning-summary-results' })}${select(
    'summary-outcome',
    '词卡自查结果',
    [
      ['all', '全部自查结果'],
      ['recalled', '先尝试后独立自查'],
      ['supported', '借助词卡后自查'],
    ],
    filters.outcome,
  )}${select('summary-theme', '课程生活主题', [['all', '全部主题'], ...model.themeOptions.map((item) => [item.id, item.title])], filters.scope.theme)}${select('summary-unit', '课程范围', [['all', '当前主题全部课程'], ...model.courseOptions.map((item) => [item.id, unitReviewScopeLabel(item.title)])], filters.scope.unitId)}</div>${renderLearningWordPracticeModeNotice(model, 'summary')}<p class="learning-journal-filter-note">课程范围用于完整课程与词卡回想。共同词仍保留当时记录的来源；选择自查结果时只显示词卡记录。</p><button type="button" class="learning-text-action" data-action="summary-clear" ${owner(options)}>清除筛选</button></details>`;
}

export function renderLearningSummaryDistribution(model, options = {}) {
  const kinds = model.kinds
    .filter((kind) => kind.records)
    .map(
      (kind) =>
        `<li><button type="button" class="learning-summary-kind" data-action="summary-kind" data-kind="${h(kind.id)}" ${owner(options)}><span>${h(kind.title)}</span><strong>${kind.records} 条</strong><span class="learning-summary-bar" aria-hidden="true"><span style="width:${Math.round((kind.records / model.counts.records) * 100)}%"></span></span></button></li>`,
    )
    .join('');
  const dates = model.days
    .filter((day) => day.records)
    .map(
      (day) =>
        `<li><button type="button" class="learning-summary-day" data-action="summary-day" data-day="${h(day.id)}" ${owner(options)}><span><time datetime="${h(day.id)}">${h(day.id)}</time><span>${h(day.title)}</span></span><strong>${day.records} 条</strong><span class="learning-summary-date-link">按日查看 ${symbol(options, 'arrow')}</span></button></li>`,
    )
    .join('');
  return `<details id="learning-summary-distribution" class="learning-journal-tools"${options.distributionExpanded ? ' open' : ''}><summary id="learning-summary-distribution-toggle">类型与日期分布 · ${model.counts.activeDays}天有记录</summary><p class="learning-summary-scope">当前范围：${h(model.scopeLabel)}。分布与下方记录使用相同筛选。</p>${model.counts.wordChecks ? `<p class="learning-summary-self-checks">词卡自查：先尝试后独立自查 ${model.counts.recalled} 条，借助词卡自查 ${model.counts.supported} 条。</p>` : ''}${kinds ? `<div class="learning-summary-distribution-grid"><section><h2>按练习类型</h2><ul class="learning-summary-kinds">${kinds}</ul></section><section><h2>按日期找回</h2><ul class="learning-summary-dates">${dates}</ul></section></div>` : '<p class="learning-summary-empty-note">当前范围没有可显示的保留记录，可以换日期范围或清除筛选。</p>'}</details>`;
}

export function renderLearningSummaryResults(model, options = {}) {
  const pages =
    model.pageCount > 1
      ? `<nav class="course-pagination" aria-label="阶段学习记录翻页"><button type="button" id="learning-summary-previous" class="secondary-button" data-action="summary-page" data-page="${model.page - 1}" ${owner(options)}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" id="learning-summary-next" class="secondary-button" data-action="summary-page" data-page="${model.page + 1}" ${owner(options)}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  return `<section class="learning-summary-records">${renderLearningFilterActions(model, { prefix: 'summary', attributes: owner(options) })}<h2 id="learning-summary-records-title" tabindex="-1">保留的练习记录</h2><p id="learning-summary-count" role="status" aria-live="polite" tabindex="-1">近${model.horizon}天 · 保留 ${model.counts.records} 条记录 · 第 ${model.page} / ${model.pageCount} 页</p>${model.items.length ? `<ol class="learning-history-list" role="list">${renderLearningRecordEntries(model.items, { ...options, summaryToken: options.token })}</ol>${pages}` : '<div class="course-footprints-empty"><h3>当前范围没有找到记录</h3><p>可以换日期范围、清除筛选，或从地图开始一次练习。较早的明细可能未保留。</p></div>'}</section>`;
}

export function renderLearningSummaryExport(model, options = {}) {
  return `<div class="learning-summary-export"><button type="button" id="learning-summary-export" class="secondary-button" data-action="summary-export" ${owner(options)}>导出这段回顾 ${symbol(options, 'book')}</button><p>本地 JSON 文件，包含当前筛选的全部 ${model.counts.records} 条保留记录。迁移档案请使用“导出备份”。</p></div>`;
}

export function renderLearningSummaryPage(model, options = {}) {
  return `<section id="learning-summary-view" class="learning-summary-view"><div class="page-intro"><button type="button" class="ghost-button" data-action="summary-back" ${owner(options)}>${options.returnPage === 'review' ? '返回回忆营地' : '返回地图'} ${symbol(options, 'book')}</button><h1 id="learning-summary-title" tabindex="-1">阶段学习回顾</h1><p class="intro-copy">找回这段时间的练习，接着学下一项。</p></div><div id="learning-summary-overview">${renderLearningSummaryOverview(model, options)}</div>${renderLearningSummaryControls(model, options)}<div id="learning-summary-distribution-container">${renderLearningSummaryDistribution(model, options)}</div><div id="learning-summary-results">${renderLearningSummaryResults(model, options)}</div><details id="learning-summary-coverage" class="learning-coverage"${options.coverageExpanded ? ' open' : ''}><summary id="learning-summary-coverage-toggle">这些记录怎样统计</summary><p>${h(model.coverageNote)}</p></details><div id="learning-summary-export-container">${renderLearningSummaryExport(model, options)}</div></section>`;
}
