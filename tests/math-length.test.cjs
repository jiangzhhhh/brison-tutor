const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const folder = 'dist/exercises/grade-2/semester-1/math/';
const unitId = 'math-length';
const unitKey = 'brison-tutor:progress:math-length:v1';
const existingKey = 'brison-tutor:progress:math-focus:v1';
const now = '2026-11-29T02:00:00.000Z';

function loadUnit() {
  const window = {};
  const context = vm.createContext({ window });
  const run = file => vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  run('dist/catalog.js');
  const entry = window.EXERCISES.find(item => item.id === unitId);
  assert.equal(entry?.parentId, 'math-assessment', '原进度登记保留在综合练习下');
  const html = fs.readFileSync('dist/' + entry.path, 'utf8');
  assert.match(html, /data-exercise="math-length"/);
  run(folder + 'math-practice-constraints.js');
  run(folder + 'math-length-bank.js');
  run(folder + 'math-focus-model.js');
  return { bank: window.MathLengthBank, model: window.MathFocusModel, entry };
}

test('五道原题都有变式，爬升与下滑扩至八题，选项与参考结果一致', () => {
  const { bank, entry } = loadUnit();
  assert.equal(entry.storage.bankVersion, bank.version);
  assert.equal(entry.grade, 2);
  assert.equal(entry.semester, 1);
  assert.equal(entry.subject, 'math');
  const source = require('../materials/grade-2/semester-1/math/mistake-collection/2026-11-29-length/questions.json');
  const answers = [
    ['22 厘米', '37 厘米', '2 厘米', '7 厘米', '18 厘米'],
    ['5 厘米', '12 厘米', '13 厘米', '10 厘米', '4 厘米'],
    ['12 米', '离起点 12 米，离终点 4 米', '离起点 12 米，离终点 6 米', '18 米', '1 米'],
    ['2 次', '1 米', '3 次', '4 次', '6 米', '6 米', '11 米', '5 米'],
    ['13 米', '17 米', '14 米', '11 米', '24 米']
  ];
  assert.equal(bank.rounds.length, answers.length);
  assert.equal(new Set(bank.questions.map(question => question.id)).size, 28);
  for (const [index, group] of bank.rounds.entries()) {
    assert.equal(group.sourceQuestionId, source.questions[index].id);
    assert.equal(group.questionIds.length, answers[index].length);
    for (const [position, id] of group.questionIds.entries()) {
      const question = bank.questions.find(item => item.id === id);
      const options = question.choices.map(option => option.text);
      assert.equal(new Set(options).size, 3, id);
      assert.equal(question.choices.find(option => option.id === question.answer).text, answers[index][position], id);
      assert.ok(question.explanation, id);
    }
  }
});

test('增加变式后可恢复旧题的草稿和首次成绩，并能继续回答新增题目', () => {
  const { model, bank } = loadUnit();
  assert.notEqual(bank.version, '2026-11-29.1');
  const initial = model.initial();
  const revisions = Object.fromEntries(Object.entries(initial.revisions).filter(([id]) => /-[123]$/.test(id)));
  const answered = 'length-overlap-1';
  const drafted = 'length-ruler-2';
  const newQuestion = 'length-overlap-5';
  let old = model.chooseQuestion(model.selectQuestion({...initial, revisions}, answered), 'B');
  old = model.submitQuestion(old, now);
  old = model.chooseQuestion(model.selectQuestion(old, drafted), 'C');
  const raw = JSON.stringify({
    exerciseId: unitId, bankVersion: '2026-11-29.1', schemaVersion: 1, updatedAt: now, data: old
  });
  const records = new Map([[unitKey, raw]]);
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value)
  };
  const persistence = model.persistence(storage);
  const loaded = persistence.load();
  assert.ok(loaded.migrated);
  assert.equal(records.get(unitKey + ':backup:2026-11-29.1'), raw);
  assert.equal(model.firstResults(loaded.state)[answered].correct, true);
  assert.equal(loaded.state.practice.questionId, drafted);
  assert.equal(model.questionProgress(loaded.state, drafted).draft, 'C');
  const selected = model.chooseQuestion(model.selectQuestion(loaded.state, newQuestion), 'C');
  const submitted = model.submitQuestion(selected, now);
  assert.ok(persistence.save(submitted, now));
  assert.equal(model.firstResults(submitted)[newQuestion].correct, true);
});

test('草稿、提交与重练保存在独立进度中，损坏记录原样保留', () => {
  const { model, entry } = loadUnit();
  assert.equal(entry.storage.currentKey, unitKey);
  assert.equal(model.KEY, unitKey);
  const records = new Map([[existingKey, '已有应用题进度']]);
  const storage = {
    get length() { return records.size; },
    key: index => [...records.keys()][index],
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value)
  };
  const position = 'length-overlap-1';
  let session = model.persistence(storage);
  let state = session.load().state;
  state = model.chooseQuestion(model.selectQuestion(state, position), 'B');
  assert.ok(session.save(state, now));

  session = model.persistence(storage);
  state = session.load().state;
  assert.equal(state.practice.questionId, position);
  assert.equal(model.questionProgress(state, position).draft, 'B');
  state = model.submitQuestion(state, now);
  assert.equal(model.questionProgress(state, position).attempts[0].correct, true);
  state = model.retryQuestion(state);
  assert.ok(session.save(state, now));
  assert.equal(model.questionProgress(state, position).draft, null);
  assert.equal(model.firstResults(state)[position].choice, 'B');
  assert.equal(records.get(existingKey), '已有应用题进度');

  records.set(unitKey, '{');
  session = model.persistence(storage);
  const damaged = session.load();
  assert.match(damaged.error, /无法恢复上次进度/);
  assert.equal(session.save(damaged.state, now), false);
  assert.equal(records.get(unitKey), '{');
});
