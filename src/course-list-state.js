import { UNIT_CATALOGUE } from './unit-content.js';

const units = [...UNIT_CATALOGUE].sort(
  (left, right) => left.order - right.order || left.id.localeCompare(right.id),
);
const knownIds = new Set(units.map((unit) => unit.id));
const MAX_REVISION = 1000000000;
const isRecord = (value) => {
  try {
    return (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      [Object.prototype, null].includes(Object.getPrototypeOf(value))
    );
  } catch {
    return false;
  }
};
const own = (value, key) => {
  try {
    return isRecord(value) ? Object.getOwnPropertyDescriptor(value, key)?.value : undefined;
  } catch {
    return undefined;
  }
};
const isId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const isTime = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
function entryOf(value, strict = false) {
  const entry = {
    id: own(value, 'id'),
    revision: own(value, 'revision'),
    selected: own(value, 'selected'),
    at: own(value, 'at'),
  };
  const valid =
    isId(entry.id) &&
    Number.isSafeInteger(entry.revision) &&
    entry.revision >= 1 &&
    entry.revision <= MAX_REVISION &&
    typeof entry.selected === 'boolean' &&
    isTime(entry.at);
  if (!valid) return null;
  const priority = own(value, 'priority');
  let descriptor;
  try {
    descriptor = Object.getOwnPropertyDescriptor(value, 'priority');
  } catch {
    return strict ? null : entry;
  }
  if (
    descriptor &&
    (!Object.hasOwn(descriptor, 'value') || typeof priority !== 'boolean' || (priority && !entry.selected))
  ) {
    if (strict) return null;
    return entry;
  }
  return priority === true ? { ...entry, priority: true } : entry;
}

export function createCourseList() {
  return { version: 1, items: {} };
}

/** Preferences only. Strict backup imports must not silently lose invalid selection or removal facts. */
export function sanitizeCourseList(value, requireComplete = false) {
  const clean = createCourseList();
  if (value === undefined) return clean;
  const invalid = () => {
    if (requireComplete) throw new RangeError('invalid-course-list');
    return clean;
  };
  const items = own(value, 'items');
  if (own(value, 'version') !== 1 || !isRecord(items)) return invalid();
  if (requireComplete) {
    const keys = Object.keys(items);
    if (keys.length > knownIds.size || keys.some((id) => !knownIds.has(id))) return invalid();
  }
  for (const unit of units) {
    if (requireComplete) {
      const descriptor = Object.getOwnPropertyDescriptor(items, unit.id);
      if (descriptor && (!Object.hasOwn(descriptor, 'value') || descriptor.value === undefined))
        return invalid();
    }
    const source = own(items, unit.id);
    if (source === undefined) continue;
    const entry = entryOf(source, requireComplete);
    if (entry) clean.items[unit.id] = entry;
    else if (requireComplete) return invalid();
  }
  return clean;
}

/** Per-course versions survive stale lesson/profile writes and device clock rollback. */
export function mergeCourseLists(left, right) {
  const a = sanitizeCourseList(left);
  const b = sanitizeCourseList(right);
  const clean = createCourseList();
  for (const unit of units) {
    const first = a.items[unit.id];
    const second = b.items[unit.id];
    if (!first && !second) continue;
    const compare =
      first && second
        ? first.revision - second.revision ||
          Number(!first.selected) - Number(!second.selected) ||
          Number(first.priority === true) - Number(second.priority === true) ||
          first.at - second.at ||
          (first.id < second.id ? -1 : first.id > second.id ? 1 : 0)
        : first
          ? 1
          : -1;
    clean.items[unit.id] = { ...(compare >= 0 ? first : second) };
  }
  return clean;
}

export function setCourseListed(value, change) {
  const list = sanitizeCourseList(value);
  const unitId = own(change, 'unitId');
  const selected = own(change, 'selected');
  const id = own(change, 'id');
  const at = own(change, 'at');
  if (!knownIds.has(unitId) || typeof selected !== 'boolean' || !isId(id) || !isTime(at))
    return { ok: false, list, error: 'invalid-change' };
  const previous = list.items[unitId];
  const expectedId = own(change, 'expectedId');
  if (expectedId !== undefined && expectedId !== (previous?.id ?? null)) {
    if (previous?.id === id && previous.selected === selected) return { ok: true, list, changed: false };
    return { ok: false, list, error: 'list-updated' };
  }
  if (previous?.id === id && previous.selected !== selected)
    return { ok: false, list, error: 'conflicting-change' };
  if ((previous?.selected ?? false) === selected) return { ok: true, list, changed: false };
  if (previous?.revision === MAX_REVISION) return { ok: false, list, error: 'revision-limit' };
  list.items[unitId] = {
    id,
    revision: (previous?.revision ?? 0) + 1,
    selected,
    at,
    ...(selected && previous?.priority === true ? { priority: true } : {}),
  };
  return { ok: true, list, changed: true };
}

/** Priority changes only apply to a still-selected course; they cannot recreate a removed choice. */
export function setCoursePrioritized(value, change) {
  const list = sanitizeCourseList(value);
  const unitId = own(change, 'unitId');
  const priority = own(change, 'priority');
  const id = own(change, 'id');
  const at = own(change, 'at');
  if (!knownIds.has(unitId) || typeof priority !== 'boolean' || !isId(id) || !isTime(at))
    return { ok: false, list, error: 'invalid-change' };
  const previous = list.items[unitId];
  if (!previous?.selected) return { ok: false, list, error: 'not-listed' };
  const expectedId = own(change, 'expectedId');
  if (expectedId !== undefined && expectedId !== previous.id) {
    if (previous.id === id && (previous.priority === true) === priority)
      return { ok: true, list, changed: false };
    return { ok: false, list, error: 'list-updated' };
  }
  if (previous.id === id && (previous.priority === true) !== priority)
    return { ok: false, list, error: 'conflicting-change' };
  if ((previous.priority === true) === priority) return { ok: true, list, changed: false };
  if (previous.revision === MAX_REVISION) return { ok: false, list, error: 'revision-limit' };
  list.items[unitId] = {
    id,
    revision: previous.revision + 1,
    selected: true,
    at,
    ...(priority ? { priority: true } : {}),
  };
  return { ok: true, list, changed: true };
}

export function getListedCourseIds(value, options = {}) {
  const list = sanitizeCourseList(value);
  if (!Object.keys(list.items).length) return [];
  const selected = units.filter((unit) => list.items[unit.id]?.selected === true);
  if (own(options, 'priorityFirst') === true)
    selected.sort(
      (left, right) =>
        Number(list.items[right.id].priority === true) - Number(list.items[left.id].priority === true) ||
        left.order - right.order,
    );
  return selected.map((unit) => unit.id);
}
