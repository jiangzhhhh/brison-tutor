const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const folder = 'dist/exercises/grade-2/semester-1/math/';
const model = require('../' + folder + 'math-thinking-demo-model.js');
const window = {};
runInNewContext(readFileSync(folder + 'math-thinking-bank.js', 'utf8'), { window });
const groups = window.MathThinkingBank;
const questions = new Map(groups.flatMap(group => group.questions.map(question => [question.id, { group, question }])));

function demo(id) {
  const { group, question } = questions.get(id);
  return model.create(group.id, question);
}

test('15 个题型的演示每一步都有图，旧版按题保存的演示状态仍可校验', () => {
  assert.equal(questions.size, 165);
  assert.equal(groups.length, 15);
  for (const group of groups) assert.equal(group.questions.filter(question => question.original).length, 1);
  for (const { group, question } of questions.values()) {
    const definition = demo(question.id);
    const frames = definition.build(definition.defaults);
    assert.ok(Array.isArray(frames) && frames.length >= 2, question.id);
    assert.ok(model.validSnapshot(definition, { params: definition.defaults, index: frames.length - 1 }), question.id);
    if (question.original) {
      assert.ok(definition.fields.length, group.id);
      assert.ok(frames.every(frame => frame.visual), group.id);
    }
  }
});

test('图示随推理改变，展示增减、天平筛选与等待区间', () => {
  const reverse = demo('reverse-apples');
  assert.deepEqual(reverse.build(reverse.defaults)[1].visual, { kind: 'apples', count: 4, from: 3, max: 18 });
  assert.deepEqual(reverse.build({ ...reverse.defaults, direction: 1 })[1].visual, { kind: 'apples', count: 9, from: 18, max: 18 });
  const weighing = demo('weighing-nine');
  const balanced = weighing.build(weighing.defaults)[1].visual;
  assert.equal(balanced.kind, 'scale');
  assert.equal(balanced.tilt, 'level');
  assert.deepEqual(balanced.kept, [7, 8, 9]);
  const oneSide = weighing.build({ ...weighing.defaults, light: 2 })[1].visual;
  assert.equal(oneSide.tilt, 'left');
  assert.deepEqual(oneSide.kept, [1, 2, 3]);
  const queue = demo('queue-clinic');
  const [original, sorted] = queue.build(queue.defaults).map(frame => frame.visual);
  assert.deepEqual(original.rows.map(row => row[2]), [0, 5, 13]);
  assert.deepEqual(sorted.rows.map(row => row[2]), [0, 2, 7]);
});

test('倒推把每个动作拆开，切到正推时经过同一组数量', () => {
  const { defaults, build } = demo('reverse-apples');
  const counts = frames => frames.map(({ visual }) => visual.count);
  assert.deepEqual(counts(build(defaults)), [3, 4, 8, 9, 18]);
  assert.deepEqual(counts(build({ ...defaults, direction: 1 })), [18, 9, 8, 4, 3]);
  const transfers = frames => frames.slice(1).map(({ visual }) => [visual.from, visual.count]);
  assert.deepEqual(transfers(build(defaults)), [[3, 4], [4, 8], [8, 9], [9, 18]]);
  assert.deepEqual(transfers(build({ ...defaults, direction: 1 })), [[18, 9], [9, 8], [8, 4], [4, 3]]);
  assert.deepEqual(counts(build({ ...defaults, known: 1, count: 26, direction: 1 })), [26, 13, 12, 6, 5]);
  assert.deepEqual(counts(build({ ...defaults, count: 6 })), [6, 7, 14, 15, 30]);
  assert.match(build({ ...defaults, known: 1, count: 17 }), /两份整数/);
  const flipped = demo('reverse-extra-before-half');
  assert.deepEqual(counts(flipped.build(flipped.defaults)), [5, 10, 12]);
});

test('从相反标签盒摸水果可以有两种摆法，换混合标签盒就只剩一种', () => {
  const { defaults, build } = demo('labels-insufficient');
  assert.equal(build(defaults).at(-1).visual.rows.length, 2);
  assert.equal(build({ ...defaults, box: 2 }).at(-1).visual.rows.length, 1);
});

