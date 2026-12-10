const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/chinese/';
const M = require(folder + 'diagnostic-model.js');
const flow = require(folder + 'diagnostic-flow.js');
const review = require(folder + 'diagnostic-review.js');

const now = '2026-12-10T00:00:00Z';
const reload = value => JSON.parse(JSON.stringify(value));
const score = q => q.kind === 'order' ? [...q.options] : q.kind === 'open' ? true : q.correct;
const different = q => q.kind === 'order' ? [...q.options].reverse() : q.kind === 'choice' ? q.options.find(value => value !== q.correct) : '换成别的字';
const setCurrent = (state, id, answer = null) => {
  const q = M.getQuestion(id);
  state.current = { id, options: [...(q.options ?? [])], answer, review: null };
  return q;
};

test('每个参数组合可复现，32 类题型和所有问法都有可判分的追问', () => {
  assert.deepEqual(new Set(review.types), new Set(flow.types.map(type => type.id)));
  const seen = new Set();
  for (const type of flow.types) {
    const forms = M.variants.formsFor(type.id);
    assert.ok(forms.length, type.id);
    for (const form of forms) {
      assert.ok(form.ids.length > 1, form.id);
      assert.ok(new Set(form.ids.map(id => {
        const { stem, context, passage, image, options } = M.getQuestion(id);
        return JSON.stringify([stem, context, passage, image, options]);
      })).size > 1, form.id);
      for (const id of form.ids) {
        const q = M.getQuestion(id);
        assert.ok(!seen.has(id) && q.formLabel && q.parameters, id);
        seen.add(id);
        const state = flow.empty();
        setCurrent(state, id, score(q));
        const expected = q.kind === 'open' ? 'pending' : 'correct';
        assert.equal(flow.status(flow.submit(state, now)), expected, id);
        const steps = review.steps({ id, answer: score(q) }).filter(step => step.id !== 'retry');
        assert.ok(steps.length && steps.every(step => step.stem && step.options.length >= 2 &&
          new Set(step.options).size === step.options.length && step.options.includes(step.correct)), id);
      }
    }
  }
  assert.equal(seen.size, M.variants.size);
});

test('本地连续练习实际抽到每种问法，连续五道限制同类最多两道', () => {
  let seed = 31337;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const state = flow.empty();
  const covered = new Set();
  for (let i = 0; i < 200 && covered.size < M.variants.formsCount; i++) {
    assert.ok(flow.next(state, random));
    const q = M.getQuestion(state.current.id);
    const recent = state.records.slice(-4).map(item => M.getQuestion(item.id).type);
    assert.ok(recent.filter(type => type === q.type).length < 2);
    state.current.answer = score(q);
    assert.ok(flow.submit(state, now));
    covered.add(`${q.type}|${q.form}`);
    assert.ok(flow.apply(state, flow.plannerRequest(state, random), undefined));
  }
  assert.equal(covered.size, M.variants.formsCount);
  assert.ok(flow.validState(reload(state)));
  assert.equal(flow.report(state).total.total, state.records.length);
});

test('各题型错答确认后都进入 Review，生成的专项追问可以实际提交', () => {
  for (const type of flow.types) {
    const state = flow.empty();
    const q = setCurrent(state, M.variants.formsFor(type.id)[0].ids[0]);
    state.current.answer = q.kind === 'open' ? true : different(q);
    const item = flow.submit(state, now);
    if (q.kind === 'open') assert.ok(flow.evaluate(state, item, q.rubric.map(() => false)));
    assert.equal(flow.status(item), 'wrong', type.id);
    assert.equal(flow.activeReview(state), item);
    const step = review.pickStep(item);
    assert.ok(review.choose(item, step.id, 'local'));
    assert.ok(review.update(item, step.options.find(option => option !== step.correct)));
    assert.ok(flow.validState(reload(state)), type.id);
    assert.ok(flow.completeReview(state));
    assert.equal(item.diagnostic.finding.status, 'observed');
    assert.equal(flow.report(state).total.wrong, 1);
    assert.ok(flow.validState(reload(state)), type.id);
  }
});

