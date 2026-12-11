((root, factory) => {
  const tree = factory();
  if (typeof module === 'object' && module.exports) module.exports = tree;
  else root.MathReviewGeometryTree = tree;
})(globalThis, () => {
  'use strict';

  const number = (id, title, prompt, expected, hint, extra) =>
    ({ id, title, prompt, fields: [{ label: '填写数字', expected }], hint, ...extra });
  const choose = (id, title, prompt, expected, options, hint, extra) =>
    ({ id, title, prompt, fields: [{ label: '选择答案', expected, options: [...new Set(options)] }], hint, ...extra });
  const signal = (index, value) => ({ index, value });
  const compare = (left, right) => left < right ? '左边较小' : left === right ? '一样大' : '左边较大';
  const larger = ['增大', '减小', '不变'];
  const leftRight = ['左边', '右边'];
  const hours = value => Math.floor(value / 60);
  const time = (hour, minute) => hour * 60 + minute;
  const yesNo = ['会', '不会'];
  const distanceHint = '先用手指点出两个位置，再用较大的数减较小的数。';
  const fixedGroupHint = '先固定第一项，把能跟它配对的选项写出来。';
  const moveHint = '沿路用手指移动一小段，看你离哪一端更近、离哪一端更远。';
  const minuteHint = '长针从 12 出发，每走一大格是 5 分钟。';
  const hourHint = '顺着短针看，它刚经过的整点就是现在的小时数。';

  function lengthUnit(q) {
    if (q.form === 'body-ruler') {
      const [span, count] = q.parameters;
      return [
        number('repeat-count', '找比量的段数', '小安沿着长边比量了几段？', count, '从题目中圈出「几段」。'),
        choose('repeat-span', '用等长的小段估算', `每段约 ${span} 厘米。要算整条边的长，怎样用每段的长度和段数？`,
          '相乘', ['相乘', '相加', '相减'], '把每段的长度写一次，看看这是几个相同的数相加。',
          { requires: ['repeat-count'], targets: [0], signals: [signal(0, span + count)] })
      ];
    }
    const expected = q.fields[0].expected;
    const belowMetre = expected.endsWith('厘米');
    return [choose('object-scale', '用 1 米估物体的长度', '想象 1 米长的直尺。题里要量的这个尺寸通常比它短，还是比它长？',
      belowMetre ? '比 1 米短' : '比 1 米长', ['比 1 米短', '比 1 米长'],
      '想象把直尺靠在题中的物体旁边，比较题目问的那一边。'),
    choose('unit-scale', '分清米和厘米的大小', '同样写着 3，哪一种表示的长度更长？', '3 米', ['3 米', '3 厘米', '一样长'],
      '展开一米长的尺，再看看一厘米只占尺上的一小格。')];
  }

  function conversion(q, large, small, factor) {
    const rate = number('unit-scale', '找两个单位的进率', `1 ${large}等于多少${small}？`, factor,
      large === '米' ? '用 1 米长的尺，数出一共有多少个 1 厘米。' : '从一个整点数到下一个整点，每大格是 5 分钟，一共 12 大格。');
    const pattern = new RegExp(`(\\d+)\\s*(${small}|${large})`, 'g');
    const amounts = [...q.prompt.matchAll(pattern)].map(([, value, unit]) => ({ value: Number(value), unit }));
    const comparable = q.fields[0].options?.includes('＜');
    const same = amounts.find(amount => amount.unit === large);
    if (!comparable && /□/.test(q.prompt)) {
      const { unit } = amounts[0];
      const shrink = unit === small;
      return [rate, choose('conversion-direction', '判断换单位时用乘还是除',
        `要把题中的${unit}换成${shrink ? large : small}，该把原来的数乘 ${factor} 还是除以 ${factor}？`,
        shrink ? '除法' : '乘法', ['除法', '乘法'], `把 ${factor} 个小单位圈成 1 个大单位，看看要数小单位还是数整组。`,
        { requires: [rate.id], targets: [0], signals: amounts[0].value === q.fields[0].expected ? [] : [signal(0, amounts[0].value)] })];
    }
    const toSmall = same && same.value !== 1 ? number('converted-amount', '先换成小单位',
      `把题中的 ${same.value} ${large}换成${small}，是多少？`, same.value * factor,
      `每 1 ${large}有 ${factor} ${small}，一共有 ${same.value} 个这样的数。`, { requires: [rate.id] }) : null;
    const known = toSmall?.id ?? rate.id;
    if (!comparable) return [rate, ...(toSmall ? [toSmall] : []), choose('remaining-length', '统一单位后再求剩下的量',
      '把原长换好单位后，需要用原长和用去的长度做什么运算？', '原长减用去的长度',
      ['原长减用去的长度', '原长加用去的长度', '用去的长度减原长'],
      '用手指从原长的一端划掉用去的部分，看看要算的还剩哪一段。', { requires: [known] })];
    const normalized = amounts.map(({ value, unit }) => unit === small ? value : value * factor);
    return [rate, ...(toSmall ? [toSmall] : []), choose('compare-matched-units', '比较时保持左右顺序',
      `换成同一单位后，左边是 ${normalized[0]} ${small}，右边是 ${normalized[1]} ${small}。左边比起右边怎样？`,
      compare(...normalized), ['左边较小', '一样大', '左边较大'],
      '读清楚题目哪边在左。从左往右念一遍，再比较两个数。', { requires: [known] })];
  }

  function lengthConvert(q) {
    const [a, b, c, d] = q.parameters ?? [];
    switch (q.form) {
      case 'overlap-joined': {
        const total = a + b;
        const expected = q.fields[0].expected;
        return [
          number('unjoined-total', '先算两段原长合计', '两条彩带还没搭接时，长度相加是多少厘米？', total,
            '只加两条原长，先别算搭接的部分。', { targets: [0], signals: expected !== total ? [signal(0, total)] : [] }),
          choose('overlap-operation', '重叠长度只算一次', d ? '已知原长合计和接好后的长度，要找重叠部分，该怎样算？' :
            '已知原长合计和重叠部分，要找接好后的长度，该怎样算？',
          d ? '原长合计减接好后的长度' : '原长合计减重叠长度',
          d ? ['原长合计减接好后的长度', '两段长度直接相加', '接好后的长度加原长合计'] :
            ['原长合计减重叠长度', '原长合计加重叠长度', '只取最长的一段'],
          '想象重叠处上下叠着两层，把重复算进去的那一层划掉。', { requires: ['unjoined-total'] })
        ];
      }
      case 'overlap-at-many-joins': {
        const total = a * b;
        const overlap = (a - 1) * c;
        return [
          number('overlap-count', '数相邻接头', `把 ${a} 段接成一条，有几处相邻接头？`, a - 1,
            '第一段单独摆，再接一段才多一个接头。'),
          ...(d === 1 ? [number('unjoined-total', '先算纸条原长合计', `每段长 ${b} 厘米。接之前总长是多少厘米？`, total,
            '把每段的长度乘段数，先算原长。'),
          number('removed-overlap', '从原长中找出重叠合计', `原长合计 ${total} 厘米，接完后是 ${total - overlap} 厘米。一共重叠几厘米？`, overlap,
            '比较接之前和接之后，缩短的长度就是所有接头的重叠合计。', { requires: ['unjoined-total'] })] :
            [number('removed-overlap', '先算所有接头重叠的合计', `每处重叠 ${c} 厘米。所有接头一共重叠几厘米？`, overlap,
              '把每个接头重叠的长度数一遍，接头数乘每处的长度。', { requires: ['overlap-count'] })])
        ];
      }
      case 'unequal-overlaps': {
        const left = d;
        const right = q.parameters[4];
        return [number('unjoined-total', '合计三段原长', '还没接起来时，三段彩带一共长多少厘米？', a + b + c,
          '把三段原来各自的长度相加。', { signals: [signal(0, a + b + c)] }),
        number('removed-overlap', '合计两处重复的长度', '两个接头的重叠一共占多少厘米？', left + right,
          '两个接头的重叠长度不同，要把它们各算一次。')];
      }
      case 'sign-between-ends': {
        if (!d) return [choose('endpoint-distances', '路牌把全程分成两段', '怎样用牌上的两个距离算出小路的全长？',
          '把两段相加', ['把两段相加', '用大数减小数', '只看离终点的距离'], '从起点先走到牌，再接着走到终点。')];
        if (d === 3) return [number('sign-movement', '算清走过几个间隔', `相邻的牌相隔 ${a} 米。往前走到第二块牌，一共走了几米？`, a * 2,
          '现在的位置不算一块新到的牌。每到下一块牌，走过一个间隔。', { targets: [0, 1] })];
        return [choose('last-sign-rule', '最后一块牌必须在终点前', '最后一块牌离起点多远，应怎样从每隔几米的记录里找？',
          '取小于全长的最大整倍数', ['取小于全长的最大整倍数', '直接用小路全长', '始终只取第一个间隔'],
          '从起点一格一格向前数，到了终点或超出终点的位置都不能放牌。', { targets: q.fields.map((_, index) => index) })];
      }
      case 'runner-equal-gaps': {
        const gap = d === 1 ? 2 * b : b;
        return [number('known-runner-gap', '用同一端的两个读数求相距', '先只看题中两个已知的已跑或剩余路程。这两个人相距几米？', gap,
          '两个距离都从同一端量，较长的减去较短的。'), choose('same-runner-gap', '理解正中间的距离相等',
          '甲和乙的间距、乙和丙的间距，是什么关系？', '一样长', ['一样长', '前面一段更长', '后面一段更长'],
          '在正中间的位置，把两边分成同样长的两段。', { requires: ['known-runner-gap'] })];
      }
      case 'road-sign': return [
        choose('distance-reference', '看出两个地点在路牌的同一方向', '从路牌看，花园和书店是朝同一个方向走，还是朝相反方向走？',
          '同一个方向', ['同一个方向', '相反方向'], '找路牌指的方向，看两个地点是不是都在箭头那一边。'),
        choose('nearer-destination', '用路牌比较远近', '从有路牌的地方出发，先经过哪个地点？',
          '花园', ['花园', '书店'], '近处对应较小的读数，沿路线先到近处。', { requires: ['distance-reference'] }),
        ...(c ? [number('one-way-distance', '先算只走一个方向的路程', '只从花园走到书店，不算返回。相距多少米？', b,
          distanceHint, { requires: ['nearer-destination'], signals: [signal(0, b)] })] : [])
      ];
      case 'move-to-next-sign': return [
        choose('movement-from-start', '确定离起点的距离怎样变', '沿题里说的方向走后，离起点的距离怎样变？', d ? '增大' : '减小',
          larger, moveHint, { targets: [0], signals: [signal(0, d ? a - c : a + c)] }),
        choose('movement-from-end', '确定离终点的距离怎样变', '沿题里说的方向走后，离终点的距离怎样变？', d ? '减小' : '增大',
          larger, moveHint, { targets: [1], signals: [signal(1, d ? b + c : b - c)] })
      ];
      case 'fold-in-equal-parts': return [
        number('folded-layers', '数出折叠的层数', '题里沿着同样的长度叠成了几层？', a, '先圈出题里的层数。'),
        choose('folded-length-operation', '区分展开总长和一层长度', '这题问的量，可以用哪种运算直接求出来？', c ? '乘法' : '除法',
          ['乘法', '除法', '加法'], '如果知道一层，就累加同样长的各层。如果知道全长，就把全长平均分到各层。',
          { requires: ['folded-layers'] })
      ];
      case 'middle-runner': {
        const length = a + b * 2 + c;
        return [
          number('front-runner-done', '由剩余反推已跑路程', `赛道长 ${length} 米，甲还差 ${c} 米。甲已经跑了几米？`, length - c,
            '从全程里划掉还没跑的部分，读出已跑的那一段。'),
          number('runners-gap', '求前后两人相距的路程', `甲跑了 ${length - c} 米，丙跑了 ${a} 米。他们相距几米？`, b * 2,
            distanceHint, { requires: ['front-runner-done'] }),
          number('half-distance', '正中间把间距平分', '乙在甲和丙正中间。乙比丙多跑几米？', b,
            '把甲和丙之间的那段路平分成两段，只取其中一段。', { requires: ['runners-gap'] })
        ];
      }
      default: return conversion(q, '米', '厘米', 100);
    }
  }

  function ruler(q) {
    const [a, width, offset, sameEnd] = q.parameters ?? [];
    if (q.form === 'rope-path') {
      const { lengths, total, other } = q.reviewFacts;
      const segments = lengths.map((length, index) => number(`rope-part-${index + 1}`, '分别量每一段',
        `从上往下数，第 ${index + 1} 段绳子长几厘米？`, length, '找到这一段的两个端点，用大刻度减小刻度。'));
      if (other !== null) segments.push(number('rope-total', '先算拉直后的全长', '先不用比较，这根绳子拉直后约长多少厘米？', total,
        '沿绳子从头到尾走，把每一小段都加起来。', { requires: segments.map(segment => segment.id) }));
      return segments;
    }
    if (q.form === 'place-endpoint') {
      const fromRight = q.parameters[2];
      return [
        choose('endpoint-direction', '根据已知的一端决定方向', `从已知的${fromRight ? '右' : '左'}端出发，另一端在它哪一边？`,
          fromRight ? '左边' : '右边', leftRight, '用手指按住题里给出的端点，找还没标的另一端。'),
        choose('endpoint-operation', '沿刻度加减长度', '从已知的刻度出发，应该加上线段的长度还是减去线段的长度？',
          fromRight ? '减去' : '加上', ['加上', '减去'], '往右走刻度变大，往左走刻度变小。',
          { requires: ['endpoint-direction'], signals: [signal(0, fromRight ? a + width * 2 : Math.max(0, a - width))] })
      ];
    }
    if (q.form === 'folded-rope-markings') {
      const end = sameEnd ? a : a + offset;
      const middle = a + width;
      const second = middle - end;
      return [
        number('outward-length', '分别量第一段', '只看表里的第一段，这段绳子长几厘米？', width, distanceHint,
          { targets: [0], signals: [signal(0, width)] }),
        number('return-length', '返程的一段也有长度', '只看表里折回去的第二段，这段绳子长几厘米？', second,
          '读出这一段的两个刻度，用大数减小数。往回折的这段也要算长度。',
          { targets: [0], signals: [signal(0, second), signal(0, width - second)] }),
        choose('combine-rope-lengths', '合计折绳每段的长度', '已经分开量了两段。要知道绳子拉直多长，该怎样处理两段长度？',
          '把两段长度相加', ['把两段长度相加', '拿一段长度减另一段', '只用第一段的长度'],
          '沿整条绳子从一头摸到另一头，每段都经过一次。', { requires: ['outward-length', 'return-length'] })
      ];
    }
    const { start, end } = q.diagram;
    const length = end - start;
    const measuresOnly = !q.fields[0].options && q.form !== 'offset-and-compare';
    const skippedStart = measuresOnly && start !== 0 ? [signal(0, end)] : [];
    return [
      number('ruler-start', '读左端刻度', '沿左边的虚线往下看，铅笔的左端对准哪个刻度？', start,
        '先用手指指住笔左端，再沿虚线移到尺上。', { targets: [0], signals: skippedStart }),
      number('ruler-end', '读右端刻度', '沿右边的虚线往下看，笔尖对准哪个刻度？', end,
        '先用手指点住笔尖，再沿虚线对到尺上的读数。', { targets: [0] }),
      choose('ruler-subtraction', '长度是两端刻度之差', '已经读出尺子两端的刻度，怎样求铅笔长度？', '右端刻度减左端刻度',
        ['右端刻度减左端刻度', '只读右端刻度', '把两个刻度相加'], '从两头都读数，只数两个刻度之间的间隔。',
        { requires: ['ruler-start', 'ruler-end'] }),
      ...(!measuresOnly ? [number('measured-length', '先求铅笔长度再和另一件物体比', '还不用比较，只算铅笔长几厘米？',
        length, distanceHint, { requires: ['ruler-subtraction'], targets: [0] })] : [])
    ];
  }

  const angleComparison = ['比直角小', '和直角一样大', '比直角大'];

  function angles(q) {
    switch (q.form) {
      case 'right-corner-combination': return [
        choose('outer-corners', '区分外角和拼缝上的点', '沿拼成的图形外边走。在两块正方形相接的位置，外边会拐弯吗？',
          '不会', yesNo, '把手指放在外框的一条边上。沿外框经过接缝时，看看手指有没有转向。'),
        choose('outline-shape', '认出拼接成的外框形状', '只看最外面的轮廓，拼成了什么图形？',
          '长方形', ['长方形', '三角形', '圆形'], '沿着整个外边走一圈。里面的拼缝先不数。', { requires: ['outer-corners'] })
      ];
      case 'complete-corner': {
        const { degrees, rays, rotation } = q.diagram;
        const target = q.parameters[1];
        const correct = q.fields[0].expected;
        const candidates = rays.flatMap((name, index) => {
          if (name === correct) return [];
          const angle = degrees[index];
          return [choose(`check-ray-${index}`, '单独核对一条候选射线', `只看实线和虚线「${name}」。这两边夹成的角比起直角怎样？`,
            angleComparison[angle < 90 ? 0 : angle === 90 ? 1 : 2], angleComparison,
            '用手指沿两条线比划，把一条边和书角的一边对齐，看看另一边落在哪里。',
            { diagram: { kind: 'angle-rays', degrees: [angle], rays: [name], rotation }, signals: [signal(0, name)] })];
        });
        return [choose('target-angle-size', '先确定要找的角和直角的关系', '题里要画出的角和直角相比是什么关系？',
          angleComparison[target], angleComparison, '先想一想书角的大小，用它来比较题目要求画的角。'), ...candidates];
      }
      case 'count-corners': {
        const targets = ['锐角', '直角', '钝角'];
        return targets.map((target, index) => {
          const acute = index === 0;
          const expected = q.fields[index].expected;
          return choose(`triangle-${['acute', 'right', 'obtuse'][index]}`, `用直角检查${target}`,
            acute ? '只数比直角小的角。一共有几个？' : `只找${target}。图中有这种角吗？`,
            acute ? `${expected} 个` : expected > 0 ? '有' : '没有', acute ? ['1 个', '2 个', '3 个'] : ['有', '没有'],
            '沿三角形的外边走，用书角逐个比三个顶点张开的大小。',
            { targets: [index] });
        });
      }
      default: {
        const { degrees, rotation } = q.diagram;
        return [
          choose('angle-comparison', '用直角比较张开大小', '图里的角比直角小、和直角一样大，还是比直角大？',
            angleComparison[degrees < 90 ? 0 : degrees === 90 ? 1 : 2], angleComparison,
            '把想象中的书角移到顶点，让一条边重合，再比较另一条边的位置。'),
          choose('rotated-angle', '旋转角后大小保持不变', '把上面整个图转了一下。张开的大小变了吗？', '不变', larger,
            '转动的是两条边的位置。比一比两条边之间张开的程度。',
            { diagram: { kind: 'angle', degrees, rotation: (rotation + 90) % 360 } })
        ];
      }
    }
  }

  function segments(q) {
    if (q.form === 'rectangles-on-grid') {
      const [rows, cols] = q.parameters;
      return [
        number('grid-cells', '数最小的长方形', '只数一个小方格大的长方形，有几个？', rows * cols,
          '逐行数，每行的格数相同，可以用乘法。', { signals: [signal(0, rows * cols)] }),
        number('grid-pairs', '同一行能移动的长方形', '只看最上面一行。由相邻两个方格拼成的长方形，有几种位置？',
          cols - 1, '先从最左边取相邻两格，再每次向右移动一格，数一数有几种位置。'),
        choose('square-is-rectangle', '把正方形也数进去', '照题目里的规定，数长方形时，形状是正方形的也算吗？',
          '也算', ['也算', '先去掉正方形'], '读题里括号中的要求。求总数时，要数齐符合要求的每一种大小。')
      ];
    }
    const { sides, diagonals = 0 } = q.diagram;
    const outlineOnly = !diagonals;
    const tally = q.form === 'three-counts';
    const interiorOnly = q.form === 'interior';
    const outside = number('outside-segments', '沿外轮廓数边', '只沿外轮廓走一圈。两次拐弯之间算一条，一共有几条？',
      sides, '选一个顶点作起点。每走过一条直边就数一次，回到起点停止。',
      { targets: tally ? [0, 2] : [0], signals: !outlineOnly && !interiorOnly && !tally ? [signal(0, diagonals)] : [] });
    if (outlineOnly) return [
      choose('identify-outline-edges', '确认从一个顶点到下一顶点算一条边', '沿着外边从一个顶点走到下一个顶点，中间没有拐弯。这一段算几条？',
        '一条', ['一条', '两条', '三条'], '把连续的直线段一次数完，到拐弯处才开始下一条。'),
      { ...outside, requires: ['identify-outline-edges'] }
    ];
    const inside = number('inside-segments', '分开数图形内部的线', '只数连在图形里面的直线，不数外边。有几条？', diagonals,
      '沿图形里面的每条线，从一端摸到另一端。摸过一条再数一次。',
      { targets: tally ? [1, 2] : [0], signals: !interiorOnly && !tally ? [signal(0, sides)] : [] });
    if (interiorOnly) return [
      choose('ignore-outline', '按题意只数里面', '一条线段沿着最外边走。碰到这种线段，要计入原题吗？',
        '不计入', ['计入', '不计入'], '确认题目上说的是只数里面还是内外合计。'),
      { ...inside, requires: ['ignore-outline'] }
    ];
    return [outside, inside,
      choose('combine-segments', '合计里面和外面的线段', '图形里面和外面的线段分别数好后，怎样得到总数？',
        '把两个数相加', ['把两个数相加', '用外边条数减里面条数', '只填条数多的那部分'],
        '检查两部分互不重复，最后把它们的条数合起来。', { requires: [outside.id, inside.id], targets: tally ? [2] : [0] })];
  }

  function intervals(q) {
    const [a, b, c] = q.parameters ?? q.id.match(/\d+/g).map(Number);
    const countGaps = (expected, prompt, extra) => number('interval-count', '分清两个点之间有几个间隔', prompt,
      expected, '把手指落在最前面一点。每走到下一点才记一个间隔。', extra);
    const totalFromGaps = expected => choose('interval-distance', '用每个间隔的长度求总长',
      `这些间隔都一样长。已经数出 ${expected} 个间隔，求总长时怎样用间隔数和每个间隔的长度？`,
      '两个数相乘', ['两个数相乘', '两个数相加', '只用每个间隔的长度'], '把每一段长度数一次，再把这些一样长的段合起来。',
      { requires: ['interval-count'] });
    switch (q.form) {
      case 'distance': case 'distance-from-flags':
        return [countGaps(a - 1, '从第一面旗走到最后一面旗，一共跨过几个间隔？',
          { signals: [signal(0, a * b)] }), totalFromGaps(a - 1)];
      case 'flags': case 'flags-from-distance': case 'one-end': case 'no-ends': case 'position-among-runners':
      case 'lamps-two-sides': case 'lamp-ends': {
        const count = q.form === 'flags' ? a - 1 : a;
        const ends = ['no-ends', 'position-among-runners'].includes(q.form) ? 0 : q.form === 'one-end' ? 1 : 2;
        const lamps = ['lamps-two-sides', 'lamp-ends'].includes(q.form);
        const name = q.form === 'position-among-runners' ? '这两人' : lamps ? '路的起点和终点' : '起点和终点';
        return [
          countGaps(count, `全长 ${count * b} 米，每隔 ${b} 米分一段。先算有几段？`, { signals: [signal(0, count)] }),
          number('count-ends', '按题目要求决定算几个端点', `${name}这两处，一共有几处应算进最后的数量？`,
            ends, '回题目找是否算起点、是否算终点，分别画上勾再数。'),
          ...(lamps ? [number('one-side-lamp-count', '先求一侧的灯数', '先只看路的一侧。一侧放几盏灯？', count + 1,
            '先算中间有几个放灯的位置，再加题里要计入的端点。',
            { requires: ['interval-count', 'count-ends'], signals: [signal(0, count + 1)] })] : [])
        ];
      }
      case 'around-closed-path': {
        const relation = choose('circle-closure', '回起点时沿用同一位置', '沿着圈走完一圈回到起点。起点已经有一盏灯，这时还要把它多算一盏吗？',
          '不多算', ['不多算', '再多算一盏'], '沿圈画一圈。手指回到最早放灯的地方，那盏灯只记一次。');
        return c ? [relation, countGaps(a, '先只算沿整圈一共有几个间隔？')] :
          [relation, countGaps(a, '从任意一盏灯出发，沿圈回到原处。一共跨过几个间隔？'), totalFromGaps(a)];
      }
      case 'cuts-and-time': {
        const name = c === 0 ? '锯木头' : c === 1 ? '剪直绳' : '钟响';
        return [
          countGaps(a - 1, c < 2 ? `只算${name}的次数，需要几次？` : '从第一声到最后一声，中间共有几个间隔？',
            { targets: [0, 1], signals: [signal(0, a), signal(1, a * b)] }),
          choose('multiply-by-duration', '选次数计算总时间', '算总时间时，每次用的时间应该乘哪个数？',
            c < 2 ? '切开的次数' : '两声之间的间隔数', c < 2 ? ['切开的次数', '分好后的段数'] : ['两声之间的间隔数', '共响的声数'],
            '每切一次或跨过一个间隔，才记一次时间。', { targets: [1], requires: ['interval-count'] })
        ];
      }
      case 'length-to-cuts': return [
        countGaps(a, `绳全长 ${a * b} 米，每段 ${b} 米。能分成几段？`, { targets: [0, 1] }),
        choose('first-cut', '区分剪直绳和剪绳圈', '只剪第一下，绳子会直接分开成两段，还是仍然连成一条？',
          c ? '仍然是一条' : '已经是两段', ['仍然是一条', '已经是两段'],
          '想象剪刀只碰到绳子的一处，剪开后低头数有几条独立的绳。', { targets: [1], signals: [signal(1, c ? a - 1 : a)] })
      ];
      case 'recover-original-length': return [countGaps(a + 1, `每次只锯一处，锯了 ${a} 次。一共得到几段？`),
        choose('unite-wood', '把同样长的各段合回去', '知道段数与每段长度，用什么运算能求原来总长度？',
          '段数乘每段长度', ['段数乘每段长度', '段数加每段长度', '每段长度减段数'],
          '把每段长度写一次，再把写出的数都加起来。', { requires: ['interval-count'] })];
      case 'separate-logs': return [
        number('first-log-cuts', '先算第一根木头的次数', `第一根要锯成 ${a} 段。只锯这一根，要锯几次？`,
          a - 1, '木头没锯前就是一段，每锯一次增加一段。', { targets: [0, 1], signals: [signal(0, a + b - 1)] }),
        number('second-log-cuts', '分开算第二根木头的次数', `第二根要锯成 ${b} 段。只锯第二根，要锯几次？`,
          b - 1, '第二根也从原来的完整一段开始单独数。', { targets: [0, 1] }),
        choose('combined-log-time', '先合计次数再算时间', '求锯两根木头的总时间，每次的时间应该乘哪个数？',
          '两根分别锯的次数之和', ['两根分别锯的次数之和', '两根锯完的段数之和', '第一根的次数'],
          '先把两根木头各要锯的次数加起来，再按每次的时间累加。',
          { requires: ['first-log-cuts', 'second-log-cuts'], targets: [1] })
      ];
      default:
        throw new Error(`无法识别的间隔题形 ${q.id}`);
    }
  }

  function clock(q) {
    if (q.form === 'hand-position') {
      const [hour, mark, short] = q.parameters;
      const minutes = mark * 5;
      return [
        choose('clock-hand-role', '分清要画的针', '原题要找的是哪一根针？', short ? '管小时的短针' : '管分钟的长针',
          ['管小时的短针', '管分钟的长针'], '先找到题目里写的是长针还是短针，再想这根针管什么。'),
        short ? choose('hour-near-next', '未到整点的短针还在两数字之间', `${hour} 时已经过了 ${minutes} 分钟。下一整点到了吗？`,
          '还没到', ['还没到', '到了'], '分针还没有走满一圈，短针已经离开原来的小时数字。', { requires: ['clock-hand-role'] }) :
          number('minute-big-marks', '把分钟换算成大格数', `分钟是 ${minutes}。从 12 起，长针走了几大格？`, mark, minuteHint,
            { requires: ['clock-hand-role'] })
      ];
    }
    const { hour, minute } = q.diagram;
    const add = q.parameters?.[2] ?? (q.form === 'clock-plus' ? 15 : 0);
    const readTime = !add;
    const marks = Math.floor(minute / 5);
    const steps = [
      number('read-hour', '看短针已经走过哪个整点', '先只看短针。图里的时刻已经过了几时？', hour, hourHint,
        readTime ? { targets: [0], signals: minute >= 30 ? [signal(0, hour % 12 + 1)] : [] } : { targets: [0, 1] }),
      number('read-minute', '独立读分针刻度', '先只看长针。图中的这一小时已经过了多少分钟？', minute, minuteHint,
        { targets: readTime ? [1] : [0, 1], signals: readTime && marks > 0 ? [signal(1, marks)] : [] })
    ];
    if (readTime) return steps;
    const overflow = minute + add >= 60;
    steps.push(choose('reaches-next-hour', '判断加完分钟是否到下一整点', `从图中的 ${minute} 分再过 ${add} 分钟，会到达或经过下一整点吗？`,
      overflow ? '会' : '不会', yesNo, '先算还要几分钟到 60，再和增加的分钟数比较。',
      { requires: ['read-minute'], targets: [0], signals: overflow ? [signal(0, hour)] : [] }),
    number('carry-clock', '走到 60 后重新数分钟', `从 ${minute} 分再过 ${add} 分钟，钟面最后显示几分？`,
      (minute + add) % 60, '如果分针回到 12，先用掉到整点的分钟，再继续数剩下的。',
      { requires: ['read-minute', 'reaches-next-hour'], targets: [1], signals: overflow ? [signal(1, minute + add)] : [] }));
    return steps;
  }

  function durationSteps(start, end, prerequisites, split) {
    const sameHour = hours(start) === hours(end);
    const startMinute = start % 60;
    const endMinute = end % 60;
    const elapsed = end - start;
    if (sameHour) return [
      choose('duration-versus-time', '区分时刻和经过的时间', '题里要的是某个钟面时刻，还是两时刻之间的时间长短？',
        '时间长短', ['钟面时刻', '时间长短'], '把开始和结束标为两点，所求就是点和点之间经过的时间。'),
      choose('same-hour-subtraction', '同一小时内用分钟数作差', `开始时是 ${startMinute} 分，结束时是 ${endMinute} 分。哪种做法能算出经过多久？`,
        '用结束的分钟数减开始的分钟数', ['用结束的分钟数减开始的分钟数', '用两个分钟数相加', '只填结束的分钟数'],
        '先观察时针是否在同一小时内，再把结束的分钟数和开始的分钟数对齐。',
        { requires: [...prerequisites, 'duration-versus-time'], signals: endMinute !== elapsed ? [signal(0, endMinute)] : [] })
    ];
    if (split) return [
      number('bridge-hour', '算开始时刻到下一整点', `先从开始时的 ${startMinute} 分走到下一个整点。走了几分钟？`,
        60 - startMinute, '分钟走满 60 到下一个整点，用 60 减去刚开始时的分钟数。',
        { requires: prerequisites, signals: endMinute > 0 ? [signal(0, endMinute)] : [] }),
      ...(endMinute > 0 ? [number('minutes-after-hour', '再算整点之后走的部分', '只数下一整点到结束时刻，经过几分钟？',
        endMinute, '过了整点后，分钟从 0 开始重新数。', { requires: prerequisites, signals: [signal(0, 60 - startMinute)] }),
      choose('combine-time-parts', '把整点前后的时间合到一起', '两段都数过了。整段经过的时间怎么求？',
        '把两段时间相加', ['把两段时间相加', '用后半段减前半段', '只数后一段'],
        '沿时间顺序先经过前半段，再经过后半段。', { requires: ['bridge-hour', 'minutes-after-hour'] })] : [])
    ];
    return [];
  }

  function elapsed(q) {
    const data = q.parameters;
    switch (q.form) {
      case 'latest-start': {
        const duration = data ? data[2] : [...q.prompt.matchAll(/(\d+)\s*分钟/g)].reduce((sum, [, value]) => sum + Number(value), 0);
        const [endHour, endMinute] = data ?? [...q.prompt.match(/(\d+)\s*时\s*(\d+)\s*分/)].slice(1).map(Number);
        const nextHour = duration > endMinute;
        const deadline = `${endHour} 时 ${endMinute} 分`;
        return [
          {
            id: 'time-direction', title: '截止时刻向前推',
            prompt: data ? `小雨要在 ${deadline} 到学校。她出发的时间比这个时间更早，还是更晚？` :
              `电影在 ${deadline} 开场。小安开始踢球的时间比开场时间更早，还是更晚？`,
            fields: [{ label: '选择答案', expected: '前面', options: ['前面', '后面'], optionLabels: { 前面: '更早', 后面: '更晚' } }],
            hint: '先在钟面上找到题里给出的时间。要找更早的时刻，就沿分针走动的反方向数。', targets: [0, 1]
          },
          choose('back-across-hour', '判断往前推是否跨回整点', `从 ${endHour} 时 ${endMinute} 分往前推 ${duration} 分钟，会比 ${endHour} 时整还早吗？`,
            nextHour ? '会' : '不会', yesNo, '先数出到本小时整点的分钟，再看还需不需要向前走。',
            { requires: ['time-direction'], targets: [0], signals: nextHour ? [signal(0, endHour)] : [] }),
          number('departure-minute', '推回整点后再数分针', '只填最晚出发时刻的分钟数。', q.fields[1].expected,
            '往回跨整点时，回到上一小时的 60 分，再扣除还要往回走的时间。',
            { requires: ['back-across-hour'], targets: [1], signals: nextHour ? [signal(1, duration - endMinute)] : [] })
        ];
      }
      case 'activity-with-break': {
        const [, , first, pause, second] = data;
        return [
          choose('count-active-time', '只数真正练习的两段时间', '求两次练习一共多久，中间的休息要算进去吗？',
            '不用算', ['要算', '不用算'], '只在有练习的两行画勾，中间空着的休息时间先留开。',
            { signals: [signal(0, first + pause + second)] }),
          number('first-practice-duration', '根据安排表单独算第一次练习', '只看第一次练习，它进行了几分钟？', first,
            '读第一行的开始与结束时刻，跨整点时先走到整点。', { signals: [signal(0, second)] }),
          number('second-practice-duration', '根据安排表单独算第二次练习', '只看第二次练习，它进行了几分钟？', second,
            '读第二行的开始与结束时刻，把这两个时刻之间的时间单独算一遍。', { signals: [signal(0, first)] })
        ];
      }
      case 'compare-calendar': {
        const requestedAfter = data[2];
        const arrival = time(data[0], data[1] * 5);
        const [candidateHour, candidateMinute] = q.fields[0].options[0].match(/\d+/g).map(Number);
        return [
          choose('time-direction', '从题意读出所求事件的先后', '题目问的那件事发生在到校之前还是之后？', requestedAfter ? '到校之后' : '到校之前',
            ['到校之前', '到校之后'], '把到校和题目所问的事用两个点标出来，先读它们的先后。'),
          choose('clock-time-order', '先比较小时再比较分钟', `${candidateHour} 时 ${candidateMinute} 分比到校时间更早还是更晚？`,
            time(candidateHour, candidateMinute) < arrival ? '更早' : '更晚', ['更早', '更晚'],
            '先看两时刻的小时数，相同再从分钟数判断早晚。')
        ];
      }
      case 'two-clock-faces': {
        const { start, end } = q.diagram;
        const from = time(start.hour, start.minute);
        const to = time(end.hour, end.minute);
        return [
          number('start-minute', '独立读开始的分针', '只看左钟面。开始时的分针表示几分？', start.minute, minuteHint),
          number('end-minute', '独立读结束的分针', '只看右钟面。结束时的分针表示几分？', end.minute, minuteHint),
          choose('crossing-hour', '比较两个钟面是否跨整点', '从左边走到右边，短针跨到下一个小时了吗？',
            hours(from) < hours(to) ? '跨到了' : '还在同一小时', ['跨到了', '还在同一小时'], hourHint),
          ...durationSteps(from, to, ['start-minute', 'end-minute', 'crossing-hour'], true)
        ];
      }
      default: {
        const [hour, minute, duration] = data ?? q.id.match(/\d+/g).map(Number);
        const start = time(hour, minute);
        const results = durationSteps(start, start + duration, [], true);
        if (q.form === 'agenda') return [
          choose('read-activity-row', '按题意找到对应活动', '先看安排表。原题问的是哪一行的活动时长？',
            '美术', ['美术', '早读'], '圈出题目给的活动名，再读同一行里的开始和结束时刻。'),
          ...results.map(step => ({ ...step, requires: ['read-activity-row', ...(step.requires ?? [])] }))
        ];
        return results;
      }
    }
  }

  function arrangement(q) {
    const [a, b, c] = q.parameters ?? q.id.match(/\d+/g)?.map(Number) ?? [];
    switch (q.form) {
      case 'one-to-one': {
        const total = a ?? 3;
        const blocked = b ?? 0;
        return [
          number('first-item-choices', '数第一个人的可选种数', '先只考虑第一个人。可以怎么分，有几种选择？',
            total - blocked, '先列出给第一个人预留的选项，再划掉这个人不能选的。'),
          number('second-item-choices', '第二个只能从剩下的选', '第一个人已经拿走一件，只看第二个人，还有几种选择？',
            total - 1, '想象先给一个人分好一件，把那一件取走数剩下的。'),
          choose('unite-permutations', '每个选择都要接着排后面的人', '给第一个人的每种选择，都能接着安排后面的人。各步选择数要怎样合起来？',
            '把各步选择数相乘', ['把各步选择数相乘', '把各步选择数相加', '只用第一步的选择数'],
            '写出第一人的几种情况，每种情况往下再分别数第二人、第三人可怎么选。',
            { requires: ['first-item-choices', 'second-item-choices'] })
        ];
      }
      case 'outfits': case 'clothes': case 'one-pair-excluded': {
        const restricted = q.form === 'one-pair-excluded';
        const forbidden = restricted ? c ?? 1 : 0;
        const full = a * b;
        const almost = { targets: [0], signals: restricted ? [signal(0, full), signal(0, full - a * forbidden)] : [] };
        return [
          number('fixed-top-choices', '固定一件上衣时数裤子', restricted ?
            '只看那一件有搭配限制的上衣。这件上衣能配多少条裤子？' : '任选一件上衣固定下来，它能配多少条裤子？',
            b - forbidden, fixedGroupHint, almost),
          ...(restricted ? [number('unrestricted-top-choices', '区分有限制和没有限制的上衣',
          '换一件没有搭配限制的上衣，它能配多少条裤子？', b,
          '题目只限制了一件上衣，其他上衣的配法要各自计算。')] : []),
          choose('merge-clothing-choices', '把固定上衣后数出的穿法合计', '按上衣分开列，每件上衣的穿法已经数出。最后怎样得到所有穿法？',
            '把各件上衣的穿法合计', ['把各件上衣的穿法合计', '只数一件上衣的穿法', '把上衣件数与裤子条数直接相加'],
            '看每一件上衣对应的一组穿法，最后把各组的数量都计入。',
            { requires: restricted ? ['fixed-top-choices', 'unrestricted-top-choices'] : ['fixed-top-choices'] })
        ];
      }
      default: {
        const digits = [a, b, c];
        const tens = digits.filter(value => value !== 0);
        const even = q.form === 'even-numbers';
        const reuse = q.form === 'reusable-digit';
        const valid = validTens => digits.filter(value => (reuse || value !== validTens) && (!even || value % 2 === 0));
        const selected = tens.find(value => valid(value).length > 0);
        return [
          number('number-of-tens-digits', '十位不能是零', '先放下个位的条件。单看十位，可以放几个不同的数字？', tens.length,
            '把 0 划掉，因为 0 放在最前面就不是两位数了。', { signals: digits.includes(0) ? [signal(0, 3 * (reuse ? 3 : 2))] : [] }),
          ...(even ? [choose('ones-parity', '两位数的奇偶看个位', '要摆一个偶数，哪个数位必须是偶数？',
            '个位', ['个位', '十位'], '想想 24 和 25 十位相同，单看哪个位置就能区分奇偶。',
            { signals: [signal(0, tens.length * 2)] })] : []),
          number('fixed-tens-choices', '固定十位后按条件数个位', `如果十位已经选 ${selected}，个位还有几种符合原题条件的选法？`,
            valid(selected).length, reuse ? '这题允许重复，已经放到十位的那个数字仍能用在个位。' :
              '先去掉已用在十位的数字，再检查剩下的数字是否满足题目对个位的要求。',
            { requires: ['number-of-tens-digits', ...(even ? ['ones-parity'] : [])] })
        ];
      }
    }
  }

  function view(q) {
    switch (q.form) {
      case 'four-faces': {
        const { symbols, players } = q.diagram;
        const symbol = q.prompt.match(/「([★●▲■♥◆])」/)?.[1];
        const position = symbols.indexOf(symbol);
        const directions = ['上边', '右边', '下边', '左边'];
        return [
          choose('face-location', '先在图中找到指定图案的一侧', `只找「${symbol}」。这个图案在图里的盒子哪边？`,
            directions[position], directions, '找盒子里面的图案，先把带指定图案的那条边用手指点一下。'),
          choose('match-viewpoint', '只看图案所在侧的观察者', '找正对那一面的人，应该沿盒子的哪一边找编号？',
            '图案的同一侧', ['图案的同一侧', '隔盒子对着的另一侧', '从编号最小的一侧开始'],
            '从指定的图案往盒子外面走，看看同一条直线上的编号。',
            { requires: ['face-location'], signals: [signal(0, `${players[(position + 2) % 4]} 号`)] })
        ];
      }
      case 'flat-view-of-solid': {
        const [type, side] = q.parameters;
        const faces = ['圆形底面', '圆形底面', '长方形面'];
        return [
          choose('viewpoint', '从题意找观察位置', '题里要求从哪个位置看这个物体？', side ? '正侧面' : '正上方',
            ['正侧面', '正上方'], '圈住题干里「从哪里看」的词，再想自己站在哪里。'),
          ...(!side ? [choose('top-outline-of-solid', '识别从正上方看到的平面轮廓', '从上往下看时，外边的轮廓和物体的哪一部分一样？',
            faces[type], ['圆形底面', '长方形面', '高高的一条侧边'], '像往桌面照灯一样，从上方看物体在桌面上占的形状。',
            { requires: ['viewpoint'] })] : [choose('only-outline', '侧视时只画外边轮廓', '从侧面看形状时，要画哪一部分？',
            '看到的外边轮廓', ['看到的外边轮廓', '把底面和侧面分别画两次', '只画看不到的那一面'],
            '让物体竖着放好，从题目指定的位置看，沿外边描一圈。',
            { requires: ['viewpoint'] })])
        ];
      }
      default: {
        const objects = q.diagram.objects;
        const removed = q.form === 'remove-one' ? q.prompt.match(/(?:拿走|拿掉)[\s「]*([★●▲■♥◆])/)?.[1] : undefined;
        const right = q.form === '右' || /最右边/.test(q.prompt);
        const remaining = objects.filter(object => object !== removed);
        const ownEnd = remaining[right ? remaining.length - 1 : 0];
        const orientation = choose('opposite-view', '判断对面观察时左右怎样变',
          '小雨和小安面对面。从小雨这边看在最左的物体，从小安那边看会在最左还是最右？',
          '最右', ['最右', '最左'], '把自己从小雨的位置换到小安的位置，再伸出自己的左手。', { signals: [signal(0, ownEnd)] });
        if (!removed) return [
          orientation,
          choose('question-side', '确认题目问的是哪一端', '题目要找小安看到的哪一端？', right ? '最右边' : '最左边',
            ['最左边', '最右边'], '在最后一句圈出「最左边」或「最右边」，先说清要找哪头。')
        ];
        return [
          choose('remove-object', '先去掉题目指定的积木', '原题说先拿走哪一块？', removed,
            objects, '先在原图上指出要移走的一块，再想剩下的积木。', { signals: [signal(0, removed)] }),
          orientation,
          number('objects-left', '确认拿走以后的个数', '拿走指定的积木后，还剩几块？', remaining.length,
            '从原图从左到右数，把拿走的那一块跳过去。', { requires: ['remove-object'] })
        ];
      }
    }
  }

  const builders = Object.freeze({
    'length-unit': lengthUnit,
    'length-convert': lengthConvert,
    ruler,
    angle: angles,
    segments,
    intervals,
    clock,
    elapsed,
    'time-convert': q => conversion(q, '小时', '分钟', 60),
    arrangement,
    view
  });
  return Object.freeze({ builders });
});
