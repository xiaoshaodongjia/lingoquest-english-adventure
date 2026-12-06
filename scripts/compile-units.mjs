import { readdir, readFile, writeFile, mkdir, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { validateUnitFormat } from '../src/unit-format.js';
import { normalizeCourseSearch } from '../src/course-search.js';
import { validateCourseGroups } from '../src/course-group-format.js';

const root = new URL('../', import.meta.url);
const contentRoot = new URL('content/units/', root);
const outputFile = new URL('src/unit-catalogue.js', root);
const wordIndexFile = new URL('content/word-index.json', root);
const wordExamplesFile = new URL('content/word-examples-index.json', root);
const safeId = (value) =>
  typeof value === 'string' &&
  /^[a-z][a-z0-9-]{0,79}$/u.test(value) &&
  !['constructor', 'prototype', '__proto__'].includes(value);
const primitive = (value) =>
  value === null ||
  ['string', 'boolean'].includes(typeof value) ||
  (typeof value === 'number' && Number.isFinite(value));
const kinds = {
  teach: '词卡',
  recognize: '辨认',
  choice: '情境选择',
  order: '拼句',
  express: '表达',
  review: '回顾',
};
const matches = (condition, context) =>
  Object.entries(condition).every(([key, value]) => context[key] === value);

async function readJson(name) {
  try {
    return JSON.parse(await readFile(new URL(name, contentRoot), 'utf8'));
  } catch (error) {
    throw new Error(`${name}: ${error.message}`);
  }
}

// The schema uses this bounded subset of JSON Schema 2020-12; no runtime dependency is needed.
function schemaErrors(value, schema, rootSchema, path = '$') {
  if (schema.$ref) {
    const target = schema.$ref
      .split('/')
      .slice(1)
      .reduce((item, key) => item?.[key], rootSchema);
    if (!target) return [`${path}: unknown schema reference ${schema.$ref}`];
    return schemaErrors(value, target, rootSchema, path);
  }
  const errors = [];
  const fail = (message) => errors.push(`${path}: ${message}`);
  const typeMatches = (type) =>
    type === 'null'
      ? value === null
      : type === 'array'
        ? Array.isArray(value)
        : type === 'object'
          ? value !== null && typeof value === 'object' && !Array.isArray(value)
          : type === 'integer'
            ? Number.isInteger(value)
            : type === 'number'
              ? typeof value === 'number' && Number.isFinite(value)
              : typeof value === type;
  if (schema.type && ![schema.type].flat().some(typeMatches)) {
    fail(`expected ${[schema.type].flat().join('/')}`);
    return errors;
  }
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  if (Object.hasOwn(schema, 'const') && !same(value, schema.const)) fail('unexpected constant');
  if (schema.enum && !schema.enum.some((item) => same(item, value)))
    fail('value is not registered in the enum');
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) fail('string is too short');
    if (schema.maxLength !== undefined && value.length > schema.maxLength) fail('string is too long');
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) fail('invalid stable ID');
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) fail('number is below its minimum');
    if (schema.maximum !== undefined && value > schema.maximum) fail('number exceeds its maximum');
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) fail('array is too short');
    if (schema.maxItems !== undefined && value.length > schema.maxItems) fail('array is too long');
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length)
      fail('duplicate array entries');
    if (schema.items)
      value.forEach((item, index) =>
        errors.push(...schemaErrors(item, schema.items, rootSchema, `${path}[${index}]`)),
      );
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
    for (const [key, item] of Object.entries(value)) {
      const rule = schema.properties?.[key];
      if (rule) errors.push(...schemaErrors(item, rule, rootSchema, `${path}.${key}`));
      else if (schema.additionalProperties === false) fail(`unknown field ${key}`);
      else if (typeof schema.additionalProperties === 'object')
        errors.push(...schemaErrors(item, schema.additionalProperties, rootSchema, `${path}.${key}`));
    }
  }
  for (const item of schema.allOf ?? []) errors.push(...schemaErrors(value, item, rootSchema, path));
  if (schema.if && !schemaErrors(value, schema.if, rootSchema, path).length && schema.then) {
    errors.push(...schemaErrors(value, schema.then, rootSchema, path));
  }
  return errors;
}

