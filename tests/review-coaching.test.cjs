const test = require('node:test');
const assert = require('node:assert/strict');

const C = require('../dist/review-coaching.js');
const math = '../dist/exercises/grade-2/semester-1/math/';
const chinese = '../dist/exercises/grade-2/semester-1/chinese/';
const bank = require(math + 'math-assessment-bank.js');
const model = require(math + 'math-assessment-model.js');
const review = require(math + 'math-question-review.js');
const seat = require(math + 'math-seat-review.js');
const mathHints = require(math + 'math-review-guidance.js').hints;
const zh = require(chinese + 'diagnostic-model.js');
const flow = require(chinese + 'diagnostic-flow.js');
const chineseReview = require(chinese + 'diagnostic-review.js');
const chineseHints = require(chinese + 'diagnostic-guidance.js').hints;

const now = '2026-12-10T00:00:00Z';
const copy = value => JSON.parse(JSON.stringify(value));
const correctMath = step => step.fields.map(field => String(field.expected));
const wrongMath = step => step.fields.map(field => field.options ? field.options.find(value => value !== field.expected) :
  field.expected ? '0' : '1');
const wrongChinese = step => step.kind === 'order' ? [...step.options].reverse() : step.options ?
  step.options.find(value => value !== step.correct) : '另外一词';
const correctChinese = step => step.kind === 'order' ? [...step.options] : step.correct;

function mathStep(protocol, trial, makeAnswer) {
  const step = protocol.available(trial)[0];
  assert.ok(protocol.select(trial, step.id, 'local'));
  makeAnswer(step).forEach((value, index) => assert.ok(protocol.update(trial, index, value)));
  assert.ok(protocol.complete(trial));
  return step;
}

function chineseStep(item, makeAnswer) {
  const step = chineseReview.pickStep(item);
  assert.ok(chineseReview.choose(item, step.id, 'local'));
  assert.ok(chineseReview.update(item, makeAnswer(step)));
  assert.ok(chineseReview.confirm(item));
}

test('所有数学题型和问法可在某一步失误后生成可完成的提示练习', () => {
  assert.deepEqual(new Set(Object.keys(mathHints)), new Set(bank.streamTypes.map(type => type.id)));
  for (const type of bank.streamTypes) for (const variant of bank.formsFor(type.id)) {
    const random = () => .38;
    const q = variant.seat ? bank.seating.generate(variant.seat, { relation: variant.relation, random }) :
      bank.variants.generate(type.id, { form: variant.form, random });
    const protocol = variant.seat ? seat : review;
    const original = wrongMath(q);
    const trial = protocol.startForQuestion(q.id, variant.seat ? original[0] : original, now);
    if (review.isFlagRoadTrial(trial)) {
      for (const step of review.stepsFor(trial).filter(item => item.flagRoadExample)) {
        assert.equal(mathStep(protocol, trial, correctMath).id, step.id);
      }
    }
    if (review.isPaperAngleTrial(trial)) while (review.moveWalkthrough(trial, 1)) {}
    const first = mathStep(protocol, trial, wrongMath);
    if (review.isAgeTrial(trial)) {
      assert.ok(first.hint && first.expression, q.id);
      assert.equal(protocol.available(trial)[0].id, first.id, q.id);
      while (!protocol.evaluate(trial)) mathStep(protocol, trial, correctMath);
      const completed = { current: trial, history: [] };
      assert.ok(protocol.finish(completed, now));
      assert.ok(protocol.validData(copy(completed)), q.id);
      continue;
    }
    while (!protocol.evaluate(trial)) mathStep(protocol, trial, correctMath);
    while (protocol.moveWalkthrough?.(trial, 1)) {}
    const plan = protocol.coachingFor(trial);
    if (review.isDigitCardsTrial(trial) || q.typeId === 'calculation-recovery') {
      assert.equal(plan, null, q.id);
      const completed = { current: trial, history: [] };
      assert.ok(protocol.finish(completed, now), q.id);
      assert.equal(completed.history[0].finding.stepId, first.id, q.id);
      assert.ok(protocol.validData(copy(completed)), q.id);
      continue;
    }
    assert.ok(plan?.hint && plan.step.fields.length, q.id);
    const guided = trial.coaching = C.start(plan);
    assert.ok(C.update(guided, plan, correctMath(plan.step)));
    assert.ok(C.submit(guided, plan));
    assert.equal(guided.result.correct, true, q.id);
    assert.ok(protocol.validData(copy({ current: trial, history: [] })), q.id);
    assert.equal(Boolean(protocol.finish({ current: trial, history: [] }, now)), false, q.id);
    assert.ok(C.proceed(guided));
    const completed = { current: trial, history: [] };
    protocol.finish(completed, now);
    assert.equal(completed.history.length, 1, q.id);
    assert.deepEqual(completed.history[0].original, variant.seat ? original[0] : original);
    assert.ok(completed.history[0].attempts.find(attempt => attempt.stepId === first.id).correct.includes(false));
    assert.ok(protocol.validData(copy(completed)), q.id);
  }
});

