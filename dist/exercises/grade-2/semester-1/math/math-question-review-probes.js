((root, factory) => {
  const probes = factory();
  if (typeof module === 'object' && module.exports) module.exports = probes;
  else root.MathQuestionReviewProbes = probes;
})(globalThis, () => {
  'use strict';

  const number = (id, focus, prompt, expected, label = '得数') => ({
    id, title: focus, prompt, fields: [{ label, expected }]
  });
  const pick = (id, focus, prompt, expected, ...other) => ({
    id, title: focus, prompt, fields: [{ label: '选择答案', expected, options: [...new Set([expected, ...other])] }]
  });
  const compare = (left, right) => left === right ? '＝' : left > right ? '＞' : '＜';
  const symbol = (id, focus, left, right) =>
    pick(id, focus, `给 ${left} □ ${right} 选符号。`, compare(left, right), '＜', '＝', '＞');
  const arithmetic = question => /^(\d+)\s*([＋－])\s*(\d+)/.exec(question.prompt)?.slice(1);
  const solutionCheck = (question, index, id, title, prompt) => ({ id, title, prompt, fields: [question.fields[index]] });
  const pair = (a, sign, b) => `${a} ${sign} ${b}`;
  const firstOperation = q => {
    const values = arithmetic(q);
    if (!values) return [];
    const [a, sign, b] = values;
    const expected = sign === '＋' ? Number(a) + Number(b) : Number(a) - Number(b);
    return [number('first-operation', '第一步运算', `只算 ${pair(a, sign, b)}，得多少？`, expected)];
  };
  const carryBorrow = (q, subtract) => {
    const values = arithmetic(q);
    if (!values) return [];
    const [a, , b] = values;
    const x = Number(a) % 10;
    const y = Number(b) % 10;
    const action = subtract ? '退位' : '进位';
    const needs = subtract ? x < y : x + y >= 10;
    const unit = subtract ? (x - y + 10) % 10 : (x + y) % 10;
    return [
      pick('regrouping', `判断${action}`, `原算式的个位是 ${x} 和 ${y}。${action}吗？`, needs ? '需要' : '不需要', needs ? '不需要' : '需要'),
      number('ones-digit', '个位计算', `算完后，得数的个位应写几？`, unit, '个位数字')
    ];
  };
  const arithmeticPlace = q => carryBorrow(q, arithmetic(q)?.[1] === '－');

  const types = {
    carry: q => carryBorrow(q, false),
    borrow: q => carryBorrow(q, true),
    'same-add-sub': firstOperation,
    'mixed-add-sub': firstOperation,
    'within-twenty': q => {
      const [a, sign, b] = arithmetic(q);
      if (sign === '＋' && Number(a) < 10 && Number(a) + Number(b) >= 10) {
        return [number('bridge-ten', '凑十', `先把 ${a} 凑成 10，需要从 ${b} 里拿出几？`, 10 - Number(a), '拿出的数')];
      }
      if (sign === '－' && Number(a) > 10 && Number(a) % 10 < Number(b)) {
        return [number('bridge-ten', '破十', `把 ${a} 拆成 10 和几，再从 10 里减去 ${b}？`, Number(a) - 10, '10 以外的数')];
      }
      return arithmeticPlace(q);
    },
    'no-carry-borrow': arithmeticPlace,
    'place-value': q => {
      if (q.form === 'carry-check') {
        const [a, b, subtract] = q.parameters;
        return carryBorrow({ prompt: pair(a, subtract ? '－' : '＋', b) }, Boolean(subtract));
      }
      const [a, b] = q.parameters;
      return [number('place-value', '分清数位', q.form === 'compose' ?
        `${a} 个十是多少？只填这个数。` : `交换十位和个位后，哪个数字在十位？`, q.form === 'compose' ? a * 10 : b)];
    },
    'equation-relation': q => {
      const [a, b, c, mixed] = q.parameters;
      if (q.form === 'compare-expressions') return [
        number('left-value', '算式左边的得数', `左边 ${a} × ${b} 等于多少？`, a * b),
        number('right-value', '算式右边的得数', `右边 ${mixed ? pair(a, '＋', c) : pair(b, '×', c)} 等于多少？`, mixed ? a + c : b * c)
      ];
      const [,,op] = q.parameters;
      const add = q.form === 'missing-subtraction' && op;
      return [pick('inverse-operation', '反求缺数', '要找到方框里的数，用哪种运算可以直接算出来？', add ? '加法' : '减法', add ? '减法' : '加法')];
    },
    product: q => {
      const [a, b, mode] = q.parameters ?? q.id.split(':').at(-1).split('-').map(Number);
      if (q.form === 'repeated-versus-two-addends') return [
        pick('repeated-addends', '区分重复相加与加两数', `“${a} 个 ${b} 相加”里的加数都是什么？`, `都是 ${b}`, `都是 ${a}`, '只有两个不同的数')
      ];
      if (q.form === 'recite-tables') return [number('table-product', '乘法口诀', `只算 ${a} × ${b} 的得数。`, a * b)];
      if (q.form === 'zero-and-one') return [pick('zero-one-rule', '零或一作乘数', '这题可以用哪条规则？',
        b ? '一个数乘 1 仍是它自己' : '一个数乘 0 得 0', b ? '一个数乘 0 得 0' : '一个数乘 1 仍是它自己', '两个乘数相加')];
      const [groups, each] = q.form === 'sum-to-product' ? [b, a] : [mode ? b : a, mode ? a : b];
      return [number('repeated-addends', '相同加数', `把这题看成 ${groups} 组，每组多少个？`, each, '每组的个数'),
        number('nearby-product', '用相邻口诀验算', `比 ${groups} 组多 1 组，总数需要增加几个？`, each, '增加的个数')];
    },
    'missing-factor': q => {
      const match = /[×□]\s*(\d+)|^(\d+)\s*×/.exec(q.prompt);
      const a = q.parameters?.[0] ?? Number(match?.[1] ?? match?.[2]);
      if (!Number.isInteger(a)) return [];
      const b = q.fields[0].expected;
      if (/大|小/.test(q.prompt)) {
        const bound = Number(q.prompt.match(/[＜＞≥≤]\s*(\d+)/)?.[1]);
        return [pick('bound-equality', '等于边界时是否允许', '如果乘积刚好和右边的数相等，这题允许这样填吗？',
          /[≥≤]/.test(q.prompt) ? '允许' : '不允许', '允许', '不允许'),
        number('factor-bound', '检验乘积', `先试一下 ${b} × ${a}。它的积是多少？`, b * a)].filter(step => Number.isFinite(bound) || step.id !== 'bound-equality');
      }
      return [pick('inverse-operation', '由积和一个乘数找另一乘数', '已知积和其中一个乘数，要求另一个乘数，可以用什么运算？', '除法', '乘法', '加法'),
        number('product-check', '用乘法验算', `验算 ${a} × ${b}，得多少？`, a * b)];
    },
    quotient: q => {
      const [a, b] = q.parameters ?? q.id.split(':').at(-1).split('-').map(Number);
      const missingTotal = q.form === 'missing-dividend';
      return [pick('inverse-operation', '乘除互相验算', missingTotal ? '已知除数和商，怎样求被除数？' : '找哪个乘法等式可以验算原题？',
        missingTotal ? '除数 × 商' : `${a} × ${b} ＝ ${a * b}`,
        missingTotal ? '除数 ＋ 商' : `${a} ＋ ${b} ＝ ${a + b}`, missingTotal ? '除数 － 商' : `${a * b} × ${a} ＝ ${a * b * a}`)];
    },
    order: q => {
      if (q.form === 'grouped-add' || q.form === 'grouped-subtract') {
        const [, a, b] = q.parameters;
        return [number('group-count', '先算包数', '按题目要求，先算合起来或剩下几包。', q.form === 'grouped-add' ? a + b : a - b, '包数')];
      }
      if (q.form === 'regroup') {
        const [, count] = q.prompt.match(/^(\d+) × (\d+)/).slice(1).map(Number);
        return [number('group-count', '先合并相同加数组数', `原算式表示 ${count} 组，再添完整的 1 组，一共有几组？`, count + 1, '组数')];
      }
      return [
        pick('operation-order', '混合运算顺序', '原算式先做哪种运算？', q.form === 'division-mixed' ? '除法' : '乘法', '乘法', '除法', '加减法'),
        solutionCheck(q, 0, 'first-operation', '第一步计算', '只做原题的第一步，得多少？')
      ];
    },
    parentheses: q => [
      pick('operation-order', '括号的顺序', '原算式先算哪一部分？', '小括号里的', '小括号外的'),
      solutionCheck(q, 0, 'first-operation', '括号里的计算', '只算括号里面，得多少？')
    ],
    array: q => {
      const diagram = q.diagram;
      if (diagram?.counts) return [number('count-row', '看图数一行', '只数图中最上面一行，一共有几个点？', diagram.counts[0], '点数')];
      if (diagram?.columns && diagram?.rows) return [
        number('count-row', '看图数一行', '只数图中最上面一行，一共有几个位置？如果是空位置也算在内。', diagram.columns, '位置数'),
        number('count-groups', '看图数行数', '图中一共有几行？', diagram.rows, '行数')
      ];
      return [];
    },
    comparison: q => {
      const [a, b] = q.parameters ?? [];
      return [
        pick('difference-operation', '求相差用减法', '要知道原题的两个数量差多少，应该怎么算？', '大数减小数', '两个数相加', '两个数相乘'),
        ...(q.parameters ? [symbol('compare-quantities', '找较大的数量', a + b, a)] : [])
      ];
    },
    'given-difference': q => {
      const [base, gap, more] = q.parameters ?? q.prompt.match(/\d+/g).map(Number);
      const reverse = q.form === 'known-compared' || q.form === 'reverse-and-sum';
      const increase = (q.parameters ? Boolean(more) : q.prompt.includes('多')) !== reverse;
      return [pick('comparison-reference', '区分参照量和所求量', `已经知道一个数量是 ${base}。怎样用它找到另一个数量？`,
        increase ? `加 ${gap}` : `减 ${gap}`, `加 ${gap}`, `减 ${gap}`, `乘 ${gap}`)];
    },
    'equal-total': q => {
      if (q.form === 'count-including-self') return [
        number('group-count', '把自己计入人数', '只算人数。把题目开头的小朋友也算上，一共有几人？', q.parameters[0] + 1, '人数')];
      if (q.form === 'select-table-row' && q.diagram?.rows) {
        const row = q.diagram.rows.find(([label]) => q.prompt.includes(label));
        if (row) return [number('condition-from-table', '从表格选取相关数据', '只看题目所问的那一行，每份要多少元？', parseInt(row[1], 10), '单价（元）')];
      }
      return [pick('equal-group-operation', '用等量分组求总数', '知道有几组和每组有几个，先用什么办法算这些组的总数？', '组数乘每组数量', '组数加每组数量', '组数减每组数量')];
    },
    'equal-share': q => {
      if (q.form === 'choose-division-question') return [
        pick('choose-operation', '区分除法问法', '原题的哪个问题要用「总价 ÷ 单价」？',
          q.fields[0].expected, ...q.fields[0].options.filter(option => option !== q.fields[0].expected))];
      const [groups, each, left = 0] = q.parameters ?? q.id.split(':').at(-1).split('-').map(Number);
      return [
        number('group-count', '分清份数与每份数', '原题中，东西要分给几个人？只数人数。', groups, '人数'),
        pick('unknown-group-size', '认清平均分所求', `把 ${groups * each + left} 个东西平均分给 ${groups} 个人，除出来的整份结果表示什么？`,
          '每人分到的数量', '分给几个人', '物品一共有多少'),
        ...(left ? [number('left-after-sharing', '核算平均分后剩余', `一共 ${groups * each + left} 张。每人分 ${each} 张后，一共已经用去 ${groups * each} 张。还剩多少张？`,
          left, '剩下（张）')] : [])
      ];
    },
    'equal-groups': q => {
      if (q.form === 'same-book-two-readers') {
        const [a, b, days] = q.parameters;
        return [pick('different-divisors', '从每天数量与总天数选除数', `求小青读完要几天，要用 ${a * b} 除以什么？`,
          `每天读的 ${a} 页`, `小明用了 ${days} 天`, '书的总页数')];
      }
      if (q.form === 'regroup-total') return [solutionCheck(q, 0, 'unchanged-total', '重新分组前的总数', '改分组方法之前，一共有多少颗糖？')];
      return [pick('unknown-group-count', '认清按每份数分组所求', '知道一共有几个和每份有几个。用总数除以每份的个数，得到的是什么？',
        '分成的份数', '每份的个数', '原来的总数')];
    },
    'two-step': q => {
      const [a, b, c] = q.parameters ?? q.prompt.match(/\d+/g).map(Number);
      const refill = q.form.includes('refill');
      const useTotal = q.form === 'total-used-and-left' || q.form === 'used-and-left';
      const first = useTotal ? b + c : refill ? a + b : a - b;
      return [number('intermediate-quantity', '先求中间量', useTotal ? '两次一共用掉多少？' :
        '只做题目中的第一次变化，这时有多少？', first, useTotal ? '用掉的总量' : '第一次后的数量')];
    },
    'buy-together': q => {
      const [a, b] = q.parameters ?? q.id.match(/\d+/g).map(Number);
      return [number('repeated-price', '先合计同类商品价格', `只算题中的 ${a} 件同价商品，每件 ${b} 元，共几元？`, a * b, '合计（元）')];
    },
    enough: q => {
      const [a, b, c, d] = q.parameters ?? [];
      if (q.form === 'mixed-capacity') return [
        number('first-capacity', '先分开计算两种桌子的座位', '只数大桌，一共有几个座位？', a * b, '大桌座位数'),
        number('total-capacity', '合计两种座位', '大桌和小桌加在一起，一共有几个座位？', a * b + c * (b - 1), '总座位数'),
        symbol('capacity-comparison', '比较座位与人数', a * b + c * (b - 1), a * b + c * (b - 1) + d - 4)
      ];
      if (q.form === 'remaining-capacity') return [number('total-capacity', '先找总座位', '大家还没坐下时，一共有几个座位？', a * b, '总座位数')];
      return [pick('capacity-relation', '区分座位、人数及空位', '判断能否人人坐下，应该直接比较哪两个数？', '可用座位和需要的座位', '桌子数和人数', '桌子数和每张桌的座位')];
    },
    'unit-price': q => {
      const [a, b, p, other] = q.parameters ?? [];
      if (!Number.isFinite(p)) return [pick('unit-price', '先把两种价格换到同一数量', '两种包装件数不同。怎样比较每件的价格？',
        '各算每件的价钱再比', '直接比两个包装总价', '只比较每包件数')];
      const exactCount = q.form === 'same-quantity';
      return [number(exactCount ? 'matching-quantity' : 'unit-price', exactCount ? '把两种购买量对齐' : '先算甲的单价',
        exactCount ? `如果买甲，每包 ${a} 支，刚好买 ${a * b} 支要买几包？` : `甲包装 ${a} 件一共 ${a * p} 元。每件多少元？`,
        exactCount ? b : p, exactCount ? '甲的包数' : '每件（元）'),
      ...(exactCount ? [] : [number('other-unit-price', '再算乙的单价', `乙包装 ${b} 件一共 ${b * other} 元。每件多少元？`, other, '每件（元）')])];
    }
  };

  const extra = {
    'length-unit': q => {
      if (q.form === 'body-ruler') return [pick('estimate-by-repeating', '重复量同样长的几段', '用手量了好几段，怎样估算总长？',
        '每段长乘段数', '每段长加段数', '用段数除以每段长')];
      return [pick('unit-scale', '分清米和厘米的大小', '如果数字都是 8，哪一个长度更长？', '8 米', '8 厘米', '一样长')];
    },
    'length-convert': q => {
      const [a, b, c] = q.parameters ?? [];
      switch (q.form) {
        case 'overlap-joined': case 'overlap-at-many-joins':
          return [number('overlap-count', '数相邻接头', `把 ${q.form === 'overlap-joined' ? 2 : a} 段接成一条，有几处相邻接头？`,
            q.form === 'overlap-joined' ? 1 : a - 1, '接头数')];
        case 'road-sign': return [pick('distance-reference', '按同一起点比较', '两个地点在同一方向。怎样从路牌的两个距离求它们之间的距离？',
          '用远处的读数减近处的读数', '把两个读数相加', '用近处的读数减远处的读数')];
        case 'move-to-next-sign': return [pick('distance-reference', '往一端走时另一端离得更远', '往终点走了一段。离起点的距离怎样变？',
          '变长', '变短', '不变')];
        case 'fold-in-equal-parts': return [pick('folded-length', '分清层数与全长', '展开时怎样算整段长度？', '每层长度乘层数', '只数一层长度', '每层长度加层数')];
        case 'middle-runner': return [number('midpoint', '找出前后两人的间距', '先算甲和丙之间的距离是多少米？', b * 2, '间距（米）')];
        default: return [number('unit-scale', '米与厘米互换', '1 米等于多少厘米？', 100, '厘米')];
      }
    },
    ruler: q => {
      if (q.form === 'place-endpoint') return [pick('ruler-direction', '分清尺子的左右刻度', '尺上哪一端的刻度较大？', '右端', '左端', '两端相等')];
      const [a,b] = q.parameters ?? [];
      const { start, end } = q.diagram ?? {};
      if (Number.isInteger(start) && Number.isInteger(end)) {
        return [number('ruler-start', '读起点刻度', '沿虚线看，铅笔的左端对准哪个刻度？', start, '左端刻度'),
          number('ruler-end', '读终点刻度', '沿虚线看，铅笔的右端对准哪个刻度？', end, '右端刻度'),
          pick('ruler-subtraction', '从刻度相减求长度', '已经读出尺子两端的刻度，怎样求铅笔长度？',
            '右端刻度减左端刻度', '只读右端刻度', '把两个刻度相加')];
      }
      if (q.form === 'folded-rope-markings') return [number('ruler-segment', '先量其中一段', `只看第一段，从刻度 ${a} 到刻度 ${a + b}，长多少厘米？`, b, '第一段长度')];
      return [pick('ruler-subtraction', '从刻度相减求长度', '物体的两端都对着刻度，整个长度怎么求？',
        '右端刻度减左端刻度', '只读右端刻度', '把两个刻度相加')];
    },
    angle: q => {
      if (q.form === 'right-corner-combination') return [pick('outer-corners', '区分外边角与接缝', '数外面的角时，里面接缝的角算不算？', '不算', '算')];
      const comparison = ['比直角小', '和直角一样大', '比直角大'];
      if (q.form === 'complete-corner') return [pick('angle-comparison', '把要画的角和直角比较', '原题要求补成的角，和直角比起来怎样？',
        comparison[q.parameters[1]], ...comparison)];
      if (q.form === 'count-corners') return [pick('angle-comparison', '在三角形里找大于直角的角', '图中的三角形，有没有比直角更大的角？',
        q.parameters[0] === 2 ? '有' : '没有', '有', '没有')];
      const degrees = q.diagram.degrees;
      return [pick('angle-comparison', '用直角比较张开的大小', '图里的角比直角小、和直角一样大，还是比直角大？',
        comparison[degrees === 90 ? 1 : degrees < 90 ? 0 : 2], ...comparison)];
    },
    segments: q => {
      if (q.form === 'rectangles-on-grid') return [number('grid-cells', '先数最小的长方形', '只数由一个小方格组成的长方形，有几个？', q.parameters[0] * q.parameters[1], '一个小方格的个数')];
      const sides = q.diagram?.sides;
      const interior = q.diagram?.diagonals ?? 0;
      if (!sides) return [];
      if (q.form === 'outline' || !interior) return [pick('outline', '沿外轮廓找边', '数外边时，角与角之间的一条直边算几条？', '一条', '两条', '按端点数')];
      return [number('outside-segments', '区分外边的线段', '先只数外边，一共有几条？', sides, '外边条数'),
        number('inside-segments', '区分内部的线段', '再只数里面单独画出的直线段，有几条？', interior, '里面条数')];
    },
    intervals: q => {
      const [n, step, kind] = q.parameters ?? [];
      const rules = {
        'distance-from-flags': [n - 1, '相邻旗子之间共有几个间隔？'],
        'flags-from-distance': [n, '从起点到终点一共分成几个间隔？'],
        'one-end': [n - 1, '两端先都不算，中间有几个插旗点？'],
        'no-ends': [n - 1, '两端先都不算，中间有几个插旗点？'],
        'around-closed-path': [n, '围成一圈后，一共有几个相邻间隔？'],
        'lamps-two-sides': [n + 1, '只算路的一侧，起点和终点也算，一共放几盏灯？'],
        'cuts-and-time': [n - 1, kind === 2 ? '先只数第一声到最后一声之间的间隔。' : '每次只切开一处。先数要切几次。'],
        'length-to-cuts': [n, '先算按每段长度可以分成几段。'],
        'recover-original-length': [n + 1, '这根直木条一共被锯成了几段？'],
        'position-among-runners': [n, '先只数两人之间的间隔数。'],
        'separate-logs': [n - 1, '只锯第一根木头，要锯几次？']
      };
      const rule = rules[q.form];
      return rule ? [number('interval-or-cut-count', '分清点、段和间隔', rule[1], rule[0], '个数')] :
        [pick('count-ends', '把端点计入或排除', '一根直线的起点和终点都放物品。物品数量比间隔数量怎样？', '多 1', '一样多', '少 1')];
    },
    clock: q => {
      if (q.diagram?.kind === 'clock') {
        const { hour, minute } = q.diagram;
        const minutes = q.parameters?.[2];
        return [number('read-minute', '读分针', '只看长针，从整点开始已经过去多少分？', minute, '分钟'),
          number('read-hour', '读短针', '只看短针，这时已经过了几时？', hour, '时'),
          ...(minutes ? [number('carry-clock', '跨整点时分钟重新数', `原来的 ${minute} 分再过 ${minutes} 分钟。只填新钟面显示的分钟数。`,
            (minute + minutes) % 60, '分钟')] : [])];
      }
      return [pick('clock-hand-role', '区分时针和分针', '钟面的长针主要告诉我们什么？', '分', '时', '日期')];
    },
    elapsed: q => {
      if (q.form === 'latest-start') return [pick('time-direction', '从截止时刻向前推', q.parameters ?
        '小雨出发的时间比到学校的时间更早，还是更晚？' : '小安开始踢球的时间比电影开场的时间更早，还是更晚？',
        '更早', '更晚', '一样')];
      if (q.form === 'activity-with-break') return [pick('count-active-time', '分清活动与休息', '算两次练习一共用的时间，两次之间的休息时间算进去吗？', '不算', '算')];
      if (q.form === 'compare-calendar') return [pick('time-direction', '判断事件先后', '原题要找的活动是在到校之前还是之后？',
        q.parameters[2] ? '之后' : '之前', '之前', '之后')];
      if (q.form === 'two-clock-faces') return [number('start-minute', '读开始时刻的分钟数', '只看左边的钟面，开始时刻的分针表示几分？', q.diagram.start.minute, '分')];
      const minute = q.parameters?.[1];
      if (q.form === 'cross-hour') return [number('bridge-hour', '先算距下一整点的时间', `从开始时的 ${minute} 分，到下一个整点，还要几分钟？`, 60 - minute, '分钟')];
      return [pick('duration-versus-time', '区分时刻与经过的时间', '现在要找的是哪个量？', '从开始到结束的时间长度', '结束时钟上指着的时刻', '开始时钟上指着的时刻')];
    },
    'time-convert': () => [number('unit-scale', '小时换成分钟', '1 小时有多少分钟？', 60, '分钟')],
    arrangement: q => {
      if (q.form === 'one-to-one') return [number('first-item-choices', '先排掉第一人的禁选项', '先给第一个同学选，她有几种可选方案？',
        q.parameters ? q.parameters[0] - q.parameters[1] : 3, '可选数')];
      if (['outfits', 'one-pair-excluded', 'clothes'].includes(q.form)) {
        const [, bottoms, blocked] = q.parameters ?? q.id.match(/\d+/g).map(Number);
        return [number('fixed-top-choices', '固定一件上衣数裤子', q.form === 'one-pair-excluded' && !q.parameters ?
          '只看那一件有搭配限制的上衣。它还能搭配几条裤子？' : '只看 1 号上衣，它能搭配多少条裤子？',
          bottoms - (blocked ?? Number(q.form === 'one-pair-excluded')), '裤子条数')];
      }
      if (q.form === 'even-numbers') return [pick('ones-parity', '看个位判断奇偶', '要让摆出的两位数是偶数，应在哪个数位用偶数？',
        '个位', '十位', '任意一个数位都行')];
      return [pick('tens-place', '两位数的十位不能放零', '用数字卡片拼两位数时，0 能放在十位吗？', '不能', '能')];
    },
    view: q => {
      if (q.form === 'four-faces') return [pick('viewpoint', '按站位找到对应面', '要知道谁正对带图案的那一面，先看什么？',
        '图案这一侧站的是谁', '读离图案最远的编号', '数图里一共有几个图案')];
      if (q.form === 'flat-view-of-solid') return [pick('viewpoint', '分清从上方和侧面观察', '原题要求从哪个方向看？', q.parameters[1] ? '侧面' : '上方', '侧面', '上方')];
      const removed = q.form === 'remove-one' && q.prompt.match(/(?:拿走|拿掉)「?([★●▲■♥◆])/)?.[1];
      return [
        ...(removed ? [pick('remove-object', '先按题意去掉一个物体', '原题说先拿走哪一块积木？', removed, ...q.diagram.objects)] : []),
        pick('opposite-view', '对面观察时左右顺序相反', '两个人面对面看这排物体。同一块最靠边的积木，两个人看到的左右位置怎样？',
          '一个看到在左，另一个看到在右', '都看到在左', '都看到在右')
      ];
    }
  };

  const application = {
    'number-pattern': q => {
      const [a, b, c] = q.parameters;
      switch (q.form) {
        case 'equal-jumps': return [number('pattern-step', '找每次变化的数量', '相邻两项之间，每次变化几个？', b, '变化的大小')];
        case 'reversed-digit-difference': return [number('place-value-difference', '比较十位和个位', '原题最后这组算式的被减数，十位和个位相差几？', b + c - a)];
        case 'round-to-ten-product': return [number('per-group-excess', '区分每组多算与一共多算', `每组实际 ${a} 个，先按 10 个来算。只看一组，多算几个？`, 10 - a, '每组多算')];
        case 'equal-target-around-ten': return [pick('rounding-direction', '判断凑整后要加还是减', '按每串 10 颗算完后，实际的总数还要怎样变？', c ? '加上一些' : '减去一些', '加上一些', '减去一些')];
        default: return [number('adjacent-multiples', '相邻口诀只差一组', '相差 1 组时，一共相差几个？', a, '一组的数量')];
      }
    },
    'minimum-needed': q => {
      const [a, b, c] = q.parameters;
      if (q.form === 'add-capacity') return [
        number('uncovered-capacity', '已有容量扣除后还差多少', '先算已有的桌子或箱子都用满，还差多少个位置？', c, '还差的数量'),
        number('remaining-capacity', '判断补足整份后还有没有剩余', `剩下 ${c}，用 ${a} 个算一份。装满能装的整份之后，还剩几个？`, c % a, '剩余数')
      ];
      return [number('full-groups', '用乘法求已装的量', `先只算用满 ${b} 份能装下多少，每份 ${a}。`, a * b, '装下的数量'),
        pick('round-up', '全部装完时处理剩余', c ? `装满这些后还剩 ${c}。这些剩下的也必须装下，要再用一份吗？` :
          '所有东西恰好装完，还需要多用一份吗？', c ? '需要' : '不需要', '需要', '不需要')];
    },
    'maximum-affordable': q => {
      const [price, full, left = 0, fee] = q.parameters;
      return [
        fee ? number('fixed-cost', '先扣固定费用', `先扣掉 ${fee} 元门票，还能用几元坐小火车？`, price * full + left, '能用的钱（元）') :
          number('remaining-budget', '求装满或购买后的剩余量', `一共有 ${price * full + left}，先用了 ${price * full}，还剩多少？`, left, '剩下的数量'),
        pick('round-down', '只算够买或装满的整份', `剩下 ${left}，还够再凑出一个 ${price} 吗？`, '不够', '够')
      ];
    },
    'reverse-operation': q => {
      if (q.form === 'half-and-extra') return [pick('undo-half', '反向撤销操作的先后顺序',
        '正着算是先拿走一半，再多拿几个。倒推时先撤销哪一步？', '先把多拿的加回去', '先把最后剩下的数量乘 2', '先把多拿的再减一次')];
      const sent = q.form === 'before-giving' || (q.form === 'undo-two-changes' && q.parameters[3] === 0);
      return [pick('undo-change', '把最后一次变化反过来', '从题目中已知的结果倒推，怎样把最后一次变化反过来？',
        sent ? '把拿走的加回来' : '把放进来的减掉', '把拿走的加回来', '把放进来的减掉', '照原来的变化再做一次')];
    },
    'calculation-recovery': q => {
      const subtract = Boolean(q.parameters.at(-1));
      return [
        pick('wrong-equation', '区分正确要求和错算过程', '题目里实际用错的那一步，做的是哪种运算？',
          q.form === 'wrong-operator' ? (subtract ? '加法' : '减法') : (subtract ? '减法' : '加法'), '加法', '减法'),
        pick('recover-original', '先还原原数', '手里只有错算后的结果。要从它找回原数，应该怎样做？',
          '把错算的那一步反过来做', '再用同样的方法错算一次', '把已知的两个数相乘')
      ];
    },
    'combined-constraints': q => {
      const [a, b, c, d] = q.parameters;
      if (q.form === 'budget-and-minimum') {
        const minimum = b + c - 1;
        return [number('cost-at-minimum', '核对最低购买量的费用', `如果先满足至少买 ${minimum} 个，肯定要花多少元？`, a * minimum, '费用（元）')];
      }
      if (q.form === 'required-item') return [
        number('budget-after-required', '先满足必买项', '先买必须买的那本书，预算还剩多少元？', b + c * (d - 1), '剩下（元）')];
      if (q.form === 'square-in-range') return [
        pick('equal-factors', '份数等于每份数', '如果有 5 份，份数和每份数量相等，一共应有几颗？', '25 颗', '10 颗', '5 颗')];
      if (q.form === 'equal-rows-in-range') return [
        pick('row-constraints', '排法需要满足两个条件', '有一种排法每排人数在范围内，却还剩下一个人。原题允许吗？', '不允许', '允许')];
      return [pick('both-bounds', '同时核对最小与最大条件', '一排法满足至少的要求，却超过了最多的要求。能选吗？', '不能', '能')];
    },
    'cycle-position': (q, version) => {
      if (q.form === 'count-through-position') {
        const { width, total, full, remainder, fullRed, remainderRed } = q.flagGroups;
        if (version === 1) return [
          number('period-length', '区分一组长度与完整组数', '题目里连续多少面旗算一组？', width, '一组面数')
        ];
        return [
          { id: 'flag-groups', title: '分整组与找余量', prompt: `前 ${total} 面彩旗，每 ${width} 面一组。能分成几个完整组？还剩几面？`,
            fields: [{ label: '完整组数', expected: full }, { label: '剩余旗数', expected: remainder }] },
          number('full-group-reds', '计算完整组里的红旗', `只数 ${full} 个完整组。一共有几面红旗？`, fullRed, '整组里的红旗数'),
          number('remaining-reds', '从组首数余下的红旗', `剩下的 ${remainder} 面是下一组的前 ${remainder} 面。这几面里有多少面红旗？`,
            remainderRed, '余下部分的红旗数'),
          { ...number('retry', '合计两部分的红旗', '把整组和余下部分的红旗合起来，一共有多少面？',
            fullRed + remainderRed, '红旗总数'), wrongFinding: 'combine-reds' }
        ];
      }
      const [, width, cycles, slot] = q.parameters;
      if (q.form === 'meet-two-periods') return [pick('simultaneous-patterns', '两种周期都要满足', '拿到两面旗的人，他的位置需要满足哪种条件？',
        '两种旗的间隔都符合', '符合任意一种就行', '不在任何一种旗的位置上')];
      const end = q.form === 'last-position';
      const target = width * cycles + (end ? 0 : slot);
      return [number('period-length', '找重复一组的长度', '原题每几个灯笼完整地重复一次？', width, '一组的个数'),
        number('position-boundary', '找出真实的组内位置', `第 ${target} 个灯笼，在它所在的那一组里是第几个？`, end ? width : slot, '组内位置')];
    },
    'state-tracking': q => {
      const [a, b, c] = q.parameters;
      switch (q.form) {
        case 'transfer-containers': return [
          pick('transfer-direction', '区分移出与移入', '把几颗珠子从一个盒移到另一个盒。哪边会变少？', '移出的盒', '收到的盒', '两个盒都变少')];
        case 'two-transfers': return [number('intermediate-quantity', '记住第一次转移后的数量', '第一次从甲移到乙之后，甲还有几个？', a - c, '甲盒个数')];
        case 'bus-stops': return [number('intermediate-quantity', '第一站上下车后的数量', '只算第一站开车后，车上有几人？', a - b + c, '人数')];
        case 'stock-table': return [number('intermediate-quantity', '按表格顺序更新库存', '只发生早上的变化之后，库存是几个？', a - b, '库存')];
        default: return [number('net-change', '每天上爬和下滑后的净变化', '在还没到顶的一天，经过白天和夜里，一共升高几米？', a - b, '净升高（米）')];
      }
    },
    'select-conditions': q => {
      switch (q.form) {
        case 'two-properties': return [pick('condition-intersection', '同时筛选颜色和形状', '原题要怎样挑选卡片？',
          '颜色和形状都符合', '颜色对就算', '形状对就算')];
        case 'sum-table-column': return [pick('read-table-columns', '按同一类跨行取数', '两组的同一种书，应从表格的哪一列取数？',
          q.parameters[4] ? '科普书' : '故事书', '科普书', '故事书', '小组名称')];
        case 'subset-total': return [pick('exclude-condition', '移除题目说不算的一类', '题目说有一类“不算”。求和时怎么处理这一类？', '先去掉这类，再加别的', '仍把这一类加进去', '只数这一类')];
        default: return [pick('compare-subset', '找参与比较的两个对象', '哪两个人跳的次数需要比较？',
          q.parameters[3] ? '小叶和小禾' : '小雨和小禾', '小雨和小禾', '小叶和小禾', '小雨和小叶')];
      }
    },
    'nested-groups': q => {
      const [a, b, c] = q.parameters;
      if (q.form === 'share-combined') return [number('combined-total', '先合并几盒的总量', '倒出来还没分时，总共有几个球？', a * b, '总个数')];
      if (q.form === 'scale-per-group') return [pick('which-factor-changes', '区分每排数和排数', '题里改变的是哪个量？', '每一排的桌子数', '排数', '两个都变')];
      if (q.form === 'reverse-per-level') return [number('intermediate-quantity', '先求出每盒数量', '平均分到盒子里，每盒先得到几颗？', b * c, '每盒颗数')];
      return [number('number-of-inner-groups', '先求第二层有多少份', q.form === 'share-across-shelves' ?
        '所有书架一共有几层？' : '只算所有箱中一共有几袋。', a * b, '总份数')];
    },
    'problem-target': q => {
      const [a, b, , , askChange] = q.parameters;
      if (q.form === 'leftover-only') return [pick('target-quantity', '找题目问的剩余量', '原题最终要填的是哪个量？',
        '没装进包的卡片数', '装满的包数', '装入包的卡片数')];
      if (q.form === 'same-story-new-question') return [pick('target-quantity', '区分总支出与找零', '原题问的是哪一个量？',
        askChange ? '找回的钱' : '一共花的钱', '找回的钱', '一共花的钱', '付给店员的钱')];
      const first = a * b;
      return [number('first-total', '先求其中一组总数', q.form === 'compare-products' ? '只算一班，一共摆多少把？' :
        q.form === 'multiply-and-compare' ? '先算甲组一共折了几只纸鹤。' : '拿走之前一共有多少块曲奇？', first, '一组的总数')];
    },
    direction: q => {
      const [, , dir] = q.parameters;
      if (q.form === 'opposite-direction') {
        const directions = ['北', '东', '南', '西'];
        return [pick('opposite-direction', '交换参照物后用反方向', `${directions[dir]}的反方向是哪里？`,
          directions[(dir + 2) % 4], ...directions)];
      }
      if (q.form === 'route-undo') return [pick('reverse-route-order', '返回时先倒走最后一段', '要原路返回，第一步先倒走原路线的哪段？',
        '最后走的那一段', '最先走的那一段', '随便一段都行')];
      return [pick('map-orientation', '确定地图上方的方向', '原题这张校园图，上方是什么方向？', '北', '南', '东', '西')];
    },
    classification: q => {
      switch (q.form) {
        case 'count-pictogram': return [pick('pictogram-unit', '读懂统计符号代表的量', '表里每一个圆点代表几个人？', '1 人', '2 人', '一组人')];
        case 'regroup': return [pick('regroup-rule', '按新的分类标准选行或列', '按原题问的分类，应把哪一组格子相加？',
          q.parameters[4] ? '同一列的两个数' : '同一行的两个数', '同一列的两个数', '同一行的两个数', '对角的两个数')];
        case 'missing-and-compare': return [pick('missing-category', '从总数扣掉已知类别', '想求唱歌组人数，需要从总人数减去哪些人？',
          '画画组和跳舞组', '只减画画组', '只减跳舞组')];
        case 'classify-by-two-steps': return [pick('first-filter', '先按颜色筛选分类对象', '按题目要求，第二次只给哪一种颜色继续分类？',
          q.parameters[4] ? '红色' : '蓝色', '红色', '蓝色')];
        default: return [pick('classification-rule', '抓住区分两组的特征', '分类时应该关注什么？',
          '两组分别有哪种不同的特征', '哪组数量更多', '哪组数量更少')];
      }
    },
    'logic-deduction': q => {
      if (q.form === 'weighing-light-ball') return [pick('balance-elimination', '根据天平读数排除分组', '如果天平上两盘同样重，轻球会在哪儿？',
        '没放上去的球里', '左盘里', '右盘里')];
      return [pick('exclude-label', '根据所有标签都错排除选项', '贴着「混合」的那个盒子，里面会有什么？', '只有一种', '两种都有')];
    },
    optimization: q => {
      const [a] = q.parameters;
      if (q.form === 'take-stones') return [number('pair-total', '先确定每轮两人合取的颗数',
        `对手一次最多取 ${a} 颗。若想他无论怎么取，你都能补上剩下的，这一轮取几颗最合适？`, a + 1, '每轮合计')];
      if (q.form === 'cake-cuts') return [pick('cut-intersections', '理解怎样切出更多块', '第二刀怎样切，更有可能让新块数最多？',
        '和第一刀的切线相交', '沿着第一刀原来的切线切', '和第一刀平行')];
      return [pick('short-first', '找两个人都在等谁', '看「题目顺序」这张图。第 2 人和第 3 人一开始都在等谁做完？',
        '第一个做的人', '第二个做的人', '最后一个做的人')];
    },
    'sum-and-difference': q => {
      switch (q.form) {
        case 'transfer-to-equal': return [number('difference-after-transfer', '一边减少另一边增加', '多的一方给少的一方 1 颗，两人的差会减少几颗？', 2, '差减少的数量')];
        case 'two-and-four-legs': return [number('legs-if-all-hens', '统一按同一类先算腿数', '先假设全是鸡，一共有几条腿？', (q.parameters[0] + q.parameters[1]) * 2, '腿数')];
        case 'age-difference': return [pick('invariant-gap', '年龄差不随时间改变', '过几年后，两个人的年龄差会怎样变化？',
          '保持不变', '年份越久差越大', '年份越久差越小')];
        default: return [pick('remove-the-gap', '去掉多出的部分才可平分', '把总数分成相等的两份前，要先怎么做？',
          '从总数里去掉甲盒多出的部分', '先把总数直接分成两份', '把甲盒多出的部分再加一次')];
      }
    }
  };

  const builders = { ...types, ...extra, ...application };
  function additionalChecks(q, base) {
    const [a, b, c, d] = q.parameters ?? [];
    switch (q.typeId) {
      case 'carry':
      case 'borrow':
      case 'no-carry-borrow': {
        const operands = arithmetic(q);
        if (!operands || Math.max(Number(operands[0]), Number(operands[2])) >= 100 || q.fields[0].expected >= 100) return base;
        return [...base, number('tens-result', '检查进退位后的十位', '个位处理完后，得数的十位应写几？',
          Math.floor(q.fields[0].expected / 10), '十位数字')];
      }
      case 'missing-factor': {
        const match = /[×□]\s*(\d+)|^(\d+)\s*×/.exec(q.prompt);
        const known = a ?? Number(match?.[1] ?? match?.[2]);
        if (!Number.isInteger(known)) return base;
        const expected = q.fields[0].expected;
        const trialFactor = expected > 2 ? expected - 1 : expected + 1;
        return [base[0], number('factor-trial', '先试一个数并求积',
          `先试填 ${trialFactor}。只算两个乘数的积，是多少？`, known * trialFactor, '试出来的积')];
      }
      case 'equal-total':
        if (q.form === 'equal-sets') return [
          number('group-quantity', '找出每盒的数量', '先只看一盒。一个盒子里有几个乒乓球？', b, '每盒个数'),
          ...base
        ];
        return base;
      case 'equal-groups':
        if (q.form === 'pack-blocks') return [
          number('fixed-group-size', '找每份的固定数量', '一盒要放几块积木才算装满？', b, '每盒块数'), ...base
        ];
        return base;
      case 'given-difference':
        if (q.fields.length === 2) return [...base,
          solutionCheck(q, 0, 'other-quantity', '先算另一个数量', `先只填「${q.fields[0].label}」。`)];
        return base;
      case 'two-step': {
        if (!q.parameters || q.form === 'total-used-and-left') return base;
        const returned = q.form.endsWith('return-after');
        return [...base, pick('second-change', '第二次变化要接着加还是减', '下午这一步，书架上的书是变多了还是变少了？',
          returned ? '变多' : '变少', '变多', '变少')];
      }
      case 'time-convert':
        if (q.form === 'equal-units' || q.form === 'near-unit') return [...base,
          number('converted-time', '换成同一单位再比较', `原题里的 ${a} 小时，换成分钟是多少？`, a * 60, '分钟')];
        return base;
      case 'length-convert':
        if (q.form === 'equal-units' || q.form === 'near-unit' || q.form === 'mixed-length-difference') return [...base,
          number('converted-length', '把原题的米数换成厘米', `原题里的 ${a} 米，换成厘米是多少？`, a * 100, '厘米')];
        return base;
      case 'direction':
        if (q.form === 'read-map') {
          const locations = { 北: '上边', 东: '右边', 南: '下边', 西: '左边' };
          return [...base, pick('map-relative-position', '按参照地点定位图上的位置',
            '从题目给的参照地点看，另一个地点在图上的哪一边？',
            locations[q.fields[0].expected], ...Object.values(locations))];
        }
        return base;
      case 'classification':
        if (q.form === 'missing-and-compare') return [...base,
          solutionCheck(q, 0, 'missing-count', '先补出缺项再比较', '只算唱歌组一共有几人？')];
        if (q.form === 'classify-by-two-steps') {
          const red = q.parameters[4];
          return [...base, number('category-row', '按选中的颜色分别取数', '只填这一种颜色的圆形积木有几块？', red ? b : d, '圆形块数')];
        }
        return base;
      case 'select-conditions':
        if (q.form === 'two-properties' && Number.isInteger(a)) {
          const color = q.parameters[4] < 2 ? '红色' : '蓝色';
          const shape = q.parameters[4] % 2 === 0 ? '圆形' : '方形';
          return [...base, pick('table-coordinates', '找同时符合两条条件的格子', '用表格找数量，应对照哪一行和哪一列？',
            `${color}行和${shape}列`, `${color === '红色' ? '蓝色' : '红色'}行和${shape}列`,
            `${color}行和${shape === '圆形' ? '方形' : '圆形'}列`)];
        }
        return base;
      case 'nested-groups':
        if (q.form === 'total-at-two-levels') return [...base,
          number('inner-unit', '区分箱、袋和球', '已经数出袋数。每一袋里有几个球？', c, '每袋球数')];
        return base;
      case 'sum-and-difference':
        if (q.form === 'given-sum-and-gap') return [...base,
          number('paired-quantity', '去掉多出来的部分', '把甲盒比乙盒多的去掉，两盒一共还剩几个？', a * 2, '两个相等部分的合计')];
        return base;
      default: return base;
    }
  }

  const steps = (question, version) => {
    if (question.measureSteps) return [...question.measureSteps];
    if (question.relationProbe) return [question.relationProbe];
    const base = builders[question.typeId]?.(question, version) ?? [];
    return version >= 3 ? additionalChecks(question, base) : base;
  };
  return Object.freeze({ steps, types: Object.keys(builders) });
});
