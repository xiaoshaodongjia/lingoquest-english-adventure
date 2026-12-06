import { getScenarioRouteModel, getScenarioRoutePosition } from './scenario-route-state.js';
import { escapeHtml as h } from './html.js';

const labels = {
  course: '词句课程',
  listening: '情境听力',
  communication: '多轮沟通',
  writing: '自主表达',
  assessment: '阶段测验',
};
const ownerAttribute = (owner) => `data-route-owner="${h(typeof owner === 'string' ? owner : '')}"`;
function openButton(item, owner, { id, primary = false } = {}) {
  return `<button type="button" id="${h(id || 'route-open-' + item.targetId)}" class="${primary ? 'primary-button' : 'secondary-button'}" data-action="scenario-route-open" data-route-key="${h(item.key)}" ${ownerAttribute(owner)}>${item.continuation ? '继续这次' : item.completed ? '再练一次' : '开始练习'}${primary ? '：' + h(item.title) : ''}</button>`;
}
export function renderScenarioRouteEntry(owner) {
  return `<aside class="scenario-entry scenario-route-entry"><div><span class="eyebrow">20个场景 · 五阶段学习路线</span><h2>把听、说、写接成一次情境学习</h2><p>从词句课程到听力、沟通与表达，按实际记录继续下一步。</p></div><button type="button" id="scenario-route-browse" class="secondary-button" data-action="scenario-route-browse" ${ownerAttribute(owner)}>进入情境学习路线</button></aside>`;
}
export function renderScenarioRouteResults(model, { owner = '', expanded = new Set() } = {}) {
  return `<p id="scenario-route-count" class="notebook-result-count" tabindex="-1" role="status">本阶段找到 ${model.visibleScenes.length} / 4 个场景 · 共 ${model.stage.unfinishedCount} 项可继续的已保存练习</p><div class="scenario-route-scenes">${model.visibleScenes.length ? model.visibleScenes.map((scene) => `<details id="route-scene-${h(scene.id)}" class="scenario-route-scene" data-route-scene="${h(scene.id)}" ${ownerAttribute(owner)}${expanded.has(scene.id) ? ' open' : ''}><summary><span>${h(scene.title)}</span><span>已有 ${scene.completedCount} / ${scene.totalCount} 项完成记录${scene.unfinishedCount ? ' · ' + scene.unfinishedCount + ' 项可续练' : ''}</span></summary><div class="scenario-route-scene-next">${scene.next ? `<p>${scene.next.continuation ? '先继续这次已保存的练习' : '按路线接着练习'}：${h(scene.next.title)}</p>${openButton(scene.next, owner, { id: 'route-scene-next-' + scene.id, primary: true })}` : '<p>这个场景的九项活动都已有完成记录，可以选择一项回看或再练。</p>'}</div><ol class="scenario-route-steps">${scene.activities.map((item, index) => `<li data-route-activity="${h(item.key)}"><div><span class="eyebrow">${index + 1}. ${h(labels[item.kind])} · ${item.completed ? '已有完成记录' : '尚未完成'}</span><h3>${h(item.title)}</h3><p>${h(getScenarioRoutePosition(item))}</p></div><div class="scenario-route-step-actions">${item.kind === 'course' ? `<button type="button" id="route-preview-${h(item.targetId)}" class="ghost-button" data-action="scenario-route-preview" data-route-key="${h(item.key)}" ${ownerAttribute(owner)}>预览词句</button>` : ''}${openButton(item, owner)}</div></li>`).join('')}</ol></details>`).join('') : '<p class="empty-state">这个范围暂无场景，可以调整阶段、状态或查找文字。</p>'}</div>`;
}
export function renderScenarioRoutePage(save, options = {}) {
  const model = getScenarioRouteModel(save, options),
    owner = options.owner;
  const ownerAttr = ownerAttribute(owner),
    stage = model.stage;
  return `<section id="scenario-route-view" ${ownerAttr}><div class="page-intro"><span class="eyebrow">LEARN THROUGH EVERYDAY SCENARIOS</span><h1 id="scenario-route-title" tabindex="-1">沿着一个情境，<span>把英语用起来。</span></h1><p class="intro-copy">每个场景依次有4节词句课程、1段听力、1组三轮沟通和3项表达。先继续已保存的练习，再按路线往后走；也可以自行选择任何一项。</p><button type="button" id="scenario-route-back" class="ghost-button" data-action="scenario-route-back" ${ownerAttr}>返回原页面</button></div><div class="scenario-route-stages" role="group" aria-label="选择学习路线阶段">${model.stages.map((item) => `<button type="button" id="route-stage-${item.number}" class="scenario-stage-button" data-action="scenario-route-stage" data-route-stage="${item.number}" ${ownerAttr} aria-pressed="${stage.number === item.number}"><span>阶段 ${item.number}</span>${h(item.title)}<span>完成记录 ${item.completedCount} / ${item.totalCount}</span></button>`).join('')}</div><section class="scenario-route-overview"><span class="eyebrow">阶段 ${stage.number} · ${h(stage.title)}</span><h2 id="scenario-route-stage-title" tabindex="-1">把本阶段的四个场景接着练完</h2><p>本阶段已有 ${stage.completedCount} / ${stage.totalCount} 项活动完成记录；五阶段共 ${model.completedCount} / ${model.totalCount} 项。</p><meter min="0" max="${stage.totalCount}" value="${stage.completedCount}" aria-label="本阶段活动完成记录数量"></meter>${stage.next ? `<p>${stage.next.continuation ? '下一步先继续已保存的' : '本阶段下一步'}${h(labels[stage.next.kind])}。</p>${openButton(stage.next, owner, { id: 'route-stage-next', primary: true })}` : `<p>本阶段的课程、听力、沟通、表达和测验都已有完成记录。</p>${stage.number < 5 ? `<button type="button" id="route-next-stage" class="primary-button" data-action="scenario-route-stage" data-route-stage="${stage.number + 1}" ${ownerAttr}>进入阶段 ${stage.number + 1}</button>` : '<p>五个阶段都可以自主回看与再练。</p>'}`}</section><div class="writing-tools scenario-route-tools"><label for="scenario-route-search">查找场景或活动<input id="scenario-route-search" class="text-input" type="search" maxlength="100" autocomplete="off" value="${h(model.filters.query)}" /></label><label for="scenario-route-filter">查看场景<select id="scenario-route-filter">${[
    ['all', '全部场景'],
    ['unfinished', '有已保存未完练习'],
    ['completed', '九项活动都已有完成记录'],
    ['unstarted', '尚无完成或续练记录'],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}"${model.filters.filter === value ? ' selected' : ''}>${label}</option>`,
    )
    .join(
      '',
    )}</select></label></div><div id="scenario-route-results">${renderScenarioRouteResults(model, options)}</div><section class="scenario-assessment scenario-route-exam"><span class="eyebrow">本阶段最后一步 · 理解测验</span><h2>再用十道题回顾这个阶段</h2><p>建议完成本阶段场景活动后再测，也可以先了解题目。</p><p>${h(getScenarioRoutePosition(stage.exam))}${stage.score ? '；最近答对 ' + stage.score.correct + ' / ' + stage.score.total + ' 题' : ''}。</p><div class="scenario-assessment-actions">${openButton(stage.exam, owner)}${stage.exam.latestCompleted ? `<button type="button" id="route-assessment-result" class="ghost-button" data-action="scenario-route-result" data-route-key="${h(stage.exam.key)}" data-route-record="${h(stage.exam.latestCompleted.id)}" ${ownerAttr}>查看最近测验结果</button>` : ''}</div></section><p class="foundation-note">完成记录分别来自原模块。已完成后又开始的新尝试仍可继续；路线不新增成绩、星数或词汇掌握判断。切换档案后按该档案实际记录更新。</p></section>`;
}
