const safeId = (value) =>
  typeof value === 'string' &&
  /^[a-z][a-z0-9-]{0,79}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const isRecord = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const text = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 4000;
const sameIds = (left, right) =>
  Array.isArray(left) &&
  Array.isArray(right) &&
  left.length === right.length &&
  left.every((id, index) => id === right[index]);

/** Validate the declared format and its semantic references before rendering it. */
export function validateUnitFormat(value, expectedId, catalogue, recordInfo) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const metadata = catalogue.find((unit) => unit.id === expectedId);
  if (!isRecord(value) || value.schemaVersion !== 1 || !metadata || value.id !== expectedId) {
    return { ok: false, errors: ['未知单元或内容格式版本不正确。'] };
  }
  if (
    value.type !== metadata.type ||
    !text(value.title) ||
    !text(value.description) ||
    !Array.isArray(value.words) ||
    !Array.isArray(value.groups) ||
    !Array.isArray(value.steps) ||
    !Array.isArray(value.resultFields) ||
    value.resultFields.length > 10
  ) {
    return { ok: false, errors: ['单元标题、类型、词表、分组或步骤缺失。'] };
  }
  if (value.words.length > 36 || value.groups.length > 10 || value.steps.length > 30)
    fail('单元规模超出格式边界。');
  const words = new Map();
  for (const word of value.words) {
    if (
      !isRecord(word) ||
      !safeId(word.id) ||
      words.has(word.id) ||
      !text(word.english) ||
      !text(word.translation) ||
      !text(word.example) ||
      !text(word.exampleTranslation)
    ) {
      fail('词卡需要唯一稳定 ID、英文、中文和双语例句。');
      continue;
    }
    words.set(word.id, word);
  }
  if (!sameIds([...words.keys()], metadata.wordIds)) fail('词卡登记与轻量目录不一致。');
  const validWords = (ids) =>
    Array.isArray(ids) &&
    ids.length <= 30 &&
    new Set(ids).size === ids.length &&
    ids.every((id) => words.has(id));
  const groups = new Map();
  for (const group of value.groups) {
    if (
      !isRecord(group) ||
      !safeId(group.id) ||
      groups.has(group.id) ||
      !text(group.title) ||
      !validWords(group.wordIds) ||
      !group.wordIds.length
    ) {
      fail('词卡分组登记无效。');
      continue;
    }
    groups.set(group.id, group);
  }
  const contextKeys = new Set(Object.keys(metadata.contextDefaults));
  const validContext = (map) =>
    map === undefined ||
    (isRecord(map) &&
      Object.entries(map).every(
        ([key, item]) => contextKeys.has(key) && metadata.contextValues[key].includes(item),
      ));
  if (
    !validContext(value.contextDefaults) ||
    JSON.stringify(value.contextDefaults) !== JSON.stringify(metadata.contextDefaults)
  )
    fail('情境初始值不一致。');
  for (const field of value.resultFields) {
    if (
      !isRecord(field) ||
      !contextKeys.has(field.key) ||
      !text(field.title) ||
      !isRecord(field.values) ||
      !Object.entries(field.values).every(
        ([key, label]) =>
          metadata.contextValues[field.key].some((value) => String(value) === key) && text(label),
      )
    ) {
      fail('结果回顾需要已登记的情境值和文字。');
    }
  }
  const taught = new Set();
  const ids = new Set();
  for (const step of value.steps) {
    if (
      !isRecord(step) ||
      !safeId(step.id) ||
      ids.has(step.id) ||
      !text(step.title) ||
      !text(step.prompt) ||
      !['teach', 'recognize', 'order', 'choice', 'express', 'review'].includes(step.kind)
    ) {
      fail('步骤需要唯一稳定 ID、类型、标题和任务说明。');
      continue;
    }
    ids.add(step.id);
    if (
      ['line', 'lineTranslation', 'speaker', 'pitfall'].some(
        (key) => step[key] !== undefined && !text(step[key]),
      )
    ) {
      fail(`${step.id} 存在不完整的说明或回应。`);
    }
    if (!validWords(step.requiresWordIds) || !step.requiresWordIds.every((id) => taught.has(id))) {
      fail(`${step.id} 使用了没有先教的词。`);
    }
    const info = recordInfo[step.id];
    if (
      !info ||
      info.unitId !== value.id ||
      info.kind !== step.kind ||
      !sameIds(step.requiresWordIds, info.requiredWordIds)
    )
      fail(`${step.id} 与记录登记不一致。`);
    if (Boolean(step.clarification) !== info?.canClarify) fail(`${step.id} 的澄清入口与登记不一致。`);
    if (step.kind === 'teach') {
      const group = groups.get(step.groupId);
      if (!group || !sameIds(group.wordIds, info?.taughtWordIds)) fail(`${step.id} 的词卡分组无效。`);
      group?.wordIds.forEach((id) => taught.add(id));
      continue;
    }
    const variants = Array.isArray(step.cases) && step.cases.length ? step.cases : [step];
    if (variants.length > 10) fail(`${step.id} 的情境分支过多。`);
    const recordOptions = [];
    for (const variant of variants) {
      if (!isRecord(variant) || !validContext(variant.when)) {
        fail(`${step.id} 的情境条件无效。`);
        continue;
      }
      const options = variant.options ?? step.options;
      if (
        !Array.isArray(options) ||
        !options.length ||
        options.length > 10 ||
        !options.some((option) => option?.acceptable === true)
      ) {
        fail(`${step.id} 缺少可完成的回应。`);
        continue;
      }
      const optionIds = new Set();
      for (const option of options) {
        if (
          !isRecord(option) ||
          !safeId(option.id) ||
          optionIds.has(option.id) ||
          !text(option.english ?? option.label) ||
          typeof option.acceptable !== 'boolean' ||
          !validWords(option.wordIds) ||
          !option.wordIds.every((id) => step.requiresWordIds.includes(id)) ||
          !validContext(option.effects) ||
          !text(option.feedback) ||
          (option.accepted !== undefined &&
            (!Array.isArray(option.accepted) || option.accepted.length > 30 || !option.accepted.every(text)))
        ) {
          fail(`${step.id} 存在未登记、未先教或不完整的选项。`);
          continue;
        }
        optionIds.add(option.id);
        recordOptions.push({
          id: option.id,
          acceptable: option.acceptable,
          when: variant.when ?? {},
          effects: option.effects ?? {},
        });
      }
    }
    if (JSON.stringify(recordOptions) !== JSON.stringify(info?.options))
      fail(`${step.id} 的选项与记录登记不一致。`);
    if (
      step.kind === 'order' &&
      (!Array.isArray(step.tokens) ||
        step.tokens.length < 2 ||
        step.tokens.length > 12 ||
        !step.tokens.every(text))
    )
      fail(`${step.id} 的词块无效。`);
    if (
      step.clarification &&
      (!text(step.clarification.english) ||
        !text(step.clarification.translation) ||
        !text(step.clarification.reply) ||
        !text(step.clarification.replyTranslation))
    )
      fail(`${step.id} 的澄清对话不完整。`);
  }
  if (!sameIds([...ids], metadata.stepIds) || taught.size !== words.size)
    fail('步骤顺序或先教词卡的覆盖不完整。');
  return { ok: errors.length === 0, errors };
}
