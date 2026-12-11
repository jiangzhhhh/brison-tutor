const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const folder = join(__dirname, '../dist/exercises/grade-2/semester-1/math');
const window = {};
runInNewContext(readFileSync(join(folder, 'math-practice-constraints.js'), 'utf8'), { window });
runInNewContext(readFileSync(join(folder, 'math-thinking-bank.js'), 'utf8'), { window });
const groups = window.MathThinkingBank;
const previousGroups = window.MathThinkingBankV1;
const expandedGroups = window.MathThinkingBankV2;
const questions = new Map(groups.flatMap(group => group.questions.map(question => [question.id, question])));
const { createStreak, createUpgradedStreak, validWork } = require(join(folder, 'math-thinking-model.js'));

test('15 类都有例题和十道变式，旧题保持原样，题目 ID 和分步答案有效', () => {
  assert.equal(groups.length, 15);
  assert.equal(new Set(groups.map(group => group.id)).size, groups.length);
  assert.equal(questions.size, 165);
  assert.equal(new Set([...questions.values()].map(question => question.title)).size, questions.size);
  assert.equal(previousGroups.length, groups.length);
  assert.ok(previousGroups.every(group => group.questions.length === 4));
  for (const previous of previousGroups) {
    const expanded = expandedGroups.find(group => group.id === previous.id);
    assert.deepEqual(expanded.questions.slice(0, previous.questions.length), previous.questions);
  }
  for (const group of groups) {
    assert.equal(group.questions.length, 11);
    assert.equal(group.questions.filter(question => question.original).length, 1);
    for (const question of group.questions) {
      assert.ok(question.prompt && question.explanation && question.steps.length);
      for (const step of question.steps) {
        assert.equal(step.expression.split('□').length - 1, step.answers.length);
        assert.ok(step.answers.every(answer => Number.isInteger(answer) && answer >= 0 && answer <= 999));
        if (step.choices) assert.ok(step.answers.length === 1 && step.answers[0] < step.choices.length);
      }
    }
  }
});

test('旧闯关允许保留合法的重复抽题，换新一轮后才扩充抽题范围', () => {
  const legacy = createStreak(previousGroups);
  const expanded = createUpgradedStreak(expandedGroups, previousGroups, '1.1');
  const first = () => 0;
  const last = () => 0.999;
  let { round } = legacy.start({ round: null, history: [] }, 10, first);

  function finish(engine, current, wrongSteps = []) {
    const question = expandedGroups.flatMap(group => group.questions).find(item => item.id === current.questionId);
    const work = { confirmed: question.steps.length, draft: {}, wrongSteps };
    return engine.commit({ ...current, work }, 20);
  }

  for (let index = 0; index < 3; index++) round = legacy.advance(finish(legacy, round, [0]), first);
  assert.equal(round.questionId, round.results[0].questionId);
  round.work.draft[0] = '4';
  const record = { round, history: [] };
  assert.ok(expanded.validPrevious(record));
  assert.ok(expanded.validData(JSON.parse(JSON.stringify(record))));
  assert.equal(expanded.start(record, 21, last), null);
  assert.equal(expanded.validData({ ...record, round: { ...round, bankVersion: '1.1' } }), false);
  for (let index = 0; index < 30; index++) {
    round = finish(expanded, round);
    if (index < 29) round = expanded.advance(round, first);
  }
  const next = expanded.start({ round, history: [] }, 30, last);
  assert.equal(next.history[0].results.length, 33);
  assert.equal(next.round.questionId, 'linked-fold-after-change');
  assert.equal(next.round.bankVersion, '1.1');
  assert.ok(expanded.validData(next));
  assert.equal(expanded.validPrevious(next), false);
});

test('选择题的草稿可恢复，并拒绝越界选项', () => {
  const { steps } = questions.get('labels-fruit-boxes');
  const state = { confirmed: 0, draft: { 0: '2' }, wrongSteps: [] };
  assert.equal(validWork(state, steps), true);
  assert.equal(validWork({ ...state, draft: { 0: '3' } }, steps), false);
  assert.equal(validWork({ ...state, draft: { 0: '02' } }, steps), false);
});

test('数学思维旧闯关继续使用原题和记录，下一题遵守二上除法约束', () => {
  const legacy = createStreak(expandedGroups);
  const upgraded = createUpgradedStreak(groups, previousGroups, '1.2', { previousBankVersion: '1.1', expandedGroups });
  const ageGroup = (groups.findIndex(group => group.id === 'age') + .5) / groups.length;
  const draws = [ageGroup, 0];
  const { round } = legacy.start({ round: null, history: [] }, 10, () => draws.shift());
  assert.equal(round.questionId, 'age-double');
  round.bankVersion = '1.1';
  round.work = { confirmed: 3, draft: {}, wrongSteps: [1] };
  const submitted = upgraded.commit(round, 20);
  assert.ok(upgraded.validData({ round: submitted, history: [] }));
  assert.equal(submitted.results[0].questionId, 'age-double');
  draws.push(ageGroup, 0);
  const next = upgraded.advance(submitted, () => draws.shift());
  assert.ok(upgraded.validData({ round: next, history: [] }));
  assert.match(next.questionId, /^age-.+-table$/);
  assert.ok(window.MathPracticeConstraints.allowsQuestion(questions.get(next.questionId)));
});

test('随机闯关只抽变式，每类连续答对两道不同题后通关', () => {
  const model = createStreak(groups);
  const random = () => 0;
  let { round } = model.start({ round: null, history: [] }, 10, random);
  for (let index = 0; index < 30; index++) {
    const question = questions.get(round.questionId);
    assert.equal(Boolean(question.original), false);
    assert.equal(round.results.some(result => result.questionId === question.id), false);
    round = model.commit({ ...round, work: { confirmed: question.steps.length, draft: {}, wrongSteps: [] } }, 20 + index);
    assert.ok(model.validData({ round, history: [] }));
    if (index < 29) round = model.advance(round, random);
  }
  assert.equal(model.countMastered(round), 15);
  assert.equal(round.completedAt, 49);
  assert.equal(model.start({ round, history: [] }, 50, random).history.length, 1);
});
