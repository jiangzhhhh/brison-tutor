const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const folder = 'dist/exercises/grade-2/semester-1/math/';
const model = require('../' + folder + 'math-thinking-demo-model.js');
const window = {};
runInNewContext(readFileSync(folder + 'math-practice-constraints.js', 'utf8'), { window });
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

test('两色旗发完后按共同周期对齐，发旗步骤和重合编号保持正确', () => {
  const definition = demo('flags-thirty');
  const { build, defaults } = definition;
  const overlaps = ({ people }) => people.filter(({ red, yellow }) => red && yellow).map(({ index }) => index);
  const frames = build(defaults);
  assert.deepEqual(frames.map(frame => frame.visual.period), [0, 0, 0, 12]);
  assert.deepEqual(overlaps(frames[1].visual), []);
  assert.deepEqual(overlaps(frames[2].visual), [1, 13, 25]);
  assert.deepEqual(overlaps(frames.at(-1).visual), [1, 13, 25]);
  const offset = build({ ...defaults, yellowStart: 2 }).at(-1);
  assert.equal(offset.visual.period, 12);
  assert.deepEqual(overlaps(offset.visual), [10, 22]);
  const smaller = build({ ...defaults, red: 2, yellow: 3 }).at(-1);
  assert.equal(smaller.visual.period, 6);
  assert.deepEqual(overlaps(smaller.visual), [1, 7, 13, 19, 25]);
  const alternating = build({ ...defaults, red: 2, yellow: 2, yellowStart: 2 }).at(-1);
  assert.equal(alternating.visual.period, 2);
  assert.deepEqual(overlaps(alternating.visual), []);
  const short = build({ ...defaults, total: 12 }).at(-1);
  assert.equal(short.visual.period, 0);
  assert.deepEqual(overlaps(short.visual), [1]);
});

test('种树演示按已知条件展示树、间隔和路长，直路与环路按端点规则计数', () => {
  const { build, defaults } = demo('spacing-seven');
  const visuals = params => build(params).map(frame => frame.visual);
  const treeCount = visual => visual.markers.filter(marker => marker.kind === 'tree').length;
  for (const [ends, trees] of [[0, 5], [1, 6], [2, 7], [3, 6]]) {
    const knownTrees = visuals({ ...defaults, ends, number: trees });
    const knownLength = visuals({ ...defaults, ends, known: 1, number: 30 });
    assert.deepEqual(knownTrees.map(treeCount), [0, trees, trees]);
    assert.deepEqual(knownLength.map(treeCount), [0, 0, trees]);
    assert.deepEqual(knownTrees.map(stage => stage.plant), [false, true, true]);
    assert.deepEqual(knownLength.map(stage => stage.plant), [false, false, true]);
    assert.deepEqual(knownTrees.map(stage => stage.visibleLength), [null, null, 30]);
    assert.deepEqual(knownLength.map(stage => stage.visibleLength), [30, 30, 30]);
    const endPositions = ends === 3 ? [0] : [0, 6];
    for (const frames of [knownTrees, knownLength]) {
      assert.deepEqual(frames.map(stage => stage.divide), [false, true, true]);
      assert.deepEqual(frames[0].markers, endPositions.map(index => ({ index, kind: 'endpoint' })));
      assert.ok(frames.every(stage => stage.intervals === 6));
    }
    const unplanted = [[0, 6], [6], [], []][ends];
    assert.deepEqual(knownLength[2].markers.filter(marker => marker.kind === 'point').map(marker => marker.index), unplanted);
    assert.ok(!knownLength[1].description.includes('棵树'));
  }
  const zeroTrees = build({ ...defaults, known: 1, number: 5, ends: 0 });
  assert.equal(treeCount(zeroTrees.at(-1).visual), 0);
  assert.match(zeroTrees.at(-1).detail, /剩 0 棵/);
});

