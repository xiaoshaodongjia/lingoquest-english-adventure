const freezeTree = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
};
const copy = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));
const vocabulary = (english, translation) => ({ english, translation });

export const CONVERSATIONS = freezeTree([
  {
    id: 'cafe',
    title: '把这份订单说清楚',
    subtitle: '缺货、改点，再核对一次',
    icon: 'cup',
    minutes: 6,
    vocabulary: [
      vocabulary('Coffee · tea · water', '咖啡 · 茶 · 水'),
      vocabulary('A coffee, please.\nA tea, please.\nA water, please.', '请给我一杯咖啡 / 茶 / 水。'),
      vocabulary(
        "I'd like a sandwich, please.\nA sandwich, please.",
        '我想要一份三明治。两种礼貌请求都可以。',
      ),
      vocabulary("We're out of coffee.", '咖啡卖完了。听到这句，可以换一种饮料。'),
      vocabulary('For here?\nTo go, please.', '在这里吃吗？ / 请帮我打包带走。'),
      vocabulary("Is that right?\nYes, that's right.", '这样对吗？ / 对，没错。'),
      vocabulary('Tea, please.\nWater, please.', '请给我茶 / 水。也可以用来纠正饮料名字。'),
      vocabulary('Thanks!', '谢谢！'),
    ],
    variants: [
      { id: 'clear', title: '订单核对' },
      { id: 'mixup', title: '店员记错了一项' },
    ],
    roundIds: ['cafe-1', 'cafe-2', 'cafe-3', 'cafe-4', 'cafe-5'],
  },
  {
    id: 'directions',
    title: '把路问清楚再出发',
    subtitle: '听方向、找地标、走到车站',
    icon: 'compass',
    minutes: 6,
    vocabulary: [
      vocabulary('Station · library', '车站 · 图书馆。图书馆是路上的地标。'),
      vocabulary('Where is the station?', '车站在哪里？'),
      vocabulary('Left · right · straight', '左边 · 右边 · 直行'),
      vocabulary('Turn left.\nTurn right.\nGo straight.', '向左转。 / 向右转。 / 直走。'),
      vocabulary('Please say that again.', '请再说一遍。'),
      vocabulary('What does this word mean?', '这个词是什么意思？'),
      vocabulary("I don't understand this part.", '这一部分我没有明白。'),
      vocabulary("Yes, that's right.\nThanks!", '对，没错。 / 谢谢！'),
    ],
    variants: [
      { id: 'left-route', title: '从左边的图书馆经过' },
      { id: 'right-route', title: '从右边的图书馆经过' },
    ],
    roundIds: ['directions-1', 'directions-2', 'directions-3', 'directions-4', 'directions-5'],
  },
  {
    id: 'shop',
    title: '挑一件预算内的纪念品',
    subtitle: '问价、选数量、核对清单',
    icon: 'search',
    minutes: 6,
    vocabulary: [
      vocabulary('A cup · a T-shirt', '一个杯子 · 一件 T 恤'),
      vocabulary('How much is this?', '这个多少钱？'),
      vocabulary('One, please.\nTwo, please.', '请给我一个 / 两个。'),
      vocabulary('Five (5) · eight (8) · ten (10) · twelve (12)', '五 · 八 · 十 · 十二。本组只用这些金额。'),
      vocabulary(
        'Five coins.\nEight coins.\nTen coins.\nTwelve coins.',
        '五 / 八 / 十 / 十二枚游戏币。数字和中文会一起显示。',
      ),
      vocabulary(
        "I'd like a cup, please.\nA cup, please.\nA T-shirt, please.",
        '我想要一个杯子。 / 请给我一个杯子。 / 请给我一件 T 恤。',
      ),
      vocabulary('One cup, please.', '请给我一个杯子。核对数量时也可以这样说。'),
      vocabulary("Is that right?\nYes, that's right.\nThanks!", '这样对吗？ / 对，没错。 / 谢谢！'),
    ],
    variants: [
      { id: 'over-budget', title: '先看的商品超出预算' },
      { id: 'in-budget', title: '两件商品都在预算内' },
    ],
    roundIds: ['shop-1', 'shop-2', 'shop-3', 'shop-4', 'shop-5'],
  },
]);

