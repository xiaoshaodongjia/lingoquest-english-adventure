import { escapeHtml as h } from './html.js';
import {
  DESK_KINDS,
  getScenarioDeskModel,
  getScenarioDeskPosition,
  normalizeScenarioDeskOptions,
  resolveScenarioDeskRow,
  scenarioDay,
  buildScenarioDeskExport,
} from './scenario-desk-state.js';

const tabs = { continue: '待继续', practice: '待复练', records: '全部记录' };
const attr = (owner) => `data-desk-owner="${h(owner)}"`;
function button(row, operation, owner, id, label, primary = false) {
  return `<button type="button" id="${h(id)}" class="${primary ? 'primary-button' : 'secondary-button'}" data-action="desk-open" data-desk-key="${h(row.key)}" data-desk-operation="${h(operation)}" ${attr(owner)}>${h(label)}</button>`;
}
const canReview = (row) => !['assessment', 'review'].includes(row.kind) || row.completed;
export function renderScenarioDeskEntry(owner) {
  return `<aside class="scenario-entry scenario-desk-entry"><div><span class="eyebrow">复习 · 记录 · 七日回顾</span><h2>把学过的情境，再用一次</h2><p>找回未完练习，按错题与自己的表达自查安排复习，也能回看每一次原记录。</p></div><button type="button" id="scenario-desk-browse" class="secondary-button" data-action="scenario-desk-browse" ${attr(owner)}>进入情境复习工作台</button></aside>`;
}
export function renderScenarioDeskTabs(model, owner) {
  return Object.entries(tabs)
    .map(
      ([id, label]) =>
        `<button type="button" id="desk-tab-${id}" class="secondary-button" data-action="desk-tab" data-desk-value="${id}" aria-pressed="${model.filters.view === id}" ${attr(owner)}>${label} · ${model.counts[id]}</button>`,
    )
    .join('');
}
export function renderScenarioDeskPlan(model, owner) {
  return `<div class="desk-section-heading"><div><span class="eyebrow">先续练，再复练</span><h2>这一组复习，从这里开始</h2></div><div class="desk-size" role="group" aria-label="复习组合数量">${[3, 5].map((size) => `<button type="button" id="desk-size-${size}" class="ghost-button" aria-pressed="${model.filters.size === size}" data-action="desk-size" data-desk-value="${size}" ${attr(owner)}>${size} 项组合</button>`).join('')}</div></div><p>按当前阶段、类型、日期和查找范围选择，先继续已保存尝试，再练最近完成记录中的错题或自查项。完成后会更新建议；每项由你确认开始。</p>${model.plan.length ? `<ol class="desk-plan-list">${model.plan.map((row, index) => `<li><span class="desk-plan-number" aria-hidden="true">${index + 1}</span><div><span class="eyebrow">${h(DESK_KINDS[row.kind])} · 阶段 ${row.stage}</span><h3>${h(row.title)}</h3><p>${h(row.continuation ? getScenarioDeskPosition(row) : row.reasons.join('；'))}</p></div>${button(row, row.continuation ? 'continue' : 'retry', owner, 'desk-plan-' + index, row.continuation ? '继续这次' : row.kind === 'assessment' ? '练原错题' : '再练一次', index === 0)}</li>`).join('')}</ol>` : '<p class="empty-state">当前范围没有待继续或待复练任务。可以查看全部记录，或返回学习路线开始新的情境。</p>'}`;
}
export function renderScenarioDeskResults(model, owner) {
  return `<p id="desk-count" class="notebook-result-count" role="status" tabindex="-1">${tabs[model.filters.view]}：找到 ${model.matching.length} 条 · 第 ${model.page} / ${model.pageCount} 页</p><div class="desk-records">${model.items.length ? model.items.map((row) => `<article class="desk-record" data-desk-record="${h(row.key)}"><div class="desk-record-heading"><div><span class="eyebrow">${h(DESK_KINDS[row.kind])} · 阶段 ${row.stage} · ${h(row.groupTitle)}</span><h3>${h(row.title)}</h3></div><span class="desk-status ${row.completed ? 'is-complete' : ''}">${row.completed ? '已完成' : row.continuation ? '可继续' : '较早未完'}</span></div><p class="desk-record-date">最近活动 ${h(scenarioDay(row.lastAt))} · ${h(getScenarioDeskPosition(row))}</p>${row.score ? `<p>已确认答对 ${row.score.correct} / ${row.score.answered ?? row.score.total} 项；这次共 ${row.score.total} ${row.kind === 'communication' ? '轮' : '题'}。${row.kind === 'listening' && row.score.withText ? '其中 ' + row.score.withText + ' 题已看原文。' : ''}${row.kind === 'communication' && row.score.withHints ? row.score.withHints + ' 轮使用中文参考。' : ''}</p>` : ''}${row.reasons.length ? `<ul class="desk-reasons">${row.reasons.map((reason) => `<li>${h(reason)}</li>`).join('')}</ul>` : ''}${row.kind === 'writing' ? `<details id="desk-drafts-${h(row.kind)}-${h(row.record.id)}" class="desk-writing"><summary>对照第一稿与修订稿</summary><div class="desk-drafts"><div><h4>第一稿</h4><p lang="en">${h(row.record.firstText)}</p></div><div><h4>修订稿</h4><p lang="en">${h(row.record.revisedText || '尚未保存修订稿')}</p></div></div></details>` : ''}<div class="desk-record-actions">${row.continuation ? button(row, 'continue', owner, 'desk-continue-' + row.kind + '-' + row.record.id, '继续这次') : ''}${canReview(row) ? button(row, 'record', owner, 'desk-record-' + row.kind + '-' + row.record.id, '回看原记录') : ''}${row.completed && row.kind !== 'review' ? button(row, 'retry', owner, 'desk-retry-' + row.kind + '-' + row.record.id, row.kind === 'assessment' && row.reasons.length ? '练这次原错题' : '再练一次') : ''}${row.sourceUnitId ? button(row, 'source', owner, 'desk-source-' + row.kind + '-' + row.record.id, '回看原课词句') : ''}</div></article>`).join('') : '<p class="empty-state">没有匹配记录。调整查找条件，或切换到其他记录视图。</p>'}</div><nav class="desk-pagination" aria-label="情境记录分页"><button type="button" id="desk-prev" class="secondary-button" data-action="desk-page" data-desk-value="${model.page - 1}" ${attr(owner)}${model.page === 1 ? ' disabled' : ''}>上一页</button><span>${model.page} / ${model.pageCount}</span><button type="button" id="desk-next" class="secondary-button" data-action="desk-page" data-desk-value="${model.page + 1}" ${attr(owner)}${model.page === model.pageCount ? ' disabled' : ''}>下一页</button></nav>`;
}
function select(id, label, values, value, owner) {
  return `<label for="${id}">${label}<select id="${id}" ${attr(owner)}>${values.map(([key, name]) => `<option value="${key}"${String(value) === String(key) ? ' selected' : ''}>${h(name)}</option>`).join('')}</select></label>`;
}
export function renderScenarioDeskPage(model, owner) {
  const filters = model.filters;
  return `<section id="scenario-desk-view" ${attr(owner)}><div class="page-intro"><span class="eyebrow">YOUR SCENARIO REVIEW DESK</span><h1 id="desk-title" tabindex="-1">回看一次，<span>再把英语用起来。</span></h1><p class="intro-copy">听力、沟通、表达、阶段测验与错题复练集中在一起。根据你的实际记录，决定今天先继续什么、再练什么。</p><button type="button" id="desk-back" class="ghost-button" data-action="desk-back" ${attr(owner)}>返回原页面</button></div><section class="desk-overview" aria-label="情境学习回顾"><div class="desk-metrics"><div><strong>${model.completedActivities}<small> / ${model.totalActivities}</small></strong><span>路线活动已有完成记录</span></div><div><strong>${model.activeDays}<small> / 7</small></strong><span>近七日有保留记录的日期</span></div><div><strong>${model.weeklyCount}</strong><span>近七日保留记录</span></div></div><details id="desk-week"><summary>查看七日活动与五阶段进度</summary><div class="desk-week-grid">${model.days.map((day) => `<div><span>${day.day.slice(5)}</span><strong>${day.count}</strong><span>${day.completed} 条已完成</span></div>`).join('')}</div><p class="foundation-note">按每条保留记录的最近活动日期统计，包含听力、沟通、表达、测验与错题复练。记录中途更新会改变日期归属。</p><div class="desk-stage-progress">${model.stages.map((stage) => `<div><label for="desk-meter-${stage.number}">阶段 ${stage.number} · ${h(stage.title)} <span>${stage.completed} / ${stage.total}</span></label><meter id="desk-meter-${stage.number}" min="0" max="${stage.total}" value="${stage.completed}"></meter></div>`).join('')}</div></details></section><div class="desk-tools"><label class="desk-search-label" for="desk-search">查找场景、活动或自己的表达<input id="desk-search" class="text-input" type="search" maxlength="100" autocomplete="off" value="${h(filters.query)}" ${attr(owner)} /></label>${select('desk-stage', '阶段', [['all', '全部阶段'], ...[1, 2, 3, 4, 5].map((number) => [number, '阶段 ' + number])], filters.stage, owner)}${select('desk-kind', '活动类型', [['all', '全部类型'], ...Object.entries(DESK_KINDS)], filters.kind, owner)}${select(
    'desk-period',
    '最近活动日期',
    [
      ['all', '全部保留日期'],
      ['7', '近七日'],
      ['30', '近三十日'],
    ],
    filters.period,
    owner,
  )}${select(
    'desk-sort',
    '记录顺序',
    [
      ['recent', '最近活动在前'],
      ['oldest', '最早活动在前'],
    ],
    filters.sort,
    owner,
  )}<button type="button" id="desk-clear" class="ghost-button" data-action="desk-clear" ${attr(owner)}>清除查找条件</button></div><section id="desk-plan" class="desk-plan" aria-label="当前建议复习组合">${renderScenarioDeskPlan(model, owner)}</section><div class="desk-record-toolbar"><div id="desk-tabs" class="desk-tabs" role="group" aria-label="情境记录视图">${renderScenarioDeskTabs(model, owner)}</div><button type="button" id="desk-export" class="ghost-button" data-action="desk-export" ${attr(owner)}>导出当前范围报告</button></div><div id="desk-results">${renderScenarioDeskResults(model, owner)}</div><p class="foundation-note">待复练依据各活动最近完成的原错题、中文参考使用或表达自查。测验原错题全部复练答对后移出建议。完成记录和自查分别保留。更早明细受各模块保留上限影响；完整迁移仍使用档案备份。</p></section>`;
}

