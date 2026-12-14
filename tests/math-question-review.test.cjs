const test = require('node:test');
const assert = require('node:assert/strict');
const { finishAfterGuidance } = require('./math-guidance-helpers.cjs');
const { retestHistory } = require('./math-sampling-helpers.cjs');
const folder = '../dist/exercises/grade-2/semester-1/math/';
const bank = require(folder + 'math-assessment-bank.js');
const model = require(folder + 'math-assessment-model.js');
const recovery = require(folder + 'math-recovery.js');
const review = require(folder + 'math-question-review.js');
const seat = require(folder + 'math-seat-review.js');
const guidance = require(folder + 'math-review-guidance.js');
const visuals = require(folder + 'math-review-visuals.js');
const coaching = require('../dist/review-coaching.js');

const now = '2026-12-10T00:00:00.000Z';
const options = { random: () => .61, now };
const roundTrip = value => JSON.parse(JSON.stringify(value));
const correct = question => question.fields.map(field => String(field.expected));
const wrong = question => question.fields.map(field => field.options ? field.options.find(option => option !== field.expected) :
  field.expected === 0 ? '1' : '0');
const sample = (type, variant, position = options.random()) => variant.seat ?
  bank.seating.generate(variant.seat, { relation: variant.relation, random: () => position }) :
  bank.variants.generate(type.id, { form: variant.form, random: () => position });

function answer(trial, id, pick, source = 'local', protocol = review) {
  const step = protocol.available(trial).find(candidate => candidate.id === id);
  assert.ok(step, id);
  assert.ok(protocol.select(trial, id, source));
  pick(step).forEach((value, index) => assert.ok(protocol.update(trial, index, value)));
  assert.ok(protocol.complete(trial));
}

test('旧版摆数继续保留已确认的十位规则和同组草稿', () => {
  const trial = review.startForQuestion('arrangement:param-v1:two-digit-numbers:0-4-9', [''], now, 'help');
  trial.version = 15;
  answer(trial, 'digit-card-tens', correct);
  answer(trial, 'digit-card-ones-4', () => ['4']);
  assert.ok(review.select(trial, 'digit-card-ones-4', 'local'));
  assert.ok(review.update(trial, 0, '04'));
  assert.ok(review.validData(roundTrip({ current: trial, history: [] })));
});

test('覆盖所有题型和问法，每道题至少有一条可判分的专项追问', () => {
  assert.deepEqual(new Set(review.registeredTypes), new Set(bank.streamTypes.map(type => type.id)));
  assert.equal(review.registeredTypes.length, bank.streamTypes.length);
  const check = question => {
    const isSeating = Boolean(question.scenario);
    const protocol = isSeating ? seat : review;
    const original = wrong(question);
    const trial = protocol.startForQuestion(question.id, isSeating ? original[0] : original, now);
    const checks = protocol.stepsFor(trial).filter(step => step.id !== 'retry');
    assert.ok(checks.length > 0, question.id);
    assert.equal(new Set(checks.map(step => step.id)).size, checks.length, question.id);
    const byId = new Map(checks.map(step => [step.id, step]));
    const completed = new Set();
    function verifyDependencies(step, active = new Set()) {
      assert.ok(step && !active.has(step.id), `有未知依赖或循环依赖 ${question.id}`);
      if (completed.has(step.id)) return;
      active.add(step.id);
      for (const id of step.requires ?? []) verifyDependencies(byId.get(id), active);
      active.delete(step.id);
      completed.add(step.id);
    }
    for (const step of checks) {
      verifyDependencies(step);
      assert.ok(step.prompt && step.title && step.fields.length, question.id);
      assert.ok((step.targets ?? []).every(index => Number.isInteger(index) && question.fields[index]), question.id);
      assert.ok((step.signals ?? []).every(({ index, value }) => question.fields[index] && ['number', 'string'].includes(typeof value)), question.id);
      for (const field of step.fields) {
        if (field.options) assert.ok(field.options.length >= 2 && field.options.includes(field.expected), question.id);
        else assert.ok(Number.isInteger(field.expected) && field.expected >= 0 && field.expected <= 999, question.id);
      }
    }
  };
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      for (const position of [0, .05, .25, .5, .71, .86, .999]) check(sample(type, variant, position));
    }
    for (const id of type.ids) check(bank.getQuestion(id));
  }
});

test('每种问法及旧题都能生成与题面对应的图示数据', () => {
  const check = question => {
    const diagram = visuals.overview(question);
    assert.ok(diagram?.kind, question.id);
    const checkValues = value => {
      assert.notEqual(value, undefined, question.id);
      if (typeof value === 'number') assert.ok(Number.isFinite(value), question.id);
      if (value && typeof value === 'object') Object.values(value).forEach(checkValues);
    };
    checkValues(diagram);
    if (question.diagram?.kind === 'seating') {
      assert.deepEqual(diagram, { ...question.diagram, reviewSeats: true, occupied: question.scenario?.occupied ?? 0 });
    } else if (question.diagram) assert.equal(diagram, question.diagram, question.id);
  };
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      for (const position of [0, .05, .25, .5, .71, .86, .999]) check(sample(type, variant, position));
    }
    for (const id of type.ids) check(bank.getQuestion(id));
  }
  const ruler = bank.getQuestion('ruler:param-v1:place-endpoint:3-4-1');
  assert.deepEqual(visuals.overview(ruler), { kind: 'review-ruler', known: 7, fromRight: true });
  const ribbon = bank.getQuestion('length-convert:param-v1:overlap-joined:20-22-4-1');
  assert.ok(visuals.overview(ribbon).rows[0].parts.some(part => part.text === '重叠？'));
  for (let size = 2; size <= 7; size++) {
    const question = bank.getQuestion(`angle:param-v1:right-corner-combination:${size}`);
    assert.equal(question.fields[0].expected, '4 个');
    assert.deepEqual(visuals.overview(question), { kind: 'review-grid', rows: 1, columns: size, markRightAngles: true });
  }
});

test('所有题型的图示选项与原判分值一一对应，追问选项调序后图跟着选项走', () => {
  const illustrated = new Set();
  const check = (question, fields, stepId) => {
    for (const field of fields) {
      const pictures = visuals.forOptions(question, stepId, field);
      if (!pictures) continue;
      const key = `${question.typeId}/${stepId ?? question.form}`;
      illustrated.add(key);
      assert.equal(pictures.length, field.options.length, key);
      assert.equal(new Set(pictures.map(picture => JSON.stringify(picture))).size, pictures.length, key);
      assert.ok(pictures[field.options.indexOf(field.expected)], key);
      assert.deepEqual(visuals.forOptions(question, stepId, { ...field, options: [...field.options].reverse() }),
        [...pictures].reverse(), key);
    }
  };
  const checkQuestion = question => {
    check(question, question.fields);
    const protocol = question.scenario ? seat : review;
    const originals = wrong(question);
    const trial = protocol.startForQuestion(question.id, question.scenario ? originals[0] : originals, now);
    for (const step of protocol.stepsFor(trial)) check(question, step.fields, step.id);
  };
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      for (const position of [0, .05, .25, .5, .71, .86, .999]) checkQuestion(sample(type, variant, position));
    }
    for (const id of type.ids) checkQuestion(bank.getQuestion(id));
  }
  for (const key of ['optimization/cut-intersections', 'clock/hand-position', 'view/flat-view-of-solid',
    'angle/complete-corner', 'classification/regroup-rule',
    'direction/reverse-route-order']) assert.ok(illustrated.has(key), key);

  const cake = bank.getQuestion('optimization:param-v1:cake-cuts:4');
  const options = ['和第一刀平行', '沿第一刀重新切', '与第一刀的切线相交'];
  assert.deepEqual(visuals.forOptions(cake, 'cut-intersections', { options }).map(({ index }) => index), [2, 0, 1]);
  const oldCakeOptions = ['和第一刀的切线相交', '和第一刀平行', '沿着第一刀原来的切线切'];
  assert.deepEqual(visuals.forOptions(cake, 'cut-intersections', { options: oldCakeOptions }).map(({ index }) => index), [1, 2, 0]);
  const route = bank.getQuestion('direction:param-v1:route-undo:0-4-2-0');
  const oldRouteOptions = ['随便一段都行', '最后走的那一段', '最先走的那一段'];
  assert.deepEqual(visuals.forOptions(route, 'reverse-route-order', { options: oldRouteOptions }).map(picture => picture.highlight),
    ['both', 'second', 'first']);
});

