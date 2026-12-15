/* 题型出处见 materials/grade-2/semester-1/math/math-assessment/README.md。 */
((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-seating-scenario.js'), require('./math-assessment-variants.js'), require('./math-practice-constraints.js'));
  } else root.MathAssessmentBank = factory(root.MathSeatingScenario, root.MathAssessmentVariants, root.MathPracticeConstraints);
})(globalThis, (seating, variants, constraints) => {
  'use strict';

  const calculations = '计算';
  const problems = '解决问题';
  const geometry = '测量与图形';
  const time = '认识时间';
  const reasoning = '搭配与观察';
  const typeList = [];
  const questions = new Map();
  const range = (start, end) => Array.from({ length: end - start + 1 }, (_, index) => start + index);
  const numbers = (indexes, build) => indexes.flatMap((value, index) => build(value, index));
  const input = (label, expected) => ({ label, expected });
  const result = (prompt, expected, explanation, extra = {}) => ({
    prompt, fields: [input('得数', expected)], explanation, ...extra
  });
  const answer = (prompt, expected, unit, explanation, extra = {}) =>
    result(prompt, expected, explanation, { fields: [input(`答案（${unit}）`, expected)], ...extra });
  const choice = (prompt, options, expected, explanation, extra = {}) =>
    result(prompt, expected, explanation, { fields: [{ ...input('选择答案', expected), options }], ...extra });
  const clockText = (hour, minute) => `${hour} 时 ${minute} 分`;

  function register(id, title, group, variants) {
    const ids = variants.map(([parameters, item]) => {
      const questionId = `${id}:${parameters.join('-')}`;
      if (questions.has(questionId)) throw new Error(`题目 ID 重复 ${questionId}`);
      questions.set(questionId, { ...item, id: questionId, typeId: id });
      return questionId;
    });
    typeList.push({ id, title, group, ids });
  }

  const twoDigitPairs = numbers(range(12, 89), a => range(11, 89).map(b => [a, b]));
  register('carry', '两位数进位加法', calculations, twoDigitPairs
    .filter(([a, b]) => a <= b && a + b <= 100 && a % 10 + b % 10 >= 10)
    .map(([a, b]) => [[a, b], result(`${a} ＋ ${b} ＝`, a + b,
      `个位相加得 ${a % 10 + b % 10}，向十位进 1。${a} ＋ ${b} ＝ ${a + b}。`, { notation: true })]));
  register('borrow', '两位数退位减法', calculations, twoDigitPairs
    .filter(([a, b]) => a > b && a % 10 < b % 10)
    .map(([a, b]) => [[a, b], result(`${a} － ${b} ＝`, a - b,
      `个位 ${a % 10} 不够减 ${b % 10}，从十位退 1。${a} － ${b} ＝ ${a - b}。`, { notation: true })]));

  register('same-add-sub', '连加与连减', calculations, numbers(range(12, 25), a => range(12, 25).flatMap(b => {
    const c = a + b % 6;
    const total = a + b + c;
    return [
      [['add', a, b], result(`${a} ＋ ${b} ＋ ${c} ＝`, total,
        `先算 ${a} ＋ ${b} ＝ ${a + b}，再加 ${c} 得 ${total}。`, { form: 'add' })],
      [['sub', a, b], result(`${total} － ${a} － ${b} ＝`, c,
        `先算 ${total} － ${a} ＝ ${b + c}，再减 ${b} 得 ${c}。`, { form: 'sub' })]
    ];
  })));
  register('mixed-add-sub', '加减混合计算', calculations, numbers(range(31, 47), a => range(12, 20).flatMap(b => {
    const c = b + 3;
    return [
      [['plus', a, b], result(`${a} ＋ ${b} － ${c} ＝`, a + b - c,
        `先算 ${a} ＋ ${b} ＝ ${a + b}，再减 ${c} 得 ${a + b - c}。`, { form: 'plus' })],
      [['minus', a, b], result(`${a} － ${b} ＋ ${c} ＝`, a - b + c,
        `先算 ${a} － ${b} ＝ ${a - b}，再加 ${c} 得 ${a - b + c}。`, { form: 'minus' })]
    ];
  })));

  const factors = numbers(range(2, 9), a => range(2, 9).map(b => [a, b]));
  register('product', '表内乘法', calculations, factors.filter(([a, b]) => a <= b).map(([a, b]) =>
    [[a, b], result(`${a} × ${b} ＝`, a * b, `${a} 个 ${b} 相加的和是 ${a * b}。`)]));
  register('missing-factor', '按口诀补乘数', calculations, factors.map(([a, b]) => {
    const total = a * b;
    const prompt = (a + b) % 2 ? `${a} × □ ＝ ${total}` : `□ × ${a} ＝ ${total}`;
    return [[a, b], result(prompt, b, `${a} × ${b} ＝ ${total}，方框里填 ${b}。`, {
      fields: [input('方框里的数', b)]
    })];
  }));
  register('quotient', '表内除法', calculations, factors.map(([a, b]) =>
    [[a, b], result(`${a * b} ÷ ${a} ＝`, b, `因为 ${a} × ${b} ＝ ${a * b}，所以商是 ${b}。`)]));
  register('order', '乘加与乘减的顺序', calculations, factors.flatMap(([a, b]) => {
    const c = Math.min(7, a * b - 1);
    const total = a * b;
    return [
      [['plus', a, b], result(`${c} ＋ ${a} × ${b} ＝`, c + total,
        `先算 ${a} × ${b} ＝ ${total}，再算 ${c} ＋ ${total} ＝ ${c + total}。`, {
          form: 'plus', fields: [input('第一步的得数', total), input('最后的得数', c + total)]
        })],
      [['minus', a, b], result(`${a} × ${b} － ${c} ＝`, total - c,
        `先算 ${a} × ${b} ＝ ${total}，再算 ${total} － ${c} ＝ ${total - c}。`, {
          form: 'minus', fields: [input('第一步的得数', total), input('最后的得数', total - c)]
        })]
    ];
  }));
  register('parentheses', '有小括号的加减', calculations, numbers(range(41, 58), a => range(12, 20).map(b => {
    const c = 23 - b % 7;
    return [[a, b], result(`${a} －（${b} ＋ ${c}）＝`, a - b - c,
      `先算括号里的 ${b} ＋ ${c} ＝ ${b + c}，再算 ${a} － ${b + c} ＝ ${a - b - c}。`, {
        fields: [input('第一步的得数', b + c), input('最后的得数', a - b - c)]
      })];
  })));

  register('array', '看图理解相同加数', problems, factors.filter(([a, b]) => a !== b && a <= 6 && b <= 7)
    .map(([rows, columns]) => [[rows, columns], answer('每一行一样多。看图填空。', rows * columns, '个',
      `有 ${rows} 行，每行 ${columns} 个，一共 ${rows} × ${columns} ＝ ${rows * columns}（个）。`, {
        fields: [input('相同加数', columns), input('几个这样的数相加', rows), input('一共有几个', rows * columns)],
        diagram: { kind: 'array', rows, columns }
      })]));
  register('comparison', '求多几或少几', problems, numbers(range(15, 37), a => range(4, 12).flatMap(difference => {
    const b = a + difference;
    return [
      [['more', a, b], answer(`小雨剪了 ${a} 颗纸星星，小安剪了 ${b} 颗。小安比小雨多剪几颗？`, difference,
        '颗', `比较两人剪的数量，用 ${b} － ${a} ＝ ${difference}（颗）。`, { form: 'more' })],
      [['less', a, b], answer(`小雨剪了 ${a} 颗纸星星，小安剪了 ${b} 颗。小雨比小安少剪几颗？`, difference,
        '颗', `比较两人剪的数量，用 ${b} － ${a} ＝ ${difference}（颗）。`, { form: 'less' })]
    ];
  })));
  register('given-difference', '已知多几或少几，求数量', problems, numbers(range(23, 42), base =>
    range(5, 13).flatMap(change => [
      [['more', base, change], answer(`故事书有 ${base} 本，绘本比故事书多 ${change} 本。绘本有多少本？`,
        base + change, '本', `${base} ＋ ${change} ＝ ${base + change}（本）。`, { form: 'more' })],
      [['less', base, change], answer(`故事书有 ${base} 本，绘本比故事书少 ${change} 本。绘本有多少本？`,
        base - change, '本', `${base} － ${change} ＝ ${base - change}（本）。`, { form: 'less' })]
    ])));
  register('equal-total', '每份一样多，求总数', problems, factors.map(([groups, each]) => [[groups, each],
    answer(`一盒彩笔有 ${each} 支，${groups} 盒一共有多少支？`, groups * each, '支',
      `${groups} 个 ${each} 相加，用 ${groups} × ${each} ＝ ${groups * each}（支）。`)]));
  register('equal-share', '平均分，求每份数', problems, factors.map(([groups, each]) => [[groups, each],
    answer(`把 ${groups * each} 张贴纸平均分给 ${groups} 个小朋友。每人分到多少张？`, each, '张',
      `把 ${groups * each} 张平均分成 ${groups} 份，${groups * each} ÷ ${groups} ＝ ${each}（张）。`)]));
  register('equal-groups', '按每份数量分组，求份数', problems, factors.map(([groups, each]) => [[groups, each],
    answer(`有 ${groups * each} 个橘子，每 ${each} 个装一袋，正好可以装几袋？`, groups, '袋',
      `看 ${groups * each} 里有几个 ${each}，${groups * each} ÷ ${each} ＝ ${groups}（袋）。`)]));
  register('two-step', '应用题中连续两步加减', problems, numbers(range(43, 57), total => range(12, 24).flatMap(first => {
    const second = 6 + total % 8;
    return [
      [['remaining', total, first], answer(`书架有 ${total} 本书，上午借出 ${first} 本，下午又借出 ${second} 本。还剩多少本？`,
        total - first - second, '本', `${total} － ${first} － ${second} ＝ ${total - first - second}（本）。`, { form: 'remaining' })],
      [['returned', total, first], answer(`书架有 ${total} 本书，借出 ${first} 本，又还回来 ${second} 本。现在有多少本？`,
        total - first + second, '本', `${total} － ${first} ＋ ${second} ＝ ${total - first + second}（本）。`, { form: 'returned' })]
    ];
  })));
  register('buy-together', '乘后再加，求合计', problems, factors.map(([groups, each]) => {
    const other = (groups + each) % 6 + 4;
    return [[groups, each], answer(`一个笔记本 ${each} 元，一支笔 ${other} 元。买 ${groups} 个笔记本和一支笔，一共要多少元？`,
      groups * each + other, '元', `笔记本要 ${groups} × ${each} ＝ ${groups * each}（元），再加 ${other} 元。`)];
  }));
  register('enough', '先算再比较够不够', problems, factors.flatMap(([tables, seats]) => [-2, 0, 2].map(delta => {
    const capacity = tables * seats;
    const students = capacity + delta;
    return [[tables, seats, delta + 2], choice(`有 ${tables} 张桌子，每张坐 ${seats} 人。来了 ${students} 人，座位够吗？`,
      ['够', '不够'], delta <= 0 ? '够' : '不够',
      `一共有 ${tables} × ${seats} ＝ ${capacity}（个座位）。${capacity} ${delta < 0 ? '＞' : delta > 0 ? '＜' : '＝'} ${students}，${delta <= 0 ? '够坐' : '不够坐'}。`, {
        form: delta > 0 ? 'short' : 'enough'
      })];
  })));
  register('unit-price', '两种包装比单价', problems, numbers(range(4, 9), price => range(2, 6).map(small => {
    const large = small + 3;
    const secondPrice = price + 2;
    const flipped = (price + small) % 2 === 0;
    const cheaper = { count: large, total: price * large };
    const costlier = { count: small, total: secondPrice * small };
    const first = flipped ? costlier : cheaper;
    const second = flipped ? cheaper : costlier;
    const expected = flipped ? '第二种' : '第一种';
    return [[price, small], choice(`有两种包装的同款橡皮。第一种 ${first.count} 块卖 ${first.total} 元，第二种 ${second.count} 块卖 ${second.total} 元。哪一种每块更便宜？`,
      ['第一种', '第二种'], expected,
      `第一种每块 ${first.total} ÷ ${first.count} ＝ ${first.total / first.count}（元），第二种每块 ${second.total} ÷ ${second.count} ＝ ${second.total / second.count}（元）。${expected}更便宜。`, {
        form: flipped ? 'second' : 'first'
      })];
  })));

  const units = [
    ['pencil', '一支铅笔长约 17', '厘米'], ['book', '一本书厚约 2', '厘米'], ['eraser', '一块橡皮长约 4', '厘米'],
    ['paper', '一张打印纸长约 30', '厘米'], ['desk', '课桌高约 70', '厘米'], ['hand', '小朋友的手掌宽约 7', '厘米'],
    ['bed', '一张床长约 2', '米'], ['tree', '一棵大树高约 8', '米'], ['room', '一间教室长约 9', '米'],
    ['pole', '一根旗杆高约 10', '米'], ['bus', '一辆公交车长约 12', '米'], ['door', '教室的门高约 2', '米']
  ];
  register('length-unit', '选择合适的长度单位', geometry, units.map(([id, prompt, unit]) =>
    [[id], choice(`${prompt}（　）。`, ['厘米', '米'], unit, `${prompt} ${unit}。`, { form: unit })]));
  register('length-convert', '米和厘米换算比较', geometry, numbers(range(1, 5), metres => [-20, -5, 0, 5, 20].map(offset => {
    const centimetres = metres * 100 + offset;
    const expected = offset > 0 ? '＜' : offset < 0 ? '＞' : '＝';
    return [[metres, offset + 20], choice(`${metres} 米  ○  ${centimetres} 厘米`, ['＜', '＝', '＞'], expected,
      `${metres} 米 ＝ ${metres * 100} 厘米，所以填 ${expected}。`, { form: expected })];
  })));
  register('ruler', '看尺子量长度', geometry, numbers(range(0, 7), start => range(start + 2, 12).map(end =>
    [[start, end], answer('看图。这支铅笔长多少厘米？', end - start, '厘米',
      `笔的两端对准 ${start} 和 ${end}，长度是 ${end} － ${start} ＝ ${end - start}（厘米）。`, {
        diagram: { kind: 'ruler', start, end }, form: start === 0 ? 'zero' : 'offset'
      })])));
  const angleSets = [
    ['acute', '锐角', 30], ['acute-wide', '锐角', 60], ['right', '直角', 90],
    ['obtuse', '钝角', 120], ['obtuse-wide', '钝角', 145]
  ];
  register('angle', '辨认锐角、直角和钝角', geometry, angleSets.flatMap(([id, expected, degrees]) =>
    [0, 60, 120, 180, 240, 300].map(rotation => [[id, rotation], choice('图中画的是什么角？', ['锐角', '直角', '钝角'],
      expected, degrees < 90 ? '这个角比直角小，是锐角。' : degrees > 90 ? '这个角比直角大，是钝角。' : '这个角的两条边互相垂直，是直角。', {
        diagram: { kind: 'angle', degrees, rotation }, form: expected
      })])));
  register('segments', '数图形的边和线段', geometry, numbers(range(3, 6), sides => range(0, 5).map(tilt =>
    [[sides, tilt], answer('图形的外边一共由几条线段组成？', sides, '条', `沿着图形的外边数，共有 ${sides} 条线段。`, {
      diagram: { kind: 'polygon', sides, tilt }, form: String(sides)
    })])));
  register('intervals', '等距排列中的间隔数', geometry, numbers(range(3, 9), flags => range(2, 9).flatMap(gap => {
    const distance = (flags - 1) * gap;
    return [
      [['distance', flags, gap], answer(`路的一侧插了 ${flags} 面小旗，相邻两面小旗相隔 ${gap} 米。从第一面到最后一面长多少米？`,
        distance, '米', `${flags} 面旗之间有 ${flags - 1} 个间隔，${flags - 1} × ${gap} ＝ ${distance}（米）。`, { form: 'distance' })],
      [['flags', flags, gap], answer(`在一条长 ${distance} 米的直路一侧插旗，两端各插一面，相邻两面旗相隔 ${gap} 米。一共插多少面？`,
        flags, '面', `${distance} ÷ ${gap} ＝ ${flags - 1}（个间隔）。两端都插旗，旗比间隔多 1 面。`, { form: 'flags' })]
    ];
  })));

  register('clock', '读钟面时刻', time, numbers(range(1, 12), hour => [0, 5, 15, 25, 30, 40, 45, 55].map(minute =>
    [[hour, minute], result('钟面表示几时几分？', minute, `钟面表示 ${clockText(hour, minute)}。`, {
      fields: [input('时', hour), input('分', minute)], diagram: { kind: 'clock', hour, minute },
      form: minute >= 40 ? 'late' : 'early'
    })])));
  register('elapsed', '求经过的时间', time, numbers(range(7, 11), hour =>
    [5, 15, 25, 35, 45, 55].flatMap(start => [10, 15, 20, 25].map(duration => {
      const minute = start + duration;
      const endHour = hour + Math.floor(minute / 60);
      const end = minute % 60;
      const explanation = endHour === hour
        ? `${end} － ${start} ＝ ${duration}（分钟）。`
        : `先到 ${endHour} 时整，用了 ${60 - start} 分钟，再过 ${end} 分钟，共 ${duration} 分钟。`;
      return [[hour, start, duration], answer(`活动从上午 ${clockText(hour, start)} 开始，到 ${clockText(endHour, end)} 结束。一共经过多少分钟？`,
        duration, '分钟', explanation, { form: endHour === hour ? 'within' : 'cross' })];
    }))));
  register('time-convert', '小时和分钟换算比较', time, numbers(range(1, 4), hours => [-10, -5, 0, 5, 10].map(offset => {
    const minutes = hours * 60 + offset;
    const expected = offset > 0 ? '＜' : offset < 0 ? '＞' : '＝';
    return [[hours, offset + 10], choice(`${hours} 小时  ○  ${minutes} 分钟`, ['＜', '＝', '＞'], expected,
      `${hours} 小时 ＝ ${hours * 60} 分钟，所以填 ${expected}。`, { form: expected })];
  })));
  register('arrangement', '按顺序搭配或摆两位数', reasoning, [
    ...numbers(range(2, 5), tops => range(2, 5).map(bottoms => [['clothes', tops, bottoms],
      answer(`有 ${tops} 件不同的上衣和 ${bottoms} 条不同的裤子。每次选一件上衣和一条裤子，一共有多少种穿法？`,
        tops * bottoms, '种', `每件上衣都能配 ${bottoms} 条裤子，${tops} × ${bottoms} ＝ ${tops * bottoms}（种）。`, { form: 'clothes' })])),
    ...[['0-3-5', [0, 3, 5]], ['0-2-7', [0, 2, 7]], ['0-6-9', [0, 6, 9]], ['2-4-7', [2, 4, 7]],
      ['1-3-8', [1, 3, 8]], ['3-5-9', [3, 5, 9]]].map(([id, digits]) => {
      const tens = digits.filter(digit => digit !== 0);
      const expected = tens.length * 2;
      return [['digits', id], answer(`用 ${digits.join('、')} 三张数字卡片摆两位数。每个两位数用两张不同的卡片，能摆出多少个两位数？`,
        expected, '个', `十位可以用 ${tens.join(' 或 ')}，每种十位选好以后，个位都有两种选法。共 ${expected} 个。`, { form: 'digits' })];
    })
  ]);
  const views = [
    ['★', '●', '▲'],
    ['■', '♥', '◆'],
    ['▲', '◆', '●']
  ];
  register('view', '从对面观察左右顺序', reasoning, views.flatMap((labels, scene) =>
    labels.flatMap((_, rotation) => ['左', '右'].map(side => {
      const objects = labels.map((_, index) => labels[(rotation + index) % labels.length]);
      const expected = side === '左' ? objects[2] : objects[0];
      return [[scene, rotation, side === '左' ? 0 : 1], choice(`小雨和小安面对面站着。图上是小雨看到的三个积木。从小安那边看，最${side}边是哪一个？`,
        labels, expected, `两人面对面观察，左右顺序相反。小安看到的从左到右是 ${[...objects].reverse().join('、')}。`, {
          diagram: { kind: 'view', objects }, form: side
        })];
    }))));

  // 每个题型保留原有题目。迁移题使用独立 ID 和固定的答案、题图及追问。
  function transfer(typeId, family, variants) {
    const type = typeList.find(entry => entry.id === typeId);
    for (const [parameters, item] of variants) {
      const id = `${typeId}:transfer-${family}-${parameters.join('-')}`;
      if (questions.has(id)) throw new Error(`题目 ID 重复 ${id}`);
      questions.set(id, { ...item, id, typeId, transfer: true, form: family });
      type.ids.push(id);
    }
  }

  transfer('missing-factor', 'bounded', factors.filter(([a, b]) => b < 9).map(([a, b]) => [
    [a, b], result(`□ 里最大能填几？\n□ × ${a} ＜ ${a * (b + 1)}`, b,
      `${b} × ${a} ＝ ${a * b}，符合条件。再多 1 就等于 ${a * (b + 1)}，所以最大填 ${b}。`)
  ]));
  transfer('missing-factor', 'lowest', factors.map(([a, b]) => [
    [a, b], result(`□ 里最小能填几？\n□ × ${a} ＞ ${a * (b - 1)}`, b,
      `填 ${b - 1} 正好等于右边的数。填 ${b} 才会大于右边的数。`)
  ]));
  transfer('order', 'regroup', factors.filter(([a, b]) => b < 9).map(([a, b]) => {
    const options = [`(${b} ＋ 1) × ${a}`, `(${a} ＋ 1) × ${b}`, `${a} × ${b}`];
    if (a === b) options.splice(1, 1);
    return [[a, b], choice(`${a} × ${b} ＋ ${a} 可以改写成哪个算式？`, options, options[0],
      `${b} 个 ${a} 再加上 1 个 ${a}，就是 ${b + 1} 个 ${a}。`)];
  }));

  transfer('array', 'uneven-rows', range(3, 6).flatMap(rows => range(4, 7).map(columns => {
    const counts = [columns + 1, ...Array(rows - 2).fill(columns), columns + 1];
    const total = rows * columns + 2;
    return [[rows, columns], answer('每个圆点代表一个同学。图上一共有多少个同学？', total, '个',
      `先按每行 ${columns} 个数，再加第一行和最后一行各多出来的 1 个。${rows} × ${columns} ＋ 2 ＝ ${total}（个）。`,
      { diagram: { kind: 'uneven-rows', counts }, probe: { label: '第一行有几个同学？', expected: columns + 1, skill: '读图' } })];
  })));
  transfer('given-difference', 'compare-and-sum', range(18, 27).flatMap(base => [3, 5].flatMap(gap =>
    [-1, 1].map(direction => {
      const other = base + gap * direction;
      const total = base + other;
      return [[base, gap, direction > 0 ? 'more' : 'less'], answer(
        `合唱队有 ${base} 名女生，男生比女生${direction > 0 ? '多' : '少'} ${gap} 人。男生有多少人？合唱队一共有多少人？`,
        total, '人', `先算男生人数 ${other}，再把女生和男生人数相加。${base} ＋ ${other} ＝ ${total}（人）。`,
        { fields: [input('男生人数', other), input('合唱队总人数', total)] })];
    }))));
  transfer('given-difference', 'reverse-and-sum', range(21, 28).flatMap(base => [4, 7].map(gap => {
    const other = base - gap;
    return [[base, gap], answer(`二班有 ${base} 人参加比赛，比一班多 ${gap} 人。一班有多少人？两个班合起来有多少人？`,
      base + other, '人', `二班比一班多，一班用 ${base} － ${gap} 算得 ${other} 人。两个班合起来有 ${base + other} 人。`,
      { fields: [input('一班人数', other), input('两班总人数', base + other)] })];
  })));
  transfer('equal-total', 'select-table-row', factors.map(([groups, each]) => [
    [groups, each], answer(`小明和 ${groups - 1} 个同学每人买一张周六上午的票。共花多少元？`,
      groups * each, '元', `一共 ${groups} 人。周六上午每张票 ${each} 元，${groups} × ${each} ＝ ${groups * each}（元）。`, {
        diagram: { kind: 'table', headers: ['时段', '每张票的价钱'], rows: [['周六上午', `${each} 元`], ['周六下午', `${each + 2} 元`], ['周日上午', `${each + 3} 元`]] },
        probe: { label: '周六上午每张票多少钱？', expected: each, skill: '从表格找条件' }
      })
  ]));
  transfer('two-step', 'used-and-left', range(42, 54).flatMap(total => [8, 12, 15].map(first => {
    const second = 9 + total % 5;
    const used = first + second;
    return [[total, first], answer(
      `一捆彩带长 ${total} 米。布置教室时先用去 ${first} 米，又用去 ${second} 米。一共用去多少米？还剩多少米？`,
      total - used, '米', `两次用去的长度是 ${first} ＋ ${second} ＝ ${used}（米），剩下 ${total} － ${used} ＝ ${total - used}（米）。`,
      { fields: [input('一共用去（米）', used), input('还剩（米）', total - used)] })];
  })));
  transfer('buy-together', 'price-list', factors.map(([quantity, price]) => {
    const folders = 3 + quantity % 3;
    const total = quantity * price + folders;
    const rest = 3 + (quantity + price) % 7;
    const budget = total + rest;
    return [[quantity, price], answer(
      `带 ${budget} 元买 ${quantity} 本练习本和 1 个文件夹。一共花多少元？还剩多少元？`, total, '元',
      `练习本和文件夹共 ${quantity} × ${price} ＋ ${folders} ＝ ${total}（元），还剩 ${budget} － ${total} ＝ ${rest}（元）。`, {
        diagram: { kind: 'table', headers: ['商品', '单价'], rows: [['练习本', `${price} 元`], ['文件夹', `${folders} 元`], ['铅笔', '2 元']] },
        fields: [input('一共花（元）', total), input('还剩（元）', rest)]
      })];
  }));
  transfer('enough', 'table-out-of-use', range(3, 6).flatMap(tables => [3, 4].flatMap(seats =>
    [-1, 2].map(delta => {
      const capacity = (tables - 1) * seats;
      const people = capacity + delta;
      const verdict = delta > 0 ? '不够' : '够';
      return [[tables, seats, delta > 0 ? 'short' : 'enough'], choice(
        `图里一个圆点代表一个座位，打叉的桌子今天停用。来了 ${people} 人，座位够吗？`,
        ['够', '不够'], verdict, `有 ${tables - 1} 张可用的桌子，每张坐 ${seats} 人，共 ${capacity} 个座位。${verdict}。`, {
          diagram: { kind: 'seating', tables, seats, unavailable: tables % 3, people },
          probe: { label: '图里有几张可以使用的桌子？', expected: tables - 1, skill: '从图里筛选条件' }
        })];
    }))));
  transfer('enough', 'remaining-seats', range(3, 7).flatMap(tables => [3, 4, 5].map(seats => {
    const capacity = tables * seats;
    const seated = tables + 3;
    const shortage = 1 + (tables + seats) % 4;
    const arriving = capacity - seated + shortage;
    return [[tables, seats], answer(
      `车上有 ${tables} 排座位，每排 ${seats} 个。已经坐了 ${seated} 人，又来了 ${arriving} 人。还有几人没有座位？`,
      shortage, '人', `还空 ${capacity} － ${seated} ＝ ${capacity - seated} 个座位。后来的人比空座位多 ${shortage} 人。`,
      { probe: { label: '新来的人上车前，还空几个座位？', expected: capacity - seated, skill: '找中间量' } })];
  })));
  transfer('enough', 'more-tables', range(3, 7).flatMap(tables => [4, 5].map(seats => {
    const needed = 1 + tables % 2;
    const shortage = needed * seats - 1;
    return [[tables, seats], answer(`有 ${tables} 张桌子，每张坐 ${seats} 人。现在来了 ${tables * seats + shortage} 人，至少还要添几张同样的桌子？`,
      needed, '张', `现在还差 ${shortage} 个座位。每添一张增加 ${seats} 个座位，要添 ${needed} 张。`,
      { probe: { label: '添桌子以前，还差几个座位？', expected: shortage, skill: '找中间量' } })];
  })));
  transfer('unit-price', 'compare-labels', range(3, 8).flatMap(price => [3, 4, 5].map(small => {
    const large = small + 2;
    const cheaper = large * price;
    const dearer = small * (price + 1);
    const first = price % 2 ? [large, cheaper] : [small, dearer];
    const second = price % 2 ? [small, dearer] : [large, cheaper];
    const expected = price % 2 ? '甲' : '乙';
    return [[price, small], choice('货架上有两种包装的同款橡皮。买哪种包装，每块更便宜？', ['甲', '乙'], expected,
      `甲每块 ${first[1]} ÷ ${first[0]} ＝ ${first[1] / first[0]} 元，乙每块 ${second[1]} ÷ ${second[0]} ＝ ${second[1] / second[0]} 元。${expected}更便宜。`, {
        diagram: { kind: 'table', headers: ['包装', '每包块数', '每包价钱'], rows: [['甲', ...first.map(String)], ['乙', ...second.map(String)]] },
        probe: { label: '甲包装每块橡皮多少钱？', expected: first[1] / first[0], skill: '求单价' }
      })];
  })));
  transfer('unit-price', 'same-total-count', range(2, 8).map(price => {
    const cheaper = [2, price * 2];
    const dearer = [3, (price + 1) * 3];
    const [first, second] = price % 2 ? [dearer, cheaper] : [cheaper, dearer];
    const expected = price % 2 ? '乙' : '甲';
    return [[price], choice('要正好买 6 支同款铅笔，只能买同一种包装，而且不能拆包。怎么选比较便宜？',
      ['甲', '乙'], expected, `买 ${expected} 包装的 3 包要 ${price * 6} 元，另一种包装买 2 包要 ${(price + 1) * 6} 元。`,
      { diagram: { kind: 'table', headers: ['包装', '每包支数', '每包价钱'], rows: [['甲', ...first.map(String)], ['乙', ...second.map(String)]] } })];
  }));

  transfer('ruler', 'offset-and-compare', range(1, 4).flatMap(start => range(5, 8).map(length => {
    const other = 3 + start % 2;
    return [[start, length], answer(`图中的铅笔比一块长 ${other} 厘米的橡皮长多少厘米？`, length - other, '厘米',
      `从刻度 ${start} 到刻度 ${start + length}，铅笔长 ${length} 厘米。再减 ${other} 厘米。`, {
        diagram: { kind: 'ruler', start, end: start + length },
        probe: { label: '图里的铅笔长多少厘米？', expected: length, skill: '读取起止刻度' }
      })];
  })));
  transfer('segments', 'outer-and-inner', [4, 5, 6].flatMap(sides => range(0, 5).map(tilt => {
    const diagonals = sides === 4 ? 1 : 2;
    return [[sides, tilt], answer('把图形的外边和里面画出的线段都数上，一共有几条线段？',
      sides + diagonals, '条', `外边有 ${sides} 条，里面画了 ${diagonals} 条，合起来是 ${sides + diagonals} 条。`,
      { diagram: { kind: 'polygon', sides, tilt, diagonals } })];
  })));
  transfer('intervals', 'lamp-ends', range(2, 7).flatMap(gaps => [3, 5, 8].map(step =>
    [[gaps, step], answer(`一条笔直的小路长 ${gaps * step} 米。路的两侧都要放灯，每侧相邻两盏灯间隔 ${step} 米，起点和终点也各放一盏。两侧一共放几盏？`,
      (gaps + 1) * 2, '盏', `一侧有 ${gaps} 个间隔，要放 ${gaps + 1} 盏。两侧一共放 ${(gaps + 1) * 2} 盏。`)])));

  transfer('clock', 'clock-plus', range(7, 10).flatMap(hour => [15, 35, 50].map(minute => {
    const later = minute + 15;
    const outHour = hour + Math.floor(later / 60);
    const outMinute = later % 60;
    return [[hour, minute], result('钟面显示现在的时间。再过 15 分钟上课，上课时是几时几分？',
      outMinute, `现在是 ${clockText(hour, minute)}，再过 15 分钟是 ${clockText(outHour, outMinute)}。`,
      { diagram: { kind: 'clock', hour, minute }, fields: [input('时', outHour), input('分', outMinute)] })];
  })));
  transfer('elapsed', 'agenda', range(8, 10).flatMap(hour => [25, 35, 45, 50].flatMap(minute => [15, 20, 25].map(duration => {
    const finish = minute + duration;
    const from = clockText(hour, minute);
    const to = clockText(hour + Math.floor(finish / 60), finish % 60);
    return [[hour, minute, duration], answer('哪一段时间是美术活动？看安排表，填写美术活动一共进行了多少分钟。',
      duration, '分钟', `美术活动从 ${from} 到 ${to}，共 ${duration} 分钟。`, {
        diagram: { kind: 'table', headers: ['活动', '开始', '结束'],
          rows: [['早读', clockText(hour, minute - 15), from], ['美术', from, to]] }
      })];
  }))));
  transfer('elapsed', 'latest-start', range(8, 10).flatMap(hour => [5, 15, 40].map(minute => {
    const travel = 5 + hour % 3 * 5;
    const play = 15;
    const resultMinute = hour * 60 + minute - play - travel;
    const startHour = Math.floor(resultMinute / 60);
    const startMinute = resultMinute % 60;
    return [[hour, minute], result(
      `电影上午 ${clockText(hour, minute)} 开始。小安想先踢球 ${play} 分钟，再走 ${travel} 分钟到电影院。最晚几时几分开始踢球，才能在开场时到达？`,
      startMinute, `从开场时间往前推 ${play + travel} 分钟，最晚在 ${clockText(startHour, startMinute)} 开始踢球。`,
      { fields: [input('时', startHour), input('分', startMinute)] })];
  })));

  transfer('arrangement', 'one-to-one', [
    ['books', '语文书、数学书、英语书三本书分给小安、小雨、小刚，每人一本。'],
    ['colours', '红、黄、蓝三顶帽子分给三人，每人一顶。'],
    ['posts', '擦黑板、扫地、整理图书三项工作交给三人，每人做一项。'],
    ['cards', '三张不同的贺卡装入写了三个不同名字的信封，每个信封一张。']
  ].map(([i, prompt]) => [[i], answer(`${prompt}有多少种不同的分法？`, 6, '种',
    '第一人有 3 种选法，第二人有 2 种，第三人只剩 1 种。一共 6 种。')]));
  transfer('arrangement', 'one-pair-excluded', range(2, 5).flatMap(tops => range(2, 4).map(bottoms =>
    [[tops, bottoms], answer(
      `有 ${tops} 件不同的上衣和 ${bottoms} 条不同的裤子。每种穿法选 1 件上衣和 1 条裤子。有 1 件上衣不能配其中指定的 1 条裤子，其他都能搭配。现在有多少种穿法？`,
      tops * bottoms - 1, '种', `原本有 ${tops} × ${bottoms} 种，去掉不能配的一种，还剩 ${tops * bottoms - 1} 种。`)])));
  transfer('view', 'remove-one', views.flatMap((labels, scene) =>
    labels.flatMap((_, rotation) => range(0, 2).map(remove => {
      const objects = labels.map((_, index) => labels[(rotation + index) % labels.length]);
      const remaining = objects.filter((_, index) => index !== remove).reverse();
      return [[scene, rotation, remove], choice(
        `小雨和小安面对面。下图是小雨看到的顺序。拿掉「${objects[remove]}」以后，从小安那边看，最左边是哪一个？`,
        labels, remaining[0], `拿掉以后，从小安那边看到的从左到右顺序是 ${remaining.join('、')}。`,
        { diagram: { kind: 'view', objects } })];
    }))));
  transfer('view', 'four-faces', range(0, 3).flatMap(spin => range(0, 3).map(target => {
    const symbols = ['★', '●', '▲', '◆'];
    const players = [0, 1, 2, 3].map(side => (side + spin) % 4 + 1);
    const expected = players[target];
    return [[spin, target], choice(
      `图是从上往下看的。盒子四个侧面各贴了一个图案，四位同学站在盒子周围看向盒子。谁正对贴着「${symbols[target]}」的那一面？`,
      ['1 号', '2 号', '3 号', '4 号'], `${expected} 号`, `找到「${symbols[target]}」所在的侧面，在这一侧向盒子看的是 ${expected} 号。`,
      { diagram: { kind: 'box-view', symbols, players } })];
  })));

  const streamTypes = [...typeList, ...variants.extraTypes];
  const seatCompare = [
    { form: 'seating-exact', label: '座位恰好坐满', seat: 'compare', relation: '＝' },
    { form: 'seating-surplus', label: '座位够用且有空余', seat: 'compare', relation: '＞' },
    { form: 'seating-deficit', label: '座位不够', seat: 'compare', relation: '＜' }
  ];
  const formList = new Map(streamTypes.map(type => [type.id, type.id === 'enough' ? [
    ...seatCompare,
    { form: 'seating-shortage', label: '有占用座位，求差几人', seat: 'shortage', transfer: true },
    ...variants.formsFor(type.id)
  ] : variants.formsFor(type.id)]));
  const formIndex = new Map([...formList].map(([type, forms]) => [type, new Map(forms.map(form => [form.form, form]))]));

  function describeForm(question) {
    const scene = seating.scenarioFor(question);
    if (scene?.form === 'compare') {
      const { sign } = seating.solve(scene);
      return seatCompare.find(form => form.relation === sign);
    }
    return formIndex.get(question.typeId)?.get(scene?.form === 'shortage' ? 'seating-shortage' : question.form);
  }

  return Object.freeze({ bankVersion: '1.7', previousBankVersions: ['1.6', '1.5', '1.4', '1.3', '1.2', '1.1'], types: typeList, streamTypes,
    formsFor: typeId => formList.get(typeId) ?? [], describeForm, seating, variants,
    allowsQuestion: constraints.allowsQuestion,
    getQuestion: id => questions.get(id) ?? seating.read(id) ?? variants.getQuestion(id) });
});