test('给糖果可双向多选、越过目标和给完，合计不变且可恢复进度', () => {
  const definition = demo('balance-candies');
  const params = definition.defaults;
  const saved = { params, index: 0 };
  assert.ok(model.validSnapshot(definition, saved));
  for (let moved = 0; moved <= 6; moved++) {
    const state = model.balanceTransfer(params, moved);
    assert.deepEqual(state, { giver: 24 - moved, receiver: 12 + moved, gap: 12 - moved * 2, limit: 6 });
    assert.ok(model.validSnapshot(definition, { ...saved, candyMoved: moved }));
  }
  assert.deepEqual(model.candyCounts(params, 8), { giver: 16, receiver: 20, gap: -4 });
  assert.deepEqual(model.candyCounts(params, 24), { giver: 0, receiver: 36, gap: -36 });
  assert.equal(model.candyCounts(params, 25), null);
  assert.equal(model.validSnapshot(definition, { ...saved, candyMoved: 25 }), false);
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers: [1, 2, 3, 4, 5, 6, 7, 8], candyLastBatch: 8, candySelected: [9, 10] }));
  const candyTransfers = [4, 21];
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers }));
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: 7 }));
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: [7, 9], candyLastBatch: 2 }));
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: [1, 2, 3, 5, 6] }));
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: [7, 7] }), false);
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: [7, 4] }), false);
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers, candyLastBatch: 3 }), false);
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: [4, 25] }));
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers, candySelected: 37 }), false);
  assert.ok(model.validSnapshot(definition, { ...saved, candyMoved: 6, candySelected: 7 }));
  assert.ok(model.validSnapshot(definition, { ...saved, candyMoved: 6, candySelected: [24] }));
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers: [4, 4] }), false);
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers: [25] }), false);
  assert.equal(model.validSnapshot(definition, { ...saved, candyMoved: 1, candyTransfers }), false);
  const piles = model.candyPiles(params, candyTransfers);
  assert.equal(piles.older.length, 22);
  assert.ok(!piles.older.includes(4) && !piles.older.includes(21));
  assert.deepEqual(piles.younger.slice(-2), candyTransfers);
  const reversedTransfers = [...candyTransfers, -4, -25];
  const reversed = model.candyPiles(params, reversedTransfers);
  assert.deepEqual(reversed.older.slice(-2), [4, 25]);
  assert.equal(reversed.older.length, 24);
  assert.equal(reversed.younger.length, 12);
  assert.equal(new Set([...reversed.older, ...reversed.younger]).size, 36);
  assert.equal(model.candySelectionSide(reversed, [4, 25]), 'older');
  assert.equal(model.candySelectionSide(reversed, [21, 26]), 'younger');
  assert.ok(model.validSnapshot(definition, { ...saved, candyTransfers: reversedTransfers, candyLastBatch: -2, candySelected: [4, 25] }));
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers: reversedTransfers, candyLastBatch: 2 }), false);
  assert.equal(model.validSnapshot(definition, { ...saved, candyTransfers: reversedTransfers, candyLastBatch: -3 }), false);
  assert.equal(model.candyPiles(params, [...reversedTransfers, -25]), null);
  assert.deepEqual(model.candyPiles(params, [...reversedTransfers, 25, 4]).younger.slice(-2), [25, 4]);
  assert.equal(model.balanceTransfer({ more: 24, less: 13, targetGap: 0 }, 0), null);
  assert.deepEqual(model.balanceTransfer({ ...params, targetGap: 4 }, 4), { giver: 20, receiver: 16, gap: 4, limit: 4 });
  assert.equal(model.balanceTransfer({ ...params, targetGap: 4 }, candyTransfers.length + 3), null);
  assert.deepEqual(model.candyCounts({ ...params, targetGap: 4 }, 5), { giver: 19, receiver: 17, gap: 2 });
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

test('第一次称重同时提供三组候选，后续只称该分支留下的球', () => {
  const { build, defaults } = demo('weighing-nine');
  const possibilities = [['left', [1, 2, 3]], ['right', [4, 5, 6]], ['level', [7, 8, 9]]];
  for (const [tilt, balls] of possibilities) {
    const light = balls[1];
    const frames = build({ ...defaults, light });
    const first = frames[1].visual;
    assert.deepEqual(first.branches.map(branch => [branch.tilt, branch.balls]), possibilities);
    assert.equal(first.tilt, tilt);
    assert.deepEqual(first.kept, balls);
    const regrouped = frames[2].visual;
    assert.deepEqual([...regrouped.left, ...regrouped.right, ...regrouped.table], balls);
    assert.deepEqual(frames.at(-1).visual.kept, [light]);
  }
  const twoPiles = build({ ...defaults, total: 6, light: 2 });
  assert.deepEqual(twoPiles[1].visual.branches.find(branch => branch.tilt === 'level').balls, []);
});

