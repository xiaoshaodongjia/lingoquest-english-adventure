import { renderHomePage } from './home-ui.js';
import { createScenarioDeskController, renderScenarioDeskEntry } from './scenario-desk-ui.js';
import { getScenarioRouteModel, resolveScenarioRouteActivity } from './scenario-route-state.js';
import {
  renderScenarioRouteEntry,
  renderScenarioRoutePage,
  renderScenarioRouteResults,
} from './scenario-route-ui.js';
import {
  renderCourseEntry,
  renderCoursePage as renderCoursesPage,
  renderCourseCards,
  getCourseRecommendations,
  getCourseProgress,
  getCourseDirectory,
} from './course-ui.js';
import {
  recordUnitAttempt,
  hasNewerUnitAnswers,
  sanitizeUnitProgress,
  getResumableUnitAttempt,
} from './unit-state.js';
import { createUnitController } from './unit-ui.js';
import { createAssessmentController } from './assessment-ui.js';
import {
  createWritingController,
  renderWritingPage,
  renderWritingEntry,
  renderWritingResults,
  getWritingPageModel,
} from './writing-ui.js';
import {
  recordWritingAttempt,
  getLatestWritingAttempt,
  canSaveWritingAttempt,
  hasWritingUpdate,
} from './writing-state.js';
import { WRITING_TASKS } from './writing-catalogue.js';
import {
  createListeningController,
  renderListeningEntry,
  renderListeningPage,
  renderListeningResults,
  getListeningPageModel,
} from './listening-ui.js';
import {
  recordListeningAttempt,
  getLatestListeningAttempt,
  canSaveListeningAttempt,
  hasListeningUpdate,
} from './listening-state.js';
import { LISTENING_TRACKS } from './listening-catalogue.js';
import {
  createCommunicationController,
  renderCommunicationEntry,
  renderCommunicationPage,
  renderCommunicationResults,
  getCommunicationPageModel,
} from './communication-ui.js';
import {
  recordCommunicationAttempt,
  getLatestCommunicationAttempt,
  canSaveCommunicationAttempt,
  hasCommunicationUpdate,
} from './communication-state.js';
import { COMMUNICATION_TRACKS } from './communication-catalogue.js';
import { renderScenarioEntry, renderScenariosPage, getScenarioStageModel } from './scenarios-ui.js';
import {
  recordAssessmentAttempt,
  hasNewerAssessmentAnswers,
  getLatestAssessmentAttempt,
  recordAssessmentReview,
  getLatestAssessmentReview,
} from './assessment-state.js';
import { createUnitReviewController, renderUnitReviewEntry } from './unit-review-ui.js';
import { createUnitPreviewController } from './unit-preview-ui.js';
import { createWordPracticeController } from './word-practice-ui.js';
import {
  recordWordPracticeAttempt,
  getWordPracticeContinuation,
  getWordPracticeMarkedPractice,
  getWordPracticeRecordPractice,
} from './word-practice-state.js';
import { createWordReferenceTracker } from './word-reference-state.js';
import {
  getLearnedWordPracticeTarget,
  getLearnedWordPracticeContinuation,
  getLearnedWordCheckPractice,
} from './word-library-practice-state.js';
import { loadWordExamples } from './word-examples-state.js';
import { setCourseListed, setCoursePrioritized, getListedCourseIds } from './course-list-state.js';
import { getStudyListModel } from './study-list-state.js';
import { getReviewScheduleModel } from './review-schedule-state.js';
import {
  renderReviewSchedulePage,
  renderReviewScheduleResults,
  renderReviewScheduleSummary,
} from './review-schedule-ui.js';
import { renderStudyListPage, renderStudyListResults, renderStudyListSummary } from './study-list-ui.js';
import { createCourseListController, renderCourseListHome } from './course-list-ui.js';
import { getCourseFootprints } from './course-footprints-state.js';
import { createCourseReviewController } from './course-review-ui.js';
import {
  renderCourseFootprintsPage,
  renderCourseFootprintsResults,
  renderCourseFootprintsSummary,
} from './course-footprints-ui.js';
import { getWordLibrarySnapshot, loadWordIndex } from './word-library-state.js';
import { getUnitMetadata, UNIT_WORD_LABELS } from './unit-content.js';
import {
  normalizeLearningJournalFilters,
  getLearningRecordExposedWordIds,
  getLearningRecordCoursePracticeFilters,
  clearLearningFilterCondition,
} from './learning-journal-state.js';
import { resolveLearningPractice, resolveLearningMarkedWordPractice } from './learning-practice-state.js';
import { SPEECH_SPEEDS, getSpeechRate } from './speech-preference-state.js';
import { renderSpeechSpeedSettings } from './speech-preference-ui.js';
import { getLearningCalendarModel } from './learning-calendar-state.js';
import {
  renderLearningCalendarPage,
  renderLearningCalendarResults,
  renderLearningCalendarControls,
} from './learning-calendar-ui.js';
import { getLearningSummaryModel, buildLearningSummaryExport } from './learning-summary-state.js';
import {
  renderLearningSummaryPage,
  renderLearningSummaryOverview,
  renderLearningSummaryControls,
  renderLearningSummaryDistribution,
  renderLearningSummaryResults,
  renderLearningSummaryExport,
} from './learning-summary-ui.js';
import {
  renderWordLibraryPage,
  renderWordLibraryResults,
  renderWordLibraryStats,
  renderWordLibraryScopeControls,
  createWordCardController,
} from './word-library-ui.js';
import { getUnitReviewSummary, recordUnitWordReview } from './unit-review-state.js';
import { escapeHtml as h } from './html.js';
import { getExpressionExamples } from './expression-feedback.js';
import { ZONES, LESSONS, getRecallStep } from './lessons.js';
import { WARMUPS, LEARNING_PATHS } from './curriculum.js';
import {
  STORAGE_KEY,
  MODES,
  LEVELS,
  createSave,
  sanitizeSave,
  isLessonUnlocked,
  getLessonStars,
  completeLesson,
  recordReview,
  getDueReviews,
  normalizeAnswer,
  evaluateRecall,
  ensureDailyPlan,
  getDailyProgress,
  getLearningSummary,
  getWarmupProgress,
  getPathProgress,
} from './state.js';
import {
  PROFILES_STORAGE_KEY,
  createProfiles,
  sanitizeProfiles,
  updateActiveSave,
  mergeSavedProgress,
  mergeProfileChanges,
} from './profiles.js';
import { createWarmupController } from './warmup-ui.js';
import { createProfilesController } from './profiles-ui.js';
import { CONVERSATIONS } from './conversation-content.js';
import {
  recordConversationAttempt,
  getConversationSummary,
  getConversationDifficulties,
} from './conversation-state.js';
import { createConversationController } from './conversation-ui.js';
import { FOUNDATION_PACKS, getFoundationPack } from './foundation-content.js';
import {
  recordFoundationAttempt,
  getFoundationSummary,
  getFoundationDifficulties,
} from './foundation-state.js';
import { createFoundationController } from './foundation-ui.js';
import {
  getLearningSnapshot,
  getNextLearningRecommendations,
  getTodayLearningSummary,
} from './learning-state.js';
import { renderLearningReview, renderLearningToday, renderLearningUnfinishedEntry } from './learning-ui.js';

const icons = {
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  sound: '<path d="m11 5-6 4H2v6h3l6 4V5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="m11 5-6 4H2v6h3l6 4V5zM16 9l6 6m-6 0 6-6"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5z"/>',
  hello:
    '<path d="M5 12V6a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v8l1-3a2 2 0 0 1 4 1l-2 6a7 7 0 0 1-13 2l-4-5a2 2 0 0 1 3-2l1 1"/>',
  cup: '<path d="M4 9h12v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9Zm12 1h2a3 3 0 0 1 0 6h-2M7 2v3m5-3v3"/>',
  plane: '<path d="m22 2-7 20-4-9-9-4 20-7zM11 13 22 2"/>',
  play: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 8 6 4-6 4z"/>',
  book: '<path d="M12 5v16M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2V4z"/>',
  briefcase:
    '<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V3h8v4M3 12c6 4 12 4 18 0M10 14h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  leaf: '<path d="M20 3C9 2 3 7 4 14c1 5 7 7 11 3 3-3 5-9 5-14ZM4 20 15 9"/>',
  rotate: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  flag: '<path d="M5 21V3c5-3 9 3 14 0v10c-5 3-9-3-14 0"/>',
  sparkles: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5zM21 3v4m-2-2h4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
};
const icon = (name, extra = '') =>
  `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.compass}</svg>`;
const $ = (id) => document.getElementById(id);
const lessonById = (id) => LESSONS.find((lesson) => lesson.id === id);
const zoneById = (id) => ZONES.find((zone) => zone.id === id);
const mode = () => MODES.find((item) => item.id === save.profile.mode) || MODES[0];
const lessonIds = LESSONS.map((lesson) => lesson.id);
let learners;
let save;
let appliedStoredText;
let storageAvailable = true;
try {
  save = sanitizeSave(JSON.parse(localStorage.getItem(STORAGE_KEY)), lessonIds);
} catch {
  save = createSave();
}
try {
  const storedText = localStorage.getItem(PROFILES_STORAGE_KEY);
  const stored = JSON.parse(storedText);
  learners = stored ? sanitizeProfiles(stored, lessonIds) : createProfiles(save);
  appliedStoredText = storedText;
} catch {
  learners = createProfiles(save);
}
save = sanitizeSave(learners.profiles.find((profile) => profile.id === learners.activeId).save, lessonIds);
let page = 'map';
let selectedZone = lessonById(save.recentLessonId)?.zoneId || mode().recommendedZones?.[0] || 'hello';
let session = null;
let speech = null;
let speechOnStop = null;
let lastFocused = null;
let notebookQuery = '';
let notebookZone = 'all';
let courseQuery = '';
let courseType = 'all';
let courseTheme = 'all';
let courseStatus = 'all';
let courseView = 'courses';
let courseGroupId = 'all';
let coursePageIndex = 1;
let footprintsFilters = { query: '', filter: 'all', theme: 'all', sort: 'author', page: 1 };
let footprintsExpanded = new Set();
let footprintsReturnPage = 'map';
let footprintsProfileId = null;
let studyListFilters = {
  query: '',
  theme: 'all',
  status: 'all',
  sort: 'priority',
  priorityOnly: false,
  page: 1,
};
let studyListReturnPage = 'map';
let studyListProfileId = null;
let scheduleFilters = { scope: { theme: 'all', unitId: 'all' }, horizon: 7, day: 'due' };
let scheduleReturnPage = 'map';
let scheduleProfileId = null;
let scheduleScopeExpanded = false;
let journalPageIndex = 1;
let journalProfileId = null;
let journalFilters = normalizeLearningJournalFilters();
let journalDays = 7;
let journalControlsExpanded = false;
let calendarFilters = normalizeLearningJournalFilters();
let calendarHorizon = 14;
let calendarDay = null;
let calendarPageIndex = 1;
let calendarProfileId = null;
let calendarControlsExpanded = false;
let calendarDatesExpanded = false;
let calendarReturnPage = 'map';
let calendarReturnOrigin = null;
let calendarReturnScroll = 0;
let summaryFilters = normalizeLearningJournalFilters();
let summaryHorizon = 14;
let summaryPageIndex = 1;
let summaryProfileId = null;
let summarySessionToken = 0;
let summaryControlsExpanded = false;
let summaryDistributionExpanded = false;
let summaryCoverageExpanded = false;
let summaryReturnPage = 'map';
let summaryReturnOrigin = null;
let summaryReturnScroll = 0;
let summaryComposing = false;
let shortPracticeReturn = null;
let speechPreferenceStatus = 'idle';
let speechPreferenceRevision = 0;
let wordQuery = '';
let wordQueryMode = 'words';
let wordFilter = 'all';
let wordReviewState = 'all';
let wordPracticeState = 'all';
let wordPageIndex = 1;
let wordScope = { theme: 'all', unitId: 'all' };
let wordSort = 'english';
let wordScopeExpanded = false;
let wordReturnPage = 'review';
let wordReturnOrigin = null;
let wordReturnScroll = 0;
let wordIndex = null;
let wordIndexLoading = false;
let wordIndexError = '';
let wordExamplesIndex = null;
let wordExamplesLoading = false;
let wordExamplesError = '';
let wordLibraryProfileId = null;
let wordLibraryPracticeReturn = null;
const wordReferences = createWordReferenceTracker();
let hasRendered = false;
let focusAfterProfileRemoval = false;
let warmupController;
let profilesController;
let conversationController;
let foundationController;
let unitController;
let assessmentController;
let writingController;
let listeningController;
let communicationController;
let scenarioDeskController;
let scenarioDeskReturn = null;
let scenarioDeskEntryControl = null;
let communicationOptions = { stage: 'all', filter: 'all', query: '', view: 'tracks', page: 1 };
let listeningOptions = { stage: 'all', filter: 'all', query: '', view: 'tracks', page: 1 };
let writingOptions = { stage: 'all', filter: 'all', query: '', view: 'tasks', page: 1 };
let scenarioRouteOptions = { stage: 1, query: '', filter: 'all' };
let scenarioRouteExpanded = new Set();
let scenarioRouteReturn = null;
let scenarioRouteEntryControl = null;
let scenarioRouteControls = new Map();
let scenarioRouteSnapshot = '';
let scenarioStageNumber = 1;
let scenarioOpenGroups = new Set();
let unitReviewController;
let wordCardController;
let unitPreviewController;
let wordPracticeController;
let courseListController;
let courseReviewController;
let learningSuggestionProfileId = null;
let persistenceQueue = Promise.resolve();

function readStoredLearners(storedText) {
  try {
    const stored = JSON.parse(
      storedText === undefined ? localStorage.getItem(PROFILES_STORAGE_KEY) : storedText,
    );
    return stored && Array.isArray(stored.profiles) && stored.profiles.length
      ? sanitizeProfiles(stored, lessonIds)
      : null;
  } catch {
    return null;
  }
}

function resetLearnerView() {
  stopSpeaking();
  speechPreferenceStatus = 'idle';
  speechPreferenceRevision++;
  session = null;
  shortPracticeReturn = null;
  warmupController?.cancel();
  conversationController?.cancel();
  foundationController?.cancel();
  unitController?.cancel();
  assessmentController?.cancel({ restoreFocus: false });
  writingController?.cancel({ restore: false, force: true });
  listeningController?.cancel({ restore: false });
  communicationController?.cancel({ restore: false });
  communicationOptions = { stage: 'all', filter: 'all', query: '', view: 'tracks', page: 1 };
  listeningOptions = { stage: 'all', filter: 'all', query: '', view: 'tracks', page: 1 };
  writingOptions = { stage: 'all', filter: 'all', query: '', view: 'tasks', page: 1 };
  scenarioRouteOptions = { stage: 1, query: '', filter: 'all' };
  scenarioRouteExpanded = new Set();
  scenarioRouteReturn = null;
  scenarioRouteControls = new Map();
  scenarioDeskController?.reset();
  scenarioDeskReturn = null;
  scenarioStageNumber = 1;
  scenarioOpenGroups = new Set();
  unitReviewController?.cancel();
  wordCardController?.cancel({ restore: false, notify: false });
  wordPracticeController?.cancel({ record: false, restore: false, notify: false });
  unitPreviewController?.cancel({ restore: false, notify: false });
  courseReviewController?.cancel({ restore: false, notify: false });
  courseListController?.cancel();
  learningSuggestionProfileId = null;
  for (const id of ['lesson-dialog', 'reward-dialog', 'settings-dialog', 'path-dialog']) {
    if ($(id).open) closeDialog($(id));
  }
  page = 'map';
  selectedZone = lessonById(save.recentLessonId)?.zoneId || mode().recommendedZones[0];
  notebookQuery = '';
  notebookZone = 'all';
  courseQuery = '';
  courseType = 'all';
  courseTheme = 'all';
  courseStatus = 'all';
  courseView = 'courses';
  courseGroupId = 'all';
  coursePageIndex = 1;
  footprintsFilters = { query: '', filter: 'all', theme: 'all', sort: 'author', page: 1 };
  footprintsExpanded = new Set();
  footprintsReturnPage = 'map';
  footprintsProfileId = null;
  studyListFilters = {
    query: '',
    theme: 'all',
    status: 'all',
    sort: 'priority',
    priorityOnly: false,
    page: 1,
  };
  studyListReturnPage = 'map';
  studyListProfileId = null;
  scheduleFilters = { scope: { theme: 'all', unitId: 'all' }, horizon: 7, day: 'due' };
  scheduleReturnPage = 'map';
  scheduleProfileId = null;
  scheduleScopeExpanded = false;
  journalPageIndex = 1;
  journalProfileId = null;
  journalFilters = normalizeLearningJournalFilters();
  journalDays = 7;
  journalControlsExpanded = false;
  calendarFilters = normalizeLearningJournalFilters();
  calendarHorizon = 14;
  calendarDay = null;
  calendarPageIndex = 1;
  calendarProfileId = null;
  calendarControlsExpanded = false;
  calendarDatesExpanded = false;
  calendarReturnPage = 'map';
  calendarReturnOrigin = null;
  calendarReturnScroll = 0;
  summaryFilters = normalizeLearningJournalFilters();
  summaryHorizon = 14;
  summaryPageIndex = 1;
  summaryProfileId = null;
  summarySessionToken++;
  summaryControlsExpanded = false;
  summaryDistributionExpanded = false;
  summaryCoverageExpanded = false;
  summaryReturnPage = 'map';
  summaryReturnOrigin = null;
  summaryReturnScroll = 0;
  summaryComposing = false;
  wordQuery = '';
  wordQueryMode = 'words';
  wordFilter = 'all';
  wordReviewState = 'all';
  wordPracticeState = 'all';
  wordPageIndex = 1;
  wordScope = { theme: 'all', unitId: 'all' };
  wordSort = 'english';
  wordScopeExpanded = false;
  wordReturnPage = 'review';
  wordReturnOrigin = null;
  wordReturnScroll = 0;
  wordLibraryProfileId = null;
  wordLibraryPracticeReturn = null;
  wordReferences.clear();
  hasRendered = false;
}

// A tab keeps its chosen learner even when another tab switches to someone else.
function refreshLearners() {
  let storedText;
  try {
    storedText = localStorage.getItem(PROFILES_STORAGE_KEY);
  } catch {
    return true;
  }
  // Compare immutable serialized data; live saves remain mutable and are never cached as trusted input.
  if (storedText === appliedStoredText) return true;
  const latest = readStoredLearners(storedText);
  if (!latest) return true;
  appliedStoredText = storedText;
  const profileId = learners.activeId;
  const profile = latest.profiles.find((item) => item.id === profileId);
  if (!profile) {
    learners = latest;
    save = sanitizeSave(latest.profiles.find((item) => item.id === latest.activeId).save, lessonIds);
    resetLearnerView();
    focusAfterProfileRemoval = true;
    profilesController?.cancel('profiles-dialog');
    toast('原来的档案已在另一个页面删除，已回到现有档案。刚才的练习不会记给其他人。');
    return false;
  }
  save = mergeSavedProgress(profile.save, save, lessonIds);
  learners = {
    ...latest,
    activeId: profileId,
    profiles: latest.profiles.map((item) => (item.id === profileId ? { ...item, save } : item)),
  };
  unitPreviewController?.refresh();
  courseReviewController?.refresh();
  wordCardController?.refresh();
  refreshWordLibraryCheckPractice();
  return true;
}

function writeLearners(bundle) {
  let storedText;
  try {
    storedText = JSON.stringify(bundle);
    localStorage.setItem(PROFILES_STORAGE_KEY, storedText);
    storageAvailable = true;
  } catch {
    if (storageAvailable) toast('这次进度暂时无法保存。保持页面打开，可以继续玩。');
    storageAvailable = false;
    return null;
  }
  // Older releases use the last explicitly selected learner's snapshot.
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(bundle.profiles.find((profile) => profile.id === bundle.activeId).save),
    );
  } catch {
    /* The bundle remains the primary save. */
  }
  return storedText;
}

function queuePersistence(operation) {
  const execute = async () => {
    let entered = false;
    try {
      if (navigator.locks?.request)
        return await navigator.locks.request(PROFILES_STORAGE_KEY, () => {
          entered = true;
          return operation();
        });
      return operation();
    } catch (error) {
      // Browsers which deny Web Locks can still keep a local, best-effort save.
      if (!entered) return operation();
      throw error;
    }
  };
  const pending = persistenceQueue.then(execute);
  persistenceQueue = pending.catch(() => toast('这次保存没有完成。保持页面打开，可以继续练习。'));
  return pending;
}

function refreshDailyPlan(options = {}, now = Date.now()) {
  const previous = JSON.stringify(save.dailyPlan);
  save = ensureDailyPlan(save, LESSONS, now, options);
  if (JSON.stringify(save.dailyPlan) !== previous) persist();
}

