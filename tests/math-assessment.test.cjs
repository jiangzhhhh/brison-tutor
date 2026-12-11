const test = require('node:test');
const assert = require('node:assert/strict');
const { finishAfterGuidance } = require('./math-guidance-helpers.cjs');
const { coverageHistory } = require('./math-sampling-helpers.cjs');
const bank = require('../dist/exercises/grade-2/semester-1/math/math-assessment-bank.js');
const model = require('../dist/exercises/grade-2/semester-1/math/math-assessment-model.js');
const seat = require('../dist/exercises/grade-2/semester-1/math/math-seat-review.js');
const review = require('../dist/exercises/grade-2/semester-1/math/math-question-review.js');

const start = '2026-12-09T00:00:00Z';
const end = '2026-12-09T00:20:00Z';
const options = { random: () => .6, now: start };
const correct = id => bank.getQuestion(id).fields.map(field => String(field.expected));

function finish(state, answers) {
  state.draft.answers = answers;
  return model.submit(state, end);
}

function submitSeatStep(trial, id, values) {
  assert.ok(seat.select(trial, id, 'local'));
  values.forEach((value, index) => assert.ok(seat.update(trial, index, value)));
  assert.ok(seat.complete(trial));
}

function reachSeatStep(trial, id) {
  let choices = seat.available(trial);
  while (choices.length && !choices.some(step => step.id === id)) {
    const step = choices[0];
    submitSeatStep(trial, step.id, step.fields.map(field => String(field.expected)));
    choices = seat.available(trial);
  }
  assert.ok(choices.some(step => step.id === id), id);
}

test('分层排题按题型和问法汇总曝光，跳过和撤销只保留一次曝光', () => {
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  const [first, second, queued] = round.questionIds;
  const scope = 'comprehensive';
  const events = [first, first, second, second].map((question, index) => ({
    action: 'question', question, scope, batch: round.startedAt, at: start, id: index + 1
  }));
  const request = () => model.adaptiveRequest(round, [], { ...options, practiceJournal: { events } });
  const firstQuestion = bank.getQuestion(first);
  const firstForm = `${firstQuestion.typeId}:${bank.describeForm(firstQuestion).form}`;
  const secondType = bank.getQuestion(second).typeId;
  assert.notEqual(firstQuestion.typeId, secondType);
  assert.ok(model.deferQuestion(round));
  const { shown, attempted, correct: correctCount, weightedWrong, lastShown } = request().schedule.types.get(firstQuestion.typeId);
  assert.deepEqual({ shown, attempted, correctCount, weightedWrong, lastShown }, {
    shown: 1, attempted: 0, correctCount: 0, weightedWrong: 0, lastShown: Date.parse(start)
  });
  assert.equal(request().schedule.forms.get(firstForm).shown, 1);
  assert.equal(request().schedule.types.has(bank.getQuestion(queued).typeId), false, '缓冲题尚未曝光');

  assert.ok(model.undoSkip(round));
  assert.equal(request().schedule.forms.get(firstForm).shown, 1);
  round.answers[first] = correct(first);
  assert.ok(model.confirmAdaptive(round));
  assert.equal(request().schedule.forms.get(firstForm).attempted, 1);
  assert.equal(request().schedule.types.get(firstQuestion.typeId).correct, 1);

  events.push({ action: 'help', question: second, scope, batch: round.startedAt, at: start });
  assert.ok(model.requestReview(round));
  assert.ok(model.returnFromHelp(round));
  round.answers[second] = correct(second);
  assert.ok(model.confirmAdaptive(round));
  assert.equal(request().schedule.types.get(secondType).attempted, 0);
  assert.equal(request().schedule.types.get(secondType).shown, 1);
});

