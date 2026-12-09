const test = require('node:test');
const assert = require('node:assert/strict');
const bank = require('../dist/exercises/grade-2/semester-1/math/math-assessment-bank.js');
const model = require('../dist/exercises/grade-2/semester-1/math/math-assessment-model.js');

const start = '2026-12-09T00:00:00Z';
const end = '2026-12-09T00:20:00Z';
const options = { random: () => .6, now: start };
const correct = id => bank.getQuestion(id).fields.map(field => String(field.expected));

function finish(state, answers) {
  state.draft.answers = answers;
  return model.submit(state, end);
}

test('智能测验锁定已看到的题，用最新作答替换缓冲区，并先保存总结再交卷', () => {
  const state = model.emptyState();
  const round = state.draft = model.startRound('adaptive', [], options);
  const request = () => model.adaptiveRequest(round, state.history, options);
  const confirm = () => {
    const id = round.questionIds[round.current];
    round.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(round));
    return id;
  };
  const initial = request();
  assert.equal(initial.answers.length, 0);
  assert.equal(initial.slots, 3);
  assert.ok(model.validData(state));
  const first = confirm();
  const second = round.questionIds[round.current];
  assert.equal(model.applyAdaptivePlan(round, initial, { action: 'continue', ids: initial.buffer }), false);
  const afterFirst = request();
  const newBuffer = afterFirst.candidates.filter(item => !afterFirst.buffer.includes(item.id)).slice(0, 3).map(item => item.id);
  assert.ok(model.applyAdaptivePlan(round, afterFirst, { action: 'continue', ids: newBuffer }));
  assert.deepEqual(round.questionIds, [first, second, ...newBuffer]);
  assert.equal(confirm(), second);
  const third = round.questionIds[round.current];
  assert.ok(model.applyAdaptivePlan(round, request(), { action: 'stop', ids: [] }));
  assert.deepEqual(round.questionIds, [first, second, third]);
  assert.equal(model.finishAdaptive(state, null), null);
  assert.equal(confirm(), third);
  assert.ok(model.validData(state));
  const summary = { overview: '先检查不同问法。', findings: [{ ids: [third], observation: '答对一道。', practice: '换情境复测。' }] };
  assert.equal(model.finishAdaptive(state, summary, end), 0);
  assert.equal(state.draft, null);
  assert.deepEqual(state.history[0].adaptive.summary, { source: 'agent', ...summary });
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('智能测验用完缓冲后可本地补题，错误决策不生效，到上限仍有可回看的总结', () => {
  const state = model.emptyState();
  const round = state.draft = model.startRound('adaptive', [], options);
  const request = () => model.adaptiveRequest(round, [], options);
  assert.ok(model.applyAdaptivePlan(round, request(), { action: 'stop', ids: [] }));
  assert.equal(round.adaptive.stop, null);
  for (let index = 0; index < model.adaptiveLimit; index++) {
    const id = round.questionIds[round.current];
    round.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(round));
    if (!round.adaptive.stop && round.current === round.questionIds.length) {
      assert.ok(model.validData(state));
      assert.ok(model.applyAdaptivePlan(round, request(), { action: 'continue', ids: ['unknown'] }));
      assert.equal(round.adaptive.source, 'local');
    }
  }
  assert.equal(round.adaptive.stop, 'limit');
  assert.equal(new Set(round.questionIds).size, model.adaptiveLimit);
  const invalid = { overview: '假证据', findings: [{ ids: ['unknown'], observation: '答对。', practice: '练习。' }] };
  assert.equal(model.finishAdaptive(state, invalid, end), 0);
  assert.equal(state.history[0].adaptive.summary.source, 'local');
  assert.ok(model.validData(state));
});

test('完整摸底覆盖全部题型，按板块保留迁移题位并优先抽未见题', () => {
  const state = model.emptyState();
  state.draft = model.startRound('full', state.history, options);
  const first = state.draft.questionIds;
  assert.equal(first.length, 60);
  assert.equal(new Set(first).size, first.length);
  const byGroup = {};
  const byId = new Map(bank.types.map(type => [type.id, type.group]));
  for (const id of first) {
    const question = bank.getQuestion(id);
    const group = byId.get(question.typeId);
    byGroup[group] ??= [0, 0];
    byGroup[group][question.transfer ? 1 : 0]++;
  }
  assert.deepEqual(byGroup, {
    计算: [10, 2], 解决问题: [14, 8], 测量与图形: [9, 3], 认识时间: [4, 2], 搭配与观察: [5, 3]
  });
  assert.equal(new Set(first.map(id => bank.getQuestion(id).typeId)).size, bank.types.length);
  const enough = first.map(bank.getQuestion).filter(question => question.typeId === 'enough' && question.transfer);
  assert.equal(new Set(enough.map(question => question.form)).size, 2);
  finish(state, Object.fromEntries(first.map(id => [id, correct(id)])));
  const second = model.startRound('full', state.history, options);
  assert.equal(first.filter(id => second.questionIds.includes(id)).length, 0);
  assert.equal(model.summarize(state.history[0]).firstForms.total, 18);
  const fresh = model.summarize(second, state.history).firstForms.total;
  assert.ok(fresh > 0 && fresh < 18);
});

