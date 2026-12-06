import { sanitizeCommunicationProgress, mergeCommunicationProgress } from './communication-state.js';
import { createUnitProgress, mergeUnitProgress, sanitizeUnitProgress } from './unit-state.js';
import { createCourseList, mergeCourseLists, sanitizeCourseList } from './course-list-state.js';
import {
  createWordPracticeProgress,
  mergeWordPracticeProgress,
  hasWordPracticeActivity,
  sanitizeWordPracticeProgress,
} from './word-practice-state.js';
import {
  createUnitReviewProgress,
  mergeUnitReviewProgress,
  sanitizeUnitReviewProgress,
} from './unit-review-state.js';
import { createSave, sanitizeSave } from './state.js';
import { sanitizeAssessmentProgress, mergeAssessmentProgress } from './assessment-state.js';
import { sanitizeWritingProgress, mergeWritingProgress } from './writing-state.js';
import { sanitizeListeningProgress, mergeListeningProgress } from './listening-state.js';
import {
  createConversationProgress,
  mergeConversationProgress,
  hasConversationActivity,
  sanitizeConversationProgress,
} from './conversation-state.js';
import {
  createFoundationProgress,
  mergeFoundationProgress,
  hasFoundationActivity,
  sanitizeFoundationProgress,
} from './foundation-state.js';

export const PROFILES_STORAGE_KEY = 'lingoquest-profiles-v1';
export const MAX_BACKUP_BYTES = 8 * 1024 * 1024;

const MAX_PROFILES = 5;
const AVATARS = new Set(['compass', 'leaf', 'book', 'cup', 'star']);
const MAX_TIMESTAMP = 8.64e15;
// Five learners can each retain 50 complete unit, conversation and foundation runs.
const MAX_COPY_NODES = 400000;
const DEFAULT_NAME = '我的探险档案';
const DEFAULT_AVATAR = 'compass';
let sequence = 0;

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
function isPlainRecord(value) {
  try {
    return isRecord(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
  } catch {
    return false;
  }
}
function ownValue(value, key) {
  try {
    return isPlainRecord(value) ? Object.getOwnPropertyDescriptor(value, key)?.value : undefined;
  } catch {
    return undefined;
  }
}
const isTimestamp = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_TIMESTAMP;
const clockTime = (value) => (isTimestamp(value) ? Math.floor(value) : Date.now());
const safeId = (value) =>
  typeof value === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);

/** Copy plain data properties without calling accessors, constructors, or toJSON. */
function dataCopy(input, requireComplete = false) {
  const visited = new WeakSet();
  let nodes = 0;
  function copy(value, depth = 0) {
    nodes += 1;
    if (nodes > MAX_COPY_NODES || depth > 40) {
      if (requireComplete) throw new RangeError('data-limit');
      return null;
    }
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'object') return null;
    if (visited.has(value)) return null;
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return null;
    visited.add(value);
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (Array.isArray(value)) {
      if (requireComplete && descriptors.length?.value > 10000) throw new RangeError('data-limit');
      const length = Math.min(descriptors.length?.value ?? 0, 10000);
      const output = [];
      for (let index = 0; index < length; index += 1) {
        const descriptor = descriptors[index];
        output.push(
          descriptor && Object.hasOwn(descriptor, 'value') ? copy(descriptor.value, depth + 1) : null,
        );
      }
      visited.delete(value);
      return output;
    }
    const output = Object.create(null);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (
        !descriptor.enumerable ||
        !Object.hasOwn(descriptor, 'value') ||
        ['constructor', 'prototype', '__proto__'].includes(key)
      )
        continue;
      output[key] = copy(descriptor.value, depth + 1);
    }
    visited.delete(value);
    return output;
  }
  return copy(input);
}

