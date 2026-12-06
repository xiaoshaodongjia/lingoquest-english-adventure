import { sanitizeSave } from './state.js';
import { LISTENING_TRACKS } from './listening-catalogue.js';
import { COMMUNICATION_TRACKS } from './communication-catalogue.js';
import { WRITING_TASKS } from './writing-catalogue.js';
import { STAGE_ASSESSMENTS } from './scenario-catalogue.js';
import { ASSESSMENT_ANSWER_KEYS } from './assessment-answer-key.js';
import { getListeningScore, getLatestListeningAttempt } from './listening-state.js';
import { getCommunicationScore, getLatestCommunicationAttempt } from './communication-state.js';
import { getLatestWritingAttempt } from './writing-state.js';
import { getLatestAssessmentAttempt, getLatestAssessmentReview } from './assessment-state.js';
import { getScenarioRouteModel, getScenarioRoutePosition } from './scenario-route-state.js';

export const DESK_KINDS = {
  listening: '情境听力',
  communication: '多轮沟通',
  writing: '自主表达',
  assessment: '阶段测验',
  review: '测验错题复练',
};
const own = (value, key) => {
  try {
    return Object.getOwnPropertyDescriptor(value ?? {}, key)?.value;
  } catch {
    return undefined;
  }
};
export function normalizeScenarioDeskOptions(input = {}) {
  const stage = own(input, 'stage'),
    page = own(input, 'page');
  const choose = (key, values, fallback) => (values.includes(own(input, key)) ? own(input, key) : fallback);
  return {
    view: choose('view', ['continue', 'practice', 'records'], 'continue'),
    stage:
      (typeof stage === 'number' || typeof stage === 'string') && /^[1-5]$/u.test(String(stage))
        ? Number(stage)
        : 'all',
    kind: choose('kind', Object.keys(DESK_KINDS), 'all'),
    period: choose('period', ['7', '30'], 'all'),
    sort: choose('sort', ['oldest'], 'recent'),
    query: typeof own(input, 'query') === 'string' ? own(input, 'query').slice(0, 100) : '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    size: own(input, 'size') === 5 ? 5 : 3,
  };
}
export const scenarioDay = (at) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
const lastAt = (record) =>
  Math.max(record.startedAt, record.lastAt ?? 0, record.endedAt ?? 0, record.answers?.at(-1)?.at ?? 0);
const order = (a, b) =>
  b.lastAt - a.lastAt || b.record.startedAt - a.record.startedAt || a.key.localeCompare(b.key);
const latestDone = (rows) =>
  [...rows]
    .filter((row) => row.completed)
    .sort((a, b) => b.record.startedAt - a.record.startedAt || order(a, b))[0];
