import { WARMUPS } from './curriculum.js';
import {
  CONVERSATIONS,
  createConversationContext,
  resolveConversationRound,
  applyConversationChoice,
  getConversationResult,
  getPracticeRoundIds,
} from './conversation-content.js';
import {
  getFoundationPack,
  getFoundationActivity,
  getFoundationMaterialIds,
  getFoundationPracticeActivityIds,
} from './foundation-content.js';

// Read only known primitive facts. Free expression, names and supplied copy never
// become a character's lines, and importing this module needs no DOM or clock.
const valueOf = (object, key) =>
  object && typeof object === 'object' && !Array.isArray(object)
    ? Object.getOwnPropertyDescriptor(object, key)?.value
    : undefined;
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const sameIds = (actual, expected) =>
  Array.isArray(actual) &&
  actual.length === expected.length &&
  expected.every((id, index) => actual[index] === id);
const knownTargets = (targets, ids) =>
  Array.isArray(targets) &&
  targets.length <= 2 &&
  new Set(targets).size === targets.length &&
  Array.from(targets).every((id) => ids.includes(id));
const supported = (record) =>
  positive(valueOf(record, 'hintCount')) || positive(valueOf(record, 'referenceCount'));
const line = (speaker, english, translation) => ({ speaker, english, translation });

function foundationSpeaker(pack) {
  if (pack.id === 'foundation-prices') {
    return WARMUPS.find((item) => item.id === 'warmup-hello')?.steps[0]?.speaker;
  }
  const id = pack.bridge.conversationId;
  const scene = CONVERSATIONS.find((item) => item.id === id);
  const context = createConversationContext(id, scene?.variants[0]?.id);
  return resolveConversationRound(id, context?.variantId, scene?.roundIds[0], context)?.speaker;
}

function foundationFacts(pack, mode, attempt) {
  if (valueOf(attempt, 'packId') !== pack.id || valueOf(attempt, 'mode') !== mode) return null;
  const targets = valueOf(attempt, 'targetActivityIds');
  const packIds = pack.activities.map((item) => item.id);
  if (!knownTargets(targets, packIds) || (mode === 'learn' && targets.length)) return null;
  const ids = mode === 'practice' ? getFoundationPracticeActivityIds(pack.id, targets) : packIds;
  if (!sameIds(valueOf(attempt, 'activityIds'), ids)) return null;
  const required = getFoundationMaterialIds(pack.id, ids);
  const shownWords = valueOf(attempt, 'shownWordIds');
  const shownPhrases = valueOf(attempt, 'shownPhraseIds');
  if (
    !Array.isArray(shownWords) ||
    !Array.isArray(shownPhrases) ||
    !required.wordIds.every((id) => shownWords.includes(id)) ||
    !required.phraseIds.every((id) => shownPhrases.includes(id))
  )
    return null;
  const rounds = valueOf(attempt, 'rounds');
  if (!Array.isArray(rounds) || rounds.length > ids.length) return null;
  const records = new Map();
  for (const record of rounds) {
    const id = valueOf(record, 'activityId');
    const activity = getFoundationActivity(id);
    if (!ids.includes(id) || records.has(id) || valueOf(record, 'type') !== activity?.type) return null;
    records.set(id, record);
  }
  return { ids, records };
}

function correctFoundationRecord(activity, record) {
  return (
    valueOf(record, 'answered') === true && activity.correctOptionIds.includes(valueOf(record, 'optionId'))
  );
}

function retriedFoundationRecord(activity, record) {
  const wrongIds = valueOf(record, 'wrongOptionIds');
  return (
    Array.isArray(wrongIds) &&
    wrongIds.some((id) => activity.optionIds.includes(id) && !activity.correctOptionIds.includes(id))
  );
}