const info = (title, reason, optionIds) => ({ title, reason, optionIds });
const roundInfo = {
  'cafe-1': info('点一杯饮料', '点单与问候混淆', ['coffee', 'tea', 'hello']),
  'cafe-2': info('缺货后改点', '仍选缺货的饮料', ['tea', 'water', 'coffee']),
  'cafe-3': info('加一份午餐', '饮料与午餐混淆', ['sandwich', 'short-sandwich', 'coffee']),
  'cafe-4': info('说明带走', '堂食与带走混淆', ['to-go', 'for-here', 'goodbye']),
  'cafe-5': info('核对订单', '复述与实际订单不符', [
    'confirm',
    'confirm-thanks',
    'correct-drink',
    'short-drink',
  ]),
  'directions-1': info('问目的地', '目的地混淆', ['station', 'library', 'goodbye']),
  'directions-2': info('把说明问清楚', '澄清与道别混淆', ['repeat', 'meaning', 'part', 'goodbye']),
  'directions-3': info('通过第一个路口', '第一段方向与图示不一致', ['left', 'right', 'straight']),
  'directions-4': info('继续找车站', '第二段方向与图示不一致', ['left', 'right', 'straight']),
  'directions-5': info('确认到达', '地标与目的地混淆', ['confirm', 'thanks', 'library']),
  'shop-1': info('询问价格', '问价与问候混淆', ['ask-price', 'hello', 'two']),
  'shop-2': info('说明数量', '数量与任务不符', ['one', 'two', 'coffee']),
  'shop-3': info('在预算内选择', '选择没有符合预算', ['cup', 'short-cup', 'shirt']),
  'shop-4': info('核对当前价格', '当前商品金额与核对不符', ['ask-price', 'right-price', 'old-price']),
  'shop-5': info('核对清单', '商品或数量与清单不符', ['confirm', 'confirm-thanks', 'one']),
};
export const CONVERSATION_ROUND_INFO = freezeTree(
  Object.fromEntries(
    Object.entries(roundInfo).map(([roundId, value]) => [
      roundId,
      { conversationId: roundId.split('-')[0], ...value },
    ]),
  ),
);

const findConversation = (id) => CONVERSATIONS.find((item) => item.id === id);
const drinkName = (id) => ({ coffee: '咖啡', tea: '茶', water: '水' })[id] || '茶';
const drinkEnglish = (id) => ({ coffee: 'coffee', tea: 'tea', water: 'water' })[id] || 'tea';
const directionName = (id) => ({ left: '左转', right: '右转', straight: '直走' })[id];
const directionEnglish = (id) => ({ left: 'Turn left.', right: 'Turn right.', straight: 'Go straight.' })[id];
const numberWord = (value) => ({ 5: 'Five', 8: 'Eight', 10: 'Ten', 12: 'Twelve' })[value] || String(value);
const response = (english, translation, speaker) => ({ english, translation, speaker });
function choice(id, text, translation, correct, feedback, patch = {}, npc = null, accepted = []) {
  return { id, text, translation, correct, feedback, patch, response: npc, accepted };
}
function round(id, speaker, context, prompt, english, translation, options, hint, extra = {}) {
  const correct = options.filter((option) => option.correct);
  return {
    id,
    speaker,
    context,
    prompt,
    english,
    translation,
    options,
    reference: correct[0]?.text || '',
    accepted: [...new Set(correct.flatMap((option) => [option.text, ...option.accepted]))],
    hint,
    ...extra,
  };
}

export function createConversationContext(id, variantId, mode = 'story') {
  const conversation = findConversation(id);
  const variant = variantId || conversation?.variants[0].id;
  if (!conversation?.variants.some((item) => item.id === variant) || !['story', 'practice'].includes(mode))
    return null;
  const base = { conversationId: id, variantId: variant, mode, confirmed: false };
  if (id === 'cafe')
    return {
      ...base,
      goal: '买一杯饮料和一份三明治，带走去车站。咖啡缺货后，茶或水都可以。',
      drink: mode === 'practice' ? 'tea' : 'coffee',
      food: mode === 'practice' ? 'sandwich' : null,
      takeout: mode === 'practice',
      drinkChanged: false,
      receiptCorrected: false,
    };
  if (id === 'directions')
    return {
      ...base,
      goal: '沿着丹给的方向，经过图书馆，到达车站。没明白时可以用英语问清楚。',
      firstTurn: variant === 'left-route' ? 'left' : 'right',
      secondTurn: variant === 'left-route' ? 'straight' : 'left',
      clarification: null,
      position: 'start',
      firstTurnDone: false,
      secondTurnDone: false,
    };
  return {
    ...base,
    goal: '买一件纪念品，预算是 10 枚游戏币。数量和金额会配数字与中文。',
    budget: 10,
    product: mode === 'practice' && variant === 'over-budget' ? 'cup' : 'shirt',
    quantity: 1,
    quantityConfirmed: mode === 'practice',
    budgetResolved: mode === 'practice',
    priceConfirmed: false,
    receiptCorrected: false,
    productChanged: false,
    previousPrice: null,
  };
}

