import { escapeHtml as h } from './html.js';

// Scope choices show Chinese course labels rather than the English word faces of a recall cue.
export function unitReviewScopeLabel(value) {
  return String(value ?? '').replace(/[A-Za-z][A-Za-z'’.-]*/gu, '…');
}

const number = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
function option(value, label, selected) {
  return '<option value="' + h(value) + '"' + (selected ? ' selected' : '') + '>' + h(label) + '</option>';
}

export function renderUnitReviewScope(model, { nextDueLabel = '' } = {}) {
  const summary = model.summary;
  const count = Math.min(5, number(summary.dueCount));
  const notice = !summary.enrolledCount
    ? '这个范围还没有已安排的词。可以换一个范围，或先到课程里看词卡。'
    : !count
      ? '这个范围目前没有到期词。' + (nextDueLabel ? '下一次安排：' + nextDueLabel + '。' : '')
      : '这轮按原到期顺序回想最多5个词，先自己尝试，再对照词卡。';
  const allCourses = model.scope.theme === 'all' ? '全部课程' : '这个主题的全部课程';
  return [
    '<h2 id="unit-review-title" tabindex="-1">选择这轮回想范围</h2>',
    '<div class="unit-review-scope" aria-label="按主题或课程选择回想范围">',
    '<div><label for="unit-review-scope-theme">生活主题</label><select id="unit-review-scope-theme" aria-controls="unit-review-scope-count">',
    option('all', '全部生活主题', model.scope.theme === 'all'),
    ...model.themeOptions.map((item) =>
      option(item.id, item.title + ' · 到期 ' + number(item.dueCount) + ' 词', model.scope.theme === item.id),
    ),
    '</select></div>',
    '<div><label for="unit-review-scope-unit">课程范围</label><select id="unit-review-scope-unit" aria-controls="unit-review-scope-count">',
    option('all', allCourses, model.scope.unitId === 'all'),
    ...model.courseOptions.map((item) =>
      option(
        item.id,
        unitReviewScopeLabel(item.title) + ' · 到期 ' + number(item.dueCount) + ' 词',
        model.scope.unitId === item.id,
      ),
    ),
    '</select></div></div>',
    '<p class="unit-review-scope-label">范围：' + h(unitReviewScopeLabel(model.label)) + '</p>',
    '<p id="unit-review-scope-count" role="status" aria-live="polite">已安排 ' +
      number(summary.enrolledCount) +
      ' 个去重词，当前到期 ' +
      number(summary.dueCount) +
      ' 个。</p>',
    '<p class="unit-review-note">按课程中出现的已安排词筛选；同一词可以属于多个主题或课程，各范围数量分别计算。回想时使用实际学过的来源词卡。</p>',
    '<p class="unit-review-scope-notice">' + h(notice) + '</p>',
    '<div class="unit-review-actions"><button type="button" class="primary-button" data-action="unit-review-scope-start"' +
      (count ? '' : ' disabled') +
      '>回想这个范围的 ' +
      count +
      ' 个词</button>',
    model.scope.theme !== 'all' || model.scope.unitId !== 'all'
      ? '<button type="button" class="secondary-button" data-action="unit-review-scope-clear">查看全部范围</button>'
      : '',
    '</div>',
  ].join('');
}
