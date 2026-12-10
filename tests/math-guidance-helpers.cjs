const assert = require('node:assert/strict');
const coaching = require('../dist/review-coaching.js');

function finishAfterGuidance(protocol, records, now) {
  const trial = records.current;
  while (protocol.moveWalkthrough?.(trial, 1)) {}
  const plan = protocol.coachingFor(trial);
  if (plan && !trial.coaching) {
    trial.coaching = coaching.start(plan);
    assert.ok(coaching.update(trial.coaching, plan, plan.step.fields.map(field => String(field.expected))));
    assert.ok(coaching.submit(trial.coaching, plan));
    assert.ok(coaching.proceed(trial.coaching));
  }
  return protocol.finish(records, now);
}

module.exports = { finishAfterGuidance };
