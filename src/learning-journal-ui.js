import { escapeHtml as h } from './html.js';
import {
  LEARNING_JOURNAL_KINDS,
  LEARNING_WORD_PRACTICE_MODES,
  LEARNING_WORD_PRACTICE_STATES,
  LEARNING_RECORD_SORTS,
  LEARNING_RECORD_STATES,
  LEARNING_FILTER_CONDITION_LABELS,
  getLearningFilterConditions,
} from './learning-journal-state.js';
import { unitReviewScopeLabel } from './unit-review-scope-ui.js';
import { normalizeCourseSearch } from './course-search.js';

export function renderLearningFilterActions(model, { prefix, attributes = '' } = {}) {
  const conditions = getLearningFilterConditions(model.filters);
  if (!conditions.length) return '';
  return `<div class="learning-filter-actions" role="group" aria-label="单独调整筛选">${conditions.map((condition) => `<button type="button" id="${h(prefix)}-clear-condition-${condition}" class="secondary-button" data-action="learning-clear-condition" data-filter-route="${h(prefix)}" data-condition="${condition}" ${attributes}>${h(LEARNING_FILTER_CONDITION_LABELS[condition])}</button>`).join('')}</div>`;
}

export function renderLearningRecordFilterSummary(model) {
  const filters = model.filters || {};
  const days = [7, 14, 30].includes(model.horizon)
    ? model.horizon
    : [7, 14, 30].includes(model.days)
      ? model.days
      : 7;
  const range = [
    model.window?.label || `近${days}天`,
    LEARNING_JOURNAL_KINDS[filters.kind] || LEARNING_JOURNAL_KINDS.all,
  ];
  if (filters.recordState === 'unfinished') range.push(LEARNING_RECORD_STATES.unfinished);
  const detail = [LEARNING_RECORD_SORTS[filters.sort] || LEARNING_RECORD_SORTS['recent-first']];
  if (filters.kind === 'word-practice') {
    if (filters.wordPracticeMode !== 'all' && LEARNING_WORD_PRACTICE_MODES[filters.wordPracticeMode])
      detail.push(LEARNING_WORD_PRACTICE_MODES[filters.wordPracticeMode]);
    if (filters.wordPracticeState !== 'all' && LEARNING_WORD_PRACTICE_STATES[filters.wordPracticeState])
      detail.push(LEARNING_WORD_PRACTICE_STATES[filters.wordPracticeState]);
  }
  const extra = [];
  if (normalizeCourseSearch(filters.query)) extra.push(`查找：“${filters.query.trim()}”`);
  if (model.scoped)
    extra.push(
      `${filters.scope?.unitId !== 'all' ? '课程' : '主题'}：${unitReviewScopeLabel(model.scopeLabel)}`,
    );
  if (filters.outcome === 'recalled') extra.push('自查：先尝试后独立自查');
  if (filters.outcome === 'supported') extra.push('自查：借助词卡后自查');
  return `<span class="learning-filter-summary-range">查看：${range.map(h).join(' · ')}</span><span class="learning-filter-summary-detail">${detail.map(h).join(' · ')}</span>${extra.length ? `<span class="learning-filter-summary-extra">${extra.map(h).join(' · ')}</span>` : ''}`;
}

export function renderLearningRecordStateControl(model, { prefix, attributes = '', resultsId } = {}) {
  const id = prefix + '-record-state';
  return `<div class="course-select"><label for="${h(id)}">记录完成状态</label><select id="${h(id)}" class="text-input" ${attributes} aria-controls="${h(resultsId)}">${Object.entries(
    LEARNING_RECORD_STATES,
  )
    .map(
      ([value, title]) =>
        `<option value="${h(value)}"${value === (model.filters?.recordState || 'all') ? ' selected' : ''}>${h(title)}</option>`,
    )
    .join('')}</select></div>`;
}

export function renderLearningRecordSortControl(model, { prefix, attributes = '', resultsId } = {}) {
  const id = prefix + '-sort';
  return `<div class="course-select"><label for="${h(id)}">记录顺序</label><select id="${h(id)}" class="text-input" ${attributes} aria-controls="${h(resultsId)}">${Object.entries(
    LEARNING_RECORD_SORTS,
  )
    .map(
      ([value, title]) =>
        `<option value="${h(value)}"${value === (model.filters?.sort || 'recent-first') ? ' selected' : ''}>${h(title)}</option>`,
    )
    .join('')}</select></div>`;
}

