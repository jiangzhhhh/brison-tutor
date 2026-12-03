const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const folder = join(__dirname, '../dist/exercises/grade-2/semester-1/math');
const window = {};
runInNewContext(readFileSync(join(folder, 'math-patterns-bank.js'), 'utf8'), { window });
const groups = window.MathPatternsBank;
const questions = new Map(groups.flatMap(group => group.questions.map(question => [question.id, question])));
const model = require(join(folder, 'math-patterns-model.js')).createStreak(groups);
const first = () => 0;
const last = () => 0.999;
const fresh = random => model.start({ round: null, history: [] }, 10, random);

function finish(round, wrongSteps = []) {
  const work = { confirmed: questions.get(round.questionId).steps.length, draft: {}, wrongSteps };
  const result = model.commit({ ...round, work }, 20);
  assert.ok(result);
  return result;
}

test('八类各有十道变式，两道原题留在分类练习', () => {
  assert.equal(groups.length, 8);
  assert.equal(questions.size, 82);
  assert.equal([...questions.values()].filter(question => question.original).length, 2);
  for (const group of groups) assert.equal(group.questions.filter(question => !question.original).length, 10);
  assert.notEqual(fresh(first).round.questionId, fresh(last).round.questionId);
  for (const random of [first, last]) assert.equal(Boolean(questions.get(fresh(random).round.questionId).original), false);
});

test('同类答错归零，连对两题后退出本轮抽题', () => {
  let { round } = fresh(first);
  round = finish(round);
  assert.equal(model.countMastered(round), 0);
  round = finish(model.advance(round, first), [0]);
  assert.equal(model.countMastered(round), 0);
  round = finish(model.advance(round, first));
  assert.equal(model.countMastered(round), 0);
  round = finish(model.advance(round, first));
  assert.equal(model.countMastered(round), 1);
  assert.equal(new Set(round.results.map(result => result.questionId)).size, 4);
  assert.equal(groups[0].questions.some(question => question.id === model.advance(round, first).questionId), false);
});

test('优先抽未见过的变式，题目用完后仍可继续并换题', () => {
  let { round } = fresh(first);
  for (let i = 0; i < 10; i++) {
    const current = round.questionId;
    round = model.advance(finish(round, [0]), first);
    assert.notEqual(round.questionId, current);
  }
  assert.equal(new Set(round.results.map(result => result.questionId)).size, 10);
  assert.ok(round.results.some(result => result.questionId === round.questionId));
  assert.equal(model.validData({ round, history: [] }), true);
});

test('恢复步骤草稿和反馈，拒绝无效题号与歪曲的通关结果', () => {
  const data = fresh(first);
  data.round.work = { confirmed: 1, draft: { 0: '7' }, wrongSteps: [0] };
  assert.equal(model.validData(JSON.parse(JSON.stringify(data))), true);
  const corrupt = structuredClone(data);
  corrupt.round.questionId = 'near-ten-review';
  assert.equal(model.validData(corrupt), false);
  data.round = finish(data.round, [0]);
  assert.equal(model.validData(JSON.parse(JSON.stringify(data))), true);
  data.round.completedAt = 20;
  assert.equal(model.validData(data), false);
});

test('正确完成八类后通关，重开保留旧轮且重置本轮', () => {
  const data = fresh(first);
  assert.equal(model.start(data, 11, first), null);
  for (let i = 0; i < 16; i++) {
    data.round = finish(data.round);
    if (i < 15) {
      assert.equal(data.round.completedAt, null);
      data.round = model.advance(data.round, first);
    }
  }
  assert.equal(data.round.completedAt, 20);
  assert.equal(model.countMastered(data.round), 8);
  assert.equal(model.advance(data.round, first), null);
  assert.equal(model.validData(data), true);
  const next = model.start(data, 30, last);
  assert.equal(next.history.length, 1);
  assert.equal(next.history[0].results.length, 16);
  assert.equal(next.round.results.length, 0);
  assert.equal(model.validData(next), true);
});
