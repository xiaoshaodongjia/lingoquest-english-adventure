import { COURSE_GROUPS } from './unit-content.js';
import { getCourseDirectory, getOrderedUnits, COURSE_THEME_LABELS } from './course-ui.js';
import { normalizeCourseSearch } from './course-search.js';

export const COURSE_FOOTPRINTS_PER_PAGE = 5;
const filters = new Set(['all', 'started', 'resumable', 'completed', 'unstarted']);
function own(value, key) {
  try {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? Object.getOwnPropertyDescriptor(value, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
}
const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));

/** A read-only projection of the same saved facts and time boundary as the course directory. */
export function getCourseFootprints(progress, options = {}) {
  const inputQuery = own(options, 'query');
  const query = typeof inputQuery === 'string' ? inputQuery.slice(0, 100) : '';
  const directory = getCourseDirectory(progress, { query, now: own(options, 'now') });
  const ordered = getOrderedUnits();
  const matchedIds = new Set(directory.matches.map((unit) => unit.id));
  const units = ordered.map((unit) => {
    const completion = directory.clean.completed[unit.id] ?? null;
    const resume = directory.resumable.get(unit.id) ?? null;
    const latest = directory.clean.attempts.find(
      (attempt) => attempt.unitId === unit.id && (attempt.rounds.length || attempt.shownWordIds.length),
    );
    const unfinished = resume
      ? unit.stepIds.findIndex((id) => !resume.rounds.some((round) => round.stepId === id && round.answered))
      : -1;
    return {
      id: unit.id,
      title: unit.title,
      type: unit.type,
      theme: unit.theme,
      completed: Boolean(completion),
      resumable: Boolean(resume),
      hasRecords: Boolean(completion || latest),
      status: resume ? 'resumable' : completion ? 'completed' : 'unstarted',
      firstCompletedAt: completion?.firstCompletedAt ?? null,
      lastCompletedAt: completion?.lastCompletedAt ?? null,
      lastAt:
        completion || latest
          ? Math.max(completion?.lastCompletedAt ?? 0, latest ? activityAt(latest) : 0)
          : null,
      resumeAttemptId: resume?.id ?? null,
      resumePage: resume ? (unfinished < 0 ? unit.stepIds.length : unfinished + 1) : null,
      totalPages: unit.stepIds.length,
    };
  });
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const resumeOrder = [...directory.resumable.keys()];
  const allGroups = COURSE_GROUPS.map((source, order) => {
    const courses = source.unitIds.map((id) => byId.get(id)).filter(Boolean);
    const completedCount = courses.filter((unit) => unit.completed).length;
    const resumableCount = courses.filter((unit) => unit.resumable).length;
    const hasRecords = completedCount > 0 || resumableCount > 0;
    const completed = courses.length > 0 && completedCount === courses.length;
    const next =
      resumeOrder.map((id) => courses.find((unit) => unit.id === id)).find(Boolean) ||
      courses.find((unit) => !unit.completed) ||
      courses.at(-1) ||
      null;
    return {
      id: source.id,
      title: source.title,
      order,
      courses,
      completedCount,
      resumableCount,
      hasRecords,
      completed,
      unstarted: !hasRecords,
      lastAt: hasRecords ? Math.max(0, ...courses.map((unit) => unit.lastAt ?? 0)) : null,
      next,
    };
  });
  const filter = filters.has(own(options, 'filter')) ? own(options, 'filter') : 'all';
  const requestedTheme = own(options, 'theme');
  const theme =
    typeof requestedTheme === 'string' && Object.hasOwn(COURSE_THEME_LABELS, requestedTheme)
      ? requestedTheme
      : 'all';
  const sort = own(options, 'sort') === 'recent' ? 'recent' : 'author';
  const normalized = normalizeCourseSearch(query);
  const matches = allGroups.filter(
    (group) =>
      (theme === 'all' || group.courses.some((unit) => unit.theme === theme)) &&
      (!normalized ||
        normalizeCourseSearch(group.title).includes(normalized) ||
        group.courses.some((unit) => matchedIds.has(unit.id))) &&
      (filter === 'all' ||
        (filter === 'started' && group.hasRecords) ||
        (filter === 'resumable' && group.resumableCount > 0) ||
        (filter === 'completed' && group.completed) ||
        (filter === 'unstarted' && group.unstarted)),
  );
  if (sort === 'recent')
    matches.sort((left, right) => (right.lastAt ?? 0) - (left.lastAt ?? 0) || left.order - right.order);
  const pageCount = Math.max(1, Math.ceil(matches.length / COURSE_FOOTPRINTS_PER_PAGE));
  const requestedPage = own(options, 'page');
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, pageCount) : 1;
  return {
    now: directory.now,
    query,
    filter,
    theme,
    sort,
    page,
    pageCount,
    perPage: COURSE_FOOTPRINTS_PER_PAGE,
    groups: matches.slice((page - 1) * COURSE_FOOTPRINTS_PER_PAGE, page * COURSE_FOOTPRINTS_PER_PAGE),
    matches,
    allGroups,
    summary: {
      totalCourses: units.length,
      completedCourses: units.filter((unit) => unit.completed).length,
      resumableCourses: units.filter((unit) => unit.resumable).length,
      unstartedCourses: units.filter((unit) => unit.status === 'unstarted').length,
      totalGroups: allGroups.length,
      completedGroups: allGroups.filter((group) => group.completed).length,
      recordedGroups: allGroups.filter((group) => group.hasRecords).length,
    },
  };
}