function persist() {
  const profileId = learners.activeId;
  const snapshot = sanitizeSave(save, lessonIds);
  const base = learners;
  return queuePersistence(() => {
    const latest = readStoredLearners() || updateActiveSave(base, snapshot).bundle;
    const target = latest.profiles.find((profile) => profile.id === profileId);
    if (!target) {
      if (learners.activeId === profileId) {
        refreshLearners();
        renderPage();
      }
      return { ok: false, error: 'not-found', bundle: latest };
    }
    const merged = mergeSavedProgress(target.save, snapshot, lessonIds);
    const bundle = {
      ...latest,
      profiles: latest.profiles.map((profile) =>
        profile.id === profileId ? { ...profile, save: merged } : profile,
      ),
    };
    const storedText = writeLearners(bundle);
    const written = storedText !== null;
    if (learners.activeId === profileId) {
      save = mergeSavedProgress(merged, save, lessonIds);
      learners = {
        ...bundle,
        activeId: profileId,
        profiles: bundle.profiles.map((profile) =>
          profile.id === profileId ? { ...profile, save } : profile,
        ),
      };
      if (written) {
        appliedStoredText = storedText;
        refreshSavedLearningFacts();
      }
    }
    return { ok: written, error: written ? null : 'save-failed', bundle };
  });
}
function updateSave(next) {
  save = sanitizeSave(next, lessonIds);
  persist();
  renderPage();
}
function currentLearners() {
  return {
    ...learners,
    profiles: learners.profiles.map((profile) =>
      profile.id === learners.activeId ? { ...profile, save } : profile,
    ),
  };
}
async function applyLearners(next, { shouldCommit = () => true } = {}) {
  const base = sanitizeProfiles(currentLearners(), lessonIds);
  const desired = sanitizeProfiles(next, lessonIds);
  const localProfile = base.profiles.find((profile) => profile.id === base.activeId);
  const committed = await queuePersistence(() => {
    let latest = readStoredLearners() || base;
    if (!shouldCommit()) return { ok: false, error: 'cancelled', bundle: latest };
    // A failed or still-pending save must survive an identity edit or learner switch.
    // Deleted/replaced learners follow the explicit profile operation instead.
    if (desired.profiles.some((profile) => profile.id === localProfile.id)) {
      latest = {
        ...latest,
        profiles: latest.profiles.map((profile) => {
          if (profile.id !== localProfile.id) return profile;
          const recovered = mergeSavedProgress(profile.save, localProfile.save, lessonIds);
          recovered.profile = { ...profile.save.profile };
          recovered.recentLessonId = profile.save.recentLessonId;
          if (
            profile.save.dailyPlan &&
            (!recovered.dailyPlan || profile.save.dailyPlan.date >= recovered.dailyPlan.date)
          )
            recovered.dailyPlan = profile.save.dailyPlan;
          return { ...profile, save: sanitizeSave(recovered, lessonIds) };
        }),
      };
    }
    const result = mergeProfileChanges(latest, base, desired, lessonIds);
    if (result.ok) {
      const storedText = writeLearners(result.bundle);
      if (storedText === null) return { ok: false, error: 'save-failed', bundle: latest };
      return { ...result, storedText };
    }
    return result;
  });
  if (!committed.ok) {
    refreshLearners();
    renderPage();
    return committed;
  }
  const previousId = learners.activeId;
  learners = committed.bundle;
  appliedStoredText = committed.storedText;
  save = sanitizeSave(learners.profiles.find((profile) => profile.id === learners.activeId).save, lessonIds);
  if (learners.activeId !== previousId) resetLearnerView();
  renderPage();
  return committed;
}
function toast(message) {
  const element = document.createElement('div');
  element.className = 'toast';
  element.textContent = message;
  $('toast-region').replaceChildren(element);
  setTimeout(() => element.remove(), 4200);
}
function completedInZone(zoneId) {
  return LESSONS.filter((lesson) => lesson.zoneId === zoneId && save.completed[lesson.id]).length;
}
function starsMarkup(count = 0, label = true) {
  return `<span class="star-row" ${label ? `aria-label="${count} 颗星"` : 'aria-hidden="true"'}>${[1, 2, 3].map((n) => `<span class="star ${n <= count ? 'is-earned' : ''}">${icon('star')}</span>`).join('')}</span>`;
}
function nextLesson(zoneId) {
  const lessons = LESSONS.filter((lesson) => lesson.zoneId === zoneId).sort((a, b) => a.order - b.order);
  const startOrder = save.profile.level === 'stretch' ? 2 : save.profile.level === 'basic' ? 1 : 0;
  return (
    lessons.find(
      (lesson) =>
        lesson.order >= startOrder && !save.completed[lesson.id] && isLessonUnlocked(lesson, LESSONS, save),
    ) ||
    lessons.find((lesson) => !save.completed[lesson.id] && isLessonUnlocked(lesson, LESSONS, save)) ||
    lessons.find((lesson) => lesson.order >= startOrder && isLessonUnlocked(lesson, LESSONS, save)) ||
    lessons[0]
  );
}
function totalStars() {
  return Object.values(save.completed).reduce((sum, item) => sum + (item.bestStars || item.stars || 0), 0);
}
function renderHeader() {
  document.body.dataset.mode = save.profile.mode;
  document.body.dataset.page = page;
  $('header-stars').innerHTML = `${icon('star')}<span>${totalStars()}</span>`;
  $('sound-toggle').innerHTML = icon(save.profile.sound ? 'sound' : 'muted');
  $('sound-toggle').setAttribute('aria-label', save.profile.sound ? '关闭朗读' : '开启朗读');
  $('sound-toggle').setAttribute('aria-pressed', String(save.profile.sound));
  const learner = learners.profiles.find((profile) => profile.id === learners.activeId);
  $('profile-toggle').innerHTML =
    `<span class="profile-avatar">${icon(learner.avatar)}</span><span class="profile-name">${h(learner.name)}</span>${icon('settings')}`;
  $('profile-toggle').setAttribute('aria-label', `${learner.name}，切换学习档案或调整学习方式`);
  document.querySelectorAll('.main-nav .nav-link').forEach((button) => {
    if (
      button.dataset.page ===
      ([
        'units',
        'study-list',
        'adventure',
        'scenarios',
        'scenario-route',
        'writing',
        'listening',
        'communication',
      ].includes(page)
        ? 'map'
        : page === 'schedule' ||
            page === 'words' ||
            page === 'calendar' ||
            page === 'summary' ||
            page === 'scenario-desk'
          ? 'review'
          : page === 'footprints'
            ? footprintsReturnPage === 'review'
              ? 'review'
              : 'map'
            : page)
    )
      button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const due = getDueReviews(save).length + getUnitReviewSummary(save.unitReviews).dueCount;
  $('review-badge').hidden = !due;
  $('review-badge').textContent = due;
}
function renderPage() {
  const deskFocus =
    page === 'scenario-desk' &&
    !document.querySelector('dialog[open]') &&
    $('scenario-desk-view')?.contains(document.activeElement)
      ? document.activeElement.id
      : null;
  const scenarioRouteFocus =
    page === 'scenario-route' &&
    !document.querySelector('dialog[open]') &&
    $('scenario-route-view')?.contains(document.activeElement)
      ? document.activeElement.id
      : null;
  if (page === 'scenarios' && $('scenarios-view')?.dataset.stageNumber === String(scenarioStageNumber))
    scenarioOpenGroups = new Set(
      [...document.querySelectorAll('.scenario-group[open]')].map((node) =>
        node.id.replace(/^scenario-group-/u, ''),
      ),
    );
  const summaryFocus =
    page === 'summary' &&
    $('learning-summary-view')?.contains(document.activeElement) &&
    !document.querySelector('dialog[open]')
      ? captureSummaryFocus(document.activeElement)
      : null;
  if (page === 'summary') rememberSummaryDisclosures();
  const calendarFocus =
    page === 'calendar' &&
    $('learning-calendar-view')?.contains(document.activeElement) &&
    !document.querySelector('dialog[open]')
      ? captureJournalFocus(document.activeElement)
      : null;
  if (page === 'calendar') rememberCalendarDisclosures();
  const wordFocus =
    page === 'words' &&
    $('word-library-view')?.contains(document.activeElement) &&
    !document.querySelector('dialog[open]')
      ? captureWordLibraryFocus(document.activeElement)
      : null;
  if (page === 'words') wordScopeExpanded = $('word-scope-controls')?.open ?? wordScopeExpanded;
  const scheduleFocus =
    page === 'schedule' &&
    $('review-schedule-view')?.contains(document.activeElement) &&
    !document.querySelector('dialog[open]')
      ? captureStudyListFocus(document.activeElement)
      : null;
  if (page === 'schedule')
    scheduleScopeExpanded = $('review-schedule-scope-controls')?.open ?? scheduleScopeExpanded;
  const studyListFocus =
    page === 'study-list' &&
    $('study-list-view')?.contains(document.activeElement) &&
    !document.querySelector('dialog[open]')
      ? captureStudyListFocus(document.activeElement)
      : null;
  const footprintsFocus =
    page === 'footprints' &&
    $('course-footprints-view')?.contains(document.activeElement) &&
    !document.querySelector('dialog[open]')
      ? captureFootprintsFocus(document.activeElement)
      : null;
  const journal = page === 'review' ? $('learning-review-panel') : null;
  const journalFocus =
    journal?.contains(document.activeElement) && !document.querySelector('dialog[open]')
      ? captureJournalFocus(document.activeElement)
      : null;
  const expandedCoverage = journal?.querySelector('#learning-journal-coverage')?.open;
  if (journal)
    journalControlsExpanded =
      journal.querySelector('#learning-journal-controls')?.open ?? journalControlsExpanded;
  refreshDailyPlan();
  if (!hasRendered) {
    const nextDaily = getDailyProgress(save, LESSONS).tasks.find(
      (task) => task.type === 'lesson' && !task.done,
    );
    selectedZone = lessonById(nextDaily?.lessonId)?.zoneId || selectedZone;
    hasRendered = true;
  }
  renderHeader();
  if (page === 'units') coursePageIndex = getCourseDirectory(save.units, currentCourseOptions()).page;
  $('main-view').innerHTML =
    page === 'review'
      ? renderReview()
      : page === 'notebook'
        ? renderNotebook()
        : page === 'units'
          ? renderCoursesPage(save.units, currentCourseOptions()) +
            renderScenarioEntry(learners.activeId) +
            renderWritingEntry(learners.activeId) +
            renderListeningEntry(learners.activeId) +
            renderCommunicationEntry(learners.activeId) +
            renderScenarioRouteEntry(learners.activeId) +
            renderScenarioDeskEntry(learners.activeId)
          : page === 'scenarios'
            ? renderScenariosPage(savedLearningFacts(), {
                stageNumber: scenarioStageNumber,
                profileId: learners.activeId,
                openGroups: scenarioOpenGroups,
              }) +
              renderWritingEntry(learners.activeId) +
              renderListeningEntry(learners.activeId) +
              renderCommunicationEntry(learners.activeId) +
              renderScenarioRouteEntry(learners.activeId) +
              renderScenarioDeskEntry(learners.activeId)
            : page === 'writing'
              ? renderWritingPage(savedLearningFacts().scenarioWriting, {
                  ...writingOptions,
                  owner: learners.activeId,
                })
              : page === 'listening'
                ? renderListeningPage(savedLearningFacts().scenarioListening, {
                    ...listeningOptions,
                    owner: learners.activeId,
                  })
                : page === 'communication'
                  ? renderCommunicationPage(savedLearningFacts().scenarioCommunication, {
                      ...communicationOptions,
                      owner: learners.activeId,
                    })
                  : page === 'scenario-route'
                    ? renderScenarioRoutePage(savedLearningFacts(), {
                        ...scenarioRouteOptions,
                        owner: learners.activeId,
                        expanded: scenarioRouteExpanded,
                      }) + renderScenarioDeskEntry(learners.activeId)
                    : page === 'scenario-desk'
                      ? scenarioDeskController.render()
                      : page === 'calendar'
                        ? renderCalendarPage()
                        : page === 'summary'
                          ? renderSummaryPage()
                          : page === 'schedule'
                            ? renderReviewSchedulePage(currentScheduleModel(), scheduleOptions())
                            : page === 'study-list'
                              ? renderStudyListPage(currentStudyListModel(), studyListOptions())
                              : page === 'footprints'
                                ? renderCourseFootprintsPage(currentFootprintsModel(), footprintsOptions())
                                : page === 'words'
                                  ? renderWordsPage()
                                  : page === 'adventure'
                                    ? renderAdventureMap()
                                    : renderMap();
  scenarioRouteEntryControl = $('scenario-route-browse');
  scenarioDeskEntryControl = $('scenario-desk-browse');
  scenarioDeskController?.mount();
  if (deskFocus) ($(deskFocus) || $('desk-count'))?.focus({ preventScroll: true });
  if (page === 'scenario-route') bindScenarioRouteControls();
  else scenarioRouteControls = new Map();
  if (scenarioRouteFocus) {
    const node = $(scenarioRouteFocus);
    (node?.getClientRects().length ? node : $('scenario-route-count'))?.focus({ preventScroll: true });
  }
  if (page === 'review') {
    const coverage = $('learning-journal-coverage');
    if (coverage && expandedCoverage) coverage.open = true;
    if (journalFocus && !focusAfterProfileRemoval) restoreJournalFocus(journalFocus);
  }
  if (focusAfterProfileRemoval) {
    focusAfterProfileRemoval = false;
    $('main-view').focus({ preventScroll: true });
  }
  if (page === 'footprints' && footprintsFocus) restoreFootprintsFocus(footprintsFocus);
  if (page === 'study-list' && studyListFocus) restoreStudyListFocus(studyListFocus);
  if (page === 'schedule' && scheduleFocus) restoreScheduleFocus(scheduleFocus);
  if (page === 'words' && wordFocus) restoreWordLibraryFocus(wordFocus);
  if (page === 'calendar' && calendarFocus) restoreCalendarFocus(calendarFocus);
  if (page === 'summary' && summaryFocus) restoreSummaryFocus(summaryFocus);
}
function foxIllustration() {
  return `<svg class="companion-art" viewBox="0 0 240 145" role="img" aria-label="你的探险向导，一只背着小书包的狐狸"><ellipse cx="122" cy="132" rx="63" ry="7" fill="#c9d8b1"/><path d="M150 92c32-22 56-4 38 17-8 9-25 14-47 7" fill="#df8858"/><path d="M183 91c19 3 16 19-1 23l-8-11z" fill="#fff5df"/><rect x="80" y="82" width="46" height="40" rx="15" fill="#436e52"/><path d="M105 83c-18 8-20 38 3 44h27c19-6 18-31 3-45" fill="#dd8755"/><path d="m82 29 9 48 38-22m35-26-9 48-35-22" fill="#de8c5a"/><path d="m90 42 7 25 20-15m37-10-7 25-20-15" fill="#f0bb8e"/><path d="M82 69c-4-28 70-29 82 0 10 25-13 44-40 44S77 94 82 69" fill="#e59c64"/><path d="M84 78c13 0 18 16 39 17 21-1 29-17 41-17-2 22-22 32-41 32S88 98 84 78" fill="#fff4df"/><circle cx="106" cy="77" r="3.5" fill="#354c3e"/><circle cx="142" cy="77" r="3.5" fill="#354c3e"/><path d="M118 88q6-6 12 0l-6 5z" fill="#354c3e"/><path d="M122 98q4 3 8-1" fill="none" stroke="#354c3e" stroke-width="2" stroke-linecap="round"/><path d="M125 111v19m-16-13-2 14m28-14 3 14" stroke="#c57449" stroke-width="8" stroke-linecap="round"/><path d="m142 114 11-8 15 12-11 8z" fill="#fff8e6" stroke="#6f8761" stroke-width="2"/><path d="m147 114 8 6m-4-10 8 6" stroke="#a4b18b" stroke-width="1.5"/></svg>`;
}
function pocketWords(lesson) {
  const words = lesson.vocabulary || [];
  return words.length
    ? `<div class="pocket-words" aria-label="这关的口袋词卡">${words.map((word) => `<span class="pocket-word"><span lang="en">${h(word.word)}</span><span>${h(word.meaning)}</span></span>`).join('')}</div>`
    : '';
}
function learningTip(lesson) {
  return lesson.pitfall
    ? `<details class="learning-tip"><summary>${icon('leaf')} 记住这个小窍门</summary><p>${h(lesson.pitfall)}</p></details>`
    : '';
}
function renderWarmupEntry() {
  const progress = getWarmupProgress(save);
  if (save.profile.level !== 'starter' || progress.isComplete) return '';
  return `<section class="warmup-entry" aria-label="看图听词热身"><span class="warmup-entry-icon">${icon('hello')}</span><div><h2>先听几张词卡，轻松热身</h2><p>看图认意思，试着回应一句。已热身 ${progress.completedCount} / ${progress.totalCount} 组。</p></div><button type="button" class="secondary-button" data-action="warmup-start">选组词卡 ${icon('arrow')}</button></section>`;
}
function currentLearningRecommendations(now = Date.now()) {
  const persistedSave = readStoredLearners()?.profiles.find(
    (profile) => profile.id === learners.activeId,
  )?.save;
  return getNextLearningRecommendations(save, { now, persistedSave });
}
function savedLearningFacts() {
  const bundle = readStoredLearners() ?? readStoredLearners(appliedStoredText);
  return bundle?.profiles.find((profile) => profile.id === learners.activeId)?.save ?? createSave();
}
function refreshSavedLearningFacts() {
  function replace(id, html) {
    const original = $(id);
    if (!original) return;
    const focused = original.contains(document.activeElement) ? document.activeElement : null;
    const journalFocus = id === 'learning-review-panel' && focused ? captureJournalFocus(focused) : null;
    const expandedCoverage = original.querySelector('#learning-journal-coverage')?.open;
    const expandedControls = original.querySelector('#learning-journal-controls')?.open;
    const template = document.createElement('template');
    template.innerHTML = html;
    const replacement = template.content.firstElementChild;
    original.replaceWith(replacement);
    const coverage = replacement.querySelector('#learning-journal-coverage');
    if (coverage && expandedCoverage) coverage.open = true;
    const controls = replacement.querySelector('#learning-journal-controls');
    if (controls && expandedControls !== undefined) {
      controls.open = expandedControls;
      journalControlsExpanded = expandedControls;
    }
    if (journalFocus) {
      restoreJournalFocus(journalFocus);
      return;
    }
    if (focused) {
      const target =
        (focused.id && $(focused.id)) ||
        [...replacement.querySelectorAll('[data-action]')].find(
          (node) => node.dataset.action === focused.dataset.action,
        );
      (
        (target && !target.disabled ? target : null) ||
        replacement.querySelector('#learning-journal-result-count') ||
        replacement.querySelector('button:not(:disabled)') ||
        $('main-view')
      ).focus({ preventScroll: true });
    }
  }
  if ($('learning-today-panel')) {
    replace(
      'learning-today-panel',
      renderLearningToday(getTodayLearningSummary(savedLearningFacts()), {
        icon,
        escapeHtml: h,
        profileId: learners.activeId,
      }),
    );
  }
  if ($('learning-review-panel')) replace('learning-review-panel', renderLearningFootprints());
  if (page === 'footprints') updateFootprintsResults();
  if (page === 'study-list') updateStudyListResults();
  if (page === 'schedule') updateScheduleResults();
  if (page === 'calendar') updateCalendarView();
  if (page === 'summary') updateSummaryView();
  courseReviewController?.refresh();
  unitPreviewController?.refresh();
  if (page === 'words') {
    ensureWordIndex();
    updateWordLibraryResults();
  }
}
function currentJournalSnapshot() {
  if (journalProfileId !== learners.activeId) {
    journalProfileId = learners.activeId;
    journalPageIndex = 1;
    journalFilters = normalizeLearningJournalFilters();
    journalDays = 7;
    journalControlsExpanded = false;
  }
  const snapshot = getLearningSnapshot(savedLearningFacts(), {
    now: Date.now(),
    page: journalPageIndex,
    days: journalDays,
    filters: journalFilters,
  });
  journalPageIndex = snapshot.page;
  journalFilters = snapshot.filters;
  journalDays = snapshot.days;
  return snapshot;
}
function captureJournalFocus(node) {
  return { ...captureStudyListFocus(node), entry: node.dataset.entry };
}
function restoreJournalFocus(focus) {
  const root = $('learning-review-panel');
  if (!root || document.querySelector('dialog[open]')) return;
  const target =
    (focus.id && $(focus.id)) ||
    [...root.querySelectorAll('[data-action]')].find(
      (node) =>
        node.dataset.action === focus.action &&
        node.dataset.entry === focus.entry &&
        node.dataset.page === focus.page,
    );
  const node =
    target && !target.disabled && target.getClientRects().length
      ? target
      : $('learning-journal-result-count');
  node?.focus({ preventScroll: true });
  if (node?.type === 'search' && focus.start !== null && focus.end !== null)
    node.setSelectionRange(focus.start, focus.end);
}
function renderLearningFootprints() {
  const now = Date.now();
  learningSuggestionProfileId = learners.activeId;
  const snapshot = currentJournalSnapshot();
  wordReferences.observe(learners.activeId, getLearningRecordExposedWordIds(snapshot.recentEntries));
  return renderLearningReview(snapshot, currentLearningRecommendations(now), {
    icon,
    escapeHtml: h,
    profileId: learners.activeId,
    controlsExpanded: journalControlsExpanded,
  });
}
function focusLearningNext() {
  const target =
    document.querySelector('#main-view [data-learning-primary="true"]') ||
    document.querySelector('#main-view [data-action="learning-start"]') ||
    $('main-view');
  target?.focus({ preventScroll: true });
}
function showLearningReview() {
  journalPageIndex = 1;
  page = 'review';
  renderPage();
  const title = $('learning-review-title');
  if (title) {
    title.scrollIntoView({ block: 'start', behavior: 'auto' });
    title.focus({ preventScroll: true });
  } else $('main-view').focus({ preventScroll: true });
}
function currentJournalEntry(button, kind) {
  if (
    !['review', 'calendar', 'summary'].includes(page) ||
    button.dataset.journalProfile !== learners.activeId ||
    (page === 'summary' && button.dataset.summaryToken !== String(summarySessionToken))
  )
    return null;
  return (
    (page === 'calendar'
      ? currentCalendarModel().items
      : page === 'summary'
        ? currentSummaryModel().items
        : currentJournalSnapshot().recentEntries
    ).find((entry) => entry.id === button.dataset.entry && (!kind || entry.kind === kind)) ?? null
  );
}
function showJournalCoursePractice(button) {
  const container =
    page === 'summary'
      ? $('learning-summary-results')
      : page === 'calendar'
        ? $('learning-calendar-results')
        : page === 'review'
          ? $('learning-journal-entries')
          : null;
  if (
    !button ||
    document.querySelector('dialog[open]') ||
    !container?.contains(button) ||
    $(button.id) !== button
  )
    return;
  if (!refreshLearners()) {
    renderPage();
    return;
  }
  const entry = currentJournalEntry(button);
  if (!entry || button.id !== 'journal-course-practice-' + entry.id) return;
  const next = getLearningRecordCoursePracticeFilters(
    entry,
    page === 'summary' ? summaryFilters : page === 'calendar' ? calendarFilters : journalFilters,
  );
  if (!next) return;
  if (page === 'summary') {
    summaryFilters = next;
    summaryPageIndex = 1;
    updateSummaryView();
  } else if (page === 'calendar') {
    calendarFilters = next;
    calendarPageIndex = 1;
    updateCalendarView();
  } else {
    journalFilters = next;
    journalPageIndex = 1;
    refreshSavedLearningFacts();
  }
  const count =
    page === 'summary'
      ? $('learning-summary-count')
      : page === 'calendar'
        ? $('learning-calendar-count')
        : $('learning-journal-result-count');
  count?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  count?.focus({ preventScroll: true });
}
function rememberCalendarDisclosures() {
  calendarControlsExpanded = $('learning-calendar-controls')?.open ?? calendarControlsExpanded;
  calendarDatesExpanded = $('learning-calendar-dates')?.open ?? calendarDatesExpanded;
}
function practiceReturnFocus() {
  return (
    $('learning-summary-count') ||
    $('learning-calendar-count') ||
    $('learning-journal-result-count') ||
    $('main-view')
  );
}
function restoreShortPracticeReturn() {
  const origin = shortPracticeReturn;
  shortPracticeReturn = null;
  if (
    !origin ||
    origin.profileId !== learners.activeId ||
    origin.page !== page ||
    document.querySelector('dialog[open]') ||
    (page === 'summary' && origin.token !== summarySessionToken)
  )
    return;
  const target = origin.node?.isConnected ? origin.node : origin.id ? $(origin.id) : null;
  const focus = target && !target.disabled && target.getClientRects().length ? target : practiceReturnFocus();
  window.scrollTo({ top: origin.scroll, behavior: 'auto' });
  focus?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
  focus?.focus({ preventScroll: true });
}
function startJournalPractice(button) {
  if (!button || document.querySelector('dialog[open]') || button.isConnected === false) return;
  const container =
    page === 'summary'
      ? $('learning-summary-results')
      : page === 'calendar'
        ? $('learning-calendar-results')
        : page === 'review'
          ? $('learning-journal-entries')
          : null;
  if (!container?.contains(button)) return;
  if (!refreshLearners()) return;
  const entry = currentJournalEntry(button);
  const practice = (
    button.dataset.action === 'journal-marked-word-practice'
      ? resolveLearningMarkedWordPractice
      : resolveLearningPractice
  )(savedLearningFacts(), entry?.id, { now: Date.now() });
  if (!practice) {
    refreshSavedLearningFacts();
    toast('这条保留记录已更新，可以从当前记录重新选择。');
    return;
  }
  if (practice.target.mode === 'marked') {
    const marked = getWordPracticeMarkedPractice(
      savedLearningFacts().wordPractice,
      practice.target.attemptId,
    );
    if (!marked || button.dataset.markedCount !== String(marked.wordIds.length)) {
      refreshSavedLearningFacts();
      toast('这次标记的词卡已更新，请从当前记录重新选择。');
      return;
    }
  }
  if (practice.kind === 'warmup') {
    warmupController.begin(practice.contentId);
    return;
  }
  shortPracticeReturn = {
    profileId: learners.activeId,
    page,
    token: summarySessionToken,
    node: button,
    id: button.id,
    scroll: window.scrollY,
  };
  if (practice.kind.startsWith('conversation') || practice.kind.startsWith('foundation')) {
    const controller = practice.kind.startsWith('conversation')
      ? conversationController
      : foundationController;
    if (!controller.begin(practice.contentId, { savedAttemptId: practice.target.attemptId })) {
      shortPracticeReturn = null;
      refreshSavedLearningFacts();
      toast('这次练习记录已更新，请从当前记录重新选择。');
    }
    return;
  }
  if (practice.kind === 'word-practice') {
    const began =
      practice.target.mode === 'marked'
        ? wordPracticeController.beginMarked(practice.target.attemptId, button)
        : wordPracticeController.beginRecord(practice.target.attemptId, button);
    if (!began) {
      shortPracticeReturn = null;
      refreshSavedLearningFacts();
      toast('这次原词卡练习记录已更新，请从当前记录重新选择。');
    }
    return;
  }
  beginLesson(practice.contentId, practice.kind === 'review');
}
function closeRecordedPractice() {
  const hadOrigin = Boolean(shortPracticeReturn);
  restoreShortPracticeReturn();
  return hadOrigin;
}
function calendarOptions() {
  return {
    icon,
    profileId: learners.activeId,
    returnPage: calendarReturnPage,
    controlsExpanded: calendarControlsExpanded,
    datesExpanded: calendarDatesExpanded,
  };
}
function currentCalendarModel() {
  if (calendarProfileId !== learners.activeId) {
    calendarProfileId = learners.activeId;
    calendarFilters = normalizeLearningJournalFilters();
    calendarHorizon = 14;
    calendarDay = null;
    calendarPageIndex = 1;
    calendarControlsExpanded = false;
    calendarDatesExpanded = false;
  }
  const model = getLearningCalendarModel(savedLearningFacts(), {
    filters: calendarFilters,
    horizon: calendarHorizon,
    day: calendarDay,
    page: calendarPageIndex,
  });
  calendarFilters = model.filters;
  calendarHorizon = model.horizon;
  calendarDay = model.selected.id;
  calendarPageIndex = model.page;
  return model;
}
function observeCalendarWords(model) {
  wordReferences.observe(learners.activeId, getLearningRecordExposedWordIds(model.items));
}
function renderCalendarPage() {
  const model = currentCalendarModel();
  observeCalendarWords(model);
  return renderLearningCalendarPage(model, calendarOptions());
}
function restoreCalendarFocus(focus) {
  const root = $('learning-calendar-view');
  if (!root || document.querySelector('dialog[open]')) return;
  const target =
    (focus.id && $(focus.id)) ||
    [...root.querySelectorAll('[data-action]')].find(
      (node) =>
        node.dataset.action === focus.action &&
        node.dataset.entry === focus.entry &&
        node.dataset.page === focus.page,
    );
  const node =
    target && !target.disabled && target.getClientRects().length ? target : $('learning-calendar-count');
  node?.focus({ preventScroll: true });
  if (node?.type === 'search' && focus.start !== null && focus.end !== null)
    node.setSelectionRange(focus.start, focus.end);
}
function updateCalendarView() {
  const root = $('learning-calendar-view');
  if (!root) return;
  const focus = root.contains(document.activeElement) ? captureJournalFocus(document.activeElement) : null;
  rememberCalendarDisclosures();
  const model = currentCalendarModel();
  observeCalendarWords(model);
  $('learning-calendar-results').innerHTML = renderLearningCalendarResults(model, calendarOptions());
  $('learning-calendar-controls').outerHTML = renderLearningCalendarControls(model, calendarOptions());
  const amounts = root.querySelectorAll('.learning-calendar-summary dd');
  if (amounts[0]) amounts[0].textContent = model.summary.records;
  if (amounts[1]) amounts[1].textContent = model.summary.activeDays;
  if (amounts[2]) amounts[2].innerHTML = model.horizon + ' <span>天</span>';
  if (focus) restoreCalendarFocus(focus);
}
function rememberSummaryDisclosures() {
  summaryControlsExpanded = $('learning-summary-controls')?.open ?? summaryControlsExpanded;
  summaryDistributionExpanded = $('learning-summary-distribution')?.open ?? summaryDistributionExpanded;
  summaryCoverageExpanded = $('learning-summary-coverage')?.open ?? summaryCoverageExpanded;
}
function summaryOptions() {
  return {
    icon,
    profileId: learners.activeId,
    token: summarySessionToken,
    returnPage: summaryReturnPage,
    controlsExpanded: summaryControlsExpanded,
    distributionExpanded: summaryDistributionExpanded,
    coverageExpanded: summaryCoverageExpanded,
  };
}
function currentSummaryModel() {
  if (summaryProfileId !== learners.activeId) {
    summaryProfileId = learners.activeId;
    summarySessionToken++;
    summaryFilters = normalizeLearningJournalFilters();
    summaryHorizon = 14;
    summaryPageIndex = 1;
    summaryControlsExpanded = false;
    summaryDistributionExpanded = false;
    summaryCoverageExpanded = false;
    summaryComposing = false;
  }
  const model = getLearningSummaryModel(savedLearningFacts(), {
    filters: summaryFilters,
    horizon: summaryHorizon,
    page: summaryPageIndex,
  });
  summaryFilters = { ...model.filters, scope: { ...model.filters.scope } };
  summaryHorizon = model.horizon;
  summaryPageIndex = model.page;
  return model;
}
function observeSummaryWords(model) {
  wordReferences.observe(learners.activeId, getLearningRecordExposedWordIds(model.items));
}
function renderSummaryPage() {
  const model = currentSummaryModel();
  observeSummaryWords(model);
  return renderLearningSummaryPage(model, summaryOptions());
}
function captureSummaryFocus(node) {
  return {
    ...captureJournalFocus(node),
    horizon: node.dataset.horizon,
    kind: node.dataset.kind,
    day: node.dataset.day,
  };
}
function restoreSummaryFocus(focus) {
  const root = $('learning-summary-view');
  if (!root || document.querySelector('dialog[open]')) return;
  const target =
    (focus.id && $(focus.id)) ||
    [...root.querySelectorAll('[data-action]')].find(
      (node) =>
        node.dataset.action === focus.action &&
        node.dataset.entry === focus.entry &&
        node.dataset.page === focus.page &&
        node.dataset.horizon === focus.horizon &&
        node.dataset.kind === focus.kind &&
        node.dataset.day === focus.day,
    );
  const node =
    target && !target.disabled && target.getClientRects().length ? target : $('learning-summary-count');
  node?.focus({ preventScroll: true });
  if (node?.type === 'search' && focus.start !== null && focus.end !== null)
    node.setSelectionRange(focus.start, focus.end);
}
function updateSummaryView() {
  const root = $('learning-summary-view');
  if (!root || page !== 'summary') return;
  const focus =
    root.contains(document.activeElement) && !document.querySelector('dialog[open]')
      ? captureSummaryFocus(document.activeElement)
      : null;
  rememberSummaryDisclosures();
  const model = currentSummaryModel(),
    options = summaryOptions();
  observeSummaryWords(model);
  $('learning-summary-overview').innerHTML = renderLearningSummaryOverview(model, options);
  $('learning-summary-results').innerHTML = renderLearningSummaryResults(model, options);
  $('learning-summary-distribution-container').innerHTML = renderLearningSummaryDistribution(model, options);
  $('learning-summary-export-container').innerHTML = renderLearningSummaryExport(model, options);
  // Keep the live search node and its caret while dependent select options change.
  const template = document.createElement('template');
  template.innerHTML = renderLearningSummaryControls(model, options);
  const controls = template.content.firstElementChild;
  for (const id of [
    'summary-kind',
    'summary-record-state',
    'summary-sort',
    'summary-word-practice-mode',
    'summary-word-practice-state',
    'summary-outcome',
    'summary-theme',
    'summary-unit',
  ]) {
    const current = $(id),
      next = controls.querySelector('#' + id);
    if (current.innerHTML !== next.innerHTML) current.innerHTML = next.innerHTML;
    current.value = next.value;
  }
  for (const id of ['summary-word-practice-mode', 'summary-word-practice-state']) {
    const current = $(id),
      next = controls.querySelector('#' + id);
    current.disabled = next.disabled;
    current.parentElement.hidden = next.parentElement.hidden;
  }
  $('summary-word-practice-mode-note').hidden = controls.querySelector(
    '#summary-word-practice-mode-note',
  ).hidden;
  $('learning-summary-controls-toggle').innerHTML = controls.querySelector('summary').innerHTML;
  if (!summaryComposing && $('summary-search').value !== model.filters.query)
    $('summary-search').value = model.filters.query;
  if (focus) restoreSummaryFocus(focus);
  return model;
}
function summaryControlCurrent(button) {
  return (
    page === 'summary' &&
    summaryProfileId === learners.activeId &&
    button?.isConnected !== false &&
    !button?.disabled &&
    button?.dataset.summaryProfile === learners.activeId &&
    button.dataset.summaryToken === String(summarySessionToken)
  );
}
function exportLearningSummary(now = Date.now()) {
  let link, url;
  try {
    const report = buildLearningSummaryExport(savedLearningFacts(), {
      horizon: summaryHorizon,
      filters: summaryFilters,
      now,
      profileName: learners.profiles.find((profile) => profile.id === learners.activeId)?.name,
    });
    const blob = new Blob([report.text], { type: 'application/json;charset=utf-8' });
    url = URL.createObjectURL(blob);
    link = document.createElement('a');
    link.href = url;
    link.download = report.filename;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    const downloadUrl = url;
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    url = null;
    toast(`阶段回顾已生成，包含当前范围的 ${report.data.records.length} 条保留记录。`);
  } catch {
    link?.remove();
    if (url) URL.revokeObjectURL(url);
    toast('这次回顾文件暂时没有生成。筛选和记录仍保留，可以再试一次。');
  }
}
function startConversationPractice(conversationId, targetIds, sourceVariant) {
  const conversation = CONVERSATIONS.find((item) => item.id === conversationId);
  if (!conversation) return;
  const targetRoundIds = (Array.isArray(targetIds) ? targetIds : [])
    .filter((id) => conversation.roundIds.includes(id))
    .slice(0, 2);
  const source =
    sourceVariant || ($('conversation-dialog').open ? $('conversation-dialog').dataset.variant : null);
  const sourceIndex = conversation.variants.findIndex((item) => item.id === source);
  const variantId = conversation.variants[(sourceIndex + 1) % conversation.variants.length].id;
  conversationController.begin(conversation.id, { variantId, mode: 'practice', targetRoundIds });
}
function startLearningSuggestion(button) {
  if (
    !button ||
    button.isConnected === false ||
    !['map', 'review'].includes(page) ||
    document.querySelector('dialog[open]') ||
    !$('main-view').contains(button) ||
    button.dataset.learningProfile !== learners.activeId ||
    !refreshLearners()
  )
    return;
  const recommendation =
    learningSuggestionProfileId === learners.activeId
      ? currentLearningRecommendations().find((item) => item.id === button?.dataset?.suggestion)
      : null;
  if (!recommendation) {
    renderPage();
    toast('练习记录已更新，建议已刷新。可以从当前建议继续。');
    focusLearningNext();
    return;
  }
  const target = recommendation.target;
  if (target.attemptId) {
    const controller = target.kind.startsWith('conversation') ? conversationController : foundationController;
    if (!controller.begin(target.id, { savedAttemptId: target.attemptId })) {
      renderPage();
      toast('这次练习记录已更新，请从当前建议重新选择。');
      focusLearningNext();
    }
    return;
  }
  if (target.kind === 'lesson' || target.kind === 'review') {
    const lesson = lessonById(target.id);
    const persistedSave = readStoredLearners()?.profiles.find(
      (profile) => profile.id === learners.activeId,
    )?.save;
    if (
      !lesson ||
      !isLessonUnlocked(lesson, LESSONS, save) ||
      (persistedSave && !isLessonUnlocked(lesson, LESSONS, persistedSave))
    ) {
      renderPage();
      toast('这项任务的开放条件已更新，请查看当前建议。');
      focusLearningNext();
      return;
    }
    beginLesson(target.id, target.kind === 'review');
  } else if (target.kind === 'foundation' || target.kind === 'foundation-practice') {
    const pack = getFoundationPack(target.id);
    if (!pack) return;
    foundationController.begin(pack.id, {
      mode: target.kind === 'foundation' ? 'learn' : 'practice',
      targetActivityIds: (target.targetIds || [])
        .filter((id) => pack.activities.some((activity) => activity.id === id))
        .slice(0, 2),
    });
  } else if (target.kind === 'conversation') {
    conversationController.begin(target.id, { variantId: target.variantId, mode: 'story' });
  } else if (target.kind === 'conversation-practice') {
    startConversationPractice(target.id, target.targetIds, target.variantId);
  } else if (target.kind === 'warmup') {
    if (WARMUPS.some((item) => item.id === target.id)) warmupController.begin(target.id);
  } else if (target.kind === 'unit') {
    unitController.begin(target.id, button);
  } else if (target.kind === 'unit-word-review') {
    unitReviewController.open(button, { limit: 5 });
  } else if (target.kind === 'paths') {
    openPaths();
  } else if (target.kind === 'map') {
    page = 'map';
    renderPage();
    $('adventure-map')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    ($('adventure-map') || $('main-view')).focus({ preventScroll: true });
  }
}
function renderUnitEntry() {
  return renderCourseEntry(save.units, {
    icon,
    courseList: save.courseList,
    listStates: courseListController?.getStates(),
    profileId: learners.activeId,
  });
}

function renderMyCourseList() {
  return renderCourseListHome(save.courseList, save.units, {
    icon,
    states: courseListController?.getStates(),
    profileId: learners.activeId,
  });
}
function refreshCourseListViews() {
  const focused = document.activeElement;
  const wasListControl = Boolean(focused?.closest?.('[data-course-list-control]'));
  const wasInResults = Boolean(
    $('course-results')?.contains(focused) ||
    $('course-list-home-slot')?.contains(focused) ||
    document.querySelector('#unit-catalogue.course-entry')?.contains(focused),
  );
  if (page === 'units') {
    updateCourseResults();
    syncCourseControls();
  }
  if (page === 'study-list') updateStudyListResults();
  if (page === 'map') {
    if ($('course-list-home-slot')) $('course-list-home-slot').innerHTML = renderMyCourseList();
    const entry = document.querySelector('#unit-catalogue.course-entry');
    if (entry) entry.outerHTML = renderUnitEntry();
  }
  unitPreviewController?.refresh();
  if (wasListControl || wasInResults) {
    const id = focused.id?.endsWith('-cancel') ? focused.id.slice(0, -7) : focused.id;
    const target =
      (id && $(id)) ||
      (focused.dataset?.unit &&
        [...document.querySelectorAll('[data-action][data-unit]')].find(
          (node) =>
            node.dataset.action === focused.dataset.action && node.dataset.unit === focused.dataset.unit,
        ));
    if (target && !target.disabled && target.getClientRects().length) target.focus({ preventScroll: true });
    else if (!target && !document.querySelector('dialog[open]'))
      ($('course-search') || $('main-view'))?.focus({ preventScroll: true });
  }
}

function renderUnitReviewNext() {
  return (
    renderUnitReviewEntry(save.unitReviews, { icon, escapeHtml: h }) +
    '<div class="review-schedule-entry"><button type="button" class="secondary-button" data-action="browse-schedule">查看复习日程 ' +
    icon('book') +
    '</button><p>看看现在到期的词和后面的已保存安排。</p></div>'
  );
}
function currentWordSnapshot() {
  const facts = savedLearningFacts();
  return getWordLibrarySnapshot(facts.unitReviews, wordIndex, {
    query: wordQuery,
    queryMode: wordQueryMode,
    examplesIndex: wordExamplesIndex,
    filter: wordFilter,
    reviewState: wordReviewState,
    practiceState: wordPracticeState,
    wordPractice: facts.wordPractice,
    page: wordPageIndex,
    scope: wordScope,
    sort: wordSort,
  });
}
function ensureWordExamples({ retry = false } = {}) {
  if (
    wordQueryMode === 'words' ||
    wordExamplesIndex ||
    wordExamplesLoading ||
    (wordExamplesError && !retry) ||
    !getUnitReviewSummary(savedLearningFacts().unitReviews).enrolledCount
  )
    return;
  wordExamplesLoading = true;
  wordExamplesError = '';
  loadWordExamples()
    .then((index) => {
      wordExamplesIndex = index;
      wordExamplesLoading = false;
      if (page === 'words') updateWordLibraryResults();
    })
    .catch(() => {
      wordExamplesLoading = false;
      wordExamplesError = '原例句资料暂时没有加载成功，可以重试或先按词与词义查找。';
      if (page === 'words') updateWordLibraryResults();
    });
}
function ensureWordIndex() {
  ensureWordExamples();
  if (wordIndex || wordIndexLoading || !getUnitReviewSummary(savedLearningFacts().unitReviews).enrolledCount)
    return;
  wordIndexLoading = true;
  wordIndexError = '';
  loadWordIndex()
    .then((index) => {
      wordIndex = index;
      wordIndexLoading = false;
      if (page === 'words') updateWordLibraryResults();
    })
    .catch(() => {
      wordIndexLoading = false;
      wordIndexError = '词句资料暂时没有加载成功，学习记录仍保留。';
      if (page === 'words') updateWordLibraryResults();
    });
}
function wordLibraryOptions() {
  return {
    icon,
    loading: wordIndexLoading,
    error: wordIndexError,
    examplesLoading: wordExamplesLoading,
    examplesError: wordExamplesError,
    profileId: learners.activeId,
    returnPage: wordReturnPage,
    scopeExpanded: wordScopeExpanded,
  };
}
function acceptWordSnapshot(model) {
  wordLibraryProfileId = learners.activeId;
  wordQuery = model.query;
  wordQueryMode = model.queryMode;
  wordFilter = model.filter;
  wordReviewState = model.reviewState;
  wordPracticeState = model.practiceState;
  wordPageIndex = model.page;
  wordScope = model.scope;
  wordSort = model.sort;
  wordReferences.observe(learners.activeId, model.exposedWordIds);
}
function captureWordLibraryFocus(node) {
  return { ...captureStudyListFocus(node), word: node.dataset.word, filter: node.dataset.filter };
}
function restoreWordLibraryFocus(focus) {
  const root = $('word-library-view');
  if (!root || document.querySelector('dialog[open]')) return;
  const target =
    (focus.id && $(focus.id)) ||
    (focus.action &&
      [...root.querySelectorAll('[data-action]')].find(
        (node) =>
          node.dataset.action === focus.action &&
          node.dataset.word === focus.word &&
          node.dataset.page === focus.page &&
          node.dataset.filter === focus.filter,
      ));
  const node = target && !target.disabled && target.getClientRects().length ? target : $('word-search');
  node?.focus({ preventScroll: true });
  if (node?.type === 'search' && node.setSelectionRange && focus.start !== null && focus.end !== null)
    node.setSelectionRange(focus.start, focus.end);
}
function renderWordsPage() {
  const model = currentWordSnapshot();
  acceptWordSnapshot(model);
  return renderWordLibraryPage(model, wordLibraryOptions());
}
function updateWordLibraryResults() {
  const root = $('word-library-view');
  if (!root) return;
  const focused = root.contains(document.activeElement)
    ? captureWordLibraryFocus(document.activeElement)
    : null;
  wordScopeExpanded = $('word-scope-controls')?.open ?? wordScopeExpanded;
  const model = currentWordSnapshot();
  acceptWordSnapshot(model);
  $('word-results').innerHTML = renderWordLibraryResults(model, wordLibraryOptions());
  $('word-library-stats').outerHTML = renderWordLibraryStats(model);
  $('word-scope-controls').outerHTML = renderWordLibraryScopeControls(model, wordLibraryOptions());
  if ($('word-search').value !== model.query) $('word-search').value = model.query;
  root
    .querySelectorAll('[data-action="word-filter"]')
    .forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.filter === model.filter)));
  if (focused) restoreWordLibraryFocus(focused);
}
function browseWordLibrary(unitId, origin, profileId = learners.activeId) {
  if (!refreshLearners() || profileId !== learners.activeId || (unitId && !getUnitMetadata(unitId)))
    return false;
  if (page === 'review')
    journalControlsExpanded = $('learning-journal-controls')?.open ?? journalControlsExpanded;
  if (page === 'calendar') rememberCalendarDisclosures();
  if (page === 'schedule')
    scheduleScopeExpanded = $('review-schedule-scope-controls')?.open ?? scheduleScopeExpanded;
  if (page === 'summary') rememberSummaryDisclosures();
  if (page === 'words') wordScopeExpanded = $('word-scope-controls')?.open ?? wordScopeExpanded;
  if (page !== 'words') {
    wordReturnPage =
      unitId &&
      ['units', 'footprints', 'study-list', 'schedule', 'calendar', 'summary', 'map', 'review'].includes(page)
        ? page
        : 'review';
    wordReturnOrigin =
      wordReturnPage === page && origin ? { node: origin, focus: captureWordLibraryFocus(origin) } : null;
    wordReturnScroll = wordReturnPage === page ? window.scrollY : 0;
  }
  if (unitId) {
    wordScope = { theme: 'all', unitId };
    wordQuery = '';
    wordQueryMode = 'words';
    wordFilter = 'all';
    wordReviewState = 'all';
    wordPracticeState = 'all';
    wordPageIndex = 1;
  }
  page = 'words';
  ensureWordIndex();
  renderPage();
  window.scrollTo({ top: 0, behavior: 'auto' });
  ($('word-library-title') || $('main-view')).focus({ preventScroll: true });
  return true;
}
function returnFromWordLibrary() {
  wordScopeExpanded = $('word-scope-controls')?.open ?? wordScopeExpanded;
  wordReferences.observe(learners.activeId, currentWordSnapshot().exposedWordIds);
  page = wordReturnPage;
  renderPage();
  window.scrollTo({ top: wordReturnScroll, behavior: 'auto' });
  const focus = wordReturnOrigin?.focus;
  const target =
    (wordReturnOrigin?.node?.isConnected && wordReturnOrigin.node) ||
    (focus?.id && $(focus.id)) ||
    (focus?.action &&
      [...$('main-view').querySelectorAll('[data-action]')].find(
        (node) => node.dataset.action === focus.action && node.dataset.unit === focus.unit,
      ));
  const fallback =
    $('learning-summary-count') ||
    $('learning-calendar-count') ||
    $('review-schedule-count') ||
    $('study-list-search') ||
    $('course-footprints-search') ||
    $('course-search') ||
    $('learning-review-title') ||
    $('main-view');
  (target && !target.disabled && target.getClientRects().length ? target : fallback)?.focus({
    preventScroll: true,
  });
}
function wordLibraryOrigin(node) {
  return node?.isConnected ? node : (node?.id && $(node.id)) || $('word-search') || $('main-view');
}
function wordLibraryControlCurrent(button, model) {
  return (
    page === 'words' &&
    wordLibraryProfileId === learners.activeId &&
    (!Object.hasOwn(button?.dataset ?? {}, 'scopeTheme') ||
      button.dataset.scopeTheme === model.scope.theme) &&
    (!Object.hasOwn(button?.dataset ?? {}, 'scopeUnit') || button.dataset.scopeUnit === model.scope.unitId) &&
    (!Object.hasOwn(button?.dataset ?? {}, 'reviewState') ||
      button.dataset.reviewState === model.reviewState) &&
    (!Object.hasOwn(button?.dataset ?? {}, 'practiceState') ||
      button.dataset.practiceState === model.practiceState) &&
    (!Object.hasOwn(button?.dataset ?? {}, 'wordSort') || button.dataset.wordSort === model.sort)
  );
}
function wordLibraryPracticeActive() {
  return (
    wordPracticeController?.isActive() &&
    (wordCardController?.isActive() || wordLibraryPracticeReturn?.profileId === learners.activeId)
  );
}
function restoreLibraryPracticeInput(node) {
  const values = {
    'word-search': wordQuery,
    'word-scope-theme': wordScope.theme,
    'word-scope-unit': wordScope.unitId,
    'word-sort': wordSort,
    'word-query-mode': wordQueryMode,
    'word-review-state': wordReviewState,
    'word-practice-state': wordPracticeState,
  };
  if (Object.hasOwn(values, node?.id) && node === $(node.id)) node.value = values[node.id];
}
function startLibraryWordRecall(wordId, origin) {
  const model = currentWordSnapshot();
  const selected = wordId ? model.items.find((item) => item.id === wordId && item.due) : null;
  if (
    !wordLibraryControlCurrent(origin, model) ||
    !model.dueCount ||
    (wordId && !selected) ||
    (!wordId && (model.reviewState !== 'all' || model.practiceState !== 'all'))
  ) {
    updateWordLibraryResults();
    toast('这张词的复习安排已更新，可以从当前列表继续。');
    $('word-search')?.focus();
    return;
  }
  unitReviewController.open(wordLibraryOrigin(origin), {
    wordId,
    limit: 5,
    scope: model.scope,
    exposedWordIds: [...wordReferences.get(learners.activeId), ...(wordId ? [wordId] : [])],
  });
}