test('每个错标签盒原本有两种可能，再按摸到的水果筛选', () => {
  const definition = demo('labels-fruit-boxes');
  const { defaults, build } = definition;
  const before = [[1, 2], [0, 2], [0, 1]];
  const after = [[[2], [1, 2]], [[0, 2], [2]], [[0], [1]]];
  for (const [box, results] of after.entries()) {
    for (const [fruit, choices] of results.entries()) {
      const [explore, draw, compare, conclusion] = build({ ...defaults, box, fruit });
      assert.deepEqual(explore.visual.options, before);
      assert.deepEqual(draw.visual.afterDraw, choices);
      assert.equal(compare.visual.box, box);
      assert.equal(compare.visual.drawn, fruit);
      assert.equal(conclusion.visual.rows.length, choices.length);
    }
  }
  assert.ok(model.validSnapshot(definition, { params: defaults, index: 1, labelSelection: { exploredBox: 0, pick: 'fruit' } }));
  assert.equal(model.validSnapshot(definition, { params: defaults, index: 0, labelSelection: { exploredBox: 3 } }), false);
});

test('拿石子电脑在所有可设置的局面选择能赢的走法', () => {
  for (let limit = 1; limit <= 30; limit++) {
    const winning = [false];
    for (let left = 1; left < 30; left++) {
      winning[left] = Array.from({ length: Math.min(left, limit) }, (_, index) => left - index - 1)
        .some(rest => !winning[rest]);
      const next = model.playStoneRound({ ...model.startStones({ total: left + 1, limit }), selected: [1] });
      const [, computer] = next.moves;
      assert.ok(computer.length >= 1 && computer.length <= Math.min(limit, left));
      assert.equal(winning[left - computer.length], !winning[left], `剩 ${left} 颗，上限 ${limit}`);
    }
  }
});

test('拿石子保留旧演示和新对局，拒绝重复或已拿走的石子', () => {
  const definition = demo('stones-seven');
  const legacy = { params: definition.defaults, index: 2 };
  assert.ok(model.validSnapshot(definition, legacy));
  const game = model.startStones({ total: 7, limit: 2 });
  const first = model.playStoneRound({ ...game, selected: [2, 4] });
  assert.deepEqual(first.moves, [[2, 4], [6, 7]]);
  assert.deepEqual(model.remainingStones(first), [1, 3, 5]);
  assert.ok(model.validSnapshot(definition, { ...legacy, stoneGame: { ...first, selected: [3] } }));
  assert.equal(model.validSnapshot(definition, { ...legacy, stoneGame: { ...first, selected: [2] } }), false);
  assert.equal(model.validSnapshot(definition, { ...legacy, stoneGame: { ...first, selected: [3, 3] } }), false);
  const userWin = model.playStoneRound({ ...model.startStones({ total: 2, limit: 2 }), selected: [1, 2] });
  assert.deepEqual(userWin.moves, [[1, 2]]);
  assert.ok(model.validSnapshot(definition, { ...legacy, stoneGame: userWin }));
});

test('旧版爬杆逻辑在到顶时停止，保留白天、夜晚和位置记录', () => {
  const { defaults, build } = demo('climb-ten');
  const frames = build(defaults);
  assert.deepEqual(frames.map(frame => frame.visual.position), [0, 4, 2, 6, 4, 8, 6, 10]);
  assert.equal(frames.at(-1).visual.count, 4);
  assert.equal(frames.at(-1).visual.history.at(-1).up, true);
  assert.equal(build({ ...defaults, height: 3 }).length, 2);
  assert.match(build({ ...defaults, up: 2, down: 2 }).at(-1).detail, /到不了顶部/);
  const morning = demo('climb-second-dawn');
  assert.equal(morning.build(morning.defaults).at(-1).visual.position, 3);
  assert.equal(morning.build({ ...morning.defaults, height: 14 }).at(-1).visual.position, 14);
});

test('几类例题的演示计算与题目解析一致', () => {
  for (const [id, pattern] of [
    ['rectangles-three-square', /36 个/], ['weighing-nine', /2 次/], ['stones-seven', /3 颗/],
    ['cake-three', /7 块/], ['flags-thirty', /1、13、25/], ['queue-clinic', /9 分钟/],
    ['animals-ten', /鸡有 6 只，兔有 4 只/], ['age-father', /6 年后/], ['spacing-seven', /30 米/],
    ['balance-candies', /6 颗/], ['sum-gap-candies', /21＋6＝27/], ['linked-cards', /50 张/],
  ]) {
    const { defaults, build } = demo(id);
    assert.match(build(defaults).at(-1).detail, pattern, id);
  }
});

test('演示进度按当前参数校验参数范围和播放位置', () => {
  const definition = demo('reverse-apples');
  assert.ok(model.validSnapshot(definition, { params: definition.defaults, index: 4 }));
  assert.equal(model.validSnapshot(definition, { params: definition.defaults, index: 5 }), false);
  assert.equal(model.validSnapshot(definition, { params: { ...definition.defaults, rounds: 0 }, index: 0 }), false);
});
