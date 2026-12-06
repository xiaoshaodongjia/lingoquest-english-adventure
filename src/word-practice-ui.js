import { escapeHtml as h } from './html.js';
import { loadUnit, getUnitMetadata } from './unit-content.js';
import { getUnitPreviewModel } from './unit-preview-state.js';
import { getDisplayedEnglishWordIds } from './word-reference-state.js';
import { getWordPracticeSpellingCheck, MAX_WORD_PRACTICE_SPELLING_LENGTH } from './word-practice-spelling.js';
import { renderWordPracticeSpellingDifference } from './word-practice-spelling-difference.js';
import { createWordCardReading, renderWordCardReading } from './word-card-reading.js';
import { resolveWordPracticeWordEntry } from './word-practice-word-entry.js';
import { resolveWordPracticeExampleEntry } from './word-practice-example-entry.js';
import {
  resolveWordPracticePageGroupEntry,
  resolveWordPracticeGroupEntry,
  WORD_PRACTICE_GROUP_MODES,
} from './word-practice-page-group-entry.js';
import {
  renderWordPracticeListening,
  renderWordPracticeSentenceSequence,
  renderWordPracticeRetryModes,
} from './word-practice-listening.js';
import {
  getWordPracticeSentenceParts,
  getWordPracticeSentenceSelection,
  getWordPracticeReplaySentenceChoice,
  resolveWordPracticeSentenceEntry,
  getWordPracticeSentenceStep,
  renderWordPracticeSentenceComparison,
  renderWordPracticeComparisonSelection,
} from './word-practice-sentence-parts.js';
import {
  getWordPracticeSentenceDraft,
  getWordPracticeOwnSentenceSelection,
  getWordPracticeOwnSentenceStep,
  renderWordPracticeOwnSentenceParts,
  renderWordPracticeOwnSentenceSelection,
  renderWordPracticeSentenceInput,
  renderWordPracticeSentenceFeedback,
} from './word-practice-sentence.js';
import {
  getWordPracticeTargets,
  getWordPracticeRecordPractice,
  getWordPracticeMarkedPractice,
  sanitizeWordPracticeProgress,
} from './word-practice-state.js';

import {
  getWordPracticeOwnComparison,
  renderWordPracticeOwnComparison,
  getWordPracticeRetainedSentenceSelection,
  getWordPracticeRetainedSentenceStep,
  renderWordPracticeRetainedSentenceParts,
  renderWordPracticeRetainedSentenceSelection,
} from './word-practice-own-comparison.js';
import {
  renderWordPracticeOwnDifference,
  getWordPracticeOwnChangeSelection,
  getWordPracticeOwnChangeStep,
  getWordPracticeOwnChangeReading,
  renderWordPracticeOwnChangeSelection,
} from './word-practice-own-difference.js';
import {
  getWordPracticeCourseReferences,
  renderWordPracticeCourseReference,
  renderWordPracticeCourseReferenceOptions,
  renderWordPracticeCourseReferenceCard,
  renderWordPracticeCourseReferenceReading,
  getWordPracticeCourseReferenceSentenceSelection,
  getWordPracticeCourseReferenceSentenceStep,
  renderWordPracticeCourseReferenceSentenceSelection,
  getWordPracticeCourseReferenceLocationSentence,
  getWordPracticeCourseReferenceLocationStep,
  getWordPracticeCourseReferenceLocationEdit,
  renderWordPracticeCourseReferenceLocation,
  renderWordPracticeCourseReferenceContextReading,
} from './word-practice-course-reference.js';

