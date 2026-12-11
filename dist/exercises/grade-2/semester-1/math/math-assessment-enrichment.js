((root, factory) => {
  const enrichment = factory();
  if (typeof module === 'object' && module.exports) module.exports = enrichment;
  else root.MathAssessmentEnrichment = enrichment;
})(globalThis, () => {
  'use strict';

  const types = [
    ['logic-deduction', '根据条件排除和推理', '拓展推理'],
    ['optimization', '找最优方案', '拓展推理'],
    ['sum-and-difference', '用总数和差找两个量', '拓展推理']
  ];

  function register({ field, result, choice, item, range, factors, bits, sum }, add, table) {
    const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const numberWords = n => n < 10 ? digits[n] : `${n < 20 ? '' : digits[Math.floor(n / 10)]}十${n % 10 ? digits[n % 10] : ''}`;
    add('product', 'recite-tables', '补完整的乘法口诀', [range(1, 9), range(2, 9), bits], (a, b, missingFactor) => {
      if (a > b) return;
      return result(missingFactor ? `补口诀：□${digits[b]}${a * b < 10 ? '得' : ''}${numberWords(a * b)}。方框代表几？` :
        `补口诀：${digits[a]}${digits[b]}□。这一句口诀的得数是几？`, missingFactor ? a : a * b,
        `完整口诀是「${digits[a]}${digits[b]}${a * b < 10 ? '得' : ''}${numberWords(a * b)}」。`, '方框里的数');
    });
    add('product', 'zero-and-one', '乘数为零或一', [range(1, 9), bits, bits], (n, factor, swap) =>
      result(`${swap ? n : factor} × ${swap ? factor : n} ＝`, n * factor,
        factor ? `任何数乘 1，积仍是这个数。` : `任何数乘 0，积都是 0。`));
    add('product', 'repeated-versus-two-addends', '区分几个相同加数和两个数相加', [range(3, 8), factors], (a, b) =>
      item(`${a} 个 ${b} 相加得多少？${a} 和 ${b} 相加又得多少？`, [field('几个相同数相加', a * b), field('两个数相加', a + b)],
        `${a} 个 ${b} 相加用乘法，${a} 和 ${b} 相加只有两个加数。`), true);
    add('missing-factor', 'inclusive-inequality', '允许等于上界或下界', [factors, range(2, 8), bits], (each, count, min) =>
      result(`□ × ${each} ${min ? '≥' : '≤'} ${each * count}，□里最${min ? '小' : '大'}能填几？`, count,
        `${count} × ${each} 正好等于界限 ${each * count}。题目允许等于，可以填 ${count}。`, '方框里的数'), true);
    add('array', 'select-expression', '看点阵挑出和加法意义一致的算式', [range(2, 6), range(2, 8), bits], (a, b, reverse) => {
      if (a === b || a * b === a + b) return;
      const correct = `${a} × ${b}`;
      const wrong = [`${a} ＋ ${b}`, `${a} × ${b - 1}`];
      return choice('图里的圆点一共有几个？选出正确的算式。', reverse ? [wrong[0], correct, wrong[1]] : [wrong[1], wrong[0], correct],
        correct, `有 ${a} 行，每行 ${b} 个，应算 ${correct}。`, { diagram: { kind: 'array', rows: a, columns: b } });
    }, true);
    add('equal-total', 'read-choice-of-package', '按不同包装规格计算件数', [factors, factors, range(2, 7), bits], (a, b, amount, second) => {
      if (a === b) return;
      return item(`电池有每板 ${a} 节和每板 ${b} 节两种。小安买 ${amount} 板每板 ${second ? b : a} 节的，有多少节？两种各买 1 板，一共几节？`,
        [field('第一种买法（节）', amount * (second ? b : a)), field('各买一板（节）', a + b)],
        `买同一种要用乘法；两种各买 1 板，把 ${a} 和 ${b} 相加。`);
    }, true);
    add('length-unit', 'estimate-object', '选适合的生活长度估计', [range(0, 3), range(0, 2)], (index, rotation) => {
      const [thing, options] = [
        ['一个小学生的肩宽', ['30 厘米', '3 厘米', '3 米']], ['一本书的厚度', ['1 厘米', '30 厘米', '1 米']],
        ['一张床的长', ['2 米', '2 厘米', '20 米']], ['一间教室的长', ['8 米', '8 厘米', '80 米']]
      ][index];
      return choice(`${thing}最接近哪一个长度？`, options.map((_, i) => options[(i + rotation) % options.length]),
        options[0], `${options[0]}与${thing}接近，其他选项和实物相差太多。`);
    }, true);
    add('angle', 'complete-corner', '从同一顶点选另一条边，补成指定角', [range(0, 7), range(0, 2), range(0, 2)], (turn, target, shift) => {
      const names = ['锐角', '直角', '钝角'];
      const rays = ['甲', '乙', '丙'];
      const angles = [45, 90, 135];
      const degrees = rays.map((_, index) => angles[(index + shift) % 3]);
      return choice(`以实线为一条边，选择甲、乙、丙中哪条虚线作另一条边，能组成${names[target]}？`,
        rays, rays[degrees.indexOf(angles[target])], `夹角${target === 1 ? '和直角一样大' : target === 0 ? '比直角小' : '比直角大'}。`,
        { diagram: { kind: 'angle-rays', rotation: turn * 45, degrees, rays } });
    }, true);
    add('angle', 'count-corners', '在图形里分类数每一种角', [range(0, 2), range(0, 7)], (shape, turn) => {
      const points = [[[0, 0], [44, 0], [0, 45]], [[0, 0], [53, 0], [20, 30]], [[0, 0], [64, 0], [15, 15]]][shape];
      const right = Number(shape === 0);
      const obtuse = Number(shape === 2);
      const acute = 3 - right - obtuse;
      return item('看这个三角形，数一数有几个锐角、直角和钝角。',
        [field('锐角（个）', acute), field('直角（个）', right), field('钝角（个）', obtuse)],
        `这个三角形有 ${acute} 个锐角、${right} 个直角、${obtuse} 个钝角。`,
        { diagram: { kind: 'triangle', points, rotation: turn * 45 } });
    }, true);
    add('elapsed', 'compare-calendar', '从活动顺序判断可能的时刻', [range(7, 10), range(1, 10), bits], (hour, tens, later) => {
      const minute = tens * 5;
      const start = hour * 60 + minute;
      const clock = time => `${Math.floor(time / 60)} 时 ${time % 60} 分`;
      const sign = later ? 1 : -1;
      const time = start + 10 * sign;
      return choice(`小雨早上 ${clock(start)} 到学校，${later ? '到校之后才去图书角' : '到校之前先去吃早餐'}。下面哪个时间可能是她${later ? '去图书角' : '吃早餐'}的时间？`,
        [clock(start - sign * 20), clock(time), clock(start - sign * 10)], clock(time), `要选比到校时刻${later ? '晚' : '早'}的时间。`);
    }, true);
    add('elapsed', 'two-clock-faces', '读两个钟面，再算过了多久', [range(7, 10), range(0, 11), range(1, 11)], (hour, first, steps) => {
      const start = { hour, minute: first * 5 };
      const end = { hour: hour + Math.floor((first + steps) / 12), minute: ((first + steps) % 12) * 5 };
      return result('活动从左边钟面的时刻开始，到右边钟面的时刻结束。一共经过几分钟？',
        steps * 5, `由 ${start.hour} 时 ${start.minute} 分到 ${end.hour} 时 ${end.minute} 分，经过 ${steps * 5} 分钟。`,
        '答案（分钟）', { diagram: { kind: 'clock-pair', start, end } });
    }, true);
    add('view', 'flat-view-of-solid', '从正上方或侧面辨认物体的平面形状', [range(0, 2), bits, range(0, 2)], (kind, side, shift) => {
      const shapes = ['圆形', '长方形', '三角形'];
      const [subject, top, sideShape] = [['圆柱形木块', 0, 1], ['圆锥形帽子', 0, 2], ['长方体纸盒', 1, 1]][kind];
      const answer = shapes[side ? sideShape : top];
      return choice(`把${subject}竖直放在桌上。从${side ? '正侧面' : '正上方'}看，轮廓最像什么图形？`,
        shapes.map((_, i) => shapes[(i + shift) % 3]), answer, `只看这个方向的外轮廓，最像${answer}。`);
    }, true);
    add('number-pattern', 'round-to-ten-product', '把每组 7、8、9 凑成 10 再算', [range(7, 9), range(2, 9), bits],
      (each, groups, reverse) => {
        const gross = 10 * groups;
        const extra = (10 - each) * groups;
        const fields = reverse ? [field('实际组数', groups), field('实际总数', each * groups)] :
          [field('多算的数量', extra), field('积', each * groups)];
        return item(reverse ? `每组有 ${each} 颗珠子，先按每组 10 颗算，一共多算了 ${extra} 颗。有几组？实际有几颗？` :
          `算 ${each} × ${groups} 时，先算 ${gross}。这样多算了几？最后得几？`,
          fields, `每组多算 ${10 - each} 颗，${groups} 组多算 ${extra} 颗。${gross} － ${extra} ＝ ${each * groups}。`);
      }, true);
    add('number-pattern', 'nearby-product', '由相邻口诀推出乘积', [factors, range(2, 8), bits], (each, group, backward) => {
      const known = group + (backward ? 1 : -1);
      return item(`我知道 ${known} × ${each} ＝ ${known * each}。要求 ${group} × ${each}，前一个结果要改变多少？新结果是多少？`,
        [field(backward ? '要减去的数' : '要加上的数', each), field('积', group * each)],
        `相差 1 组，每组 ${each} 个，要${backward ? '减去' : '加上'} ${each}，得到 ${group * each}。`);
    }, true);
    add('number-pattern', 'equal-target-around-ten', '每组接近整十，比较或推算总量', [range(3, 8), range(1, 3), bits], (groups, extra, bigger) => {
      const each = bigger ? 10 + extra : 10 - extra;
      return result(`有 ${groups} 串珠子，每串 ${each} 颗。如果先按每串 10 颗算，最后实际共有几颗？`,
        groups * each, `每串和 10 相差 ${extra}，总共要在 ${groups * 10} 上${bigger ? '加' : '减'} ${groups * extra}。`, '答案（颗）');
    }, true);
    add('combined-constraints', 'square-in-range', '在范围内找份数等于每份数的方案', [range(3, 9), range(1, 4), range(1, 4)], (n, low, high) =>
      item(`一堆豆子比 ${n * n - low} 颗多，比 ${n * n + high} 颗少。平均分完后，份数恰好等于每份颗数。有几份？共有几颗？`,
        [field('份数', n), field('颗数', n * n)], `只有 ${n} × ${n} ＝ ${n * n} 落在这两个界限之间。`), true);
    add('equal-total', 'count-including-self', '从和几位朋友一起推断总人数', [range(2, 8), factors], (friends, each) =>
      result(`小雨和 ${friends} 位同学去栽树。每人栽 ${each} 棵，一共栽了多少棵？`,
        (friends + 1) * each, `加上小雨一共有 ${friends + 1} 人，所以一共栽 ${(friends + 1) * each} 棵。`, '答案（棵）'), true);
    add('equal-share', 'choose-division-question', '根据情境选一道能用除法解答的问题', [range(2, 8), range(2, 8), bits], (a, b, grouping) => {
      const prompt = `每盒彩笔 ${a} 元，小明买彩笔花了 ${a * b} 元。橡皮每块 ${b} 元。根据这些条件，哪个问题能用除法解答？再算出答案。`;
      const answer = grouping ? '小明买了几盒彩笔？' : '用买彩笔的钱能买几块橡皮？';
      const options = ['买 2 盒彩笔要多少元？', answer, '1 盒彩笔和 1 块橡皮一共多少元？'];
      return item(prompt, [{ label: '选择问题', options, expected: answer }, field('答案', grouping ? b : a)],
        `知道总价和单价，求能买多少，用 ${a * b} 除以 ${grouping ? a : b}。`,
        { divisionSteps: [grouping ? [a, b] : [b, a]] });
    }, true);
    add('equal-groups', 'regroup-total', '总数相同，换一种分组方式', [factors, factors, factors], (a, b, c) => {
      const total = a * b;
      if (total % c || c === b || total / c > 9) return;
      return item(`原来有 ${a} 袋糖，每袋 ${b} 颗。如果改成每袋 ${c} 颗，原来的糖能正好装几袋？先求总数。`,
        [field('总颗数', total), field('重新装的袋数', total / c)],
        `糖的总数还是 ${total} 颗，重新分组，${total} ÷ ${c} ＝ ${total / c} 袋。`);
    }, true);
    add('nested-groups', 'scale-per-group', '每组加倍、减半或变成三倍', [range(2, 7), range(2, 6), range(0, 2)], (groups, each, mode) => {
      const [original, changed, wording] = [[each, each * 2, '变成原来的两倍'], [each * 2, each, '变成原来的一半'],
        [each, each * 3, '变成原来的三倍']][mode];
      return result(`有 ${groups} 排桌子，每排 ${original} 张。排数不变，每排张数${wording}。现在共多少张桌子？`,
        changed * groups, `变成每排 ${changed} 张，乘以排数 ${groups} 得 ${changed * groups} 张。`, '答案（张）',
        { divisionSteps: mode === 1 ? [[2, each]] : [] });
    }, true);
    add('problem-target', 'multiply-and-compare', '先求一组总量，再按差或倍数算另一组',
      [range(2, 5), range(2, 5), range(2, 9), bits], (groups, each, gap, times) => {
        if (times && gap > 3) return;
        const first = groups * each;
        const other = times ? first * gap : first + gap;
        return item(`甲组有 ${groups} 人，每人折了 ${each} 只纸鹤。乙组总数${times ? `是甲组的 ${gap} 倍` : `比甲组多 ${gap} 只`}。两组合计多少只？先算乙组。`,
          [field('乙组（只）', other), field('合计（只）', first + other)],
          `甲组有 ${first} 只，乙组有 ${other} 只。合计 ${first + other} 只。`);
      }, true);

    add('intervals', 'lamps-two-sides', '两侧都设点，起终点都放', [range(2, 9), factors], (gaps, step) =>
      result(`小路长 ${gaps * step} 米。两侧每隔 ${step} 米各放一盏灯，每侧的两端也放。两侧一共几盏？`,
        2 * (gaps + 1), `一侧有 ${gaps} 个间隔，共 ${gaps + 1} 盏；两侧要乘 2。`, '答案（盏）',
        { divisionSteps: [[step, gaps]] }), true);
    add('intervals', 'cuts-and-time', '锯木头、剪绳或钟声中的次数和用时', [range(3, 9), factors, range(0, 2)], (count, minutes, kind) => {
      const prompt = [
        `把一根木头锯成 ${count} 段，每次只锯一处，每锯一次要 ${minutes} 分钟。一共锯几次？用几分钟？`,
        `把一条直绳剪成 ${count} 段，每次只剪一处，每剪一次要 ${minutes} 分钟。一共剪几次？用几分钟？`,
        `钟响了 ${count} 声，相邻两声间隔 ${minutes} 分钟。从第一声到最后一声有几个间隔？一共几分钟？`
      ][kind];
      const countLabel = ['锯的次数', '剪的次数', '间隔个数'][kind];
      return item(prompt, [field(countLabel, count - 1), field('时间（分钟）', minutes * (count - 1))],
        `段数或点数是 ${count}，中间的切口或间隔有 ${count - 1}，乘以每次的时间得到 ${minutes * (count - 1)} 分钟。`);
    }, true);
    add('intervals', 'length-to-cuts', '先按长度算段数，再算切割次数', [range(3, 9), factors, bits], (segments, each, ring) =>
      item(`一${ring ? '圈首尾连着的' : '根直'}绳长 ${segments * each} 米。每段 ${each} 米，一次只剪开一处。要分成几段？剪几次？`,
        [field('段数', segments), field('次数', segments - Number(!ring))],
        `长绳分成 ${segments} 段。${ring ? '绳圈第一剪只剪开接口，' : '直绳原来已有一段，'}所需次数是 ${segments - Number(!ring)}。`,
        { divisionSteps: [[each, segments]] }), true);
    add('intervals', 'recover-original-length', '根据切几次和段长求原长', [range(2, 8), factors], (cuts, each) =>
      result(`直木条每次锯一处，锯了 ${cuts} 次后每段都是 ${each} 米。木条原来多少米？`,
        (cuts + 1) * each, `锯 ${cuts} 次分成 ${cuts + 1} 段，乘以 ${each} 米得到原长。`, '答案（米）'), true);
    add('intervals', 'position-among-runners', '已知两人距离求中间人数', [range(2, 8), factors], (gaps, step) =>
      result(`跑道上同学排成直线，相邻两人相距 ${step} 米。小安和小雨相距 ${gaps * step} 米。他们中间还有几人？`,
        gaps - 1, `两人之间有 ${gaps} 个间隔，去掉两端的人，中间有 ${gaps - 1} 人。`, '答案（人）',
        { divisionSteps: [[step, gaps]] }), true);
    add('length-convert', 'overlap-joined', '搭接一段时总长减去重复长度', [range(13, 42), range(13, 42), range(3, 10), bits], (a, b, overlap, reverse) => {
      const total = a + b - overlap;
      return result(reverse ? `两条彩带搭接后长 ${total} 厘米。两条彩带原长分别是 ${a} 厘米和 ${b} 厘米。重叠多少厘米？` :
        `两条彩带分别长 ${a} 厘米和 ${b} 厘米，连接时重叠 ${overlap} 厘米。接好后长多少厘米？`,
        reverse ? overlap : total, `两段相加是 ${a + b} 厘米，重叠的 ${overlap} 厘米只算一次，接后长 ${total} 厘米。`, '答案（厘米）');
    }, true);
    add('length-convert', 'road-sign', '用道路指示牌算经过路程', [range(8, 20), range(5, 28), bits], (a, b, drive) =>
      result(`几个地点在同一条直路上。路牌指向同一个方向，显示「花园 ${a} 米，书店 ${a + b} 米」。${drive ? '从花园到书店再原路返回花园，共走多少米' : '花园离书店多少米'}？`,
        drive ? b * 2 : b, `花园和书店相差 ${a + b} － ${a} ＝ ${b} 米。${drive ? `来回共 ${b * 2} 米。` : ''}`, '答案（米）'), true);
    add('length-convert', 'fold-in-equal-parts', '折叠后长度与原长互推', [range(2, 4), range(4, 22), bits], (parts, each, reverse) =>
      result(reverse ? `彩带折成 ${parts} 层，每层长 ${each} 厘米，展开有多长？` :
        `把 ${parts * each} 厘米的彩带折成 ${parts} 层，每层一样长。每层长多少厘米？`,
        reverse ? parts * each : each, `${parts} 层，每层 ${each} 厘米，展开共 ${parts * each} 厘米。`, '答案（厘米）',
        { divisionSteps: reverse ? [] : [[parts, each]] }), true);

    add('classification', 'classify-by-two-steps', '先按颜色，再按形状逐层分类', [range(1, 8), range(1, 8), range(1, 8), range(1, 8), bits],
      (a, b, c, d, red) => item(`积木先按颜色分，再把${red ? '红色' : '蓝色'}积木按形状分。请看记录，填写这批${red ? '红色' : '蓝色'}积木的数量。`,
        [field('三角形', red ? a : c), field('圆形', red ? b : d), field('这批积木总数', red ? a + b : c + d)],
        `先只选${red ? '红色' : '蓝色'}的记录，再读取两种形状的数量并相加。`,
        { diagram: { kind: 'block-classification', target: red ? 'red' : 'blue',
          counts: { red: { triangle: a, circle: b }, blue: { triangle: c, circle: d } } } }), true);

    add('reverse-operation', 'half-and-extra', '每次拿走一半再多拿一些，分步倒推', [range(1, 8), range(1, 3), range(1, 3)],
      (rest, exA, exB) => {
        const middle = 2 * (rest + exB);
        const first = 2 * (middle + exA);
        return item(`有一篮苹果。第一次拿走一半再多拿 ${exA} 个。第二次拿走剩下的一半再多拿 ${exB} 个，最后剩 ${rest} 个。第一次拿完还剩几个？原来有几个？`,
          [field('第一次后剩余', middle), field('起初的个数', first)],
          `倒推时先把多拿的加回，再乘 2。第二次之前有 ${middle} 个，第一次之前有 ${first} 个。`);
      }, true);
    add('state-tracking', 'climb-and-slip', '爬升与下滑，最后一段无需回落', [range(2, 6), range(1, 4), range(2, 8)],
      (up, down, day) => {
        if (down >= up) return;
        const length = up + (day - 1) * (up - down);
        return result(`小猴爬一根 ${length} 米高的杆。白天能爬 ${up} 米；还没到顶的话，夜里下滑 ${down} 米。第几天白天第一次到顶？`,
          day, `前 ${day - 1} 天每天净升 ${up - down} 米。第 ${day} 天白天爬到顶。`, '第几天');
      }, true);
    add('cycle-position', 'meet-two-periods', '两个周期在同一位置重合', [range(2, 5), range(2, 5), range(15, 36)], (a, b, total) => {
      if (a === b) return;
      const marked = range(0, total - 1).filter(index => index % a === 0 && index % b === 0);
      const first = marked[1];
      if (first === undefined) return;
      return item(`有 ${total} 人排队，给第 1 人两面旗。之后每隔 ${a} 个位置发红旗，每隔 ${b} 个位置发蓝旗。第 1 人之后最先是谁拿到两面旗？一共有几人拿两面旗？`,
        [field('第几人', first + 1), field('人数', marked.length)],
        `把同时符合两种间隔的位置列出来，是第 ${marked.map(n => n + 1).join('、')} 人。`);
    }, true);

    add('logic-deduction', 'incorrect-labels', '三个标签都错，从哪盒抽就能确定', [range(0, 2), bits], (rotation, fruit) => {
      const things = fruit ? ['苹果', '梨'] : ['红球', '蓝球'];
      const labels = [...things, '混合'];
      const boxes = labels.map((_, i) => labels[(i + rotation) % 3]);
      const options = boxes.map((label, i) => `${i + 1} 号盒`);
      const expected = options[boxes.indexOf('混合')];
      return choice(`三个盒子分别放一种${things[0]}、一种${things[1]}、两种混合。三个标签都贴错了，按 1、2、3 号顺序贴的是「${boxes.join('」「')}」。只能取一个东西看，该从哪个盒里取？`,
        options, expected, '贴着「混合」的盒一定只装一种。取一个就能确定它是什么，剩下两盒也能按标签都错来排除。',
        { diagram: { kind: 'review-label-boxes', labels: boxes, things } });
    });
    add('logic-deduction', 'weighing-light-ball', '天平分组找轻球', [[3, 9, 27], range(0, 2)], (balls, situation) => {
      const group = balls / 3;
      const outcomes = ['左右平衡', '左盘较轻', '右盘较轻'];
      const labels = ['没上秤的球', '左盘上的球', '右盘上的球'];
      return choice(`${balls} 个球中有一个比其他球轻。左右盘各放 ${group} 个，其余先不称。现在${outcomes[situation]}，轻球在哪组？`,
        labels, labels[situation], situation ? '两组球数相同，较轻的一组里有这个球。' : '两组同样重，轻球一定在没称的那组。');
    }, true);
    add('optimization', 'queue-order', '缩短总等待时间', [range(1, 4), range(5, 8), range(9, 12), range(0, 2)], (a, b, c, rotation) => {
      const minutes = [a, b, c];
      const rotated = minutes.map((_, index) => minutes[(index + rotation) % 3]);
      return result(`三人只用一台机器，分别需 ${rotated.join('、')} 分钟。第一人不用等，第二人等第一人做完，第三人等前两人都做完。三个人加起来最少等几分钟？`,
        a * 2 + b, `先做最快的，再做第二快的。等待分别是 0、${a}、${a + b} 分钟，共 ${a * 2 + b} 分钟。`, '答案（分钟）');
    });
    add('optimization', 'take-stones', '轮流取物时留整组给对手', [range(2, 4), range(2, 5), range(1, 4)], (limit, groups, remainder) => {
      if (remainder > limit) return;
      const total = groups * (limit + 1) + remainder;
      return result(`桌上有 ${total} 颗石子。两人交替取，每次最少 1 颗、最多 ${limit} 颗，取走最后一颗的人赢。你先拿，先取几颗可以保证赢？`,
        remainder, `先取 ${remainder} 后剩下的是 ${limit + 1} 的整组。以后让你们每一轮合起来拿 ${limit + 1} 颗。`, '先取颗数');
    }, true);
    add('optimization', 'cake-cuts', '直线切分最多块数', [range(2, 6)], cuts =>
      result(`蛋糕不挪动、不叠放，每次切一条直线。切 ${cuts} 刀，最多分成多少块？`, 1 + sum(range(1, cuts)),
        `每一刀至多与前面的刀线分别交一次，第 ${cuts} 刀最多增加 ${cuts} 块。逐刀加起来是 1＋${range(1, cuts).join('＋')}。`,
        '最多块数'), true);
    add('segments', 'rectangles-on-grid', '在小方格里数不同大小的长方形', [range(1, 3), range(2, 4)], (rows, cols) => {
      const total = rows * (rows + 1) / 2 * cols * (cols + 1) / 2;
      return result(`一张方格纸有 ${rows} 行、${cols} 列。沿着格线数长方形（正方形也算），有多少个？`, total,
        `按高和宽分类，某一种高和宽的长方形还可以换位置。全部合起来有 ${total} 个。`, '答案（个）');
    }, true);
    add('sum-and-difference', 'transfer-to-equal', '从多的一方取出，分到双方一样多', [range(5, 26), range(1, 10)],
      (small, move) => result(`小宁有 ${small + move * 2} 颗糖，小禾有 ${small} 颗。小宁给小禾几颗后，两人会一样多？`,
        move, `两人相差 ${move * 2} 颗，每给 1 颗，差减少 2 颗，所以要给 ${move} 颗。`, '要给的颗数',
        { divisionSteps: [[2, move]] }));
    add('sum-and-difference', 'given-sum-and-gap', '已知两组总数和差，分别求数量', [range(8, 25), range(2, 19)],
      (small, gap) => item(`两盒球合起来有 ${small * 2 + gap} 个，甲盒比乙盒多 ${gap} 个。两盒各有几个？`,
        [field('甲盒数量', small + gap), field('乙盒数量', small)], `从总数中去掉甲盒多的 ${gap} 个，把剩下的平均分成两份。`,
        { divisionSteps: [[2, small]] }), true);
    add('sum-and-difference', 'two-and-four-legs', '根据头数和腿数求两类动物', [range(2, 8), range(2, 7)], (hens, rabbits) =>
      item(`院子里鸡和兔一共有 ${hens + rabbits} 只，共有 ${hens * 2 + rabbits * 4} 条腿。鸡和兔各有几只？`,
        [field('鸡的只数', hens), field('兔的只数', rabbits)], `先当作全是鸡，会有 ${(hens + rabbits) * 2} 条腿。每换成一只兔就多 2 条腿，要换 ${rabbits} 只。`,
        { divisionSteps: [[2, rabbits]] }), true);
    add('sum-and-difference', 'age-difference', '年龄差不变，找指定倍数的年份', [range(3, 8), range(2, 4), range(2, 8)], (child, ratio, years) => {
      const adult = ratio * (child + years) - years;
      if (adult - child < 15) return;
      return result(`小雨今年 ${child} 岁，姑姑今年 ${adult} 岁。几年后姑姑的年龄是小雨的 ${ratio} 倍？`,
        years, `两个人同长 ${years} 岁后，分别是 ${child + years} 岁和 ${adult + years} 岁，正好是 ${ratio} 倍。`, '还要几年',
        { divisionSteps: [[ratio - 1, child + years], [child + years, ratio]] });
    }, true);
    add('intervals', 'separate-logs', '两根木头分别锯，求合计次数', [range(2, 6), range(2, 6), factors], (a, b, minutes) =>
      item(`两根木头分开锯。第一根要锯成 ${a} 段，第二根要锯成 ${b} 段，每锯一次要 ${minutes} 分钟。共锯几次？用几分钟？`,
        [field('总次数', a + b - 2), field('时间（分钟）', (a + b - 2) * minutes)],
        `第一根需要锯 ${a - 1} 次，第二根需要锯 ${b - 1} 次，共 ${a + b - 2} 次。`), true);
    add('length-convert', 'overlap-at-many-joins', '搭接多段，算接头数量并倒推长度', [range(3, 7), range(6, 12), range(1, 3), range(0, 2)],
      (parts, length, overlap, mode) => {
        const total = parts * length;
        const final = total - (parts - 1) * overlap;
        const facts = [
          [`每段长 ${length} 厘米，相邻两段重叠 ${overlap} 厘米。接好后一共多长？`, final],
          [`每段长 ${length} 厘米，接好后长 ${final} 厘米。每处重叠多少厘米？`, overlap],
          [`每处重叠 ${overlap} 厘米，接好后长 ${final} 厘米。每段原来多长？`, length]
        ];
        return result(`把 ${parts} 段一样长的纸条依次接成一条，每个接头重叠长度相同。${facts[mode][0]}`,
          facts[mode][1], `${parts} 段有 ${parts - 1} 处接头。原长合计 ${total} 厘米，扣去 ${parts - 1} 处重复的长度，接后是 ${final} 厘米。`, '答案（厘米）',
          { divisionSteps: mode === 2 ? [[parts, length]] : mode === 1 ? [[parts - 1, overlap]] : [] });
      }, true);
    add('ruler', 'folded-rope-markings', '根据几段起止刻度量来回弯折的绳', [range(0, 3), range(4, 7), range(1, 3), bits],
      (start, width, extra, sameEnd) => {
        const value = start + width;
        const end = sameEnd ? start : start + extra;
        const answer = width + value - end;
        return result('绳子折回一次。根据两段的尺子读数，拉直后一共长多少厘米？',
          answer, `第一段长 ${width} 厘米，第二段长 ${value - end} 厘米，合起来长 ${answer} 厘米。`, '全长（厘米）',
          table(['绳子顺序', '开始刻度', '结束刻度'], [['第一段', start, value], ['第二段', value, end]]));
      }, true);
    add('length-convert', 'move-to-next-sign', '移动后同时更新离两端的距离', [range(12, 29), range(15, 36), range(2, 6), bits],
      (start, end, move, forward) => {
        const step = forward ? move : -move;
        return item(`一块路牌写着「离起点 ${start} 米，离终点 ${end} 米」。沿直路往${forward ? '终点' : '起点'}的方向走 ${move} 米。现在离两端各多远？`,
          [field('离起点（米）', start + step), field('离终点（米）', end - step)],
          `两端距离合起来还是 ${start + end} 米。沿着路走，离一端近 ${move} 米，离另一端远 ${move} 米。`);
      }, true);
    add('length-convert', 'middle-runner', '赛跑中在正中间，求已跑或还差的距离', [range(5, 16), range(2, 9), range(4, 12), bits],
      (back, gap, remaining, askLeft) => {
        const length = back + gap * 2 + remaining;
        return result(`赛道长 ${length} 米。甲还差 ${remaining} 米到终点，丙已经跑了 ${back} 米，乙在甲和丙的正中间。乙${askLeft ? '还差多少米到终点' : '已经跑了多少米'}？`,
          askLeft ? length - back - gap : back + gap, `甲已跑 ${back + 2 * gap} 米，乙比丙多跑 ${gap} 米，已跑 ${back + gap} 米。`, '答案（米）');
      }, true);
    add('state-tracking', 'height-after-slide', '分别求下滑前后的位置', [range(3, 7), range(1, 4), range(2, 6)], (up, down, day) => {
      if (down >= up) return;
      const peak = (day - 1) * (up - down) + up;
      return item(`有一根 ${peak + up} 米高的杆。小猴白天爬 ${up} 米，没到顶时夜里下滑 ${down} 米。第 ${day} 天白天爬到哪里？这天夜里下滑后离地几米？`,
        [field('白天爬到（米）', peak), field('夜里下滑后（米）', peak - down)],
        `前 ${day - 1} 天每天净升 ${up - down} 米。白天再爬 ${up} 米，夜里退回 ${down} 米。`);
    }, true);
    add('length-convert', 'unequal-overlaps', '三段长度和两个不同的重叠处',
      [range(7, 11), range(8, 12), range(6, 10), range(1, 2), range(3, 4)], (first, middle, last, left, right) => {
        const total = first + middle + last;
        return result(`三段彩带依次长 ${first}、${middle}、${last} 厘米。第一个接头重叠 ${left} 厘米，第二个接头重叠 ${right} 厘米。接好后一共长多少厘米？`,
          total - left - right, `三段原长相加得 ${total} 厘米。两个接头多算了 ${left}＋${right}＝${left + right} 厘米，合起来长 ${total - left - right} 厘米。`, '全长（厘米）');
      }, true);
    add('ruler', 'rope-path', '沿尺子量多次折回的绳，或与另一根比较',
      [range(1, 3), range(4, 6), range(1, 3), range(0, 3), bits, bits], (low, width, offset, turns, fromRight, compare) => {
        const relative = [0, width, offset, width + 3, offset + 1].slice(0, 2 + turns);
        const readings = relative.map(value => low + (fromRight ? width + 3 - value : value));
        const lengths = readings.slice(1).map((value, index) => Math.abs(value - readings[index]));
        const total = sum(lengths);
        const other = Math.max(2, total - offset - 1);
        return result(compare ? `沿着尺子量这根绳子。拉直后，约比 ${other} 厘米长的绳子长多少厘米？` :
          '沿着尺子量这根绳子。拉直后约长多少厘米？', compare ? total - other : total,
          `逐段用大刻度减小刻度，长度分别约为 ${lengths.join('、')} 厘米，合起来约 ${total} 厘米。${compare ? `再减去 ${other} 厘米，约长 ${total - other} 厘米。` : ''}`,
          '答案（厘米）', { reviewVariant: compare, diagram: { kind: 'rope-ruler', rulerStart: low - 1, rulerEnd: low + width + 4, readings },
            reviewFacts: { lengths, total, other: compare ? other : null } });
      }, true);
    add('length-convert', 'sign-between-ends', '从指示牌求全长或找离终点最近的牌',
      [range(3, 6), range(2, 5), range(0, 5), range(0, 3)], (step, intervals, extra, mode) => {
        if (extra >= step) return;
        const total = step * intervals + extra;
        const fromEnd = extra || step;
        const fromStart = total - fromEnd;
        const review = { reviewVariant: mode };
        if (!mode) return result(`路中间的牌上写着「离起点 ${fromStart} 米，离终点 ${fromEnd} 米」。这条小路全长多少米？`,
          total, `把牌到起点和终点的两段路相加，${fromStart}＋${fromEnd}＝${total}（米）。`, '全长（米）', review);
        if (mode === 3) return item(`相邻两块指示牌相距 ${step} 米。这块牌写着「离起点 ${step * 2} 米，离终点 ${step * (intervals + 1)} 米」。往终点走到前方第二块牌时，离两端各几米？`,
          [field('离起点（米）', step * 4), field('离终点（米）', step * (intervals - 1))],
          `两块牌间隔要走两次，一共 ${step}×2＝${step * 2} 米。离起点增加这么多，离终点减少这么多。`, review);
        const prompt = `小路全长 ${total} 米。从起点出发每走 ${step} 米就有一块牌，终点处不放牌。`;
        const explanation = `从起点依次找 ${step} 的倍数，最后一块牌在离起点 ${fromStart} 米处，离终点 ${total}－${fromStart}＝${fromEnd}（米）。`;
        return mode === 1 ? result(`${prompt}离终点最近的牌还差几米到终点？`, fromEnd, explanation, '离终点（米）', review) :
          item(`${prompt}离终点最近的牌，离起点和终点各几米？`, [field('离起点（米）', fromStart), field('离终点（米）', fromEnd)], explanation, review);
      }, true);
    add('state-tracking', 'climb-last-step', '求最后起爬位置、离井口距离、杆高或下滑量',
      [range(3, 8), range(1, 4), range(2, 5), range(0, 3)], (up, down, climb, mode) => {
        if (down >= up || (mode === 3 && climb !== 2)) return;
        const gain = up - down;
        const start = (climb - 1) * gain;
        const peak = start + up;
        const left = up + 1;
        const rows = [
          [`竹竿高 ${peak - Number(gain > 1)} 米，每次向上爬 ${up} 米，没到顶就下滑 ${down} 米。最后一次从离地面几米处开始爬？`, start,
            `每次没到顶就净升 ${gain} 米。前 ${climb - 1} 次后离地 ${start} 米，再爬就到顶。`],
          [`井深 ${peak + left} 米。蜗牛每次向上爬 ${up} 米，没到井口就下滑 ${down} 米。第 ${climb} 次爬完、还没下滑时，离井口几米？`, left,
            `这次从离井底 ${start} 米的位置爬到 ${peak} 米处，还差 ${peak + left}－${peak}＝${left}（米）。`],
          [`小猴每次向上爬 ${up} 米，没到顶就下滑 ${down} 米。第 ${climb} 次刚好爬满 ${up} 米到顶。这根竹竿高多少米？`, peak,
            `前 ${climb - 1} 次合计净升 ${start} 米，最后爬 ${up} 米停在顶上，所以高 ${peak} 米。`],
          [`竹竿高 ${peak} 米。小猴第一次向上爬 ${up} 米，随后下滑。第二次又爬了 ${up} 米，刚好到顶。第一次下滑了几米？`, down,
            `第二次从离地 ${peak}－${up}＝${start}（米）处开始。第一次从 ${up} 米滑到 ${start} 米，下滑了 ${down} 米。`]
        ];
        return result(...rows[mode], '答案（米）', { reviewVariant: mode });
      }, true);
    add('length-convert', 'runner-equal-gaps', '按同一端量等距位置，并倒推赛道全长',
      [range(5, 16), range(2, 8), range(3, 9), range(0, 2)], (back, gap, rest, mode) => {
        const middle = back + gap;
        const front = middle + gap;
        const rows = [
          [`乙在甲和丙的正中间。丙已经跑了 ${back} 米，乙已经跑了 ${middle} 米。甲已经跑了几米？`, front,
            `乙比丙多跑 ${middle}－${back}＝${gap}（米）。甲又比乙多跑 ${gap} 米，所以甲已跑 ${front} 米。`],
          [`乙在甲和丙的正中间。甲还差 ${rest} 米到终点，丙还差 ${rest + 2 * gap} 米到终点。乙还差几米？`, rest + gap,
            `两人的剩余路程相差 ${2 * gap} 米。乙在正中间，剩余路程比甲多 ${gap} 米，还差 ${rest + gap} 米。`],
          [`乙在甲和丙的正中间。甲已跑 ${front} 米，乙已跑 ${middle} 米，丙还差 ${rest} 米到终点。赛道全长几米？`, back + rest,
            `甲和乙相距 ${gap} 米，丙比乙少跑 ${gap} 米，已跑 ${back} 米。赛道全长 ${back}＋${rest}＝${back + rest}（米）。`]
        ];
        return result(...rows[mode], '答案（米）', { reviewVariant: mode });
      }, true);
    add('state-tracking', 'two-transfers', '两边来回转移后追踪各自数量', [range(15, 35), range(12, 33), range(3, 9), range(2, 7)],
      (first, second, out, back) => item(`甲盒有 ${first} 个球，乙盒有 ${second} 个。甲盒拿 ${out} 个放进乙盒，接着乙盒拿 ${back} 个放回甲盒。现在两个盒各有几个？`,
        [field('甲盒', first - out + back), field('乙盒', second + out - back)],
        `甲盒先少 ${out} 个再多 ${back} 个。乙盒先多 ${out} 个再少 ${back} 个。`), true);
    add('combined-constraints', 'equal-rows-in-range', '已知总数，按每排人数的范围筛选排法', [range(3, 7), range(2, 7), [1, 2]], (size, rows, delta) => {
      const total = size * rows;
      const sizes = range(size - delta, size + delta);
      if (sizes.filter(n => total % n === 0).length !== 1) return;
      return result(`有 ${total} 个小朋友，每排一样多，不能有人剩下。每排至少 ${sizes[0]} 人，最多 ${sizes.at(-1)} 人。要排几排？`,
        rows, `试一试范围里的每排人数，只有 ${size} 人能刚好排完。再算 ${total} ÷ ${size} ＝ ${rows} 排。`, '排数');
    }, true);
    add('select-conditions', 'sum-table-column', '跨两行合计同一类别', [range(4, 17), range(4, 17), range(4, 17), range(4, 17), bits],
      (a, b, c, d, science) => result(`两组同学借书的记录如下。两组合起来借了多少本${science ? '科普书' : '故事书'}？`,
        science ? b + d : a + c, '同一个类别在同一列，读取两组的数量后相加。', '答案（本）',
        table(['小组', '故事书', '科普书'], [['甲组', a, b], ['乙组', c, d]])), true);
    add('nested-groups', 'share-across-shelves', '先求所有层数，再求平均每层数量', [range(2, 4), range(2, 4), range(3, 9)],
      (cases, shelves, books) => {
        const levels = cases * shelves;
        if (levels > 9) return;
        return item(`有 ${cases} 个书架，每个书架 ${shelves} 层。把 ${levels * books} 本书平均放到所有层。有几层？每层放几本？`,
          [field('层数', levels), field('每层本数', books)],
          `先算所有书架共有 ${levels} 层，再用 ${levels * books} ÷ ${levels} 求每层本数。`);
      }, true);
  }

  return Object.freeze({ types, register });
});