test('学习情况用不同新题判断掌握，同时保留原始无提示作答次数', () => {
  const state = model.emptyState();
  const blueprint = model.startStream(null, [], options);
  function addBatch(type, form, size, correctCount) {
    const questions = [];
    for (let index = 0; index < size; index++) {
      const question = bank.variants.generate(type, { form, exclude: questions, random: options.random });
      assert.ok(question);
      questions.push(question);
    }
    const startedAt = new Date(Date.parse(start) + state.history.length * 1000).toISOString();
    const answers = Object.fromEntries(questions.map((question, index) => [question.id, index < correctCount ? correct(question.id) :
      question.fields.map(field => String(Number(field.expected) + 1))]));
    state.history.push({ ...blueprint, startedAt, finishedAt: end, questionIds: questions.map(question => question.id),
      current: size, answers });
    return questions;
  }
  const [repeated] = addBatch('carry', 'exact-ten', 4, 3);
  addBatch('carry', 'over-ten', 16, 16);
  addBatch('borrow', 'zero-ones', 5, 1);
  addBatch('borrow', 'borrow-ones', 5, 5);
  for (let index = 0; index < 12; index++) {
    state.history.push({ ...blueprint, startedAt: new Date(Date.parse(start) + (index + 10) * 1000).toISOString(),
      finishedAt: end, questionIds: [repeated.id], current: 1, answers: { [repeated.id]: correct(repeated.id) } });
  }

  const mastery = model.practiceMastery(state);
  assert.deepEqual(mastery.carry.forms['exact-ten'], {
    shown: 16, attempted: 16, correct: 15, sampleSize: 4, status: '样本较少'
  });
  assert.equal(mastery.carry.forms['over-ten'].status, '完全掌握');
  assert.equal(mastery.carry.status, '问法待补');
  assert.equal(mastery.borrow.forms['zero-ones'].status, '需要加强');
  assert.equal(mastery.borrow.forms['borrow-ones'].status, '继续验证');
  assert.equal(mastery.borrow.status, '需要加强');
  assert.equal(mastery.ruler.status, '未测');
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('学习情况将主动求助后答对标为待独立验证', () => {
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  const id = 'given-difference:param-v1:reverse-and-sum:24-6-1';
  round.questionIds = [id];
  assert.ok(model.requestReview(round));
  const records = model.pendingReview(round);
  const trial = records.current;
  while (!review.evaluate(trial)) {
    const step = review.available(trial)[0];
    assert.ok(review.select(trial, step.id, 'local'));
    step.fields.forEach((field, index) => assert.ok(review.update(trial, index, String(field.expected))));
    assert.ok(review.complete(trial));
  }
  assert.ok(finishAfterGuidance(review, records, end));
  const mastery = model.practiceMastery(state)['given-difference'];
  assert.equal(mastery.status, '待独立验证');
  assert.deepEqual(mastery.forms['reverse-and-sum'], {
    shown: 1, attempted: 0, correct: 0, sampleSize: 0, status: '待独立验证'
  });
});

test('综合练习先补未独立作答的题型，再在已选题型内补问法', () => {
  const later = '2026-12-24T00:20:00Z';
  const [archived] = coverageHistory(end, (type, form) => type.id === 'ruler' && form.form === 'offset-mark');
  const afterColdStart = coverageHistory(later, type => type.id !== 'ruler');
  const firstCold = model.startStream(null, [archived], { ...options, now: later }).questionIds[0];
  assert.notEqual(bank.getQuestion(firstCold).typeId, 'ruler', '到期的已练题型须让位于未做过的题型');
  const firstRuler = model.startStream(null, [archived, ...afterColdStart], { ...options, now: later }).questionIds[0];
  assert.equal(bank.getQuestion(firstRuler).typeId, 'ruler');
  assert.notEqual(bank.describeForm(bank.getQuestion(firstRuler)).form, 'offset-mark', '到期问法须让位于未做过的问法');
  const otherRulerForms = coverageHistory(end, (type, form) => type.id === 'ruler' && form.form !== 'offset-mark');
  const last = coverageHistory('2026-12-24T00:21:00Z', (type, form) => type.id === 'carry' && form.form === 'exact-ten');
  const firstAfterCoverage = model.startStream(null, [archived, ...otherRulerForms, ...afterColdStart, ...last],
    { ...options, now: '2026-12-24T00:21:00Z' }).questionIds[0];
  assert.equal(bank.getQuestion(firstAfterCoverage).typeId, 'ruler');
  assert.ok(![archived, ...otherRulerForms].some(batch => batch.questionIds.includes(firstAfterCoverage)));
});

test('综合复测先按题型再按问法安排，关键关系错答的证据强于计算错答', () => {
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  const reading = bank.seating.generate('compare', { relation: '＝', random: options.random });
  const calculation = bank.seating.generate('compare', { relation: '＜', random: options.random });
  const pattern = bank.variants.generate('number-pattern', { form: 'reversed-digit-difference', random: options.random });
  const patternWarmup = bank.variants.generate('number-pattern', { form: 'equal-jumps', random: options.random });
  const filler = round.questionIds.filter(id => !['enough', 'number-pattern'].includes(bank.getQuestion(id).typeId));
  round.questionIds = [reading.id, calculation.id, patternWarmup.id, ...filler.slice(0, 3), pattern.id];

  const submitWrong = question => {
    round.answers[question.id] = question.fields.map(field => field.options?.find(value => value !== field.expected) ??
      String(Number(field.expected) + 1));
    assert.ok(model.confirmAdaptive(round));
    return model.pendingReview(round);
  };
  for (const [question, stepId] of [[reading, 'tables'], [calculation, 'seat-capacity']]) {
    const records = submitWrong(question);
    const trial = records.current;
    reachSeatStep(trial, stepId);
    const step = seat.stepsFor(trial).find(item => item.id === stepId);
    submitSeatStep(trial, stepId, [String(Number(step.fields[0].expected) + 1)]);
    assert.notEqual(finishAfterGuidance(seat, records, end), null);
  }
  for (const id of [patternWarmup.id, ...filler.slice(0, 3)]) {
    round.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(round));
  }
  const records = submitWrong(pattern);
  const trial = records.current;
  while (!review.evaluate(trial)) {
    const choices = review.available(trial);
    const step = choices.find(item => item.id === 'pattern-product') ?? choices[0];
    assert.ok(step);
    assert.ok(review.select(trial, step.id, 'local'));
    step.fields.forEach((field, index) => assert.ok(review.update(trial, index,
      String(step.id === 'pattern-product' ? Number(field.expected) + 1 : field.expected))));
    assert.ok(review.complete(trial));
  }
  assert.notEqual(finishAfterGuidance(review, records, end), null);
  assert.equal(trial.finding.stepId, 'pattern-product');
  const counts = model.adaptiveRequest(round, [], options).schedule;
  assert.equal(counts.types.get('enough').attempted, 2);
  assert.equal(counts.types.get('enough').correct, 0, 'Review 帮助后答对不计为独立答对');
  assert.equal(counts.types.get('enough').weightedWrong, 1.25);
  assert.equal(counts.types.get('number-pattern').weightedWrong, 0.25);
  assert.equal(counts.forms.get('enough:seating-exact').weightedWrong, 1);
  assert.equal(counts.forms.get('enough:seating-deficit').weightedWrong, 0.25);

  const cold = structuredClone(state);
  assert.equal(model.scheduleReviewRetest(cold, trial, options), false);
  const nextCold = bank.getQuestion(cold.draft.questionIds[cold.draft.current]);
  assert.equal(counts.types.get(nextCold.typeId)?.attempted ?? 0, 0, '还有未独立做过的题型时优先补覆盖');

  state.history = coverageHistory(start);
  assert.equal(model.scheduleReviewRetest(state, trial, { ...options, random: () => .01 }), false);
  const firstRetest = bank.getQuestion(round.questionIds[round.current]);
  assert.equal(bank.describeForm(firstRetest).form, 'seating-exact', '同一优先档中低随机点落在证据更重的问法');
  assert.notEqual(firstRetest.id, reading.id);
  assert.ok(model.isReviewRetest(state, firstRetest));
  round.answers[firstRetest.id] = correct(firstRetest.id);
  assert.ok(model.confirmAdaptive(round));
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('自适应温度取同一优先档前两名分数差的标准误', () => {
  const temperature = (...variances) => model.adaptiveTemperature([
    { score: .1, variance: .25 }, { score: .9, variance: variances[0] }, { score: .7, variance: variances[1] }
  ]);
  assert.equal(model.adaptiveTemperature([{ score: .9, variance: .25 }]), 0);
  assert.equal(temperature(.03, .01), .2);
  assert.equal(temperature(.0075, .0025), .1);
  assert.ok(temperature(.03, .01) > temperature(.0075, .0025), '估计误差大时抽样应更分散');
});

test('综合练习每五道保留一个独立随机位，序列化归档后继续轮抽题型和问法', () => {
  let seed = 5837;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let state = model.emptyState();
  state.draft = model.startStream(null, [], { ...options, random });
  const randomForms = new Map();
  const window = [];
  for (let number = 1; number <= 275; number++) {
    const { draft } = state;
    const id = draft.questionIds[draft.current];
    const question = bank.getQuestion(id);
    assert.ok(question, `第 ${number} 道应有可作答的题`);
    const randomSlot = draft.adaptive.randomQuestions?.includes(id) ?? false;
    assert.equal(randomSlot, number % 5 === 0, `第 ${number} 道的随机位在刷新或归档后偏移`);
    if (randomSlot) {
      const form = bank.describeForm(question).form;
      const seen = randomForms.get(question.typeId) ?? [];
      if (seen.length && randomForms.size < bank.streamTypes.length) {
        const remaining = bank.streamTypes.filter(type => !randomForms.has(type.id));
        assert.ok(remaining.every(type => window.filter(previous => previous === type.id).length >= 2),
          '仍有合规且未轮到的随机题型时不应提前重复');
      }
      if (seen.length === 1 && bank.formsFor(question.typeId).length > 1) {
        assert.notEqual(form, seen[0], `${question.typeId} 还有未抽过的问法`);
      }
      randomForms.set(question.typeId, [...seen, form]);
    }
    assert.ok(window.filter(previous => previous === question.typeId).length < 2, '两条出题路径均遵守五题间隔');
    window.push(question.typeId);
    if (window.length > 4) window.shift();

    draft.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(draft));
    const now = new Date(Date.parse(start) + number * 1000).toISOString();
    if (model.archiveStream(state, now) || number % 5 === 0) {
      state = JSON.parse(JSON.stringify(state));
      assert.ok(model.validData(state));
    }
    const planOptions = { random, now, repairBuffer: number % 5 === 0 };
    model.refillAdaptive(state.draft, state.history, planOptions);
    const request = model.adaptiveRequest(state.draft, state.history, planOptions);
    assert.ok(model.applyAdaptivePlan(state.draft, request));
  }
  assert.equal(randomForms.size, bank.streamTypes.length, '随机路径独立覆盖所有题型');
  assert.ok(state.history.length > 1, '验证经过实际归档');
});

test('连续练习越过旧题数上限，暂停建议也保留后续题目', () => {
  const state = model.emptyState();
  state.draft = model.startStream(null, [], options);
  const initial = model.adaptiveRequest(state.draft, [], options);
  assert.equal(initial.streaming, true);
  assert.equal(initial.coverageSlots, undefined);
  const next = initial.candidates.slice(0, initial.slots).map(item => item.id);
  assert.ok(model.applyAdaptivePlan(state.draft, initial, { action: 'pause', ids: next, reason: '可以接着练尺子题。' }));
  assert.equal(state.draft.adaptive.advice, '可以接着练尺子题。');
  assert.equal(state.draft.adaptive.stop, null);

  for (let index = 0; index < 80; index++) {
    const round = state.draft;
    const id = round.questionIds[round.current];
    round.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(round));
    assert.equal(round.adaptive.stop, null);
    const visible = round.questionIds[round.current];
    const archived = model.archiveStream(state, end);
    if (archived && visible) assert.equal(state.draft.questionIds[0], visible);
    model.refillAdaptive(state.draft, state.history, options);
    const request = model.adaptiveRequest(state.draft, state.history, options);
    assert.ok(model.applyAdaptivePlan(state.draft, request, undefined));
    assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  }
  const report = model.practiceContext(state);
  assert.equal(report.total.total, 80);
  assert.equal(report.total.correct, 80);
  assert.equal(report.recent.length, 16);
  assert.ok(state.draft.questionIds[state.draft.current]);
});

test('暂时跳过的题与草稿跨专项和归档后仍然保存', () => {
  const first = 'order:param-v1:grouped-subtract:7-7-1';
  const second = 'classification:param-v1:choose-rule:0-3-3';
  const active = 'optimization:param-v1:queue-order:1-5-10-2';
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  round.questionIds = [first, second, active];
  round.answers[first] = [correct(first)[0], ''];
  round.answers[second] = correct(second);
  assert.ok(model.deferQuestion(round));
  assert.ok(model.deferQuestion(round));
  assert.equal(round.current, 0);
  assert.deepEqual(round.deferred, [first, second]);
  assert.equal(model.practiceContext(state).total.total, 0);
  assert.ok(model.adaptiveRequest(round, [], options).candidates.every(({ id }) => !round.deferred.includes(id)));
  assert.ok(model.switchPractice(state, 'classification/choose-rule', options));
  assert.equal(state.draft.deferred, undefined);
  assert.ok(model.switchPractice(state, null, options));

  const confirmed = bank.types.flatMap(type => type.ids).slice(0, 24);
  round.questionIds.unshift(...confirmed);
  round.current = confirmed.length;
  for (const id of confirmed) round.answers[id] = correct(id);
  round.answers[active] = ['5'];
  assert.ok(model.archiveStream(state, end));
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(model.validData(restored));
  assert.equal(restored.history[0].deferred, undefined);
  assert.equal(model.practiceContext(restored).total.total, 24);

  const draft = restored.draft;
  assert.deepEqual(draft.questionIds, [active]);
  assert.deepEqual(draft.answers[first], [correct(first)[0], '']);
  assert.deepEqual(draft.answers[active], ['5']);
  assert.deepEqual(draft.deferred, [first, second]);
});

test('跳过队列最后一题后仍能保存并补充新题', () => {
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  const id = round.questionIds[0];
  round.questionIds = [id];
  assert.ok(model.deferQuestion(round));
  assert.deepEqual(round.questionIds, []);
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(model.validData(restored));
  const undo = JSON.parse(JSON.stringify(restored));
  assert.ok(model.undoSkip(undo.draft));
  assert.deepEqual(undo.draft.questionIds, [id]);
  assert.ok(model.validData(undo));
  assert.ok(model.refillAdaptive(restored.draft, restored.history, options));
  assert.ok(restored.draft.questionIds.length > 0);
  assert.ok(!restored.draft.questionIds.includes(id));
  assert.deepEqual(restored.draft.deferred, [id]);
  assert.ok(model.validData(restored));
});

test('做错几道题后连续跳过会轮换题型，重新作答后可继续复测', () => {
  let state = model.emptyState();
  state.history = coverageHistory(start);
  const round = state.draft = model.startStream(null, [], options);
  const wrongIds = ['ruler:param-v1:offset-mark:3-9', 'carry:param-v1:exact-ten:12-18'];
  const wrongAnswer = field => field.options?.find(option => option !== field.expected) ?? String(Number(field.expected) + 1);
  round.questionIds = wrongIds.slice();
  for (const id of wrongIds) {
    round.answers[id] = bank.getQuestion(id).fields.map(wrongAnswer);
    assert.ok(model.confirmAdaptive(round));
    const records = model.pendingReview(round);
    const trial = records.current;
    while (!review.evaluate(trial)) {
      const step = review.available(trial)[0];
      assert.ok(review.select(trial, step.id, 'local'));
      step.fields.forEach((field, index) => assert.ok(review.update(trial, index,
        index === 0 ? wrongAnswer(field) : String(field.expected))));
      assert.ok(review.complete(trial));
    }
    assert.ok(finishAfterGuidance(review, records, end));
  }
  model.scheduleReviewRetest(state, round.adaptive.questionReview.history.at(-1), options);
  assert.ok(model.isReviewRetest(state, bank.getQuestion(round.questionIds[round.current])));

  const advance = () => {
    const { draft, history } = state;
    model.refillAdaptive(draft, history, options);
    const request = model.adaptiveRequest(draft, history, options);
    model.applyAdaptivePlan(draft, request);
    return request;
  };
  const form = id => {
    const question = bank.getQuestion(id);
    return `${question.typeId}:${bank.describeForm(question).form}`;
  };
  const shown = [];
  const recommended = [];
  advance();
  for (let index = 0; index < 12; index++) {
    const draft = state.draft;
    shown.push(draft.questionIds[draft.current]);
    assert.ok(model.deferQuestion(draft));
    state = JSON.parse(JSON.stringify(state));
    assert.ok(model.validData(state));
    const request = advance();
    const skippedForm = form(shown.at(-1));
    if (wrongIds.some(id => form(id) === skippedForm)) {
      for (const candidate of request.candidates.filter(item => form(item.id) === skippedForm)) {
        if (model.applyRecommendation(structuredClone(state.draft), request, candidate.id)) recommended.push(candidate.id);
      }
    }
  }

  const forms = shown.map(form);
  assert.equal(new Set(forms).size, forms.length, `跳过后重复出了同一问法：${forms.join('、')}`);
  assert.deepEqual(recommended, [], 'Agent 也不能马上排回被跳过的复测');
  assert.equal(model.practiceContext(state).total.wrong, wrongIds.length);
  const next = state.draft.questionIds[state.draft.current];
  state.draft.answers[next] = correct(next);
  assert.ok(model.confirmAdaptive(state.draft));
  const request = model.adaptiveRequest(state.draft, state.history, options);
  assert.ok(request.candidates.some(item => item.reviewUse === 'same-form' && wrongIds.some(id => form(id) === form(item.id))));
});

test('回到上一题只撤回最近一次跳过，保留其他记录和已展示的下一题草稿', () => {
  const first = 'order:param-v1:grouped-subtract:7-7-1';
  const second = 'classification:param-v1:choose-rule:0-3-3';
  const next = 'optimization:param-v1:queue-order:1-5-10-2';
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  round.questionIds = [first, second, next];
  assert.ok(model.deferQuestion(round));
  round.answers[second] = correct(second);
  assert.ok(model.deferQuestion(round));
  round.answers[next] = ['5'];
  assert.ok(model.switchPractice(state, 'classification/choose-rule', options));
  assert.equal(model.canUndoSkip(state.draft), false);
  assert.ok(model.switchPractice(state, null, options));
  assert.ok(model.undoSkip(round));
  assert.equal(model.undoSkip(round), false);
  assert.deepEqual(round.questionIds.slice(0, 2), [second, next]);
  assert.deepEqual(round.deferred, [first]);
  assert.deepEqual(round.answers[second], correct(second));
  assert.deepEqual(round.answers[next], ['5']);
  assert.ok(model.applyAdaptivePlan(round, model.adaptiveRequest(round, [], options), undefined));
  assert.deepEqual(round.questionIds.slice(0, 2), [second, next]);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.ok(model.deferQuestion(round));
  round.answers[next] = correct(next);
  assert.ok(model.confirmAdaptive(round));
  assert.equal(model.canUndoSkip(round), false);
  assert.deepEqual(round.deferred, [first, second]);
});

test('点提示保留未提交草稿，从年龄差开始并单独记录复测证据', () => {
  const id = 'sum-and-difference:param-v1:age-difference:8-4-4';
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  round.questionIds[0] = id;
  round.answers[id] = ['12'];
  assert.ok(model.requestReview(round));
  assert.equal(model.requestReview(round), false);
  const records = model.pendingReview(round);
  const trial = records.current;
  assert.deepEqual(trial.original, ['12']);
  assert.deepEqual(round.answers[id], ['']);
  const choices = current => review.available(current).map(step => step.id);
  assert.deepEqual(choices(trial), choices(review.startForQuestion(id, [''], start, 'help')));
  assert.deepEqual(choices(trial), choices(review.startForQuestion(id, ['12'], start)));
  const step = review.available(trial)[0];
  assert.equal(review.requestContext(trial, [step]).original[0].answer, '');
  assert.ok(review.select(trial, step.id, 'local'));
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));

  step.fields.forEach((field, index) => {
    const wrong = field.options?.find(option => option !== field.expected) ?? String(field.expected + 1);
    assert.ok(review.update(trial, index, wrong));
  });
  assert.ok(review.complete(trial));
  for (const id of ['age-bar-gap', 'age-bar-unit', 'retry']) {
    const next = review.available(trial)[0];
    assert.equal(next.id, id);
    assert.ok(review.select(trial, next.id, 'local'));
    assert.ok(review.update(trial, 0, String(next.fields[0].expected)));
    assert.ok(review.complete(trial));
  }
  assert.ok(finishAfterGuidance(review, records, end));
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  const context = model.practiceContext(state);
  assert.deepEqual(context.total, { correct: 0, wrong: 0, blank: 0, total: 0 });
  assert.equal(context.recent.at(-1).status, 'help');
  assert.equal(context.recent.at(-1).review.stepId, step.id);
  assert.deepEqual(context.recent.at(-1).assisted, { correct: true });
  const request = model.adaptiveRequest(round, [], options);
  assert.equal(request.answers.at(-1).status, 'help');
  assert.ok(request.candidates.some(item => item.reviewUse === 'same-form'));
});