function normalizedName(value) {
  return typeof value === 'string'
    ? value
        .replace(/[\u0000-\u001F\u007F]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
    : '';
}

function profileName(value, fallback = DEFAULT_NAME) {
  return Array.from(normalizedName(value)).slice(0, 20).join('') || fallback;
}

function idEntropy() {
  const cryptography = globalThis.crypto;
  try {
    if (typeof cryptography?.randomUUID === 'function') {
      const token = cryptography.randomUUID().replace(/-/gu, '').toLowerCase();
      if (/^[0-9a-f]{32}$/u.test(token)) return token;
    }
  } catch {
    /* Older or restricted contexts can still use getRandomValues. */
  }
  try {
    if (typeof cryptography?.getRandomValues === 'function') {
      const values = new Uint32Array(4);
      cryptography.getRandomValues(values);
      return Array.from(values, (value) => value.toString(16).padStart(8, '0')).join('');
    }
  } catch {
    /* Retain a compatible fallback for browsers without Web Crypto. */
  }
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) || '0';
}

function newId(now, used) {
  let id;
  do {
    sequence += 1;
    id = `profile-${clockTime(now).toString(36)}-${idEntropy()}${sequence.toString(36)}`;
  } while (used.has(id));
  used.add(id);
  return id;
}

function isSingleSave(value) {
  return (
    isRecord(value) &&
    value.version === 1 &&
    (isRecord(value.profile) || isRecord(value.completed) || isRecord(value.reviews))
  );
}

function isSingleSaveSource(value) {
  return (
    isPlainRecord(value) &&
    ownValue(value, 'version') === 1 &&
    ['profile', 'completed', 'reviews'].some((key) => isPlainRecord(ownValue(value, key)))
  );
}

// Copy identities once; each save validates its own fields and histories below.
function profileBundleData(value) {
  try {
    if (!isPlainRecord(value)) return null;
    const entries = ownValue(value, 'profiles');
    if (!Array.isArray(entries)) return null;
    const descriptors = Object.getOwnPropertyDescriptors(entries);
    const profiles = [];
    for (let index = 0; index < Math.min(descriptors.length?.value ?? 0, 10000); index += 1) {
      const entry = descriptors[index]?.value;
      profiles.push(
        isPlainRecord(entry)
          ? Object.fromEntries(
              ['id', 'name', 'avatar', 'createdAt', 'save'].map((key) => [key, ownValue(entry, key)]),
            )
          : null,
      );
    }
    return { version: ownValue(value, 'version'), activeId: ownValue(value, 'activeId'), profiles };
  } catch {
    return null;
  }
}

function cleanProfiles(entries, lessonIds, fallbackTime = 0, limit = MAX_PROFILES) {
  const reserved = new Set(
    entries
      .filter(isRecord)
      .map((profile) => profile.id)
      .filter(safeId),
  );
  const assigned = new Set();
  const profiles = [];
  for (const entry of entries) {
    if (profiles.length >= limit) break;
    if (!isRecord(entry)) continue;
    const id =
      safeId(entry.id) && !assigned.has(entry.id)
        ? entry.id
        : newId(fallbackTime, new Set([...reserved, ...assigned]));
    assigned.add(id);
    reserved.add(id);
    profiles.push({
      id,
      name: profileName(entry.name, `探险档案 ${profiles.length + 1}`),
      avatar: AVATARS.has(entry.avatar) ? entry.avatar : 'compass',
      createdAt: isTimestamp(entry.createdAt) ? entry.createdAt : fallbackTime,
      save: sanitizeSave(entry.save, lessonIds),
    });
  }
  return profiles;
}

export function createProfiles(legacySave, now = Date.now()) {
  const time = clockTime(now);
  const id = newId(time, new Set());
  return {
    version: 1,
    activeId: id,
    profiles: [
      {
        id,
        name: DEFAULT_NAME,
        avatar: DEFAULT_AVATAR,
        createdAt: time,
        save: sanitizeSave(legacySave),
      },
    ],
  };
}

export function sanitizeProfiles(value, lessonIds = []) {
  const data = profileBundleData(value);
  if (!data) {
    return createProfiles(isSingleSaveSource(value) ? sanitizeSave(value, lessonIds) : createSave());
  }
  const profiles = cleanProfiles(data.profiles, lessonIds);
  if (!profiles.length) return createProfiles(createSave());
  return {
    version: 1,
    activeId: profiles.some((profile) => profile.id === data.activeId) ? data.activeId : profiles[0].id,
    profiles,
  };
}

