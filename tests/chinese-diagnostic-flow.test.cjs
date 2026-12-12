const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/chinese/';
const M = require(folder + 'diagnostic-model.js');
const flow = require(folder + 'diagnostic-flow.js');
const review = require(folder + 'diagnostic-review.js');
const reading = require(folder + 'diagnostic-reading.js');
const sources = require(folder + 'diagnostic-sources.js');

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
    assert.ok(sources.forType(type.id)?.location, type.id);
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

test('结构化阅读的生成题可恢复，材料改名后仍记为同一家族', () => {
  for (const form of reading.forms.filter(form => form.generated)) {
    const ids = new Set();
    for (let actor = 0; actor < 4; actor++) {
      for (let time = 0; time < 3; time++) {
        let slot = 0;
        const candidates = reading.candidates(form.id, () => slot++ % 2 ? (time + .5) / 3 : (actor + .5) / 4);
        for (const id of candidates) {
          const q = M.getQuestion(id);
          assert.equal(q.id, id);
          assert.equal(q.form, form.id);
          assert.equal(q.options.filter(option => option === q.correct).length, 1);
          assert.ok(q.probes.every(step => q.passage.includes(step.correct)), id);
          ids.add(id);
        }
      }
    }
    assert.equal(ids.size, 96);
    assert.equal(new Set([...ids].map(id => M.variants.materialKey(M.getQuestion(id)))).size, 8);
  }
  const direct = M.getQuestion('zh2:read-reason:stated-cause:umbrella-0-0');
  const inferred = M.getQuestion('zh2:read-reason:combine-clues:umbrella-1-2');
  const result = M.getQuestion('zh2:read-reason:cause-or-result:umbrella-2-1');
  const evidence = M.getQuestion('zh2:read-evidence:evidence-pair:umbrella-0-0');
  assert.equal(direct.correct, '小岚没带伞，出门会淋雨');
  assert.match(direct.passage, /小安想：“小岚没带伞，出门会淋雨。”/u);
  assert.equal(inferred.correct, direct.correct);
  assert.ok(!inferred.passage.includes(inferred.correct));
  assert.equal(result.correct, '小岚撑着伞出了校门');
  assert.equal(evidence.correct, '上午，小安注意到教室外下起了雨。小岚没有带雨伞。');
  assert.equal(M.getQuestion('zh2:read-reason:combine-clues:umbrella-4-2'), undefined);
});

test('荔湾真题变式从不同自然段取证，旧题草稿保留且不进入新排题', () => {
  const form = M.variants.formsFor('read-reason').find(form => form.id === 'combine-clues');
  assert.equal(form.ids.length, 5);
  for (const id of form.ids) {
    const q = M.getQuestion(id);
    assert.equal(q.examSource.id, '2020-广州市荔湾区-chinese');
    assert.match(q.stem, /的原因是（　　）。（填序号）$/u);
    const [first, second] = q.passage.split('\n\n').slice(1);
    assert.ok(first.includes(q.probes[0].correct));
    assert.ok(second.includes(q.probes[1].correct));
    assert.ok(q.options.filter(option => option !== q.correct).every(option => q.passage.includes(option)));
    assert.ok(!q.passage.includes(q.correct));
  }
  const state = flow.empty();
  flow.switchScope(state, 'read-reason/combine-clues');
  const old = 'zh2:read-reason:combine-clues:door-0-0';
  const original = setCurrent(state, old);
  state.current.answer = original.options[1];
  state.buffer = ['zh2:read-reason:combine-clues:umbrella-0-0'];
  assert.ok(flow.validState(reload(state)));
  assert.ok(flow.plannerRequest(state).candidates.every(candidate => form.ids.includes(candidate.id)));
  assert.equal(flow.submit(state, now).answer, original.options[1]);
});

test('新增词句问法分别核对提示语位置和句子主干', () => {
  const cases = [
    ['zh1:punctuation:speech-before:books', '：', '整段话的前面'],
    ['zh1:punctuation:speech-between:books', '，', '两段话的中间'],
    ['zh1:sentence-rewrite:keep-essential:window', '值日生关上了窗户。', '窗户'],
    ['zh1:read-reference:competing-people:table', '小禾', '小禾负责用布擦桌子。']
  ];
  for (const [id, answer, clue] of cases) {
    const q = M.getQuestion(id);
    const state = flow.empty();
    assert.equal(q.correct, answer);
    setCurrent(state, id, different(q));
    const wrong = flow.submit(state, now);
    const step = review.pickStep(wrong);
    assert.equal(step.correct, clue);
    assert.ok(review.update(wrong, clue));
    assert.ok(flow.completeReview(state));
    assert.equal(wrong.diagnostic.attempts[0].correct, true);
  }
});

