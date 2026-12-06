import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { format, resolveConfig } from 'prettier';
import { UNIT_PACKAGE_URLS } from '../src/unit-catalogue.js';

const root = new URL('../', import.meta.url);
const read = async (name) => JSON.parse(await readFile(new URL(name, root), 'utf8'));
const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const config = (await resolveConfig(fileURLToPath(new URL('../package.json', import.meta.url)))) || {};
async function write(name, data) {
  const formatted = await format(JSON.stringify(data), { ...config, parser: 'json' });
  if (process.argv.includes('--check'))
    assert.equal(
      await readFile(new URL(name, root), 'utf8'),
      formatted,
      name + ' differs from its author source',
    );
  else await writeFile(new URL(name, root), formatted);
}
const source = await read('content/scenario-expansion-source.json');
const assessments = await read('content/stage-assessments-source.json');
const registry = await read('content/units/vocabulary.json');
const groupsFile = await read('content/course-groups.json');
const originalWords = registry.words.slice(0, 2000);
const originalGroups = groupsFile.groups.slice(0, 67);
const originalUnitFiles = await Promise.all(
  originalGroups
    .flatMap((group) => group.unitIds)
    .map(async (id) => {
      const name = path.relative(fileURLToPath(root), fileURLToPath(UNIT_PACKAGE_URLS[id]));
      return {
        name,
        sha256: createHash('sha256')
          .update(await readFile(new URL(name, root)))
          .digest('hex'),
      };
    }),
);
assert.equal(originalWords.length, 2000);
assert.equal(originalGroups.length, 67);
let previous;
try {
  previous = await read('content/scenario-expansion.json');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (previous) {
  assert.equal(hash(originalWords), previous.originalWordsSha256);
  assert.equal(hash(originalGroups), previous.originalGroupsSha256);
  if (previous.originalUnitFiles)
    assert.deepEqual(
      originalUnitFiles,
      previous.originalUnitFiles.map((file) => ({
        ...file,
        name: file.name.startsWith('file:')
          ? path.relative(fileURLToPath(root), fileURLToPath(file.name))
          : file.name,
      })),
    );
}
const originalByWord = new Map(originalWords.map((word) => [word.english.toLowerCase(), word]));
const cardsByGroup = new Map();
const newWords = [];
const seen = new Set(originalByWord.keys());
let current;
for (const line of (await readFile(new URL('content/scenario-vocabulary.tsv', root), 'utf8')).split(
  /\r?\n/u,
)) {
  if (!line) continue;
  if (line.startsWith('# ')) {
    current = line.slice(2);
    assert.ok(!cardsByGroup.has(current));
    cardsByGroup.set(current, []);
    continue;
  }
  const columns = line.split('|');
  assert.equal(columns.length, 4, line);
  const [english, translation, example, exampleTranslation] = columns;
  const key = english.toLowerCase();
  assert.ok(/^[a-z]+$/iu.test(english) && !seen.has(key), english);
  assert.ok(example.toLowerCase().includes(key) && translation && exampleTranslation, english);
  seen.add(key);
  const word = { id: 'word-' + key, english, translation, example, exampleTranslation };
  cardsByGroup.get(current).push(word);
  newWords.push(word);
}
assert.equal(newWords.length, 500);
assert.equal(source.groups.length, 20);
const vocabulary = [...originalWords, ...newWords];
const byWord = new Map(vocabulary.map((word) => [word.english.toLowerCase(), word]));
const core = ['i', 'you', 'please', 'ask', 'check', 'need'].map((word) => byWord.get(word));
const lessonParts = ['first', 'second', 'third', 'day'];
const generatedGroups = [];
const unitIds = [];
let order = 268;
function statements(plan, side) {
  const at = side === 'a' ? 0 : 3;
  const action = plan[at],
    chinese = plan[at + 1];
  return [
    ['I will ' + action + '.', '我会' + chinese + '。'],
    ['I am going to ' + action + '.', '我打算' + chinese + '。'],
    ['I plan to ' + action + '.', '我计划' + chinese + '。'],
  ];
}
function option(id, plan, side, effects) {
  const lines = statements(plan, side),
    at = side === 'a' ? 2 : 5;
  return {
    id,
    english: lines[0][0],
    translation: lines[0][1],
    wordIds: [byWord.get(plan[at]).id, byWord.get('i').id],
    acceptable: true,
    feedback: '已记录你这次想练的计划。',
    accepted: lines.map(([english]) => english),
    ...(effects ? { effects } : {}),
  };
}
for (const group of source.groups) {
  const cards = cardsByGroup.get(group.id);
  assert.equal(cards?.length, 25, group.id);
  const slices = [cards.slice(0, 8), cards.slice(8, 16), cards.slice(16)];
  group.plans.forEach((plan, index) => {
    for (const at of [2, 5])
      assert.ok(
        slices[index].some((word) => word.english.toLowerCase() === plan[at]),
        plan[at],
      );
  });
  const ids = [];
  for (const [part, name] of lessonParts.entries()) {
    const application = part === 3;
    const id = 'unit-scenario-' + group.id + '-' + name;
    const selectedCards = (application ? cards : slices[part]).map((word) => ({ ...word }));
    const plans = application ? group.plans : [group.plans[part]];
    for (const plan of plans)
      for (const side of ['a', 'b']) {
        const word = selectedCards.find((word) => word.english.toLowerCase() === plan[side === 'a' ? 2 : 5]);
        const lines = statements(plan, side);
        word.example += ' ' + lines.map(([en]) => en).join(' ');
        word.exampleTranslation += ' ' + lines.map(([, zh]) => zh).join(' ');
      }
    const words = [...selectedCards, ...core.map((word) => ({ ...word }))];
    const cardGroups = [];
    for (let i = 0; i < selectedCards.length; i += 8)
      cardGroups.push({
        id: id.replace(/^unit-/u, 'group-') + '-' + (cardGroups.length + 1),
        title: application
          ? '回看本场景词句 ' + (cardGroups.length + 1)
          : '本节词卡 ' + (cardGroups.length + 1),
        wordIds: selectedCards.slice(i, i + 8).map((word) => word.id),
      });
    cardGroups.push({
      id: id.replace(/^unit-/u, 'group-') + '-expressions',
      title: '完整计划表达',
      wordIds: core.map((word) => word.id),
    });
    const steps = cardGroups.map((set, index) => ({
      id: id + '-teach-' + (index + 1),
      kind: 'teach',
      title: set.title,
      prompt: '先读词义和完整双语例句，再在这个模拟场景中练习。',
      requiresWordIds: [],
      groupId: set.id,
    }));
    const targets = application ? [0, 5, 8, 13, 16, 22] : [0, 2, 4, 6];
    for (const [index, at] of targets.entries()) {
      const target = selectedCards[at],
        other = selectedCards[(at + 1) % selectedCards.length];
      const stepId = id + '-recognize-' + (index + 1);
      steps.push({
        id: stepId,
        kind: 'recognize',
        title: '在句子中辨认词义',
        prompt: '这句话中的 ' + target.english + ' 在本场景表示什么？',
        speaker: '同伴 Alex',
        line: target.example.split('. ')[0] + (target.example.split('. ')[0].endsWith('.') ? '' : '.'),
        lineTranslation: target.exampleTranslation.split('。')[0] + '。',
        requiresWordIds: [target.id, other.id],
        options: [
          {
            id: stepId + '-target',
            english: target.english,
            translation: target.translation,
            wordIds: [target.id],
            acceptable: true,
            feedback: '这个词义符合当前句子。',
          },
          {
            id: stepId + '-other',
            english: other.english,
            translation: other.translation,
            wordIds: [other.id],
            acceptable: false,
            feedback: '这是另一个已教词，回到句子确认当前的词。',
          },
        ],
      });
    }
    const firstPlan = plans[0],
      line = statements(firstPlan, 'a')[0];
    steps.push({
      id: id + '-order',
      kind: 'order',
      title: '拼出一项完整计划',
      prompt: '按给定中文意思拼句：' + line[1],
      requiresWordIds: [byWord.get(firstPlan[2]).id, byWord.get('i').id],
      tokens: line[0].split(' '),
      options: [option(id + '-order-plan', firstPlan, 'a')],
    });
    const contextDefaults = {},
      resultFields = [];
    for (const [index, plan] of plans.entries()) {
      const key = 'choice' + (index + 1);
      contextDefaults[key] = null;
      resultFields.push({
        key,
        title: '这次想练的计划 ' + (index + 1),
        values: {
          a: statements(plan, 'a')[0][1],
          b: statements(plan, 'b')[0][1],
        },
      });
      const required = [byWord.get(plan[2]).id, byWord.get(plan[5]).id, ...core.map((word) => word.id)];
      steps.push({
        id: id + '-choose-' + key,
        kind: 'choice',
        title: '选择这次要表达的计划',
        prompt: '两个计划都可以。选择本次想说的一项，后面的表达沿用你的选择。',
        requiresWordIds: required,
        options: ['a', 'b'].map((side) =>
          option(id + '-choose-' + key + '-' + side, plan, side, { [key]: side }),
        ),
      });
      steps.push({
        id: id + '-express-' + key,
        kind: 'express',
        title: '自己说清这项计划',
        prompt: '先自己表达，再对照刚才选定的计划。',
        speaker: '同伴 Alex',
        line: 'What will you do next?',
        lineTranslation: '接下来你会做什么？',
        requiresWordIds: required,
        cases: ['a', 'b'].map((side) => ({
          when: { [key]: side },
          options: [option(id + '-express-' + key + '-' + side, plan, side)],
        })),
        clarification: {
          english: 'Could you say that again, please?',
          translation: '可以请你再说一遍吗？',
          reply: 'What will you do next?',
          replyTranslation: '接下来你会做什么？',
        },
      });
    }
    steps.push({
      id: id + '-review',
      kind: 'review',
      title: '带走本场景的表达',
      prompt: '回顾这次练过的词句。计划表示练习中选择的下一步。',
      requiresWordIds: [],
      options: [
        {
          id: id + '-review-done',
          english: 'I will practice these expressions again.',
          translation: '我会再练这些表达。',
          wordIds: [],
          acceptable: true,
          feedback: '这次课程已完成，可以继续本组下一课或进入阶段测验。',
        },
      ],
    });
    const unit = {
      schemaVersion: 1,
      id,
      type: application ? 'application' : 'teaching',
      title: application ? group.title + '：综合应用' : group.lessons[part],
      description: application
        ? '在' + group.title + '的模拟场景中辨认词句，选择并表达三项计划。'
        : group.lessons[part] + '，先学词句，再辨认、拼句并表达计划。',
      words,
      groups: cardGroups,
      contextDefaults,
      resultFields,
      steps,
      catalogue: {
        order: order++,
        theme: group.theme,
        summary: '2500词进阶场景 · ' + group.title,
        minutes: application ? 15 : 10,
      },
    };
    await write('content/units/scenario-' + group.id + '-' + name + '.json', unit);
    ids.push(id);
    unitIds.push(id);
  }
  generatedGroups.push({
    id: 'course-group-scenario-' + group.id + '-day',
    topicId: group.id,
    title: group.title,
    theme: group.theme,
    unitIds: ids,
    wordIds: cards.map((word) => word.id),
  });
}
await write('content/units/vocabulary.json', { ...registry, words: vocabulary });
await write('content/course-groups.json', {
  ...groupsFile,
  groups: [...originalGroups, ...generatedGroups.map(({ id, title, unitIds }) => ({ id, title, unitIds }))],
});
await mkdir(new URL('content/assessments/', root), { recursive: true });
const stages = [];
const answerKeys = {};
for (const [index, stage] of assessments.stages.entries()) {
  const groups = generatedGroups.filter((group) => stage.groups.includes(group.topicId));
  assert.equal(groups.length, 4);
  assert.equal(stage.questions.length, 10);
  const questions = stage.questions.map(
    ([topicId, target, prompt, question, labels, explanation], questionIndex) => {
      assert.ok(byWord.has(target.toLowerCase()));
      const group = groups.find((group) => group.topicId === topicId);
      assert.ok(group?.wordIds.includes(byWord.get(target.toLowerCase()).id));
      const id = 'assessment-' + stage.id + '-q' + (questionIndex + 1);
      const offset = questionIndex % 3;
      const options = labels.map((label, optionIndex) => ({ id: id + '-o' + (optionIndex + 1), label }));
      const correctOptionId = options[0].id;
      return {
        id,
        prompt,
        question,
        wordId: byWord.get(target.toLowerCase()).id,
        sourceUnitId: group.unitIds[3],
        groupId: group.id,
        options: [...options.slice(offset), ...options.slice(0, offset)],
        correctOptionId,
        explanation,
      };
    },
  );
  const id = 'assessment-' + stage.id;
  answerKeys[id] = Object.fromEntries(questions.map((question) => [question.id, question.correctOptionId]));
  await write('content/assessments/' + stage.id + '.json', {
    schemaVersion: 1,
    id,
    title: stage.title,
    questions,
  });
  stages.push({
    id,
    title: stage.title,
    number: index + 1,
    groups: groups.map((group) => group.id),
    unitIds: groups.flatMap((group) => group.unitIds),
    wordCount: 100,
    questionCount: questions.length,
    questions: questions.map(({ id, options }) => ({ id, optionIds: options.map((option) => option.id) })),
  });
}
const manifest = {
  schemaVersion: 1,
  version: source.version,
  addedWords: 500,
  totalWords: vocabulary.length,
  originalUnitFiles,
  originalWordsSha256: hash(originalWords),
  originalGroupsSha256: hash(originalGroups),
  originalUnitIds: originalGroups.flatMap((group) => group.unitIds),
  newWordIds: newWords.map((word) => word.id),
  unitIds,
  groups: generatedGroups,
  stages,
};
await write('content/scenario-expansion.json', manifest);
const js =
  '// Generated by scripts/generate-scenario-expansion.mjs.\n' +
  'export const SCENARIO_GROUPS = ' +
  JSON.stringify(generatedGroups) +
  ';\n' +
  'export const STAGE_ASSESSMENTS = ' +
  JSON.stringify(stages) +
  ';\n' +
  'export const ASSESSMENT_URLS = {\n' +
  assessments.stages
    .map(
      (stage) =>
        JSON.stringify('assessment-' + stage.id) +
        ': new URL(' +
        JSON.stringify('../content/assessments/' + stage.id + '.json') +
        ', import.meta.url),',
    )
    .join('\n') +
  '\n};\n';
const formattedJS = await format(js, { ...config, parser: 'babel' });
if (process.argv.includes('--check'))
  assert.equal(await readFile(new URL('src/scenario-catalogue.js', root), 'utf8'), formattedJS);
else await writeFile(new URL('src/scenario-catalogue.js', root), formattedJS);
const formattedKeys = await format(
  '// Generated by scripts/generate-scenario-expansion.mjs.\nexport const ASSESSMENT_ANSWER_KEYS = ' +
    JSON.stringify(answerKeys) +
    ';\n',
  { ...config, parser: 'babel' },
);
if (process.argv.includes('--check'))
  assert.equal(await readFile(new URL('src/assessment-answer-key.js', root), 'utf8'), formattedKeys);
else await writeFile(new URL('src/assessment-answer-key.js', root), formattedKeys);
console.log(
  JSON.stringify({
    newWords: newWords.length,
    totalWords: vocabulary.length,
    newUnits: unitIds.length,
    totalUnits: order,
    stages: stages.length,
  }),
);