function restoreWordLibraryPracticeReturn() {
  const origin = wordLibraryPracticeReturn;
  wordLibraryPracticeReturn = null;
  if (!origin) return false;
  if (origin.profileId !== learners.activeId || page !== 'words' || document.querySelector('dialog[open]'))
    return true;
  const target = $(origin.id);
  const node =
    target && $('word-results')?.contains(target) && !target.disabled && target.getClientRects().length
      ? target
      : $('word-search');
  window.scrollTo({ top: origin.scroll, behavior: 'auto' });
  node?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
  node?.focus({ preventScroll: true });
  if (node?.id === 'word-search' && Number.isInteger(origin.start) && Number.isInteger(origin.end))
    node.setSelectionRange?.(origin.start, origin.end);
  return true;
}

function refreshWordLibraryCheckPractice() {
  const origin = wordLibraryPracticeReturn;
  if (!origin || !wordPracticeController?.isActive()) return;
  const current = getLearnedWordPracticeTarget(savedLearningFacts().unitReviews, wordIndex, origin.wordId);
  if (
    origin.profileId === learners.activeId &&
    current &&
    current.unitId === origin.sourceUnitId &&
    current.introducedAt === origin.introducedAt
  )
    return;
  wordPracticeController.cancel({ record: false });
  toast('这词的已学来源记录已更新，可以从当前词库重新选择小练习。');
}