test('座位题可以在未填写时求助，刷新后保留可用桌数追问', () => {
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  const question = bank.seating.generate('compare', { relation: '＝', random: options.random });
  round.questionIds[0] = question.id;
  assert.ok(model.requestReview(round));
  const trial = model.pendingReview(round).current;
  assert.equal(trial.original, '');
  assert.equal(seat.available(trial)[0].id, 'tables');
  assert.ok(seat.select(trial, 'tables', 'local'));
  assert.ok(seat.update(trial, 0, '1'));
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(model.validData(restored));
  assert.equal(model.pendingReview(restored.draft).current.current.answers[0], '1');
  const returned = JSON.parse(JSON.stringify(restored));
  assert.equal(model.returnFromHelp(returned.draft), true);
  assert.equal(returned.draft.questionIds[returned.draft.current], question.id);
  assert.deepEqual(returned.draft.answers[question.id], ['']);
  assert.deepEqual(model.adaptiveEvidence(returned.draft), []);
  assert.equal(model.pendingReview(returned.draft), undefined);
  assert.ok(model.validData(returned));
  restored.draft.adaptive.seatReview.current.trigger = undefined;
  assert.equal(model.validData(restored), false);
});

test('错题允许立即复测一次，Agent 重复选同类时保留合规题并穿插其他题型', () => {
  const type = bank.types.find(item => item.id === 'two-step');
  const round = model.startStream(null, [], options);
  const [original, shown] = type.ids;
  round.questionIds = [original, shown];
  round.answers[original] = correct(original).map((value, index) => index ? value : String(Number(value) + 1));
  assert.ok(model.confirmAdaptive(round));
  const records = model.pendingReview(round);
  assert.ok(review.select(records.current, review.available(records.current)[0].id, 'local'));
  assert.ok(review.update(records.current, 0, '0'));
  assert.ok(review.complete(records.current));
  assert.ok(finishAfterGuidance(review, records, end));
  const request = model.adaptiveRequest(round, [], options);
  const repeats = request.candidates.filter(item => bank.getQuestion(item.id).typeId === type.id).slice(0, 2).map(item => item.id);
  assert.equal(repeats.length, 2);
  const other = request.candidates.find(item => bank.getQuestion(item.id).typeId !== type.id).id;
  assert.ok(model.applyAdaptivePlan(round, request, { action: 'continue', ids: [...repeats, other] }));
  assert.equal(round.adaptive.source, 'agent');
  assert.deepEqual(round.questionIds.slice(0, 2), [original, shown]);
  assert.equal(round.questionIds[2], other);
  assert.equal(round.questionIds.filter(id => bank.getQuestion(id).typeId === type.id).length, 2);

  const firstPlan = model.startStream(null, [], options);
  firstPlan.questionIds = [original];
  const firstRequest = model.adaptiveRequest(firstPlan, [], options);
  const retest = firstRequest.candidates.find(item => bank.getQuestion(item.id).typeId === type.id).id;
  const different = firstRequest.candidates.filter(item => bank.getQuestion(item.id).typeId !== type.id).slice(0, 2).map(item => item.id);
  assert.ok(model.applyAdaptivePlan(firstPlan, firstRequest, { action: 'continue', ids: [retest, ...different] }));
  assert.equal(firstPlan.questionIds[1], retest);
});

