const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/math/';
const bank = require(folder + 'math-assessment-bank.js');
const model = require(folder + 'math-assessment-model.js');
const review = require(folder + 'math-question-review.js');
const seat = require(folder + 'math-seat-review.js');
const guidance = require(folder + 'math-review-guidance.js');
const visuals = require(folder + 'math-review-visuals.js');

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
  assert.equal(review.registeredTypes.length, bank.streamTypes.length);
  const check = question => {
    const isSeating = Boolean(question.scenario);
    const protocol = isSeating ? seat : review;
    const original = wrong(question);
    const trial = protocol.startForQuestion(question.id, isSeating ? original[0] : original, now);
    const checks = protocol.stepsFor(trial).filter(step => step.id !== 'retry');
    assert.ok(checks.length > 0, question.id);
    assert.equal(new Set(checks.map(step => step.id)).size, checks.length, question.id);
    const byId = new Map(checks.map(step => [step.id, step]));
    const completed = new Set();
    function verifyDependencies(step, active = new Set()) {
      assert.ok(step && !active.has(step.id), `有未知依赖或循环依赖 ${question.id}`);
      if (completed.has(step.id)) return;
      active.add(step.id);
      for (const id of step.requires ?? []) verifyDependencies(byId.get(id), active);
      active.delete(step.id);
      completed.add(step.id);
    }
    for (const step of checks) {
      verifyDependencies(step);
      assert.ok(step.prompt && step.title && step.fields.length, question.id);
      assert.ok((step.targets ?? []).every(index => Number.isInteger(index) && question.fields[index]), question.id);
      assert.ok((step.signals ?? []).every(({ index, value }) => question.fields[index] && ['number', 'string'].includes(typeof value)), question.id);
      for (const field of step.fields) {
        if (field.options) assert.ok(field.options.length >= 2 && field.options.includes(field.expected), question.id);
        else assert.ok(Number.isInteger(field.expected) && field.expected >= 0 && field.expected <= 999, question.id);
      }
    }
  };
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      for (const position of [0, .05, .25, .5, .71, .86, .999]) check(sample(type, variant, position));
    }
    for (const id of type.ids) check(bank.getQuestion(id));
  }
});

test('每种问法及旧题都能生成与题面对应的图示数据', () => {
  const check = question => {
    const diagram = visuals.overview(question);
    assert.ok(diagram?.kind, question.id);
    const checkValues = value => {
      assert.notEqual(value, undefined, question.id);
      if (typeof value === 'number') assert.ok(Number.isFinite(value), question.id);
      if (value && typeof value === 'object') Object.values(value).forEach(checkValues);
    };
    checkValues(diagram);
    if (question.diagram) assert.equal(diagram, question.diagram, question.id);
  };
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      for (const position of [0, .05, .25, .5, .71, .86, .999]) check(sample(type, variant, position));
    }
    for (const id of type.ids) check(bank.getQuestion(id));
  }
  const ruler = bank.getQuestion('ruler:param-v1:place-endpoint:3-4-1');
  assert.deepEqual(visuals.overview(ruler), { kind: 'review-ruler', known: 7, fromRight: true });
  const ribbon = bank.getQuestion('length-convert:param-v1:overlap-joined:20-22-4-1');
  assert.ok(visuals.overview(ribbon).rows[0].parts.some(part => part.text === '重叠？'));
});

test('鸡兔同笼逐只替换，直接求助、错因与旧版续答分别可恢复', () => {
  const id = 'sum-and-difference:param-v1:two-and-four-legs:6-4';
  const check = (trial, index, rabbits, legs) => {
    const frame = review.walkthroughFrame(trial);
    assert.equal(frame.index, index);
    assert.equal(frame.diagram.replaced, rabbits);
    assert.equal(frame.diagram.total, 10);
    assert.equal(frame.diagram.legs, legs);
  };
  const records = review.empty();
  const help = records.current = review.startForQuestion(id, ['', ''], now, 'help');
  check(help, 0, 0, 20);
  assert.equal(help.attempts.length, 0);
  for (let replaced = 1; replaced <= 4; replaced++) {
    assert.ok(review.moveWalkthrough(help, 1));
    check(help, replaced, replaced, 20 + 2 * replaced);
  }
  assert.ok(review.moveWalkthrough(help, 1));
  check(help, 5, 4, 28);
  assert.match(review.walkthroughFrame(help).equation, /8 ÷ 2 ＝ 4/);
  const resumed = roundTrip(records);
  assert.ok(review.validData(resumed));
  assert.ok(review.moveWalkthrough(resumed.current, -1));
  check(resumed.current, 4, 4, 28);
  while (review.moveWalkthrough(resumed.current, 1)) {}
  assert.ok(review.finish(resumed, now));
  assert.ok(review.validData(resumed));

  const wrongTrial = review.startForQuestion(id, ['5', '5'], now);
  answer(wrongTrial, 'legs-if-all-hens', correct);
  answer(wrongTrial, 'excess-per-rabbit', correct);
  answer(wrongTrial, 'actual-extra-legs', correct);
  answer(wrongTrial, 'rabbit-replacements', () => ['8']);
  assert.equal(review.evaluate(wrongTrial).code, 'rabbit-replacements');
  check(wrongTrial, 0, 0, 20);
  const old = { ...review.startForQuestion(id, ['5', '5'], now), version: 4 };
  answer(old, 'legs-if-all-hens', () => ['28']);
  assert.equal(review.walkthroughFrame(old), null);
  assert.ok(review.validData({ current: old, history: [] }));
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
    assert.equal(request.answers[0].review.code, firstStep.wrongFinding ?? firstStep.id);
    assert.equal(request.answers[0].review.status, 'observed');
    assert.deepEqual(records.history[0].original, wrong(question));
    assert.equal(model.practiceContext(stored).total.wrong, 1);
    assert.ok(model.applyAdaptivePlan(stored.draft, request, undefined));
  }
});