test('称球游戏随机抽球，按实际摆放给出结果，两次称重后可以提交', () => {
  const definition = demo('weighing-nine');
  const saved = { params: definition.defaults, index: 2 };
  const put = (game, balls, side) => balls.reduce((current, ball) => model.moveScaleBall(current, ball, side), game);
  assert.ok(model.validSnapshot(definition, saved));
  for (const light of model.scaleBalls) {
    const opening = model.startScaleGame(() => (light - 0.5) / 9);
    assert.equal(opening.light, light);
    assert.strictEqual(model.weighScale(opening), opening);
    const left = put(opening, [5, 6, 4], 'left');
    const setup = put(left, [9, 7, 8], 'right');
    assert.deepEqual(model.moveScaleBall(setup, 6, 'table').draft.left, [5, 4]);
    assert.deepEqual(model.moveScaleBall(setup, 6, 'right').draft, { left: [5, 4], right: [9, 7, 8, 6] });
    const first = model.weighScale(setup);
    assert.equal(model.scaleResult(first.rounds[0], light), light >= 7 ? 'right' : light >= 4 ? 'left' : 'level');
    assert.ok(model.validSnapshot(definition, { ...saved, scaleGame: JSON.parse(JSON.stringify(first)) }));
    const candidates = light >= 7 ? [7, 8, 9] : light >= 4 ? [4, 5, 6] : [1, 2, 3];
    const secondSetup = model.continueScale(first);
    assert.deepEqual(secondSetup.draft, first.rounds[0]);
    const cleared = put(secondSetup, [...setup.draft.left, ...setup.draft.right], 'table');
    const second = model.weighScale(put(put(cleared, [candidates[0]], 'left'), [candidates[1]], 'right'));
    assert.equal(model.scaleResult(second.rounds[1], light), ['left', 'right', 'level'][candidates.indexOf(light)]);
    assert.strictEqual(model.continueScale(second), second);
    const solved = model.submitScaleGuess(second, light);
    assert.equal(solved.guess, light);
    assert.ok(model.validSnapshot(definition, { ...saved, scaleGame: solved }));
    assert.strictEqual(model.submitScaleGuess(solved, 1), solved);
    assert.equal(model.validSnapshot(definition, { ...saved, scaleGame: { ...second, rounds: [...second.rounds, second.rounds[0]] } }), false);
    assert.equal(model.validSnapshot(definition, { ...saved, scaleGame: { ...secondSetup, draft: { left: [1], right: [1] } } }), false);
  }
});

test('称球游戏允许两盘球数不等，球少的一盘升高且记录可以恢复', () => {
  const definition = demo('weighing-nine');
  const saved = { params: definition.defaults, index: 2 };
  const layouts = [
    [{ left: [1, 2], right: [3] }, 'right'],
    [{ left: [1], right: [2, 3] }, 'left'],
    [{ left: [1], right: [] }, 'right'],
    [{ left: [], right: [1] }, 'left'],
  ];
  for (const light of model.scaleBalls) {
    const opening = model.startScaleGame(() => (light - 0.5) / 9);
    for (const [draft, tilt] of layouts) {
      const game = { ...opening, draft };
      assert.equal(model.canWeighScale(game), true);
      const weighed = model.weighScale(game);
      assert.deepEqual(weighed.rounds, [draft]);
      assert.equal(model.scaleResult(weighed.rounds[0], light), tilt);
      assert.ok(model.validSnapshot(definition, { ...saved, scaleGame: JSON.parse(JSON.stringify(weighed)) }));
    }
  }
  const opening = model.startScaleGame(() => 0);
  const emptyRound = { ...opening, draft: null, rounds: [opening.draft] };
  assert.equal(model.validSnapshot(definition, { ...saved, scaleGame: emptyRound }), false);
});

test('第一次称重后可直接拿下球，第二次沿用盘面且保留第一次的记录', () => {
  const opening = model.startScaleGame(() => 0);
  const first = model.weighScale({ ...opening, draft: { left: [1, 2], right: [3, 4] } });
  assert.strictEqual(model.moveScaleBall(first, 1, 'left'), first);
  assert.strictEqual(model.moveScaleBall(first, 1, ''), first);
  const takenOff = model.moveScaleBall({ ...first, chosen: 1 }, 2, 'table');
  assert.deepEqual(takenOff.draft, { left: [1], right: [3, 4] });
  assert.equal(takenOff.chosen, null);
  const next = model.weighScale(takenOff);
  assert.deepEqual(next.rounds, [{ left: [1, 2], right: [3, 4] }, { left: [1], right: [3, 4] }]);
  assert.strictEqual(model.moveScaleBall(next, 1, 'table'), next);
  const guessed = model.submitScaleGuess(first, 1);
  assert.strictEqual(model.moveScaleBall(guessed, 1, 'table'), guessed);
});

