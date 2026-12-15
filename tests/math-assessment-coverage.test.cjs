const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { finishAfterGuidance } = require('./math-guidance-helpers.cjs');
const bank = require('../dist/exercises/grade-2/semester-1/math/math-assessment-bank.js');
const constraints = require('../dist/exercises/grade-2/semester-1/math/math-practice-constraints.js');
const model = require('../dist/exercises/grade-2/semester-1/math/math-assessment-model.js');
const review = require('../dist/exercises/grade-2/semester-1/math/math-question-review.js');

const now = '2026-12-09T00:00:00Z';
const correct = question => question.fields.map(field => String(field.expected));
const lookup = (type, form, params) => bank.getQuestion(`${type}:param-v1:${form}:${params.join('-')}`);

test('二上公共约束拦截两位数商、两位数除数和应用题中的隐含除法', () => {
  assert.ok(constraints.allowsQuestion({ prompt: '24 ÷ 6 = □' }));
  assert.equal(constraints.allowsQuestion({ prompt: '45 除以 3 等于几？' }), false);
  assert.equal(constraints.allowsQuestion({ explanation: '90 ÷ 10 ＝ 9。' }), false);
  assert.equal(constraints.allowsQuestion({ divisionSteps: [[3, 15], [4, 2]] }), false);
  assert.equal(constraints.allowsQuestion({
    steps: [{ expression: '（34－6）÷2＝□（个）', answers: [14] }]
  }), false);

  for (const [type, form, oldParams, validParams] of [
    ['sum-and-difference', 'age-difference', [8, 4, 7], [5, 4, 4]],
    ['sum-and-difference', 'given-sum-and-gap', [10, 2], [9, 2]],
    ['sum-and-difference', 'transfer-to-equal', [5, 10], [5, 9]],
    ['length-convert', 'fold-in-equal-parts', [2, 10, 0], [2, 9, 0]],
    ['length-convert', 'overlap-at-many-joins', [3, 10, 1, 2], [3, 9, 1, 2]],
    ['nested-groups', 'reverse-per-level', [2, 3, 4], [2, 3, 3]],
    ['intervals', 'flags-from-distance', [10, 3], [9, 3]]
  ]) {
    const old = lookup(type, form, oldParams);
    const safe = lookup(type, form, validParams);
    assert.ok(old && safe, form);
    assert.equal(constraints.allowsQuestion(old), false, old.id);
    assert.ok(constraints.allowsQuestion(safe), safe.id);
    assert.equal(bank.variants.generate(type, { form, accept: question => question.id === old.id }), undefined, old.id);
    assert.equal(bank.variants.generate(type, { form, accept: question => question.id === safe.id })?.id, safe.id);
  }
  assert.ok(constraints.allowsQuestion(lookup('length-convert', 'fold-in-equal-parts', [2, 12, 1])),
    '已知每层长度求展开长度时只需要乘法');
});

test('综合练习和专项过滤旧候选，同时还能恢复已填的除法草稿', () => {
  const state = model.emptyState();
  const type = 'sum-and-difference';
  const form = 'age-difference';
  const old = lookup(type, form, [8, 4, 7]);
  const otherOld = lookup(type, form, [8, 3, 6]);
  const safe = lookup(type, form, [5, 4, 4]);
  assert.ok(model.switchPractice(state, `${type}/${form}`, { now }));
  const { draft } = state;
  draft.bankVersion = '1.2';
  draft.questionIds = [old.id, otherOld.id, safe.id];
  draft.answers = { [old.id]: ['3'] };
  assert.ok(model.validData(state));
  assert.ok(model.refreshBuffer(draft));
  assert.deepEqual(draft.questionIds, [old.id, safe.id]);
  assert.deepEqual(draft.answers[old.id], ['3']);
  draft.answers[old.id] = [''];
  assert.ok(model.refreshBuffer(draft));
  assert.deepEqual(draft.questionIds, [safe.id]);
  assert.ok(model.validData(state));
  assert.ok(model.adaptiveRequest(draft, state.history).candidates.every(({ id }) => bank.allowsQuestion(bank.getQuestion(id))));
});