export function getActiveProfile(bundle) {
  const data = profileBundleData(bundle);
  if (!data) return sanitizeProfiles(bundle).profiles[0];
  const sources = data.profiles.filter(isRecord);
  const profiles = cleanProfiles(
    sources.map((profile) => ({ ...profile, save: null })),
    [],
  );
  if (!profiles.length) return createProfiles(createSave()).profiles[0];
  const index = Math.max(
    0,
    profiles.findIndex((profile) => profile.id === data.activeId),
  );
  return { ...profiles[index], save: sanitizeSave(sources[index].save) };
}

const operation = (bundle, ok, error = null, profileId = null) => ({ ok, bundle, error, profileId });

export function createProfile(bundle, options = {}, now = Date.now()) {
  const clean = sanitizeProfiles(bundle);
  if (clean.profiles.length >= MAX_PROFILES) return operation(clean, false, 'capacity');
  const settings = dataCopy(options);
  if (!isRecord(settings) || (settings.name != null && typeof settings.name !== 'string')) {
    return operation(clean, false, 'invalid-profile');
  }
  const time = clockTime(now);
  const id = newId(time, new Set(clean.profiles.map((profile) => profile.id)));
  const profile = {
    id,
    name: profileName(settings.name, `探险档案 ${clean.profiles.length + 1}`),
    avatar: AVATARS.has(settings.avatar) ? settings.avatar : 'compass',
    createdAt: time,
    save: createSave(),
  };
  return operation({ ...clean, activeId: id, profiles: [...clean.profiles, profile] }, true, null, id);
}

export function switchProfile(bundle, id) {
  const clean = sanitizeProfiles(bundle);
  if (!clean.profiles.some((profile) => profile.id === id)) return operation(clean, false, 'not-found');
  return operation({ ...clean, activeId: id }, true, null, id);
}

/** Edit identity only; preferences and every learner's progress stay detached. */
export function editProfile(bundle, id, options = {}) {
  const clean = sanitizeProfiles(bundle);
  const existing = clean.profiles.find((profile) => profile.id === id);
  if (!existing) return operation(clean, false, 'not-found');
  const settings = dataCopy(options);
  if (!isRecord(settings) || (!Object.hasOwn(settings, 'name') && !Object.hasOwn(settings, 'avatar'))) {
    return operation(clean, false, 'invalid-profile');
  }
  const name = Object.hasOwn(settings, 'name') ? normalizedName(settings.name) : existing.name;
  const avatar = Object.hasOwn(settings, 'avatar') ? settings.avatar : existing.avatar;
  if (!name || Array.from(name).length > 20 || !AVATARS.has(avatar)) {
    return operation(clean, false, 'invalid-profile');
  }
  const profiles = clean.profiles.map((profile) =>
    profile.id === id ? { ...profile, name, avatar } : profile,
  );
  return operation({ ...clean, profiles }, true, null, id);
}

export function updateActiveSave(bundle, save) {
  const clean = sanitizeProfiles(bundle);
  if (
    !isSingleSaveSource(save) ||
    !['profile', 'completed', 'reviews'].every((key) => isPlainRecord(ownValue(save, key)))
  ) {
    return operation(clean, false, 'invalid-profile');
  }
  const profiles = clean.profiles.map((profile) =>
    profile.id === clean.activeId ? { ...profile, save: sanitizeSave(save) } : profile,
  );
  return operation({ ...clean, profiles }, true, null, clean.activeId);
}

