import { normalizeAnswer } from './state.js';

/** Curated alternatives describe wording; they never infer whether an unlisted answer is wrong. */
export function getExpressionExamples(step, limit = 3) {
  const maximum = Number.isInteger(limit) ? Math.max(1, Math.min(5, limit)) : 3;
  const reference = typeof step?.reference === 'string' ? step.reference : '';
  const accepted = Array.isArray(step?.accepted) ? step.accepted : [];
  const seen = new Set();
  return [reference, ...accepted]
    .filter((value) => {
      if (typeof value !== 'string' || !value.trim()) return false;
      const key = normalizeAnswer(value);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, maximum);
}
