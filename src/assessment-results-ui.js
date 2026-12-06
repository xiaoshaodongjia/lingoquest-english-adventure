import { getAssessmentResult, getAssessmentReviewResult } from './assessment-content.js';
import {
  getAssessmentHistory,
  getAssessmentReviewContinuation,
  getLatestAssessmentReview,
} from './assessment-state.js';
import { escapeHtml as h } from './html.js';

const date = (at) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));

export function renderAssessmentHistory(content, progress, button) {
  const attempts = getAssessmentHistory(progress, content.id);
  return `<section class="assessment-history"><h3>历次阶段测验</h3><p>按最近完成时间排列，可以回看每一次答案与解析。</p>${
    attempts.length
      ? `<ol class="assessment-history-list">${attempts
          .map((attempt) => {
            const result = getAssessmentResult(content, attempt);
            const review = getLatestAssessmentReview(progress, attempt.id);
            const reviewResult = review?.completed
              ? getAssessmentReviewResult(content, review, attempt)
              : null;
            return `<li data-assessment-attempt="${h(attempt.id)}"><div><time datetime="${new Date(attempt.endedAt).toISOString()}">${h(date(attempt.endedAt))}</time><p class="assessment-history-score">答对 <strong>${result.correct} / ${result.total}</strong> 题</p>${review ? `<p class="assessment-history-note">${review.completed ? `上次错题复练答对 ${reviewResult.correct} / ${reviewResult.total} 题` : `错题复练已确认 ${review.answers.length} / ${review.questionIds.length} 题`}</p>` : ''}</div>${button('assessment-open-result', '回看这次测验', attempt.id)}</li>`;
          })
          .join('')}</ol>`
      : '<p>还没有已完成的阶段测验。</p>'
  }${button('assessment-replay', '开始一次阶段测验')}</section>`;
}

export function renderAssessmentResults(content, attempt, progress, source, button) {
  const isReview = Boolean(attempt.sourceAttemptId);
  const original = isReview ? source : attempt;
  const originalResult = getAssessmentResult(content, original);
  const result = isReview ? getAssessmentReviewResult(content, attempt, source) : originalResult;
  if (!result) return '<p role="alert">这份结果已更新，请重新从测验记录进入。</p>';
  const mistakes = result.items.filter((item) => !item.isCorrect);
  const reviewItems = [...mistakes, ...result.items.filter((item) => item.isCorrect)];
  const continuation = getAssessmentReviewContinuation(progress, original.id);
  const latest = getLatestAssessmentReview(progress, original.id);
  const reviewResult = latest?.completed ? getAssessmentReviewResult(content, latest, original) : null;
  const count = originalResult.items.filter((item) => !item.isCorrect).length;
  return `<section class="assessment-result" data-result-kind="${isReview ? 'review' : 'full'}" data-result-attempt="${h(attempt.id)}"><p class="assessment-result-date">${isReview ? '错题复练' : '阶段测验'} · ${h(date(attempt.endedAt))}</p><p class="assessment-score">${isReview ? '这次复练答对' : '本次答对'} <span><strong>${result.correct}</strong> / ${result.total} 题</span></p><p>${isReview ? `原测验答对 ${originalResult.correct} / ${originalResult.total} 题。复练用来再看这次测验中的 ${count} 道错题。` : '这是本轮情境理解的答题结果。可以按下面的解析回看词句，再测一次。'}</p><p id="assessment-save-status" role="status">这次${isReview ? '错题复练' : '测验'}已保存到当前档案。</p>${!isReview && latest ? `<p class="assessment-review-note">${continuation ? `错题复练已确认 ${continuation.answers.length} / ${continuation.questionIds.length} 题，可以继续。` : reviewResult ? `上次错题复练答对 ${reviewResult.correct} / ${reviewResult.total} 题。` : ''}</p>` : ''}<div class="assessment-result-actions">${count ? button('assessment-practice-mistakes', isReview ? '再次复练原错题' : continuation ? `继续错题复练（${continuation.answers.length} / ${count}题）` : `练这次错题（${count}题）`, original.id) : '<p>这次测验全部答对，可以继续课程或再测一次。</p>'}${isReview ? button('assessment-open-result', '回看原测验', original.id) : reviewResult ? button('assessment-open-review-result', '查看上次错题复练', latest.id) : ''}${button('assessment-history', '查看历次测验')}${button('assessment-replay', '再测一次')}${button('assessment-close', '回到本阶段', 'back')}</div><h3>${mistakes.length ? '先回看这些题' : '逐题回顾'}</h3>${reviewItems.map(({ question, selected, correct, isCorrect }, index) => `<details class="assessment-explanation"${index === 0 ? ' open' : ''}><summary>${h(question.question)} · ${isCorrect ? '答对' : '需回看'}</summary><p lang="en">${h(question.prompt)}</p><p>你选了：${h(selected.label)}</p>${isCorrect ? '' : `<p>正确选择：${h(correct.label)}</p>`}<p>${h(question.explanation)}</p><div class="assessment-result-actions">${button('assessment-review-source', '查看相关原词卡', question.id)}${button('assessment-review-course', '再练相关课程', question.id)}</div></details>`).join('')}</section>`;
}