/** Merge one learner's real records while keeping this page's preferences. */
export function mergeSavedProgress(latestSave, currentSave, lessonIds = []) {
  const latest = sanitizeSave(latestSave, lessonIds);
  const current = sanitizeSave(currentSave, lessonIds);
  const completed = {};
  const reviews = {};
  const warmups = {};

  for (const id of new Set([...Object.keys(latest.completed), ...Object.keys(current.completed)])) {
    const savedCompletion = Object.hasOwn(latest.completed, id) ? latest.completed[id] : null;
    const pageCompletion = Object.hasOwn(current.completed, id) ? current.completed[id] : null;
    const records = [savedCompletion, pageCompletion].filter(Boolean);
    const stars = Math.max(...records.map((record) => record.stars));
    completed[id] = {
      stars,
      bestStars: stars,
      completedAt: Math.min(...records.map((record) => record.completedAt)),
      lastCompletedAt: Math.max(...records.map((record) => record.lastCompletedAt)),
      lastPlayedAt: Math.max(...records.map((record) => record.lastPlayedAt)),
    };
    const savedReview = savedCompletion ? latest.reviews[id] : null;
    const pageReview = pageCompletion ? current.reviews[id] : null;
    // Equal review timestamps keep the stored schedule instead of a stale page's schedule.
    const schedule = !savedReview
      ? pageReview
      : !pageReview
        ? savedReview
        : (savedReview.lastReviewedAt ?? -1) >= (pageReview.lastReviewedAt ?? -1)
          ? savedReview
          : pageReview;
    reviews[id] = {
      ...schedule,
      successfulReviews: Math.max(savedReview?.successfulReviews ?? 0, pageReview?.successfulReviews ?? 0),
    };
  }

  for (const id of new Set([...Object.keys(latest.warmups), ...Object.keys(current.warmups)])) {
    const records = [latest.warmups[id], current.warmups[id]].filter(Boolean);
    warmups[id] = {
      completedAt: Math.min(...records.map((record) => record.completedAt)),
      lastPlayedAt: Math.max(...records.map((record) => record.lastPlayedAt)),
    };
  }

  const currentPlan = current.dailyPlan;
  const latestPlan = latest.dailyPlan;
  const dailyPlan =
    currentPlan && (!latestPlan || currentPlan.date >= latestPlan.date) ? currentPlan : latestPlan;
  const merged = {
    ...current,
    completed,
    reviews,
    warmups,
    conversations: mergeConversationProgress(latest.conversations, current.conversations),
    foundations: mergeFoundationProgress(latest.foundations, current.foundations),
    units: mergeUnitProgress(latest.units, current.units),
    unitReviews: mergeUnitReviewProgress(latest.unitReviews, current.unitReviews),
    courseList: mergeCourseLists(latest.courseList, current.courseList),
    wordPractice: mergeWordPracticeProgress(latest.wordPractice, current.wordPractice),
    assessments: mergeAssessmentProgress(latest.assessments, current.assessments),
    scenarioWriting: mergeWritingProgress(latest.scenarioWriting, current.scenarioWriting),
    scenarioListening: mergeListeningProgress(latest.scenarioListening, current.scenarioListening),
    scenarioCommunication: mergeCommunicationProgress(
      latest.scenarioCommunication,
      current.scenarioCommunication,
    ),
  };
  if (dailyPlan) merged.dailyPlan = dailyPlan;
  else delete merged.dailyPlan;
  // A target may become obsolete after another page's completion; revalidate against the union.
  return sanitizeSave(merged, lessonIds);
}

function sameData(left, right) {
  if (left === right) return true;
  if (
    left === null ||
    right === null ||
    typeof left !== 'object' ||
    typeof right !== 'object' ||
    Array.isArray(left) !== Array.isArray(right)
  )
    return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameData(left[key], right[key]))
  );
}