function startWordLibraryCheckPractice(button) {
  if (
    !button ||
    document.querySelector('dialog[open]') ||
    button.isConnected === false ||
    !refreshLearners() ||
    wordPracticeController.isActive()
  )
    return false;
  const model = currentWordSnapshot();
  const facts = savedLearningFacts();
  const target = getLearnedWordCheckPractice(
    facts.unitReviews,
    wordIndex,
    button.dataset.word,
    facts.wordPractice,
    { now: model.now },
  );
  if (
    !wordLibraryControlCurrent(button, model) ||
    button !== $(button.id) ||
    !$('word-results')?.contains(button) ||
    !model.items.some((item) => item.id === button.dataset.word) ||
    !target ||
    button.dataset.wordAttempt !== target.check.attemptId ||
    button.dataset.wordCheckAt !== String(target.check.at) ||
    button.dataset.wordCheckUnit !== target.record.unitId ||
    button.dataset.wordCheckRevision !== target.check.revision ||
    button.dataset.learnedSourceUnit !== target.sourceUnitId ||
    button.dataset.wordIntroduced !== String(target.introducedAt)
  ) {
    if (page === 'words') updateWordLibraryResults();
    toast('这次小练习的保留记录已更新，可以从当前词库重新选择。');
    return false;
  }
  const live = getWordPracticeRecordPractice(save.wordPractice, target.check.attemptId, { now: model.now });
  if (!live || live.mode !== target.record.mode) {
    void persist().then((result) => {
      if (learners.activeId !== button.dataset.wordProfile || page !== 'words') return;
      updateWordLibraryResults();
      toast(
        result?.ok
          ? '待保存的变化已保存，请从当前小练习入口继续。'
          : '这次变化仍未保存，请保持页面打开后再试。',
      );
    });
    return false;
  }
  if (
    live.unitId !== target.record.unitId ||
    live.attempt.startedAt !== target.record.attempt.startedAt ||
    live.wordIds.join(',') !== target.record.wordIds.join(',')
  )
    return false;
  wordScopeExpanded = $('word-scope-controls')?.open ?? wordScopeExpanded;
  const search = $('word-search');
  wordLibraryPracticeReturn = {
    profileId: learners.activeId,
    id: button.id,
    wordId: target.wordId,
    sourceUnitId: target.sourceUnitId,
    introducedAt: target.introducedAt,
    scroll: window.scrollY,
    start: search?.selectionStart,
    end: search?.selectionEnd,
  };
  const began = wordPracticeController.beginRecord(target.check.attemptId, button, {
    returnTo: 'word-library',
    expectedSnapshot: JSON.stringify(live.attempt),
  });
  if (!began) {
    wordLibraryPracticeReturn = null;
    updateWordLibraryResults();
    toast('这次小练习的保留记录已更新，可以从当前词库重新选择。');
  }
  return began;
}
function currentCourseOptions(now = Date.now()) {
  return {
    query: courseQuery,
    type: courseType,
    theme: courseTheme,
    status: courseStatus,
    view: courseView,
    groupId: courseGroupId,
    page: coursePageIndex,
    paginated: true,
    icon,
    now,
    courseList: save.courseList,
    listStates: courseListController?.getStates(),
    profileId: learners.activeId,
  };
}
function footprintsOptions() {
  return {
    icon,
    profileId: learners.activeId,
    returnPage: footprintsReturnPage,
    expandedGroups: footprintsExpanded,
  };
}
function scheduleOptions() {
  return {
    icon,
    profileId: learners.activeId,
    returnPage: scheduleReturnPage,
    scopeExpanded: scheduleScopeExpanded,
  };
}
function currentScheduleModel() {
  const model = getReviewScheduleModel(savedLearningFacts().unitReviews, scheduleFilters);
  scheduleFilters = { scope: model.scope, horizon: model.horizon, day: model.selected.id };
  scheduleProfileId = learners.activeId;
  return model;
}
function restoreScheduleFocus(focus) {
  if (document.querySelector('dialog[open]')) return;
  const root = $('review-schedule-view');
  if (!root) return;
  const target =
    (focus.id && $(focus.id)) ||
    (focus.action &&
      [...root.querySelectorAll('[data-action]')].find(
        (node) => node.dataset.action === focus.action && node.dataset.unit === focus.unit,
      ));
  (target && !target.disabled && target.getClientRects().length ? target : $('review-schedule-count'))?.focus(
    { preventScroll: true },
  );
}
function updateScheduleResults() {
  const root = $('review-schedule-view');
  if (!root) return;
  const focus = root.contains(document.activeElement) ? captureStudyListFocus(document.activeElement) : null;
  const model = currentScheduleModel();
  $('review-schedule-results').innerHTML = renderReviewScheduleResults(model, scheduleOptions());
  $('review-schedule-summary').outerHTML = renderReviewScheduleSummary(model.summary);
  const themes = $('review-schedule-theme'),
    units = $('review-schedule-unit'),
    horizon = $('review-schedule-horizon');
  if (themes) themes.value = model.scope.theme;
  if (units) {
    units.innerHTML =
      '<option value="all">当前主题的全部课程</option>' +
      model.courseOptions
        .map(
          (item) =>
            `<option value="${h(item.id)}">${h(item.title.replace(/[A-Za-z][A-Za-z'’.-]*/gu, '…'))}</option>`,
        )
        .join('');
    units.value = model.scope.unitId;
  }
  if (horizon) horizon.value = String(model.horizon);
  const title = $('review-schedule-scope-toggle');
  if (title)
    title.textContent =
      '范围：' + model.label.replace(/[A-Za-z][A-Za-z'’.-]*/gu, '…') + ' · 查看 ' + model.horizon + ' 天';
  if (focus) restoreScheduleFocus(focus);
}

function studyListOptions() {
  return {
    icon,
    profileId: learners.activeId,
    returnPage: studyListReturnPage,
    states: courseListController?.getStates(),
  };
}
function currentStudyListModel() {
  const model = getStudyListModel(save.courseList, savedLearningFacts().units, studyListFilters);
  studyListFilters = {
    query: model.query,
    theme: model.theme,
    status: model.status,
    sort: model.sort,
    priorityOnly: model.priorityOnly,
    page: model.page,
  };
  studyListProfileId = learners.activeId;
  return model;
}
function captureStudyListFocus(node) {
  return {
    id: node.id,
    action: node.dataset.action,
    unit: node.dataset.unit,
    page: node.dataset.page,
    start: typeof node.selectionStart === 'number' ? node.selectionStart : null,
    end: typeof node.selectionEnd === 'number' ? node.selectionEnd : null,
  };
}
function restoreStudyListFocus(focus) {
  const root = $('study-list-view');
  if (!root || document.querySelector('dialog[open]')) return;
  const target =
    (focus.id && $(focus.id)) ||
    (focus.action &&
      [...root.querySelectorAll('[data-action]')].find(
        (node) =>
          node.dataset.action === focus.action &&
          node.dataset.unit === focus.unit &&
          node.dataset.page === focus.page,
      ));
  const node = target && !target.disabled && target.getClientRects().length ? target : $('study-list-search');
  node?.focus({ preventScroll: true });
  if (
    node?.setSelectionRange &&
    focus.start !== null &&
    focus.end !== null &&
    ['search', 'text'].includes(node.type)
  )
    node.setSelectionRange(focus.start, focus.end);
}
function updateStudyListResults() {
  const root = $('study-list-view');
  if (!root) return;
  const focus = root.contains(document.activeElement) ? captureStudyListFocus(document.activeElement) : null;
  const model = currentStudyListModel();
  $('study-list-results').innerHTML = renderStudyListResults(model, studyListOptions());
  $('study-list-summary').outerHTML = renderStudyListSummary(model.summary);
  for (const key of ['theme', 'status', 'sort'])
    if ($('study-list-' + key)) $('study-list-' + key).value = model[key];
  if ($('study-list-search')) $('study-list-search').value = model.query;
  if ($('study-list-priority-only')) $('study-list-priority-only').checked = model.priorityOnly;
  if (focus) restoreStudyListFocus(focus);
}
function currentFootprintsModel() {
  const model = getCourseFootprints(savedLearningFacts().units, footprintsFilters);
  footprintsFilters = {
    query: model.query,
    filter: model.filter,
    theme: model.theme,
    sort: model.sort,
    page: model.page,
  };
  footprintsProfileId = learners.activeId;
  return model;
}
function captureFootprintsFocus(node) {
  return {
    id: node.id,
    action: node.dataset.action,
    group: node.dataset.group,
    unit: node.dataset.unit,
    page: node.dataset.page,
    start: typeof node.selectionStart === 'number' ? node.selectionStart : null,
    end: typeof node.selectionEnd === 'number' ? node.selectionEnd : null,
  };
}
function restoreFootprintsFocus(focus) {
  const root = $('course-footprints-view');
  if (!root || document.querySelector('dialog[open]')) return;
  const target =
    (focus.id && $(focus.id)) ||
    (focus.action &&
      [...root.querySelectorAll('[data-action]')].find(
        (node) =>
          node.dataset.action === focus.action &&
          node.dataset.group === focus.group &&
          node.dataset.unit === focus.unit &&
          node.dataset.page === focus.page,
      ));
  const usable = target && !target.disabled && target.getClientRects().length;
  const selected = usable ? target : $('course-footprints-search');
  selected?.focus({ preventScroll: true });
  if (
    usable &&
    typeof selected.setSelectionRange === 'function' &&
    focus.start !== null &&
    focus.end !== null
  )
    selected.setSelectionRange(focus.start, focus.end);
}
function updateFootprintsResults() {
  const region = $('course-footprints-results');
  if (!region) return;
  const focus = region.contains(document.activeElement)
    ? captureFootprintsFocus(document.activeElement)
    : null;
  const model = currentFootprintsModel();
  region.innerHTML = renderCourseFootprintsResults(model, footprintsOptions());
  $('course-footprints-summary').outerHTML = renderCourseFootprintsSummary(model.summary);
  for (const key of ['filter', 'theme', 'sort']) {
    const control = $('course-footprints-' + key);
    if (control) control.value = model[key];
  }
  const search = $('course-footprints-search');
  if (search && search.value !== model.query) search.value = model.query;
  if (focus) restoreFootprintsFocus(focus);
}
function syncCourseControls() {
  if ($('course-list-count')) $('course-list-count').textContent = getListedCourseIds(save.courseList).length;
  if (courseGroupId === 'all') document.querySelector('.course-selected-group')?.remove();
  if ($('course-theme')) $('course-theme').value = courseTheme;
  if ($('course-status')) $('course-status').value = courseStatus;
  document
    .querySelectorAll('[data-action="filter-courses"]')
    .forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.type === courseType)));
  document
    .querySelectorAll('[data-action="course-view"]')
    .forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.view === courseView)));
}
function updateCourseResults() {
  if (!$('course-results')) return;
  if ($('course-list-count')) $('course-list-count').textContent = getListedCourseIds(save.courseList).length;
  const now = Date.now();
  coursePageIndex = getCourseDirectory(save.units, currentCourseOptions(now)).page;
  $('course-results').innerHTML = renderCourseCards(save.units, currentCourseOptions(now));
  const note = document.querySelector('.course-intro .unit-record-note');
  const summary = getCourseProgress(save.units, { now });
  if (note)
    note.textContent = `这份档案已完整完成 ${summary.completedCount} / ${summary.totalCount} 个单元。完整单元与原十八关、星数和今日目标分别记录。`;
}
function expressionAlternatives(step) {
  const examples = getExpressionExamples(step).filter((value) => value !== step.reference);
  return examples.length
    ? `<div class="expression-examples"><span>也可以这样表达</span><ul>${examples.map((value) => `<li lang="en">${h(value)}</li>`).join('')}</ul><small>说法可以不同。对照要表达的意思，再决定是否想调整。</small></div>`
    : '';
}
function renderFoundationEntry() {
  const summary = getFoundationSummary(save.foundations);
  return `<section class="foundation-entry" aria-labelledby="foundation-entry-title"><span class="foundation-entry-icon">${icon('book')}</span><div><h2 id="foundation-entry-title">基础词卡，认一认再配一句</h2><p>饮料与午餐、地点、价钱：先看词卡，再听或看词找图。已完成 ${summary.completedCount} / ${summary.totalCount} 个基础包。</p></div><button type="button" class="secondary-button" data-action="foundation-start">选一个基础包 ${icon('arrow')}</button></section>`;
}
function renderConversationEntry() {
  const summary = getConversationSummary(save.conversations);
  return `<section class="conversation-entry" aria-labelledby="conversation-entry-title"><span class="conversation-entry-icon">${icon('cup')}</span><div><span class="eyebrow">PUT YOUR ENGLISH TO USE</span><h2 id="conversation-entry-title">跟着故事，多聊几句</h2><p>点餐、问路、购物：先看词卡，再走完五轮对话。已走完 ${summary.completedCount} / ${CONVERSATIONS.length} 个场景。</p></div><button type="button" class="secondary-button" data-action="conversation-start">选一段对话 ${icon('arrow')}</button></section>`;
}
function formatPracticeTime(timestamp) {
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'short', day: 'numeric' }).format(
        timestamp,
      )
    : '';
}
function renderConversationProgress() {
  const summary = getConversationSummary(save.conversations);
  const difficulties = getConversationDifficulties(save.conversations);
  return `<section class="conversation-progress-summary" aria-labelledby="conversation-progress-title"><div class="journey-heading"><div><span class="eyebrow">ONE MORE LITTLE CONVERSATION</span><h2 id="conversation-progress-title">卡点再练</h2><p>从近期对话里选一句再用。词卡和朗读随时可看。</p></div><button type="button" class="ghost-button" data-action="conversation-start">换个情境再聊 ${icon('arrow')}</button></div><p class="conversation-progress-count">已走完 ${summary.completedCount} / ${CONVERSATIONS.length} 个场景 · 近期完成 ${summary.practiceCount} 次专项复练</p>${
    difficulties.length
      ? `<div class="conversation-difficulty-list">${difficulties
          .map((item) => {
            const conversation = CONVERSATIONS.find((scene) => scene.id === item.conversationId);
            if (!conversation) return '';
            const related = difficulties.find(
              (other) =>
                other.conversationId === item.conversationId &&
                other.roundId !== item.roundId &&
                other.practiceStatus !== 'smooth',
            );
            const targets = [item.roundId, ...(related ? [related.roundId] : [])];
            return `<article class="conversation-difficulty-card" data-conversation="${h(item.conversationId)}" data-round="${h(item.roundId)}"><div><span class="conversation-difficulty-scene">${icon(conversation.icon)} ${h(conversation.title)}</span><h3>${h(item.title)}</h3><p>${h(item.reason)}</p><div class="conversation-difficulty-meta"><span>${item.wrongCount ? `曾有 ${item.wrongCount} 个不同错选` : '曾借助答案支架'}</span>${item.hintCount ? `<span>提示 ${item.hintCount} 次</span>` : ''}${item.referenceCount ? `<span>参考 ${item.referenceCount} 次</span>` : ''}${item.lastPracticedAt ? `<span>${h(formatPracticeTime(item.lastPracticedAt))} 已复练</span>` : ''}</div></div><div class="conversation-difficulty-actions"><span>${item.practiceStatus === 'smooth' ? '这次顺利，历史保留' : item.lastPracticedAt ? '这轮可以继续练' : '还没专项复练'}</span><button type="button" class="secondary-button" data-action="conversation-practice" data-conversation="${h(item.conversationId)}" data-variant="${h(item.variantId)}" data-targets="${h(targets.join(','))}">练三轮 ${icon('rotate')}</button></div></article>`;
          })
          .join('')}</div>`
      : `<div class="conversation-empty"><span>${icon('leaf')}</span><div><h3>${summary.attemptCount ? '近期没有待练的卡点' : '先聊一段，再把需要的句子留下'}</h3><p>${summary.attemptCount ? '也可以换一种路线或选择，把熟悉的句型再用一次。' : '对话中实际遇到的错选、提示和参考会出现在这里。'}</p></div></div>`
  }</section>`;
}
function renderFoundationProgress() {
  const summary = getFoundationSummary(save.foundations);
  const difficulties = getFoundationDifficulties(save.foundations);
  return `<section class="foundation-progress-summary" aria-labelledby="foundation-progress-title"><div class="journey-heading"><div><span class="eyebrow">WORDS FOR YOUR NEXT LITTLE TASK</span><h2 id="foundation-progress-title">词句再练</h2><p>把近期选混或借助提示的词句，拿出来再试三个小项目。</p></div><button type="button" class="ghost-button" data-action="foundation-start">选一个基础包 ${icon('arrow')}</button></div><p class="foundation-progress-count">已完成 ${summary.completedCount} / ${summary.totalCount} 个基础包 · 近期完成 ${summary.practiceCount} 次词句复练</p>${
    difficulties.length
      ? `<div class="foundation-difficulty-list">${difficulties
          .map((item) => {
            const pack = getFoundationPack(item.packId);
            if (!pack) return '';
            const related = difficulties.find(
              (other) =>
                other.packId === item.packId &&
                other.activityId !== item.activityId &&
                other.practiceStatus !== 'smooth',
            );
            const targets = [item.activityId, ...(related ? [related.activityId] : [])];
            return `<article class="foundation-difficulty-card" data-pack="${h(item.packId)}" data-activity="${h(item.activityId)}"><div><span class="foundation-difficulty-scene">${icon(pack.icon)} ${h(pack.title)}</span><h3>${h(item.title)}</h3><p>${h(item.reason)}</p><div class="foundation-difficulty-meta"><span>${item.wrongCount ? `近期有 ${item.wrongCount} 条错选记录` : '曾主动查看提示或参考'}</span>${item.hintCount ? `<span>提示 ${item.hintCount} 次</span>` : ''}${item.referenceCount ? `<span>参考 ${item.referenceCount} 次</span>` : ''}${item.lastPracticedAt !== null ? `<span>${h(formatPracticeTime(item.lastPracticedAt))} 已复练</span>` : ''}</div></div><div class="foundation-difficulty-actions"><span>${item.practiceStatus === 'smooth' ? '这次顺利，历史保留' : item.lastPracticedAt !== null ? '这轮还可以再练' : '还没做词句复练'}</span><button type="button" class="secondary-button" data-action="foundation-practice" data-pack="${h(item.packId)}" data-targets="${h(targets.join(','))}">练三个项目 ${icon('rotate')}</button></div></article>`;
          })
          .join('')}</div>`
      : `<div class="foundation-empty"><span>${icon('leaf')}</span><div><h3>${summary.attemptCount ? '近期没有需要复练的词句' : '先认一组词卡，再把词句用一次'}</h3><p>${summary.attemptCount ? '可以重开基础包，或把词句接到一段情景对话里。' : '实际错选、主动提示和直接参考会留下可再练的项目。'}</p></div></div>`
  }</section>`;
}
function getFoundationBridge(packId) {
  const pack = getFoundationPack(packId);
  if (!pack) return null;
  const storedSave = readStoredLearners()?.profiles.find((profile) => profile.id === learners.activeId)?.save;
  const nextId = getPathProgress(save, LESSONS)?.nextLessonId;
  const lesson = pack.bridge.lessonIds.includes(nextId) ? lessonById(nextId) : null;
  // A tab retains its local preferences, but a bridge also checks the persisted
  // learner so another tab's stricter starting point cannot be bypassed here.
  if (
    lesson &&
    isLessonUnlocked(lesson, LESSONS, save) &&
    (!storedSave || isLessonUnlocked(lesson, LESSONS, storedSave))
  ) {
    return {
      kind: 'lesson',
      id: lesson.id,
      label: `沿路线练：${lesson.title}`,
      reason: '这站和刚认识的词句有关，正式任务也会提供自己的词卡。',
    };
  }
  const conversation = CONVERSATIONS.find((scene) => scene.id === pack.bridge.conversationId);
  return conversation
    ? {
        kind: 'conversation',
        id: conversation.id,
        label: `接着聊：${conversation.title}`,
        reason: pack.bridge.reason,
      }
    : null;
}
function beginFoundationBridge(target) {
  if (!refreshLearners()) {
    renderPage();
    return false;
  }
  const pack = FOUNDATION_PACKS.find((item) =>
    target?.kind === 'lesson'
      ? item.bridge.lessonIds.includes(target.id)
      : target?.kind === 'conversation' && item.bridge.conversationId === target.id,
  );
  const current = pack && getFoundationBridge(pack.id);
  if (!current) {
    page = 'map';
    renderPage();
    $('main-view').focus({ preventScroll: true });
    return false;
  }
  if (current.kind === 'lesson') beginLesson(current.id);
  else conversationController.begin(current.id);
  return true;
}
function renderPathBanner() {
  const progress = getPathProgress(save, LESSONS);
  const path = LEARNING_PATHS.find((item) => item.id === save.profile.pathId);
  if (!path || !progress) return '';
  return `<section class="path-banner" aria-label="当前学习路线"><span class="path-banner-icon">${icon(path.icon)}</span><div><span class="eyebrow">你的用途路线</span><h2>${h(path.title)}</h2><p>${progress.isComplete ? '这条路线已经走完，可以换个目标继续探索。' : h(path.subtitle)} · ${progress.completedCount} / ${progress.totalCount} 站</p></div><button type="button" class="ghost-button" data-action="open-paths">${progress.isComplete ? '选个新目标' : '查看路线'} ${icon('arrow')}</button></section>`;
}
function renderPathPicker() {
  const selected = LEARNING_PATHS.find((path) => path.id === save.profile.pathId);
  const progress = selected && getPathProgress(save, LESSONS, selected.id);
  $('path-dialog').innerHTML =
    `<div class="settings-topbar"><div><span class="eyebrow">ENGLISH FOR YOUR EVERYDAY</span><h2 id="path-title">想把英语用在哪里？</h2></div><button type="button" class="icon-button" data-action="close-paths" aria-label="关闭学习路线">${icon('close')}</button></div><p class="context-line">选一个用途，接下来的新任务会优先沿这条路线走。今天已完成的目标会保留。</p><div class="path-grid"><button type="button" class="path-card" data-action="select-path" data-path="free" aria-pressed="${save.profile.pathId === 'free'}">${icon('compass')}<h3>随心探索</h3><p>自己挑小岛，按喜欢的节奏前进。</p><span>六个场景，自由选择</span></button>${LEARNING_PATHS.map(
      (path) => {
        const route = getPathProgress(save, LESSONS, path.id);
        return `<button type="button" class="path-card" data-action="select-path" data-path="${path.id}" aria-pressed="${save.profile.pathId === path.id}">${icon(path.icon)}<h3>${h(path.title)}</h3><p>${h(path.description)}</p><span>${route.completedCount} / ${route.totalCount} 站 · ${h(path.subtitle)}</span></button>`;
      },
    ).join('')}</div>${
      selected
        ? `<details class="path-details" open><summary>${h(selected.title)} · ${progress.completedCount} / ${progress.totalCount} 站</summary><p class="context-line">${h(selected.outcome)}</p><ol class="path-steps">${selected.lessonIds
            .map((id, index) => {
              const lesson = lessonById(id);
              const completed = Boolean(save.completed[id]);
              const unlocked = isLessonUnlocked(lesson, LESSONS, save);
              return `<li><button class="path-step" type="button" data-action="path-lesson" data-lesson="${id}" data-state="${completed ? 'done' : unlocked ? 'open' : 'locked'}"><span class="path-step-dot">${icon(completed ? 'check' : unlocked ? 'flag' : 'lock')}</span><span class="path-step-copy"><strong>${index + 1}. ${h(lesson.title)}</strong><span>${h(zoneById(lesson.zoneId).title)} · ${completed ? '已完成，可以再练' : unlocked ? '可以开始' : '完成本区域前一关后开放'}</span></span>${unlocked ? icon('arrow') : ''}</button></li>`;
            })
            .join('')}</ol></details>`
        : ''
    }<div class="settings-footer"><span>${selected ? '每次走一站，也是一点进步。' : '也可以直接从地图出发，随时再来选择。'}</span>${progress?.nextLessonId ? `<button type="button" class="primary-button" data-action="path-lesson" data-lesson="${progress.nextLessonId}">出发到下一站 ${icon('arrow')}</button>` : `<button type="button" class="primary-button" data-action="close-paths">按这个目标探索 ${icon('arrow')}</button>`}</div>`;
}
function openPaths() {
  stopSpeaking();
  if ($('settings-dialog').open) closeDialog($('settings-dialog'));
  renderPathPicker();
  openDialog($('path-dialog'));
}
function renderDailyMission() {
  const daily = getDailyProgress(save, LESSONS);
  const firstPending = daily.tasks.find((task) => !task.done)?.id;
  const hasReviews = daily.tasks.some((task) => task.type === 'review');
  const description = daily.isComplete
    ? '愿意的话，可以继续故事；也可以下次再来。'
    : hasReviews
      ? '一个故事任务，几句旧表达。按自己的节奏完成就好。'
      : '三个小步骤，约三分钟练会一句。按自己的节奏完成就好。';
  const dateLabel = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
  }).format(new Date());
  return `<section class="daily-mission" aria-labelledby="daily-title">
    <div class="daily-heading"><span class="eyebrow">${icon('leaf')} ${h(dateLabel)} · 18个短关的今日小目标</span><h2 id="daily-title">${daily.isComplete ? '今天的小目标，完成了。' : Object.keys(save.completed).length ? '带着学过的话，再走一小步。' : '今天，先学会一句能用的话。'}</h2><p>${h(description)}</p><div class="daily-progress"><span>已完成 ${daily.completedCount} / ${daily.totalCount}</span><progress value="${daily.completedCount}" max="${Math.max(1, daily.totalCount)}" aria-label="今日小目标完成进度"></progress></div></div>
    <div class="daily-task-list">${daily.tasks
      .map((task) => {
        const lesson = lessonById(task.lessonId);
        if (!lesson) return '';
        const isReview = task.type === 'review';
        const description = isReview
          ? '换个情境，先不看提示回忆一句。'
          : task.isReplay
            ? '重走熟悉的故事，试着更自然地表达。'
            : lesson.learningGoal || lesson.subtitle;
        return `<div class="daily-task" data-done="${task.done}" data-type="${task.type}" data-task="${h(task.id)}"><span class="task-icon">${icon(task.done ? 'check' : isReview ? 'rotate' : 'flag')}</span><div class="task-copy"><span>${isReview ? '回忆一句 · 约 1 分钟' : task.isReplay ? '再用一次 · 约 3 分钟' : '故事任务 · 约 3 分钟'}</span><h3>${h(lesson.title)}</h3><p>${h(description)}</p></div>${task.done ? `<span class="daily-task-done">${icon('check')} 完成了</span>` : `<button type="button" class="${task.id === firstPending ? 'primary-button' : 'secondary-button'} task-start" data-action="${isReview ? 'start-review' : 'start-lesson'}" data-lesson="${lesson.id}">${isReview ? '试着回忆' : task.isReplay ? '再练一次' : '开始任务'} ${icon('arrow')}</button>`}</div>`;
      })
      .join('')}</div>
  </section>`;
}
function renderZoneStory(zone) {
  const chapters = LESSONS.filter((lesson) => lesson.zoneId === zone.id).sort((a, b) => a.order - b.order);
  const finished = chapters.every((lesson) => save.completed[lesson.id]);
  const next = nextLesson(zone.id);
  return `<div class="zone-story" data-color="${zone.color}"><div><span class="story-kicker">${icon(zone.icon)} ${h(zone.title)} · 三站小故事</span><h2 class="story-title">${h(zone.story?.title || zone.title)}</h2><p class="story-copy">${h(finished ? zone.story?.conclusion || zone.description : zone.story?.introduction || zone.description)}</p></div>${finished && zone.story?.badge ? `<span class="chapter-badge">${icon('flag')} ${h(zone.story.badge)}</span>` : ''}<ol class="chapter-progress" aria-label="故事进度">${chapters.map((lesson) => `<li class="chapter-step" data-state="${save.completed[lesson.id] ? 'done' : lesson.id === next.id ? 'active' : 'pending'}"><span class="chapter-dot">${save.completed[lesson.id] ? icon('check') : lesson.order + 1}</span><span>${h(lesson.title)}</span></li>`).join('')}</ol></div>`;
}
function renderMap() {
  return renderHomePage(savedLearningFacts(), {
    owner: learners.activeId,
    icon,
    dueCount: getDueReviews(save).length + getUnitReviewSummary(save.unitReviews).dueCount,
  });
}
function renderAdventureMap() {
  const zone = zoneById(selectedZone) || ZONES[0];
  const next = nextLesson(zone.id);
  const dailyCoversNext = getDailyProgress(save, LESSONS).tasks.some(
    (task) => task.type === 'lesson' && !task.done && task.lessonId === next.id,
  );
  const positions = [
    [14, 65],
    [32, 37],
    [48, 70],
    [62, 27],
    [77, 60],
    [89, 31],
  ];
  const doneCount = Object.keys(save.completed).length;
  return `<section class="page-intro"><button type="button" class="ghost-button" data-action="navigate" data-page="map">返回学习首页 ${icon('arrow')}</button><h1>场景地图</h1><p class="intro-copy">选择一个小岛，练习理解、拼句和表达。</p></section>
    <div class="adventure-layout">
      <section id="adventure-map" class="map-panel" tabindex="-1" aria-label="选择一个情景世界"><div class="map-topline"><span>${icon('compass')} 你的冒险地图</span><span>${doneCount} / ${LESSONS.length} 关已完成</span></div><div class="island-map"><img class="map-art" src="assets/island-map.svg" alt="六个学习岛屿由小路相连的探险地图" />${ZONES.map((item, index) => `<button type="button" class="map-node" style="--node-x:${positions[index][0]}%;--node-y:${positions[index][1]}%" data-action="select-zone" data-zone="${item.id}" data-state="${completedInZone(item.id) === 3 ? 'done' : item.id === zone.id ? 'active' : 'open'}" aria-label="${h(item.title)}，已完成 ${completedInZone(item.id)} / 3 关" aria-pressed="${item.id === zone.id}"><span class="node-orb">${completedInZone(item.id) === 3 ? icon('check') : icon(item.icon)}</span><span class="node-label">${h(item.title)}</span><span class="node-meta">${completedInZone(item.id)} / 3</span></button>`).join('')}</div><div class="map-caption"><span><i class="legend-dot active"></i>当前探索</span><span><i class="legend-dot done"></i>区域完成</span><span>点一个小岛，就能出发</span></div></section>
      <aside class="quest-sidebar" data-daily-overlap="${dailyCoversNext}"><div class="companion-card">${foxIllustration()}<span class="companion-note">“我们只走一小步，就很好。”</span></div><span class="quest-eyebrow">${h(zone.title)} · 下一站</span><h2>${h(next.title)}</h2><p class="quest-description">${h(next.learningGoal || next.subtitle)}</p><div class="quest-meta"><span>${icon('clock')} 约 ${next.minutes} 分钟</span><span>${icon('sparkles')} 3 个小任务</span></div><button class="primary-button" type="button" data-action="start-lesson" data-lesson="${next.id}">${save.completed[next.id] ? '再探索一次' : '开始这一关'} ${icon('arrow')}</button><div class="zone-progress"><div><span>这片小岛的足迹</span><span>${completedInZone(zone.id)} / 3</span></div><div class="progress-track" role="progressbar" aria-label="区域通关进度" aria-valuenow="${completedInZone(zone.id)}" aria-valuemin="0" aria-valuemax="3"><div class="progress-fill" style="width:${(completedInZone(zone.id) / 3) * 100}%"></div></div></div></aside>
    </div>
    ${renderWarmupEntry()}${renderFoundationEntry()}${renderConversationEntry()}${renderPathBanner()}
    <section class="journey-section" aria-labelledby="journey-title"><div class="journey-heading"><div><span class="eyebrow">CHOOSE YOUR NEXT CHAPTER</span><h2 id="journey-title">想去哪里看看？</h2></div><span class="section-note">选择场景，再按自己的节奏前进</span></div><div class="zone-grid">${ZONES.map((item) => `<button class="zone-card" type="button" data-action="select-zone" data-zone="${item.id}" data-color="${item.color}" data-active="${item.id === zone.id}"><span class="zone-icon">${icon(item.icon)}</span><span class="zone-title">${h(item.title)}</span><span class="zone-subtitle">${h(item.subtitle)}</span><span class="zone-completion">${completedInZone(item.id)} / 3 关 ${item.id === zone.id ? icon('arrow') : ''}</span></button>`).join('')}</div>${renderZoneStory(zone)}<div class="lesson-list">${LESSONS.filter(
      (lesson) => lesson.zoneId === zone.id,
    )
      .sort((a, b) => a.order - b.order)
      .map((lesson) => {
        const complete = save.completed[lesson.id];
        const unlocked = isLessonUnlocked(lesson, LESSONS, save);
        return `<button type="button" class="lesson-card" data-action="${unlocked ? 'start-lesson' : 'locked-lesson'}" data-lesson="${lesson.id}" data-state="${complete ? 'done' : unlocked ? 'open' : 'locked'}" aria-label="${h(lesson.title)}，${complete ? '已通关' : unlocked ? '可以开始' : '完成前一关后开放'}"><span class="lesson-number">${complete ? icon('check') : unlocked ? String(lesson.order + 1).padStart(2, '0') : icon('lock')}</span><span class="lesson-info"><h3>${h(lesson.title)}</h3><p>${h(lesson.subtitle)}</p></span><span class="lesson-level lesson-card-level">${h(LEVELS.find((item) => item.id === lesson.level)?.title || '轻松启程')}</span><span class="lesson-stars">${starsMarkup(complete?.bestStars || complete?.stars || 0)}</span><span class="lesson-status">${complete ? '再练一次' : unlocked ? '去探索' : '待解锁'}${unlocked ? icon('arrow') : ''}</span></button>`;
      })
      .join('')}</div></section>${renderDailyMission()}`;
}
function formatDue(timestamp) {
  if (!Number.isFinite(timestamp)) return '稍后再练';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dayTime = (time) => {
    const parts = Object.fromEntries(formatter.formatToParts(time).map((part) => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  };
  const days = Math.round((dayTime(timestamp) - dayTime(Date.now())) / 86400000);
  return days <= 0
    ? '今天可以复习'
    : days === 1
      ? '明天再见'
      : new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' }).format(
          timestamp,
        ) + '再见';
}
function renderReview() {
  const dueIds = getDueReviews(save);
  const completed = LESSONS.filter((lesson) => save.completed[lesson.id]);
  return `<section class="page-intro"><span class="eyebrow">${icon('rotate')} THE MEMORY CAMPSITE</span><h1>歇一会儿，<span>把表达留下。</span></h1><p class="intro-copy">先不看提示，试着回忆一句。记住了，下次隔久一点再见；忘了，明天再试。</p></section><div class="review-summary"><span>${icon('leaf')} ${dueIds.length ? `短关今天有 ${dueIds.length} 句，等你回来` : '短关今天没有到期回忆，按你的节奏来'}</span><span>已收集 ${completed.length} 句短关表达</span>${dueIds.length ? `<button class="secondary-button" type="button" data-action="start-due-review">回忆今天的一句 ${icon('arrow')}</button>` : ''}</div>${renderUnitReviewNext()}<div class="course-footprints-entry"><button type="button" class="secondary-button" data-action="browse-footprints">查看课程足迹 ${icon('book')}</button><p>按学习组找回练过的课程，继续上次的进度。</p></div><div class="learning-calendar-entry"><button type="button" id="review-calendar-open" class="secondary-button" data-action="browse-calendar" data-calendar-profile="${h(learners.activeId)}">查看学习日历 ${icon('book')}</button><button type="button" id="review-summary-open" class="secondary-button" data-action="browse-summary" data-summary-profile="${h(learners.activeId)}">查看阶段学习回顾 ${icon('book')}</button></div>${renderScenarioDeskEntry(learners.activeId)}${renderLearningUnfinishedEntry({ icon, profileId: learners.activeId, location: 'review' })}${renderLearningFootprints()}${renderFoundationProgress()}${renderConversationProgress()}${
    completed.length
      ? `<div class="review-layout">${[...completed]
          .sort((a, b) => (save.reviews[a.id]?.dueAt || 0) - (save.reviews[b.id]?.dueAt || 0))
          .map(
            (lesson) =>
              `<article class="review-card"><div class="review-card-top"><span class="zone-icon" data-color="${zoneById(lesson.zoneId).color}">${icon(zoneById(lesson.zoneId).icon)}</span><span class="due-label ${dueIds.includes(lesson.id) ? 'is-due' : ''}">${h(formatDue(save.reviews[lesson.id]?.dueAt))}</span></div><h2>${h(lesson.title)}</h2><p>${h(lesson.translation)}</p><div class="review-card-bottom"><span>${h(zoneById(lesson.zoneId).title)}</span><button class="secondary-button" type="button" data-action="start-review" data-lesson="${lesson.id}">不看提示，试一句 ${icon('arrow')}</button></div></article>`,
          )
          .join('')}</div>`
      : `<div class="empty-state">${icon('leaf')}<h2>先带回你的第一句英语</h2><p>完成任意一关，这里就会帮你安排之后的回忆。</p><button class="primary-button" type="button" data-action="navigate" data-page="map">去地图探索 ${icon('arrow')}</button></div>`
  }`;
}
function renderLearningOverview() {
  const summary = getLearningSummary(save, LESSONS);
  return `<div class="learning-overview" aria-label="你的学习足迹"><div class="overview-stat"><strong>${summary.collectedPhrases}<span> / ${summary.totalLessons}</span></strong><span>已收集的表达</span></div><div class="overview-stat"><strong>${summary.completedZones}<span> / ${ZONES.length}</span></strong><span>已完成的小故事</span></div><div class="overview-stat"><strong>${summary.successfulReviews}</strong><span>累计回忆成功</span></div><p>学过的每一句，都可以再用一次。</p></div>`;
}
function notebookMatches() {
  const query = normalizeAnswer(notebookQuery);
  return LESSONS.filter((lesson) => {
    if (!save.completed[lesson.id] || (notebookZone !== 'all' && lesson.zoneId !== notebookZone))
      return false;
    const searchable = [
      lesson.phrase,
      lesson.translation,
      lesson.title,
      lesson.takeaway,
      lesson.learningGoal,
      zoneById(lesson.zoneId)?.title,
      ...(lesson.vocabulary || []).flatMap((word) => [word.word, word.meaning]),
    ].join(' ');
    return !query || normalizeAnswer(searchable).includes(query);
  });
}
function renderNotebookCards() {
  const matches = notebookMatches();
  return matches.length
    ? `<div class="notebook-grid">${matches.map((lesson) => `<article class="phrase-card"><span class="phrase-zone">${icon(zoneById(lesson.zoneId).icon)} ${h(zoneById(lesson.zoneId).title)}</span><h2 lang="en">${h(lesson.phrase)}</h2><p>${h(lesson.translation)}</p>${lesson.takeaway ? `<p class="takeaway-line">${h(lesson.takeaway)}</p>` : ''}${pocketWords(lesson)}${learningTip(lesson)}<div class="phrase-actions"><button class="ghost-button" type="button" data-action="listen-phrase" data-lesson="${lesson.id}">${icon('sound')} 听一句</button><button class="ghost-button" type="button" data-action="start-review" data-lesson="${lesson.id}">${icon('rotate')} 换个情境练</button></div></article>`).join('')}</div>`
    : `<div class="notebook-empty">${icon('search')}<h2>暂时没有找到这句表达</h2><p>可以试试英文单词、中文意思，或换一个场景。</p><button class="secondary-button" type="button" data-action="clear-notebook-filters">查看全部已学表达</button></div>`;
}
function updateNotebookResults() {
  if (!$('notebook-results')) return;
  $('notebook-results').innerHTML = renderNotebookCards();
  $('notebook-result-count').textContent = `找到 ${notebookMatches().length} 句已学表达`;
}
function renderNotebook() {
  const completed = LESSONS.filter((lesson) => save.completed[lesson.id]);
  const zones = ZONES.filter((zone) => completed.some((lesson) => lesson.zoneId === zone.id));
  if (notebookZone !== 'all' && !zones.some((zone) => zone.id === notebookZone)) notebookZone = 'all';
  return `<section class="page-intro"><span class="eyebrow">${icon('book')} YOUR POCKET PHRASEBOOK</span><h1>每一句，都是<span>你的新本领。</span></h1><p class="intro-copy">把用过的表达装进口袋。按场景找一句，再换个情境试着说出来。</p></section>${completed.length ? `${renderLearningOverview()}<div class="notebook-tools"><div class="notebook-search"><label for="phrase-search">找一句用得上的话</label><div>${icon('search')}<input id="phrase-search" class="text-input" type="search" maxlength="100" placeholder="搜索英文、中文或场景…" value="${h(notebookQuery)}" autocomplete="off" aria-controls="notebook-results" /></div></div><div class="notebook-filters" role="group" aria-label="按场景筛选已学表达"><button class="filter-chip" type="button" data-action="filter-notebook" data-zone="all" aria-pressed="${notebookZone === 'all'}">全部表达 <span>${completed.length}</span></button>${zones.map((zone) => `<button class="filter-chip" type="button" data-action="filter-notebook" data-zone="${zone.id}" aria-pressed="${notebookZone === zone.id}">${h(zone.title)} <span>${completedInZone(zone.id)}</span></button>`).join('')}</div></div><p class="notebook-result-count" id="notebook-result-count" role="status" aria-live="polite">找到 ${notebookMatches().length} 句已学表达</p><div id="notebook-results">${renderNotebookCards()}</div>` : `<div class="empty-state">${icon('book')}<h2>手册的第一页，等你来写</h2><p>每完成一关，就会收集一条可用的英语表达。</p><button class="primary-button" type="button" data-action="navigate" data-page="map">收集第一句 ${icon('arrow')}</button></div>`}`;
}

warmupController = createWarmupController({
  getSave: () => save,
  updateSave,
  getReturnFocus: practiceReturnFocus,
  onBridge: (lessonId) => beginLesson(lessonId),
  onMap: () => {
    page = 'map';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  speak,
  stopSpeaking,
  icon,
  escapeHtml: h,
  openDialog,
  closeDialog,
});
profilesController = createProfilesController({
  getBundle: () => {
    refreshLearners();
    return currentLearners();
  },
  getSave: () => save,
  applyBundle: applyLearners,
  onSettings: openSettings,
  icon,
  escapeHtml: h,
  openDialog,
  closeDialog,
  stopSpeaking,
  toast,
});
conversationController = createConversationController({
  getSave: () => save,
  getSavedProgress: () => savedLearningFacts().conversations,
  getProfileId: () => learners.activeId,
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return false;
    save = { ...save, conversations: recordConversationAttempt(save.conversations, attempt) };
    persist();
    renderPage();
    return true;
  },
  onMap: () => {
    page = 'map';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  onClose: closeRecordedPractice,
  speak,
  stopSpeaking,
  icon,
  escapeHtml: h,
  openDialog,
  closeDialog,
  evaluateRecall,
  normalizeAnswer,
  toast,
});
foundationController = createFoundationController({
  getSave: () => save,
  getSavedProgress: () => savedLearningFacts().foundations,
  getProfileId: () => learners.activeId,
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    save = { ...save, foundations: recordFoundationAttempt(save.foundations, attempt) };
    const pending = persist();
    renderPage();
    return pending;
  },
  getBridge: getFoundationBridge,
  onBridge: beginFoundationBridge,
  onMap: () => {
    page = 'map';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  onClose: closeRecordedPractice,
  speak,
  stopSpeaking,
  icon,
  escapeHtml: h,
  openDialog,
  closeDialog,
  toast,
});
wordCardController = createWordCardController({
  getReviewProgress: () => savedLearningFacts().unitReviews,
  getWordPractice: () => savedLearningFacts().wordPractice,
  getWordIndex: () => wordIndex,
  getProfileId: () => learners.activeId,
  getReturnFocus: () => $('word-search') || $('main-view'),
  onCourse: (id, origin) => unitController.begin(id, wordLibraryOrigin(origin)),
  onRecall: startLibraryWordRecall,
  isPracticeActive: () => wordPracticeController?.isActive(),
  onPractice: (target, origin, profileId, options = {}) => {
    if (!refreshLearners() || profileId !== learners.activeId || wordPracticeController.isActive())
      return false;
    const current = getLearnedWordPracticeTarget(savedLearningFacts().unitReviews, wordIndex, target.wordId);
    if (!current || current.unitId !== target.unitId || current.introducedAt !== target.introducedAt)
      return false;
    void wordPracticeController.begin(current.unitId, current.wordIds, origin, {
      returnTo: 'word-card',
      sentenceEntry: options.sentenceEntry,
      wordEntry: options.wordEntry,
      exampleEntry: options.exampleEntry,
    });
    return wordPracticeController.isActive();
  },
  onResumePractice: (record, target, origin, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId || wordPracticeController.isActive())
      return false;
    const current = getLearnedWordPracticeTarget(savedLearningFacts().unitReviews, wordIndex, target.wordId);
    const continuation =
      current && getLearnedWordPracticeContinuation(savedLearningFacts().wordPractice, current);
    if (
      !current ||
      current.unitId !== target.unitId ||
      current.introducedAt !== target.introducedAt ||
      !continuation ||
      continuation.attempt.id !== record.attempt.id ||
      continuation.phase !== record.phase ||
      continuation.confirmedCount !== record.confirmedCount
    ) {
      wordCardController.refresh();
      return false;
    }
    return wordPracticeController.beginRecord(continuation.attempt.id, origin, { returnTo: 'word-card' });
  },
  onExpose: (ids, profileId) => {
    if (profileId === learners.activeId) wordReferences.observe(profileId, ids);
  },
  onClose: () => {
    if (wordPracticeController?.isActive())
      wordPracticeController.cancel({ record: false, restore: false, notify: false });
    if (page === 'words') {
      renderHeader();
      ensureWordIndex();
      updateWordLibraryResults();
    }
  },
  icon,
  speak,
  stopSpeaking,
  toast,
  openDialog,
  closeDialog,
});
scenarioDeskController = createScenarioDeskController({
  getSave: () => savedLearningFacts(),
  getProfileId: () => learners.activeId,
  getLearnerName: () => learners.profiles.find((profile) => profile.id === learners.activeId)?.name,
  isActive: () => page === 'scenario-desk',
  refresh: () => {
    if (refreshLearners()) return true;
    renderPage();
    return false;
  },
  renderPage,
  onBack: () => {
    const origin = scenarioDeskReturn;
    page = origin?.page || 'map';
    renderPage();
    window.scrollTo({ top: origin?.scroll || 0, behavior: 'auto' });
    $('scenario-desk-browse')?.focus({ preventScroll: true });
  },
  onOpen: (row, operation, button) => {
    if (operation === 'source') {
      void unitPreviewController.open(row.sourceUnitId, button);
      return;
    }
    if (row.kind === 'assessment') {
      void assessmentController.open(
        row.targetId,
        button,
        operation === 'record'
          ? { past: true, attemptId: row.record.id }
          : operation === 'retry'
            ? row.reasons.length
              ? { reviewSourceId: row.record.id }
              : { restart: true }
            : {},
      );
    } else if (row.kind === 'review') {
      void assessmentController.open(
        row.targetId,
        button,
        operation === 'record'
          ? { pastReviewId: row.record.id }
          : { reviewSourceId: row.record.sourceAttemptId },
      );
    } else {
      const controller =
        row.kind === 'listening'
          ? listeningController
          : row.kind === 'communication'
            ? communicationController
            : writingController;
      void controller.open(
        row.targetId,
        button,
        operation === 'record' ? { recordId: row.record.id } : operation === 'retry' ? { restart: true } : {},
      );
    }
  },
  toast,
});
listeningController = createListeningController({
  getSave: () => savedLearningFacts(),
  getProfileId: () => learners.activeId,
  getReturnFocus: () =>
    $('desk-count') || $('scenario-route-count') || $('listening-page-title') || $('main-view'),
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    const facts = savedLearningFacts().scenarioListening;
    const current = facts?.attempts.find((record) => record.id === attempt.id);
    const latest = getLatestListeningAttempt(facts, attempt.trackId);
    if (
      !canSaveListeningAttempt(current, attempt) ||
      (latest && latest.id !== attempt.id && latest.startedAt > attempt.startedAt)
    )
      return { ok: false, error: 'listening-updated' };
    const listening = recordListeningAttempt(save.scenarioListening, attempt);
    if (
      hasListeningUpdate(
        listening.attempts.find((record) => record.id === attempt.id),
        attempt,
      )
    )
      return { ok: false, error: 'listening-updated' };
    save = { ...save, scenarioListening: listening };
    return persist().then((result) => {
      const committed = result.bundle?.profiles
        .find((profile) => profile.id === profileId)
        ?.save.scenarioListening?.attempts.find((record) => record.id === attempt.id);
      return result.ok && hasListeningUpdate(committed, attempt)
        ? { ...result, ok: false, error: 'listening-updated' }
        : result;
    });
  },
  onChange: () => renderPage(),
  onSource: (unitId, origin) => unitPreviewController.open(unitId, origin),
  onCourse: (unitId, origin) => unitController.open(unitId, origin),
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
});
communicationController = createCommunicationController({
  getSave: () => savedLearningFacts(),
  getProfileId: () => learners.activeId,
  getReturnFocus: () =>
    $('desk-count') || $('scenario-route-count') || $('communication-page-title') || $('main-view'),
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    const facts = savedLearningFacts().scenarioCommunication;
    const current = facts?.attempts.find((record) => record.id === attempt.id);
    const latest = getLatestCommunicationAttempt(facts, attempt.trackId);
    if (
      !canSaveCommunicationAttempt(current, attempt) ||
      (latest && latest.id !== attempt.id && latest.startedAt > attempt.startedAt)
    )
      return { ok: false, error: 'communication-updated' };
    const communication = recordCommunicationAttempt(save.scenarioCommunication, attempt);
    if (
      hasCommunicationUpdate(
        communication.attempts.find((record) => record.id === attempt.id),
        attempt,
      )
    )
      return { ok: false, error: 'communication-updated' };
    save = { ...save, scenarioCommunication: communication };
    return persist().then((result) => {
      const committed = result.bundle?.profiles
        .find((profile) => profile.id === profileId)
        ?.save.scenarioCommunication?.attempts.find((record) => record.id === attempt.id);
      return result.ok && hasCommunicationUpdate(committed, attempt)
        ? { ...result, ok: false, error: 'communication-updated' }
        : result;
    });
  },
  onChange: () => renderPage(),
  onSource: (unitId, origin) => unitPreviewController.open(unitId, origin),
  onCourse: (unitId, origin) => unitController.open(unitId, origin),
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
});
writingController = createWritingController({
  getSave: () => savedLearningFacts(),
  getProfileId: () => learners.activeId,
  getReturnFocus: () =>
    $('desk-count') || $('scenario-route-count') || $('writing-page-title') || $('main-view'),
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    const facts = savedLearningFacts().scenarioWriting;
    const current = facts?.attempts.find((record) => record.id === attempt.id);
    const latest = getLatestWritingAttempt(facts, attempt.taskId);
    if (
      !canSaveWritingAttempt(current, attempt) ||
      (latest && latest.id !== attempt.id && latest.startedAt > attempt.startedAt)
    )
      return { ok: false, error: 'writing-updated' };
    const writing = recordWritingAttempt(save.scenarioWriting, attempt);
    if (
      hasWritingUpdate(
        writing.attempts.find((record) => record.id === attempt.id),
        attempt,
      )
    )
      return { ok: false, error: 'writing-updated' };
    save = { ...save, scenarioWriting: writing };
    return persist().then((result) => {
      const committed = result.bundle?.profiles
        .find((profile) => profile.id === profileId)
        ?.save.scenarioWriting?.attempts.find((record) => record.id === attempt.id);
      return result.ok && hasWritingUpdate(committed, attempt)
        ? { ...result, ok: false, error: 'writing-updated' }
        : result;
    });
  },
  onChange: () => renderPage(),
  onExpose: (ids, profileId) => {
    if (profileId === learners.activeId) wordReferences.observe(profileId, ids);
  },
  onSource: (unitId, origin) => unitPreviewController.open(unitId, origin),
  onCourse: (unitId, origin) => unitController.open(unitId, origin),
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
});
assessmentController = createAssessmentController({
  getSave: () => savedLearningFacts(),
  getProfileId: () => learners.activeId,
  getReturnFocus: () =>
    $('desk-count') || $('scenario-route-count') || $('scenario-stage-title') || $('main-view'),
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    const isReview = Boolean(attempt.sourceAttemptId);
    const field = isReview ? 'reviews' : 'attempts';
    const latest = isReview
      ? getLatestAssessmentReview(save.assessments, attempt.sourceAttemptId)
      : getLatestAssessmentAttempt(save.assessments, attempt.assessmentId);
    if (latest && latest.id !== attempt.id && latest.startedAt > attempt.startedAt)
      return { ok: false, error: 'assessment-updated' };
    const assessments = isReview
      ? recordAssessmentReview(save.assessments, attempt)
      : recordAssessmentAttempt(save.assessments, attempt);
    const current = assessments[field]?.find((record) => record.id === attempt.id);
    if (hasNewerAssessmentAnswers(current, attempt)) return { ok: false, error: 'assessment-updated' };
    save = { ...save, assessments };
    const pending = persist().then((result) => {
      const committed = result.bundle?.profiles
        .find((profile) => profile.id === profileId)
        ?.save.assessments?.[field]?.find((record) => record.id === attempt.id);
      return result.ok && hasNewerAssessmentAnswers(committed, attempt)
        ? { ...result, ok: false, error: 'assessment-updated' }
        : result;
    });
    renderPage();
    return pending;
  },
  onChange: () => renderPage(),
  onReview: (unitId, origin) => unitPreviewController.open(unitId, origin),
  onCourse: (unitId, origin) => unitController.open(unitId, origin),
  speak,
  stopSpeaking,
  toast,
  openDialog,
  closeDialog,
});
unitController = createUnitController({
  getSave: () => save,
  getSavedProgress: () => savedLearningFacts().units,
  getProfileId: () => learners.activeId,
  getReturnFocus: () =>
    page === 'scenario-route'
      ? $('scenario-route-count')
      : page === 'scenarios'
        ? $('scenario-stage-title')
        : page === 'units'
          ? $('course-search')
          : page === 'words'
            ? $('word-search')
            : page === 'footprints'
              ? $('course-footprints-search')
              : page === 'study-list'
                ? $('study-list-search')
                : page === 'calendar'
                  ? $('learning-calendar-count')
                  : page === 'summary'
                    ? $('learning-summary-count')
                    : page === 'review'
                      ? $('learning-journal-result-count')
                      : $('main-view'),
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    const units = recordUnitAttempt(save.units, attempt);
    const saved = units.attempts.find((record) => record.id === attempt.id);
    if (saved && hasNewerUnitAnswers(saved, attempt)) return { ok: false, error: 'unit-updated' };
    save = { ...save, units };
    const pending = persist().then((result) => {
      const committed = result.bundle?.profiles
        .find((profile) => profile.id === profileId)
        ?.save.units.attempts.find((record) => record.id === attempt.id);
      return result.ok && committed && hasNewerUnitAnswers(committed, attempt)
        ? { ...result, ok: false, error: 'unit-updated' }
        : result;
    });
    renderPage();
    return pending;
  },
  onStale: () => renderPage(),
  onChange: () => {
    if (['scenarios', 'writing', 'scenario-route'].includes(page)) renderPage();
  },
  onPreview: (attempt, profileId, original) => {
    if (!refreshLearners() || profileId !== learners.activeId || !unitController.isActive()) return false;
    const current = sanitizeUnitProgress(savedLearningFacts().units).attempts.find(
      (record) => record.id === attempt.id,
    );
    if (
      !current?.completed ||
      current.unitId !== attempt.unitId ||
      JSON.stringify(current) !== JSON.stringify(attempt)
    ) {
      toast('这次课程的保留记录已更新，可以从当前课程记录重新选择。');
      return false;
    }
    const origin = unitController.getReturnOrigin() || wordLibraryOrigin(original);
    unitController.cancel({ record: false, restore: false });
    return unitPreviewController.open(current.unitId, origin);
  },
  onMap: () => {
    page = 'map';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  speak,
  stopSpeaking,
  icon,
  escapeHtml: h,
  openDialog,
  closeDialog,
  toast,
});
courseListController = createCourseListController({
  getList: () => save.courseList,
  getProfileId: () => learners.activeId,
  getReturnFocus: () => $('study-list-search') || $('course-search') || $('main-view'),
  onChange: refreshCourseListViews,
  toast,
  onCommit: (change, profileId, { shouldCommit }) => {
    if (!refreshLearners() || profileId !== learners.activeId || !shouldCommit())
      return { ok: false, error: 'cancelled' };
    const snapshot = sanitizeSave(save, lessonIds);
    const base = currentLearners();
    return queuePersistence(() => {
      if (!shouldCommit() || profileId !== learners.activeId) return { ok: false, error: 'cancelled' };
      const latest = readStoredLearners() || base;
      const target = latest.profiles.find((profile) => profile.id === profileId);
      if (!target) {
        refreshLearners();
        renderPage();
        return { ok: false, error: 'not-found' };
      }
      const merged = mergeSavedProgress(target.save, snapshot, lessonIds);
      const result =
        change.kind === 'priority'
          ? setCoursePrioritized(merged.courseList, change)
          : setCourseListed(merged.courseList, change);
      if (!result.ok || !result.changed) {
        refreshLearners();
        return result;
      }
      merged.courseList = result.list;
      const bundle = {
        ...latest,
        profiles: latest.profiles.map((profile) =>
          profile.id === profileId ? { ...profile, save: merged } : profile,
        ),
      };
      const storedText = writeLearners(bundle);
      if (storedText === null) return { ok: false, error: 'save-failed' };
      if (learners.activeId === profileId && shouldCommit()) {
        save = mergeSavedProgress(merged, save, lessonIds);
        learners = {
          ...bundle,
          activeId: profileId,
          profiles: bundle.profiles.map((profile) =>
            profile.id === profileId ? { ...profile, save } : profile,
          ),
        };
        appliedStoredText = storedText;
        refreshSavedLearningFacts();
      }
      return { ok: true };
    });
  },
});
wordPracticeController = createWordPracticeController({
  getProfileId: () => learners.activeId,
  getProgress: () => save.wordPractice,
  getSavedProgress: () => savedLearningFacts().wordPractice,
  refreshProgress: refreshLearners,
  onCourse: (record, profileId, original, { returnTo }) => {
    if (!refreshLearners() || profileId !== learners.activeId || !wordPracticeController.isActive())
      return false;
    const current = getWordPracticeRecordPractice(savedLearningFacts().wordPractice, record.attempt.id);
    if (
      !current?.attempt.completed ||
      current.unitId !== record.unitId ||
      JSON.stringify(current.attempt) !== JSON.stringify(record.attempt)
    ) {
      toast('这次小练习的保留记录已更新，可以从当前记录重新选择。');
      return false;
    }
    const origin =
      (returnTo === 'preview'
        ? unitPreviewController.getReturnOrigin()
        : returnTo === 'word-card'
          ? wordCardController.getReturnOrigin()
          : null) || wordLibraryOrigin(original);
    wordPracticeController.cancel({ record: false, restore: false, notify: false });
    unitPreviewController.cancel({ restore: false, notify: false });
    wordCardController.cancel({ restore: false, notify: false });
    shortPracticeReturn = null;
    wordLibraryPracticeReturn = null;
    return unitController.begin(current.unitId, origin);
  },
  onClose: () => {
    refreshSavedLearningFacts();
    wordCardController.refresh();
    return restoreWordLibraryPracticeReturn() || closeRecordedPractice();
  },
  getReturnFocus: () =>
    $('word-library-dialog')?.open
      ? $('word-library-dialog').querySelector('[data-action="word-card-resume-practice"]') ||
        $('word-library-dialog').querySelector('[data-action="word-card-practice"]') ||
        $('word-card-title')
      : $('unit-preview-dialog')?.open
        ? $('unit-preview-resume-practice') || $('unit-preview-search') || $('unit-preview-title')
        : $('course-search') || practiceReturnFocus(),
  onProgress: (attempt, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    save = { ...save, wordPractice: recordWordPracticeAttempt(save.wordPractice, attempt) };
    const pending = persist();
    renderPage();
    return pending;
  },
  onExpose: (ids, profileId) => {
    if (profileId === learners.activeId) wordReferences.observe(profileId, ids);
  },
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  icon,
  toast,
});
unitPreviewController = createUnitPreviewController({
  getProgress: () => save.units,
  getProfileId: () => learners.activeId,
  getWordPractice: () => savedLearningFacts().wordPractice,
  onResumePractice: (attemptId, profileId, origin) => {
    if (profileId !== learners.activeId || !refreshLearners()) return false;
    const record = getWordPracticeContinuation(savedLearningFacts().wordPractice, origin.dataset.previewUnit);
    if (!record || record.attempt.id !== attemptId) {
      unitPreviewController.refresh();
      toast('原词卡练习记录已更新，请从当前入口继续。');
      return false;
    }
    return wordPracticeController.beginRecord(attemptId, origin, { returnTo: 'preview' });
  },
  onPractice: (id, words, profileId, origin, options = {}) => {
    if (profileId !== learners.activeId || !refreshLearners()) return;
    void wordPracticeController.begin(id, words, origin, options);
  },
  getCourseList: () => save.courseList,
  getListState: (id) => courseListController.getState(id),
  getReturnFocus: () =>
    $('learning-summary-count') ||
    $('learning-calendar-count') ||
    $('review-schedule-count') ||
    $('study-list-search') ||
    $('course-footprints-search') ||
    $('course-search') ||
    $('main-view'),
  onStart: (id, profileId, origin) => {
    if (!refreshLearners() || profileId !== learners.activeId) return false;
    return unitController.begin(id, origin);
  },
  onExpose: (ids, profileId) => {
    if (profileId === learners.activeId) wordReferences.observe(profileId, ids);
  },
  onClose: () => {
    if (page === 'summary') {
      renderHeader();
      updateSummaryView();
    }
    if (page === 'calendar') {
      renderHeader();
      updateCalendarView();
    }
    if (page === 'schedule') {
      renderHeader();
      updateScheduleResults();
    }
    if (page === 'units') {
      renderHeader();
      updateCourseResults();
    }
    if (page === 'footprints') {
      renderHeader();
      updateFootprintsResults();
    }
    if (page === 'study-list') {
      renderHeader();
      updateStudyListResults();
    }
  },
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
  icon,
});
courseReviewController = createCourseReviewController({
  getProgress: () => savedLearningFacts().units,
  getProfileId: () => learners.activeId,
  getReturnFocus: () =>
    $('learning-summary-count') ||
    $('learning-calendar-count') ||
    $('study-list-search') ||
    $('course-footprints-search') ||
    $('learning-journal-result-count') ||
    $('main-view'),
  onStart: (id, profileId, origin) => {
    if (!refreshLearners() || profileId !== learners.activeId) return false;
    return unitController.begin(id, origin);
  },
  onPreview: (id, profileId, origin) => {
    if (!refreshLearners() || profileId !== learners.activeId) return false;
    return unitPreviewController.open(id, origin);
  },
  onWords: (id, profileId, origin) => browseWordLibrary(id, origin, profileId),
  onClose: () => {
    if (page === 'summary') {
      renderHeader();
      updateSummaryView();
    }
    if (page === 'calendar') {
      renderHeader();
      updateCalendarView();
    }
    if (page === 'review') {
      renderHeader();
      refreshSavedLearningFacts();
    }
    if (page === 'footprints') {
      renderHeader();
      updateFootprintsResults();
    }
    if (page === 'study-list') {
      renderHeader();
      updateStudyListResults();
    }
  },
  openDialog,
  closeDialog,
  icon,
});
unitReviewController = createUnitReviewController({
  getSave: () => save,
  getProfileId: () => learners.activeId,
  getExposedWordIds: (profileId) => wordReferences.get(profileId),
  getReturnFocus: () =>
    page === 'units'
      ? $('course-search')
      : page === 'words'
        ? $('word-search')
        : page === 'schedule'
          ? $('review-schedule-count')
          : page === 'calendar'
            ? $('learning-calendar-count')
            : page === 'summary'
              ? $('learning-summary-count')
              : $('main-view'),
  onReview: (snapshot, profileId) => {
    if (!refreshLearners() || profileId !== learners.activeId) return { ok: false, error: 'not-found' };
    const previous = save.unitReviews.items[snapshot.wordId];
    if (
      !previous ||
      !Number.isSafeInteger(snapshot.at) ||
      (snapshot.expectedLastReviewId !== undefined &&
        snapshot.expectedLastReviewId !== previous.lastReviewId &&
        snapshot.id !== previous.lastReviewId)
    )
      return { ok: false, error: 'unit-review-updated' };
    // The controller captures the event time once. A storage retry keeps
    // that time even when the local clock has moved backwards meanwhile.
    const beforeReview = sanitizeSave(save, lessonIds);
    return queuePersistence(() => {
      const latest = readStoredLearners() || currentLearners();
      const target = latest.profiles.find((profile) => profile.id === profileId);
      if (!target) return { ok: false, error: 'not-found', bundle: latest };
      const merged = mergeSavedProgress(target.save, beforeReview, lessonIds);
      const saved = merged.unitReviews.items[snapshot.wordId];
      if (
        !saved ||
        (snapshot.expectedLastReviewId !== undefined &&
          snapshot.expectedLastReviewId !== saved.lastReviewId &&
          snapshot.id !== saved.lastReviewId)
      )
        return { ok: false, error: 'unit-review-updated', bundle: latest };
      const unitReviews = recordUnitWordReview(merged.unitReviews, snapshot);
      if (unitReviews.items[snapshot.wordId]?.lastReviewId !== snapshot.id)
        return { ok: false, error: 'unit-review-updated', bundle: latest };
      const bundle = {
        ...latest,
        profiles: latest.profiles.map((profile) =>
          profile.id === profileId
            ? { ...profile, save: sanitizeSave({ ...merged, unitReviews }, lessonIds) }
            : profile,
        ),
      };
      const storedText = writeLearners(bundle);
      return { ok: storedText !== null, error: storedText === null ? 'save-failed' : null, bundle };
    }).then((result) => {
      // A failed rating stays on its card; the visible queue changes only
      // after the complete learner bundle has actually been written.
      if (result.ok) {
        const committed = result.bundle.profiles.find((profile) => profile.id === profileId)?.save;
        if (committed && learners.activeId === profileId) {
          save = mergeSavedProgress(committed, save, lessonIds);
          learners = {
            ...learners,
            profiles: learners.profiles.map((profile) =>
              profile.id === profileId ? { ...profile, save } : profile,
            ),
          };
        }
        refreshLearners();
        renderPage();
      }
      return result;
    });
  },
  onChange: () => renderPage(),
  onStale: () => renderPage(),
  speak,
  stopSpeaking,
  icon,
  escapeHtml: h,
  openDialog,
  closeDialog,
  toast,
});
renderPage();
persist();