test('数学追问的脚本共用版本化地址，避免浏览器混用新旧接口', () => {
  const page = readFileSync(require.resolve('../dist/exercises/grade-2/semester-1/math/math-assessment.html'), 'utf8');
  const urls = [...page.matchAll(/<script\s+src="([^"]+)"/g)].map(match => new URL(match[1], 'http://localhost/'));
  const coupled = ['math-recovery.js', 'math-review-library.js', 'math-assessment-variants.js', 'math-review-guidance.js', 'math-seat-review.js',
    'math-review-tree.js', 'math-difference-review.js', 'math-question-review.js',
    'math-assessment-model.js', 'math-review-visuals.js', 'math-assessment-figures.js', 'math-assessment-diagrams.js',
    'assessment-controls.js', 'math-assessment-exam-ui.js', 'math-assessment.js',
    'math-practice-journal.js', 'math-review-a2ui.js', 'grading-client.js'];
  const versions = coupled.map(name => urls.find(url => url.pathname.endsWith('/' + name))?.searchParams.get('v'));
  assert.ok(versions[0], '同一套数学追问脚本应使用带版本的地址');
  assert.deepEqual(versions, coupled.map(() => versions[0]));
});

test('每个已注册问法可生成不同实例、还原题面并通过判分', () => {
  for (const type of bank.streamTypes) {
    const forms = bank.formsFor(type.id);
    assert.ok(forms.length, type.title);
    assert.equal(new Set(forms.map(form => form.form)).size, forms.length, type.title);
    for (const variant of forms) {
      const { form, label, seat, relation } = variant;
      assert.ok(label, `${type.id}/${form} 缺少中文问法`);
      const signatures = new Set();
      for (const value of [0, .03, .19, .36, .5, .67, .91, .999]) {
        const random = () => value;
        const question = seat ? bank.seating.generate(seat, { relation, random }) :
          bank.variants.generate(type.id, { form, random });
        assert.ok(question?.prompt && question.explanation && question.fields.length, `${type.id}/${form}`);
        const known = bank.getQuestion(question.id);
        assert.deepEqual(known, question);
        assert.equal(bank.describeForm(known).form, form);
        assert.equal(model.grade(known, correct(known)), 'correct');
        assert.equal(model.grade(known, model.emptyAnswers(known)), 'blank');
        const wrong = correct(known);
        for (const [index, field] of known.fields.entries()) {
          if (field.options) {
            assert.ok(field.options.includes(field.expected), question.id);
            assert.equal(new Set(field.options).size, field.options.length, question.id);
          } else {
            assert.ok(Number.isSafeInteger(field.expected) && field.expected >= 0 && field.expected <= 999, question.id);
          }
          wrong[index] = field.options?.find(option => option !== field.expected) ?? (field.expected === 0 ? '1' : '0');
          assert.ok(model.validAnswer(field, wrong[index]), question.id);
        }
        assert.equal(model.grade(known, wrong), 'wrong');
        signatures.add(JSON.stringify([known.prompt, known.diagram, known.fields]));
      }
      assert.ok(signatures.size > 1, `${type.id}/${form} 没有可比较的不同实例`);
    }
  }
});