function cafeRound(id, variantId, roundId, context) {
  const speaker = '店员艾米';
  const npc = (english, chinese) => response(english, chinese, speaker);
  const currentDrink = drinkEnglish(context.drink);
  const currentName = drinkName(context.drink);
  if (roundId === 'cafe-1')
    return round(
      roundId,
      speaker,
      '你先想买一杯咖啡，再加一份午餐，带走去车站。',
      '先向艾米点一杯咖啡。',
      'Hello! What would you like?',
      '你好！你想要什么？',
      [
        choice(
          'coffee',
          'A coffee, please.',
          '请给我一杯咖啡。',
          true,
          '艾米记下了咖啡，接着会告诉你现在有什么。',
          { drink: 'coffee' },
          npc('Let me check the coffee.', '我看看现在还有没有咖啡。'),
          ["I'd like a coffee, please."],
        ),
        choice(
          'tea',
          'A tea, please.',
          '请给我一杯茶。',
          false,
          '这次的初始偏好是咖啡。等店员确认供应后，才能决定是否改点。',
        ),
        choice(
          'hello',
          'Hello!',
          '你好！',
          false,
          '问候很友好。艾米还需要知道你想喝什么，可以接着说一杯咖啡。',
        ),
      ],
      '想点咖啡，可以把 coffee 放进 A …, please. 这个请求句。',
    );
  if (roundId === 'cafe-2')
    return round(
      roundId,
      speaker,
      '咖啡卖完了。你可以改喝茶或水，两种都还可以买到。',
      '选一种有供应的饮料，改一下订单。',
      "We're out of coffee. Tea or water?",
      '咖啡卖完了。茶还是水？',
      [
        choice(
          'tea',
          'A tea, please.',
          '请给我一杯茶。',
          true,
          '改成了茶。接下来的订单会保留这个选择。',
          { drink: 'tea', drinkChanged: true },
          npc('Tea. Anything to eat?', '茶。还想吃点什么？'),
          ['Tea, please.', "I'd like a tea, please."],
        ),
        choice(
          'water',
          'A water, please.',
          '请给我一杯水。',
          true,
          '也可以改喝水。艾米已经把饮料改好了。',
          { drink: 'water', drinkChanged: true },
          npc('Water. Anything to eat?', '水。还想吃点什么？'),
          ['Water, please.', "I'd like water, please."],
        ),
        choice(
          'coffee',
          'A coffee, please.',
          '请给我一杯咖啡。',
          false,
          '咖啡现在没有供应。茶和水都是可用的替代品。',
        ),
      ],
      'Tea 是茶，water 是水。这次两种都可以，不必猜某一个固定答案。',
    );
  if (roundId === 'cafe-3')
    return round(
      roundId,
      speaker,
      `${currentName}已经记在订单里。你还想买一份三明治。`,
      '再向艾米请求一份三明治。',
      'Anything to eat?',
      '还想吃点什么？',
      [
        choice(
          'sandwich',
          "I'd like a sandwich, please.",
          '我想要一份三明治。',
          true,
          '把三明治加进订单了。',
          { food: 'sandwich' },
          npc(
            `A sandwich and ${currentDrink}. For here or to go?`,
            `一份三明治和${currentName}。在这里吃还是带走？`,
          ),
        ),
        choice(
          'short-sandwich',
          'A sandwich, please.',
          '请给我一份三明治。',
          true,
          '简短的礼貌请求也可以，三明治已经加好了。',
          { food: 'sandwich' },
          npc(
            `A sandwich and ${currentDrink}. For here or to go?`,
            `一份三明治和${currentName}。在这里吃还是带走？`,
          ),
        ),
        choice(
          'coffee',
          'A coffee, please.',
          '请给我一杯咖啡。',
          false,
          '饮料已经选好了，这轮要加的是午餐。Sandwich 是三明治。',
        ),
      ],
      "Sandwich 是三明治。可以用 A …, please.，也可以用 I'd like …, please.。",
    );
  if (roundId === 'cafe-4')
    return round(
      roundId,
      speaker,
      `订单里有${currentName}和一份三明治，你准备带走去车站。`,
      '说明这份订单要带走。',
      'For here or to go?',
      '在这里吃，还是带走？',
      [
        choice(
          'to-go',
          'To go, please.',
          '请帮我打包带走。',
          true,
          '艾米拿出了纸袋，接着核对订单。',
          { takeout: true },
          npc('To go. Let me check your order.', '带走。我再核对一下你的订单。'),
          ['To go.'],
        ),
        choice(
          'for-here',
          'For here.',
          '在这里吃。',
          false,
          '这次准备去车站，要带走。To go 才是对应的用餐方式。',
        ),
        choice('goodbye', 'Goodbye!', '再见！', false, '还没有核对完订单，先告诉艾米要带走，再道别。'),
      ],
      'To go 表示带走；for here 表示在这里吃。',
    );
  const wrongDrink = currentDrink === 'water' ? 'tea' : 'water';
  const saidDrink = variantId === 'mixup' ? wrongDrink : currentDrink;
  const mixed = variantId === 'mixup';
  const corrected = npc(
    `${currentDrink[0].toUpperCase() + currentDrink.slice(1)}, a sandwich, to go. Thanks!`,
    `${currentName}、一份三明治，带走。已经按你的选择记好了，谢谢！`,
  );
  return round(
    roundId,
    speaker,
    `你的选择是${currentName}、一份三明治、带走。${mixed ? '艾米把饮料名字说错了，需要你纠正。' : '艾米把订单复述给你，看看有没有遗漏。'}`,
    mixed ? `饮料记错了，请把${currentName}说清楚。` : '订单正确，确认一下，也可以说谢谢。',
    `${saidDrink[0].toUpperCase() + saidDrink.slice(1)}, a sandwich, to go. Is that right?`,
    `${drinkName(saidDrink)}、一份三明治，带走。这样对吗？`,
    [
      choice(
        'confirm',
        "Yes, that's right.",
        '对，没错。',
        !mixed,
        mixed
          ? `艾米说的是${drinkName(saidDrink)}，而你选的是${currentName}。这次需要纠正饮料。`
          : '确认好了，订单和你的选择一致。',
        { confirmed: true },
        corrected,
      ),
      choice(
        'confirm-thanks',
        "Yes, that's right. Thanks!",
        '对，没错。谢谢！',
        !mixed,
        mixed ? '先纠正记错的饮料，再确认订单。' : '确认和感谢都说清楚了。',
        { confirmed: true },
        corrected,
      ),
      choice(
        'correct-drink',
        `A ${currentDrink}, please.`,
        `请给我一杯${currentName}。`,
        mixed,
        mixed ? `把饮料纠正为${currentName}了。` : '这轮订单已经正确，可以确认整份订单，不用再重下饮料单。',
        { confirmed: true, receiptCorrected: mixed },
        corrected,
      ),
      choice(
        'short-drink',
        `${currentDrink[0].toUpperCase() + currentDrink.slice(1)}, please.`,
        `请给我${currentName}。`,
        mixed,
        mixed ? '简短纠正也可以，艾米已经改好饮料。' : '订单里已经是你要的饮料，这轮可以直接确认。',
        { confirmed: true, receiptCorrected: mixed },
        corrected,
      ),
    ],
    mixed
      ? `记错的是饮料。用 ${currentDrink} 加 please，就能把这一项说清楚。`
      : "Yes, that's right. 表示对，没错。Thanks 表示谢谢。",
    {
      receipt: {
        title: '你刚才的订单',
        items: [
          { label: '饮料', value: currentName },
          { label: '午餐', value: '三明治' },
          { label: '用餐方式', value: '带走' },
        ],
      },
    },
  );
}

