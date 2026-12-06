import { WRITING_TASKS, WRITING_STAGE_URLS } from './writing-catalogue.js';

const cache = new Map();
export function validateWritingContent(value, stageNumber) {
  const expected = WRITING_TASKS.filter((task) => task.stageNumber === stageNumber);
  if (
    value?.schemaVersion !== 1 ||
    value.stageNumber !== stageNumber ||
    !expected.length ||
    !Array.isArray(value.tasks) ||
    value.tasks.length !== expected.length
  )
    return false;
  return value.tasks.every((task, index) => {
    const meta = expected[index];
    return (
      ['id', 'title', 'sourceUnitId', 'groupId', 'groupTitle', 'stageNumber'].every(
        (key) => task?.[key] === meta[key],
      ) &&
      JSON.stringify(task.wordIds) === JSON.stringify(meta.wordIds) &&
      JSON.stringify(task.words) === JSON.stringify(meta.words) &&
      JSON.stringify(task.checks) === JSON.stringify(meta.checks) &&
      typeof task.situation === 'string' &&
      task.situation.trim() &&
      task.situation.length <= 1000 &&
      Array.isArray(task.examples) &&
      task.examples.length === 2 &&
      task.examples.every((example) =>
        ['english', 'translation'].every(
          (key) => typeof example?.[key] === 'string' && example[key].trim() && example[key].length <= 1000,
        ),
      )
    );
  });
}
export async function loadWritingTask(id) {
  const task = WRITING_TASKS.find((task) => task.id === id);
  if (!task) throw new Error('这个表达任务已经不在目录里。');
  if (!cache.has(task.stageNumber))
    cache.set(
      task.stageNumber,
      (async () => {
        const response = await fetch(new URL(WRITING_STAGE_URLS[task.stageNumber], import.meta.url));
        if (!response.ok) throw new Error('表达任务暂时没有加载，请重试。');
        const content = await response.json();
        if (!validateWritingContent(content, task.stageNumber))
          throw new Error('表达任务不完整，请重新加载。');
        return content;
      })(),
    );
  try {
    return (await cache.get(task.stageNumber)).tasks.find((task) => task.id === id);
  } catch (error) {
    cache.delete(task.stageNumber);
    throw error;
  }
}
