((root, factory) => {
  const tree = factory();
  if (typeof module === 'object' && module.exports) module.exports = tree;
  else root.MathReviewApplicationTree = tree;
})(globalThis, () => {
  'use strict';

  const numeric = (id, title, prompt, expected, hint, detail = {}) => ({
    id, title, prompt, fields: [{ label: detail.label ?? title, expected }], hint,
    requires: detail.requires ?? [], targets: detail.targets ?? [0], signals: detail.signals ?? [],
    ...(detail.diagram ? { diagram: detail.diagram } : {})
  });
  const choose = (id, title, prompt, expected, options, hint, detail = {}) => ({
    ...numeric(id, title, prompt, expected, hint, detail),
    fields: [{ label: detail.label ?? title, expected, options: [...new Set(options)] }]
  });
  const signal = (index, value) => ({ index, value });
  const table = (headers, rows) => ({ kind: 'table', headers, rows });
  const winds = ['北', '东', '南', '西'];
  const places = ['操场', '图书馆', '校门', '花园', '体育馆'];
  const opposite = direction => winds[(direction + 2) % 4];

  function numberPattern(q) {
    const [a, b, c] = q.parameters;
    switch (q.form) {
      case 'equal-jumps':
        return [
          choose('sequence-direction', '区分递增和递减', '从左向右，相邻两个数怎么变化？', c ? '逐个减小' : '逐个增大',
            ['逐个减小', '逐个增大', '一大一小'], '从左数头两个数，比较第二个和第一个的大小。'),
          numeric('pattern-step', '求相邻两项的差', '按这个规律，相邻两个数相差多少？', b,
            '用第二个数和第一个数中较大的减较小的。', { requires: ['sequence-direction'] })
        ];
      case 'reversed-digit-difference':
        return [
          numeric('place-value-difference', '求十位与个位的差', '最后一个算式的被减数，它的十位比个位大几？', b + c - a,
            '分开读被减数的两个数位，用十位数字减个位数字。', { targets: [0, 1] }),
          choose('pattern-multiplier', '把数位差当作乘数', '前面的例子里，每次都用 9 乘什么？', '十位与个位的差',
            ['十位与个位的差', '被减数的个位', '两个数位数字相加'], '把每个例子中两个数位的差和右边的乘数对照。', { targets: [0, 1] }),
          numeric('pattern-product', '用口诀算出差', `9 个 ${b + c - a} 一共有多少？`, 9 * (b + c - a),
            '用 9 的乘法口诀，也可以按几个 9 相加验算。', { requires: ['place-value-difference', 'pattern-multiplier'] })
        ];
      case 'round-to-ten-product':
        return [
          numeric('per-group-excess', '找一组多算的量', `每组实际有 ${a} 颗，先按 10 颗算。每组多了几颗？`, 10 - a,
            '实际颗数加到 10，中间补上的就是一组多算的。', { targets: q.fields.map((_, index) => index) }),
          c ?
            numeric('reverse-groups', '由总差求组数', `一共多算 ${(10 - a) * b} 颗，每组多算 ${10 - a} 颗，能找出原来几组？`, b,
              '把一共多算的颗数按每组多算的颗数分组。', { requires: ['per-group-excess'], targets: [0, 1] }) :
            numeric('total-excess', '求所有组多算的量', `共有 ${b} 组，每组多算 ${10 - a} 颗。一共多算几颗？`, (10 - a) * b,
              '每组的多算量一样，把这些多算量合在一起。', { requires: ['per-group-excess'], targets: [0, 1] })
        ];
      case 'nearby-product': {
        const change = c ? '减一组' : '加一组';
        return [
          choose('adjacent-direction', '从相邻算式找增减', '从已知算式变到要算的算式，组数怎样变了？', change,
            ['加一组', '减一组', '加两组'], '圈出两个算式里不同的乘数，比较它们。', { targets: [0, 1] }),
          numeric('adjacent-multiples', '求一组的数量', '只改变一组，总数会变几个？', a,
            '找到一个乘数始终不变，那个乘数表示每组有几个。', { targets: [0, 1] })
        ];
      }
      case 'equal-target-around-ten':
        return [
          choose('rounding-direction', '选择凑整后的增减', '先按每串 10 颗算，实际总数还要怎样改？', c ? '加上一些' : '减去一些',
            ['加上一些', '减去一些', '保持不变'], '比较实际每串颗数和 10。'),
          numeric('rounding-adjustment', '合计每串与整十的差', `每串和 10 颗相差 ${b} 颗，${a} 串一共相差几颗？`, a * b,
            '每串相差的颗数一样，可以把这些差合起来。', { requires: ['rounding-direction'] })
        ];
    }
    return [];
  }

  function lastPortion(whole, extra, requireAll, prompt) {
    const chooseId = requireAll ? 'round-up' : 'round-down';
    const expected = requireAll && extra > 0 ? '要' : '不要';
    const mistake = requireAll ? whole + (extra ? 0 : 1) : whole + 1;
    return choose(chooseId, requireAll ? '判断余量是否需要另占一份' : '判断不足一份能否计入',
      prompt, expected, ['要', '不要'],
      requireAll ? '检查题目有没有要求全装完、全坐下或全运完。' : '这题只数够买或装满的份数，拿剩余量跟一整份比。',
      { signals: [signal(0, mistake)] });
  }

  function minimumNeeded(q) {
    const [each, ready, left, scenario] = q.parameters;
    const adding = q.form === 'add-capacity';
    const total = adding ? left : ready * each + left;
    const whole = Math.floor(total / each);
    const remainder = total % each;
    const [action, remaining] = adding ?
      (scenario ? ['加一张桌', '还有人没座位'] : ['加一个箱子', '还有书没装进去']) :
      [['用一个盒子', '还有球没装进去'], ['用一条船', '还有人没上船'], ['运一次', '还有玉米没运完']][scenario];
    const prompt = remainder ? `最后${remaining}，要再${action}吗？` : `已经刚好全部安排完了，还要再${action}吗？`;
    const initial = adding ? [
      numeric('existing-capacity', '求原有位置', '原来已有的桌子或箱子都用满，共能容下多少？', ready * each,
        '用原有的份数乘每份容量。'),
      numeric('uncovered-capacity', '求还未容下的数量', `一共要容下 ${ready * each + left}，原有位置占了 ${ready * each}，还缺几个位置？`, left,
        '用要容下的总数减去现有位置数。', { requires: ['existing-capacity'] })
    ] : [];
    return [lastPortion(whole, remainder, true, prompt), ...initial,
      numeric('full-group-count', '找能用满的份数', `${total} 个位置，每 ${each} 个算一整份。能用满多少份？`, whole,
        '找几个这样的份数相乘刚好、不超过总数。', { requires: adding ? ['uncovered-capacity'] : [] }),
      numeric('unfilled-remainder', '求用完整份后的余量', `已算出 ${whole} 份整份，每份 ${each}。原来的 ${total} 还剩多少？`, remainder,
        '先算已经用掉的位置，再从总数里减掉。', { requires: ['full-group-count'] })];
  }

  function maximumAffordable(q) {
    const [each, whole, remainder = 0, surcharge] = q.parameters;
    const fee = q.form === 'pay-fee-first' ? surcharge : 0;
    const total = each * whole + remainder;
    const targets = q.fields.map((_, index) => index);
    const packing = q.form === 'full-packs-and-left';
    const totalLabel = packing ? '可装的面包' : '能用的钱';
    const perLabel = packing ? '每袋' : fee ? '每次' : '每件';
    const unit = packing ? '个' : '元';
    const prompt = packing ? `剩下 ${remainder} 个面包，不够装满一袋。要把这袋也算进去吗？` : fee ?
      `剩下 ${remainder} 元，不够再坐一次小火车。要把这一次也算进去吗？` :
      `剩下 ${remainder} 元，不够再买一件。要把这件也算进去吗？`;
    return [
      lastPortion(whole, remainder, false, prompt),
      ...(fee ? [numeric('fixed-cost', '先扣固定费用', `手里有 ${total + fee} 元，付了 ${fee} 元门票。还剩几元能坐小火车？`,
        total, '从带的钱里先划去门票，剩下的钱才可以数坐车次数。', {
          targets, signals: [signal(0, Math.floor((total + fee) / each)), signal(1, (total + fee) % each)]
        })] : []),
      numeric('full-group-count', '求完整份数', `${totalLabel}有 ${total} ${unit}，${perLabel}需要 ${each} ${unit}。能得到多少整份？`,
        whole, '逐份累加每份要用掉的数量，下一份不够时停下。', { requires: fee ? ['fixed-cost'] : [], targets }),
      numeric('remaining-budget', '找余下的数量', `从 ${total} ${unit}里用了 ${whole} 份，${perLabel}用 ${each} ${unit}，还剩多少？`,
        remainder, '先用乘法算总共用掉的量，再用起初量减它。', { requires: ['full-group-count'], targets: q.fields.length > 1 ? [1] : [0] })
    ];
  }

  function reverseOperation(q) {
    const [a, b, c, order] = q.parameters;
    if (q.form === 'half-and-extra') {
      const half = a + c;
      const middle = half * 2;
      return [
        choose('undo-half', '先撤销最后多拿的一步', '拿走一半又多拿几颗，倒着算时先还原哪一步？',
          '先加回多拿的几颗', ['先加回多拿的几颗', '先把最后剩下的量加倍', '先减去多拿的几颗'],
          '按从最后开始的顺序，把每次动作反过来做。', { targets: [0, 1] }),
        numeric('undo-last-extra', '加回第二次多拿的量', `最后剩 ${a} 个，先加回第二次多拿的 ${c} 个。只剩一半时有几个？`,
          half, '先找多拿之前剩下的一半，下一步才还原整个数量。', { requires: ['undo-half'], targets: [0, 1] }),
        numeric('recover-middle', '把一半合成两半', `一半有 ${half} 个，两个一半共有几个？`, middle,
          '两个一半一样多，把它们合起来。', { requires: ['undo-last-extra'], targets: [0, 1] }),
        choose('undo-first-extra', '按同样顺序倒推第一次', '已找出第一次拿完后的数量。接下来怎样倒推第一次？',
          `加回 ${b} 个，再乘 2`, [`加回 ${b} 个，再乘 2`, `先乘 2，再加 ${b} 个`, `减去 ${b} 个，再乘 2`],
          '正着先拿一半、再多拿几个。倒着先加回多拿的，再把两个半份合起来。', {
            requires: ['recover-middle'], targets: [1]
          })
      ];
    }
    const two = q.form === 'undo-two-changes';
    const sent = two ? order === 0 : q.form === 'before-giving';
    const change = two ? c : b;
    const middle = a + (sent ? change : -change);
    const steps = [choose('undo-change', '用相反动作撤销最后一次变化', '倒回最后一次变化之前，需要怎样做？',
      sent ? '加回来' : '减回去', ['加回来', '减回去', '保持不动'], '查清最后一次是拿走还是放进，再反着做。',
      { targets: two ? [0, 1] : [0] })];
    if (!two) return steps;
    return [...steps,
      numeric('recover-middle', '求第一次变化结束时的数量', `最后有 ${a} 张，按刚才的方法撤销 ${change} 张的变化，得到多少张？`,
        middle, '只反做最后一次动作，先别动第一次的数。', { requires: ['undo-change'], targets: [0, 1] }),
      choose('undo-first-change', '再撤销第一次变化', `已经倒回到有 ${middle} 张时。再撤销第一次的 ${b} 张变化，该怎么做？`,
        order ? '加回来' : '减回去', ['加回来', '减回去', '一样多'], '只看最早的那个动作，拿走就加回，放进就减回。',
        { requires: ['recover-middle'], targets: [1] })];
  }

  function calculationRecovery(q, illustrated = false) {
    const [original, correctValue, delta, wrongNumberMode] = q.parameters;
    const wrongNumber = q.form === 'wrong-number';
    const subtract = Boolean(wrongNumber ? wrongNumberMode : delta);
    const wrongSubtract = wrongNumber ? subtract : !subtract;
    const actualValue = wrongNumber ? correctValue + delta : correctValue;
    const shown = original + (wrongSubtract ? -actualValue : actualValue);
    const targets = q.fields.map((_, index) => index);
    if (illustrated) {
      const action = wrongSubtract ? '拿走' : '放进';
      const actual = (wrongSubtract ? '－' : '＋') + actualValue;
      const intended = (subtract ? '－' : '＋') + correctValue;
      const undo = (wrongSubtract ? '＋' : '－') + actualValue;
      const flow = (...cells) => ({ kind: 'review-flow', cells });
      const compare = second => table(['算法', '开始', '变化', '结果'], [
        ['错算', String(original), actual, String(shown)], ['应算', second, intended, '？']
      ]);
      const resultTargets = [wrongNumber ? 1 : 0];
      return [
        { ...choose('identify-start', '认出原来的数', '看错算的这一行，点出“原来的数”。',
          '第一格', ['第一格', '第二格', '第三格'],
          `想象盒里有一些糖，${action} ${actualValue} 颗后有 ${shown} 颗。还没${action}时，盒里有几颗？这个数藏在方框里。`,
          { targets, diagram: flow('① □', `② ${actual}`, `③ ${shown}`) }),
          cellLabels: ['□', actual, String(shown)],
          reconnect: {
            equation: '第一格就是原来的数。',
            why: `${shown} 颗是最后才有的。用手遮住后两列。第一列里的方框，就是一开始盒里的糖数。`,
            diagram: table(['开始', '后来', '最后'], [
              ['□ 颗', `${action} ${actualValue} 颗`, `${shown} 颗`], ['□', actual, String(shown)]
            ])
          } },
        choose('undo-actual', '找回开始的数', `从 ${shown} 往回走，要怎样回到开始的数？`,
          undo, [undo, actual, ...(wrongNumber ? [(wrongSubtract ? '＋' : '－') + correctValue] : [])],
          `顺着看，□ ${actual} 得到 ${shown}。倒着走，把刚才${wrongSubtract ? '减去的加回来' : '加上的减掉'}。`,
          { targets, requires: ['identify-start'], diagram: flow('□', actual, String(shown)) }),
        numeric('recover-original', '算出原来的数', '沿着箭头倒回去，开始时是多少？', original,
          `从错算的结果出发，算 ${shown} ${undo}。把得到的数放回方框，看看能不能算出 ${shown}。`,
          { targets, requires: ['undo-actual'], diagram: flow(String(shown), undo, '□') }),
        choose('same-start', '换回正确的算法', '两行从同一个数开始。下面一行的方框里填几？',
          String(original), [...new Set([original, shown, correctValue, actualValue])].map(String),
          '手指沿着“开始”这一列往下移。换了算法，开始的数还和上面一样。',
          { targets: resultTargets, requires: ['recover-original'],
            diagram: compare('□') }),
        numeric('correct-result', '算出正确结果', '只看下面一行，从开始的数出发，结果是多少？',
          original + (subtract ? -correctValue : correctValue), `从 ${original} 开始，算 ${original} ${intended}。`,
          { targets: resultTargets, requires: ['same-start'], diagram: compare(String(original)) })
      ];
    }
    return [
      choose('wrong-equation', '辨认实际做错的算式', '做到题里给出的错结果时，实际用了哪种运算？',
        wrongSubtract ? '减法' : '加法', ['减法', '加法'], '先找到“错算”或“却用了”后面的做法。', { targets }),
      numeric('recover-original', '从错的结果还原原数', `错算结果是 ${shown}，当时用的是 ${actualValue}。反过来算，原来的数是多少？`,
        original, '想原数怎样变成错结果，再把那个变化反过来。', { targets, requires: ['wrong-equation'] }),
      choose('correct-equation', '恢复题目规定的运算', `已经还原出原数 ${original}。现在按题目的原要求，下一步怎么算？`,
        subtract ? `减 ${correctValue}` : `加 ${correctValue}`,
        [`减 ${correctValue}`, `加 ${correctValue}`, '原数不用再变'], '回到“本来要”或“要用”的那部分读运算和数字。',
        { requires: ['recover-original'], targets: [wrongNumber ? 1 : 0] })
    ];
  }

  function combinedConstraints(q) {
    const [a, b, c, d] = q.parameters;
    switch (q.form) {
      case 'budget-and-minimum': {
        const minimum = b + c - 1;
        const budget = a * b + d;
        return [
          numeric('cost-at-minimum', '求达到最低数量要花的钱', `如果刚好买 ${minimum} 个，共花几元？`, a * minimum,
            '用最低数量乘每个的价钱。'),
          choose('within-budget', '用预算核对最低数量', `买够最低数量要花 ${a * minimum} 元，预算有 ${budget} 元。这笔钱超出预算吗？`,
            a * minimum > budget ? '超出' : '没有超出', ['超出', '没有超出'],
            '付的钱小于或等于预算时，就没有超出。', { requires: ['cost-at-minimum'] }),
          numeric('next-quantity-cost', '检验再买一件是否可行', `如果买 ${b + 1} 个，需要几元？`, a * (b + 1),
            '试着算比能买的数量多一件时的总价，再和预算比较。', { targets: [1], signals: [signal(1, b + 1)] })
        ];
      }
      case 'factor-range': {
        const low = a * b + d;
        const high = a * (b + c) - d;
        const fits = n => a * n >= low && a * n <= high;
        return [
          choose('both-bounds', '同时符合两个数量界限', '一种排法符合最低要求，却超过了最多的把数。这种排法能选吗？',
            '不能', ['能', '不能'], '先逐条对照两条条件，两条都成立才保留。', { targets: [0, 1] }),
          choose('lower-candidate', '检查接近下界的排法', `试排 ${b} 排得到 ${a * b} 把，符合 ${low} 到 ${high} 把的限制吗？`,
            fits(b) ? '符合' : '不符合', ['符合', '不符合'],
            '只用这一种排法试一遍，把椅子总数和两个边界比。', { targets: [0] }),
          choose('upper-candidate', '检查接近上界的排法', `试排 ${b + c} 排得到 ${a * (b + c)} 把，这次有超过最多的把数吗？`,
            a * (b + c) > high ? '超过了' : '没有超过', ['超过了', '没有超过'],
            '把试排出的数量与题目中“最多”后面的数比较。', { targets: [1] })
        ];
      }
      case 'required-item': {
        const budgetLeft = b + c * (d - 1);
        const max = b + 2 * c;
        return [
          numeric('budget-after-required', '扣掉必买物品的费用', '先买必买的那本书，剩下多少元？', budgetLeft,
            '把总预算减去那本必须买的书的价钱。'),
          choose('legal-second-choice', '核对另一本能否买', `还剩 ${budgetLeft} 元；剩下最贵的一本要 ${max} 元。这本书能作第二本吗？`,
            budgetLeft >= max ? '能' : '不能', ['能', '不能'],
            '第二本书的价钱不能超过买完必买物品剩下的钱。', { requires: ['budget-after-required'] })
        ];
      }
      case 'square-in-range':
        return [
          choose('equal-factors', '把组数与每组数量对应', '如果刚好平均分成几份，题目要求每份的颗数怎样确定？',
            '和份数一样', ['和份数一样', '比份数多一颗', '等于全部颗数'], '把“份数”和“每份颗数”各读一遍，找题目规定的关系。',
            { targets: [0, 1] }),
          numeric('square-example', '检验一个等份方案', `试分成 ${a - 1} 份，每份也有 ${a - 1} 颗。这样的方案共有几颗？`,
            (a - 1) ** 2, '把每份的颗数重复加上和份数相同的次数。', { requires: ['equal-factors'], targets: [0, 1] })
        ];
      case 'equal-rows-in-range':
        return [
          choose('row-constraints', '核对每排人数和整除条件', '每排人数合适，可是最后还有一个人没排进去。可以用这个排法吗？',
            '不可以', ['可以', '不可以'], '题目要求每排一样多，并且所有人刚好排进去。'),
          numeric('row-size-choice', '在范围中选可整除的人数', `${a * b} 人要正好排完，每排可在 ${a - c} 到 ${a + c} 人之间。每排应有几人？`, a,
            '按范围试一试，找刚好排完且没有余人的方案。', { requires: ['row-constraints'] })
        ];
    }
    return [];
  }

  function cyclePosition(q) {
    if (q.form === 'count-through-position') {
      const { width, total, full, remainder, fullRed, remainderRed, colors } = q.flagGroups;
      return [
        numeric('flag-full-groups', '求完整组数', `从第 1 面数到第 ${total} 面，每 ${width} 面一组。能数完多少个完整组？`,
          full, '每凑到一整组就做个记号，下一组没有数完时先停下。'),
        numeric('flag-remainder', '求下一组已数的旗数', `已经数完 ${full} 个整组，接着还数了几面旗？`,
          remainder, '从数过的总面数里扣掉整组的旗。', { requires: ['flag-full-groups'] }),
        numeric('full-group-reds', '合计整组内的红旗', `只数 ${full} 个完整组。每组都按下面这一组排列，共有几面红旗？`, fullRed,
          '先只数一组里几面红旗，再把一样多的红旗合起来。', {
            requires: ['flag-full-groups']
          }),
        numeric('remaining-reds', '从组首数零头内的红旗', `剩下的 ${remainder} 面是下一组中的旗。它们里面有几面红旗？`,
          remainderRed, '从下一组第一面开始数满指定面数，再只数其中的红旗。', {
            requires: ['flag-remainder'], signals: [signal(0, fullRed)],
            diagram: { kind: 'review-flag-cycle', colors, counted: remainder }
          }),
        numeric('combine-reds', '合计整组与零头的红旗', '已经分别数过整组和余下部分的红旗。两部分合起来一共有几面红旗？',
          fullRed + remainderRed, '只把两部分的红旗数相加，组数、蓝旗都不用加。',
          { requires: ['full-group-reds', 'remaining-reds'] })
      ];
    }
    const [a, b, c, d] = q.parameters;
    if (q.form === 'meet-two-periods') {
      const offset = Array.from({ length: c }, (_, index) => index).filter(index => index % a === 0 && index % b === 0)[1];
      return [
        choose('simultaneous-patterns', '两项周期条件同时成立', '一个位置只符合发红旗的间隔。这个位置能拿到两面旗吗？',
          '不能', ['能', '不能'], '把发红旗和蓝旗的条件分别对照，两条都符合才有两面旗。', { targets: [0, 1] }),
        numeric('first-common-interval', '找两个间隔第一次重合的位置', `从第 1 人出发，每走 ${a} 个位置有红旗，每走 ${b} 个位置有蓝旗。第一次两种旗重合，要走几个位置？`,
          offset, '依次列出两个间隔走到的步数，从小到大找第一个相同的步数。', { targets: [0, 1] }),
        numeric('translate-from-first', '从步数换算队列编号', `队首是第 1 人；从他开始向后走 ${offset} 个位置，走到第几人？`,
          offset + 1, '用起始编号 1 加向后移过的位置数。', { targets: [0], requires: ['first-common-interval'] }),
        numeric('repeat-common-interval', '数首次及之后的全部重合', `总共有 ${c} 人。第 1 人也算，每往后走 ${offset} 个位置就再遇到一个拿两面旗的人。共有几人？`,
          q.fields[1].expected, '先在第 1 人做记号，然后每次走相同的步数，到队尾就停。', { targets: [1], requires: ['first-common-interval'] })
      ];
    }
    const last = q.form === 'last-position';
    const position = b * c + (last ? 0 : d);
    const offset = last ? 0 : d;
    return [
      numeric('period-length', '找最小重复组', '原题的排列每几个灯笼完整重复一次？', b,
        '数清引号内整组出现的灯笼。颜色重复出现时，同色的两个也要各算一个。'),
      numeric('cycle-remainder', '算排完整组后的余量', `第 ${position} 个灯笼之前连它一起数，去掉所有完整的组，还多出几个？`,
        offset, '按组逐个扣除，看看最后一组是刚好排满还是只排了一部分。', { requires: ['period-length'] }),
      numeric('position-boundary', '判断余量对应的组内位置', '原题要找的那个灯笼，在它自己的组里排第几？',
        last ? b : d, '有余量时从下一组组首数。余量为零时，最后一个灯笼在上一组的末尾。', { requires: ['cycle-remainder'] })
    ];
  }

  function lanternSteps(q) {
    const [period, remainder, slot] = cyclePosition(q);
    const width = q.lanternColors.length;
    const left = remainder.fields[0].expected;
    const target = width * q.parameters[2] + left;
    return [
      choose('lantern-next-color', '接着排一盏',
        '照左图的顺序再排一遍，问号处应该挂什么颜色的灯笼？',
        q.lanternColors[0], q.fields[0].options, '这一排从头开始重复。再看看第 1 盏的颜色。', { label: '选择颜色' }),
      { ...period, requires: ['lantern-next-color'],
        prompt: '现在多排了几盏。看左图，几盏灯笼一组，后面就照这一组再排一次？',
        hint: '从第 1 盏开始，找出后面哪几盏的颜色和顺序跟开头完全相同。', fields: [{ label: '每组的盏数', expected: width }] },
      { ...remainder, prompt: `回到原题。每 ${width} 盏排成一组。数到第 ${target} 盏，去掉排满的组，还剩几盏？`,
        fields: [{ label: '剩下的盏数', expected: left }] },
      { ...slot, prompt: left
        ? `最后一组只排了 ${left} 盏。第 ${target} 盏在这一组里排第几？`
        : `第 ${target} 盏正好排满一组。它在这一组里排第几？`,
        fields: [{ label: '在组里排第几', expected: slot.fields[0].expected }] }
    ];
  }

  function stateTracking(q) {
    const [a, b, c, d, e] = q.parameters;
    switch (q.form) {
      case 'transfer-containers': {
        const donor = d ? '乙盒' : '甲盒';
        return [
          choose('transfer-direction', '区别移出和移入', '珠子从一个盒里拿走，放进另一个盒。哪个盒里的珠子变少？',
            donor, ['甲盒', '乙盒', '两个盒都变少'], '题目写“从”哪个盒拿，那个盒就是移出的盒。', { targets: [0, 1] }),
          choose('transfer-balance', '辨认转移时总数是否变化', '把两个盒放在一起数，转移的这几颗会让总数变多吗？',
            '总数不变', ['总数不变', '总数会增加', '总数会减少'], '珠子只换了盒子，没有拿到盒子外。', { targets: [0, 1] })
        ];
      }
      case 'two-transfers':
        return [
          numeric('first-transfer-a', '算第一步后甲盒的数量', '只做第一次转移，从甲盒取走这几颗后，甲盒还有几颗？', a - c,
            '从甲盒原有的颗数中减去第一次拿出的颗数。'),
          numeric('first-transfer-b', '算第一步后乙盒的数量', '只做第一次转移，乙盒收到珠子后有几颗？', b + c,
            '第一次乙盒收到珠子，用原有数加收到的数。', { targets: [1] }),
          choose('second-transfer', '判断第二次变化的方向', '第二次乙盒把一些珠子放回甲盒，甲盒数量怎样变？',
            '增加', ['增加', '减少', '没变'], '只看第二次写“放回”哪个盒。', { targets: [0] })
        ];
      case 'bus-stops': {
        const first = a - b + c;
        return [
          numeric('first-unboarding', '先算第一站下车后的人数', '只发生第一站下车这一步，车上暂时还剩几人？', a - b,
            '从原有乘客数减去下车人数，先不算随后上来的人。', { targets: [0, 1] }),
          numeric('first-departure', '再算第一站开车人数', `下车后有 ${a - b} 人，随后 ${c} 人上车。第一站开车时几个人？`,
            first, '开车时包括刚刚上车的人。', { requires: ['first-unboarding'], targets: [0, 1] }),
          numeric('second-unboarding', '在第一站结果上做第二站的减法', `开到第二站时有 ${first} 人。第二站先下车 ${e} 人，这时剩几人？`,
            first - e, '从上一站开车时的人数开始，扣掉第二站下车的人。', { requires: ['first-departure'], targets: [1] })
        ];
      }
      case 'stock-table':
        return [
          numeric('morning-stock', '先算早上变化后的库存', '只发生表里的早上这一行变化，仓库还剩几个？', a - b,
            '“领走”会让仓库里的数量减少。'),
          numeric('noon-stock', '更新中午后的库存', `早上结束还有 ${a - b} 个，再做表里中午这行变化。中午结束有几个？`,
            a - b + c, '“存入”让库存变多，在早上的结果上继续算。', { requires: ['morning-stock'] })
        ];
      case 'climb-last-step': {
        if (d === 3) {
          return [numeric('previous-start', '从竿顶倒推第二次开始的位置', '第二次从哪里开始，爬完这一段就到顶？', a - b,
            '用竹竿全高减去第二次往上爬的米数。')];
        }
        return [numeric('net-change', '求一次爬完又滑下的净升高', '还没到顶时，爬完又下滑，合起来净升几米？', a - b,
          '向上爬加上米数，向下滑减去米数。'), choose('last-climb', '到顶就停', '最后一次已经到了顶，还要扣掉一次下滑吗？',
          '不用', ['不用', '要扣掉'], '题目问的是到顶那次，看看它到顶后会不会再滑。', { requires: ['net-change'] })];
      }
      case 'climb-and-slip':
      case 'height-after-slide': {
        const both = q.form === 'height-after-slide';
        const gain = a - b;
        return [
          numeric('net-change', '算未到顶时一整天的净升高', `没到顶的一天，白天爬 ${a} 米，夜里滑 ${b} 米。和早上比，晚上净升高几米？`,
            gain, '白天向上加，夜里向下减，两步合起来算。', { targets: both ? [0, 1] : [0] }),
          ...(both ? [
            numeric('previous-nights', '合计指定日之前几夜的位置变化', `每个完整的昼夜净升高 ${gain} 米。第 ${c} 天还没开始爬，已经过了几夜？`,
              c - 1, '只数今天以前的夜晚，今天还没开始。', { requires: ['net-change'], targets: [0, 1] }),
            numeric('daytime-peak', '算该日白天爬到的高度', `在第 ${c} 天开始时，离地 ${(c - 1) * gain} 米。白天又爬 ${a} 米，爬到离地几米？`,
              (c - 1) * gain + a, '白天上爬时，加上今天白天爬的米数。', { requires: ['previous-nights'], targets: [0, 1] })
          ] : [
            choose('last-day-no-slide', '区分到顶当天和普通昼夜', '白天已经先到顶了。计算到顶时间时，还要把当天夜里下滑算进去吗？',
              '不用', ['要算进去', '不用'], '题目问第一次到顶的那一刻，到顶后就停。')
          ])
        ];
      }
    }
    return [];
  }

  function selectConditions(q) {
    const [a, b, c, d, e] = q.parameters;
    switch (q.form) {
      case 'subset-total': {
        const names = ['故事书', '画册', '连环画'];
        return [
          choose('excluded-category', '确定应该去掉的类', '原题合计时，哪一类书要先去掉？', names[d], names,
            '找到“不算”后面的那一类，把它划掉。'),
          choose('sum-kept-categories', '选出该相加的两类', '去掉不算的那类后，应该把哪两类书的本数相加？',
            names.filter((_, index) => index !== d).join('和'),
            [[names[0], names[1]], [names[0], names[2]], [names[1], names[2]]].map(values => values.join('和')),
            '把留下的两类书名和它们各自的本数对上。', { requires: ['excluded-category'] })
        ];
      }
      case 'two-properties': {
        const color = e < 2 ? '红色' : '蓝色';
        const shape = e % 2 ? '方形' : '圆形';
        return [
          choose('condition-intersection', '两个条件同时成立', '原题只数怎样的卡片？', '颜色和形状都符合',
            ['颜色和形状都符合', '只要颜色对', '只要形状对'], '遇到“而且”，要把两条条件都用上。'),
          choose('table-row', '找到颜色对应的表格行', '先只按颜色找，应该在哪一行？', color,
            ['红色', '蓝色'], '读题目指定的颜色，再看表格最左边的颜色标签。'),
          choose('table-column', '找到形状对应的表格列', '再按形状找，应该看哪一列？', shape,
            ['圆形', '方形'], '读题目指定的形状，再看表格最上面的列名。')
        ];
      }
      case 'nearby-distractor': {
        const name = d ? '小叶' : '小雨';
        const correct = (d ? b : a) - c;
        const other = (d ? a : b) - c;
        return [
          choose('compare-subset', '只比较题目指定的两人', '原题实际问的是哪两个人相差多少？', `${name}和小禾`,
            ['小雨和小禾', '小叶和小禾', '小雨和小叶'], '圈出“比……多”两边的人名，只抄这两个人的次数。',
            { signals: other !== correct ? [signal(0, other)] : [] }),
          choose('comparison-operation', '区分两数的差与和', '要找多跳几下，应把选好的两个次数怎样计算？',
            '较大的减去较小的', ['两个次数相加', '较大的减去较小的'], '问“多几下”是在比较两个数量相差多少。', { requires: ['compare-subset'] })
        ];
      }
      case 'sum-table-column': {
        const name = e ? '科普书' : '故事书';
        return [
          choose('read-table-columns', '定位同种书所在的列', '两组借的同一种书，应从哪一列取数？', name,
            ['科普书', '故事书', '小组名称'], '先圈书的种类，再从列名往下找两个小组。', { signals: [signal(0, e ? a + c : b + d)] }),
          numeric('second-row-book-count', '读取乙组该种书的本数', `只看乙组，借了几本${name}？`, e ? d : c,
            '用列名和乙组这一行交会的格子读数。', { requires: ['read-table-columns'] })
        ];
      }
    }
    return [];
  }

  function nestedGroups(q) {
    const [a, b, c] = q.parameters;
    const targets = q.fields.map((_, index) => index);
    switch (q.form) {
      case 'total-at-two-levels':
        return [
          numeric('number-of-inner-groups', '先数第二层的小组总数', '先只数袋，一共有几袋？', a * b,
            '袋按箱分组，每箱的袋数乘箱数。', { targets }),
          numeric('inner-unit', '分清每袋数和每箱数', '原题每一袋里放几个球？', c,
            '找的是每袋球数，先别抄每箱有几袋。', { targets: [1] }),
          choose('combine-inner-groups', '把袋数换成球数', '已经知道袋数和每袋球数，怎样求球的总数？',
            '袋数乘每袋球数', ['袋数乘每袋球数', '袋数加每袋球数', '袋数除以每袋球数'], '每个袋子的球数相同，把各袋的球都加上。',
            { targets: [1], requires: ['number-of-inner-groups', 'inner-unit'] })
        ];
      case 'share-combined':
      case 'share-across-shelves': {
        const shelves = q.form === 'share-across-shelves';
        return [
          numeric(shelves ? 'number-of-inner-groups' : 'combined-total', shelves ? '先求所有层数' : '先求所有球的数量',
            shelves ? '还没有分书时，所有书架合起来有几层？' : '把各盒倒在一起，还没分给小组时一共有几个球？',
            a * b, shelves ? '每个书架层数相同，用书架数量乘每个书架的层数。' : '每盒球数相同，先把各盒合在一起。', { targets }),
          ...(shelves ? [
            choose('divide-by-layers', '选择分书时的份数', '用书的总数做平均分时，应该除以哪个量？',
              '所有书架的总层数', ['所有书架的总层数', '书架个数', '每个书架的层数'],
              '每层得到一份，所以份数按所有层一起数。', { targets: [1] })
          ] : [
            choose('divide-by-groups', '选择平均分所用的份数', '把球倒在一起以后，分成几份由题目里的哪个量决定？',
              '小组的个数', ['小组的个数', '倒空之前的盒数', '原来的每盒球数'],
              '把每个小组看成一份。原来的盒子已经倒空。', { targets: [1] })
          ])
        ];
      }
      case 'reverse-per-level':
        return [
          numeric('intermediate-quantity', '第一层先按盒数均分', '平均分进盒子后、还没分到袋子前，一盒有几颗？', b * c,
            '先把珠子总数平均分给各个盒。'),
          choose('second-level-divisor', '按每盒的袋数再次平均分', '一个盒中的珠子还要再分成几份？',
            `${b} 份`, [`${a} 份`, `${b} 份`, `${a * b} 份`], '只看一个盒，再数它里面的袋数。', { requires: ['intermediate-quantity'] })
        ];
      case 'scale-per-group': {
        const before = c === 1 ? b * 2 : b;
        const after = [b * 2, b, b * 3][c];
        return [
          choose('which-factor-changes', '找每排数还是排数在变', '题目说的变化发生在哪一个量上？', '每排的桌子数',
            ['每排的桌子数', '排数', '两个都变'], '题里说排数不变，变化的是一排里面的桌子。'),
          numeric('scaled-group-size', '先对一排应用倍数', `只看一排，原来有 ${before} 张。题目说的变化发生后，一排变成几张？`,
            after, '先只改每排的数量，最后再把每排合起来。', { requires: ['which-factor-changes'] })
        ];
      }
    }
    return [];
  }

  function problemTarget(q) {
    const [a, b, c, d, e] = q.parameters;
    switch (q.form) {
      case 'product-minus':
        return [
          choose('target-quantity', '区分起初总量与后来余量', '这道题最后问的是哪一个量？', d ? '拿走之前一共有多少块' : '拿走以后还剩多少块',
            ['拿走之前一共有多少块', '拿走以后还剩多少块', '拿走多少块'], '看题目最后一句里写的是“原有”还是“还剩”。',
            { signals: [signal(0, d ? a * b - c : a * b)] }),
          choose('first-total-operation', '用每盒数求起初总量', '要先找拿走前的数量，按盒数和每盒块数应该怎么求？',
            '盒数乘每盒块数', ['盒数乘每盒块数', '盒数加每盒块数', '盒数减拿走的块数'], '每盒块数一样多，按盒数重复加。')
        ];
      case 'compare-products':
        return [
          numeric('first-total', '分别求一班的椅子数', '只算一班，共摆了多少把？', a * b,
            '用一班的排数乘一班每排放的把数。'),
          numeric('second-total', '分别求二班的椅子数', '只算二班，共摆了多少把？', c * d,
            '现在只取二班的排数和每排数量，各班的数据不混用。'),
          choose('compare-two-totals', '区分求差和求和', '想求两个班一共相差几把，最后怎样用这两个总数？',
            '较大的减较小的', ['较大的减较小的', '两个总数相加', '两个总数相乘'], '“相差”问的是一边比另一边多出来多少。',
            { signals: [signal(0, a * b + c * d)] })
        ];
      case 'leftover-only':
        return [
          choose('target-quantity', '确认要填的是剩余张数', '这道题最终要填哪一个量？', '没装进包的张数',
            ['没装进包的张数', '装满的包数', '已经装进包的张数'], '题目问的是余下的卡片，不是装满了几包。', {
              signals: [signal(0, b), signal(0, a * b)]
            }),
          numeric('packed-cards', '求装满的包一共用掉多少张', `已装满 ${b} 包，每包有 ${a} 张。已经装进包里的有多少张？`, a * b,
            '按每个整包有几张重复加，找已经装走的量。', { requires: ['target-quantity'] })
        ];
      case 'same-story-new-question': {
        const cost = a * b + c;
        return [
          choose('target-quantity', '区别总价、给的钱与找回的钱', '题目最后要填哪一个量？', e ? '找回的钱' : '一共花的钱',
            ['找回的钱', '一共花的钱', '交给店员的钱'], '先圈出最后问的是“花了”还是“找回”。', {
              signals: [signal(0, e ? cost : d), signal(0, cost + d)]
            }),
          numeric('first-total', '先算买铅笔的费用', '只算买铅笔花了多少元？', a * b,
            '把表中的铅笔单价乘购买铅笔的支数。'),
          ...(e ? [numeric('all-cost', '算出两种商品共花多少钱', `铅笔花了 ${a * b} 元，再加一本本子，一共花多少元？`, cost,
            '再从表里取本子的单价，把两类商品的花费合起来。', { requires: ['first-total'] })] : [])
        ];
      }
      case 'multiply-and-compare': {
        const first = a * b;
        return [
          numeric('first-total', '先算甲组的总量', '只算甲组一共折了多少只纸鹤？', first,
            '每人折的数量相同，把甲组每个人折的数量都合起来。', { targets: [0, 1] }),
          choose('other-group-relation', '辨认另一组相差还是成倍', `已知甲组一共折了 ${first} 只，怎样算乙组一共折的数量？`,
            d ? `用甲组数乘 ${c}` : `给甲组数加 ${c}`, [`用甲组数乘 ${c}`, `给甲组数加 ${c}`, `用甲组数减 ${c}`],
            '按原题比较句找“倍”还是“多……只”。', { requires: ['first-total'], targets: [0, 1] })
        ];
      }
    }
    return [];
  }

  function direction(q) {
    const [a, b, c, d] = q.parameters;
    switch (q.form) {
      case 'opposite-direction': {
        const landmark = places[a];
        const reference = places[(a + b) % places.length];
        return [
          choose('reference-point', '交换参照点', `先看题目的第二问。现在要站在哪个地点看另一个地点？`,
            landmark, [landmark, reference], '第二问里“某地点的哪一面”，“某地点”就是这次的参照点。',
            { signals: [signal(0, winds[c])] }),
          choose('opposite-axis', '识别方向的反向配对', '刚才的位置换过来看，比较的两边是怎样的关系？',
            '两个方向相对', ['两个方向相对', '两个方向相同', '两个方向拐直角'],
            '两地点之间沿原线回看，方向就顺着原来的线倒过来。', { requires: ['reference-point'] })
        ];
      }
      case 'read-map': {
        const positions = ['正上方', '正右边', '正下方', '正左边'];
        const landmark = places[(a + 1 + (c + b) % 4) % 5];
        const center = places[a];
        return [
          choose('map-orientation', '明确地图上方对应北', '原题这张校园图，上方对应什么方向？', '北', winds,
            '找到题干说明的“上方是北”。'),
          choose('map-relative-position', '从指定参照点读相对位置', `以${center}为起点，${landmark}在图上的哪个位置？`, positions[c], positions,
            '先在图上找到参照点，再从那里朝要找的地点移动一格。')
        ];
      }
      case 'route-undo': {
        const other = (a + (d ? 1 : 3)) % 4;
        return [
          choose('reverse-route-order', '回程先反走最后一段', '沿原路返回时，一开始倒着走去程的哪一段？', '去程第二段',
            ['去程第二段', '去程第一段', '从哪里开始都行'], '现在站在去程最后到的地方，先回到上一个转弯处。', {
              targets: [0, 1], signals: [signal(0, opposite(a)), signal(1, opposite(other))]
            }),
          choose('reverse-final-direction', '倒转第二段的方向', `去程最后是向${winds[other]}走。沿这一段倒着走，要向哪边？`, opposite(other), winds,
            '把最后那段路线指给自己看，手指反方向就是回去的方向。', { targets: [0], requires: ['reverse-route-order'] }),
          choose('reverse-start-direction', '倒转第一段的方向', `去程第一段向${winds[a]}走。回程倒着走这段时，要向哪边？`, opposite(a), winds,
            '沿同一段路线回头走，把原来的方向换成相对的一边。', { targets: [1], requires: ['reverse-route-order'] })
        ];
      }
    }
    return [];
  }

  function classification(q) {
    const [a, b, c, d, e] = q.parameters;
    switch (q.form) {
      case 'choose-rule':
        return [choose('classification-rule', '找分组所用的特征', '要决定一块新积木放在哪组，先对照它的哪个特点就够了？',
          q.fields[0].expected, ['颜色', '形状', '大小'], '只读两组名称里不同的词，再看它跟新积木的哪个特点有关。')];
      case 'count-pictogram': {
        const names = ['跑步', '跳绳', '踢球'];
        const counts = [a, b, c];
        const drawing = names.map((name, index) => [name, '● '.repeat(counts[index]).trim()]);
        return [
          choose('read-symbol-row', '选出应该数的那一行', '原题该去数表格的哪一行？', names[d], names,
            '圈出题目问到的活动名称，再去表里找同名的一行。'),
          choose('pictogram-unit', '确认一个统计符号代表几人', '表里每一个圆点代表什么？', '1 名同学',
            ['1 名同学', '2 名同学', '一个班'], '先看题里说明每个圆点的意思，再数符号。'),
          numeric('count-target-symbols', '只数问到的一行的圆点', `只看${names[d]}这一行，一共画了几个圆点？`, counts[d],
            '用手指按顺序一个一个数，数过的圆点不回头再数。', {
              diagram: table(['活动', '记录'], [drawing[d]]), requires: ['read-symbol-row', 'pictogram-unit']
            })
        ];
      }
      case 'regroup':
        return [
          choose('regroup-rule', '根据分类标准选同一行或列', '原题问的各类数量，应怎样选择要加的两格？',
            e ? '同一列' : '同一行', ['同一列', '同一行', '沿对角线'], '看这次问颜色还是形状，再对照左边行名和上方列名。', { targets: [0, 1] }),
          choose('regroup-first-entries', '找第一格答案需要的两个数', `要答“${q.fields[0].label}”，这两个数从哪里找？`,
            e ? '两种颜色的圆形数量' : '红色的两种形状数量',
            ['两种颜色的圆形数量', '红色的两种形状数量', '蓝色的两种形状数量'],
            '第一格问哪一类，就只合计属于该类的两格。', { targets: [0], requires: ['regroup-rule'] }),
          choose('regroup-second-entries', '找第二格答案需要的两个数', `要答“${q.fields[1].label}”，这两个数从哪里找？`,
            e ? '两种颜色的三角形数量' : '蓝色的两种形状数量',
            ['两种颜色的三角形数量', '蓝色的两种形状数量', '红色的两种形状数量'],
            '第二格是另一类，换到对应的一行或一列再取数。', { targets: [1], requires: ['regroup-rule'] })
        ];
      case 'missing-and-compare':
        return [
          numeric('known-categories-total', '先合计两个已知小组人数', '只把画画组和跳舞组加起来，共几人？', a + b,
            '读表里已经填数的两行，再把这两个数相加。', { targets: [0, 1] }),
          choose('missing-category', '从总数中分出未知类别', `已知画画组和跳舞组合计 ${a + b} 人。从总人数里怎样找唱歌组？`,
            '减去这两组的合计人数', ['减去这两组的合计人数', '加上这两组的合计人数', '只减掉画画组'],
            '把两组已知人数从总人数中拿掉，剩下的就是未知的唱歌组。', { targets: [0, 1], requires: ['known-categories-total'] }),
          choose('compare-category', '确定相差题的另一组', '最后求相差几人时，除了唱歌组，还应选哪一组？',
            d ? '跳舞组' : '画画组', ['跳舞组', '画画组', '全部小组'], '看问题最后一句指名和唱歌组比较的是哪一组。', { targets: [1] })
        ];
      case 'classify-by-two-steps': {
        const color = e ? '红色' : '蓝色';
        return [
          choose('first-filter', '先按颜色挑选', '第二次分类之前，要先只留下哪种颜色的积木？', color,
            ['红色', '蓝色', '两种颜色都留下'], '找到题目指定颜色的那一组，再按形状分。', { targets: [0, 1, 2] }),
          numeric('triangle-category', '在所选颜色里读三角形数量', `只看${color}三角形，图中有几块？`, e ? a : c,
            '找到按形状分出的三角形那一组，一个一个数。', { targets: [0, 2], requires: ['first-filter'] }),
          numeric('round-category', '在所选颜色里读圆形数量', `只看${color}圆形，图中有几块？`, e ? b : d,
            '找到按形状分出的圆形那一组，一个一个数。', { targets: [1, 2], requires: ['first-filter'] })
        ];
      }
    }
    return [];
  }

  function logicDeduction(q) {
    const [a, b] = q.parameters;
    if (q.form === 'weighing-light-ball') {
      return [
        numeric('off-scale-size', '算出没放上天平的一组', `一共有 ${a} 个球，左、右盘各放 ${a / 3} 个。没放上去的有几个？`,
          a / 3, '从所有的球里分别扣掉左盘、右盘的球。'),
        choose('balance-elimination', '用天平结果排除不可能的组',
          b ? '左右盘的球一样多。一盘更轻，另一盘的球还可能是那个轻球吗？' :
            '左右两盘的球一样多，而且一样重。轻球还可能在这两盘上吗？',
          '不可能', ['有可能', '不可能', '不确定'],
          b ? '如果重的一盘有轻球，它就应该更轻。' : '如果某盘里有轻球，那一盘就会更轻。')
      ];
    }
    const colors = b ? ['苹果', '梨'] : ['红球', '蓝球'];
    return [
      choose('exclude-label', '根据错标签排除混合', '贴着“混合”的盒子，里面会是什么情况？', '只有一种',
        ['只有一种', '两种都有', '盒子里没有东西'], '它的标签也贴错了，所以不能是两种混合。'),
      choose('single-pick-meaning', '理解抽一次为什么够用', `如果从“混合”标签那盒拿到${colors[0]}，就知道这个盒里装的是什么？`,
        `全是${colors[0]}`, [`全是${colors[0]}`, `全是${colors[1]}`, `${colors[0]}和${colors[1]}都有`],
        '先用错标签确定盒里只有一种，再用抽到的物品认出那一种。', { requires: ['exclude-label'] })
    ];
  }

  function optimization(q) {
    const [a, b, c] = q.parameters;
    switch (q.form) {
      case 'queue-order':
        return [
          choose('short-first', '找两个人都在等谁', '看「题目顺序」这张图。第 2 人和第 3 人一开始都在等谁做完？', '第一位',
            ['第一位', '第二位', '第三位'], '看第 2 人和第 3 人的虚线，找它们开头那一段和谁的实线对齐。'),
          choose('choose-shortest', '先安排用时最短的人', '第一位的用时算进两个人的等待里。为了让总等待最少，第一位应选谁？',
            '用时最短的人', ['用时最短的人', '用时最长的人', '选谁都一样'], '被重复等待的这一项，尽量用三个数字中最小的。',
            { requires: ['short-first'] }),
          numeric('third-person-wait', '累加排在前两位的用时', `先做 ${a} 分钟的，再做 ${b} 分钟的。第三个人要等几分钟？`,
            a + b, '第三个人前面有两人，要把前两人的用时都加起来。', { requires: ['choose-shortest'] })
        ];
      case 'take-stones':
        return [
          numeric('pair-total', '定出两人一轮合取的数量', `对手一次最多拿 ${a} 颗。想让他拿尽上限时你还能拿 1 颗，一轮两人应合拿几颗？`,
            a + 1, '先拿对方最多能拿的数，再给自己留最少 1 颗。'),
          choose('leave-a-complete-group', '理解先手为什么要留下整组', `把后面的每一轮都按 ${a + 1} 颗算。第一次取完后，最好给对手留下什么样的数量？`,
            '刚好分成若干整组', ['刚好分成若干整组', '整组以后还多几颗', '随便剩多少'],
            '这样每轮都可以让对方先拿、自己补齐最后几颗。', { requires: ['pair-total'] }),
          numeric('stones-remainder', '找整组之外应先取的颗数', `把 ${b * (a + 1) + c} 颗按每组 ${a + 1} 颗分，凑好整组后有几颗分在组外？`,
            c, '把能凑出的整组先圈起来，只数还留在外面的。', { requires: ['leave-a-complete-group'] })
        ];
      case 'cake-cuts':
        return [
          choose('cut-intersections', '判断怎样让新增块数最多', '第二刀怎样下，才能让它同时切开原来的两块？',
            '与第一刀的切线相交', ['与第一刀的切线相交', '和第一刀平行', '沿第一刀重新切'], '让第二刀穿过前一条切线的两边。'),
          numeric('cut-intersection-count', '求当前切线最多碰到几条旧线', `下第 ${a} 刀之前已经有几条切线？`, a - 1,
            '第几刀表示当前要下的刀，前面已有的刀少一刀。'),
          numeric('new-pieces-per-cut', '求最后一刀最多增加几块', `最后一刀最多遇到 ${a - 1} 个交点。这些交点会把新切线分成几段？`,
            a, '交点的前后都有一段，像数直线上的间隔一样数。', { requires: ['cut-intersection-count'] })
        ];
    }
    return [];
  }

  function ageDifference(q) {
    const [child, ratio, years] = q.parameters;
    const onePart = child + years;
    const adult = ratio * onePart - years;
    const gap = adult - child;
    const extra = ratio - 1;
    const agePartDiagram = table(['人物', '同样长的份数'], [
      ['小雨', '［━━］'],
      ['姑姑', '［━━］'.repeat(ratio)]
    ]);
    return [
      choose('age-target-quantity', '区分到时几岁和经过几年', '题目最后问的是哪一个量？',
        '从现在到那一年经过几年', ['从现在到那一年经过几年', '小雨到那一年几岁', '姑姑到那一年几岁'],
        '圈出“几年后”。小雨到那一年的年龄还要和今年的年龄比较。',
        { signals: [signal(0, onePart), signal(0, ratio * onePart)] }),
      numeric('age-gap-now', '求现在的年龄差', '只看今年，姑姑比小雨大几岁？', gap,
        '两人今年的年龄先对齐，用较大的减去较小的。'),
      numeric('age-gap-in-one-year', '比较两人同时大一岁后的年龄', '两人都再长 1 岁以后，姑姑比小雨大几岁？', gap,
        '给两个人今年的年龄都加 1，再用姑姑的新年龄减去小雨的新年龄。', { requires: ['age-gap-now'] }),
      numeric('age-extra-parts', '数成倍比较中多出来的份数', `到姑姑是小雨 ${ratio} 倍的那年，小雨算 1 份。看图，姑姑比小雨多几份？`,
        extra, '从左边对齐两行，先遮住两行都有的第一份，再数姑姑剩下的份数。',
        { diagram: agePartDiagram, signals: gap % ratio === 0 ? [signal(0, gap / ratio - child)].filter(item => Number(item.value) >= 0) : [] }),
      choose('age-gap-as-parts', '把多出来的份数对应年龄差', '多出来的这些份合起来，表示这两个人的哪个量？',
        '两人相差的年龄', ['两人相差的年龄', '小雨的年龄', '两人的年龄和'],
        '把和小雨一样长的第一份划去，看到的一段只属于姑姑。', { requires: ['age-extra-parts', 'age-gap-in-one-year'] }),
      numeric('age-one-part', '用年龄差和多出来的份数求一份', `多出来的份数合起来是 ${gap} 岁，一共有 ${extra} 个同样长的格子。一个格子是多少岁？`,
        onePart, '把年龄差平均分到那些多出来的格子中，找一格的年龄。', { requires: ['age-gap-as-parts'] }),
      choose('age-elapsed-years', '从未来年龄回到所问年数', `到那一年小雨 ${onePart} 岁。用哪个算式能求还要等几年？`,
        `${onePart} − ${child}`, [`${onePart} − ${child}`, `${onePart} ＋ ${child}`, `${onePart} × ${child}`],
        '从到那年时的年龄中减去现在的年龄，只保留中间经过的那段时间。',
        { requires: ['age-one-part', 'age-target-quantity'] })
    ];
  }

  function sumAndDifference(q, _legacy, replacementProbes) {
    const [a, b] = q.parameters;
    switch (q.form) {
      case 'age-difference': return ageDifference(q);
      case 'transfer-to-equal':
        return [
          numeric('current-difference', '求转移前的数量差', '还没送糖时，两人的糖果相差几颗？', b * 2,
            '用较大的糖果数减去较小的。'),
          numeric('difference-after-transfer', '同时记住一边减和一边加', '多的人给少的人 1 颗，两人的差少了几颗？', 2,
            '多的人少了 1 颗，少的人多了 1 颗，两边都在靠近。',
            { signals: [signal(0, b * 2)] })
        ];
      case 'given-sum-and-gap':
        return [
          choose('remove-the-gap', '先去掉多出来的一段', '想让两份一样多，先把甲盒多出来的那一段怎样处理？',
            '从总数中减去这一段', ['从总数中减去这一段', '给总数再加这一段', '直接把总数平分'],
            '对齐两盒的数量，看甲盒哪一段没有和乙盒重合。', { targets: [0, 1] }),
          numeric('paired-quantity', '求两等份合起来的数量', `两盒一共 ${a * 2 + b} 个。去掉甲盒多出的 ${b} 个，还剩几个？`, a * 2,
            '从总数划去多出来的那一段，剩下的才可以平均分。', { targets: [0, 1], requires: ['remove-the-gap'] }),
          choose('read-equal-share', '识别平分后是哪盒的数量', '把两个一样多的部分平分，每份表示原题哪一盒里的数量？',
            '乙盒', ['甲盒', '乙盒', '两盒合计'], '多出来的部分从甲盒拿掉，所以平分后每份和乙盒一样多。',
            { requires: ['paired-quantity'], targets: [0, 1] })
        ];
      case 'two-and-four-legs':
        return [
          numeric('legs-if-all-hens', '先统一假设每只动物两条腿', '如果全当成鸡，一共有几条腿？', (a + b) * 2,
            '只用总只数，每只先按鸡的两条腿算。', { targets: [0, 1] }),
          numeric('excess-per-rabbit', '找一只兔子比鸡多几条腿', '用 1 只兔替换 1 只鸡，会多出几条腿？', 2,
            '用兔子的四条腿减去一只鸡的两条腿。', { targets: [0, 1] }),
          numeric('actual-extra-legs', '求一共多出的腿数', `真实腿数是 ${a * 2 + b * 4} 条，暂时都按鸡算有 ${(a + b) * 2} 条。真实数比假设数多几条腿？`,
            b * 2, '比较真实腿数和假设腿数，两者的差来自换成兔子的那些。', { requires: ['legs-if-all-hens'], targets: [0, 1] }),
          ...(replacementProbes ? [
            numeric('rabbit-replacements', '从多出的腿数求需要替换几只', `还差 ${b * 2} 条腿。每换成一只兔多 2 条腿，要换几只？`,
              b, '每两个多出的腿分给一只兔，看看能分成几对。',
              { requires: ['excess-per-rabbit', 'actual-extra-legs'], targets: [0, 1] }),
            numeric('remaining-hens', '从总只数减去换成兔的只数', `一共有 ${a + b} 只，已经把 ${b} 只换成兔。还剩几只鸡？`,
              a, '一换一之后总只数不变。没有换掉的位置都是鸡。', { requires: ['rabbit-replacements'], targets: [0] })
          ] : [])
        ];
    }
    return [];
  }

  const builders = {
    'number-pattern': numberPattern,
    'minimum-needed': minimumNeeded,
    'maximum-affordable': maximumAffordable,
    'reverse-operation': reverseOperation,
    'calculation-recovery': q => calculationRecovery(q),
    'combined-constraints': combinedConstraints,
    'cycle-position': cyclePosition,
    'state-tracking': stateTracking,
    'select-conditions': selectConditions,
    'nested-groups': nestedGroups,
    'problem-target': problemTarget,
    direction,
    classification,
    'logic-deduction': logicDeduction,
    optimization,
    'sum-and-difference': sumAndDifference
  };

  return Object.freeze({ builders: Object.freeze(builders), lanternSteps, recoverySteps: q => calculationRecovery(q, true) });
});
