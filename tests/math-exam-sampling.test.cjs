const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/math/';
const bank = require(folder + 'math-assessment-bank.js');
const model = require(folder + 'math-assessment-model.js');
const sources = require(folder + 'math-assessment-sources.js');
const review = require(folder + 'math-question-review.js');
const { finishAfterGuidance } = require('./math-guidance-helpers.cjs');

const now = '2026-12-11T08:00:00Z';
const options = { now, random: () => .34 };
const slotFor = id => sources.sourceFor(bank.getQuestion(id))?.slot;
const restore = data => JSON.parse(JSON.stringify(data));

function confirmNext(state, response) {
  const round = state.draft;
  if (round.current === round.questionIds.length) assert.ok(model.refillAdaptive(round, state.history, options));
  const id = round.questionIds[round.current];
  const question = bank.getQuestion(id);
  round.answers[id] = question.fields.map(field => String(field.expected));
  assert.ok(model.confirmAdaptive(round));
  const request = model.adaptiveRequest(round, state.history, options);
  assert.ok(model.applyAdaptivePlan(round, request, response?.(request)));
  assert.deepEqual(round.questionIds.slice(-request.examIds.length), request.examIds);
  model.archiveStream(state, now, options);
  assert.ok(model.validData(restore(state)));
  return id;
}

test('综合练习按真题槽组题，外部重排和归档不会冲掉配额', () => {
  const state = model.emptyState();
  state.draft = model.startExamStream(null, [], options);
  const seen = [];
  for (let index = 0; index < 28; index++) {
    const id = confirmNext(state, request => ({ action: 'continue', ids: [...request.examIds].reverse() }));
    const question = bank.getQuestion(id);
    seen.push(slotFor(id));
    assert.equal(seen.at(-1), sources.slots[index % sources.slots.length], id);
    assert.ok(sources.sourceFor(question).refs.length);
    assert.equal(state.draft.adaptive.source, 'local');
  }
  assert.equal(state.history.length, 1);
  assert.ok(model.isExamStream(state.history[0]));
  assert.ok(model.isExamStream(state.draft));
  assert.deepEqual(seen.slice(0, 12), sources.slots);
});

test('延期的题跨归档只占原来的槽一次', () => {
  const state = model.emptyState();
  state.draft = model.startExamStream(null, [], options);
  const skipped = state.draft.questionIds[0];
  assert.equal(slotFor(skipped), sources.slots[0]);
  assert.ok(model.deferQuestion(state.draft));
  for (let index = 1; index <= 28; index++) {
    const id = confirmNext(state);
    assert.notEqual(id, skipped);
    assert.equal(slotFor(id), sources.slots[index % sources.slots.length], id);
  }
  assert.equal(state.history.length, 1);
  assert.ok(!state.history[0].questionIds.includes(skipped));
  assert.equal(state.history[0].deferred, undefined);
  assert.deepEqual(state.draft.deferred, [skipped]);
});

test('错题可立即复测，此后补上尚未练过的真题槽', () => {
  const state = model.emptyState();
  state.draft = model.startExamStream(null, [], options);
  const { draft } = state;
  const id = draft.questionIds[0];
  const question = bank.getQuestion(id);
  draft.answers[id] = question.fields.map(field => field.options?.find(option => option !== field.expected) ??
    (field.expected === 1 ? '2' : '1'));
  assert.ok(model.confirmAdaptive(draft));
  const records = model.pendingReview(draft);
  const step = review.available(records.current)[0];
  assert.ok(review.select(records.current, step.id, 'local'));
  for (const [index, field] of step.fields.entries()) {
    const wrong = field.options?.find(option => option !== field.expected) ?? (field.expected === 1 ? '2' : '1');
    assert.ok(review.update(records.current, index, wrong));
  }
  assert.ok(review.complete(records.current));
  assert.ok(finishAfterGuidance(review, records, now));
  assert.ok(model.scheduleReviewRetest(state, records.history[0], options));
  const retest = draft.questionIds[draft.current];
  assert.notEqual(retest, id);
  assert.equal(slotFor(retest), slotFor(id));
  assert.ok(model.isReviewRetest(state, bank.getQuestion(retest)));
  assert.equal(confirmNext(state), retest);
  assert.equal(slotFor(confirmNext(state)), sources.slots[1]);
});

