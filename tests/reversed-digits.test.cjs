const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

const window = {};
runInNewContext(readFileSync(join(__dirname, '../dist/exercises/grade-2/semester-1/math/reversed-digits-model.js'), 'utf8'), { window });
const { labels, startRound, getQuestion, independent, guidedStreak, hideStepsWhenReady, validData, upgradeRound } = window.ReversedDigits;

function finish(round) {
  for (const item of round.items) {
    item.work.stage = getQuestion(item.id).steps.length;
    item.work.draft = [];
  }
  round.current = round.items.length;
}

test('每轮六题都走相同的四步，本轮和上一轮的数字对不重复', () => {
  let seed = 71;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let previous;
  for (let i = 0; i < 256; i++) {
    const round = startRound(previous, false, random);
    const items = Array.from(round.items, item => getQuestion(item.id));
    const pairs = items.flatMap(item => Array.from(item.pairs, pair => pair.large));
    assert.equal(new Set(pairs).size, 6);
    for (const item of items) {
      assert.match(item.id, /^guided-\d+-v3$/);
      assert.equal(item.steps.length, 4);
      assert.equal(item.steps[1].answers.join(','), '10,1');
      assert.equal(item.steps[2].answers[1], 9);
      assert.ok(!previous?.items.some(earlier => earlier.id === item.id));
    }
    assert.equal(validData({ round, history: previous ? [previous] : [] }), true);
    finish(round);
    previous = round;
  }
});

test('生成的换位数、答案与倒推题的唯一解都成立', () => {
  for (const kind of Object.keys(labels)) {
    for (let a = 2; a <= 9; a++) {
      for (let b = 1; b < a; b++) {
        const id = `${kind}-${10 * a + b}`;
        const item = getQuestion(id);
        if (kind === 'next' && a > 7 || kind === 'same' && a > 8) {
          assert.equal(item, undefined);
          continue;
        }
        for (const pair of item.pairs) {
          assert.equal(String(pair.large), Array.from(String(pair.small)).reverse().join(''));
          assert.equal(pair.large - pair.small, pair.difference);
          assert.equal(pair.difference, pair.factor * 9);
        }
        if (kind === 'inverse') {
          const options = Array.from({ length: a - 1 }, (_, i) => i + 1);
          assert.deepEqual(options.filter(digit => (10 * a + digit) - (10 * digit + a) === item.pairs[0].difference), [b]);
          assert.equal(item.steps[0].answers[0], b);
        }
        if (kind === 'inverse-tens') {
          const options = Array.from({ length: 9 }, (_, i) => i + 1);
          assert.deepEqual(options.filter(digit => (10 * digit + b) - (10 * b + digit) === item.pairs[0].difference), [a]);
          assert.equal(item.steps[0].answers[0], a);
        }
        if (kind === 'next') assert.equal(item.pairs[2].difference, item.pairs[1].difference + 9);
        if (kind === 'same') assert.equal(item.pairs[1].difference, item.pairs[0].difference);
      }
    }
  }
});

test('复习时换数字重练订正过或用过提示的题，保留上一轮记录', () => {
  const previous = startRound(null, false, () => 0.5);
  previous.items[0].work.wrong.push(0);
  previous.items[5].work.hints.push(1);
  finish(previous);
  const round = startRound(previous, true, () => 0.5);
  assert.equal(round.items.length, 2);
  assert.ok(round.items.every(item => getQuestion(item.id).steps.length === 4));
  assert.ok(round.items.every(item => previous.items.every(earlier => item.id !== earlier.id)));
  assert.equal(independent(previous.items[0].work), false);
  assert.equal(independent(previous.items[5].work), false);
  assert.equal(validData(JSON.parse(JSON.stringify({ round, history: [previous] }))), true);
});

test('恢复校验拒绝跳题、重复题和无效草稿', () => {
  const round = startRound(null, false, () => 0.5);
  assert.equal(validData({ round: { ...round, current: 1 }, history: [] }), false);
  const items = Array.from(round.items);
  items[1] = items[0];
  assert.equal(validData({ round: { ...round, items }, history: [] }), false);
  round.items[0].work.draft[0] = '错误';
  assert.equal(validData({ round, history: [] }), false);
});

test('63 减 36 从数位差写成乘法，再求组数和每组的差', () => {
  const { steps } = getQuestion('guided-63-v3');
  assert.deepEqual(Array.from(steps[0].answers), [3, 3]);
  assert.equal(steps[1].formula, '3×□－3×□');
  assert.deepEqual(Array.from(steps[1].answers), [10, 1]);
  assert.equal(steps[1].solved, '3×10－3×1＝30－3');
  assert.equal(steps[2].formula, '□×(10－1)＝3×□');
  assert.deepEqual(Array.from(steps[2].answers), [3, 9]);
  assert.equal(steps[2].solved, '3×10－3×1＝3×(10－1)＝3×9');
  assert.deepEqual(Array.from(steps[3].answers), [27, 3]);
});

