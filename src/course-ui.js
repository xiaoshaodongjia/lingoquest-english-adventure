import { UNIT_CATALOGUE, COURSE_GROUPS } from './unit-content.js';
import {
  sanitizeUnitProgress,
  getUnitDifficulties,
  getResumableUnitAttempts,
  getUnitAttemptResumePosition,
} from './unit-state.js';
import { escapeHtml as h } from './html.js';
import { sanitizeCourseList, getListedCourseIds } from './course-list-state.js';
import { renderCourseListControl } from './course-list-ui.js';
import { normalizeCourseSearch as searchKey } from './course-search.js';

const TYPES = new Set(['all', 'teaching', 'application']);
const STATUSES = new Set(['all', 'unstarted', 'resumable', 'completed']);
const QUERY_LIMIT = 100;
export const COURSE_THEME_LABELS = Object.freeze({
  greetings: '问候与介绍',
  food: '饮食',
  hotel: '酒店住宿',
  travel: '出行',
  shopping: '购物',
  time: '时间与安排',
  home: '家庭与居家',
  communication: '基础沟通',
  description: '描述物品',
  feelings: '感受与想法',
  leisure: '兴趣与活动',
  health: '健康沟通',
  social: '社区与社交',
  nature: '自然与天气',
  technology: '设备与科技',
  money: '数量与金额',
  work: '工作与协作',
});
const THEME_LABELS = COURSE_THEME_LABELS;
const text = (value) => (typeof value === 'string' ? value : '');
const wordIds = (unit) => [
  ...new Set((Array.isArray(unit.wordIds) ? unit.wordIds : []).filter((id) => typeof id === 'string' && id)),
];
const normalizeQuery = (value) => text(value).slice(0, QUERY_LIMIT);
const normalizeType = (value) => (TYPES.has(value) ? value : 'all');
const completed = (progress, id) => Object.hasOwn(progress.completed, id);