test('答错与未答完单独统计，提交后可按实际作答回看', () => {
  const state = model.emptyState();
  const full = model.startRound('full', [], options);
  state.draft = full;
  const [first, second] = full.questionIds;
  const additional = full.questionIds.find(id => bank.getQuestion(id).fields.length > 1);
  const all = { [first]: correct(first), [second]: correct(second) };
  all[second][0] = bank.getQuestion(second).fields[0].options
    ?.find(value => value !== all[second][0]) ?? String(Number(all[second][0]) + 1);
  full.answers = all;
  assert.equal(finish(state, all), 0);
  assert.equal(state.draft, null);
  assert.equal(state.history[0].finishedAt, end);
  assert.deepEqual(model.summarize(state.history[0]).total, { correct: 1, wrong: 1, blank: 58, total: 60 });
  const question = bank.getQuestion(additional);
  const partial = correct(additional);
  partial[partial.length - 1] = '';
  assert.equal(model.grade(question, partial), 'blank');
  const numeric = bank.getQuestion(bank.types.find(type => type.id === 'quotient').ids[0]);
  assert.equal(model.grade(numeric, ['０２']), 'correct');
  assert.equal(model.grade(numeric, ['2e0']), 'wrong');
});

test('掌握需要跨轮和迁移证据，真实错题加量并使掌握重新进入复测', () => {
  const state = model.emptyState();
  const makeRound = () => { state.draft = model.startRound('full', state.history, options); };
  makeRound();
  finish(state, Object.fromEntries(state.draft.questionIds.map(id => [id, correct(id)])));
  assert.ok(Object.values(model.profile(state.history)).every(row => row.status === 'pending'));
  for (let index = 1; index < 4; index++) {
    makeRound();
    finish(state, Object.fromEntries(state.draft.questionIds.map(id => [id, correct(id)])));
  }
  const mastered = model.profile(state.history);
  assert.ok(Object.values(mastered).every(row => row.status === 'mastered'));
  assert.equal(model.startRound('focus', state.history, options), null);
  assert.equal(model.startRound('review', state.history, options).questionIds.length, 30);

  makeRound();
  const answers = Object.fromEntries(state.draft.questionIds.map(id => [id, correct(id)]));
  const mistake = state.draft.questionIds.find(id => id.startsWith('borrow:'));
  answers[mistake] = ['0'];
  finish(state, answers);
  const profile = model.profile(state.history);
  assert.equal(profile.borrow.status, 'weak');
  assert.equal(profile.carry.status, 'mastered');
  const targeted = model.startRound('focus', state.history, options);
  assert.equal(targeted.questionIds.length, 3);
  assert.ok(targeted.questionIds.every(id => id.startsWith('borrow:')));
  assert.equal(model.startRound('review', state.history, options).questionIds.length, 32);

  const repeats = [state.history[0], state.history[0]];
  assert.equal(model.profile(repeats).borrow.status, 'pending');
});

test('存储校验接受进行中草稿和交卷历史，拒绝未知题、无效选项和空卷交卷', () => {
  const state = model.emptyState();
  state.draft = model.startRound('full', [], options);
  const copy = () => JSON.parse(JSON.stringify(state));
  assert.equal(model.validData(copy()), true);
  assert.equal(model.submit(state, end), null);
  const id = state.draft.questionIds.find(id => bank.getQuestion(id).fields[0].options);
  state.draft.answers[id] = ['不在选项中'];
  assert.equal(model.validData(copy()), false);
  state.draft.answers[id] = correct(id);
  assert.equal(model.validData(copy()), true);
  const unknown = copy();
  unknown.draft.questionIds[0] = 'unknown';
  assert.equal(model.validData(unknown), false);
  const duplicate = copy();
  duplicate.draft.questionIds[0] = duplicate.draft.questionIds[1];
  assert.equal(model.validData(duplicate), false);
  const incompleteCoverage = copy();
  incompleteCoverage.draft.questionIds.shift();
  assert.equal(model.validData(incompleteCoverage), false);
  model.submit(state, end);
  assert.equal(model.validData(copy()), true);
});

