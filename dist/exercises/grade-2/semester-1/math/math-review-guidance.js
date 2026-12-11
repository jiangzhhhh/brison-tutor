((root, factory) => {
  const guidance = factory(typeof module === 'object' && module.exports ?
    require('./math-animal-replacement.js') : root.MathAnimalReplacement);
  if (typeof module === 'object' && module.exports) module.exports = guidance;
  else root.MathReviewGuidance = guidance;
})(globalThis, animalReplacement => {
  'use strict';

  const expectedLabel = field => field.optionLabels?.[field.expected] ?? field.expected;

  const byType = {
    carry: '先把个位相加。满十就把一个十放到十位，个位留下还不到十的部分。',
    borrow: '个位不够减时，从十位拿出一个十，换成十个一再减。十位也要少一个十。',
    'same-add-sub': '先用手指指着最左边两个数算，再用刚算出的数和最后一个数算。',
    'mixed-add-sub': '从左往右做。每算一步，先看清它前面是加号还是减号。',
    product: '把算式想成几组一样多的东西。先说有几组、每组几个，再想对应的口诀。',
    'missing-factor': '先试一个数，用乘法算出积，看是否符合原题的等号或大小要求。',
    quotient: '想想哪两个乘数相乘能得到被除数，用这条乘法式检查。',
    order: '圈出乘法或除法，先算这一块。再把得数带回去做加减。',
    parentheses: '先遮住括号外面，只算括号里的两个数。再把括号当成一个数。',
    array: '用手指沿一排数点，再逐排扫过去。留意哪一排多了或少了位置。',
    comparison: '先找两个量里谁更大。把它们排齐，长出来的那一段就是相差的数量。',
    'given-difference': '把题里已经知道的量当作起点，先看要找的量比这个起点多还是少。',
    'equal-total': '先指出有几份，再指出每份几个。只有各份一样多，才按同一个数累加。',
    'equal-share': '把东西一轮一轮分，每个人每轮都拿一样多。先数一个人拿到的数量。',
    'equal-groups': '圈出每份要几个，再从总数里连续圈这样的整份。题目问的是圈出的份数。',
    'two-step': '每发生一次变化，就在当时的数量上加或减。第二步接着用第一次的结果。',
    'buy-together': '先把同一种东西算成一笔钱，再看还要买什么，或从所带的钱里扣什么。',
    enough: '先划掉不能用的座位。把可用座位和需要坐下的人一一对上，恰好坐满也够。',
    'unit-price': '先把两个包装换成同样多的物品来比。可以都换成一个物品的价钱。',
    'length-unit': '想象一把短尺和一根一米长的尺子，再想哪个尺度和题里的物体接近。',
    'length-convert': '先看每个数字后面跟着哪个长度单位。单位不同时，先换成同一种再算。',
    ruler: '先沿两条虚线读出起点和终点。尺上量出来的是两条刻度之间的长度。',
    angle: '想象有个直角贴住一条边，再看另一条边张开得更小、一样大还是更大。',
    segments: '先沿图形的外边走一圈，再数里面单独画出的线。每条数过的线只记一次。',
    intervals: '在纸上画几个点或一条绳。数清题目问的是点、两点之间的空当，还是切开的地方。',
    clock: '先分清长针和短针。长针走过的是分钟，短针要看已经走过哪个整点。',
    elapsed: '先画起点和终点。跨整点时，把到整点之前和之后的时间分开数。',
    'time-convert': '1 小时是 60 分钟。把两边都改用小时或都改用分钟，再计算或比较。',
    arrangement: '先固定第一项，把能跟它配的第二项逐一列完，再换第一项。',
    view: '贴着题目指定的位置想象自己站在那里。面对面看时，左右顺序会调换。',
    'within-twenty': '碰到快到十的数，可以先凑成十。十几减一位数时，也可以把十和几个一分开。',
    'no-carry-borrow': '把个位和个位、十位和十位对齐。先算个位的结果，再算十位。',
    'place-value': '同一个数字放在个位表示几个一，移到十位就表示几个十。',
    'equation-relation': '先分清要求补哪个数，还是比较两边。求出的数可以放回原式验算。',
    'number-pattern': '把相邻的两项排在一起，找每次增加或减少多少，再检查这条规律是不是一直成立。',
    'minimum-needed': '先算能装满多少份。题目要求全部装完时，最后一份即使装不满也要算进去。',
    'maximum-affordable': '只数钱够买或能够装满的整份。手里的余量要先和再来一份的数量比较。',
    'reverse-operation': '从最后的数量往回走。最后加进去的要减掉，最后拿走的要加回来。',
    'calculation-recovery': '分别读清错做的算式和应该做的算式。先从错的结果找回原数，再照原意算。',
    'combined-constraints': '把题里的每一条要求分开检查。只符合其中一条的方案先划掉。',
    'cycle-position': '先找每组怎样重复。把完整重复的组圈起来，组后剩下的部分再从下一组开头数。',
    'state-tracking': '按事情发生的顺序记数量。东西移出的一边减少，移进的一边增加。',
    'select-conditions': '先圈住题目问的对象和条件，再在原文或表格里找同时对得上的数。',
    'nested-groups': '先说清在数哪一层。先数有多少个小组，再看每个小组里有几个。',
    'problem-target': '先说清最后要填的是总数、差还是剩余。只用和这个问题有关的数据。',
    direction: '先把自己放在题目指定的地点，再对照图上的北。返回时，先倒走最后一段。',
    classification: '先找这一问按什么分类。要合并同一类，就顺着同一行或同一列读数。',
    'logic-deduction': '依次检查看到的条件排除了哪些情况。先留下仍然有可能的选项。',
    optimization: '挑两个可能的做法比一比，想想交换顺序或换一个位置会不会更省。',
    'sum-and-difference': '先画两条长短不一的线。对齐它们，找两边相同的部分和多出来的那一段。'
  };

  const byStep = {
    regrouping: '只看两个数的个位。加起来到十就进位，原来的个位不够减就退位。',
    'ones-digit': '只计算个位。如果加出十几个，个位只留下几个一。如果借了十，要把它加到原个位里再减。',
    'first-operation': '用纸遮住后面一段，只保留这一问要先算的那部分。',
    'ruler-start': '沿铅笔左端的虚线往下看，找到虚线正对的数字。',
    'ruler-end': '沿铅笔右端的虚线往下看，找到虚线正对的数字。',
    'read-minute': '用手指从 12 开始顺着长针走。每个大格是 5 分钟，小格再一个一个数。',
    'read-hour': '只看短针。夹在两个数字之间时，读它刚走过的那个数字。',
    'round-up': '题目说要全部装下。看手里有没有余下的东西，再决定还需要几份。',
    'round-down': '对照余下的量和装满一份要用的量。只有够凑满才多算一份。',
    'flag-groups': '先用每组的面数一直圈整组。下一组圈不满时，没圈进去的就是剩下的面数。',
    'full-group-reds': '先忽略没排满的那一组。只用完整组数和每组红旗数。',
    'remaining-reds': '照题目的一组顺序画彩旗，红旗画红点，蓝旗画空圈。只数前面剩下的那几面。',
    'combine-reds': '这一步只合计两部分的红旗。蓝旗和组数都不用加进去。',
    'table-count': '用手指点桌子。桌子打了叉就跳过，只数能用的桌子。',
    expression: '先想能用的桌子有几张，每张有几个座位。相同的座位数要按桌数重复相加。',
    calculation: '把选好的算式读成几组一样多，再用口诀验算一次。',
    comparison: '把每个新来的人和一个空位对起来。一个都没多出来，可以是恰好坐满。',
    free: '从可用座位里先划掉已经有人坐的，没划掉的才是空座。',
    shortage: '先让新来的人占用所有空座。剩下还没坐下的人，就是缺少的座位数。'
  };

  function plan(question, steps, finding, attempts) {
    if (!finding || finding.code === 'original-correct') return null;
    const last = attempts.at(-1);
    const step = steps.find(step => step.id === finding.stepId);
    if (finding.code === 'needs-retest' && last?.stepId === 'retry' && last.correct.every(Boolean)) return null;
    const practice = step ?? question;
    const independent = attempts.find(attempt => attempt.stepId === practice.id);
    const fields = practice.fields.filter((field, index) => !independent || independent.correct[index] === false);
    if (!fields.length) return null;
    const validField = (field, value) => typeof value === 'string' && (field.options ?
      value === '' || field.options.includes(value) : value.length <= 3);
    const mark = (field, value) => field.options ? field.expected === value :
      /^\d+$/u.test(value.normalize('NFKC').trim()) && Number(value.normalize('NFKC').trim()) === field.expected;
    const hint = practice.hint ?? byStep[finding.code] ?? byStep[finding.stepId] ?? byType[question.typeId];
    const prompt = fields.length < practice.fields.length ? `这次只填「${fields.map(field => field.label).join('、')}」。` :
      practice.id === 'retry' ? '按这个方法，再算一次。' : practice.prompt;
    return {
      step: { ...practice, prompt, fields },
      hint, explanation: question.explanation,
      empty: fields.map(() => ''),
      valid: value => Array.isArray(value) && value.length === fields.length && fields.every((field, i) => validField(field, value[i])),
      ready: value => value.every(text => text.trim()),
      correct: value => fields.every((field, i) => mark(field, value[i])),
      expected: fields.map(expectedLabel).join('、')
    };
  }

  function stepWalkthrough(question, steps, finding, attempts) {
    if (!finding) return [];
    const step = steps.find(item => item.id === finding.stepId);
    if (!step || (step.id === 'retry' && attempts.at(-1)?.correct.every(Boolean))) return [];
    const prior = (step.requires ?? []).flatMap(id => {
      const answered = attempts.find(attempt => attempt.stepId === id && attempt.correct.every(Boolean));
      if (!answered) return [];
      const prerequisite = steps.find(item => item.id === id);
      return prerequisite.fields.map((field, index) => `${field.label}：${answered.answers[index]}`);
    });
    const hint = step.hint ?? byStep[finding.code] ?? byStep[step.id] ?? byType[question.typeId];
    const frames = prior.length ? [{ title: '用已经找到的量', equation: prior.join('，'), why: '接着用刚算出的结果。' }] : [];
    frames.push({ title: step.id === 'retry' ? '再看原题' : step.title,
      equation: step.id === 'retry' ? undefined : step.prompt, why: hint, diagram: step.diagram });
    const intermediate = step.id !== 'retry' && step.fields.every(field =>
      !question.fields.some(answer => answer.expected === field.expected));
    if (intermediate) frames.push({ title: '把这一步接回原题',
      ...(step.reconnect ?? { equation: step.fields.map(field => `${field.label}：${expectedLabel(field)}`).join('，'),
        why: '用这个结果，再试着回答原题。' }) });
    return frames;
  }

  function flagRoadExampleSteps() {
    const length = 2;
    const gap = 1;
    const segments = length / gap;
    return [
      { id: 'flag-example-segments', title: '小例子 · 数线段',
        prompt: '看两种颜色的路段。这条小路分成了几段？',
        fields: [{ label: '段数', expected: segments }],
        flagRoadExample: { length, gap, stage: 'segments' },
        hint: '手指从起点出发，每走到下一个点，才数一段。' },
      { id: 'flag-example-flags', title: '小例子 · 数旗位',
        prompt: '起点和终点各插一面旗，两段相接的地方也插一面。一共插几面？',
        fields: [{ label: '旗数', expected: segments + 1 }],
        requires: ['flag-example-segments'],
        flagRoadExample: { length, gap, stage: 'flags' },
        hint: '起点先插一面，再从起点沿着小路走。每走完一段，就在到达的地方插一面。' }
    ];
  }

  const allocationContexts = {
    table: { unit: '张桌', per: '每桌', item: '人', waiting: '没坐下', seats: true },
    boat: { unit: '条船', per: '每船', item: '人', waiting: '没上船', seats: true },
    balls: { unit: '个盒子', per: '每盒', item: '颗球', waiting: '没装进去' },
    books: { unit: '个箱子', per: '每箱', item: '本书', waiting: '没装进去' },
    corn: { unit: '次', per: '每次', item: '个玉米', waiting: '没运完' }
  };

  function allocationFor(question) {
    if (question?.typeId === 'minimum-needed') {
      const [capacity, groups, rest, scenario] = question.parameters;
      const adding = question.form === 'add-capacity';
      return {
        kind: adding ? (scenario ? 'table' : 'books') : ['balls', 'boat', 'corn'][scenario],
        capacity, ready: adding ? groups : 0, unplaced: adding ? rest : capacity * groups + rest
      };
    }
    if (question?.typeId === 'enough' && question.form === 'more-tables') {
      const [ready, capacity] = question.prompt.match(/\d+/g).map(Number);
      return { kind: 'table', capacity, ready, unplaced: question.probe.expected };
    }
  }

  function allocationWalkthrough(question) {
    const { kind, capacity, ready, unplaced } = allocationFor(question);
    const { unit, per, item, waiting, seats = false } = allocationContexts[kind];
    const full = Math.floor(unplaced / capacity);
    const remainder = unplaced % capacity;
    const fullGroups = [
      ...(ready ? [{ label: `已有 ${ready} ${unit}`, count: ready, occupied: capacity, stage: 'existing' }] : []),
      ...(full ? [{ label: kind === 'table' ? `添了 ${full} ${unit}` : `用满 ${full} ${unit}`, count: full, occupied: capacity, stage: 'filled' }] : [])
    ];
    const diagram = groups => ({ kind: 'review-allocation', shape: kind, capacity, per, item, seats, groups });
    const title = kind === 'table' ? '先看谁还没有座位' : '先看还有多少没安排';
    const total = `${full + Number(remainder > 0)} ${unit}`;
    if (!remainder) return [{
      title: seats ? '刚好都有座位' : '刚好全部安排好',
      diagram: diagram(fullGroups),
      equation: `${unplaced} ÷ ${capacity} ＝ ${total}`,
      why: `刚好用满 ${total}，不用再加一份。`
    }];

    const left = `还有 ${remainder} ${item}${waiting}`;
    const extra = kind === 'table' ? '再添 1 张桌' : `再用 1 ${unit}`;
    return [{
      title,
      diagram: diagram([...fullGroups, { label: left, count: 1, occupied: remainder, stage: 'waiting' }]),
      equation: full ? `${unplaced} ＝ ${full * capacity} ＋ ${remainder}（${item}）` : undefined,
      why: `${left}。${seats ? '这些人也要有座位。' : '这些也要全部安排好。'}`,
      nextLabel: kind === 'table' ? '添一张桌' : '再用一份'
    }, {
      title: seats ? '让剩下的人也坐下' : '把剩下的也装进去',
      diagram: diagram([...fullGroups, { label: extra, count: 1, occupied: remainder, stage: 'last' }]),
      equation: full ? `${full} ＋ 1 ＝ ${total}` : total,
      why: seats ? `剩下的 ${remainder} 人坐下了。还空 ${capacity - remainder} 个座位，${kind === 'table' ? '这张桌' : '这条船'}也要算进去。` :
        `剩下的 ${remainder} ${item}也都安排好了。最后一份没用满，也要算进去。`
    }];
  }

  function rectangleWalkthrough(question) {
    const [rows, columns] = question.parameters;
    const frames = [];
    for (let height = 1; height <= rows; height++) {
      for (let width = 1; width <= columns; width++) {
        const across = columns - width + 1;
        const down = rows - height + 1;
        // 固定宽高后，按从左到右、从上到下枚举左上角。
        const positions = Array.from({ length: across * down }, (_, index) =>
          [Math.floor(index / across), index % across]);
        const index = frames.length + 1;
        frames.push({
          title: `宽 ${width} 格 × 高 ${height} 格`,
          diagram: { kind: 'review-rectangle-positions', rows, columns, width, height, positions, index, count: rows * columns },
          equation: `${across} × ${down} ＝ ${positions.length}（个）`,
          why: `每行能摆 ${across} 个位置，左上角能放在 ${down} 行。`,
          nextLabel: index === rows * columns ? '看合计' : '下一类',
          backLabel: '上一类'
        });
      }
    }
    const counts = frames.map(frame => frame.diagram.positions.length);
    const total = counts.reduce((sum, count) => sum + count, 0);
    return [...frames, {
      title: '把各类加起来',
      equation: `${counts.join(' ＋ ')} ＝ ${total}（个）`,
      why: '宽和高都相同才算同一类。每类按顺序数完，再把各类的个数加起来。',
      backLabel: '上一类'
    }];
  }

  function ageFacts(question) {
    const [child, ratio, years] = question.parameters;
    const futureChild = child + years;
    const futureAdult = futureChild * ratio;
    const adult = futureAdult - years;
    return { child, ratio, years, futureChild, futureAdult, adult, gap: adult - child, extraParts: ratio - 1 };
  }

  function agePractice(question) {
    const { child, ratio, years, futureChild, adult, gap, extraParts } = ageFacts(question);
    const segment = kind => ({ size: 1, kind, text: '' });
    const diagram = {
      caption: '到那一年',
      rows: [
        { label: '小雨', value: '1 份', segments: [segment('same')] },
        { label: '姑姑', value: `${ratio} 份`, segments: [segment('same'), ...Array.from({ length: extraParts }, () => segment('difference'))] }
      ],
      scale: ratio,
      bracket: { from: 1, size: extraParts, label: '年龄差' },
      description: `小雨有一份，姑姑有 ${ratio} 份。大括号标出姑姑多出的 ${extraParts} 份。`
    };
    const steps = [
      { id: 'age-bar-gap', title: '先填年龄差', prompt: '大括号括着姑姑多出来的部分。这些份一共是多少岁？两人每年都长 1 岁，年龄差一直一样。',
        unit: '岁', expected: gap, expression: `${adult} − ${child}`, hint: '用姑姑今年的年龄减去小雨今年的年龄。' },
      { id: 'age-bar-unit', title: '再算一份是多少岁', prompt: `大括号里的 ${extraParts} 份一共是 ${gap} 岁。每一份是多少岁？`,
        unit: '岁', expected: futureChild, expression: `${gap} ÷ ${extraParts}`, hint: `把这 ${gap} 岁平均分给大括号里的 ${extraParts} 份。` },
      { id: 'retry', title: '最后算还要几年', prompt: `到那一年，小雨的年龄就是图中的一份，也就是 ${futureChild} 岁。她今年 ${child} 岁，还要过几年？`,
        unit: '年', expected: years, expression: `${futureChild} − ${child}`, hint: '用到那一年的年龄减去今年的年龄。' }
    ].map(({ unit, expected, ...step }) => ({ ...step, fields: [{ label: `答案（${unit}）`, expected }] }));
    return { diagram, gap, steps };
  }

  function ageWalkthrough(question) {
    if (question?.form !== 'age-difference' || !question.parameters) return [];
    const { child, ratio, years, futureChild, futureAdult, adult, gap, extraParts } = ageFacts(question);
    const segment = (size, kind = 'same', text = '') => ({ size, kind, text });
    const row = (label, value, segments) => ({ label, value, segments });
    const nowRows = [
      row('小雨', `${child} 岁`, [segment(child)]),
      row('姑姑', `${adult} 岁`, [segment(child), segment(gap, 'difference')])
    ];
    const laterRows = [
      row('小雨', `${child} ＋ 1 ＝ ${child + 1} 岁`, [segment(1, 'added'), segment(child)]),
      row('姑姑', `${adult} ＋ 1 ＝ ${adult + 1} 岁`, [segment(1, 'added'), segment(child), segment(gap, 'difference')])
    ];
    const partRows = showValue => {
      const label = showValue ? `${futureChild} 岁` : '1 份';
      return [
        row('小雨', '', [segment(1, 'same', label)]),
        row('姑姑', '', [segment(1, 'same', label), ...Array.from({ length: extraParts }, () => segment(1, 'difference', label))])
      ];
    };
    return [
      {
        title: '先看今年差几岁',
        why: '两条线从同一点开始。和小雨一样长的那一段对齐，姑姑剩下的那一段就是年龄差。',
        equation: `${adult} − ${child} ＝ ${gap}（岁）`,
        rows: nowRows, scale: adult + 1, bracket: { from: child, size: gap, label: `差 ${gap} 岁` }
      },
      {
        title: '过一年，年龄差还是这么多',
        why: '两个人各长 1 岁，线段左边各添同样长的一小段。右边多出来的那一段长度不变。再过几年也是这样。',
        equation: `${adult + 1} − ${child + 1} ＝ ${gap}（岁）`,
        rows: laterRows, scale: adult + 1, bracket: { from: child + 1, size: gap, label: `还是差 ${gap} 岁` }
      },
      {
        title: `${ratio} 倍时，姑姑多几份？`,
        why: `小雨是 1 份，姑姑是 ${ratio} 份。去掉一样长的第 1 份，姑姑多出的 ${extraParts} 份就是 ${gap} 岁。`,
        equation: `${ratio} − 1 ＝ ${extraParts}（份）`,
        rows: partRows(false), scale: ratio, bracket: { from: 1, size: extraParts, label: `${extraParts} 份共 ${gap} 岁` }
      },
      {
        title: '算一份是多少岁',
        why: `把多出来的 ${gap} 岁分到 ${extraParts} 个同样长的格子里。一个格子就是小雨到那一年的年龄。`,
        equation: `${gap} ÷ ${extraParts} ＝ ${futureChild}（岁）`,
        rows: partRows(true), scale: ratio, bracket: { from: 1, size: extraParts, label: `合计 ${gap} 岁` }
      },
      {
        title: '从现在到那一年，还要几年？',
        why: `小雨现在 ${child} 岁，到那一年 ${futureChild} 岁。线段上多出来的这一段，就是要等的年数。`,
        equation: `${futureChild} − ${child} ＝ ${years}（年）`,
        check: `再验算一遍。${years} 年后，姑姑 ${adult} ＋ ${years} ＝ ${futureAdult} 岁。\n${futureAdult} ÷ ${futureChild} ＝ ${ratio}，正好是 ${ratio} 倍。`,
        rows: [
          row('今年', `${child} 岁`, [segment(child)]),
          row('到那年', `${futureChild} 岁`, [segment(child), segment(years, 'added', `${years} 年`)])
        ],
        scale: futureChild
      }
    ];
  }

  function animalWalkthrough(question) {
    const [hens, rabbits] = question.parameters;
    const total = hens + rabbits;
    const target = 2 * hens + 4 * rabbits;
    const { base, extra, needed, states } = animalReplacement.build(total, target);
    return [
      { title: '先假设全是鸡', diagram: states[0], equation: `${total} × 2 ＝ ${base}（条腿）`,
        why: `${total} 个位置先各放一只鸡。题里有 ${target} 条腿，还差 ${extra} 条。` },
      ...states.slice(1).map(state => ({
        title: `把第 ${state.replaced} 只鸡换成兔`, diagram: state,
        equation: `${state.legs - 2} ＋ 2 ＝ ${state.legs}（条腿）`,
        why: `换走一只两条腿的鸡，放进一只四条腿的兔。只数还是 ${total} 只。${state.legs < target ?
          `离 ${target} 条腿还差 ${target - state.legs} 条。` : `正好是题目给的 ${target} 条腿。`}`
      })),
      { title: '数一数鸡和兔各有几只', diagram: { ...states.at(-1), highlight: false },
        equation: `${extra} ÷ 2 ＝ ${needed}（只兔），${total} − ${needed} ＝ ${hens}（只鸡）`,
        why: '每次换一只会多两条腿，所以用多出的腿数除以 2 就能一次算出要换几只。',
        check: `${hens} ＋ ${needed} ＝ ${total}（只），${hens} × 2 ＋ ${needed} × 4 ＝ ${target}（条腿）。` }
    ];
  }

  return Object.freeze({ plan, stepWalkthrough, flagRoadExampleSteps, allocationFor, allocationWalkthrough, rectangleWalkthrough, agePractice, ageWalkthrough,
    animalWalkthrough, hints: byType });
});
