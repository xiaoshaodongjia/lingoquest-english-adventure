// Foundation packs teach a small, fixed vocabulary before supported activities.
// Their completion records describe practice, not independent language ability.
const freezeTree = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
};

function word(packId, key, english, translation, image, phrase, phraseTranslation) {
  const id = `${packId}-${key}`;
  return {
    id,
    english,
    translation,
    image,
    phraseId: `${id}-phrase`,
    phrase,
    phraseTranslation,
    meaningId: `${id}-meaning`,
    meaning: phraseTranslation,
  };
}

function picture(packId, key, optionKeys, title, prompt, hint, feedback, reason) {
  return {
    id: `${packId}-picture-${key}`,
    type: 'picture',
    title,
    prompt,
    hint,
    feedback,
    reason,
    targetWordId: `${packId}-${key}`,
    optionWordIds: optionKeys.map((option) => `${packId}-${option}`),
  };
}

function pair(packId, key, optionKeys, title, hint, feedback, reason) {
  return {
    id: `${packId}-pair-${key}`,
    type: 'pair',
    title,
    prompt: '先选英文短句，再选它对应的中文意思。',
    hint,
    feedback,
    reason,
    phraseId: `${packId}-${key}-phrase`,
    meaningId: `${packId}-${key}-meaning`,
    optionMeaningIds: optionKeys.map((option) => `${packId}-${option}-meaning`),
  };
}

function use(packId, key, optionKeys, title, prompt, hint, feedback, reason) {
  return {
    id: `${packId}-use-${key}`,
    type: 'use',
    title,
    prompt,
    hint,
    feedback,
    reason,
    optionPhraseIds: optionKeys.map((option) => `${packId}-${option}-phrase`),
    correctPhraseIds: [`${packId}-${key}-phrase`],
  };
}

const foodId = 'foundation-food';
const placesId = 'foundation-places';
const pricesId = 'foundation-prices';