test('题库全部变式可判分，检查进退位约束和重点图形题答案', () => {
  for (const { id, ids } of bank.types) {
    assert.ok(ids.length >= 4, id);
    assert.equal(new Set(ids).size, ids.length, id);
    for (const key of ids) {
      const question = bank.getQuestion(key);
      assert.equal(question.typeId, id);
      assert.ok(question.prompt.length > 0 && question.explanation.length > 0);
      assert.ok(question.fields.every(field => model.validAnswer(field, String(field.expected))));
      assert.equal(model.grade(question, correct(key)), 'correct');
      const [a, b] = key.split(':')[1].split('-').map(Number);
      if (id === 'carry') {
        assert.ok(a % 10 + b % 10 >= 10 && a + b <= 100);
        assert.equal(question.fields[0].expected, a + b);
      }
      if (id === 'borrow') {
        assert.ok(a > b && a % 10 < b % 10);
        assert.equal(question.fields[0].expected, a - b);
      }
      if (id === 'ruler' && !question.transfer) assert.equal(question.fields[0].expected, question.diagram.end - question.diagram.start);
      if (id === 'clock' && !question.transfer) assert.deepEqual(question.fields.map(field => field.expected), [question.diagram.hour, question.diagram.minute]);
      if (question.diagram?.kind === 'uneven-rows') {
        assert.equal(question.fields[0].expected, question.diagram.counts.reduce((sum, count) => sum + count, 0));
        assert.equal(question.probe.expected, question.diagram.counts[0]);
      }
      if (question.diagram?.kind === 'seating') {
        assert.ok(question.diagram.unavailable < question.diagram.tables);
        assert.equal(question.probe.expected, question.diagram.tables - 1);
      }
    }
  }
});

test('旧版两题一类的历史和在做卷仍可恢复，旧基础成绩不能抵作迁移证据', () => {
  const old = index => {
    const questionIds = bank.types.flatMap(type => type.ids.filter(id => !bank.getQuestion(id).transfer).slice(index * 2, index * 2 + 2));
    const answers = Object.fromEntries(questionIds.map(id => [id, correct(id)]));
    return { mode: 'full', startedAt: start, finishedAt: end, questionIds, current: 0, answers };
  };
  const state = { draft: { ...old(1), finishedAt: null }, history: [old(0), old(1)] };
  assert.equal(model.validData(state), true);
  assert.equal(model.summarize(state.history[0]).tiers.transfer.total, 0);
  const profile = model.profile(state.history);
  assert.equal(profile.enough.status, 'pending');
  assert.equal(profile.borrow.status, 'mastered');
  const focus = model.startRound('focus', state.history, options);
  assert.ok(focus.questionIds.some(id => bank.getQuestion(id).typeId === 'enough' && bank.getQuestion(id).transfer));
  assert.ok(focus.questionIds.every(id => bank.getQuestion(id).typeId !== 'borrow'));
});

test('交卷答复、交互次数和追问分别保存，旧版测验可继续读取', () => {
  const state = model.emptyState();
  state.draft = model.startRound('full', [], options);
  const item = state.draft.questionIds.map(bank.getQuestion)
    .find(question => question.diagram?.kind === 'seating');
  model.recordActivity(state.draft, item.id, 'visits');
  model.recordActivity(state.draft, item.id, 'skips');
  const wrong = item.fields[0].options.find(option => option !== item.fields[0].expected);
  state.draft.answers[item.id] = [wrong];
  assert.equal(model.recordProbe(state.draft, item.id, String(item.probe.expected)), false);
  assert.equal(model.submit(state, end), 0);
  const round = state.history[0];
  const before = model.summarize(round);
  assert.ok(model.recordProbe(round, item.id, String(item.probe.expected), end));
  assert.equal(model.recordProbe(round, item.id, '0', end), false);
  assert.equal(model.probeStatus(item, round.probes[item.id]), 'correct');
  assert.deepEqual(model.summarize(round), before);
  assert.deepEqual(round.answers[item.id], [wrong]);
  assert.deepEqual(round.activity[item.id], { visits: 1, skips: 1, changes: 0 });
  round.agentReview = { submittedAt: end, items: [
    { id: item.id, verdict: 'needs_review', evidence: '追问正确', feedback: '抽查总座位' }
  ] };
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.deepEqual(model.summarize(round), before);
  round.probes[item.id].answer = 'abc';
  assert.equal(model.validData(state), false);
});

test('座位试做的原答和归因保留，完整摸底使用独立进度', () => {
  const seat = require('../dist/exercises/grade-2/semester-1/math/math-seat-review.js');
  const state = model.emptyState();
  state.draft = model.startRound('full', [], options);
  state.seatReview = seat.empty();
  const trial = state.seatReview.current = seat.start([], options);
  const question = seat.questionFor(trial);
  trial.original = trial.draft = question.fields[0].options.find(value => value !== question.fields[0].expected);
  assert.ok(seat.select(trial, 'tables', 'agent'));
  assert.ok(seat.update(trial, 0, String(question.diagram.tables)));
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.ok(seat.complete(trial));
  assert.equal(seat.finish(state.seatReview, end), 0);
  assert.deepEqual(trial.attempts[0].correct, [false]);
  assert.equal(trial.finding.code, 'table-count');
  assert.deepEqual(trial.finding, { code: 'table-count', stepId: 'tables' });
  assert.equal(trial.original, trial.draft);
  assert.equal(state.history.length, 0);
  assert.equal(state.draft.questionIds.length, 60);
  assert.ok(model.validData(state));
  trial.finding.evidence = '旧版保存的错因说明';
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  trial.attempts[0].correct[0] = true;
  assert.equal(model.validData(state), false);
});