test('同样的数字在保留全部和只算整份时有不同的答案', () => {
  const expected = (type, form, params) => lookup(type, form, params)?.fields.map(field => field.expected);
  assert.deepEqual(expected('minimum-needed', 'all-exact', [4, 6, 0, 1]), [6]);
  assert.deepEqual(expected('minimum-needed', 'all-with-extra', [4, 6, 3, 1]), [7]);
  assert.deepEqual(expected('maximum-affordable', 'budget-exact', [4, 6, 0, 1]), [6]);
  assert.deepEqual(expected('maximum-affordable', 'budget-extra', [4, 6, 3, 1]), [6]);
  assert.deepEqual(expected('maximum-affordable', 'full-packs-and-left', [4, 6, 3]), [6, 3]);
  assert.deepEqual(expected('equal-share', 'share-with-left', [6, 4, 3]), [4, 3]);
  assert.deepEqual(expected('minimum-needed', 'add-capacity', [4, 5, 4, 1]), [1]);
  assert.deepEqual(expected('minimum-needed', 'add-capacity', [4, 5, 5, 1]), [2]);
  assert.equal(lookup('minimum-needed', 'all-with-extra', [4, 6, 4, 1]), undefined);
  assert.deepEqual(expected('cycle-position', 'last-position', [0, 3, 6, 1]), ['蓝']);
  assert.deepEqual(expected('cycle-position', 'middle-position', [0, 3, 6, 2]), ['黄']);
  assert.deepEqual(expected('intervals', 'length-to-cuts', [7, 2, 0]), [7, 6]);
  assert.deepEqual(expected('intervals', 'length-to-cuts', [7, 2, 1]), [7, 7]);
  assert.deepEqual(expected('number-pattern', 'reversed-digit-difference', [2, 7, 1]), [54, 6]);
});

test('专项限制题型和问法，跨专项累计作答并保留每个草稿', () => {
  let seed = 4027;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const options = { random, now };
  let state = model.emptyState();
  const mixed = state.draft = model.startStream(null, [], options);
  const mixedId = mixed.questionIds[0];
  mixed.answers[mixedId] = correct(bank.getQuestion(mixedId));
  let answered = 0;
  const topics = ['length-overlap', 'length-ruler', 'length-sign', 'length-climb', 'length-race', 'minimum-needed'].map(model.practiceTopic);
  for (const topic of topics) {
    assert.ok(model.switchPractice(state, topic.id, options));
    const expected = topic.forms ?? bank.formsFor(topic.typeId).map(form => form.form);
    const seen = new Set();
    for (let index = 0; index < 26; index++) {
      const { draft } = state;
      assert.equal(model.topicFor(draft)?.id, topic.id);
      for (const id of draft.questionIds) {
        const question = bank.getQuestion(id);
        assert.equal(question.typeId, topic.typeId);
        assert.ok(expected.includes(bank.describeForm(question).form), id);
      }
      const id = draft.questionIds[draft.current];
      const question = bank.getQuestion(id);
      seen.add(bank.describeForm(question).form);
      draft.answers[id] = correct(question);
      assert.ok(model.confirmAdaptive(draft), id);
      model.archiveStream(state, now);
      model.refillAdaptive(state.draft, state.history, options);
      assert.ok(model.applyAdaptivePlan(state.draft, model.adaptiveRequest(state.draft, state.history, options)));
      answered++;
    }
    assert.deepEqual([...seen].sort(), [...expected].sort(), topic.id);
    state = JSON.parse(JSON.stringify(state));
    assert.ok(model.validData(state), topic.id);
  }
  assert.ok(model.switchPractice(state, undefined, options));
  assert.equal(state.draft.questionIds[0], mixedId);
  assert.deepEqual(state.draft.answers[mixedId], mixed.answers[mixedId]);
  assert.equal(model.practiceContext(state).total.correct, answered);
  assert.ok(model.validData(state));
});