test('比较关系与种类判断用原文字，候选射线、切法与真实回程路段继续有图', () => {
  const field = options => ({ options });
  const compare = field(['比直角小', '和直角一样大', '比直角大']);
  const angle = bank.getQuestion('angle:right-60');
  for (const step of ['angle-comparison', 'target-angle-size', 'check-ray-0', 'check-ray-1', 'check-ray-2']) {
    assert.equal(visuals.forOptions(angle, step, compare), undefined);
  }
  const weighing = bank.getQuestion('logic-deduction:param-v1:weighing-light-ball:3-1');
  assert.match(weighing.prompt, /左盘较轻/);
  assert.equal(visuals.forOptions(weighing, undefined, weighing.fields[0]), undefined);
  assert.equal(visuals.forOptions(weighing, 'exclude-label', field(['只有一种', '两种都有', '盒子里没有东西'])), undefined);
  const corner = bank.getQuestion('angle:param-v1:complete-corner:3-0-1');
  assert.ok(visuals.forOptions(corner, undefined, corner.fields[0]).every(picture => picture.kind === 'angle-rays' && picture.showLabel));
  const trial = review.startForQuestion(corner.id, ['甲'], now);
  const candidate = review.stepsFor(trial).find(step => step.id === 'check-ray-0');
  assert.deepEqual(candidate.diagram, { kind: 'angle-rays', degrees: [corner.diagram.degrees[0]], rays: ['甲'], rotation: corner.diagram.rotation });
  const route = bank.getQuestion('direction:param-v1:route-undo:0-4-2-0');
  assert.deepEqual(visuals.forOptions(route, 'reverse-route-order', field(['去程第二段', '从哪里开始都行']))
    .map(({ highlight, showLabel }) => [highlight, showLabel]), [['second', true], ['both', true]]);
});

test('排队第一问显示等待人数并能读取各版已保存的选项', () => {
  const id = 'optimization:param-v1:queue-order:4-6-12-1';
  for (const version of [1, 3, 4, 7]) {
    const trial = { ...review.startForQuestion(id, ['1'], now), version };
    const step = review.stepsFor(trial).find(item => item.id === 'short-first');
    const [field] = step.fields;
    assert.match(step.prompt, /第 1 人用机器的这 6 分钟/);
    assert.deepEqual(Object.values(field.optionLabels).sort(), ['0 人', '1 人', '2 人']);
    assert.equal(field.optionLabels[field.expected], '2 人');
    const savedOption = version < 4 ? '第二个做的人' : '第二位';
    assert.equal(field.optionLabels[savedOption], '1 人');
    assert.ok(review.select(trial, 'short-first', 'local'));
    assert.ok(review.update(trial, 0, savedOption));
    assert.ok(review.validData(roundTrip({ current: trial, history: [] })));
  }
});

test('珠子移动图两边的数量随题目方向变化，讲解才显示结果', () => {
  for (const [first, second, amount] of [[15, 21, 11], [33, 31, 12], [15, 11, 11]]) {
    for (const direction of [0, 1]) {
      const question = bank.getQuestion(`state-tracking:param-v1:transfer-containers:${first}-${second}-${amount}-${direction}`);
      const scene = visuals.overview(question);
      assert.deepEqual(scene, { kind: 'review-box-transfer', before: [first, second], from: direction, amount });
      const explained = visuals.overview(question, { showAnswer: true });
      assert.deepEqual(explained.after, direction ? [first + amount, second - amount] : [first - amount, second + amount]);
      assert.deepEqual(explained.after, question.fields.map(field => field.expected));
    }
  }
});

test('数外边和内部线段的新追问按顺序，旧版保留原先的选问结果', () => {
  const id = 'segments:param-v1:all-segments:8-1-5';
  const trial = review.startForQuestion(id, ['8'], now);
  assert.equal(review.select(trial, 'inside-segments', 'local'), false);
  answer(trial, 'outside-segments', correct);
  assert.deepEqual(review.available(trial).map(step => step.id), ['inside-segments']);
  assert.ok(review.validData(roundTrip({ current: trial, history: [] })));
  const old = { current: { ...review.startForQuestion(id, ['8'], now), version: 7 }, history: [] };
  assert.ok(review.select(old.current, 'inside-segments', 'local'));
  assert.ok(review.update(old.current, 0, '4'));
  assert.ok(review.validData(roundTrip(old)));
});

test('灯笼的三种问法都从小例子推进到原题，旧追问可以继续', () => {
  const cases = [
    ['middle-position:3-2-5-1', ['绿', '红'], 1, 1, '绿'],
    ['last-position:0-3-4-1', ['红', '黄', '蓝'], 0, 3, '蓝'],
    ['repeated-colors:2-4-8-3', ['蓝', '蓝', '红', '黄'], 3, 3, '红']
  ];
  for (const [form, colors, remainder, position, finalColor] of cases) {
    const id = `cycle-position:param-v1:${form}`;
    const question = bank.getQuestion(id);
    const trial = review.startForQuestion(id, [''], now, 'help');
    const steps = [
      ['lantern-next-color', colors[0]], ['period-length', colors.length],
      ['cycle-remainder', remainder], ['position-boundary', position], ['retry', finalColor]
    ];
    for (const [stepId, expected] of steps) {
      assert.deepEqual(review.available(trial).map(step => step.id), [stepId], id);
      answer(trial, stepId, () => [String(expected)]);
      assert.deepEqual(trial.attempts.at(-1).correct, [true]);
      assert.ok(review.validData(roundTrip({ current: trial, history: [] })), id);
    }
    const explained = visuals.overview(question, { stepId: 'cycle-remainder', showAnswer: true });
    const [, width, groups] = question.parameters;
    assert.deepEqual(explained.rows, [...Array.from({ length: groups }, () => colors),
      ...(remainder ? [colors.slice(0, remainder)] : [])]);
    assert.equal(explained.rows.flat().length, width * groups + remainder);

    const old = { ...review.startForQuestion(id, [''], now, 'help'), version: 7 };
    assert.equal(review.stepsFor(old).some(step => step.id === 'lantern-next-color'), false);
    answer(old, 'period-length', () => [String(colors.length)]);
    assert.ok(review.select(old, 'cycle-remainder', 'local'));
    assert.ok(review.validData(roundTrip({ current: old, history: [] })), id);
  }
});

test('两步分类沿用原题的四种积木数量和指定颜色', () => {
  for (const [a, b, c, d] of [[1, 1, 1, 1], [5, 3, 7, 7], [8, 1, 7, 2], [8, 8, 8, 8]]) {
    for (const red of [0, 1]) {
      const question = bank.getQuestion(`classification:param-v1:classify-by-two-steps:${a}-${b}-${c}-${d}-${red}`);
      const { kind, target, counts } = question.diagram;
      assert.equal(kind, 'block-classification');
      assert.deepEqual(counts, { red: { triangle: a, circle: b }, blue: { triangle: c, circle: d } });
      assert.equal(target, red ? 'red' : 'blue');
      const { triangle, circle } = counts[target];
      assert.deepEqual(question.fields.map(field => field.expected), [triangle, circle, triangle + circle]);
    }
  }
});

test('双周期图示从第 1 人起发旗，提示中的重合位置与原题答案一致', () => {
  for (let red = 2; red <= 5; red++) {
    for (let blue = 2; blue <= 5; blue++) {
      if (red === blue) continue;
      for (let total = 15; total <= 36; total++) {
        const question = bank.getQuestion(`cycle-position:param-v1:meet-two-periods:${red}-${blue}-${total}`);
        if (!question) continue;
        const sample = visuals.overview(question);
        const full = visuals.overview(question, { showAnswer: true });
        assert.equal(sample.kind, 'review-period-flags');
        assert.equal(sample.positions.length, total);
        assert.deepEqual(sample.positions.filter(position => position.red).map(position => position.number), [1, red + 1]);
        assert.deepEqual(sample.positions.filter(position => position.blue).map(position => position.number), [1, blue + 1]);
        const both = full.positions.filter(position => position.red && position.blue);
        assert.equal(both[1].number, question.fields[0].expected);
        assert.equal(both.length, question.fields[1].expected);
        assert.equal(full.positions.at(-1).number, total);
      }
    }
  }
});