export const FOUNDATION_PACKS = freezeTree([
  {
    id: foodId,
    title: '一杯饮料和一份午餐',
    subtitle: '认识名字，再试着点单',
    description: '先认识咖啡、茶、水和三明治，再把名字放进一句礼貌点单。',
    icon: 'cup',
    minutes: 5,
    words: [
      word(
        foodId,
        'coffee',
        'Coffee',
        '咖啡',
        'assets/warmup/coffee.svg',
        'A coffee, please.',
        '请给我一杯咖啡。',
      ),
      word(foodId, 'tea', 'Tea', '茶', 'assets/warmup/tea.svg', 'A tea, please.', '请给我一杯茶。'),
      word(foodId, 'water', 'Water', '水', 'assets/warmup/water.svg', 'A water, please.', '请给我一杯水。'),
      word(
        foodId,
        'sandwich',
        'Sandwich',
        '三明治',
        'assets/foundation/sandwich.svg',
        'A sandwich, please.',
        '请给我一份三明治。',
      ),
    ],
    activities: [
      picture(
        foodId,
        'coffee',
        ['tea', 'coffee', 'water'],
        '认出咖啡',
        '听听或看看目标词，选出对应的饮料。',
        '咖啡图片旁有咖啡豆；也可以回到词卡对照名字。',
        '认出了 Coffee，它是咖啡。',
        '咖啡和其他饮料的名字曾选混，可以再对照一次。',
      ),
      picture(
        foodId,
        'sandwich',
        ['coffee', 'tea', 'sandwich'],
        '认出三明治',
        '听听或看看目标词，选出对应的食物。',
        '三明治是两片面包夹着馅料；饮料放在杯子里。',
        '认出了 Sandwich，它是三明治。',
        '三明治与饮料曾选混，可以再认认午餐的名字。',
      ),
      pair(
        foodId,
        'tea',
        ['water', 'sandwich', 'tea'],
        '把点茶的句子配好',
        'A …, please. 是礼貌点单。对照中间的饮料名字。',
        '这句说的是请给我一杯茶。',
        '点茶的句子与其他点单意思曾配混，可以再配一次。',
      ),
      pair(
        foodId,
        'water',
        ['water', 'sandwich', 'tea'],
        '把点水的句子配好',
        '请留意 Water 的意思，再把请求配到同一种饮料。',
        '这句说的是请给我一杯水。',
        '点水的句子与其他点单意思曾配混，可以再配一次。',
      ),
      pair(
        foodId,
        'sandwich',
        ['water', 'sandwich', 'tea'],
        '把午餐的句子配好',
        '这次请求的是一份食物，先对照词卡里的名字。',
        '这句说的是请给我一份三明治。',
        '点三明治的句子与饮料请求曾配混，可以再配一次。',
      ),
      use(
        foodId,
        'coffee',
        ['water', 'coffee', 'tea'],
        '向艾米点一杯咖啡',
        '你想喝一杯咖啡。向店员艾米选一句礼貌点单。',
        '先确定想要哪种饮料，再找带 Please 的请求。',
        '你说清了想要一杯咖啡，艾米可以按你的请求准备饮料。',
        '想点咖啡时曾选了其他饮料，可以把名字用进点单再试一次。',
      ),
    ],
    bridge: {
      conversationId: 'cafe',
      lessonIds: ['daily-1'],
      reason: '刚认过饮料和三明治，把它们用进一份订单。',
    },
  },
  {
    id: placesId,
    title: '找到想去的地方',
    subtitle: '认认地点，再问在哪里',
    description: '认识车站、图书馆和博物馆，并练习询问一个地点在哪里。',
    icon: 'compass',
    minutes: 5,
    words: [
      word(
        placesId,
        'station',
        'Station',
        '车站',
        'assets/foundation/station.svg',
        'Where is the station?',
        '车站在哪里？',
      ),
      word(
        placesId,
        'library',
        'Library',
        '图书馆',
        'assets/foundation/library.svg',
        'Where is the library?',
        '图书馆在哪里？',
      ),
      word(
        placesId,
        'museum',
        'Museum',
        '博物馆',
        'assets/foundation/museum.svg',
        'Where is the museum?',
        '博物馆在哪里？',
      ),
    ],
    activities: [
      picture(
        placesId,
        'station',
        ['library', 'station', 'museum'],
        '认出车站',
        '听听或看看目标词，选出对应的地点。',
        '车站有站台和列车。对照图片旁的中文地点名字。',
        '认出了 Station，它是车站。',
        '车站和其他地点的名字曾选混，可以再对照一次。',
      ),
      picture(
        placesId,
        'museum',
        ['museum', 'station', 'library'],
        '认出博物馆',
        '听听或看看目标词，选出对应的地点。',
        '博物馆有展柜和展品；图书馆有书架和书本。',
        '认出了 Museum，它是博物馆。',
        '博物馆和其他地点的名字曾选混，可以再对照一次。',
      ),
      pair(
        placesId,
        'station',
        ['library', 'museum', 'station'],
        '把问车站的句子配好',
        'Where is …? 是问在哪里。再对照句子末尾的地点名字。',
        '这句问的是车站在哪里。',
        '问车站的句子与其他地点问题曾配混，可以再配一次。',
      ),
      pair(
        placesId,
        'library',
        ['library', 'museum', 'station'],
        '把问图书馆的句子配好',
        '留意 Library 的意思，再找同一个地点的中文问题。',
        '这句问的是图书馆在哪里。',
        '问图书馆的句子与其他地点问题曾配混，可以再配一次。',
      ),
      pair(
        placesId,
        'museum',
        ['library', 'museum', 'station'],
        '把问博物馆的句子配好',
        '句子是在问一个地点的位置，不是在回答方向。',
        '这句问的是博物馆在哪里。',
        '问博物馆的句子与其他地点问题曾配混，可以再配一次。',
      ),
      use(
        placesId,
        'library',
        ['station', 'museum', 'library'],
        '向丹问图书馆的位置',
        '你想去图书馆。向志愿者丹选一句问它在哪里。',
        '先确定想去的地点，再找 Where is 开头的问题。',
        '你说清了想找图书馆，丹知道你要问哪个地点的位置。',
        '想找图书馆时曾问了其他地点，可以把地点名字用进问题再试一次。',
      ),
    ],
    bridge: {
      conversationId: 'directions',
      lessonIds: ['travel-1'],
      reason: '刚认过地点，向丹把去车站的路问清楚。',
    },
  },
  {
    id: pricesId,
    title: '认认四种价钱',
    subtitle: '看数字，再读游戏币价牌',
    description: '认识 5、8、10、12 的英文金额。Coins 是游戏中的币，不需要计算总价。',
    icon: 'search',
    minutes: 5,
    words: [
      word(
        pricesId,
        'five',
        'Five',
        '五（5）',
        'assets/foundation/number-5.svg',
        'Five coins.',
        '5 枚游戏币。',
      ),
      word(
        pricesId,
        'eight',
        'Eight',
        '八（8）',
        'assets/foundation/number-8.svg',
        'Eight coins.',
        '8 枚游戏币。',
      ),
      word(
        pricesId,
        'ten',
        'Ten',
        '十（10）',
        'assets/foundation/number-10.svg',
        'Ten coins.',
        '10 枚游戏币。',
      ),
      word(
        pricesId,
        'twelve',
        'Twelve',
        '十二（12）',
        'assets/foundation/number-12.svg',
        'Twelve coins.',
        '12 枚游戏币。',
      ),
    ],
    activities: [
      picture(
        pricesId,
        'five',
        ['eight', 'twelve', 'five'],
        '认出 5 的价牌',
        '听听或看看目标词，选出对应的游戏币价牌。',
        '对照词卡上的英文和大数字，不需要数小硬币。',
        '认出了 Five，它对应 5。',
        '5 和其他金额的名字曾选混，可以再对照价牌。',
      ),
      picture(
        pricesId,
        'twelve',
        ['five', 'twelve', 'ten'],
        '认出 12 的价牌',
        '听听或看看目标词，选出对应的游戏币价牌。',
        '12 的价牌上有两个数字；先对照已教过的英文名字。',
        '认出了 Twelve，它对应 12。',
        '12 和其他金额的名字曾选混，可以再对照价牌。',
      ),
      pair(
        pricesId,
        'five',
        ['twelve', 'five', 'eight'],
        '把 5 枚游戏币配好',
        'Coins 表示游戏币，句子前面的词说明金额。',
        'Five coins. 是 5 枚游戏币。',
        '5 枚游戏币的英文与其他金额曾配混，可以再配一次。',
      ),
      pair(
        pricesId,
        'eight',
        ['twelve', 'five', 'eight'],
        '把 8 枚游戏币配好',
        '留意 Eight，再对照相同数字的中文金额。',
        'Eight coins. 是 8 枚游戏币。',
        '8 枚游戏币的英文与其他金额曾配混，可以再配一次。',
      ),
      pair(
        pricesId,
        'twelve',
        ['twelve', 'five', 'eight'],
        '把 12 枚游戏币配好',
        '这次只要找到对应的金额，不需要比较预算或计算。',
        'Twelve coins. 是 12 枚游戏币。',
        '12 枚游戏币的英文与其他金额曾配混，可以再配一次。',
      ),
      use(
        pricesId,
        'ten',
        ['eight', 'ten', 'five'],
        '读出 10 的游戏币价牌',
        '价牌上写着 10 枚游戏币。选出对应的英文金额。',
        '对照 10 的词卡，再找同一金额的完整英文短句。',
        '你把 10 的价牌读成了 Ten coins.，金额对应上了。',
        '10 的价牌曾选成其他金额，可以再把数字和英文对应一次。',
      ),
    ],
    bridge: {
      conversationId: 'shop',
      lessonIds: ['daily-2'],
      reason: '刚认过四种价钱，再问价、选预算内的商品。',
    },
  },
]);