test('恢复旧版时接续未开始求差的题，保留已填答案和历史', () => {
  const round = startRound(null, false, () => 0.5);
  const item = round.items[0];
  const revisedId = item.id;
  item.id = revisedId.replace(/-v3$/, '');
  item.work.stage = 1;
  const completed = JSON.parse(JSON.stringify(round));
  finish(completed);
  const previous = { round, history: [completed] };
  assert.equal(validData(previous), true);
  const upgraded = upgradeRound(previous, '1.0');
  assert.equal(upgraded.round.items[0].id, revisedId);
  assert.equal(upgraded.round.items[0].work.stage, 1);
  assert.equal(upgraded.history[0].items[0].id, item.id);
  assert.equal(validData(upgraded), true);
  assert.deepEqual(upgradeRound(upgraded, '1.0'), upgraded);

  item.work.draft[0] = '27';
  const withDraft = upgradeRound(previous, '1.0');
  assert.equal(withDraft.round.items[0].id, item.id);
  assert.equal(withDraft.round.items[0].work.draft[0], '27');
  assert.equal(validData(withDraft), true);
});

test('从 1.1 续练时，按数位写乘法后可以进入分组步骤', () => {
  const round = startRound(null, false, () => 0.5);
  const item = round.items[0];
  const revisedId = item.id;
  item.id = revisedId.replace(/-v3$/, '-v2');
  item.work.stage = 2;
  item.work.wrong = [1];
  const before = { round, history: [] };
  assert.equal(validData(before), true);
  const after = upgradeRound(before, '1.1');
  assert.equal(after.round.items[0].id, revisedId);
  assert.equal(after.round.items[0].work.stage, 2);
  assert.deepEqual(after.round.items[0].work.wrong, [1]);
  assert.equal(validData(after), true);
});

test('升级刚开始的旧轮次时，用原题的目标数字对换成统一步骤', () => {
  const oldIds = ['guided-63-v3', 'difference-54', 'next-21', 'same-42', 'inverse-85', 'explain-97'];
  const items = oldIds.map(id => ({ id, work: {
    stage: 0, draft: getQuestion(id).steps[0].answers.map(() => ''), wrong: [], hints: []
  } }));
  const round = { items, current: 0, mode: 'full' };
  const previous = { round, history: [] };
  assert.equal(validData(previous), true);
  const converted = ['guided-63-v3', 'guided-54-v3', 'guided-41-v3', 'guided-53-v3', 'guided-85-v3', 'guided-97-v3'];
  const upgraded = upgradeRound(previous, '1.2');
  assert.deepEqual(upgraded.round.items.map(item => item.id), converted);
  assert.equal(validData(upgraded), true);

  round.current = 2;
  for (const item of round.items.slice(0, round.current)) {
    item.work.stage = getQuestion(item.id).steps.length;
    item.work.draft = [];
  }
  items[2].work.draft[0] = '10';
  const started = upgradeRound(previous, '1.2');
  assert.deepEqual(started.round.items.map(item => item.id), [...oldIds.slice(0, 3), ...converted.slice(3)]);
  assert.equal(started.round.items[2].work.draft[0], '10');
  assert.equal(validData(started), true);
});

test('有步骤题连续两次首次答对才隐藏步骤，订正会中断连对', () => {
  const round = startRound(null, false, () => 0.5);
  const state = { round, history: [] };
  const ids = Array.from(round.items, item => item.id);
  const submit = (index, result = {}) => {
    round.current = index;
    const item = round.items[index];
    Object.assign(item.work, { stage: 4, draft: [] }, result);
  };
  submit(0);
  assert.equal(guidedStreak(state), 1);
  submit(1, { wrong: [1] });
  assert.equal(guidedStreak(state), 0);
  submit(2, { hints: [0] });
  assert.equal(guidedStreak(state), 1);
  assert.equal(hideStepsWhenReady(state), state);
  submit(3);
  const hidden = hideStepsWhenReady(state);
  assert.equal(guidedStreak(hidden), 2);
  assert.deepEqual(Array.from(hidden.round.items.slice(0, 4), item => item.id), ids.slice(0, 4));
  assert.equal(hidden.round.items[4].id, ids[4].replace(/^guided-/, 'difference-').replace(/-v3$/, ''));
  assert.equal(hidden.round.items[5].id, ids[5].replace(/^guided-/, 'inverse-').replace(/-v3$/, ''));
  assert.equal(getQuestion(hidden.round.items[5].id).steps.length, 1);
  assert.equal(validData(hidden), true);
});

test('达标后混入两种倒推题，复习和下一轮仍隐藏步骤', () => {
  const original = startRound(null, false, () => 0.5);
  finish(original);
  const restored = JSON.parse(JSON.stringify({ round: original, history: [] }));
  assert.equal(guidedStreak(restored), 2);
  const fresh = hideStepsWhenReady({ round: startRound(restored.round, false, () => 0.5), history: [restored.round] });
  assert.deepEqual(Array.from(fresh.round.items, item => getQuestion(item.id).kind),
    ['difference', 'difference', 'difference', 'inverse-tens', 'difference', 'inverse']);
  fresh.round.items[0].work.wrong = [0];
  fresh.round.items[3].work.hints = [0];
  finish(fresh.round);
  const review = hideStepsWhenReady({ round: startRound(fresh.round, true, () => 0.5), history: [restored.round, fresh.round] });
  assert.deepEqual(Array.from(review.round.items, item => getQuestion(item.id).kind), ['difference', 'inverse-tens']);
  assert.equal(guidedStreak(review), 2);
  assert.equal(validData(review), true);
});