test('32 类语文题型与全部参数组合，失误后可提交提示练习并保留诊断', () => {
  assert.deepEqual(new Set(Object.keys(chineseHints)), new Set(flow.types.map(type => type.id)));
  for (const type of flow.types) for (const form of zh.variants.formsFor(type.id)) for (const id of form.ids) {
    const q = zh.getQuestion(id);
    const state = flow.empty();
    state.current = { id, options: q.options ?? [], answer: q.kind === 'open' ? true : wrongChinese(q), review: null };
    const item = flow.submit(state, now);
    if (q.kind === 'open') assert.ok(flow.evaluate(state, item, q.rubric.map(() => false)));
    chineseStep(item, wrongChinese);
    const observed = copy(item.diagnostic.finding);
    const plan = chineseReview.coachingFor(item);
    assert.ok(plan?.hint && plan.step.options.length >= 2, id);
    const guided = item.diagnostic.coaching = C.start(plan);
    assert.ok(C.update(guided, plan, correctChinese(plan.step)));
    assert.ok(flow.validState(copy(state)), id);
    assert.ok(C.submit(guided, plan));
    assert.equal(flow.next(state), false, id);
    assert.ok(C.proceed(guided));
    assert.ok(flow.validState(copy(state)), id);
    assert.deepEqual(item.diagnostic.finding, observed);
    assert.equal(flow.report(state).total.wrong, 1);
    assert.deepEqual(flow.observations(state)[0].assisted, { correct: true });
  }
});

test('旧版彩旗题只引导填错的格子，提示后结果与独立作答分开', () => {
  const id = 'cycle-position:param-v1:count-through-position:5-3-0';
  const state = model.emptyState();
  state.draft = model.startStream(null, [], { now, random: () => .5 });
  const round = state.draft;
  round.questionIds = [id];
  round.answers = { [id]: ['10'] };
  assert.ok(model.confirmAdaptive(round));
  const records = model.pendingReview(round);
  records.current.version = 3;
  const trial = records.current;
  mathStep(review, trial, () => ['5', '2']);
  const plan = review.coachingFor(trial);
  assert.deepEqual(plan.step.fields.map(field => field.label), ['剩余旗数']);
  const guided = trial.coaching = C.start(plan);
  assert.ok(C.update(guided, plan, ['3']));
  assert.ok(C.submit(guided, plan));
  const restored = copy(state);
  assert.ok(model.validData(restored));
  assert.ok(C.proceed(guided));
  assert.ok(review.finish(records, now));
  const request = model.adaptiveRequest(round, [], { random: () => .5 });
  assert.equal(request.answers[0].review.code, 'flag-groups');
  assert.equal(request.answers[0].status, 'wrong');
  assert.deepEqual(request.answers[0].assisted, { correct: true });
  assert.equal(model.practiceContext(state).total.correct, 0);
});

test('纸笔留言格式的诊断和辅导分开，未观测到纸面时只记录孩子已改', () => {
  const id = 'zh1:note:compose:return-yu-early';
  const state = flow.empty();
  state.current = { id, options: [], answer: true, review: null };
  const item = flow.submit(state, now);
  assert.ok(flow.evaluate(state, item, [true, true, true, false]));
  assert.equal(chineseReview.pickStep(item).id, 'note-layout');
  chineseStep(item, correctChinese);
  assert.equal(item.diagnostic.finding.status, 'unresolved');
  const plan = chineseReview.coachingFor(item);
  assert.equal(plan.step.kind, 'paper');
  const guided = item.diagnostic.coaching = C.start(plan);
  assert.ok(C.submit(guided, plan));
  assert.ok(C.proceed(guided));
  assert.equal(guided.result.correct, null);
  assert.equal(flow.status(item), 'partial');
  assert.ok(flow.validState(copy(state)));
  state.records[0].diagnostic.coaching.result.correct = true;
  assert.equal(flow.validState(state), false);
});

test('语文旧版追问继续用原版规则，保留已答与草稿', () => {
  const item = { id: 'zh1:note:compose:return-yu-early', answer: true, review: [true, true, true, false],
    diagnostic: { version: 1, attempts: [], selection: { id: 'note-purpose', source: 'local' },
      draft: '故事书已经放在老师桌上', finding: null } };
  assert.ok(chineseReview.valid(item));
  assert.equal(chineseReview.pickStep(item).id, 'note-purpose');
  assert.ok(chineseReview.confirm(item));
  assert.ok(chineseReview.valid(item));
});
