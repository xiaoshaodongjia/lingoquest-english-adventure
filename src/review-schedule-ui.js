import { escapeHtml as h } from './html.js';
import { unitReviewScopeLabel } from './unit-review-scope-ui.js';

const icon = (options, name) => (typeof options.icon === 'function' ? options.icon(name) : '');
const owner = (options) => `data-schedule-profile="${h(options.profileId ?? '')}"`;
export function renderReviewScheduleSummary(summary) {
  return `<dl id="review-schedule-summary" class="study-list-summary"><div><dt>已保存的词安排</dt><dd>${summary.scheduled}</dd></div><div><dt>现在到期</dt><dd>${summary.due}</dd></div><div><dt>显示日期内稍后安排</dt><dd>${summary.upcoming}</dd></div><div><dt>更后日期</dt><dd>${summary.later}</dd></div></dl>`;
}
export function renderReviewScheduleResults(model, options = {}) {
  const choices = [model.due, ...model.days, ...(model.later.entries.length ? [model.later] : [])];
  const days = choices
    .map(
      (day) =>
        `<button type="button" id="review-schedule-day-${h(day.id)}" class="review-schedule-day" data-action="schedule-day" data-day="${h(day.id)}" ${owner(options)} aria-pressed="${day.id === model.selected.id}" aria-controls="review-schedule-details"><span>${h(day.title)}</span><strong>${day.entries.length}</strong><span>词</span></button>`,
    )
    .join('');
  const notice =
    model.selected.id === 'due'
      ? model.selected.entries.length
        ? '按原到期顺序，每轮最多回想5个词。'
        : '这个范围现在没有到期词，可以查看后面的安排。'
      : '这里只查看已保存的下次安排。日期或时间到达后，词会出现在“现在到期待回想”里。';
  const rows = model.groups
    .map(
      (group) =>
        `<article class="review-schedule-source" data-schedule-source="${h(group.unitId)}"><h3>${h(unitReviewScopeLabel(group.title))}</h3><p>本次所选安排中有 ${group.wordIds.length} 个词，来自这课的已教材料。</p><div class="review-schedule-source-actions"><button type="button" id="schedule-preview-${h(group.unitId)}" class="secondary-button" data-action="unit-preview-open" data-unit="${h(group.unitId)}" ${owner(options)}>预览来源词句 ${icon(options, 'book')}</button><button type="button" id="schedule-words-${h(group.unitId)}" class="ghost-button" data-action="browse-course-words" data-unit="${h(group.unitId)}" ${owner(options)}>查找来源课已教词</button></div></article>`,
    )
    .join('');
  return `<div class="review-schedule-days" aria-label="选择已保存安排的日期">${days}</div><section id="review-schedule-details" class="review-schedule-details"><h2>${h(model.selected.title)}</h2><p id="review-schedule-count" role="status" aria-live="polite" tabindex="-1">所选安排 ${model.selected.entries.length} 个词 · ${model.groups.length} 个实际来源课程</p><p>${h(notice)}</p><button type="button" id="review-schedule-start" class="primary-button" data-action="schedule-review" data-day="${h(model.selected.id)}" data-scope-theme="${h(model.scope.theme)}" data-scope-unit="${h(model.scope.unitId)}" ${owner(options)}${model.selected.canStart ? '' : ' disabled'}>${model.selected.canStart ? `回想现在到期的 ${Math.min(5, model.selected.entries.length)} 个词` : '到期后再回想'} ${icon(options, 'arrow')}</button><div class="review-schedule-sources">${rows || '<div class="course-footprints-empty"><h3>这一天暂时没有可显示的安排</h3><p>可以换一天或更换范围，安排会随实际学习和自查保存而更新。</p></div>'}</div></section>`;
}
export function renderReviewSchedulePage(model, options = {}) {
  const select = (id, label, items, chosen) =>
    `<div class="course-select"><label for="${id}">${label}</label><select id="${id}" class="text-input" aria-controls="review-schedule-results">${items.map(([id, title]) => `<option value="${h(id)}"${id === chosen ? ' selected' : ''}>${h(title)}</option>`).join('')}</select></div>`;
  return `<section id="review-schedule-view" class="review-schedule-view"><div class="page-intro"><button type="button" class="ghost-button" data-action="schedule-back" ${owner(options)}>${options.returnPage === 'review' ? '返回营地' : '返回地图'} ${icon(options, 'compass')}</button><h1 id="review-schedule-title" tabindex="-1">复习日程</h1><p class="intro-copy">根据保存的下次日期，看看现在能回想什么，后面有哪些安排。</p></div>${renderReviewScheduleSummary(model.summary)}<p class="course-footprints-note">当前上海日期：${h(model.today)}。日期只描述当前已保存的下次安排，完成后日程会更新；每个词在当前范围里只计一次。</p><details id="review-schedule-scope-controls" class="review-schedule-tools"${options.scopeExpanded ? ' open' : ''}><summary id="review-schedule-scope-toggle">范围：${h(unitReviewScopeLabel(model.label))} · 查看 ${model.horizon} 天</summary><div class="review-schedule-filters">${select('review-schedule-theme', '生活主题', [['all', '全部主题'], ...model.themeOptions.map((item) => [item.id, item.title])], model.scope.theme)}${select('review-schedule-unit', '课程范围', [['all', '当前主题的全部课程'], ...model.courseOptions.map((item) => [item.id, unitReviewScopeLabel(item.title)])], model.scope.unitId)}${select(
    'review-schedule-horizon',
    '显示日期范围',
    [
      [7, '接下来7天'],
      [14, '接下来14天'],
    ],
    model.horizon,
  )}</div><p>共同词可能属于多个范围；开始时仍使用实际学过的来源词卡。</p></details><div id="review-schedule-results">${renderReviewScheduleResults(model, options)}</div></section>`;
}