const copy = (value) => JSON.parse(JSON.stringify(value));
const newId = () =>
  'word-practice-' +
  (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
const recordRevision = (attempt) =>
  JSON.stringify([
    attempt.unitId,
    attempt.startedAt,
    attempt.wordIds,
    attempt.completed,
    attempt.rounds.filter((round) => round.confirmed).map((round) => [round.wordId, round.outcome]),
  ]);

/** Short self-checks use original cards and have their own progress, not the recall schedule. */
export function createWordPracticeController({
  getProfileId,
  getProgress,
  getSavedProgress,
  refreshProgress,
  getReturnFocus,
  onClose,
  onCourse,
  onProgress,
  onExpose,
  loadContent = loadUnit,
  openDialog,
  closeDialog,
  speak,
  stopSpeaking,
  icon,
  toast,
} = {}) {
  let session = null,
    generation = 0,
    origin = null;
  const $ = (id) => globalThis.document?.getElementById(id);
  const dialog = () => $('word-practice-dialog');
  const owner = () => getProfileId?.() ?? null;
  const symbol = (name) => icon?.(name) || '';
  const ownActions = new WeakMap();
  const comparisonActions = new WeakMap();
  const comparisonReturnActions = new WeakMap();
  const authorReturnActions = new WeakMap();
  const retryModeActions = new WeakMap();
  const retainedActions = new WeakMap();
  const differenceActions = new WeakMap();
  const changeReadingActions = new WeakMap();
  const referenceBindings = new WeakMap();
  const referenceReadingActions = new WeakMap();
  const referenceSentenceActions = new WeakMap();
  const referenceReturnActions = new WeakMap();
  const referenceLocationActions = new WeakMap();
  const referenceContextReadingActions = new WeakMap();
  const referenceContextReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.referenceContextReadingRoot,
  });
  const referenceReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.referenceReadingRoot,
  });
  const changeReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.changeReadingRoot,
  });
  const retainedReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.retainedRoot,
  });
  const currentComparisonReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.currentCompareRoot,
  });
  const reading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => dialog()?.querySelector('[data-word-card-reading]'),
  });
  const sentenceReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.ownRoot,
  });
  const selectedSentenceReading = createWordCardReading({
    speak,
    stopSpeaking,
    getRoot: () => session?.compareRoot,
  });
  const stop = () => {
    reading.stop();
    sentenceReading.stop({ cancelVoice: false });
    selectedSentenceReading.stop({ cancelVoice: false });
    retainedReading.stop({ cancelVoice: false });
    currentComparisonReading.stop({ cancelVoice: false });
    changeReading.stop({ cancelVoice: false });
    referenceReading.stop({ cancelVoice: false });
    referenceContextReading.stop({ cancelVoice: false });
  };
  const current = () => session?.words?.[session.index];
  const returnLabel = () =>
    session?.returnTo === 'word-card'
      ? '返回来源词卡'
      : session?.returnTo === 'word-library'
        ? '返回学过的词库'
        : session?.fromRecord
          ? '返回练习记录'
          : '返回课程预览';
  function stale() {
    cancel({ record: false });
    toast?.('这次原词卡练习已在另一个页面更新。可以从当前记录重新选择。');
    return false;
  }
  function currentProgressAttempt(id) {
    return sanitizeWordPracticeProgress(getProgress?.()).attempts.find((attempt) => attempt.id === id);
  }
  function guardLatest() {
    if (!session || session.owner !== owner()) return false;
    if (refreshProgress?.() === false || !session || session.owner !== owner()) return false;
    if (!session.attempt || typeof getProgress !== 'function') return true;
    const stored = currentProgressAttempt(session.attempt.id);
    if (!stored) return session.recorded ? stale() : true;
    session.recorded = true;
    const local = session.attempt;
    if (
      stored.unitId !== local.unitId ||
      stored.startedAt !== local.startedAt ||
      stored.wordIds.join(',') !== local.wordIds.join(',') ||
      (stored.completed && !local.completed) ||
      stored.rounds.some(
        (round) =>
          round.confirmed &&
          !local.rounds.some(
            (ownRound) =>
              ownRound.wordId === round.wordId && ownRound.confirmed && ownRound.outcome === round.outcome,
          ),
      ) ||
      stored.rounds.some((round) => {
        const ownRound = local.rounds.find((item) => item.wordId === round.wordId);
        return (
          round.promptVersion > (ownRound?.promptVersion ?? 0) ||
          (round.promptVersion &&
            round.promptVersion === ownRound?.promptVersion &&
            (round.promptMode !== ownRound.promptMode ||
              (round.promptSentenceIndex ?? -1) !== (ownRound.promptSentenceIndex ?? -1)))
        );
      })
    )
      return stale();
    return true;
  }
  function focus(node) {
    if (node?.isConnected !== false && node?.getClientRects?.().length && !node.disabled)
      node.focus?.({ preventScroll: true });
  }
  function stamp() {
    return Math.max(
      Date.now(),
      session?.attempt?.startedAt || 0,
      ...(session?.attempt?.rounds.map((round) => round.lastAt) || []),
    );
  }
  function sessionPrompt() {
    const promptMode = session.listening
      ? session.listeningPart === 'example'
        ? 'listening-sentence'
        : 'dictation'
      : 'recall';
    const selection =
      promptMode === 'listening-sentence'
        ? getWordPracticeSentenceSelection(current()?.example, session.sentenceChoice)
        : null;
    return {
      promptMode,
      ...(selection && selection.choice !== 'all' ? { promptSentenceIndex: Number(selection.choice) } : {}),
    };
  }
  function recordFor() {
    const id = current()?.id;
    if (!id || !session.attempt) return null;
    let record = session.attempt.rounds.find((round) => round.wordId === id);
    if (!record) {
      record = {
        wordId: id,
        cardSeen: false,
        didTry: false,
        confirmed: false,
        outcome: null,
        lastAt: stamp(),
        ...sessionPrompt(),
        promptVersion: 1,
      };
      session.attempt.rounds.push(record);
    }
    return record;
  }
  function recordPromptMode({ preserveTime = false } = {}) {
    const record = recordFor();
    if (!record) return false;
    const prompt = sessionPrompt();
    if (
      record.promptMode === prompt.promptMode &&
      (record.promptSentenceIndex ?? -1) === (prompt.promptSentenceIndex ?? -1)
    )
      return false;
    if ((record.promptVersion ?? 0) === Number.MAX_SAFE_INTEGER) {
      stale();
      return false;
    }
    record.promptMode = prompt.promptMode;
    if (prompt.promptSentenceIndex === undefined) delete record.promptSentenceIndex;
    else record.promptSentenceIndex = prompt.promptSentenceIndex;
    record.promptVersion = (record.promptVersion ?? 0) + 1;
    if (!preserveTime && !record.confirmed) record.lastAt = stamp();
    return true;
  }
  function attributes(word = current()?.id) {
    return `data-practice-profile="${h(session.owner)}" data-practice-token="${session.token}" data-practice-view="${session.view}"${word ? ` data-practice-word="${h(word)}"` : ''}`;
  }
  function listeningAttributes() {
    return `${attributes()} data-practice-sentence-view="${session.sentenceView}"`;
  }
  function statusHtml() {
    const state = session.saveStatus;
    const text =
      state === 'saving'
        ? '正在保存这次小练习…'
        : state === 'failed'
          ? '暂时没能保存，可以保持页面打开再试。'
          : state === 'saved'
            ? '这次小练习已保存在当前档案。'
            : '';
    return `<span>${text}</span>${state === 'failed' ? `<button type="button" class="ghost-button" data-action="word-practice-save-retry" ${attributes()}>再试保存</button>` : ''}`;
  }
  function finishedRecord() {
    if (
      session?.phase !== 'finished' ||
      session.saveStatus !== 'saved' ||
      !session.attempt?.completed ||
      typeof getSavedProgress !== 'function'
    )
      return null;
    const record = getWordPracticeRecordPractice(getSavedProgress(), session.attempt.id);
    return record?.attempt.completed &&
      recordRevision(record.attempt) === recordRevision(session.attempt) &&
      record.attempt.endedAt === session.attempt.endedAt
      ? record
      : null;
  }
  function nextPageGroup() {
    const active = session,
      entry = active?.nextPageGroup;
    if (
      !entry ||
      active.phase !== 'finished' ||
      !active.attempt?.completed ||
      entry.unitId !== active.unitId ||
      entry.wordIds.join(',') !== active.attempt.wordIds.join(',')
    )
      return null;
    try {
      return entry.isCurrent() === true && session === active && active.owner === owner() ? entry : null;
    } catch {
      return null;
    }
  }
  function updateStatus() {
    const node = $('word-practice-save-status');
    if (node && session) {
      node.dataset.state = session.saveStatus;
      node.innerHTML = statusHtml();
      const marked = dialog()?.querySelector('[data-action="word-practice-marked-practice"]');
      if (marked)
        marked.disabled =
          session.saveStatus !== 'saved' ||
          (typeof getSavedProgress === 'function' && !finishedRecord()) ||
          !getWordPracticeMarkedPractice(getProgress?.(), session.attempt.id);
      const course = dialog()?.querySelector('[data-action="word-practice-course"]');
      if (course) course.disabled = !finishedRecord();
      const replay = dialog()?.querySelector('[data-action="word-practice-replay"]');
      if (replay) replay.disabled = !finishedRecord();
      if (session?.nextPageGroupButton)
        session.nextPageGroupButton.disabled = !nextPageGroup() || !finishedRecord();
    }
  }
  function publish() {
    if (!session?.attempt || session.owner !== owner()) return;
    const active = session,
      revision = ++active.saveRevision;
    active.saveStatus = 'saving';
    updateStatus();
    const finish = (result) => {
      if (session !== active || active.owner !== owner() || revision !== active.saveRevision) return;
      if (result !== false && result?.ok !== false && !guardLatest()) return;
      active.saveStatus = result === false || result?.ok === false ? 'failed' : 'saved';
      updateStatus();
    };
    try {
      Promise.resolve(onProgress?.(copy(active.attempt), active.owner)).then(finish, () => finish(false));
    } catch {
      finish(false);
    }
  }
  function shell(body, footer = '') {
    const unit = getUnitMetadata(session.unitId);
    const node = dialog();
    node.dataset.stage = session.phase;
    node.dataset.unitId = session.unitId;
    node.dataset.wordId = current()?.id || '';
    node.dataset.promptMode =
      session.phase === 'try' && session.listening
        ? session.listeningPart === 'example'
          ? 'sentence-listening'
          : 'listening'
        : 'meaning';
    return `<div class="word-practice-shell"><div class="game-topbar"><div><span class="game-region">${symbol('book')} 原词卡小练习</span><span class="game-header-label">${h(unit.title)}</span></div><button type="button" class="close-button icon-button" data-action="word-practice-close" aria-label="${h(returnLabel())}" ${attributes()}>${symbol('close')}</button></div><div class="game-content">${session.sourceAttemptId && session.attempt ? `<p class="word-practice-resume-note">${session.sourceMode === 'resume' ? '已找回这次原词卡练习，保留原范围与已经确认的自查。' : session.sourceMode === 'marked' ? '只用这次确认标记还想再练的原词卡，再做一次小练习。' : '用这条记录的原词卡范围，再做一次新的小练习。'}</p>` : ''}${body}${session.attempt ? `<div id="word-practice-save-status" class="word-practice-save-status" data-state="${session.saveStatus}" role="status" aria-live="polite">${statusHtml()}</div>` : ''}</div>${footer}</div>`;
  }
  function renderLoading(failed = false) {
    clearCourseReference();
    session.phase = failed ? 'error' : 'loading';
    session.view++;
    clearListeningControls();
    clearComparisonControls();
    const wordEntryInvalid = failed && (session.wordEntryInvalid || session.exampleEntryInvalid);
    const groupEntryInvalid = failed && session.groupEntryInvalid;
    const entryInvalid = failed && (session.sentenceEntryInvalid || wordEntryInvalid || groupEntryInvalid);
    dialog().innerHTML = shell(
      `<h2 id="word-practice-title" class="game-prompt" tabindex="-1">${entryInvalid ? (groupEntryInvalid ? '这组词卡需要重新选择' : wordEntryInvalid ? '这张来源原词卡需要重新打开' : '所选原句需要重新选择') : failed ? '原词卡暂时没有加载好' : '正在准备这几张原词卡'}</h2><p class="context-line">${entryInvalid ? `${groupEntryInvalid ? '这组词卡、练习方式' : wordEntryInvalid ? '原词卡' : '原句'}或入口已更新，请${h(returnLabel())}重新选择。学习记录仍保留。` : failed ? `可以重试，也可以${h(returnLabel())}。` : '词义和例句来自这课的原教材。'}</p>${failed && !entryInvalid ? `<button type="button" class="primary-button" data-action="word-practice-load-retry" ${attributes()}>再试加载</button>` : ''}`,
    );
    focus($('word-practice-title'));
  }
  function renderQuestion(persist = true) {
    clearCourseReference();
    session.phase = 'try';
    session.view++;
    session.sentenceView++;
    clearComparisonControls();
    const word = current();
    recordFor();
    const promptChanged = recordPromptMode();
    if (!session) return;
    const listeningSentence = session.listening && session.listeningPart === 'example';
    const parts = listeningSentence ? getWordPracticeSentenceParts(word.example) : [];
    if (listeningSentence && !getWordPracticeSentenceSelection(word.example, session.sentenceChoice))
      session.sentenceChoice = 'all';
    const cue = session.listening
      ? renderWordPracticeListening(word, {
          attributes: listeningAttributes(),
          icon: symbol('sound'),
          part: session.listeningPart,
          sentenceCount: parts.length,
          choice: session.sentenceChoice,
        })
      : `<p class="word-practice-meaning">${h(word.translation)}</p><p class="context-line">${h(word.exampleTranslation)}</p>`;
    const title = listeningSentence
      ? '听原例句，试写一句'
      : session.listening
        ? '听原词，试着写出来'
        : session.retrying
          ? '遮住词卡，再回想一次'
          : '先自己回想这个词';
    const spellingInput = listeningSentence
      ? ''
      : `<div class="word-practice-spelling"><label for="word-practice-spelling">${session.listening ? '听到的英文词（可选）' : '也可以写出这个词（可选）'}</label><input id="word-practice-spelling" class="text-input" type="text" lang="en" maxlength="${MAX_WORD_PRACTICE_SPELLING_LENGTH}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="word-practice-spelling-note" ${attributes()} /><p id="word-practice-spelling-note">输入只用于这次对照，不写入档案。</p></div>`;
    const sentenceInput =
      session.listening && !listeningSentence
        ? ''
        : renderWordPracticeSentenceInput(attributes(), {
            listening: listeningSentence,
            icon: symbol('sound'),
          });
    const note = listeningSentence
      ? '原英文例句仍遮住。可以试写其中一句或自己的表达，再展开原例句对照，自行确认。'
      : session.listening
        ? '原英文和例句仍遮住。听词后试着拼写，再展开原词卡，自己对照和自查。'
        : session.retrying
          ? '刚才的原英文和例句已遮住。可以再写一次、在心里回想或自己说一句，然后展开对照。'
          : session.returnTo === 'word-card'
            ? '刚查阅过这词的原词卡，现在遮住回想。可以写出英文、在心里回想或说一句，然后展开对照。'
            : '可以先在心里回想，或自己说一句，再展开原词卡对照。这是自己的练习记录。';
    dialog().innerHTML = shell(
      `<p class="word-practice-position">第 ${session.index + 1} / ${session.words.length} 张词卡</p><h2 id="word-practice-title" class="game-prompt" tabindex="-1">${title}</h2>${cue}<div class="word-practice-prompt-tools"><button type="button" class="ghost-button word-practice-prompt-toggle" data-action="word-practice-dictation-toggle" aria-pressed="${session.listening}" ${attributes()}>${session.listening ? '回到中文回想' : '改成听词拼写'}</button>${session.listening ? '' : `<button type="button" class="ghost-button word-practice-prompt-toggle" data-action="word-practice-sentence-mode" ${attributes()}>改成听句试写</button>`}</div>${spellingInput}${sentenceInput}<p class="word-practice-note">${note}</p>`,
      `<div class="game-footer"><div class="game-actions word-practice-actions"><button type="button" class="primary-button" data-action="word-practice-reveal" data-method="after-try" ${attributes()}>我先尝试了，再看词卡 ${symbol('arrow')}</button><button type="button" class="ghost-button" data-action="word-practice-reveal" data-method="direct" ${attributes()}>直接看原词卡</button></div></div>`,
    );
    const spelling = $('word-practice-spelling');
    if (spelling) spelling.value = session.spelling;
    const sentence = $('word-practice-sentence');
    if (sentence) sentence.value = session.sentence;
    const sentenceOptions = $('word-practice-sentence-options');
    if (sentenceOptions) sentenceOptions.open = session.sentenceExpanded;
    const partOptions = $('word-practice-sentence-parts-options');
    if (partOptions) partOptions.open = session.sentencePartsExpanded;
    bindListeningControls();
    bindOwnReading();
    bindOwnComparison();
    updateSentenceReading();
    dialog().scrollTop = 0;
    focus($('word-practice-title'));
    if (persist || promptChanged) publish();
  }
  function renderCard() {
    const active = session;
    if (session.referenceRoot) {
      if (courseReferenceContext(session.referenceDetails))
        session.referenceExpanded = session.referenceDetails.open;
      else clearCourseReference();
    }
    if (session.differenceOptions?.isConnected) session.differenceExpanded = session.differenceOptions.open;
    const expanded = dialog()?.querySelector('[data-reading-options]')?.open ?? false;
    const spellingExpanded = $('word-practice-spelling-difference')?.open ?? false;
    session.sentenceEditExpanded =
      $('word-practice-sentence-edit-options')?.open ?? session.sentenceEditExpanded;
    session.sentenceCompareExpanded = session.compareOptions?.open ?? session.sentenceChoice !== 'all';
    stop();
    clearListeningControls();
    clearComparisonControls();
    session.phase = 'card';
    session.view++;
    session.sentenceView++;
    const word = current(),
      record = recordFor();
    if (!getWordPracticeSentenceSelection(word.example, session.sentenceChoice))
      session.sentenceChoice = 'all';
    const spelling = getWordPracticeSpellingCheck(session.spelling, word.english);
    const spellingDifference = renderWordPracticeSpellingDifference(session.spelling, word.english, {
      expanded: spellingExpanded,
    });
    const spellingFeedback =
      spelling.status === 'same' || spelling.status === 'different'
        ? `<p class="word-practice-spelling-feedback" data-spelling-status="${spelling.status}">你写的是 <span lang="en">${h(spelling.entered)}</span>。${spelling.status === 'same' ? '这次写法与原词卡一致。' : '这次写法与原词卡不同，可以对照再试。'}</p>${spellingDifference}`
        : '';
    const sentenceFeedback = renderWordPracticeSentenceFeedback(session.sentence, {
      attributes: attributes(),
      icon: symbol('sound'),
      retained: session.retainedSentence,
    });
    const authorReturn = sentenceFeedback
      ? `<button type="button" class="ghost-button word-practice-author-return" data-action="word-practice-author-return-to-writing" ${attributes()}>回到自己的试写修改</button>`
      : '';
    dialog().innerHTML = shell(
      `<p class="word-practice-position">第 ${session.index + 1} / ${session.words.length} 张词卡</p><h2 id="word-practice-title" class="game-prompt" tabindex="-1">对照原词卡，再做一次自查</h2><article class="word-practice-card" data-word-practice-card="${h(word.id)}"><h3 lang="en">${h(word.english)}</h3><p>${h(word.translation)}</p><p lang="en">${h(word.example)}</p><p>${h(word.exampleTranslation)}</p>${renderWordCardReading({ action: 'word-practice-listen', attributes: attributes(), icon: symbol('sound'), combinedLabel: '听词与原例句', expanded })}${authorReturn}</article>${spellingFeedback}${renderWordPracticeSentenceComparison(word.example, session.sentenceChoice, { attributes: listeningAttributes(), icon: symbol('sound'), expanded: session.sentenceCompareExpanded })}${sentenceFeedback}${record.confirmed ? '' : `${renderWordPracticeRetryModes(attributes())}<button type="button" class="ghost-button word-practice-hide" data-action="word-practice-hide" ${attributes()}>遮住词卡，再回想一次 ${symbol('rotate')}</button>`}<p class="word-practice-note">${session.retrying ? '你把刚才的原词卡遮住后，又回想了一次。' : record.didTry ? '你选择了先尝试，再对照。' : '你选择了直接对照原词卡。'} 自查反映这次练习；正式课程与到期回想另按原安排进行。</p><div class="word-practice-checks" role="group" aria-label="对照后怎样记录这张词卡"><button type="button" class="secondary-button" data-action="word-practice-confirm" data-outcome="self-checked" ${attributes()} ${record.confirmed ? 'disabled' : ''}>我已对照，自查过了</button><button type="button" class="ghost-button" data-action="word-practice-confirm" data-outcome="needs-practice" ${attributes()} ${record.confirmed ? 'disabled' : ''}>这个词还想再练</button></div>${record.confirmed ? `<p class="word-practice-feedback" role="status">${record.outcome === 'needs-practice' ? '这张标为还想再练。' : '这张已记录对照和自查。'}</p>` : ''}`,
      `<div class="game-footer"><div class="game-actions"><button type="button" class="primary-button" data-action="word-practice-next" ${attributes()} ${record.confirmed ? '' : 'disabled'}>${session.index === session.words.length - 1 ? '完成这次小练习' : '继续下一张'} ${symbol('arrow')}</button></div></div>`,
    );
    const editor = $('word-practice-sentence-edit');
    if (editor) editor.value = session.sentence;
    const editOptions = $('word-practice-sentence-edit-options');
    if (editOptions) editOptions.open = session.sentenceEditExpanded;
    bindComparisonControls();
    bindOwnReading();
    bindOwnComparison();
    bindCourseReference();
    bindAuthorReturn();
    bindRetryModes();
    updateSentenceReading();
    if (session !== active || active.owner !== owner()) return;
    const card = dialog().querySelector('[data-word-practice-card]');
    if (card?.dataset.wordPracticeCard === word.id) {
      record.cardSeen = true;
      onExpose?.(
        [...new Set([word.id, ...getDisplayedEnglishWordIds([word.english, word.example])])],
        session.owner,
      );
    }
    dialog().scrollTop = 0;
    focus($('word-practice-title'));
  }
  function currentPracticeMode() {
    if (session.phase === 'finished' && session.repeatMode) return session.repeatMode;
    return session.listening
      ? session.listeningPart === 'example'
        ? 'listening-sentence'
        : 'dictation'
      : 'recall';
  }
  function repeatModeNote(mode) {
    const label = WORD_PRACTICE_GROUP_MODES.find((item) => item.id === mode)?.label;
    const record = {
      mode: 'replay',
      unitId: session.attempt.unitId,
      wordIds: session.attempt.wordIds,
      attempt: session.attempt,
    };
    if (
      mode === 'listening-sentence' &&
      session.words.some(
        (word) => getWordPracticeReplaySentenceChoice(record, session.unitId, word) !== 'all',
      )
    )
      return `下一轮用${label}，从所选范围的第一张开始；有选句记录的词卡会沿用原句，也可换句或听整段。上一轮试写会清空，自查记录保留。`;
    return `下一轮用${label}，从所选范围的第一张开始；上一轮的试写和原句选段会清空，自查记录保留。`;
  }
  function repeatModeContext(input = false) {
    const active = session,
      root = active?.repeatModeRoot,
      select = active?.repeatModeSelect,
      note = active?.repeatModeNote;
    if (
      !active ||
      active.phase !== 'finished' ||
      !dialog()?.open ||
      active.owner !== owner() ||
      !root ||
      root !== dialog().querySelector('[data-word-practice-repeat-mode]') ||
      !dialog().contains(root) ||
      root.outerHTML !== active.repeatModeMarkup ||
      !select ||
      select.parentNode !== root ||
      select !== root.querySelector('#word-practice-repeat-mode') ||
      !note ||
      note.parentNode !== root ||
      note !== root.querySelector('#word-practice-repeat-mode-note') ||
      note.textContent !== repeatModeNote(active.repeatMode) ||
      root.childNodes.length !== active.repeatModeChildren.length ||
      active.repeatModeChildren.some((node, i) => root.childNodes[i] !== node) ||
      select.isConnected === false ||
      select.disabled ||
      select.dataset.practiceProfile !== active.owner ||
      select.dataset.practiceToken !== String(active.token) ||
      select.dataset.practiceView !== String(active.view) ||
      (!input && select.value !== active.repeatMode)
    )
      return null;
    return active;
  }
  function renderFinished() {
    clearCourseReference();
    clearListeningControls();
    clearComparisonControls();
    session.phase = 'finished';
    session.view++;
    session.spelling = '';
    session.sentence = '';
    session.retainedSentence = '';
    session.differenceExpanded = false;
    resetRetainedChoice();
    session.retainedExpanded = false;
    session.comparisonRevision++;
    resetOwnChoice();
    session.ownExpanded = false;
    session.sentenceComposing = false;
    session.sentenceEditExpanded = false;
    session.retrying = false;
    session.sentenceChoice = 'all';
    session.sentencePartsExpanded = false;
    session.sentenceCompareExpanded = false;
    const needs = session.attempt.rounds.filter((round) => round.outcome === 'needs-practice').length;
    const canOfferCourse = typeof onCourse === 'function' && typeof getSavedProgress === 'function';
    const canOfferReplay =
      typeof getProgress === 'function' &&
      typeof getSavedProgress === 'function' &&
      needs < session.words.length;
    session.repeatMode = currentPracticeMode();
    const repeatControls =
      canOfferReplay || needs
        ? `<div class="word-practice-repeat-mode" data-word-practice-repeat-mode><label for="word-practice-repeat-mode">下一轮怎么练</label><select id="word-practice-repeat-mode" class="text-input" aria-describedby="word-practice-repeat-mode-note" ${attributes()}>${WORD_PRACTICE_GROUP_MODES.map((mode) => `<option value="${mode.id}"${mode.id === session.repeatMode ? ' selected=""' : ''}>${mode.label}</option>`).join('')}</select><p id="word-practice-repeat-mode-note" class="word-practice-note">${h(repeatModeNote(session.repeatMode))}</p></div>`
        : '';
    const course = getUnitMetadata(session.attempt.unitId);
    const active = session;
    const next = nextPageGroup();
    if (session !== active) return;
    const nextButton = next
      ? `<button type="button" class="secondary-button" data-action="word-practice-next-page-group" ${attributes()} ${finishedRecord() ? '' : 'disabled'}>${next.nextPage === next.page ? '看本页下一组' : '看下一词页首组'} ${next.nextWordIds.length} 张词卡 ${symbol('arrow')}</button>`
      : '';
    dialog().innerHTML = shell(
      `<h2 id="word-practice-title" class="game-prompt" tabindex="-1">这几张原词卡，已经对照过了</h2><p class="context-line">完成 ${session.words.length} 张词卡的小练习${needs ? `，其中 ${needs} 张标为还想再练` : ''}。</p><ul class="word-practice-results">${session.words.map((word) => `<li><strong lang="en">${h(word.english)}</strong><span>${h(word.translation)}</span><span>${session.attempt.rounds.find((round) => round.wordId === word.id).outcome === 'needs-practice' ? '还想再练' : '已对照、自查'}</span></li>`).join('')}</ul><p class="word-practice-note">小练习单独留下记录。${session.returnTo === 'word-card' ? '可以回到刚才的来源词卡和词库查询。' : session.returnTo === 'word-library' ? '可以回到刚才的学过词库，保留查询与范围。' : session.fromRecord ? '可以回到刚才的练习记录继续查看。' : '可以回到原预览继续查词。'}</p>${repeatControls}${canOfferCourse ? '<p id="word-practice-course-note" class="word-practice-note">也可以进入这些词卡所在的原课，练完整的小任务。原课有未完进度时，会接着上次的位置；小练习与课程分别记录。</p>' : ''}`,
      `<div class="game-footer"><div class="game-actions word-practice-finished-actions">${nextButton}${canOfferCourse ? `<button type="button" class="primary-button" data-action="word-practice-course" aria-describedby="word-practice-course-note" ${attributes()} ${finishedRecord() ? '' : 'disabled'}>继续原课：${h(course.title)} ${symbol('arrow')}</button>` : ''}${canOfferReplay ? `<button type="button" class="secondary-button" data-action="word-practice-replay" ${attributes()} ${finishedRecord() ? '' : 'disabled'}>再练这次 ${session.words.length} 张词卡 ${symbol('rotate')}</button>` : ''}${needs && typeof getProgress === 'function' ? `<button type="button" class="secondary-button" data-action="word-practice-marked-practice" ${attributes()} ${session.saveStatus === 'saved' && (typeof getSavedProgress !== 'function' || finishedRecord()) ? '' : 'disabled'}>再试这 ${needs} 张标记词卡 ${symbol('rotate')}</button>` : ''}<button type="button" class="${canOfferCourse ? 'ghost-button' : 'primary-button'}" data-action="word-practice-close" ${attributes()}>${h(returnLabel())} ${symbol('arrow')}</button></div></div>`,
    );
    session.nextPageGroupButton = dialog().querySelector('[data-action="word-practice-next-page-group"]');
    session.repeatModeRoot = dialog().querySelector('[data-word-practice-repeat-mode]');
    session.repeatModeSelect = dialog().querySelector('#word-practice-repeat-mode');
    session.repeatModeNote = dialog().querySelector('#word-practice-repeat-mode-note');
    session.repeatModeMarkup = session.repeatModeRoot?.outerHTML;
    session.repeatModeChildren = [...(session.repeatModeRoot?.childNodes ?? [])];
    dialog().scrollTop = 0;
    focus($('word-practice-title'));
  }
  async function loadCards() {
    const active = session,
      token = ++generation;
    active.token = token;
    renderLoading();
    try {
      const content = await loadContent(active.unitId);
      if (session !== active || active.token !== token || active.owner !== owner()) return;
      const model = getUnitPreviewModel(content);
      if (!model || model.id !== active.unitId) {
        active.groupEntryInvalid = Boolean(active.groupEntry);
        active.wordEntryInvalid = Boolean(active.wordEntry);
        active.exampleEntryInvalid = Boolean(active.exampleEntry);
        throw new Error('original-word-course-mismatch');
      }
      const words = active.wordIds.map((id) => model?.words.find((word) => word.id === id));
      if (words.some((word) => !word)) {
        active.groupEntryInvalid = Boolean(active.groupEntry);
        active.wordEntryInvalid = Boolean(active.wordEntry);
        active.exampleEntryInvalid = Boolean(active.exampleEntry);
        throw new Error('missing-original-word');
      }
      if (refreshProgress?.() === false || session !== active || active.owner !== owner()) return;
      if (active.groupEntry) {
        const entry = resolveWordPracticeGroupEntry(active.groupEntry, active.unitId, active.wordIds);
        const sourceCurrent = sentenceEntryCurrent(active.groupEntry);
        if (session !== active || active.token !== token || active.owner !== owner()) return;
        if (!entry || !sourceCurrent) {
          active.groupEntryInvalid = true;
          throw new Error('original-group-entry-changed');
        }
        active.listening = entry.mode !== 'recall';
        active.listeningPart = entry.mode === 'listening-sentence' ? 'example' : 'word';
        active.sentenceChoice = 'all';
        active.sentenceExpanded = active.listening && active.listeningPart === 'example';
      }
      if (active.wordEntry) {
        const entry = resolveWordPracticeWordEntry(active.wordEntry, active.unitId, words[0]),
          sourceCurrent = sentenceEntryCurrent(active.wordEntry);
        if (session !== active || active.token !== token || active.owner !== owner()) return;
        if (!entry || !sourceCurrent) {
          active.wordEntryInvalid = true;
          throw new Error('original-word-entry-changed');
        }
        active.listening = true;
        active.listeningPart = 'word';
      }
      if (active.sentenceEntry) {
        const entry = resolveWordPracticeSentenceEntry(active.sentenceEntry, active.unitId, words[0]);
        const sourceCurrent = sentenceEntryCurrent(active.sentenceEntry);
        if (session !== active || active.token !== token || active.owner !== owner()) return;
        if (!entry || !sourceCurrent) {
          active.sentenceEntryInvalid = true;
          throw new Error('original-sentence-entry-changed');
        }
        active.listening = true;
        active.listeningPart = 'example';
        active.sentenceChoice = entry.choice;
        active.sentenceExpanded = true;
        active.sentencePartsExpanded = true;
      }
      if (active.exampleEntry) {
        const entry = resolveWordPracticeExampleEntry(active.exampleEntry, active.unitId, words[0]),
          sourceCurrent = sentenceEntryCurrent(active.exampleEntry);
        if (session !== active || active.token !== token || active.owner !== owner()) return;
        if (!entry || !sourceCurrent) {
          active.exampleEntryInvalid = true;
          throw new Error('original-example-entry-changed');
        }
        active.listening = true;
        active.listeningPart = 'example';
        active.sentenceChoice = 'all';
        active.sentenceExpanded = true;
      }
      const record = active.sourceAttemptId
        ? (active.sourceMode === 'marked' ? getWordPracticeMarkedPractice : getWordPracticeRecordPractice)(
            getProgress?.(),
            active.sourceAttemptId,
          )
        : null;
      if (
        active.sourceAttemptId &&
        (!record ||
          record.mode !== active.sourceMode ||
          recordRevision(record.attempt) !== active.sourceRevision)
      ) {
        stale();
        return;
      }
      active.words = words;
      Object.defineProperty(active, 'courseWords', {
        value: model.words,
        writable: false,
        configurable: true,
      });
      active.sentenceEntry = null;
      active.wordEntry = null;
      active.exampleEntry = null;
      active.groupEntry = null;
      active.index = record?.mode === 'resume' ? record.wordIndex : 0;
      active.replaySentenceChoices = new Map(
        record &&
          ['replay', 'marked'].includes(record.mode) &&
          active.listening &&
          active.listeningPart === 'example'
          ? words.map((word) => [word.id, getWordPracticeReplaySentenceChoice(record, active.unitId, word)])
          : [],
      );
      if (record && record.mode !== 'resume' && active.listening && active.listeningPart === 'example') {
        active.sentenceChoice = active.replaySentenceChoices.get(words[active.index].id) ?? 'all';
        active.sentencePartsExpanded = active.sentenceChoice !== 'all';
        active.sentenceCompareExpanded = active.sentenceChoice !== 'all';
      }
      if (record?.mode === 'resume') {
        const promptMode = record.promptMode;
        active.listening = promptMode !== 'recall';
        active.listeningPart = promptMode === 'listening-sentence' ? 'example' : 'word';
        active.sentenceExpanded = promptMode === 'listening-sentence';
        const choice = record.promptSentenceIndex === undefined ? 'all' : String(record.promptSentenceIndex);
        active.sentenceChoice =
          promptMode === 'listening-sentence'
            ? (getWordPracticeSentenceSelection(words[active.index].example, choice)?.choice ?? 'all')
            : 'all';
        active.sentencePartsExpanded = active.sentenceChoice !== 'all';
        active.sentenceCompareExpanded = active.sentenceChoice !== 'all';
      }
      active.attempt =
        record?.mode === 'resume'
          ? copy(record.attempt)
          : {
              id: newId(),
              unitId: active.unitId,
              wordIds: [...active.wordIds],
              startedAt: Date.now(),
              endedAt: null,
              completed: false,
              rounds: [],
            };
      if (
        record?.mode === 'resume' &&
        record.promptSentenceIndex !== undefined &&
        active.sentenceChoice === 'all'
      )
        recordPromptMode({ preserveTime: true });
      if (session !== active) return;
      if (record?.mode === 'resume' && record.phase === 'card') {
        renderCard();
        publish();
      } else renderQuestion();
    } catch {
      if (session === active && active.token === token && active.owner === owner()) renderLoading(true);
    }
  }
  function sentenceEntryCurrent(entry) {
    try {
      return typeof entry?.isCurrent === 'function' && entry.isCurrent() === true;
    } catch {
      return false;
    }
  }
  async function beginWith(
    unitId,
    words,
    button,
    record = null,
    returnTo = 'record',
    sentenceEntry = null,
    wordEntry = null,
    exampleEntry = null,
    pageGroupEntry = null,
    groupEntry = null,
    initialMode = 'recall',
  ) {
    if (isActive() || !dialog()) return false;
    const ids = getWordPracticeTargets(unitId, words);
    const profileId = owner();
    if (!ids.length || typeof profileId !== 'string' || !profileId) return false;
    if (
      !WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === initialMode) ||
      (record?.mode === 'resume' && initialMode !== 'recall')
    )
      return false;
    let initialGroupEntry = null;
    if (groupEntry != null) {
      initialGroupEntry = resolveWordPracticeGroupEntry(groupEntry, unitId, ids);
      if (
        record ||
        sentenceEntry ||
        wordEntry ||
        exampleEntry ||
        !initialGroupEntry ||
        !sentenceEntryCurrent(initialGroupEntry) ||
        isActive() ||
        owner() !== profileId ||
        !dialog() ||
        !button ||
        button.disabled ||
        button.isConnected !== true
      )
        return false;
    }
    let initialEntry = null,
      initialWordEntry = null,
      initialExampleEntry = null;
    if ([wordEntry, sentenceEntry, exampleEntry].filter((entry) => entry != null).length > 1) return false;
    if (exampleEntry != null) {
      const selection = resolveWordPracticeExampleEntry(exampleEntry, unitId, {
        ...exampleEntry,
        id: exampleEntry?.wordId,
      });
      if (
        record ||
        ids.length !== 1 ||
        ids[0] !== selection?.wordId ||
        !sentenceEntryCurrent(exampleEntry) ||
        isActive() ||
        owner() !== profileId ||
        !dialog() ||
        !button ||
        button.disabled ||
        button.isConnected !== true
      )
        return false;
      initialExampleEntry = Object.freeze({ ...selection, isCurrent: exampleEntry.isCurrent });
    }
    if (wordEntry !== null && wordEntry !== undefined) {
      const selection = resolveWordPracticeWordEntry(wordEntry, unitId, {
        ...wordEntry,
        id: wordEntry?.wordId,
      });
      if (
        record ||
        sentenceEntry != null ||
        ids.length !== 1 ||
        ids[0] !== selection?.wordId ||
        !sentenceEntryCurrent(wordEntry) ||
        isActive() ||
        owner() !== profileId ||
        !dialog() ||
        button?.disabled ||
        button?.isConnected === false
      )
        return false;
      initialWordEntry = Object.freeze({ ...selection, isCurrent: wordEntry.isCurrent });
    }
    if (sentenceEntry !== null && sentenceEntry !== undefined) {
      const selection = resolveWordPracticeSentenceEntry(sentenceEntry, unitId, {
        ...sentenceEntry,
        id: sentenceEntry?.wordId,
      });
      if (
        record ||
        ids.length !== 1 ||
        ids[0] !== selection?.wordId ||
        !sentenceEntryCurrent(sentenceEntry) ||
        isActive() ||
        owner() !== profileId ||
        !dialog() ||
        button?.disabled ||
        button?.isConnected === false
      )
        return false;
      initialEntry = Object.freeze({ ...selection, isCurrent: sentenceEntry.isCurrent });
    }
    const destination =
      returnTo === 'word-card' || returnTo === 'word-library'
        ? returnTo
        : record && returnTo !== 'preview'
          ? 'record'
          : 'preview';
    origin = button || globalThis.document?.activeElement;
    session = {
      unitId,
      wordIds: ids,
      groupEntry: initialGroupEntry,
      groupEntryInvalid: false,
      nextPageGroup:
        !record && !sentenceEntry && !wordEntry && !exampleEntry
          ? resolveWordPracticePageGroupEntry(pageGroupEntry, unitId, ids)
          : null,
      nextPageGroupButton: null,
      owner: profileId,
      token: ++generation,
      words: null,
      courseWords: null,
      referenceRoot: null,
      referenceChoice: '',
      referenceExpanded: false,
      referenceRevision: 0,
      referenceLocationRevision: 0,
      referenceLocationChoice: '0',
      referenceLocationControls: new Map(),
      referenceContextReadingRoot: null,
      referenceContextReadingControls: new Map(),
      referenceRendered: null,
      referenceReadingRoot: null,
      referenceReadingRevision: 0,
      referenceReadingControls: new Map(),
      referenceSentenceControls: new Map(),
      referenceSentenceChoice: 'all',
      referenceSentenceSelection: null,
      referenceSentenceRevision: 0,
      referenceSentenceExpanded: false,
      attempt: null,
      index: 0,
      phase: 'loading',
      repeatMode: null,
      replaySentenceChoices: new Map(),
      repeatModeRoot: null,
      repeatModeSelect: null,
      repeatModeNote: null,
      repeatModeMarkup: '',
      repeatModeChildren: [],
      saveStatus: 'idle',
      saveRevision: 0,
      sourceAttemptId: record?.attempt.id || null,
      sourceMode: record?.mode || null,
      sourceRevision: record ? recordRevision(record.attempt) : null,
      sentenceEntry: initialEntry,
      sentenceEntryInvalid: false,
      wordEntry: initialWordEntry,
      wordEntryInvalid: false,
      exampleEntry: initialExampleEntry,
      exampleEntryInvalid: false,
      fromRecord: destination === 'record',
      returnTo: destination,
      recorded: record?.mode === 'resume',
      spelling: '',
      sentence: '',
      retainedSentence: '',
      retainedChoice: 'all',
      retainedSelection: null,
      retainedRevision: 0,
      retainedExpanded: false,
      retainedHost: null,
      retainedOptions: null,
      retainedSelect: null,
      retainedRegion: null,
      retainedRegionMarkup: '',
      retainedSteps: new Map(),
      retainedWholeEntry: null,
      retainedOptionMarkup: '',
      retainedLabel: null,
      retainedStatus: null,
      comparisonRevision: 0,
      differenceExpanded: false,
      differenceRoot: null,
      differenceOptions: null,
      differenceRevision: 0,
      differenceChoice: '',
      differenceSelection: null,
      differenceSteps: new Map(),
      changeReadingRoot: null,
      changeReadingScope: null,
      changeReadingBoundRoot: null,
      changeReadingRevision: 0,
      comparisonRoot: null,
      comparisonControls: new Map(),
      comparisonParents: new Map(),
      comparisonReturnEntry: null,
      authorReturnEntry: null,
      retryModeEntries: new Map(),
      retainedRoot: null,
      currentCompareRoot: null,
      comparisonRetainedText: null,
      comparisonCurrentText: null,
      comparisonStatus: null,
      comparisonContent: null,
      comparisonEmpty: null,
      ownRevision: 0,
      ownChoice: 'all',
      ownSelection: null,
      ownExpanded: false,
      ownRoot: null,
      ownHost: null,
      ownInput: null,
      ownEditor: null,
      ownEdit: null,
      ownPlay: null,
      ownStop: null,
      ownOptions: null,
      ownSelect: null,
      ownRegion: null,
      ownRendered: null,
      ownSelectionRendered: null,
      ownSteps: new Map(),
      ownWholeEntry: null,
      sentenceComposing: false,
      sentenceExpanded: initialMode === 'listening-sentence',
      sentenceEditExpanded: false,
      listening: initialMode !== 'recall',
      listeningPart: initialMode === 'listening-sentence' ? 'example' : 'word',
      sentenceChoice: 'all',
      sentenceView: 0,
      listeningPanel: null,
      dictationRoot: null,
      dictationPlay: null,
      dictationStop: null,
      dictationControls: new Set(),
      sentenceSelect: null,
      sentencePartsOptions: null,
      sentenceSequence: null,
      sentenceSteps: new Map(),
      sentenceWholeEntry: null,
      compareOptions: null,
      compareSelect: null,
      compareRegion: null,
      compareRoot: null,
      comparePlay: null,
      compareStop: null,
      compareControls: new Set(),
      compareSteps: new Map(),
      sentenceCompareExpanded: false,
      sentencePartsExpanded: false,
      retrying: false,
      view: 0,
    };
    stop();
    renderLoading();
    if (openDialog) openDialog(dialog());
    else dialog().showModal?.();
    void loadCards();
    return true;
  }
  function begin(unitId, words, button, options = {}) {
    return beginWith(
      unitId,
      words,
      button,
      null,
      options?.returnTo,
      options?.sentenceEntry,
      options?.wordEntry,
      options?.exampleEntry,
      options?.nextPageGroup,
      options?.groupEntry,
    );
  }
  function beginRecord(attemptId, button, options = {}) {
    if (isActive() || typeof getProgress !== 'function' || refreshProgress?.() === false) return false;
    const record = getWordPracticeRecordPractice(getProgress(), attemptId);
    const initialMode = options?.initialMode ?? (record?.mode === 'replay' ? record.promptMode : 'recall');
    if (
      !record ||
      !WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === initialMode) ||
      (record.mode === 'resume' && options?.initialMode != null && options.initialMode !== 'recall') ||
      (typeof options?.expectedSnapshot === 'string' &&
        JSON.stringify(record.attempt) !== options.expectedSnapshot)
    )
      return false;
    void beginWith(
      record.unitId,
      record.wordIds,
      button,
      record,
      options?.returnTo,
      null,
      null,
      null,
      null,
      null,
      initialMode,
    );
    return true;
  }
  function beginMarked(attemptId, button, options = {}) {
    if (isActive() || typeof getProgress !== 'function' || refreshProgress?.() === false) return false;
    const marked = getWordPracticeMarkedPractice(getProgress(), attemptId);
    const initialMode = options?.initialMode ?? marked?.promptMode ?? 'recall';
    if (
      !marked ||
      !WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === initialMode) ||
      (typeof options?.expectedSnapshot === 'string' &&
        JSON.stringify(marked.attempt) !== options.expectedSnapshot)
    )
      return false;
    void beginWith(
      marked.unitId,
      marked.wordIds,
      button,
      marked,
      options?.returnTo,
      null,
      null,
      null,
      null,
      null,
      initialMode,
    );
    return true;
  }
  function cancel(options = {}) {
    const id = options.target?.id;
    if (id && id !== 'word-practice-dialog') return false;
    if (!session && !dialog()?.open) return false;
    options.preventDefault?.();
    if (options.record !== false && session?.attempt && !guardLatest()) return true;
    if (
      session?.attempt &&
      !session.attempt.completed &&
      options.record !== false &&
      session.owner === owner()
    ) {
      session.attempt.endedAt = stamp();
      publish();
    }
    session = null;
    generation++;
    stop();
    if (dialog()?.open) {
      if (closeDialog) closeDialog(dialog());
      else dialog().close?.();
    }
    if (dialog() && !dialog().open) {
      dialog().innerHTML = '';
      dialog().dataset.stage = 'closed';
      dialog().dataset.wordId = '';
    }
    const handled = options.notify !== false && onClose?.();
    if (options.restore !== false && !handled) {
      const target = origin?.isConnected && origin.getClientRects?.().length ? origin : getReturnFocus?.();
      target?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      focus(target);
    }
    return true;
  }
  function validControl(button, action) {
    if (!session || !dialog()?.open || button?.isConnected === false || !dialog().contains(button))
      return false;
    if (session.owner !== owner()) {
      cancel({ record: false, restore: false });
      return false;
    }
    const valid =
      button.dataset.practiceProfile === session.owner &&
      button.dataset.practiceToken === String(session.token) &&
      button.dataset.practiceView === String(session.view) &&
      (['word-practice-close', 'word-practice-load-retry', 'word-practice-save-retry'].includes(action) ||
        button.dataset.practiceWord === current()?.id);
    return valid && guardLatest();
  }
  function handleAction(action, button) {
    if (!action?.startsWith('word-practice-')) return false;
    if (button?.disabled || !validControl(button, action)) return true;
    if (referenceContextReadingActions.has(button) || action.startsWith('word-practice-reference-context-')) {
      const context = referenceContextReadingContext(button);
      if (!context || action !== context.action) return true;
      if (action.endsWith('-stop')) referenceContextReading.stop({ onlyIfPlaying: true });
      else {
        const { active, root, scope } = context;
        referenceContextReading.playText(
          scope.sentenceText,
          'context',
          scope.sentenceLabel,
          () =>
            session === active &&
            referenceContextReadingContext(button)?.root === root &&
            active.referenceLocationScope === scope,
        );
      }
      return true;
    }
    if (referenceLocationActions.has(button) || action.startsWith('word-practice-reference-locate-')) {
      let context = referenceLocationContext(button);
      if (!context || action !== context.action) return true;
      if (
        !['word-practice-reference-locate-word', 'word-practice-reference-locate-sentence'].includes(action)
      ) {
        const active = context.active,
          next = getWordPracticeCourseReferenceLocationStep(
            active.unitId,
            active.referenceDraft,
            active.referenceWords.find((item) => item.id === active.referenceChoice),
            active.referenceLocationChoice,
            action.slice('word-practice-reference-locate-'.length),
          );
        if (!next) return true;
        const expected = getWordPracticeCourseReferenceLocationSentence(
          active.unitId,
          active.referenceDraft,
          active.referenceWords.find((item) => item.id === active.referenceChoice),
          next.choice,
        );
        if (!expected) return true;
        bindReferenceLocation(next.choice);
        button = active.referenceLocationButton;
        context = referenceLocationContext(button);
        if (
          !context ||
          context.active !== active ||
          JSON.stringify(context.scope) !== JSON.stringify(expected)
        )
          return true;
      }
      const { active, input, editor, scope } = context;
      const edit = getWordPracticeCourseReferenceLocationEdit(
        active.unitId,
        active.referenceDraft,
        active.referenceWords.find((item) => item.id === active.referenceChoice),
        active.referenceLocationChoice,
        action === 'word-practice-reference-locate-sentence' ? 'sentence' : 'word',
      );
      if (!edit || Object.keys(scope).some((key) => scope[key] !== edit[key])) return true;
      editor.open = true;
      if (session !== active || referenceLocationContext(button)?.scope !== scope || !editor.open)
        return true;
      input.setSelectionRange(edit.editStart, edit.editEnd, 'forward');
      input.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      if (
        session === active &&
        referenceLocationContext(button)?.scope === scope &&
        input.selectionStart === edit.editStart &&
        input.selectionEnd === edit.editEnd &&
        input.value.slice(edit.editStart, edit.editEnd) === edit.editText
      )
        focus(input);
      return true;
    }
    if (referenceReturnActions.has(button) || action === 'word-practice-reference-return-to-writing') {
      const context = referenceReturnContext(button);
      if (!context || action !== 'word-practice-reference-return-to-writing') return true;
      const { active, input, editor } = context;
      const selection = [input.selectionStart, input.selectionEnd, input.selectionDirection];
      editor.open = true;
      if (session !== active || referenceReturnContext(button)?.input !== input || !editor.open) return true;
      input.setSelectionRange(...selection);
      input.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      if (session === active && referenceReturnContext(button)?.input === input) focus(input);
      return true;
    }
    if (referenceSentenceActions.has(button) || action.startsWith('word-practice-reference-sentence-')) {
      const direction = action.slice('word-practice-reference-sentence-'.length),
        context = referenceSentenceStepContext(button, direction);
      if (!context) return true;
      const { active, word } = context,
        selected = getWordPracticeCourseReferenceSentenceStep(
          active.unitId,
          word,
          active.referenceSentenceChoice,
          direction,
        );
      if (!selected || !changeReferenceSentence(selected, active.referenceSentenceSelect)) return true;
      const exampleButton = active.referenceReadingControls.get('word-practice-reference-listen-example'),
        next = courseReferenceReadingContext(exampleButton);
      if (!next || session !== active) return true;
      const revision = active.referenceReadingRevision;
      referenceReading.playText(
        selected.text,
        'example',
        selected.label,
        () =>
          session === active &&
          active.referenceReadingRevision === revision &&
          courseReferenceReadingContext(exampleButton)?.root === next.root,
      );
      if (session === active && courseReferenceReadingContext(exampleButton)?.root === next.root) {
        const target = active.referenceSentenceControls.get(direction);
        focus(target?.disabled ? active.referenceSentenceSelect : target);
      }
      return true;
    }
    if (referenceReadingActions.has(button) || action.startsWith('word-practice-reference-')) {
      const context = courseReferenceReadingContext(button);
      if (!context || referenceReadingActions.get(button)?.action !== action) return true;
      if (action.endsWith('-stop')) referenceReading.stop({ onlyIfPlaying: true });
      else {
        const { active, word, root, selected } = context;
        const revision = active.referenceReadingRevision;
        referenceReading.playText(
          button.dataset.readingPart === 'word' ? word.english : selected.text,
          button.dataset.readingPart,
          button.dataset.readingPart === 'word' ? '查阅的词' : selected.label,
          () =>
            session === active &&
            active.referenceReadingRevision === revision &&
            courseReferenceReadingContext(button)?.root === root,
        );
      }
      return true;
    }
    if (differenceActions.has(button) || action.startsWith('word-practice-own-change-')) {
      if (
        changeReadingActions.has(button) ||
        ['word-practice-own-change-listen', 'word-practice-own-change-listen-stop'].includes(action)
      ) {
        const context = ownChangeReadingContext(button);
        if (!context || changeReadingActions.get(button) !== action) return true;
        if (action.endsWith('-stop')) changeReading.stop({ onlyIfPlaying: true });
        else {
          const { active, scope, root } = context,
            revision = active.changeReadingRevision;
          changeReading.playText(
            scope.text,
            'change',
            scope.label,
            () =>
              session === active &&
              active.changeReadingRevision === revision &&
              ownChangeReadingContext(button)?.root === root,
          );
        }
        return true;
      }
      if (action !== 'word-practice-own-change-edit') {
        const direction = action.slice('word-practice-own-change-'.length);
        if (!ownChangeStepContext(button, direction)) return true;
        const selected = getWordPracticeOwnChangeStep(
          session.sentence,
          session.retainedSentence,
          session.differenceChoice,
          direction,
        );
        if (!selected) return true;
        const active = session;
        changeOwnChange(selected);
        if (session !== active) return true;
        const next = session.differenceSteps.get(direction);
        focus(next && !next.disabled ? next : session.differenceSelect);
        return true;
      }
      const context = ownChangeContext(button);
      if (!context?.selected) return true;
      const { active, input, editor, selected } = context;
      editor.open = true;
      if (active.phase === 'card') active.sentenceEditExpanded = true;
      else active.sentenceExpanded = true;
      focus(input);
      if (!ownChangeContext(button)) return true;
      input.setSelectionRange(selected.start, selected.end, 'forward');
      input.scrollIntoView({ block: 'center' });
      return true;
    }
    if (action === 'word-practice-retained-sentence-all') {
      const entry = retainedWholeContext(button);
      if (!entry) return true;
      const { active, word, text } = entry,
        input = active.ownInput,
        inputValue = input.value,
        ownRevision = active.ownRevision,
        composing = active.sentenceComposing,
        selection = [input.selectionStart, input.selectionEnd, input.selectionDirection],
        selected = getWordPracticeRetainedSentenceSelection(text, 'all');
      if (!selected || selected.text !== text) return true;
      if (
        !changeRetainedChoice(selected, active.retainedSelect, {
          whole: true,
          isCurrent: () => retainedWholeContext(button) === entry,
        })
      )
        return true;
      const play = active.comparisonControls.get('word-practice-own-compare-retained-listen'),
        view = active.view,
        revision = active.retainedRevision,
        comparisonRevision = active.comparisonRevision,
        focusBefore = input.ownerDocument.activeElement;
      const isCurrent = () =>
        session === active &&
        active.view === view &&
        active.retainedRevision === revision &&
        active.comparisonRevision === comparisonRevision &&
        current() === word &&
        active.retainedSentence === text &&
        active.retainedChoice === 'all' &&
        retainedWholeSourceCurrent(entry) &&
        ownComparisonContext(play)?.root === entry.comparisonRoot;
      if (!isCurrent()) return true;
      retainedReading.playText(selected.text, 'retained', selected.label, isCurrent);
      if (
        isCurrent() &&
        active.ownRevision === ownRevision &&
        active.sentenceComposing === composing &&
        active.ownInput === input &&
        input.value === inputValue &&
        [input.selectionStart, input.selectionEnd, input.selectionDirection].every(
          (value, index) => value === selection[index],
        ) &&
        focusBefore !== input &&
        input.ownerDocument.activeElement === focusBefore
      )
        focus(play);
      return true;
    }
    if (retainedActions.has(button) || action.startsWith('word-practice-retained-sentence-')) {
      const direction = action.slice('word-practice-retained-sentence-'.length);
      if (!retainedStepContext(button, direction)) return true;
      const selected = getWordPracticeRetainedSentenceStep(
        session.retainedSentence,
        session.retainedChoice,
        direction,
      );
      if (!selected) return true;
      const active = session;
      if (!changeRetainedChoice(selected, active.retainedSelect, { choosing: true })) return true;
      if (session !== active || active.retainedChoice !== selected.choice) return true;
      const play = active.comparisonControls.get('word-practice-own-compare-retained-listen');
      if (ownComparisonContext(play)) handleOwnComparison('word-practice-own-compare-retained-listen', play);
      const next = active.retainedSteps.get(direction);
      focus(next && !next.disabled ? next : active.retainedSelect);
      return true;
    }
    if (retryModeActions.has(button) || action === 'word-practice-retry-listening') {
      const entry = retryModeContext(button);
      if (!entry || action !== 'word-practice-retry-listening') return true;
      const { active } = entry,
        revision = active.ownRevision;
      stop();
      if (retryModeContext(button) !== entry || active.ownRevision !== revision) return true;
      active.listening = true;
      active.listeningPart = entry.part;
      resetCardRetry();
      return true;
    }
    if (authorReturnActions.has(button) || action === 'word-practice-author-return-to-writing') {
      const entry = authorReturnContext(button);
      if (entry && action === 'word-practice-author-return-to-writing')
        returnToWriting(entry, button, authorReturnContext);
      return true;
    }
    if (comparisonReturnActions.has(button) || action === 'word-practice-comparison-return-to-writing') {
      const entry = comparisonReturnContext(button);
      if (entry && action === 'word-practice-comparison-return-to-writing')
        returnToWriting(entry, button, comparisonReturnContext);
      return true;
    }
    if (
      comparisonActions.has(button) ||
      action.startsWith('word-practice-own-compare-') ||
      button?.closest('[data-word-practice-own-compare]')
    ) {
      if (comparisonActions.get(button) !== action || !ownComparisonContext(button)) return true;
      return handleOwnComparison(action, button);
    }
    if (
      ownActions.has(button) ||
      button?.dataset.practiceOwnRevision !== undefined ||
      button?.closest('[data-word-practice-sentence-reading]')
    ) {
      if (ownActions.get(button) !== action || button.dataset.action !== action || !ownReadingContext(button))
        return true;
    }
    const ownDirections = {
      'word-practice-own-sentence-previous': 'previous',
      'word-practice-own-sentence-next': 'next',
    };
    if (action === 'word-practice-own-sentence-all') {
      const entry = ownWholeContext(button);
      if (!entry) return true;
      const { active, word, input, text } = entry,
        selected = getWordPracticeOwnSentenceSelection(text, 'all');
      if (!selected || selected.text !== text) return true;
      if (!changeOwnChoice(selected, () => ownWholeContext(button) === entry)) return true;
      const play = active.ownPlay,
        view = active.view,
        revision = active.ownRevision,
        root = active.ownRoot;
      const isCurrent = () =>
        session === active &&
        active.view === view &&
        active.ownRevision === revision &&
        current() === word &&
        active.sentence === text &&
        active.ownChoice === 'all' &&
        active.ownInput === input &&
        input.value === entry.inputValue &&
        ownReadingContext(play, { selection: true })?.root === root;
      if (!isCurrent()) return true;
      sentenceReading.playText(selected.text, 'draft', selected.label, isCurrent);
      if (isCurrent()) focus(play);
      return true;
    }
    if (action === 'word-practice-own-sentence-edit') {
      const active = session,
        revision = active.ownRevision;
      if (button !== active.ownEdit || active.sentenceComposing) return true;
      captureDrafts({ preserveComposition: true });
      updateSentenceReading();
      if (session !== active || active.ownRevision !== revision) return true;
      const context = ownReadingContext(button, { selection: true });
      if (!context || context.selected.choice === 'all') return true;
      sentenceReading.stop({ onlyIfPlaying: true });
      if (!ownReadingContext(button, { selection: true })) return true;
      context.editor.open = true;
      if (active.phase === 'card') active.sentenceEditExpanded = true;
      else active.sentenceExpanded = true;
      focus(context.input);
      if (!ownReadingContext(button, { selection: true })) return true;
      context.input.setSelectionRange(context.selected.start, context.selected.end, 'forward');
      context.input.scrollIntoView({ block: 'center' });
      return true;
    }
    if (Object.hasOwn(ownDirections, action)) {
      const direction = ownDirections[action],
        context = ownReadingContext(button);
      if (
        !context ||
        session.ownSteps.get(direction) !== button ||
        button.dataset.practiceOwnStep !== direction
      )
        return true;
      const active = session,
        revision = active.ownRevision;
      captureDrafts({ preserveComposition: true });
      updateSentenceReading();
      if (
        session !== active ||
        active.ownRevision !== revision ||
        !ownReadingContext(button, { selection: true })
      )
        return true;
      const selected = getWordPracticeOwnSentenceStep(active.sentence, active.ownChoice, direction);
      if (!selected || !changeOwnChoice(selected)) return true;
      const target = active.ownSteps.get(direction);
      focus(target?.disabled ? active.ownPlay : target);
      handleAction('word-practice-sentence-listen', active.ownPlay);
      return true;
    }
    if (action === 'word-practice-close') {
      cancel();
      return true;
    }
    if (action === 'word-practice-load-retry' && session.phase === 'error') {
      void loadCards();
      return true;
    }
    if (action === 'word-practice-save-retry' && session.attempt && session.saveStatus === 'failed') {
      publish();
      return true;
    }
    if (action === 'word-practice-next-page-group' && session.phase === 'finished') {
      const active = session;
      if (button !== active.nextPageGroupButton) return true;
      const next = nextPageGroup();
      const record = next && finishedRecord();
      if (session !== active || !record || nextPageGroup() !== next) {
        updateStatus();
        return true;
      }
      cancel({ record: false, restore: false });
      try {
        if (next.advance() !== true) toast?.('原预览已更新，可以从当前页面继续选择。');
      } catch {
        toast?.('原预览已更新，可以从当前页面继续选择。');
      }
      return true;
    }
    if (action === 'word-practice-course' && session.phase === 'finished') {
      if (
        typeof onCourse !== 'function' ||
        button !== dialog()?.querySelector('[data-action="word-practice-course"]')
      )
        return true;
      const record = finishedRecord();
      if (!record) {
        updateStatus();
        return true;
      }
      void onCourse(record, session.owner, origin, { returnTo: session.returnTo });
      return true;
    }
    if (action === 'word-practice-replay' && session.phase === 'finished') {
      if (!repeatModeContext()) return true;
      if (button !== dialog()?.querySelector('[data-action="word-practice-replay"]')) return true;
      const record = finishedRecord();
      const expectedSnapshot = record && JSON.stringify(record.attempt);
      const live = record && getWordPracticeRecordPractice(getProgress?.(), record.attempt.id);
      if (!record || !live || JSON.stringify(live.attempt) !== expectedSnapshot) {
        updateStatus();
        return true;
      }
      const original = origin;
      const returnTo = session.returnTo;
      const initialMode = currentPracticeMode();
      cancel({ record: false, restore: false, notify: false });
      if (!beginRecord(record.attempt.id, original, { returnTo, expectedSnapshot, initialMode })) {
        if (!onClose?.()) focus(getReturnFocus?.());
        toast?.('这次保留的词卡记录已更新，可以从当前入口重新选择。');
      }
      return true;
    }
    if (action === 'word-practice-dictation-toggle' && session.phase === 'try') {
      captureDrafts();
      stop();
      session.listening = !session.listening;
      if (session.listening) session.listeningPart = 'word';
      renderQuestion(false);
      focus(dialog().querySelector('[data-action="word-practice-dictation-toggle"]'));
      return true;
    }
    if (
      session.phase === 'try' &&
      ((action === 'word-practice-sentence-mode' && !session.listening) ||
        (action === 'word-practice-dictation-part' && session.listening))
    ) {
      captureDrafts();
      stop();
      session.listeningPart =
        action === 'word-practice-sentence-mode' || session.listeningPart === 'word' ? 'example' : 'word';
      session.listening = true;
      if (session.listeningPart === 'example') session.sentenceExpanded = true;
      renderQuestion(false);
      focus(dialog().querySelector('[data-action="word-practice-dictation-play"]'));
      return true;
    }
    if (action === 'word-practice-dictation-play' && session.phase === 'try' && session.listening) {
      if (button !== session.dictationPlay || button.dataset.action !== action || !dictationContext(button))
        return true;
      if (
        session.listeningPart === 'example' &&
        (!getWordPracticeSentenceSelection(current().example, session.sentenceChoice) ||
          (session.sentenceSelect &&
            !session.sentenceSelect.disabled &&
            getWordPracticeSentenceParts(current().example).length < 2))
      )
        changeSentenceChoice('all');
      const context = dictationContext(button);
      if (!context) return true;
      const { active, word, part } = context,
        view = active.view,
        sentenceView = active.sentenceView;
      const isCurrent = () =>
        session === active &&
        active.view === view &&
        active.sentenceView === sentenceView &&
        current() === word &&
        button.dataset.action === 'word-practice-dictation-play' &&
        dictationContext(button)?.part === part;
      if (part === 'example') {
        const selection = getWordPracticeSentenceSelection(word.example, active.sentenceChoice);
        reading.playText(selection?.text, 'example', selection?.label, isCurrent);
      } else reading.play(word, 'word', isCurrent);
      return true;
    }
    if (action === 'word-practice-dictation-stop' && session.phase === 'try' && session.listening) {
      if (button === session.dictationStop && button.dataset.action === action && dictationContext(button))
        stop();
      return true;
    }
    if (action === 'word-practice-sentence-all') {
      const context = sentenceWholeContext(button);
      if (!context) return true;
      const { active, word } = context,
        text = word.example,
        selection = getWordPracticeSentenceSelection(text, 'all');
      if (!selection || selection.text !== text) return true;
      if (!changeSentenceChoice('all', () => sentenceWholeContext(button) === context)) return true;
      const play = active.dictationPlay,
        view = active.view,
        sentenceView = active.sentenceView;
      const isCurrent = () =>
        session === active &&
        active.view === view &&
        active.sentenceView === sentenceView &&
        current() === word &&
        word.example === text &&
        active.sentenceChoice === 'all' &&
        dictationContext(play)?.part === 'example';
      if (!isCurrent()) return true;
      handleAction('word-practice-dictation-play', play);
      if (isCurrent()) focus(play);
      return true;
    }
    const sentenceDirections = {
      'word-practice-sentence-previous': 'previous',
      'word-practice-sentence-next': 'next',
    };
    if (Object.hasOwn(sentenceDirections, action)) {
      const direction = sentenceDirections[action],
        context = dictationContext(button);
      if (
        !context ||
        context.part !== 'example' ||
        session.sentenceSteps.get(direction) !== button ||
        button.dataset.practiceSentenceStep !== direction ||
        button.dataset.action !== action ||
        !session.sentencePartsOptions?.open ||
        !session.sentencePartsOptions.contains(session.sentenceSequence) ||
        !session.sentenceSequence?.contains(button)
      )
        return true;
      const selected = getWordPracticeSentenceStep(context.word.example, session.sentenceChoice, direction);
      if (!selected) {
        if (getWordPracticeSentenceParts(context.word.example).length < 2) {
          const active = session;
          if (changeSentenceChoice('all') && session === active) focus(active.dictationPlay);
        }
        return true;
      }
      const active = session;
      if (!changeSentenceChoice(selected.choice)) return true;
      handleAction('word-practice-dictation-play', active.dictationPlay);
      if (session === active) {
        const step = active.sentenceSteps.get(direction);
        focus(step?.disabled ? active.dictationPlay : step);
      }
      return true;
    }
    if (
      action === 'word-practice-marked-practice' &&
      session.phase === 'finished' &&
      session.saveStatus === 'saved'
    ) {
      if (!repeatModeContext()) return true;
      if (button !== dialog()?.querySelector('[data-action="word-practice-marked-practice"]')) return true;
      const id = session.attempt.id;
      if (typeof getSavedProgress === 'function' && !finishedRecord()) {
        updateStatus();
        return true;
      }
      const marked = getWordPracticeMarkedPractice(getProgress?.(), id);
      if (!marked) return true;
      const expectedSnapshot = JSON.stringify(marked.attempt);
      const returnTo = session.returnTo;
      const original = origin;
      const initialMode = currentPracticeMode();
      cancel({ record: false, restore: false, notify: false });
      if (!beginMarked(id, original, { returnTo, expectedSnapshot, initialMode })) {
        if (!onClose?.()) focus(getReturnFocus?.());
        toast?.('这次保留的标记词卡已更新，可以从当前入口重新选择。');
      }
      return true;
    }
    if (
      action === 'word-practice-reveal' &&
      session.phase === 'try' &&
      ['after-try', 'direct'].includes(button.dataset.method)
    ) {
      captureDrafts();
      if (!recordFor().cardSeen) recordFor().didTry = button.dataset.method === 'after-try';
      renderCard();
      recordFor().lastAt = stamp();
      publish();
      return true;
    }
    if (action === 'word-practice-hide' && session.phase === 'card') {
      const record = recordFor();
      if (!record.cardSeen || record.confirmed) return true;
      stop();
      resetCardRetry();
      return true;
    }
    if (
      action === 'word-practice-confirm' &&
      session.phase === 'card' &&
      ['self-checked', 'needs-practice'].includes(button.dataset.outcome)
    ) {
      const record = recordFor();
      if (!record.cardSeen || record.confirmed) return true;
      captureDrafts();
      record.confirmed = true;
      record.outcome = button.dataset.outcome;
      record.lastAt = stamp();
      renderCard();
      publish();
      return true;
    }
    if (action === 'word-practice-next' && session.phase === 'card' && recordFor().confirmed) {
      stop();
      if (session.index < session.words.length - 1) {
        session.index++;
        session.spelling = '';
        session.sentence = '';
        session.retainedSentence = '';
        session.differenceExpanded = false;
        resetRetainedChoice();
        session.retainedExpanded = false;
        session.comparisonRevision++;
        resetOwnChoice();
        session.ownExpanded = false;
        session.sentenceComposing = false;
        session.sentenceEditExpanded = false;
        session.sentenceExpanded = session.listening && session.listeningPart === 'example';
        session.sentenceChoice =
          session.listening && session.listeningPart === 'example'
            ? (session.replaySentenceChoices.get(current().id) ?? 'all')
            : 'all';
        session.sentencePartsExpanded = session.sentenceChoice !== 'all';
        session.sentenceCompareExpanded = session.sentenceChoice !== 'all';
        session.retrying = false;
        renderQuestion();
      } else {
        session.attempt.completed = true;
        session.attempt.endedAt = stamp();
        renderFinished();
        publish();
      }
      return true;
    }
    const readingParts = {
      'word-practice-listen': 'combined',
      'word-practice-listen-word': 'word',
      'word-practice-listen-example': 'example',
    };
    if (Object.hasOwn(readingParts, action) && session.phase === 'card') {
      const active = session,
        word = current(),
        view = session.view;
      reading.play(
        word,
        readingParts[action],
        () => session === active && active.owner === owner() && active.view === view && dialog()?.open,
      );
      return true;
    }
    if (action === 'word-practice-listen-stop' && session.phase === 'card') {
      stop();
      return true;
    }
    if (action === 'word-practice-sentence-listen' && ['try', 'card'].includes(session.phase)) {
      if (button !== session.ownPlay || button.dataset.action !== action || !ownReadingContext(button))
        return true;
      if (
        session.sentenceComposing ||
        (session.phase === 'try' && !$('word-practice-sentence-options')?.open)
      )
        return true;
      captureDrafts({ preserveComposition: true });
      updateSentenceFeedback();
      updateSentenceReading();
      const context = ownReadingContext(button, { selection: true });
      if (!context) return true;
      const { active, root, selected } = context,
        revision = active.ownRevision;
      sentenceReading.playText(
        selected.text.trim(),
        'draft',
        selected.choice === 'all' ? '这句试写' : selected.label,
        () =>
          session === active &&
          active.ownRevision === revision &&
          ownReadingContext(button, { selection: true })?.root === root,
      );
      return true;
    }
    if (action === 'word-practice-sentence-listen-stop' && ['try', 'card'].includes(session.phase)) {
      if (
        button === session.ownStop &&
        button.dataset.action === action &&
        ownReadingContext(button, { selection: true })
      )
        sentenceReading.stop({ onlyIfPlaying: true });
      return true;
    }
    const compareDirections = {
      'word-practice-compare-sentence-previous': 'previous',
      'word-practice-compare-sentence-next': 'next',
    };
    if (Object.hasOwn(compareDirections, action)) {
      const direction = compareDirections[action],
        context = comparisonContext(button);
      if (
        !context ||
        session.compareSteps.get(direction) !== button ||
        button.dataset.practiceCompareStep !== direction ||
        button.dataset.action !== action
      )
        return true;
      const selected = getWordPracticeSentenceStep(context.word.example, session.sentenceChoice, direction);
      if (!selected) {
        if (getWordPracticeSentenceParts(context.word.example).length < 2) {
          const active = session;
          if (changeSentenceChoice('all') && session === active) focus(active.comparePlay);
        }
        return true;
      }
      const active = session;
      if (!changeSentenceChoice(selected.choice)) return true;
      handleAction('word-practice-selected-sentence-listen', active.comparePlay);
      if (session === active) {
        const step = active.compareSteps.get(direction);
        focus(step?.disabled ? active.comparePlay : step);
      }
      return true;
    }
    if (action === 'word-practice-selected-sentence-listen' && session.phase === 'card') {
      const context = comparisonContext(button);
      if (!context || button !== session.comparePlay || button.dataset.action !== action) return true;
      const selected = getWordPracticeSentenceSelection(context.word.example, session.sentenceChoice);
      if (
        !selected ||
        (!session.compareSelect.disabled && getWordPracticeSentenceParts(context.word.example).length < 2)
      ) {
        const active = session;
        if (changeSentenceChoice('all')) handleAction(action, active.comparePlay);
        return true;
      }
      const { active, word, root } = context,
        view = session.view,
        sentenceView = session.sentenceView;
      selectedSentenceReading.playText(
        selected.text,
        'example',
        selected.label,
        () =>
          session === active &&
          active.view === view &&
          active.sentenceView === sentenceView &&
          current() === word &&
          active.compareRoot === root &&
          button.dataset.action === action &&
          comparisonContext(button)?.root === root &&
          getWordPracticeSentenceSelection(word.example, active.sentenceChoice)?.text === selected.text,
      );
      return true;
    }
    if (action === 'word-practice-selected-sentence-listen-stop' && session.phase === 'card') {
      if (button === session.compareStop && button.dataset.action === action && comparisonContext(button))
        selectedSentenceReading.stop({ onlyIfPlaying: true });
      return true;
    }
    return true;
  }
  function captureDrafts({ preserveComposition = false } = {}) {
    for (const field of ['spelling', 'sentence']) {
      const node = dialog()?.querySelector(
        '#word-practice-' + field + (field === 'sentence' && session.phase === 'card' ? '-edit' : ''),
      );
      if (
        !node ||
        node.dataset.practiceProfile !== session.owner ||
        node.dataset.practiceToken !== String(session.token) ||
        node.dataset.practiceView !== String(session.view) ||
        node.dataset.practiceWord !== current()?.id
      )
        continue;
      const draft =
        field === 'sentence'
          ? getWordPracticeSentenceDraft(node.value)
          : node.value.slice(0, MAX_WORD_PRACTICE_SPELLING_LENGTH);
      if (field === 'sentence') setSentenceDraft(draft);
      else session[field] = draft;
    }
    const options = dialog()?.querySelector('#word-practice-sentence-options');
    if (options) session.sentenceExpanded = options.open;
    const editor = $('word-practice-sentence-edit-options');
    if (editor) session.sentenceEditExpanded = editor.open;
    if (!preserveComposition) session.sentenceComposing = false;
    const parts = dialog()?.querySelector('#word-practice-sentence-parts-options');
    if (parts) session.sentencePartsExpanded = parts.open;
    if (session.compareOptions) session.sentenceCompareExpanded = session.compareOptions.open;
  }
  function clearListeningControls() {
    session.listeningPanel = null;
    session.dictationRoot = null;
    session.dictationPlay = null;
    session.dictationStop = null;
    session.sentenceSelect = null;
    session.sentencePartsOptions = null;
    session.sentenceSequence = null;
    session.dictationControls.clear();
    session.sentenceSteps.clear();
    session.sentenceWholeEntry = null;
  }
  function bindSentenceSteps() {
    for (const button of session.sentenceSteps.values()) session.dictationControls.delete(button);
    session.sentenceSteps.clear();
    session.sentenceWholeEntry = null;
    for (const direction of ['previous', 'next', 'all']) {
      const button = session.sentenceSequence?.querySelector(`[data-practice-sentence-step="${direction}"]`);
      if (button) {
        session.sentenceSteps.set(direction, button);
        session.dictationControls.add(button);
      }
    }
    const button = session.sentenceSteps.get('all'),
      sequence = session.sentenceSequence,
      options = session.sentencePartsOptions,
      group = button?.parentElement;
    if (button && sequence && options && group) {
      session.sentenceWholeEntry = {
        active: session,
        word: current(),
        button,
        sequence,
        options,
        group,
        optionsChildren: [...options.children],
        sequenceChildren: [...sequence.childNodes],
        groupChildren: [...group.childNodes],
        buttonChildren: [...button.childNodes],
        markup: button.outerHTML,
      };
    }
  }
  function sentenceWholeContext(button) {
    const context = dictationContext(button),
      entry = session?.sentenceWholeEntry;
    const sameNodes = (nodes, expected) =>
      expected &&
      nodes.length === expected.length &&
      [...nodes].every((node, index) => node === expected[index]);
    if (
      !context ||
      context.part !== 'example' ||
      !entry ||
      entry.active !== session ||
      entry.word !== context.word ||
      entry.button !== button ||
      button.disabled ||
      session.sentenceChoice === 'all' ||
      button.dataset.action !== 'word-practice-sentence-all' ||
      button.dataset.practiceSentenceStep !== 'all' ||
      session.sentenceSteps.get('all') !== button ||
      session.sentenceSequence !== entry.sequence ||
      session.sentencePartsOptions !== entry.options ||
      !entry.options.open ||
      entry.options.parentElement !== context.panel ||
      entry.options !== context.panel.querySelector('#word-practice-sentence-parts-options') ||
      entry.sequence.parentElement !== entry.options ||
      entry.sequence !== entry.options.querySelector('[data-word-practice-sentence-sequence]') ||
      entry.group.parentElement !== entry.sequence ||
      button.parentElement !== entry.group ||
      !sameNodes(entry.options.children, entry.optionsChildren) ||
      !sameNodes(entry.sequence.childNodes, entry.sequenceChildren) ||
      !sameNodes(entry.group.childNodes, entry.groupChildren) ||
      !sameNodes(button.childNodes, entry.buttonChildren) ||
      button.outerHTML !== entry.markup
    )
      return null;
    return entry;
  }
  function bindListeningControls() {
    clearListeningControls();
    if (session.phase !== 'try' || !session.listening) return;
    const panel = dialog()?.querySelector('.word-practice-listening');
    session.listeningPanel = panel;
    session.dictationRoot = panel?.querySelector('[data-word-card-reading]');
    session.dictationPlay = panel?.querySelector('[data-action="word-practice-dictation-play"]');
    session.dictationStop = panel?.querySelector('[data-action="word-practice-dictation-stop"]');
    for (const button of [session.dictationPlay, session.dictationStop])
      if (button) session.dictationControls.add(button);
    session.sentenceSelect = panel?.querySelector('#word-practice-sentence-part');
    session.sentencePartsOptions = panel?.querySelector('#word-practice-sentence-parts-options');
    session.sentenceSequence = panel?.querySelector('[data-word-practice-sentence-sequence]');
    bindSentenceSteps();
  }
  function dictationContext(button) {
    const active = session,
      panel = active?.listeningPanel,
      root = active?.dictationRoot,
      word = current(),
      part = active?.listeningPart;
    if (
      active?.phase !== 'try' ||
      !active.listening ||
      active.owner !== owner() ||
      !word ||
      !dialog()?.open ||
      dialog().dataset.unitId !== active.unitId ||
      dialog().dataset.wordId !== word.id ||
      !panel ||
      !root ||
      panel.isConnected === false ||
      root.isConnected === false ||
      panel !== dialog().querySelector('.word-practice-listening') ||
      root !== panel.querySelector('[data-word-card-reading]') ||
      !dialog().contains(panel) ||
      !active.dictationControls.has(button) ||
      !panel.contains(button) ||
      button?.dataset.practiceProfile !== active.owner ||
      button.dataset.practiceToken !== String(active.token) ||
      button.dataset.practiceView !== String(active.view) ||
      button.dataset.practiceWord !== word.id ||
      button.dataset.practiceSentenceView !== String(active.sentenceView) ||
      (button.dataset.readingPart && button.dataset.readingPart !== part)
    )
      return null;
    return { active, panel, root, word, part };
  }
  function clearComparisonControls() {
    session.compareOptions = null;
    session.compareSelect = null;
    session.compareRegion = null;
    session.compareRoot = null;
    session.comparePlay = null;
    session.compareStop = null;
    session.compareControls.clear();
    session.compareSteps.clear();
  }
  function bindComparisonReading() {
    session.compareControls.clear();
    session.compareSteps.clear();
    if (session.compareSelect) session.compareControls.add(session.compareSelect);
    const region = session.compareRegion;
    session.compareRoot = region?.querySelector('[data-word-practice-selected-sentence-reading]');
    session.comparePlay = region?.querySelector('[data-action="word-practice-selected-sentence-listen"]');
    session.compareStop = region?.querySelector(
      '[data-action="word-practice-selected-sentence-listen-stop"]',
    );
    for (const button of [session.comparePlay, session.compareStop])
      if (button) session.compareControls.add(button);
    for (const direction of ['previous', 'next']) {
      const button = region?.querySelector(`[data-practice-compare-step="${direction}"]`);
      if (button) {
        session.compareSteps.set(direction, button);
        session.compareControls.add(button);
      }
    }
  }
  function bindComparisonControls() {
    clearComparisonControls();
    if (session.phase !== 'card') return;
    session.compareOptions = dialog()?.querySelector('#word-practice-compare-sentence-options');
    session.compareSelect = session.compareOptions?.querySelector('#word-practice-compare-sentence-part');
    session.compareRegion = session.compareOptions?.querySelector('[data-word-practice-compare-selection]');
    bindComparisonReading();
  }
  function comparisonContext(button) {
    const active = session,
      options = active?.compareOptions,
      select = active?.compareSelect,
      region = active?.compareRegion,
      root = active?.compareRoot,
      word = current();
    if (
      active?.phase !== 'card' ||
      active.owner !== owner() ||
      !word ||
      !dialog()?.open ||
      dialog().dataset.unitId !== active.unitId ||
      dialog().dataset.wordId !== word.id ||
      !options ||
      !select ||
      !region ||
      !root ||
      !options.open ||
      options.isConnected === false ||
      select.isConnected === false ||
      region.isConnected === false ||
      root.isConnected === false ||
      options !== dialog().querySelector('#word-practice-compare-sentence-options') ||
      select !== options.querySelector('#word-practice-compare-sentence-part') ||
      region !== options.querySelector('[data-word-practice-compare-selection]') ||
      !region.contains(root) ||
      !dialog().contains(options) ||
      !active.compareControls.has(button) ||
      !options.contains(button) ||
      (button !== select && !region.contains(button)) ||
      button?.dataset.practiceProfile !== active.owner ||
      button.dataset.practiceToken !== String(active.token) ||
      button.dataset.practiceView !== String(active.view) ||
      button.dataset.practiceWord !== word.id ||
      button.dataset.practiceSentenceView !== String(active.sentenceView) ||
      (button.dataset.readingPart && button.dataset.readingPart !== 'example')
    )
      return null;
    return { active, options, select, region, root, word };
  }
  function updateComparisonChoice() {
    const choice = session.sentenceChoice,
      parts = getWordPracticeSentenceParts(current()?.example),
      select = session.compareSelect;
    if (select) {
      if (parts.length < 2) select.innerHTML = '<option value="all">完整原例句（默认）</option>';
      select.disabled = parts.length < 2;
      select.value = choice;
      select.dataset.practiceSentenceView = String(session.sentenceView);
    }
    const toggle = session.compareOptions?.querySelector('#word-practice-compare-sentence-toggle');
    if (toggle)
      toggle.textContent =
        choice === 'all' ? '分句跟读原例句（可选）' : `分句跟读原例句 · 第 ${Number(choice) + 1} 句`;
    if (session.compareRegion) {
      session.compareRegion.innerHTML = renderWordPracticeComparisonSelection(current().example, choice, {
        attributes: listeningAttributes(),
        icon: symbol('sound'),
      });
      bindComparisonReading();
    }
  }
  function changeSentenceChoice(choice, isCurrent) {
    const active = session,
      word = current(),
      text = word?.example,
      view = active.view,
      sentenceView = active.sentenceView,
      phase = active.phase,
      selection = getWordPracticeSentenceSelection(text, choice);
    if (!selection) return false;
    captureDrafts({ preserveComposition: true });
    stop();
    if (
      session !== active ||
      active.owner !== owner() ||
      current() !== word ||
      word.example !== text ||
      active.view !== view ||
      active.sentenceView !== sentenceView ||
      active.phase !== phase ||
      (isCurrent && !isCurrent())
    )
      return false;
    active.sentenceChoice = selection.choice;
    active.sentenceView++;
    if (active.phase === 'card') updateComparisonChoice();
    else updateSentenceChoice();
    updateSentenceReading();
    if (session !== active) return false;
    const promptChanged = recordPromptMode();
    if (session !== active) return false;
    if (promptChanged) publish();
    return session === active;
  }
  function updateSentenceChoice() {
    const choice = session.sentenceChoice;
    const label = session.dictationPlay?.querySelector('[data-dictation-label]');
    if (label) label.textContent = choice === 'all' ? '听原例句' : `听原例句第 ${Number(choice) + 1} 句`;
    const toggle = $('word-practice-sentence-parts-toggle');
    if (toggle)
      toggle.textContent =
        choice === 'all' ? '分句听原例句（可选）' : `分句听原例句 · 第 ${Number(choice) + 1} 句`;
    const parts = getWordPracticeSentenceParts(current()?.example),
      select = session.sentenceSelect;
    if (select) {
      if (parts.length < 2) select.innerHTML = '<option value="all">整段原例句</option>';
      select.disabled = parts.length < 2;
      select.value = choice;
      select.dataset.practiceSentenceView = String(session.sentenceView);
    }
    for (const button of [session.dictationPlay, session.dictationStop])
      if (button) button.dataset.practiceSentenceView = String(session.sentenceView);
    if (session.sentenceSequence) {
      session.sentenceSequence.innerHTML = renderWordPracticeSentenceSequence({
        attributes: listeningAttributes(),
        icon: symbol('sound'),
        sentenceCount: parts.length,
        choice,
      });
      bindSentenceSteps();
    }
  }
  function bindOwnComparison() {
    session.comparisonRoot = dialog()?.querySelector('[data-word-practice-own-compare]');
    const root = session.comparisonRoot;
    session.comparisonControls.clear();
    session.comparisonParents.clear();
    if (!root) return;
    root.innerHTML = renderWordPracticeOwnComparison(session.sentence, session.retainedSentence, {
      attributes: `${attributes()} data-practice-compare-revision="${session.comparisonRevision}"`,
      icon: symbol('sound'),
    });
    for (const name of [
      'keep',
      'clear',
      'retained-listen',
      'retained-stop',
      'current-listen',
      'current-stop',
    ]) {
      const action = 'word-practice-own-compare-' + name;
      const node = root.querySelector(`[data-action="${action}"]`);
      session.comparisonControls.set(action, node);
      session.comparisonParents.set(action, node?.parentElement);
      if (node) comparisonActions.set(node, action);
    }
    session.retainedRoot = root.querySelector('[data-own-compare-reading="retained"]');
    session.currentCompareRoot = root.querySelector('[data-own-compare-reading="current"]');
    session.comparisonRetainedText = root.querySelector('[data-own-compare-retained]');
    session.comparisonCurrentText = root.querySelector('[data-own-compare-current]');
    session.comparisonStatus = root.querySelector('[data-own-compare-status]');
    session.comparisonContent = root.querySelector('[data-own-compare-content]');
    session.comparisonEmpty = root.querySelector('[data-own-compare-empty]');
    session.differenceRoot = root.querySelector('[data-own-compare-difference]');
    const group = root.querySelector('[data-own-compare-return]'),
      button = group?.querySelector('[data-action="word-practice-comparison-return-to-writing"]');
    session.comparisonReturnEntry = null;
    if (button && group) {
      const entry = {
        active: session,
        word: current(),
        input: session.ownInput,
        inputParent: session.ownInput.parentElement,
        editor: session.ownEditor,
        editorParent: session.ownEditor.parentElement,
        root,
        rootParent: root.parentElement,
        rootChildren: [...root.childNodes],
        content: session.comparisonContent,
        contentChildren: [...session.comparisonContent.childNodes],
        group,
        groupChildren: [...group.childNodes],
        button,
        buttonChildren: [...button.childNodes],
        markup: button.innerHTML,
        revision: session.comparisonRevision,
      };
      session.comparisonReturnEntry = entry;
      comparisonReturnActions.set(button, entry);
    }
    bindRetainedParts();
    updateOwnComparison();
  }
  function clearCourseReference() {
    if (!session) return;
    session.referenceRoot = null;
    session.referenceDetails = null;
    session.referenceSelect = null;
    session.referenceCard = null;
    session.referenceReturnButton = null;
    session.referenceLocationRoot = null;
    session.referenceLocationScope = null;
    session.referenceLocationChoice = '0';
    session.referenceLocationControls.clear();
    session.referenceLocationRevision++;
    session.referenceContextReadingRoot = null;
    session.referenceContextReadingControls.clear();
    session.referenceChoice = '';
    session.referenceExpanded = false;
    session.referenceRendered = null;
    session.referenceRevision++;
    session.referenceReadingRoot = null;
    session.referenceReadingRevision++;
    session.referenceReadingControls.clear();
    session.referenceSentenceControls.clear();
    session.referenceSentenceChoice = 'all';
    session.referenceSentenceSelection = null;
    session.referenceSentenceRevision++;
    session.referenceSentenceExpanded = false;
  }
  function referenceAttributes() {
    return `${attributes()} data-practice-reference-revision="${session.referenceRevision}"`;
  }
  function bindCourseReference() {
    const active = session;
    active.referenceRoot = dialog()?.querySelector('[data-word-practice-course-reference]');
    if (active.phase !== 'card' || !active.referenceRoot) return;
    active.referenceDialog = dialog();
    active.referenceParent = active.referenceRoot.parentElement;
    active.referenceOriginalCard = dialog().querySelector('[data-word-practice-card]');
    active.referenceOriginalParent = active.referenceOriginalCard.parentElement;
    active.referenceOriginalFields = [...active.referenceOriginalCard.children]
      .slice(0, 4)
      .map((node) => [node, node.outerHTML]);
    active.referenceRendered = null;
    active.referenceRevision++;
    active.referenceRoot.innerHTML = renderWordPracticeCourseReference(referenceAttributes());
    active.referenceDetails = active.referenceRoot.firstElementChild;
    active.referenceChildren = [...active.referenceDetails.children];
    active.referenceSummary = active.referenceChildren[0];
    active.referenceStatus = active.referenceChildren[1];
    active.referenceSelect = active.referenceChildren[3];
    active.referenceCard = active.referenceChildren[4];
    active.referenceReadingHost = active.referenceChildren[5];
    active.referenceLocationHost = active.referenceChildren[7];
    active.referenceReturnButton = active.referenceChildren[8];
    active.referenceReturnMarkup = active.referenceReturnButton.innerHTML;
    active.referenceFrame = new Map(
      [0, 2, 6].map((index) => [active.referenceChildren[index], active.referenceChildren[index].outerHTML]),
    );
    for (const [role, node] of [
      ['root', active.referenceRoot],
      ['details', active.referenceDetails],
      ['select', active.referenceSelect],
      ['card', active.referenceCard],
    ]) {
      referenceBindings.set(
        node,
        Object.freeze({ active, role, token: active.token, view: active.view, word: current().id }),
      );
      for (const [key, value] of Object.entries(active.referenceSelect.dataset)) node.dataset[key] = value;
    }
    refreshCourseReference(true);
    if (session === active && active.owner === owner()) {
      active.referenceDetails.open = active.referenceExpanded;
      exposeCourseReference();
    }
  }
  function courseReferenceContext(node, { choosing = false, updating = false } = {}) {
    const active = session,
      word = current(),
      root = active?.referenceRoot;
    if (
      !root ||
      !word ||
      active.phase !== 'card' ||
      active.owner !== owner() ||
      !dialog()?.open ||
      dialog() !== active.referenceDialog ||
      dialog().dataset.stage !== 'card' ||
      dialog().dataset.unitId !== active.unitId ||
      dialog().dataset.wordId !== word.id ||
      ![active.referenceDetails, active.referenceSelect].includes(node) ||
      root !== dialog().querySelector('[data-word-practice-course-reference]') ||
      !root.isConnected ||
      root.parentElement !== active.referenceParent ||
      active.referenceParent !== dialog().querySelector('.word-practice-sentence-feedback') ||
      active.referenceParent.parentElement !== active.referenceOriginalParent ||
      root.previousElementSibling !== active.comparisonRoot ||
      active.comparisonRoot !== dialog().querySelector('[data-word-practice-own-compare]') ||
      active.comparisonRoot.parentElement !== active.referenceParent ||
      active.ownRoot !== dialog().querySelector('[data-word-practice-sentence-reading]') ||
      active.ownRoot.parentElement !== active.referenceParent ||
      active.ownInput !== dialog().querySelector('#word-practice-sentence-edit') ||
      active.ownEditor !== dialog().querySelector('#word-practice-sentence-edit-options') ||
      active.ownEditor.parentElement !== active.referenceParent ||
      active.ownInput?.parentElement !== active.ownEditor ||
      active.referenceOriginalCard !== dialog().querySelector('[data-word-practice-card]') ||
      active.referenceOriginalCard.parentElement !== active.referenceOriginalParent ||
      active.referenceOriginalParent !== dialog().querySelector('.game-content') ||
      active.referenceOriginalCard.dataset.wordPracticeCard !== word.id ||
      active.referenceOriginalFields.some(
        ([field, markup], index) =>
          active.referenceOriginalCard.children[index] !== field || field.outerHTML !== markup,
      ) ||
      root.children.length !== 1 ||
      root.firstElementChild !== active.referenceDetails ||
      active.referenceDetails.children.length !== active.referenceChildren.length ||
      active.referenceChildren.some((child, index) => active.referenceDetails.children[index] !== child) ||
      [...active.referenceFrame].some(([child, markup]) => child.outerHTML !== markup) ||
      active.referenceSelect.innerHTML !== active.referenceOptionMarkup ||
      active.referenceCard.innerHTML !== active.referenceCardMarkup ||
      active.referenceStatus.textContent !== active.referenceStatusText ||
      (!choosing && active.referenceSelect.value !== active.referenceChoice) ||
      (!updating && (active.sentenceComposing || active.referenceDraft !== active.sentence)) ||
      (!active.sentenceComposing && getWordPracticeSentenceDraft(active.ownInput.value) !== active.sentence)
    )
      return null;
    for (const [role, control] of [
      ['root', root],
      ['details', active.referenceDetails],
      ['select', active.referenceSelect],
      ['card', active.referenceCard],
    ]) {
      const binding = referenceBindings.get(control);
      if (
        binding?.active !== active ||
        binding.role !== role ||
        binding.token !== active.token ||
        binding.view !== active.view ||
        binding.word !== word.id ||
        control.dataset.practiceProfile !== active.owner ||
        control.dataset.practiceToken !== String(active.token) ||
        control.dataset.practiceView !== String(active.view) ||
        control.dataset.practiceWord !== word.id ||
        control.dataset.practiceReferenceRevision !== String(active.referenceRevision)
      )
        return null;
    }
    if (
      !validControl(active.ownInput, active.ownInput.id) ||
      !validControl(active.referenceSelect, active.referenceSelect.id) ||
      session !== active
    )
      return null;
    return active;
  }
  function refreshCourseReference(initial = false) {
    const active = session;
    if (
      !active?.referenceRoot ||
      (!initial && !courseReferenceContext(active.referenceDetails, { updating: true, choosing: true }))
    )
      return;
    const rendered = JSON.stringify([active.sentence, active.sentenceComposing]);
    if (rendered === active.referenceRendered) return;
    if (!initial) {
      referenceReading.stop({ onlyIfPlaying: true });
      if (
        session !== active ||
        !courseReferenceContext(active.referenceDetails, { updating: true, choosing: true })
      )
        return;
      referenceContextReading.stop({ onlyIfPlaying: true });
      if (
        session !== active ||
        !courseReferenceContext(active.referenceDetails, { updating: true, choosing: true })
      )
        return;
      active.referenceExpanded = active.referenceDetails.open;
      active.referenceChoice = '';
      active.referenceRevision++;
    }
    active.referenceDraft = active.sentence;
    active.referenceWords = getWordPracticeCourseReferences(
      active.sentenceComposing ? '' : active.sentence,
      active.courseWords,
    );
    if (!active.referenceWords.some((word) => word.id === active.referenceChoice))
      active.referenceChoice = '';
    active.referenceSelect.innerHTML = renderWordPracticeCourseReferenceOptions(
      active.referenceWords,
      active.referenceChoice,
    );
    active.referenceSelect.value = active.referenceChoice;
    active.referenceSelect.disabled = active.sentenceComposing || !active.referenceWords.length;
    active.referenceOptionMarkup = active.referenceSelect.innerHTML;
    active.referenceStatusText = active.sentenceComposing
      ? '正在输入，完成后可以查这课的词。'
      : active.referenceWords.length
        ? `当前试写里找到 ${active.referenceWords.length} 个本课词面：${active.referenceWords.map((word) => word.english).join('、')}。可以选一个查阅。`
        : active.sentence.trim()
          ? '当前试写里没有找到本课词面。可以继续修改，再查这课的词。'
          : '当前试写为空，写好后可以查这课的词。';
    active.referenceStatus.textContent = active.referenceStatusText;
    refreshCourseReferenceCard();
    active.referenceRendered = rendered;
    exposeCourseReference();
  }
  function refreshCourseReferenceCard() {
    const active = session;
    active.referenceCard.innerHTML = renderWordPracticeCourseReferenceCard(
      active.referenceWords.find((word) => word.id === active.referenceChoice),
    );
    active.referenceCardMarkup = active.referenceCard.innerHTML;
    for (const node of [
      active.referenceRoot,
      active.referenceDetails,
      active.referenceSelect,
      active.referenceCard,
    ])
      node.dataset.practiceReferenceRevision = String(active.referenceRevision);
    bindCourseReferenceReading();
    bindReferenceReturn();
    bindReferenceLocation();
  }
  function bindReferenceLocation(choice = '0') {
    const active = session,
      host = active.referenceLocationHost,
      word = active.referenceWords.find((item) => item.id === active.referenceChoice);
    const source = [
      active.referenceRevision,
      active.referenceLocationRevision,
      active.referenceDraft,
      active.referenceChoice,
    ];
    referenceContextReading.stop({ onlyIfPlaying: true });
    if (
      session !== active ||
      active.owner !== owner() ||
      source.some(
        (value, index) =>
          value !==
          [
            active.referenceRevision,
            active.referenceLocationRevision,
            active.referenceDraft,
            active.referenceChoice,
          ][index],
      )
    )
      return;
    active.referenceLocationRevision++;
    active.referenceLocationChoice = choice;
    active.referenceLocationControls.clear();
    active.referenceLocationScope = active.sentenceComposing
      ? null
      : getWordPracticeCourseReferenceLocationSentence(active.unitId, active.referenceDraft, word, choice);
    const scope = active.referenceLocationScope,
      attrs = `${referenceAttributes()} data-reference-word="${h(active.referenceChoice)}" data-reference-location-revision="${active.referenceLocationRevision}"`;
    host.innerHTML = renderWordPracticeCourseReferenceLocation(scope, { attributes: attrs });
    active.referenceLocationRoot = host.firstElementChild;
    active.referenceLocationButton = active.referenceLocationRoot?.lastElementChild;
    active.referenceLocationSentenceNodes = [
      ...(active.referenceLocationRoot?.querySelectorAll(
        '[data-course-reference-location-sentence], [data-course-reference-location-sentence-label], [data-course-reference-location-sentence-text], [data-course-reference-location-sentence-word]',
      ) ?? []),
    ].map((node) => ({ node, parent: node.parentElement, children: [...node.childNodes] }));
    bindReferenceContextReading(attrs);
    active.referenceLocationMarkup = referenceLocationStaticMarkup(host);
    for (const button of active.referenceLocationRoot?.querySelectorAll(
      '[data-action^="word-practice-reference-locate-"]',
    ) ?? []) {
      const action = button.dataset.action;
      active.referenceLocationControls.set(action, button);
      referenceLocationActions.set(
        button,
        Object.freeze({
          active,
          action,
          parent: button.parentElement,
          host,
          root: active.referenceLocationRoot,
          details: active.referenceDetails,
          input: active.ownInput,
          editor: active.ownEditor,
          scope,
          revision: active.referenceRevision,
          locationRevision: active.referenceLocationRevision,
          markup: active.referenceLocationMarkup,
        }),
      );
    }
  }
  function referenceLocationStaticMarkup(host) {
    if (!host) return null;
    const copy = host.cloneNode(true),
      readingHosts = copy.querySelectorAll('[data-course-reference-context-reading-host]');
    if (readingHosts.length > 1) return null;
    readingHosts[0]?.replaceChildren();
    return copy.innerHTML;
  }
  function referenceContextReadingMarkup(root) {
    const copy = root.cloneNode(true);
    copy.dataset.readingState = 'idle';
    copy.querySelector('[data-reading-part]')?.setAttribute('aria-pressed', 'false');
    const stop = copy.querySelector('[data-reading-stop]'),
      status = copy.querySelector('[data-reading-status]');
    if (!stop || !status) return null;
    stop.disabled = true;
    status.replaceChildren();
    status.hidden = true;
    return copy.outerHTML;
  }
  function bindReferenceContextReading(attrs) {
    const active = session,
      scope = active.referenceLocationScope;
    active.referenceContextReadingControls.clear();
    active.referenceContextReadingHost = active.referenceLocationRoot?.querySelector(
      '[data-course-reference-context-reading-host]',
    );
    active.referenceContextReadingRoot = null;
    if (!active.referenceContextReadingHost) return;
    active.referenceContextReadingHost.innerHTML = renderWordPracticeCourseReferenceContextReading(scope, {
      attributes: attrs,
      icon: symbol('sound'),
    });
    const root = active.referenceContextReadingHost.firstElementChild;
    active.referenceContextReadingRoot = root;
    if (!root) return;
    active.referenceContextReadingStatus = root.querySelector('[data-reading-status]');
    active.referenceContextReadingNodes = [root, ...root.querySelectorAll('*')]
      .filter((node) => node !== active.referenceContextReadingStatus)
      .map((node) => ({ node, parent: node.parentElement, children: [...node.childNodes] }));
    active.referenceContextReadingMarkup = referenceContextReadingMarkup(root);
    for (const action of [
      'word-practice-reference-context-listen',
      'word-practice-reference-context-listen-stop',
    ]) {
      const node = root.querySelector(`[data-action="${action}"]`);
      active.referenceContextReadingControls.set(action, node);
      referenceContextReadingActions.set(
        node,
        Object.freeze({
          active,
          action,
          root,
          host: active.referenceContextReadingHost,
          locationRoot: active.referenceLocationRoot,
          scope,
          revision: active.referenceRevision,
          locationRevision: active.referenceLocationRevision,
        }),
      );
    }
  }
  function referenceContextReadingFrame(active) {
    const root = active.referenceContextReadingRoot,
      host = active.referenceContextReadingHost,
      scope = active.referenceLocationScope,
      status = active.referenceContextReadingStatus;
    if (
      !root ||
      !host ||
      !scope ||
      !status ||
      host.parentElement !== active.referenceLocationRoot ||
      host !== active.referenceLocationRoot.querySelector('[data-course-reference-context-reading-host]') ||
      host.childNodes.length !== 1 ||
      host.firstElementChild !== root ||
      root.parentElement !== host ||
      root.querySelector('[data-reading-status]') !== status ||
      status.parentElement !== root ||
      root.children.length !== 3 ||
      referenceContextReadingMarkup(root) !== active.referenceContextReadingMarkup ||
      active.referenceContextReadingNodes.some(
        ({ node, parent, children }) =>
          !root.contains(node) ||
          node.parentElement !== parent ||
          node.childNodes.length !== children.length ||
          children.some((child, index) => node.childNodes[index] !== child),
      )
    )
      return false;
    const phase = root.dataset.readingState,
      message = {
        idle: '',
        playing: `正在朗读${scope.sentenceLabel}。可以跟着读，或停止后再听。`,
        ended: `${scope.sentenceLabel}已播放完，可以再听一次。`,
        failed: '朗读暂时不可用，可以继续对照文字练习。',
        stopped: '朗读已停止，可以再听或继续练习。',
      };
    if (
      !Object.hasOwn(message, phase) ||
      status.textContent !== message[phase] ||
      status.hidden !== !message[phase]
    )
      return false;
    for (const [action, node] of active.referenceContextReadingControls) {
      const binding = referenceContextReadingActions.get(node),
        stopping = action.endsWith('-stop');
      if (
        !binding ||
        binding.active !== active ||
        binding.root !== root ||
        binding.host !== host ||
        binding.locationRoot !== active.referenceLocationRoot ||
        binding.scope !== scope ||
        binding.revision !== active.referenceRevision ||
        binding.locationRevision !== active.referenceLocationRevision ||
        node !== root.querySelector(`[data-action="${action}"]`) ||
        node.parentElement !== root.firstElementChild ||
        (stopping
          ? node.disabled !== (phase !== 'playing')
          : node.disabled || node.getAttribute('aria-pressed') !== String(phase === 'playing'))
      )
        return false;
    }
    return active.referenceContextReadingControls.size === 2;
  }
  function referenceContextReadingContext(button) {
    const active = session,
      binding = referenceContextReadingActions.get(button);
    if (
      !active ||
      !binding ||
      binding.active !== active ||
      active.referenceContextReadingControls.get(binding.action) !== button ||
      button.dataset.action !== binding.action ||
      button.hidden ||
      button.disabled ||
      !button.getClientRects().length ||
      !validControl(button, binding.action) ||
      !referenceLocationContext(active.referenceLocationButton) ||
      session !== active
    )
      return null;
    return { active, root: binding.root, scope: binding.scope, action: binding.action };
  }
  function referenceLocationContext(button) {
    const active = session,
      binding = referenceLocationActions.get(button),
      root = active?.referenceLocationRoot,
      scope = active?.referenceLocationScope;
    if (
      !active ||
      !scope ||
      !binding ||
      binding.active !== active ||
      binding.scope !== scope ||
      binding.root !== root ||
      binding.host !== active.referenceLocationHost ||
      binding.details !== active.referenceDetails ||
      binding.input !== active.ownInput ||
      binding.editor !== active.ownEditor ||
      binding.revision !== active.referenceRevision ||
      binding.locationRevision !== active.referenceLocationRevision ||
      scope.wordId !== active.referenceChoice ||
      scope.choice !== active.referenceLocationChoice ||
      scope.unitId !== active.unitId ||
      scope.draft !== active.referenceDraft ||
      scope.draft !== active.ownInput.value ||
      scope.draft.slice(scope.start, scope.end) !== scope.text ||
      scope.draft.slice(scope.sentenceStart, scope.sentenceEnd) !== scope.sentenceText ||
      scope.sentenceText.slice(scope.wordSentenceStart, scope.wordSentenceEnd) !== scope.text ||
      active.sentenceComposing ||
      !active.referenceDetails.open ||
      !root ||
      root.parentElement !== binding.host ||
      binding.host.parentElement !== active.referenceDetails ||
      binding.host.children.length !== 1 ||
      binding.host.firstElementChild !== root ||
      referenceLocationStaticMarkup(binding.host) !== binding.markup ||
      binding.markup !== active.referenceLocationMarkup ||
      !referenceContextReadingFrame(active) ||
      active.referenceLocationSentenceNodes.some(
        ({ node, parent, children }) =>
          !root.contains(node) ||
          node.parentElement !== parent ||
          node.childNodes.length !== children.length ||
          children.some((child, index) => node.childNodes[index] !== child),
      ) ||
      active.referenceLocationControls.get(binding.action) !== button ||
      button.parentElement !== binding.parent ||
      !root.contains(button) ||
      root.lastElementChild !== active.referenceLocationButton ||
      button.hidden ||
      button.disabled ||
      root.hidden ||
      binding.host.hidden ||
      !button.getClientRects().length ||
      button.dataset.action !== binding.action ||
      !courseReferenceContext(active.referenceSelect) ||
      JSON.stringify(scope) !==
        JSON.stringify(
          getWordPracticeCourseReferenceLocationSentence(
            active.unitId,
            active.referenceDraft,
            active.referenceWords.find((item) => item.id === active.referenceChoice),
            active.referenceLocationChoice,
          ),
        )
    )
      return null;
    for (const node of [root, button])
      if (
        node.dataset.referenceWord !== scope.wordId ||
        node.dataset.practiceReferenceRevision !== String(binding.revision) ||
        node.dataset.referenceLocationRevision !== String(binding.locationRevision) ||
        !validControl(node, binding.action) ||
        session !== active
      )
        return null;
    return { active, input: active.ownInput, editor: active.ownEditor, scope, action: binding.action };
  }
  function bindReferenceReturn() {
    const active = session,
      button = active.referenceReturnButton;
    button.hidden = !active.referenceChoice || active.sentenceComposing;
    button.disabled = button.hidden;
    button.dataset.practiceReferenceRevision = String(active.referenceRevision);
    button.dataset.referenceWord = active.referenceChoice;
    referenceReturnActions.set(
      button,
      Object.freeze({
        active,
        root: active.referenceRoot,
        details: active.referenceDetails,
        input: active.ownInput,
        editor: active.ownEditor,
        revision: active.referenceRevision,
        choice: active.referenceChoice,
        draft: active.referenceDraft,
        markup: active.referenceReturnMarkup,
      }),
    );
  }
  function referenceReturnContext(button) {
    const active = session,
      binding = referenceReturnActions.get(button);
    if (
      !active ||
      !binding ||
      binding.active !== active ||
      active.referenceReturnButton !== button ||
      binding.root !== active.referenceRoot ||
      binding.details !== active.referenceDetails ||
      binding.input !== active.ownInput ||
      binding.editor !== active.ownEditor ||
      binding.revision !== active.referenceRevision ||
      binding.choice !== active.referenceChoice ||
      !binding.choice ||
      binding.draft !== active.referenceDraft ||
      binding.draft !== active.ownInput.value ||
      active.sentenceComposing ||
      !active.referenceDetails.open ||
      button.hidden ||
      button.disabled ||
      !button.getClientRects().length ||
      button.parentElement !== active.referenceDetails ||
      active.referenceDetails.lastElementChild !== button ||
      button.dataset.action !== 'word-practice-reference-return-to-writing' ||
      button.innerHTML !== binding.markup ||
      button.dataset.referenceWord !== binding.choice ||
      button.dataset.practiceReferenceRevision !== String(binding.revision) ||
      !validControl(button, button.dataset.action) ||
      !courseReferenceContext(active.referenceSelect) ||
      session !== active
    )
      return null;
    return { active, input: active.ownInput, editor: active.ownEditor };
  }
  function bindCourseReferenceReading() {
    const active = session,
      host = active.referenceReadingHost,
      word = active.referenceWords.find((item) => item.id === active.referenceChoice);
    active.referenceSentenceChoice = 'all';
    active.referenceSentenceSelection = word
      ? getWordPracticeCourseReferenceSentenceSelection(active.unitId, word)
      : null;
    active.referenceSentenceRevision++;
    active.referenceSentenceExpanded = false;
    active.referenceReadingRevision++;
    active.referenceReadingControls.clear();
    active.referenceSentenceControls.clear();
    active.referenceReadingRoot = null;
    host.innerHTML = active.referenceChoice
      ? renderWordPracticeCourseReferenceReading({
          attributes: referenceReadingAttributes(),
          icon: symbol('sound'),
          example: word.example,
        })
      : '';
    const root = host.firstElementChild;
    if (!root) return;
    active.referenceReadingRoot = root;
    active.referenceReadingStatus = root.querySelector('[data-reading-status]');
    active.referenceReadingActionsRoot = root.firstElementChild;
    active.referenceSentenceOptions = root.querySelector('#word-practice-reference-sentence-options');
    active.referenceSentenceSelect = root.querySelector('#word-practice-reference-sentence-part');
    active.referenceSentenceRegion = root.querySelector('[data-course-reference-sentence-selection]');
    active.referenceSentenceChildren = active.referenceSentenceOptions
      ? [...active.referenceSentenceOptions.children]
      : [];
    active.referenceSentenceFrame = new Map(
      [0, 1, 4].flatMap((index) => {
        const node = active.referenceSentenceChildren[index];
        return node ? [[node, node.outerHTML]] : [];
      }),
    );
    active.referenceSentenceOptionMarkup = active.referenceSentenceSelect?.innerHTML ?? '';
    active.referenceSentenceRegionMarkup = active.referenceSentenceRegion?.innerHTML ?? '';
    bindReferenceReadingActions();
    bindReferenceSentenceActions();
  }
  function referenceReadingAttributes() {
    return `${referenceAttributes()} data-reference-word="${h(session.referenceChoice)}" data-reference-reading-revision="${session.referenceReadingRevision}" data-reference-sentence-revision="${session.referenceSentenceRevision}"`;
  }
  function bindReferenceReadingActions() {
    const active = session,
      root = active.referenceReadingRoot;
    for (const suffix of ['word', 'example', 'stop']) {
      const action = 'word-practice-reference-listen-' + suffix,
        node = root.querySelector(`[data-action="${action}"]`);
      active.referenceReadingControls.set(action, node);
      referenceReadingActions.set(
        node,
        Object.freeze({
          active,
          action,
          root,
          wordId: active.referenceChoice,
          revision: active.referenceReadingRevision,
          sentenceRevision: active.referenceSentenceRevision,
          markup: node.innerHTML,
          label: node.querySelector('span'),
        }),
      );
    }
  }
  function courseReferenceReadingContext(button, { choosing = false, toggling = false } = {}) {
    const active = session,
      root = active?.referenceReadingRoot,
      binding = referenceReadingActions.get(button);
    if (
      !root ||
      !binding ||
      binding.active !== active ||
      binding.root !== root ||
      !active.referenceDetails?.open ||
      !root.getClientRects().length ||
      !courseReferenceContext(active.referenceSelect) ||
      session !== active
    )
      return null;
    const word = active.referenceWords.find((item) => item.id === active.referenceChoice);
    if (
      !word ||
      binding.wordId !== word.id ||
      binding.revision !== active.referenceReadingRevision ||
      binding.sentenceRevision !== active.referenceSentenceRevision ||
      root !== active.referenceReadingHost.querySelector('[data-course-reference-reading]') ||
      root.parentElement !== active.referenceReadingHost ||
      active.referenceReadingHost.children.length !== 1 ||
      root.children.length !== (active.referenceSentenceOptions ? 3 : 2) ||
      root.firstElementChild !== active.referenceReadingActionsRoot ||
      active.referenceReadingActionsRoot.parentElement !== root ||
      active.referenceReadingActionsRoot.children.length !== 3 ||
      active.referenceReadingStatus !== root.querySelector('[data-reading-status]') ||
      active.referenceReadingStatus.parentElement !== root
    )
      return null;
    const selected = getWordPracticeCourseReferenceSentenceSelection(
      active.unitId,
      word,
      active.referenceSentenceChoice,
    );
    if (
      !selected ||
      !active.referenceSentenceSelection ||
      Object.keys(selected).some((key) => selected[key] !== active.referenceSentenceSelection[key])
    )
      return null;
    const options = active.referenceSentenceOptions,
      select = active.referenceSentenceSelect,
      region = active.referenceSentenceRegion;
    if (
      options &&
      (options !== root.querySelector('#word-practice-reference-sentence-options') ||
        options.parentElement !== root ||
        root.children[2] !== options ||
        options.children.length !== active.referenceSentenceChildren.length ||
        active.referenceSentenceChildren.some((child, index) => options.children[index] !== child) ||
        [...active.referenceSentenceFrame].some(([child, markup]) => child.outerHTML !== markup) ||
        select !== options.querySelector('#word-practice-reference-sentence-part') ||
        select.parentElement !== options ||
        select.innerHTML !== active.referenceSentenceOptionMarkup ||
        region !== options.querySelector('[data-course-reference-sentence-selection]') ||
        region.parentElement !== options ||
        region.innerHTML !== active.referenceSentenceRegionMarkup ||
        (!choosing && select.value !== active.referenceSentenceChoice) ||
        (!toggling && selected.choice !== 'all' && !options.open))
    )
      return null;
    for (const node of [
      root,
      ...active.referenceReadingControls.values(),
      ...active.referenceSentenceControls.values(),
      ...(options ? [options, select, region] : []),
    ]) {
      if (
        node.dataset.practiceProfile !== active.owner ||
        node.dataset.practiceToken !== String(active.token) ||
        node.dataset.practiceView !== String(active.view) ||
        node.dataset.practiceWord !== current().id ||
        node.dataset.practiceReferenceRevision !== String(active.referenceRevision) ||
        node.dataset.referenceWord !== word.id ||
        node.dataset.referenceReadingRevision !== String(active.referenceReadingRevision) ||
        node.dataset.referenceSentenceRevision !== String(active.referenceSentenceRevision)
      )
        return null;
    }
    for (const [action, node] of active.referenceReadingControls) {
      const original = referenceReadingActions.get(node),
        suffix = action.slice('word-practice-reference-listen-'.length);
      if (
        node !== root.querySelector(`[data-action="${action}"]`) ||
        node.parentElement !== active.referenceReadingActionsRoot ||
        original?.root !== root ||
        original.action !== action ||
        node.innerHTML !== original.markup ||
        node.querySelector('span') !== original.label ||
        (suffix !== 'stop' && node.dataset.readingPart !== suffix) ||
        (suffix === 'stop' && !Object.hasOwn(node.dataset, 'readingStop'))
      )
        return null;
    }
    for (const [direction, node] of active.referenceSentenceControls) {
      const original = referenceSentenceActions.get(node);
      if (
        !original ||
        original.active !== active ||
        original.root !== root ||
        original.region !== region ||
        original.unitId !== active.unitId ||
        original.wordId !== word.id ||
        original.selected !== active.referenceSentenceSelection ||
        original.revision !== active.referenceReadingRevision ||
        original.sentenceRevision !== active.referenceSentenceRevision ||
        node !== region.querySelector(`[data-reference-sentence-step="${direction}"]`) ||
        node.parentElement !== region.lastElementChild ||
        region.lastElementChild.children.length !== 2 ||
        node.dataset.action !== original.action ||
        node.dataset.referenceSentenceStep !== direction ||
        node.innerHTML !== original.markup ||
        node.disabled !== original.disabled ||
        Object.hasOwn(node.dataset, 'readingPart') ||
        Object.hasOwn(node.dataset, 'readingStop')
      )
        return null;
    }
    if (
      active.referenceReadingControls.get(button.dataset.action) !== button ||
      binding.action !== button.dataset.action
    )
      return null;
    return { active, root, word, selected };
  }
  function bindReferenceSentenceActions() {
    const active = session;
    active.referenceSentenceControls.clear();
    if (!active.referenceSentenceRegion) return;
    for (const direction of ['previous', 'next']) {
      const node = active.referenceSentenceRegion.querySelector(
        `[data-reference-sentence-step="${direction}"]`,
      );
      if (!node) continue;
      active.referenceSentenceControls.set(direction, node);
      referenceSentenceActions.set(
        node,
        Object.freeze({
          active,
          direction,
          action: 'word-practice-reference-sentence-' + direction,
          root: active.referenceReadingRoot,
          region: active.referenceSentenceRegion,
          unitId: active.unitId,
          wordId: active.referenceChoice,
          selected: active.referenceSentenceSelection,
          revision: active.referenceReadingRevision,
          sentenceRevision: active.referenceSentenceRevision,
          markup: node.innerHTML,
          disabled: node.disabled,
        }),
      );
    }
  }
  function referenceSentenceStepContext(button, direction) {
    const active = session,
      binding = referenceSentenceActions.get(button);
    if (
      !active ||
      !binding ||
      !['previous', 'next'].includes(direction) ||
      binding.direction !== direction ||
      active.referenceSentenceControls.get(direction) !== button ||
      !active.referenceSentenceOptions?.open ||
      !button.getClientRects().length
    )
      return null;
    return courseReferenceReadingContext(
      active.referenceReadingControls.get('word-practice-reference-listen-example'),
    );
  }
  function referenceSentenceContext(node, options = {}) {
    const active = session;
    if (!active || ![active.referenceSentenceOptions, active.referenceSentenceSelect].includes(node))
      return null;
    return courseReferenceReadingContext(
      active.referenceReadingControls.get('word-practice-reference-listen-example'),
      options,
    );
  }
  function changeReferenceSentence(selected, node, options = {}) {
    const context = referenceSentenceContext(node, options);
    if (!context) return false;
    const { active, root } = context;
    referenceReading.stop({ onlyIfPlaying: true });
    if (session !== active || referenceSentenceContext(node, options)?.root !== root) return false;
    active.referenceSentenceChoice = selected.choice;
    active.referenceSentenceSelection = selected;
    active.referenceSentenceRevision++;
    active.referenceReadingRevision++;
    active.referenceSentenceSelect.value = selected.choice;
    active.referenceSentenceRegion.innerHTML = renderWordPracticeCourseReferenceSentenceSelection(
      selected.example,
      selected.choice,
      { attributes: referenceReadingAttributes() },
    );
    active.referenceSentenceRegionMarkup = active.referenceSentenceRegion.innerHTML;
    const button = active.referenceReadingControls.get('word-practice-reference-listen-example');
    button.querySelector('span').textContent = '听' + selected.label;
    for (const control of [
      root,
      ...active.referenceReadingControls.values(),
      active.referenceSentenceOptions,
      active.referenceSentenceSelect,
      active.referenceSentenceRegion,
    ]) {
      control.dataset.referenceReadingRevision = String(active.referenceReadingRevision);
      control.dataset.referenceSentenceRevision = String(active.referenceSentenceRevision);
    }
    bindReferenceReadingActions();
    bindReferenceSentenceActions();
    return true;
  }
  function exposeCourseReference() {
    const active = session;
    if (
      !active?.referenceDetails?.open ||
      !courseReferenceContext(active.referenceDetails) ||
      !active.referenceSelect.getClientRects().length
    )
      return;
    const selected = active.referenceWords.find((word) => word.id === active.referenceChoice);
    onExpose?.(
      getDisplayedEnglishWordIds([
        ...active.referenceWords.map((word) => word.english),
        ...(selected ? [selected.example] : []),
      ]),
      active.owner,
    );
  }
  function retainedAttributes() {
    return `${attributes()} data-practice-compare-revision="${session.comparisonRevision}" data-practice-retained-revision="${session.retainedRevision}"`;
  }
  function resetRetainedChoice() {
    session.retainedChoice = 'all';
    session.retainedSelection = null;
    session.retainedRevision++;
  }
  function bindRetainedParts() {
    const active = session;
    active.retainedHost = active.retainedRoot.querySelector('[data-word-practice-retained-parts]');
    const selected = getWordPracticeRetainedSentenceSelection(active.retainedSentence, active.retainedChoice);
    if (
      active.retainedChoice !== 'all' &&
      (!selected ||
        !active.retainedSelection ||
        ['choice', 'start', 'end', 'text'].some((key) => selected[key] !== active.retainedSelection[key]))
    ) {
      retainedReading.stop({ onlyIfPlaying: true });
      resetRetainedChoice();
    }
    active.retainedHost.innerHTML = renderWordPracticeRetainedSentenceParts(
      active.retainedSentence,
      active.retainedChoice,
      {
        attributes: retainedAttributes(),
        expanded: active.retainedExpanded,
        icon: symbol('sound'),
      },
    );
    active.retainedOptions = active.retainedHost.querySelector('#word-practice-retained-sentence-options');
    active.retainedSelect = active.retainedOptions?.querySelector('#word-practice-retained-sentence-part');
    active.retainedRegion = active.retainedOptions?.querySelector('[data-word-practice-retained-selection]');
    active.retainedOptionMarkup = active.retainedSelect?.innerHTML ?? '';
    active.retainedLabel = active.retainedRoot.querySelector('[data-retained-reading-label]');
    active.retainedStatus = active.retainedRoot.querySelector('[data-reading-status]');
    refreshRetainedSelection();
  }
  function refreshRetainedSelection() {
    const active = session;
    if (active.retainedSelect) {
      active.retainedSelect.value = active.retainedChoice;
      active.retainedSelect.dataset.practiceRetainedRevision = String(active.retainedRevision);
    }
    if (active.retainedRegion) {
      active.retainedRegion.innerHTML = renderWordPracticeRetainedSentenceSelection(
        active.retainedSentence,
        active.retainedChoice,
        { attributes: retainedAttributes(), icon: symbol('sound') },
      );
      active.retainedRegionMarkup = active.retainedRegion.innerHTML;
    }
    active.retainedSteps.clear();
    active.retainedWholeEntry = null;
    for (const direction of ['previous', 'next', 'all']) {
      const node = active.retainedRegion?.querySelector(`[data-practice-retained-step="${direction}"]`);
      if (node) {
        active.retainedSteps.set(direction, node);
        retainedActions.set(node, direction);
      }
    }
    const button = active.retainedSteps.get('all'),
      group = button?.parentElement;
    if (button && group)
      active.retainedWholeEntry = {
        active,
        word: current(),
        text: active.retainedSentence,
        comparisonRoot: active.comparisonRoot,
        comparisonParent: active.comparisonRoot.parentElement,
        comparisonChildren: [...active.comparisonRoot.childNodes],
        content: active.comparisonContent,
        contentChildren: [...active.comparisonContent.childNodes],
        retainedText: active.comparisonRetainedText,
        retainedTextChildren: [...active.comparisonRetainedText.childNodes],
        root: active.retainedRoot,
        rootChildren: [...active.retainedRoot.childNodes],
        host: active.retainedHost,
        hostChildren: [...active.retainedHost.childNodes],
        options: active.retainedOptions,
        region: active.retainedRegion,
        button,
        group,
        optionsChildren: [...active.retainedOptions.childNodes],
        regionChildren: [...active.retainedRegion.childNodes],
        groupChildren: [...group.childNodes],
        buttonChildren: [...button.childNodes],
        markup: button.outerHTML,
      };
    for (const name of ['retained-listen', 'retained-stop'])
      active.comparisonControls.get('word-practice-own-compare-' + name).dataset.practiceRetainedRevision =
        String(active.retainedRevision);
    active.retainedLabel.textContent =
      '听' +
      (getWordPracticeRetainedSentenceSelection(active.retainedSentence, active.retainedChoice)?.label ??
        '保留的完整试写');
  }
  function retainedPartsValid({ choosing = false, closing = false, whole = false } = {}) {
    const active = session,
      root = active.retainedRoot,
      host = active.retainedHost,
      options = active.retainedOptions,
      select = active.retainedSelect,
      region = active.retainedRegion,
      selected = getWordPracticeRetainedSentenceSelection(active.retainedSentence, active.retainedChoice),
      displayed = selected ?? (whole ? active.retainedSelection : null),
      play = active.comparisonControls.get('word-practice-own-compare-retained-listen');
    if (
      !host ||
      host !== root.querySelector('[data-word-practice-retained-parts]') ||
      host.parentElement !== root ||
      active.retainedLabel !== play.querySelector('[data-retained-reading-label]') ||
      active.retainedLabel.textContent !== '听' + (displayed?.label ?? '保留的完整试写') ||
      active.retainedStatus !== root.querySelector('[data-reading-status]') ||
      active.retainedStatus.parentElement !== root
    )
      return false;
    if (
      active.retainedChoice !== 'all' &&
      ((!selected && !whole) ||
        !active.retainedSelection ||
        !displayed ||
        displayed.choice !== active.retainedChoice ||
        active.retainedSentence.slice(displayed.start, displayed.end) !== displayed.text ||
        ['choice', 'start', 'end', 'text'].some((key) => displayed[key] !== active.retainedSelection[key]))
    )
      return false;
    if (!options) return !host.children.length && active.retainedChoice === 'all';
    if (
      options !== host.querySelector('#word-practice-retained-sentence-options') ||
      options.parentElement !== host ||
      host.children.length !== 1 ||
      select !== options.querySelector('#word-practice-retained-sentence-part') ||
      select.parentElement !== options ||
      region !== options.querySelector('[data-word-practice-retained-selection]') ||
      region.parentElement !== options ||
      region.innerHTML !== active.retainedRegionMarkup ||
      select.innerHTML !== active.retainedOptionMarkup ||
      !validControl(select, select.id) ||
      select.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
      select.dataset.practiceRetainedRevision !== String(active.retainedRevision) ||
      (!choosing && select.value !== active.retainedChoice) ||
      (active.retainedChoice !== 'all' && !options.open && !closing)
    )
      return false;
    return true;
  }
  function retainedChoiceContext(node, options = {}) {
    const play = session?.comparisonControls.get('word-practice-own-compare-retained-listen');
    if (node !== session?.retainedSelect && node !== session?.retainedOptions) return null;
    return ownComparisonContext(play, options);
  }
  function retainedStepContext(node, direction) {
    const active = session;
    if (
      !['previous', 'next'].includes(direction) ||
      retainedActions.get(node) !== direction ||
      active?.retainedSteps.get(direction) !== node ||
      node.dataset.action !== 'word-practice-retained-sentence-' + direction ||
      node.dataset.practiceRetainedStep !== direction ||
      node.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
      node.dataset.practiceRetainedRevision !== String(active.retainedRevision) ||
      node !== active.retainedRegion?.querySelector(`[data-practice-retained-step="${direction}"]`) ||
      node.parentElement !== active.retainedRegion?.querySelector(':scope > .word-card-reading-actions') ||
      !active.retainedOptions?.open
    )
      return null;
    return retainedChoiceContext(active.retainedSelect);
  }
  function sameRetainedNodes(nodes, expected) {
    return nodes.length === expected.length && [...nodes].every((node, index) => node === expected[index]);
  }
  function retainedWholeSourceCurrent(entry) {
    const active = session;
    return (
      entry.active === active &&
      entry.word === current() &&
      entry.text === active.retainedSentence &&
      entry.comparisonRoot === active.comparisonRoot &&
      entry.comparisonRoot.parentElement === entry.comparisonParent &&
      sameRetainedNodes(entry.comparisonRoot.childNodes, entry.comparisonChildren) &&
      entry.content === active.comparisonContent &&
      entry.content.parentElement === entry.comparisonRoot &&
      sameRetainedNodes(entry.content.childNodes, entry.contentChildren) &&
      entry.retainedText === active.comparisonRetainedText &&
      entry.retainedText.parentElement === entry.content &&
      entry.retainedText.textContent === entry.text &&
      sameRetainedNodes(entry.retainedText.childNodes, entry.retainedTextChildren) &&
      entry.root === active.retainedRoot &&
      entry.root.parentElement === entry.content &&
      sameRetainedNodes(entry.root.childNodes, entry.rootChildren) &&
      entry.host === active.retainedHost &&
      entry.host.parentElement === entry.root
    );
  }
  function retainedWholeContext(button) {
    const active = session,
      entry = active?.retainedWholeEntry,
      play = active?.comparisonControls.get('word-practice-own-compare-retained-listen');
    if (
      !entry ||
      !ownComparisonContext(play, { whole: true }) ||
      !retainedWholeSourceCurrent(entry) ||
      active.retainedChoice === 'all' ||
      active.retainedSelect?.value !== active.retainedChoice ||
      !active.retainedOptions?.open ||
      entry.button !== button ||
      button.disabled ||
      retainedActions.get(button) !== 'all' ||
      active.retainedSteps.get('all') !== button ||
      button.dataset.action !== 'word-practice-retained-sentence-all' ||
      button.dataset.practiceRetainedStep !== 'all' ||
      button.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
      button.dataset.practiceRetainedRevision !== String(active.retainedRevision) ||
      entry.options !== active.retainedOptions ||
      !sameRetainedNodes(entry.host.childNodes, entry.hostChildren) ||
      entry.region !== active.retainedRegion ||
      entry.options.parentElement !== entry.host ||
      entry.region.parentElement !== entry.options ||
      entry.group.parentElement !== entry.region ||
      button.parentElement !== entry.group ||
      !sameRetainedNodes(entry.options.childNodes, entry.optionsChildren) ||
      !sameRetainedNodes(entry.region.childNodes, entry.regionChildren) ||
      !sameRetainedNodes(entry.group.childNodes, entry.groupChildren) ||
      !sameRetainedNodes(button.childNodes, entry.buttonChildren) ||
      button.outerHTML !== entry.markup
    )
      return null;
    return entry;
  }
  function changeRetainedChoice(selected, node, options = {}) {
    const active = session,
      word = current(),
      view = active.view,
      revision = active.retainedRevision,
      comparisonRevision = active.comparisonRevision,
      phase = active.phase,
      text = active.retainedSentence;
    const stillCurrent = () =>
      session === active &&
      active.owner === owner() &&
      current() === word &&
      active.view === view &&
      active.retainedRevision === revision &&
      active.comparisonRevision === comparisonRevision &&
      active.phase === phase &&
      active.retainedSentence === text &&
      retainedChoiceContext(node, options) &&
      (!options.isCurrent || options.isCurrent());
    if (!stillCurrent()) return false;
    const currentSelection = getWordPracticeRetainedSentenceSelection(text, selected.choice);
    if (
      !currentSelection ||
      ['choice', 'start', 'end', 'text'].some((key) => currentSelection[key] !== selected[key])
    )
      return false;
    retainedReading.stop({ onlyIfPlaying: true });
    if (!stillCurrent()) return false;
    active.retainedChoice = currentSelection.choice;
    active.retainedSelection = currentSelection.choice === 'all' ? null : currentSelection;
    active.retainedRevision++;
    if (options.whole && getWordPracticeSentenceParts(text).length < 2) bindRetainedParts();
    else refreshRetainedSelection();
    return true;
  }
  function ownComparisonContext(
    node,
    { live = false, choosing = false, closing = false, whole = false } = {},
  ) {
    const active = session,
      root = active?.comparisonRoot,
      word = current();
    if (
      !root ||
      !word ||
      !['try', 'card'].includes(active.phase) ||
      active.owner !== owner() ||
      !dialog()?.open ||
      dialog().dataset.unitId !== active.unitId ||
      dialog().dataset.wordId !== word.id ||
      root !== dialog().querySelector('[data-word-practice-own-compare]') ||
      !root.isConnected ||
      root.previousElementSibling !== active.ownRoot ||
      active.ownRoot !== dialog().querySelector('[data-word-practice-sentence-reading]') ||
      active.ownInput !==
        dialog().querySelector(
          active.phase === 'card' ? '#word-practice-sentence-edit' : '#word-practice-sentence',
        ) ||
      active.ownEditor !==
        dialog().querySelector(
          active.phase === 'card'
            ? '#word-practice-sentence-edit-options'
            : '#word-practice-sentence-options',
        ) ||
      !active.ownInput ||
      !active.ownEditor ||
      active.ownInput.closest('details') !== active.ownEditor ||
      !validControl(active.ownInput, active.ownInput.id) ||
      !node ||
      !root.contains(node) ||
      comparisonActions.get(node) !== node.dataset.action ||
      active.comparisonControls.get(node.dataset.action) !== node ||
      node.dataset.practiceProfile !== active.owner ||
      node.dataset.practiceToken !== String(active.token) ||
      node.dataset.practiceView !== String(active.view) ||
      node.dataset.practiceWord !== word.id ||
      node.dataset.practiceCompareRevision !== String(active.comparisonRevision)
    )
      return null;
    for (const [action, control] of active.comparisonControls)
      if (
        !control ||
        control !== root.querySelector(`[data-action="${action}"]`) ||
        comparisonActions.get(control) !== action ||
        control.parentElement !== active.comparisonParents.get(action) ||
        control.parentElement !==
          (action.includes('retained-')
            ? active.retainedRoot
            : action.includes('current-')
              ? active.currentCompareRoot
              : root
          )?.querySelector(':scope > .word-card-reading-actions')
      )
        return null;
    for (const [field, selector] of [
      ['retainedRoot', '[data-own-compare-reading="retained"]'],
      ['currentCompareRoot', '[data-own-compare-reading="current"]'],
      ['comparisonRetainedText', '[data-own-compare-retained]'],
      ['comparisonCurrentText', '[data-own-compare-current]'],
      ['comparisonStatus', '[data-own-compare-status]'],
      ['comparisonContent', '[data-own-compare-content]'],
      ['comparisonEmpty', '[data-own-compare-empty]'],
      ['differenceRoot', '[data-own-compare-difference]'],
    ])
      if (!active[field] || active[field] !== root.querySelector(selector)) return null;
    if (
      active.comparisonRetainedText.textContent !== active.retainedSentence ||
      !retainedPartsValid({ choosing, closing, whole }) ||
      (node.dataset.action.includes('retained-') &&
        node.dataset.practiceRetainedRevision !== String(active.retainedRevision)) ||
      (node.dataset.action.includes('retained') && !active.retainedSentence.trim()) ||
      (active.phase === 'try' && !active.ownEditor.open) ||
      (live &&
        (active.sentenceComposing || getWordPracticeSentenceDraft(active.ownInput.value) !== active.sentence))
    )
      return null;
    return { active, root };
  }
  function updateOwnComparison() {
    if (!session?.comparisonRoot) return;
    const active = session;
    const currentText = session.sentenceComposing
      ? getWordPracticeSentenceDraft(session.ownInput?.value)
      : session.sentence;
    const model = getWordPracticeOwnComparison(currentText, session.retainedSentence);
    session.comparisonCurrentText.textContent = model.current;
    session.comparisonEmpty.hidden = Boolean(model.current.trim());
    session.comparisonStatus.dataset.comparisonStatus = session.sentenceComposing
      ? 'composing'
      : model.status;
    session.comparisonStatus.textContent = session.sentenceComposing
      ? '正在输入，完成后可以对照和听现在的试写。'
      : model.status === 'same'
        ? '两份文字完全相同。可以修改后再对照。'
        : model.status === 'different'
          ? '两份文字不同。可以分别听读，自己看看表达是否清楚。'
          : '';
    const disabled = session.sentenceComposing || !model.current.trim();
    session.comparisonControls.get('word-practice-own-compare-keep').disabled = disabled;
    session.comparisonControls.get('word-practice-own-compare-current-listen').disabled = disabled;
    if (session.comparisonReturnEntry)
      session.comparisonReturnEntry.button.disabled = session.sentenceComposing || !model.retained.trim();
    if (
      session.differenceOptions?.isConnected &&
      session.differenceOptions === session.differenceRoot.querySelector('#word-practice-own-difference')
    )
      session.differenceExpanded = session.differenceOptions.open;
    const rendered = JSON.stringify([
      currentText,
      session.retainedSentence,
      session.sentenceComposing,
      session.view,
      session.comparisonRevision,
    ]);
    if (
      session.differenceRendered === rendered &&
      session.differenceRenderRoot === session.differenceRoot &&
      session.differenceOptions === session.differenceRoot.querySelector('#word-practice-own-difference')
    )
      return;
    session.differenceRendered = rendered;
    changeReading.stop({ onlyIfPlaying: true });
    if (session !== active) return;
    session.differenceRenderRoot = session.differenceRoot;
    session.differenceRevision++;
    session.differenceChoice = '';
    session.differenceSelection = null;
    session.differenceRoot.innerHTML = renderWordPracticeOwnDifference(
      currentText,
      session.retainedSentence,
      {
        expanded: session.differenceExpanded,
        composing: session.sentenceComposing,
        icon: symbol('sound'),
        attributes: `${attributes()} data-practice-compare-revision="${session.comparisonRevision}" data-practice-difference-revision="${session.differenceRevision}"`,
      },
    );
    session.differenceOptions = session.differenceRoot.querySelector('#word-practice-own-difference');
    session.differenceControls = session.differenceOptions?.querySelector('[data-own-change-controls]');
    session.differenceSelect = session.differenceControls?.querySelector('#word-practice-own-change');
    session.differenceButton = session.differenceControls?.querySelector(
      '[data-action="word-practice-own-change-edit"]',
    );
    session.differenceOptionMarkup = session.differenceSelect?.innerHTML;
    session.differenceCurrent = currentText;
    session.differenceRetained = session.retainedSentence;
    session.differenceInputParent = session.ownInput?.parentElement;
    session.differenceEditorParent = session.ownEditor?.parentElement;
    if (session.differenceButton)
      differenceActions.set(session.differenceButton, 'word-practice-own-change-edit');
    session.differenceRegion = session.differenceControls?.querySelector('[data-own-change-selection]');
    bindOwnChangeReading();
    refreshOwnChangeSelection();
  }
  function refreshOwnChangeSelection() {
    const active = session;
    active.differenceSteps.clear();
    if (!active.differenceRegion) {
      refreshOwnChangeReading();
      return;
    }
    active.differenceSelect.value = active.differenceChoice;
    active.differenceButton.disabled = !active.differenceSelection;
    active.differenceRegion.innerHTML = renderWordPracticeOwnChangeSelection(
      active.sentence,
      active.retainedSentence,
      active.differenceChoice,
      {
        attributes: `${attributes()} data-practice-compare-revision="${active.comparisonRevision}" data-practice-difference-revision="${active.differenceRevision}"`,
      },
    );
    active.differenceRegionMarkup = active.differenceRegion.innerHTML;
    for (const direction of ['previous', 'next']) {
      const node = active.differenceRegion.querySelector(`[data-practice-change-step="${direction}"]`);
      if (node) {
        active.differenceSteps.set(direction, node);
        differenceActions.set(node, 'word-practice-own-change-' + direction);
      }
    }
    refreshOwnChangeReading();
  }
  function bindOwnChangeReading() {
    const active = session;
    active.changeReadingRoot = active.differenceControls?.querySelector('[data-own-change-reading]');
    const root = active.changeReadingRoot;
    active.changeReadingPlay = root?.querySelector('[data-action="word-practice-own-change-listen"]');
    active.changeReadingStop = root?.querySelector('[data-action="word-practice-own-change-listen-stop"]');
    active.changeReadingText = root?.querySelector('[data-own-change-reading-text]');
    active.changeReadingLabel = root?.querySelector('[data-own-change-reading-scope]');
    active.changeReadingStatus = root?.querySelector('[data-reading-status]');
    if (active.changeReadingPlay)
      changeReadingActions.set(active.changeReadingPlay, 'word-practice-own-change-listen');
    if (active.changeReadingStop)
      changeReadingActions.set(active.changeReadingStop, 'word-practice-own-change-listen-stop');
  }
  function refreshOwnChangeReading() {
    const active = session,
      root = active.changeReadingRoot;
    const scope = getWordPracticeOwnChangeReading(
      active.sentence,
      active.retainedSentence,
      active.differenceChoice,
    );
    if (
      active.changeReadingBoundRoot === root &&
      JSON.stringify(active.changeReadingScope) === JSON.stringify(scope)
    )
      return;
    changeReading.stop({ onlyIfPlaying: true });
    if (session !== active) return;
    active.changeReadingRevision++;
    active.changeReadingBoundRoot = root;
    active.changeReadingScope = scope;
    if (!root) return;
    active.changeReadingLabel.textContent = scope?.label ?? '选好一处改动后，可以结合句子听读。';
    active.changeReadingText.textContent = scope?.text ?? '';
    active.changeReadingText.hidden = !scope;
    active.changeReadingPlay.disabled = !scope;
    for (const node of [active.changeReadingPlay, active.changeReadingStop])
      node.dataset.practiceChangeReadingRevision = String(active.changeReadingRevision);
  }
  function ownChangeReadingContext(node) {
    const active = session,
      root = active?.changeReadingRoot;
    const context = active && ownChangeContext(active.differenceSelect);
    if (!root || !context?.selected || ![active.changeReadingPlay, active.changeReadingStop].includes(node))
      return null;
    const scope = getWordPracticeOwnChangeReading(
      active.sentence,
      active.retainedSentence,
      active.differenceChoice,
    );
    if (
      !scope ||
      JSON.stringify(scope) !== JSON.stringify(active.changeReadingScope) ||
      root !== active.differenceControls.querySelector('[data-own-change-reading]') ||
      root.parentElement !== active.differenceControls
    )
      return null;
    for (const [field, selector] of [
      ['changeReadingText', '[data-own-change-reading-text]'],
      ['changeReadingLabel', '[data-own-change-reading-scope]'],
      ['changeReadingStatus', '[data-reading-status]'],
    ])
      if (
        !active[field] ||
        active[field] !== root.querySelector(selector) ||
        active[field].parentElement !== root
      )
        return null;
    for (const [control, action] of [
      [active.changeReadingPlay, 'word-practice-own-change-listen'],
      [active.changeReadingStop, 'word-practice-own-change-listen-stop'],
    ])
      if (
        !control ||
        control !== root.querySelector(`[data-action="${action}"]`) ||
        control.parentElement !== root.querySelector(':scope > .word-card-reading-actions') ||
        changeReadingActions.get(control) !== action ||
        control.dataset.action !== action ||
        !validControl(control, action) ||
        control.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
        control.dataset.practiceDifferenceRevision !== String(active.differenceRevision) ||
        control.dataset.practiceChangeReadingRevision !== String(active.changeReadingRevision)
      )
        return null;
    if (
      active.changeReadingText.textContent !== scope.text ||
      active.changeReadingText.hidden ||
      active.changeReadingLabel.textContent !== scope.label
    )
      return null;
    return { active, root, scope };
  }
  function changeOwnChange(selected) {
    session.differenceChoice = selected?.choice ?? '';
    session.differenceSelection = selected;
    refreshOwnChangeSelection();
  }
  function ownChangeStepContext(node, direction) {
    const active = session;
    if (
      !['previous', 'next'].includes(direction) ||
      active?.differenceSteps.get(direction) !== node ||
      differenceActions.get(node) !== node.dataset.action ||
      node.dataset.action !== 'word-practice-own-change-' + direction ||
      node.dataset.practiceChangeStep !== direction ||
      node.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
      node.dataset.practiceDifferenceRevision !== String(active.differenceRevision) ||
      !validControl(node, node.dataset.action) ||
      node !== active.differenceRegion?.querySelector(`[data-practice-change-step="${direction}"]`) ||
      node.parentElement !== active.differenceRegion?.querySelector(':scope > .word-card-reading-actions')
    )
      return null;
    return ownChangeContext(active.differenceSelect);
  }
  function ownChangeContext(node, { choosing = false } = {}) {
    const active = session,
      details = active?.differenceOptions,
      controls = active?.differenceControls,
      select = active?.differenceSelect,
      button = active?.differenceButton,
      input = active?.ownInput,
      editor = active?.ownEditor;
    if (
      !active ||
      !details?.open ||
      !controls ||
      !select ||
      !button ||
      ![select, button].includes(node) ||
      !ownComparisonContext(active.comparisonControls.get('word-practice-own-compare-keep')) ||
      active.sentenceComposing ||
      input.value !== active.sentence ||
      active.differenceCurrent !== active.sentence ||
      active.differenceRetained !== active.retainedSentence ||
      input.parentElement !== active.differenceInputParent ||
      editor.parentElement !== active.differenceEditorParent ||
      active.differenceRoot.parentElement !== active.comparisonRoot ||
      details !== active.differenceRoot.querySelector('#word-practice-own-difference') ||
      details.parentElement !== active.differenceRoot ||
      active.differenceRoot.children.length !== 1 ||
      controls !== details.querySelector('[data-own-change-controls]') ||
      controls.parentElement !== details ||
      select !== controls.querySelector('#word-practice-own-change') ||
      select.parentElement !== controls ||
      button !== controls.querySelector('[data-action="word-practice-own-change-edit"]') ||
      button.parentElement !== controls ||
      active.differenceRegion !== controls.querySelector('[data-own-change-selection]') ||
      active.differenceRegion?.parentElement !== controls ||
      active.differenceRegion.innerHTML !== active.differenceRegionMarkup ||
      differenceActions.get(button) !== button.dataset.action ||
      select.innerHTML !== active.differenceOptionMarkup ||
      details.querySelector('[data-own-difference-current]')?.textContent !== active.sentence ||
      details.querySelector('[data-own-difference-retained]')?.textContent !== active.retainedSentence ||
      (!choosing && select.value !== active.differenceChoice)
    )
      return null;
    for (const control of [select, button])
      if (
        !validControl(control, control.id || control.dataset.action) ||
        control.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
        control.dataset.practiceDifferenceRevision !== String(active.differenceRevision)
      )
        return null;
    const selected = getWordPracticeOwnChangeSelection(
      active.sentence,
      active.retainedSentence,
      active.differenceChoice,
    );
    if (
      active.differenceChoice &&
      (!selected ||
        !active.differenceSelection ||
        ['choice', 'start', 'end', 'text'].some((key) => selected[key] !== active.differenceSelection[key]))
    )
      return null;
    return { active, input, editor, selected };
  }
  function returnToWriting(entry, button, getContext) {
    const { active, input, editor, word } = entry,
      value = input.value,
      view = active.view,
      revision = active.ownRevision,
      retainedRevision = active.retainedRevision,
      selection = [input.selectionStart, input.selectionEnd, input.selectionDirection];
    const isCurrent = () =>
      session === active &&
      current() === word &&
      active.view === view &&
      active.ownRevision === revision &&
      active.retainedRevision === retainedRevision &&
      input.value === value &&
      [input.selectionStart, input.selectionEnd, input.selectionDirection].every(
        (position, index) => position === selection[index],
      ) &&
      getContext(button) === entry;
    editor.open = true;
    if (!isCurrent() || !editor.open) return true;
    if (active.phase === 'card') active.sentenceEditExpanded = true;
    else active.sentenceExpanded = true;
    const focusBefore = input.ownerDocument.activeElement;
    input.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    if (isCurrent() && editor.open && input.ownerDocument.activeElement === focusBefore) focus(input);
  }
  function resetCardRetry() {
    session.spelling = '';
    session.sentence = '';
    session.retainedSentence = '';
    session.differenceExpanded = false;
    resetRetainedChoice();
    session.retainedExpanded = false;
    session.comparisonRevision++;
    resetOwnChoice();
    session.ownExpanded = false;
    session.sentenceComposing = false;
    session.sentenceEditExpanded = false;
    session.sentenceExpanded = session.listening && session.listeningPart === 'example';
    session.sentenceChoice = 'all';
    session.sentencePartsExpanded = false;
    session.sentenceCompareExpanded = false;
    session.retrying = true;
    renderQuestion(false);
  }
  function bindRetryModes() {
    session.retryModeEntries.clear();
    const root = dialog()?.querySelector('[data-word-practice-retry-modes]'),
      group = root?.querySelector('[data-retry-mode-actions]');
    if (!root || !group) return;
    for (const button of group.querySelectorAll('button')) {
      const entry = {
        active: session,
        word: current(),
        view: session.view,
        root,
        rootParent: root.parentElement,
        rootChildren: [...root.childNodes],
        group,
        groupChildren: [...group.childNodes],
        button,
        buttonChildren: [...button.childNodes],
        markup: button.innerHTML,
        part: button.dataset.retryPart,
      };
      session.retryModeEntries.set(entry.part, entry);
      retryModeActions.set(button, entry);
    }
  }
  function retryModeContext(button) {
    const active = session,
      entry = retryModeActions.get(button);
    if (
      !active ||
      !entry ||
      entry.active !== active ||
      active.retryModeEntries.get(entry.part) !== entry ||
      active.phase !== 'card' ||
      entry.word !== current() ||
      entry.view !== active.view ||
      active.sentenceComposing ||
      !recordFor().cardSeen ||
      recordFor().confirmed ||
      entry.root !== dialog()?.querySelector('[data-word-practice-retry-modes]') ||
      entry.root.parentElement !== entry.rootParent ||
      !entry.root.open ||
      !sameRetainedNodes(entry.root.childNodes, entry.rootChildren) ||
      entry.group !== entry.root.querySelector('[data-retry-mode-actions]') ||
      entry.group.parentElement !== entry.root ||
      !sameRetainedNodes(entry.group.childNodes, entry.groupChildren) ||
      entry.button !== button ||
      button.parentElement !== entry.group ||
      button.disabled ||
      button.hidden ||
      !button.getClientRects().length ||
      !sameRetainedNodes(button.childNodes, entry.buttonChildren) ||
      button.innerHTML !== entry.markup ||
      button.dataset.action !== 'word-practice-retry-listening' ||
      button.dataset.retryPart !== entry.part ||
      !['word', 'example'].includes(entry.part) ||
      !validControl(button, button.dataset.action) ||
      session !== active
    )
      return null;
    return entry;
  }
  function bindAuthorReturn() {
    session.authorReturnEntry = null;
    const card = dialog()?.querySelector('[data-word-practice-card]'),
      button = card?.querySelector('[data-action="word-practice-author-return-to-writing"]'),
      input = session.ownInput,
      editor = session.ownEditor;
    if (!button || !input || !editor) return;
    const texts = [...card.children].slice(0, 4);
    const entry = {
      active: session,
      word: current(),
      view: session.view,
      card,
      cardParent: card.parentElement,
      cardChildren: [...card.childNodes],
      texts,
      textMarkup: texts.map((node) => node.innerHTML),
      button,
      buttonChildren: [...button.childNodes],
      markup: button.innerHTML,
      input,
      inputParent: input.parentElement,
      editor,
      editorParent: editor.parentElement,
    };
    session.authorReturnEntry = entry;
    authorReturnActions.set(button, entry);
  }
  function authorReturnContext(button) {
    const active = session,
      entry = authorReturnActions.get(button);
    if (
      !active ||
      !entry ||
      active.authorReturnEntry !== entry ||
      entry.active !== active ||
      active.phase !== 'card' ||
      entry.view !== active.view ||
      entry.word !== current() ||
      active.sentenceComposing ||
      entry.input !== active.ownInput ||
      entry.editor !== active.ownEditor ||
      entry.input !== dialog()?.querySelector('#word-practice-sentence-edit') ||
      entry.editor !== dialog()?.querySelector('#word-practice-sentence-edit-options') ||
      entry.input.parentElement !== entry.inputParent ||
      entry.input.closest('details') !== entry.editor ||
      entry.editor.parentElement !== entry.editorParent ||
      getWordPracticeSentenceDraft(entry.input.value) !== active.sentence ||
      entry.card !== dialog()?.querySelector('[data-word-practice-card]') ||
      entry.card.parentElement !== entry.cardParent ||
      entry.card.dataset.wordPracticeCard !== entry.word.id ||
      !sameRetainedNodes(entry.card.childNodes, entry.cardChildren) ||
      !sameRetainedNodes([...entry.card.children].slice(0, 4), entry.texts) ||
      entry.texts.some((node, index) => node.innerHTML !== entry.textMarkup[index]) ||
      entry.button !== button ||
      button.parentElement !== entry.card ||
      button.hidden ||
      button.disabled ||
      !button.getClientRects().length ||
      !sameRetainedNodes(button.childNodes, entry.buttonChildren) ||
      button.innerHTML !== entry.markup ||
      button.dataset.action !== 'word-practice-author-return-to-writing' ||
      !validControl(button, button.dataset.action) ||
      session !== active
    )
      return null;
    return entry;
  }
  function comparisonReturnContext(button) {
    const active = session,
      entry = comparisonReturnActions.get(button),
      keep = active?.comparisonControls.get('word-practice-own-compare-keep');
    if (
      !active ||
      !entry ||
      active.comparisonReturnEntry !== entry ||
      entry.active !== active ||
      entry.word !== current() ||
      entry.revision !== active.comparisonRevision ||
      entry.input !== active.ownInput ||
      entry.editor !== active.ownEditor ||
      entry.input.parentElement !== entry.inputParent ||
      entry.input.closest('details') !== entry.editor ||
      entry.editor.parentElement !== entry.editorParent ||
      getWordPracticeSentenceDraft(entry.input.value) !== active.sentence ||
      active.sentenceComposing ||
      entry.root !== active.comparisonRoot ||
      entry.root.parentElement !== entry.rootParent ||
      !sameRetainedNodes(entry.root.childNodes, entry.rootChildren) ||
      entry.content !== active.comparisonContent ||
      entry.content.parentElement !== entry.root ||
      entry.content.hidden ||
      !sameRetainedNodes(entry.content.childNodes, entry.contentChildren) ||
      entry.group !== entry.root.querySelector('[data-own-compare-return]') ||
      entry.group.parentElement !== entry.content ||
      !sameRetainedNodes(entry.group.childNodes, entry.groupChildren) ||
      entry.button !== button ||
      button.parentElement !== entry.group ||
      button.hidden ||
      button.disabled ||
      !button.getClientRects().length ||
      !sameRetainedNodes(button.childNodes, entry.buttonChildren) ||
      button.innerHTML !== entry.markup ||
      button.dataset.action !== 'word-practice-comparison-return-to-writing' ||
      button.dataset.practiceCompareRevision !== String(active.comparisonRevision) ||
      !validControl(button, button.dataset.action) ||
      !ownComparisonContext(keep, { whole: true }) ||
      session !== active
    )
      return null;
    return entry;
  }
  function handleOwnComparison(action, button) {
    const name = action.slice('word-practice-own-compare-'.length);
    if (name !== 'keep' && !session.retainedSentence.trim()) return true;
    const context = ownComparisonContext(button, { live: ['keep', 'current-listen'].includes(name) });
    if (!context) return true;
    const { active, root } = context;
    if (name === 'keep' || name === 'clear') {
      if (name === 'keep' && !active.sentence.trim()) return true;
      retainedReading.stop({ onlyIfPlaying: true });
      currentComparisonReading.stop({ onlyIfPlaying: true });
      changeReading.stop({ onlyIfPlaying: true });
      if (!ownComparisonContext(button, { live: name === 'keep' })) return true;
      active.retainedSentence = name === 'keep' ? getWordPracticeSentenceDraft(active.ownInput.value) : '';
      active.differenceExpanded = false;
      resetRetainedChoice();
      active.retainedExpanded = false;
      active.comparisonRevision++;
      bindOwnComparison();
      focus(active.comparisonControls.get('word-practice-own-compare-keep'));
      return true;
    }
    const retained = name.startsWith('retained'),
      voice = retained ? retainedReading : currentComparisonReading;
    if (name.endsWith('-stop')) {
      voice.stop({ onlyIfPlaying: true });
      return true;
    }
    if (!name.endsWith('-listen')) return true;
    const selected = retained
      ? getWordPracticeRetainedSentenceSelection(active.retainedSentence, active.retainedChoice)
      : null;
    const text = retained ? selected?.text : active.sentence;
    const revision = active.comparisonRevision,
      retainedRevision = active.retainedRevision,
      ownRevision = active.ownRevision;
    voice.playText(
      text,
      retained ? 'retained' : 'current',
      retained ? selected.label : '现在的完整试写',
      () =>
        session === active &&
        active.comparisonRevision === revision &&
        ownComparisonContext(button, { live: !retained })?.root === root &&
        (retained
          ? active.retainedRevision === retainedRevision &&
            getWordPracticeRetainedSentenceSelection(active.retainedSentence, active.retainedChoice)?.text ===
              text
          : active.ownRevision === ownRevision && active.sentence === text),
    );
    return true;
  }
  function ownAttributes() {
    return `${attributes()} data-practice-own-revision="${session.ownRevision}"`;
  }
  function resetOwnChoice() {
    session.ownChoice = 'all';
    session.ownSelection = null;
    session.ownRevision++;
  }
  function setSentenceDraft(draft) {
    if (draft === session.sentence) return;
    sentenceReading.stop({ onlyIfPlaying: true });
    currentComparisonReading.stop({ onlyIfPlaying: true });
    session.sentence = draft;
    resetOwnChoice();
  }
  function bindOwnReading() {
    session.ownRoot = dialog()?.querySelector('[data-word-practice-sentence-reading]');
    session.ownHost = session.ownRoot?.querySelector('[data-word-practice-own-parts]');
    session.ownInput = dialog()?.querySelector(
      session.phase === 'card' ? '#word-practice-sentence-edit' : '#word-practice-sentence',
    );
    session.ownEditor = dialog()?.querySelector(
      session.phase === 'card' ? '#word-practice-sentence-edit-options' : '#word-practice-sentence-options',
    );
    session.ownPlay = session.ownRoot?.querySelector('[data-action="word-practice-sentence-listen"]');
    session.ownStop = session.ownRoot?.querySelector('[data-action="word-practice-sentence-listen-stop"]');
    if (session.ownPlay) ownActions.set(session.ownPlay, 'word-practice-sentence-listen');
    if (session.ownStop) ownActions.set(session.ownStop, 'word-practice-sentence-listen-stop');
    session.ownOptions = null;
    session.ownSelect = null;
    session.ownRegion = null;
    session.ownEdit = null;
    session.ownSteps.clear();
    session.ownWholeEntry = null;
    session.ownRendered = null;
    refreshOwnParts();
  }
  function refreshOwnParts() {
    if (!session.ownHost) return;
    const draft = session.sentenceComposing ? '' : session.sentence;
    const selected = getWordPracticeOwnSentenceSelection(draft, session.ownChoice);
    if (
      session.ownChoice !== 'all' &&
      (!selected ||
        !session.ownSelection ||
        ['choice', 'start', 'end', 'text'].some((key) => selected[key] !== session.ownSelection[key]))
    ) {
      sentenceReading.stop({ onlyIfPlaying: true });
      resetOwnChoice();
    }
    const rendered = JSON.stringify([draft, getWordPracticeSentenceParts(draft)]);
    if (rendered !== session.ownRendered) {
      session.ownExpanded = session.ownOptions?.open ?? session.ownExpanded;
      session.ownHost.innerHTML = renderWordPracticeOwnSentenceParts(draft, session.ownChoice, {
        attributes: ownAttributes(),
        icon: symbol('sound'),
        expanded: session.ownExpanded,
      });
      session.ownOptions = session.ownHost.querySelector('#word-practice-own-sentence-options');
      session.ownSelect = session.ownOptions?.querySelector('#word-practice-own-sentence-part');
      session.ownRegion = session.ownOptions?.querySelector('[data-word-practice-own-selection]');
      session.ownRendered = rendered;
      session.ownSelectionRendered = null;
    }
    const selectionRendered = JSON.stringify([session.ownChoice, session.ownRevision]);
    if (selectionRendered !== session.ownSelectionRendered) {
      if (session.ownSelect) session.ownSelect.value = session.ownChoice;
      if (session.ownRegion)
        session.ownRegion.innerHTML = renderWordPracticeOwnSentenceSelection(draft, session.ownChoice, {
          attributes: ownAttributes(),
          icon: symbol('sound'),
        });
      session.ownSteps.clear();
      session.ownWholeEntry = null;
      session.ownEdit = session.ownRegion?.querySelector('[data-action="word-practice-own-sentence-edit"]');
      if (session.ownEdit) ownActions.set(session.ownEdit, 'word-practice-own-sentence-edit');
      for (const direction of ['previous', 'next', 'all']) {
        const button = session.ownRegion?.querySelector(`[data-practice-own-step="${direction}"]`);
        if (button) {
          session.ownSteps.set(direction, button);
          ownActions.set(button, 'word-practice-own-sentence-' + direction);
        }
      }
      const button = session.ownSteps.get('all'),
        group = button?.parentElement;
      if (button && group)
        session.ownWholeEntry = {
          active: session,
          word: current(),
          input: session.ownInput,
          inputValue: session.ownInput.value,
          text: session.sentence,
          root: session.ownRoot,
          rootParent: session.ownRoot.parentElement,
          rootChildren: [...session.ownRoot.childNodes],
          host: session.ownHost,
          options: session.ownOptions,
          region: session.ownRegion,
          button,
          group,
          optionsChildren: [...session.ownOptions.children],
          regionChildren: [...session.ownRegion.childNodes],
          groupChildren: [...group.childNodes],
          buttonChildren: [...button.childNodes],
          markup: button.outerHTML,
        };
      session.ownSelectionRendered = selectionRendered;
    }
    for (const node of [session.ownPlay, session.ownStop, session.ownSelect])
      if (node) node.dataset.practiceOwnRevision = String(session.ownRevision);
    const label = session.ownPlay?.querySelector('[data-own-reading-label]');
    if (label)
      label.textContent =
        session.ownChoice === 'all' ? '听我的试写' : `听我的试写第 ${Number(session.ownChoice) + 1} 句`;
  }
  function ownReadingContext(node, { selection = false, choosing = false } = {}) {
    const active = session,
      root = active?.ownRoot,
      host = active?.ownHost,
      input = active?.ownInput,
      editor = active?.ownEditor,
      options = active?.ownOptions,
      select = active?.ownSelect,
      region = active?.ownRegion,
      word = current();
    if (
      !['try', 'card'].includes(active?.phase) ||
      active.owner !== owner() ||
      !word ||
      !dialog()?.open ||
      dialog().dataset.unitId !== active.unitId ||
      dialog().dataset.wordId !== word.id ||
      !root ||
      !host ||
      !input ||
      !editor ||
      root.isConnected === false ||
      root !== dialog().querySelector('[data-word-practice-sentence-reading]') ||
      host !== root.querySelector('[data-word-practice-own-parts]') ||
      !dialog().contains(root) ||
      input !==
        dialog().querySelector(
          active.phase === 'card' ? '#word-practice-sentence-edit' : '#word-practice-sentence',
        ) ||
      !validControl(input, input.id) ||
      editor !==
        dialog().querySelector(
          active.phase === 'card'
            ? '#word-practice-sentence-edit-options'
            : '#word-practice-sentence-options',
        ) ||
      input.closest('details') !== editor ||
      ![active.ownPlay, active.ownStop, active.ownEdit, select, ...active.ownSteps.values()].includes(node) ||
      !node ||
      !root.contains(node) ||
      node.dataset.practiceProfile !== active.owner ||
      node.dataset.practiceToken !== String(active.token) ||
      node.dataset.practiceView !== String(active.view) ||
      node.dataset.practiceWord !== word.id ||
      node.dataset.practiceOwnRevision !== String(active.ownRevision) ||
      (node === active.ownPlay &&
        (node !== root.querySelector('[data-action="word-practice-sentence-listen"]') ||
          node.dataset.readingPart !== 'draft')) ||
      (node === active.ownStop &&
        node !== root.querySelector('[data-action="word-practice-sentence-listen-stop"]')) ||
      (options &&
        (options !== host.querySelector('#word-practice-own-sentence-options') ||
          select !== options.querySelector('#word-practice-own-sentence-part') ||
          region !== options.querySelector('[data-word-practice-own-selection]') ||
          !options.contains(select))) ||
      (node === select && !options?.open) ||
      (node === active.ownEdit &&
        (!options?.open ||
          node !== region?.querySelector('[data-action="word-practice-own-sentence-edit"]'))) ||
      ([...active.ownSteps.values()].includes(node) && (!options?.open || !region?.contains(node)))
    )
      return null;
    const selected = getWordPracticeOwnSentenceSelection(active.sentence, active.ownChoice);
    if (
      selection &&
      (active.sentenceComposing ||
        getWordPracticeSentenceDraft(input.value) !== active.sentence ||
        (active.phase === 'try' && !$('word-practice-sentence-options')?.open) ||
        !selected ||
        (!choosing && select && select.value !== active.ownChoice) ||
        (selected.choice !== 'all' &&
          (!options?.open ||
            !active.ownSelection ||
            ['choice', 'start', 'end', 'text'].some((key) => selected[key] !== active.ownSelection[key]))))
    )
      return null;
    return { active, root, input, editor, options, select, selected };
  }
  function ownWholeContext(button) {
    const context = ownReadingContext(button),
      entry = session?.ownWholeEntry;
    const sameNodes = (nodes, expected) =>
      nodes.length === expected.length && [...nodes].every((node, index) => node === expected[index]);
    if (
      !context ||
      !entry ||
      entry.active !== session ||
      entry.word !== current() ||
      entry.input !== context.input ||
      entry.inputValue !== context.input.value ||
      entry.text !== session.sentence ||
      getWordPracticeSentenceDraft(context.input.value) !== entry.text ||
      session.sentenceComposing ||
      (session.phase === 'try' && !context.editor.open) ||
      session.ownChoice === 'all' ||
      context.select?.value !== session.ownChoice ||
      !context.options?.open ||
      entry.button !== button ||
      button.disabled ||
      session.ownSteps.get('all') !== button ||
      button.dataset.action !== 'word-practice-own-sentence-all' ||
      button.dataset.practiceOwnStep !== 'all' ||
      entry.root !== context.root ||
      entry.root.parentElement !== entry.rootParent ||
      !sameNodes(entry.root.childNodes, entry.rootChildren) ||
      entry.host !== session.ownHost ||
      entry.options !== context.options ||
      entry.region !== session.ownRegion ||
      entry.host.parentElement !== entry.root ||
      entry.options.parentElement !== entry.host ||
      entry.region.parentElement !== entry.options ||
      entry.group.parentElement !== entry.region ||
      button.parentElement !== entry.group ||
      !sameNodes(entry.options.children, entry.optionsChildren) ||
      !sameNodes(entry.region.childNodes, entry.regionChildren) ||
      !sameNodes(entry.group.childNodes, entry.groupChildren) ||
      !sameNodes(button.childNodes, entry.buttonChildren) ||
      button.outerHTML !== entry.markup
    )
      return null;
    return entry;
  }
  function changeOwnChoice(selected, isCurrent) {
    const active = session,
      word = current(),
      view = active.view,
      revision = active.ownRevision,
      phase = active.phase,
      text = active.sentence,
      input = active.ownInput,
      inputValue = input?.value;
    const stillCurrent = () =>
      session === active &&
      active.owner === owner() &&
      current() === word &&
      active.view === view &&
      active.ownRevision === revision &&
      active.phase === phase &&
      active.sentence === text &&
      active.ownInput === input &&
      input?.value === inputValue &&
      getWordPracticeSentenceDraft(inputValue) === text &&
      !active.sentenceComposing &&
      (!isCurrent || isCurrent());
    captureDrafts({ preserveComposition: true });
    if (!stillCurrent()) return false;
    const currentSelection = getWordPracticeOwnSentenceSelection(active.sentence, selected.choice);
    if (
      active.sentenceComposing ||
      !currentSelection ||
      ['choice', 'start', 'end', 'text'].some((key) => currentSelection[key] !== selected[key])
    )
      return false;
    sentenceReading.stop({ onlyIfPlaying: true });
    if (!stillCurrent()) return false;
    active.ownChoice = currentSelection.choice;
    active.ownSelection = currentSelection;
    active.ownRevision++;
    updateSentenceReading();
    return true;
  }
  function updateSentenceReading() {
    if (!['try', 'card'].includes(session?.phase)) return;
    refreshOwnParts();
    const button = session.ownPlay;
    if (button && ['try', 'card'].includes(session?.phase))
      button.disabled =
        (session.phase === 'try' && !session.sentenceExpanded) ||
        session.sentenceComposing ||
        !getWordPracticeSentenceDraft(session.sentence).trim();
    for (const [direction, node] of session.ownSteps)
      node.disabled =
        session.sentenceComposing ||
        (direction === 'all'
          ? session.ownChoice === 'all' || !getWordPracticeOwnSentenceSelection(session.sentence, 'all')
          : !getWordPracticeOwnSentenceStep(session.sentence, session.ownChoice, direction));
    if (session.ownEdit) session.ownEdit.disabled = session.sentenceComposing;
    if (session.authorReturnEntry) session.authorReturnEntry.button.disabled = session.sentenceComposing;
    for (const entry of session.retryModeEntries.values()) entry.button.disabled = session.sentenceComposing;
    updateOwnComparison();
    refreshCourseReference();
  }
  function updateSentenceFeedback() {
    if (session?.phase !== 'card') return;
    const node = dialog()?.querySelector('[data-word-practice-sentence-draft]');
    if (node) {
      node.textContent = getWordPracticeSentenceDraft(session.sentence).trim();
      node.hidden = !node.textContent;
    }
  }
  function handleToggle(event) {
    const node = event?.target;
    if (node?.id === 'word-practice-reference-sentence-options') {
      const context = referenceSentenceContext(node, { toggling: true });
      if (!context) return true;
      const { active, word } = context;
      active.referenceSentenceExpanded = node.open;
      if (!node.open) {
        const selected = getWordPracticeCourseReferenceSentenceSelection(active.unitId, word);
        if (selected) changeReferenceSentence(selected, node, { toggling: true });
      }
      return true;
    }
    if (node?.id === 'word-practice-course-reference-options') {
      const active = courseReferenceContext(node);
      if (!active) return true;
      active.referenceExpanded = node.open;
      if (!node.open) {
        referenceReading.stop({ onlyIfPlaying: true });
        if (session !== active || !courseReferenceContext(node)) return true;
        referenceContextReading.stop({ onlyIfPlaying: true });
        if (session !== active || !courseReferenceContext(node)) return true;
        const stopped = active.referenceReadingRoot?.dataset.readingState === 'stopped';
        bindCourseReferenceReading();
        if (stopped && active.referenceReadingRoot) {
          active.referenceReadingRoot.dataset.readingState = 'stopped';
          active.referenceReadingStatus.textContent = '朗读已停止，可以再听或继续练习。';
          active.referenceReadingStatus.hidden = false;
        }
      }
      if (session !== active || active.owner !== owner()) return true;
      exposeCourseReference();
      return true;
    }
    if (node?.id === 'word-practice-own-difference') {
      if (
        node !== session?.differenceOptions ||
        node.parentElement !== session.differenceRoot ||
        !ownComparisonContext(session.comparisonControls.get('word-practice-own-compare-keep'))
      )
        return true;
      session.differenceExpanded = node.open;
      if (!node.open) changeReading.stop({ onlyIfPlaying: true });
      return true;
    }
    if (node?.id === 'word-practice-retained-sentence-options') {
      const context = retainedChoiceContext(node, { closing: true });
      if (!context) return true;
      session.retainedExpanded = node.open;
      if (!node.open) {
        const selected = getWordPracticeRetainedSentenceSelection(session.retainedSentence);
        if (selected) changeRetainedChoice(selected, node, { closing: true });
      }
      return true;
    }
    if (node?.id === 'word-practice-own-sentence-options') {
      if (node !== session?.ownOptions || !ownReadingContext(session.ownPlay)) return true;
      session.ownExpanded = node.open;
      session.ownSelect.value = session.ownChoice;
      if (!node.open && session.ownChoice !== 'all') {
        sentenceReading.stop({ onlyIfPlaying: true });
        resetOwnChoice();
        updateSentenceReading();
      }
      return true;
    }
    if (node?.id === 'word-practice-compare-sentence-options') {
      if (
        session?.phase !== 'card' ||
        node !== session.compareOptions ||
        session.compareSelect !== node.querySelector('#word-practice-compare-sentence-part') ||
        !validControl(session.compareSelect, 'word-practice-compare-sentence-part') ||
        !session.compareControls.has(session.compareSelect)
      )
        return true;
      session.sentenceCompareExpanded = node.open;
      session.compareSelect.value = session.sentenceChoice;
      if (!node.open) selectedSentenceReading.stop({ onlyIfPlaying: true });
      return true;
    }
    const editing = node?.id === 'word-practice-sentence-edit-options';
    if (!editing && node?.id !== 'word-practice-sentence-options') return false;
    const inputId = editing ? 'word-practice-sentence-edit' : 'word-practice-sentence';
    if (
      session?.phase !== (editing ? 'card' : 'try') ||
      node !== $(node.id) ||
      !validControl($(inputId), inputId)
    )
      return true;
    const active = session;
    if (editing) session.sentenceEditExpanded = node.open;
    else session.sentenceExpanded = node.open;
    if (!node.open) sentenceReading.stop({ onlyIfPlaying: true });
    if (!editing && !node.open) {
      retainedReading.stop({ onlyIfPlaying: true });
      currentComparisonReading.stop({ onlyIfPlaying: true });
      changeReading.stop({ onlyIfPlaying: true });
      if (session !== active) return true;
      resetRetainedChoice();
      if (session.retainedRoot) refreshRetainedSelection();
    }
    if (session !== active) return true;
    updateSentenceReading();
    return true;
  }
  function handleInput(event) {
    const node = event?.target;
    if (node?.id === 'word-practice-repeat-mode') {
      const active = repeatModeContext(true);
      if (
        !active ||
        node !== active.repeatModeSelect ||
        !validControl(node, node.id) ||
        session !== active ||
        event.isComposing
      ) {
        if (session?.repeatModeSelect === node) node.value = session.repeatMode;
        return true;
      }
      if (!WORD_PRACTICE_GROUP_MODES.some((mode) => mode.id === node.value)) {
        node.value = active.repeatMode;
        return true;
      }
      if (node.value === active.repeatMode) return true;
      active.repeatMode = node.value;
      active.repeatModeNote.textContent = repeatModeNote(active.repeatMode);
      active.repeatModeMarkup = active.repeatModeRoot.outerHTML;
      if (globalThis.document?.activeElement === node)
        node.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      return true;
    }
    if (node?.id === 'word-practice-reference-sentence-part') {
      const context = referenceSentenceContext(node, { choosing: true });
      if (!context || !context.active.referenceSentenceOptions.open || event.isComposing) return true;
      const { active, word } = context;
      const selected = getWordPracticeCourseReferenceSentenceSelection(active.unitId, word, node.value);
      if (!selected) node.value = active.referenceSentenceChoice;
      else if (selected.choice !== active.referenceSentenceChoice) {
        if (changeReferenceSentence(selected, node, { choosing: true }))
          focus(active.referenceSentenceSelect);
      }
      return true;
    }
    if (node?.id === 'word-practice-course-reference-word') {
      const active = courseReferenceContext(node, { choosing: true });
      if (!active || !active.referenceDetails.open || event.isComposing) return true;
      if (node.value && !active.referenceWords.some((word) => word.id === node.value)) {
        node.value = active.referenceChoice;
        return true;
      }
      if (active.referenceChoice !== node.value) {
        referenceReading.stop({ onlyIfPlaying: true });
        if (session !== active || !courseReferenceContext(node, { choosing: true })) return true;
        referenceContextReading.stop({ onlyIfPlaying: true });
        if (session !== active || !courseReferenceContext(node, { choosing: true })) return true;
        active.referenceChoice = node.value;
        active.referenceRevision++;
        refreshCourseReferenceCard();
        exposeCourseReference();
      }
      return true;
    }
    if (node?.id === 'word-practice-own-change') {
      const context = ownChangeContext(node, { choosing: true });
      if (!context || event.isComposing) return true;
      const selected = getWordPracticeOwnChangeSelection(
        session.sentence,
        session.retainedSentence,
        node.value,
      );
      if (node.value && !selected) node.value = session.differenceChoice;
      else changeOwnChange(selected);
      return true;
    }
    if (node?.id === 'word-practice-retained-sentence-part') {
      const context = retainedChoiceContext(node, { choosing: true });
      if (!context || !session.retainedOptions.open || event.isComposing) return true;
      const selected = getWordPracticeRetainedSentenceSelection(session.retainedSentence, node.value);
      if (!selected) node.value = session.retainedChoice;
      else if (selected.choice !== session.retainedChoice) {
        if (changeRetainedChoice(selected, node, { choosing: true })) focus(session.retainedSelect);
      }
      return true;
    }
    if (node?.id === 'word-practice-own-sentence-part') {
      const context = ownReadingContext(node, { selection: true, choosing: true });
      if (!context || event.isComposing) return true;
      const selected = getWordPracticeOwnSentenceSelection(session.sentence, node.value);
      if (!selected) {
        node.value = session.ownChoice;
        return true;
      }
      if (selected.choice !== session.ownChoice) {
        if (changeOwnChoice(selected)) focus(session.ownSelect);
      }
      return true;
    }
    if (node?.id === 'word-practice-compare-sentence-part') {
      if (node !== session?.compareSelect || !validControl(node, node.id) || event.isComposing) return true;
      const context = comparisonContext(node);
      if (!context) {
        if (session) node.value = session.sentenceChoice;
        return true;
      }
      const selected = getWordPracticeSentenceSelection(context.word.example, node.value);
      if (!selected) {
        if (!getWordPracticeSentenceSelection(context.word.example, session.sentenceChoice))
          changeSentenceChoice('all');
        else node.value = session.sentenceChoice;
        return true;
      }
      if (selected.choice !== session.sentenceChoice) changeSentenceChoice(selected.choice);
      return true;
    }
    if (node?.id === 'word-practice-sentence-part') {
      if (
        session?.phase !== 'try' ||
        !session.listening ||
        session.listeningPart !== 'example' ||
        node !== session.sentenceSelect ||
        node !== session.listeningPanel?.querySelector('#word-practice-sentence-part') ||
        !validControl(node, 'word-practice-sentence-part') ||
        node.dataset.practiceSentenceView !== String(session.sentenceView) ||
        event.isComposing
      )
        return true;
      const selection = getWordPracticeSentenceSelection(current().example, node.value);
      if (!selection) {
        if (!getWordPracticeSentenceSelection(current().example, session.sentenceChoice))
          changeSentenceChoice('all');
        else node.value = session.sentenceChoice;
        return true;
      }
      const active = session;
      if (selection.choice !== active.sentenceChoice && !changeSentenceChoice(selection.choice)) return true;
      if (session === active)
        active.sentencePartsExpanded = $('word-practice-sentence-parts-options')?.open ?? false;
      return true;
    }
    const field =
      node?.id === 'word-practice-spelling'
        ? 'spelling'
        : ['word-practice-sentence', 'word-practice-sentence-edit'].includes(node?.id)
          ? 'sentence'
          : null;
    if (!field) return false;
    const editing = node.id === 'word-practice-sentence-edit';
    if (
      session?.phase !== (editing ? 'card' : 'try') ||
      node !== dialog()?.querySelector('#' + node.id) ||
      !validControl(node, node.id)
    )
      return true;
    if (field === 'sentence') {
      session.differenceRendered = null;
      const draft = getWordPracticeSentenceDraft(node.value),
        composing = Boolean(event.isComposing || event.type === 'compositionstart');
      if (composing) {
        sentenceReading.stop({ onlyIfPlaying: true });
        currentComparisonReading.stop({ onlyIfPlaying: true });
        if (!session.sentenceComposing) resetOwnChoice();
      }
      session.sentenceComposing = composing;
      if (editing) session.sentenceEditExpanded = $('word-practice-sentence-edit-options')?.open ?? false;
      else session.sentenceExpanded = $('word-practice-sentence-options')?.open ?? false;
      if (!composing) setSentenceDraft(draft);
      updateSentenceFeedback();
      updateSentenceReading();
    } else if (!event.isComposing) session.spelling = node.value.slice(0, MAX_WORD_PRACTICE_SPELLING_LENGTH);
    return true;
  }
  function isActive() {
    return Boolean(session || dialog()?.open);
  }
  function onClosed() {
    return dialog()?.open ? false : cancel({ restore: false });
  }
  return {
    begin,
    beginRecord,
    beginMarked,
    cancel,
    handleAction,
    handleInput,
    handleToggle,
    isActive,
    onClosed,
  };
}