function foundationMeaning(pack, activity) {
  const word = pack.words.find((item) =>
    activity.type === 'picture'
      ? item.id === activity.targetWordId
      : activity.type === 'pair'
        ? item.phraseId === activity.phraseId
        : activity.correctPhraseIds.includes(item.phraseId),
  );
  if (!word) return null;
  if (pack.id === 'foundation-prices') {
    return {
      english: `The sign says ${word.phrase[0].toLowerCase()}${word.phrase.slice(1)}`,
      translation: `这张价牌写的是${word.phraseTranslation}`,
    };
  }
  if (activity.type === 'picture') {
    return {
      english: `That is ${pack.id === 'foundation-food' && word.id.endsWith('-coffee') ? 'coffee' : `a ${word.english.toLowerCase()}`}.`,
      translation: `这张图对应${word.translation}。`,
    };
  }
  if (pack.id === 'foundation-places') {
    return {
      english: `That question asks where the ${word.english.toLowerCase()} is.`,
      translation: `这句问的是${word.phraseTranslation}`,
    };
  }
  const item = word.id.endsWith('-sandwich') ? 'a sandwich' : word.english.toLowerCase();
  return { english: `That request is for ${item}.`, translation: `这句是在请求：${word.phraseTranslation}` };
}

/** Return a taught character's response only for a supported, actual UI event. */
export function getFoundationCoachFeedback(request = {}) {
  const packId = valueOf(request, 'packId');
  const mode = valueOf(request, 'mode') ?? 'learn';
  const activityId = valueOf(request, 'activityId');
  const attempt = valueOf(request, 'attempt');
  const event = valueOf(request, 'event');
  const pack = getFoundationPack(packId);
  if (
    !pack ||
    !['learn', 'practice'].includes(mode) ||
    !['correct', 'support', 'retry', 'complete'].includes(event)
  )
    return null;
  const facts = foundationFacts(pack, mode, attempt);
  const speaker = foundationSpeaker(pack);
  if (!facts || !speaker) return null;
  if (event === 'complete') {
    if (
      valueOf(attempt, 'completed') !== true ||
      facts.records.size !== facts.ids.length ||
      !facts.ids.every((id) => correctFoundationRecord(getFoundationActivity(id), facts.records.get(id)))
    )
      return null;
    const last = getFoundationActivity(facts.ids.at(-1));
    const meaning = foundationMeaning(pack, last);
    const assistance = facts.ids.some((id) => supported(facts.records.get(id)));
    const retries = facts.ids.some((id) =>
      retriedFoundationRecord(getFoundationActivity(id), facts.records.get(id)),
    );
    const opening = mode === 'practice' ? "We've revisited three tasks" : 'We worked through this set';
    const note = assistance ? ' with some help' : retries ? ' after trying again' : '';
    const chinese = mode === 'practice' ? '这次完成了三项复练' : '这组练习走完了';
    return line(
      speaker,
      `${opening}${note}. ${meaning.english}`,
      `${chinese}${assistance ? '，你也对照过提示或参考' : retries ? '，有些地方你改选后继续' : ''}。${meaning.translation}`,
    );
  }
  if (valueOf(attempt, 'completed') === true || !facts.ids.includes(activityId)) return null;
  const activity = getFoundationActivity(activityId);
  const record = facts.records.get(activityId);
  if (!record) return null;
  if (event === 'correct') {
    if (!correctFoundationRecord(activity, record)) return null;
    const meaning = foundationMeaning(pack, activity);
    const prefix =
      supported(record) || positive(valueOf(record, 'textRevealCount'))
        ? 'Thanks for checking. '
        : retriedFoundationRecord(activity, record)
          ? 'Thanks for trying again. '
          : '';
    return line(
      speaker,
      `${prefix}${meaning.english}`,
      `${prefix ? (supported(record) || positive(valueOf(record, 'textRevealCount')) ? '你对照后继续了。' : '你改选后对应上了。') : ''}${meaning.translation}`,
    );
  }
  if (valueOf(record, 'answered') === true) return null;
  if (event === 'support' && !supported(record) && !positive(valueOf(record, 'textRevealCount'))) return null;
  if (event === 'retry' && !retriedFoundationRecord(activity, record)) return null;
  const topic =
    pack.id === 'foundation-food'
      ? ['Check the food or drink name, then try again.', '先对照食物或饮料的名字，再试一次。']
      : pack.id === 'foundation-places'
        ? ['Check the place name, then try again.', '先对照地点名字，再试一次。']
        : [
            'Compare the word with the number on the sign, then try again.',
            '先把英文和价牌上的数字对应起来，再试一次。',
          ];
  return line(
    speaker,
    `${event === 'support' ? 'The cards are here to help. ' : 'Take your time. '}${topic[0]}`,
    `${event === 'support' ? '可以借助词句卡慢慢看。' : '慢慢来，可以换一个选择。'}${topic[1]}`,
  );
}