test('重点复测使用座位题归因加出一道变式，换题独立答对后恢复普通配额', () => {
  const seat = require('../dist/exercises/grade-2/semester-1/math/math-seat-review.js');
  const state = model.emptyState();
  for (let index = 0; index < 4; index++) {
    state.draft = model.startRound('full', state.history, options);
    finish(state, Object.fromEntries(state.draft.questionIds.map(id => [id, correct(id)])));
  }
  state.seatReview = seat.empty();
  const trial = state.seatReview.current = seat.start([], { ...options, now: end });
  const question = seat.questionFor(trial);
  trial.original = trial.draft = question.fields[0].options.find(value => value !== question.fields[0].expected);
  assert.ok(seat.select(trial, 'tables', 'local'));
  assert.ok(seat.update(trial, 0, String(question.diagram.tables)));
  assert.ok(seat.complete(trial));
  const reviewedAt = '2026-12-09T00:21:00Z';
  assert.equal(seat.finish(state.seatReview, reviewedAt), 0);
  const seatTrials = state.seatReview.history;
  const subject = model.profile(state.history, seatTrials);
  assert.equal(subject.enough.status, 'mastered');
  assert.equal(subject.enough.seatRetest, trial.questionId);
  for (const mode of ['focus', 'review']) {
    const plan = model.plan(mode, subject).find(type => type.id === 'enough');
    assert.equal(plan.status, 'weak');
    assert.equal(plan.transfer, 3);
    const round = model.startRound(mode, state.history, { ...options, now: reviewedAt, seatTrials });
    const seating = round.questionIds.map(bank.getQuestion).filter(item => item.diagram?.kind === 'seating');
    assert.ok(seating.length > 0);
    assert.ok(seating.every(item => item.id !== question.id));
    assert.ok(model.validData({ ...state, draft: round }));
    if (mode === 'focus') state.draft = round;
  }
  assert.deepEqual(model.startRound('full', state.history, { ...options, seatTrials }),
    model.startRound('full', state.history, options));
  const variant = state.draft.questionIds.find(id => bank.getQuestion(id).diagram?.kind === 'seating');
  const completed = { ...state.draft, finishedAt: '2026-12-09T00:31:00Z' };
  const latest = { ...completed, answers: { [variant]: correct(variant) } };
  assert.equal(model.profile([...state.history, completed], seatTrials).enough.seatRetest, question.id);
  assert.equal(model.profile([...state.history, latest], seatTrials).enough.seatRetest, null);

  const next = state.seatReview.current = seat.start(seatTrials, { ...options, now: reviewedAt });
  next.original = next.draft = seat.questionFor(next).fields[0].expected;
  assert.notEqual(next.questionId, question.id);
  assert.equal(seat.finish(state.seatReview, latest.finishedAt), 1);
  assert.equal(model.profile(state.history, seatTrials).enough.seatRetest, null);
});

test('选错算式先回查读图，分步都答对时保留待复测证据', () => {
  const seat = require('../dist/exercises/grade-2/semester-1/math/math-seat-review.js');
  const makeWrongTrial = () => {
    const trial = seat.start([], options);
    const field = seat.questionFor(trial).fields[0];
    trial.original = trial.draft = field.options.find(value => value !== field.expected);
    return trial;
  };
  const completeStep = (trial, id, wrongExpression = false) => {
    const step = seat.available(trial).find(item => item.id === id);
    assert.ok(seat.select(trial, id, 'local'));
    step.fields.forEach((field, index) => seat.update(trial, index, wrongExpression && index === 0 ?
      field.options.find(value => value !== field.expected) : String(field.expected)));
    assert.ok(seat.complete(trial));
  };
  const uncertain = makeWrongTrial();
  completeStep(uncertain, 'capacity', true);
  assert.deepEqual(seat.available(uncertain).map(item => item.id), ['tables']);
  assert.equal(seat.select(uncertain, 'comparison', 'agent'), false);
  completeStep(uncertain, 'tables');
  assert.deepEqual(seat.evaluate(uncertain), { code: 'expression', stepId: 'capacity' });
  const retest = makeWrongTrial();
  for (const id of ['comparison', 'tables', 'capacity']) completeStep(retest, id);
  assert.deepEqual(seat.evaluate(retest), { code: 'needs-retest' });
});
