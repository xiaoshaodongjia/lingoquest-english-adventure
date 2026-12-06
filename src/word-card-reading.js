import { escapeHtml as h } from './html.js';

const labels = { combined: '词与原例句', word: '单词', example: '原例句' };

/** Always use the selected author's card, including that card's own example. */
export function getWordCardReadingText(word, part = 'combined') {
  if (!word || !Object.hasOwn(labels, part)) return null;
  const english = typeof word.english === 'string' && word.english.trim() ? word.english : null;
  const example = typeof word.example === 'string' && word.example.trim() ? word.example : null;
  if (part === 'word') return english;
  if (part === 'example') return example;
  return english && example ? english + '. ' + example : null;
}

export function renderWordCardReading({
  action,
  attributes = '',
  icon = '',
  combinedLabel,
  expanded = false,
  optionsContent = '',
}) {
  const button = (part, label) =>
    `<button type="button" class="ghost-button" data-action="${h(action + (part === 'combined' ? '' : '-' + part))}" data-reading-part="${part}" aria-pressed="false" ${attributes}>${icon} ${h(label)}</button>`;
  return `<div class="word-card-reading" data-word-card-reading data-reading-state="idle"><div class="word-card-reading-actions">${button('combined', combinedLabel)}<button type="button" class="ghost-button" data-action="${h(action)}-stop" data-reading-stop ${attributes} disabled>停止朗读</button></div><details class="word-card-reading-options" data-reading-options${expanded ? ' open' : ''}><summary>分开听词或原例句</summary><div class="word-card-reading-actions">${button('word', '只听单词')}${button('example', '只听原例句')}</div>${optionsContent}<div class="word-card-reading-note">按当前档案的朗读速度播放，可以跟着读。</div></details><div class="word-card-reading-status" data-reading-status role="status" aria-live="polite" hidden></div></div>`;
}

/** Reading state belongs to one visible card and never enters learning progress. */
export function createWordCardReading({ speak, stopSpeaking, getRoot } = {}) {
  let request = null;
  function update(phase = 'idle', part = null, label = labels[part]) {
    const root = getRoot?.();
    if (!root) return;
    root.dataset.readingState = phase;
    const status = root.querySelector('[data-reading-status]');
    if (status) {
      status.textContent =
        phase === 'playing'
          ? `正在朗读${label}。可以跟着读，或停止后再听。`
          : phase === 'ended'
            ? `${label}已播放完，可以再听一次。`
            : phase === 'failed'
              ? '朗读暂时不可用，可以继续对照文字练习。'
              : phase === 'stopped'
                ? '朗读已停止，可以再听或继续练习。'
                : '';
      status.hidden = !status.textContent;
    }
    for (const button of root.querySelectorAll('[data-reading-part]'))
      button.setAttribute('aria-pressed', String(phase === 'playing' && button.dataset.readingPart === part));
    const stop = root.querySelector('[data-reading-stop]');
    if (stop) stop.disabled = phase !== 'playing';
  }
  function stop({ cancelVoice = true, onlyIfPlaying = false } = {}) {
    const root = getRoot?.();
    const wasReading = Boolean(request);
    request = null;
    // Invalidate first: cancel() may synchronously deliver an old voice callback.
    try {
      // A draft edit only owns the shared voice while its own request is active.
      if (cancelVoice && (!onlyIfPlaying || wasReading)) stopSpeaking?.();
    } catch {
      /* Text, another reading choice, and exit remain available. */
    }
    if (!request && getRoot?.() === root) update(wasReading ? 'stopped' : 'idle');
  }
  function playText(text, part, label, isCurrent = () => true) {
    if (
      typeof text !== 'string' ||
      !text.trim() ||
      typeof label !== 'string' ||
      !label.trim() ||
      !isCurrent()
    )
      return false;
    stop();
    if (request || !isCurrent()) return false;
    const active = { part, label, isCurrent };
    request = active;
    const finish = (phase) => {
      if (request !== active) return;
      request = null;
      if (!active.isCurrent()) return;
      update(phase, part, label);
    };
    update('playing', part, label);
    try {
      Promise.resolve(
        speak?.(text, 'en-US', {
          onError: () => finish('failed'),
          onEnd: () => finish('ended'),
          onStop: () => finish('stopped'),
        }),
      ).then(
        (ok) => {
          if (!ok) finish('failed');
        },
        () => finish('failed'),
      );
    } catch {
      finish('failed');
    }
    return true;
  }
  function play(word, part = 'combined', isCurrent = () => true) {
    return playText(getWordCardReadingText(word, part), part, labels[part], isCurrent);
  }
  return { play, playText, stop };
}
