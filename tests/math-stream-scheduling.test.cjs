const test = require('node:test');
const assert = require('node:assert/strict');
const { coverageHistory } = require('./math-sampling-helpers.cjs');
const bank = require('../dist/exercises/grade-2/semester-1/math/math-assessment-bank.js');
const model = require('../dist/exercises/grade-2/semester-1/math/math-assessment-model.js');

const now = '2026-12-26T00:00:00.000Z';
const recent = '2026-12-25T23:00:00.000Z';
const paddingAt = '2026-12-25T23:30:00.000Z';
const overdue = '2026-12-10T00:00:00.000Z';
const options = { now, random: () => .7 };

function priorityHistory(target, missingForm) {
  const old = missingForm ? coverageHistory(overdue, (type, variant) =>
    type.id === target.id && variant.form !== missingForm) : [];
  const covered = coverageHistory(recent, type => type.id !== target.id);
  const history = [...old, ...covered];
  const shown = history.reduce((count, batch) => count + batch.current, 0);
  if ((shown + 1) % 5 === 0) {
    // 对齐至优先位，用非目标题型保持间隔，避免随机位影响断言。
    const paddingType = bank.streamTypes.find(type => type.id !== target.id);
    history.push(...coverageHistory(paddingAt, (type, variant) =>
      type.id === paddingType.id && variant === bank.formsFor(type.id)[0]));
  }
  assert.ok(model.validData({ ...model.emptyState(), history }));
  return history;
}

function priorityQuestion(history) {
  const draft = model.startStream(null, history, options);
  const id = draft.questionIds[draft.current];
  assert.ok(bank.allowsQuestion(bank.getQuestion(id)), '综合入口应排入一道合规题');
  assert.ok(!draft.adaptive.randomQuestions?.includes(id), '断言应走优先位');
  return bank.getQuestion(id);
}

test('综合练习逐类优先安排没有独立作答的题型', async t => {
  for (const type of bank.streamTypes) {
    await t.test(`${type.title}（${type.id}）`, () => {
      const question = priorityQuestion(priorityHistory(type));
      assert.equal(question.typeId, type.id);
    });
  }
});

test('综合练习逐问法优先补该题型唯一没有独立作答的问法', async t => {
  for (const type of bank.streamTypes) {
    for (const { form, label } of bank.formsFor(type.id)) {
      await t.test(`${type.title} / ${label}（${type.id}/${form}）`, () => {
        const question = priorityQuestion(priorityHistory(type, form));
        assert.equal(question.typeId, type.id);
        assert.equal(bank.describeForm(question).form, form);
      });
    }
  }
});

function evidence(attempted, wrong) {
  return { shown: 100, attempted, correct: attempted - wrong, weightedWrong: wrong, weightedWrongSquares: wrong,
    latest: 'correct', lastAttempt: Date.parse(recent) };
}

function chooseWithEvidence({ forms, sufficient }) {
  const round = model.startStream(null, [], options);
  round.questionIds = [];
  const request = model.adaptiveRequest(round, [], options);
  const keys = forms ? ['carry:exact-ten', 'carry:over-ten'] : ['carry:exact-ten', 'borrow:zero-ones'];
  request.candidates = keys.map(key => request.candidates.find(item => {
    const question = bank.getQuestion(item.id);
    return `${question.typeId}:${bank.describeForm(question).form}` === key;
  }));
  assert.ok(request.candidates.every(Boolean));
  request.slots = 1;

  // 缩小到同档的两个候选。只改变独立作答的证据量，平滑错答均值仍为 0.5 和 0.4。
  const first = sufficient ? evidence(98, 49) : evidence(2, 1);
  const second = sufficient ? evidence(98, 39) : evidence(3, 1);
  if (forms) {
    request.schedule.types.set('carry', evidence(6, 2));
    request.schedule.forms.set(keys[0], first);
    request.schedule.forms.set(keys[1], second);
  } else {
    request.schedule.types.set('carry', first);
    request.schedule.types.set('borrow', second);
    for (const key of keys) request.schedule.forms.set(key, evidence(2, 1));
  }

  assert.ok(model.applyAdaptivePlan(round, request));
  const selected = request.candidates.findIndex(candidate => candidate.id === round.questionIds[0]);
  assert.notEqual(selected, -1, '应选入两个候选之一');
  return keys[selected];
}

for (const [label, forms] of [['题型', false], ['问法', true]]) {
  test(`自适应温度会改变同档${label}的实际选题`, () => {
    assert.equal(chooseWithEvidence({ forms, sufficient: false }), forms ? 'carry:over-ten' : 'borrow:zero-ones');
    assert.equal(chooseWithEvidence({ forms, sufficient: true }), 'carry:exact-ten');
  });
}

test('龙岗卷五类问法齐备时，综合练习按原卷分值选板块', () => {
  const sources = require('../dist/exercises/grade-2/semester-1/math/math-assessment-sources.js');
  const counts = [0,0,0,0,0];
  const base = model.startStream(null, [], options);
  base.questionIds = [];
  const request = model.adaptiveRequest(base, [], options);
  request.slots = 1;
  for(let i=0;i<100;i++){
    const round = structuredClone(base);
    request.schedule.random = () => (i+.5)/100;
    assert.ok(model.applyAdaptivePlan(round,request));
    const q = bank.getQuestion(round.questionIds[0]);
    const section = sources.longgang.findIndex(group=>group.forms.has(bank.describeForm(q).form));
    assert.ok(section>=0,q.id);
    counts[section]++;
  }
  assert.deepEqual(counts,[32,14,18,11,25]);
});
