import { UNIT_CATALOGUE } from './unit-content.js';
import { getOrderedUnits, COURSE_THEME_LABELS } from './course-ui.js';
import {
  MAX_UNIT_REVIEW_WORDS,
  sanitizeUnitReviewProgress,
  getDueUnitWordReviews,
  getUnitReviewSummary,
} from './unit-review-state.js';

const units = getOrderedUnits(UNIT_CATALOGUE);
const byId = new Map(units.map((unit) => [unit.id, unit]));
const themes = new Set(units.map((unit) => unit.theme));
const wordSets = new Map(units.map((unit) => [unit.id, new Set(unit.wordIds)]));
const valueOf = (input, key) =>
  input && typeof input === 'object' && !Array.isArray(input)
    ? Object.getOwnPropertyDescriptor(input, key)?.value
    : undefined;
const viewTime = (now) =>
  typeof now === 'number' && Number.isFinite(now) && now >= 0 && now <= 8.64e15
    ? Math.floor(now)
    : Date.now();

export function normalizeUnitReviewScope(input) {
  const proposedTheme = valueOf(input, 'theme');
  const theme = themes.has(proposedTheme) ? proposedTheme : 'all';
  const proposedUnit = byId.get(valueOf(input, 'unitId'));
  return {
    theme,
    unitId: proposedUnit && (theme === 'all' || proposedUnit.theme === theme) ? proposedUnit.id : 'all',
  };
}

function scopeWords(scope) {
  if (scope.unitId !== 'all') return wordSets.get(scope.unitId);
  if (scope.theme === 'all') return null;
  return new Set(units.filter((unit) => unit.theme === scope.theme).flatMap((unit) => unit.wordIds));
}

function progressForScope(progress, scope) {
  const clean = sanitizeUnitReviewProgress(progress);
  const words = scopeWords(scope);
  if (!words) return clean;
  return {
    version: clean.version,
    items: Object.fromEntries(Object.entries(clean.items).filter(([id]) => words.has(id))),
    ...(clean.history ? { history: clean.history.filter((record) => words.has(record.wordId)) } : {}),
  };
}

/** Reuse the same canonical course membership for read-only schedules and word-library scopes. */
export function getUnitReviewProgressForScope(progress, input) {
  const read = (key) => {
    try {
      return valueOf(input, key);
    } catch {
      return undefined;
    }
  };
  return progressForScope(
    progress,
    normalizeUnitReviewScope({ theme: read('theme'), unitId: read('unitId') }),
  );
}

export function getUnitReviewScopeLabel(input) {
  const scope = normalizeUnitReviewScope(input);
  return scope.unitId !== 'all'
    ? byId.get(scope.unitId).title
    : scope.theme !== 'all'
      ? (COURSE_THEME_LABELS[scope.theme] ?? scope.theme)
      : '全部已安排词';
}

/** Filter canonical membership; the accepted enrollment source and the due order stay authoritative. */
export function getScopedDueUnitWordReviews(progress, now = Date.now(), options = {}) {
  const scope = normalizeUnitReviewScope(valueOf(options, 'scope'));
  return getDueUnitWordReviews(progressForScope(progress, scope), viewTime(now), {
    limit: valueOf(options, 'limit'),
  });
}

export function getUnitReviewScopeModel(progress, { now = Date.now(), scope: input } = {}) {
  const time = viewTime(now);
  const scope = normalizeUnitReviewScope(input);
  const clean = sanitizeUnitReviewProgress(progress);
  const enrolled = new Set(
    Object.entries(clean.items)
      .filter(([, entry]) => entry.introducedAt <= time)
      .map(([id]) => id),
  );
  const due = new Set(
    getDueUnitWordReviews(clean, time, { limit: MAX_UNIT_REVIEW_WORDS }).map((entry) => entry.wordId),
  );
  const counts = (ids) => ({
    enrolledCount: [...ids].filter((id) => enrolled.has(id)).length,
    dueCount: [...ids].filter((id) => due.has(id)).length,
  });
  const themeKeys = [
    ...Object.keys(COURSE_THEME_LABELS).filter((key) => themes.has(key)),
    ...[...themes].filter((key) => !Object.hasOwn(COURSE_THEME_LABELS, key)).sort(),
  ];
  const themeOptions = themeKeys.map((key) => ({
    id: key,
    title: COURSE_THEME_LABELS[key] ?? key,
    ...counts(new Set(units.filter((unit) => unit.theme === key).flatMap((unit) => unit.wordIds))),
  }));
  const courseOptions = units
    .filter((unit) => scope.theme === 'all' || unit.theme === scope.theme)
    .map((unit) => ({
      id: unit.id,
      title: unit.title,
      type: unit.type,
      ...counts(wordSets.get(unit.id)),
    }));
  const summary = getUnitReviewSummary(progressForScope(clean, scope), time);
  const label = getUnitReviewScopeLabel(scope);
  return { scope, label, summary, themeOptions, courseOptions };
}