test('已有综合草稿保留当前题、延期题和已填写题，专项仍抽本专项', () => {
  const draft = model.startStream(null, [], options);
  const skipped = 'order:param-v1:grouped-subtract:7-7-1';
  const active = 'optimization:param-v1:queue-order:1-5-10-2';
  const carried = 'classification:param-v1:choose-rule:0-3-3';
  const untouched = 'optimization:param-v1:cake-cuts:3';
  draft.questionIds = [skipped, active, carried, untouched];
  draft.answers[skipped] = [bank.getQuestion(skipped).fields[0].expected, ''];
  assert.ok(model.deferQuestion(draft));
  draft.adaptive.carried = 2;
  draft.answers[active] = ['5'];
  draft.answers[carried] = [String(bank.getQuestion(carried).fields[0].expected)];
  assert.ok(model.validData({ draft, history: [] }));

  const state = { draft: model.startExamStream(draft, [], options), history: [] };
  assert.ok(model.isExamStream(state.draft));
  assert.notEqual(state.draft, draft);
  assert.deepEqual(state.draft.questionIds.slice(0, 2), [active, carried]);
  assert.deepEqual(state.draft.answers, draft.answers);
  assert.deepEqual(state.draft.deferred, [skipped]);
  assert.ok(!state.draft.questionIds.includes(untouched));
  assert.ok(state.draft.questionIds.slice(2).every(slotFor));
  assert.ok(model.canUndoSkip(state.draft));
  assert.ok(model.undoSkip(state.draft));
  assert.deepEqual(state.draft.questionIds.slice(0, 3), [skipped, active, carried]);
  assert.ok(model.validData(restore(state)));

  assert.ok(model.switchPractice(state, 'optimization/cake-cuts', options));
  const specialized = state.draft;
  assert.equal(model.startExamStream(specialized, state.history, options), specialized);
  assert.equal(model.isExamStream(specialized), false);
  assert.ok(model.adaptiveRequest(specialized, state.history, options).candidates
    .every(candidate => bank.getQuestion(candidate.id).form === 'cake-cuts'));
  assert.ok(model.switchPractice(state, null, options));
  assert.equal(model.startExamStream(state.draft, state.history, options), state.draft);
  assert.deepEqual(state.draft.questionIds.slice(0, 3), [skipped, active, carried]);
  assert.ok(model.validData(restore(state)));
});

test('综合流扩展到全题库时保留原题、作答、延期和回退状态', () => {
  const state = model.emptyState();
  state.draft = model.startExamStream(null, [], options);
  const confirmed = confirmNext(state);
  const old = state.draft;
  const skipped = old.questionIds[old.current];
  old.answers[skipped] = bank.getQuestion(skipped).fields.map(field => String(field.expected));
  assert.ok(model.deferQuestion(old));
  const current = old.questionIds[old.current];
  const newStream = model.startStream(old, state.history, options);
  assert.equal(model.isExamStream(old), true);
  assert.equal(model.isExamStream(newStream), false);
  assert.equal(newStream.current, old.current);
  assert.equal(newStream.questionIds[newStream.current], current);
  assert.deepEqual(newStream.answers, old.answers);
  assert.deepEqual(newStream.deferred, [skipped]);
  assert.ok(model.canUndoSkip(newStream));
  const request = model.adaptiveRequest(newStream, state.history, options);
  const types = new Set(request.candidates.map(({ id }) => bank.getQuestion(id).typeId));
  assert.ok(['classification', 'direction', 'optimization'].every(type => types.has(type)));
  assert.equal(request.candidates.some(({ id }) => id === skipped), false);
  assert.ok(model.undoSkip(newStream));
  assert.deepEqual(newStream.questionIds.slice(0, 3), [confirmed, skipped, current]);
  assert.ok(model.validData(restore({ ...state, draft: newStream })));
  assert.equal(model.startStream(newStream, state.history, options), newStream);
});
