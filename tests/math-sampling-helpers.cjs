const assert = require('node:assert/strict');
const bank = require('../dist/exercises/grade-2/semester-1/math/math-assessment-bank.js');

function coverageHistory(at, include = () => true) {
  const questions = bank.streamTypes.flatMap(type => bank.formsFor(type.id).filter(form => include(type, form)).map(form => {
    const random = () => .37;
    const question = form.seat ? bank.seating.generate(form.seat, { relation: form.relation, random }) :
      bank.variants.generate(type.id, { form: form.form, random });
    assert.ok(question, `${type.id}:${form.form}`);
    return question;
  }));
  const rounds = [];
  for (let index = 0; index < questions.length; index += 24) {
    const batch = questions.slice(index, index + 24);
    rounds.push({
      blueprint: 'stream-1', bankVersion: bank.bankVersion, mode: 'adaptive',
      startedAt: new Date(Date.parse(at) - (questions.length - index) * 1000).toISOString(), finishedAt: at,
      questionIds: batch.map(question => question.id), current: batch.length,
      answers: Object.fromEntries(batch.map(question => [question.id, question.fields.map(field => String(field.expected))])),
      adaptive: { reviewed: batch.length, stop: null, source: 'local', summary: null }
    });
  }
  return rounds;
}

function retestHistory(at, typeId, earlierQuestions = 0) {
  const coveredAt = new Date(Date.parse(at) - 60_000).toISOString();
  const covered = coverageHistory(coveredAt);
  const shown = covered.reduce((count, batch) => count + batch.current, earlierQuestions);
  // 让待复测题完整经过排序，同时保留最近至少四道其他题型。
  const padding = 4 + (5 - (shown + 4) % 5) % 5;
  const recentTypes = new Set(bank.streamTypes.filter(type => type.id !== typeId).slice(0, padding).map(type => type.id));
  return [...covered, ...coverageHistory(at, (type, form) => recentTypes.has(type.id) && bank.formsFor(type.id)[0] === form)];
}

module.exports = { coverageHistory, retestHistory };