test('连续练习归档并刷新后，本地接手也会打散旧缓冲区的同类题', () => {
  const state = model.emptyState();
  const round = state.draft = model.startStream(null, [], options);
  const type = bank.types.find(item => item.id === 'two-step');
  const others = bank.types.filter(item => item.id !== type.id).map(item => item.ids[0]);
  const [first, second, queuedA, queuedB] = type.ids;
  round.questionIds = [...others.slice(0, 22), first, second, others[22], queuedA, queuedB];
  round.current = 24;
  round.answers = Object.fromEntries(round.questionIds.slice(0, 24).map(id => [id, correct(id)]));
  assert.ok(model.archiveStream(state, end));
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(model.validData(restored));
  const draft = restored.draft;
  const request = model.adaptiveRequest(draft, restored.history, options);
  assert.ok(model.applyAdaptivePlan(draft, request, undefined));
  assert.equal(draft.questionIds[0], others[22]);
  assert.ok(draft.questionIds.slice(1, 3).every(id => bank.getQuestion(id).typeId !== type.id));
  assert.equal(draft.questionIds.length, 4);

  const reopened = JSON.parse(JSON.stringify(state));
  const current = reopened.draft.questionIds[0];
  reopened.draft.answers[current] = correct(current);
  assert.ok(model.refillAdaptive(reopened.draft, reopened.history, { ...options, repairBuffer: true }));
  assert.equal(reopened.draft.questionIds[0], current);
  assert.deepEqual(reopened.draft.answers[current], correct(current));
  assert.ok(reopened.draft.questionIds.slice(1).every(id => bank.getQuestion(id).typeId !== type.id));
  assert.ok(model.validData(JSON.parse(JSON.stringify(reopened))));
});

