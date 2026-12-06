import { COMMUNICATION_TRACKS, COMMUNICATION_STAGE_URLS } from './communication-catalogue.js';

const cache = new Map();
const text = (value) => typeof value === 'string' && value.trim().length > 0 && value.length < 1000;
export function validateCommunicationContent(value, stageNumber) {
  const expected = COMMUNICATION_TRACKS.filter((track) => track.stageNumber === stageNumber);
  if (
    value?.schemaVersion !== 1 ||
    value.stageNumber !== stageNumber ||
    !expected.length ||
    !Array.isArray(value.tracks) ||
    value.tracks.length !== expected.length
  )
    return false;
  return value.tracks.every((track, index) => {
    const meta = expected[index];
    return (
      ['id', 'title', 'context', 'groupTitle', 'stageNumber', 'sourceUnitId'].every(
        (key) => track?.[key] === meta[key],
      ) &&
      Array.isArray(track.turns) &&
      track.turns.length === meta.turns.length &&
      track.turns.every((turn, number) => {
        const key = meta.turns[number];
        return (
          turn?.id === key.id &&
          text(turn.goal) &&
          ['speaker', 'english', 'translation'].every((field) => text(turn.prompt?.[field])) &&
          turn.correctOptionId === key.correctOptionId &&
          Array.isArray(turn.options) &&
          turn.options.length === 3 &&
          new Set(turn.options.map((option) => option?.english)).size === 3 &&
          new Set(turn.options.map((option) => option?.response?.english)).size === 3 &&
          turn.options.every(
            (option, n) =>
              option?.id === key.optionIds[n] &&
              ['english', 'translation', 'feedback'].every((field) => text(option[field])) &&
              ['english', 'translation'].every((field) => text(option.response?.[field])),
          )
        );
      })
    );
  });
}
export async function loadCommunicationTrack(id) {
  const meta = COMMUNICATION_TRACKS.find((track) => track.id === id);
  if (!meta) throw new Error('这个沟通场景已经不在目录中。');
  if (!cache.has(meta.stageNumber))
    cache.set(
      meta.stageNumber,
      (async () => {
        const response = await fetch(new URL(COMMUNICATION_STAGE_URLS[meta.stageNumber], import.meta.url));
        if (!response.ok) throw new Error('沟通内容暂未加载，请重试。');
        const content = await response.json();
        if (!validateCommunicationContent(content, meta.stageNumber))
          throw new Error('沟通内容不完整，请重新加载。');
        return content;
      })(),
    );
  try {
    return (await cache.get(meta.stageNumber)).tracks.find((track) => track.id === id);
  } catch (error) {
    cache.delete(meta.stageNumber);
    throw error;
  }
}
