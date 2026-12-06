import { SPEECH_SPEEDS, normalizeSpeechSpeed } from './speech-preference-state.js';
import { escapeHtml } from './html.js';

export function renderSpeechSpeedSettings(
  profile,
  { profileId = '', status = 'idle', icon = () => '' } = {},
) {
  const selected = normalizeSpeechSpeed(profile?.speechSpeed);
  const label = SPEECH_SPEEDS.find((item) => item.id === selected).title;
  const message =
    status === 'saving'
      ? '正在保存朗读速度…'
      : status === 'saved'
        ? '朗读速度已保存在当前档案。'
        : status === 'failed'
          ? '暂时没能保存，保持页面打开可以重试。'
          : '选择会随这份档案保存，也会带进学习备份。';
  const owner = escapeHtml(profileId);
  return `<section id="speech-speed-settings" class="settings-section" aria-labelledby="speech-speed-title"><h3 id="speech-speed-title">选择朗读节奏</h3><p>按自己舒服的节奏听词句，随时可以调整。</p><div class="level-choices" role="group" aria-label="朗读速度">${SPEECH_SPEEDS.map((item) => `<button type="button" class="setting-choice" data-action="set-speech-speed" data-speech-speed="${item.id}" data-speech-profile="${owner}" aria-pressed="${selected === item.id}"><span class="setting-choice-title">${escapeHtml(item.title)} ${selected === item.id ? icon('check') : ''}</span><span class="setting-description">${escapeHtml(item.description)}</span></button>`).join('')}</div><div class="mode-preview">${icon('sound')}<span>${escapeHtml(label)} · 听听这句英文</span><button type="button" class="ghost-button" data-action="test-voice" data-speech-profile="${owner}">听听语速</button></div><div id="speech-speed-status" class="speech-speed-status" data-state="${escapeHtml(status)}" role="status" aria-live="polite"><span>${message}</span>${status === 'failed' ? `<button type="button" class="ghost-button" data-action="retry-speech-speed" data-speech-profile="${owner}">再试保存</button>` : ''}</div></section>`;
}
