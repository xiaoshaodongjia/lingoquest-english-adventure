import { escapeHtml as h } from './html.js';
import { WORD_PRACTICE_GROUP_MODES } from './word-practice-page-group-entry.js';
import { getUnitMetadata, loadUnit } from './unit-content.js';
import {
  getUnitPreviewModel,
  getUnitPreviewPage,
  getUnitPreviewPageChoices,
  getUnitPreviewPagePracticeGroups,
  getUnitPreviewHiddenWords,
  getUnitPreviewPracticeTargets,
  getUnitPreviewStatus,
  getUnitPreviewMarkedWords,
  getUnitPreviewWordChecks,
  getUnitPreviewUnrecordedWords,
  getUnitPreviewSelfCheckedWords,
  UNIT_PREVIEW_QUERY_MODES,
} from './unit-preview-state.js';
import { renderCourseListControl } from './course-list-ui.js';
import { sanitizeCourseList } from './course-list-state.js';
import { getDisplayedEnglishWordIds } from './word-reference-state.js';
import { getWordPracticeContinuation, getWordPracticeResumeDescription } from './word-practice-state.js';
import { createWordCardReading, getWordCardReadingText, renderWordCardReading } from './word-card-reading.js';
import {
  getWordPracticeSentenceParts,
  getWordPracticeSentenceSelection,
  getWordPracticeSentenceEntry,
  resolveWordPracticeSentenceEntry,
} from './word-practice-sentence-parts.js';
import { getWordPracticeWordEntry, resolveWordPracticeWordEntry } from './word-practice-word-entry.js';
import {
  getWordPracticeExampleEntry,
  resolveWordPracticeExampleEntry,
} from './word-practice-example-entry.js';

const symbol = (icon, name) => (typeof icon === 'function' ? icon(name) : '');
const controlsOwner = (options = {}) =>
  `data-preview-profile="${h(options.profileId ?? '')}" data-preview-token="${h(options.token ?? '')}" data-preview-unit="${h(options.unitId ?? '')}"`;
const readingAttributes = (word, options) =>
  `data-word="${h(word.id)}" data-preview-reading-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}`;
const sentenceAttributes = (word, options) =>
  `${readingAttributes(word, options)} data-preview-sentence-view="${h(options.sentenceViews?.[word.id] ?? 0)}"`;

function sentenceStep(word, choice, direction) {
  const parts = getWordPracticeSentenceParts(word.example);
  const selected = getWordPracticeSentenceSelection(word.example, choice);
  if (parts.length < 2 || !selected || !['previous', 'next'].includes(direction)) return null;
  const index =
    selected.choice === 'all'
      ? direction === 'next'
        ? 0
        : -1
      : Number(selected.choice) + (direction === 'next' ? 1 : -1);
  return getWordPracticeSentenceSelection(word.example, String(index));
}

function renderSentenceSelection(word, options) {
  const selected =
    getWordPracticeSentenceSelection(word.example, options.sentenceChoices?.[word.id] ?? 'all') ??
    getWordPracticeSentenceSelection(word.example);
  if (!selected) return '';
  const full = selected.choice === 'all';
  const stepButton = (direction, label) =>
    `<button type="button" class="ghost-button" data-action="unit-preview-sentence-${direction}" data-preview-sentence-step="${direction}" ${sentenceAttributes(word, options)}${sentenceStep(word, selected.choice, direction) ? '' : ' disabled'}>${symbol(options.icon, 'sound')} ${h(label)}</button>`;
  const practice = options.practiceEnabled
    ? `<div class="word-card-reading-actions"><button type="button" class="secondary-button" data-action="unit-preview-sentence-practice" data-preview-sentence-practice ${sentenceAttributes(word, options)} aria-describedby="unit-preview-sentence-current-${h(word.id)} unit-preview-sentence-note-${h(word.id)}"${full ? ' disabled' : ''}>遮住这句，听句试写 ${symbol(options.icon, 'arrow')}</button></div>`
    : '';
  return `<p id="unit-preview-sentence-current-${h(word.id)}" data-preview-sentence-label role="status" aria-live="polite">当前听读：${full ? '完整原例句' : h(selected.label)}</p><p lang="en" data-preview-selected-sentence${full ? ' hidden' : ''}>${full ? '' : h(selected.text)}</p><div class="word-card-reading-actions"><button type="button" class="ghost-button" data-action="unit-preview-listen-sentence" data-reading-part="sentence" aria-pressed="false" ${sentenceAttributes(word, options)}>${symbol(options.icon, 'sound')} ${full ? '听完整原例句' : '听这句原例句'}</button></div><div class="word-card-reading-actions unit-preview-sentence-steps" role="group" aria-label="按原句顺序跟读">${stepButton('previous', '听上一句')}${stepButton('next', full ? '从第 1 句开始听' : '听下一句')}</div>${practice}`;
}
function renderSentenceChoices(parts, choice) {
  return `<option value="all"${choice === 'all' ? ' selected' : ''}>完整原例句（默认）</option>${parts.length > 1 ? parts.map((part) => `<option value="${part.index}"${String(part.index) === choice ? ' selected' : ''}>原例句第 ${part.index + 1} 句</option>`).join('') : ''}`;
}
function renderSentenceReading(word, options) {
  const parts = getWordPracticeSentenceParts(word.example);
  if (parts.length < 2) return '';
  const choice =
    getWordPracticeSentenceSelection(word.example, options.sentenceChoices?.[word.id] ?? 'all')?.choice ??
    'all';
  return `<div class="unit-preview-sentence-reading" data-preview-sentence-reading><label for="unit-preview-sentence-part-${h(word.id)}">选一句原例句听读</label><select id="unit-preview-sentence-part-${h(word.id)}" class="text-input" data-preview-sentence-choice ${sentenceAttributes(word, options)} aria-describedby="unit-preview-sentence-current-${h(word.id)} unit-preview-sentence-note-${h(word.id)}">${renderSentenceChoices(parts, choice)}</select><div data-preview-sentence-selection>${renderSentenceSelection(word, options)}</div><p id="unit-preview-sentence-note-${h(word.id)}" class="word-card-reading-note">中文仍是上方整段原翻译，可以结合完整原例句理解。${options.practiceEnabled ? '选好一句后，可以遮住原句、听句试写，再自行对照。' : ''}</p></div>`;
}

export function renderUnitPreviewWordContinuation(unitId, progress, options = {}) {
  if (!options.resumePracticeEnabled) return '';
  const record = getWordPracticeContinuation(progress, unitId, { now: options.now });
  if (!record) return '';
  const count = record.wordIds.length;
  const ready = record.confirmedCount === count;
  const resumeNote = getWordPracticeResumeDescription(record);
  return `<div class="practice-continuation unit-preview-continuation"><p><strong>这课还有一次原词卡练习没结束</strong><span>已对照、自查 ${record.confirmedCount} / ${count} 张原词卡。${h(resumeNote)} 当前查词与页码会保留。</span></p><button id="unit-preview-resume-practice" type="button" class="secondary-button" data-action="unit-preview-resume-practice" data-practice-attempt="${h(record.attempt.id)}" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>${ready ? '完成上次的小练习' : `继续上次这 ${count} 张词卡`} ${symbol(options.icon, 'arrow')}</button></div>`;
}

export function renderUnitPreviewSearch(model, options = {}) {
  const result = getUnitPreviewPage(model, options.page ?? 1, options);
  return `<div class="unit-preview-tools"><div class="notebook-search"><label for="unit-preview-search">查本课的词</label><div>${symbol(options.icon, 'search')}<input id="unit-preview-search" class="text-input" type="search" maxlength="100" value="${h(result.query)}" placeholder="英文、词义或所选原例句…" autocomplete="off" aria-controls="unit-preview-word-results" aria-describedby="unit-preview-word-count" ${controlsOwner(options)} /></div></div><div class="course-select"><label for="unit-preview-query-mode">查询内容</label><select id="unit-preview-query-mode" class="text-input" aria-controls="unit-preview-word-results" ${controlsOwner(options)}>${Object.entries(
    UNIT_PREVIEW_QUERY_MODES,
  )
    .map(
      ([value, title]) =>
        `<option value="${value}"${value === result.queryMode ? ' selected' : ''}>${title}</option>`,
    )
    .join(
      '',
    )}</select></div><button id="unit-preview-clear" type="button" class="ghost-button" data-action="unit-preview-clear" ${controlsOwner(options)}${!result.query && result.queryMode === 'words' ? ' disabled' : ''}>清空查找</button></div>`;
}

function markedSelectionContent(marked, targets, options) {
  return (
    markedGroupContent(marked, targets, options) +
    `<button type="button" class="ghost-button" data-action="unit-preview-view-marked" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>只看这 ${marked.totalCount} 张还想再练的词卡</button><p>也可以直接查看当前这一组完整原卡，逐张回想，再看原词义和例句；已选练习词卡保持。</p><button type="button" class="ghost-button" data-action="unit-preview-view-marked-group" data-preview-marked-group-view="group-view" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>查看第${marked.groupIndex}组的${marked.wordIds.length}张还想再练原卡</button>`
  );
}
function markedGroupContent(marked, targets, options) {
  if (marked.groupCount > 1) {
    const groups = marked.groups
      .map(
        (group) =>
          `<option value="${group.groupIndex}"${group.groupIndex === marked.groupIndex ? ' selected=""' : ''}>${group.groupIndex} 组（${group.wordIds.length} 张）：${h(group.words.map((word) => word.english).join('、'))}</option>`,
      )
      .join('');
    return `<p>本课最近保留的自查中，有 ${marked.totalCount} 张词卡还想再练。按教材顺序分为 ${marked.groupCount} 组，每组最多 3 张；切换组只查看，点击下方按钮才选出这一组${targets.selected ? '并替换当前选择' : ''}。选好后可以继续调整，查词和页码保持。</p><label for="unit-preview-marked-group">选择一组还想再练的原词卡</label><select id="unit-preview-marked-group" class="text-input" data-preview-marked-group="" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>${groups}</select><button type="button" class="ghost-button" data-action="unit-preview-select-marked" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>选出第 ${marked.groupIndex} 组的 ${marked.wordIds.length} 张词卡</button>`;
  }
  return `<p>本课最近保留的自查中，有 ${marked.totalCount} 张词卡还想再练。按教材顺序选前 ${marked.wordIds.length} 张${targets.selected ? '，替换当前选择' : ''}，选好后可以继续调整；查词和页码保持。</p><button type="button" class="ghost-button" data-action="unit-preview-select-marked" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>选出还想再练的 ${marked.wordIds.length} 张词卡</button>`;
}

function checkedViewDescription(count) {
  return `按这次查看时保留的“已自行对照”自查，查看 ${count} 张本课原词卡。卡旁自查会更新，当前卡不会自动移走；重新点击“只看本课这…张已自行对照”会使用最新记录。`;
}

function hiddenViewDescription(count) {
  return `按这次点击时仍遮住词义的范围，查看 ${count} 张本课原卡。查看原词义后，当前卡仍留在这次范围内；重新点击“查看本次仍遮住词义”才使用当前隐藏状态。只表示本次隐藏词义，不作自查或评分。`;
}

function hiddenGroupViewDescription(count) {
  return `按这次选择的一组仍遮住词义的原卡，查看 ${count} 张本课原卡。可以逐张回想，再查看原词义与完整原例句。切组或显示词义不会自动移走当前卡；重新点击“查看第…组”才使用当前隐藏分组。只表示本次隐藏词义，不作自查或评分。`;
}

function checkedGroupViewDescription(count) {
  return `按这次选择的一组已自行对照原卡，查看 ${count} 张本课原卡。可以逐张回想，再查看原词义与完整原例句。切组或更新自查不会自动移走当前卡；重新点击“查看第…组”才使用当前分组。这里只表示本课保留的手动自查为已自行对照。`;
}

function markedGroupViewDescription(count) {
  return `按这次选择的一组还想再练原卡，查看 ${count} 张本课原卡。可以逐张回想，再查看原词义与完整原例句。切组或更新自查不会自动移走当前卡；重新点击“查看第…组”才使用当前分组。这里只表示本课保留的手动自查为还想再练。`;
}

function unrecordedGroupViewDescription(count) {
  return `按这次选择的一组尚无保留自查的范围，查看 ${count} 张本课原卡。可以逐张回想，再查看原词义与完整原例句。切组或新增自查不会自动移走当前卡；重新点击“查看第…组”才使用当前分组。这里只表示尚无保留的手动自查，不表示未学或未掌握。`;
}

function checkedSelectionContent(projection, options) {
  return projection?.totalCount
    ? `<p>本课最近保留的手动自查中，有 ${projection.totalCount} 张原词卡已自行对照。可以再看原词义与完整原例句；卡旁自查会更新，重新点击才更新查看范围。</p><button type="button" class="ghost-button" data-action="unit-preview-view-checked" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>只看本课这 ${projection.totalCount} 张已自行对照的词卡</button>${checkedGroupContent(projection, options)}`
    : '';
}
function checkedGroupContent(projection, options) {
  const selector =
    projection.groupCount > 1
      ? `<label for="unit-preview-checked-group">选择一组已自行对照的原词卡</label><select id="unit-preview-checked-group" class="text-input" data-preview-checked-group data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>${projection.groups.map((group) => `<option value="${group.groupIndex}"${group.groupIndex === projection.groupIndex ? ' selected=""' : ''}>${group.groupIndex} 组（${group.wordIds.length} 张）：${h(group.words.map((word) => word.english).join('、'))}</option>`).join('')}</select>`
      : '';
  return `<p>也可以按教材顺序分组，每组最多 3 张${projection.groupCount > 1 ? `，共 ${projection.groupCount} 组` : ''}，再自行回想和对照。切换组只查看，点击“选出”才${options.selectedWordIds?.length ? '替换当前选择' : '选出词卡'}；选好后可以继续调整。也可以直接查看这一组原卡，已选词卡保持。查找、页码和当前查看范围保持。</p>${selector}<button type="button" class="ghost-button" data-action="unit-preview-select-checked" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>选出第 ${projection.groupIndex} 组的 ${projection.groupWordIds.length} 张已自行对照词卡</button><button type="button" class="ghost-button" data-action="unit-preview-view-checked-group" data-preview-checked-group-view="group-view" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>查看第${projection.groupIndex}组的${projection.groupWordIds.length}张已自行对照原卡</button>`;
}

function unrecordedSelectionContent(projection, options) {
  return projection?.totalCount
    ? `<p>本课有 ${projection.totalCount} 张原词卡尚无保留的手动自查。可以集中查看原词义与完整原例句；卡旁自查会更新，重新点击才更新查看范围。</p><button type="button" class="ghost-button" data-action="unit-preview-view-unrecorded" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>只看本课尚无保留自查的 ${projection.totalCount} 张词卡</button>${unrecordedGroupContent(projection, options)}`
    : '';
}
function unrecordedGroupContent(projection, options) {
  const selector =
    projection.groupCount > 1
      ? `<label for="unit-preview-unrecorded-group">选择一组尚无保留自查的原词卡</label><select id="unit-preview-unrecorded-group" class="text-input" data-preview-unrecorded-group data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>${projection.groups.map((group) => `<option value="${group.groupIndex}"${group.groupIndex === projection.groupIndex ? ' selected=""' : ''}>${group.groupIndex} 组（${group.wordIds.length} 张）：${h(group.words.map((word) => word.english).join('、'))}</option>`).join('')}</select>`
      : '';
  return `<p>也可以按教材顺序分组，每组最多 3 张${projection.groupCount > 1 ? `，共 ${projection.groupCount} 组` : ''}。切换组只查看，点击“选出”才${options.selectedWordIds?.length ? '替换当前选择' : '选出词卡'}；选好后可以继续调整。也可以直接查看这一组原卡，已选词卡保持。查找、页码和当前查看范围保持。</p>${selector}<button type="button" class="ghost-button" data-action="unit-preview-select-unrecorded" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>选出第 ${projection.groupIndex} 组的 ${projection.groupWordIds.length} 张尚无保留自查词卡</button><button type="button" class="ghost-button" data-action="unit-preview-view-unrecorded-group" data-preview-unrecorded-group-view="group-view" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>查看第${projection.groupIndex}组的${projection.groupWordIds.length}张尚无保留自查原卡</button>`;
}

function hiddenSelectionContent(projection, options) {
  return projection?.totalCount
    ? `<p>本次预览中，本课还有 ${projection.totalCount} 张原卡的词义被遮住。可以集中找回，再逐卡查看原词义与完整原例句。这里只表示本次仍隐藏词义，不作自查或评分。</p><button type="button" class="ghost-button" data-action="unit-preview-view-hidden" data-preview-hidden-view="hidden" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>查看本次仍遮住词义的${projection.totalCount}张原卡</button>${hiddenGroupContent(projection, options)}`
    : '';
}

function hiddenGroupContent(projection, options) {
  const selector =
    projection.groupCount > 1
      ? `<label for="unit-preview-hidden-group">选择一组本次仍遮住词义的原卡</label><select id="unit-preview-hidden-group" class="text-input" data-preview-hidden-group="group" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>${projection.groups.map((group) => `<option value="${group.groupIndex}"${group.groupIndex === projection.groupIndex ? ' selected=""' : ''}>${group.groupIndex} 组（${group.wordIds.length} 张）：${h(group.words.map((word) => word.english).join('、'))}</option>`).join('')}</select>`
      : '';
  return `<p>也可以按教材顺序分组，每组最多 3 张${projection.groupCount > 1 ? `，共 ${projection.groupCount} 组` : ''}。切组只查看，明确点击“选出”才替换当前选择，再进入已有短练习自行回想和对照。也可以直接“查看”这一组原卡，已选词卡保持。查找、页码与当前查看范围保持；显示或遮住词义后，分组回到第 1 组。</p>${selector}<button type="button" class="ghost-button" data-action="unit-preview-select-hidden" data-preview-hidden-select="select" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>选出第${projection.groupIndex}组的${projection.groupWordIds.length}张原卡</button><button type="button" class="ghost-button" data-action="unit-preview-view-hidden-group" data-preview-hidden-group-view="group-view" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>查看第${projection.groupIndex}组的${projection.groupWordIds.length}张原卡</button>`;
}

const practiceOptionKinds = ['hidden', 'marked', 'unrecorded', 'checked'];
const practiceOptionsLabel = (folded) => (folded ? '展开其他选练方式' : '收起其他选练方式');

function renderPagePracticeContent(groups, options) {
  const count = groups.wordIds.length;
  const grouped = groups.groupCount > 1;
  const selector = grouped
    ? `<label for="unit-preview-practice-group">选择本页的小练习组</label><select id="unit-preview-practice-group" class="text-input" data-preview-practice-group="group" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-describedby="unit-preview-practice-group-note">${groups.groups.map((group) => `<option value="${group.groupIndex}"${group.groupIndex === groups.groupIndex ? ' selected=""' : ''}>${group.groupIndex} 组 · 本页第 ${group.start}–${group.end} 张</option>`).join('')}</select>`
    : '';
  const note = grouped
    ? `<p id="unit-preview-practice-group-note" role="status" aria-live="polite">本页 ${groups.wordCount} 张词卡分为 ${groups.groupCount} 组，每组最多 3 张。当前第 ${groups.groupIndex} 组，切组保留词义、例句和听读。</p>`
    : '';
  const scope =
    groups.groupIndex === 1 ? `本页前 ${count} 张` : `本页第 ${groups.groupIndex} 组的 ${count} 张`;
  const label =
    groups.groupIndex === 1
      ? `先练本页前 ${count} 张词卡`
      : `练本页第 ${groups.groupIndex} 组的 ${count} 张词卡`;
  const mode = options.pagePracticeMode ?? 'recall';
  const modeSelector = `<label for="unit-preview-practice-mode">这组词卡怎么练</label><select id="unit-preview-practice-mode" class="text-input" data-preview-practice-mode="mode" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-describedby="unit-preview-practice-mode-note">${WORD_PRACTICE_GROUP_MODES.map((item) => `<option value="${item.id}"${mode === item.id ? ' selected=""' : ''}>${item.label}</option>`).join('')}</select>`;
  return `${selector}${modeSelector}<button id="unit-preview-practice" type="button" class="secondary-button" data-action="unit-preview-practice" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>${h(label)} ${symbol(options.icon, 'arrow')}</button>${note}<p id="unit-preview-practice-mode-note">用${scope}原词卡${WORD_PRACTICE_GROUP_MODES.find((item) => item.id === mode)?.label ?? '中文回想'}，再对照词义与例句自查。练习中可以切换方式；回来选下一组时保留这次选择。</p>`;
}

function renderPagePractice(model, page, options) {
  const targets = getUnitPreviewPracticeTargets(model, page, options);
  const groups = getUnitPreviewPagePracticeGroups(model, page, options);
  return options.practiceEnabled && targets.valid && !targets.selected && groups?.wordIds.length
    ? `<div class="unit-preview-practice" data-preview-page-practice="">${renderPagePracticeContent(groups, options)}</div>`
    : '';
}