function completedConversationFacts(scene, variantId, mode, attempt) {
  if (
    valueOf(attempt, 'completed') !== true ||
    valueOf(attempt, 'conversationId') !== scene.id ||
    valueOf(attempt, 'variantId') !== variantId ||
    valueOf(attempt, 'mode') !== mode
  )
    return null;
  const targets = valueOf(attempt, 'targets');
  if (!knownTargets(targets, scene.roundIds) || (mode === 'story' && targets.length)) return null;
  const ids = mode === 'practice' ? getPracticeRoundIds(scene.id, targets) : scene.roundIds;
  const rounds = valueOf(attempt, 'rounds');
  if (!Array.isArray(rounds) || rounds.length !== ids.length) return null;
  const records = new Map();
  for (const record of rounds) {
    const id = valueOf(record, 'roundId');
    if (!ids.includes(id) || records.has(id) || valueOf(record, 'answered') !== true) return null;
    records.set(id, record);
  }
  let context = createConversationContext(scene.id, variantId, mode);
  let speaker;
  let retries = false;
  for (const id of ids) {
    const round = resolveConversationRound(scene.id, variantId, id, context, { mode });
    const record = records.get(id);
    const option = round.options.find((item) => item.id === valueOf(record, 'optionId') && item.correct);
    if (!option) return null;
    speaker ??= round.speaker;
    const wrong = valueOf(record, 'wrongOptionIds');
    retries ||=
      Array.isArray(wrong) &&
      wrong.some((optionId) => round.options.some((item) => item.id === optionId && !item.correct));
    context = applyConversationChoice(context, round, option.id);
  }
  if (mode === 'story' && context.confirmed !== true) return null;
  return { context, speaker, retries, assistance: rounds.some(supported) };
}

const contextFields = {
  cafe: ['drink', 'food', 'takeout', 'confirmed'],
  directions: ['firstTurn', 'secondTurn', 'position', 'firstTurnDone', 'secondTurnDone', 'confirmed'],
  shop: [
    'product',
    'quantity',
    'budget',
    'quantityConfirmed',
    'budgetResolved',
    'priceConfirmed',
    'confirmed',
  ],
};

/** Rebuild completed choices from content IDs instead of reflecting free text. */
export function getConversationCoachFeedback(request = {}) {
  const conversationId = valueOf(request, 'conversationId');
  const variantId = valueOf(request, 'variantId');
  const mode = valueOf(request, 'mode') ?? 'story';
  const context = valueOf(request, 'context');
  const attempt = valueOf(request, 'attempt');
  const scene = CONVERSATIONS.find((item) => item.id === conversationId);
  if (
    !scene ||
    !scene.variants.some((item) => item.id === variantId) ||
    !['story', 'practice'].includes(mode)
  )
    return null;
  const facts = completedConversationFacts(scene, variantId, mode, attempt);
  if (!facts) return null;
  if (
    context !== undefined &&
    ['conversationId', 'variantId', 'mode', ...contextFields[conversationId]].some(
      (key) => valueOf(context, key) !== facts.context[key],
    )
  )
    return null;
  const result = getConversationResult(conversationId, variantId, facts.context);
  const subject =
    conversationId === 'directions'
      ? [mode === 'practice' ? 'This route' : 'The route you followed', '这条路线']
      : conversationId === 'cafe'
        ? ['We checked this drink and lunch order', '我们核对的饮料和午餐订单']
        : ['We checked this souvenir order', '我们核对的纪念品清单'];
  const start =
    mode === 'practice'
      ? `Three practice rounds are done${facts.assistance ? ' with some help' : facts.retries ? ' after trying again' : ''}. `
      : facts.assistance
        ? 'Thanks for checking the hints or reference. '
        : facts.retries
          ? 'Thanks for trying again. '
          : '';
  const chinese =
    mode === 'practice'
      ? `这次三轮复练走完了${facts.assistance ? '，你也对照过提示或参考' : facts.retries ? '，有些地方你改选后继续' : ''}。练习情境中，`
      : facts.assistance
        ? '这次对照过提示或参考后，'
        : facts.retries
          ? '这次改选后继续，'
          : '';
  return line(
    facts.speaker,
    `${start}${subject[0]}: ${result.english}`,
    `${chinese}${subject[1]}是：${result.translation}`,
  );
}
