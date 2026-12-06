import { SCENARIO_GROUPS, STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { getUnitMetadata } from './unit-content.js';
import { getResumableUnitAttempts, getUnitAttemptResumePosition } from './unit-state.js';
import { getListeningTrackStates } from './listening-state.js';
import { getCommunicationTrackStates } from './communication-state.js';
import { getWritingTaskStates } from './writing-state.js';
import { getAssessmentSummary, getAssessmentScore } from './assessment-state.js';
import { sanitizeSave } from './state.js';

const own = (value, key) => {
  try {
    return Object.getOwnPropertyDescriptor(value ?? {}, key)?.value;
  } catch {
    return undefined;
  }
};
const normalizeText = (value) => value.normalize('NFKC').toLowerCase().trim();
export function normalizeScenarioRouteOptions(value = {}) {
  const stage = own(value, 'stage'),
    query = own(value, 'query'),
    filter = own(value, 'filter');
  return {
    stage:
      typeof stage === 'number' && Number.isInteger(stage) && stage >= 1 && stage <= 5
        ? stage
        : typeof stage === 'string' && /^[1-5]$/u.test(stage)
          ? Number(stage)
          : 1,
    query: typeof query === 'string' ? query.slice(0, 100) : '',
    filter: ['unfinished', 'completed', 'unstarted'].includes(filter) ? filter : 'all',
  };
}
function nextActivity(activities) {
  return (
    activities.find((activity) => activity.continuation) ||
    activities.find((activity) => !activity.completed) ||
    null
  );
}
function activity(kind, meta, completed, continuation, latestCompleted = null) {
  return {
    key: kind + ':' + meta.id,
    kind,
    targetId: meta.id,
    title: meta.title,
    completed,
    continuation: continuation ?? null,
    latestCompleted,
    fingerprint: JSON.stringify({ completed, continuation: continuation ?? null }),
  };
}
export function getScenarioRouteModel(input, options = {}, now = Date.now()) {
  const save = sanitizeSave(input),
    filters = normalizeScenarioRouteOptions(options);
  const resumable = getResumableUnitAttempts(save.units, now);
  const listening = getListeningTrackStates(save.scenarioListening, now).tracks;
  const communication = getCommunicationTrackStates(save.scenarioCommunication, now).tracks;
  const writing = getWritingTaskStates(save.scenarioWriting, now).tasks;
  const scenes = SCENARIO_GROUPS.map((group, index) => {
    const units = group.unitIds.map((id) =>
      activity(
        'course',
        getUnitMetadata(id),
        Boolean(save.units.completed[id]?.firstCompletedAt <= now),
        resumable.get(id),
      ),
    );
    const listen = listening.find((track) => track.id === 'listening-' + group.topicId);
    const talk = communication.find((track) => track.id === 'communication-' + group.topicId);
    const expressions = writing.filter((task) => task.groupId === group.id);
    const activities = [
      ...units,
      activity('listening', listen, listen.completed, listen.continuation),
      activity('communication', talk, talk.completed, talk.continuation),
      ...expressions.map((task) => activity('writing', task, task.completed, task.continuation)),
    ];
    const completedCount = activities.filter((item) => item.completed).length;
    const unfinishedCount = activities.filter((item) => item.continuation).length;
    return {
      id: group.id,
      topicId: group.topicId,
      title: group.title,
      stageNumber: Math.floor(index / 4) + 1,
      activities,
      completedCount,
      unfinishedCount,
      totalCount: activities.length,
      completed: completedCount === activities.length,
      unstarted: !completedCount && !unfinishedCount,
      next: nextActivity(activities),
    };
  });
  const stages = STAGE_ASSESSMENTS.map((meta) => {
    const groups = scenes.filter((scene) => scene.stageNumber === meta.number);
    const assessment = getAssessmentSummary(save.assessments, meta.id, now);
    const exam = activity(
      'assessment',
      { id: meta.id, title: '阶段 ' + meta.number + ' 理解测验' },
      Boolean(assessment.latestCompleted),
      assessment.continuation,
      assessment.latestCompleted,
    );
    const activities = [...groups.flatMap((scene) => scene.activities), exam];
    return {
      number: meta.number,
      title: meta.title,
      scenes: groups,
      exam,
      score: getAssessmentScore(assessment.latestCompleted),
      completedCount: activities.filter((item) => item.completed).length,
      unfinishedCount: activities.filter((item) => item.continuation).length,
      totalCount: activities.length,
      next: nextActivity(activities),
    };
  });
  const stage = stages.find((stage) => stage.number === filters.stage);
  const query = normalizeText(filters.query);
  const visibleScenes = stage.scenes.filter(
    (scene) =>
      normalizeText(scene.title + ' ' + scene.activities.map((item) => item.title).join(' ')).includes(
        query,
      ) &&
      (filters.filter === 'all' ||
        (filters.filter === 'unfinished' && scene.unfinishedCount > 0) ||
        (filters.filter === 'completed' && scene.completed) ||
        (filters.filter === 'unstarted' && scene.unstarted)),
  );
  const allActivities = stages.flatMap((item) => [
    ...item.scenes.flatMap((scene) => scene.activities),
    item.exam,
  ]);
  return {
    filters,
    stages,
    stage,
    visibleScenes,
    allActivities,
    totalCount: allActivities.length,
    completedCount: allActivities.filter((item) => item.completed).length,
    completedSceneCount: scenes.filter((scene) => scene.completed).length,
    unfinishedCount: allActivities.filter((item) => item.continuation).length,
  };
}
export function getScenarioRoutePosition(item) {
  const record = item?.continuation;
  if (!record) return item?.completed ? '已有完成记录，可再练' : '尚未开始';
  if (item.kind === 'course') {
    const position = getUnitAttemptResumePosition(record);
    return position
      ? position.allPagesConfirmed
        ? '全部页面已确认，仍需完成这次课程'
        : '继续第 ' + position.page + ' / ' + position.totalPages + ' 页'
      : '继续已保存课程';
  }
  if (item.kind === 'listening')
    return (
      '已确认 ' +
      record.answers.length +
      ' / 3 题，继续原听力' +
      (record.transcriptSeen ? '（这次已展开原文）' : '')
    );
  if (item.kind === 'communication')
    return record.acknowledged < record.answers.length
      ? '继续原第 ' + (record.acknowledged + 1) + ' 轮反馈，仍需确认'
      : '继续原第 ' + (record.acknowledged + 1) + ' 轮回应';
  if (item.kind === 'writing') return record.examplesSeen ? '已看参考，继续修改与自查' : '继续已保存的第一稿';
  if (item.kind === 'assessment') return '已确认 ' + record.answers.length + ' / 10 题，继续原测验';
  return '继续已保存练习';
}
export function resolveScenarioRouteActivity(model, key, expectedFingerprint) {
  if (typeof key !== 'string' || typeof expectedFingerprint !== 'string') return null;
  const activities = [...model.stage.scenes.flatMap((scene) => scene.activities), model.stage.exam];
  const item = activities.find((item) => item.key === key);
  return item?.fingerprint === expectedFingerprint ? item : null;
}