function hasClippedLastWord(query) {
  const normalized = query.normalize('NFKC');
  if (query.length !== QUERY_LIMIT || !/[a-z0-9](?:['’‘ʼ＇`´-])?$/iu.test(normalized)) return false;
  // Redundant spaces or punctuation must not make a short keyword look clipped.
  const compact = normalized
    .replace(/[^\p{L}\p{N}]+/gu, (gap) => {
      const punctuation = gap.match(/[\p{P}\p{S}]/u)?.[0] ?? '';
      return punctuation + (/\s/u.test(gap) || !punctuation ? ' ' : '');
    })
    .trim();
  return compact.length >= QUERY_LIMIT;
}

function optionsOf(options) {
  return options && typeof options === 'object' && !Array.isArray(options) ? options : {};
}
function viewTime(options) {
  const now = Object.getOwnPropertyDescriptor(options, 'now')?.value;
  return typeof now === 'number' && Number.isFinite(now) && now >= 0 && now <= 8.64e15
    ? Math.floor(now)
    : Date.now();
}

// Sanitize scope conflicts first, then derive the same as-of boundary as the journal.
// The original save keeps future observations so they can become visible later.
function progressAt(progress, now) {
  const clean = sanitizeUnitProgress(progress);
  clean.completed = Object.fromEntries(
    Object.entries(clean.completed)
      .filter(([, summary]) => summary.firstCompletedAt <= now)
      .map(([id, summary]) => [
        id,
        {
          firstCompletedAt: summary.firstCompletedAt,
          lastCompletedAt:
            summary.lastCompletedAt <= now ? summary.lastCompletedAt : summary.firstCompletedAt,
        },
      ]),
  );
  clean.attempts = clean.attempts.filter(
    (attempt) =>
      attempt.startedAt <= now &&
      (attempt.endedAt === null || attempt.endedAt <= now) &&
      attempt.rounds.every((round) => round.lastAt <= now),
  );
  return clean;
}
function symbol(icon, name) {
  if (typeof icon !== 'function' || !/^[a-z][a-z0-9-]*$/u.test(text(name))) return '';
  const value = icon(name);
  return typeof value === 'string' ? value : '';
}

/** Keep authored ordering stable without sorting or changing the source catalogue. */
export function getOrderedUnits(catalogue = UNIT_CATALOGUE) {
  return (Array.isArray(catalogue) ? catalogue : [])
    .filter(
      (unit) =>
        unit &&
        typeof unit === 'object' &&
        text(unit.id) &&
        text(unit.title) &&
        ['teaching', 'application'].includes(unit.type),
    )
    .map((unit, index) => ({
      unit,
      index,
      order: Number.isInteger(unit.order) && unit.order >= 0 ? unit.order : Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) => left.order - right.order || left.index - right.index)
    .map((item) => item.unit);
}

function nextCourse(clean, currentId, units) {
  if (!units.length) return null;
  const current = units.findIndex((unit) => unit.id === currentId);
  const following =
    current >= 0
      ? units.slice(current + 1).find((unit) => unit.id !== currentId && !completed(clean, unit.id))
      : null;
  if (following)
    return { unit: following, replay: false, reason: '按课程顺序，这个后续单元尚无完整完成记录。' };
  const other = units.find((unit) => unit.id !== currentId && !completed(clean, unit.id));
  if (other)
    return { unit: other, replay: false, reason: '这份档案尚无这个单元的完整完成记录，可以从这里继续。' };
  const replay = units[(current + 1) % units.length];
  return {
    unit: replay,
    replay: completed(clean, replay.id),
    reason: completed(clean, replay.id)
      ? '这份档案已有这个单元的完整完成记录，也可以再完整练一次。'
      : '这份档案尚无这个单元的完整完成记录。',
  };
}

/** Completion chooses a real later course, then another unfinished one, then a replay. */
export function getNextCourse(progress, currentId, options = {}) {
  return nextCourse(progressAt(progress, viewTime(optionsOf(options))), currentId, getOrderedUnits());
}

/** Current course totals share the entry, cards and completion-page time boundary. */
export function getCourseProgress(progress, options = {}) {
  const clean = progressAt(progress, viewTime(optionsOf(options)));
  const units = getOrderedUnits();
  return {
    completedCount: units.filter((unit) => completed(clean, unit.id)).length,
    totalCount: units.length,
  };
}

function recommendations(clean, units, resumable, limit = 2) {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const chosen = new Map();
  for (const [unitId, attempt] of resumable) {
    if (!byId.has(unitId)) continue;
    const unit = byId.get(unitId);
    const { page } = getUnitAttemptResumePosition(attempt);
    chosen.set(unitId, {
      unit,
      category: 'resume',
      replay: completed(clean, unitId),
      reason: `上次停在第 ${page} / ${unit.stepIds.length} 页，可以从已保存的进度继续。`,
    });
    if (chosen.size === limit) break;
  }
  if (chosen.size < limit) {
    for (const card of getUnitDifficulties(clean)) {
      if (card.practiceStatus === 'smooth' || !byId.has(card.unitId) || chosen.has(card.unitId)) continue;
      const unit = byId.get(card.unitId);
      chosen.set(unit.id, {
        unit,
        category: 'difficulty',
        replay: completed(clean, unit.id),
        reason: `${card.title}：${card.reason}可以从词卡开始，再完整试一次。`,
      });
      if (chosen.size === limit) break;
    }
  }
  for (const unit of units) {
    if (chosen.size === limit) break;
    if (!chosen.has(unit.id) && !completed(clean, unit.id)) {
      chosen.set(unit.id, {
        unit,
        category: 'new',
        replay: false,
        reason: '这份档案尚无这个单元的完整完成记录，按课程顺序从这里开始。',
      });
    }
  }
  for (const unit of units) {
    if (chosen.size === limit) break;
    if (!chosen.has(unit.id))
      chosen.set(unit.id, {
        unit,
        category: 'replay',
        replay: true,
        reason: '这份档案已有完整完成记录，可以再换一种选择，完整练一次。',
      });
  }
  return [...chosen.values()];
}

/** Share actual course candidates with the home recommendation panel. */
export function getCourseRecommendations(progress, options = {}) {
  const source = optionsOf(options);
  const now = viewTime(source);
  const clean = progressAt(progress, now);
  const units = getOrderedUnits();
  const limit =
    Number.isInteger(source.limit) && source.limit >= 1 && source.limit <= units.length ? source.limit : 2;
  return recommendations(clean, units, getResumableUnitAttempts(clean, now), limit);
}

function counts(clean, units) {
  return {
    total: units.length,
    completed: units.filter((unit) => completed(clean, unit.id)).length,
    teaching: units.filter((unit) => unit.type === 'teaching').length,
    application: units.filter((unit) => unit.type === 'application').length,
    words: new Set(units.flatMap(wordIds)).size,
  };
}
function cardHtml(unit, clean, icon, reason = '', resume = null, listOptions = {}) {
  const done = completed(clean, unit.id);
  const kind = unit.type === 'teaching' ? '教学单元' : '综合应用单元';
  const theme = THEME_LABELS[unit.theme] || '';
  const label = resume ? '继续这个单元' : done ? '再完整练一次' : '开始这个单元';
  const activityCount =
    Number.isInteger(unit.activityCount) && unit.activityCount >= 0 ? unit.activityCount : 0;
  const answered = resume?.rounds.filter((round) => round.kind !== 'teach' && round.answered).length ?? 0;
  const resumeNote = resume
    ? `<span class="unit-entry-meta">已完成 ${answered} / ${activityCount} 项活动 · 可以从上次进度继续</span>`
    : '';
  const restart = resume
    ? `<button type="button" class="ghost-button" data-action="unit-restart" data-unit="${h(unit.id)}" aria-label="${h(`从头开始：${unit.title}`)}">从头开始</button>`
    : '';
  const preview = `<button type="button" id="unit-preview-open-${h(unit.id)}" class="ghost-button" data-action="unit-preview-open" data-unit="${h(unit.id)}" aria-label="${h(`预览词句与活动：${unit.title}`)}">预览内容</button>`;
  const listControl = renderCourseListControl(unit.id, {
    selected: listOptions.courseList?.items[unit.id]?.selected === true,
    state: listOptions.listStates?.[unit.id],
    profileId: listOptions.profileId,
    icon,
  });
  const words =
    done || clean.attempts.some((attempt) => attempt.unitId === unit.id)
      ? `<button type="button" id="course-words-${h(unit.id)}" class="ghost-button" data-action="browse-course-words" data-unit="${h(unit.id)}" data-word-profile="${h(listOptions.profileId ?? '')}">查找这课已教词</button>`
      : '';
  return `<article class="unit-entry-card" data-course-id="${h(unit.id)}" data-completed="${done}" data-resumable="${Boolean(resume)}"><span class="story-kicker">${symbol(icon, unit.icon)} ${h(kind)}${theme ? ` · ${h(theme)}` : ''}</span><h3>${h(unit.title)}</h3><p>${h(unit.description)}</p><span class="unit-entry-meta">${wordIds(unit).length} 个登记词 · ${activityCount} 项活动 · ${done ? '已有完整完成记录' : '尚无完整完成记录'}</span>${resumeNote}${reason ? `<p class="course-reason">${h(reason)}</p>` : ''}<div class="unit-entry-actions"><button type="button" class="secondary-button" data-action="unit-open" data-unit="${h(unit.id)}" aria-label="${h(`${label}：${unit.title}`)}">${label} ${symbol(icon, 'arrow')}</button>${preview}${words}${listControl}${restart}</div></article>`;
}

/** The map offers at most two choices; the full catalogue has a separate page. */
export function renderCourseEntry(progress, options = {}) {
  const source = optionsOf(options);
  const { icon } = source;
  const units = getOrderedUnits();
  const now = viewTime(source);
  const clean = progressAt(progress, now);
  const stats = counts(clean, units);
  const resumable = getResumableUnitAttempts(clean, now);
  const cards = recommendations(clean, units, resumable);
  const listOptions = { ...source, courseList: sanitizeCourseList(source.courseList) };
  return `<section id="unit-catalogue" class="unit-entry course-entry" aria-labelledby="unit-entry-title"><div class="journey-heading"><div><span class="eyebrow">WORDS INTO REAL LIFE</span><h2 id="unit-entry-title">把词句串成一件小事</h2></div><span class="section-note">已完整完成 ${stats.completed} / ${stats.total} 个单元</span></div><p class="unit-entry-description">从词卡开始，在生活情境里用一次。按这份档案的活动记录选一项，也可以查看全部课程。</p><div class="unit-entry-grid">${cards.map((item) => cardHtml(item.unit, clean, icon, item.reason, resumable.get(item.unit.id), listOptions)).join('')}</div><button type="button" class="ghost-button" data-action="browse-courses" aria-controls="main-view" aria-label="查看全部 ${stats.total} 个完整单元">查看全部课程 ${symbol(icon, 'arrow')}</button><p class="unit-record-note">完整单元的活动与原十八关、星数和今日目标分别记录。声音和文字都可以选，按自己的节奏练。</p></section>`;
}

function matchingUnits(units, query, type) {
  const normalizedQuery = searchKey(query);
  const terms = normalizedQuery.split(/\s+/u).filter(Boolean);
  const matchers = terms.map((term) => {
    if (/^[a-z0-9-]+$/u.test(term)) {
      const pattern = new RegExp(`(?:^|[^a-z0-9])${term}(?=$|[^a-z0-9])`, 'u');
      return (value) => pattern.test(value);
    }
    return (value) => value.includes(term);
  });
  const candidates = units
    .filter((unit) => type === 'all' || unit.type === type)
    .map((unit) => {
      const labels = searchKey(
        [unit.title, unit.description, unit.id, unit.theme, THEME_LABELS[unit.theme], ...wordIds(unit)]
          .filter((value) => typeof value === 'string')
          .join(' '),
      );
      return { unit, searchable: `${labels} ${text(unit.searchText)}` };
    });
  const matches = candidates.filter(({ searchable }) => matchers.every((match) => match(searchable)));
  // Pasted examples can reach the input limit inside a word, including I from
  // I'd. Keep a matching continuous phrase prefix alongside complete results.
  const clippedLastWord = hasClippedLastWord(query);
  if ((matches.length && !clippedLastWord) || !/^[a-z0-9-]+$/u.test(terms.at(-1) ?? ''))
    return matches.map(({ unit }) => unit);
  // A word query should not match letters inside another word. If the complete
  // query has no results, allow the last English word to be unfinished while typing.
  const prefix = new RegExp(`(?:^|[^a-z0-9])${terms.at(-1)}`, 'u');
  const completeMatchers = matchers.slice(0, -1);
  const lastMatcher = matchers.at(-1);
  return candidates
    .filter(
      ({ searchable }) =>
        completeMatchers.every((match) => match(searchable)) &&
        prefix.test(searchable) &&
        (!matches.length ||
          lastMatcher(searchable) ||
          searchable.startsWith(normalizedQuery) ||
          searchable.includes(` ${normalizedQuery}`)),
    )
    .map(({ unit }) => unit);
}

/** Search/filter results remain independent of the displayed page. */
export function getCourseDirectory(progress, options = {}) {
  const source = optionsOf(options);
  const now = viewTime(source);
  const clean = progressAt(progress, now);
  const units = getOrderedUnits();
  const resumable = getResumableUnitAttempts(clean, now);
  const query = normalizeQuery(source.query);
  const type = normalizeType(source.type);
  const theme = Object.hasOwn(THEME_LABELS, source.theme) ? source.theme : 'all';
  const status = STATUSES.has(source.status) ? source.status : 'all';
  const view = ['groups', 'list'].includes(source.view) ? source.view : 'courses';
  const courseList = sanitizeCourseList(source.courseList);
  const listedIds = getListedCourseIds(courseList);
  const listed = new Set(listedIds);
  const group = COURSE_GROUPS.find((item) => item.id === source.groupId) ?? null;
  const candidates = units.filter(
    (unit) =>
      (view !== 'list' || listed.has(unit.id)) &&
      (theme === 'all' || unit.theme === theme) &&
      (!group || group.unitIds.includes(unit.id)) &&
      (status === 'all' ||
        (status === 'unstarted' && !completed(clean, unit.id) && !resumable.has(unit.id)) ||
        (status === 'resumable' && resumable.has(unit.id)) ||
        (status === 'completed' && completed(clean, unit.id))),
  );
  const matches = matchingUnits(candidates, query, type);
  const matchedIds = new Set(matches.map((unit) => unit.id));
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const groups = COURSE_GROUPS.map((item) => ({
    ...item,
    units: item.unitIds.filter((id) => matchedIds.has(id)).map((id) => byId.get(id)),
  })).filter((item) => item.units.length);
  const paginated = source.paginated === true || Number.isInteger(source.page);
  const totalItems = view === 'groups' ? groups.length : matches.length;
  const perPage = paginated ? (view === 'groups' ? 5 : 20) : Math.max(1, totalItems);
  const pageCount = Math.max(1, Math.ceil(totalItems / perPage));
  const page = Number.isInteger(source.page) && source.page >= 1 ? Math.min(source.page, pageCount) : 1;
  return {
    clean,
    courseList,
    listedCount: listedIds.length,
    listStates: source.listStates,
    profileId: source.profileId,
    now,
    query,
    type,
    theme,
    status,
    view,
    group,
    resumable,
    matches,
    groups,
    totalCount: units.length,
    page,
    pageCount,
    perPage,
    paginated,
    visibleUnits:
      view === 'groups'
        ? groups.slice((page - 1) * perPage, page * perPage).flatMap((item) => item.units)
        : matches.slice((page - 1) * perPage, page * perPage),
    visibleGroups: groups.slice((page - 1) * perPage, page * perPage),
  };
}

function groupHtml(group, model, icon) {
  const full = group.unitIds.map((id) => UNIT_CATALOGUE.find((unit) => unit.id === id));
  const finished = full.filter((unit) => completed(model.clean, unit.id)).length;
  return `<article class="course-group-card" data-course-group="${h(group.id)}"><div class="course-group-heading"><div><span class="story-kicker">3个教学 · 1个综合应用</span><h2>${h(group.title)}</h2><p>本组已有完整记录 ${finished} / 4 单元 · 当前筛选显示 ${group.units.length} / 4 单元</p></div><button type="button" class="ghost-button" data-action="course-show-group" data-group="${h(group.id)}">查看整组4个单元</button></div><div class="unit-entry-grid">${group.units.map((unit) => cardHtml(unit, model.clean, icon, '', model.resumable.get(unit.id), model)).join('')}</div></article>`;
}
function pagination(model) {
  if (!model.paginated || model.pageCount < 2) return '';
  return `<nav class="course-pagination" aria-label="课程目录翻页"><button type="button" class="secondary-button" data-action="course-page" data-page="${model.page - 1}" ${model.page === 1 ? 'disabled' : ''}>上一页</button><span>第 ${model.page} / ${model.pageCount} 页</span><button type="button" class="secondary-button" data-action="course-page" data-page="${model.page + 1}" ${model.page === model.pageCount ? 'disabled' : ''}>下一页</button></nav>`;
}
/** Updating this fragment leaves the search and filter controls untouched. */
function cardsHtml(model, icon) {
  const empty =
    model.view === 'list'
      ? `<div class="empty-state">${symbol(icon, 'book')}<h2>${model.listedCount ? '清单里暂时没有符合条件的课程' : '清单还没有课程'}</h2><p>${model.listedCount ? '可以清除筛选，看看自己留下的课程。' : '从全部课程或课程预览，把感兴趣的课加入学习清单。'}</p><button type="button" class="secondary-button" data-action="${model.listedCount ? 'course-list-clear-filters' : 'clear-courses'}">${model.listedCount ? '查看清单全部课程' : '看看全部课程'}</button></div>`
      : `<div class="empty-state">${symbol(icon, 'search')}<h2>暂时没有找到这个课程</h2><p>${model.query.trim() ? `可以换一个关键词，或清除“${h(model.query.trim())}”后查看全部课程。` : '可以换一种主题、进度或课程类型。'}</p><button type="button" class="secondary-button" data-action="clear-courses" aria-controls="unit-catalogue">查看全部课程</button></div>`;
  const body =
    model.view === 'groups'
      ? model.visibleGroups.map((group) => groupHtml(group, model, icon)).join('')
      : model.visibleUnits
          .map((unit) => cardHtml(unit, model.clean, icon, '', model.resumable.get(unit.id), model))
          .join('');
  return `<p id="course-result-count" class="notebook-result-count" tabindex="-1" role="status" aria-live="polite">找到 ${model.matches.length} / ${model.totalCount} 个完整单元${model.view === 'groups' ? ` · ${model.groups.length} 个相关学习组` : model.view === 'list' ? ` · 学习清单 ${model.listedCount} 课` : ''}${model.paginated ? ` · 第 ${model.page} / ${model.pageCount} 页` : ''}</p><div id="unit-catalogue" class="${model.matches.length ? (model.view === 'groups' ? 'course-group-list' : 'unit-entry-grid') : ''}" aria-labelledby="course-result-count">${model.matches.length ? body : empty}</div>${pagination(model)}`;
}

export function renderCourseCards(progress, options = {}) {
  const source = optionsOf(options);
  return cardsHtml(getCourseDirectory(progress, source), source.icon);
}

export function renderCoursePage(progress, options = {}) {
  const source = optionsOf(options);
  const model = getCourseDirectory(progress, { ...source, paginated: true });
  const stats = counts(model.clean, getOrderedUnits());
  const filters = [
    ['all', '全部课程', stats.total],
    ['teaching', '教学单元', stats.teaching],
    ['application', '综合应用', stats.application],
  ];
  const themes = [['all', '全部主题'], ...Object.entries(THEME_LABELS)];
  const statuses = [
    ['all', '全部进度'],
    ['unstarted', '未开始'],
    ['resumable', '可继续'],
    ['completed', '已完成'],
  ];
  const select = (id, label, items, value) =>
    `<label class="course-select-label" for="${id}">${label}<select id="${id}" class="text-input" aria-controls="unit-catalogue">${items.map(([key, title]) => `<option value="${h(key)}"${key === value ? ' selected' : ''}>${h(title)}</option>`).join('')}</select></label>`;
  return `<section class="page-intro course-intro"><button type="button" class="ghost-button" data-action="navigate" data-page="map" aria-controls="main-view">返回地图 ${symbol(source.icon, 'compass')}</button><span class="eyebrow">WORDS FOR YOUR NEXT LITTLE TASK</span><h1 id="course-title" tabindex="-1">选择想用的词句和情境</h1><p class="intro-copy">${stats.total} 个完整单元 · ${stats.teaching} 个教学单元 · ${stats.application} 个综合应用单元</p><p class="course-coverage">${stats.words} 个去重登记词提供词卡，用来描述这些课程的内容覆盖。按 ${COURSE_GROUPS.length} 个学习组串起教学与综合应用。</p><p class="unit-record-note">这份档案已完整完成 ${stats.completed} / ${stats.total} 个单元。完整单元与原十八关、星数和今日目标分别记录。</p><button type="button" class="ghost-button" data-action="browse-footprints">查看课程足迹 ${symbol(source.icon, 'book')}</button><button type="button" class="ghost-button" data-action="browse-study-list">整理学习清单 ${symbol(source.icon, 'book')}</button></section><section class="unit-entry course-page" aria-label="完整课程目录"><div class="notebook-tools"><div class="notebook-search"><label for="course-search">按词句或生活情境找课程</label><div>${symbol(source.icon, 'search')}<input id="course-search" class="text-input" type="search" maxlength="100" placeholder="搜索课程、情境、中英文词或例句…" value="${h(model.query)}" autocomplete="off" aria-controls="unit-catalogue" aria-describedby="course-result-count" /></div></div><div class="notebook-filters" role="group" aria-label="按课程类型筛选">${filters.map(([value, label, amount]) => `<button type="button" class="filter-chip" data-action="filter-courses" data-type="${value}" aria-pressed="${model.type === value}" aria-controls="unit-catalogue">${label} <span>${amount}</span></button>`).join('')}</div></div><div class="course-refine-tools">${select('course-theme', '按生活主题', themes, model.theme)}${select('course-status', '按学习进度', statuses, model.status)}<div class="course-view-switch" role="group" aria-label="课程目录显示方式">${[
    ['courses', '单元列表'],
    ['groups', '学习组'],
    ['list', '学习清单'],
  ]
    .map(
      ([value, title]) =>
        `<button type="button" class="filter-chip" data-action="course-view" data-view="${value}" aria-pressed="${model.view === value}" aria-controls="unit-catalogue">${title}${value === 'list' ? ` <span id="course-list-count">${model.listedCount}</span>` : ''}</button>`,
    )
    .join(
      '',
    )}</div></div>${model.group ? `<div class="course-selected-group"><span>当前学习组：${h(model.group.title)}</span><button type="button" class="ghost-button" data-action="course-clear-group">查看全部学习组</button></div>` : ''}<p class="course-navigation-note">按自己的节奏选课。学习组每组3教学＋1综合；“可继续”也包含已经完成后再次学习的单元。</p><div id="course-results">${cardsHtml(model, source.icon)}</div></section>`;
}
