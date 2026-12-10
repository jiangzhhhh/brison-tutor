const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../dist/exercises/grade-2/semester-1/chinese/diagnostic-model.js');

const timestamp = '2026-12-09T10:00:00.000Z';
const build = (mode, history = [], id = 'round-1') =>
  M.createRound(mode, history, { id, startedAt: timestamp, random: () => 0.37 });
const itemFor = (round, type) => round.items.find(item => M.getQuestion(item.id).type === type);

function finish(round, type) {
  round.finishedAt = timestamp;
  for (const item of round.items) {
    const question = M.getQuestion(item.id);
    if (type && question.type !== type) continue;
    if (question.kind === 'open') {
      item.answer = true;
      item.review = question.rubric.map(() => true);
    } else {
      item.answer = question.kind === 'order' ? [...question.options] : question.correct;
    }
  }
  return round;
}

test('每类抽取两个独立变式，下一轮优先抽未见题', () => {
  const round = build('full');
  assert.equal(round.items.length, M.bank.types.length * 2);
  assert.ok(M.validData({ active: round, history: [] }));
  for (const type of M.bank.types) {
    const group = round.items.map(item => M.getQuestion(item.id)).filter(question => question.type === type.id);
    assert.equal(group.length, 2);
    assert.notEqual(group[0].family, group[1].family);
  }
  const ids = new Set(round.items.map(item => item.id));
  const next = build('full', [finish(round)], 'round-2');
  assert.ok(next.items.every(item => !ids.has(item.id)));
});

test('待评与未答不进入正确数，排序须完整才作答', () => {
  const round = build('full');
  const open = itemFor(round, 'note');
  const sort = itemFor(round, 'read-order');
  const text = itemFor(round, 'write-word');
  const choice = itemFor(round, 'sounds');
  open.answer = true;
  sort.answer = sort.options.slice(0, 2);
  text.answer = ` ${M.getQuestion(text.id).correct}。 `;
  choice.answer = choice.options.find(value => value !== M.getQuestion(choice.id).correct);
  assert.equal(M.outcome(open), 'pending');
  assert.equal(M.outcome(sort), 'unanswered');
  assert.equal(M.outcome(text), 'correct');
  assert.equal(M.outcome(choice), 'wrong');
  assert.equal(M.distribution(round.items).unanswered, round.items.length - 3);
  open.review = [true, false, true, false];
  assert.equal(M.outcome(open), 'partial');
  sort.answer = [...M.getQuestion(sort.id).options];
  assert.equal(M.outcome(sort), 'correct');
});

test('连续四个不同变式正确才减量，后续错题恢复抽查', () => {
  const type = 'sounds';
  const first = finish(build('full'), type);
  const second = finish(build('full', [first], 'round-2'), type);
  assert.equal(M.profile([first])[type].mastered, false);
  assert.equal(M.profile([first, second])[type].mastered, true);
  const reduced = build('reduce', [first, second], 'round-3');
  assert.equal(reduced.items.filter(item => M.getQuestion(item.id).type === type).length, 1);
  assert.equal(itemFor(build('omit', [first, second]), type), undefined);
  assert.equal(itemFor(build('full', [first, second]), type).review, null);
  const third = finish(reduced, type);
  itemFor(third, type).answer = itemFor(third, type).options.find(value => value !== M.getQuestion(itemFor(third, type).id).correct);
  assert.equal(M.profile([first, second, third])[type].mastered, false);
  assert.ok(itemFor(build('omit', [first, second, third]), type));
});

test('已有草稿、历史和手工评阅格式可校验，拒绝损坏的同题选项或评分', () => {
  const history = [finish(build('full'))];
  const active = build('full', history, 'round-2');
  const sort = itemFor(active, 'read-order');
  sort.answer = [sort.options[0]];
  const sample = JSON.parse(JSON.stringify({ active, history }));
  assert.ok(M.validData(sample));
  const original = itemFor(sample.history[0], 'picture');
  original.note = '写清楚了时间和地点';
  assert.ok(M.validData(sample));
  original.review = [];
  assert.equal(M.validData(sample), false);
  sort.options = Array(sort.options.length).fill(sort.options[0]);
  assert.equal(M.validData({ active, history }), false);
});

test('题号唯一，图库与客观题结构有效', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ids = new Set();
  for (const question of M.bank.questions) {
    assert.ok(!ids.has(question.id), question.id);
    ids.add(question.id);
    if (question.options) assert.equal(new Set(question.options).size, question.options.length, question.id);
    if (question.kind === 'choice') assert.ok(question.options.includes(question.correct), question.id);
    if (question.kind === 'open') assert.ok(question.rubric.length >= 2, question.id);
    if (question.image) assert.ok(fs.existsSync(path.resolve('dist/exercises/grade-2/semester-1/chinese', question.image)), question.id);
  }
});