test('最少份数追问把全部对象画成整份和余下两部分', () => {
  for (let capacity = 2; capacity <= 8; capacity++) {
    for (let full = 2; full <= 8; full++) {
      for (let remainder = 0; remainder < capacity; remainder++) {
        const form = remainder ? 'all-with-extra' : 'all-exact';
        for (const scene of [0, 1, 2]) {
          const question = bank.getQuestion(`minimum-needed:param-v1:${form}:${capacity}-${full}-${remainder}-${scene}`);
          const { sets } = visuals.overview(question);
          assert.equal(sets.reduce((total, group) => total + group.count * group.each, 0), capacity * full + remainder);
          assert.equal(sets.reduce((count, group) => count + group.count, 0), question.fields[0].expected);
          assert.deepEqual(sets.map(({ tone, count, each }) => [tone, count, each]),
            remainder ? [['complete', full, capacity], ['remainder-dots', 1, remainder]] : [['complete', full, capacity]]);
        }
      }
    }
  }
});

test('已有容器的提示图完整画出原有份数、待装整份和剩余对象', () => {
  for (const [shortage, full, left] of [[1, 0, 1], [8, 2, 0], [9, 2, 1]]) {
    for (const context of [0, 1]) {
      const question = bank.getQuestion(`minimum-needed:param-v1:add-capacity:4-4-${shortage}-${context}`);
      const { sets } = visuals.overview(question);
      assert.equal(sets.reduce((total, { count, each }) => total + count * each, 0), 16 + shortage);
      assert.deepEqual(sets.map(({ tone, count, each }) => [tone, count, each]),
        [['complete', 4, 4], ['complete', full, 4], ...(left ? [['remainder-dots', 1, left]] : [])]);
      assert.equal(sets.slice(1).reduce((total, set) => total + set.count, 0), question.fields[0].expected);
    }
  }
});

test('先扣费和固定人数平均分在各自步骤使用同一种整份与尾点', () => {
  const fee = bank.getQuestion('maximum-affordable:param-v1:pay-fee-first:4-2-1-6');
  const shares = bank.getQuestion('equal-share:param-v1:share-with-left:5-2-3');
  const cards = bank.getQuestion('problem-target:param-v1:leftover-only:4-2-1');
  assert.deepEqual(visuals.overview(fee, { stepId: 'fixed-cost' }).cells, ['带 15 元', '门票 6 元', '小火车每次 4 元']);
  assert.equal(visuals.overview(shares).sets[1].each, 0);
  const portions = diagram => diagram.sets.map(({ tone, count, each }) => [tone, count, each]);
  const expected = [['complete', 2, 4], ['remainder-dots', 1, 1]];
  assert.deepEqual(portions(visuals.overview(fee)), expected);
  assert.deepEqual(portions(visuals.overview(cards)), expected);
  assert.deepEqual(portions(visuals.overview(shares, { showAnswer: true })), [['complete', 5, 2], ['remainder-dots', 1, 3]]);
});

test('分类依据变式只改变题目所问的特征，周期旗列只标出余量前缀', () => {
  for (const [rule, feature] of ['color', 'shape', 'size'].entries()) {
    const question = bank.getQuestion(`classification:param-v1:choose-rule:${rule}-3-5`);
    const { sets } = visuals.overview(question);
    assert.deepEqual(sets.map(set => set.count), [3, 5]);
    assert.deepEqual(['color', 'shape', 'size'].filter(key => sets[0][key] !== sets[1][key]), [feature]);
  }
  for (const reverse of [0, 1]) {
    const question = bank.getQuestion(`cycle-position:param-v1:count-through-position:4-3-${reverse}`);
    const trial = review.startForQuestion(question.id, ['0'], now);
    const pending = review.stepsFor(trial).find(step => step.id === 'remaining-reds');
    const whole = visuals.overview(question);
    assert.deepEqual(whole.colors, reverse ? ['blue', 'blue', 'red', 'red'] : ['red', 'red', 'blue', 'blue']);
    assert.deepEqual(pending.diagram, { ...whole, counted: 3 });
    assert.equal(whole.colors.slice(0, 3).filter(color => color === 'red').length, pending.fields[0].expected);
  }
});

test('取石子提示按本题上限分整组，组外数量等于首次应取的颗数', () => {
  for (const limit of [2, 3, 4]) {
    for (const count of [2, 3, 4, 5]) {
      for (let remainder = 1; remainder <= limit; remainder++) {
        const question = bank.getQuestion(`optimization:param-v1:take-stones:${limit}-${count}-${remainder}`);
        const total = count * (limit + 1) + remainder;
        const before = visuals.overview(question);
        assert.equal(before.sets.length, 1);
        assert.equal(before.sets[0].each, total);
        const { sets } = visuals.overview(question, { showAnswer: true });
        assert.deepEqual(sets.map(({ count, each, tone }) => [count, each, tone]),
          [[count, limit + 1, 'complete'], [1, remainder, 'remainder']]);
        assert.equal(sets[1].each, question.fields[0].expected);
        assert.equal(sets.reduce((sum, set) => sum + set.count * set.each, 0), total);
      }
    }
  }
});

test('排队线段复用同一时间刻度，列全六种排法并只把前面的人计入等待', () => {
  const question = bank.getQuestion('optimization:param-v1:queue-order:1-5-10-2');
  const diagram = visuals.overview(question, { showAnswer: true });
  assert.equal(diagram.duration, 16);
  assert.equal(diagram.orders.length, 6);
  assert.equal(new Set(diagram.orders.map(({ order }) => order.map(({ duration }) => duration).join(','))).size, 6);
  assert.deepEqual(diagram.orders[0].order.map(({ duration }) => duration), [10, 1, 5]);
  assert.deepEqual(diagram.orders[0].waits, [0, 10, 11]);
  assert.equal(diagram.orders[0].total, 21);
  const best = diagram.orders[diagram.comparison];
  assert.deepEqual(best.order.map(({ duration }) => duration), [1, 5, 10]);
  assert.deepEqual(best.waits, [0, 1, 6]);
  assert.equal(best.total, question.fields[0].expected);
  for (const order of diagram.orders) {
    for (const [index, wait] of order.waits.entries()) {
      assert.equal(wait, order.order.slice(0, index).reduce((sum, item) => sum + item.duration, 0));
    }
  }
  const sorted = visuals.overview(bank.getQuestion('optimization:param-v1:queue-order:1-5-10-0'), { showAnswer: true });
  assert.notEqual(sorted.comparison, 0);
});

test('错标签的两条分支覆盖两种物品，确认每种分配都与三个错标签冲突', () => {
  for (const fruit of [0, 1]) for (const rotation of [0, 1, 2]) {
    const question = bank.getQuestion(`logic-deduction:param-v1:incorrect-labels:${rotation}-${fruit}`);
    const original = visuals.overview(question);
    assert.equal(original.kind, 'review-label-boxes');
    assert.equal(original.branches, undefined);
    const pending = visuals.overview(question, { showBranches: true });
    assert.deepEqual(pending.branches, original.things.map(picked => ({ picked })));
    const explained = visuals.overview(question, { showAnswer: true });
    const { sourceBox, labels, branches } = explained;
    assert.equal(question.fields[0].expected, `${sourceBox + 1} 号盒`);
    assert.equal(branches.length, 2);
    for (const branch of branches) {
      assert.equal(branch.contents[sourceBox], branch.picked);
      assert.deepEqual(new Set(branch.contents), new Set(labels));
      assert.ok(branch.contents.every((contents, index) => contents !== labels[index]));
    }
  }
});

test('到整点的时长在钟面上分段标记，提示后提交才揭示待求段', () => {
  const question = bank.getQuestion('elapsed:param-v1:cross-hour:8-11-49');
  const clock = { kind: 'review-elapsed-clock', hour: 8, minute: 11 };
  assert.deepEqual(visuals.overview(question), { ...clock, remaining: null });
  assert.deepEqual(visuals.overview(question, { showAnswer: true }), { ...clock, remaining: 49 });
});