test('旧版最少盒数分别保留乘法、处理剩余或证据不足的判定', () => {
  const question = bank.getQuestion('minimum-needed:param-v1:all-with-extra:5-5-2-0');
  for (const [expected, multiply, roundUp] of [
    ['full-groups', ['20'], null], ['round-up', ['25'], ['不需要']], ['needs-retest', ['25'], ['需要']]
  ]) {
    const records = review.empty();
    const trial = records.current = review.startForQuestion(question.id, ['5'], now);
    trial.version = 3;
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

test('第三版彩旗分组、整组红旗、剩余红旗及合计按原步骤回放', () => {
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
    trial.version = 3;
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
  reverse.version = 3;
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

test('旧版读尺子继续恢复两端和相减规则的追问', () => {
  const records = review.empty();
  const trial = records.current = review.startForQuestion('ruler:param-v1:offset-mark:3-9', ['9'], now);
  trial.version = 3;
  assert.deepEqual(review.available(trial).map(step => step.id), ['ruler-start', 'ruler-end']);
  assert.equal(review.select(trial, 'ruler-subtraction', 'agent'), false);
  answer(trial, 'ruler-end', correct, 'agent');
  answer(trial, 'ruler-start', correct);
  answer(trial, 'ruler-subtraction', () => ['只读右端刻度']);
  assert.ok(review.finish(records, now));
  assert.equal(trial.finding.code, 'ruler-subtraction');
  assert.ok(review.validData(roundTrip(records)));
});

test('年龄倍数图解的线段、年龄差和算式随 2 到 4 倍的原题变化', () => {
  for (const [child, ratio, years] of [[8, 3, 6], [8, 2, 8], [3, 4, 2]]) {
    const question = bank.getQuestion(`sum-and-difference:param-v1:age-difference:${child}-${ratio}-${years}`);
    const future = child + years;
    const adult = ratio * future - years;
    const gap = adult - child;
    const [today, nextYear, parts, divide, elapsed] = guidance.ageWalkthrough(question);
    assert.equal(today.bracket.size, gap);
    assert.equal(nextYear.bracket.from, child + 1);
    assert.equal(nextYear.bracket.size, today.bracket.size);
    assert.equal(nextYear.rows[1].segments.reduce((total, segment) => total + segment.size, 0), adult + 1);
    assert.equal(parts.rows[1].segments.filter(segment => segment.kind === 'difference').length, ratio - 1);
    assert.equal(divide.equation, `${gap} ÷ ${ratio - 1} ＝ ${future}（岁）`);
    assert.equal(elapsed.equation, `${future} − ${child} ＝ ${years}（年）`);
  }
});

test('把到时的岁数当作经过年数，优先检查所求量', () => {
  const id = 'sum-and-difference:param-v1:age-difference:8-4-4';
  const trial = review.startForQuestion(id, ['12'], now);
  assert.deepEqual(review.available(trial).map(step => step.id), ['age-target-quantity']);
  assert.equal(review.select(trial, 'age-one-part', 'agent'), false);
  answer(trial, 'age-target-quantity', correct);
  assert.deepEqual(review.available(trial).map(step => step.id), ['retry']);
  answer(trial, 'retry', correct);
  assert.equal(review.evaluate(trial).code, 'needs-retest');

  const wrongMeaning = review.startForQuestion(id, ['12'], now);
  answer(wrongMeaning, 'age-target-quantity', wrong);
  assert.equal(review.evaluate(wrongMeaning).code, 'age-target-quantity');
  assert.equal(review.walkthroughFrame(wrongMeaning).equation, '12 − 8 ＝ 4（年）');
  assert.ok(review.moveWalkthrough(wrongMeaning, -1));
  assert.equal(review.walkthroughFrame(wrongMeaning).equation, '36 ÷ 3 ＝ 12（岁）');
});

test('同样余下两个时，至少用几盒和最多装满几盒走不同追问', () => {
  const minimum = review.startForQuestion('minimum-needed:param-v1:all-with-extra:5-5-2-0', ['5'], now);
  const maximum = review.startForQuestion('maximum-affordable:param-v1:full-packs-and-left:5-5-2', ['6', '2'], now);
  assert.equal(review.available(minimum)[0].id, 'round-up');
  assert.equal(review.available(maximum)[0].id, 'round-down');
  assert.match(review.available(minimum)[0].prompt, /球没装进去.*再用一个盒子/);
  assert.match(review.available(maximum)[0].prompt, /2 个面包.*算进去/);
  answer(minimum, 'round-up', wrong);
  answer(maximum, 'round-down', wrong);
  for (const trial of [minimum, maximum]) {
    const plan = review.coachingFor(trial);
    assert.equal(plan.step.id, review.evaluate(trial).stepId);
    assert.ok(plan.correct(correct(plan.step)));
    assert.equal(plan.correct(wrong(plan.step)), false);
  }
});

test('每个生成问法可从原题错答完成纯独立追问和原题重答', () => {
  for (const type of bank.streamTypes) {
    for (const variant of bank.formsFor(type.id)) {
      const question = sample(type, variant);
      if (question.scenario) continue;
      const records = review.empty();
      const trial = records.current = review.startForQuestion(question.id, wrong(question), now);
      const limit = review.stepsFor(trial).length;
      let index = 0;
      while (!review.evaluate(trial)) {
        const step = review.available(trial)[0];
        assert.ok(step && index++ < limit, question.id);
        answer(trial, step.id, correct);
      }
      assert.equal(trial.attempts.at(-1).stepId, 'retry', question.id);
      assert.equal(review.evaluate(trial).code, 'needs-retest', question.id);
      while (review.moveWalkthrough(trial, 1)) {}
      assert.ok(review.finish(records, now), question.id);
      assert.ok(review.validData(roundTrip(records)), question.id);
    }
  }
});

test('答错年龄题后图解可进退和刷新续看，仍保留独立的归因', () => {
  const id = 'sum-and-difference:param-v1:age-difference:8-3-6';
  const records = review.empty();
  const trial = records.current = review.startForQuestion(id, ['9'], now);
  trial.version = 3;
  assert.equal(review.walkthroughFrame(trial), null);
  answer(trial, 'invariant-gap', correct);
  assert.equal(review.walkthroughFrame(trial), null);
  answer(trial, 'retry', correct);
  assert.equal(review.walkthroughFrame(trial).index, 0);
  assert.equal(review.finish(records, now), false);
  assert.equal(review.moveWalkthrough(trial, -1), false);
  assert.ok(review.moveWalkthrough(trial, 1));
  assert.ok(review.moveWalkthrough(trial, 1));
  const restored = roundTrip(records);
  assert.ok(review.validData(restored));
  assert.equal(review.walkthroughFrame(restored.current).equation, '3 − 1 ＝ 2（份）');
  assert.ok(review.moveWalkthrough(restored.current, -1));
  assert.equal(review.walkthroughFrame(restored.current).index, 1);
  const invalid = roundTrip(restored);
  invalid.current.walkthrough = 6;
  assert.equal(review.validData(invalid), false);
  while (review.moveWalkthrough(restored.current, 1)) {}
  assert.ok(review.finish(restored, now));
  assert.deepEqual(restored.history[0].original, ['9']);
  assert.equal(restored.history[0].finding.code, 'needs-retest');
  assert.ok(review.validData(roundTrip(restored)));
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
  const first = review.available(records.current)[0];
  answer(records.current, first.id, wrong);
  assert.ok(review.finish(records, now));
  assert.ok(model.archiveStream(state, now));
  const restored = roundTrip(state);
  assert.ok(model.validData(restored));
  assert.equal(restored.draft.questionIds[0], source.ids[30]);
  const { recent } = model.practiceContext(restored);
  assert.equal(recent.at(-1).review.code, first.id);
  assert.equal(recent.at(-1).status, 'wrong');
  assert.equal(model.adaptiveRequest(restored.draft, restored.history, options).recentAnswers.at(-1).review.code, first.id);
});
