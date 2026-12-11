((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathAssessmentExamFormats = factory();
})(globalThis, () => {
  'use strict';

  const viewNames = ['前面', '左面', '右面'];
  const pictureNames = ['A', 'B', 'C'];
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const angleNames = ['锐角', '直角', '钝角'];
  const angleDescriptions = ['比直角小', '和直角一样大', '比直角大'];

  function projections(heights) {
    const front = heights[0].map((_, column) => Math.max(...heights.map(row => row[column])));
    const left = heights.map(row => Math.max(...row));
    return [front, left, [...left].reverse()];
  }

  function register({ register: add, field, item, result, range, bits }) {
    for (const [type, subtract] of [['carry', false], ['borrow', true]]) {
      const operator = subtract ? '－' : '＋';
      const action = subtract ? '退位' : '进位';
      const mark = subtract ? '从十位借几个十' : '向十位进几';
      add(type, 'written-column', [range(12, 89), range(12, 88)], (top, bottom) => {
        const answer = subtract ? top - bottom : top + bottom;
        const rawOnes = subtract ? top % 10 - bottom % 10 : top % 10 + bottom % 10;
        if (answer < 10 || answer > 99 || (subtract ? rawOnes >= 0 : rawOnes < 10)) return;
        return item(`用竖式计算 ${top} ${operator} ${bottom}。先填${mark}，再写得数。`,
          [field('得数', answer), field(mark, 1)],
          subtract
            ? `个位的 ${top % 10} 不够减 ${bottom % 10}，从十位借 1。个位写 ${answer % 10}，十位再减 1，写 ${Math.floor(answer / 10)}。`
            : `个位的 ${top % 10} 加 ${bottom % 10} 满十，在十位上方记 1。个位写 ${answer % 10}，十位合上进来的 1，写 ${Math.floor(answer / 10)}。`,
          { exam: { kind: 'vertical', top, bottom, operator } });
      }, false, `列竖式算${action}${subtract ? '减法' : '加法'}`);
    }

    add('array', 'write-array-expression', [range(2, 6), range(2, 8)], (rows, columns) =>
      item('看图列式。把行数写在前面，每行的点数写在后面。',
        [field('每行的点数', columns), field('行数', rows), field('一共几个点', rows * columns),
          { label: '运算符号', expected: '×', options: ['＋', '－', '×'] }],
        `有 ${rows} 行，每行 ${columns} 个，列式 ${rows} × ${columns} ＝ ${rows * columns}。`,
        { exam: { kind: 'array-expression' }, diagram: { kind: 'array', rows, columns } }),
    false, '看点阵写乘法算式');

    add('view', 'match-perspectives', [range(2, 4), range(1, 3), range(2, 4), range(0, orders.length - 1)], (a, b, c, order) => {
      const heights = [[a, 1, c], [1, b, 1], [1, 1, 1]];
      const profiles = projections(heights);
      const pictureOrder = orders[order];
      const expected = viewNames.map((_, index) => pictureNames[pictureOrder.indexOf(index)]);
      const fields = viewNames.map((label, index) => ({ label: `从${label}看`, expected: expected[index], options: pictureNames }));
      return item('从前面、左面和右面看积木，分别看到哪一幅图？把这三个位置和图配对。', fields,
        viewNames.map((name, index) => `从${name}看，各列从左到右是 ${profiles[index].join('、')} 层，对应图 ${expected[index]}`).join('。') + '。',
        { exam: { kind: 'perspectives' }, diagram: { kind: 'exam-perspectives', heights,
          pictures: pictureOrder.map(index => profiles[index]) } });
    }, false, '把三个观察位置和视图配对');

    add('ruler', 'paper-segment', [range(4, 8), range(1, 3), bits], (base, change, longer) => {
      const length = longer ? base + change : base - change;
      const operator = longer ? '＋' : '－';
      return result(`在纸上画一条比 ${base} 厘米${longer ? '长' : '短'} ${change} 厘米的线段。你要画几厘米？`,
        length, `先算 ${base} ${operator} ${change} ＝ ${length}（厘米）。把一个端点对准尺的 0 刻度，在 ${length} 厘米的刻度点出另一端，再把两点连起来。`,
        '线段长度（厘米）', { exam: { kind: 'paper-segment' }, diagram: { kind: 'review-ruler', known: 0, fromRight: false } });
    }, false, '按给定长度在纸上画线段');

    add('angle', 'paper-angle', [range(0, 2), bits], (kind, position) => {
      const relation = angleDescriptions[kind];
      const name = angleNames[kind];
      const instructions = ['以方格里的点为顶点', '先画一条边', `再添一条边，画一个${relation}的角`];
      return item(`${instructions.join('，')}。你画的是哪种角？`,
        [{ label: '角的种类', expected: name, options: angleNames }],
        `两条边从同一个顶点出发。${name}的张开大小${relation}，可以用三角尺的直角比一比。`,
        { exam: { kind: 'paper-angle', degrees: [45, 90, 135][kind], instructions },
          diagram: { kind: 'paper-angle-grid', vertex: [3 + position, 4], secondSide: [[2, -2], [0, -3], [-2, -2]][kind] } });
    }, false, '以给出的关系在纸上画角');
  }

  function paperAngleFrames(question) {
    const direction = ['斜着向右上方', '竖直向上', '斜着向左上方'][question.parameters[0]];
    return [
      { title: '找顶点', why: '方格里的圆点就是顶点，两条边都从这里出发。' },
      { title: '画第一条边', why: '从这个点向右画一条边。' },
      { title: '添第二条边', why: `从同一个点${direction}画第二条边。`, nextLabel: '试一试' }
    ].map((frame, paperAngleStage) => ({ ...frame, paperAngleStage }));
  }

  const number = (id, title, prompt, expected, targets, hint, requires) =>
    ({ id, title, prompt, fields: [{ label: '填写数字', expected }], targets, hint, requires });
  const choose = (id, title, prompt, expected, options, targets, hint, requires) =>
    ({ id, title, prompt, fields: [{ label: '选择答案', expected, options }], targets, hint, requires });

  function reviewSteps(question, { angleDemonstrated = false } = {}) {
    const { exam, fields, parameters } = question;
    if (exam.kind === 'vertical') {
      const { top, bottom, operator } = exam;
      const subtract = operator === '－';
      const expected = fields[0].expected;
      const action = subtract ? '退位' : '进位';
      return [
        choose('written-regroup', `判断是否${action}`, `只看个位。${top % 10} ${operator} ${bottom % 10}，需要${action}吗？`,
          '需要', ['需要', '不需要'], [0, 1], subtract ? '上面的个位不够减，就从十位借 1。' : '个位满十，就向十位进 1。'),
        number('written-ones', '算出个位', '只填得数的个位数字。', expected % 10, [0],
          subtract ? '用借到的 10 加上原来的个位，再减去下面的个位。' : '个位相加，满十以后只写剩下的个数。', ['written-regroup']),
        number('written-tens', '算出十位', '只填得数的十位数字。', Math.floor(expected / 10), [0],
          subtract ? '十位借出了 1，先少算 1 再减。' : '十位相加时，还要加上从个位进来的 1。', ['written-regroup'])
      ];
    }
    if (exam.kind === 'array-expression') {
      const { rows, columns } = question.diagram;
      return [
        number('expression-count-each', '数一行的点', '最上面一行有几个点？', columns, [0, 2, 3],
          '用手指横着点一遍最上面一行。'),
        number('expression-count-rows', '数有几行', '从上往下数，一共有几行？', rows, [1, 2, 3],
          '沿图的左边往下点，每到一行的第一个点就数一次。'),
        choose('expression-choose-operation', '由等量分组选运算', '每行一样多。想用一个运算符把所有点算出来，该选什么？',
          '乘法', ['加法', '减法', '乘法'], [2, 3], '有几行，就有几个同样的点数相加，可以用乘法。',
          ['expression-count-each', 'expression-count-rows'])
      ];
    }
    if (exam.kind === 'perspectives') {
      const profiles = projections(question.diagram.heights);
      return viewNames.map((name, index) => number(`perspective-first-column-${index}`, `辨认从${name}看到的轮廓`,
        `从${name}看，视图最左一列有几层积木？`, profiles[index][0], [index],
        `想象自己站在积木的${name}，先找你左手边那一列，再找这一列中最高的一叠。`));
    }
    if (exam.kind === 'paper-segment') {
      const [base, change, longer] = parameters;
      const exampleLength = fields[0].expected === 3 ? 2 : 3;
      return [
        choose('paper-segment-operation', '确定线段长度的算式', `要画的线段比 ${base} 厘米${longer ? '长' : '短'} ${change} 厘米，应该用加法还是减法？`,
          longer ? '加法' : '减法', ['加法', '减法'], [0], '看到「长」就加上多出的长度，看到「短」就减去少掉的长度。'),
        number('paper-segment-ruler', '用尺确定另一端的刻度', `先试画一条 ${exampleLength} 厘米长的线段。一端放在 0 刻度上，另一端在哪个刻度？`,
          exampleLength, [0], '从 0 开始，沿尺数相邻整厘米刻度之间的间隔。', ['paper-segment-operation'])
      ];
    }
    const angle = choose('paper-angle-aperture', '用直角判断张开大小', angleDemonstrated ?
      '图中的横边和虚线组成一个直角。刚添上的第二条边，在这个直角的里面、外面，还是和虚线重合？' :
      '检查你要画的角。让一条边和三角尺直角的一条边对齐，另一条边会落在哪里？',
      ['直角里面', '与另一边重合', '直角外面'][parameters[0]], ['直角里面', '与另一边重合', '直角外面'],
      [0], '先让角的顶点重合，再对齐一条边，只看另一条边的位置。');
    if (angleDemonstrated) angle.fields[0].optionLabels = { 与另一边重合: '与虚线重合' };
    return [angle];
  }

  return Object.freeze({ register, reviewSteps, paperAngleFrames });
});