test('经过时间的时间轴依时间比例标整点', () => {
  const timeline = (form, parameters) => visuals.overview(bank.getQuestion(`elapsed:param-v1:${form}:${parameters}`));
  assert.deepEqual(timeline('cross-hour', '8-55-20').points, [
    { label: '开始', value: '8:55', position: 0 },
    { label: '整点', value: '9:00', position: 0.25 },
    { label: '结束', value: '9:15', position: 1 }
  ]);
  assert.deepEqual(timeline('same-hour', '8-11-14').points.map(point => point.value), ['8:11', '8:25']);
});

test('倒推出发时刻先画已知钟面，解析跨整点时才分成两段', () => {
  const sample = bank.getQuestion('elapsed:param-v1:latest-start:11-38-48');
  assert.deepEqual(visuals.overview(sample), { kind: 'review-departure-clock', hour: 11, minute: 38,
    arrivalLabel: '到达', departureLabel: '出发', durationLabel: '步行 48 分钟' });
  for (const [id, expectedParts] of [
    [sample.id, [[698, 660], [660, 650]]],
    ['elapsed:param-v1:latest-start:9-25-15', [[565, 550]]],
    ['elapsed:param-v1:latest-start:9-20-20', [[560, 540]]],
    ['elapsed:param-v1:latest-start:8-0-12', [[480, 468]]],
    ['elapsed:transfer-latest-start-8-5', [[485, 480], [480, 455]]]
  ]) {
    const question = bank.getQuestion(id);
    const diagram = visuals.overview(question, { showAnswer: true });
    assert.deepEqual(diagram.parts, expectedParts, id);
    assert.equal(diagram.parts.at(-1)[1], question.fields[0].expected * 60 + question.fields[1].expected, id);
  }
});

test('方格数长方形按宽高分类，逐个枚举每类的全部位置', () => {
  for (const rows of [1, 2, 3]) for (const columns of [2, 3, 4]) {
    const id = `segments:param-v1:rectangles-on-grid:${rows}-${columns}`;
    const question = bank.getQuestion(id);
    const trial = review.startForQuestion(id, wrong(question), now);
    const records = { current: trial, history: [] };
    const first = review.available(trial)[0];
    answer(trial, first.id, wrong);
    const counts = [];
    const found = new Set();
    for (let size = 0; size < rows * columns; size++) {
      const frame = review.walkthroughFrame(trial);
      const { width, height, positions } = frame.diagram;
      assert.equal(frame.diagram.kind, 'review-rectangle-positions');
      assert.equal(width, size % columns + 1);
      assert.equal(height, Math.floor(size / columns) + 1);
      assert.equal(positions.length, (columns - width + 1) * (rows - height + 1));
      assert.deepEqual(positions[0], [0, 0]);
      assert.deepEqual(positions.at(-1), [rows - height, columns - width]);
      for (const [row, column] of positions) {
        assert.ok(row >= 0 && column >= 0 && row + height <= rows && column + width <= columns);
        const key = [row, column, row + height, column + width].join(':');
        assert.ok(!found.has(key), `重复的长方形 ${key}`);
        found.add(key);
      }
      counts.push(positions.length);
      assert.ok(review.moveWalkthrough(trial, 1));
      const resumed = roundTrip(records);
      assert.ok(review.validData(resumed));
      assert.deepEqual(review.walkthroughFrame(resumed.current), review.walkthroughFrame(trial));
    }
    const total = question.fields[0].expected;
    assert.equal(found.size, total);
    assert.equal(review.walkthroughFrame(trial).equation, `${counts.join(' ＋ ')} ＝ ${total}（个）`);
    if (rows === 2 && columns === 3) assert.deepEqual(counts, [6, 4, 2, 3, 2, 1]);
    assert.ok(finishAfterGuidance(review, records, now));
    assert.ok(review.validData(roundTrip(records)));
  }
});

test('旧版方格题复盘仍能按已经保存的讲解步骤恢复', () => {
  const id = 'segments:param-v1:rectangles-on-grid:2-3';
  const trial = { ...review.startForQuestion(id, ['6'], now), version: 7 };
  const records = { current: trial, history: [] };
  answer(trial, 'grid-cells', wrong);
  assert.equal(review.walkthroughFrame(trial).title, '数最小的长方形');
  assert.ok(review.moveWalkthrough(trial, 1));
  assert.equal(review.walkthroughFrame(trial).title, '把这一步接回原题');
  assert.ok(review.validData(roundTrip(records)));
  assert.ok(finishAfterGuidance(review, records, now));
  assert.ok(review.validData(roundTrip(records)));
});

test('鸡兔同笼逐只替换，直接求助、错因与旧版续答分别可恢复', () => {
  const id = 'sum-and-difference:param-v1:two-and-four-legs:6-4';
  const check = (trial, index, rabbits, legs) => {
    const frame = review.walkthroughFrame(trial);
    assert.equal(frame.index, index);
    assert.equal(frame.diagram.replaced, rabbits);
    assert.equal(frame.diagram.total, 10);
    assert.equal(frame.diagram.legs, legs);
  };
  const records = review.empty();
  const help = records.current = review.startForQuestion(id, ['', ''], now, 'help');
  check(help, 0, 0, 20);
  assert.equal(help.attempts.length, 0);
  for (let replaced = 1; replaced <= 4; replaced++) {
    assert.ok(review.moveWalkthrough(help, 1));
    check(help, replaced, replaced, 20 + 2 * replaced);
  }
  assert.ok(review.moveWalkthrough(help, 1));
  check(help, 5, 4, 28);
  assert.match(review.walkthroughFrame(help).equation, /8 ÷ 2 ＝ 4/);
  const resumed = roundTrip(records);
  assert.ok(review.validData(resumed));
  assert.ok(review.moveWalkthrough(resumed.current, -1));
  check(resumed.current, 4, 4, 28);
  while (review.moveWalkthrough(resumed.current, 1)) {}
  assert.ok(review.finish(resumed, now));
  assert.ok(review.validData(resumed));

  const wrongTrial = review.startForQuestion(id, ['5', '5'], now);
  answer(wrongTrial, 'legs-if-all-hens', correct);
  answer(wrongTrial, 'excess-per-rabbit', correct);
  answer(wrongTrial, 'actual-extra-legs', correct);
  answer(wrongTrial, 'rabbit-replacements', () => ['8']);
  assert.equal(review.evaluate(wrongTrial).code, 'rabbit-replacements');
  check(wrongTrial, 0, 0, 20);
  const old = { ...review.startForQuestion(id, ['5', '5'], now), version: 4 };
  answer(old, 'legs-if-all-hens', () => ['28']);
  assert.equal(review.walkthroughFrame(old), null);
  assert.ok(review.validData({ current: old, history: [] }));
});

test('所有题型的错答进入追问，完成后归因随原答传给下一次选题', () => {
  for (const type of bank.streamTypes) {
    const question = sample(type, bank.formsFor(type.id)[0]);
    const state = model.emptyState();
    const round = state.draft = model.startStream(null, [], options);
    round.questionIds = [question.id];
    round.answers[question.id] = wrong(question);
    assert.ok(model.confirmAdaptive(round), type.id);
    const records = model.pendingReview(round);
    assert.ok(records, type.id);
    assert.equal(records.current.questionId, question.id);
    assert.equal(model.refillAdaptive(round, [], options), false);
    assert.equal(model.confirmAdaptive(round), false);
    assert.ok(model.validData(roundTrip(state)), type.id);
    if (question.scenario) continue;
    const trial = records.current;
    const firstStep = review.available(trial)[0];
    answer(trial, firstStep.id, wrong);
    while (!review.evaluate(trial)) answer(trial, review.available(trial)[0].id, correct);
    assert.ok(finishAfterGuidance(review, records, now));
    const stored = roundTrip(state);
    assert.ok(model.validData(stored), type.id);
    const request = model.adaptiveRequest(stored.draft, [], options);
    assert.equal(request.answers[0].status, 'wrong');
    assert.equal(request.answers[0].review.code, firstStep.wrongFinding ?? firstStep.id);
    assert.equal(request.answers[0].review.status, 'observed');
    assert.deepEqual(records.history[0].original, wrong(question));
    assert.equal(model.practiceContext(stored).total.wrong, 1);
    assert.ok(model.applyAdaptivePlan(stored.draft, request, undefined));
  }
});

