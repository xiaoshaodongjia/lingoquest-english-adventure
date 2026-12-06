import { escapeHtml as h } from './html.js';
import { COURSE_THEME_LABELS } from './course-ui.js';
import { renderCourseListControl } from './course-list-ui.js';
import { getUnitMetadata } from './unit-content.js';

const symbol = (icon, name) => (typeof icon === 'function' ? icon(name) : '');
export function renderCoursePriorityControl(unitId, { priority = false, state, profileId = '', icon } = {}) {
  if (!getUnitMetadata(unitId)) return '';
  priority = priority === true;
  const pending = state?.stage === 'pending';
  const failed = state?.kind === 'priority' && state.stage === 'failed';
  const blocked = Boolean(state && state.kind !== 'priority');
  const label =
    pending && state.kind === 'priority'
      ? '正在保存优先选择…'
      : failed
        ? state.priority
          ? '重试设为优先'
          : '重试取消优先'
        : priority
          ? '取消优先'
          : '优先学习';
  return `<span class="study-priority-control" data-course-list-control="${h(unitId)}"><button type="button" id="study-list-priority-${h(unitId)}" class="secondary-button" data-action="${failed ? 'course-list-save-retry' : 'course-list-priority'}" data-unit="${h(unitId)}" data-profile="${h(profileId)}" data-priority="${priority}" aria-pressed="${priority}"${pending || blocked ? ' disabled' : ''}>${symbol(icon, 'star')} ${label}</button>${failed ? `<span class="course-list-save-note" role="status">优先选择尚未保存。</span><button type="button" id="study-list-priority-${h(unitId)}-cancel" class="ghost-button" data-action="course-list-cancel-save" data-unit="${h(unitId)}" data-profile="${h(profileId)}">取消这次保存</button>` : ''}</span>`;
}
export function renderStudyListSummary(summary) {
  return `<dl id="study-list-summary" class="study-list-summary"><div><dt>清单里的课程</dt><dd>${summary.selected}</dd></div><div><dt>优先学习</dt><dd>${summary.priority}</dd></div><div><dt>可以继续</dt><dd>${summary.resumable}</dd></div><div><dt>完整练过</dt><dd>${summary.completed}</dd></div></dl>`;
}
export function renderStudyListResults(model, { profileId = '', states = {}, icon } = {}) {
  const owner = `data-study-list-profile="${h(profileId)}"`;
  const items = model.items
    .map((unit) => {
      const state = states[unit.id];
      return `<article class="study-list-card" data-study-course="${h(unit.id)}"><div class="study-list-card-heading"><span>${unit.type === 'application' ? '综合应用' : '教学'} · ${h(COURSE_THEME_LABELS[unit.theme] ?? '')}</span>${unit.priority ? '<span class="study-priority-badge">优先学习</span>' : ''}</div><h2>${h(unit.title)}</h2><p>${h(unit.progressText)}</p><div class="study-list-learning-actions"><button type="button" id="study-list-start-${h(unit.id)}" class="primary-button" data-action="unit-open" data-unit="${h(unit.id)}" ${owner}>${h(unit.actionLabel)} ${symbol(icon, 'arrow')}</button><button type="button" id="study-list-preview-${h(unit.id)}" class="ghost-button" data-action="unit-preview-open" data-unit="${h(unit.id)}" ${owner}>预览词句</button>${unit.hasRecords ? `<button type="button" id="study-list-review-${h(unit.id)}" class="ghost-button" data-action="course-review-open" data-unit="${h(unit.id)}" ${owner}>学习回顾</button><button type="button" id="study-list-words-${h(unit.id)}" class="ghost-button" data-action="browse-course-words" data-unit="${h(unit.id)}" ${owner}>查找这课已教词</button>` : ''}</div><div class="study-list-preference-actions">${renderCoursePriorityControl(unit.id, { priority: unit.priority, state, profileId, icon })}${renderCourseListControl(unit.id, { selected: true, state: state?.kind === 'priority' ? undefined : state, locked: state?.kind === 'priority', profileId, id: 'study-list-remove-' + unit.id, icon })}</div></article>`;
    })
    .join('');
  const empty = `<div class="course-footprints-empty"><h2>${model.summary.selected ? '这个范围里暂时没有课程' : '先留下想学的课程'}</h2><p>${model.summary.selected ? '可以清除筛选，继续整理自己的清单。' : '在课程目录或预览里加入清单，再回来选择先学哪一课。'}</p><button type="button" class="secondary-button" data-action="${model.summary.selected ? 'study-list-clear' : 'browse-courses'}" ${owner}>${model.summary.selected ? '查看整个清单' : '去课程目录选课'}</button></div>`;
  const pagination =
    model.pageCount > 1
      ? `<nav class="course-pagination" aria-label="学习清单翻页"><button type="button" class="secondary-button" data-action="study-list-page" data-page="${model.page - 1}" ${owner}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" class="secondary-button" data-action="study-list-page" data-page="${model.page + 1}" ${owner}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  return `<p id="study-list-count" class="course-result-count" role="status" aria-live="polite" tabindex="-1">找到 ${model.matches.length} / ${model.summary.selected} 课 · 第 ${model.page} / ${model.pageCount} 页</p>${items ? `<div class="study-list-grid">${items}</div>` : empty}${pagination}`;
}
export function renderStudyListPage(model, options = {}) {
  const owner = `data-study-list-profile="${h(options.profileId ?? '')}"`;
  const select = (id, title, items, chosen) =>
    `<div class="course-select"><label for="${id}">${title}</label><select id="${id}" class="text-input" aria-controls="study-list-results">${items.map(([value, title]) => `<option value="${h(value)}"${chosen === value ? ' selected' : ''}>${h(title)}</option>`).join('')}</select></div>`;
  const returnLabel =
    options.returnPage === 'units'
      ? '返回课程目录'
      : options.returnPage === 'review'
        ? '返回营地'
        : '返回地图';
  return `<section id="study-list-view" class="study-list-view"><div class="page-intro"><button type="button" class="ghost-button" data-action="study-list-back" ${owner}>${returnLabel} ${symbol(options.icon, 'compass')}</button><h1 id="study-list-title" tabindex="-1">整理学习清单</h1><p class="intro-copy">留下想学的课程，再选出想先开始的几课。</p></div>${renderStudyListSummary(model.summary)}<p class="course-footprints-note">优先课程会先出现在首页清单。完整练过的课程也可以继续或再次学习；优先选择只记录选课偏好。</p><div class="study-list-tools"><div class="notebook-search"><label for="study-list-search">查找清单里的课程或词句</label><div>${symbol(options.icon, 'search')}<input id="study-list-search" class="text-input" type="search" maxlength="100" autocomplete="off" value="${h(model.query)}" placeholder="查找课程、中英文词句…" aria-controls="study-list-results" /></div></div><div class="study-list-filters">${select('study-list-theme', '生活主题', [['all', '全部主题'], ...Object.entries(COURSE_THEME_LABELS)], model.theme)}${select(
    'study-list-status',
    '课程进展',
    [
      ['all', '全部进展'],
      ['resumable', '可以继续'],
      ['completed', '完整练过'],
      ['unstarted', '未开始'],
    ],
    model.status,
  )}${select(
    'study-list-sort',
    '显示顺序',
    [
      ['priority', '优先课程在前'],
      ['author', '课程顺序'],
      ['recent', '最近选择或调整'],
    ],
    model.sort,
  )}</div><label class="study-list-priority-filter"><input id="study-list-priority-only" type="checkbox"${model.priorityOnly ? ' checked' : ''} /> 只看优先课程</label><button type="button" class="learning-text-action" data-action="study-list-clear" ${owner}>清除筛选</button></div><div id="study-list-results">${renderStudyListResults(model, options)}</div></section>`;
}