test('当前复测答对后，选题请求的最新判分覆盖同类历史错答', () => {
  const type = bank.types.find(item => item.id === 'two-step');
  const [original, retest] = type.ids;
  const state = model.emptyState();
  state.draft = model.startRound('review', [], options);
  const oldId = state.draft.questionIds.find(id => bank.getQuestion(id).typeId === type.id);
  finish(state, { [oldId]: correct(oldId).map((value, index) => index ? value : String(Number(value) + 1)) });
  const round = state.draft = model.startStream(null, state.history, options);
  round.questionIds = [retest, ...round.questionIds.filter(id => id !== original && id !== retest).slice(0, 3)];
  const latest = () => model.adaptiveRequest(round, state.history, options).history.find(item => item.type === type.title);
  assert.equal(latest().latest, 'wrong');
  round.answers[retest] = correct(retest);
  assert.ok(model.confirmAdaptive(round));
  assert.equal(latest().latest, 'correct');
  assert.equal(latest().wrong, 1);
});

test('连续练习恢复旧卷的当前答案，并用旧记录和已答题汇总学习情况', () => {
  const state = model.emptyState();
  state.draft = model.startRound('review', [], options);
  const prior = state.draft.questionIds[0];
  finish(state, { [prior]: correct(prior) });
  const previous = model.startRound('review', state.history, options);
  const current = previous.questionIds.find(id => bank.getQuestion(id).fields.length > 1);
  previous.current = previous.questionIds.indexOf(current);
  previous.answers[current] = correct(current).map((value, pos) => pos ? '' : value);
  state.draft = model.startStream(previous, state.history, options);
  assert.equal(state.draft.questionIds[state.draft.current], current);
  assert.deepEqual(state.draft.answers[current], previous.answers[current]);
  assert.equal(model.practiceContext(state).total.total, 1);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  state.draft.answers[current] = correct(current);
  assert.ok(model.confirmAdaptive(state.draft));
  assert.equal(model.practiceContext(state).total.total, 2);
});

test('固定卷切换智能测验后，历史作答进入请求，当前题和部分答案保留原题', () => {
  const state = model.emptyState();
  const fixed = model.startRound('review', [], options);
  const view = fixed.questionIds.filter(id => bank.getQuestion(id).typeId === 'view');
  assert.ok(view.length > 2);
  for (const id of view) fixed.answers[id] = correct(id);
  const partial = fixed.questionIds.find(id => !view.includes(id) && bank.getQuestion(id).fields.length > 1);
  fixed.answers[partial] = [correct(partial)[0], ...correct(partial).slice(1).map(() => '')];
  const current = fixed.questionIds.find(id => id !== partial && !view.includes(id));
  fixed.current = fixed.questionIds.indexOf(current);
  fixed.answers[current] = correct(current);
  model.recordActivity(fixed, partial, 'visits');

  const round = state.draft = model.promoteDraft(fixed);
  assert.equal(round.mode, 'adaptive');
  assert.equal(round.startedAt, fixed.startedAt);
  assert.equal(round.current, view.length);
  assert.deepEqual(round.questionIds, [...view, current, partial]);
  assert.deepEqual(round.answers, fixed.answers);
  assert.deepEqual(round.activity[partial], fixed.activity[partial]);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));

  const request = model.adaptiveRequest(round, [], options);
  assert.deepEqual(request.answers.map(item => item.id), view);
  assert.equal(request.current, current);
  assert.ok(request.candidates.every(item => bank.getQuestion(item.id).typeId !== 'view' && item.id !== partial));
  const distinct = [...new Map(request.candidates.filter(item => item.coverage).map(item => [item.type, item.id])).values()];
  assert.ok(model.applyAdaptivePlan(round, request, { action: 'continue', ids: distinct.slice(0, request.slots) }));
  assert.equal(round.adaptive.source, 'agent');
  assert.deepEqual(round.questionIds.slice(0, round.adaptive.carried), [...view, current, partial]);
  assert.ok(model.confirmAdaptive(round));
  assert.equal(round.questionIds[round.current], partial);
  assert.deepEqual(round.answers[partial], fixed.answers[partial]);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('转入智能测验后先完成保留的草稿，再按覆盖与原有题型上限结束', () => {
  const state = model.emptyState();
  const fixed = model.startRound('review', [], options);
  const partial = fixed.questionIds.find(id => bank.getQuestion(id).fields.length > 1);
  for (const id of fixed.questionIds) fixed.answers[id] = id === partial ? correct(id).map((value, index) => index ? '' : value) : correct(id);
  fixed.current = fixed.questionIds.findIndex(id => id !== partial &&
    fixed.questionIds.filter(other => bank.getQuestion(other).typeId === bank.getQuestion(id).typeId).length > 1);
  const round = state.draft = model.promoteDraft(fixed);
  assert.ok(model.validData(state));
  assert.equal(round.questionIds.length, fixed.questionIds.length);
  const initial = model.adaptiveRequest(round, [], options);
  assert.equal(initial.canStop, false);
  assert.ok(model.applyAdaptivePlan(round, initial, { action: 'stop', ids: [] }));
  assert.equal(round.adaptive.stop, null);
  assert.equal(round.adaptive.source, 'local');

  const quota = new Map();
  for (const id of fixed.questionIds) {
    const type = bank.getQuestion(id).typeId;
    quota.set(type, (quota.get(type) ?? 0) + 1);
  }
  while (!round.adaptive.stop) {
    model.refillAdaptive(round, [], options);
    const id = round.questionIds[round.current];
    assert.ok(id);
    round.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(round));
    assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
    if (!round.adaptive.stop) assert.ok(model.applyAdaptivePlan(round, model.adaptiveRequest(round, [], options), null));
  }
  assert.equal(model.finishAdaptive(state, null, end), 0);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  const counts = model.summarize(state.history[0]).distribution;
  for (const [type, amount] of quota) assert.equal(counts[type].total, Math.max(2, amount));
});

function finishSeatDiagnosticRound(step, answer) {
  const question = bank.seating.build('compare', { tables: 6, seats: 4, closed: 2, occupied: 0, arriving: 20 });
  const state = model.emptyState();
  const round = state.draft = {
    mode: 'adaptive', blueprint: 'adaptive-1', bankVersion: bank.bankVersion, startedAt: start, finishedAt: null,
    questionIds: [question.id], answers: { [question.id]: ['不够'] }, current: 0,
    adaptive: { reviewed: -1, stop: null, source: null, summary: null }
  };
  assert.ok(model.confirmAdaptive(round));
  reachSeatStep(round.adaptive.seatReview.current, step);
  submitSeatStep(round.adaptive.seatReview.current, step, [answer]);
  assert.equal(finishAfterGuidance(seat, round.adaptive.seatReview, end), 0);
  assert.ok(model.applyAdaptivePlan(round, model.adaptiveRequest(round, [], options), { action: 'stop', ids: [] }));
  assert.equal(model.finishAdaptive(state, null, end), 0);
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(model.validData(restored));
  return restored;
}