function recordsFor(units) {
  const catalogue = [];
  const recordInfo = {};
  const unitIds = new Set();
  for (const { name, unit } of units) {
    if (!safeId(unit.id) || !unit.id.startsWith('unit-') || unitIds.has(unit.id))
      throw new Error(`${name}: duplicate or invalid unit ID`);
    unitIds.add(unit.id);
    const contextDefaults = unit.contextDefaults;
    const contextValues = {};
    for (const [key, value] of Object.entries(contextDefaults)) {
      if (!safeId(key) || !primitive(value)) throw new Error(`${name}: invalid context field ${key}`);
      contextValues[key] = [value];
    }
    const contextFields = (map) => {
      for (const [key, value] of Object.entries(map ?? {})) {
        if (!Object.hasOwn(contextValues, key) || !primitive(value))
          throw new Error(`${name}: unknown context field ${key}`);
        if (!contextValues[key].includes(value)) contextValues[key].push(value);
      }
    };
    const groups = new Map(unit.groups.map((group) => [group.id, group]));
    for (const [index, step] of unit.steps.entries()) {
      if (!safeId(step.id) || Object.hasOwn(recordInfo, step.id))
        throw new Error(`${name}: duplicate step ID ${step.id}`);
      const info = {
        unitId: unit.id,
        kind: step.kind,
        title: `第 ${index + 1} 页：${kinds[step.kind]}`,
        requiredWordIds: [...step.requiresWordIds],
        taughtWordIds: [...(groups.get(step.groupId)?.wordIds ?? [])],
        canClarify: Boolean(step.clarification),
        options: [],
      };
      for (const variant of step.cases ?? [step]) {
        contextFields(variant.when);
        for (const option of variant.options ?? step.options ?? []) {
          contextFields(option.effects);
          info.options.push({
            id: option.id,
            acceptable: option.acceptable,
            when: variant.when ?? {},
            effects: option.effects ?? {},
          });
        }
      }
      recordInfo[step.id] = info;
    }
    catalogue.push({
      id: unit.id,
      type: unit.type,
      title: unit.title,
      description:
        unit.catalogue?.summary ??
        (unit.type === 'teaching' ? '先分组认识词句，再自己表达。' : '用词句接住回应，完成变化的生活情境。'),
      icon: unit.catalogue?.icon ?? (unit.type === 'teaching' ? 'cup' : 'plane'),
      minutes: unit.catalogue?.minutes ?? 10,
      order: unit.catalogue?.order ?? 1000,
      theme: unit.catalogue?.theme ?? (unit.type === 'teaching' ? 'food' : 'travel'),
      wordCount: unit.words.length,
      activityCount: unit.steps.filter((step) => step.kind !== 'teach').length,
      wordIds: unit.words.map((word) => word.id),
      searchText: [
        ...new Set(
          unit.words
            .flatMap((word) => [word.english, word.translation, word.example, word.exampleTranslation])
            .map(normalizeCourseSearch)
            .filter(Boolean),
        ),
      ].join(' '),
      stepIds: unit.steps.map((step) => step.id),
      contextDefaults,
      contextValues,
    });
  }
  return { catalogue, recordInfo };
}