test('全板块混练限定题型并恢复独立草稿，兼容原应用题选练', () => {
  let seed = 2301;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const options = { now, random };
  const sections = model.practiceSections;
  assert.equal(sections.length, 7);
  assert.deepEqual(sections.flatMap(section => section.types.map(type => type.id)).sort(), bank.streamTypes.map(type => type.id).sort());
  const state = model.emptyState();
  assert.ok(model.switchPractice(state, 'minimum-needed', options));
  const original = state.draft.questionIds[0];
  state.draft.answers[original] = correct(bank.getQuestion(original));
  for (const section of sections) {
    assert.ok(model.switchPractice(state, section.id, options));
    const seenTypes = new Set();
    const typeIds = section.types.map(type => type.id);
    for (let index = 0; index < Math.max(26, 2 * typeIds.length + 8); index++) {
      const { draft } = state;
      const question = bank.getQuestion(draft.questionIds[draft.current]);
      assert.ok(typeIds.includes(question?.typeId), `${section.title} 第 ${index + 1} 题`);
      seenTypes.add(question.typeId);
      draft.answers[question.id] = correct(question);
      assert.ok(model.confirmAdaptive(draft));
      model.archiveStream(state, now, options);
      model.refillAdaptive(state.draft, state.history, options);
      const request = model.adaptiveRequest(state.draft, state.history, options);
      assert.ok(request.candidates.every(({ id }) => typeIds.includes(bank.getQuestion(id).typeId)), section.title);
      assert.ok(model.applyAdaptivePlan(state.draft, request));
    }
    assert.deepEqual([...seenTypes].sort(), typeIds.sort(), section.title);
    assert.equal(model.topicFor(state.draft).id, section.id);
    assert.ok(model.validData(JSON.parse(JSON.stringify(state))), section.title);
  }
  assert.ok(model.switchPractice(state, 'minimum-needed', options));
  assert.equal(state.draft.questionIds[0], original);
  assert.deepEqual(state.draft.answers[original], correct(bank.getQuestion(original)));
  assert.ok(model.switchPractice(state, 'group/time', options));
  const invalid = JSON.parse(JSON.stringify(state));
  invalid.draft.questionIds[invalid.draft.current] = original;
  assert.equal(model.validData(invalid), false);
});

test('板块和题型随机练会轮遍各自的问法，并为同一问法生成新题', () => {
  const key = question => `${question.typeId}/${bank.describeForm(question).form}`;
  const run = (topic, expected, initialSeed) => {
    let seed = initialSeed;
    const options = { now, random: () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 };
    const state = model.emptyState();
    assert.ok(model.switchPractice(state, topic.id, options));
    const first = new Map();
    const second = new Set();
    for (let index = 0; index < expected.length * 2; index++) {
      const { draft } = state;
      const question = bank.getQuestion(draft.questionIds[draft.current]);
      const form = key(question);
      assert.ok(expected.includes(form), `${topic.id} 抽到了范围外的 ${form}`);
      if (index < expected.length) {
        assert.ok(!first.has(form), `${topic.id} 第一遍重复了 ${form}`);
        first.set(form, question);
      } else {
        assert.ok(!second.has(form), `${topic.id} 第二遍重复了 ${form}`);
        assert.notDeepEqual([question.prompt, question.diagram], [first.get(form).prompt, first.get(form).diagram], form);
        second.add(form);
      }
      draft.answers[question.id] = correct(question);
      assert.ok(model.confirmAdaptive(draft));
      model.archiveStream(state, now, options);
      model.refillAdaptive(state.draft, state.history, options);
      assert.ok(model.applyAdaptivePlan(state.draft, model.adaptiveRequest(state.draft, state.history, options)));
    }
    assert.ok(model.validData(JSON.parse(JSON.stringify(state))), topic.id);
    return [...first.keys()];
  };
  for (const section of model.practiceSections) {
    run(section, section.types.flatMap(type => type.variants.map(variant => variant.id)), 721);
  }
  const type = model.practiceTopic('sum-and-difference');
  const forms = type.variants.map(variant => variant.id);
  assert.notDeepEqual(run(type, forms, 721), run(type, forms, 4027));
  const age = model.practiceTopic('sum-and-difference/age-difference');
  run(age, [age.id], 721);
});