/** Apply an explicit profile operation to the newest stored bundle, without stale overwrites. */
export function mergeProfileChanges(latestBundle, baseBundle, nextBundle, lessonIds = []) {
  const latest = sanitizeProfiles(latestBundle, lessonIds);
  const baseData = profileBundleData(baseBundle);
  const nextData = profileBundleData(nextBundle);
  const failed = (error) => ({ ok: false, bundle: latest, error });
  if (isRecord(nextData) && Array.isArray(nextData.profiles) && nextData.profiles.length > MAX_PROFILES) {
    return failed('capacity');
  }
  const validBundle = (data) =>
    isRecord(data) &&
    data.version === 1 &&
    Array.isArray(data.profiles) &&
    data.profiles.length > 0 &&
    data.profiles.length <= MAX_PROFILES &&
    data.profiles.every(
      (profile) => isRecord(profile) && safeId(profile.id) && isSingleSaveSource(profile.save),
    ) &&
    new Set(data.profiles.map((profile) => profile.id)).size === data.profiles.length;
  if (!validBundle(baseData) || !validBundle(nextData)) return failed('invalid-profile');
  const base = sanitizeProfiles(baseData, lessonIds);
  const next = sanitizeProfiles(nextData, lessonIds);
  const before = new Map(base.profiles.map((profile) => [profile.id, profile]));
  const after = new Map(next.profiles.map((profile) => [profile.id, profile]));
  const stored = new Map(latest.profiles.map((profile) => [profile.id, profile]));
  const activeId = nextData.activeId;
  if (!after.has(activeId)) return failed('not-found');
  const removed = new Set(
    base.profiles.filter((profile) => !after.has(profile.id)).map((profile) => profile.id),
  );
  const additions = next.profiles.filter((profile) => !before.has(profile.id));
  if (additions.some((profile) => stored.has(profile.id))) return failed('conflict');

  // Restoring replaces one initial empty placeholder; a queued restore cannot delete newer learning.
  if (
    canRestoreBackup(base) &&
    removed.size === 1 &&
    additions.length === next.profiles.length &&
    (!canRestoreBackup(latest) || latest.profiles[0].id !== base.profiles[0].id)
  )
    return failed('not-empty');
  for (const profile of base.profiles) {
    const changed = after.get(profile.id);
    if (
      changed &&
      !stored.has(profile.id) &&
      (changed.name !== profile.name || changed.avatar !== profile.avatar)
    ) {
      return failed('not-found');
    }
  }

  const profiles = latest.profiles
    .filter((profile) => !removed.has(profile.id))
    .map((profile) => {
      const previous = before.get(profile.id);
      const requested = after.get(profile.id);
      if (!previous || !requested) return profile;
      const identity = {
        name: requested.name !== previous.name ? requested.name : profile.name,
        avatar: requested.avatar !== previous.avatar ? requested.avatar : profile.avatar,
      };
      let save = profile.save;
      if (!sameData(previous.save, requested.save)) {
        save = mergeSavedProgress(profile.save, requested.save, lessonIds);
        save.profile = { ...profile.save.profile };
        for (const key of Object.keys(requested.save.profile)) {
          if (requested.save.profile[key] !== previous.save.profile[key])
            save.profile[key] = requested.save.profile[key];
        }
        save.recentLessonId =
          requested.save.recentLessonId !== previous.save.recentLessonId
            ? requested.save.recentLessonId
            : profile.save.recentLessonId;
        if (sameData(previous.save.dailyPlan, requested.save.dailyPlan)) {
          if (profile.save.dailyPlan) save.dailyPlan = profile.save.dailyPlan;
          else delete save.dailyPlan;
        }
        save = sanitizeSave(save, lessonIds);
      }
      return { ...profile, ...identity, save };
    });
  profiles.push(...additions);
  if (!profiles.some((profile) => profile.id === activeId)) return failed('not-found');
  if (profiles.length > MAX_PROFILES) return failed('capacity');
  return { ok: true, bundle: { ...latest, activeId, profiles }, error: null };
}

export function deleteProfile(bundle, id) {
  const clean = sanitizeProfiles(bundle);
  if (!clean.profiles.some((profile) => profile.id === id)) return operation(clean, false, 'not-found');
  if (clean.profiles.length === 1) return operation(clean, false, 'last-profile');
  const profiles = clean.profiles.filter((profile) => profile.id !== id);
  const activeId = clean.activeId === id ? profiles[0].id : clean.activeId;
  return operation({ ...clean, activeId, profiles }, true, null, id);
}

export function createBackup(bundle, now = Date.now()) {
  const clean = sanitizeProfiles(bundle);
  return {
    type: 'lingoquest-backup',
    version: 1,
    exportedAt: clockTime(now),
    profiles: clean.profiles,
  };
}

/** Keep complete exports importable without trimming records to fit indentation. */
export function serializeBackup(bundle, now = Date.now()) {
  const backup = createBackup(bundle, now);
  const readable = JSON.stringify(backup, null, 2);
  const bytes = (value) => new TextEncoder().encode(value).byteLength;
  if (bytes(readable) <= MAX_BACKUP_BYTES) return readable;
  const compact = JSON.stringify(backup);
  if (bytes(compact) > MAX_BACKUP_BYTES) throw new RangeError('backup-too-large');
  return compact;
}

const parsedResult = (ok, source = null, profiles = [], error = null) => ({ ok, source, profiles, error });