function shuffleIndices(tokens, seed) {
  let hash = [...seed].reduce((number, character) => (number * 31 + character.charCodeAt(0)) >>> 0, 23);
  const indices = tokens.map((_, index) => index);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    const j = hash % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  if (tokens.length > 1 && indices.every((index, i) => tokens[index] === tokens[i]))
    indices.push(indices.shift());
  return indices;
}
function currentLesson() {
  return session && lessonById(session.lessonId);
}
function currentStep() {
  const step = currentLesson()?.steps[session.stepIndex];
  return step?.type === 'recall' && session.isReview ? session.practiceStep : step;
}
function openDialog(dialog) {
  lastFocused = document.activeElement;
  if (!dialog.open) dialog.showModal();
}
function closeDialog(dialog) {
  dialog.close();
  const openerIsVisible =
    lastFocused?.isConnected &&
    lastFocused.getClientRects().length &&
    lastFocused.matches('button, a[href], input, select, textarea, [tabindex]');
  if (openerIsVisible) lastFocused.focus();
  else
    (
      document.querySelector('dialog[open] button:not(:disabled)') ||
      document.querySelector('.main-nav [aria-current="page"]')
    )?.focus();
}
function beginLesson(lessonId, isReview = false) {
  if (!refreshLearners()) {
    renderPage();
    return;
  }
  const lesson = lessonById(lessonId);
  if (!lesson) return;
  if (!isReview && !isLessonUnlocked(lesson, LESSONS, save)) {
    toast('先完成这片小岛的前一关，就能继续出发。也可以在起点设置里选择已有的英语基础。');
    return;
  }
  if (isReview && !save.completed[lessonId]) return;
  refreshDailyPlan();
  stopSpeaking();
  session = {
    lessonId,
    profileId: learners.activeId,
    isReview,
    stepIndex: isReview ? lesson.steps.length - 1 : 0,
    errors: 0,
    hints: 0,
    hintSteps: [],
    answered: false,
    picked: [],
    tried: [],
    feedback: '',
    tone: 'neutral',
    reveal: false,
    recallText: '',
    matched: false,
    sawReference: false,
    selfCheckIndependent: false,
    recallAttempts: 0,
  };
  if (isReview)
    session.practiceStep = getRecallStep(lesson, 1 + (save.reviews[lessonId]?.successfulReviews || 0));
  save = { ...save, recentLessonId: lessonId };
  persist();
  renderGame();
  openDialog($('lesson-dialog'));
  $('lesson-dialog').scrollTop = 0;
  $('game-title')?.focus({ preventScroll: true });
}
function sceneAvatar(zoneId) {
  const item = zoneById(zoneId);
  return `<span class="speaker-avatar" data-color="${h(item.color)}">${icon(item.icon)}</span>`;
}
function stepAudio(step) {
  if (step.type === 'choice') return step.english || '';
  if (step.type === 'order') return step.answer;
  return session.reveal || session.answered ? step.reference : '';
}
function gameFeedback() {
  return `<div class="feedback" data-tone="${session.tone}" role="status" aria-live="polite">${session.feedback ? `${icon(session.tone === 'success' ? 'check' : 'leaf')}<span>${h(session.feedback)}</span>` : ''}</div>`;
}
function npcReaction(step) {
  const response = step.response;
  if (!session.answered || step.type !== 'recall' || !response) return '';
  return `<div class="npc-reaction"><span class="npc-reaction-speaker">${h(response.speaker)} 回应你</span><p lang="en">${h(response.english)}</p><span>${h(response.translation)}</span><button class="ghost-button" type="button" data-action="listen-response">${icon('sound')} 听听回应</button></div>`;
}
function renderGame() {
  const wasOpen = $('lesson-dialog').open;
  const focused = document.activeElement;
  const focusAction = focused?.dataset?.action;
  const focusIndex = focused?.dataset?.index;
  const focusPosition = focused?.dataset?.position;
  const inputSelection =
    focused?.id === 'recall-answer' ? [focused.selectionStart, focused.selectionEnd] : null;
  const lesson = currentLesson();
  const step = currentStep();
  if (!lesson || !step) return;
  const zone = zoneById(lesson.zoneId);
  const useShortText = save.profile.mode === 'explore';
  const displayPrompt = useShortText ? step.shortPrompt || step.prompt : step.prompt;
  const displayContext = useShortText ? step.shortContext || step.context : step.context;
  const stepName = { choice: '先看懂意思', order: '把话拼出来', recall: '自己表达一次' }[step.type];
  const audio = stepAudio(step);
  const showTargetAudio = audio && step.type !== 'recall' && !(step.type === 'choice' && step.english);
  const audioLabel = step.type === 'order' && !session.answered && !session.reveal ? '听一句英语' : audio;
  const visibleReference = session.reveal || session.answered;
  const recallPrimaryAction = session.reveal && !session.recallText.trim() ? 'self-confirm' : 'check-recall';
  let interaction = '';
  if (step.type === 'choice') {
    interaction = `<div class="answer-options" aria-label="选择合适的表达">${step.options.map((option, index) => `<div class="answer-row"><button type="button" class="answer-option" data-action="choose-answer" data-index="${index}" data-result="${session.answered && option.correct ? 'correct' : session.tried.includes(index) && !option.correct ? 'wrong' : ''}" ${session.answered ? 'disabled' : ''}><span class="option-index">${String.fromCharCode(65 + index)}</span><span lang="en">${h(option.text)}</span>${session.answered && option.correct ? icon('check') : ''}</button><button type="button" class="option-listen icon-button" data-action="listen-option" data-index="${index}" aria-label="听选项 ${String.fromCharCode(65 + index)}">${icon('sound')}</button></div>`).join('')}</div>`;
  } else if (step.type === 'order') {
    const indices = shuffleIndices(step.tokens, lesson.id);
    interaction = `<div class="sentence-tray" aria-label="已拼出的句子">${session.picked.length ? session.picked.map((index, position) => `<button type="button" class="selected-token" data-action="unpick-word" data-position="${position}" ${session.answered ? 'disabled' : ''} aria-label="撤回 ${h(step.tokens[index])}"><span lang="en">${h(step.tokens[index])}</span>${!session.answered ? icon('close') : ''}</button>`).join('') : '<span class="sentence-placeholder">点下面的词块，把一句话拼起来</span>'}</div><div class="word-bank" aria-label="可用的词块">${indices.map((index) => `<button type="button" class="word-token" data-action="pick-word" data-index="${index}" ${session.picked.includes(index) || session.answered ? 'disabled' : ''} lang="en">${h(step.tokens[index])}</button>`).join('')}</div>`;
  } else {
    interaction = `<form id="recall-form" class="recall-area"><label for="recall-answer">可以说出来，也可以写下来</label><input class="text-input" id="recall-answer" name="answer" type="text" placeholder="在这里写一句英语…" lang="en" autocomplete="off" autocapitalize="sentences" spellcheck="false" maxlength="400" value="${h(session.recallText)}" ${session.answered ? 'disabled' : ''} /><button type="submit" hidden ${session.answered ? 'disabled' : ''}>看看我的表达</button></form>${!session.answered && !session.reveal ? '<div class="oral-option"><button class="secondary-button" type="button" data-action="oral-check">自己说完，再对照</button><span>不想打字，可以先自己说一句</span></div>' : ''}${visibleReference ? `<div class="reference-box"><span class="reference-label">可以这样说</span><p lang="en">${h(step.reference)}</p><button class="ghost-button" type="button" data-action="listen-step">${icon('sound')} 听听参考句</button><span>${h(step.explanation || '')}</span>${expressionAlternatives(step)}</div>` : ''}`;
  }
  $('lesson-dialog').innerHTML =
    `<div class="game-topbar"><div><span class="game-region">${icon(zone.icon)} ${h(zone.title)}</span><span class="game-header-label">${h(lesson.title)}${session.isReview ? ' · 回忆练习' : ''}</span></div><div class="game-toolbar"><button class="icon-button" type="button" data-action="toggle-sound" aria-label="${save.profile.sound ? '关闭朗读' : '开启朗读'}">${icon(save.profile.sound ? 'sound' : 'muted')}</button><button class="close-button icon-button" type="button" data-action="close-lesson" aria-label="${shortPracticeReturn ? '返回练习记录' : '返回地图'}">${icon('close')}</button></div></div><div class="step-track" aria-label="${session.isReview ? '回忆任务' : '本关进度'}">${(session.isReview ? [2] : [0, 1, 2]).map((index) => `<span class="step-dot" data-state="${index < session.stepIndex ? 'done' : index === session.stepIndex ? 'active' : 'pending'}">${session.isReview ? icon('rotate') : index < session.stepIndex ? icon('check') : index + 1}<span>${session.isReview ? '回忆' : ['理解', '拼句', '表达'][index]}</span></span>`).join('')}</div><div class="game-content">${!session.isReview && session.stepIndex === 0 && lesson.storyBeat ? `<div class="mission-brief">${icon('flag')}<p>${h(lesson.storyBeat)}</p></div>` : ''}<div class="game-scene">${sceneAvatar(lesson.zoneId)}<div><span class="speaker-name">${h(step.speaker)}</span><p class="context-line">${h(displayContext)}</p></div></div><div class="game-title-group"><span class="game-step-name">${session.isReview ? '先不看提示，回忆一下' : stepName}</span><div class="prompt-heading"><h2 class="game-prompt" id="game-title" tabindex="-1">${h(displayPrompt)}</h2><button type="button" class="prompt-listen ghost-button" data-action="listen-instruction" aria-label="用中文朗读题目">${icon('sound')}<span>听题目</span></button></div></div>${step.english && normalizeAnswer(step.english) !== normalizeAnswer(step.reference || step.answer || '') ? `<div class="dialogue-bubble"><p lang="en">${h(step.english)}</p><button class="ghost-button" type="button" data-action="listen-scene" aria-label="朗读对方的话">${icon('sound')}</button></div>` : ''}${showTargetAudio ? `<div class="lesson-audio"><button type="button" class="audio-button" data-action="listen-step" aria-label="朗读这句英语">${icon('sound')}</button><span class="audio-text" lang="en">${h(audioLabel)}</span></div>` : ''}${interaction}${gameFeedback()}${npcReaction(step)}${session.answered ? learningTip(lesson) : ''}</div><div class="game-footer"><div class="game-helper">${session.answered ? `<span>${icon('check')} ${session.isReview ? '回忆过，就留下了足迹' : '这一步完成了'}</span>` : `<button class="ghost-button" type="button" data-action="show-hint">${icon('leaf')} ${session.reveal ? '再看提示' : '给我一点提示'}</button>`}${step.type === 'recall' && !session.answered ? (session.reveal ? '<button class="ghost-button" type="button" data-action="hide-reference">收起参考，再试一句</button>' : '<button class="ghost-button" type="button" data-action="show-reference">看看参考句</button>') : ''}</div><div class="game-actions">${session.answered ? `<button class="primary-button" type="button" data-action="next-step">${session.isReview ? '安排下次回忆' : session.stepIndex === 2 ? '完成这一关' : '继续下一步'} ${icon('arrow')}</button>` : step.type === 'order' ? '<button class="primary-button" type="button" data-action="check-order">试试这句话</button>' : step.type === 'recall' ? `<button class="primary-button" type="button" data-action="${recallPrimaryAction}">${recallPrimaryAction === 'self-confirm' ? '意思相同，我能说了' : '看看我的表达'} ${icon('arrow')}</button>${session.reveal && recallPrimaryAction !== 'self-confirm' ? '<button class="secondary-button" type="button" data-action="self-confirm">意思相同，我能说了</button>' : ''}` : '<span class="game-action-note">选一句，回应眼前的情境</span>'}</div></div>`;
  if (step.type === 'recall' && session.answered && !session.recallText.trim())
    $('recall-form').hidden = true;
  if (wasOpen) {
    let target;
    if (session.answered) target = $('lesson-dialog').querySelector('[data-action="next-step"]');
    else if (inputSelection) target = $('recall-answer');
    else if (focusAction) {
      const selector =
        '[data-action="' +
        focusAction +
        '"]' +
        (focusIndex != null
          ? '[data-index="' + focusIndex + '"]'
          : focusPosition != null
            ? '[data-position="' + focusPosition + '"]'
            : '');
      target = $('lesson-dialog').querySelector(selector);
      if ((!target || target.disabled) && ['pick-word', 'unpick-word'].includes(focusAction))
        target = $('lesson-dialog').querySelector('[data-action="pick-word"]:not(:disabled)');
      if (!target && ['oral-check', 'show-reference'].includes(focusAction))
        target = $('lesson-dialog').querySelector('[data-action="self-confirm"]') || $('recall-answer');
      if (!target && focusAction === 'hide-reference') target = $('recall-answer');
      if (!target && focusAction === 'next-step')
        target =
          step.type === 'recall'
            ? $('recall-answer')
            : $('lesson-dialog').querySelector('[data-action="choose-answer"], [data-action="pick-word"]');
    }
    if (target && !target.disabled) {
      target.focus({ preventScroll: !(session.answered || focusAction === 'oral-check') });
      if (inputSelection && target.setSelectionRange) target.setSelectionRange(...inputSelection);
    }
  }
}
function setFeedback(message, tone = 'neutral') {
  session.feedback = message;
  session.tone = tone;
  renderGame();
}
function captureRecall() {
  const input = $('recall-answer');
  if (session && input) session.recallText = input.value.slice(0, 400);
}
function rememberHint() {
  if (!session.hintSteps.includes(session.stepIndex)) {
    session.hintSteps.push(session.stepIndex);
    session.hints += 1;
  }
}
function chooseAnswer(index) {
  const step = currentStep();
  if (!session || session.answered || step?.type !== 'choice' || !step.options[index]) return;
  const option = step.options[index];
  if (option.correct) {
    session.answered = true;
    session.matched = true;
    setFeedback(option.feedback || '回应对了！这句话现在能用上了。', 'success');
  } else {
    if (!session.tried.includes(index)) {
      session.tried.push(index);
      session.errors += 1;
    }
    setFeedback(option.feedback || '再看看这个情境，需要表达什么？', 'hint');
  }
}
function pickWord(index) {
  const step = currentStep();
  if (
    !session ||
    session.answered ||
    step?.type !== 'order' ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= step.tokens.length ||
    session.picked.includes(index)
  )
    return;
  session.picked.push(index);
  session.feedback = '';
  renderGame();
}
function checkOrder() {
  const step = currentStep();
  if (!session || session.answered || step?.type !== 'order') return;
  if (!session.picked.length) return setFeedback('先选一个词块，就开始了。', 'hint');
  const answer = session.picked.map((index) => step.tokens[index]).join(' ');
  if (normalizeAnswer(answer) === normalizeAnswer(step.answer)) {
    session.answered = true;
    session.matched = true;
    setFeedback(step.explanation || '拼出来了！接下来，试着自己表达。', 'success');
  } else {
    session.errors += 1;
    setFeedback('再调整一下顺序。点已选的词块可以撤回，也可以看看提示。', 'hint');
  }
}
function checkRecall() {
  if (!session || session.answered || currentStep()?.type !== 'recall') return;
  captureRecall();
  const result = evaluateRecall(session.recallText, currentStep());
  if (result.status !== 'empty') {
    session.recallAttempts += 1;
    if (session.sawReference) rememberHint();
  }
  if (result.status === 'correct') {
    session.answered = true;
    session.matched = true;
    setFeedback('表达清楚了！你把这句话用到了新的情境里。', 'success');
  } else if (result.status === 'empty') {
    setFeedback('先试着写一句。想不起来，可以看看提示再来。', 'hint');
    $('recall-answer')?.focus();
  } else {
    session.selfCheckIndependent = !session.hintSteps.includes(session.stepIndex) && !session.sawReference;
    session.reveal = true;
    session.sawReference = true;
    setFeedback(result.message || '可能还有其他说法。对照参考句看看意思是否相同，或调整后再试。', 'neutral');
  }
}
function showHint(reference = false) {
  if (!session || session.answered) return;
  captureRecall();
  rememberHint();
  if (currentStep().type === 'recall' && reference) {
    session.reveal = true;
    session.sawReference = true;
    session.selfCheckIndependent = false;
  }
  setFeedback(reference ? '对照意思，再收起提示试着说一遍。' : currentStep().hint, 'hint');
}
function nextStep() {
  if (!session || !session.answered) return;
  if (session.isReview || session.stepIndex === currentLesson().steps.length - 1) return finishLesson();
  stopSpeaking();
  session.stepIndex += 1;
  session.answered = false;
  session.picked = [];
  session.tried = [];
  session.feedback = '';
  session.tone = 'neutral';
  session.reveal = false;
  session.recallText = '';
  session.matched = false;
  session.sawReference = false;
  session.selfCheckIndependent = false;
  session.recallAttempts = 0;
  renderGame();
  $('lesson-dialog').scrollTop = 0;
  $('game-title')?.focus({ preventScroll: true });
}
function finishLesson() {
  if (!refreshLearners() || session?.profileId !== learners.activeId) {
    renderPage();
    return;
  }
  const lesson = currentLesson();
  const practicedStep = currentStep();
  if (!lesson || !session.answered) return;
  const finishedAt = Date.now();
  refreshDailyPlan({}, finishedAt);
  stopSpeaking();
  const isReview = session.isReview;
  const stars = getLessonStars(session);
  const firstTime = !save.completed[lesson.id];
  if (isReview) save = recordReview(save, lesson.id, session.hints === 0 && session.matched, finishedAt);
  else save = completeLesson(save, lesson, session, finishedAt);
  persist();
  const zone = zoneById(lesson.zoneId);
  const next = LESSONS.find((item) => item.zoneId === lesson.zoneId && item.order === lesson.order + 1);
  selectedZone = zone.id;
  $('lesson-dialog').close();
  renderPage();
  $('reward-dialog').innerHTML = renderReward(lesson, practicedStep, {
    isReview,
    stars,
    firstTime,
    next,
    usedSupport: session.hints || session.errors,
  });
  session = null;
  openDialog($('reward-dialog'));
}
function renderReward(lesson, practicedStep, result) {
  const { isReview, stars, firstTime, next, usedSupport } = result;
  const zone = zoneById(lesson.zoneId);
  const daily = getDailyProgress(save, LESSONS);
  const nextDaily = daily.tasks.find((task) => !task.done);
  const nextTask =
    nextDaily ||
    (!isReview && next && isLessonUnlocked(next, LESSONS, save)
      ? { lessonId: next.id, type: 'lesson' }
      : null);
  const nextMission = nextTask && lessonById(nextTask.lessonId);
  const chapterDone =
    !isReview && completedInZone(zone.id) === LESSONS.filter((item) => item.zoneId === zone.id).length;
  const practicedPhrase = practicedStep.reference || lesson.phrase;
  const practicedTranslation = practicedStep.translation || lesson.translation;
  const title = isReview
    ? '换个情境，你也试过了。'
    : chapterDone && firstTime
      ? '小故事完成，新的本领留下。'
      : firstTime
        ? '新的足迹，留下了！'
        : '这片小岛，又熟悉了一点。';
  return `<button class="close-button icon-button" type="button" data-action="close-reward" aria-label="关闭完成页">${icon('close')}</button>
    <div class="reward-symbol">${icon(isReview ? 'leaf' : chapterDone ? 'sparkles' : 'flag')}</div>
    <span class="eyebrow">${isReview ? 'A LITTLE MEMORY, A LITTLE GROWTH' : 'ONE MORE STEP ON YOUR JOURNEY'}</span>
    <h2 id="reward-title">${title}</h2>
    <p class="reward-description">${isReview ? h(formatDue(save.reviews[lesson.id]?.dueAt)) : h(lesson.rewardText || lesson.title + ' · 已通关')}</p>
    ${!isReview ? `<div class="reward-stars">${starsMarkup(stars)}</div><span class="reward-note">${firstTime && Object.keys(save.completed).length === 1 ? '第一句留下了，进度已自动保存。' : usedSupport ? '试错和提示都能帮助前进；旅程会保留你的最好成绩。' : '看懂、拼出、表达，你都完成了。'}</span>` : ''}
    ${chapterDone && zone.story ? `<div class="story-reward"><span class="chapter-badge">${icon('flag')} ${h(zone.story.badge)}</span><p>${h(zone.story.conclusion)}</p></div>` : ''}
    <div class="reward-phrase"><span class="reference-label">这次练习，可以这样说</span><p lang="en">${h(practicedPhrase)}</p><span>${h(practicedTranslation)}</span><button class="ghost-button" type="button" data-action="listen-reward-phrase" data-phrase="${h(practicedPhrase)}">${icon('sound')} 听一句</button><details class="reward-notes"><summary>带走句型和口袋词卡</summary>${lesson.takeaway ? `<span class="takeaway-line">${h(lesson.takeaway)}</span>` : ''}${pocketWords(lesson)}${firstTime && Object.keys(save.completed).length === 1 ? `<button class="ghost-button backup-export" type="button" data-action="profiles-export">导出学习备份 ${icon('book')}</button>` : ''}</details></div>
    ${daily.isComplete ? `<p class="daily-complete">${icon('check')}<span>今天的小目标已经完成，按自己的节奏决定下一步。</span></p>` : ''}
    ${nextMission ? `<div class="next-mission"><span>${nextTask.type === 'review' ? '下一句回忆' : nextDaily ? '接着完成今日任务' : '故事的下一站'}</span><strong>${h(nextMission.title)}</strong></div>` : ''}
    <div class="reward-actions">${nextMission ? `<button class="primary-button" type="button" data-action="reward-task" data-lesson="${nextMission.id}" data-kind="${nextTask.type}">${nextTask.type === 'review' ? '继续回忆一句' : nextDaily ? '继续今日任务' : '继续下一关'} ${icon('arrow')}</button>` : `<button class="primary-button" type="button" data-action="reward-map">去地图看看 ${icon('compass')}</button>`}<button class="secondary-button" type="button" data-action="close-reward">今天先到这里</button></div>`;
}
function renderSettings() {
  $('settings-dialog').innerHTML =
    `<div class="settings-topbar"><div><span class="eyebrow">YOUR OWN WAY TO EXPLORE</span><h2 id="settings-title">找到舒服的学习方式</h2></div><button type="button" class="icon-button" data-action="close-settings" aria-label="保存并返回">${icon('close')}</button></div><section class="settings-section"><h3>先选一种体验</h3><p>年龄不决定英语水平。按偏好选择，随时可以切换。</p><div class="choice-grid">${MODES.map((item) => `<button class="setting-choice" type="button" data-action="set-mode" data-mode="${item.id}" aria-pressed="${save.profile.mode === item.id}"><span class="setting-choice-title">${h(item.title)} ${save.profile.mode === item.id ? icon('check') : ''}</span><span class="setting-audience">${h(item.audience)}</span><span class="setting-description">${h(item.description)}</span></button>`).join('')}</div></section><section class="settings-section"><h3>再选英语起点</h3><p>决定从哪一关开始，和年龄分开选择。</p><div class="level-choices">${LEVELS.map((item) => `<button class="setting-choice" type="button" data-action="set-level" data-level="${item.id}" aria-pressed="${save.profile.level === item.id}"><span class="setting-choice-title">${h(item.title)} ${save.profile.level === item.id ? icon('check') : ''}</span><span class="setting-description">${h(item.description)}</span></button>`).join('')}</div></section><section class="settings-section"><h3>更多练习</h3><div class="learning-tools"><button type="button" class="secondary-button" data-action="open-adventure">${icon('compass')} 短关练习</button><button type="button" class="secondary-button" data-action="open-paths">${icon('compass')} 选择学习路线</button><button type="button" class="ghost-button" data-action="warmup-start">${icon('hello')} 看图听词热身</button><button type="button" class="ghost-button" data-action="foundation-start">${icon('book')} 基础词卡与配对</button></div></section>${renderSpeechSpeedSettings(save.profile, { profileId: learners.activeId, status: speechPreferenceStatus, icon })}<div class="settings-footer"><span>学习进度会自动保存在当前浏览器</span><button class="primary-button" type="button" data-action="close-settings">按这个方式出发 ${icon('arrow')}</button></div>`;
}
function openSettings() {
  renderSettings();
  openDialog($('settings-dialog'));
}
function currentSpeechControl(button) {
  const dialog = $('settings-dialog');
  return Boolean(
    dialog?.open &&
    button?.isConnected !== false &&
    $('speech-speed-settings')?.contains(button) &&
    button.dataset.speechProfile === learners.activeId,
  );
}
function refreshSpeechSpeedSection() {
  const section = $('speech-speed-settings');
  if (!section) return;
  const dialog = $('settings-dialog');
  const scroll = dialog.scrollTop;
  const focused = section.contains(document.activeElement)
    ? { action: document.activeElement.dataset.action, speed: document.activeElement.dataset.speechSpeed }
    : null;
  section.outerHTML = renderSpeechSpeedSettings(save.profile, {
    profileId: learners.activeId,
    status: speechPreferenceStatus,
    icon,
  });
  dialog.scrollTop = scroll;
  if (focused) {
    const replacement =
      [...$('speech-speed-settings').querySelectorAll('[data-action]')].find(
        (node) => node.dataset.action === focused.action && node.dataset.speechSpeed === focused.speed,
      ) || $('speech-speed-settings').querySelector('[aria-pressed="true"]');
    replacement?.focus({ preventScroll: true });
  }
}
async function persistSpeechPreference() {
  const owner = learners.activeId;
  const revision = ++speechPreferenceRevision;
  speechPreferenceStatus = 'saving';
  refreshSpeechSpeedSection();
  let result;
  try {
    result = await persist();
  } catch {
    result = { ok: false };
  }
  if (owner !== learners.activeId || revision !== speechPreferenceRevision) return;
  speechPreferenceStatus = result?.ok ? 'saved' : 'failed';
  if ($('settings-dialog')?.open) refreshSpeechSpeedSection();
}
function setSpeechSpeed(button) {
  if (
    !currentSpeechControl(button) ||
    !SPEECH_SPEEDS.some((item) => item.id === button.dataset.speechSpeed) ||
    !refreshLearners()
  )
    return;
  if (save.profile.speechSpeed === button.dataset.speechSpeed) return;
  stopSpeaking();
  save = { ...save, profile: { ...save.profile, speechSpeed: button.dataset.speechSpeed } };
  persistSpeechPreference();
}
function stopSpeaking() {
  const onStop = speechOnStop;
  speech = null;
  speechOnStop = null;
  try {
    window.speechSynthesis?.cancel?.();
  } catch {
    /* Closing a task remains available when the voice service fails. */
  }
  onStop?.();
}
function speak(text, language = 'en-US', { onError, onEnd, onStop } = {}) {
  if (!save.profile.sound) {
    toast('点击右上角的声音按钮，开启后就能朗读。');
    return false;
  }
  const synthesizer = window.speechSynthesis;
  if (typeof synthesizer?.speak !== 'function' || typeof window.SpeechSynthesisUtterance !== 'function') {
    toast('这个浏览器暂不支持朗读，你可以对照文字练习。');
    return false;
  }
  stopSpeaking();
  try {
    const utterance = new window.SpeechSynthesisUtterance(text);
    speech = utterance;
    speechOnStop = onStop;
    const voices = typeof synthesizer.getVoices === 'function' ? synthesizer.getVoices() : [];
    const pattern = language.startsWith('zh') ? /^(zh|cmn)/i : /^en/i;
    const voice =
      voices.find((item) => item.lang.toLowerCase() === language.toLowerCase()) ||
      voices.find((item) => pattern.test(item.lang));
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || language;
    utterance.rate = getSpeechRate(save.profile, mode().speechRate);
    utterance.onend = () => {
      if (speech !== utterance) return;
      speech = null;
      speechOnStop = null;
      onEnd?.();
    };
    utterance.onerror = (event) => {
      if (speech !== utterance) return;
      speech = null;
      speechOnStop = null;
      if (['interrupted', 'canceled'].includes(event.error)) {
        onStop?.();
        return;
      }
      toast('朗读暂时没有成功。先用文字练习也可以。');
      onError?.(event);
    };
    synthesizer.speak(utterance);
    return true;
  } catch {
    speech = null;
    speechOnStop = null;
    toast('朗读暂时没有成功。先用文字练习也可以。');
    return false;
  }
}

