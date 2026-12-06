import { SCENARIO_GROUPS, STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { getUnitMetadata } from './unit-content.js';
import { sanitizeUnitProgress, getResumableUnitAttempts } from './unit-state.js';
import {
  getAssessmentSummary,
  getAssessmentScore,
  getAssessmentHistory,
  getAssessmentReviewContinuation,
} from './assessment-state.js';
import { escapeHtml as h } from './html.js';

export function getScenarioStageModel(save, number = 1, now = Date.now()) {
  const stage = STAGE_ASSESSMENTS.find((stage) => stage.number === number) || STAGE_ASSESSMENTS[0];
  const progress = sanitizeUnitProgress(save?.units),
    resumable = getResumableUnitAttempts(progress, now);
  const groups = stage.groups
    .map((id) => SCENARIO_GROUPS.find((group) => group.id === id))
    .map((group) => ({
      ...group,
      units: group.unitIds.map((id) => ({
        ...getUnitMetadata(id),
        completed: Boolean(progress.completed[id]?.firstCompletedAt <= now),
        resumable: resumable.has(id),
      })),
    }));
  const units = groups.flatMap((group) => group.units);
  const assessment = getAssessmentSummary(save?.assessments, stage.id, now);
  const history = getAssessmentHistory(save?.assessments, stage.id, now);
  return {
    stage,
    groups,
    completedCount: units.filter((unit) => unit.completed).length,
    nextUnit: units.find((unit) => unit.resumable) || units.find((unit) => !unit.completed) || null,
    assessment,
    latestScore: getAssessmentScore(assessment.latestCompleted),
    previousScore: getAssessmentScore(history[1]),
    reviewContinuation: assessment.latestCompleted
      ? getAssessmentReviewContinuation(save?.assessments, assessment.latestCompleted.id, now)
      : null,
  };
}
export function renderScenarioEntry(profileId) {
  return `<aside class="scenario-entry"><div><span class="eyebrow">2500词进阶场景</span><h2>继续学更多生活里的英语</h2><p>新增500词 · 20个场景组 · 80课 · 5套阶段测验</p></div><button type="button" id="scenario-browse" class="secondary-button" data-action="scenario-browse" data-scenario-profile="${h(profileId)}">进入分阶段学习</button></aside>`;
}
export function renderScenariosPage(save, { stageNumber = 1, profileId = '', openGroups = new Set() } = {}) {
  const model = getScenarioStageModel(save, stageNumber);
  const owner = `data-scenario-profile="${h(profileId)}"`;
  const { stage, groups, assessment, nextUnit } = model;
  return `<section id="scenarios-view" data-stage-number="${stage.number}"><div class="page-intro"><span class="eyebrow">2500 WORDS · MORE EVERYDAY SCENARIOS</span><h1 id="scenarios-title" tabindex="-1">把英语用进<span>更多生活场景。</span></h1><p class="intro-copy">在原2000词课程之后，继续学习租房、数字服务、健康、户外和沟通。每阶段4个场景组，先练词句，再做一次10题测验。</p><button type="button" id="scenario-back" class="ghost-button" data-action="scenario-back" ${owner}>回到全部课程</button></div><div class="scenario-stages" role="group" aria-label="选择学习阶段">${STAGE_ASSESSMENTS.map((item) => `<button type="button" id="scenario-stage-${item.number}" class="scenario-stage-button" data-action="scenario-stage" data-stage="${item.number}" ${owner} aria-pressed="${item.id === stage.id}"><span>阶段 ${item.number}</span>${h(item.title)}</button>`).join('')}</div><section class="scenario-stage-heading"><span class="eyebrow">阶段 ${stage.number} · 100个新词</span><h2 id="scenario-stage-title" tabindex="-1">${h(stage.title)}</h2><p>本阶段已完成 ${model.completedCount} / ${stage.unitIds.length} 课；每组3节教学课和1节综合应用课。</p><meter min="0" max="${stage.unitIds.length}" value="${model.completedCount}" aria-label="本阶段课程完成数量"></meter>${nextUnit ? `<button type="button" id="scenario-next-${nextUnit.id}" class="primary-button" data-action="scenario-unit-open" data-unit="${h(nextUnit.id)}" ${owner}>${nextUnit.resumable ? '继续已保存课程' : '接着学习'}：${h(nextUnit.title)}</button>` : '<p>本阶段课程都已有完成记录，可以回看课程或进行阶段测验。</p>'}</section><div class="scenario-group-list">${groups.map((group, index) => `<details class="scenario-group" id="scenario-group-${h(group.id)}"${openGroups.has(group.id) || (!openGroups.size && index === 0) ? ' open' : ''}><summary><span>${h(group.title)}</span><span>25个新词 · 已完成 ${group.units.filter((unit) => unit.completed).length} / 4课</span></summary><ol>${group.units.map((unit, part) => `<li><div><span class="eyebrow">${part === 3 ? '综合应用' : '教学 ' + (part + 1)} · ${unit.completed ? '已有完成记录' : '尚未完成'}</span><h3>${h(unit.title)}</h3></div><div class="scenario-course-actions"><button type="button" id="scenario-preview-${h(unit.id)}" class="ghost-button" data-action="scenario-preview" data-unit="${h(unit.id)}" ${owner}>预览词句</button><button type="button" id="scenario-open-${h(unit.id)}" class="secondary-button" data-action="scenario-unit-open" data-unit="${h(unit.id)}" ${owner}>${unit.resumable ? '继续这课' : unit.completed ? '再练这课' : '开始这课'}</button></div></li>`).join('')}</ol></details>`).join('')}</div><section class="scenario-assessment"><span class="eyebrow">阶段测验</span><h2>看看这一阶段能理解哪些情境</h2><p>10题阅读与听读理解。确认后保存，退出可以续答；交卷后看答案、解析和相关原词卡。</p><p>本阶段测验已完成 ${assessment.completedCount} 次。${model.completedCount < stage.unitIds.length ? '建议练过本阶段课程后再测，也可以先了解题目。' : '课程已经练过，可以开始测验。'}</p>${model.latestScore ? `<p class="scenario-assessment-score">最近测验答对 ${model.latestScore.correct} / ${model.latestScore.total} 题${model.previousScore ? `；前次答对 ${model.previousScore.correct} / ${model.previousScore.total} 题` : ''}。</p>` : ''}<div class="scenario-assessment-actions"><button type="button" id="scenario-assessment-${stage.id}" class="primary-button" data-action="scenario-assessment" data-assessment="${stage.id}" ${owner}>${assessment.continuation ? `继续测验（已确认 ${assessment.continuation.answers.length} / 10题）` : '开始阶段测验'}</button>${assessment.latestCompleted ? `<button type="button" id="scenario-results-${stage.id}" class="secondary-button" data-action="scenario-assessment-results" data-assessment="${stage.id}" ${owner}>查看最近测验结果</button>` : ''}${assessment.latestCompleted ? `<button type="button" id="scenario-history-${stage.id}" class="secondary-button" data-action="scenario-assessment-history" data-assessment="${stage.id}" ${owner}>查看历次测验（${assessment.completedCount}次）</button>` : ''}${model.reviewContinuation ? `<button type="button" id="scenario-review-${stage.id}" class="secondary-button" data-action="scenario-assessment-review" data-assessment="${stage.id}" data-source-attempt="${h(assessment.latestCompleted.id)}" ${owner}>继续错题复练（${model.reviewContinuation.answers.length} / ${model.reviewContinuation.questionIds.length}题）</button>` : ''}</div><p class="foundation-note">成绩记录本次题目的理解情况；课程完成与词汇复习安排各自保留。</p></section></section>`;
}