test('50 类和 270 种问法都可定向续练，小题池也能进入下一批', () => {
  let seed = 721;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const options = { random, now };
  const catalog = model.practiceCatalog;
  assert.deepEqual(catalog.map(type => type.id), bank.streamTypes.map(type => type.id));
  assert.equal(catalog.length, 50);
  assert.equal(catalog.flatMap(type => type.variants).length, 270);
  for (const type of catalog) {
    assert.deepEqual(type.variants.flatMap(variant => variant.forms), bank.formsFor(type.id).map(variant => variant.form));
    for (const selection of [type, ...type.variants]) {
      const state = model.emptyState();
      assert.ok(model.switchPractice(state, selection.id, options), selection.id);
      let previous;
      for (let index = 0; index < 26; index++) {
        const { draft } = state;
        const id = draft.questionIds[draft.current];
        const question = bank.getQuestion(id);
        assert.equal(question?.typeId, selection.typeId, `${selection.id} 第 ${index + 1} 题`);
        assert.notEqual(id, previous, selection.id);
        if (selection.forms) assert.ok(selection.forms.includes(bank.describeForm(question).form), id);
        previous = id;
        draft.answers[id] = correct(question);
        assert.ok(model.confirmAdaptive(draft), id);
        model.archiveStream(state, now, options);
        model.refillAdaptive(state.draft, state.history, options);
        assert.ok(model.applyAdaptivePlan(state.draft, model.adaptiveRequest(state.draft, state.history, options)), id);
      }
      assert.equal(model.topicFor(state.draft)?.id, selection.id);
      assert.equal(model.practiceContext(state).total.correct, 26);
      assert.ok(model.validData(JSON.parse(JSON.stringify(state))), selection.id);
    }
  }
});

test('指定座位问法时不插入由旧错题推荐的其他座位问法', () => {
  const wrong = bank.seating.generate('compare', { relation: '＜', random: () => .3 });
  const state = model.emptyState();
  const round = model.startStream(null, [], { now, random: () => .3 });
  round.questionIds = [wrong.id];
  round.answers[wrong.id] = [wrong.fields[0].options.find(option => option !== wrong.fields[0].expected)];
  round.current = 1;
  state.history.push({ ...round, finishedAt: now });
  assert.equal(model.seatDiagnostic(state.history).issue?.id, wrong.id);
  assert.ok(model.switchPractice(state, 'enough/seating-exact', { now, random: () => .6 }));
  const { candidates } = model.adaptiveRequest(state.draft, state.history);
  assert.ok(candidates.length);
  for (const id of [...state.draft.questionIds, ...candidates.map(candidate => candidate.id)]) {
    assert.equal(bank.describeForm(bank.getQuestion(id)).form, 'seating-exact', id);
  }
  assert.ok(model.validData(state));
});

test('用完最后一道变式时保留追问并在下一批同问法复测', () => {
  const options = { random: () => .5, now };
  const state = model.emptyState();
  assert.ok(model.switchPractice(state, 'optimization/cake-cuts', options));
  const round = state.draft;
  for (let index = 0; index < 4; index++) {
    const id = round.questionIds[round.current];
    round.answers[id] = correct(bank.getQuestion(id));
    assert.ok(model.confirmAdaptive(round));
    model.refillAdaptive(round, state.history, options);
    assert.ok(model.applyAdaptivePlan(round, model.adaptiveRequest(round, state.history, options)));
  }
  assert.equal(round.questionIds.length, 5);
  const id = round.questionIds[round.current];
  round.answers[id] = ['0'];
  assert.ok(model.confirmAdaptive(round));
  assert.equal(model.archiveStream(state, now, options), false);
  const records = model.pendingReview(round);
  const step = review.available(records.current)[0];
  assert.ok(review.select(records.current, step.id, 'local'));
  for (const [index, field] of step.fields.entries()) {
    const wrong = field.options?.find(option => option !== field.expected) ?? (field.expected === 0 ? '1' : '0');
    assert.ok(review.update(records.current, index, wrong));
  }
  assert.ok(review.complete(records.current));
  assert.ok(finishAfterGuidance(review, records, now));
  assert.equal(model.scheduleReviewRetest(state, records.history[0], options), false);
  assert.ok(model.archiveStream(state, now, options));
  assert.ok(model.refillAdaptive(state.draft, state.history, options));
  const next = bank.getQuestion(state.draft.questionIds[state.draft.current]);
  assert.equal(bank.describeForm(next).form, 'cake-cuts');
  assert.notEqual(next.id, id);
  assert.ok(model.isReviewRetest(state, next));
  assert.deepEqual(model.practiceContext(state).total, { total: 5, correct: 4, wrong: 1, blank: 0 });
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
});