export function renderLearningWordPracticeModeControl(model, { prefix, attributes = '', resultsId } = {}) {
  const filters = model.filters || {};
  const active = filters.kind === 'word-practice';
  const id = prefix + '-word-practice-mode';
  const entries =
    model.wordPracticeModeOptions ||
    Object.entries(LEARNING_WORD_PRACTICE_MODES).map(([id, title]) => ({ id, title }));
  return `<div class="course-select" data-word-practice-mode-filter${active ? '' : ' hidden'}><label for="${h(id)}">原词卡当前保留方式</label><select id="${h(id)}" class="text-input" ${attributes} aria-controls="${h(resultsId)}"${active ? '' : ' disabled'}>${entries.map((item) => `<option value="${h(item.id)}"${item.id === (filters.wordPracticeMode || 'all') ? ' selected' : ''}>${h(item.title)}${Number.isSafeInteger(item.count) && item.count >= 0 ? ' · ' + item.count + ' 条' : ''}</option>`).join('')}</select></div>`;
}
export function renderLearningWordPracticeStateControl(model, { prefix, attributes = '', resultsId } = {}) {
  const filters = model.filters || {};
  const active = filters.kind === 'word-practice';
  const id = prefix + '-word-practice-state';
  const entries = (
    model.wordPracticeStateOptions ||
    Object.entries(LEARNING_WORD_PRACTICE_STATES).map(([id, title]) => ({ id, title }))
  ).filter((item) => filters.recordState !== 'unfinished' || !['unfinished', 'completed'].includes(item.id));
  return `<div class="course-select" data-word-practice-state-filter${active ? '' : ' hidden'}><label for="${h(id)}">小练习完成与标记</label><select id="${h(id)}" class="text-input" ${attributes} aria-controls="${h(resultsId)}"${active ? '' : ' disabled'}>${entries
    .map(
      (item) =>
        `<option value="${h(item.id)}"${item.id === (filters.wordPracticeState || 'all') ? ' selected' : ''}>${h(item.title)}${Number.isSafeInteger(item.count) && item.count >= 0 ? ' · ' + item.count + ' 条' : ''}</option>`,
    )
    .join('')}</select></div>`;
}
export function renderLearningWordPracticeModeNotice(model, prefix) {
  return `<p id="${h(prefix)}-word-practice-mode-note" class="learning-journal-filter-note"${model.filters?.kind === 'word-practice' ? '' : ' hidden'}>数量按当前日期、课程、查询和另一项筛选计算。标记记录也可能已经完成或尚未完成，数量不相加。方式只按原词卡当前保留的数据查看，混合记录可出现在多个方式中；无保留方式数据不表示从未练过，也不补造更早的切换过程。</p>`;
}

export function renderLearningJournalControls(model, options = {}) {
  const filters = model.filters;
  if (!filters) return '';
  const owner = `data-journal-profile="${h(options.profileId ?? '')}"`;
  const select = (id, title, entries, chosen) =>
    `<div class="course-select"><label for="${id}">${title}</label><select id="${id}" class="text-input" ${owner} aria-controls="learning-journal-entries">${entries.map(([value, label]) => `<option value="${h(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${h(label)}</option>`).join('')}</select></div>`;
  return `<details id="learning-journal-controls" class="learning-journal-tools"${options.controlsExpanded ? ' open' : ''}><summary id="learning-journal-controls-toggle">${renderLearningRecordFilterSummary(model)}</summary><div class="learning-journal-filters"><div class="notebook-search"><label for="journal-search">查找手帐里显示的词句或记录</label><div>${typeof options.icon === 'function' ? options.icon('search') : ''}<input id="journal-search" class="text-input" type="search" maxlength="100" value="${h(filters.query)}" ${owner} autocomplete="off" placeholder="查找词句、课程或来源…" aria-controls="learning-journal-entries" /></div></div>${select(
    'journal-days',
    '查看日期',
    [
      [7, '近7天'],
      [14, '近14天'],
      [30, '近30天'],
    ],
    model.days || 7,
  )}${select('journal-kind', '练习类型', Object.entries(LEARNING_JOURNAL_KINDS), filters.kind)}${renderLearningRecordStateControl(model, { prefix: 'journal', attributes: owner, resultsId: 'learning-journal-entries' })}${renderLearningRecordSortControl(model, { prefix: 'journal', attributes: owner, resultsId: 'learning-journal-entries' })}${renderLearningWordPracticeModeControl(model, { prefix: 'journal', attributes: owner, resultsId: 'learning-journal-entries' })}${renderLearningWordPracticeStateControl(model, { prefix: 'journal', attributes: owner, resultsId: 'learning-journal-entries' })}${select(
    'journal-outcome',
    '词卡自查结果',
    [
      ['all', '全部自查结果'],
      ['recalled', '先尝试后独立自查'],
      ['supported', '借助词卡后自查'],
    ],
    filters.outcome,
  )}${select('journal-theme', '课程生活主题', [['all', '全部主题'], ...(model.themeOptions || []).map((item) => [item.id, unitReviewScopeLabel(item.title)])], filters.scope.theme)}${select('journal-unit', '课程范围', [['all', '当前主题全部课程'], ...(model.courseOptions || []).map((item) => [item.id, unitReviewScopeLabel(item.title)])], filters.scope.unitId)}</div>${renderLearningWordPracticeModeNotice(model, 'journal')}<p class="learning-journal-filter-note">课程范围用于完整课程、原词卡小练习和词卡回想。共同词仍保留当时记录的实际来源；自查结果筛选只显示到期词卡回想记录。</p><button type="button" class="learning-text-action" data-action="journal-clear" ${owner}>清除筛选并查看近7天</button></details>`;
}