test('下一轮根据已归档的座位错因选出不同的同问法复测题', () => {
  for (const [step, answer, finding] of [['tables', '6', 'table-count'], ['comparison', '＞', 'comparison']]) {
    const { history } = finishSeatDiagnosticRound(step, answer);
    assert.equal(history[0].adaptive.seatReview.history[0].finding.code, finding);
    const next = { ...options, now: '2026-12-10T00:00:00Z' };
    for (const mode of ['adaptive', 'review', 'focus']) {
      const round = model.startRound(mode, history, next);
      const id = round.questionIds.find(id => bank.getQuestion(id).typeId === 'enough');
      if (mode === 'adaptive') assert.equal(round.questionIds[0], id, `智能测验首题应落实 ${finding} 复测`);
      const question = bank.getQuestion(id);
      assert.equal(question.form, 'seating-compare');
      assert.notEqual(bank.seating.numberKey(question.scenario), bank.seating.numberKey(bank.getQuestion(history[0].questionIds[0]).scenario));
      const { capacity, sign } = bank.seating.solve(question.scenario);
      if (finding === 'table-count') {
        assert.ok(question.scenario.arriving > capacity && question.scenario.arriving <= capacity + question.scenario.seats);
      } else assert.equal(sign, '＝');
      assert.ok(model.validData({ history, draft: round }));
    }
  }
});

test('换数字连对只通过复测，跳过换问法仍未测，实际交卷才计入迁移', () => {
  const state = finishSeatDiagnosticRound('tables', '6');
  const day = date => `2026-12-${date}T00:00:00Z`;
  function submitForm(date, form, answer = correct) {
    state.draft = model.startRound('review', state.history, { ...options, now: day(date) });
    const id = state.draft.questionIds.find(id => bank.getQuestion(id).scenario?.form === form);
    assert.ok(id);
    state.draft.answers[id] = answer(id);
    assert.notEqual(model.submit(state, day(date)), null);
    assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
    return id;
  }

  const firstRetest = submitForm(10, 'compare');
  const secondRetest = submitForm(11, 'compare');
  const beforeMigration = model.seatDiagnostic(state.history);
  assert.equal(beforeMigration.original[0].status, 'wrong');
  assert.deepEqual(beforeMigration.retest.map(item => [item.id, item.status]), [[firstRetest, 'correct'], [secondRetest, 'correct']]);
  assert.equal(beforeMigration.issue, undefined);
  assert.deepEqual(beforeMigration.migration, []);
  assert.equal(beforeMigration.migrationPassed, false);
  const smart = model.startRound('adaptive', state.history, { ...options, now: day(12) });
  assert.equal(bank.getQuestion(smart.questionIds[0]).scenario.form, 'shortage');

  const wrongMigration = submitForm(12, 'shortage', () => ['0']);
  submitForm(13, 'shortage');
  submitForm(14, 'compare');
  const afterSameFormPractice = model.seatDiagnostic(state.history);
  assert.deepEqual(afterSameFormPractice.migration.map(item => [item.id, item.status]), [[wrongMigration, 'wrong']]);
  assert.equal(afterSameFormPractice.migrationPassed, false);

  const correctMigration = submitForm(15, 'shortage');
  const finalReport = model.seatDiagnostic(state.history);
  assert.deepEqual(finalReport.migration.map(item => [item.id, item.status]), [[wrongMigration, 'wrong'], [correctMigration, 'correct']]);
  assert.equal(finalReport.migrationPassed, true);
  assert.deepEqual(model.seatDiagnostic(state.history.slice(0, 3)), beforeMigration);
});

test('只移动停用标记不算换数字，固定卷的错答追问也能驱动下轮定向出题', () => {
  const state = model.emptyState();
  const round = state.draft = model.startRound('review', [], options);
  const id = round.questionIds.find(id => bank.getQuestion(id).scenario?.form === 'compare');
  const question = bank.getQuestion(id);
  finish(state, { [id]: [question.fields[0].expected === '够' ? '不够' : '够'] });
  assert.ok(model.recordProbe(state.history[0], id, String(question.scenario.tables), end));
  const duplicate = bank.seating.build('compare', { ...question.scenario, closed: (question.scenario.closed + 1) % question.scenario.tables });
  const report = model.seatDiagnostic([...state.history, {
    questionIds: [duplicate.id], answers: { [duplicate.id]: correct(duplicate.id) }, finishedAt: '2026-12-10T00:00:00Z'
  }]);
  assert.equal(report.issue.finding, 'table-count');
  assert.equal(report.retest.length, 0);
  assert.equal(report.migration.length, 0);
  const next = model.startRound('review', state.history, options);
  const target = next.questionIds.map(bank.getQuestion).find(question => question.typeId === 'enough');
  const { shortage } = bank.seating.solve(target.scenario);
  assert.ok(shortage > 0 && shortage <= target.scenario.seats);
});

test('智能测验初测未覆盖所有题型时拒绝提前结束', () => {
  const round = model.startRound('adaptive', [], options);
  const id = round.questionIds[round.current];
  round.answers[id] = correct(id);
  assert.ok(model.confirmAdaptive(round));
  const request = model.adaptiveRequest(round, [], options);
  assert.ok(model.applyAdaptivePlan(round, request, { action: 'stop', ids: [] }));
  assert.equal(round.adaptive.stop, null, '还有未测题型时不能接受结束决定');
});

test('智能测验在本地接管时返回不合规的规则和实际选题数', () => {
  const round = model.startRound('adaptive', [], options);
  for (const id of round.questionIds.slice(0, 2)) {
    round.answers[id] = correct(id);
    assert.ok(model.confirmAdaptive(round));
  }
  const request = model.adaptiveRequest(round, [], options);
  const distinct = items => [...new Map(items.map(item => [item.type, item.id])).values()];
  const uncovered = distinct(request.candidates.filter(item => item.coverage));
  const tested = distinct(request.candidates.filter(item => !item.coverage));
  assert.equal(request.coverageSlots, 2);
  assert.equal(request.slots, 3);
  assert.equal(tested.length, 2);

  function decision(action, ids) {
    const copy = structuredClone(round);
    let rejections;
    assert.ok(model.applyAdaptivePlan(copy, request, { action, ids }, details => { rejections = details; }));
    assert.equal(copy.adaptive.source, rejections ? 'local' : 'agent');
    return rejections;
  }

  assert.deepEqual(decision('continue', [...tested, uncovered[0]]), [{
    rule: 'insufficient_coverage', required: 2, actual: 1, coverageIds: [uncovered[0]]
  }]);
  assert.deepEqual(decision('continue', [uncovered[0], uncovered[1], 'outside-candidate-pool']), [{
    rule: 'question_outside_candidates', positions: [3]
  }]);
  assert.deepEqual(decision('continue', uncovered.slice(0, 2)), [{ rule: 'wrong_question_count', required: 3, actual: 2 }]);
  assert.deepEqual(decision('continue', [uncovered[0], uncovered[1], uncovered[0]]), [{ rule: 'duplicate_question', positions: [3] }]);
  assert.deepEqual(decision('stop', []), [{ rule: 'coverage_pending', remaining: request.coverageRemaining }]);
  const duplicateType = request.candidates.filter(item => item.type === request.candidates.find(item => item.id === uncovered[0]).type);
  const sameTypePair = [...new Set(duplicateType.map(item => item.id))].slice(0, 2);
  assert.equal(sameTypePair.length, 2);
  assert.deepEqual(decision('continue', [...sameTypePair, uncovered[1]]), [{ rule: 'duplicate_question_type', groups: [sameTypePair] }]);
  assert.equal(decision('continue', uncovered.slice(0, 3)), undefined);
});