test('长度专项补齐原题库中的关键结构', () => {
  assert.deepEqual(correct(lookup('length-convert', 'unequal-overlaps', [8, 8, 7, 1, 3])), ['19']);
  const rope = lookup('ruler', 'rope-path', [3, 5, 2, 3, 1, 1]);
  assert.deepEqual(rope.diagram.readings, [11, 6, 9, 3, 8]);
  assert.deepEqual(correct(rope), ['3']);
  assert.deepEqual(correct(lookup('length-convert', 'sign-between-ends', [4, 4, 0, 2])), ['12', '4']);
  assert.deepEqual(correct(lookup('length-convert', 'sign-between-ends', [4, 4, 1, 1])), ['1']);
  assert.deepEqual(correct(lookup('length-convert', 'sign-between-ends', [3, 3, 0, 3])), ['12', '6']);
  assert.deepEqual(correct(lookup('length-convert', 'runner-equal-gaps', [10, 4, 9, 2])), ['19']);
  for (let up = 3; up <= 8; up++) for (let down = 1; down < Math.min(up, 5); down++) {
    for (let count = 2; count <= 5; count++) {
      const question = lookup('state-tracking', 'climb-last-step', [up, down, count, 0]);
      const height = Number(question.prompt.match(/竹竿高 (\d+) 米/)[1]);
      let at = 0;
      while (at + up < height) at += up - down;
      assert.deepEqual(correct(question), [String(at)], question.id);
    }
  }
});

test('本地连续练习可实际作答每个问法，分布只使用已确认结果', () => {
  let seed = 9703;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const options = { random, now };
  const state = model.emptyState();
  state.draft = model.startStream(null, [], options);
  const totalForms = bank.streamTypes.flatMap(type => bank.formsFor(type.id)).length;
  const available = new Set();
  const firstTypes = new Set();
  let submitted = 0;
  for (; submitted < totalForms * 2;) {
    const round = state.draft;
    const id = round.questionIds[round.current];
    round.answers[id] = correct(bank.getQuestion(id));
    assert.equal(model.practiceContext(state).total.total, submitted);
    assert.ok(model.confirmAdaptive(round));
    submitted++;
    const question = bank.getQuestion(id);
    if (firstTypes.size < bank.streamTypes.length && !round.adaptive.randomQuestions?.includes(id)) {
      assert.ok(!firstTypes.has(question.typeId), `冷启动提前重复题型 ${question.typeId}`);
    }
    firstTypes.add(question.typeId);
    available.add(`${question.typeId}:${bank.describeForm(question).form}`);
    model.archiveStream(state, now);
    model.refillAdaptive(state.draft, state.history, options);
    const request = model.adaptiveRequest(state.draft, state.history, options);
    assert.ok(model.applyAdaptivePlan(state.draft, request, undefined));
    if (available.size === totalForms) break;
  }
  assert.ok(model.validData(JSON.parse(JSON.stringify(state))));
  assert.equal(firstTypes.size, bank.streamTypes.length);
  const report = model.practiceContext(state);
  assert.equal(report.total.correct, submitted);
  for (const type of bank.streamTypes) {
    for (const { form, counts } of report.forms[type.id]) {
      assert.ok(counts.correct, `${type.id}:${form} 一直没有出现在实际题流中`);
    }
  }
});