function assertReachable(unit, name) {
  let contexts = [{ ...unit.contextDefaults }];
  for (const step of unit.steps) {
    if (step.kind === 'teach') continue;
    const next = new Map();
    const reachedCases = new Set();
    for (const context of contexts) {
      let variant = step;
      if (step.cases) {
        const matched = step.cases
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => matches(item.when, context));
        if (matched.length !== 1)
          throw new Error(
            `${name}: ${step.id} needs exactly one reachable branch for ${JSON.stringify(context)}`,
          );
        variant = matched[0].item;
        reachedCases.add(matched[0].index);
      }
      const options = (variant.options ?? step.options ?? []).filter((option) => option.acceptable);
      if (!options.length) throw new Error(`${name}: ${step.id} has no completable response`);
      for (const option of options) {
        const result = { ...context, ...option.effects };
        next.set(JSON.stringify(result), result);
      }
      // Oral or unlisted natural wording may be self-checked without inferring effects from free text.
      if (step.kind === 'express') next.set(JSON.stringify(context), context);
    }
    if (step.cases && reachedCases.size !== step.cases.length)
      throw new Error(`${name}: ${step.id} has an unreachable branch`);
    contexts = [...next.values()];
    if (contexts.length > 256) throw new Error(`${name}: too many context paths for one unit`);
  }
}

