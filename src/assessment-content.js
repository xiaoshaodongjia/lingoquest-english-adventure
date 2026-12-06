import { STAGE_ASSESSMENTS, ASSESSMENT_URLS, SCENARIO_GROUPS } from './scenario-catalogue.js';
import { getUnitMetadata } from './unit-content.js';
import { ASSESSMENT_ANSWER_KEYS } from './assessment-answer-key.js';

const text = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
export function validateAssessmentContent(value, assessmentId) {
  const meta = STAGE_ASSESSMENTS.find((stage) => stage.id === assessmentId);
  if (
    !meta ||
    value?.schemaVersion !== 1 ||
    value.id !== meta.id ||
    value.title !== meta.title ||
    !Array.isArray(value.questions) ||
    value.questions.length !== meta.questionCount
  )
    return false;
  return value.questions.every((question, index) => {
    const expected = meta.questions[index];
    const group = SCENARIO_GROUPS.find((group) => group.id === question.groupId);
    const source = getUnitMetadata(question.sourceUnitId);
    return (
      question.id === expected.id &&
      [question.prompt, question.question, question.explanation].every(text) &&
      group &&
      meta.groups.includes(group.id) &&
      group.unitIds.includes(question.sourceUnitId) &&
      source?.wordIds.includes(question.wordId) &&
      Array.isArray(question.options) &&
      question.options.length === expected.optionIds.length &&
      question.options.every(
        (option, position) => option.id === expected.optionIds[position] && text(option.label),
      ) &&
      new Set(question.options.map((option) => option.label)).size === question.options.length &&
      expected.optionIds.includes(question.correctOptionId) &&
      ASSESSMENT_ANSWER_KEYS[meta.id]?.[question.id] === question.correctOptionId
    );
  });
}
export async function loadAssessment(assessmentId) {
  if (!Object.hasOwn(ASSESSMENT_URLS, assessmentId)) throw new Error('未知阶段测验。');
  const response = await fetch(new URL(ASSESSMENT_URLS[assessmentId], import.meta.url));
  if (!response.ok) throw new Error('测验题目暂时没有加载，请重试。');
  const data = await response.json();
  if (!validateAssessmentContent(data, assessmentId)) throw new Error('测验题目不完整，请重新加载。');
  return data;
}
export function getAssessmentResult(content, attempt) {
  if (
    !validateAssessmentContent(content, content?.id) ||
    attempt?.assessmentId !== content.id ||
    attempt.sourceAttemptId !== undefined ||
    attempt.completed !== true ||
    !Array.isArray(attempt.answers) ||
    attempt.answers.length !== content.questions.length ||
    !Array.from(attempt.answers).every(
      (answer, index) =>
        answer?.questionId === content.questions[index].id &&
        content.questions[index].options.some((option) => option.id === answer.optionId),
    )
  )
    return null;
  const items = content.questions.map((question, index) => ({
    question,
    selected: question.options.find((option) => option.id === attempt.answers[index].optionId),
    correct: question.options.find((option) => option.id === question.correctOptionId),
    isCorrect: attempt.answers[index].optionId === question.correctOptionId,
  }));
  if (items.some((item) => !item.selected)) return null;
  return { total: items.length, correct: items.filter((item) => item.isCorrect).length, items };
}
export function getAssessmentReviewResult(content, review, source) {
  const original = getAssessmentResult(content, source);
  const questions = original?.items.filter((item) => !item.isCorrect).map((item) => item.question);
  if (
    !questions?.length ||
    review?.sourceAttemptId !== source.id ||
    review.assessmentId !== content.id ||
    !Array.isArray(review.questionIds) ||
    review.questionIds.length !== questions.length ||
    !review.questionIds.every((id, index) => id === questions[index].id) ||
    review.completed !== true ||
    !Array.isArray(review.answers) ||
    review.answers.length !== questions.length ||
    !Array.from(review.answers).every(
      (answer, index) =>
        answer?.questionId === questions[index].id &&
        questions[index].options.some((option) => option.id === answer.optionId),
    )
  )
    return null;
  const items = questions.map((question, index) => ({
    question,
    selected: question.options.find((option) => option.id === review.answers[index].optionId),
    correct: question.options.find((option) => option.id === question.correctOptionId),
    isCorrect: review.answers[index].optionId === question.correctOptionId,
  }));
  return { total: items.length, correct: items.filter((item) => item.isCorrect).length, items };
}