test('Agent 可切换到新问法，已显示题和各问法作答证据各自保留', () => {
  const options = { random: () => .2, now };
  const state = model.emptyState();
  state.draft = model.startStream(null, [], options);
  const round = state.draft;
  const problem = lookup('minimum-needed', 'all-exact', [4, 6, 0, 1]);
  round.questionIds = [problem.id, ...round.questionIds.slice(0, 2)];
  round.answers[problem.id] = ['7'];
  assert.ok(model.confirmAdaptive(round));
  const records = model.pendingReview(round);
  assert.ok(review.select(records.current, 'round-up', 'local'));
  const check = review.stepsFor(records.current).find(step => step.id === 'round-up');
  const { options: choices, expected } = check.fields[0];
  assert.ok(review.update(records.current, 0, choices.find(value => value !== expected)));
  assert.ok(review.complete(records.current));
  assert.ok(finishAfterGuidance(review, records, now));

  const request = model.adaptiveRequest(round, state.history, options);
  const unseen = request.candidates.find(candidate => candidate.type === '全部装下至少需要多少' && candidate.formCoverage);
  const seen = request.candidates.find(candidate => candidate.type === '全部装下至少需要多少' && candidate.form === 'all-exact');
  assert.ok(unseen);
  assert.equal(unseen.coverage, false);
  assert.equal(seen.formLatest, 'wrong');
  assert.equal(seen.formWrong, 1);
  assert.equal(request.answers[0].review.code, 'round-up');
  assert.equal(seen.retestFinding, check.title);
  assert.equal(seen.reviewUse, 'same-form');
  const otherIds = request.candidates.filter(candidate => candidate.type !== unseen.type).slice(0, request.slots - 1).map(candidate => candidate.id);
  assert.ok(model.applyAdaptivePlan(round, request, { action: 'continue', ids: [unseen.id, ...otherIds] }));
  assert.equal(round.adaptive.source, 'agent');
  assert.equal(round.questionIds[2], unseen.id);
  const rows = model.practiceContext(state).forms['minimum-needed'];
  assert.equal(rows.find(row => row.form === 'all-exact').counts.wrong, 1);
  assert.equal(rows.find(row => row.form === unseen.form).counts.total, 0);
});

test('测量错题变式的端点、方向、单位和恰好够用边界', () => {
  const sources = require('../dist/exercises/grade-2/semester-1/math/math-assessment-sources.js');
  const cases = [
    ['segments','collinear-pairs',[4],[6]],
    ['segments','collinear-pairs',[6],[15]],
    ['segments','segment-divisions',[6],[4]],
    ['length-convert','near-far',[2,1],[1,5]],
    ['length-convert','equal-poles',[4,2,1],['乙池',10]],
    ['length-convert','equal-poles',[4,2,0],['甲池',10]],
    ['length-convert','cut-fold',[2],[3,2]],
    ['length-convert','track-left',[10,2,4,0],[90,20]],
    ['length-convert','track-left',[10,2,4,1],[70,20]],
    ['length-convert','sort-mixed',[5,3,0],[2,4,1,3]],
    ['length-unit','height-clues',[98,5,0],[98,135,140]],
    ['ruler','broken-scale',[36,92],[56]],
    ['ruler','place-marks',[2,3,8],[5,10]],
    ['enough','rope-supply',[7,3,5,1],[10,'够']],
    ['enough','rope-supply',[7,3,5,3],[10,'不够']]
  ];
  for (const [type, form, params, expected] of cases) {
    const q = lookup(type, form, params);
    assert.deepEqual(q.fields.map(f => f.expected), expected, form);
    assert.equal(sources.sourceFor(q).slot, 'support');
    assert.equal(q.measureSteps.length, 2);
    assert.ok(constraints.allowsQuestion(q));
    const next = bank.variants.generate(type, { form, exclude: [q], random: () => .25 });
    assert.ok(next && next.id !== q.id, form);
  }
});