export function createScenarioDeskController({
  getSave,
  getProfileId,
  getLearnerName,
  isActive,
  refresh,
  renderPage,
  onBack,
  onOpen,
  toast,
}) {
  let options = normalizeScenarioDeskOptions(),
    bindings = new Map(),
    root = null;
  let expanded = new Set();
  function rememberDetails() {
    if (!root?.isConnected || root.dataset.deskOwner !== owner()) return;
    for (const node of root.querySelectorAll('details[id]')) {
      if (node.open) expanded.add(node.id);
      else expanded.delete(node.id);
    }
  }
  function restoreDetails() {
    for (const node of root.querySelectorAll('details[id]')) node.open = expanded.has(node.id);
  }
  const model = () => getScenarioDeskModel(getSave(), options);
  const owner = () => getProfileId();
  function bind() {
    const current = model();
    bindings = new Map(
      [...root.querySelectorAll('button,input,select')].map((node) => [
        node,
        {
          attributes: [
            'id',
            'data-action',
            'data-desk-key',
            'data-desk-operation',
            'data-desk-value',
            'data-desk-owner',
          ].map((key) => node.getAttribute(key)),
          fingerprint: current.rows.find((row) => row.key === node.dataset.deskKey)?.fingerprint,
        },
      ]),
    );
  }
  function valid(node) {
    const saved = bindings.get(node);
    return Boolean(
      saved &&
      isActive() &&
      root?.isConnected &&
      root.dataset.deskOwner === owner() &&
      root.contains(node) &&
      document.getElementById(node.id) === node &&
      !document.querySelector('dialog[open]') &&
      [
        'id',
        'data-action',
        'data-desk-key',
        'data-desk-operation',
        'data-desk-value',
        'data-desk-owner',
      ].every((key, index) => node.getAttribute(key) === saved.attributes[index]),
    );
  }
  function update(focusId) {
    rememberDetails();
    const current = model();
    options = current.filters;
    const template = document.createElement('template');
    template.innerHTML = renderScenarioDeskPage(current, owner());
    root.querySelector('.desk-overview').replaceWith(template.content.querySelector('.desk-overview'));
    document.getElementById('desk-plan').innerHTML = renderScenarioDeskPlan(current, owner());
    document.getElementById('desk-tabs').innerHTML = renderScenarioDeskTabs(current, owner());
    document.getElementById('desk-results').innerHTML = renderScenarioDeskResults(current, owner());
    restoreDetails();
    bind();
    if (focusId)
      (document.getElementById(focusId) || document.getElementById('desk-count'))?.focus({
        preventScroll: true,
      });
  }
  function change(event) {
    const node = event.target;
    if (!node.id?.startsWith('desk-')) return;
    event.stopPropagation();
    if (!refresh() || !valid(node) || event.isComposing) return;
    const field = {
      'desk-search': 'query',
      'desk-stage': 'stage',
      'desk-kind': 'kind',
      'desk-period': 'period',
      'desk-sort': 'sort',
    }[node.id];
    if (!field) return;
    options = normalizeScenarioDeskOptions({ ...options, [field]: node.value, page: 1 });
    update();
  }
  function click(event) {
    const node = event.target.closest('button[data-action^="desk-"]');
    if (!node) return;
    event.stopPropagation();
    if (!refresh() || !valid(node) || node.disabled) return;
    const action = node.dataset.action,
      current = model();
    if (action === 'desk-back') onBack();
    else if (action === 'desk-clear') {
      options = normalizeScenarioDeskOptions({ view: options.view, size: options.size });
      renderPage();
      document.getElementById('desk-search')?.focus({ preventScroll: true });
    } else if (action === 'desk-tab' || action === 'desk-size' || action === 'desk-page') {
      const field = action === 'desk-tab' ? 'view' : action === 'desk-size' ? 'size' : 'page';
      const value = field === 'view' ? node.dataset.deskValue : Number(node.dataset.deskValue);
      if (field === 'page' && (value < 1 || value > current.pageCount)) return;
      options = normalizeScenarioDeskOptions({ ...options, page: 1, [field]: value });
      update(field === 'page' ? 'desk-count' : node.id);
    } else if (action === 'desk-export') {
      const blob = new Blob([buildScenarioDeskExport(current, getLearnerName())], {
        type: 'text/markdown;charset=utf-8',
      });
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = '情境学习报告-' + scenarioDay(Date.now()) + '.md';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('已导出当前范围的全部匹配记录。');
    } else if (action === 'desk-open') {
      const row = resolveScenarioDeskRow(current, node.dataset.deskKey, bindings.get(node).fingerprint);
      const operation = node.dataset.deskOperation;
      const planIndex = /^desk-plan-(\d+)$/u.exec(node.id)?.[1];
      if (!row || (planIndex !== undefined && current.plan[Number(planIndex)]?.key !== row.key)) {
        renderPage();
        document.getElementById('desk-count')?.focus({ preventScroll: true });
        toast('练习记录已更新，请从当前入口继续。');
        return;
      }
      if (
        (operation === 'continue' && !row.continuation) ||
        (operation === 'record' && !canReview(row)) ||
        (operation === 'retry' && (!row.completed || row.kind === 'review')) ||
        (operation === 'source' && !row.sourceUnitId)
      ) {
        renderPage();
        document.getElementById('desk-count')?.focus({ preventScroll: true });
        toast('这次练习的可用入口已更新，请从当前记录继续。');
        return;
      }
      onOpen(row, operation, node);
    }
  }
  return {
    render: () => {
      rememberDetails();
      return renderScenarioDeskPage(model(), owner());
    },
    mount: () => {
      root = document.getElementById('scenario-desk-view');
      if (!root) {
        bindings = new Map();
        return;
      }
      restoreDetails();
      bind();
      root.addEventListener('click', click);
      root.addEventListener('input', change);
      root.addEventListener('change', change);
      root.addEventListener('compositionend', change);
    },
    reset: () => {
      options = normalizeScenarioDeskOptions();
      bindings = new Map();
      root = null;
      expanded = new Set();
    },
  };
}