test('已知差四种问法按错答选第一问，保留旧追问草稿', () => {
  const ids = ['known-reference', 'known-compared', 'compare-and-sum', 'reverse-and-sum'];
  for (const form of ids) {
    for (const more of [0, 1]) {
      const id = `given-difference:param-v1:${form}:24-6-${more}`;
      const question = bank.getQuestion(id);
      const opposite = String(48 - question.fields[0].expected);
      const original = question.fields.length === 2 ? [opposite, '0'] : [opposite];
      const trial = review.startForQuestion(id, original, now);
      assert.equal(trial.version, 6);
      assert.equal(review.available(trial)[0].id, 'compare-target-direction');
      assert.equal(review.available(trial)[0].fields[0].expected, Number(opposite) > 24 ? '少' : '多');
      const misread = review.startForQuestion(id, ['24', ...original.slice(1)], now);
      assert.equal(review.available(misread)[0].id, 'difference-known');
      const numberError = review.startForQuestion(id, ['0', ...original.slice(1)], now);
      assert.equal(review.available(numberError)[0].id, 'difference-operation');
      if (question.fields.length === 2) {
        const sum = review.startForQuestion(id, [String(question.fields[0].expected), '40'], now);
        assert.equal(review.available(sum)[0].id, 'compare-sum-operation');
        answer(sum, 'compare-sum-operation', correct);
        assert.equal(review.available(sum)[0].fields.length, 1);
      }
      trial.version = 4;
      assert.ok(review.select(trial, 'compare-target-direction', 'local'));
      assert.ok(review.update(trial, 0, '大'));
      assert.ok(review.validData(roundTrip({ current: trial, history: [] })));
    }
  }
});

test('综合练习的已知差问法从定向追问到图解和提示后重答，再换数字复测', () => {
  const form = 'reverse-and-sum';
  const state = model.emptyState();
  state.history = retestHistory(now, 'given-difference');
  const round = state.draft = model.startStream(null, [], options);
  const id = `given-difference:param-v1:${form}:24-6-1`;
  round.questionIds = [id];
  round.answers[id] = ['30', '54'];
  assert.ok(model.confirmAdaptive(round));
  const records = model.pendingReview(round);
  const trial = records.current;
  answer(trial, 'compare-target-direction', () => ['多']);
  assert.equal(review.evaluate(trial), null);
  assert.ok(model.validData(roundTrip(state)));
  answer(trial, 'difference-known', () => ['二班']);
  assert.equal(review.evaluate(trial).code, 'compare-target-direction');
  assert.equal(review.walkthroughFrame(trial).title, '对齐两班人数');
  assert.ok(review.moveWalkthrough(trial, 1));
  assert.equal(review.walkthroughFrame(trial).equation, '24 － 6 ＝ □（人）');
  assert.ok(model.validData(roundTrip(state)));
  while (review.moveWalkthrough(trial, 1)) {}
  assert.equal(review.finish(records, now), false);
  const plan = review.coachingFor(trial);
  trial.coaching = coaching.start(plan);
  assert.ok(coaching.update(trial.coaching, plan, ['18', '42']));
  assert.ok(coaching.submit(trial.coaching, plan));
  assert.ok(coaching.proceed(trial.coaching));
  assert.ok(review.finish(records, now));
  assert.deepEqual(round.answers[id], ['30', '54']);
  assert.ok(model.previousPractice(state).retest);
  assert.ok(model.scheduleReviewRetest(state, records.history[0], options));
  const next = bank.getQuestion(round.questionIds[round.current]);
  assert.equal(next.form, form);
  assert.equal(next.parameters[2], 1);
  assert.notDeepEqual(next.parameters.slice(0, 2), [24, 6]);
  assert.notEqual(next.fields[0].expected, 18);
  assert.notEqual(next.fields[1].expected, 42);
  round.answers[next.id] = correct(next);
  assert.ok(model.confirmAdaptive(round));
  assert.equal(model.grade(next, round.answers[next.id]), 'correct');
  assert.equal(model.previousPractice(state).retest, false);
  assert.ok(model.validData(roundTrip(state)));
});

test('综合练习的所有问法都可以追问、提示后重答并换题复测', () => {
  let checked = 0;
  const semanticContent = question => JSON.stringify([question.prompt, question.diagram,
    question.fields.map(field => field.expected)]);
  for (const type of bank.streamTypes) for (const variant of bank.formsFor(type.id)) {
    const state = model.emptyState();
    state.history = retestHistory(now, type.id);
    const { form } = variant;
    const round = state.draft = model.startStream(null, [], options);
    const question = sample(type, variant);
    const id = question.id;
    round.questionIds = [id];
    assert.equal(bank.describeForm(question).form, form, id);
    round.answers[id] = wrong(question);
    assert.ok(model.confirmAdaptive(round), id);
    const records = model.pendingReview(round);
    const protocol = question.scenario ? seat : review;
    const trial = records.current;
    if (review.isFlagRoadTrial(trial)) {
      for (const step of review.stepsFor(trial).filter(item => item.flagRoadExample)) answer(trial, step.id, correct);
    }
    if (review.isPaperAngleTrial(trial)) while (review.moveWalkthrough(trial, 1)) {}
    const first = protocol.available(trial)[0];
    assert.ok(first && first.id !== 'retry', id);
    assert.ok(protocol.select(trial, first.id, 'local'), id);
    wrong(first).forEach((value, index) => assert.ok(protocol.update(trial, index, value), id));
    assert.ok(protocol.complete(trial), id);
    while (!protocol.evaluate(trial)) {
      const next = protocol.available(trial)[0];
      assert.ok(next && protocol.select(trial, next.id, 'local'), id);
      correct(next).forEach((value, index) => assert.ok(protocol.update(trial, index, value), id));
      assert.ok(protocol.complete(trial), id);
    }
    if (recovery.isTrial(trial) || review.isAgeTrial(trial) || review.isPaperAngleTrial(trial)) assert.equal(protocol.walkthroughFrame(trial), null, id);
    else assert.ok(protocol.walkthroughFrame(trial), id);
    assert.ok(model.validData(roundTrip(state)), id);
    assert.notEqual(finishAfterGuidance(protocol, records, now), null, id);
    if (recovery.isTrial(trial) || review.isAgeTrial(trial) || review.isDigitCardsTrial(trial)) assert.equal(records.history[0].finding.corrected, true, id);
    else assert.equal(records.history[0].coaching.result.correct, true, id);
    assert.ok(model.scheduleReviewRetest(state, records.history[0], options), id);
    const next = bank.getQuestion(round.questionIds[round.current]);
    assert.equal(next.typeId, type.id, id);
    assert.equal(bank.describeForm(next).form, form, id);
    assert.equal(next.reviewVariant, question.reviewVariant, id);
    assert.notEqual(semanticContent(next), semanticContent(question), id);
    round.answers[next.id] = correct(next);
    assert.ok(model.confirmAdaptive(round), next.id);
    assert.equal(model.grade(next, round.answers[next.id]), 'correct', next.id);
    assert.equal(model.pendingReview(round), undefined);
    assert.ok(model.validData(roundTrip(state)), next.id);
    checked++;
  }
  assert.equal(checked, bank.streamTypes.flatMap(type => bank.formsFor(type.id)).length);
});

test('综合练习完成追问后先排同问法复测，同时保留同类题的间隔', () => {
  const id = 'state-tracking:param-v1:climb-and-slip:4-1-2';
  const another = 'state-tracking:param-v1:climb-and-slip:4-1-3';
  const question = bank.getQuestion(id);
  for (const alreadyRepeated of [false, true]) {
    const state = model.emptyState();
    const round = state.draft = model.startStream(null, [], options);
    const prefix = alreadyRepeated ? [another] : [];
    state.history = retestHistory(now, question.typeId, prefix.length);
    round.questionIds = [...prefix, id, ...round.questionIds];
    round.current = prefix.length;
    round.answers = Object.fromEntries(prefix.map(key => [key, correct(bank.getQuestion(key))]));
    round.answers[id] = wrong(question);
    assert.ok(model.confirmAdaptive(round));
    const records = model.pendingReview(round);
    answer(records.current, review.available(records.current)[0].id, wrong);
    assert.ok(finishAfterGuidance(review, records, now));
    assert.equal(model.scheduleReviewRetest(state, records.history[0], options), !alreadyRepeated);
    if (!alreadyRepeated) {
      const next = bank.getQuestion(round.questionIds[round.current]);
      assert.equal(bank.describeForm(next).form, 'climb-and-slip');
      assert.notEqual(next.prompt, question.prompt);
    }
    assert.ok(model.validData(roundTrip(state)));
  }
});