export function renderUnitPreviewPracticeSelection(model, page = 1, options = {}) {
  if (!options.selectionEnabled) return '';
  const targets = getUnitPreviewPracticeTargets(model, page, options);
  const marked = getUnitPreviewMarkedWords(model, options.wordPractice, { group: options.markedGroup ?? 1 });
  const markedControl = marked?.wordIds.length
    ? `<div class="unit-preview-marked-selection" data-preview-marked-selection>${markedSelectionContent(marked, targets, options)}</div>`
    : '';
  const folded = options.optionsFolded === true;
  const hidden = folded ? ' hidden' : '';
  const toggle = `<button id="unit-preview-options-toggle" type="button" class="ghost-button unit-preview-options-toggle" data-action="unit-preview-toggle-options" data-preview-options-toggle data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-expanded="${!folded}" aria-controls="${practiceOptionKinds.map((kind) => `unit-preview-${kind}-options`).join(' ')}">${practiceOptionsLabel(folded)}</button>`;
  const slot = `<div id="unit-preview-hidden-options" class="unit-preview-hidden-selection" data-preview-hidden-slot${hidden}>${hiddenSelectionContent(getUnitPreviewHiddenWords(model, { ...options, group: options.hiddenGroup ?? 1 }), options)}</div><div id="unit-preview-marked-options" data-preview-marked-slot${hidden}>${markedControl}</div><div id="unit-preview-unrecorded-options" class="unit-preview-unrecorded-selection" data-preview-unrecorded-slot${hidden}>${unrecordedSelectionContent(getUnitPreviewUnrecordedWords(model, options.wordPractice, { ...options, group: options.unrecordedGroup ?? 1 }), options)}</div><div id="unit-preview-checked-options" class="unit-preview-checked-selection" data-preview-checked-slot${hidden}>${checkedSelectionContent(getUnitPreviewSelfCheckedWords(model, options.wordPractice, { ...options, group: options.checkedGroup ?? 1 }), options)}</div>`;
  if (!targets.selected || !targets.valid) return toggle + slot;
  const selection = `<div class="unit-preview-selection"><p id="unit-preview-selection-count" role="status" aria-live="polite">已选 ${targets.wordIds.length} / 3 张本课原词卡。查词和翻页会保留选择，按原教材顺序练习。</p><ul class="unit-preview-selected-words">${targets.words.map((word) => `<li><span lang="en" data-preview-word="${h(word.id)}">${h(word.english)}</span><button type="button" class="ghost-button" data-action="unit-preview-remove-selected-word" data-word="${h(word.id)}" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-label="取消所选词卡 ${h(word.english)}">取消</button></li>`).join('')}</ul><p>可以先集中查看已选词卡的词义与完整原例句。查看范围固定为这次选择；之后改选不会自动换卡，重新点击“只看已选”才更新范围。</p><label for="unit-preview-selected-practice-mode">已选词卡怎么练</label><select id="unit-preview-selected-practice-mode" class="text-input" data-preview-selected-practice-mode="mode" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-describedby="unit-preview-selected-mode-note">${WORD_PRACTICE_GROUP_MODES.map((item) => `<option value="${item.id}"${(options.pagePracticeMode ?? 'recall') === item.id ? ' selected=""' : ''}>${item.label}</option>`).join('')}</select><p id="unit-preview-selected-mode-note">按所选方式练习这些词卡，再逐张对照和自查。查词、翻页和练习返回保留所选方式。</p><div class="unit-preview-selection-actions"><button type="button" class="ghost-button" data-action="unit-preview-view-selected" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>只看已选的 ${targets.wordIds.length} 张词卡</button><button id="unit-preview-practice" type="button" class="secondary-button" data-action="unit-preview-practice" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>练所选 ${targets.wordIds.length} 张词卡 ${symbol(options.icon, 'arrow')}</button><button type="button" class="ghost-button" data-action="unit-preview-clear-selection" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>清空选择</button></div></div>`;
  return selection + toggle + slot;
}

export function renderUnitPreviewWords(model, page = 1, options = {}) {
  options = options && typeof options === 'object' ? options : {};
  const result = getUnitPreviewPage(model, page, options);
  const targets = getUnitPreviewPracticeTargets(model, page, options);
  const checks = new Map(
    getUnitPreviewWordChecks(model, options.wordPractice, options)?.words.map((entry) => [
      entry.wordId,
      entry.label,
    ]),
  );
  const words = result.words
    .map(
      (word) =>
        '<article class="unit-preview-word"><h4 lang="en" data-preview-word="' +
        h(word.id) +
        '">' +
        h(word.english) +
        '</h4><p class="unit-preview-meaning" id="unit-preview-meaning-' +
        h(word.id) +
        '"' +
        (options.hiddenMeaningWordIds?.includes(word.id) ? ' hidden' : '') +
        '>' +
        h(word.translation) +
        '</p>' +
        `<div class="unit-preview-meaning-actions" data-preview-meaning-actions="${h(word.id)}"><button type="button" class="ghost-button" data-action="unit-preview-show-meaning" data-preview-meaning-kind="card-show" data-word="${h(word.id)}" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-controls="unit-preview-meaning-${h(word.id)}">查看原词义</button><button type="button" class="ghost-button" data-action="unit-preview-hide-meaning" data-preview-meaning-kind="card-hide" data-word="${h(word.id)}" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-controls="unit-preview-meaning-${h(word.id)}">遮住这张词义</button></div>` +
        `<p class="unit-preview-word-check" data-preview-word-check="${h(word.id)}" role="status" aria-live="polite"${checks.get(word.id) ? '' : ' hidden'}>${h(checks.get(word.id) ?? '')}</p>` +
        (options.selectionEnabled
          ? `<button type="button" class="ghost-button unit-preview-word-select" data-action="unit-preview-select-word" data-word="${h(word.id)}" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-pressed="${targets.wordIds.includes(word.id) && targets.selected ? 'true' : 'false'}"${targets.selected && targets.wordIds.length >= 3 && !targets.wordIds.includes(word.id) ? ' disabled' : ''}>${targets.wordIds.includes(word.id) && targets.selected ? '已选，取消' : '选练这张'}</button>`
          : '') +
        '<details class="unit-preview-example" data-preview-example="' +
        h(word.id) +
        '"' +
        (options.openWordIds?.includes(word.id) ? ' open' : '') +
        '><summary>' +
        (result.exampleMatchIds.includes(word.id) ? '查看匹配的原例句' : '看看例句') +
        '</summary><p lang="en">' +
        h(word.example) +
        '</p><p>' +
        h(word.exampleTranslation) +
        '</p>' +
        renderWordCardReading({
          action: 'unit-preview-listen',
          attributes: readingAttributes(word, options),
          icon: symbol(options.icon, 'sound'),
          combinedLabel: '听词与例句',
          expanded: options.openReadingWordIds?.includes(word.id),
          optionsContent: renderSentenceReading(word, options),
        }) +
        (options.practiceEnabled
          ? `<div class="word-card-reading-actions" data-preview-word-practice-actions><button type="button" class="secondary-button" data-action="unit-preview-word-practice" data-preview-word-practice ${readingAttributes(word, options)}>遮住原词，听词拼写 ${symbol(options.icon, 'arrow')}</button><button type="button" class="secondary-button" data-action="unit-preview-example-practice" data-preview-example-practice ${readingAttributes(word, options)}>遮住完整原例句，听句试写 ${symbol(options.icon, 'arrow')}</button></div>`
          : '') +
        '</details></article>',
    )
    .join('');
  const pageChoices = getUnitPreviewPageChoices(model, result.page, options);
  const directPage =
    pageChoices?.pageCount > 1
      ? `<div class="unit-preview-page-choice"><label for="unit-preview-page-choice">直接查看词卡页</label><select id="unit-preview-page-choice" class="text-input" data-preview-page-choice data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-controls="unit-preview-word-results" aria-describedby="unit-preview-word-count">${pageChoices.choices.map((choice) => `<option value="${choice.page}"${choice.page === result.page ? ' selected=""' : ''}>${choice.page} 页 · 当前范围第 ${choice.start}–${choice.end} 张词卡</option>`).join('')}</select></div>`
      : '';
  const pages =
    result.pageCount > 1
      ? '<nav class="course-pagination unit-preview-pagination" data-preview-pagination aria-label="课程预览词卡翻页"><button type="button" class="secondary-button" data-action="unit-preview-page" data-page="' +
        (result.page - 1) +
        '" ' +
        controlsOwner(options) +
        (result.page === 1 ? ' disabled' : '') +
        '>上一页</button><span>第 ' +
        result.page +
        ' / ' +
        result.pageCount +
        ' 页</span><button type="button" class="secondary-button" data-action="unit-preview-page" data-page="' +
        (result.page + 1) +
        '" ' +
        controlsOwner(options) +
        (result.page === result.pageCount ? ' disabled' : '') +
        '>下一页</button>' +
        directPage +
        '</nav>'
      : '';
  const practice = renderPagePractice(model, result.page, options);
  return (
    (result.viewApplied
      ? `<div class="unit-preview-view-note" data-preview-view-note><p>${options.viewKind === 'marked-group' ? markedGroupViewDescription(result.viewCount) : options.viewKind === 'checked-group' ? checkedGroupViewDescription(result.viewCount) : options.viewKind === 'unrecorded-group' ? unrecordedGroupViewDescription(result.viewCount) : options.viewKind === 'hidden-group' ? hiddenGroupViewDescription(result.viewCount) : options.viewKind === 'hidden' ? hiddenViewDescription(result.viewCount) : options.viewKind === 'checked' ? checkedViewDescription(result.viewCount) : options.viewKind === 'selected' ? `按这次选择，查看 ${result.viewCount} 张本课原词卡。之后改选不会自动换卡；重新点击“只看已选”会使用当前选择。卡旁自查会更新。` : options.viewKind === 'unrecorded' ? `按这次查看时尚无保留自查的范围，查看 ${result.viewCount} 张本课原词卡。卡旁自查会更新，当前卡不会自动移走；重新点击“只看本课尚无保留自查”会使用最新记录。` : `按这次查看时的自查，查看 ${result.viewCount} 张本课原词卡。卡旁自查会更新；重新点击“只看”会使用最新记录。`}查找在此范围内进行，已选词卡保持。</p><button type="button" class="ghost-button" data-action="unit-preview-view-all" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>查看全部本课原词卡</button></div>`
      : '') +
    '<p id="unit-preview-word-count" class="unit-preview-word-count" role="status" aria-live="polite" tabindex="-1">本页 ' +
    result.start +
    '–' +
    result.end +
    ' / ' +
    result.matchedCount +
    ' 个词 · 第 ' +
    result.page +
    ' / ' +
    result.pageCount +
    ' 页' +
    (result.query ? ' · 找到 ' + result.matchedCount + ' / ' + result.totalCount + ' 个本课词' : '') +
    '</p>' +
    (!result.words.length
      ? `<div class="unit-preview-empty"><p>${result.sourceReady ? (result.viewApplied ? '这次查看范围里暂时没有找到这项。可以清空查找，或查看全部本课原词卡。' : '这课的词卡里暂时没有找到这项。可以清空查找，或换一种查询内容。') : '课程词卡资料暂时不完整，可以关闭后重新预览。'}</p>${result.sourceReady ? `<button type="button" class="secondary-button" data-action="unit-preview-clear" ${controlsOwner(options)}>${result.viewApplied ? '清空查找，查看这次范围' : '查看全部本课词'}</button>` : ''}</div>`
      : '') +
    practice +
    (result.words.length
      ? `<div class="unit-preview-meaning-tools" data-preview-meaning-tools aria-label="本页词义回想"><p>英文词面仍可见。可以先遮住本页 ${result.words.length} 张原词卡的词义，自己回想，再逐张查看原词义。只遮住词义，完整原例句仍可手动展开辅助理解；这次操作不记录独立回想或评分。</p><div><button type="button" class="ghost-button" data-action="unit-preview-hide-meanings" data-preview-meaning-kind="page-hide" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-controls="${result.words.map((word) => `unit-preview-meaning-${h(word.id)}`).join(' ')}">遮住本页词义，自己回想</button><button type="button" class="ghost-button" data-action="unit-preview-show-meanings" data-preview-meaning-kind="page-show" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)} aria-controls="${result.words.map((word) => `unit-preview-meaning-${h(word.id)}`).join(' ')}">显示本页原词义</button></div></div>`
      : '') +
    (result.words.length
      ? `<div class="unit-preview-example-tools" data-preview-example-tools aria-label="本页原例句"><p>可以一起展开本页 ${result.words.length} 张原词卡的完整例句，逐张对照词义；其他页和已选范围保持。</p><div><button type="button" class="ghost-button" data-action="unit-preview-expand-examples" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>展开本页原例句</button><button type="button" class="ghost-button" data-action="unit-preview-collapse-examples" data-practice-view="${h(options.practiceToken ?? '')}" ${controlsOwner(options)}>收起本页原例句</button></div></div>`
      : '') +
    '<div class="unit-preview-word-grid">' +
    words +
    '</div>' +
    pages
  );
}

export function renderUnitPreview(model, status = model?.status, options = {}) {
  options = options && typeof options === 'object' ? options : {};
  if (!model || !status) return '';
  const listControl =
    options.courseList === undefined
      ? ''
      : '<span id="unit-preview-list-control" class="unit-preview-list-control">' +
        renderCourseListControl(model.id, {
          selected: sanitizeCourseList(options.courseList).items[model.id]?.selected === true,
          state: options.listState,
          profileId: options.profileId,
          id: 'unit-preview-list-toggle',
          icon: options.icon,
        }) +
        '</span>';
  return (
    '<div class="unit-preview-top"><span class="eyebrow">课程预览 · ' +
    (model.type === 'teaching' ? '教学单元' : '综合应用单元') +
    '</span><button type="button" class="icon-button" data-action="unit-preview-close" aria-label="关闭课程预览" ' +
    controlsOwner(options) +
    '>' +
    symbol(options.icon, 'close') +
    '</button></div><h2 id="unit-preview-title" tabindex="-1">' +
    h(model.title) +
    '</h2><p class="unit-preview-intro">' +
    h(model.description) +
    '</p><dl class="unit-preview-stats"><div><dt>本课词卡</dt><dd>' +
    model.wordCount +
    '</dd></div><div><dt>词句材料</dt><dd>' +
    model.materialCount +
    ' 组</dd></div><div><dt>练习活动</dt><dd>' +
    model.activityCount +
    ' 项</dd></div></dl><section class="unit-preview-activities" aria-label="课程活动概览"><h3>这课会练什么</h3><ul>' +
    model.activities.map((title) => '<li>' + h(title) + '</li>').join('') +
    '</ul></section><section class="unit-preview-words" aria-labelledby="unit-preview-words-title"><h3 id="unit-preview-words-title">先看看词与意思</h3>' +
    renderUnitPreviewSearch(model, options) +
    '<div id="unit-preview-practice-continuation">' +
    renderUnitPreviewWordContinuation(model.id, options.wordPractice, options) +
    '</div><div id="unit-preview-practice-selection">' +
    renderUnitPreviewPracticeSelection(model, options.page ?? 1, options) +
    '</div><div id="unit-preview-word-results">' +
    renderUnitPreviewWords(model, options.page ?? 1, options) +
    '</div></section><p class="unit-preview-note">查找只筛选这课的预览词卡。开始后仍按完整单元练习并记录；刚查看过词面的词再回想，会按借助词卡记录。</p><div class="unit-preview-actions"><p id="unit-preview-progress">' +
    h(status.progressText) +
    '</p>' +
    listControl +
    '<button type="button" id="unit-preview-start" class="primary-button" data-action="unit-preview-start" ' +
    controlsOwner(options) +
    '>' +
    h(status.actionLabel) +
    ' ' +
    symbol(options.icon, 'arrow') +
    '</button></div>'
  );
}