test('切蛋糕按直线的实际交点分块，支持竖切、平行切和共点', () => {
  const cut = model.cakeCutFromDrag;
  const horizontal = cut([0.2, 0.4], [0.8, 0.4]);
  const vertical = cut([0.5, -0.1], [0.5, 1.1]);
  const diagonal = cut([0, 0.2], [1, 0.8]);
  assert.deepEqual(horizontal, [[0, 0.4], [1, 0.4]]);
  assert.deepEqual(vertical, [[0.5, 0], [0.5, 1]]);
  assert.deepEqual(cut([0.8, 0.4], [0.2, 0.4]), horizontal);
  assert.equal(cut([0.5, 0.4], [0.504, 0.4]), null);
  assert.equal(cut([-0.2, 0.4], [-0.1, 0.4]), null);
  assert.equal(cut([0, 0], [1, 0]), null);
  const general = model.cakeLayout([horizontal, vertical, diagonal]);
  assert.deepEqual(general.counts, [1, 2, 4, 7]);
  assert.deepEqual(model.cakeLayout([horizontal, cut([0, 0.6], [1, 0.6]), cut([0, 0.8], [1, 0.8])]).counts, [1, 2, 3, 4]);
  assert.deepEqual(model.cakeLayout([cut([0, 0.5], [1, 0.5]), vertical, cut([0, 0], [1, 1])]).counts, [1, 2, 4, 6]);
  assert.deepEqual(model.cakeLayout([horizontal, horizontal]).counts, [1, 2, 2]);
  const areas = general.pieces.map(points => points.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return sum + x * nextY - y * nextX;
  }, 0) / 2);
  assert.ok(areas.every(area => area > 0));
  assert.ok(Math.abs(areas.reduce((sum, area) => sum + area, 0) - 1) < 1e-9);
  const definition = demo('cake-three');
  const original = { params: definition.defaults, index: 2 };
  assert.ok(model.validSnapshot(definition, original));
  assert.ok(model.validSnapshot(definition, { ...original, cakeGame: { limit: 3, cuts: [horizontal, vertical, diagonal] } }));
  assert.equal(model.validSnapshot(definition, { ...original, cakeGame: { limit: 2, cuts: [horizontal, horizontal] } }), false);
  assert.equal(model.validSnapshot(definition, { ...original, cakeGame: { limit: 2, cuts: [[[0.1, 0.2], [0.9, 0.2]]] } }), false);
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

test('拿石子从 1 颗逐局递增，区分先手必败和可以重试的局面', () => {
  const definition = demo('stones-seven');
  const play = (game, selected) => model.playStoneRound({ ...game, selected });
  const advance = game => model.startStones({ ...game, total: model.stoneTrial(game).nextTotal }, game);
  const start = model.startStones();
  assert.equal(start.total, 1);
  assert.equal(start.limit, 2);
  assert.equal(model.stoneTrial(start), null);
  const one = play(start, [1]);
  assert.deepEqual(model.stoneTrial(one), { won: true, opening: 1, nextTotal: 2 });
  const two = play(advance(one), [1, 2]);
  assert.equal(model.stoneTrial(two).nextTotal, 3);
  const three = play(advance(two), [1]);
  assert.deepEqual(model.stoneTrial(three), { won: false, opening: 0, nextTotal: 4 });
  const four = advance(three);
  const results = { '2:1': true, '2:2': true, '2:3': false };
  assert.deepEqual(four.results, results);
  assert.equal(model.hasPlayedStoneTotal(four, 1), true);
  const failed = play(four, [1, 2]);
  assert.deepEqual(model.stoneTrial(failed), { won: false, opening: 1, nextTotal: null });
  const won = play(play(model.startStones(failed, failed), [1]), [2, 3]);
  assert.deepEqual(model.stoneTrial(won), { won: true, opening: 1, nextTotal: 5 });
  const otherLimit = model.startStones({ total: 4, limit: 3 }, won);
  assert.equal(model.hasPlayedStoneTotal(otherLimit, 1), false);
  const saved = JSON.parse(JSON.stringify(model.startStones({ total: 5, limit: 2 }, otherLimit)));
  const snapshot = { params: definition.defaults, index: 0, stoneGame: saved };
  assert.ok(model.validSnapshot(definition, snapshot));
  assert.deepEqual(saved.results, { ...results, '2:4': true });
  assert.equal(model.validSnapshot(definition, { ...snapshot, stoneGame: { ...saved, results: { '2:3': true } } }), false);
  const largest = play(model.startStones({ total: 30, limit: 30 }), Array.from({ length: 30 }, (_, index) => index + 1));
  assert.equal(model.stoneTrial(largest).nextTotal, null);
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
    ['animals-ten', /鸡有 6 只，兔有 4 只/], ['age-father-table', /2 年后/], ['spacing-seven', /30 米/],
    ['balance-candies', /6 颗/], ['sum-gap-candies-table', /8＋6＝14/], ['linked-cards', /50 张/],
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