test('即使 Agent 每次优先追测错题，所有题型都保留基础出题机会', () => {
  const round = model.startRound('adaptive', [], options);
  const tested = new Map();
  while (!round.adaptive.stop && round.current < bank.types.length * 2) {
    const id = round.questionIds[round.current];
    const question = bank.getQuestion(id);
    round.answers[id] = question.fields.map(field =>
      field.options ? field.options.find(option => option !== field.expected) : String(field.expected + 1));
    assert.ok(model.confirmAdaptive(round));
    const review = round.adaptive.seatReview;
    if (review?.current) {
      reachSeatStep(review.current, 'tables');
      submitSeatStep(review.current, 'tables', [String(question.scenario.tables)]);
      assert.notEqual(finishAfterGuidance(seat, review, end), null);
    }
    tested.set(question.typeId, (tested.get(question.typeId) ?? 0) + 1);
    if (round.adaptive.stop) break;
    const request = model.adaptiveRequest(round, [], options);
    const ids = [...request.candidates].sort((left, right) =>
      Number(right.type === request.answers.at(-1).type) - Number(left.type === request.answers.at(-1).type))
      .slice(0, request.slots).map(item => item.id);
    assert.ok(model.applyAdaptivePlan(round, request, { action: 'continue', ids }));
  }
  assert.equal(tested.size, bank.types.length, '错题加测不能挤掉其他题型的基础题');
  assert.ok([...tested.values()].every(count => count <= 2), '同一题型的加测次数有独立上限');
});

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
  const retest = afterFirst.candidates.find(item => !item.coverage);
  const firstTests = [...new Map(afterFirst.candidates.filter(item => item.coverage && !afterFirst.buffer.includes(item.id))
    .map(item => [item.type, item.id])).values()];
  const newBuffer = [retest.id, ...firstTests.slice(0, 2)];
  assert.ok(model.applyAdaptivePlan(round, afterFirst, { action: 'continue', ids: newBuffer }));
  assert.equal(round.adaptive.source, 'agent');
  assert.deepEqual(round.questionIds, [first, second, ...newBuffer]);
  assert.equal(confirm(), second);
  while (!request().canStop) {
    assert.ok(model.applyAdaptivePlan(round, request(), undefined));
    confirm();
  }
  const displayed = round.questionIds[round.current];
  assert.ok(displayed);
  assert.ok(model.applyAdaptivePlan(round, request(), { action: 'stop', ids: [] }));
  assert.equal(round.questionIds.at(-1), displayed);
  assert.equal(round.questionIds.length, round.current + 1);
  assert.equal(model.finishAdaptive(state, null), null);
  assert.equal(confirm(), displayed);
  assert.ok(model.validData(state));
  const summary = { overview: '先检查不同问法。', findings: [{ ids: [displayed], observation: '答对一道。', practice: '换情境复测。' }] };
  assert.equal(model.finishAdaptive(state, summary, end), 0);
  assert.equal(state.draft, null);
  assert.deepEqual(state.history[0].adaptive.summary, { source: 'agent', ...summary });
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('旧版智能测验仍能在覆盖不足时恢复原有进度和历史', () => {
  const state = model.emptyState();
  const round = state.draft = model.startRound('adaptive', [], options);
  round.blueprint = 'adaptive-1';
  round.questionIds.slice(0, 2).forEach(id => { round.answers[id] = correct(id); });
  const heldAnswer = round.answers[round.questionIds[1]];
  assert.ok(model.confirmAdaptive(round));
  assert.ok(model.applyAdaptivePlan(round, model.adaptiveRequest(round, [], options), { action: 'stop', ids: [] }));
  assert.equal(round.adaptive.stop, 'agent');
  assert.deepEqual(round.answers[round.questionIds[round.current]], heldAnswer);
  assert.ok(model.validData(state));
  assert.ok(model.confirmAdaptive(round));
  assert.equal(model.finishAdaptive(state, null, end), 0);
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
  const state = model.emptyState();
  state.draft = model.startRound('full', [], options);
  state.seatReview = seat.empty();
  const trial = state.seatReview.current = seat.start([], options);
  const question = seat.questionFor(trial);
  trial.original = trial.draft = question.fields[0].options.find(value => value !== question.fields[0].expected);
  reachSeatStep(trial, 'tables');
  assert.ok(seat.select(trial, 'tables', 'agent'));
  assert.ok(seat.update(trial, 0, String(question.diagram.tables)));
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.ok(seat.complete(trial));
  assert.equal(finishAfterGuidance(seat, state.seatReview, end), 0);
  assert.deepEqual(trial.attempts.at(-1).correct, [false]);
  assert.equal(trial.finding.code, 'table-count');
  assert.deepEqual(trial.finding, { code: 'table-count', stepId: 'tables' });
  assert.equal(trial.original, trial.draft);
  assert.equal(state.history.length, 0);
  assert.equal(state.draft.questionIds.length, 60);
  assert.ok(model.validData(state));
  trial.finding.evidence = '旧版保存的错因说明';
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  trial.attempts.at(-1).correct[0] = true;
  assert.equal(model.validData(state), false);
});

test('重点复测使用座位题归因加出一道变式，换题独立答对后恢复普通配额', () => {
  const state = model.emptyState();
  for (let index = 0; index < 4; index++) {
    state.draft = model.startRound('full', state.history, options);
    finish(state, Object.fromEntries(state.draft.questionIds.map(id => [id, correct(id)])));
  }
  state.seatReview = seat.empty();
  const trial = state.seatReview.current = seat.start([], { ...options, now: end });
  const question = seat.questionFor(trial);
  trial.original = trial.draft = question.fields[0].options.find(value => value !== question.fields[0].expected);
  reachSeatStep(trial, 'tables');
  assert.ok(seat.select(trial, 'tables', 'local'));
  assert.ok(seat.update(trial, 0, String(question.diagram.tables)));
  assert.ok(seat.complete(trial));
  const reviewedAt = '2026-12-09T00:21:00Z';
  assert.equal(finishAfterGuidance(seat, state.seatReview, reviewedAt), 0);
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
  assert.equal(finishAfterGuidance(seat, state.seatReview, latest.finishedAt), 1);
  assert.equal(model.profile(state.history, seatTrials).enough.seatRetest, null);
});

