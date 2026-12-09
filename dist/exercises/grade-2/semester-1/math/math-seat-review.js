((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math-assessment-bank.js'));
  else root.MathSeatReview = factory(root.MathAssessmentBank);
})(globalThis, bank => {
  'use strict';

  const version = 1;
  const questionFor = trial => bank.getQuestion(trial.questionId);
  const empty = () => ({ current: null, history: [] });
  const filled = value => typeof value === 'string' && value.trim() !== '';
  const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const sources = ['agent', 'local'];

  function start(history, { random = Math.random, now = new Date().toISOString() } = {}) {
    const pool = bank.types.find(type => type.id === 'enough').ids
      .filter(id => bank.getQuestion(id).diagram?.kind === 'seating');
    const seen = new Set(history.map(trial => trial.questionId));
    const fresh = pool.filter(id => !seen.has(id));
    const candidates = fresh.length ? fresh : pool.filter(id => id !== history.at(-1)?.questionId);
    return {
      version, questionId: candidates[Math.floor(random() * candidates.length)],
      startedAt: now, finishedAt: null, draft: '', original: null, current: null, attempts: [], finding: null
    };
  }

  function stepsFor(trial) {
    const { tables, seats, people } = questionFor(trial).diagram;
    const usable = tables - 1;
    const capacity = usable * seats;
    const correctExpression = `${usable} × ${seats}`;
    const expressionOptions = [`${tables} × ${seats}`, correctExpression, `${usable} ＋ ${seats}`];
    if (tables % 2) expressionOptions.reverse();
    const sign = capacity < people ? '＜' : '＞';
    return [
      {
        id: 'tables', title: '找可用桌子', prompt: '图中有几张可以使用的桌子？',
        fields: [{ label: '可用桌数', expected: usable }]
      },
      {
        id: 'capacity', title: '求座位数', prompt: '求一共有几个可用座位。选一个算式，再填得数。',
        fields: [{ label: '算式', options: expressionOptions, expected: correctExpression }, { label: '得数', expected: capacity }]
      },
      {
        id: 'comparison', title: '比较座位与人数', prompt: `共有 ${capacity} 个可用座位，来了 ${people} 人。方框里填哪个符号？\n${capacity} □ ${people}`,
        fields: [{ label: '比较符号', options: ['＜', '＝', '＞'], expected: sign }]
      }
    ];
  }

  function fieldValid(field, value) {
    return typeof value === 'string' && (field.options ? value === '' || field.options.includes(value) :
      value.length <= 3 && /^\d*$/.test(value.normalize('NFKC').trim()));
  }

  function fieldCorrect(field, value) {
    return filled(value) && (field.options ? value === field.expected : Number(value.normalize('NFKC')) === field.expected);
  }

  function mark(step, answers) {
    return step.fields.map((field, index) => fieldCorrect(field, answers[index]));
  }

  function evaluate(trial) {
    const question = questionFor(trial);
    if (trial.original === null) return null;
    if (trial.original === question.fields[0].expected) return { code: 'original-correct' };
    const attempts = new Map(trial.attempts.map(attempt => [attempt.stepId, attempt]));
    const steps = stepsFor(trial);
    const [tables, capacity, comparison] = steps;
    const tableAttempt = attempts.get(tables.id);
    const capacityAttempt = attempts.get(capacity.id);
    const compareAttempt = attempts.get(comparison.id);

    if (tableAttempt && !mark(tables, tableAttempt.answers)[0]) return { code: 'table-count', stepId: tables.id };
    if (capacityAttempt) {
      const [relation, calculation] = mark(capacity, capacityAttempt.answers);
      if (relation && !calculation) return { code: 'calculation', stepId: capacity.id };
      if (!relation && tableAttempt) return { code: 'expression', stepId: capacity.id };
    }
    if (compareAttempt && !mark(comparison, compareAttempt.answers)[0]) return { code: 'comparison', stepId: comparison.id };
    return attempts.size === steps.length ? { code: 'needs-retest' } : null;
  }

  function available(trial) {
    if (trial.original === null || trial.current || evaluate(trial)) return [];
    const steps = stepsFor(trial);
    const asked = new Set(trial.attempts.map(attempt => attempt.stepId));
    const capacity = trial.attempts.find(attempt => attempt.stepId === 'capacity');
    // 算式选错时先核对可用桌数，再判断卡的是读图还是列式。
    if (!asked.has('tables') && capacity && !mark(steps[1], capacity.answers)[0]) return [steps[0]];
    return steps.filter(step => !asked.has(step.id));
  }

  function select(trial, stepId, source) {
    const step = available(trial).find(item => item.id === stepId);
    if (!step || !sources.includes(source)) return false;
    trial.current = { stepId, source, answers: step.fields.map(() => '') };
    return true;
  }

  function update(trial, index, value) {
    if (!trial.current) return false;
    const step = stepsFor(trial).find(item => item.id === trial.current.stepId);
    if (!step.fields[index] || !fieldValid(step.fields[index], value)) return false;
    trial.current.answers[index] = value;
    return true;
  }

  function complete(trial) {
    if (!trial.current?.answers.every(filled)) return false;
    const step = stepsFor(trial).find(item => item.id === trial.current.stepId);
    trial.attempts.push({ ...trial.current, correct: mark(step, trial.current.answers) });
    trial.current = null;
    return true;
  }

  function finish(state, now = new Date().toISOString()) {
    const trial = state.current;
    const finding = trial && evaluate(trial);
    if (!finding || trial.current) return null;
    trial.finding = finding;
    trial.finishedAt = now;
    state.history.push(trial);
    state.current = null;
    return state.history.length - 1;
  }

  function requestContext(trial, choices) {
    const question = questionFor(trial);
    return {
      question: question.prompt,
      diagram: question.diagram,
      answer: trial.original,
      expected: question.fields[0].expected,
      observations: trial.attempts.map(({ stepId, answers, correct }) => ({ stepId, answers, correct })),
      candidates: choices.map(({ id, title }) => ({ id, focus: title }))
    };
  }

  function validTrial(trial, finished) {
    if (!isRecord(trial) || trial.version !== version || questionFor(trial)?.diagram?.kind !== 'seating' ||
        !timestamp(trial.startedAt) || (finished ? !timestamp(trial.finishedAt) : trial.finishedAt !== null) ||
        !Array.isArray(trial.attempts) || trial.attempts.length > 3) return false;
    const options = questionFor(trial).fields[0].options;
    if ((trial.draft !== '' && !options.includes(trial.draft)) ||
        (trial.original !== null && (!options.includes(trial.original) || trial.original !== trial.draft))) return false;
    const replay = { ...trial, current: null, attempts: [], finding: null };
    const checkStep = (attempt, completeStep) => {
      if (!isRecord(attempt) || !Array.isArray(attempt.answers)) return false;
      const step = available(replay).find(candidate => candidate.id === attempt.stepId);
      if (!step || !sources.includes(attempt.source) || attempt.answers.length !== step.fields.length ||
          !attempt.answers.every((value, index) => fieldValid(step.fields[index], value))) return false;
      if (completeStep && (!attempt.answers.every(filled) || !Array.isArray(attempt.correct) ||
          attempt.correct.length !== step.fields.length ||
          !mark(step, attempt.answers).every((correct, index) => attempt.correct[index] === correct))) return false;
      return true;
    };
    for (const attempt of trial.attempts) {
      if (!checkStep(attempt, true)) return false;
      replay.attempts.push(attempt);
    }
    if (!finished) return trial.finding === null && (trial.current === null || checkStep(trial.current, false));
    const finding = evaluate(replay);
    return trial.current === null && finding && trial.finding?.code === finding.code &&
      trial.finding.stepId === finding.stepId &&
      (trial.finding.evidence === undefined || typeof trial.finding.evidence === 'string');
  }

  function validData(data) {
    return isRecord(data) && Array.isArray(data.history) && data.history.every(trial => validTrial(trial, true)) &&
      (data.current === null || validTrial(data.current, false));
  }

  return Object.freeze({ empty, start, questionFor, stepsFor, evaluate, available, select, update, complete, finish,
    requestContext, validData });
});
