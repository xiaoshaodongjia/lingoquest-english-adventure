import {
  UNIT_CATALOGUE,
  UNIT_RECORD_INFO,
  UNIT_PACKAGE_URLS,
  COURSE_GROUPS,
  UNIT_WORD_LABELS,
  WORD_INDEX_URL,
} from './unit-catalogue.js';
import { validateUnitFormat } from './unit-format.js';

export { UNIT_CATALOGUE, UNIT_RECORD_INFO, COURSE_GROUPS, UNIT_WORD_LABELS, WORD_INDEX_URL };

const matching = (condition, context) =>
  !condition || Object.entries(condition).every(([key, value]) => context[key] === value);

export function getUnitMetadata(id) {
  return UNIT_CATALOGUE.find((unit) => unit.id === id) ?? null;
}

/** A string matcher recognizes authored examples, never all possible English. */
export function normalizeUnitAnswer(answer) {
  return typeof answer === 'string'
    ? answer
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[’‘ʼ＇`´]/gu, "'")
        .replace(/([\p{L}\p{N}])'(?=[\p{L}\p{N}])/gu, '$1')
        .replace(/\p{P}+/gu, ' ')
        .replace(/[\u200B-\u200D\uFEFF]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
    : '';
}

export function resolveUnitStep(unit, stepId, context = {}) {
  const base = unit?.steps?.find((step) => step.id === stepId);
  if (!base) return null;
  const chosen = base.cases?.find((item) => matching(item.when, context));
  return chosen ? { ...base, ...chosen, id: base.id, kind: base.kind } : { ...base };
}

export function recognizeUnitExpression(answer, step) {
  const normalized = normalizeUnitAnswer(answer);
  if (!normalized) return null;
  return (
    step?.options?.find(
      (option) =>
        option.acceptable &&
        [option.english, ...(option.accepted ?? [])].some(
          (example) => normalizeUnitAnswer(example) === normalized,
        ),
    ) ?? null
  );
}

export function validateUnitContent(value, expectedId = value?.id) {
  return validateUnitFormat(value, expectedId, UNIT_CATALOGUE, UNIT_RECORD_INFO);
}

export async function loadUnit(id, { fetchImpl = globalThis.fetch } = {}) {
  if (!getUnitMetadata(id) || typeof fetchImpl !== 'function') throw new Error('这个单元暂时无法打开。');
  const response = await fetchImpl(new URL(UNIT_PACKAGE_URLS[id].href), { cache: 'no-cache' });
  if (!response?.ok || typeof response.json !== 'function')
    throw new Error('单元内容暂时没有加载成功，请再试一次。');
  const content = await response.json();
  const checked = validateUnitContent(content, id);
  if (!checked.ok) throw new Error(`单元内容校验失败：${checked.errors[0]}`);
  return content;
}
