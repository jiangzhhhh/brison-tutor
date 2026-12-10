((root, factory) => {
  const coaching = factory();
  if (typeof module === 'object' && module.exports) module.exports = coaching;
  else root.ReviewCoaching = coaching;
})(globalThis, () => {
  'use strict';

  const clone = answer => Array.isArray(answer) ? [...answer] : answer;
  const start = plan => plan ? { draft: clone(plan.empty), result: null, done: false } : null;

  function update(state, plan, answer) {
    if (state.result || state.done || !plan.valid(answer)) return false;
    state.draft = clone(answer);
    return true;
  }

  function submit(state, plan) {
    if (state.result || state.done || !plan.valid(state.draft) || !plan.ready(state.draft)) return false;
    state.result = { answer: clone(state.draft), correct: plan.correct(state.draft) };
    return true;
  }

  function proceed(state) {
    if (!state?.result || state.done) return false;
    state.done = true;
    return true;
  }

  function valid(state, plan) {
    if (state === undefined) return true;
    if (!state || !plan || !plan.valid(state.draft) || typeof state.done !== 'boolean') return false;
    if (state.result === null) return !state.done;
    if (!state.result || !plan.valid(state.result.answer) || !plan.ready(state.result.answer)) return false;
    return JSON.stringify(state.result.answer) === JSON.stringify(state.draft) &&
      state.result.correct === plan.correct(state.result.answer);
  }

  return Object.freeze({ start, update, submit, proceed, valid });
});
