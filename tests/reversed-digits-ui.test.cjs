const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { createContext, runInContext } = require('node:vm');

const exercisePath = 'dist/exercises/grade-2/semester-1/math';
const key = 'brison-tutor:progress:reversed-digits:v1';

function openPage(storage = new Map()) {
  const listeners = new Map();
  const app = { innerHTML: '', addEventListener: (event, callback) => listeners.set(event, callback), querySelector: () => ({ focus() {} }) };
  const elements = { exercise: app, 'round-progress': {}, 'storage-error': {} };
  const window = { ProgressBridge: { exerciseId: 'reversed-digits' }, PinyinAid: { annotate() {} } };
  const context = createContext({
    window, navigator: {},
    document: {
      getElementById: id => elements[id], querySelector: () => app, createElement: () => ({ focus() {} })
    },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  });
  runInContext('Math.random = () => 0.5;', context);
  for (const name of ['dist/catalog.js', `${exercisePath}/reversed-digits-model.js`, `${exercisePath}/reversed-digits.js`]) {
    runInContext(readFileSync(join(__dirname, '..', name), 'utf8'), context, { filename: name });
  }

  const record = () => JSON.parse(storage.get(key));
  function click(action) {
    const button = { dataset: { action }, closest: () => ({ append() {} }), remove() {} };
    listeners.get('click')({ target: { closest: () => button } });
  }
  function answerQuestion() {
    const round = record().data.round;
    const item = round.items[round.current];
    const question = window.ReversedDigits.getQuestion(item.id);
    for (const step of question.steps.slice(item.work.stage)) {
      step.answers.forEach((value, index) => listeners.get('input')({ target: {
        matches: () => true, value: String(value), name: String(index), removeAttribute() {}
      } }));
      listeners.get('submit')({ preventDefault() {}, target: {
        querySelectorAll: () => step.answers.map(() => ({ removeAttribute() {} })), querySelector: () => ({})
      } });
    }
  }
  return { app, click, record, answerQuestion };
}

test('两道有步骤题都首次答对时，用过提示也会切换为隐藏步骤题', () => {
  const page = openPage();
  for (let i = 0; i < 2; i++) {
    assert.match(page.app.innerHTML, /<h2[^>]*><span>\d+－\d+<\/span><\/h2>/);
    assert.match(page.app.innerHTML, /比较两个数的十位和个位/);
    assert.doesNotMatch(page.app.innerHTML, /有步骤|隐藏步骤/);
    page.click('hint');
    page.answerQuestion();
    assert.match(page.app.innerHTML, /答对了/);
    assert.match(page.app.innerHTML, new RegExp(`已连对 ${i + 1} / 2`));
    assert.doesNotMatch(page.app.innerHTML, /有步骤|隐藏步骤/);
    page.click('next');
  }
  assert.match(page.app.innerHTML, /填出差，再填 9 乘几/);
  assert.doesNotMatch(page.app.innerHTML, /place-table|有步骤|隐藏步骤/);
  assert.deepEqual(page.record().data.round.items.slice(0, 2).map(item => item.work.hints), [[0], [0]]);
  for (let i = 2; i < 6; i++) {
    page.answerQuestion();
    page.click('next');
  }
  assert.match(page.app.innerHTML, /本轮完成/);
  assert.doesNotMatch(page.app.innerHTML, /有步骤|隐藏步骤/);
});

test('恢复 1.5 进度时，已首次答对的提示题可直接解锁隐藏步骤题', () => {
  const seed = openPage().record();
  seed.bankVersion = '1.5';
  const { round } = seed.data;
  for (const item of round.items.slice(0, 2)) item.work = { stage: 4, draft: [], wrong: [], hints: [0] };
  round.current = 2;
  const saved = JSON.stringify(seed);
  const storage = new Map([[key, saved]]);
  const page = openPage(storage);
  assert.match(page.app.innerHTML, /填出差，再填 9 乘几/);
  assert.doesNotMatch(page.app.innerHTML, /place-table|有步骤|隐藏步骤/);
  assert.equal(storage.get(`${key}:backup:1.5`), saved);
  assert.equal(page.record().data.round.current, 2);
});
