import { getCourseDirectory, getOrderedUnits, COURSE_THEME_LABELS } from './course-ui.js';
import { sanitizeCourseList } from './course-list-state.js';

export const STUDY_LIST_PER_PAGE = 10;
const value = (input, key) => {
  try {
    return input && typeof input === 'object'
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};

/** Selection and priority are preferences; completion and resume are projections of saved course facts. */
export function getStudyListModel(list, progress, options = {}) {
  const query = typeof value(options, 'query') === 'string' ? value(options, 'query').slice(0, 100) : '';
  const directory = getCourseDirectory(progress, { query, now: value(options, 'now') });
  const clean = sanitizeCourseList(list);
  const matched = new Set(directory.matches.map((unit) => unit.id));
  const all = getOrderedUnits()
    .filter((unit) => clean.items[unit.id]?.selected)
    .map((unit) => {
      const completed = Boolean(directory.clean.completed[unit.id]);
      const resume = directory.resumable.get(unit.id);
      const answered = resume?.rounds.filter((round) => round.kind !== 'teach' && round.answered).length ?? 0;
      return {
        id: unit.id,
        title: unit.title,
        theme: unit.theme,
        type: unit.type,
        order: unit.order,
        priority: clean.items[unit.id].priority === true,
        preferenceAt: clean.items[unit.id].at,
        completed,
        resumable: Boolean(resume),
        hasRecords: Boolean(
          directory.clean.completed[unit.id] ||
          directory.clean.attempts.some(
            (attempt) => attempt.unitId === unit.id && (attempt.rounds.length || attempt.shownWordIds.length),
          ),
        ),
        actionLabel: resume ? '继续这个单元' : completed ? '再完整练一次' : '开始这个单元',
        progressText: resume
          ? `已完成 ${answered} / ${unit.activityCount} 项活动，可以从上次进度继续。`
          : completed
            ? '这份档案已有完整完成记录，也可以再练一次。'
            : '这份档案还没有这个单元的完整完成记录。',
      };
    });
  const requestedTheme = value(options, 'theme');
  const theme =
    typeof requestedTheme === 'string' && Object.hasOwn(COURSE_THEME_LABELS, requestedTheme)
      ? requestedTheme
      : 'all';
  const priorityOnly = value(options, 'priorityOnly') === true;
  const status = ['resumable', 'completed', 'unstarted'].includes(value(options, 'status'))
    ? value(options, 'status')
    : 'all';
  const sort = ['author', 'recent'].includes(value(options, 'sort')) ? value(options, 'sort') : 'priority';
  const matches = all.filter(
    (unit) =>
      matched.has(unit.id) &&
      (theme === 'all' || unit.theme === theme) &&
      (!priorityOnly || unit.priority) &&
      (status === 'all' ||
        (status === 'resumable' && unit.resumable) ||
        (status === 'completed' && unit.completed) ||
        (status === 'unstarted' && !unit.completed && !unit.resumable)),
  );
  matches.sort(
    (left, right) =>
      (sort === 'priority'
        ? Number(right.priority) - Number(left.priority)
        : sort === 'recent'
          ? right.preferenceAt - left.preferenceAt
          : 0) || left.order - right.order,
  );
  const pageCount = Math.max(1, Math.ceil(matches.length / STUDY_LIST_PER_PAGE));
  const requestedPage = value(options, 'page');
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(pageCount, requestedPage) : 1;
  return {
    query,
    theme,
    priorityOnly,
    status,
    sort,
    now: directory.now,
    page,
    pageCount,
    all,
    matches,
    items: matches.slice((page - 1) * STUDY_LIST_PER_PAGE, page * STUDY_LIST_PER_PAGE),
    summary: {
      selected: all.length,
      priority: all.filter((unit) => unit.priority).length,
      completed: all.filter((unit) => unit.completed).length,
      resumable: all.filter((unit) => unit.resumable).length,
    },
  };
}