function directionMap(context, stage) {
  const left = context.firstTurn === 'left';
  const library = { x: left ? 60 : 170, y: 150, label: '图书馆', english: 'Library' };
  const station = { x: left ? 15 : 170, y: left ? 150 : 45, label: '车站', english: 'Station' };
  const start = { x: 110, y: 220, label: '起点', english: 'Start' };
  const junction = { x: 110, y: 150, label: '路口', english: '' };
  const player = stage <= 1 ? start : stage <= 3 ? junction : stage === 4 ? library : station;
  return {
    label: '从起点经过图书馆到车站的简图',
    width: 230,
    height: 255,
    start,
    junction,
    library,
    station,
    player,
    roads: [
      [
        [20, 150],
        [210, 150],
      ],
      [
        [110, 220],
        [110, 150],
      ],
      [
        [170, 150],
        [170, 45],
      ],
    ],
    travelled:
      stage <= 1
        ? []
        : stage <= 3
          ? [
              [110, 220],
              [110, 150],
            ]
          : stage === 4
            ? [
                [110, 220],
                [110, 150],
                [library.x, library.y],
              ]
            : [
                [110, 220],
                [110, 150],
                [library.x, library.y],
                [station.x, station.y],
              ],
  };
}

function directionsRound(id, variantId, roundId, context, mode) {
  const speaker = '志愿者丹';
  const npc = (english, chinese) => response(english, chinese, speaker);
  const first = directionEnglish(context.firstTurn);
  const second = directionEnglish(context.secondTurn);
  const stage = Number(roundId.split('-').at(-1));
  const map = directionMap(context, stage);
  if (roundId === 'directions-1')
    return round(
      roundId,
      speaker,
      '你从街角出发，想去车站。图书馆只是途中的地标。',
      '向丹问车站在哪里。',
      'Hello! Where would you like to go?',
      '你好！你想去哪里？',
      [
        choice(
          'station',
          'Where is the station?',
          '车站在哪里？',
          true,
          '丹开始介绍去车站的路线。',
          { position: 'junction' },
          npc(`Go straight. ${first}`, `先直走。然后${directionName(context.firstTurn)}。`),
          ['Where is the station, please?'],
        ),
        choice(
          'library',
          'Where is the library?',
          '图书馆在哪里？',
          false,
          '图书馆是路上的地标，任务的终点是 station，也就是车站。',
        ),
        choice('goodbye', 'Goodbye!', '再见！', false, '还没问到路线，先说清楚要去车站。'),
      ],
      '把 station 放在 Where is the …? 里，询问车站的位置。',
      { map },
    );
  if (roundId === 'directions-2')
    return round(
      roundId,
      speaker,
      '丹给了方向，你还想把说明问清楚。请求重复、问词义或指出没明白的部分，都可以。',
      '选一种合适的澄清方式。',
      `Go straight. ${first} Then ${second.toLowerCase()}`,
      `先直走，再${directionName(context.firstTurn)}，接着${directionName(context.secondTurn)}。`,
      [
        choice(
          'repeat',
          'Please say that again.',
          '请再说一遍。',
          true,
          '用英语请求重复是正常交流，丹会再说一次。',
          { clarification: 'repeat', position: 'junction' },
          npc(`Go straight. ${first}`, `我再说一遍：先直走，然后${directionName(context.firstTurn)}。`),
        ),
        choice(
          'meaning',
          'What does this word mean?',
          '这个词是什么意思？',
          true,
          '也可以问方向词的意思，丹会指着箭头解释。',
          { clarification: 'meaning', position: 'junction' },
          npc(
            `${context.firstTurn[0].toUpperCase() + context.firstTurn.slice(1)} is this way. ${first}`,
            `${context.firstTurn} 是${context.firstTurn === 'left' ? '左边' : '右边'}。这里要${directionName(context.firstTurn)}。`,
          ),
        ),
        choice(
          'part',
          "I don't understand this part.",
          '这一部分我没有明白。',
          true,
          '指出没明白的部分也可以，丹把路线拆成两段。',
          { clarification: 'part', position: 'junction' },
          npc(
            `First, go straight. Then, ${first.toLowerCase()}`,
            `先直走到路口；接下来只看这一段：${directionName(context.firstTurn)}。`,
          ),
        ),
        choice(
          'goodbye',
          'Goodbye!',
          '再见！',
          false,
          '这次需要问清楚路线。Goodbye 是道别，没有提出需要解释的地方。',
        ),
      ],
      '三种求助都可以。可以请求重复、问词义，也可以指出不理解的部分。',
      { map },
    );
  if (roundId === 'directions-3' || roundId === 'directions-4') {
    const isFirst = roundId === 'directions-3';
    const target = isFirst ? context.firstTurn : context.secondTurn;
    const note =
      context.clarification === 'meaning'
        ? '刚才已经解释过方向词，现在对照箭头。'
        : context.clarification === 'part'
          ? '丹把路线拆开了，这次只看眼前一段。'
          : '可以再次点朗读，也可以看中文说明。';
    return round(
      roundId,
      speaker,
      `${isFirst ? '你来到第一个路口，要先走到图书馆。' : '已经经过图书馆，继续走到车站。'}${note}`,
      `${isFirst ? '第一个路口' : '接下来这一段'}该怎么走？`,
      directionEnglish(target),
      `${directionName(target)}。`,
      ['left', 'right', 'straight'].map((direction) =>
        choice(
          direction,
          directionEnglish(direction),
          `${directionName(direction)}。`,
          direction === target,
          direction === target
            ? `${directionName(target)}，和丹的指令对应上了。`
            : `这条路不符合当前指令。丹说的是${directionName(target)}，你还在原路口，可以再试。`,
          isFirst
            ? { firstTurnDone: true, position: 'library' }
            : { secondTurnDone: true, position: 'station' },
          npc(
            isFirst
              ? `${directionEnglish(context.secondTurn)} The station is ahead.`
              : "You're at the station!",
            isFirst ? `接下来${directionName(context.secondTurn)}，就能到车站。` : '你已经到车站了！',
          ),
          direction === 'straight'
            ? ['Straight.', 'Go straight, please.']
            : [`${direction[0].toUpperCase() + direction.slice(1)}.`, `Turn ${direction}, please.`],
        ),
      ),
      `Left 是左边，right 是右边，straight 是直行。这一段要${directionName(target)}。`,
      {
        map,
        clarifications: [
          {
            id: 'repeat',
            text: 'Please say that again.',
            translation: '请再说一遍。',
            patch: { clarification: 'repeat' },
            response: npc(directionEnglish(target), `我再说一遍：这一段要${directionName(target)}。`),
          },
          {
            id: 'meaning',
            text: 'What does this word mean?',
            translation: '这个词是什么意思？',
            patch: { clarification: 'meaning' },
            response: npc(
              `${target[0].toUpperCase() + target.slice(1)} is this way. ${directionEnglish(target)}`,
              `${target} 表示${directionName(target)}，可以对照箭头再选。`,
            ),
          },
          {
            id: 'part',
            text: "I don't understand this part.",
            translation: '这一部分我没有明白。',
            patch: { clarification: 'part' },
            response: npc(
              `For this part, ${directionEnglish(target).toLowerCase()}`,
              `只看眼前这一段：${directionName(target)}。走过它后我们再看下一段。`,
            ),
          },
        ],
      },
    );
  }
  return round(
    roundId,
    speaker,
    mode === 'practice'
      ? '专项练习省略的路段由情境承接。现在到了车站，再确认目的地。'
      : '按两段方向走完，你看到了车站。图书馆是刚才经过的地标。',
    '确认到达，也可以感谢丹。',
    'This is the station. Is that right?',
    '这里是车站。你要到这里，对吗？',
    [
      choice(
        'confirm',
        "Yes, that's right.",
        '对，没错。',
        true,
        '确认了目的地，丹知道你已经找到车站。',
        { confirmed: true, position: 'station' },
        npc('Enjoy your trip!', '祝你旅途愉快！'),
        ["Yes, that's right. Thanks!"],
      ),
      choice(
        'thanks',
        'Thanks!',
        '谢谢！',
        true,
        '到达后感谢帮你指路的人，也很自然。',
        { confirmed: true, position: 'station' },
        npc("You're welcome!", '不客气！'),
      ),
      choice(
        'library',
        'Where is the library?',
        '图书馆在哪里？',
        false,
        '这次要去车站，图书馆是途中的地标。可以确认目的地并感谢丹。',
      ),
    ],
    "Station 是车站。到了正确地点，可以用 Yes, that's right. 或 Thanks!。",
    { map },
  );
}