test('原答和追问分开记录，Agent 可按错的是哪句决定先追问哪句', () => {
  const state = flow.empty();
  const id = 'zh1:polyphonic:two-contexts:good-normal';
  const q = setCurrent(state, id);
  const wrong = different(q);
  state.current.answer = wrong;
  const item = flow.submit(state, now);
  assert.equal(flow.status(item), 'wrong');
  assert.equal(flow.activeReview(state), item);
  assert.equal(flow.next(state), false);
  assert.deepEqual(review.available(item).map(step => step.id), ['first-reading', 'second-reading']);
  assert.ok(review.choose(item, 'second-reading', 'agent'));
  assert.ok(review.update(item, 'hǎo'));
  assert.ok(flow.validState(reload(state)));
  assert.ok(flow.completeReview(state));
  assert.equal(item.diagnostic.finding.code, 'second-reading');
  assert.equal(item.diagnostic.attempts[0].source, 'agent');
  assert.equal(item.answer, wrong);
  assert.equal(flow.report(state).total.wrong, 1);
  assert.equal(flow.observations(state)[0].evidence.status, 'observed');

  assert.ok(flow.next(state));
  const request = flow.plannerRequest(state);
  const original = state.current;
  const ids = request.candidates.slice(0, request.slots).map(candidate => candidate.id);
  assert.ok(flow.apply(state, request, { action: 'pause', ids, reason: '先休息' }));
  assert.equal(state.current, original);
  assert.equal(state.advice, '先休息');
  assert.equal(state.nextSource, 'agent');
  assert.ok(flow.validState(reload(state)));
  assert.ok(flow.apply(state, request, { action: 'continue', ids: ['unknown'] }));
  assert.equal(state.nextSource, 'local');
  state.revision++;
  assert.equal(flow.apply(state, request, { action: 'continue', ids }), false);
});

test('纸笔保持待评，家长复核后才进入追问和成绩', () => {
  const state = flow.empty();
  const note = setCurrent(state, 'zh1:note:compose:return-yu-early', true);
  const pending = flow.submit(state, now);
  assert.equal(flow.status(pending), 'pending');
  assert.equal(flow.activeReview(state), undefined);
  assert.equal(flow.evaluate(state, pending, note.rubric.map(() => true), { source: 'agent', evidence: note.rubric }), false);
  assert.ok(flow.evaluate(state, pending, [true, false, true, false], { note: '漏写放在哪儿。' }));
  assert.equal(flow.status(pending), 'partial');
  assert.equal(flow.activeReview(state), pending);
  assert.equal(pending.note, '漏写放在哪儿。');
  const step = review.pickStep(pending);
  assert.equal(step.id, 'note-purpose');
  assert.ok(review.update(pending, step.correct));
  assert.ok(flow.completeReview(state));
  assert.equal(pending.diagnostic.finding.status, 'unresolved');
  assert.ok(flow.validState(reload(state)));
  const corrupt = reload(state);
  corrupt.records[0].diagnostic.attempts[0].correct = false;
  assert.equal(flow.validState(corrupt), false);
});

test('旧测试内容迁移保留正式成绩和各题的独立草稿', () => {
  const make = id => M.createRound('full', [], { id, startedAt: now, random: () => .3 });
  const old = make('old');
  old.finishedAt = now;
  old.items[0].answer = score(M.getQuestion(old.items[0].id));
  const past = old.items.find(item => M.getQuestion(item.id).type === 'picture');
  past.answer = true;
  past.review = [true, false, true, true, false];
  const active = make('active');
  active.current = 1;
  active.items[1].answer = score(M.getQuestion(active.items[1].id));
  const ordering = active.items.find(item => M.getQuestion(item.id).kind === 'order');
  ordering.answer = ordering.options.slice(0, 1);
  const legacy = { active, history: [old] };
  assert.ok(M.validData(legacy));
  const state = flow.migrate(reload(legacy));
  assert.deepEqual(state.current, active.items[1]);
  assert.deepEqual(state.carried, [ordering]);
  assert.equal(flow.status(state.records[1]), 'partial');
  assert.equal(state.records.length, 2);
  assert.equal(flow.activeReview(state), undefined);
  assert.ok(flow.validState(reload(state)));
});
