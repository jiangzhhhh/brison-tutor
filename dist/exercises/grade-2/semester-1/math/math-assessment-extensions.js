((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math-assessment-enrichment.js'));
  else root.MathAssessmentExtensions = factory(root.MathAssessmentEnrichment);
})(globalThis, enrichment => {
  'use strict';

  const types = [
    ['within-twenty', '20 以内加减', '计算'],
    ['no-carry-borrow', '百以内不进位不退位加减', '计算'],
    ['place-value', '数位与计算检查', '计算'],
    ['equation-relation', '算式比较与求未知数', '计算'],
    ['number-pattern', '数与算式的规律', '搭配与观察'],
    ['minimum-needed', '全部装下至少需要多少', '解决问题'],
    ['maximum-affordable', '按限制最多能取多少', '解决问题'],
    ['reverse-operation', '根据变化倒推原数', '解决问题'],
    ['calculation-recovery', '根据错算还原正确结果', '解决问题'],
    ['combined-constraints', '同时满足多个条件', '解决问题'],
    ['cycle-position', '按周期找指定位置', '搭配与观察'],
    ['state-tracking', '跟踪连续的数量变化', '解决问题'],
    ['select-conditions', '筛选对象和已知条件', '解决问题'],
    ['nested-groups', '分层计算与合并分组', '解决问题'],
    ['problem-target', '根据问题选择运算', '解决问题'],
    ['direction', '辨认方向与看路线', '测量与图形'],
    ['classification', '分类、计数和整理数据', '分类与整理'],
    ...enrichment.types
  ].map(([id, title, group]) => ({ id, title, group, ids: [] }));

  const oldLabels = {
    'exact-ten': '个位和恰好是十', 'over-ten': '个位和超过十', 'zero-ones': '个位是零时退位',
    'borrow-ones': '个位非零时退位', 'add-add': '连续加', 'subtract-subtract': '连续减',
    'add-subtract': '先加后减', 'subtract-add': '先减后加',
    multiplication: '直接算积', 'missing-left': '补左边的乘数', 'missing-right': '补右边的乘数',
    'below-product': '小于指定数时的最大乘数', 'above-product': '大于指定数时的最小乘数',
    division: '直接算商', 'left-add': '乘法在加号右侧', 'right-add': '乘法在加号左侧',
    'left-subtract': '乘法在减号右侧', 'right-subtract': '乘法在减号左侧',
    'grouped-add': '先合并包数再相乘', 'grouped-subtract': '先求剩下的包数再相乘',
    'subtract-sum': '减去两数的和', 'sum-then-subtract': '括号里先加再减',
    'subtract-difference': '减去两数的差', rows: '数行列并求总数', 'uneven-rows': '行数不齐时求总数', 'missing-dot': '补成完整点阵',
    'more-or-less': '比较相差多少', 'known-reference': '由参照量求比较量', 'known-compared': '由比较量求参照量',
    'compare-and-sum': '求比较量再求合计', 'reverse-and-sum': '反推参照量再求合计',
    'equal-sets': '已知份数和每份数求总数', 'select-table-row': '选对表格行再算总数',
    'share-stickers': '已知人数求每人多少', 'pack-blocks': '已知每份数求份数',
    'return-after': '先用去再归还', 'middle-return-after': '先用去再归还，求中间量',
    'lend-twice': '连续借出', 'middle-lend-twice': '连续借出，求中间量',
    'refill-then-lend': '先补充再借出', 'middle-refill-then-lend': '先补充再借出，求中间量',
    bill: '按件计价再加一项', 'price-list': '从价目表取数再算费用',
    'compare-packages': '读题干比较单价', 'compare-labels': '读表格比较单价',
    'small-object': '用厘米描述物体长度', 'large-object': '用米描述物体长度',
    'equal-units': '不同单位表示相同数量', 'near-unit': '换成同一单位后比大小',
    'zero-mark': '从零刻度量长度', 'offset-mark': '从非零刻度量长度',
    'offset-and-compare': '先读尺子，再和指定长度比较', 'compare-pencil': '比较两段长度',
    acute: '认锐角', right: '认直角', obtuse: '认钝角',
    outline: '数外边', interior: '数内部线段', 'all-segments': '合数内外线段',
    'distance-from-flags': '由物体个数求总长度', 'flags-from-distance': '由长度求数量，两端都放',
    'one-end': '只有一端放物体', 'no-ends': '两端都不放',
    'five-minute-marks': '读整五分的时刻', 'minute-marks': '读非整五分的时刻',
    'later-same-hour': '向后推时刻，同一小时', 'clock-plus': '向后推时刻，跨整点',
    'same-hour': '同一小时内求时长', 'cross-hour': '跨整点求时长',
    'latest-start': '根据截止时刻倒推', 'activity-with-break': '看安排表扣除休息',
    outfits: '上衣和裤子搭配', 'two-digit-numbers': '不重复摆两位数', 'even-numbers': '不重复摆偶数',
    'one-pair-excluded': '排除不允许的搭配', 'opposite-view': '由对面看左右顺序',
    'remove-one': '拿走一个后从对面看', 'four-faces': '看站位判断看到的面'
  };

  function registerAll(api) {
    const { register, field, result, choice, item, range, factors, bits, digits, compare, signs, sum } = api;
    const add = (type, form, label, domains, solve, transfer = false) => register(type, form, domains, solve, transfer, label);
    const table = (headers, rows) => ({ diagram: { kind: 'table', headers, rows } });
    const small = range(1, 9);

    for (const [form, label, cross, subtract] of [
      ['plain-add', '不凑十的加法', false, false], ['bridge-add', '凑十的加法', true, false],
      ['plain-subtract', '不破十的减法', false, true], ['bridge-subtract', '破十的减法', true, true]
    ]) {
      add('within-twenty', form, label, [range(1, 20), small], (a, b) => {
        const answer = subtract ? a - b : a + b;
        if (answer < 0 || answer > 20 || (subtract ? a % 10 < b : a % 10 + b >= 10) !== cross) return;
        return result(`${a} ${subtract ? '－' : '＋'} ${b} ＝`, answer,
          subtract ? `从 ${a} 里去掉 ${b}，还剩 ${answer}。` : `从 ${a} 接着数 ${b} 个，得到 ${answer}。`);
      });
    }
    for (const subtract of [false, true]) {
      const sign = subtract ? '－' : '＋';
      add('no-carry-borrow', subtract ? 'plain-subtract' : 'plain-add', subtract ? '两位数不退位' : '两位数不进位',
        [range(10, 99), range(1, 89)], (a, b) => {
          const total = subtract ? a - b : a + b;
          if (total < 0 || total > 99 || (subtract ? a % 10 < b % 10 : a % 10 + b % 10 >= 10)) return;
          return result(`${a} ${sign} ${b} ＝`, total, `相同数位对齐，先算个位，再算十位，得 ${total}。`, '得数', { notation: true });
        });
    }
    add('carry', 'one-digit', '两位数加一位数进位', [range(10, 99), small], (a, b) => {
      if (a % 10 + b < 10 || a + b > 100) return;
      return result(`${a} ＋ ${b} ＝`, a + b, `个位凑满十，向十位进 1，和是 ${a + b}。`, '得数', { notation: true });
    });
    add('borrow', 'one-digit', '两位数减一位数退位', [range(20, 100), small], (a, b) => {
      if (a % 10 >= b) return;
      return result(`${a} － ${b} ＝`, a - b, `个位不够减，先从前一位退 1，差是 ${a - b}。`, '得数', { notation: true });
    });
    add('place-value', 'compose', '根据十位和个位组数', [small, digits], (a, b) =>
      result(`${a} 个十和 ${b} 个一合起来是多少？`, a * 10 + b, `${a} 个十是 ${a * 10}，再加 ${b} 得 ${a * 10 + b}。`));
    add('place-value', 'carry-check', '判断竖式中的进位或退位', [range(20, 85), range(10, 65), bits], (a, b, subtract) => {
      const total = subtract ? a - b : a + b;
      if (total < 0 || total > 100) return;
      const needs = subtract ? a % 10 < b % 10 : a % 10 + b % 10 >= 10;
      const action = subtract ? '退位' : '进位';
      return item(`用竖式算 ${a} ${subtract ? '－' : '＋'} ${b}。个位需要${action}吗？最后得多少？`,
        [{ label: `需要${action}吗`, options: ['需要', '不需要'], expected: needs ? '需要' : '不需要' }, field('得数', total)],
        `个位是 ${a % 10} 和 ${b % 10}，${needs ? '需要' : '不需要'}${action}。得数是 ${total}。`);
    }, true);
    add('place-value', 'swap-digits', '比较交换十位和个位后的数', [small, small], (a, b) => {
      if (a === b) return;
      const first = a * 10 + b;
      const next = b * 10 + a;
      return result(`${first} 的十位和个位交换后，新数与原数相差多少？`, Math.abs(first - next),
        `交换后是 ${next}，用大数减小数，差是 ${Math.abs(first - next)}。`);
    }, true);
    add('equation-relation', 'missing-addend', '已知和与一部分，求另一部分', [range(4, 45), range(5, 48), bits],
      (a, b, reverse) => result(`${reverse ? `□ ＋ ${a}` : `${a} ＋ □`} ＝ ${a + b}`, b, `${a + b} － ${a} ＝ ${b}。`, '方框里的数'));
    add('equation-relation', 'missing-subtraction', '补被减数或减数', [range(4, 45), range(5, 48), bits],
      (a, b, reverse) => result(`${reverse ? `□ － ${a}` : `${a + b} － □`} ＝ ${b}`, reverse ? a + b : a,
        reverse ? `用差加减数，${b} ＋ ${a} ＝ ${a + b}。` : `用被减数减去差，${a + b} － ${b} ＝ ${a}。`, '方框里的数'));
    add('equation-relation', 'compare-expressions', '比较加减或乘除算式', [factors, factors, factors, bits],
      (a, b, c, mixed) => {
        const [left, right] = mixed ? [a * b, a + c] : [a * b, b * c];
        return choice(`${a} × ${b}  ○  ${mixed ? `${a} ＋ ${c}` : `${b} × ${c}`}`, signs, compare(left, right),
          `左边是 ${left}，右边是 ${right}，应填 ${compare(left, right)}。`);
      }, true);
    add('quotient', 'missing-dividend', '已知除数和商，补被除数', [small, small], (a, b) =>
      result(`□ ÷ ${a} ＝ ${b}`, a * b, `商乘除数是被除数，${b} × ${a} ＝ ${a * b}。`, '方框里的数'), true);
    add('quotient', 'missing-divisor', '已知被除数和商，补除数', [small, factors], (a, b) =>
      result(`${a * b} ÷ □ ＝ ${b}`, a, `因为 ${a} × ${b} ＝ ${a * b}，所以除数是 ${a}。`, '方框里的数'), true);
    add('product', 'sum-to-product', '把相同加数连加写成乘法', [range(2, 8), range(2, 8)], (a, b) => {
      if (a === b) return;
      const expected = `${a} × ${b}`;
      return choice(`${Array(b).fill(a).join(' ＋ ')} 可以写成哪个乘法算式？`,
        [`${a} × ${a}`, expected, `${b} × ${b}`], expected, `有 ${b} 个 ${a} 相加，可以写成 ${expected}。`);
    }, true);
    add('order', 'division-mixed', '除法与加减混合', [factors, factors, range(2, 15), bits], (a, b, c, subtract) =>
      item(`${c + b} ${subtract ? '－' : '＋'} ${a * b} ÷ ${a} ＝`,
        [field('第一步的得数', b), field('最后的得数', subtract ? c : c + b * 2)],
        `先算 ${a * b} ÷ ${a} ＝ ${b}，再算前面的${subtract ? '减' : '加'}法。`), true);
    add('number-pattern', 'equal-jumps', '等量变化并补数列', [range(2, 21), range(2, 9), bits], (start, step, reverse) => {
      const values = range(0, 4).map(index => start + index * step);
      if (reverse) values.reverse();
      return result(`按规律填数：${values.slice(0, 3).join('，')}，□，${values[4]}。`, values[3],
        `相邻两个数每次${reverse ? '减少' : '增加'} ${step}，空格是 ${values[3]}。`, '方框里的数');
    });
    add('number-pattern', 'reversed-digit-difference', '两位数正反相减的规律', [range(1, 3), range(4, 8), bits], (ones, tens, gap) => {
      const examples = range(tens - 3, tens - 1).filter(n => n > ones);
      if (examples.length < 2 || tens + gap > 9) return;
      const show = n => `${n * 10 + ones}－${ones * 10 + n}＝${9 * (n - ones)}＝9×${n - ones}`;
      const target = tens + gap;
      return item(`找规律：${examples.map(show).join('，')}。照这个规律完成：${target * 10 + ones}－${ones * 10 + target}＝□＝9×□。`,
        [field('差', 9 * (target - ones)), field('乘数', target - ones)],
        `十位与个位相差 ${target - ones}，正反相减的差是 9 × ${target - ones} ＝ ${9 * (target - ones)}。`);
    }, true);

    for (const remainder of [false, true]) {
      const domain = [range(2, 8), range(2, 8), remainder ? range(1, 7) : [0], bits];
      add('minimum-needed', remainder ? 'all-with-extra' : 'all-exact', remainder ? '有余下的人或物，必须多用一份' : '恰好分完，求最少份数',
        [...domain.slice(0, 3), range(0, 2)], (each, full, left, scenario) => {
          if (left >= each) return;
          const total = each * full + left;
          const count = full + Number(left > 0);
          const context = [
            [`有 ${total} 颗球，每盒最多装 ${each} 颗。全部装完，至少需要几个盒子？`, '个盒子', '盒子的数量'],
            [`${total} 人要同时过河，每条船最多坐 ${each} 人。至少需要几条船？`, '条船', '船的数量'],
            [`有 ${total} 个玉米，每次最多运 ${each} 个。全部运完，至少要运几次？`, '次', '运的次数']
          ][scenario];
          const [prompt, unit, label] = context;
          return result(prompt, count, `${full} ${unit}能处理 ${each * full}。${left ? `还剩 ${left}，再用一份，共 ${count} ${unit}。` : '刚好全部完成。'}`,
            label, { divisionSteps: [[each, full]] });
        }, remainder);
      add('maximum-affordable', remainder ? 'budget-extra' : 'budget-exact', remainder ? '剩下的钱不够再买一件' : '钱刚好用完，求最多件数',
        domain, (price, full, left, pencil) => {
          if (left >= price) return;
          const budget = full * price + left;
          return result(`有 ${budget} 元，${pencil ? '一盒彩笔' : '一个本子'} ${price} 元。最多能买多少${pencil ? '盒' : '个'}？`,
            full, `买 ${full} 件用 ${full * price} 元，剩 ${left} 元，少于再买一件需要的 ${price} 元。`,
            '得数', { divisionSteps: [[price, full]] });
        }, remainder);
    }
    add('minimum-needed', 'add-capacity', '已有容器，求至少再加几个', [factors, range(2, 6), range(1, 16), bits],
      (each, ready, shortage, tables) => {
        const total = ready * each + shortage;
        const extra = Math.ceil(shortage / each);
        return result(tables ? `有 ${total} 人来吃饭，每张桌最多坐 ${each} 人。已摆好 ${ready} 张桌，至少还要几张桌？` :
          `有 ${total} 本书，每箱最多放 ${each} 本。已有 ${ready} 个箱子，至少还要几个箱子？`,
          extra, `已有的能容纳 ${ready * each}，还差 ${shortage}。${extra} 份才装得下这些余量。`,
          tables ? '还需桌数' : '还需箱数', { divisionSteps: [[each, Math.floor(shortage / each)]] });
      }, true);
    add('maximum-affordable', 'full-packs-and-left', '最多能装满几份，再求剩余', [factors, range(2, 8), range(0, 7)],
      (each, full, left) => {
        if (left >= each) return;
        return item(`有 ${each * full + left} 个面包，每袋必须放满 ${each} 个才算一袋。最多装几袋？还剩几个？`,
          [field('装满的袋数', full), field('剩下的个数', left)],
          `${full} 袋用掉 ${each * full} 个，剩 ${left} 个，凑不满下一袋。`, { divisionSteps: [[each, full]] });
      }, true);
    add('maximum-affordable', 'pay-fee-first', '先扣固定费用，再求最多', [factors, range(2, 7), range(0, 7), range(3, 15)],
      (price, full, left, fee) => {
        if (left >= price) return;
        return item(`小安有 ${full * price + left + fee} 元，先付 ${fee} 元进公园。坐一次小火车 ${price} 元，最多坐几次？用完后还剩几元？`,
          [field('最多次数', full), field('剩余（元）', left)],
          `先扣门票，能用来坐车的是 ${full * price + left} 元；坐 ${full} 次后余 ${left} 元。`, { divisionSteps: [[price, full]] });
      }, true);
    add('equal-share', 'share-with-left', '按固定人数平均分，求每人和剩余', [factors, range(1, 8), range(1, 7)],
      (people, each, left) => {
        if (left >= people) return;
        return item(`把 ${people * each + left} 张贴纸平均分给 ${people} 个小朋友，每人尽量多分。每人分几张？还剩几张？`,
          [field('每人张数', each), field('剩下张数', left)],
          `每人 ${each} 张用去 ${people * each} 张，余 ${left} 张，不够让每人再多得 1 张。`, { divisionSteps: [[people, each]] });
      }, true);
    add('equal-groups', 'same-book-two-readers', '同一总量，分别求份数和每份数', [factors, factors, factors],
      (a, b, days) => {
        const pages = a * b;
        if (pages % days !== 0 || pages / days > 9 || a === days) return;
        return item(`一本书有 ${pages} 页。小青每天读 ${a} 页，小明 ${days} 天读完且每天读得一样多。小青多久读完？小明每天读几页？`,
          [field('小青用的天数', b), field('小明每天读的页数', pages / days)],
          `小青用 ${pages} ÷ ${a} ＝ ${b}（天），小明每天读 ${pages} ÷ ${days} ＝ ${pages / days}（页）。`);
      }, true);
    add('enough', 'remaining-capacity', '坐完以后还空出多少', [factors, factors, range(1, 8)], (tables, seats, free) => {
      const capacity = tables * seats;
      if (free >= capacity) return;
      return result(`每张桌可坐 ${seats} 人，共 ${tables} 张桌。来了 ${capacity - free} 人，人人坐下后还空几个座位？`,
        free, `共 ${capacity} 个座位，坐了 ${capacity - free} 人，还空 ${free} 个。`, '空座位数');
    }, true);
    add('enough', 'mixed-capacity', '不同容量合计后判断够不够', [range(2, 4), range(3, 7), range(2, 4), range(0, 8)],
      (large, each, smallTables, offset) => {
        const capacity = large * each + smallTables * (each - 1);
        const people = capacity + offset - 4;
        return choice(`大桌 ${large} 张，每张坐 ${each} 人；小桌 ${smallTables} 张，每张坐 ${each - 1} 人。${people} 人能同时坐下吗？`,
          ['够', '不够'], capacity >= people ? '够' : '不够',
          `大桌能坐 ${large * each} 人，小桌能坐 ${smallTables * (each - 1)} 人，共 ${capacity} 人。与 ${people} 人比较即可。`);
      }, true);
    add('unit-price', 'same-quantity', '买相同数量，比较实际花费', [factors, factors, range(2, 8), range(2, 8)],
      (a, b, p, q) => {
        const need = a * b;
        return choice(`甲每包 ${a} 支，卖 ${a * p} 元；乙每包 ${b} 支，卖 ${b * q} 元。只能整包买，要刚好买 ${need} 支，买哪种更便宜？`,
          ['甲', '乙', '一样'], p === q ? '一样' : p < q ? '甲' : '乙',
          `甲买 ${b} 包需 ${need * p} 元，乙买 ${a} 包需 ${need * q} 元。`, { divisionSteps: [[a, b], [b, a], [a, p], [b, q]] });
      }, true);
    add('two-step', 'total-used-and-left', '连减中分别求用去和剩下', [range(30, 85), range(5, 20), range(4, 21)],
      (total, a, b) => {
        if (a + b > total) return;
        return item(`一卷彩带长 ${total} 米，上午用 ${a} 米，下午用 ${b} 米。一共用去多少米？还剩多少米？`,
          [field('一共用去（米）', a + b), field('还剩（米）', total - a - b)],
          `一共用去 ${a + b} 米，用原长减去用掉的，剩 ${total - a - b} 米。`);
      }, true);

    for (const [form, label, sent] of [['before-giving', '送出后倒推原数', true], ['before-receiving', '收到后倒推原数', false]]) {
      add('reverse-operation', form, label, [range(15, 65), range(4, 14)], (left, change) => {
        const first = sent ? left + change : left - change;
        return result(`小禾${sent ? '送给同学' : '从同学那里收到'} ${change} 张卡片后，现有 ${left} 张。原来有几张？`,
          first, `倒着算，${left} ${sent ? '＋' : '－'} ${change} ＝ ${first}。`, '原有张数');
      });
    }
    add('reverse-operation', 'undo-two-changes', '倒着还原两次变化', [range(25, 75), range(4, 15), range(5, 18), bits],
      (final, a, b, order) => {
        const [first, second] = order ? [-a, b] : [a, -b];
        const previous = final - second;
        const start = previous - first;
        if (previous > 100 || start > 100) return;
        return item(`一盒彩纸先${first < 0 ? '拿走' : '放进'} ${a} 张，再${second < 0 ? '拿走' : '放进'} ${b} 张，盒里最后有 ${final} 张。第一次改变后有多少张？原来有多少张？`,
          [field('第一次改变后', previous), field('原有张数', start)],
          `先撤销第二次变化得 ${previous} 张，再撤销第一次变化得 ${start} 张。`);
      }, true);
    add('calculation-recovery', 'wrong-operator', '把加当减或把减当加', [range(25, 70), range(4, 14), bits],
      (a, b, correctSubtract) => {
        const wrong = a + (correctSubtract ? b : -b);
        const right = a + (correctSubtract ? -b : b);
        return result(`小禾把一个数${correctSubtract ? '减' : '加'} ${b} 错算成了${correctSubtract ? '加' : '减'} ${b}，得到 ${wrong}。正确结果是多少？`,
          right, `按错算的式子倒推，原数为 ${a}。用正确的运算得到 ${right}。`);
      });
    add('calculation-recovery', 'wrong-number', '用错了加数或减数', [range(28, 64), range(5, 18), range(4, 13), bits],
      (a, b, difference, subtract) => {
        const right = subtract ? a - b : a + b;
        const wrong = subtract ? a - (b + difference) : a + b + difference;
        return item(`小安要用一个数${subtract ? '减' : '加'} ${b}，却用了 ${b + difference}，得 ${wrong}。这个数原来是多少？正确结果是多少？`,
          [field('原来的数', a), field('正确结果', right)],
          `先用 ${wrong} ${subtract ? '＋' : '－'} ${b + difference} 找出原数 ${a}，再${subtract ? '减' : '加'} ${b} 得 ${right}。`);
      }, true);
    add('combined-constraints', 'budget-and-minimum', '同时满足预算和最低数量', [range(3, 7), range(2, 8), range(0, 2), range(0, 4)],
      (price, full, adjustment, left) => {
        if (left >= price) return;
        const minimum = full + adjustment - 1;
        const budget = full * price + left;
        return item(`每个本子 ${price} 元。老师给了 ${budget} 元，希望至少买 ${minimum} 个。这些钱够吗？这个预算下最多买几个？`,
          [{ label: '钱够吗', options: ['够', '不够'], expected: full >= minimum ? '够' : '不够' }, field('最多个数', full)],
          `至少买 ${minimum} 个需要 ${minimum * price} 元。预算是 ${budget} 元，最多买 ${full} 个。`,
          { divisionSteps: [[price, full]] });
      });
    add('combined-constraints', 'factor-range', '乘数同时在两个数量界限内', [factors, range(2, 6), range(0, 2), bits],
      (each, from, count, gap) => {
        const low = each * from + gap;
        const high = each * (from + count) - gap;
        const valid = small.filter(value => value * each >= low && value * each <= high);
        if (valid.length === 0) return;
        return item(`每排放 ${each} 把椅子，总数至少 ${low} 把、最多 ${high} 把。最少可以排几排？最多可以排几排？`,
          [field('最少排数', valid[0]), field('最多排数', valid.at(-1))],
          `检查每个排数乘 ${each} 的结果，符合两个条件的排数是 ${valid.join('、')}。`);
      }, true);
    add('combined-constraints', 'required-item', '必选一件，再按预算筛选搭配', [range(4, 9), range(3, 6), range(2, 5), range(1, 3)],
      (required, cheap, increment, affordable) => {
        const costs = range(0, 2).map(i => cheap + increment * i);
        const budget = required + costs[affordable - 1];
        return result(`买两本不同的书，必买故事书甲（${required} 元）。另外三本分别要 ${costs.join('、')} 元。预算 ${budget} 元，有几种买法？`,
          affordable, `扣除故事书甲，另一本最多花 ${budget - required} 元，有 ${affordable} 本可选。`, '买法数量');
      }, true);

    const colors = ['红', '黄', '蓝', '绿'];
    for (const [form, label, end, repeat] of [
      ['middle-position', '没有排到一组末尾，找组内位置', false, false],
      ['last-position', '恰好到一组末尾', true, false],
      ['repeated-colors', '一组有重复颜色，仍按位置查找', false, true]
    ]) {
      add('cycle-position', form, label, [range(0, 3), range(2, 4), range(2, 8), range(1, 3)],
        (offset, width, cycles, step) => {
          if ((repeat && width < 3) || (end ? step !== 1 : step >= width)) return;
          const pattern = range(0, width - 1).map(index => colors[(offset + (repeat && index === 1 ? 0 : index)) % 4]);
          const position = width * cycles + (end ? 0 : step);
          const place = end ? width : step;
          return { ...choice(`灯笼按「${pattern.join('、')}」的顺序不断重复排列。从左往右数，第 ${position} 个是什么颜色？`,
            colors, pattern[place - 1], `每 ${width} 个一组。第 ${position} 个在一组里的第 ${place} 位，是${pattern[place - 1]}色。`),
            lanternColors: pattern };
        }, end || repeat);
    }
    add('cycle-position', 'count-through-position', '有完整周期和剩余位置时统计总数',
      [range(4, 8), range(2, 7), bits], (cycles, rest, reverse) => {
        const width = rest + 1;
        const red = reverse ? '最后两个' : '最前两个';
        const start = width * cycles + rest;
        const fullRed = cycles * 2;
        const remainderRed = reverse ? 1 : 2;
        const colors = Array.from({ length: width }, (_, index) => (reverse ? index >= width - 2 : index < 2) ? 'red' : 'blue');
        const flagGroups = { width, total: start, full: cycles, remainder: rest, fullRed, remainderRed, colors };
        return result(`彩旗每 ${width} 面组成一组，每组${red}是红旗，其余是蓝旗。从头数前 ${start} 面中有多少面红旗？`,
          fullRed + remainderRed, `完整的 ${cycles} 组有 ${fullRed} 面红旗，最后数过的 ${rest} 面里有 ${remainderRed} 面红旗。`,
          '红旗数量', { flagGroups });
      }, true);

    add('state-tracking', 'transfer-containers', '一个容器把物品移给另一个', [range(15, 33), range(11, 31), range(4, 12), bits],
      (first, second, moved, reverse) => {
        if (moved > second) return;
        const a = first + (reverse ? moved : -moved);
        const b = second + (reverse ? -moved : moved);
        return item(`甲盒有 ${first} 颗珠子，乙盒有 ${second} 颗。从${reverse ? '乙盒拿' : '甲盒拿'} ${moved} 颗放入${reverse ? '甲盒' : '乙盒'}。现在各有几颗？`,
          [field('甲盒颗数', a), field('乙盒颗数', b)], `移出的盒少 ${moved} 颗，移入的盒多 ${moved} 颗。甲盒变为 ${a}，乙盒变为 ${b}。`);
      });
    add('state-tracking', 'bus-stops', '车上人数经过两站变化', [range(16, 38), range(4, 13), range(2, 12), range(2, 14), range(3, 9)],
      (people, leave, board, boardAgain, leaveAgain) => {
        const middle = people - leave + board;
        if (middle < leaveAgain) return;
        return item(`公交车上原有 ${people} 人。第一站下 ${leave} 人、上 ${board} 人；第二站下 ${leaveAgain} 人、上 ${boardAgain} 人。每站开车时各有多少人？`,
          [field('第一站开车时', middle), field('第二站开车时', middle - leaveAgain + boardAgain)],
          `第一站人数变为 ${middle}，第二站在这个数上减 ${leaveAgain} 再加 ${boardAgain}。`);
      }, true);
    add('state-tracking', 'stock-table', '按表格顺序跟踪库存', [range(22, 43), range(5, 13), range(8, 16), range(3, 11)],
      (original, sold, added, soldAgain) => result(`仓库原有 ${original} 个皮球。按表中的顺序变化，现在还剩几个？`,
        original - sold + added - soldAgain, `按顺序先减 ${sold}、加 ${added}、再减 ${soldAgain}，得 ${original - sold + added - soldAgain}。`,
        '库存（个）', table(['时间', '变化'], [['早上', `领走 ${sold} 个`], ['中午', `存入 ${added} 个`], ['下午', `领走 ${soldAgain} 个`]])), true);

    add('select-conditions', 'subset-total', '只合计指定的两类', [range(5, 20), range(5, 20), range(5, 20), range(0, 2)],
      (a, b, c, skip) => {
        const names = ['故事书', '画册', '连环画'];
        const quantities = [a, b, c];
        const kept = quantities.filter((_, index) => index !== skip);
        return result(`一共借出了 ${a} 本故事书、${b} 本画册和 ${c} 本连环画。不算${names[skip]}，其他书合计借出多少本？`,
          sum(kept), `只把 ${kept[0]} 和 ${kept[1]} 相加，得 ${sum(kept)} 本。`, '答案（本）');
      });
    add('select-conditions', 'two-properties', '从双条件表里找交集', [range(2, 12), range(2, 12), range(2, 12), range(2, 12), range(0, 3)],
      (a, b, c, d, index) => {
        const values = [a, b, c, d];
        const color = index < 2 ? '红色' : '蓝色';
        const shape = index % 2 === 0 ? '圆形' : '方形';
        return result(`按表里的分类，${color}而且是${shape}的卡片有几张？`, values[index],
          `在「${color}」这一行和「${shape}」这一列交会的格子里，读到 ${values[index]} 张。`,
          '答案（张）', table(['颜色', '圆形', '方形'], [['红色', a, b], ['蓝色', c, d]]));
      }, true);
    add('select-conditions', 'nearby-distractor', '从有干扰信息的题中选相关数量', [range(12, 28), range(6, 17), range(5, 12), bits],
      (a, b, c, target) => {
        const names = ['小雨', '小叶'];
        const values = [a, b];
        if (values[target] <= c) return;
        return result(`小雨跳了 ${a} 下，小叶跳了 ${b} 下，小禾跳了 ${c} 下。${names[target]}比小禾多跳几下？`,
          values[target] - c, `比较的是${names[target]}和小禾，用 ${values[target]} 减 ${c}。`, '答案（下）');
      }, true);

    add('nested-groups', 'total-at-two-levels', '按层求小组总数再求物品总数', [range(2, 3), range(2, 4), range(2, 8)],
      (cases, bags, each) => item(`有 ${cases} 箱球，每箱有 ${bags} 袋，每袋有 ${each} 个。共有几袋？共有几个球？`,
        [field('袋数', cases * bags), field('球数', cases * bags * each)],
        `先算 ${cases} × ${bags} ＝ ${cases * bags} 袋，每袋 ${each} 个，所以共有 ${cases * bags * each} 个球。`));
    add('nested-groups', 'share-combined', '先合并多组数量，再平均分', [range(2, 5), range(2, 9), range(2, 8)],
      (boxes, each, groups) => {
        const total = boxes * each;
        if (total % groups || total / groups > 9 || boxes === groups) return;
        return item(`有 ${boxes} 盒球，每盒 ${each} 个。把这些球倒在一起，平均分给 ${groups} 个小组。一共有几个球？每组分几个？`,
          [field('球的总数', total), field('每组分得', total / groups)],
          `先用乘法求总数是 ${total}，再算 ${total} ÷ ${groups} ＝ ${total / groups}。`);
      }, true);
    add('nested-groups', 'reverse-per-level', '已知总数与外层份数，反推每袋数', [range(2, 4), range(2, 4), range(2, 5)],
      (boxes, bags, each) => {
        if (boxes * bags > 9) return;
        return result(`把 ${boxes * bags * each} 颗珠子平均分到 ${boxes} 个盒子里。每个盒子再平均分成 ${bags} 袋。每袋几颗？`,
          each, `每盒 ${bags * each} 颗，每盒再分 ${bags} 袋，每袋 ${each} 颗。`, '答案（颗）',
          { divisionSteps: [[boxes, bags * each], [bags, each]] });
      }, true);

    add('problem-target', 'product-minus', '求总数用乘法，问剩余再减', [factors, factors, range(2, 15), bits],
      (groups, each, taken, onlyTotal) => {
        const total = groups * each;
        if (taken > total) return;
        return result(`有 ${groups} 盒曲奇，每盒 ${each} 块。小青拿走 ${taken} 块。${onlyTotal ? '原有多少块？' : '还剩多少块？'}`,
          onlyTotal ? total : total - taken, `原有 ${groups} × ${each} ＝ ${total} 块。${onlyTotal ? '' : `再减 ${taken}，剩 ${total - taken} 块。`}`, '答案（块）');
      });
    add('problem-target', 'compare-products', '分别计算两组总数再求差', [range(2, 7), factors, range(2, 7), factors],
      (a, b, c, d) => result(`一班摆了 ${a} 排椅子，每排 ${b} 把；二班摆了 ${c} 排，每排 ${d} 把。两个班摆的椅子总数相差几把？`,
        Math.abs(a * b - c * d), `一班有 ${a * b} 把，二班有 ${c * d} 把。用大数减小数，差 ${Math.abs(a * b - c * d)} 把。`, '答案（把）'), true);
    add('problem-target', 'leftover-only', '分组后只问剩多少', [factors, range(2, 8), range(0, 7)],
      (each, groups, left) => {
        if (left >= each) return;
        return result(`${each * groups + left} 张卡片每 ${each} 张装成一包，装满能装的包之后，还剩几张没有装进包里？`,
          left, `先装满 ${groups} 包，用去 ${each * groups} 张。题目求剩下的张数，是 ${left}。`, '剩下的张数');
      }, true);
    add('problem-target', 'same-story-new-question', '同一价目表换问总价或找零', [factors, range(2, 9), range(3, 10), range(4, 19), bits],
      (a, b, c, change, askChange) => {
        const cost = a * b + c;
        return result(`买 ${a} 支铅笔和 1 本本子。付 ${cost + change} 元，${askChange ? '应找回几元' : '这些东西一共花了几元'}？`,
          askChange ? change : cost, `铅笔共 ${a * b} 元，加上本子共 ${cost} 元。${askChange ? `用付的钱减去花的钱，找回 ${change} 元。` : ''}`,
          '答案（元）', table(['物品', '单价'], [['铅笔', `${b} 元`], ['本子', `${c} 元`]]));
      }, true);

    add('length-convert', 'convert-length', '整米换厘米或整厘米换米', [range(1, 9), bits],
      (n, reverse) => result(reverse ? `${n * 100} 厘米 ＝ □ 米` : `${n} 米 ＝ □ 厘米`, reverse ? n : n * 100,
        `1 米是 100 厘米，所以 ${n} 米是 ${n * 100} 厘米。`, '方框里的数'));
    add('length-convert', 'mixed-length-difference', '统一单位后求长度差', [range(1, 4), range(12, 90)],
      (n, length) => result(`一根彩带长 ${n} 米，用去了 ${length} 厘米，还剩多少厘米？`,
        n * 100 - length, `${n} 米是 ${n * 100} 厘米，剪去后剩 ${n * 100 - length} 厘米。`, '答案（厘米）'), true);
    add('length-unit', 'body-ruler', '用身体上的尺子估测长度', [range(5, 12), range(3, 8), bits], (span, count, hand) => {
      const unit = hand ? '手掌宽' : '拇指到食指张开的长度';
      return result(`小安的${unit}约 ${span} 厘米。用它连续比量，长边大约是这样的 ${count} 段。长边大约多少厘米？`,
        span * count, `每段约 ${span} 厘米，${count} 段约 ${span * count} 厘米。`, '答案（厘米）');
    }, true);
    add('ruler', 'place-endpoint', '给定一个端点，确定指定长度的另一端', [range(0, 7), range(2, 9), bits],
      (a, length, fromRight) => {
        if (a + length > 12) return;
        const known = fromRight ? a + length : a;
        const other = fromRight ? a : a + length;
        return result(`想画一条 ${length} 厘米长的线段。${fromRight ? '右' : '左'}端对准刻度 ${known}，另一端应对准刻度几？`,
          other, `两端刻度相差 ${length}，所以另一端是 ${other}。`, '另一端刻度');
      }, true);
    add('angle', 'right-corner-combination', '辨认拼出的直角', [range(2, 7)],
      size => {
        return choice(`用 ${size} 个同样大的正方形拼成一排，拼成的长方形外面有几个直角？`,
          ['2 个', '4 个', '6 个', '8 个'], '4 个', `拼成的长方形有四个角，都是直角。里面接缝上的角不数。`);
      }, true);
    add('segments', 'three-counts', '分别数里面、外面并求总数', [range(4, 8), range(0, 11), range(1, 5)],
      (sides, tilt, diagonals) => {
        if (diagonals > sides - 3) return;
        return item('分别数图形的外边和里面的线段，再求总数。',
          [field('外边（条）', sides), field('里面（条）', diagonals), field('合计（条）', sides + diagonals)],
          `外边 ${sides} 条，里面 ${diagonals} 条，总数 ${sides + diagonals} 条。`,
          { diagram: { kind: 'polygon', sides, tilt, diagonals } });
      }, true);
    add('intervals', 'around-closed-path', '围成一圈的间隔', [range(3, 9), factors, bits], (count, gap, askCount) =>
      result(askCount ? `沿 ${count * gap} 米长的环形小路每隔 ${gap} 米安一盏灯，回到起点时直接用起点的灯。共安几盏？` :
        `沿环形小路均匀安了 ${count} 盏灯，相邻两盏相距 ${gap} 米。这一圈有多长？`,
        askCount ? count : count * gap, `围成一圈时，灯数等于间隔数，有 ${count} 个间隔。`, askCount ? '答案（盏）' : '答案（米）'), true);
    add('time-convert', 'convert-hours-minutes', '整时和分钟互换', [range(1, 5), bits],
      (n, reverse) => result(reverse ? `${n * 60} 分钟 ＝ □ 小时` : `${n} 小时 ＝ □ 分钟`, reverse ? n : n * 60,
        `1 小时是 60 分钟，所以 ${n} 小时是 ${n * 60} 分钟。`, '方框里的数'));
    add('clock', 'hand-position', '根据时刻判断长针或短针的位置', [range(1, 11), range(1, 11), bits], (hour, mark, short) => {
      if (hour === mark) return;
      const options = short ? [`${hour - 1} 到 ${hour} 之间`, `${hour} 到 ${hour + 1} 之间`, `正好指 ${hour}`] :
        [`指 ${mark}`, `指 ${hour}`, '指 12'];
      if (hour === 1 && short) options[0] = '12 到 1 之间';
      return choice(`${hour} 时 ${mark * 5} 分，钟面的${short ? '短针' : '长针'}在哪里？`, options, options[short ? 1 : 0],
        short ? `已经过了 ${hour} 时，还没到 ${hour + 1} 时，短针在这两个数字之间。` :
          `长针每走一大格是 5 分钟，${mark * 5} 分钟走过 ${mark} 大格。`);
    }, true);
    add('arrangement', 'one-to-one', '多个对象一一配对', [range(3, 4), range(0, 2), bits], (count, excluded, two) => {
      const first = count - excluded;
      const ways = first * range(1, count - 1).reduce((total, n) => total * n, 1);
      const people = two ? '给每位同学发一张不同的卡片' : '每位同学用一个不同的柜格';
      return result(`有 ${count} 位同学和 ${count} ${two ? '张不同的卡片' : '个不同的柜格'}，${people}。${excluded ? `第一个同学有 ${excluded} 个不能选。` : ''}有几种分法？`,
        ways, `第一个人有 ${first} 种选法，之后每人从未选的号码里挑，选法数依次是 ${range(1, count - 1).reverse().join('、')}。相乘得 ${ways}。`, '分法数量');
    }, true);
    add('arrangement', 'reusable-digit', '按要求摆两位数，数字可重复使用', [digits, digits, digits], (a, b, c) => {
      if (!(a < b && b < c)) return;
      const cards = [a, b, c];
      const numbers = cards.filter(digit => digit > 0).flatMap(tens => cards.map(ones => tens * 10 + ones));
      return result(`用数字 ${cards.join('、')} 摆两位数，同一个数字可以出现在两个数位上。能摆出几个不同的两位数？`,
        numbers.length, `十位不能是 0。符合条件的数有 ${numbers.join('、')}。`, '答案（个）');
    }, true);

    const winds = ['北', '东', '南', '西'];
    const places = ['操场', '图书馆', '校门', '花园', '体育馆'];
    add('direction', 'opposite-direction', '交换参照点，判断相反方向', [range(0, 4), range(1, 4), range(0, 3)],
      (index, shift, dir) => {
        const a = places[index];
        const b = places[(index + shift) % places.length];
        const opposite = winds[(dir + 2) % 4];
        return choice(`${a}在${b}的${winds[dir]}面。${b}在${a}的哪一面？`, winds, opposite,
          `交换参照物，方向就相反。${winds[dir]}的反方向是${opposite}。`);
      });
    add('direction', 'read-map', '按上北下南，读指定地点的方向', [range(0, 4), range(0, 3), range(0, 3)],
      (index, spin, target) => {
        const center = places[index];
        const ring = range(0, 3).map(dir => places[(index + 1 + (dir + spin) % 4) % 5]);
        return choice(`这张校园图上方是北。相对${center}，${ring[target]}在哪一面？`, winds, winds[target],
          `从${center}看，图上方是北，右边是东，下方是南，左边是西。`,
          { diagram: { kind: 'campus-map', rows: [['', ring[0], ''], [ring[3], center, ring[1]], ['', ring[2], '']] } });
      }, true);
    add('direction', 'route-undo', '返回时反转方向和路线顺序', [range(0, 3), range(2, 8), range(2, 8), bits],
      (dir, a, b, side) => {
        const other = (dir + (side ? 1 : 3)) % 4;
        const first = winds[(other + 2) % 4];
        const second = winds[(dir + 2) % 4];
        return item(`从校门出发，先向${winds[dir]}走 ${a} 米，再向${winds[other]}走 ${b} 米。沿原路回去，先向哪走？再向哪走？`,
          [{ label: '先走的方向', options: winds, expected: first }, { label: '再走的方向', options: winds, expected: second }],
          `返回要先沿后一段向${first}走 ${b} 米，再沿前一段向${second}走 ${a} 米。`);
      }, true);

    add('classification', 'choose-rule', '识别分类依据', [range(0, 2), range(2, 6), range(2, 6)], (index, a, b) => {
      const pairs = [
        ['红色积木', '蓝色积木', '颜色'],
        ['圆形积木', '方形积木', '形状'],
        ['大的积木', '小的积木', '大小']
      ];
      const [left, right, rule] = pairs[index];
      return choice(`一堆积木分成两组，一组有 ${a} 块${left}，另一组有 ${b} 块${right}。这是按什么分的？`,
        ['颜色', '形状', '大小'], rule, `「${left}」和「${right}」的分组依据是${rule}。`);
    });
    add('classification', 'count-pictogram', '读符号表比较数量', [range(2, 7), range(2, 7), range(2, 7), range(0, 2)],
      (a, b, c, target) => {
        const names = ['跑步', '跳绳', '踢球'];
        const counts = [a, b, c];
        return result(`表里每一个 ● 表示 1 名同学。喜欢${names[target]}的有几人？`, counts[target],
          `「${names[target]}」这一行有 ${counts[target]} 个 ●，就是 ${counts[target]} 人。`,
          '人数', table(['活动', '人数记录'], names.map((name, index) => [name, '● '.repeat(counts[index]).trim()])));
      });
    add('classification', 'regroup', '同一批对象换一种分法', [range(2, 8), range(2, 8), range(2, 8), range(2, 8), bits],
      (a, b, c, d, shape) => item(`卡片先按颜色记录在表里。${shape ? '改按形状分：圆形与三角形分别有几张？' : '按颜色计数：红色与蓝色分别有几张？'}`,
        shape ? [field('圆形张数', a + c), field('三角形张数', b + d)] : [field('红色张数', a + b), field('蓝色张数', c + d)],
        shape ? '把同一列的两格相加，得到这种形状的总数。' : '把同一行的两格相加，得到这种颜色的总数。',
        table(['颜色', '圆形', '三角形'], [['红色', a, b], ['蓝色', c, d]])), true);
    add('classification', 'missing-and-compare', '看统计表求缺项并比较', [range(4, 12), range(4, 12), range(4, 12), bits],
      (a, b, c, compared) => item(`每人只参加一个兴趣小组，一共有 ${a + b + c} 人。唱歌组有几人？唱歌组和${compared ? '跳舞' : '画画'}组相差几人？`,
        [field('唱歌组人数', c), field('相差人数', Math.abs(c - (compared ? b : a)))],
        `总数减去画画组的 ${a} 人和跳舞组的 ${b} 人，再用两组中的大数减小数。`,
        table(['小组', '人数'], [['画画', a], ['跳舞', b], ['唱歌', '？']])), true);
    enrichment.register(api, add, table);
  }

  return Object.freeze({ types, register: registerAll, labelFor: form => oldLabels[form] });
});