function productInfo(context) {
  return context.product === 'cup'
    ? { label: '杯子', english: 'cup', price: 5 }
    : { label: 'T 恤', english: 'T-shirt', price: context.variantId === 'over-budget' ? 12 : 8 };
}
function shopRound(id, variantId, roundId, context) {
  const speaker = '店主本';
  const npc = (english, chinese) => response(english, chinese, speaker);
  const product = productInfo(context);
  const shirtPrice = variantId === 'over-budget' ? 12 : 8;
  const receipt = {
    title: '本次购物条件',
    items: [
      { label: '预算', value: '10 枚游戏币' },
      { label: '商品', value: product.label },
      { label: '数量', value: `${context.quantity} 件` },
      { label: '单价 / 总价', value: `${product.price} / ${product.price * context.quantity} 枚游戏币` },
    ],
  };
  if (roundId === 'shop-1')
    return round(
      roundId,
      speaker,
      `你想买一件纪念品，预算为 10 枚游戏币。先看一件${product.label}。`,
      '先问清楚这件商品的价格。',
      'Hello! Can I help you?',
      '你好！需要帮忙吗？',
      [
        choice(
          'ask-price',
          'How much is this?',
          '这个多少钱？',
          true,
          `本告诉你：${product.label}是 ${product.price} 枚游戏币。`,
          { product: context.product },
          npc(`It's ${numberWord(product.price).toLowerCase()} coins.`, `这件是 ${product.price} 枚游戏币。`),
        ),
        choice(
          'hello',
          'Hello!',
          '你好！',
          false,
          '问候之后还需要问价格。How much is this? 才是在问这件商品多少钱。',
        ),
        choice('two', 'Two, please.', '请给我两个。', false, '先把价格问清楚，之后还有说明数量的一轮。'),
      ],
      'How much is this? 是询问眼前这件商品的价格。',
      { receipt },
    );
  if (roundId === 'shop-2')
    return round(
      roundId,
      speaker,
      `当前看的${product.label}是 ${product.price} 枚游戏币一件。任务只需要买一件。`,
      '说明你要买一件。',
      'One or two?',
      '一个还是两个？',
      [
        choice(
          'one',
          'One, please.',
          '请给我一个。',
          true,
          `数量选好：一件。总价显示为 ${product.price} 枚游戏币，不需要心算。`,
          { quantity: 1, quantityConfirmed: true },
          npc(
            `One. That's ${numberWord(product.price).toLowerCase()} coins.`,
            `一件，总价是 ${product.price} 枚游戏币。`,
          ),
          ['One.', '1, please.'],
        ),
        choice(
          'two',
          'Two, please.',
          '请给我两个。',
          false,
          `Two 是两个：2 件 × ${product.price} 枚 = ${product.price * 2} 枚游戏币。任务只买一件，这次用 one。`,
        ),
        choice(
          'coffee',
          'A coffee, please.',
          '请给我一杯咖啡。',
          false,
          '现在买的是纪念品，这轮问的是数量。One 表示一件。',
        ),
      ],
      'One 是一个，two 是两个。这次只需要一件。',
      { receipt },
    );
  if (roundId === 'shop-3') {
    const shirtAllowed = shirtPrice <= context.budget;
    return round(
      roundId,
      speaker,
      `预算 10 枚游戏币，T 恤 ${shirtPrice} 枚，杯子 5 枚。${shirtAllowed ? '两件商品的单件价格都在预算内，可以选择喜欢的一件。' : 'T 恤超出预算，杯子在预算内。可以换一个杯子。'}`,
      shirtAllowed ? '选一件预算内的纪念品。' : '换一件预算内的纪念品。',
      `The T-shirt is ${numberWord(shirtPrice).toLowerCase()} coins. A cup is five coins.`,
      `T 恤 ${shirtPrice} 枚游戏币，杯子 5 枚游戏币。`,
      [
        choice(
          'cup',
          "I'd like a cup, please.",
          '我想要一个杯子。',
          true,
          '选了杯子，总价 5 枚游戏币，在预算内。',
          {
            product: 'cup',
            budgetResolved: true,
            productChanged: context.product !== 'cup',
            previousPrice: product.price,
          },
          npc('A cup. Five coins.', '一个杯子，5 枚游戏币。'),
        ),
        choice(
          'short-cup',
          'A cup, please.',
          '请给我一个杯子。',
          true,
          '简短请求也可以，杯子是 5 枚游戏币。',
          {
            product: 'cup',
            budgetResolved: true,
            productChanged: context.product !== 'cup',
            previousPrice: product.price,
          },
          npc('A cup. Five coins.', '一个杯子，5 枚游戏币。'),
        ),
        choice(
          'shirt',
          'A T-shirt, please.',
          '请给我一件 T 恤。',
          shirtAllowed,
          shirtAllowed
            ? `也可以保留 T 恤，它的 ${shirtPrice} 枚价格没有超出预算。`
            : 'T 恤是 12 枚，超过 10 枚预算。可以改选 5 枚的杯子。',
          {
            product: 'shirt',
            budgetResolved: true,
            productChanged: context.product !== 'shirt',
            previousPrice: product.price,
          },
          npc(`A T-shirt. ${numberWord(shirtPrice)} coins.`, `一件 T 恤，${shirtPrice} 枚游戏币。`),
        ),
      ],
      `对照数字：预算是 10，杯子是 5，T 恤是 ${shirtPrice}。不需要自己计算复杂总价。`,
      {
        receipt,
        priceList: [
          { label: 'T 恤', price: shirtPrice },
          { label: '杯子', price: 5 },
        ],
      },
    );
  }
  if (roundId === 'shop-4') {
    const oldPrice =
      context.productChanged && context.previousPrice !== product.price ? context.previousPrice : 12;
    return round(
      roundId,
      speaker,
      `现在选的是${product.label}，一件的价格为 ${product.price} 枚游戏币。${context.productChanged ? '商品已经更换，要核对它的当前价格。' : '你保留了这件商品，接着核对它的当前价格。'}`,
      '问清或对照当前商品的价格。',
      `${numberWord(product.price)} coins for one ${product.english}.`,
      `一个${product.label}，${product.price} 枚游戏币。`,
      [
        choice(
          'ask-price',
          'How much is this?',
          '这个多少钱？',
          true,
          '再问一次也可以，本会确认当前商品的价格。',
          { priceConfirmed: true },
          npc(
            `It's ${numberWord(product.price).toLowerCase()} coins.`,
            `当前商品是 ${product.price} 枚游戏币。`,
          ),
        ),
        choice(
          'right-price',
          `${numberWord(product.price)} coins.`,
          `${product.price} 枚游戏币。`,
          true,
          '你对上了当前商品的价格。',
          { priceConfirmed: true },
          npc('Yes. Let me check the order.', '对，我再核对一下清单。'),
          [`${product.price} coins.`, String(product.price)],
        ),
        choice(
          'old-price',
          `${numberWord(oldPrice)} coins.`,
          `${oldPrice} 枚游戏币。`,
          false,
          `当前${product.label}是 ${product.price} 枚游戏币，不是 ${oldPrice} 枚。可以看数字或再听一次。`,
        ),
      ],
      `当前商品是${product.label}，价格是 ${product.price}。可以再次问价，也可以读出这笔金额。`,
      { receipt },
    );
  }
  const mixed = variantId === 'over-budget';
  const statedQuantity = mixed ? 2 : context.quantity;
  const statedTotal = product.price * statedQuantity;
  const final = npc(
    `One ${product.english}. ${numberWord(product.price)} coins. Thanks!`,
    `一件${product.label}，${product.price} 枚游戏币。已经核对好了，谢谢！`,
  );
  return round(
    roundId,
    speaker,
    `你要买一件${product.label}，总价 ${product.price}。${mixed ? '本把数量说成了两件，需要你纠正。' : '本把当前商品和总价复述给你。'}`,
    mixed ? '数量记错了，说明只需要一件。' : '清单正确，确认这件纪念品。',
    `${statedQuantity === 1 ? 'One' : 'Two'} ${product.english}${statedQuantity === 2 ? 's' : ''}. ${numberWord(statedTotal)} coins. Is that right?`,
    `${statedQuantity} 件${product.label}，${statedTotal} 枚游戏币。这样对吗？`,
    [
      choice(
        'confirm',
        "Yes, that's right.",
        '对，没错。',
        !mixed,
        mixed ? '清单说了两件，但你只需要一件。用 one 纠正数量。' : '商品、数量和价格都确认好了。',
        { confirmed: true },
        final,
      ),
      choice(
        'confirm-thanks',
        "Yes, that's right. Thanks!",
        '对，没错。谢谢！',
        !mixed,
        mixed ? '先把数量纠正为一件，再确认。' : '确认和感谢都说清楚了。',
        { confirmed: true },
        final,
      ),
      choice(
        'one',
        'One, please.',
        '请给我一件。',
        mixed,
        mixed ? '纠正为一件，清单和总价已经改好了。' : '现在清单已经是一件，可以确认整份清单。',
        { confirmed: true, quantity: 1, receiptCorrected: mixed },
        final,
        ['One cup, please.', '1, please.'],
      ),
    ],
    mixed
      ? 'One 表示一件；two 表示两件。这次要把两件改为一件。'
      : "清单正确，可以用 Yes, that's right.，也可以加上 Thanks!。",
    { receipt },
  );
}