const packById = new Map(FOUNDATION_PACKS.map((pack) => [pack.id, pack]));

// Metadata binds saved choices to content IDs, independent of presentation order.
export const FOUNDATION_ACTIVITY_INFO = freezeTree(
  Object.fromEntries(
    FOUNDATION_PACKS.flatMap((pack) => {
      const phraseToWord = new Map(pack.words.map((item) => [item.phraseId, item]));
      const meaningToWord = new Map(pack.words.map((item) => [item.meaningId, item]));
      return pack.activities.map((activity) => {
        let optionIds;
        let correctOptionIds;
        let requiredWordIds;
        let requiredPhraseIds;
        if (activity.type === 'picture') {
          optionIds = [...activity.optionWordIds];
          correctOptionIds = [activity.targetWordId];
          requiredWordIds = [...new Set([activity.targetWordId, ...optionIds])];
          requiredPhraseIds = [];
        } else if (activity.type === 'pair') {
          optionIds = [...activity.optionMeaningIds];
          correctOptionIds = [activity.meaningId];
          const words = [
            phraseToWord.get(activity.phraseId),
            ...optionIds.map((id) => meaningToWord.get(id)),
          ];
          requiredWordIds = [...new Set(words.map((item) => item.id))];
          requiredPhraseIds = [...new Set(words.map((item) => item.phraseId))];
        } else {
          optionIds = [...activity.optionPhraseIds];
          correctOptionIds = [...activity.correctPhraseIds];
          requiredWordIds = optionIds.map((id) => phraseToWord.get(id).id);
          requiredPhraseIds = [...optionIds];
        }
        return [
          activity.id,
          { ...activity, packId: pack.id, optionIds, correctOptionIds, requiredWordIds, requiredPhraseIds },
        ];
      });
    }),
  ),
);

