const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/math/';
const bank = require(folder + 'math-assessment-bank.js');
const model = require(folder + 'math-assessment-model.js');
const review = require(folder + 'math-question-review.js');
const seat = require(folder + 'math-seat-review.js');

const now = '2026-12-10T00:00:00.000Z';
const options = { random: () => .61, now };
const roundTrip = value => JSON.parse(JSON.stringify(value));
const correct = question => question.fields.map(field => String(field.expected));
const wrong = question => question.fields.map(field => field.options ? field.options.find(option => option !== field.expected) :
  field.expected === 0 ? '1' : '0');
const sample = (type, variant, position = options.random()) => variant.seat ?
  bank.seating.generate(variant.seat, { relation: variant.relation, random: () => position }) :
  bank.variants.generate(type.id, { form: variant.form, random: () => position });

function answer(trial, id, pick, source = 'local') {
  const step = review.available(trial).find(candidate => candidate.id === id);
  assert.ok(step, id);
  assert.ok(review.select(trial, id, source));
  pick(step).forEach((value, index) => assert.ok(review.update(trial, index, value)));
  assert.ok(review.complete(trial));
}

test('覆盖所有题型和问法，每道题至少有一条可判分的专项追问', () => {
  assert.deepEqual(new Set(review.registeredTypes), new Set(bank.streamTypes.map(type => type.id)));
  const check = question => {
    const isSeating = Boolean(question.scenario);
    const protocol = isSeating ? seat : review;
    const original = wrong(question);
    const trial = protocol.startForQuestion(question.id, isSeating ? original[0] : original, now);
    const checks = protocol.stepsFor(trial).filter(step => step.id !== 'retry');
    assert.ok(checks.length > 0, question.id);
    assert.equal(new Set(checks.map(step => step.id)).size, checks.length, question.id);
    for (const step of checks) {
      assert.ok(step.prompt && step.title && step.fields.length, question.id);
      for (const field of step.fields) {
        if (field.options) assert.ok(field.options.length >= 2 && field.options.includes(field.expected), question.id);
        else assert.ok(Number.isInteger(field.expected) && field.expected >= 0 && field.expected <= 999, question.id);
      }
    }
  };
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      for (const position of [0, .25, .71, .999]) check(sample(type, variant, position));
    }
    for (const id of type.ids) check(bank.getQuestion(id));
  }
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
    assert.ok(review.finish(records, now));
    const stored = roundTrip(state);
    assert.ok(model.validData(stored), type.id);
    const request = model.adaptiveRequest(stored.draft, [], options);
    assert.equal(request.answers[0].status, 'wrong');
    assert.equal(request.answers[0].review.code, firstStep.id);
    assert.equal(request.answers[0].review.status, 'observed');
    assert.deepEqual(records.history[0].original, wrong(question));
    assert.equal(model.practiceContext(stored).total.wrong, 1);
    assert.ok(model.applyAdaptivePlan(stored.draft, request, undefined));
  }
});

test('同一组参数把最少盒数的错误区分到乘法、处理剩余或证据不足', () => {
  const question = bank.getQuestion('minimum-needed:param-v1:all-with-extra:5-5-2-0');
  for (const [expected, multiply, roundUp] of [
    ['full-groups', ['20'], null], ['round-up', ['25'], ['不需要']], ['needs-retest', ['25'], ['需要']]
  ]) {
    const records = review.empty();
    const trial = records.current = review.startForQuestion(question.id, ['5'], now);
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

test('前 23 面彩旗分组、整组红旗、剩余红旗和合计可分别归因', () => {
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

test('读尺子可以先查任一端，读数都对再判断是否会相减', () => {
  const records = review.empty();
  const trial = records.current = review.startForQuestion('ruler:param-v1:offset-mark:3-9', ['9'], now);
  assert.deepEqual(review.available(trial).map(step => step.id), ['ruler-start', 'ruler-end']);
  assert.equal(review.select(trial, 'ruler-subtraction', 'agent'), false);
  answer(trial, 'ruler-end', correct, 'agent');
  answer(trial, 'ruler-start', correct);
  answer(trial, 'ruler-subtraction', () => ['只读右端刻度']);
  assert.ok(review.finish(records, now));
  assert.equal(trial.finding.code, 'ruler-subtraction');
  assert.ok(review.validData(roundTrip(records)));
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
  answer(records.current, 'regrouping', wrong);
  assert.ok(review.finish(records, now));
  assert.ok(model.archiveStream(state, now));
  const restored = roundTrip(state);
  assert.ok(model.validData(restored));
  assert.equal(restored.draft.questionIds[0], source.ids[30]);
  const { recent } = model.practiceContext(restored);
  assert.equal(recent.at(-1).review.code, 'regrouping');
  assert.equal(recent.at(-1).status, 'wrong');
  assert.equal(model.adaptiveRequest(restored.draft, restored.history, options).recentAnswers.at(-1).review.code, 'regrouping');
});