export function resolveConversationRound(id, variantId, roundId, context, { mode } = {}) {
  const conversation = findConversation(id);
  const base = createConversationContext(id, variantId, mode || context?.mode || 'story');
  if (!base || !conversation.roundIds.includes(roundId)) return null;
  const current = {
    ...base,
    ...copy(context || {}),
    conversationId: id,
    variantId: base.variantId,
    mode: base.mode,
  };
  if (id === 'cafe') return cafeRound(id, base.variantId, roundId, current);
  if (id === 'directions') return directionsRound(id, base.variantId, roundId, current, base.mode);
  return shopRound(id, base.variantId, roundId, current);
}

export function applyConversationChoice(context, currentRound, optionId) {
  const next = copy(context || {});
  const option = currentRound?.options?.find((item) => item.id === optionId);
  return option?.correct ? { ...next, ...copy(option.patch || {}) } : next;
}

export function getConversationResult(id, variantId, context) {
  const base = createConversationContext(id, variantId, context?.mode || 'story');
  if (!base) return null;
  const current = { ...base, ...copy(context || {}) };
  if (id === 'cafe')
    return {
      title: '订单说清楚了',
      summary: `${drinkName(current.drink)}、一份三明治，带走去车站。${current.receiptCorrected ? '你还纠正了店员记错的饮料。' : ''}`,
      english: `${drinkEnglish(current.drink)[0].toUpperCase() + drinkEnglish(current.drink).slice(1)}, a sandwich, to go.`,
      translation: `${drinkName(current.drink)}、一份三明治，带走。`,
    };
  if (id === 'directions')
    return {
      title: '把方向问清楚了',
      summary: `这条路线先${directionName(current.firstTurn)}，再${directionName(current.secondTurn)}，经过图书馆到车站。${current.clarification ? '你也用英语问清了路线说明。' : ''}`,
      english: `${directionEnglish(current.firstTurn)} ${directionEnglish(current.secondTurn)}`,
      translation: `先${directionName(current.firstTurn)}，再${directionName(current.secondTurn)}。`,
    };
  const product = productInfo(current);
  return {
    title: '纪念品和清单核对好了',
    summary: `一件${product.label}，${product.price} 枚游戏币，在 10 枚预算内。${current.receiptCorrected ? '你还把记错的数量改成了一件。' : ''}`,
    english: `One ${product.english}. ${numberWord(product.price)} coins.`,
    translation: `一件${product.label}，${product.price} 枚游戏币。`,
  };
}

export function getPracticeRoundIds(id, targetRoundIds = []) {
  const conversation = findConversation(id);
  if (!conversation) return [];
  const targets = [...new Set(Array.isArray(targetRoundIds) ? targetRoundIds : [])]
    .filter((roundId) => conversation.roundIds.includes(roundId))
    .slice(0, 2);
  const preferred = targets.length ? targets : [conversation.roundIds[1]];
  const selected = new Set(preferred);
  for (const roundId of [conversation.roundIds[0], conversation.roundIds.at(-1), ...conversation.roundIds]) {
    if (selected.size >= 3) break;
    selected.add(roundId);
  }
  return conversation.roundIds.filter((roundId) => selected.has(roundId));
}
