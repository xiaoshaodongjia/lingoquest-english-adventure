import { getCourseDirectory } from './course-ui.js';
import { getUnitMetadata, UNIT_RECORD_INFO, resolveUnitStep } from './unit-content.js';

export const COURSE_REVIEW_PER_PAGE = 6;
const activityAt = (attempt) =>
  Math.max(attempt.startedAt, attempt.endedAt ?? 0, ...attempt.rounds.map((round) => round.lastAt));
const read = (input, key) => {
  try {
    return input && typeof input === 'object' && !Array.isArray(input)
      ? Object.getOwnPropertyDescriptor(input, key)?.value
      : undefined;
  } catch {
    return undefined;
  }
};

/** Only committed, retained observations count; the directory supplies the shared as-of boundary. */
export function getCourseReview(progress, unitId, options = {}) {
  const unit = getUnitMetadata(unitId);
  if (!unit) return null;
  const directory = getCourseDirectory(progress, { now: read(options, 'now') });
  const completion = directory.clean.completed[unitId] ?? null;
  const resume = directory.resumable.get(unitId) ?? null;
  const attempts = directory.clean.attempts
    .filter((attempt) => attempt.unitId === unitId && (attempt.rounds.length || attempt.shownWordIds.length))
    .map((attempt) => ({
      ...attempt,
      lastAt: activityAt(attempt),
      status: attempt.completed ? 'completed' : attempt.id === resume?.id ? 'resumable' : 'fragment',
    }));
  const selected =
    attempts.find((attempt) => attempt.id === read(options, 'attemptId')) ?? attempts[0] ?? null;
  return {
    id: unit.id,
    title: unit.title,
    type: unit.type,
    now: directory.now,
    completion,
    attempts,
    selected,
    resumeAttemptId: resume?.id ?? null,
    actionLabel: resume ? '继续学习' : completion ? '再完整练一次' : '开始学习',
    totalPages: unit.stepIds.length,
    totalActivities: unit.activityCount,
    totalWords: unit.wordIds.length,
    summary: selected
      ? {
          confirmedPages: selected.rounds.filter((round) => round.answered).length,
          answeredActivities: selected.rounds.filter((round) => round.kind !== 'teach' && round.answered)
            .length,
          shownWords: selected.shownWordIds.length,
          supportedActivities: selected.rounds.filter(
            (round) =>
              round.kind !== 'teach' && (round.hintCount || round.wrongOptionIds.length || round.retryCount),
          ).length,
        }
      : null,
  };
}

function supportOf(round) {
  return [
    round.hintCount && '查看过提示',
    round.wrongOptionIds.length && '曾尝试其他选项',
    round.retryCount && '调整过词块顺序',
    round.referenceCount && '看过参考说法',
    round.textRevealCount && '查看过文字',
    round.audioRequestedCount && '请求过朗读',
    round.clarificationCount && '请对方再说一次',
  ].filter(Boolean);
}

/** Resolve each authored branch before applying that page's confirmed choice. Never reconstruct input. */
export function getCourseReviewPage(model, content = null, page = 1) {
  if (!model) return null;
  const meta = getUnitMetadata(model.id);
  const attempt = model.selected;
  const rounds = new Map((attempt?.rounds ?? []).map((round) => [round.stepId, round]));
  const context = { ...meta.contextDefaults };
  const rows = [];
  for (const [index, stepId] of meta.stepIds.entries()) {
    const round = rounds.get(stepId);
    const step = content?.id === model.id ? resolveUnitStep(content, stepId, context) : null;
    const option = round?.answered ? step?.options?.find((item) => item.id === round.optionId) : null;
    if (round) {
      rows.push({
        stepId,
        pageNumber: index + 1,
        title: step?.title ?? UNIT_RECORD_INFO[stepId].title,
        kind: round.kind,
        answered: round.answered,
        responseKind: round.responseKind,
        selectedMeaning: option
          ? step.kind === 'review' && !/[a-z]/iu.test(option.english)
            ? option.english
            : option.translation
          : null,
        support: supportOf(round),
        lastAt: round.lastAt,
      });
    }
    if (round?.answered && round.optionId) {
      const savedOption = UNIT_RECORD_INFO[stepId].options.find(
        (item) =>
          item.id === round.optionId &&
          Object.entries(item.when).every(([key, value]) => context[key] === value),
      );
      if (savedOption) Object.assign(context, savedOption.effects);
    }
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / COURSE_REVIEW_PER_PAGE));
  const selectedPage = Number.isSafeInteger(page) && page >= 1 ? Math.min(page, pageCount) : 1;
  return {
    page: selectedPage,
    pageCount,
    total: rows.length,
    start: rows.length ? (selectedPage - 1) * COURSE_REVIEW_PER_PAGE + 1 : 0,
    end: Math.min(rows.length, selectedPage * COURSE_REVIEW_PER_PAGE),
    rows: rows.slice((selectedPage - 1) * COURSE_REVIEW_PER_PAGE, selectedPage * COURSE_REVIEW_PER_PAGE),
  };
}