export function getFoundationPack(id) {
  return typeof id === 'string' ? (packById.get(id) ?? null) : null;
}

export function getFoundationActivity(id) {
  return typeof id === 'string' && Object.hasOwn(FOUNDATION_ACTIVITY_INFO, id)
    ? FOUNDATION_ACTIVITY_INFO[id]
    : null;
}

/** Pick a fixed three-item practice without changing the caller's target list. */
export function getFoundationPracticeActivityIds(packId, targetIds = []) {
  const pack = getFoundationPack(packId);
  if (!pack) return [];
  const requested = new Set(Array.isArray(targetIds) ? targetIds : []);
  const selected = new Set(
    pack.activities
      .filter((activity) => requested.has(activity.id))
      .slice(0, 2)
      .map((activity) => activity.id),
  );
  const defaultIds = [
    pack.activities[0].id,
    pack.activities[2].id,
    pack.activities[5].id,
    ...pack.activities.map((activity) => activity.id),
  ];
  for (const id of defaultIds) {
    if (selected.size >= 3) break;
    selected.add(id);
  }
  return pack.activities.filter((activity) => selected.has(activity.id)).map((activity) => activity.id);
}

/** Return the taught materials needed by targets and every available option. */
export function getFoundationMaterialIds(packId, activityIds) {
  const pack = getFoundationPack(packId);
  if (!pack) return { wordIds: [], phraseIds: [] };
  const requested = new Set(
    activityIds === undefined
      ? pack.activities.map((activity) => activity.id)
      : Array.isArray(activityIds)
        ? activityIds
        : [],
  );
  const words = new Set();
  const phrases = new Set();
  for (const activity of pack.activities) {
    if (!requested.has(activity.id)) continue;
    const info = FOUNDATION_ACTIVITY_INFO[activity.id];
    info.requiredWordIds.forEach((id) => words.add(id));
    info.requiredPhraseIds.forEach((id) => phrases.add(id));
  }
  return {
    wordIds: pack.words.filter((item) => words.has(item.id)).map((item) => item.id),
    phraseIds: pack.words.filter((item) => phrases.has(item.phraseId)).map((item) => item.phraseId),
  };
}
