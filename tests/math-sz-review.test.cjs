const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/math/';
const bank = require(folder + 'math-assessment-bank.js');
const review = require(folder + 'math-question-review.js');
const now = '2026-12-10T00:00:00.000Z';
const correct = question => question.fields.map(field => String(field.expected));
const wrong = question => question.fields.map(field => field.options ? field.options.find(option => option !== field.expected) :
  field.expected === 0 ? '1' : '0');

test('深圳卷 35 种问法逐格追问，保留旧版追问', () => {
  const forms = new Set();
  for (const type of bank.streamTypes) for (const variant of bank.formsFor(type.id)) {
    if (variant.seat) continue;
    const q = bank.variants.generate(type.id, {form: variant.form, random: () => .37});
    if (!q.relationProbe) continue;
    forms.add(q.form);
    q.fields.forEach((field, i) => {
      const original = correct(q);
      original[i] = wrong(q)[i];
      const trial = review.startForQuestion(q.id, original, now);
      assert.equal(trial.version, 20, q.id);
      assert.ok(review.stepsFor(trial).length >= 3, q.id);
      assert.ok(review.available(trial).some(s => s.id !== 'retry'), q.id);
      assert.equal(review.stepsFor(trial).at(-1).fields.length, 1, q.id);
      for (const version of [7, 20]) {
        const current = {...trial, version};
        assert.ok(review.validData({current, history: []}), q.id);
        if (version === 7) assert.deepEqual(review.stepsFor(current).map(s => s.id), ['relation', 'retry']);
      }
    });
  }
  assert.equal(forms.size, 35);
});