for (const [name, initialId, archive, useAgent] of [
  ['钟面', 'clock:param-v1:later-same-hour:3-40-5', false, false],
  ['座位', 'enough:seat-v1:compare:3-2-0-0-4', true, true]
]) {
  test(`${name}连续答错后穿插三道别题，再换数字独立复测`, () => {
    let state = model.emptyState();
    const round = state.draft = model.startStream(null, [], options);
    const first = bank.getQuestion(initialId);
    const form = bank.describeForm(first).form;
    const prefix = archive ? bank.types.filter(type => type.id !== first.typeId).slice(0, 22).map(type => type.ids[0]) : [];
    state.history = retestHistory(now, first.typeId, prefix.length);
    const historyAtStart = state.history.length;
    round.questionIds = [...prefix, first.id];
    round.current = prefix.length;
    round.answers = Object.fromEntries(prefix.map(id => [id, correct(bank.getQuestion(id))]));
    const current = () => bank.getQuestion(state.draft.questionIds[state.draft.current]);
    const submit = values => {
      state.draft.answers[current().id] = values;
      assert.ok(model.confirmAdaptive(state.draft));
    };
    const advance = () => {
      model.archiveStream(state, '2026-12-10T00:05:00.000Z');
      const { draft, history } = state;
      model.refillAdaptive(draft, history, options);
      const request = model.adaptiveRequest(draft, history, options);
      const otherIds = request.candidates.filter(item => bank.getQuestion(item.id).typeId !== first.typeId)
        .slice(0, request.slots).map(item => item.id);
      assert.ok(model.applyAdaptivePlan(draft, request, useAgent ? { action: 'continue', ids: otherIds } : undefined));
    };
    const finishWrong = () => {
      const question = current();
      submit(wrong(question));
      const records = model.pendingReview(state.draft);
      const protocol = question.scenario ? seat : review;
      answer(records.current, protocol.available(records.current)[0].id, wrong, 'local', protocol);
      assert.notEqual(finishAfterGuidance(protocol, records, now), false);
      return records.history.at(-1);
    };
    assert.ok(model.scheduleReviewRetest(state, finishWrong(), options));
    advance();
    const second = current();
    assert.equal(bank.describeForm(second).form, form);
    assert.notEqual(second.id, first.id);
    assert.equal(model.scheduleReviewRetest(state, finishWrong(), options), false);
    advance();
    if (archive) assert.equal(state.history.length, historyAtStart + 1);
    for (let index = 0; index < 3; index++) {
      assert.notEqual(current().typeId, first.typeId, '复测必须遵守同类题间隔');
      submit(correct(current()));
      if (!archive && index === 0) {
        const request = model.adaptiveRequest(state.draft, state.history, options);
        assert.ok(request.candidates.some(item => item.form === form && item.reviewUse === 'same-form'),
          '穿插题答完后仍有待复测的同一问法');
      }
      advance();
      if (index === 0) {
        state = roundTrip(state);
        assert.ok(model.validData(state));
      }
    }
    const retest = current();
    assert.equal(bank.describeForm(retest).form, form, '间隔满足后立即回到待复测的同一问法');
    assert.ok(![first.id, second.id].includes(retest.id));
    submit(correct(retest));
    const request = model.adaptiveRequest(state.draft, state.history, options);
    assert.ok(!request.candidates.some(item => item.form === form && item.reviewUse === 'same-form'));
    assert.ok(model.validData(roundTrip(state)));
  });
}

test('旧版最少盒数分别保留乘法、处理剩余或证据不足的判定', () => {
  const question = bank.getQuestion('minimum-needed:param-v1:all-with-extra:5-5-2-0');
  for (const [expected, multiply, roundUp] of [
    ['full-groups', ['20'], null], ['round-up', ['25'], ['不需要']], ['needs-retest', ['25'], ['需要']]
  ]) {
    const records = review.empty();
    const trial = records.current = review.startForQuestion(question.id, ['5'], now);
    trial.version = 3;
    assert.ok(review.select(trial, 'full-groups', 'local'));
    assert.ok(review.update(trial, 0, multiply[0]));
    const restored = roundTrip(records);
    assert.ok(review.validData(restored));
    assert.ok(review.complete(trial));
    if (roundUp) answer(trial, 'round-up', () => roundUp);
    if (expected === 'needs-retest') answer(trial, 'retry', correct);
    assert.ok(review.finish(records, now));
    assert.equal(trial.finding.code, expected);
    assert.equal(trial.finding.status, expected === 'needs-retest' ? 'unresolved' : 'observed');
    assert.deepEqual(trial.original, ['5']);
    assert.ok(review.validData(roundTrip(records)));
    const damaged = roundTrip(records);
    damaged.history[0].attempts[0].correct[0] = !damaged.history[0].attempts[0].correct[0];
    assert.equal(review.validData(damaged), false);
  }
});

test('第三版彩旗分组、整组红旗、剩余红旗及合计按原步骤回放', () => {
  const id = 'cycle-position:param-v1:count-through-position:5-3-0';
  const flow = [
    ['flag-groups', ['5', '3']],
    ['full-group-reds', ['10']],
    ['remaining-reds', ['2']],
    ['retry', ['12']]
  ];
  const findings = ['flag-groups', 'full-group-reds', 'remaining-reds', 'combine-reds', 'needs-retest'];
  for (const [wrongAt, finding] of findings.entries()) {
    const state = model.emptyState();
    const round = state.draft = model.startStream(null, [], options);
    round.questionIds = [id];
    round.answers[id] = ['10'];
    assert.ok(model.confirmAdaptive(round));
    const records = model.pendingReview(round);
    const trial = records.current;
    trial.version = 3;
    for (const [index, [step, expected]] of flow.entries()) {
      answer(trial, step, definition => {
        assert.deepEqual(correct(definition), expected);
        return index === wrongAt ? expected.map((value, field) => field ? value : '0') : expected;
      });
      if (index === wrongAt) break;
    }
    assert.ok(review.finish(records, now));
    assert.equal(trial.finding.code, finding);
    assert.deepEqual(trial.original, ['10']);
    assert.ok(model.validData(roundTrip(state)));
    assert.equal(model.adaptiveRequest(round, [], options).answers[0].review.code, finding);
  }
  const reverse = review.startForQuestion('cycle-position:param-v1:count-through-position:5-3-1', ['10'], now);
  reverse.version = 3;
  const tail = review.stepsFor(reverse).find(step => step.id === 'remaining-reds');
  assert.deepEqual(correct(tail), ['1']);
});

test('旧版彩旗追问的重答草稿和已归档结果仍能按原定义读取', () => {
  const id = 'cycle-position:param-v1:count-through-position:5-3-0';
  const base = { version: 1, questionId: id, original: ['10'], startedAt: now, finishedAt: null,
    current: { stepId: 'retry', source: 'local', answers: ['12'] }, finding: null,
    attempts: [{ stepId: 'period-length', source: 'local', answers: ['4'], correct: [true] }] };
  const saved = roundTrip({ current: base, history: [] });
  assert.ok(review.validData(saved));
  assert.ok(review.complete(saved.current));
  assert.ok(review.finish(saved, now));
  assert.deepEqual(saved.history[0].finding, { code: 'needs-retest', label: '需要换数字复测',
    status: 'unresolved', stepId: 'retry', corrected: true });
  assert.ok(review.validData(roundTrip(saved)));
});

test('旧版读尺子继续恢复两端和相减规则的追问', () => {
  const records = review.empty();
  const trial = records.current = review.startForQuestion('ruler:param-v1:offset-mark:3-9', ['9'], now);
  trial.version = 3;
  assert.deepEqual(review.available(trial).map(step => step.id), ['ruler-start', 'ruler-end']);
  assert.equal(review.select(trial, 'ruler-subtraction', 'agent'), false);
  answer(trial, 'ruler-end', correct, 'agent');
  answer(trial, 'ruler-start', correct);
  answer(trial, 'ruler-subtraction', () => ['只读右端刻度']);
  assert.ok(review.finish(records, now));
  assert.equal(trial.finding.code, 'ruler-subtraction');
  assert.ok(review.validData(roundTrip(records)));
});