const text = (value) => value.normalize('NFKC').toLowerCase().trim();
function rowOf(kind, meta, record) {
  const score =
    kind === 'listening'
      ? getListeningScore(record)
      : kind === 'communication'
        ? getCommunicationScore(record)
        : ['assessment', 'review'].includes(kind)
          ? {
              correct: record.answers.filter(
                (answer) =>
                  ASSESSMENT_ANSWER_KEYS[record.assessmentId][answer.questionId] === answer.optionId,
              ).length,
              total: kind === 'review' ? record.questionIds.length : 10,
              answered: record.answers.length,
            }
          : null;
  const reasons = [];
  if (record.completed && score && score.correct < score.total)
    reasons.push(score.total - score.correct + (kind === 'communication' ? ' 轮回应可再练' : ' 道题答错'));
  if (record.completed && kind === 'communication' && score.withHints)
    reasons.push(score.withHints + ' 轮使用了中文参考');
  if (record.completed && kind === 'writing')
    for (const check of meta.checks)
      if (record.checks[check.id] === 'again') reasons.push('自查想再练：' + check.label);
  return {
    key: kind + ':' + record.id,
    kind,
    targetId: meta.id,
    record,
    stage: meta.stageNumber ?? meta.number,
    title: meta.title,
    groupTitle: meta.groupTitle ?? meta.title,
    sourceUnitId: meta.sourceUnitId ?? null,
    lastAt: lastAt(record),
    completed: record.completed,
    score,
    reasons,
    continuation: false,
    needsPractice: false,
    fingerprint: JSON.stringify(record),
  };
}
export function getScenarioDeskModel(input, options = {}, now = Date.now()) {
  const save = sanitizeSave(input),
    filters = normalizeScenarioDeskOptions(options),
    rows = [];
  const families = [
    [
      'listening',
      LISTENING_TRACKS,
      save.scenarioListening?.attempts ?? [],
      'trackId',
      getLatestListeningAttempt,
      save.scenarioListening,
    ],
    [
      'communication',
      COMMUNICATION_TRACKS,
      save.scenarioCommunication?.attempts ?? [],
      'trackId',
      getLatestCommunicationAttempt,
      save.scenarioCommunication,
    ],
    [
      'writing',
      WRITING_TASKS,
      save.scenarioWriting?.attempts ?? [],
      'taskId',
      getLatestWritingAttempt,
      save.scenarioWriting,
    ],
    [
      'assessment',
      STAGE_ASSESSMENTS,
      save.assessments?.attempts ?? [],
      'assessmentId',
      getLatestAssessmentAttempt,
      save.assessments,
    ],
  ];
  for (const [kind, catalogue, records, field, latest, progress] of families)
    for (const meta of catalogue) {
      const items = records
        .filter((record) => record[field] === meta.id && lastAt(record) <= now)
        .map((record) => rowOf(kind, meta, record));
      const current = latest(progress, meta.id, now),
        done = latestDone(items);
      for (const item of items)
        item.continuation =
          !item.completed &&
          item.record.id === current?.id &&
          (kind !== 'assessment' || item.record.answers.length > 0);
      if (done?.reasons.length) {
        const review =
          kind === 'assessment' ? getLatestAssessmentReview(save.assessments, done.record.id, now) : null;
        const cleared =
          review?.completed &&
          review.answers.every(
            (answer) => ASSESSMENT_ANSWER_KEYS[review.assessmentId][answer.questionId] === answer.optionId,
          );
        done.needsPractice = !cleared;
      }
      rows.push(...items);
    }
  for (const meta of STAGE_ASSESSMENTS)
    for (const record of save.assessments?.reviews ?? []) {
      if (record.assessmentId !== meta.id || lastAt(record) > now) continue;
      const row = rowOf('review', { ...meta, title: meta.title + ' · 错题复练' }, record);
      const current = getLatestAssessmentReview(save.assessments, record.sourceAttemptId, now);
      row.continuation = !record.completed && current?.id === record.id && record.answers.length > 0;
      rows.push(row);
    }
  rows.sort(order);
  const scoped = rows.filter(
    (row) =>
      (filters.stage === 'all' || row.stage === filters.stage) &&
      (filters.kind === 'all' || row.kind === filters.kind) &&
      (filters.period === 'all' ||
        scenarioDay(row.lastAt) >= scenarioDay(now - (Number(filters.period) - 1) * 86400000)) &&
      text(
        [
          row.title,
          row.groupTitle,
          DESK_KINDS[row.kind],
          ...row.reasons,
          row.record.firstText ?? '',
          row.record.revisedText ?? '',
        ].join(' '),
      ).includes(text(filters.query)),
  );
  const counts = {
    continue: scoped.filter((row) => row.continuation).length,
    practice: scoped.filter((row) => row.needsPractice).length,
    records: scoped.length,
  };
  const matching = scoped.filter(
    (row) =>
      filters.view === 'records' || (filters.view === 'continue' ? row.continuation : row.needsPractice),
  );
  if (filters.sort === 'oldest') matching.reverse();
  const pageCount = Math.max(1, Math.ceil(matching.length / 8)),
    page = Math.min(filters.page, pageCount);
  const plan = [];
  const selectedTargets = new Set();
  for (const row of [
    ...scoped.filter((row) => row.continuation),
    ...scoped.filter((row) => row.needsPractice),
  ]) {
    const target = (row.kind === 'review' ? 'assessment' : row.kind) + ':' + row.targetId;
    if (selectedTargets.has(target)) continue;
    selectedTargets.add(target);
    plan.push(row);
    if (plan.length === filters.size) break;
  }
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = scenarioDay(now - (6 - index) * 86400000),
      records = rows.filter((row) => scenarioDay(row.lastAt) === day);
    return { day, count: records.length, completed: records.filter((row) => row.completed).length };
  });
  const route = getScenarioRouteModel(save, {}, now);
  return {
    filters: { ...filters, page },
    rows,
    matching,
    items: matching.slice((page - 1) * 8, page * 8),
    page,
    pageCount,
    counts,
    plan,
    days,
    activeDays: days.filter((day) => day.count).length,
    weeklyCount: days.reduce((sum, day) => sum + day.count, 0),
    weeklyCompleted: days.reduce((sum, day) => sum + day.completed, 0),
    stages: route.stages.map((stage) => ({
      number: stage.number,
      title: stage.title,
      completed: stage.completedCount,
      total: stage.totalCount,
    })),
    completedActivities: route.completedCount,
    totalActivities: route.totalCount,
  };
}
export function getScenarioDeskPosition(row) {
  if (!row.continuation)
    return row.completed ? '这次记录已完成' : '较早的未完记录，可回看；续练以最新尝试为准';
  if (row.kind === 'review')
    return '已确认 ' + row.record.answers.length + ' / ' + row.record.questionIds.length + ' 道原错题';
  return getScenarioRoutePosition({ kind: row.kind, continuation: row.record });
}
export function resolveScenarioDeskRow(model, key, fingerprint) {
  return model.rows.find((row) => row.key === key && row.fingerprint === fingerprint) ?? null;
}
export function buildScenarioDeskExport(model, learnerName, now = Date.now()) {
  const lines = [
    '# 情境学习报告',
    '',
    '学习档案：' + String(learnerName ?? ''),
    '导出日期：' + scenarioDay(now) + '（Asia/Shanghai）',
    '学习路线完成记录：' + model.completedActivities + ' / ' + model.totalActivities,
    '七日保留记录：' +
      model.weeklyCount +
      ' 条；其中已完成 ' +
      model.weeklyCompleted +
      ' 条；有记录的日期 ' +
      model.activeDays +
      ' 天。',
    '七日统计按每条保留记录的最近活动日期归属，不代表全部操作次数或学习时长。',
    '',
    '## 当前查找范围',
    '阶段：' +
      (model.filters.stage === 'all' ? '全部阶段' : '阶段 ' + model.filters.stage) +
      '；类型：' +
      (DESK_KINDS[model.filters.kind] ?? '全部') +
      '；日期：' +
      { all: '全部保留日期', 7: '近七日', 30: '近三十日' }[model.filters.period] +
      '；视图：' +
      { continue: '待继续', practice: '待复练', records: '全部记录' }[model.filters.view] +
      '；顺序：' +
      (model.filters.sort === 'oldest' ? '最早活动在前' : '最近活动在前'),
    '查找：' + model.filters.query,
    '共 ' + model.matching.length + ' 条，导出包含全部匹配页。',
    '',
    ...model.stages.map(
      (stage) => '阶段 ' + stage.number + ' ' + stage.title + '：' + stage.completed + ' / ' + stage.total,
    ),
    '',
    '## 匹配记录',
  ];
  for (const row of model.matching) {
    lines.push(
      '',
      '### ' + DESK_KINDS[row.kind] + ' · ' + row.title,
      '阶段 ' + row.stage + '；最近活动 ' + scenarioDay(row.lastAt) + '；' + getScenarioDeskPosition(row),
      '原记录 ID：' + row.record.id,
      ...(row.score
        ? [
            '已确认答对 ' +
              row.score.correct +
              ' / ' +
              (row.score.answered ?? row.score.total) +
              '；本次共 ' +
              row.score.total +
              ' 项。',
          ]
        : []),
      ...row.reasons,
      ...(row.kind === 'writing'
        ? ['第一稿：', row.record.firstText, '修订稿：', row.record.revisedText || '尚未保存修订稿']
        : []),
    );
  }
  lines.push(
    '',
    '仅包含当前档案实际保留记录。更早明细可能已达到原模块保留上限。报告用于回看，完整档案迁移请使用备份。',
    '',
  );
  return lines.join('\n');
}
