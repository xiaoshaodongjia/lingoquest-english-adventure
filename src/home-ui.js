import { escapeHtml as h } from './html.js';
import { getCourseProgress, getCourseRecommendations } from './course-ui.js';
import { getScenarioRouteModel } from './scenario-route-state.js';

export function renderHomePage(save, { owner = '', icon = () => '', dueCount = 0 } = {}) {
  const progress = getCourseProgress(save.units);
  const course = getCourseRecommendations(save.units, { limit: 1 })[0];
  const routes = getScenarioRouteModel(save);
  const hasSceneContinuation = routes.stages.some((stage) => stage.unfinishedCount > 0);
  return `<section id="learning-home" class="learning-home" aria-labelledby="home-title">
    <div class="home-intro"><span class="eyebrow">英语探险岛</span><h1 id="home-title">今天，学一点英语。</h1><p>选一节课程，或在生活场景里练习。</p></div>
    <div class="home-entry-grid">
      <section class="home-course-entry" aria-labelledby="home-course-title">
        <span class="home-entry-icon" aria-hidden="true">${icon('book')}</span>
        <span class="home-entry-meta">${progress.totalCount} 节课程 · 2500 个词</span>
        <h2 id="home-course-title">课程学习</h2><p>从词句开始，逐步练习理解与表达。</p>
        ${course ? `<div class="home-current-course"><span>${course.category === 'resume' ? '上次学到这里' : '接下来可以学'}</span><h3>${h(course.unit.title)}</h3>${course.category === 'resume' ? `<p>${h(course.reason)}</p>` : ''}</div>` : ''}
        <div class="home-course-actions">${course ? `<button type="button" id="home-course-start" class="primary-button" data-action="home-course-start" data-home-owner="${h(owner)}" data-unit="${h(course.unit.id)}">${course.category === 'resume' ? '继续学习' : course.category === 'replay' ? '再学一次' : '开始学习'} ${icon('arrow')}</button>` : ''}<button type="button" class="ghost-button" data-action="browse-courses">查看全部课程 ${icon('arrow')}</button></div>
      </section>
      <section class="home-secondary-entry home-scene-entry" aria-labelledby="home-scene-title">
        <span class="home-entry-icon" aria-hidden="true">${icon('compass')}</span><h2 id="home-scene-title">场景练习</h2><p>在地图上选一站，或练习听力、沟通和写作。</p><button type="button" id="home-map-open" class="secondary-button" data-action="open-adventure">打开场景地图 ${icon('compass')}</button><button type="button" id="scenario-route-browse" class="ghost-button" data-action="scenario-route-browse" data-route-owner="${h(owner)}">${hasSceneContinuation ? '继续听说写练习' : '听力、沟通与写作'} ${icon('arrow')}</button>
      </section>
      <section class="home-secondary-entry home-review-entry" aria-labelledby="home-review-title">
        <span class="home-entry-icon" aria-hidden="true">${icon('rotate')}</span><h2 id="home-review-title">复习</h2><p>${dueCount > 0 ? `今天有 ${dueCount} 项词句可以复习。` : '回顾学过的词句，再练一次。'}</p><button type="button" class="secondary-button" data-action="navigate" data-page="review">开始复习 ${icon('arrow')}</button>
      </section>
    </div>
  </section>`;
}