export async function compileUnits({ check = false } = {}) {
  const schema = await readJson('unit.schema.json');
  const vocabulary = await readJson('vocabulary.json');
  if (vocabulary.schemaVersion !== 1 || !Array.isArray(vocabulary.words))
    throw new Error('vocabulary.json: invalid registry format');
  const words = new Map();
  const english = new Set();
  for (const word of vocabulary.words) {
    const errors = schemaErrors(word, schema.$defs.word, schema);
    const normalized =
      typeof word.english === 'string' ? word.english.normalize('NFKC').toLowerCase().trim() : '';
    if (errors.length || !safeId(word.id) || words.has(word.id) || english.has(normalized)) {
      throw new Error(
        `vocabulary.json: duplicate or invalid word ${word.id ?? '(missing ID)'}${errors[0] ? ` (${errors[0]})` : ''}`,
      );
    }
    words.set(word.id, word);
    english.add(normalized);
  }
  const names = (await readdir(contentRoot))
    .filter((name) => name.endsWith('.json') && name !== 'vocabulary.json' && !name.endsWith('.schema.json'))
    .sort();
  const units = [];
  for (const name of names) {
    if (!/^[a-z0-9-]+\.json$/u.test(name)) throw new Error(`${name}: invalid package filename`);
    const unit = await readJson(name);
    const errors = schemaErrors(unit, schema, schema);
    if (errors.length) throw new Error(`${name}: ${errors[0]}`);
    for (const word of unit.words) {
      const registered = words.get(word.id);
      if (!registered || word.english !== registered.english || word.translation !== registered.translation) {
        throw new Error(`${name}: ${word.id} is missing or differs from the global word registry`);
      }
    }
    units.push({ name, unit });
  }
  if (!units.length) throw new Error('No playable JSON unit packages were found.');
  const { catalogue, recordInfo } = recordsFor(units);
  let courseGroups = [];
  try {
    const input = JSON.parse(await readFile(new URL('content/course-groups.json', root), 'utf8'));
    const checked = validateCourseGroups(input, catalogue);
    if (!checked.ok) throw new Error('course-groups.json: ' + checked.errors[0]);
    courseGroups = checked.groups;
  } catch (error) {
    // Small author workspaces can compile pilot units without a complete course route.
    if (error.code !== 'ENOENT') throw error;
  }
  for (const { name, unit } of units) {
    const checked = validateUnitFormat(unit, unit.id, catalogue, recordInfo);
    if (!checked.ok) throw new Error(`${name}: ${checked.errors[0]}`);
    assertReachable(unit, name);
  }
  const urls = units
    .map(
      ({ name, unit }) =>
        `  ${JSON.stringify(unit.id)}: new URL(${JSON.stringify(`../content/units/${name}`)}, import.meta.url),`,
    )
    .join('\n');
  const sourcesByWord = new Map();
  for (const unit of catalogue) {
    for (const wordId of unit.wordIds) {
      if (!sourcesByWord.has(wordId)) sourcesByWord.set(wordId, []);
      sourcesByWord.get(wordId).push(unit.id);
    }
  }
  const indexedWords = [...words.values()]
    .filter((word) => sourcesByWord.has(word.id))
    .map((word) => ({
      id: word.id,
      english: word.english,
      translation: word.translation,
      unitIds: sourcesByWord.get(word.id),
    }));
  const wordLabels = Object.fromEntries(indexedWords.map((word) => [word.id, word.english]));
  const wordIndexOutput = await format(JSON.stringify({ schemaVersion: 1, words: indexedWords }), {
    ...(await resolveConfig(fileURLToPath(wordIndexFile))),
    filepath: fileURLToPath(wordIndexFile),
  });
  const wordExamplesOutput = await format(
    JSON.stringify({
      schemaVersion: 1,
      units: units.map(({ unit }) => ({
        id: unit.id,
        words: unit.words.map((word) => ({
          id: word.id,
          english: word.english,
          example: word.example,
          exampleTranslation: word.exampleTranslation,
        })),
      })),
    }),
    { ...(await resolveConfig(fileURLToPath(wordExamplesFile))), filepath: fileURLToPath(wordExamplesFile) },
  );
  const generated =
    '// Generated by scripts/compile-units.mjs. Edit JSON packages, then run content:compile.\n' +
    '// Directory labels, normalized word/example search text and stable observation rules.\n' +
    '// Playable teaching pages and feedback stay in the on-demand JSON packages.\n' +
    `export const UNIT_CATALOGUE = ${JSON.stringify(catalogue, null, 2)};\n\n` +
    `export const COURSE_GROUPS = ${JSON.stringify(courseGroups, null, 2)};\n\n` +
    `export const UNIT_WORD_LABELS = ${JSON.stringify(wordLabels, null, 2)};\n\n` +
    `export const WORD_INDEX_URL = new URL('../content/word-index.json', import.meta.url);\n\n` +
    `export const UNIT_RECORD_INFO = ${JSON.stringify(recordInfo, null, 2)};\n\n` +
    `export const UNIT_PACKAGE_URLS = {\n${urls}\n};\n`;
  const output = await format(generated, {
    ...(await resolveConfig(fileURLToPath(outputFile))),
    filepath: fileURLToPath(outputFile),
  });
  if (check) {
    let existing = null;
    try {
      existing = await readFile(outputFile, 'utf8');
    } catch {
      /* Missing generated output is stale. */
    }
    if (existing !== output) throw new Error('Unit catalogue is out of date. Run npm run content:compile.');
    let existingIndex = null;
    try {
      existingIndex = await readFile(wordIndexFile, 'utf8');
    } catch {
      /* A missing index is stale. */
    }
    if (existingIndex !== wordIndexOutput)
      throw new Error('Word index is out of date. Run npm run content:compile.');
    let existingExamples = null;
    try {
      existingExamples = await readFile(wordExamplesFile, 'utf8');
    } catch {
      /* Missing output is stale. */
    }
    if (existingExamples !== wordExamplesOutput)
      throw new Error('Word example index is out of date. Run npm run content:compile.');
  } else {
    await mkdir(new URL('src/', root), { recursive: true });
    await writeFile(outputFile, output);
    await writeFile(wordIndexFile, wordIndexOutput);
    await writeFile(wordExamplesFile, wordExamplesOutput);
  }
  return { units: units.length, registeredWords: words.size, observedSteps: Object.keys(recordInfo).length };
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === (await realpath(process.argv[1]).catch(() => null))
) {
  const flags = process.argv.slice(2);
  if (flags.some((flag) => flag !== '--check')) {
    process.stderr.write('Usage: node scripts/compile-units.mjs [--check]\n');
    process.exitCode = 1;
  } else {
    try {
      const result = await compileUnits({ check: flags.includes('--check') });
      process.stdout.write(
        `${flags.includes('--check') ? 'Checked' : 'Compiled'} ${result.units} JSON units, ${result.registeredWords} registered words, ${result.observedSteps} observation steps.\n`,
      );
    } catch (error) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    }
  }
}