test('排序新版交代先后，旧题可回看但已缓冲的旧题不再排入', () => {
  const oldId = 'zh1:read-order:events:flowerpot';
  const newId = oldId + '-sequenced';
  const before = M.getQuestion(oldId);
  const after = M.getQuestion(newId);
  assert.match(before.passage, /浇了水，并和同桌约好/u);
  assert.match(after.passage, /先给花浇了水，再和同桌约好/u);
  assert.deepEqual(before.options, after.options);
  assert.equal(M.outcome({ id: newId, answer: [after.options[0], after.options[2], after.options[1], after.options[3]] }), 'wrong');
  const state = flow.empty();
  assert.ok(flow.switchScope(state, 'read-order/events'));
  state.buffer = [oldId, newId];
  assert.ok(flow.validState(state));
  assert.ok(flow.apply(state, flow.plannerRequest(state)));
  assert.ok(!state.buffer.includes(oldId));
  assert.ok(flow.validState(reload(state)));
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
  const request = flow.plannerRequest(state, () => .6);
  assert.ok(flow.apply(state, request));
  assert.equal(flow.apply(state, request, { action: 'continue', ids: [state.buffer[0]] }), false);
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

test('独立的专项草稿和跳过撤销可刷新，下一题已经填写的值照常续做', () => {
  let state = flow.empty();
  assert.ok(flow.next(state));
  const comprehensive = state.current;
  assert.ok(flow.switchScope(state, 'read-reason/combine-clues'));
  assert.ok(flow.next(state));
  const first = state.current;
  const firstQuestion = M.getQuestion(first.id);
  first.answer = different(firstQuestion);
  assert.ok(flow.show(state));
  assert.ok(flow.skip(state));
  assert.ok(flow.next(state));
  const second = state.current;
  second.answer = M.getQuestion(second.id).correct;
  assert.ok(flow.show(state));
  state = reload(state);
  assert.ok(flow.validState(state));
  assert.equal(state.records.length, 0);
  assert.ok(flow.undoSkip(state));
  assert.deepEqual(state.current, first);
  assert.deepEqual(state.carried, [second]);
  assert.equal(flow.show(state), false);
  assert.equal(state.exposures[first.id], 1);
  assert.ok(flow.switchScope(state));
  assert.deepEqual(state.current, comprehensive);
  assert.ok(flow.switchScope(state, 'read-reason/combine-clues'));
  assert.deepEqual(state.carried, [second]);
  assert.ok(flow.validState(reload(state)));
  const corrupt = reload(state);
  corrupt.buffer = ['zh1:polyphonic:two-contexts:good-normal'];
  assert.equal(flow.validState(corrupt), false);
});

test('专项推荐只调整未展示的下一题，并拒绝旧请求和其他题型', () => {
  const state = flow.empty();
  assert.ok(flow.switchScope(state, 'read-reason/combine-clues'));
  assert.ok(flow.next(state));
  const shown = state.current;
  const request = flow.plannerRequest(state, () => .56);
  assert.ok(flow.apply(state, request));
  const next = state.buffer[0];
  assert.ok(flow.apply(state, request, { action: 'continue', ids: [next] }));
  assert.equal(state.current, shown);
  assert.equal(state.recommended, next);
  assert.equal(flow.apply(state, request, { action: 'continue', ids: ['zh1:polyphonic:two-contexts:good-normal'] }), false);
  assert.ok(flow.switchScope(state, 'language'));
  assert.equal(flow.apply(state, request, { action: 'continue', ids: [next] }), false);
  assert.ok(flow.switchScope(state, 'read-reason/combine-clues'));
  assert.equal(state.recommended, next);
  assert.ok(flow.validState(reload(state)));
});

test('提示后的正确答复单独累计，同问法只认不同材料的独立复测', () => {
  const state = flow.empty();
  assert.ok(flow.switchScope(state, 'read-reason/combine-clues'));
  const q = setCurrent(state, 'zh2:read-reason:combine-clues:door-0-0');
  assert.ok(flow.show(state));
  assert.ok(flow.openHelp(state));
  assert.ok(flow.validState(reload(state)));
  assert.ok(flow.closeHelp(state));
  state.current.answer = q.correct;
  assert.ok(flow.submit(state, now));
  const first = flow.report(state);
  assert.equal(first.total.correct, 0);
  assert.equal(first.assisted, 1);
  const stats = first.rows.get('read-reason').forms.find(form => form.id === q.form);
  assert.equal(flow.evidenceLabel(stats.evidence), '待独立验证');

  const sameStory = M.getQuestion('zh2:read-reason:combine-clues:door-2-1');
  setCurrent(state, sameStory.id, sameStory.correct);
  assert.ok(flow.submit(state, now));
  assert.ok(flow.apply(state, flow.plannerRequest(state, () => .71)));
  assert.ok(flow.next(state));
  const retest = M.getQuestion(state.current.id);
  assert.equal(retest.form, q.form);
  assert.notEqual(M.variants.materialKey(retest), M.variants.materialKey(q));
  state.current.answer = retest.correct;
  assert.ok(flow.submit(state, now));
  assert.ok(flow.plannerRequest(state, () => .71).candidates.every(item => !item.retest));
  assert.equal(flow.report(state).total.correct, 2);
});