test('旧版座位题选错算式后仍可回查读图，分步答对时保留待复测证据', () => {
  const makeWrongTrial = () => {
    const trial = seat.start([], options);
    trial.version = 1;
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

test('座位场景原题与 Review 共用数量关系，支持恰好坐满、换数字与换问法', () => {
  const { seating } = bank;
  const scene = { tables: 6, seats: 4, closed: 2, occupied: 0, arriving: 20 };
  const compare = seating.build('compare', scene);
  assert.match(compare.explanation, /恰好坐满/);
  assert.equal(model.grade(compare, ['够']), 'correct');
  assert.deepEqual(bank.getQuestion(compare.id), compare);
  assert.equal(bank.getQuestion('enough:seat-v1:compare:6-4-6-0-20'), undefined);
  const records = seat.empty();
  const trial = records.current = seat.startForQuestion(compare.id, '不够', start);
  const steps = seat.stepsFor(trial);
  assert.deepEqual(steps.map(step => step.fields.at(-1).expected), ['够', 5, '5 × 4', 20, '＝', '够']);
  submitSeatStep(trial, 'exact-capacity', ['不够']);
  assert.equal(finishAfterGuidance(seat, records, end), 0);
  const same = records.current = seat.start(records.history, options);
  const retest = seat.questionFor(same);
  assert.equal(retest.form, compare.form);
  assert.equal(seating.solve(retest.scenario).sign, '＝');
  assert.notEqual(seating.solve(retest.scenario).capacity, 20);
  assert.ok(seat.updateOriginal(same, '够'));
  same.original = same.draft;
  assert.equal(finishAfterGuidance(seat, records, end), 1);
  const migration = records.current = seat.start(records.history, options);
  const changed = seat.questionFor(migration);
  assert.equal(changed.form, 'seating-shortage');
  assert.match(changed.prompt, /已经坐了.+又来了/);
  const solved = seating.solve(changed.scenario);
  assert.equal(changed.fields[0].expected, solved.shortage);
  assert.equal(seat.stepsFor(migration).find(step => step.id === 'free').fields[0].expected, solved.free);
  assert.ok(seat.updateOriginal(migration, String(solved.shortage + 1)));
  migration.original = migration.draft;
  reachSeatStep(migration, 'free');
  submitSeatStep(migration, 'free', [String(solved.free)]);
  assert.ok(seat.select(migration, 'shortage', 'agent'));
  assert.ok(seat.update(migration, 0, String(solved.shortage)));
  assert.ok(seat.validData(JSON.parse(JSON.stringify(records))));
});

test('旧座位图的历史追问仍可按原题和原答案恢复', () => {
  const legacy = bank.getQuestion('enough:transfer-table-out-of-use-6-4-short');
  const trial = seat.startForQuestion(legacy.id, '够', start);
  trial.version = 1;
  assert.equal(seat.stepsFor(trial).find(step => step.id === 'comparison').fields[0].expected, '＜');
  submitSeatStep(trial, 'comparison', ['＞']);
  const record = { current: trial, history: [] };
  assert.equal(finishAfterGuidance(seat, record, end), 0);
  assert.ok(seat.validData(JSON.parse(JSON.stringify(record))));
});

test('智能测验可抽到实时生成的座位题，追问后为 Agent 提供复测和迁移候选', () => {
  const state = model.emptyState();
  const round = state.draft = model.startRound('adaptive', [], options);
  function confirm(value) {
    const id = round.questionIds[round.current];
    round.answers[id] = value ?? correct(id);
    assert.ok(model.confirmAdaptive(round));
  }
  // 让当前题稳定为非座位题，便于检查缓冲区的选择顺序。
  const initial = model.adaptiveRequest(round, [], options);
  assert.notEqual(bank.getQuestion(initial.current).typeId, 'enough');
  const boundary = initial.candidates.find(item => item.seatVariant === 'boundary');
  assert.ok(boundary?.id.startsWith('enough:seat-v1:'));
  const different = [...new Map(initial.candidates.filter(item => item.type !== boundary.type).map(item => [item.type, item.id])).values()];
  assert.ok(model.applyAdaptivePlan(round, initial, { action: 'continue', ids: [boundary.id, ...different.slice(0, 2)] }));
  confirm();
  assert.equal(round.questionIds[round.current], boundary.id);
  confirm(['不够']);
  const records = round.adaptive.seatReview;
  assert.equal(records.current.questionId, boundary.id);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.equal(model.confirmAdaptive(round), false);
  submitSeatStep(records.current, 'exact-capacity', ['不够']);
  assert.equal(finishAfterGuidance(seat, records, end), 0);
  const request = model.adaptiveRequest(round, [], options);
  assert.deepEqual(request.seatRetest, { id: boundary.id, finding: 'comparison' });
  const retest = request.candidates.find(item => item.seatVariant === 'retest');
  const transfer = request.candidates.find(item => item.seatVariant === 'migration');
  assert.notEqual(retest.id, boundary.id);
  assert.notEqual(bank.seating.solve(retest.scenario).capacity, bank.seating.solve(boundary.scenario).capacity);
  assert.equal(transfer.form, 'seating-shortage');
  assert.ok(transfer.transfer);
  const otherTypes = [...new Map(request.candidates.filter(item => item.coverage).map(item => [item.type, item.id])).values()];
  const sameFormRound = JSON.parse(JSON.stringify(round));
  assert.ok(model.applyAdaptivePlan(sameFormRound, request, { action: 'continue', ids: [retest.id, ...otherTypes.slice(0, 2)] }));
  assert.equal(sameFormRound.adaptive.source, 'agent');
  assert.equal(sameFormRound.questionIds[sameFormRound.current + 1], retest.id);
  assert.ok(model.applyAdaptivePlan(round, request, { action: 'continue', ids: [transfer.id, ...otherTypes.slice(0, 2)] }));
  assert.equal(round.adaptive.source, 'agent');
  assert.equal(round.questionIds[round.current + 1], transfer.id);
  confirm();
  assert.equal(round.questionIds[round.current], transfer.id);
  confirm();
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('各类基础题可按需生成，已有迁移题位也可生成，已见实例会让位给新题', () => {
  for (const type of bank.types) {
    if (type.id === 'enough') continue;
    const tiers = type.ids.some(id => bank.getQuestion(id).transfer) ? [false, true] : [false];
    for (const transfer of tiers) {
      const seen = [];
      for (let sample = 0; sample < 10; sample++) {
        const question = bank.variants.generate(type.id, { transfer, seen, random: options.random });
        assert.ok(question, type.id);
        assert.equal(question.typeId, type.id);
        assert.equal(question.transfer, transfer);
        assert.ok(question.prompt && question.explanation && question.fields.length);
        assert.ok(!seen.some(item => item.id === question.id), question.id);
        assert.deepEqual(bank.getQuestion(question.id), question);
        for (const { expected, options: choices } of question.fields) {
          if (choices) {
            assert.equal(new Set(choices).size, choices.length, question.id);
            assert.ok(choices.includes(expected), question.id);
          } else assert.ok(Number.isInteger(expected) && expected >= 0 && expected <= 999, question.id);
        }
        assert.equal(model.grade(question, correct(question.id)), 'correct');
        seen.push(question);
      }
    }
  }
  assert.equal(bank.getQuestion('angle:param-v1:acute:90-45'), undefined);
  assert.equal(bank.getQuestion('carry:param-v1:exact-ten:08-32'), undefined);
  assert.equal(bank.getQuestion('intervals:param-v1:no-ends:6-5-0'), undefined);
});

test('生成题的边界条件、图示和多字段答案符合题意', () => {
  const expected = {
    'carry:param-v1:exact-ten:18-32': [50],
    'borrow:param-v1:zero-ones:70-21': [49],
    'parentheses:param-v1:subtract-difference:35-24-17': [7, 28],
    'given-difference:param-v1:reverse-and-sum:36-7-1': [29, 65],
    'unit-price:param-v1:compare-labels:3-5-6-6': ['一样'],
    'array:param-v1:missing-dot:4-6-2': [23],
    'ruler:param-v1:compare-pencil:4-10-4': ['＜'],
    'segments:param-v1:all-segments:7-2-4': [11],
    'intervals:param-v1:no-ends:6-5': [5],
    'clock:param-v1:clock-plus:9-53-12': [10, 5],
    'elapsed:param-v1:activity-with-break:8-35-18-9-21': [39],
    'arrangement:param-v1:even-numbers:0-2-5': [3],
    'view:param-v1:remove-one:0-1-2-0-2': ['●']
  };
  for (const [id, values] of Object.entries(expected)) {
    assert.deepEqual(bank.getQuestion(id).fields.map(answer => answer.expected), values, id);
  }
});

test('普通复测和智能出题都为 30 类提供新生成实例并可恢复原题', () => {
  const state = model.emptyState();
  state.draft = model.startRound('review', [], options);
  const questions = state.draft.questionIds.map(bank.getQuestion);
  const generated = questions.filter(item => item.parameters || item.scenario);
  assert.equal(new Set(generated.map(item => item.typeId)).size, 30);
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.deepEqual(JSON.parse(JSON.stringify(state.draft)).questionIds.map(bank.getQuestion), questions);

  const fresh = model.startRound('adaptive', [], options);
  const request = model.adaptiveRequest(fresh, [], options);
  const choices = [...request.candidates.map(({ id }) => bank.getQuestion(id)), bank.getQuestion(request.current)];
  assert.equal(new Set(choices.filter(item => item.parameters || item.scenario).map(item => item.typeId)).size, 30);
});
