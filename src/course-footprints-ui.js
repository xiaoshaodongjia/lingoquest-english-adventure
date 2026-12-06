import { escapeHtml as h } from './html.js';
import { COURSE_THEME_LABELS } from './course-ui.js';

const formatter = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai' });
const date = (time) => (Number.isFinite(time) ? formatter.format(new Date(time)) : '');
const symbol = (options, name) => (typeof options.icon === 'function' ? options.icon(name) : '');
const owner = (options) => `data-footprints-profile="${h(options.profileId || '')}"`;
const label = (unit) => (unit.resumable ? '继续学习' : unit.completed ? '再完整练一次' : '开始学习');
function startButton(unit, id, options) {
  return `<button type="button" id="${h(id)}" class="secondary-button" data-action="unit-open" data-unit="${h(unit.id)}" ${owner(options)} aria-label="${h(label(unit) + '：' + unit.title)}">${label(unit)} ${symbol(options, 'arrow')}</button>`;
}
export function renderCourseFootprintsSummary(summary) {
  return `<dl id="course-footprints-summary" class="course-footprints-summary">
    <div><dt>完整练过的课程</dt><dd>${summary.completedCourses} <span>/ ${summary.totalCourses}</span></dd></div>
    <div><dt>可继续的课程</dt><dd>${summary.resumableCourses}</dd></div>
    <div><dt>尚未开始的课程</dt><dd>${summary.unstartedCourses}</dd></div>
    <div><dt>完整练过的学习组</dt><dd>${summary.completedGroups} <span>/ ${summary.totalGroups}</span></dd></div>
  </dl>`;
}
function courseRow(unit, index, options) {
  const state = unit.resumable ? '可继续' : unit.completed ? '已完整练过' : '未开始';
  return `<li data-footprint-course="${h(unit.id)}" data-completed="${unit.completed}" data-resumable="${unit.resumable}">
    <div class="footprint-course-heading"><span>${index + 1} · ${unit.type === 'application' ? '综合应用' : '教学'}</span><span class="footprint-course-state">${state}</span></div>
    <h3>${h(unit.title)}</h3>
    ${unit.resumable ? `<p>上次停在第 ${unit.resumePage} / ${unit.totalPages} 页，可以接着练。</p>` : ''}
    ${unit.lastCompletedAt !== null ? `<p>上次完整练过：${h(date(unit.lastCompletedAt))}</p>` : ''}
    <div class="footprint-course-actions">${startButton(unit, 'course-footprints-start-' + unit.id, options)}${unit.hasRecords ? `<button type="button" id="course-footprints-review-${h(unit.id)}" class="ghost-button" data-action="course-review-open" data-unit="${h(unit.id)}" ${owner(options)} aria-label="${h('查看学习回顾：' + unit.title)}">学习回顾 ${symbol(options, 'book')}</button>` : ''}<button type="button" id="course-footprints-preview-${h(unit.id)}" class="ghost-button" data-action="unit-preview-open" data-unit="${h(unit.id)}" ${owner(options)} aria-label="${h('预览词句：' + unit.title)}">预览词句 ${symbol(options, 'book')}</button>${unit.hasRecords ? `<button type="button" id="course-footprints-words-${h(unit.id)}" class="ghost-button" data-action="browse-course-words" data-unit="${h(unit.id)}" ${owner(options)}>查找这课已教词</button>` : ''}</div>
  </li>`;
}
function groupCard(group, options) {
  const state = group.completed ? '整组已完整练过' : group.hasRecords ? '已有学习记录' : '整组未开始';
  const expanded = options.expandedGroups?.has?.(group.id) === true;
  return `<article class="course-footprint-card" data-footprint-group="${h(group.id)}">
    <div class="footprint-group-heading"><span>学习组 ${group.order + 1}</span><span>${state}</span></div>
    <h2>${h(group.title)}</h2>
    <p>本组已完整练过 ${group.completedCount} / ${group.courses.length} 课${group.resumableCount ? ` · ${group.resumableCount} 课可以继续` : ''}</p>
    ${group.lastAt !== null ? `<p class="footprint-group-date">最近记录：${h(date(group.lastAt))}</p>` : ''}
    ${group.next ? `<div class="footprint-next"><p>${group.next.resumable ? '接着上次的课程' : group.next.completed ? '可以再完整练一次' : '下一节可开始'}：<strong>${h(group.next.title)}</strong></p>${startButton(group.next, 'course-footprints-next-' + group.id, options)}</div>` : ''}
    <details data-footprint-details="${h(group.id)}" ${owner(options)}${expanded ? ' open' : ''}>
      <summary id="course-footprints-disclosure-${h(group.id)}">查看本组 ${group.courses.length} 课 ${symbol(options, 'book')}</summary>
      <ol class="footprint-course-list">${group.courses.map((unit, index) => courseRow(unit, index, options)).join('')}</ol>
    </details>
    <button type="button" class="learning-text-action" data-action="footprints-group" data-group="${h(group.id)}" ${owner(options)}>在目录查看这组 ${symbol(options, 'arrow')}</button>
  </article>`;
}
export function renderCourseFootprintsResults(model, options = {}) {
  const pagination =
    model.matches.length && model.pageCount > 1
      ? `<nav class="course-pagination" aria-label="课程足迹翻页"><button type="button" class="secondary-button" data-action="footprints-page" data-page="${model.page - 1}" ${owner(options)}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" class="secondary-button" data-action="footprints-page" data-page="${model.page + 1}" ${owner(options)}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  return `<p id="course-footprints-count" class="course-result-count" role="status" aria-live="polite" tabindex="-1">找到 ${model.matches.length} / ${model.summary.totalGroups} 个学习组 · 第 ${model.page} / ${model.pageCount} 页</p>
    ${model.groups.length ? `<div class="course-footprints-grid">${model.groups.map((group) => groupCard(group, options)).join('')}</div>` : `<div class="course-footprints-empty"><h2>这个范围里暂时没有学习组</h2><p>可以清除筛选，继续按课程顺序浏览。</p><button type="button" class="secondary-button" data-action="footprints-clear" ${owner(options)}>查看全部学习组 ${symbol(options, 'arrow')}</button></div>`}
    ${pagination}`;
}
const select = (id, title, entries, chosen) =>
  `<div class="course-select"><label for="${id}">${title}</label><select id="${id}" class="text-input" aria-controls="course-footprints-results">${entries.map(([value, title]) => `<option value="${h(value)}"${value === chosen ? ' selected' : ''}>${h(title)}</option>`).join('')}</select></div>`;
export function renderCourseFootprintsPage(model, options = {}) {
  const returnLabel =
    { map: '返回地图', review: '返回营地', units: '返回课程目录' }[options.returnPage] || '返回地图';
  return `<section id="course-footprints-view" class="course-footprints-view">
    <div class="page-intro"><button type="button" class="ghost-button" data-action="footprints-back" ${owner(options)}>${returnLabel} ${symbol(options, 'compass')}</button><h1 id="course-footprints-title" tabindex="-1">课程足迹</h1><p class="intro-copy">按学习组找回练过的课程，接着上次的进度，或开始下一节。</p></div>
    ${renderCourseFootprintsSummary(model.summary)}
    <p class="course-footprints-note">可继续也包含完整完成后再次学习的课程。数量按当前档案已保存的课程记录统计。</p>
    <div class="course-footprints-tools"><div class="notebook-search"><label for="course-footprints-search">按学习组、课程或词句查找</label><div>${symbol(options, 'search')}<input id="course-footprints-search" class="text-input" type="search" maxlength="100" autocomplete="off" value="${h(model.query)}" placeholder="搜索学习组、课程或中英文词句…" aria-controls="course-footprints-results" aria-describedby="course-footprints-count" /></div></div>
    <div class="course-footprints-filters">
      ${select('course-footprints-theme', '生活主题', [['all', '全部主题'], ...Object.entries(COURSE_THEME_LABELS)], model.theme)}
      ${select(
        'course-footprints-filter',
        '学习组进展',
        [
          ['all', '全部学习组'],
          ['started', '有学习记录'],
          ['resumable', '有可继续课程'],
          ['completed', '整组已完成'],
          ['unstarted', '整组未开始'],
        ],
        model.filter,
      )}
      ${select(
        'course-footprints-sort',
        '显示顺序',
        [
          ['author', '课程顺序'],
          ['recent', '最近学习优先'],
        ],
        model.sort,
      )}
    </div><button type="button" class="learning-text-action" data-action="footprints-clear" ${owner(options)}>清除筛选</button></div>
    <p class="course-footprints-note">匹配的学习组保留完整四课，可以展开查看每一课。</p>
    <div id="course-footprints-results">${renderCourseFootprintsResults(model, options)}</div>
  </section>`;
}