// Import must reject an incomplete copy at every history boundary before showing success.
function backupDataCopy(input) {
  const data = dataCopy(input, true);
  const saves = isSingleSave(data)
    ? [data]
    : isRecord(data) && Array.isArray(data.profiles)
      ? data.profiles.filter(isRecord).map((profile) => profile.save)
      : [];
  for (const save of saves.filter(isRecord)) {
    sanitizeUnitProgress(save.units, true);
    sanitizeUnitReviewProgress(save.unitReviews, true);
    sanitizeCourseList(save.courseList, true);
    sanitizeConversationProgress(save.conversations, true);
    sanitizeFoundationProgress(save.foundations, true);
    sanitizeWordPracticeProgress(save.wordPractice, true);
    sanitizeAssessmentProgress(save.assessments, true);
    sanitizeWritingProgress(save.scenarioWriting, true);
    sanitizeListeningProgress(save.scenarioListening, true);
    sanitizeCommunicationProgress(save.scenarioCommunication, true);
  }
  return data;
}

export function parseBackup(value, lessonIds = []) {
  let input = value;
  if (typeof value === 'string') {
    if (value.length > MAX_BACKUP_BYTES || new TextEncoder().encode(value).byteLength > MAX_BACKUP_BYTES)
      return parsedResult(false, null, [], 'too-large');
    try {
      input = JSON.parse(value.replace(/^\uFEFF/u, ''));
    } catch {
      return parsedResult(false, null, [], 'invalid-json');
    }
  }
  let data;
  try {
    data = backupDataCopy(input);
  } catch {
    return parsedResult(false, null, [], 'invalid-backup');
  }
  if (isRecord(data) && data.type === 'lingoquest-backup') {
    if (data.version !== 1 || !Array.isArray(data.profiles))
      return parsedResult(false, null, [], 'invalid-backup');
    if (data.profiles.length === 0) return parsedResult(false, null, [], 'empty-backup');
    if (data.profiles.length > MAX_PROFILES) return parsedResult(false, null, [], 'capacity');
    if (!data.profiles.every((profile) => isRecord(profile) && isSingleSave(profile.save))) {
      return parsedResult(false, null, [], 'invalid-backup');
    }
    const profiles = cleanProfiles(
      data.profiles,
      lessonIds,
      isTimestamp(data.exportedAt) ? data.exportedAt : 0,
    );
    return parsedResult(true, 'backup', profiles);
  }
  if (isSingleSave(data)) {
    return parsedResult(true, 'legacy', [
      {
        id: 'legacy-preview',
        name: '导入的旧进度',
        avatar: 'compass',
        createdAt: 0,
        save: sanitizeSave(data, lessonIds),
      },
    ]);
  }
  return parsedResult(false, null, [], 'unsupported');
}

export function importBackup(bundle, parsed, now = Date.now()) {
  const clean = sanitizeProfiles(bundle);
  let data;
  try {
    data = backupDataCopy(parsed);
  } catch {
    return { ok: false, bundle: clean, error: 'invalid-backup', importedIds: [] };
  }
  if (
    !isRecord(data) ||
    data.ok !== true ||
    !['backup', 'legacy'].includes(data.source) ||
    !Array.isArray(data.profiles) ||
    !data.profiles.length ||
    !data.profiles.every((profile) => isRecord(profile) && isSingleSave(profile.save))
  ) {
    return { ok: false, bundle: clean, error: 'invalid-backup', importedIds: [] };
  }
  if (clean.profiles.length + data.profiles.length > MAX_PROFILES) {
    return { ok: false, bundle: clean, error: 'capacity', importedIds: [] };
  }
  const time = clockTime(now);
  const used = new Set([
    ...clean.profiles.map((profile) => profile.id),
    ...data.profiles.map((profile) => profile.id).filter((id) => typeof id === 'string'),
  ]);
  const additions = data.profiles.map((profile, index) => ({
    id: newId(time, used),
    name: profileName(profile.name, `导入档案 ${index + 1}`),
    avatar: AVATARS.has(profile.avatar) ? profile.avatar : 'compass',
    createdAt: time,
    save: sanitizeSave(profile.save),
  }));
  return {
    ok: true,
    bundle: { ...clean, profiles: [...clean.profiles, ...additions] },
    error: null,
    importedIds: additions.map((profile) => profile.id),
  };
}