test('年龄倍数图解的线段、年龄差和算式随 2 到 4 倍的原题变化', () => {
  for (const [child, ratio, years] of [[8, 3, 6], [8, 2, 8], [3, 4, 2]]) {
    const question = bank.getQuestion(`sum-and-difference:param-v1:age-difference:${child}-${ratio}-${years}`);
    const future = child + years;
    const adult = ratio * future - years;
    const gap = adult - child;
    const [today, nextYear, parts, divide, elapsed] = guidance.ageWalkthrough(question);
    assert.equal(today.bracket.size, gap);
    assert.equal(nextYear.bracket.from, child + 1);
    assert.equal(nextYear.bracket.size, today.bracket.size);
    assert.equal(nextYear.rows[1].segments.reduce((total, segment) => total + segment.size, 0), adult + 1);
    assert.equal(parts.rows[1].segments.filter(segment => segment.kind === 'difference').length, ratio - 1);
    assert.equal(divide.equation, `${gap} ÷ ${ratio - 1} ＝ ${future}（岁）`);
    assert.equal(elapsed.equation, `${future} − ${child} ＝ ${years}（年）`);
  }
});

test('旧版年龄追问仍能在把岁数当作年数时优先检查所求量', () => {
  const id = 'sum-and-difference:param-v1:age-difference:8-4-4';
  const trial = { ...review.startForQuestion(id, ['12'], now), version: 7 };
  assert.deepEqual(review.available(trial).map(step => step.id), ['age-target-quantity']);
  assert.equal(review.select(trial, 'age-one-part', 'agent'), false);
  answer(trial, 'age-target-quantity', correct);
  assert.deepEqual(review.available(trial).map(step => step.id), ['retry']);
  answer(trial, 'retry', correct);
  assert.equal(review.evaluate(trial).code, 'needs-retest');

  const wrongMeaning = { ...review.startForQuestion(id, ['12'], now), version: 7 };
  answer(wrongMeaning, 'age-target-quantity', wrong);
  assert.equal(review.evaluate(wrongMeaning).code, 'age-target-quantity');
  assert.equal(review.walkthroughFrame(wrongMeaning).equation, '12 − 8 ＝ 4（年）');
  assert.ok(review.moveWalkthrough(wrongMeaning, -1));
  assert.equal(review.walkthroughFrame(wrongMeaning).equation, '36 ÷ 3 ＝ 12（岁）');
});

test('年龄倍数用固定线段依次填年龄差、一份年龄和经过年数', () => {
  for (const [child, ratio, years] of [[8, 2, 8], [8, 3, 6], [8, 4, 4]]) {
    const question = bank.getQuestion(`sum-and-difference:param-v1:age-difference:${child}-${ratio}-${years}`);
    const { diagram, gap, steps } = guidance.agePractice(question);
    assert.equal(diagram.rows[0].segments.length, 1);
    assert.equal(diagram.rows[1].segments.length, ratio);
    assert.deepEqual(diagram.bracket, { from: 1, size: ratio - 1, label: '年龄差' });
    assert.equal(gap, (child + years) * (ratio - 1));
    assert.equal(steps[1].expression, `${gap} ÷ ${ratio - 1}`);
    assert.deepEqual(steps.map(step => step.fields[0].expected), [gap, child + years, years]);
    for (const trigger of [undefined, 'help']) {
      const trial = review.startForQuestion(question.id, trigger ? [''] : ['0'], now, trigger);
      assert.equal(review.available(trial)[0].id, 'age-bar-gap');
      assert.equal(review.select(trial, 'age-bar-unit', 'local'), false);
      assert.equal(review.select(trial, 'age-bar-gap', 'agent'), false);
      answer(trial, 'age-bar-gap', wrong);
      assert.equal(review.evaluate(trial), null);
      assert.ok(review.select(trial, 'age-bar-gap', 'local'));
      assert.ok(review.update(trial, 0, String(gap)));
      const records = roundTrip({ current: trial, history: [] });
      assert.ok(review.validData(records));
      assert.ok(review.complete(records.current));
      answer(records.current, 'age-bar-unit', correct);
      answer(records.current, 'retry', correct);
      assert.equal(review.walkthroughFrame(records.current), null);
      assert.equal(review.coachingFor(records.current), null);
      assert.ok(review.finish(records, now));
      assert.equal(records.history[0].finding.code, 'age-bar-gap');
      assert.ok(review.validData(roundTrip(records)));
    }
  }
});

test('同样余下两个时，至少用几盒和最多装满几盒走不同追问', () => {
  const minimum = review.startForQuestion('minimum-needed:param-v1:all-with-extra:5-5-2-0', ['5'], now);
  const maximum = review.startForQuestion('maximum-affordable:param-v1:full-packs-and-left:5-5-2', ['6', '2'], now);
  assert.equal(review.available(minimum)[0].id, 'round-up');
  assert.equal(review.available(maximum)[0].id, 'round-down');
  assert.match(review.available(minimum)[0].prompt, /球没装进去.*再用一个盒子/);
  assert.match(review.available(maximum)[0].prompt, /2 个面包.*算进去/);
  answer(minimum, 'round-up', wrong);
  answer(maximum, 'round-down', wrong);
  for (const trial of [minimum, maximum]) {
    const plan = review.coachingFor(trial);
    assert.equal(plan.step.id, 'retry');
    assert.ok(plan.correct(correct(plan.step)));
    assert.equal(plan.correct(wrong(plan.step)), false);
  }
});

test('还剩七人时，五人先坐满一张桌，另两人坐下一张桌的空座', () => {
  const id = 'minimum-needed:param-v1:add-capacity:5-2-7-1';
  const trial = review.startForQuestion(id, ['1'], now);
  const records = { current: trial, history: [] };
  assert.equal(review.available(trial)[0].id, 'round-up');
  answer(trial, 'round-up', wrong);
  const first = review.walkthroughFrame(trial);
  assert.equal(first.nextLabel, '添一张桌');
  assert.deepEqual(first.diagram.groups.map(({ stage, count, occupied }) => [stage, count, occupied]),
    [['existing', 2, 5], ['filled', 1, 5], ['waiting', 1, 2]]);
  assert.equal(first.equation, '7 ＝ 5 ＋ 2（人）');
  assert.ok(review.moveWalkthrough(trial, 1));
  const last = review.walkthroughFrame(trial);
  assert.deepEqual(last.diagram.groups.map(({ stage, count, occupied }) => [stage, count, occupied]),
    [['existing', 2, 5], ['filled', 1, 5], ['last', 1, 2]]);
  assert.equal(last.diagram.capacity - last.diagram.groups.at(-1).occupied, 3);
  assert.equal(last.equation, '1 ＋ 1 ＝ 2 张桌');
  const restored = roundTrip(records);
  assert.ok(review.validData(restored));
  assert.deepEqual(review.walkthroughFrame(restored.current), last);
  assert.ok(finishAfterGuidance(review, restored, now));
  assert.ok(review.validData(roundTrip(restored)));
});

test('全部安置的图解覆盖刚好坐满、不够坐满一桌和船盒变式', () => {
  for (const [id, seats, remainder] of [
    ['minimum-needed:param-v1:add-capacity:5-2-10-1', true, 0],
    ['minimum-needed:param-v1:add-capacity:5-2-2-1', true, 2],
    ['minimum-needed:param-v1:add-capacity:5-2-7-0', false, 2],
    ['minimum-needed:param-v1:all-with-extra:5-2-2-1', true, 2],
    ['minimum-needed:param-v1:all-with-extra:5-2-2-0', false, 2],
    ['enough:transfer-more-tables-3-4', true, 3]
  ]) {
    const question = bank.getQuestion(id);
    const context = guidance.allocationFor(question);
    const frames = guidance.allocationWalkthrough(question);
    assert.equal(frames.length, remainder ? 2 : 1, id);
    assert.equal(frames[0].diagram.seats, seats, id);
    const final = frames.at(-1).diagram.groups;
    assert.equal(final.some(group => group.stage === 'waiting'), false, id);
    assert.equal(final.find(group => group.stage === 'last')?.occupied ?? 0, remainder, id);
    assert.equal(final.filter(group => group.stage !== 'existing').reduce((sum, group) => sum + group.count, 0),
      question.fields[0].expected, id);
    for (const { diagram } of frames) {
      assert.equal(diagram.groups.reduce((sum, group) => sum + group.count * group.occupied, 0),
        context.capacity * context.ready + context.unplaced, id);
    }
  }
});

