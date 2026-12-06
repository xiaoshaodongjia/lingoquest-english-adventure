import { LISTENING_TRACKS, LISTENING_STAGE_URLS } from './listening-catalogue.js';

const cache = new Map();
const text = (value) => typeof value === 'string' && value.trim().length > 0 && value.length < 1000;
export function validateListeningContent(value, stageNumber) {
  const expected = LISTENING_TRACKS.filter((track) => track.stageNumber === stageNumber);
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
      ['id', 'title', 'groupTitle', 'stageNumber', 'sourceUnitId'].every(
        (key) => track?.[key] === meta[key],
      ) &&
      Array.isArray(track.lines) &&
      track.lines.length === meta.lineCount &&
      track.lines.every((line) => ['speaker', 'english', 'translation'].every((key) => text(line?.[key]))) &&
      Array.isArray(track.questions) &&
      track.questions.length === 3 &&
      track.questions.every((question, i) => {
        const key = meta.questions[i];
        return (
          question?.id === key.id &&
          text(question.question) &&
          text(question.explanation) &&
          question.correctOptionId === key.correctOptionId &&
          question.evidenceLine === key.evidenceLine &&
          Array.isArray(question.options) &&
          question.options.length === 3 &&
          question.options.every((option, n) => option?.id === key.optionIds[n] && text(option.label))
        );
      })
    );
  });
}
export async function loadListeningTrack(id) {
  const meta = LISTENING_TRACKS.find((track) => track.id === id);
  if (!meta) throw new Error('这个听力场景已经不在目录中。');
  if (!cache.has(meta.stageNumber))
    cache.set(
      meta.stageNumber,
      (async () => {
        const response = await fetch(new URL(LISTENING_STAGE_URLS[meta.stageNumber], import.meta.url));
        if (!response.ok) throw new Error('听力内容暂未加载，请重试。');
        const content = await response.json();
        if (!validateListeningContent(content, meta.stageNumber))
          throw new Error('听力内容不完整，请重新加载。');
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