/** A generated daily suggestion is not learning history; custom data is preserved. */
export function canRestoreBackup(bundle) {
  const data = dataCopy(bundle);
  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.profiles) || data.profiles.length !== 1)
    return false;
  const profile = data.profiles[0];
  if (
    !isRecord(profile) ||
    !safeId(profile.id) ||
    data.activeId !== profile.id ||
    profile.name !== DEFAULT_NAME ||
    profile.avatar !== DEFAULT_AVATAR
  )
    return false;
  const save = profile.save;
  const defaults = createSave();
  if (
    !isRecord(save) ||
    save.version !== defaults.version ||
    !isRecord(save.profile) ||
    Object.keys(save.profile).some((key) => !Object.hasOwn(defaults.profile, key)) ||
    !Object.entries(defaults.profile).every(([key, value]) =>
      key === 'speechSpeed' && !Object.hasOwn(save.profile, key) ? true : save.profile[key] === value,
    ) ||
    save.recentLessonId !== null
  )
    return false;
  if (
    !['completed', 'reviews', 'warmups'].every(
      (key) => isRecord(save[key]) && Object.keys(save[key]).length === 0,
    )
  )
    return false;
  if (
    Object.hasOwn(save, 'conversations') &&
    (hasConversationActivity(save.conversations) ||
      !sameData(save.conversations, createConversationProgress()))
  )
    return false;
  if (
    Object.hasOwn(save, 'foundations') &&
    (hasFoundationActivity(save.foundations) || !sameData(save.foundations, createFoundationProgress()))
  )
    return false;
  if (Object.hasOwn(save, 'units') && !sameData(save.units, createUnitProgress())) return false;
  if (Object.hasOwn(save, 'unitReviews') && !sameData(save.unitReviews, createUnitReviewProgress()))
    return false;
  if (Object.hasOwn(save, 'courseList') && !sameData(save.courseList, createCourseList())) return false;
  if (
    Object.hasOwn(save, 'wordPractice') &&
    (hasWordPracticeActivity(save.wordPractice) || !sameData(save.wordPractice, createWordPracticeProgress()))
  )
    return false;
  return Object.keys(save).every((key) => Object.hasOwn(defaults, key) || key === 'dailyPlan');
}

/** Restore a complete backup on a fresh device, replacing only its empty placeholder. */
export function restoreBackup(bundle, parsed, now = Date.now()) {
  const clean = sanitizeProfiles(bundle);
  let data;
  try {
    data = backupDataCopy(parsed);
  } catch {
    return { ok: false, bundle: clean, error: 'invalid-backup', importedIds: [] };
  }
  if (
    !isRecord(data) ||
    data.ok !== true ||
    !['backup', 'legacy'].includes(data.source) ||
    !Array.isArray(data.profiles) ||
    !data.profiles.length ||
    !data.profiles.every((profile) => isRecord(profile) && isSingleSave(profile.save))
  ) {
    return { ok: false, bundle: clean, error: 'invalid-backup', importedIds: [] };
  }
  if (data.profiles.length > MAX_PROFILES)
    return { ok: false, bundle: clean, error: 'capacity', importedIds: [] };
  if (!canRestoreBackup(bundle)) return { ok: false, bundle: clean, error: 'not-empty', importedIds: [] };
  const time = clockTime(now);
  const used = new Set([
    ...clean.profiles.map((profile) => profile.id),
    ...data.profiles.map((profile) => profile.id).filter((id) => typeof id === 'string'),
  ]);
  const profiles = data.profiles.map((profile, index) => ({
    id: newId(time, used),
    name: profileName(profile.name, '导入档案 ' + (index + 1)),
    avatar: AVATARS.has(profile.avatar) ? profile.avatar : DEFAULT_AVATAR,
    createdAt: time,
    save: sanitizeSave(profile.save),
  }));
  return {
    ok: true,
    bundle: { version: 1, activeId: profiles[0].id, profiles },
    error: null,
    importedIds: profiles.map((profile) => profile.id),
  };
}