test('两端插旗先答对小例子的段数和旗数，旧版追问仍按原步骤恢复', () => {
  const id = 'intervals:param-v1:flags-from-distance:7-9';
  const records = review.empty();
  const trial = records.current = review.startForQuestion(id, [''], now, 'help');
  assert.equal(review.select(trial, 'interval-count', 'local'), false);
  answer(trial, 'flag-example-segments', () => ['3']);
  assert.equal(review.evaluate(trial), null);
  assert.equal(review.select(trial, 'flag-example-flags', 'local'), false);
  assert.ok(review.validData(roundTrip(records)));
  answer(trial, 'flag-example-segments', correct);
  answer(trial, 'flag-example-flags', () => ['2']);
  assert.equal(review.evaluate(trial), null);
  assert.equal(review.select(trial, 'interval-count', 'local'), false);
  answer(trial, 'flag-example-flags', correct);
  assert.deepEqual(review.available(trial).map(step => step.id), ['interval-count']);

  const old = { current: { ...review.startForQuestion(id, [''], now, 'help'), version: 7 }, history: [] };
  assert.ok(review.select(old.current, 'interval-count', 'local'));
  assert.ok(review.update(old.current, 0, '7'));
  const restored = roundTrip(old);
  assert.ok(review.validData(restored));
  assert.deepEqual(restored.current.current.answers, ['7']);
  assert.ok(review.complete(restored.current));
  assert.ok(review.available(restored.current).some(step => step.id === 'count-ends'));
});

test('每个生成问法可从原题错答完成纯独立追问和原题重答', () => {
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      const question = sample(type, variant);
      if (question.scenario) continue;
      const records = review.empty();
      const trial = records.current = review.startForQuestion(question.id, wrong(question), now);
      if (review.isPaperAngleTrial(trial)) while (review.moveWalkthrough(trial, 1)) {}
      const limit = review.stepsFor(trial).length;
      let index = 0;
      while (!review.evaluate(trial)) {
        const step = review.available(trial)[0];
        assert.ok(step && index++ < limit, question.id);
        answer(trial, step.id, correct);
      }
      assert.equal(trial.attempts.at(-1).stepId, 'retry', question.id);
      assert.equal(review.evaluate(trial).code, 'needs-retest', question.id);
      while (review.moveWalkthrough(trial, 1)) {}
      assert.ok(review.finish(records, now), question.id);
      assert.ok(review.validData(roundTrip(records)), question.id);
    }
  }
});

test('答错年龄题后图解可进退和刷新续看，仍保留独立的归因', () => {
  const id = 'sum-and-difference:param-v1:age-difference:8-3-6';
  const records = review.empty();
  const trial = records.current = review.startForQuestion(id, ['9'], now);
  trial.version = 3;
  assert.equal(review.walkthroughFrame(trial), null);
  answer(trial, 'invariant-gap', correct);
  assert.equal(review.walkthroughFrame(trial), null);
  answer(trial, 'retry', correct);
  assert.equal(review.walkthroughFrame(trial).index, 0);
  assert.equal(review.finish(records, now), false);
  assert.equal(review.moveWalkthrough(trial, -1), false);
  assert.ok(review.moveWalkthrough(trial, 1));
  assert.ok(review.moveWalkthrough(trial, 1));
  const restored = roundTrip(records);
  assert.ok(review.validData(restored));
  assert.equal(review.walkthroughFrame(restored.current).equation, '3 − 1 ＝ 2（份）');
  assert.ok(review.moveWalkthrough(restored.current, -1));
  assert.equal(review.walkthroughFrame(restored.current).index, 1);
  const invalid = roundTrip(restored);
  invalid.current.walkthrough = 6;
  assert.equal(review.validData(invalid), false);
  while (review.moveWalkthrough(restored.current, 1)) {}
  assert.ok(review.finish(restored, now));
  assert.deepEqual(restored.history[0].original, ['9']);
  assert.equal(restored.history[0].finding.code, 'needs-retest');
  assert.ok(review.validData(roundTrip(restored)));
});

test('归档边界等追问完成才切换，原答与归因跨刷新和跨批保留', () => {
  const source = bank.types.find(type => type.id === 'carry');
  const ids = source.ids.slice(0, 24);
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  round.questionIds = [...ids, source.ids[30]];
  round.current = 23;
  round.answers = Object.fromEntries(ids.slice(0, 23).map(id => [id, correct(bank.getQuestion(id))]));
  const wrongId = ids.at(-1);
  round.answers[wrongId] = wrong(bank.getQuestion(wrongId));
  assert.ok(model.confirmAdaptive(round));
  assert.equal(model.archiveStream(state, now), false);
  const records = model.pendingReview(round);
  const first = review.available(records.current)[0];
  answer(records.current, first.id, wrong);
  assert.ok(finishAfterGuidance(review, records, now));
  assert.ok(model.archiveStream(state, now));
  const restored = roundTrip(state);
  assert.ok(model.validData(restored));
  assert.equal(restored.draft.questionIds[0], source.ids[30]);
  const { recent } = model.practiceContext(restored);
  assert.equal(recent.at(-1).review.code, first.id);
  assert.equal(recent.at(-1).status, 'wrong');
  assert.equal(model.adaptiveRequest(restored.draft, restored.history, options).recentAnswers.at(-1).review.code, first.id);
});

test('把结果当起点时用糖盒对齐算式，旧记录仍从辨认运算开始', () => {
  for (const [form, params, action, change, end] of [
    ['wrong-number', '48-6-10-0', '放进', '＋16', '64'],
    ['wrong-number', '28-10-4-1', '拿走', '－14', '14'],
    ['wrong-operator', '25-4-0', '拿走', '－4', '21'],
    ['wrong-operator', '70-14-1', '放进', '＋14', '84']
  ]) {
    const id = 'calculation-recovery:param-v1:' + form + ':' + params;
    const trial = review.startForQuestion(id, wrong(bank.getQuestion(id)), now);
    assert.equal(review.available({ ...trial, version: 7 })[0].id, 'wrong-equation');
    const q = bank.getQuestion(id);
    const scene = recovery.scene(q);
    assert.equal(scene.total, Number(end));
    assert.equal(scene.result, q.fields.at(-1).expected);
    assert.equal(scene.actual === '−', action === '拿走');
    assert.equal(recovery.isTrial(trial), true);
    trial.version = 18;
    answer(trial, 'identify-start', () => ['第三格']);
    assert.ok(review.walkthroughFrame(trial).why.includes(action));
    review.moveWalkthrough(trial, 1);
    const { rows } = review.walkthroughFrame(roundTrip(trial)).diagram;
    assert.deepEqual(rows[1], ['□', change, end]);
    assert.ok(rows[0][1].startsWith(action));
  }
});

test('引导书架按正式协议重放每种问法的提示和错答步骤', () => {
  const library = require(folder + 'math-review-library.js');
  assert.equal(library.catalog.length, bank.streamTypes.flatMap(t => bank.formsFor(t.id)).length);
  for (const entry of library.catalog) {
    const q = library.sample(entry, null, () => .41);
    assert.equal(q.typeId + '/' + bank.describeForm(q).form, entry.key);
    const protocol = q.scenario ? seat : review;
    for (const trigger of ['help', undefined]) {
      const original = trigger ? model.emptyAnswers(q) : wrong(q);
      const trial = protocol.startForQuestion(q.id, q.scenario ? original[0] : original, now, trigger);
      const points = library.checkpoints(protocol, trial);
      assert.ok(points.length, entry.key);
      assert.equal(new Set(points.map(p => p.id)).size, points.length, entry.key);
      for (const point of points) {
        assert.ok(point.title, entry.key);
        assert.ok(protocol.validData({current: roundTrip(point.trial), history: []}), entry.key + '/' + point.id);
      }
      assert.deepEqual(trial.attempts, []);
    }
  }
});
