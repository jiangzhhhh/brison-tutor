const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const base = '../dist/exercises/grade-2/semester-1/math/';
const bank = require(base + 'math-assessment-bank.js');
const model = require(base + 'math-assessment-model.js');
const review = require(base + 'math-question-review.js');

const examples = [
  ['carry:param-v1:written-column:35-18', ['53', '1'], ['53', '0'], ['written-regroup']],
  ['borrow:param-v1:written-column:54-28', ['26', '1'], ['26', '0'], ['written-regroup']],
  ['array:param-v1:write-array-expression:3-4', ['4', '3', '12', '×'], ['4', '3', '12', '＋'],
    ['expression-count-each', 'expression-count-rows']],
  ['view:param-v1:match-perspectives:4-2-3-4', ['B', 'C', 'A'], ['B', 'A', 'C'],
    ['perspective-first-column-1', 'perspective-first-column-2']],
  ['ruler:param-v1:paper-segment:6-2-0', ['4'], ['8'], ['paper-segment-operation']],
  ['angle:param-v1:paper-angle:0-0', ['锐角'], ['钝角'], ['paper-angle-aperture']]
];

test('六种真题作答形式按各格评分，追问选择可恢复', () => {
  for (const [id, correct, wrong, next] of examples) {
    const question = bank.getQuestion(id);
    assert.equal(model.grade(question, correct), 'correct', id);
    assert.equal(model.grade(question, wrong), 'wrong', id);
    assert.equal(model.grade(question, correct.map((value, index) => index ? value : '')), 'blank', id);
    const trial = review.startForQuestion(id, wrong, '2026-12-11T00:00:00.000Z');
    while (review.moveWalkthrough(trial, 1)) {}
    const available = review.available(trial);
    assert.deepEqual(available.map(step => step.id), next, id);
    assert.equal(review.select(trial, next[0], 'local'), true, id);
    assert.equal(review.update(trial, 0, String(available[0].fields[0].expected)), true, id);
    const resumed = JSON.parse(JSON.stringify(trial));
    assert.equal(review.validData({ current: resumed, history: [] }), true, id);
    assert.equal(review.complete(resumed), true, id);
    assert.equal(review.validData({ current: resumed, history: [] }), true, id);
  }
});

test('画角提示依次给出顶点和两条边，旧版追问仍可恢复', () => {
  for (const [kind, side] of [[0, [2, -2]], [1, [0, -3]], [2, [-2, -2]]]) {
    const id = `angle:param-v1:paper-angle:${kind}-1`;
    const question = bank.getQuestion(id);
    assert.deepEqual(question.diagram.vertex, [4, 4]);
    assert.deepEqual(question.diagram.secondSide, side);
    const trial = review.startForQuestion(id, [''], undefined, 'help');
    for (const stage of [0, 1, 2]) {
      assert.deepEqual(review.available(trial), []);
      assert.equal(review.walkthroughFrame(trial).paperAngleStage, stage);
      assert.ok(review.validData({ current: JSON.parse(JSON.stringify(trial)), history: [] }));
      assert.ok(review.moveWalkthrough(trial, 1));
    }
    assert.deepEqual(review.available(trial).map(step => step.id), ['paper-angle-aperture']);
  }
  const old = { ...review.startForQuestion(examples[5][0], [''], undefined, 'help'), version: 14 };
  assert.ok(review.select(old, 'paper-angle-aperture', 'local'));
  assert.ok(review.update(old, 0, '直角里面'));
  assert.ok(review.validData({ current: old, history: [] }));
});

test('同一积木立体图的前、左、右视图按观察者视角配对', () => {
  const question = bank.getQuestion('view:param-v1:match-perspectives:4-2-3-4');
  assert.deepEqual(question.diagram.heights, [[4, 1, 3], [1, 2, 1], [1, 1, 1]]);
  // 图 A 从右侧看，图上从左到右是近到远；图 C 从左侧看，顺序相反。
  assert.deepEqual(question.diagram.pictures, [[1, 2, 4], [4, 2, 3], [4, 2, 1]]);
  assert.deepEqual(question.fields.map(field => field.expected), ['B', 'C', 'A']);
});

test('竖式和配对保留草稿值，纸笔作图提供自查示意', () => {
  const moduleWindow = {};
  const source = readFileSync(require.resolve(base + 'math-assessment-exam-ui.js'), 'utf8');
  vm.runInNewContext(source, { window: moduleWindow });
  const ui = moduleWindow.MathAssessmentExamUI;
  const helpers = { escape: String, pinyin: String };
  const vertical = ui.renderAnswer(bank.getQuestion(examples[0][0]), ['53', '1'], helpers);
  assert.match(vertical, /class="exam-vertical-top"><span>3<\/span><span>5<\/span>/);
  assert.match(vertical, /data-answer="1"[^>]+value="1"/);
  assert.match(vertical, /data-answer="0"[^>]+value="53"/);

  const equation = ui.renderAnswer(bank.getQuestion(examples[2][0]), examples[2][1], helpers);
  assert.deepEqual([...equation.matchAll(/data-answer="(\d)"/g)].map(match => match[1]), ['1', '3', '0', '2']);
  assert.match(equation, /value="×" selected/);
  const matched = ui.renderAnswer(bank.getQuestion(examples[3][0]), examples[3][1], helpers);
  assert.deepEqual([...matched.matchAll(/value="([A-C])" selected/g)].map(match => match[1]), ['B', 'C', 'A']);

  const segment = ui.renderPromptSupport(bank.getQuestion(examples[4][0]));
  assert.match(segment, /<details .*画完后对照/);
  assert.match(segment, /在纸上复量两端的距离/);
  const angle = ui.renderPromptSupport(bank.getQuestion(examples[5][0]));
  assert.match(angle, /--exam-angle:-45deg/);
  assert.match(angle, /用三角尺在纸上对准顶点/);
});
