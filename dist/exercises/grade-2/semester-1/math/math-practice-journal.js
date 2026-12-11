((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MathPracticeJournal = api;
})(globalThis, () => {
  'use strict';

  const actions = new Set([
    'open', 'scope', 'question', 'answer', 'skip', 'undoSkip', 'help', 'return', 'paperChecked', 'archive',
    'recommend', 'reviewStart', 'probe', 'probeAnswer', 'coachedAnswer', 'walkthrough', 'reviewFinish', 'retest',
    'guideRequest', 'guideResult', 'guideShown', 'guideAction', 'summaryRequest', 'summaryResult'
  ]);
  const text = value => typeof value === 'string' && value.length > 0 && value.length <= 240;
  const scalar = value => text(value) || typeof value === 'boolean' || Number.isSafeInteger(value);
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const validDetails = value => record(value) && Object.values(value).every(item => scalar(item) ||
    (Array.isArray(item) && item.length <= 12 && item.every(scalar)));

  function append(state, context, action, details = {}) {
    const journal = state.practiceJournal ??= { version: 1, events: [] };
    const event = { id: journal.events.length + 1, at: new Date().toISOString(), ...context, action, details };
    journal.events.push(event);
    return event.id;
  }

  function valid(journal) {
    return journal?.version === 1 && Array.isArray(journal.events) && journal.events.every((event, index) =>
      record(event) && event.id === index + 1 && text(event.at) && Number.isFinite(Date.parse(event.at)) &&
      text(event.session) && text(event.scope) && (event.batch === null || text(event.batch)) &&
      (event.question === null || text(event.question)) && actions.has(event.action) && validDetails(event.details));
  }

  function totals(journal) {
    const result = { shown: 0, submitted: 0, correct: 0, skipped: 0, help: 0, review: 0, probeWrong: 0, assistedWrong: 0,
      agentRequests: 0, agentRecommended: 0, agentTimeout: 0, agentStale: 0, agentShown: 0, localShown: 0,
      agentGuided: 0, retests: 0, retestsCorrect: 0 };
    for (const { action, details } of journal?.events ?? []) {
      switch (action) {
        case 'question':
          result.shown++;
          result[details.source === 'agent' ? 'agentShown' : 'localShown']++;
          break;
        case 'answer': result.submitted++; result.correct += Number(details.correct === true); break;
        case 'skip': result.skipped++; break;
        case 'help': result.help++; break;
        case 'reviewFinish': result.review++; break;
        case 'probeAnswer': result.probeWrong += Number(!details.correct); break;
        case 'coachedAnswer': result.assistedWrong += Number(!details.correct); break;
        case 'recommend':
          result.agentRequests += Number(details.outcome === 'requested');
          result.agentRecommended += Number(details.outcome === 'accepted');
          result.agentTimeout += Number(details.outcome === 'timeout');
          result.agentStale += Number(details.outcome === 'stale');
          break;
        case 'guideShown': result.agentGuided += Number(details.turn === 1); break;
        case 'retest':
          if (details.stage === 'answer') {
            result.retests++;
            result.retestsCorrect += Number(details.correct);
          }
          break;
      }
    }
    return result;
  }

  return Object.freeze({ append, valid, totals });
});