/** Preview owns only a reference dialog; the host owns every learning action and saved profile. */
export function createUnitPreviewController({
  getProgress,
  getProfileId,
  getReturnFocus,
  getCourseList,
  getListState,
  onStart,
  onPractice,
  onResumePractice,
  getWordPractice,
  onExpose,
  onClose,
  loadContent = loadUnit,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  toast,
  icon,
} = {}) {
  let session = null;
  let generation = 0;
  let origin = null;
  let originKey = null;
  const markedControls = new WeakMap();
  const markedGroupViewControls = new WeakMap();
  const viewControls = new WeakMap();
  const selectedViewControls = new WeakMap();
  const optionsControls = new WeakMap();
  const pagePracticeControls = new WeakMap();
  const selectedPracticeControls = new WeakMap();
  const unrecordedViewControls = new WeakMap();
  const checkedViewControls = new WeakMap();
  const checkedSelectionControls = new WeakMap();
  const checkedGroupViewControls = new WeakMap();
  const unrecordedSelectionControls = new WeakMap();
  const unrecordedGroupViewControls = new WeakMap();
  const exampleControls = new WeakMap();
  const pageChoiceControls = new WeakMap();
  const meaningControls = new WeakMap();
  const hiddenViewControls = new WeakMap();
  const hiddenGroupControls = new WeakMap();
  const hiddenGroupViewControls = new WeakMap();
  const $ = (id) => globalThis.document?.getElementById(id);
  const dialog = () => $('unit-preview-dialog');
  const owner = () => getProfileId?.() ?? null;
  const reading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.readingRoot,
  });
  function stop() {
    const active = session;
    reading.stop();
    if (session === active && active) active.readingRoot = null;
  }
  function focus(node) {
    if (
      node?.focus &&
      node.isConnected !== false &&
      !node.disabled &&
      (!node.getClientRects || node.getClientRects().length)
    )
      node.focus({ preventScroll: true });
  }
  function originNode() {
    const visible = (node) =>
      node &&
      node.isConnected !== false &&
      !node.disabled &&
      (!node.getClientRects || node.getClientRects().length);
    if (visible(origin)) return origin;
    const byId = originKey?.id && $(originKey.id);
    const replacement = visible(byId)
      ? byId
      : originKey?.action &&
        [...(globalThis.document?.querySelectorAll?.('[data-action]') ?? [])].find(
          (node) =>
            node.dataset.action === originKey.action && node.dataset.unit === originKey.unit && visible(node),
        );
    return visible(replacement)
      ? replacement
      : [getReturnFocus?.(), $('course-search'), $('main-view')].find(visible);
  }
  function wordOptions() {
    const active = session,
      wordPractice = getWordPractice?.();
    const marked = active.model && getUnitPreviewMarkedWords(active.model, wordPractice);
    if (session === active && marked && marked.revision !== active.markedRevision) {
      active.markedRevision = marked.revision;
      active.markedGroup = 1;
      active.unrecordedGroup = 1;
      active.checkedGroup = 1;
    }
    return {
      icon,
      page: session.page,
      query: session.query,
      queryMode: session.queryMode,
      profileId: session.owner,
      token: session.token,
      unitId: session.id,
      openWordIds: [...session.opened],
      hiddenMeaningWordIds: [...session.hiddenMeanings],
      hiddenGroup: session.hiddenGroup,
      openReadingWordIds: [...session.readingOpened],
      sentenceChoices: Object.fromEntries(session.sentenceChoices),
      sentenceViews: Object.fromEntries(session.sentenceViews),
      practiceEnabled: typeof onPractice === 'function',
      practiceToken: session.wordRevision,
      selectedWordIds: [...session.selected],
      optionsFolded: session.optionsFolded,
      pagePracticeGroup: session.pagePracticeGroup,
      pagePracticeMode: session.pagePracticeMode,
      viewWordIds: session.viewWordIds ?? undefined,
      viewKind: session.viewKind,
      wordPractice,
      markedGroup: active.markedGroup,
      unrecordedGroup: active.unrecordedGroup,
      checkedGroup: active.checkedGroup,
      selectionEnabled: typeof onPractice === 'function',
      resumePracticeEnabled: typeof onResumePractice === 'function',
    };
  }
  function pagePracticeOptions(group = session.pagePracticeGroup) {
    return {
      icon,
      profileId: session.owner,
      token: session.token,
      unitId: session.id,
      practiceToken: session.wordRevision,
      query: session.query,
      queryMode: session.queryMode,
      viewWordIds: session.viewWordIds ?? undefined,
      pagePracticeGroup: group,
      pagePracticeMode: session.pagePracticeMode,
    };
  }
  function rememberPagePracticeControl() {
    const active = session,
      region = $('unit-preview-word-results'),
      slot = region?.querySelector('[data-preview-page-practice]');
    if (!active) return;
    active.pagePracticeEntry = null;
    if (!slot || active.selected.size) return;
    const options = pagePracticeOptions();
    const groups = getUnitPreviewPagePracticeGroups(active.model, active.page, options);
    if (!groups?.wordIds.length) return;
    let markup = renderPagePracticeContent(groups, options);
    const template = globalThis.document?.createElement?.('template');
    if (template) {
      template.innerHTML = markup;
      markup = template.innerHTML;
    }
    if (session !== active || slot.innerHTML !== markup) return;
    const button = slot.querySelector('[data-action="unit-preview-practice"]');
    const select = slot.querySelector('[data-preview-practice-group]');
    const modeSelect = slot.querySelector('[data-preview-practice-mode]');
    const tree = (node) => [
      { node, parent: node.parentNode, children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      active,
      region,
      slot,
      button,
      select,
      modeSelect,
      mode: active.pagePracticeMode,
      groups,
      view: active.wordRevision,
      revision: active.pagePracticeRevision,
      page: active.page,
      query: active.query,
      queryMode: active.queryMode,
      viewIds: JSON.stringify(active.viewWordIds),
      markup: slot.outerHTML,
      nodes: tree(slot),
      regionChildren: [...region.childNodes],
    };
    active.pagePracticeEntry = entry;
    if (button) pagePracticeControls.set(button, entry);
    if (select) pagePracticeControls.set(select, entry);
    if (modeSelect) pagePracticeControls.set(modeSelect, entry);
  }
  function pagePracticeContext(node, input = false, allowForeground = false) {
    const active = session,
      entry = pagePracticeControls.get(node);
    if (
      !active ||
      !entry ||
      entry !== active.pagePracticeEntry ||
      entry.active !== active ||
      !valid() ||
      session !== active ||
      active.phase !== 'ready' ||
      !dialog()?.open ||
      (!allowForeground && globalThis.document?.getElementById('word-practice-dialog')?.open) ||
      active.selected.size ||
      entry.view !== active.wordRevision ||
      entry.revision !== active.pagePracticeRevision ||
      entry.mode !== active.pagePracticeMode ||
      entry.page !== active.page ||
      entry.query !== active.query ||
      entry.queryMode !== active.queryMode ||
      entry.viewIds !== JSON.stringify(active.viewWordIds) ||
      $('unit-preview-search')?.value !== active.query ||
      $('unit-preview-query-mode')?.value !== active.queryMode ||
      entry.region !== $('unit-preview-word-results') ||
      !dialog().contains(entry.region) ||
      entry.slot.parentNode !== entry.region ||
      entry.slot !== entry.region.querySelector('[data-preview-page-practice]') ||
      entry.markup !== entry.slot.outerHTML ||
      entry.regionChildren.length !== entry.region.childNodes.length ||
      entry.regionChildren.some((child, i) => child !== entry.region.childNodes[i]) ||
      entry.nodes.some(
        ({ node: source, parent, children }) =>
          source.parentNode !== parent ||
          children.length !== (source.childNodes?.length ?? 0) ||
          children.some((child, i) => child !== source.childNodes[i]),
      ) ||
      !currentControl(node) ||
      node.dataset.practiceView !== String(active.wordRevision) ||
      node.isConnected === false ||
      node.disabled ||
      (input
        ? node !== entry.select && node !== entry.modeSelect
        : node !== entry.button || node.dataset.action !== 'unit-preview-practice') ||
      entry.groups.groupIndex !== active.pagePracticeGroup ||
      (node !== entry.select && entry.select && entry.select.value !== String(active.pagePracticeGroup)) ||
      (node !== entry.modeSelect && entry.modeSelect?.value !== active.pagePracticeMode)
    )
      return null;
    return entry;
  }
  function handlePagePracticeGroupInput(event) {
    const node = event?.target,
      active = session,
      entry = pagePracticeContext(node, true);
    if (!entry || event.isComposing) {
      if (active?.pagePracticeEntry?.select === node) node.value = String(active.pagePracticeGroup);
      return true;
    }
    const value = node.value;
    const groups = getUnitPreviewPagePracticeGroups(active.model, active.page, pagePracticeOptions(value));
    if (!groups?.wordIds.length) {
      node.value = String(active.pagePracticeGroup);
      return true;
    }
    if (groups.groupIndex === active.pagePracticeGroup) return true;
    const content = renderPagePracticeContent(groups, pagePracticeOptions(groups.groupIndex));
    if (session !== active || pagePracticeContext(node, true) !== entry || node.value !== value) return true;
    const focused = globalThis.document?.activeElement === node;
    active.pagePracticeGroup = groups.groupIndex;
    active.pagePracticeRevision++;
    entry.slot.innerHTML = content;
    rememberPagePracticeControl();
    if (focused && session === active) focus(active.pagePracticeEntry?.select);
    return true;
  }
  function handlePagePracticeModeInput(event) {
    const node = event?.target,
      active = session,
      entry = pagePracticeContext(node, true);
    if (!entry || node !== entry.modeSelect || event.isComposing) {
      if (active?.pagePracticeEntry?.modeSelect === node) node.value = active.pagePracticeMode;
      return true;
    }
    const value = node.value;
    if (!WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === value)) {
      node.value = active.pagePracticeMode;
      return true;
    }
    if (value === active.pagePracticeMode) return true;
    const content = renderPagePracticeContent(entry.groups, {
      ...pagePracticeOptions(),
      pagePracticeMode: value,
    });
    if (session !== active || pagePracticeContext(node, true) !== entry || node.value !== value) return true;
    const focused = globalThis.document?.activeElement === node;
    active.pagePracticeMode = value;
    active.pagePracticeRevision++;
    entry.slot.innerHTML = content;
    rememberPagePracticeControl();
    if (focused && session === active) {
      focus(active.pagePracticeEntry?.modeSelect);
      active.pagePracticeEntry?.modeSelect?.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    }
    return true;
  }
  function pagePracticeNextEntry(entry) {
    const active = session;
    if (!active || !entry) return null;
    const samePage = entry.groups.groupIndex < entry.groups.groupCount;
    const nextPage = samePage ? entry.page : entry.page + 1;
    const next = samePage
      ? entry.groups.groups[entry.groups.groupIndex]
      : getUnitPreviewPagePracticeGroups(active.model, nextPage, pagePracticeOptions(1))?.groups[0];
    if (!active || !next?.wordIds.length) return null;
    return Object.freeze({
      unitId: active.id,
      wordIds: entry.groups.wordIds,
      nextWordIds: next.wordIds,
      page: entry.page,
      nextPage,
      groupIndex: entry.groups.groupIndex,
      groupCount: entry.groups.groupCount,
      nextGroupIndex: next.groupIndex,
      isCurrent: () => session === active && pagePracticeContext(entry.button, false, true) === entry,
      advance: () => {
        if (session !== active || pagePracticeContext(entry.button) !== entry) return false;
        const options = pagePracticeOptions(next.groupIndex);
        const groups = getUnitPreviewPagePracticeGroups(active.model, nextPage, options);
        if (!groups || groups.wordIds.join(',') !== next.wordIds.join(',')) return false;
        const current = () => session === active && pagePracticeContext(entry.button) === entry;
        const revision = active.wordRevision;
        if (samePage) {
          const content = renderPagePracticeContent(groups, options);
          if (!current()) return false;
          active.pagePracticeGroup = next.groupIndex;
          active.pagePracticeRevision++;
          entry.slot.innerHTML = content;
          rememberPagePracticeControl();
        } else {
          rememberOpen();
          if (!current()) return false;
          exposeVisible();
          if (!current()) return false;
          stop();
          if (!current() || !replaceWords(false, current, nextPage)) return false;
        }
        const arrived = () =>
          session === active &&
          active.page === nextPage &&
          active.pagePracticeGroup === next.groupIndex &&
          active.wordRevision === revision + (samePage ? 0 : 1);
        const button = active.pagePracticeEntry?.button;
        if (!arrived() || !button) return false;
        focus(button);
        if (!arrived() || active.pagePracticeEntry?.button !== button) return false;
        button.scrollIntoView?.({ block: 'center', behavior: 'auto' });
        return arrived() && active.pagePracticeEntry?.button === button;
      },
    });
  }
  function rememberSelectedPracticeControl() {
    const active = session,
      region = $('unit-preview-practice-selection'),
      root = region?.querySelector('.unit-preview-selection');
    if (!active) return;
    active.selectedPracticeEntry = null;
    if (!root || !active.selected.size) return;
    const targets = getUnitPreviewPracticeTargets(active.model, active.page, {
      ...pagePracticeOptions(),
      selectedWordIds: [...active.selected],
    });
    const button = root.querySelector('[data-action="unit-preview-practice"]');
    const select = root.querySelector('[data-preview-selected-practice-mode]');
    if (!targets.valid || !targets.selected || !button || !select || session !== active) return;
    const tree = (node) => [
      { node, parent: node.parentNode, children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      active,
      region,
      root,
      button,
      select,
      wordIds: targets.wordIds,
      selected: JSON.stringify([...active.selected]),
      view: active.wordRevision,
      revision: active.selectedPracticeRevision,
      mode: active.pagePracticeMode,
      page: active.page,
      query: active.query,
      queryMode: active.queryMode,
      viewIds: JSON.stringify(active.viewWordIds),
      markup: root.outerHTML,
      nodes: tree(root),
    };
    active.selectedPracticeEntry = entry;
    selectedPracticeControls.set(button, entry);
    selectedPracticeControls.set(select, entry);
  }
  function selectedPracticeContext(node, input = false, allowForeground = false) {
    const active = session,
      entry = selectedPracticeControls.get(node);
    if (
      !active ||
      !entry ||
      entry !== active.selectedPracticeEntry ||
      entry.active !== active ||
      !valid() ||
      session !== active ||
      active.phase !== 'ready' ||
      !dialog()?.open ||
      (!allowForeground && globalThis.document?.getElementById('word-practice-dialog')?.open) ||
      !active.selected.size ||
      entry.selected !== JSON.stringify([...active.selected]) ||
      entry.view !== active.wordRevision ||
      entry.revision !== active.selectedPracticeRevision ||
      entry.mode !== active.pagePracticeMode ||
      entry.page !== active.page ||
      entry.query !== active.query ||
      entry.queryMode !== active.queryMode ||
      entry.viewIds !== JSON.stringify(active.viewWordIds) ||
      $('unit-preview-search')?.value !== active.query ||
      $('unit-preview-query-mode')?.value !== active.queryMode ||
      entry.region !== $('unit-preview-practice-selection') ||
      !dialog().contains(entry.region) ||
      entry.root.parentNode !== entry.region ||
      entry.root !== entry.region.querySelector('.unit-preview-selection') ||
      entry.markup !== entry.root.outerHTML ||
      entry.nodes.some(
        ({ node: source, parent, children }) =>
          source.parentNode !== parent ||
          children.length !== (source.childNodes?.length ?? 0) ||
          children.some((child, i) => child !== source.childNodes[i]),
      ) ||
      !currentControl(node) ||
      node.dataset.practiceView !== String(active.wordRevision) ||
      node.isConnected === false ||
      node.disabled ||
      (input
        ? node !== entry.select
        : node !== entry.button || node.dataset.action !== 'unit-preview-practice') ||
      (!input && entry.select.value !== active.pagePracticeMode)
    )
      return null;
    return entry;
  }
  function handleSelectedPracticeModeInput(event) {
    const node = event?.target,
      active = session,
      entry = selectedPracticeContext(node, true);
    if (!entry || event.isComposing) {
      if (active?.selectedPracticeEntry?.select === node) node.value = active.pagePracticeMode;
      return true;
    }
    const value = node.value;
    if (!WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === value)) {
      node.value = active.pagePracticeMode;
      return true;
    }
    if (value === active.pagePracticeMode) return true;
    active.pagePracticeMode = value;
    active.selectedPracticeRevision++;
    rememberSelectedPracticeControl();
    if (globalThis.document?.activeElement === node)
      node.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    return true;
  }
  function rememberOptionsControl() {
    rememberSelectedPracticeControl();
    const active = session,
      region = $('unit-preview-practice-selection'),
      button = region?.querySelector('[data-preview-options-toggle]');
    if (!active || !button) return;
    optionsControls.set(button, {
      active,
      region,
      view: active.wordRevision,
      slots: practiceOptionKinds.map((kind) => region.querySelector(`[data-preview-${kind}-slot]`)),
    });
  }
  function handleOptionsAction(action, button) {
    const active = session,
      entry = optionsControls.get(button);
    if (
      action !== 'unit-preview-toggle-options' ||
      !active ||
      !entry ||
      entry.active !== active ||
      !valid() ||
      session !== active ||
      active.phase !== 'ready' ||
      entry.view !== active.wordRevision ||
      !dialog()?.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.region !== $('unit-preview-practice-selection') ||
      !dialog().contains(entry.region) ||
      button.parentNode !== entry.region ||
      button !== entry.region.querySelector('[data-preview-options-toggle]') ||
      !currentControl(button) ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.getAttribute('aria-expanded') !== String(!active.optionsFolded) ||
      button.textContent !== practiceOptionsLabel(active.optionsFolded) ||
      entry.slots.some(
        (slot, index) =>
          !slot ||
          slot.parentNode !== entry.region ||
          slot !== entry.region.querySelector(`[data-preview-${practiceOptionKinds[index]}-slot]`) ||
          Boolean(slot.hidden) !== active.optionsFolded,
      ) ||
      (active.hiddenEntry && !hiddenEntryIntact(active.hiddenEntry)) ||
      (active.unrecordedEntry && !unrecordedEntryIntact(active.unrecordedEntry)) ||
      (active.checkedEntry && !checkedEntryIntact(active.checkedEntry))
    )
      return true;
    active.optionsFolded = !active.optionsFolded;
    for (const slot of entry.slots) slot.hidden = active.optionsFolded;
    // Only the owned wrappers' visibility changed; retain all source nodes and bindings.
    for (const record of active.hiddenEntry?.nodes ?? [])
      if (record.node === active.hiddenEntry.anchor.slot) record.markup = record.node.outerHTML;
    for (const record of [active.unrecordedEntry, active.checkedEntry])
      if (record) record.markup = record.anchor.slot.outerHTML;
    button.setAttribute('aria-expanded', String(!active.optionsFolded));
    button.textContent = practiceOptionsLabel(active.optionsFolded);
    button.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    return true;
  }
  function currentControl(node) {
    const data = node?.dataset ?? {};
    return (
      Boolean(session) &&
      (!Object.hasOwn(data, 'previewProfile') || data.previewProfile === (session.owner ?? '')) &&
      (!Object.hasOwn(data, 'previewToken') || data.previewToken === String(session.token)) &&
      (!Object.hasOwn(data, 'previewUnit') || data.previewUnit === session.id)
    );
  }
  // Only the original meaning's hidden flag is live; source markup and text remain fixed.
  function sourceMarkup(node) {
    if (!node.matches?.('.unit-preview-meaning')) return node.outerHTML;
    const id = node.parentNode?.querySelector('[data-preview-word]')?.dataset.previewWord;
    if (!session || node.hidden !== session.hiddenMeanings.has(id)) return null;
    return node.outerHTML.replace(/^<p\b[^>]*>/u, (opening) =>
      opening.replace(/\s+hidden(?:="[^"]*")?/gu, ''),
    );
  }
  function rememberOpen() {
    if (!session?.model || session.owner !== owner() || !dialog()?.open) return;
    for (const details of $('unit-preview-word-results')?.querySelectorAll?.('.unit-preview-example') ?? []) {
      const id = details.dataset.previewExample;
      if (!session.model.words.some((word) => word.id === id)) continue;
      if (details.open) session.opened.add(id);
      else session.opened.delete(id);
      const options = details.querySelector('[data-reading-options]');
      if (options?.open) session.readingOpened.add(id);
      else session.readingOpened.delete(id);
    }
  }
  function rememberReadingControls() {
    if (!session) return;
    const region = $('unit-preview-word-results');
    rememberWordChecks();
    session.readingControls = new Set([
      ...(region?.querySelectorAll('[data-reading-part]') ?? []),
      ...(region?.querySelectorAll('[data-reading-stop]') ?? []),
      ...(region?.querySelectorAll('[data-preview-sentence-choice]') ?? []),
      ...(region?.querySelectorAll('[data-preview-sentence-step]') ?? []),
    ]);
    session.sentencePracticeEntries = new Map(
      [...(region?.querySelectorAll('[data-preview-sentence-practice]') ?? [])].map((button) => {
        const root = button.closest('[data-word-card-reading]');
        const word = session.model?.words.find((word) => word.id === button.dataset.word);
        return [
          button,
          {
            button,
            root,
            details: root?.closest('.unit-preview-example'),
            options: root?.querySelector('[data-reading-options]'),
            select: root?.querySelector('[data-preview-sentence-choice]'),
            region: root?.querySelector('[data-preview-sentence-selection]'),
            word,
            revision: session.wordRevision,
            sentenceView: session.sentenceViews.get(word?.id) ?? 0,
            selection: getWordPracticeSentenceEntry(
              session.id,
              word,
              session.sentenceChoices.get(word?.id) ?? 'all',
            ),
          },
        ];
      }),
    );
    // Sentence choices and voice status keep both static original-card entries.
    if (session.wordPracticeRevision === session.wordRevision) return;
    const root = dialog(),
      grid = region?.querySelector('.unit-preview-word-grid');
    if (session.phase !== 'ready' || !grid) return;
    session.wordPracticeRevision = session.wordRevision;
    session.wordPracticeEntries = new Map(
      ['word', 'example'].flatMap((kind) =>
        [...(region?.querySelectorAll('[data-preview-' + kind + '-practice]') ?? [])].map((button) => {
          const details = button.closest('.unit-preview-example'),
            article = details?.closest('.unit-preview-word'),
            actions = details?.querySelector('[data-preview-word-practice-actions]'),
            word = session.model?.words.find((word) => word.id === button.dataset.word);
          return [
            button,
            Object.freeze({
              root,
              region,
              grid,
              article,
              details,
              actions,
              button,
              kind,
              word,
              revision: session.wordRevision,
              selection: (kind === 'word' ? getWordPracticeWordEntry : getWordPracticeExampleEntry)(
                session.id,
                word,
              ),
              search: $('unit-preview-search'),
              queryMode: $('unit-preview-query-mode'),
              rootChildren: [...root.childNodes],
              regionChildren: [...region.childNodes],
              gridChildren: [...grid.childNodes],
              articleChildren: [...article.childNodes],
              detailsChildren: [...details.childNodes],
              actionChildren: [...actions.childNodes],
              markup: actions.outerHTML,
              buttonChildren: [...button.childNodes],
              cardNodes: [...article.children]
                .slice(0, 2)
                .concat([...details.children].slice(0, 3))
                .map((node) =>
                  Object.freeze({
                    node,
                    parent: node.parentNode,
                    markup: sourceMarkup(node),
                    children: [...node.childNodes],
                  }),
                ),
            }),
          ];
        }),
      ),
    );
  }
  function rememberWordChecks() {
    const active = session,
      root = dialog(),
      region = $('unit-preview-word-results'),
      grid = region?.querySelector('.unit-preview-word-grid');
    if (!active || active.phase !== 'ready' || !grid || active.checkWordRevision === active.wordRevision)
      return;
    active.checkWordRevision = active.wordRevision;
    rememberViewReturn();
    rememberExampleControls();
    rememberPageChoice();
    rememberMeaningControls();
    active.checkEntries = [...grid.querySelectorAll('[data-preview-word-check]')].map((slot) => {
      const article = slot.closest('.unit-preview-word'),
        word = active.model.words.find((word) => word.id === slot.dataset.previewWordCheck);
      return {
        root,
        region,
        grid,
        article,
        slot,
        word,
        revision: active.wordRevision,
        regionChildren: [...region.childNodes],
        gridChildren: [...grid.childNodes],
        articleChildren: [...article.childNodes],
        cardNodes: [...article.children].slice(0, 2).map((node) => ({ node, markup: sourceMarkup(node) })),
      };
    });
  }
  function rememberExampleControls() {
    const active = session,
      root = dialog(),
      region = $('unit-preview-word-results'),
      tools = region?.querySelector('[data-preview-example-tools]'),
      expand = tools?.querySelector('[data-action="unit-preview-expand-examples"]'),
      collapse = tools?.querySelector('[data-action="unit-preview-collapse-examples"]'),
      grid = region?.querySelector('.unit-preview-word-grid');
    active.exampleEntry = null;
    if (!tools || !expand || !collapse || !grid) return;
    // Source prose is fixed; card checks, voice state and sentence choices remain live.
    const tree = (node) => [
      { node, parent: node.parentNode, markup: sourceMarkup(node), children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      active,
      root,
      rootChildren: [...root.childNodes],
      region,
      parent: region.parentNode,
      parentChildren: [...region.parentNode.childNodes],
      regionChildren: [...region.childNodes],
      tools,
      toolMarkup: tools.outerHTML,
      toolNodes: tree(tools),
      actions: expand.parentNode,
      expand,
      collapse,
      grid,
      gridChildren: [...grid.childNodes],
      search: $('unit-preview-search'),
      mode: $('unit-preview-query-mode'),
      query: active.query,
      queryMode: active.queryMode,
      view: active.wordRevision,
      cards: [...grid.querySelectorAll('.unit-preview-word')].map((article) => {
        const details = article.querySelector('.unit-preview-example'),
          word = active.model.words.find((word) => word.id === details?.dataset.previewExample);
        return {
          article,
          details,
          word,
          articleChildren: [...article.childNodes],
          detailsChildren: [...details.childNodes],
          source: [...article.children]
            .slice(0, 2)
            .concat([...details.children].slice(0, 3))
            .flatMap(tree),
        };
      }),
    };
    active.exampleEntry = entry;
    exampleControls.set(expand, entry);
    exampleControls.set(collapse, entry);
  }
  function exampleContext(button) {
    const active = session,
      entry = exampleControls.get(button);
    const sameNodes = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    const sourceCurrent = ({ node, parent, markup, children }) =>
      node.parentNode === parent &&
      sourceMarkup(node) === markup &&
      sameNodes([...(node.childNodes ?? [])], children);
    if (
      !entry ||
      !active ||
      entry.active !== active ||
      entry !== active.exampleEntry ||
      !valid() ||
      session !== active ||
      active.phase !== 'ready' ||
      entry.root !== dialog() ||
      !entry.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.view !== active.wordRevision ||
      entry.region !== $('unit-preview-word-results') ||
      !entry.root.contains(entry.region) ||
      entry.region.parentNode !== entry.parent ||
      !sameNodes([...entry.root.childNodes], entry.rootChildren) ||
      !sameNodes([...entry.parent.childNodes], entry.parentChildren) ||
      !sameNodes([...entry.region.childNodes], entry.regionChildren) ||
      entry.tools.parentNode !== entry.region ||
      entry.tools !== entry.region.querySelector('[data-preview-example-tools]') ||
      entry.tools.outerHTML !== entry.toolMarkup ||
      !entry.toolNodes.every(sourceCurrent) ||
      button !==
        (button?.dataset.action === 'unit-preview-expand-examples' ? entry.expand : entry.collapse) ||
      !['unit-preview-expand-examples', 'unit-preview-collapse-examples'].includes(button?.dataset.action) ||
      button.parentNode !== entry.actions ||
      entry.actions.parentNode !== entry.tools ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      active.query !== entry.query ||
      active.queryMode !== entry.queryMode ||
      entry.search.value !== entry.query ||
      entry.mode.value !== entry.queryMode ||
      entry.grid.parentNode !== entry.region ||
      entry.grid !== entry.region.querySelector('.unit-preview-word-grid') ||
      !sameNodes([...entry.grid.childNodes], entry.gridChildren) ||
      !entry.cards.every(
        ({ article, details, word, articleChildren, detailsChildren, source }) =>
          word &&
          active.model.words.find((current) => current.id === word.id) === word &&
          article.parentNode === entry.grid &&
          details.parentNode === article &&
          details === article.querySelector('.unit-preview-example') &&
          details.dataset.previewExample === word.id &&
          sameNodes([...article.childNodes], articleChildren) &&
          sameNodes([...details.childNodes], detailsChildren) &&
          source.every(sourceCurrent),
      )
    )
      return null;
    const page = getUnitPreviewPage(active.model, active.page, {
      query: active.query,
      queryMode: active.queryMode,
      viewWordIds: active.viewWordIds ?? undefined,
    });
    return page.words.length > 0 &&
      JSON.stringify(page.words.map((word) => word.id)) ===
        JSON.stringify(entry.cards.map((card) => card.word.id))
      ? entry
      : null;
  }
  function rememberMeaningControls() {
    const active = session,
      root = dialog(),
      region = $('unit-preview-word-results'),
      tools = region?.querySelector('[data-preview-meaning-tools]'),
      grid = region?.querySelector('.unit-preview-word-grid');
    active.meaningEntry = null;
    if (!tools || !grid) return;
    const tree = (node) => [
      {
        node,
        parent: node.parentNode,
        markup: sourceMarkup(node),
        text: node.textContent,
        children: [...(node.childNodes ?? [])],
      },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      active,
      root,
      rootParent: root.parentNode,
      rootChildren: [...root.childNodes],
      region,
      parent: region.parentNode,
      parentChildren: [...region.parentNode.childNodes],
      regionChildren: [...region.childNodes],
      tools,
      toolNodes: tree(tools),
      grid,
      gridChildren: [...grid.childNodes],
      search: $('unit-preview-search'),
      mode: $('unit-preview-query-mode'),
      query: active.query,
      queryMode: active.queryMode,
      page: active.page,
      view: active.wordRevision,
      viewKind: active.viewKind,
      viewWordIds: JSON.stringify(active.viewWordIds),
      projection: JSON.stringify(pageChoiceProjection(active)),
      cards: [...grid.querySelectorAll('.unit-preview-word')].map((article) => {
        const heading = article.querySelector('[data-preview-word]'),
          word = active.model.words.find((word) => word.id === heading?.dataset.previewWord),
          meaning = article.querySelector('.unit-preview-meaning'),
          actions = article.querySelector('[data-preview-meaning-actions]'),
          details = article.querySelector('.unit-preview-example');
        return {
          article,
          heading,
          word,
          meaning,
          actions,
          details,
          articleChildren: [...article.childNodes],
          detailsChildren: [...details.childNodes],
          source: [heading, meaning, ...[...details.children].slice(0, 3)].flatMap(tree),
          actionNodes: tree(actions),
        };
      }),
    };
    active.meaningEntry = entry;
    for (const button of tools.querySelectorAll('[data-preview-meaning-kind]'))
      meaningControls.set(button, { entry, kind: button.dataset.previewMeaningKind, wordId: null });
    for (const card of entry.cards)
      for (const button of card.actions.querySelectorAll('[data-preview-meaning-kind]'))
        meaningControls.set(button, {
          entry,
          kind: button.dataset.previewMeaningKind,
          wordId: card.word?.id,
        });
  }
  function meaningContext(button, action) {
    const issued = meaningControls.get(button),
      active = session,
      entry = issued?.entry;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    const sourceCurrent = ({ node, parent, markup, text, children }) =>
      node.parentNode === parent &&
      sourceMarkup(node) === markup &&
      node.textContent === text &&
      same([...(node.childNodes ?? [])], children);
    const actions = {
      'page-hide': 'unit-preview-hide-meanings',
      'page-show': 'unit-preview-show-meanings',
      'card-hide': 'unit-preview-hide-meaning',
      'card-show': 'unit-preview-show-meaning',
    };
    if (
      !issued ||
      !active ||
      !valid() ||
      session !== active ||
      entry.active !== active ||
      active.meaningEntry !== entry ||
      active.phase !== 'ready' ||
      entry.root !== dialog() ||
      !entry.root.open ||
      entry.root.parentNode !== entry.rootParent ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      !entry.root.contains(entry.region) ||
      !same([...entry.root.childNodes], entry.rootChildren) ||
      entry.region !== $('unit-preview-word-results') ||
      entry.region.parentNode !== entry.parent ||
      !same([...entry.parent.childNodes], entry.parentChildren) ||
      !same([...entry.region.childNodes], entry.regionChildren) ||
      entry.tools.parentNode !== entry.region ||
      entry.tools !== entry.region.querySelector('[data-preview-meaning-tools]') ||
      !entry.toolNodes.every(sourceCurrent) ||
      entry.grid.parentNode !== entry.region ||
      entry.grid !== entry.region.querySelector('.unit-preview-word-grid') ||
      !same([...entry.grid.childNodes], entry.gridChildren) ||
      action !== actions[issued.kind] ||
      button.dataset.action !== action ||
      button.dataset.previewMeaningKind !== issued.kind ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.view !== active.wordRevision ||
      entry.page !== active.page ||
      entry.viewKind !== active.viewKind ||
      entry.viewWordIds !== JSON.stringify(active.viewWordIds) ||
      entry.query !== active.query ||
      entry.queryMode !== active.queryMode ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      !entry.root.contains(entry.search) ||
      !entry.root.contains(entry.mode) ||
      entry.search.value !== entry.query ||
      entry.mode.value !== entry.queryMode ||
      !entry.cards.every(
        ({
          article,
          heading,
          word,
          meaning,
          actions,
          details,
          articleChildren,
          detailsChildren,
          source,
          actionNodes,
        }) =>
          word &&
          active.model.words.find((current) => current.id === word.id) === word &&
          article.parentNode === entry.grid &&
          same([...article.childNodes], articleChildren) &&
          heading.parentNode === article &&
          heading.dataset.previewWord === word.id &&
          heading.textContent === word.english &&
          meaning.parentNode === article &&
          meaning === article.querySelector('.unit-preview-meaning') &&
          meaning.id === 'unit-preview-meaning-' + word.id &&
          meaning.textContent === word.translation &&
          meaning.hidden === active.hiddenMeanings.has(word.id) &&
          actions.parentNode === article &&
          actions === article.querySelector('[data-preview-meaning-actions]') &&
          actions.dataset.previewMeaningActions === word.id &&
          details.parentNode === article &&
          details === article.querySelector('.unit-preview-example') &&
          details.dataset.previewExample === word.id &&
          same([...details.childNodes], detailsChildren) &&
          source.every(sourceCurrent) &&
          actionNodes.every(sourceCurrent),
      )
    )
      return null;
    if (issued.wordId) {
      const card = entry.cards.find((card) => card.word.id === issued.wordId);
      if (
        !card ||
        button.parentNode !== card.actions ||
        button !== card.actions.querySelector('[data-preview-meaning-kind="' + issued.kind + '"]') ||
        button.dataset.word !== issued.wordId
      )
        return null;
    } else if (
      button.parentNode?.parentNode !== entry.tools ||
      button !== entry.tools.querySelector('[data-preview-meaning-kind="' + issued.kind + '"]') ||
      Object.hasOwn(button.dataset, 'word')
    )
      return null;
    return JSON.stringify(pageChoiceProjection(active)) === entry.projection ? issued : null;
  }
  function handleMeaningAction(action, button) {
    const active = session,
      issued = meaningContext(button, action);
    if (!issued) return true;
    const operation = ++active.meaningRevision,
      hidden = issued.kind.endsWith('hide'),
      cards = issued.wordId
        ? issued.entry.cards.filter((card) => card.word.id === issued.wordId)
        : issued.entry.cards,
      state = JSON.stringify([...active.hiddenMeanings]);
    // A repeated explicit intent still supersedes an older pending action without touching nodes.
    if (cards.every((card) => card.meaning.hidden === hidden)) return true;
    const current = () =>
      session === active &&
      active.meaningRevision === operation &&
      JSON.stringify([...active.hiddenMeanings]) === state &&
      meaningContext(button, action) === issued;
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    getWordPractice?.();
    if (!current()) return true;
    for (const { word, meaning } of cards) {
      if (hidden) active.hiddenMeanings.add(word.id);
      else active.hiddenMeanings.delete(word.id);
      if (meaning.hidden !== hidden) meaning.hidden = hidden;
    }
    active.hiddenRevision++;
    active.hiddenGroup = 1;
    active.hiddenSelectionRevision++;
    refreshHiddenSelection();
    if (session !== active) return true;
    exposeVisible();
    return true;
  }
  function pageChoiceProjection(active, page = active.page) {
    return getUnitPreviewPageChoices(active.model, page, {
      query: active.query,
      queryMode: active.queryMode,
      viewWordIds: active.viewWordIds ?? undefined,
    });
  }
  function rememberPageChoice() {
    const active = session,
      root = dialog(),
      region = $('unit-preview-word-results');
    const slot = region?.querySelector('[data-preview-pagination]');
    const select = slot?.querySelector('[data-preview-page-choice]');
    active.pageChoiceEntry = null;
    if (!select) return;
    const tree = (node) => [
      { node, parent: node.parentNode, text: node.textContent, children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      active,
      root,
      rootParent: root.parentNode,
      rootChildren: [...root.childNodes],
      region,
      parent: region.parentNode,
      parentChildren: [...region.parentNode.childNodes],
      regionChildren: [...region.childNodes],
      slot,
      select,
      markup: slot.outerHTML,
      nodes: tree(slot),
      search: $('unit-preview-search'),
      mode: $('unit-preview-query-mode'),
      query: active.query,
      queryMode: active.queryMode,
      page: active.page,
      view: active.wordRevision,
      viewKind: active.viewKind,
      viewWordIds: JSON.stringify(active.viewWordIds),
      projection: JSON.stringify(pageChoiceProjection(active)),
    };
    active.pageChoiceEntry = entry;
    pageChoiceControls.set(select, entry);
  }
  function pageChoiceContext(select, submitted) {
    const active = session,
      entry = pageChoiceControls.get(select);
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    if (
      !entry ||
      !active ||
      !valid() ||
      session !== active ||
      entry.active !== active ||
      entry !== active.pageChoiceEntry ||
      active.phase !== 'ready' ||
      entry.root !== dialog() ||
      !entry.root.open ||
      entry.root.parentNode !== entry.rootParent ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      !entry.root.contains(entry.region) ||
      !same([...entry.root.childNodes], entry.rootChildren) ||
      entry.region !== $('unit-preview-word-results') ||
      entry.region.parentNode !== entry.parent ||
      !same([...entry.parent.childNodes], entry.parentChildren) ||
      !same([...entry.region.childNodes], entry.regionChildren) ||
      entry.slot.parentNode !== entry.region ||
      entry.slot !== entry.region.querySelector('[data-preview-pagination]') ||
      entry.slot.outerHTML !== entry.markup ||
      !entry.nodes.every(
        ({ node, parent, text, children }) =>
          node.parentNode === parent &&
          node.textContent === text &&
          same([...(node.childNodes ?? [])], children),
      ) ||
      select !== entry.select ||
      select.parentNode?.parentNode !== entry.slot ||
      select !== entry.slot.querySelector('[data-preview-page-choice]') ||
      select.dataset.previewProfile !== (active.owner ?? '') ||
      select.dataset.previewToken !== String(active.token) ||
      select.dataset.previewUnit !== active.id ||
      select.dataset.practiceView !== String(active.wordRevision) ||
      Object.hasOwn(select.dataset, 'action') ||
      !Object.hasOwn(select.dataset, 'previewPageChoice') ||
      select.disabled ||
      !select.isConnected ||
      !select.getClientRects().length ||
      select.value !== submitted ||
      entry.view !== active.wordRevision ||
      entry.page !== active.page ||
      entry.query !== active.query ||
      entry.queryMode !== active.queryMode ||
      entry.viewKind !== active.viewKind ||
      entry.viewWordIds !== JSON.stringify(active.viewWordIds) ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      entry.search.value !== entry.query ||
      entry.mode.value !== entry.queryMode
    )
      return null;
    return JSON.stringify(pageChoiceProjection(active)) === entry.projection &&
      pageChoiceProjection(active, submitted)?.choices.some((choice) => String(choice.page) === submitted)
      ? entry
      : null;
  }
  function handlePageChoiceInput(event) {
    const select = event.target,
      submitted = select?.value,
      active = session;
    if (event.isComposing) return true;
    const entry = pageChoiceContext(select, submitted);
    if (!entry || submitted === String(entry.page)) return true;
    const current = () => session === active && pageChoiceContext(select, submitted) === entry;
    rememberOpen();
    exposeVisible();
    if (!current()) return true;
    // Read retained state before stopping; a host callback may synchronously change the session.
    getWordPractice?.();
    if (!current()) return true;
    stop();
    if (!current()) return true;
    replaceWords(true, current, Number(submitted));
    return true;
  }
  function rememberViewReturn() {
    const active = session,
      region = $('unit-preview-word-results'),
      note = region?.querySelector('[data-preview-view-note]'),
      button = note?.querySelector('[data-action="unit-preview-view-all"]');
    active.viewReturn = button
      ? {
          active,
          region,
          note,
          button,
          view: active.wordRevision,
          markup: note.outerHTML,
          children: [...region.childNodes],
          search: $('unit-preview-search'),
          mode: $('unit-preview-query-mode'),
        }
      : null;
    if (button) viewControls.set(button, active.viewReturn);
  }
  function viewReturnContext(button) {
    const entry = viewControls.get(button),
      active = session;
    if (
      !entry ||
      !active ||
      !valid() ||
      entry !== active.viewReturn ||
      entry.active !== active ||
      !dialog()?.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.view !== active.wordRevision ||
      entry.region !== $('unit-preview-word-results') ||
      !dialog().contains(entry.region) ||
      entry.note.parentNode !== entry.region ||
      entry.note !== entry.region.querySelector('[data-preview-view-note]') ||
      entry.note.outerHTML !== entry.markup ||
      button.parentNode !== entry.note ||
      button !== entry.note.querySelector('[data-action="unit-preview-view-all"]') ||
      button.dataset.action !== 'unit-preview-view-all' ||
      !currentControl(button) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      entry.search.value !== active.query ||
      entry.mode.value !== active.queryMode ||
      entry.children.length !== entry.region.childNodes.length ||
      !entry.children.every((node, index) => node === entry.region.childNodes[index])
    )
      return null;
    return entry;
  }
  function refreshWordChecks() {
    const active = session,
      projection = active && getUnitPreviewWordChecks(active.model, getWordPractice?.());
    if (!projection || session !== active || !valid() || active.phase !== 'ready') return;
    const labels = new Map(projection.words.map((entry) => [entry.wordId, entry.label]));
    const sameNodes = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    for (const entry of active.checkEntries) {
      const { root, region, grid, article, slot, word } = entry;
      if (
        !word ||
        session !== active ||
        !valid() ||
        dialog() !== root ||
        !root.open ||
        $('unit-preview-word-results') !== region ||
        !root.contains(region) ||
        !slot.isConnected ||
        entry.revision !== active.wordRevision ||
        grid.parentNode !== region ||
        grid !== region.querySelector('.unit-preview-word-grid') ||
        article.parentNode !== grid ||
        slot.parentNode !== article ||
        slot !== article.querySelector('[data-preview-word-check]') ||
        slot.dataset.previewWordCheck !== word.id ||
        active.model.words.find((current) => current.id === word.id) !== word ||
        !sameNodes([...region.childNodes], entry.regionChildren) ||
        !sameNodes([...grid.childNodes], entry.gridChildren) ||
        !sameNodes([...article.childNodes], entry.articleChildren) ||
        !entry.cardNodes.every(
          ({ node, markup }) => node.parentNode === article && sourceMarkup(node) === markup,
        )
      )
        continue;
      const label = labels.get(word.id) ?? '';
      if (slot.textContent !== label) slot.textContent = label;
      slot.hidden = !label;
    }
  }
  function wordPracticeContext(button, allowForeground = false) {
    const issued = session?.wordPracticeEntries.get(button);
    if (
      !issued ||
      !valid() ||
      session.phase !== 'ready' ||
      (!allowForeground && globalThis.document?.getElementById('word-practice-dialog')?.open)
    )
      return null;
    const { root, region, grid, article, details, actions, word, search, queryMode, kind } = issued;
    const resolve = kind === 'word' ? resolveWordPracticeWordEntry : resolveWordPracticeExampleEntry;
    const sameNodes = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => actual[i] === node);
    if (
      typeof onPractice !== 'function' ||
      !word ||
      !root?.open ||
      !details?.open ||
      dialog() !== root ||
      !root.isConnected ||
      !button.isConnected ||
      button.disabled ||
      issued.revision !== session.wordRevision ||
      $('unit-preview-word-results') !== region ||
      !root.contains(region) ||
      region.querySelector('.unit-preview-word-grid') !== grid ||
      grid.parentNode !== region ||
      article.parentNode !== grid ||
      details.parentNode !== article ||
      actions.parentNode !== details ||
      article.querySelector('.unit-preview-example') !== details ||
      details.querySelector('[data-preview-word-practice-actions]') !== actions ||
      actions.querySelector('[data-preview-' + kind + '-practice]') !== button ||
      button.parentNode !== actions ||
      !sameNodes([...root.childNodes], issued.rootChildren) ||
      !sameNodes([...region.childNodes], issued.regionChildren) ||
      !sameNodes([...grid.childNodes], issued.gridChildren) ||
      !sameNodes([...article.childNodes], issued.articleChildren) ||
      !sameNodes([...details.childNodes], issued.detailsChildren) ||
      !sameNodes([...actions.childNodes], issued.actionChildren) ||
      actions.outerHTML !== issued.markup ||
      !sameNodes([...button.childNodes], issued.buttonChildren) ||
      issued.cardNodes.length !== 5 ||
      !issued.cardNodes.every(
        ({ node, parent, markup, children }) =>
          node.parentNode === parent &&
          sourceMarkup(node) === markup &&
          sameNodes([...node.childNodes], children),
      ) ||
      session.model.words.find((current) => current.id === word.id) !== word ||
      !getUnitPreviewPage(session.model, session.page, wordOptions()).words.some((current) =>
        Boolean(resolve(issued.selection, session.id, current)),
      ) ||
      $('unit-preview-search') !== search ||
      $('unit-preview-query-mode') !== queryMode ||
      !root.contains(search) ||
      !root.contains(queryMode) ||
      search.value !== session.query ||
      queryMode.value !== session.queryMode ||
      details.dataset.previewExample !== word.id ||
      button.dataset.action !== 'unit-preview-' + kind + '-practice' ||
      button.dataset[kind === 'word' ? 'previewWordPractice' : 'previewExamplePractice'] !== '' ||
      button.dataset.previewProfile !== (session.owner ?? '') ||
      button.dataset.previewToken !== String(session.token) ||
      button.dataset.previewUnit !== session.id ||
      button.dataset.word !== word.id ||
      button.dataset.previewReadingView !== String(session.wordRevision)
    )
      return null;
    const selection = resolve(issued.selection, session.id, word);
    return selection ? { issued, word, selection } : null;
  }
  function sentencePracticeContext(button, allowForeground = false) {
    const entry = session?.sentencePracticeEntries.get(button);
    if (
      !entry ||
      !valid() ||
      session.phase !== 'ready' ||
      !dialog()?.open ||
      (!allowForeground && globalThis.document?.getElementById('word-practice-dialog')?.open)
    )
      return null;
    const { root, details, options, select, region, word } = entry;
    const choice = session.sentenceChoices.get(word?.id) ?? 'all';
    if (
      !word ||
      !root ||
      !details?.open ||
      !options?.open ||
      !select ||
      !region ||
      button.isConnected === false ||
      button.disabled ||
      root.isConnected === false ||
      select.isConnected === false ||
      !session.readingControls.has(select) ||
      !$('unit-preview-word-results')?.contains(root) ||
      root.closest('.unit-preview-example') !== details ||
      root.querySelector('[data-reading-options]') !== options ||
      root.querySelector('[data-preview-sentence-choice]') !== select ||
      root.querySelector('[data-preview-sentence-selection]') !== region ||
      !options.contains(select) ||
      !options.contains(region) ||
      region.querySelector('[data-preview-sentence-practice]') !== button ||
      button.dataset.action !== 'unit-preview-sentence-practice' ||
      button.dataset.previewSentencePractice !== '' ||
      entry.revision !== session.wordRevision ||
      entry.sentenceView !== (session.sentenceViews.get(word.id) ?? 0) ||
      details.dataset.previewExample !== word.id ||
      select.value !== choice ||
      ![button, select].every(
        (node) =>
          node.dataset.previewProfile === (session.owner ?? '') &&
          node.dataset.previewToken === String(session.token) &&
          node.dataset.previewUnit === session.id &&
          node.dataset.word === word.id &&
          node.dataset.previewReadingView === String(session.wordRevision) &&
          node.dataset.previewSentenceView === String(entry.sentenceView),
      ) ||
      !getUnitPreviewPage(session.model, session.page, wordOptions()).words.some(
        (current) => current.id === word.id,
      )
    )
      return null;
    const selection =
      entry.selection?.choice === choice
        ? resolveWordPracticeSentenceEntry(entry.selection, session.id, word)
        : null;
    return { entry, root, word, selection };
  }
  function readingContext(node, part) {
    const root = node?.closest?.('[data-word-card-reading]');
    const details = root?.closest?.('.unit-preview-example');
    const selecting = Object.hasOwn(node?.dataset ?? {}, 'previewSentenceChoice');
    const sentence =
      part === 'sentence' || selecting || Object.hasOwn(node?.dataset ?? {}, 'previewSentenceStep');
    if (
      !valid() ||
      session.phase !== 'ready' ||
      !dialog()?.open ||
      !session.readingControls.has(node) ||
      node.isConnected === false ||
      node.disabled ||
      !root ||
      !details?.open ||
      !$('unit-preview-word-results')?.contains(node) ||
      node.dataset.previewProfile !== (session.owner ?? '') ||
      node.dataset.previewToken !== String(session.token) ||
      node.dataset.previewUnit !== session.id ||
      node.dataset.previewReadingView !== String(session.wordRevision) ||
      node.dataset.word !== details.dataset.previewExample ||
      (part && node.dataset.readingPart !== part) ||
      ((sentence || (part && part !== 'combined')) && !root.querySelector('[data-reading-options]')?.open) ||
      (sentence &&
        node.dataset.previewSentenceView !== String(session.sentenceViews.get(node.dataset.word) ?? 0)) ||
      (selecting && node !== root.querySelector('[data-preview-sentence-choice]')) ||
      globalThis.document?.getElementById('word-practice-dialog')?.open
    )
      return null;
    const word = getUnitPreviewPage(session.model, session.page, wordOptions()).words.find(
      (word) => word.id === node.dataset.word,
    );
    return word ? { root, details, word } : null;
  }
  function changeSentenceChoice(word, root, choice) {
    if (session.readingRoot === root) stop();
    session.sentenceChoices.set(word.id, choice);
    session.sentenceViews.set(word.id, (session.sentenceViews.get(word.id) ?? 0) + 1);
    const select = root.querySelector('[data-preview-sentence-choice]');
    select.dataset.previewSentenceView = String(session.sentenceViews.get(word.id));
    const parts = getWordPracticeSentenceParts(word.example);
    // Keep the native select and its options in place during a normal choice change.
    if (parts.length < 2) select.innerHTML = renderSentenceChoices(parts, 'all');
    if (select.value !== choice) select.value = choice;
    root.querySelector('[data-preview-sentence-selection]').innerHTML = renderSentenceSelection(
      word,
      wordOptions(),
    );
    rememberReadingControls();
  }
  function handleSentenceInput(event) {
    const node = event.target;
    if (globalThis.document?.getElementById('word-practice-dialog')?.open) {
      if (valid() && session.readingControls.has(node))
        node.value = session.sentenceChoices.get(node.dataset.word) ?? 'all';
      return true;
    }
    const context = readingContext(node);
    if (!context || event.isComposing) return true;
    const { word, root } = context;
    const choice = session.sentenceChoices.get(word.id) ?? 'all';
    const selected = getWordPracticeSentenceSelection(word.example, node.value);
    if (!selected) {
      if (!getWordPracticeSentenceSelection(word.example, choice)) changeSentenceChoice(word, root, 'all');
      else node.value = choice;
      return true;
    }
    if (selected.choice === choice) return true;
    const active = session,
      view = active.wordRevision,
      sentenceView = active.sentenceViews.get(word.id) ?? 0;
    rememberOpen();
    exposeVisible();
    if (
      session !== active ||
      active.wordRevision !== view ||
      (active.sentenceViews.get(word.id) ?? 0) !== sentenceView ||
      !readingContext(node)
    )
      return true;
    changeSentenceChoice(word, root, selected.choice);
    exposeVisible();
    return true;
  }
  function replaceWords(focusCount = false, canReplace = () => true, requestedPage, prepared) {
    if (!valid() || session.phase !== 'ready' || !$('unit-preview-word-results')) return false;
    const active = session,
      revision = active.wordRevision,
      options = prepared?.options ?? wordOptions();
    if (session !== active || active.wordRevision !== revision || !canReplace()) return false;
    const result = getUnitPreviewPage(active.model, requestedPage ?? active.page, options);
    options.page = result.page;
    options.pagePracticeGroup = 1;
    options.practiceToken = revision + 1;
    const words = renderUnitPreviewWords(active.model, result.page, options);
    const selection = renderUnitPreviewPracticeSelection(active.model, result.page, options);
    if (session !== active || active.wordRevision !== revision || !canReplace()) return false;
    prepared?.commit();
    active.page = result.page;
    active.pagePracticeGroup = 1;
    active.pagePracticeRevision++;
    active.wordRevision++;
    $('unit-preview-word-results').innerHTML = words;
    rememberPagePracticeControl();
    rememberReadingControls();
    if ($('unit-preview-search') && $('unit-preview-search').value !== result.query)
      $('unit-preview-search').value = result.query;
    if ($('unit-preview-query-mode') && $('unit-preview-query-mode').value !== result.queryMode)
      $('unit-preview-query-mode').value = result.queryMode;
    if ($('unit-preview-clear'))
      $('unit-preview-clear').disabled = !result.query && result.queryMode === 'words';
    if ($('unit-preview-practice-selection')) $('unit-preview-practice-selection').innerHTML = selection;
    rememberOptionsControl();
    rememberMarkedControl();
    if (session !== active || active.wordRevision !== revision + 1) return false;
    rememberSelectedViewControl();
    rememberUnrecordedViewControl();
    if (session !== active || active.wordRevision !== revision + 1) return false;
    rememberCheckedViewControl();
    if (session !== active || active.wordRevision !== revision + 1) return false;
    rememberHiddenViewControl();
    if (session !== active || active.wordRevision !== revision + 1) return false;
    refreshContinuation();
    if (session !== active || active.wordRevision !== revision + 1) return false;
    if (focusCount) {
      $('unit-preview-word-count')?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      focus($('unit-preview-word-count'));
    }
    exposeVisible();
    return true;
  }
  function hiddenProjection(active, group = active.hiddenGroup) {
    return getUnitPreviewHiddenWords(active.model, {
      hiddenMeaningWordIds: [...active.hiddenMeanings],
      group,
    });
  }
  function hiddenViewOptions(active) {
    return {
      profileId: active.owner,
      token: active.token,
      unitId: active.id,
      practiceToken: active.wordRevision,
    };
  }
  function rememberHiddenViewControl() {
    const active = session,
      root = dialog(),
      region = $('unit-preview-practice-selection'),
      slot = region?.querySelector('[data-preview-hidden-slot]');
    if (!active || active.phase !== 'ready' || !slot) return;
    active.hiddenAnchor = {
      active,
      root,
      rootParent: root.parentNode,
      rootChildren: [...root.childNodes],
      region,
      parent: region.parentNode,
      parentChildren: [...region.parentNode.childNodes],
      regionChildren: [...region.childNodes],
      slot,
      wordRegion: $('unit-preview-word-results'),
      wordChildren: [...$('unit-preview-word-results').childNodes],
      meaningEntry: active.meaningEntry,
      search: $('unit-preview-search'),
      mode: $('unit-preview-query-mode'),
      query: active.query,
      queryMode: active.queryMode,
      page: active.page,
      view: active.wordRevision,
      viewKind: active.viewKind,
      viewWordIds: JSON.stringify(active.viewWordIds),
    };
    bindHiddenViewControl(active.hiddenAnchor);
  }
  function bindHiddenViewControl(anchor) {
    const active = anchor.active,
      projection = hiddenProjection(active),
      button = anchor.slot.querySelector('[data-preview-hidden-view]');
    const select = anchor.slot.querySelector('[data-preview-hidden-group]'),
      selectionButton = anchor.slot.querySelector('[data-preview-hidden-select]'),
      groupViewButton = anchor.slot.querySelector('[data-preview-hidden-group-view]');
    const tree = (node) => [
      {
        node,
        parent: node.parentNode,
        markup: node.outerHTML,
        text: node.textContent,
        children: [...(node.childNodes ?? [])],
      },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    active.hiddenEntry = {
      anchor,
      projection,
      button,
      select,
      selectionButton,
      groupViewButton,
      nodes: tree(anchor.slot),
      revision: active.hiddenRevision,
    };
    if (button) hiddenViewControls.set(button, active.hiddenEntry);
    if (select) hiddenGroupControls.set(select, { entry: active.hiddenEntry, kind: 'group' });
    if (selectionButton)
      hiddenGroupControls.set(selectionButton, { entry: active.hiddenEntry, kind: 'select' });
    if (groupViewButton) hiddenGroupViewControls.set(groupViewButton, active.hiddenEntry);
  }
  function hiddenEntryIntact(entry) {
    const active = session,
      anchor = entry?.anchor;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    return Boolean(
      active &&
      anchor &&
      entry === active.hiddenEntry &&
      anchor === active.hiddenAnchor &&
      anchor.active === active &&
      valid() &&
      session === active &&
      active.phase === 'ready' &&
      anchor.root === dialog() &&
      anchor.root.open &&
      anchor.root.parentNode === anchor.rootParent &&
      !globalThis.document?.getElementById('word-practice-dialog')?.open &&
      same([...anchor.root.childNodes], anchor.rootChildren) &&
      anchor.region === $('unit-preview-practice-selection') &&
      anchor.root.contains(anchor.region) &&
      anchor.region.parentNode === anchor.parent &&
      same([...anchor.parent.childNodes], anchor.parentChildren) &&
      same([...anchor.region.childNodes], anchor.regionChildren) &&
      anchor.slot.parentNode === anchor.region &&
      anchor.slot === anchor.region.querySelector('[data-preview-hidden-slot]') &&
      anchor.wordRegion === $('unit-preview-word-results') &&
      same([...anchor.wordRegion.childNodes], anchor.wordChildren) &&
      anchor.meaningEntry === active.meaningEntry &&
      (!anchor.meaningEntry ||
        meaningContext(
          anchor.meaningEntry.tools.querySelector('[data-preview-meaning-kind="page-hide"]'),
          'unit-preview-hide-meanings',
        )?.entry === anchor.meaningEntry) &&
      entry.nodes.every(
        ({ node, parent, markup, text, children }) =>
          node.parentNode === parent &&
          node.outerHTML === markup &&
          node.textContent === text &&
          same([...(node.childNodes ?? [])], children),
      ) &&
      anchor.search === $('unit-preview-search') &&
      anchor.mode === $('unit-preview-query-mode') &&
      anchor.root.contains(anchor.search) &&
      anchor.root.contains(anchor.mode) &&
      anchor.query === active.query &&
      anchor.queryMode === active.queryMode &&
      anchor.search.value === anchor.query &&
      anchor.mode.value === anchor.queryMode &&
      anchor.page === active.page &&
      anchor.view === active.wordRevision &&
      anchor.viewKind === active.viewKind &&
      anchor.viewWordIds === JSON.stringify(active.viewWordIds),
    );
  }
  function hiddenViewContext(button, action) {
    const active = session,
      entry = hiddenViewControls.get(button);
    if (
      !hiddenEntryIntact(entry) ||
      action !== 'unit-preview-view-hidden' ||
      !entry.projection?.totalCount ||
      button !== entry.button ||
      button.parentNode !== entry.anchor.slot ||
      button !== entry.anchor.slot.querySelector('[data-preview-hidden-view]') ||
      button.dataset.action !== action ||
      button.dataset.previewHiddenView !== 'hidden' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.revision !== active.hiddenRevision ||
      entry.projection.groupIndex !== active.hiddenGroup ||
      (entry.select && entry.select.value !== String(entry.projection.groupIndex)) ||
      hiddenProjection(active)?.revision !== entry.projection.revision
    )
      return null;
    return entry;
  }
  function refreshHiddenSelection() {
    const active = session,
      entry = active?.hiddenEntry;
    if (!hiddenEntryIntact(entry)) return;
    const projection = hiddenProjection(active);
    if (
      !projection ||
      (entry.revision === active.hiddenRevision && projection.revision === entry.projection?.revision)
    )
      return;
    const focused = entry.anchor.slot.contains(globalThis.document?.activeElement),
      content = hiddenSelectionContent(projection, hiddenViewOptions(active));
    if (session !== active || !hiddenEntryIntact(entry)) return;
    entry.anchor.slot.innerHTML = content;
    bindHiddenViewControl(entry.anchor);
    if (focused && session === active && hiddenEntryIntact(active.hiddenEntry))
      focus(active.hiddenEntry.button || $('unit-preview-search'));
  }
  function handleHiddenViewAction(action, button) {
    const active = session,
      entry = hiddenViewContext(button, action);
    if (!entry) return true;
    const current = () => session === active && hiddenViewContext(button, action) === entry;
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    getWordPractice?.();
    if (!current()) return true;
    stop();
    if (!current()) return true;
    active.viewWordIds = entry.projection.wordIds;
    active.viewKind = 'hidden';
    active.page = 1;
    replaceWords(true);
    return true;
  }
  function hiddenGroupContext(node, input = false) {
    const active = session,
      issued = hiddenGroupControls.get(node),
      entry = issued?.entry;
    if (
      !hiddenEntryIntact(entry) ||
      !entry.projection?.groupWordIds.length ||
      issued.kind !== (input ? 'group' : 'select') ||
      entry.revision !== active.hiddenRevision ||
      entry.projection.groupIndex !== active.hiddenGroup ||
      hiddenProjection(active)?.revision !== entry.projection.revision ||
      node !== (input ? entry.select : entry.selectionButton) ||
      node.parentNode !== entry.anchor.slot ||
      node !==
        entry.anchor.slot.querySelector(
          input ? '[data-preview-hidden-group]' : '[data-preview-hidden-select]',
        ) ||
      node.dataset.previewProfile !== (active.owner ?? '') ||
      node.dataset.previewToken !== String(active.token) ||
      node.dataset.previewUnit !== active.id ||
      node.dataset.practiceView !== String(active.wordRevision) ||
      node.disabled ||
      !node.isConnected ||
      !node.getClientRects().length ||
      (input
        ? node.dataset.previewHiddenGroup !== 'group' || Object.hasOwn(node.dataset, 'action')
        : node.dataset.previewHiddenSelect !== 'select' ||
          node.dataset.action !== 'unit-preview-select-hidden' ||
          (entry.select && entry.select.value !== String(entry.projection.groupIndex)))
    )
      return null;
    return entry;
  }
  function handleHiddenGroupInput(event) {
    const node = event.target,
      active = session,
      entry = hiddenGroupContext(node, true);
    if (!entry || event.isComposing) return true;
    const operation = ++active.hiddenSelectionRevision,
      meaningRevision = active.meaningRevision,
      submitted = node.value,
      projection = hiddenProjection(active, submitted);
    const current = () =>
      session === active &&
      active.hiddenSelectionRevision === operation &&
      active.meaningRevision === meaningRevision &&
      hiddenGroupContext(node, true) === entry &&
      node.value === submitted;
    if (!projection) {
      if (current()) node.value = String(entry.projection.groupIndex);
      return true;
    }
    if (projection.groupIndex === entry.projection.groupIndex) return true;
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    getWordPractice?.();
    if (!current()) return true;
    const focused = globalThis.document?.activeElement === node,
      content = hiddenSelectionContent(projection, hiddenViewOptions(active));
    if (!current()) return true;
    active.hiddenGroup = projection.groupIndex;
    entry.anchor.slot.innerHTML = content;
    bindHiddenViewControl(entry.anchor);
    if (focused && session === active && hiddenEntryIntact(active.hiddenEntry))
      focus(active.hiddenEntry.select);
    return true;
  }
  function handleHiddenSelectionAction(action, button) {
    const active = session,
      entry = hiddenGroupContext(button);
    if (!entry || action !== 'unit-preview-select-hidden') return true;
    const operation = ++active.hiddenSelectionRevision,
      meaningRevision = active.meaningRevision;
    const current = () =>
      session === active &&
      active.hiddenSelectionRevision === operation &&
      active.meaningRevision === meaningRevision &&
      hiddenGroupContext(button) === entry;
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    getWordPractice?.();
    if (!current()) return true;
    stop();
    if (!current()) return true;
    active.selected = new Set(entry.projection.groupWordIds);
    replaceWords();
    if (session === active && valid()) focus($('unit-preview-practice'));
    return true;
  }
  function hiddenGroupViewContext(button, action) {
    const active = session,
      entry = hiddenGroupViewControls.get(button);
    if (
      !hiddenEntryIntact(entry) ||
      action !== 'unit-preview-view-hidden-group' ||
      !entry.projection?.groupWordIds.length ||
      button !== entry.groupViewButton ||
      button.parentNode !== entry.anchor.slot ||
      button !== entry.anchor.slot.querySelector('[data-preview-hidden-group-view]') ||
      button.dataset.action !== action ||
      button.dataset.previewHiddenGroupView !== 'group-view' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.revision !== active.hiddenRevision ||
      entry.projection.groupIndex !== active.hiddenGroup ||
      (entry.select && entry.select.value !== String(entry.projection.groupIndex)) ||
      hiddenProjection(active)?.revision !== entry.projection.revision
    )
      return null;
    return entry;
  }
  function handleHiddenGroupViewAction(action, button) {
    const active = session,
      entry = hiddenGroupViewContext(button, action);
    if (!entry) return true;
    const operation = ++active.hiddenSelectionRevision,
      meaningRevision = active.meaningRevision;
    const current = () =>
      session === active &&
      active.hiddenSelectionRevision === operation &&
      active.meaningRevision === meaningRevision &&
      hiddenGroupViewContext(button, action) === entry;
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    getWordPractice?.();
    if (!current()) return true;
    stop();
    if (!current()) return true;
    const options = wordOptions();
    if (!current()) return true;
    options.viewWordIds = entry.projection.groupWordIds;
    options.viewKind = 'hidden-group';
    replaceWords(true, current, 1, {
      options,
      commit: () => {
        active.viewWordIds = entry.projection.groupWordIds;
        active.viewKind = 'hidden-group';
      },
    });
    return true;
  }
  function rememberSelectedViewControl() {
    const active = session;
    if (!active) return;
    active.selectedViewEntry = null;
    const root = dialog(),
      region = $('unit-preview-practice-selection'),
      selection = region?.querySelector('.unit-preview-selection'),
      actions = selection?.querySelector('.unit-preview-selection-actions'),
      button = actions?.querySelector('[data-action="unit-preview-view-selected"]'),
      selectedRevision = JSON.stringify([...active.selected]),
      targets = getUnitPreviewPracticeTargets(active.model, active.page, {
        selectedWordIds: [...active.selected],
      });
    if (active.phase !== 'ready' || !button || !targets.valid || !targets.selected) return;
    const tree = (node) => [
      { node, parent: node.parentNode, children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      active,
      root,
      rootChildren: [...root.childNodes],
      region,
      regionParent: region.parentNode,
      parentChildren: [...region.parentNode.childNodes],
      regionChildren: [...region.childNodes],
      selection,
      markup: selection.outerHTML,
      nodes: tree(selection),
      actions,
      button,
      search: $('unit-preview-search'),
      mode: $('unit-preview-query-mode'),
      query: active.query,
      queryMode: active.queryMode,
      view: active.wordRevision,
      selectedRevision,
      wordIds: targets.wordIds,
    };
    active.selectedViewEntry = entry;
    selectedViewControls.set(button, entry);
  }
  function selectedViewContext(button) {
    const active = session,
      entry = selectedViewControls.get(button);
    const sameNodes = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    if (
      !entry ||
      !active ||
      entry.active !== active ||
      entry !== active.selectedViewEntry ||
      !valid() ||
      session !== active ||
      active.phase !== 'ready' ||
      entry.root !== dialog() ||
      !entry.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.view !== active.wordRevision ||
      entry.selectedRevision !== JSON.stringify([...active.selected]) ||
      entry.region !== $('unit-preview-practice-selection') ||
      !entry.root.contains(entry.region) ||
      entry.region.parentNode !== entry.regionParent ||
      !sameNodes([...entry.root.childNodes], entry.rootChildren) ||
      !sameNodes([...entry.regionParent.childNodes], entry.parentChildren) ||
      !sameNodes([...entry.region.childNodes], entry.regionChildren) ||
      entry.selection.parentNode !== entry.region ||
      entry.selection !== entry.region.querySelector('.unit-preview-selection') ||
      entry.selection.outerHTML !== entry.markup ||
      !entry.nodes.every(
        ({ node, parent, children }) =>
          node.parentNode === parent && sameNodes([...(node.childNodes ?? [])], children),
      ) ||
      entry.actions.parentNode !== entry.selection ||
      button !== entry.button ||
      button.parentNode !== entry.actions ||
      button !== entry.actions.querySelector('[data-action="unit-preview-view-selected"]') ||
      button.dataset.action !== 'unit-preview-view-selected' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      entry.query !== active.query ||
      entry.queryMode !== active.queryMode ||
      entry.search.value !== entry.query ||
      entry.mode.value !== entry.queryMode
    )
      return null;
    const targets = getUnitPreviewPracticeTargets(active.model, active.page, {
      selectedWordIds: [...active.selected],
    });
    return targets.valid &&
      targets.selected &&
      JSON.stringify(targets.wordIds) === JSON.stringify(entry.wordIds)
      ? entry
      : null;
  }
  function rememberCheckedViewControl(rebuilt = true) {
    const active = session;
    if (!active || active.phase !== 'ready') return;
    if (rebuilt) {
      const root = dialog(),
        region = $('unit-preview-practice-selection'),
        slot = region?.querySelector('[data-preview-checked-slot]');
      active.checkedAnchor = slot
        ? {
            active,
            root,
            rootParent: root.parentNode,
            rootChildren: [...root.childNodes],
            region,
            regionParent: region.parentNode,
            parentChildren: [...region.parentNode.childNodes],
            regionChildren: [...region.childNodes],
            slot,
            search: $('unit-preview-search'),
            mode: $('unit-preview-query-mode'),
            query: active.query,
            queryMode: active.queryMode,
            view: active.wordRevision,
          }
        : null;
    }
    active.checkedEntry = null;
    const anchor = active.checkedAnchor,
      projection = getUnitPreviewSelfCheckedWords(active.model, getWordPractice?.(), {
        group: active.checkedGroup,
      });
    if (!anchor || session !== active || !projection || !checkedAnchorContext(anchor)) return;
    const tree = (node) => [
      { node, parent: node.parentNode, children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      kind: 'checked',
      anchor,
      projection,
      markup: anchor.slot.outerHTML,
      nodes: tree(anchor.slot),
      button: anchor.slot.querySelector('[data-action="unit-preview-view-checked"]'),
      select: anchor.slot.querySelector('[data-preview-checked-group]'),
      selectionButton: anchor.slot.querySelector('[data-action="unit-preview-select-checked"]'),
      groupViewButton: anchor.slot.querySelector('[data-preview-checked-group-view]'),
    };
    active.checkedEntry = entry;
    if (entry.button) checkedViewControls.set(entry.button, entry);
    if (entry.select) checkedSelectionControls.set(entry.select, entry);
    if (entry.selectionButton) checkedSelectionControls.set(entry.selectionButton, entry);
    if (entry.groupViewButton)
      checkedGroupViewControls.set(entry.groupViewButton, {
        entry,
        wordRegion: $('unit-preview-word-results'),
        wordChildren: [...$('unit-preview-word-results').childNodes],
        meaningEntry: active.meaningEntry,
        page: active.page,
        viewKind: active.viewKind,
        viewWordIds: JSON.stringify(active.viewWordIds),
      });
  }
  function checkedAnchorContext(anchor) {
    const active = session;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    return Boolean(
      anchor &&
      active &&
      anchor === active.checkedAnchor &&
      anchor.active === active &&
      valid() &&
      session === active &&
      active.phase === 'ready' &&
      anchor.view === active.wordRevision &&
      anchor.root === dialog() &&
      anchor.root.parentNode === anchor.rootParent &&
      anchor.root.contains(anchor.region) &&
      same([...anchor.root.childNodes], anchor.rootChildren) &&
      anchor.region === $('unit-preview-practice-selection') &&
      anchor.region.parentNode === anchor.regionParent &&
      same([...anchor.regionParent.childNodes], anchor.parentChildren) &&
      same([...anchor.region.childNodes], anchor.regionChildren) &&
      anchor.slot.parentNode === anchor.region &&
      anchor.slot === anchor.region.querySelector('[data-preview-checked-slot]') &&
      anchor.search === $('unit-preview-search') &&
      anchor.mode === $('unit-preview-query-mode') &&
      anchor.query === active.query &&
      anchor.queryMode === active.queryMode,
    );
  }
  function checkedEntryIntact(entry) {
    return Boolean(
      entry?.kind === 'checked' &&
      entry === session?.checkedEntry &&
      checkedAnchorContext(entry.anchor) &&
      entry.anchor.slot.outerHTML === entry.markup &&
      entry.nodes.every(
        ({ node, parent, children }) =>
          node.parentNode === parent &&
          children.length === (node.childNodes?.length ?? 0) &&
          children.every((child, index) => child === node.childNodes[index]),
      ),
    );
  }
  function checkedButtonIntact(entry, button) {
    const active = session,
      anchor = entry?.anchor;
    return Boolean(
      checkedEntryIntact(entry) &&
      anchor.root.open &&
      !globalThis.document?.getElementById('word-practice-dialog')?.open &&
      entry.button === button &&
      button.parentNode === anchor.slot &&
      button === anchor.slot.querySelector('[data-action="unit-preview-view-checked"]') &&
      button.dataset.action === 'unit-preview-view-checked' &&
      button.dataset.previewProfile === (active.owner ?? '') &&
      button.dataset.previewToken === String(active.token) &&
      button.dataset.previewUnit === active.id &&
      button.dataset.practiceView === String(active.wordRevision) &&
      !button.disabled &&
      button.isConnected &&
      button.getClientRects().length &&
      anchor.search.value === anchor.query &&
      anchor.mode.value === anchor.queryMode &&
      (!entry.select || entry.select.value === String(entry.projection.groupIndex)),
    );
  }
  function checkedViewContext(button) {
    const active = session,
      entry = checkedViewControls.get(button);
    if (!checkedButtonIntact(entry, button)) return null;
    const projection = getUnitPreviewSelfCheckedWords(active.model, getWordPractice?.());
    return session === active &&
      checkedButtonIntact(entry, button) &&
      projection?.totalCount > 0 &&
      projection.revision === entry.projection.revision &&
      JSON.stringify(projection.wordIds) === JSON.stringify(entry.projection.wordIds)
      ? entry
      : null;
  }
  function checkedSelectionNodeIntact(entry, node, selecting = false) {
    const active = session,
      anchor = entry?.anchor,
      button = entry?.selectionButton;
    if (
      !checkedEntryIntact(entry) ||
      !anchor.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      node !== (selecting ? entry.select : button) ||
      !button ||
      button.parentNode !== anchor.slot ||
      button !== anchor.slot.querySelector('[data-action="unit-preview-select-checked"]') ||
      button.dataset.action !== 'unit-preview-select-checked' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      node.disabled ||
      !node.isConnected ||
      !node.getClientRects().length ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      (entry.select &&
        (entry.select.parentNode !== anchor.slot ||
          entry.select !== anchor.slot.querySelector('[data-preview-checked-group]') ||
          entry.select.dataset.previewProfile !== (active.owner ?? '') ||
          entry.select.dataset.previewToken !== String(active.token) ||
          entry.select.dataset.previewUnit !== active.id ||
          entry.select.dataset.practiceView !== String(active.wordRevision) ||
          (!selecting && entry.select.value !== String(entry.projection.groupIndex)))) ||
      anchor.search.value !== anchor.query ||
      anchor.mode.value !== anchor.queryMode ||
      active.checkedGroup !== entry.projection.groupIndex
    )
      return false;
    return true;
  }
  function checkedSelectionContext(node, selecting = false) {
    const active = session,
      entry = checkedSelectionControls.get(node);
    if (!checkedSelectionNodeIntact(entry, node, selecting)) return null;
    const anchor = entry.anchor;
    const projection = getUnitPreviewSelfCheckedWords(active.model, getWordPractice?.(), {
      group: active.checkedGroup,
    });
    return session === active &&
      checkedSelectionNodeIntact(entry, node, selecting) &&
      projection?.groupWordIds.length > 0 &&
      anchor.search.value === anchor.query &&
      anchor.mode.value === anchor.queryMode &&
      active.checkedGroup === entry.projection.groupIndex &&
      (selecting || !entry.select || entry.select.value === String(entry.projection.groupIndex)) &&
      projection.groupWordIds.length <= 3 &&
      projection.revision === entry.projection.revision &&
      projection.groupIndex === entry.projection.groupIndex &&
      JSON.stringify(projection.groupWordIds) === JSON.stringify(entry.projection.groupWordIds)
      ? entry
      : null;
  }
  function handleCheckedGroupInput(event) {
    const node = event.target,
      entry = checkedSelectionContext(node, true),
      active = session;
    if (!entry || event.isComposing) return true;
    active.checkedSelectionRevision++;
    const projection = getUnitPreviewSelfCheckedWords(active.model, getWordPractice?.(), {
      group: node.value,
    });
    if (session !== active || checkedSelectionContext(node, true) !== entry) return true;
    if (!projection || projection.revision !== entry.projection.revision) {
      node.value = String(entry.projection.groupIndex);
      return true;
    }
    if (projection.groupIndex === entry.projection.groupIndex) return true;
    const focused = node === globalThis.document?.activeElement,
      content = checkedSelectionContent(projection, wordOptions());
    if (
      session !== active ||
      checkedSelectionContext(node, true) !== entry ||
      node.value !== String(projection.groupIndex)
    )
      return true;
    active.checkedGroup = projection.groupIndex;
    entry.anchor.slot.innerHTML = content;
    rememberCheckedViewControl(false);
    if (focused && session === active && valid())
      focus(active.checkedEntry?.select || active.checkedEntry?.selectionButton);
    return true;
  }
  function refreshCheckedSelection() {
    const active = session,
      entry = active?.checkedEntry;
    if (!checkedEntryIntact(entry)) return;
    const projection = getUnitPreviewSelfCheckedWords(active.model, getWordPractice?.());
    if (
      session !== active ||
      !checkedEntryIntact(entry) ||
      !projection ||
      projection.revision === entry.projection.revision
    )
      return;
    active.checkedGroup = 1;
    const slot = entry.anchor.slot,
      content = checkedSelectionContent(projection, wordOptions()),
      focused = slot.contains(globalThis.document?.activeElement),
      groupFocused = entry.select === globalThis.document?.activeElement,
      selectionFocused = entry.selectionButton === globalThis.document?.activeElement,
      groupViewFocused = entry.groupViewButton === globalThis.document?.activeElement;
    if (session !== active || !checkedEntryIntact(entry)) return;
    if (slot.innerHTML !== content) slot.innerHTML = content;
    rememberCheckedViewControl(false);
    if (
      focused &&
      session === active &&
      valid() &&
      !globalThis.document?.getElementById('word-practice-dialog')?.open
    )
      focus(
        (groupFocused && active.checkedEntry?.select) ||
          (selectionFocused && active.checkedEntry?.selectionButton) ||
          (groupViewFocused && active.checkedEntry?.groupViewButton) ||
          active.checkedEntry?.button ||
          $('unit-preview-search'),
      );
  }
  function checkedGroupViewContext(button, action) {
    const active = session,
      issued = checkedGroupViewControls.get(button),
      entry = issued?.entry,
      anchor = entry?.anchor;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    if (
      !checkedEntryIntact(entry) ||
      action !== 'unit-preview-view-checked-group' ||
      !anchor.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      button !== entry.groupViewButton ||
      button.parentNode !== anchor.slot ||
      button !== anchor.slot.querySelector('[data-preview-checked-group-view]') ||
      button.dataset.action !== action ||
      button.dataset.previewCheckedGroupView !== 'group-view' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      anchor.search.value !== anchor.query ||
      anchor.mode.value !== anchor.queryMode ||
      active.checkedGroup !== entry.projection.groupIndex ||
      (entry.select && entry.select.value !== String(entry.projection.groupIndex)) ||
      !entry.projection.groupWordIds.length ||
      entry.projection.groupWordIds.length > 3 ||
      issued.page !== active.page ||
      issued.viewKind !== active.viewKind ||
      issued.viewWordIds !== JSON.stringify(active.viewWordIds) ||
      issued.wordRegion !== $('unit-preview-word-results') ||
      !same([...issued.wordRegion.childNodes], issued.wordChildren) ||
      issued.meaningEntry !== active.meaningEntry ||
      (issued.meaningEntry &&
        meaningContext(
          issued.meaningEntry.tools.querySelector('[data-preview-meaning-kind="page-hide"]'),
          'unit-preview-hide-meanings',
        )?.entry !== issued.meaningEntry)
    )
      return null;
    return entry;
  }
  function handleCheckedGroupViewAction(action, button) {
    const active = session,
      entry = checkedGroupViewContext(button, action);
    if (!entry) return true;
    const operation = ++active.checkedSelectionRevision,
      meaningRevision = active.meaningRevision;
    const current = () =>
      session === active &&
      active.checkedSelectionRevision === operation &&
      active.meaningRevision === meaningRevision &&
      checkedGroupViewContext(button, action) === entry;
    const matches = (practice) => {
      const projection = getUnitPreviewSelfCheckedWords(active.model, practice, {
        group: active.checkedGroup,
      });
      return (
        projection?.revision === entry.projection.revision &&
        projection.groupIndex === entry.projection.groupIndex &&
        JSON.stringify(projection.groupWordIds) === JSON.stringify(entry.projection.groupWordIds)
      );
    };
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    const practice = getWordPractice?.();
    if (!current() || !matches(practice)) return true;
    stop();
    if (!current()) return true;
    const options = wordOptions();
    if (!current() || !matches(options.wordPractice)) return true;
    options.viewWordIds = entry.projection.groupWordIds;
    options.viewKind = 'checked-group';
    replaceWords(true, current, 1, {
      options,
      commit: () => {
        active.viewWordIds = entry.projection.groupWordIds;
        active.viewKind = 'checked-group';
      },
    });
    return true;
  }
  function rememberUnrecordedViewControl(rebuilt = true) {
    const active = session;
    if (!active || active.phase !== 'ready') return;
    if (rebuilt) {
      const root = dialog(),
        region = $('unit-preview-practice-selection'),
        slot = region?.querySelector('[data-preview-unrecorded-slot]');
      active.unrecordedAnchor = slot
        ? {
            active,
            root,
            rootParent: root.parentNode,
            rootChildren: [...root.childNodes],
            region,
            regionParent: region.parentNode,
            parentChildren: [...region.parentNode.childNodes],
            regionChildren: [...region.childNodes],
            slot,
            search: $('unit-preview-search'),
            mode: $('unit-preview-query-mode'),
            query: active.query,
            queryMode: active.queryMode,
            view: active.wordRevision,
          }
        : null;
    }
    active.unrecordedEntry = null;
    const anchor = active.unrecordedAnchor,
      projection = getUnitPreviewUnrecordedWords(active.model, getWordPractice?.(), {
        group: active.unrecordedGroup,
      });
    if (!anchor || session !== active || !projection || !unrecordedAnchorContext(anchor)) return;
    const tree = (node) => [
      { node, parent: node.parentNode, children: [...(node.childNodes ?? [])] },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    const entry = {
      anchor,
      projection,
      markup: anchor.slot.outerHTML,
      nodes: tree(anchor.slot),
      button: anchor.slot.querySelector('[data-action="unit-preview-view-unrecorded"]'),
      select: anchor.slot.querySelector('[data-preview-unrecorded-group]'),
      selectionButton: anchor.slot.querySelector('[data-action="unit-preview-select-unrecorded"]'),
      groupViewButton: anchor.slot.querySelector('[data-preview-unrecorded-group-view]'),
    };
    active.unrecordedEntry = entry;
    if (entry.button) unrecordedViewControls.set(entry.button, entry);
    if (entry.select) unrecordedSelectionControls.set(entry.select, entry);
    if (entry.selectionButton) unrecordedSelectionControls.set(entry.selectionButton, entry);
    if (entry.groupViewButton)
      unrecordedGroupViewControls.set(entry.groupViewButton, {
        entry,
        wordRegion: $('unit-preview-word-results'),
        wordChildren: [...$('unit-preview-word-results').childNodes],
        meaningEntry: active.meaningEntry,
        page: active.page,
        viewKind: active.viewKind,
        viewWordIds: JSON.stringify(active.viewWordIds),
      });
  }
  function unrecordedAnchorContext(anchor) {
    const active = session;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    return Boolean(
      anchor &&
      active &&
      anchor === active.unrecordedAnchor &&
      anchor.active === active &&
      valid() &&
      session === active &&
      active.phase === 'ready' &&
      anchor.view === active.wordRevision &&
      anchor.root === dialog() &&
      anchor.root.parentNode === anchor.rootParent &&
      anchor.root.contains(anchor.region) &&
      same([...anchor.root.childNodes], anchor.rootChildren) &&
      anchor.region === $('unit-preview-practice-selection') &&
      anchor.region.parentNode === anchor.regionParent &&
      same([...anchor.regionParent.childNodes], anchor.parentChildren) &&
      same([...anchor.region.childNodes], anchor.regionChildren) &&
      anchor.slot.parentNode === anchor.region &&
      anchor.slot === anchor.region.querySelector('[data-preview-unrecorded-slot]') &&
      anchor.search === $('unit-preview-search') &&
      anchor.mode === $('unit-preview-query-mode') &&
      anchor.query === active.query &&
      anchor.queryMode === active.queryMode,
    );
  }
  function unrecordedEntryIntact(entry) {
    return Boolean(
      entry &&
      entry === session?.unrecordedEntry &&
      unrecordedAnchorContext(entry.anchor) &&
      entry.anchor.slot.outerHTML === entry.markup &&
      entry.nodes.every(
        ({ node, parent, children }) =>
          node.parentNode === parent &&
          children.length === (node.childNodes?.length ?? 0) &&
          children.every((child, index) => child === node.childNodes[index]),
      ),
    );
  }
  function unrecordedViewContext(button) {
    const active = session,
      entry = unrecordedViewControls.get(button),
      anchor = entry?.anchor;
    if (
      !unrecordedEntryIntact(entry) ||
      !anchor.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.button !== button ||
      button.parentNode !== anchor.slot ||
      button !== anchor.slot.querySelector('[data-action="unit-preview-view-unrecorded"]') ||
      button.dataset.action !== 'unit-preview-view-unrecorded' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      anchor.search.value !== anchor.query ||
      anchor.mode.value !== anchor.queryMode ||
      (entry.select && entry.select.value !== String(entry.projection.groupIndex))
    )
      return null;
    const projection = getUnitPreviewUnrecordedWords(active.model, getWordPractice?.());
    return session === active &&
      unrecordedEntryIntact(entry) &&
      projection?.totalCount > 0 &&
      anchor.search.value === anchor.query &&
      anchor.mode.value === anchor.queryMode &&
      (!entry.select || entry.select.value === String(entry.projection.groupIndex)) &&
      projection.revision === entry.projection.revision &&
      JSON.stringify(projection.wordIds) === JSON.stringify(entry.projection.wordIds)
      ? entry
      : null;
  }
  function unrecordedSelectionContext(node, selecting = false) {
    const active = session,
      entry = unrecordedSelectionControls.get(node),
      anchor = entry?.anchor,
      button = entry?.selectionButton;
    if (
      !unrecordedEntryIntact(entry) ||
      !anchor.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      node !== (selecting ? entry.select : button) ||
      !button ||
      button.parentNode !== anchor.slot ||
      button !== anchor.slot.querySelector('[data-action="unit-preview-select-unrecorded"]') ||
      button.dataset.action !== 'unit-preview-select-unrecorded' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      node.disabled ||
      !node.isConnected ||
      !node.getClientRects().length ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      (entry.select &&
        (entry.select.parentNode !== anchor.slot ||
          entry.select !== anchor.slot.querySelector('[data-preview-unrecorded-group]') ||
          entry.select.dataset.previewProfile !== (active.owner ?? '') ||
          entry.select.dataset.previewToken !== String(active.token) ||
          entry.select.dataset.previewUnit !== active.id ||
          entry.select.dataset.practiceView !== String(active.wordRevision) ||
          (!selecting && entry.select.value !== String(entry.projection.groupIndex)))) ||
      anchor.search.value !== anchor.query ||
      anchor.mode.value !== anchor.queryMode ||
      active.unrecordedGroup !== entry.projection.groupIndex
    )
      return null;
    const projection = getUnitPreviewUnrecordedWords(active.model, getWordPractice?.(), {
      group: active.unrecordedGroup,
    });
    return session === active &&
      unrecordedEntryIntact(entry) &&
      projection?.groupWordIds.length > 0 &&
      anchor.search.value === anchor.query &&
      anchor.mode.value === anchor.queryMode &&
      active.unrecordedGroup === entry.projection.groupIndex &&
      (selecting || !entry.select || entry.select.value === String(entry.projection.groupIndex)) &&
      projection.groupWordIds.length <= 3 &&
      projection.revision === entry.projection.revision &&
      projection.groupIndex === entry.projection.groupIndex &&
      JSON.stringify(projection.groupWordIds) === JSON.stringify(entry.projection.groupWordIds)
      ? entry
      : null;
  }
  function handleUnrecordedGroupInput(event) {
    const node = event.target,
      entry = unrecordedSelectionContext(node, true),
      active = session;
    if (!entry || event.isComposing) return true;
    active.unrecordedSelectionRevision++;
    const projection = getUnitPreviewUnrecordedWords(active.model, getWordPractice?.(), {
      group: node.value,
    });
    if (session !== active || unrecordedSelectionContext(node, true) !== entry) return true;
    if (!projection || projection.revision !== entry.projection.revision) {
      node.value = String(entry.projection.groupIndex);
      return true;
    }
    if (projection.groupIndex === entry.projection.groupIndex) return true;
    const focused = node === globalThis.document?.activeElement,
      content = unrecordedSelectionContent(projection, wordOptions());
    if (
      session !== active ||
      unrecordedSelectionContext(node, true) !== entry ||
      node.value !== String(projection.groupIndex)
    )
      return true;
    active.unrecordedGroup = projection.groupIndex;
    entry.anchor.slot.innerHTML = content;
    rememberUnrecordedViewControl(false);
    if (focused && session === active && valid())
      focus(active.unrecordedEntry?.select || active.unrecordedEntry?.selectionButton);
    return true;
  }
  function refreshUnrecordedSelection() {
    const active = session,
      entry = active?.unrecordedEntry;
    if (!unrecordedEntryIntact(entry)) return;
    const projection = getUnitPreviewUnrecordedWords(active.model, getWordPractice?.());
    if (session !== active || !unrecordedEntryIntact(entry) || !projection) return;
    if (projection.revision === entry.projection.revision) return;
    active.unrecordedGroup = 1;
    const slot = entry.anchor.slot,
      content = unrecordedSelectionContent(projection, wordOptions()),
      focused = slot.contains(globalThis.document?.activeElement),
      groupFocused = entry.select === globalThis.document?.activeElement,
      selectionFocused = entry.selectionButton === globalThis.document?.activeElement,
      groupViewFocused = entry.groupViewButton === globalThis.document?.activeElement;
    if (session !== active || !unrecordedEntryIntact(entry)) return;
    if (slot.innerHTML !== content) slot.innerHTML = content;
    rememberUnrecordedViewControl(false);
    if (
      focused &&
      session === active &&
      valid() &&
      !globalThis.document?.getElementById('word-practice-dialog')?.open
    )
      focus(
        (groupFocused && active.unrecordedEntry?.select) ||
          (selectionFocused && active.unrecordedEntry?.selectionButton) ||
          (groupViewFocused && active.unrecordedEntry?.groupViewButton) ||
          active.unrecordedEntry?.button ||
          $('unit-preview-search'),
      );
  }
  function unrecordedGroupViewContext(button, action) {
    const active = session,
      issued = unrecordedGroupViewControls.get(button),
      entry = issued?.entry,
      anchor = entry?.anchor;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    if (
      !unrecordedEntryIntact(entry) ||
      action !== 'unit-preview-view-unrecorded-group' ||
      !anchor.root.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      button !== entry.groupViewButton ||
      button.parentNode !== anchor.slot ||
      button !== anchor.slot.querySelector('[data-preview-unrecorded-group-view]') ||
      button.dataset.action !== action ||
      button.dataset.previewUnrecordedGroupView !== 'group-view' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      anchor.search.value !== anchor.query ||
      anchor.mode.value !== anchor.queryMode ||
      active.unrecordedGroup !== entry.projection.groupIndex ||
      (entry.select && entry.select.value !== String(entry.projection.groupIndex)) ||
      !entry.projection.groupWordIds.length ||
      entry.projection.groupWordIds.length > 3 ||
      issued.page !== active.page ||
      issued.viewKind !== active.viewKind ||
      issued.viewWordIds !== JSON.stringify(active.viewWordIds) ||
      issued.wordRegion !== $('unit-preview-word-results') ||
      !same([...issued.wordRegion.childNodes], issued.wordChildren) ||
      issued.meaningEntry !== active.meaningEntry ||
      (issued.meaningEntry &&
        meaningContext(
          issued.meaningEntry.tools.querySelector('[data-preview-meaning-kind="page-hide"]'),
          'unit-preview-hide-meanings',
        )?.entry !== issued.meaningEntry)
    )
      return null;
    return entry;
  }
  function handleUnrecordedGroupViewAction(action, button) {
    const active = session,
      entry = unrecordedGroupViewContext(button, action);
    if (!entry) return true;
    const operation = ++active.unrecordedSelectionRevision,
      meaningRevision = active.meaningRevision;
    const current = () =>
      session === active &&
      active.unrecordedSelectionRevision === operation &&
      active.meaningRevision === meaningRevision &&
      unrecordedGroupViewContext(button, action) === entry;
    const matches = (practice) => {
      const projection = getUnitPreviewUnrecordedWords(active.model, practice, {
        group: active.unrecordedGroup,
      });
      return (
        projection?.revision === entry.projection.revision &&
        projection.groupIndex === entry.projection.groupIndex &&
        JSON.stringify(projection.groupWordIds) === JSON.stringify(entry.projection.groupWordIds)
      );
    };
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    const practice = getWordPractice?.();
    if (!current() || !matches(practice)) return true;
    stop();
    if (!current()) return true;
    const options = wordOptions();
    if (!current() || !matches(options.wordPractice)) return true;
    options.viewWordIds = entry.projection.groupWordIds;
    options.viewKind = 'unrecorded-group';
    replaceWords(true, current, 1, {
      options,
      commit: () => {
        active.viewWordIds = entry.projection.groupWordIds;
        active.viewKind = 'unrecorded-group';
      },
    });
    return true;
  }
  function rememberMarkedControl(rebuilt = true) {
    if (!session) return;
    session.markedEntry = null;
    if (rebuilt) {
      session.markedRegion = $('unit-preview-practice-selection');
      session.markedRegionParent = session.markedRegion?.parentElement;
      session.markedSlot = session.markedRegion?.querySelector('[data-preview-marked-slot]');
      session.markedSearch = $('unit-preview-search');
      session.markedMode = $('unit-preview-query-mode');
    }
    const region = session.markedRegion,
      slot = session.markedSlot,
      root = slot?.querySelector('[data-preview-marked-selection]'),
      button = root?.querySelector('[data-action="unit-preview-select-marked"]'),
      options = wordOptions(),
      marked =
        session.model &&
        getUnitPreviewMarkedWords(session.model, options.wordPractice, { group: options.markedGroup }),
      targets = getUnitPreviewPracticeTargets(session.model, session.page, options),
      query = getUnitPreviewPage(session.model, session.page, options);
    if (
      !root ||
      !button ||
      !marked?.wordIds.length ||
      root.innerHTML !== markedSelectionContent(marked, targets, options)
    )
      return;
    const entry = {
      active: session,
      view: session.wordRevision,
      marked,
      region,
      slot,
      search: session.markedSearch,
      mode: session.markedMode,
      query: query.query,
      queryMode: query.queryMode,
      root,
      markup: root.innerHTML,
      button,
      buttonMarkup: button.innerHTML,
      viewButton: root.querySelector('[data-action="unit-preview-view-marked"]'),
      groupViewButton: root.querySelector('[data-preview-marked-group-view]'),
      select: root.querySelector('[data-preview-marked-group]'),
    };
    session.markedEntry = entry;
    markedControls.set(button, entry);
    if (entry.viewButton) viewControls.set(entry.viewButton, entry);
    if (entry.select) markedControls.set(entry.select, entry);
    bindMarkedGroupViewControl(entry);
  }
  function bindMarkedGroupViewControl(entry) {
    const active = session,
      root = dialog(),
      wordRegion = $('unit-preview-word-results'),
      button = entry.groupViewButton;
    if (!active || entry.active !== active || !button || !wordRegion) return;
    const tree = (node) => [
      {
        node,
        parent: node.parentNode,
        markup: node.outerHTML,
        text: node.textContent,
        children: [...(node.childNodes ?? [])],
      },
      ...[...(node.childNodes ?? [])].flatMap(tree),
    ];
    markedGroupViewControls.set(button, {
      entry,
      button,
      root,
      rootParent: root.parentNode,
      rootChildren: [...root.childNodes],
      regionParent: entry.region.parentNode,
      parentChildren: [...entry.region.parentNode.childNodes],
      regionChildren: [...entry.region.childNodes],
      slotNodes: tree(entry.slot),
      wordRegion,
      wordChildren: [...wordRegion.childNodes],
      meaningEntry: active.meaningEntry,
      page: active.page,
      viewKind: active.viewKind,
      viewWordIds: JSON.stringify(active.viewWordIds),
    });
  }
  function markedGroupViewContext(button, action) {
    const active = session,
      issued = markedGroupViewControls.get(button),
      entry = issued?.entry;
    const same = (actual, expected) =>
      actual.length === expected.length && expected.every((node, i) => node === actual[i]);
    if (
      !active ||
      !issued ||
      entry !== active.markedEntry ||
      entry.active !== active ||
      !valid() ||
      session !== active ||
      active.phase !== 'ready' ||
      issued.root !== dialog() ||
      !issued.root.open ||
      issued.root.parentNode !== issued.rootParent ||
      !same([...issued.root.childNodes], issued.rootChildren) ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.region !== $('unit-preview-practice-selection') ||
      !issued.root.contains(entry.region) ||
      entry.region.parentNode !== issued.regionParent ||
      !same([...issued.regionParent.childNodes], issued.parentChildren) ||
      !same([...entry.region.childNodes], issued.regionChildren) ||
      entry.slot !== active.markedSlot ||
      entry.slot.parentNode !== entry.region ||
      entry.slot !== entry.region.querySelector('[data-preview-marked-slot]') ||
      entry.root.parentNode !== entry.slot ||
      entry.root !== entry.slot.querySelector('[data-preview-marked-selection]') ||
      !issued.slotNodes.every(
        ({ node, parent, markup, text, children }) =>
          node.parentNode === parent &&
          node.outerHTML === markup &&
          node.textContent === text &&
          same([...(node.childNodes ?? [])], children),
      ) ||
      action !== 'unit-preview-view-marked-group' ||
      issued.button !== button ||
      entry.groupViewButton !== button ||
      button.parentNode !== entry.root ||
      button !== entry.root.querySelector('[data-preview-marked-group-view]') ||
      button.dataset.action !== action ||
      button.dataset.previewMarkedGroupView !== 'group-view' ||
      button.dataset.previewProfile !== (active.owner ?? '') ||
      button.dataset.previewToken !== String(active.token) ||
      button.dataset.previewUnit !== active.id ||
      button.dataset.practiceView !== String(active.wordRevision) ||
      button.disabled ||
      !button.isConnected ||
      !button.getClientRects().length ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      !issued.root.contains(entry.search) ||
      !issued.root.contains(entry.mode) ||
      entry.query !== active.query ||
      entry.queryMode !== active.queryMode ||
      entry.search.value !== entry.query ||
      entry.mode.value !== entry.queryMode ||
      entry.view !== active.wordRevision ||
      entry.marked.groupIndex !== active.markedGroup ||
      (entry.select && entry.select.value !== String(entry.marked.groupIndex)) ||
      !entry.marked.wordIds.length ||
      entry.marked.wordIds.length > 3 ||
      issued.page !== active.page ||
      issued.viewKind !== active.viewKind ||
      issued.viewWordIds !== JSON.stringify(active.viewWordIds) ||
      issued.wordRegion !== $('unit-preview-word-results') ||
      !same([...issued.wordRegion.childNodes], issued.wordChildren) ||
      issued.meaningEntry !== active.meaningEntry ||
      (issued.meaningEntry &&
        meaningContext(
          issued.meaningEntry.tools.querySelector('[data-preview-meaning-kind="page-hide"]'),
          'unit-preview-hide-meanings',
        )?.entry !== issued.meaningEntry)
    )
      return null;
    return issued;
  }
  function handleMarkedGroupViewAction(action, button) {
    const active = session,
      issued = markedGroupViewContext(button, action);
    if (!issued) return true;
    const entry = issued.entry,
      operation = ++active.markedSelectionRevision,
      meaningRevision = active.meaningRevision;
    const current = () =>
      session === active &&
      active.markedSelectionRevision === operation &&
      active.meaningRevision === meaningRevision &&
      markedGroupViewContext(button, action) === issued;
    const matches = (practice) => {
      const projection = getUnitPreviewMarkedWords(active.model, practice, { group: active.markedGroup });
      return (
        projection?.revision === entry.marked.revision &&
        projection.groupIndex === entry.marked.groupIndex &&
        JSON.stringify(projection.wordIds) === JSON.stringify(entry.marked.wordIds)
      );
    };
    rememberOpen();
    if (!current()) return true;
    exposeVisible();
    if (!current()) return true;
    const practice = getWordPractice?.();
    if (!current() || !matches(practice)) return true;
    stop();
    if (!current()) return true;
    const options = wordOptions();
    if (!current() || !matches(options.wordPractice)) return true;
    options.viewWordIds = entry.marked.wordIds;
    options.viewKind = 'marked-group';
    replaceWords(true, current, 1, {
      options,
      commit: () => {
        active.viewWordIds = entry.marked.wordIds;
        active.viewKind = 'marked-group';
      },
    });
    return true;
  }
  function refreshMarkedSelection() {
    const active = session,
      region = active?.markedRegion,
      slot = active?.markedSlot;
    if (
      !active ||
      !region ||
      !slot ||
      region !== $('unit-preview-practice-selection') ||
      region.parentElement !== active.markedRegionParent ||
      !dialog()?.contains(region) ||
      slot.parentElement !== region ||
      slot !== region.querySelector('[data-preview-marked-slot]') ||
      active.markedSearch !== $('unit-preview-search') ||
      active.markedMode !== $('unit-preview-query-mode')
    )
      return;
    const options = wordOptions(),
      marked = getUnitPreviewMarkedWords(active.model, options.wordPractice, { group: options.markedGroup }),
      targets = getUnitPreviewPracticeTargets(active.model, active.page, options),
      entry = active.markedEntry,
      content = marked?.wordIds.length ? markedSelectionContent(marked, targets, options) : '';
    if (session !== active || !valid()) return;
    if (
      content
        ? entry?.root === slot.firstElementChild &&
          entry.marked.revision === marked.revision &&
          entry.root.innerHTML === content &&
          entry.root.parentElement === slot
        : !slot.innerHTML
    )
      return;
    const focused = slot.contains(globalThis.document?.activeElement),
      groupFocused = entry?.select === globalThis.document?.activeElement,
      groupViewFocused = entry?.groupViewButton === globalThis.document?.activeElement;
    slot.innerHTML = content
      ? `<div class="unit-preview-marked-selection" data-preview-marked-selection>${content}</div>`
      : '';
    rememberMarkedControl(false);
    if (
      focused &&
      session === active &&
      valid() &&
      !globalThis.document?.getElementById('word-practice-dialog')?.open
    )
      focus(
        (groupFocused && active.markedEntry?.select) ||
          (groupViewFocused && active.markedEntry?.groupViewButton) ||
          active.markedEntry?.button ||
          $('unit-preview-practice') ||
          active.markedSearch,
      );
  }
  function markedContext(node, selecting = false) {
    const active = session,
      entry = markedControls.get(node),
      button = entry?.button;
    if (
      !entry ||
      !active ||
      entry.active !== active ||
      entry !== active.markedEntry ||
      !valid() ||
      active.phase !== 'ready' ||
      !dialog()?.open ||
      globalThis.document?.getElementById('word-practice-dialog')?.open ||
      entry.view !== active.wordRevision ||
      entry.region !== $('unit-preview-practice-selection') ||
      entry.region.parentElement !== active.markedRegionParent ||
      entry.slot !== active.markedSlot ||
      entry.slot.parentElement !== entry.region ||
      entry.slot !== entry.region.querySelector('[data-preview-marked-slot]') ||
      entry.search !== $('unit-preview-search') ||
      entry.mode !== $('unit-preview-query-mode') ||
      entry.search.value !== entry.query ||
      entry.mode.value !== entry.queryMode ||
      entry.root.parentElement !== entry.slot ||
      entry.root.innerHTML !== entry.markup ||
      entry.root !== entry.slot.querySelector('[data-preview-marked-selection]') ||
      node !== (selecting ? entry.select : entry.button) ||
      (entry.select &&
        (entry.select.parentElement !== entry.root ||
          entry.select !== entry.root.querySelector('[data-preview-marked-group]') ||
          (!selecting && entry.select.value !== String(entry.marked.groupIndex)))) ||
      button.parentElement !== entry.root ||
      button.innerHTML !== entry.buttonMarkup ||
      button.disabled ||
      !button.getClientRects().length ||
      !currentControl(button) ||
      !currentControl(node) ||
      node.disabled ||
      !node.getClientRects().length ||
      button.dataset.action !== 'unit-preview-select-marked' ||
      button.dataset.practiceView !== String(active.wordRevision)
    )
      return null;
    const marked = getUnitPreviewMarkedWords(active.model, getWordPractice?.(), {
      group: active.markedGroup,
    });
    if (!marked?.wordIds.length || marked.revision !== entry.marked.revision || session !== active)
      return null;
    return entry;
  }
  function handleMarkedGroupInput(event) {
    const node = event.target,
      entry = markedContext(node, true);
    if (!entry || event.isComposing) return true;
    session.markedSelectionRevision++;
    const marked = getUnitPreviewMarkedWords(session.model, getWordPractice?.(), { group: node.value });
    if (markedContext(node, true) !== entry) return true;
    if (!marked || marked.revision !== entry.marked.revision) {
      node.value = String(entry.marked.groupIndex);
      return true;
    }
    if (marked.groupIndex === entry.marked.groupIndex) return true;
    session.markedGroup = marked.groupIndex;
    refreshMarkedSelection();
    return true;
  }
  function refreshContinuation() {
    const node = $('unit-preview-practice-continuation');
    if (!node || !session || session.phase !== 'ready' || session.owner !== owner()) return;
    const html = renderUnitPreviewWordContinuation(session.id, getWordPractice?.(), wordOptions());
    const template = globalThis.document?.createElement?.('template');
    if (template) template.innerHTML = html;
    const normalized = template?.innerHTML ?? html;
    if (node.innerHTML !== normalized) {
      const focused = node.contains(globalThis.document?.activeElement);
      node.innerHTML = normalized;
      if (focused && !globalThis.document?.getElementById('word-practice-dialog')?.open)
        focus($('unit-preview-resume-practice') || $('unit-preview-search'));
    }
  }
  function handleInput(event) {
    if (
      selectedPracticeControls.has(event?.target) ||
      Object.hasOwn(event?.target?.dataset ?? {}, 'previewSelectedPracticeMode')
    )
      return handleSelectedPracticeModeInput(event);
    if (
      Object.hasOwn(event?.target?.dataset ?? {}, 'previewPracticeMode') ||
      pagePracticeControls.get(event?.target)?.modeSelect === event?.target
    )
      return handlePagePracticeModeInput(event);
    if (
      pagePracticeControls.has(event?.target) ||
      Object.hasOwn(event?.target?.dataset ?? {}, 'previewPracticeGroup')
    )
      return handlePagePracticeGroupInput(event);
    const node = event?.target;
    if (markedGroupViewControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewMarkedGroupView'))
      return true;
    if (checkedGroupViewControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewCheckedGroupView'))
      return true;
    if (
      unrecordedGroupViewControls.has(node) ||
      Object.hasOwn(node?.dataset ?? {}, 'previewUnrecordedGroupView')
    )
      return true;
    if (hiddenGroupViewControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewHiddenGroupView'))
      return true;
    if (hiddenGroupControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewHiddenGroup'))
      return handleHiddenGroupInput(event);
    if (Object.hasOwn(node?.dataset ?? {}, 'previewHiddenSelect')) return true;
    if (hiddenViewControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewHiddenView')) return true;
    if (meaningControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewMeaningKind')) return true;
    if (pageChoiceControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewPageChoice'))
      return handlePageChoiceInput(event);
    if (checkedSelectionControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewCheckedGroup'))
      return handleCheckedGroupInput(event);
    if (unrecordedSelectionControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewUnrecordedGroup'))
      return handleUnrecordedGroupInput(event);
    if (markedControls.has(node) || Object.hasOwn(node?.dataset ?? {}, 'previewMarkedGroup'))
      return handleMarkedGroupInput(event);
    if (Object.hasOwn(node?.dataset ?? {}, 'previewSentenceChoice')) return handleSentenceInput(event);
    if (!['unit-preview-search', 'unit-preview-query-mode'].includes(node?.id)) return false;
    if (globalThis.document?.getElementById('word-practice-dialog')?.open) {
      if (valid() && session.phase === 'ready' && dialog()?.contains(node) && currentControl(node))
        node.value = node.id === 'unit-preview-search' ? session.query : session.queryMode;
      return true;
    }
    if (
      !valid() ||
      session.phase !== 'ready' ||
      !dialog()?.open ||
      !currentControl(node) ||
      node.isConnected === false ||
      node.disabled ||
      event.isComposing
    )
      return true;
    const active = session;
    rememberOpen();
    exposeVisible();
    if (session !== active || active.owner !== owner()) {
      valid();
      return true;
    }
    if (node.id === 'unit-preview-search')
      session.query = typeof node.value === 'string' ? node.value.slice(0, 100) : '';
    else session.queryMode = node.value === 'all' ? 'all' : 'words';
    session.page = 1;
    stop();
    replaceWords();
    return true;
  }
  function exposeVisible() {
    const node = dialog();
    if (!session?.model || session.phase !== 'ready' || session.owner !== owner() || !node?.open) return;
    const box = node.getBoundingClientRect?.();
    const footer = node.querySelector?.('.unit-preview-actions')?.getBoundingClientRect?.();
    const limit = box
      ? Math.min(box.bottom, globalThis.innerHeight ?? box.bottom, footer?.top ?? box.bottom)
      : null;
    const visible = (word) => {
      if (!box || !word.getBoundingClientRect) return true;
      const rect = word.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > Math.max(0, box.top) && rect.top < limit;
    };
    const ids = [...(node.querySelectorAll?.('[data-preview-word]') ?? [])]
      .filter(visible)
      .map((word) => word.dataset.previewWord);
    const shownText = [
      ...(node.querySelectorAll?.(
        '#unit-preview-title, .unit-preview-intro, .unit-preview-activities li, .unit-preview-meaning, .unit-preview-example[open] p',
      ) ?? []),
    ]
      .filter(visible)
      .map((part) => part.textContent);
    ids.push(...getDisplayedEnglishWordIds(shownText));
    if (ids.length) onExpose?.(ids, session.owner);
  }
  function cancel({ restore = true, close = true, notify = true } = {}) {
    if (!session) return false;
    const closing = session;
    exposeVisible();
    if (session !== closing) return true;
    session = null;
    generation++;
    stop();
    const node = dialog();
    if (close && node?.open) {
      if (closeDialog) closeDialog(node);
      else node.close?.();
    }
    if (node) {
      node.innerHTML = '';
      node.dataset.stage = 'closed';
      node.dataset.unitId = '';
    }
    if (notify) onClose?.();
    if (restore) {
      const target = originNode();
      target?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      focus(target);
    }
    return true;
  }
  function valid() {
    if (!session) return false;
    if (session.owner !== owner()) {
      cancel({ restore: false });
      return false;
    }
    return true;
  }
  function status() {
    return session ? getUnitPreviewStatus(session.id, getProgress?.()) : null;
  }
  function render() {
    const node = dialog();
    if (!node || !session) return;
    node.dataset.stage = session.phase;
    node.dataset.unitId = session.id;
    node.innerHTML =
      session.phase === 'ready'
        ? renderUnitPreview(session.model, status(), {
            ...wordOptions(),
            wordPractice: getWordPractice?.(),
            courseList: getCourseList?.(),
            listState: getListState?.(session.id),
          })
        : '<div class="unit-preview-top"><span class="eyebrow">课程预览</span><button type="button" class="icon-button" data-action="unit-preview-close" aria-label="关闭课程预览" ' +
          controlsOwner(wordOptions()) +
          '>' +
          symbol(icon, 'close') +
          '</button></div><h2 id="unit-preview-title" tabindex="-1">' +
          (session.phase === 'loading' ? '正在预览这课…' : '课程资料暂时没有打开') +
          '</h2><p>学习记录仍保留。' +
          (session.phase === 'loading' ? '只读取你选择的这一课。' : '可以重新预览，或先回到目录。') +
          '</p>' +
          (session.phase === 'error'
            ? '<button type="button" class="secondary-button" data-action="unit-preview-retry" ' +
              controlsOwner(wordOptions()) +
              '>重新预览</button>'
            : '');
    rememberReadingControls();
    rememberOptionsControl();
    rememberPagePracticeControl();
    rememberMarkedControl();
    rememberSelectedViewControl();
    rememberUnrecordedViewControl();
    rememberCheckedViewControl();
    rememberHiddenViewControl();
    focus($('unit-preview-title'));
    exposeVisible();
  }
  async function open(id, button) {
    if (!getUnitMetadata(id) || !dialog() || button?.disabled || button?.isConnected === false) return false;
    if (session) cancel({ restore: false, notify: false });
    origin = button ?? globalThis.document?.activeElement;
    originKey = { id: origin?.id, action: origin?.dataset?.action, unit: origin?.dataset?.unit };
    session = {
      token: ++generation,
      id,
      owner: owner(),
      phase: 'loading',
      model: null,
      page: 1,
      query: '',
      queryMode: 'words',
      opened: new Set(),
      hiddenMeanings: new Set(),
      meaningEntry: null,
      meaningRevision: 0,
      hiddenRevision: 0,
      hiddenAnchor: null,
      hiddenEntry: null,
      hiddenGroup: 1,
      hiddenSelectionRevision: 0,
      readingOpened: new Set(),
      readingControls: new Set(),
      readingRoot: null,
      sentenceChoices: new Map(),
      sentenceViews: new Map(),
      sentencePracticeEntries: new Map(),
      wordPracticeEntries: new Map(),
      wordPracticeRevision: null,
      checkWordRevision: null,
      checkEntries: [],
      selected: new Set(),
      optionsFolded: false,
      pagePracticeGroup: 1,
      pagePracticeMode: 'recall',
      pagePracticeRevision: 0,
      pagePracticeEntry: null,
      selectedPracticeEntry: null,
      selectedPracticeRevision: 0,
      wordRevision: 1,
      markedEntry: null,
      markedGroup: 1,
      markedSelectionRevision: 0,
      markedRevision: null,
      viewWordIds: null,
      viewKind: null,
      viewReturn: null,
      selectedViewEntry: null,
      unrecordedAnchor: null,
      unrecordedEntry: null,
      unrecordedGroup: 1,
      unrecordedSelectionRevision: 0,
      checkedAnchor: null,
      checkedEntry: null,
      checkedGroup: 1,
      checkedSelectionRevision: 0,
      exampleEntry: null,
      exampleRevision: 0,
    };
    const token = session.token;
    render();
    if (!dialog().open) {
      if (openDialog) openDialog(dialog());
      else dialog().showModal?.();
    }
    try {
      const content = await loadContent(id);
      if (!session || session.token !== token || !valid()) return false;
      const model = getUnitPreviewModel(content, getProgress?.());
      if (!model || model.id !== id) throw new Error('preview-content-mismatch');
      session.model = model;
      session.phase = 'ready';
      render();
      return session?.token === token;
    } catch {
      if (!session || session.token !== token || !valid()) return false;
      session.phase = 'error';
      render();
      return false;
    }
  }
  function refresh() {
    if (!valid() || session.phase !== 'ready') return false;
    const current = status();
    if ($('unit-preview-progress')) $('unit-preview-progress').textContent = current.progressText;
    if ($('unit-preview-start'))
      $('unit-preview-start').innerHTML = h(current.actionLabel) + ' ' + symbol(icon, 'arrow');
    if ($('unit-preview-list-control')) {
      const html = renderCourseListControl(session.id, {
        selected: sanitizeCourseList(getCourseList?.()).items[session.id]?.selected === true,
        state: getListState?.(session.id),
        profileId: session.owner,
        id: 'unit-preview-list-toggle',
        icon,
      });
      if ($('unit-preview-list-control').innerHTML !== html) $('unit-preview-list-control').innerHTML = html;
    }
    refreshContinuation();
    refreshMarkedSelection();
    refreshUnrecordedSelection();
    refreshCheckedSelection();
    refreshWordChecks();
    exposeVisible();
    return true;
  }
  function handleAction(action, button) {
    if (button?.disabled || button?.isConnected === false) return true;
    if (
      selectedPracticeControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewSelectedPracticeMode')
    ) {
      if (action !== 'unit-preview-practice' || button !== selectedPracticeControls.get(button)?.button)
        return true;
    }
    if (
      pagePracticeControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewPracticeGroup') ||
      Object.hasOwn(button?.dataset ?? {}, 'previewPracticeMode')
    ) {
      if (action !== 'unit-preview-practice' || button !== pagePracticeControls.get(button)?.button)
        return true;
    }
    if (
      optionsControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewOptionsToggle') ||
      action === 'unit-preview-toggle-options'
    )
      return handleOptionsAction(action, button);
    if (
      markedGroupViewControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewMarkedGroupView') ||
      action === 'unit-preview-view-marked-group'
    )
      return handleMarkedGroupViewAction(action, button);
    if (
      checkedGroupViewControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewCheckedGroupView') ||
      action === 'unit-preview-view-checked-group'
    )
      return handleCheckedGroupViewAction(action, button);
    if (
      unrecordedGroupViewControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewUnrecordedGroupView') ||
      action === 'unit-preview-view-unrecorded-group'
    )
      return handleUnrecordedGroupViewAction(action, button);
    if (
      hiddenGroupViewControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewHiddenGroupView') ||
      action === 'unit-preview-view-hidden-group'
    )
      return handleHiddenGroupViewAction(action, button);
    if (
      hiddenGroupControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewHiddenGroup') ||
      Object.hasOwn(button?.dataset ?? {}, 'previewHiddenSelect') ||
      action === 'unit-preview-select-hidden'
    )
      return handleHiddenSelectionAction(action, button);
    if (
      hiddenViewControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewHiddenView') ||
      action === 'unit-preview-view-hidden'
    )
      return handleHiddenViewAction(action, button);
    if (
      meaningControls.has(button) ||
      Object.hasOwn(button?.dataset ?? {}, 'previewMeaningKind') ||
      [
        'unit-preview-hide-meanings',
        'unit-preview-show-meanings',
        'unit-preview-hide-meaning',
        'unit-preview-show-meaning',
      ].includes(action)
    )
      return handleMeaningAction(action, button);
    if (pageChoiceControls.has(button) || Object.hasOwn(button?.dataset ?? {}, 'previewPageChoice'))
      return true;
    if (action === 'unit-preview-open') {
      void open(button?.dataset?.unit, button);
      return true;
    }
    if (!currentControl(button)) return false;
    const staticKind =
      session?.wordPracticeEntries.get(button)?.kind ??
      (Object.hasOwn(button?.dataset ?? {}, 'previewExamplePractice') ? 'example' : 'word');
    if (
      (session?.wordPracticeEntries.has(button) ||
        Object.hasOwn(button?.dataset ?? {}, 'previewWordPractice') ||
        Object.hasOwn(button?.dataset ?? {}, 'previewExamplePractice')) &&
      (action !== 'unit-preview-' + staticKind + '-practice' || button.dataset.action !== action)
    )
      return false;
    if (action === 'unit-preview-close') return cancel();
    if (!valid()) return false;
    if (
      exampleControls.has(button) ||
      ['unit-preview-expand-examples', 'unit-preview-collapse-examples'].includes(action)
    ) {
      const active = session,
        entry = exampleContext(button),
        operation = active.exampleRevision;
      if (!entry || action !== button.dataset.action) return true;
      const current = () =>
        session === active && active.exampleRevision === operation && exampleContext(button) === entry;
      rememberOpen();
      exposeVisible();
      if (!current()) return true;
      const expanded = action === 'unit-preview-expand-examples';
      if (!expanded && entry.cards.some(({ details }) => details.contains(active.readingRoot))) {
        stop();
        if (!current()) return true;
      }
      active.exampleRevision++;
      for (const { details, word } of entry.cards) {
        details.open = expanded;
        if (expanded) active.opened.add(word.id);
        else active.opened.delete(word.id);
      }
      exposeVisible();
      return true;
    }
    if (checkedSelectionControls.has(button) || action === 'unit-preview-select-checked') {
      const active = session,
        entry = checkedSelectionContext(button);
      if (!entry || action !== 'unit-preview-select-checked') return true;
      active.checkedSelectionRevision++;
      rememberOpen();
      exposeVisible();
      if (session !== active || checkedSelectionContext(button) !== entry) return true;
      stop();
      if (session !== active || checkedSelectionContext(button) !== entry) return true;
      active.selected = new Set(entry.projection.groupWordIds);
      replaceWords();
      if (session === active && valid()) focus($('unit-preview-practice'));
      return true;
    }
    if (checkedViewControls.has(button) || action === 'unit-preview-view-checked') {
      const active = session,
        entry = checkedViewContext(button);
      if (!entry || action !== 'unit-preview-view-checked') return true;
      rememberOpen();
      exposeVisible();
      if (session !== active || checkedViewContext(button) !== entry) return true;
      stop();
      if (session !== active || checkedViewContext(button) !== entry) return true;
      active.viewWordIds = entry.projection.wordIds;
      active.viewKind = 'checked';
      active.page = 1;
      replaceWords(true);
      return true;
    }
    if (unrecordedSelectionControls.has(button) || action === 'unit-preview-select-unrecorded') {
      const active = session,
        entry = unrecordedSelectionContext(button);
      if (!entry || action !== 'unit-preview-select-unrecorded') return true;
      active.unrecordedSelectionRevision++;
      rememberOpen();
      exposeVisible();
      if (session !== active || unrecordedSelectionContext(button) !== entry) return true;
      stop();
      if (session !== active || unrecordedSelectionContext(button) !== entry) return true;
      active.selected = new Set(entry.projection.groupWordIds);
      replaceWords();
      if (session === active && valid()) focus($('unit-preview-practice'));
      return true;
    }
    if (unrecordedViewControls.has(button) || action === 'unit-preview-view-unrecorded') {
      const active = session,
        entry = unrecordedViewContext(button);
      if (!entry || action !== 'unit-preview-view-unrecorded') return true;
      rememberOpen();
      exposeVisible();
      if (session !== active || unrecordedViewContext(button) !== entry) return true;
      stop();
      if (session !== active || unrecordedViewContext(button) !== entry) return true;
      active.viewWordIds = entry.projection.wordIds;
      active.viewKind = 'unrecorded';
      active.page = 1;
      replaceWords(true);
      return true;
    }
    if (selectedViewControls.has(button) || action === 'unit-preview-view-selected') {
      const active = session,
        entry = selectedViewContext(button);
      if (!entry || action !== 'unit-preview-view-selected') return true;
      rememberOpen();
      exposeVisible();
      if (session !== active || selectedViewContext(button) !== entry) return true;
      stop();
      if (session !== active || selectedViewContext(button) !== entry) return true;
      active.viewWordIds = entry.wordIds;
      active.viewKind = 'selected';
      active.page = 1;
      replaceWords(true);
      return true;
    }
    if (viewControls.has(button) || ['unit-preview-view-marked', 'unit-preview-view-all'].includes(action)) {
      const all = action === 'unit-preview-view-all',
        entry = viewControls.get(button),
        active = session;
      const context = () =>
        all
          ? viewReturnContext(button)
          : entry &&
              markedContext(entry.button) === entry &&
              button === entry.viewButton &&
              button.parentNode === entry.root &&
              entry.root.querySelector('[data-action="unit-preview-view-marked"]') === button &&
              button.dataset.action === action &&
              currentControl(button) &&
              !button.disabled &&
              button.isConnected &&
              button.getClientRects().length
            ? entry
            : null;
      if (!['unit-preview-view-marked', 'unit-preview-view-all'].includes(action) || !context()) return true;
      rememberOpen();
      exposeVisible();
      if (context() !== entry || session !== active) return true;
      stop();
      if (context() !== entry || session !== active) return true;
      active.viewWordIds = all ? null : Object.freeze(entry.marked.groups.flatMap((group) => group.wordIds));
      active.viewKind = all ? null : 'marked';
      active.page = 1;
      replaceWords(true);
      return true;
    }
    if (markedControls.has(button) || action === 'unit-preview-select-marked') {
      const entry = markedContext(button);
      if (!entry || action !== 'unit-preview-select-marked') return true;
      const active = session;
      active.markedSelectionRevision++;
      rememberOpen();
      exposeVisible();
      if (markedContext(button) !== entry) return true;
      stop();
      if (markedContext(button) !== entry) return true;
      active.selected = new Set(entry.marked.wordIds);
      replaceWords();
      if (session === active && valid()) focus($('unit-preview-practice'));
      return true;
    }
    if (action === 'unit-preview-retry') {
      void open(session.id, originNode());
      return true;
    }
    if (session.phase !== 'ready') return false;
    if (
      [
        'unit-preview-select-word',
        'unit-preview-remove-selected-word',
        'unit-preview-clear-selection',
      ].includes(action)
    ) {
      if (
        !dialog()?.open ||
        !dialog().contains(button) ||
        button.dataset.previewProfile !== session.owner ||
        button.dataset.previewToken !== String(session.token) ||
        button.dataset.practiceView !== String(session.wordRevision) ||
        globalThis.document?.getElementById('word-practice-dialog')?.open
      )
        return false;
      const remove = action === 'unit-preview-remove-selected-word';
      const clear = action === 'unit-preview-clear-selection';
      const region = remove || clear ? $('unit-preview-practice-selection') : $('unit-preview-word-results');
      if (!region?.contains(button)) return false;
      const active = session;
      const wordId = button.dataset.word;
      const word = clear
        ? null
        : remove
          ? active.model.words.find((word) => active.selected.has(word.id) && word.id === wordId)
          : getUnitPreviewPage(active.model, active.page, wordOptions()).words.find(
              (word) => word.id === wordId,
            );
      if (!clear && !word) return false;
      rememberOpen();
      exposeVisible();
      if (session !== active || active.owner !== owner()) return false;
      if (clear) active.selected.clear();
      else if (active.selected.has(wordId)) active.selected.delete(wordId);
      else {
        if (active.selected.size >= 3) {
          toast?.('一次最多选3张原词卡，取消一张后可以换选。');
          return false;
        }
        active.selected.add(wordId);
      }
      stop();
      replaceWords();
      const focusTarget =
        action === 'unit-preview-select-word'
          ? [
              ...($('unit-preview-word-results')?.querySelectorAll(
                '[data-action="unit-preview-select-word"]',
              ) || []),
            ].find((node) => node.dataset.word === wordId)
          : active.selected.size
            ? $('unit-preview-practice')
            : $('unit-preview-search');
      focusTarget?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      focus(focusTarget);
      return true;
    }
    if (action === 'unit-preview-clear') {
      const active = session;
      rememberOpen();
      exposeVisible();
      if (session !== active || active.owner !== owner()) return false;
      session.query = '';
      session.queryMode = 'words';
      session.page = 1;
      stop();
      replaceWords();
      $('unit-preview-search')?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      focus($('unit-preview-search'));
      return true;
    }
    if (action === 'unit-preview-page') {
      const page = Number(button?.dataset?.page);
      if (!Number.isSafeInteger(page) || page < 1) return false;
      const active = session;
      rememberOpen();
      exposeVisible();
      if (session !== active || active.owner !== owner()) return false;
      session.page = getUnitPreviewPage(session.model, page, wordOptions()).page;
      stop();
      replaceWords(true);
      return true;
    }
    const steps = {
      'unit-preview-sentence-previous': 'previous',
      'unit-preview-sentence-next': 'next',
    };
    if (Object.hasOwn(steps, action)) {
      const direction = steps[action];
      if (button.dataset.previewSentenceStep !== direction || button.dataset.action !== action) return false;
      const context = readingContext(button);
      if (!context) return false;
      const { root, word } = context;
      const selected = sentenceStep(word, session.sentenceChoices.get(word.id) ?? 'all', direction);
      if (!selected) {
        if (getWordPracticeSentenceParts(word.example).length < 2) changeSentenceChoice(word, root, 'all');
        return false;
      }
      const active = session;
      changeSentenceChoice(word, root, selected.choice);
      const play = root.querySelector('[data-action="unit-preview-listen-sentence"]');
      const played = handleAction('unit-preview-listen-sentence', play);
      if (session === active) {
        const step = root.querySelector('[data-preview-sentence-step="' + direction + '"]');
        focus(step?.disabled ? play : step);
      }
      return played;
    }
    const readingParts = {
      'unit-preview-listen': 'combined',
      'unit-preview-listen-word': 'word',
      'unit-preview-listen-example': 'example',
      'unit-preview-listen-sentence': 'sentence',
    };
    if (Object.hasOwn(readingParts, action) || action === 'unit-preview-listen-stop') {
      const part = readingParts[action];
      const context = readingContext(button, part);
      if (!context) return false;
      const { root, details, word } = context;
      if (action === 'unit-preview-listen-stop') {
        if (session.readingRoot !== root) return false;
        stop();
        return true;
      }
      const active = session,
        view = active.wordRevision;
      const sentenceView = active.sentenceViews.get(word.id) ?? 0;
      const selected =
        part === 'sentence'
          ? getWordPracticeSentenceSelection(word.example, active.sentenceChoices.get(word.id) ?? 'all')
          : null;
      if (part === 'sentence' && !selected) {
        changeSentenceChoice(word, root, 'all');
        return false;
      }
      const text = selected ? selected.text : getWordCardReadingText(word, part);
      onExpose?.([...new Set([word.id, ...getDisplayedEnglishWordIds([text])])], session.owner);
      if (session !== active || !readingContext(button, part)) return false;
      stop();
      active.readingRoot = root;
      const isCurrent = () =>
        session === active &&
        active.owner === owner() &&
        active.wordRevision === view &&
        active.readingRoot === root &&
        (part !== 'sentence' || (active.sentenceViews.get(word.id) ?? 0) === sentenceView) &&
        root.isConnected !== false &&
        details.open &&
        (part === 'combined' || root.querySelector('[data-reading-options]')?.open) &&
        dialog()?.open &&
        !globalThis.document?.getElementById('word-practice-dialog')?.open;
      return selected
        ? reading.playText(selected.text, 'sentence', selected.label, isCurrent)
        : reading.play(word, part, isCurrent);
    }
    if (action === 'unit-preview-word-practice' || action === 'unit-preview-example-practice') {
      const context = wordPracticeContext(button);
      if (!context) return false;
      const { issued, word, selection } = context,
        active = session;
      rememberOpen();
      exposeVisible();
      if (session !== active || wordPracticeContext(button)?.issued !== issued) return false;
      stop();
      if (session !== active || wordPracticeContext(button)?.issued !== issued) return false;
      const entry = Object.freeze({
        ...selection,
        isCurrent: () => session === active && wordPracticeContext(button, true)?.issued === issued,
      });
      void onPractice(active.id, [word.id], active.owner, button, {
        returnTo: 'preview',
        [issued.kind + 'Entry']: entry,
      });
      return true;
    }
    if (action === 'unit-preview-sentence-practice') {
      const context = sentencePracticeContext(button);
      if (!context) return false;
      const { entry, root, word, selection } = context;
      if (!selection) {
        changeSentenceChoice(word, root, 'all');
        return false;
      }
      const active = session;
      rememberOpen();
      exposeVisible();
      if (session !== active || sentencePracticeContext(button)?.entry !== entry) return false;
      stop();
      if (session !== active || sentencePracticeContext(button)?.entry !== entry) return false;
      const sentenceEntry = Object.freeze({
        ...selection,
        isCurrent: () => {
          const current = session === active && sentencePracticeContext(button, true);
          return current?.entry === entry && Boolean(current.selection);
        },
      });
      void onPractice?.(active.id, [word.id], active.owner, button, { returnTo: 'preview', sentenceEntry });
      return true;
    }
    if (action === 'unit-preview-practice') {
      const inSelection = $('unit-preview-practice-selection')?.contains(button);
      const inWords = $('unit-preview-word-results')?.contains(button);
      if (
        !dialog()?.open ||
        !dialog().contains(button) ||
        (!inSelection && !inWords) ||
        button.dataset.previewProfile !== session.owner ||
        button.dataset.previewToken !== String(session.token) ||
        button.dataset.practiceView !== String(session.wordRevision) ||
        globalThis.document?.getElementById('word-practice-dialog')?.open
      )
        return false;
      const active = session;
      const view = active.wordRevision;
      const entry = inWords ? pagePracticeContext(button) : selectedPracticeContext(button);
      if (!entry) return false;
      const current = () =>
        session === active &&
        active.wordRevision === view &&
        active.owner === owner() &&
        (inWords ? pagePracticeContext(button) === entry : selectedPracticeContext(button) === entry);
      rememberOpen();
      if (!current()) return false;
      exposeVisible();
      if (!current()) return false;
      const targets = getUnitPreviewPracticeTargets(active.model, active.page, wordOptions());
      if (!current()) return false;
      if (!targets.valid || (targets.selected ? !inSelection : !inWords)) return false;
      const words = targets.wordIds;
      if (!words.length) return false;
      stop();
      if (!current()) return false;
      const next = inWords && pagePracticeNextEntry(entry);
      const groupEntry =
        entry && active.pagePracticeMode !== 'recall'
          ? Object.freeze({
              unitId: active.id,
              wordIds: inWords ? entry.groups.wordIds : entry.wordIds,
              mode: active.pagePracticeMode,
              isCurrent: () =>
                session === active &&
                (inWords
                  ? pagePracticeContext(entry.button, false, true) === entry
                  : selectedPracticeContext(entry.button, false, true) === entry),
            })
          : null;
      if (next || groupEntry)
        void onPractice?.(active.id, words, active.owner, button, {
          returnTo: 'preview',
          ...(next ? { nextPageGroup: next } : {}),
          ...(groupEntry ? { groupEntry } : {}),
        });
      else void onPractice?.(active.id, words, active.owner, button);
      return true;
    }
    if (action === 'unit-preview-resume-practice') {
      if (
        !dialog()?.open ||
        !dialog().contains(button) ||
        !$('unit-preview-practice-continuation')?.contains(button) ||
        button.dataset.previewProfile !== session.owner ||
        button.dataset.previewToken !== String(session.token) ||
        button.dataset.practiceView !== String(session.wordRevision) ||
        globalThis.document?.getElementById('word-practice-dialog')?.open
      )
        return false;
      const record = getWordPracticeContinuation(getWordPractice?.(), session.id);
      if (!record || record.attempt.id !== button.dataset.practiceAttempt) {
        refreshContinuation();
        toast?.('原词卡练习记录已更新，请从当前入口继续。');
        return false;
      }
      const active = session;
      rememberOpen();
      exposeVisible();
      if (session !== active || active.owner !== owner()) return false;
      stop();
      void onResumePractice?.(record.attempt.id, active.owner, button);
      return true;
    }
    if (action === 'unit-preview-start') {
      const id = session.id;
      const profileId = session.owner;
      cancel({ restore: false });
      void onStart?.(id, profileId, originNode());
      return true;
    }
    return false;
  }
  function handleToggle(event) {
    const target = event?.target;
    if (
      !valid() ||
      session.phase !== 'ready' ||
      !target ||
      target.isConnected === false ||
      !dialog()?.open ||
      !dialog().contains(target)
    )
      return false;
    const root = session.readingRoot;
    if (
      root &&
      !target.open &&
      (target === root.closest('.unit-preview-example') ||
        target === root.querySelector('[data-reading-options]'))
    )
      stop();
    rememberOpen();
    exposeVisible();
    return true;
  }
  dialog()?.addEventListener?.('scroll', exposeVisible, { passive: true });
  dialog()?.addEventListener?.('toggle', handleToggle, true);
  return {
    open,
    cancel,
    getReturnOrigin: originNode,
    refresh,
    handleAction,
    handleInput,
    handleToggle,
    onClosed: () => (dialog()?.open ? false : cancel({ close: false })),
    isActive: () => Boolean(session),
  };
}
