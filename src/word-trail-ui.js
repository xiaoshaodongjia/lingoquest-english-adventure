import { escapeHtml as h } from './html.js';

const formatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const date = (value) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
    ? formatter.format(new Date(value))
    : '当前没有记录';
const owner = (model, options) =>
  `data-word-profile="${h(options.profileId ?? '')}" data-word-card-token="${h(options.token ?? '')}" data-word="${h(model.wordId)}"`;
export function wordTrailSummary(model) {
  return model ? '这词的学习轨迹 · 现有 ' + model.totalCount + ' 条自查记录' : '这词的学习轨迹';
}
export function renderWordTrailBody(model, options = {}) {
  if (!model) return '<p class="word-trail-note">保留记录暂时没有打开，可以关闭词卡后重新查看。</p>';
  const records = model.items
    .map(
      (record) =>
        `<li data-word-trail-record="${h(record.id)}"><time>${h(date(record.at))}</time><strong>${record.outcome === 'recalled' ? '先尝试后独立自查' : '借助词卡自查'}</strong>${record.sourceUnitId !== model.sourceUnitId ? `<span class="word-trail-record-source">当时来源：${h(record.sourceTitle)}</span>` : ''}${record.retained ? '' : '<span class="word-trail-summary-label">仅保留最近摘要</span>'}</li>`,
    )
    .join('');
  const pages =
    model.pageCount > 1
      ? `<nav class="course-pagination word-trail-pages" aria-label="这词的自查记录翻页"><button type="button" class="secondary-button" data-action="word-card-trail-page" data-page="${model.page - 1}" ${owner(model, options)}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" class="secondary-button" data-action="word-card-trail-page" data-page="${model.page + 1}" ${owner(model, options)}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`
      : '';
  return `<dl class="word-trail-facts"><div><dt>初次接触记录</dt><dd>${h(date(model.introducedAt))}</dd></div><div><dt>实际来源课程</dt><dd>${h(model.sourceTitle)}</dd></div><div><dt>当前保存的下次安排</dt><dd>${h(date(model.dueAt))} · ${model.due ? '当前到期' : '已有安排'}</dd></div></dl><p id="word-trail-count" class="word-trail-count" role="status" aria-live="polite" tabindex="-1">现有 ${model.totalCount} 条自查记录 · ${model.retainedCount} 条明细${model.summaryCount ? '、' + model.summaryCount + ' 条最近摘要' : ''}</p>${records ? `<ol class="word-trail-records">${records}</ol>` : '<p class="word-trail-note">当前档案没有保留这词的已发生自查记录。初次接触和已保存的下次安排仍可查看。</p>'}${pages}<p class="word-trail-note">这里只展示当前档案保留的记录。较早明细可能未保留；仅有最近摘要时会单独标出。记录条数不代表完整历史或掌握程度。</p>`;
}
export function renderWordTrail(model, options = {}) {
  return `<details id="word-trail-details" class="word-trail-details"${options.expanded ? ' open' : ''}><summary id="word-trail-summary">${h(wordTrailSummary(model))}</summary><div id="word-trail-body">${renderWordTrailBody(model, options)}</div></details>`;
}