function currentScenarioControl(button) {
  return (
    page === 'scenarios' &&
    $('scenarios-view')?.contains(button) &&
    $(button.id) === button &&
    button.dataset.scenarioProfile === learners.activeId &&
    !document.querySelector('dialog[open]')
  );
}
function currentWritingControl(node, input = false) {
  return (
    page === 'writing' &&
    $('writing-view')?.dataset.writingOwner === learners.activeId &&
    $('writing-view').contains(node) &&
    $(node.id) === node &&
    (input || node.dataset.writingOwner === learners.activeId) &&
    !document.querySelector('dialog[open]')
  );
}
function updateWritingResults() {
  if (page !== 'writing' || !$('writing-results')) return;
  writingOptions.page = getWritingPageModel(savedLearningFacts().scenarioWriting, writingOptions).page;
  $('writing-results').innerHTML = renderWritingResults(savedLearningFacts().scenarioWriting, {
    ...writingOptions,
    owner: learners.activeId,
  });
}
function currentListeningControl(node, input = false) {
  return (
    page === 'listening' &&
    $('listening-view')?.dataset.listeningOwner === learners.activeId &&
    $('listening-view').contains(node) &&
    $(node.id) === node &&
    (input || node.dataset.listeningOwner === learners.activeId) &&
    !document.querySelector('dialog[open]')
  );
}
function updateListeningResults() {
  if (page !== 'listening' || !$('listening-results')) return;
  listeningOptions.page = getListeningPageModel(
    savedLearningFacts().scenarioListening,
    listeningOptions,
  ).page;
  $('listening-results').innerHTML = renderListeningResults(savedLearningFacts().scenarioListening, {
    ...listeningOptions,
    owner: learners.activeId,
  });
}
function currentCommunicationControl(node, input = false) {
  return (
    page === 'communication' &&
    $('communication-view')?.dataset.communicationOwner === learners.activeId &&
    $('communication-view').contains(node) &&
    $(node.id) === node &&
    (input || node.dataset.communicationOwner === learners.activeId) &&
    !document.querySelector('dialog[open]')
  );
}
function updateCommunicationResults() {
  if (page !== 'communication' || !$('communication-results')) return;
  communicationOptions.page = getCommunicationPageModel(
    savedLearningFacts().scenarioCommunication,
    communicationOptions,
  ).page;
  $('communication-results').innerHTML = renderCommunicationResults(
    savedLearningFacts().scenarioCommunication,
    {
      ...communicationOptions,
      owner: learners.activeId,
    },
  );
}
function currentScenarioRouteModel() {
  return getScenarioRouteModel(savedLearningFacts(), scenarioRouteOptions);
}
function scenarioRouteSnapshotOf(model) {
  return JSON.stringify(
    model.allActivities.map((item) => [item.key, item.fingerprint, item.latestCompleted?.id]),
  );
}
function bindScenarioRouteControls() {
  const model = currentScenarioRouteModel();
  scenarioRouteSnapshot = scenarioRouteSnapshotOf(model);
  scenarioRouteControls = new Map(
    [...$('scenario-route-view').querySelectorAll('button,input,select,details')].map((node) => [
      node,
      {
        id: node.id,
        action: node.dataset.action,
        key: node.dataset.routeKey,
        stage: node.dataset.routeStage,
        record: node.dataset.routeRecord,
        owner: node.dataset.routeOwner,
        fingerprint: model.allActivities.find((item) => item.key === node.dataset.routeKey)?.fingerprint,
      },
    ]),
  );
}
function currentScenarioRouteControl(node) {
  const binding = scenarioRouteControls.get(node);
  return Boolean(
    binding &&
    page === 'scenario-route' &&
    $('scenario-route-view')?.dataset.routeOwner === learners.activeId &&
    $('scenario-route-view').contains(node) &&
    $(node.id) === node &&
    !document.querySelector('dialog[open]') &&
    ['id'].every((key) => node[key] === binding[key]) &&
    node.dataset.action === binding.action &&
    node.dataset.routeKey === binding.key &&
    node.dataset.routeStage === binding.stage &&
    node.dataset.routeRecord === binding.record &&
    node.dataset.routeOwner === binding.owner &&
    (binding.owner === undefined || binding.owner === learners.activeId),
  );
}
function updateScenarioRouteResults() {
  if (page !== 'scenario-route' || !$('scenario-route-results')) return;
  const model = currentScenarioRouteModel();
  if (scenarioRouteSnapshotOf(model) !== scenarioRouteSnapshot) {
    renderPage();
    return;
  }
  $('scenario-route-results').innerHTML = renderScenarioRouteResults(model, {
    owner: learners.activeId,
    expanded: scenarioRouteExpanded,
  });
  bindScenarioRouteControls();
}
function chooseScenarioRouteStage(stage) {
  scenarioRouteOptions = { stage, query: '', filter: 'all' };
  const model = currentScenarioRouteModel();
  const scene =
    model.stage.scenes.find((scene) => scene.unfinishedCount) ||
    model.stage.scenes.find((scene) => !scene.completed) ||
    model.stage.scenes[0];
  scenarioRouteExpanded = new Set([scene.id]);
}
function openScenarioRouteActivity(button, operation = 'open') {
  if (!currentScenarioRouteControl(button)) return;
  const binding = scenarioRouteControls.get(button),
    model = currentScenarioRouteModel();
  const item = resolveScenarioRouteActivity(model, binding.key, binding.fingerprint);
  const nextKey =
    binding.id === 'route-stage-next'
      ? model.stage.next?.key
      : binding.id.startsWith('route-scene-next-')
        ? model.stage.scenes.find((scene) => binding.id === 'route-scene-next-' + scene.id)?.next?.key
        : binding.key;
  if (
    !item ||
    nextKey !== binding.key ||
    (operation === 'result' && item.latestCompleted?.id !== binding.record)
  ) {
    renderPage();
    $('scenario-route-count')?.focus({ preventScroll: true });
    toast('练习记录已更新，路线已刷新。请从当前入口继续。');
    return;
  }
  if (operation === 'preview') {
    if (item.kind === 'course') void unitPreviewController.open(item.targetId, button);
  } else if (operation === 'result') {
    if (item.kind === 'assessment')
      void assessmentController.open(item.targetId, button, {
        past: true,
        attemptId: item.latestCompleted.id,
      });
  } else if (item.kind === 'course')
    void unitController.open(
      item.targetId,
      button,
      item.continuation ? { expectedAttemptId: item.continuation.id } : {},
    );
  else if (item.kind === 'listening') void listeningController.open(item.targetId, button);
  else if (item.kind === 'communication') void communicationController.open(item.targetId, button);
  else if (item.kind === 'writing') void writingController.open(item.targetId, button);
  else if (item.kind === 'assessment') void assessmentController.open(item.targetId, button);
}
const actions = {
  'open-adventure': () => {
    $('settings-dialog').close();
    page = 'adventure';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('adventure-map')?.focus({ preventScroll: true });
  },
  'home-course-start': (button) => {
    if (
      page !== 'map' ||
      button !== $('home-course-start') ||
      button.dataset.homeOwner !== learners.activeId ||
      document.querySelector('dialog[open]') ||
      !refreshLearners()
    )
      return;
    const course = getCourseRecommendations(savedLearningFacts().units, { limit: 1 })[0];
    if (!course || course.unit.id !== button.dataset.unit) {
      renderPage();
      $('home-course-start')?.focus({ preventScroll: true });
      return;
    }
    unitController.begin(course.unit.id, button);
  },
  'scenario-desk-browse': (button) => {
    if (
      button !== scenarioDeskEntryControl ||
      button !== $('scenario-desk-browse') ||
      button.dataset.deskOwner !== learners.activeId ||
      !['map', 'review', 'units', 'scenarios', 'scenario-route'].includes(page) ||
      document.querySelector('dialog[open]')
    )
      return;
    scenarioDeskReturn = { page, scroll: window.scrollY };
    scenarioDeskController.reset();
    page = 'scenario-desk';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('desk-title')?.focus({ preventScroll: true });
  },
  'scenario-route-browse': (button) => {
    if (
      button !== scenarioRouteEntryControl ||
      button !== $('scenario-route-browse') ||
      button.dataset.routeOwner !== learners.activeId ||
      !['map', 'units', 'scenarios'].includes(page) ||
      document.querySelector('dialog[open]')
    )
      return;
    scenarioRouteReturn = { page, scroll: window.scrollY };
    const stage =
      page === 'scenarios'
        ? scenarioStageNumber
        : getScenarioRouteModel(savedLearningFacts()).stages.find((stage) => stage.next)?.number || 1;
    chooseScenarioRouteStage(stage);
    page = 'scenario-route';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('scenario-route-title')?.focus({ preventScroll: true });
  },
  'scenario-route-back': (button) => {
    if (!currentScenarioRouteControl(button)) return;
    const origin = scenarioRouteReturn;
    page = origin?.page || 'map';
    renderPage();
    window.scrollTo({ top: origin?.scroll || 0, behavior: 'auto' });
    $('scenario-route-browse')?.focus({ preventScroll: true });
  },
  'scenario-route-stage': (button) => {
    if (!currentScenarioRouteControl(button) || !/^[1-5]$/u.test(button.dataset.routeStage)) return;
    chooseScenarioRouteStage(Number(button.dataset.routeStage));
    renderPage();
    $('scenario-route-stage-title')?.focus({ preventScroll: true });
  },
  'scenario-route-open': (button) => openScenarioRouteActivity(button),
  'scenario-route-preview': (button) => openScenarioRouteActivity(button, 'preview'),
  'scenario-route-result': (button) => openScenarioRouteActivity(button, 'result'),

  'listening-browse': (button) => {
    if (
      button !== $('listening-browse') ||
      button.dataset.listeningOwner !== learners.activeId ||
      document.querySelector('dialog[open]')
    )
      return;
    listeningOptions = {
      stage: page === 'scenarios' ? scenarioStageNumber : 'all',
      filter: 'all',
      query: '',
      view: 'tracks',
      page: 1,
    };
    page = 'listening';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('listening-page-title')?.focus({ preventScroll: true });
  },
  'listening-back': (button) => {
    if (!currentListeningControl(button)) return;
    page = 'scenarios';
    renderPage();
    $('scenarios-title')?.focus({ preventScroll: true });
  },
  'listening-view': (button) => {
    if (!currentListeningControl(button) || !['tracks', 'records'].includes(button.dataset.view)) return;
    listeningOptions.view = button.dataset.view;
    listeningOptions.page = 1;
    renderPage();
    $(button.id)?.focus({ preventScroll: true });
  },
  'listening-open': (button) => {
    if (
      !currentListeningControl(button) ||
      !LISTENING_TRACKS.some((track) => track.id === button.dataset.track)
    )
      return;
    void listeningController.open(button.dataset.track, button);
  },
  'listening-record': (button) => {
    if (!currentListeningControl(button)) return;
    const record = savedLearningFacts().scenarioListening?.attempts.find(
      (record) => record.id === button.dataset.record && record.trackId === button.dataset.track,
    );
    if (record) void listeningController.open(record.trackId, button, { recordId: record.id });
  },
  'listening-page': (button) => {
    const model = getListeningPageModel(savedLearningFacts().scenarioListening, listeningOptions),
      target = Number(button.dataset.page);
    if (
      !currentListeningControl(button) ||
      !Number.isInteger(target) ||
      target < 1 ||
      target > model.pageCount
    )
      return;
    listeningOptions.page = target;
    updateListeningResults();
    $('listening-count')?.focus({ preventScroll: true });
  },
  'communication-browse': (button) => {
    if (
      button !== $('communication-browse') ||
      button.dataset.communicationOwner !== learners.activeId ||
      document.querySelector('dialog[open]')
    )
      return;
    communicationOptions = {
      stage: page === 'scenarios' ? scenarioStageNumber : 'all',
      filter: 'all',
      query: '',
      view: 'tracks',
      page: 1,
    };
    page = 'communication';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('communication-page-title')?.focus({ preventScroll: true });
  },
  'communication-back': (button) => {
    if (!currentCommunicationControl(button)) return;
    page = 'scenarios';
    renderPage();
    $('scenarios-title')?.focus({ preventScroll: true });
  },
  'communication-view': (button) => {
    if (!currentCommunicationControl(button) || !['tracks', 'records'].includes(button.dataset.view)) return;
    communicationOptions.view = button.dataset.view;
    communicationOptions.page = 1;
    renderPage();
    $(button.id)?.focus({ preventScroll: true });
  },
  'communication-open': (button) => {
    if (
      !currentCommunicationControl(button) ||
      !COMMUNICATION_TRACKS.some((track) => track.id === button.dataset.track)
    )
      return;
    void communicationController.open(button.dataset.track, button);
  },
  'communication-record': (button) => {
    if (!currentCommunicationControl(button)) return;
    const record = savedLearningFacts().scenarioCommunication?.attempts.find(
      (record) => record.id === button.dataset.record && record.trackId === button.dataset.track,
    );
    if (record) void communicationController.open(record.trackId, button, { recordId: record.id });
  },
  'communication-page': (button) => {
    const model = getCommunicationPageModel(savedLearningFacts().scenarioCommunication, communicationOptions),
      target = Number(button.dataset.page);
    if (
      !currentCommunicationControl(button) ||
      !Number.isInteger(target) ||
      target < 1 ||
      target > model.pageCount
    )
      return;
    communicationOptions.page = target;
    updateCommunicationResults();
    $('communication-count')?.focus({ preventScroll: true });
  },
  'writing-browse': (button) => {
    if (
      button !== $('writing-browse') ||
      button.dataset.writingOwner !== learners.activeId ||
      document.querySelector('dialog[open]')
    )
      return;
    writingOptions = {
      stage: page === 'scenarios' ? scenarioStageNumber : 'all',
      filter: 'all',
      query: '',
      view: 'tasks',
      page: 1,
    };
    page = 'writing';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('writing-page-title')?.focus({ preventScroll: true });
  },
  'writing-back': (button) => {
    if (!currentWritingControl(button)) return;
    page = 'scenarios';
    renderPage();
    $('scenarios-title')?.focus({ preventScroll: true });
  },
  'writing-view': (button) => {
    if (!currentWritingControl(button) || !['tasks', 'records'].includes(button.dataset.view)) return;
    writingOptions.view = button.dataset.view;
    writingOptions.page = 1;
    renderPage();
    $(button.id)?.focus({ preventScroll: true });
  },
  'writing-open': (button) => {
    if (!currentWritingControl(button) || !WRITING_TASKS.some((task) => task.id === button.dataset.task))
      return;
    void writingController.open(button.dataset.task, button);
  },
  'writing-record': (button) => {
    if (!currentWritingControl(button)) return;
    const record = savedLearningFacts().scenarioWriting?.attempts.find(
      (record) => record.id === button.dataset.record && record.taskId === button.dataset.task,
    );
    if (record) void writingController.open(record.taskId, button, { recordId: record.id });
  },
  'writing-page': (button) => {
    const model = getWritingPageModel(savedLearningFacts().scenarioWriting, writingOptions),
      target = Number(button.dataset.page);
    if (!currentWritingControl(button) || !Number.isInteger(target) || target < 1 || target > model.pageCount)
      return;
    writingOptions.page = target;
    updateWritingResults();
    $('writing-count')?.focus({ preventScroll: true });
  },
  'scenario-browse': (button) => {
    if (
      button !== $('scenario-browse') ||
      button.dataset.scenarioProfile !== learners.activeId ||
      document.querySelector('dialog[open]')
    )
      return;
    page = 'scenarios';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('scenarios-title')?.focus({ preventScroll: true });
  },
  'scenario-back': (button) => {
    if (!currentScenarioControl(button)) return;
    page = 'units';
    renderPage();
    $('course-title')?.focus({ preventScroll: true });
  },
  'scenario-stage': (button) => {
    if (!currentScenarioControl(button) || !/^[1-5]$/u.test(button.dataset.stage)) return;
    scenarioStageNumber = Number(button.dataset.stage);
    scenarioOpenGroups = new Set();
    renderPage();
    $('scenario-stage-title')?.focus({ preventScroll: true });
  },
  'scenario-unit-open': (button) => {
    if (!currentScenarioControl(button)) return;
    const model = getScenarioStageModel(save, scenarioStageNumber);
    if (!model.stage.unitIds.includes(button.dataset.unit)) return;
    void unitController.open(button.dataset.unit, button);
  },
  'scenario-preview': (button) => {
    if (!currentScenarioControl(button)) return;
    const model = getScenarioStageModel(save, scenarioStageNumber);
    if (!model.stage.unitIds.includes(button.dataset.unit)) return;
    void unitPreviewController.open(button.dataset.unit, button);
  },
  'scenario-assessment': (button) => {
    if (
      !currentScenarioControl(button) ||
      button.dataset.assessment !== getScenarioStageModel(save, scenarioStageNumber).stage.id
    )
      return;
    void assessmentController.open(button.dataset.assessment, button);
  },
  'scenario-assessment-results': (button) => {
    if (
      !currentScenarioControl(button) ||
      button.dataset.assessment !== getScenarioStageModel(save, scenarioStageNumber).stage.id
    )
      return;
    void assessmentController.open(button.dataset.assessment, button, { past: true });
  },
  'scenario-assessment-history': (button) => {
    if (
      !currentScenarioControl(button) ||
      button.dataset.assessment !== getScenarioStageModel(save, scenarioStageNumber).stage.id
    )
      return;
    void assessmentController.open(button.dataset.assessment, button, { history: true });
  },
  'scenario-assessment-review': (button) => {
    const model = getScenarioStageModel(savedLearningFacts(), scenarioStageNumber);
    if (
      !currentScenarioControl(button) ||
      button.dataset.assessment !== model.stage.id ||
      button.dataset.sourceAttempt !== model.assessment.latestCompleted?.id ||
      !model.reviewContinuation
    )
      return;
    void assessmentController.open(model.stage.id, button, { reviewSourceId: button.dataset.sourceAttempt });
  },
  'journal-unit-resume': (button) => {
    const container =
      page === 'review'
        ? $('learning-journal-entries')
        : page === 'calendar'
          ? $('learning-calendar-results')
          : page === 'summary'
            ? $('learning-summary-results')
            : null;
    if (!container?.contains(button) || document.querySelector('dialog[open]') || $(button.id) !== button)
      return;
    const entry = currentJournalEntry(button, 'unit');
    const resume = entry && getResumableUnitAttempt(savedLearningFacts().units, entry.contentId);
    if (
      !entry?.canResumeUnit ||
      !resume ||
      entry.id !== 'unit:attempt:' + resume.id ||
      button.id !== 'journal-unit-resume-' + entry.id
    ) {
      refreshSavedLearningFacts();
      return;
    }
    void unitController.open(entry.contentId, button, { expectedAttemptId: resume.id });
  },
  'learning-clear-condition': (button) => {
    const route =
      page === 'review'
        ? 'journal'
        : page === 'calendar'
          ? 'calendar'
          : page === 'summary'
            ? 'summary'
            : null;
    const condition = button.dataset.condition;
    const root = route && $(route === 'journal' ? 'learning-review-panel' : `learning-${route}-view`);
    if (
      !root?.contains(button) ||
      button.dataset.filterRoute !== route ||
      button !== $(`${route}-clear-condition-${condition}`) ||
      (route === 'summary' && (!summaryControlCurrent(button) || summaryComposing))
    )
      return;
    const filters =
      route === 'journal'
        ? currentJournalSnapshot().filters
        : route === 'calendar'
          ? currentCalendarModel().filters
          : currentSummaryModel().filters;
    const next = clearLearningFilterCondition(filters, condition);
    if (!next) return;
    if (route === 'journal') {
      journalFilters = next;
      journalPageIndex = 1;
      refreshSavedLearningFacts();
    } else if (route === 'calendar') {
      calendarFilters = next;
      calendarPageIndex = 1;
      updateCalendarView();
    } else {
      summaryFilters = next;
      summaryPageIndex = 1;
      updateSummaryView();
    }
    const currentRoot = $(route === 'journal' ? 'learning-review-panel' : `learning-${route}-view`);
    const count = $(route === 'journal' ? 'learning-journal-result-count' : `learning-${route}-count`);
    (currentRoot?.querySelector('.learning-filter-actions button') || count)?.focus({ preventScroll: true });
  },
  'browse-unfinished': (button) => {
    const id = page === 'map' ? 'home-unfinished-open' : 'review-unfinished-open';
    if (
      !['map', 'review'].includes(page) ||
      button !== $(id) ||
      !$('main-view')?.contains(button) ||
      button.dataset.summaryProfile !== learners.activeId
    )
      return;
    // Initialize ownership before applying the shortcut, including on its first visit.
    currentSummaryModel();
    summaryFilters = normalizeLearningJournalFilters({
      recordState: 'unfinished',
      sort: 'oldest-first',
    });
    summaryHorizon = 30;
    summaryPageIndex = 1;
    summaryControlsExpanded = false;
    summaryDistributionExpanded = false;
    summaryCoverageExpanded = false;
    actions['browse-summary'](button);
  },
  'browse-summary': (button) => {
    if (!['map', 'review', 'summary'].includes(page)) return;
    if (page !== 'summary') {
      summaryReturnPage = page === 'review' ? 'review' : 'map';
      summaryReturnOrigin = { node: button, focus: captureJournalFocus(button) };
      summaryReturnScroll = window.scrollY;
      summarySessionToken++;
      summaryComposing = false;
    }
    if (page === 'review')
      journalControlsExpanded = $('learning-journal-controls')?.open ?? journalControlsExpanded;
    page = 'summary';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('learning-summary-title')?.focus({ preventScroll: true });
  },
  'summary-back': (button) => {
    if (!summaryControlCurrent(button)) return;
    rememberSummaryDisclosures();
    page = summaryReturnPage;
    renderPage();
    window.scrollTo({ top: summaryReturnScroll, behavior: 'auto' });
    const target = summaryReturnOrigin?.node?.isConnected
      ? summaryReturnOrigin.node
      : summaryReturnOrigin?.focus?.id
        ? $(summaryReturnOrigin.focus.id)
        : null;
    (target && !target.disabled && target.getClientRects().length ? target : $('main-view'))?.focus({
      preventScroll: true,
    });
  },
  'summary-horizon': (button) => {
    const horizon = Number(button.dataset.horizon);
    if (!summaryControlCurrent(button) || ![7, 14, 30].includes(horizon)) return;
    summaryHorizon = horizon;
    summaryPageIndex = 1;
    updateSummaryView();
  },
  'summary-page': (button) => {
    const requested = Number(button.dataset.page);
    if (!summaryControlCurrent(button) || !Number.isSafeInteger(requested) || requested < 1) return;
    summaryPageIndex = requested;
    updateSummaryView();
    $('learning-summary-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('learning-summary-count')?.focus({ preventScroll: true });
  },
  'summary-kind': (button) => {
    if (
      !summaryControlCurrent(button) ||
      !currentSummaryModel().kinds.some((kind) => kind.id === button.dataset.kind && kind.records)
    )
      return;
    summaryFilters.kind = button.dataset.kind;
    summaryFilters.outcome = 'all';
    summaryPageIndex = 1;
    updateSummaryView();
    $('learning-summary-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('learning-summary-count')?.focus({ preventScroll: true });
  },
  'summary-day': (button) => {
    if (!summaryControlCurrent(button)) return;
    const model = currentSummaryModel();
    if (!model.days.some((day) => day.id === button.dataset.day && day.records)) return;
    rememberSummaryDisclosures();
    calendarReturnPage = 'summary';
    calendarReturnOrigin = { node: button, focus: captureSummaryFocus(button) };
    calendarReturnScroll = window.scrollY;
    calendarProfileId = learners.activeId;
    calendarFilters = { ...model.filters, scope: { ...model.filters.scope } };
    calendarHorizon = model.horizon;
    calendarDay = button.dataset.day;
    calendarPageIndex = 1;
    calendarControlsExpanded = false;
    calendarDatesExpanded = false;
    page = 'calendar';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('learning-calendar-title')?.focus({ preventScroll: true });
  },
  'summary-clear': (button) => {
    if (!summaryControlCurrent(button)) return;
    summaryFilters = normalizeLearningJournalFilters();
    summaryPageIndex = 1;
    updateSummaryView();
    const target = $('summary-search');
    (target?.getClientRects().length ? target : $('learning-summary-count'))?.focus({ preventScroll: true });
  },
  'summary-export': (button) => {
    if (!summaryControlCurrent(button)) return;
    const model = updateSummaryView();
    exportLearningSummary(model.now);
  },
  'browse-calendar': (button) => {
    if (page !== 'calendar') {
      calendarReturnPage = page === 'review' ? 'review' : 'map';
      calendarReturnOrigin = { node: button, focus: captureJournalFocus(button) };
      calendarReturnScroll = window.scrollY;
    }
    if (page === 'review')
      journalControlsExpanded = $('learning-journal-controls')?.open ?? journalControlsExpanded;
    page = 'calendar';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('learning-calendar-title')?.focus({ preventScroll: true });
  },
  'calendar-back': () => {
    if (page !== 'calendar') return;
    rememberCalendarDisclosures();
    page = calendarReturnPage;
    renderPage();
    window.scrollTo({ top: calendarReturnScroll, behavior: 'auto' });
    if (page === 'summary' && calendarReturnOrigin?.focus) {
      restoreSummaryFocus(calendarReturnOrigin.focus);
      return;
    }
    const target = calendarReturnOrigin?.node?.isConnected
      ? calendarReturnOrigin.node
      : calendarReturnOrigin?.focus?.id
        ? $(calendarReturnOrigin.focus.id)
        : null;
    (target && !target.disabled && target.getClientRects().length ? target : $('main-view'))?.focus({
      preventScroll: true,
    });
  },
  'calendar-day': (button) => {
    if (page !== 'calendar' || !currentCalendarModel().days.some((day) => day.id === button.dataset.day))
      return;
    calendarDay = button.dataset.day;
    calendarPageIndex = 1;
    calendarDatesExpanded = false;
    if ($('learning-calendar-dates')) $('learning-calendar-dates').open = false;
    updateCalendarView();
    $('learning-calendar-date-title')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('learning-calendar-date-title')?.focus({ preventScroll: true });
  },
  'calendar-page': (button) => {
    const requested = Number(button.dataset.page);
    if (page !== 'calendar' || !Number.isSafeInteger(requested) || requested < 1) return;
    calendarPageIndex = requested;
    updateCalendarView();
    $('learning-calendar-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('learning-calendar-count')?.focus({ preventScroll: true });
  },
  'calendar-clear': () => {
    if (page !== 'calendar') return;
    calendarFilters = normalizeLearningJournalFilters();
    calendarDay = null;
    calendarPageIndex = 1;
    updateCalendarView();
    $('learning-calendar-count')?.focus({ preventScroll: true });
  },
  'browse-schedule': () => {
    if (page !== 'schedule') scheduleReturnPage = page === 'review' ? 'review' : 'map';
    page = 'schedule';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('review-schedule-title')?.focus({ preventScroll: true });
  },
  'schedule-back': () => {
    page = scheduleReturnPage;
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  'schedule-day': (button) => {
    const model = currentScheduleModel();
    if (![model.due, ...model.days, model.later].some((day) => day.id === button.dataset.day)) return;
    scheduleFilters.day = button.dataset.day;
    updateScheduleResults();
    $('review-schedule-count')?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    $('review-schedule-count')?.focus({ preventScroll: true });
  },
  'schedule-review': (button) => {
    const model = currentScheduleModel();
    if (
      !model.selected.canStart ||
      button.dataset.day !== model.selected.id ||
      button.dataset.scopeTheme !== model.scope.theme ||
      button.dataset.scopeUnit !== model.scope.unitId
    ) {
      updateScheduleResults();
      return;
    }
    void unitReviewController.open(button, { scope: model.scope });
  },
  'browse-study-list': () => {
    if (page !== 'study-list') studyListReturnPage = ['units', 'review'].includes(page) ? page : 'map';
    page = 'study-list';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('study-list-title')?.focus({ preventScroll: true });
  },
  'study-list-back': () => {
    page = studyListReturnPage;
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    ($('course-title') || $('main-view')).focus({ preventScroll: true });
  },
  'study-list-clear': () => {
    studyListFilters = {
      query: '',
      theme: 'all',
      status: 'all',
      sort: 'priority',
      priorityOnly: false,
      page: 1,
    };
    updateStudyListResults();
    $('study-list-search')?.focus({ preventScroll: true });
  },
  'study-list-page': (button) => {
    const next = Number(button.dataset.page);
    if (!Number.isSafeInteger(next) || next < 1) return;
    studyListFilters.page = next;
    updateStudyListResults();
    $('study-list-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('study-list-count')?.focus({ preventScroll: true });
  },
  navigate: (button) => {
    if (!['map', 'review', 'notebook', 'units', 'words', 'adventure'].includes(button.dataset.page)) return;
    if (page === 'words') {
      wordScopeExpanded = $('word-scope-controls')?.open ?? wordScopeExpanded;
      wordReferences.observe(learners.activeId, currentWordSnapshot().exposedWordIds);
    }
    page = button.dataset.page;
    if (page === 'words') ensureWordIndex();
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  'browse-courses': () => {
    page = 'units';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    ($('course-title') || $('main-view')).focus({ preventScroll: true });
  },
  'browse-footprints': () => {
    if (page !== 'footprints')
      footprintsReturnPage = ['map', 'review', 'units'].includes(page) ? page : 'map';
    page = 'footprints';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('course-footprints-title')?.focus({ preventScroll: true });
  },
  'footprints-back': () => {
    page = footprintsReturnPage;
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    ($('course-title') || $('main-view')).focus({ preventScroll: true });
  },
  'footprints-clear': () => {
    footprintsFilters = { query: '', filter: 'all', theme: 'all', sort: 'author', page: 1 };
    updateFootprintsResults();
    $('course-footprints-search')?.focus({ preventScroll: true });
  },
  'footprints-page': (button) => {
    const requested = Number(button.dataset.page);
    if (!Number.isSafeInteger(requested) || requested < 1) return;
    footprintsFilters.page = requested;
    updateFootprintsResults();
    $('course-footprints-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('course-footprints-count')?.focus({ preventScroll: true });
  },
  'footprints-group': (button) => {
    if (!currentFootprintsModel().allGroups.some((group) => group.id === button.dataset.group)) return;
    courseGroupId = button.dataset.group;
    courseQuery = '';
    courseType = 'all';
    courseTheme = 'all';
    courseStatus = 'all';
    courseView = 'courses';
    coursePageIndex = 1;
    page = 'units';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('course-title')?.focus({ preventScroll: true });
  },
  'browse-words': (button) => browseWordLibrary(null, button),
  'browse-course-words': (button) => browseWordLibrary(button.dataset.unit, button),
  'words-back': returnFromWordLibrary,
  'word-index-retry': () => {
    ensureWordIndex();
    updateWordLibraryResults();
  },
  'word-examples-retry': () => {
    if (page !== 'words') return;
    ensureWordExamples({ retry: true });
    updateWordLibraryResults();
  },
  'word-search-basic': () => {
    if (page !== 'words') return;
    wordQueryMode = 'words';
    wordPageIndex = 1;
    updateWordLibraryResults();
    $('word-search')?.focus({ preventScroll: true });
  },
  'word-filter': (button) => {
    if (!['all', 'due'].includes(button.dataset.filter)) return;
    wordFilter = button.dataset.filter;
    wordPageIndex = 1;
    updateWordLibraryResults();
  },
  'word-clear': () => {
    wordQuery = '';
    wordQueryMode = 'words';
    wordFilter = 'all';
    wordReviewState = 'all';
    wordPracticeState = 'all';
    wordPageIndex = 1;
    wordScope = { theme: 'all', unitId: 'all' };
    wordSort = 'english';
    if ($('word-search')) $('word-search').value = '';
    updateWordLibraryResults();
    $('word-search')?.focus();
  },
  'word-page': (button) => {
    if (!wordLibraryControlCurrent(button, currentWordSnapshot())) {
      updateWordLibraryResults();
      return;
    }
    const requested = Number(button.dataset.page);
    if (!Number.isInteger(requested) || requested < 1) return;
    wordPageIndex = requested;
    updateWordLibraryResults();
    $('word-result-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('word-result-count')?.focus({ preventScroll: true });
  },
  'word-recall': (button) => startLibraryWordRecall(button.dataset.word, button),
  'word-check-practice': startWordLibraryCheckPractice,
  'filter-courses': (button) => {
    if (!['all', 'teaching', 'application'].includes(button.dataset.type)) return;
    courseType = button.dataset.type;
    coursePageIndex = 1;
    document
      .querySelectorAll('[data-action="filter-courses"]')
      .forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.type === courseType)));
    updateCourseResults();
  },
  'clear-courses': () => {
    courseQuery = '';
    courseType = 'all';
    courseTheme = 'all';
    courseStatus = 'all';
    courseGroupId = 'all';
    courseView = 'courses';
    coursePageIndex = 1;
    if ($('course-search')) $('course-search').value = '';
    document
      .querySelectorAll('[data-action="filter-courses"]')
      .forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.type === 'all')));
    updateCourseResults();
    syncCourseControls();
    $('course-search')?.focus();
  },
  'course-page': (button) => {
    const requested = Number(button.dataset.page);
    if (!Number.isInteger(requested) || requested < 1) return;
    coursePageIndex = requested;
    updateCourseResults();
    $('course-result-count')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    $('course-result-count')?.focus({ preventScroll: true });
  },
  'course-view': (button) => {
    if (!['courses', 'groups', 'list'].includes(button.dataset.view)) return;
    courseView = button.dataset.view;
    coursePageIndex = 1;
    syncCourseControls();
    updateCourseResults();
  },
  'course-list-show': () => {
    page = 'units';
    courseView = 'list';
    courseQuery = '';
    courseType = 'all';
    courseTheme = 'all';
    courseStatus = 'all';
    courseGroupId = 'all';
    coursePageIndex = 1;
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('course-title')?.focus({ preventScroll: true });
  },
  'course-list-clear-filters': () => {
    courseView = 'list';
    courseQuery = '';
    courseType = 'all';
    courseTheme = 'all';
    courseStatus = 'all';
    courseGroupId = 'all';
    coursePageIndex = 1;
    if ($('course-search')) $('course-search').value = '';
    syncCourseControls();
    updateCourseResults();
    $('course-search')?.focus({ preventScroll: true });
  },
  'course-show-group': (button) => {
    const group = getCourseDirectory(save.units, { groupId: button.dataset.group }).group;
    if (!group) return;
    courseGroupId = group.id;
    courseQuery = '';
    courseType = 'all';
    courseTheme = 'all';
    courseStatus = 'all';
    courseView = 'courses';
    coursePageIndex = 1;
    renderPage();
    $('course-search')?.focus({ preventScroll: true });
  },
  'course-clear-group': () => {
    courseGroupId = 'all';
    courseView = 'groups';
    coursePageIndex = 1;
    renderPage();
    $('course-result-count')?.focus({ preventScroll: true });
  },
  'select-zone': (button) => {
    if (!zoneById(button.dataset.zone)) return;
    const source = button.classList.contains('map-node') ? 'map-node' : 'zone-card';
    selectedZone = button.dataset.zone;
    renderPage();
    document.querySelector(`.${source}[data-zone="${selectedZone}"]`)?.focus({ preventScroll: true });
    if (source === 'zone-card')
      document.querySelector('.zone-story')?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  },
  'start-lesson': (button) => beginLesson(button.dataset.lesson),
  'start-review': (button) => beginLesson(button.dataset.lesson, true),
  'start-due-review': () => {
    const next = getDueReviews(save)[0];
    if (next) beginLesson(next, true);
  },
  'learning-start': startLearningSuggestion,
  'learning-review': showLearningReview,
  'journal-clear': () => {
    if (page !== 'review') return;
    journalFilters = normalizeLearningJournalFilters();
    journalDays = 7;
    journalPageIndex = 1;
    refreshSavedLearningFacts();
    ($('journal-search') || $('learning-journal-result-count'))?.focus({ preventScroll: true });
  },
  'journal-words': (button) => {
    const entry = currentJournalEntry(button, 'unit-word-review');
    if (!entry) {
      refreshSavedLearningFacts();
      return;
    }
    if (browseWordLibrary(entry.sourceUnitId, button)) {
      wordQuery = UNIT_WORD_LABELS[entry.contentId];
      wordPageIndex = 1;
      updateWordLibraryResults();
    }
  },
  'journal-course-review': (button) => {
    const entry = currentJournalEntry(button, 'unit');
    if (!entry) {
      refreshSavedLearningFacts();
      return;
    }
    void courseReviewController.open(entry.contentId, button);
  },
  'journal-practice': startJournalPractice,
  'journal-course-practice': showJournalCoursePractice,
  'journal-marked-word-practice': startJournalPractice,
  'learning-journal-page': (button) => {
    const requested = Number(button.dataset.page);
    const owner = journalProfileId;
    if (page !== 'review' || !Number.isSafeInteger(requested) || requested < 1) return;
    if (!refreshLearners() || owner !== learners.activeId) {
      renderPage();
      return;
    }
    journalPageIndex = requested;
    refreshSavedLearningFacts();
    const target = $('learning-journal-result-count') || $('learning-review-title');
    target?.scrollIntoView({ block: 'start', behavior: 'auto' });
    target?.focus({ preventScroll: true });
  },
  'conversation-practice': (button) => {
    startConversationPractice(
      button.dataset.conversation,
      (button.dataset.targets || '').split(','),
      button.dataset.variant,
    );
  },
  'open-paths': openPaths,
  'close-paths': () => closeDialog($('path-dialog')),
  'select-path': (button) => {
    const pathId = button.dataset.path;
    if (pathId !== 'free' && !LEARNING_PATHS.some((path) => path.id === pathId)) return;
    if (save.profile.pathId === pathId) return;
    save = { ...save, profile: { ...save.profile, pathId } };
    refreshDailyPlan({ refresh: true });
    const next = getPathProgress(save, LESSONS)?.nextLessonId;
    if (next) selectedZone = lessonById(next).zoneId;
    persist();
    renderPage();
    renderPathPicker();
    $('path-dialog').querySelector(`[data-path="${pathId}"]`)?.focus({ preventScroll: true });
  },
  'path-lesson': (button) => {
    const lesson = lessonById(button.dataset.lesson);
    if (!lesson || !isLessonUnlocked(lesson, LESSONS, save))
      return toast('先完成这个区域的前一关，或在学习方式里调整英语起点。');
    closeDialog($('path-dialog'));
    selectedZone = lesson.zoneId;
    beginLesson(lesson.id);
  },
  'filter-notebook': (button) => {
    if (button.dataset.zone !== 'all' && !zoneById(button.dataset.zone)) return;
    notebookZone = button.dataset.zone;
    document
      .querySelectorAll('.filter-chip')
      .forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.zone === notebookZone)));
    updateNotebookResults();
  },
  'clear-notebook-filters': () => {
    notebookQuery = '';
    notebookZone = 'all';
    if ($('phrase-search')) $('phrase-search').value = '';
    document
      .querySelectorAll('.filter-chip')
      .forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.zone === 'all')));
    updateNotebookResults();
    $('phrase-search')?.focus();
  },
  'locked-lesson': () => toast('先完成这片小岛的前一关，就能继续出发。已有基础可以在右上角调整起点。'),
  'toggle-sound': () => {
    captureRecall();
    save = { ...save, profile: { ...save.profile, sound: !save.profile.sound } };
    if (!save.profile.sound) stopSpeaking();
    persist();
    renderHeader();
    if (session && $('lesson-dialog').open) renderGame();
  },
  settings: openSettings,
  'close-settings': () => {
    stopSpeaking();
    closeDialog($('settings-dialog'));
  },
  'set-mode': (button) => {
    if (!MODES.some((item) => item.id === button.dataset.mode)) return;
    if (save.profile.mode === button.dataset.mode) return;
    save = { ...save, profile: { ...save.profile, mode: button.dataset.mode } };
    selectedZone = mode().recommendedZones?.find((zoneId) => completedInZone(zoneId) < 3) || selectedZone;
    refreshDailyPlan({ refresh: true });
    persist();
    renderPage();
    renderSettings();
    if ($('settings-dialog').open)
      $('settings-dialog')
        .querySelector('[data-mode="' + save.profile.mode + '"]')
        ?.focus({ preventScroll: true });
    else
      document
        .querySelector('.mode-chip[data-mode="' + save.profile.mode + '"]')
        ?.focus({ preventScroll: true });
  },
  'set-level': (button) => {
    if (
      !LEVELS.some((item) => item.id === button.dataset.level) ||
      save.profile.level === button.dataset.level
    )
      return;
    save = { ...save, profile: { ...save.profile, level: button.dataset.level } };
    refreshDailyPlan({ refresh: true });
    persist();
    renderPage();
    renderSettings();
    $('settings-dialog')
      .querySelector('[data-level="' + save.profile.level + '"]')
      ?.focus({ preventScroll: true });
  },
  'set-speech-speed': setSpeechSpeed,
  'retry-speech-speed': (button) => {
    if (currentSpeechControl(button) && speechPreferenceStatus === 'failed' && refreshLearners())
      persistSpeechPreference();
  },
  'test-voice': (button) => {
    if (currentSpeechControl(button)) speak('Hello! Let’s explore together.');
  },
  'close-lesson': () => {
    stopSpeaking();
    session = null;
    closeDialog($('lesson-dialog'));
    restoreShortPracticeReturn();
  },
  'choose-answer': (button) => chooseAnswer(Number(button.dataset.index)),
  'listen-option': (button) => {
    const step = currentStep();
    const option = step?.type === 'choice' && step.options[Number(button.dataset.index)];
    if (option) speak(option.text);
  },
  'listen-response': () => {
    if (currentStep()?.response) speak(currentStep().response.english);
  },
  'pick-word': (button) => pickWord(Number(button.dataset.index)),
  'unpick-word': (button) => {
    if (!session?.answered && currentStep()?.type === 'order') {
      session.picked.splice(Number(button.dataset.position), 1);
      session.feedback = '';
      renderGame();
    }
  },
  'check-order': checkOrder,
  'check-recall': checkRecall,
  'show-hint': () => showHint(false),
  'show-reference': () => showHint(true),
  'oral-check': () => {
    if (!session || session.answered || currentStep()?.type !== 'recall') return;
    captureRecall();
    if (session.sawReference) rememberHint();
    session.selfCheckIndependent = !session.hintSteps.includes(session.stepIndex) && !session.sawReference;
    session.reveal = true;
    session.sawReference = true;
    setFeedback(
      '对照你刚刚说的话。意思相同，就记录一次自己的表达；还没想起来，可以收起参考再试。',
      'neutral',
    );
  },
  'hide-reference': () => {
    if (!session || session.answered) return;
    captureRecall();
    session.reveal = false;
    setFeedback('现在收起参考句，再用自己的话试一次。', 'neutral');
  },
  'self-confirm': () => {
    if (!session || !session.reveal || currentStep()?.type !== 'recall') return;
    captureRecall();
    session.answered = true;
    session.matched = session.selfCheckIndependent;
    setFeedback(
      session.selfCheckIndependent
        ? '你用自己的说法完成了表达。下次也可以先不看提示试一句。'
        : '你已对照意思完成表达。明天可以不看提示再试一句。',
      'success',
    );
  },
  'next-step': nextStep,
  'listen-step': () => {
    const step = currentStep();
    const text = step && stepAudio(step);
    if (text && speak(text) && step?.type === 'order' && !session.answered) rememberHint();
  },
  'listen-scene': () => {
    if (currentStep()?.english) speak(currentStep().english);
  },
  'listen-instruction': () => {
    if (currentStep()) speak(currentStep().context + '。' + currentStep().prompt, 'zh-CN');
  },
  'listen-phrase': (button) => {
    const lesson = lessonById(button.dataset.lesson);
    if (lesson) speak(lesson.phrase);
  },
  'listen-reward-phrase': (button) => {
    if (button.dataset.phrase) speak(button.dataset.phrase);
  },
  'close-reward': () => {
    stopSpeaking();
    closeDialog($('reward-dialog'));
    restoreShortPracticeReturn();
  },
  'reward-task': (button) => {
    shortPracticeReturn = null;
    $('reward-dialog').close();
    beginLesson(button.dataset.lesson, button.dataset.kind === 'review');
  },
  'reward-map': () => {
    shortPracticeReturn = null;
    stopSpeaking();
    closeDialog($('reward-dialog'));
    page = 'map';
    renderPage();
    window.scrollTo({ top: 0, behavior: 'auto' });
    $('main-view').focus({ preventScroll: true });
  },
  'reward-next': (button) => {
    shortPracticeReturn = null;
    $('reward-dialog').close();
    beginLesson(button.dataset.lesson);
  },
};
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  if (!refreshLearners()) {
    renderPage();
    return;
  }
  if (
    (Object.hasOwn(button.dataset, 'summaryProfile') &&
      button.dataset.summaryProfile !== learners.activeId) ||
    (Object.hasOwn(button.dataset, 'summaryToken') &&
      (page !== 'summary' || button.dataset.summaryToken !== String(summarySessionToken)))
  ) {
    if (page === 'summary') updateSummaryView();
    return;
  }
  if (
    Object.hasOwn(button.dataset, 'journalProfile') &&
    button.dataset.journalProfile !== learners.activeId
  ) {
    if (page === 'review') refreshSavedLearningFacts();
    if (page === 'calendar') updateCalendarView();
    return;
  }
  if (
    Object.hasOwn(button.dataset, 'footprintsProfile') &&
    button.dataset.footprintsProfile !== learners.activeId
  ) {
    if (page === 'footprints') updateFootprintsResults();
    return;
  }
  if (
    Object.hasOwn(button.dataset, 'studyListProfile') &&
    button.dataset.studyListProfile !== learners.activeId
  ) {
    if (page === 'study-list') updateStudyListResults();
    return;
  }
  if (
    Object.hasOwn(button.dataset, 'scheduleProfile') &&
    button.dataset.scheduleProfile !== learners.activeId
  ) {
    if (page === 'schedule') updateScheduleResults();
    return;
  }
  if (Object.hasOwn(button.dataset, 'wordProfile') && button.dataset.wordProfile !== learners.activeId) {
    if (page === 'words') updateWordLibraryResults();
    return;
  }
  const action = button.dataset.action;
  if (wordLibraryPracticeActive() && !action.startsWith('word-practice-')) return;
  if (
    Object.hasOwn(button.dataset, 'calendarProfile') &&
    button.dataset.calendarProfile !== learners.activeId
  ) {
    if (page === 'calendar') updateCalendarView();
    return;
  }
  if (action === 'word-card-open') {
    const model = currentWordSnapshot();
    if (
      !wordLibraryControlCurrent(button, model) ||
      !model.items.some((item) => item.id === button.dataset.word)
    ) {
      updateWordLibraryResults();
      return;
    }
  }
  if (actions[action]) actions[action](button);
  else if (action.startsWith('warmup-')) {
    if (action === 'warmup-start' && $('settings-dialog').open) closeDialog($('settings-dialog'));
    warmupController.handleAction(action, button);
  } else if (action.startsWith('conversation-')) {
    if (action === 'conversation-start' && $('settings-dialog').open) closeDialog($('settings-dialog'));
    conversationController.handleAction(action, button);
  } else if (action.startsWith('foundation-')) {
    if (action === 'foundation-start' && $('settings-dialog').open) closeDialog($('settings-dialog'));
    foundationController.handleAction(action, button);
  } else if (action.startsWith('word-card-')) {
    wordCardController.handleAction(action, button);
  } else if (action.startsWith('word-practice-')) {
    wordPracticeController.handleAction(action, button);
  } else if (action.startsWith('course-list-')) {
    courseListController.handleAction(action, button);
  } else if (action.startsWith('course-review-')) {
    courseReviewController.handleAction(action, button);
  } else if (action.startsWith('unit-preview-')) {
    unitPreviewController.handleAction(action, button);
  } else if (action.startsWith('unit-review-')) {
    if ($('settings-dialog').open) closeDialog($('settings-dialog'));
    unitReviewController.handleAction(action, button);
  } else if (action.startsWith('unit-')) {
    if ($('settings-dialog').open) closeDialog($('settings-dialog'));
    unitController.handleAction(action, button);
  } else if (action.startsWith('assessment-')) {
    assessmentController.handleAction(action, button);
  } else if (action.startsWith('writing-practice-')) {
    writingController.handleAction(action, button);
  } else if (action.startsWith('listening-practice-')) {
    listeningController.handleAction(action, button);
  } else if (action.startsWith('communication-practice-')) {
    communicationController.handleAction(action, button);
  } else profilesController.handleAction(action, button);
});
document.addEventListener('submit', (event) => {
  if (wordLibraryPracticeActive()) {
    event.preventDefault();
    return;
  }
  if (!refreshLearners()) {
    event.preventDefault();
    renderPage();
    return;
  }
  if (event.target.id === 'recall-form') {
    event.preventDefault();
    checkRecall();
  } else if (unitReviewController.handleSubmit(event)) event.preventDefault();
  else if (unitController.handleSubmit(event)) event.preventDefault();
  else if (conversationController.handleSubmit(event.target)) event.preventDefault();
  else if (profilesController.handleSubmit(event.target)) event.preventDefault();
});
document.addEventListener('input', (event) => {
  if (event.target.id === 'scenario-route-search') {
    if (!refreshLearners()) renderPage();
    else if (currentScenarioRouteControl(event.target) && !event.isComposing) {
      scenarioRouteOptions.query = event.target.value.slice(0, 100);
      updateScenarioRouteResults();
    }
    return;
  }
  if (event.target.id === 'listening-search') {
    if (!refreshLearners()) renderPage();
    else if (currentListeningControl(event.target, true) && !event.isComposing) {
      listeningOptions.query = event.target.value.slice(0, 100);
      listeningOptions.page = 1;
      updateListeningResults();
    }
    return;
  }

  if (event.target.id === 'communication-search') {
    if (!refreshLearners()) renderPage();
    else if (currentCommunicationControl(event.target, true) && !event.isComposing) {
      communicationOptions.query = event.target.value.slice(0, 100);
      communicationOptions.page = 1;
      updateCommunicationResults();
    }
    return;
  }
  if (event.target.id === 'writing-draft') {
    if (!refreshLearners()) renderPage();
    else writingController.handleInput(event.target);
    return;
  }
  if (event.target.id === 'writing-search') {
    if (!refreshLearners()) renderPage();
    else if (currentWritingControl(event.target, true) && !event.isComposing) {
      writingOptions.query = event.target.value.slice(0, 100);
      writingOptions.page = 1;
      updateWritingResults();
    }
    return;
  }
  if (
    [
      'word-practice-spelling',
      'word-practice-repeat-mode',
      'word-practice-sentence',
      'word-practice-sentence-part',
      'word-practice-compare-sentence-part',
      'word-practice-own-sentence-part',
      'word-practice-retained-sentence-part',
      'word-practice-own-change',
      'word-practice-course-reference-word',
      'word-practice-reference-sentence-part',
      'word-practice-sentence-edit',
    ].includes(event.target.id)
  ) {
    if (!refreshLearners()) renderPage();
    else wordPracticeController.handleInput(event);
    return;
  }
  if (event.target.id === 'word-card-sentence-part') {
    if (!refreshLearners()) renderPage();
    else wordCardController.handleInput(event);
    return;
  }
  if (wordLibraryPracticeActive()) {
    restoreLibraryPracticeInput(event.target);
    return;
  }
  if (event.target.id === 'summary-search') {
    if (!refreshLearners()) renderPage();
    else if (summaryControlCurrent(event.target) && $('summary-search') === event.target) {
      summaryComposing = Boolean(event.isComposing);
      if (summaryComposing) return;
      summaryFilters.query = event.target.value.slice(0, 100);
      summaryPageIndex = 1;
      updateSummaryView();
    }
    return;
  }
  if (
    event.target.id === 'unit-preview-search' ||
    event.target.id === 'unit-preview-marked-group' ||
    event.target.id === 'unit-preview-unrecorded-group' ||
    event.target.id === 'unit-preview-checked-group' ||
    event.target.id === 'unit-preview-hidden-group' ||
    event.target.id === 'unit-preview-page-choice' ||
    event.target.id === 'unit-preview-practice-group' ||
    event.target.id === 'unit-preview-practice-mode' ||
    event.target.id === 'unit-preview-selected-practice-mode' ||
    event.target.id?.startsWith('unit-preview-sentence-part-')
  ) {
    if (!refreshLearners()) renderPage();
    else unitPreviewController.handleInput(event);
    return;
  }
  if (event.target.id === 'calendar-search') {
    if (
      !refreshLearners() ||
      page !== 'calendar' ||
      calendarProfileId !== learners.activeId ||
      event.target.dataset.calendarProfile !== learners.activeId ||
      $(event.target.id) !== event.target
    ) {
      renderPage();
      return;
    }
    calendarFilters.query = event.target.value.slice(0, 100);
    calendarPageIndex = 1;
    updateCalendarView();
    return;
  }
  if (event.target.id === 'journal-search') {
    if (
      !refreshLearners() ||
      page !== 'review' ||
      journalProfileId !== learners.activeId ||
      event.target.dataset.journalProfile !== learners.activeId ||
      $(event.target.id) !== event.target
    ) {
      renderPage();
      return;
    }
    journalFilters.query = event.target.value.slice(0, 100);
    journalPageIndex = 1;
    refreshSavedLearningFacts();
    return;
  }
  if (event.target.id === 'study-list-search') {
    if (!refreshLearners() || studyListProfileId !== learners.activeId) {
      renderPage();
      return;
    }
    studyListFilters.query = event.target.value.slice(0, 100);
    studyListFilters.page = 1;
    updateStudyListResults();
    return;
  }
  if (event.target.id === 'recall-answer' && session) session.recallText = event.target.value.slice(0, 400);
  if (event.target.id === 'phrase-search') {
    notebookQuery = event.target.value.slice(0, 100);
    updateNotebookResults();
  }
  if (event.target.id === 'course-search') {
    courseQuery = event.target.value.slice(0, 100);
    coursePageIndex = 1;
    updateCourseResults();
  }
  if (event.target.id === 'course-footprints-search') {
    if (!refreshLearners() || footprintsProfileId !== learners.activeId) {
      renderPage();
      return;
    }
    footprintsFilters.query = event.target.value.slice(0, 100);
    footprintsFilters.page = 1;
    updateFootprintsResults();
  }
  if (event.target.id === 'word-search') {
    if (
      !refreshLearners() ||
      wordLibraryProfileId !== learners.activeId ||
      event.target.dataset.wordProfile !== learners.activeId
    ) {
      renderPage();
      return;
    }
    if (page !== 'words' || event.target !== $('word-search')) return;
    wordQuery = event.target.value.slice(0, 100);
    wordPageIndex = 1;
    updateWordLibraryResults();
  }
  conversationController.handleInput(event.target);
  unitController.handleInput?.(event);
  unitReviewController.handleInput?.(event);
});
document.addEventListener('compositionstart', (event) => {
  if (!['word-practice-sentence', 'word-practice-sentence-edit'].includes(event.target.id)) return;
  if (!refreshLearners()) renderPage();
  else wordPracticeController.handleInput(event);
});
document.addEventListener('compositionend', (event) => {
  if (event.target.id === 'scenario-route-search') {
    if (!refreshLearners()) renderPage();
    else if (currentScenarioRouteControl(event.target)) {
      scenarioRouteOptions.query = event.target.value.slice(0, 100);
      updateScenarioRouteResults();
    }
    return;
  }
  if (event.target.id === 'listening-search') {
    if (!refreshLearners()) renderPage();
    else if (currentListeningControl(event.target, true)) {
      listeningOptions.query = event.target.value.slice(0, 100);
      listeningOptions.page = 1;
      updateListeningResults();
    }
    return;
  }

  if (event.target.id === 'communication-search') {
    if (!refreshLearners()) renderPage();
    else if (currentCommunicationControl(event.target, true)) {
      communicationOptions.query = event.target.value.slice(0, 100);
      communicationOptions.page = 1;
      updateCommunicationResults();
    }
    return;
  }
  if (event.target.id === 'word-card-sentence-part') {
    if (!refreshLearners()) renderPage();
    else wordCardController.handleInput(event);
    return;
  }
  if (
    event.target.id === 'unit-preview-search' ||
    event.target.id?.startsWith('unit-preview-sentence-part-')
  ) {
    if (!refreshLearners()) renderPage();
    else unitPreviewController.handleInput(event);
    return;
  }
  if (
    [
      'word-practice-spelling',
      'word-practice-sentence',
      'word-practice-sentence-edit',
      'word-practice-sentence-part',
      'word-practice-compare-sentence-part',
      'word-practice-own-sentence-part',
      'word-practice-retained-sentence-part',
    ].includes(event.target.id)
  ) {
    if (!refreshLearners()) renderPage();
    else wordPracticeController.handleInput(event);
    return;
  }
  if (event.target.id !== 'summary-search') return;
  if (!refreshLearners()) renderPage();
  else if (summaryControlCurrent(event.target) && $('summary-search') === event.target) {
    summaryComposing = false;
    summaryFilters.query = event.target.value.slice(0, 100);
    summaryPageIndex = 1;
    updateSummaryView();
  }
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'scenario-route-filter') {
    if (!refreshLearners()) renderPage();
    else if (currentScenarioRouteControl(event.target)) {
      scenarioRouteOptions.filter = ['unfinished', 'completed', 'unstarted'].includes(event.target.value)
        ? event.target.value
        : 'all';
      updateScenarioRouteResults();
    }
    return;
  }
  if (event.target.id === 'listening-stage' || event.target.id === 'listening-filter') {
    if (!refreshLearners()) renderPage();
    else if (currentListeningControl(event.target, true)) {
      if (event.target.id === 'listening-stage')
        listeningOptions.stage = /^[1-5]$/u.test(event.target.value) ? Number(event.target.value) : 'all';
      else
        listeningOptions.filter = ['unfinished', 'completed', 'again'].includes(event.target.value)
          ? event.target.value
          : 'all';
      listeningOptions.page = 1;
      updateListeningResults();
    }
    return;
  }

  if (event.target.id === 'communication-stage' || event.target.id === 'communication-filter') {
    if (!refreshLearners()) renderPage();
    else if (currentCommunicationControl(event.target, true)) {
      if (event.target.id === 'communication-stage')
        communicationOptions.stage = /^[1-5]$/u.test(event.target.value) ? Number(event.target.value) : 'all';
      else
        communicationOptions.filter = ['unfinished', 'completed', 'again'].includes(event.target.value)
          ? event.target.value
          : 'all';
      communicationOptions.page = 1;
      updateCommunicationResults();
    }
    return;
  }
  if (event.target.id === 'writing-stage' || event.target.id === 'writing-filter') {
    if (!refreshLearners()) renderPage();
    else if (currentWritingControl(event.target, true)) {
      if (event.target.id === 'writing-stage')
        writingOptions.stage = /^[1-5]$/u.test(event.target.value) ? Number(event.target.value) : 'all';
      else
        writingOptions.filter = ['unfinished', 'completed', 'again'].includes(event.target.value)
          ? event.target.value
          : 'all';
      writingOptions.page = 1;
      updateWritingResults();
    }
    return;
  }
  if (
    [
      'word-practice-sentence-part',
      'word-practice-repeat-mode',
      'word-practice-compare-sentence-part',
      'word-practice-own-sentence-part',
      'word-practice-retained-sentence-part',
      'word-practice-own-change',
      'word-practice-course-reference-word',
      'word-practice-reference-sentence-part',
    ].includes(event.target.id)
  ) {
    if (!refreshLearners()) renderPage();
    else wordPracticeController.handleInput(event);
    return;
  }
  if (event.target.id === 'word-card-sentence-part') {
    if (!refreshLearners()) renderPage();
    else wordCardController.handleInput(event);
    return;
  }
  if (wordLibraryPracticeActive()) {
    restoreLibraryPracticeInput(event.target);
    return;
  }
  if (
    [
      'summary-kind',
      'summary-record-state',
      'summary-sort',
      'summary-word-practice-mode',
      'summary-word-practice-state',
      'summary-outcome',
      'summary-theme',
      'summary-unit',
    ].includes(event.target.id)
  ) {
    if (!refreshLearners()) renderPage();
    else if (summaryControlCurrent(event.target) && $(event.target.id) === event.target) {
      if (event.target.id === 'summary-kind') {
        summaryFilters.kind = event.target.value;
        summaryFilters.outcome = 'all';
      } else if (event.target.id === 'summary-record-state') summaryFilters.recordState = event.target.value;
      else if (event.target.id === 'summary-sort') summaryFilters.sort = event.target.value;
      else if (event.target.id === 'summary-word-practice-mode')
        summaryFilters.wordPracticeMode = event.target.value;
      else if (event.target.id === 'summary-word-practice-state')
        summaryFilters.wordPracticeState = event.target.value;
      else if (event.target.id === 'summary-outcome') summaryFilters.outcome = event.target.value;
      else if (event.target.id === 'summary-theme') {
        summaryFilters.scope.theme = event.target.value;
        summaryFilters.scope.unitId = 'all';
      } else summaryFilters.scope.unitId = event.target.value;
      summaryPageIndex = 1;
      updateSummaryView();
    }
    return;
  }
  if (
    event.target.id === 'unit-preview-query-mode' ||
    event.target.id === 'unit-preview-marked-group' ||
    event.target.id === 'unit-preview-unrecorded-group' ||
    event.target.id === 'unit-preview-checked-group' ||
    event.target.id === 'unit-preview-hidden-group' ||
    event.target.id === 'unit-preview-page-choice' ||
    event.target.id === 'unit-preview-practice-group' ||
    event.target.id === 'unit-preview-practice-mode' ||
    event.target.id === 'unit-preview-selected-practice-mode' ||
    event.target.id?.startsWith('unit-preview-sentence-part-')
  ) {
    if (!refreshLearners()) renderPage();
    else unitPreviewController.handleInput(event);
    return;
  }
  if (
    [
      'calendar-horizon',
      'calendar-kind',
      'calendar-record-state',
      'calendar-sort',
      'calendar-word-practice-mode',
      'calendar-word-practice-state',
      'calendar-outcome',
      'calendar-theme',
      'calendar-unit',
    ].includes(event.target.id)
  ) {
    if (
      !refreshLearners() ||
      page !== 'calendar' ||
      calendarProfileId !== learners.activeId ||
      event.target.dataset.calendarProfile !== learners.activeId ||
      $(event.target.id) !== event.target
    ) {
      renderPage();
      return;
    }
    if (event.target.id === 'calendar-horizon') calendarHorizon = Number(event.target.value);
    else if (event.target.id === 'calendar-kind') {
      calendarFilters.kind = event.target.value;
      calendarFilters.outcome = 'all';
    } else if (event.target.id === 'calendar-record-state') calendarFilters.recordState = event.target.value;
    else if (event.target.id === 'calendar-sort') calendarFilters.sort = event.target.value;
    else if (event.target.id === 'calendar-word-practice-mode')
      calendarFilters.wordPracticeMode = event.target.value;
    else if (event.target.id === 'calendar-word-practice-state')
      calendarFilters.wordPracticeState = event.target.value;
    else if (event.target.id === 'calendar-outcome') calendarFilters.outcome = event.target.value;
    else if (event.target.id === 'calendar-theme') {
      calendarFilters.scope.theme = event.target.value;
      calendarFilters.scope.unitId = 'all';
    } else calendarFilters.scope.unitId = event.target.value;
    calendarPageIndex = 1;
    updateCalendarView();
    return;
  }
  if (
    [
      'journal-days',
      'journal-kind',
      'journal-record-state',
      'journal-sort',
      'journal-word-practice-mode',
      'journal-word-practice-state',
      'journal-outcome',
      'journal-theme',
      'journal-unit',
    ].includes(event.target.id)
  ) {
    if (
      !refreshLearners() ||
      page !== 'review' ||
      journalProfileId !== learners.activeId ||
      event.target.dataset.journalProfile !== learners.activeId ||
      $(event.target.id) !== event.target
    ) {
      renderPage();
      return;
    }
    if (event.target.id === 'journal-days')
      journalDays = [7, 14, 30].includes(Number(event.target.value)) ? Number(event.target.value) : 7;
    else if (event.target.id === 'journal-kind') {
      journalFilters.kind = event.target.value;
      journalFilters.outcome = 'all';
    } else if (event.target.id === 'journal-record-state') journalFilters.recordState = event.target.value;
    else if (event.target.id === 'journal-sort') journalFilters.sort = event.target.value;
    else if (event.target.id === 'journal-word-practice-mode')
      journalFilters.wordPracticeMode = event.target.value;
    else if (event.target.id === 'journal-word-practice-state')
      journalFilters.wordPracticeState = event.target.value;
    else if (event.target.id === 'journal-outcome') journalFilters.outcome = event.target.value;
    else if (event.target.id === 'journal-theme') {
      journalFilters.scope.theme = event.target.value;
      journalFilters.scope.unitId = 'all';
    } else journalFilters.scope.unitId = event.target.value;
    journalPageIndex = 1;
    refreshSavedLearningFacts();
    return;
  }
  if (
    [
      'word-scope-theme',
      'word-scope-unit',
      'word-sort',
      'word-query-mode',
      'word-review-state',
      'word-practice-state',
    ].includes(event.target.id)
  ) {
    if (
      !refreshLearners() ||
      wordLibraryProfileId !== learners.activeId ||
      event.target.dataset.wordProfile !== learners.activeId
    ) {
      renderPage();
      return;
    }
    if (page !== 'words' || event.target !== $(event.target.id)) return;
    if (event.target.id === 'word-scope-theme') {
      wordScope.theme = event.target.value;
      wordScope.unitId = 'all';
    } else if (event.target.id === 'word-scope-unit') wordScope.unitId = event.target.value;
    else if (event.target.id === 'word-query-mode') wordQueryMode = event.target.value;
    else if (event.target.id === 'word-review-state') wordReviewState = event.target.value;
    else if (event.target.id === 'word-practice-state') wordPracticeState = event.target.value;
    else wordSort = event.target.value;
    wordPageIndex = 1;
    ensureWordIndex();
    updateWordLibraryResults();
    return;
  }
  if (
    ['review-schedule-theme', 'review-schedule-unit', 'review-schedule-horizon'].includes(event.target.id)
  ) {
    if (!refreshLearners() || scheduleProfileId !== learners.activeId) {
      renderPage();
      return;
    }
    if (event.target.id === 'review-schedule-theme') {
      scheduleFilters.scope.theme = event.target.value;
      scheduleFilters.scope.unitId = 'all';
    } else if (event.target.id === 'review-schedule-unit') scheduleFilters.scope.unitId = event.target.value;
    else scheduleFilters.horizon = Number(event.target.value);
    scheduleFilters.day = 'due';
    updateScheduleResults();
    return;
  }
  if (
    ['study-list-theme', 'study-list-status', 'study-list-sort', 'study-list-priority-only'].includes(
      event.target.id,
    )
  ) {
    if (!refreshLearners() || studyListProfileId !== learners.activeId) {
      renderPage();
      return;
    }
    if (event.target.id === 'study-list-priority-only') studyListFilters.priorityOnly = event.target.checked;
    else studyListFilters[event.target.id.slice('study-list-'.length)] = event.target.value;
    studyListFilters.page = 1;
    updateStudyListResults();
    return;
  }
  if (event.target.id === 'course-review-attempt') {
    if (!refreshLearners()) {
      renderPage();
      return;
    }
    courseReviewController.handleChange(event);
    return;
  }
  if (event.target.id === 'backup-file') profilesController.handleFile(event.target);
  if (['unit-review-scope-theme', 'unit-review-scope-unit'].includes(event.target.id)) {
    if (!refreshLearners()) {
      renderPage();
      return;
    }
    unitReviewController.handleChange(event);
  }
  if (event.target.id === 'course-theme' || event.target.id === 'course-status') {
    if (event.target.id === 'course-theme') courseTheme = event.target.value;
    else courseStatus = event.target.value;
    coursePageIndex = 1;
    updateCourseResults();
  }
  if (
    ['course-footprints-theme', 'course-footprints-filter', 'course-footprints-sort'].includes(
      event.target.id,
    )
  ) {
    if (!refreshLearners() || footprintsProfileId !== learners.activeId) {
      renderPage();
      return;
    }
    footprintsFilters[event.target.id.slice('course-footprints-'.length)] = event.target.value;
    footprintsFilters.page = 1;
    updateFootprintsResults();
  }
});
document.addEventListener(
  'toggle',
  (event) => {
    const element = event.target;
    if (
      Object.hasOwn(element?.dataset ?? {}, 'readingOptions') &&
      $('word-library-dialog')?.contains(element)
    ) {
      if (!refreshLearners()) renderPage();
      else wordCardController.handleToggle(event);
      return;
    }
    if (
      [
        'word-practice-sentence-options',
        'word-practice-sentence-edit-options',
        'word-practice-compare-sentence-options',
        'word-practice-own-sentence-options',
        'word-practice-retained-sentence-options',
        'word-practice-own-difference',
        'word-practice-course-reference-options',
        'word-practice-reference-sentence-options',
      ].includes(element?.id)
    ) {
      if (!refreshLearners()) renderPage();
      else wordPracticeController.handleToggle(event);
      return;
    }
    const id = element?.dataset?.footprintDetails;
    if (page !== 'footprints' || !id || element.dataset.footprintsProfile !== learners.activeId) return;
    if (element.open) footprintsExpanded.add(id);
    else footprintsExpanded.delete(id);
  },
  true,
);
$('unit-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  unitController.cancel();
});
$('unit-preview-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  unitPreviewController.cancel();
});
$('unit-preview-dialog').addEventListener('close', () => unitPreviewController.onClosed());
$('word-practice-dialog').addEventListener('cancel', (event) => wordPracticeController.cancel(event));
$('word-practice-dialog').addEventListener('close', () => wordPracticeController.onClosed());
$('assessment-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  assessmentController.cancel();
});
$('assessment-dialog').addEventListener('close', () => assessmentController.onClosed());
$('writing-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  writingController.cancel();
});
$('writing-dialog').addEventListener('close', () => writingController.onClosed());
$('writing-dialog').addEventListener('scroll', () => writingController.observe());
$('listening-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  listeningController.cancel();
});
$('listening-dialog').addEventListener('close', () => listeningController.onClosed());
$('communication-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  communicationController.cancel();
});
$('communication-dialog').addEventListener('close', () => communicationController.onClosed());
$('course-review-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  courseReviewController.cancel();
});
$('course-review-dialog').addEventListener('close', () => courseReviewController.onClosed());
$('unit-review-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  unitReviewController.cancel();
});
$('unit-review-dialog').addEventListener('close', () => unitReviewController.onClosed?.());
$('word-library-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  wordCardController.cancel();
});
$('word-library-dialog').addEventListener('close', (event) => wordCardController.onClosed(event));
$('lesson-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  actions['close-lesson']();
});
$('reward-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  actions['close-reward']();
});
$('settings-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  actions['close-settings']();
});
$('path-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  actions['close-paths']();
});
for (const id of ['warmup-dialog', 'warmup-picker-dialog']) {
  $(id).addEventListener('cancel', (event) => {
    event.preventDefault();
    warmupController.cancel();
  });
}
for (const id of ['conversation-dialog', 'conversation-picker-dialog']) {
  $(id).addEventListener('cancel', (event) => {
    event.preventDefault();
    conversationController.cancel();
  });
}
for (const id of ['foundation-dialog', 'foundation-picker-dialog']) {
  $(id).addEventListener('cancel', (event) => {
    event.preventDefault();
    foundationController.cancel();
  });
}
for (const id of ['profiles-dialog', 'backup-dialog', 'profile-delete-dialog']) {
  $(id).addEventListener('cancel', (event) => profilesController.cancel(event));
}
window.addEventListener('pagehide', stopSpeaking);
window.addEventListener('storage', (event) => {
  if (event.key !== PROFILES_STORAGE_KEY) return;
  const previous = JSON.stringify(learners);
  const retained = refreshLearners();
  if (retained) unitReviewController.refreshScope();
  if (!retained) renderPage();
  else if (JSON.stringify(learners) !== previous && !document.querySelector('dialog[open]')) {
    if (page === 'units') {
      renderHeader();
      updateCourseResults();
    } else if (page === 'words') {
      renderHeader();
      ensureWordIndex();
      updateWordLibraryResults();
    } else if (page === 'footprints') {
      renderHeader();
      updateFootprintsResults();
    } else if (page === 'study-list') {
      renderHeader();
      updateStudyListResults();
    } else if (page === 'schedule') {
      renderHeader();
      updateScheduleResults();
    } else if (page === 'summary') {
      renderHeader();
      updateSummaryView();
    } else if (page !== 'notebook') renderPage();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (!refreshLearners()) {
    renderPage();
    return;
  }
  unitReviewController.refreshScope();
  courseReviewController.refresh();
  if (session || document.querySelector('dialog[open]') || page === 'notebook') return;
  if (page === 'units') {
    renderHeader();
    updateCourseResults();
    return;
  }
  if (page === 'words') {
    renderHeader();
    ensureWordIndex();
    updateWordLibraryResults();
    return;
  }
  if (page === 'footprints') {
    renderHeader();
    updateFootprintsResults();
    return;
  }
  if (page === 'study-list') {
    renderHeader();
    updateStudyListResults();
    return;
  }
  if (page === 'schedule') {
    renderHeader();
    updateScheduleResults();
    return;
  }
  if (page === 'summary') {
    renderHeader();
    updateSummaryView();
    return;
  }
  renderPage();
});

document.addEventListener(
  'toggle',
  (event) => {
    const node = event.target;
    if (node?.dataset?.routeScene && currentScenarioRouteControl(node)) {
      if (node.open) scenarioRouteExpanded.add(node.dataset.routeScene);
      else scenarioRouteExpanded.delete(node.dataset.routeScene);
    }
  },
  true,
);
