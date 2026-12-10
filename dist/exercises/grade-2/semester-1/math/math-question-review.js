((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-assessment-bank.js'), require('./math-question-review-probes.js'),
      require('./math-review-guidance.js'), require('../../../../review-coaching.js'));
  } else root.MathQuestionReview = factory(root.MathAssessmentBank, root.MathQuestionReviewProbes, root.MathReviewGuidance, root.ReviewCoaching);
})(globalThis, (bank, probes, guidance, coaching) => {
  'use strict';

  const questionFor = trial => bank.getQuestion(trial.questionId);
  const version = 3;
  const empty = () => ({ current: null, history: [] });
  const exists = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const filled = value => typeof value === 'string' && value.trim() !== '';
  const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const usableSource = source => source === 'local' || source === 'agent';
  const equalLists = (left, right) => Array.isArray(left) && left.length === right.length &&
    left.every((value, index) => value === right[index]);
  const validValue = (field, value) => typeof value === 'string' &&
    (field.options ? value === '' || field.options.includes(value) : value.length <= 3);
  const fieldCorrect = (field, value) => {
    if (!filled(value)) return false;
    if (field.options) return value === field.expected;
    const normalized = value.trim().normalize('NFKC');
    return /^\d+$/.test(normalized) && Number(normalized) === field.expected;
  };

  function startForQuestion(questionId, original, now = new Date().toISOString()) {
    return { version, questionId, original: [...original],
      startedAt: now, finishedAt: null, current: null, attempts: [], finding: null };
  }

  function stepsFor(trial) {
    const question = questionFor(trial);
    const offset = [...question.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const steps = probes.steps(question, trial.version);
    const retry = question.fields.filter((field, index) => !fieldCorrect(field, trial.original[index]));
    if (steps.at(-1)?.id !== 'retry') {
      steps.push({ id: 'retry', title: '再答原题', prompt: '看上面的原题，再答这一问。', fields: retry });
    }
    return steps.map((step, index) => ({ ...step, fields: step.fields.map(field => {
      if (!field.options) return field;
      const start = (offset + index) % field.options.length;
      return { ...field, options: [...field.options.slice(start), ...field.options.slice(0, start)] };
    }) }));
  }

  function evaluate(trial) {
    const steps = stepsFor(trial);
    for (const attempt of trial.attempts) {
      const step = steps.find(step => step.id === attempt.stepId);
      const corrected = attempt.correct.every(Boolean);
      if (!corrected && (step.id !== 'retry' || step.wrongFinding)) {
        return { code: step.wrongFinding ?? step.id, label: step.title, status: 'observed', stepId: step.id };
      }
      if (step.id === 'retry') return { code: 'needs-retest', label: '需要换数字复测',
        status: 'unresolved', stepId: 'retry', corrected };
    }
    return null;
  }

  function available(trial) {
    if (trial.current || evaluate(trial)) return [];
    const asked = new Set(trial.attempts.map(attempt => attempt.stepId));
    const remaining = stepsFor(trial).filter(step => !asked.has(step.id));
    const next = remaining[0];
    const independent = [['ruler-start', 'ruler-end'], ['read-minute', 'read-hour'], ['left-value', 'right-value'], ['count-row', 'count-groups']];
    // 只让 Agent 调整互不依赖的追问，避免后问泄露前问需要自行找出的数量。
    if (independent.some(pair => pair.every(id => remaining.some(step => step.id === id)))) return remaining.slice(0, 2);
    return next ? [next] : [];
  }

  function select(trial, stepId, source) {
    const step = available(trial).find(item => item.id === stepId);
    if (!step || !usableSource(source)) return false;
    trial.current = { stepId, source, answers: step.fields.map(() => '') };
    return true;
  }

  function update(trial, index, value) {
    const field = stepsFor(trial).find(step => step.id === trial.current?.stepId)?.fields[index];
    if (!field || !validValue(field, value)) return false;
    trial.current.answers[index] = value;
    return true;
  }

  function complete(trial) {
    const attempt = trial.current;
    if (!attempt?.answers.every(filled)) return false;
    const step = stepsFor(trial).find(item => item.id === attempt.stepId);
    trial.attempts.push({ ...attempt, correct: step.fields.map((field, index) => fieldCorrect(field, attempt.answers[index])) });
    trial.current = null;
    return true;
  }

  function finish(records, now = new Date().toISOString()) {
    const trial = records.current;
    const finding = trial && evaluate(trial);
    if (!finding || trial.current || (trial.coaching && !trial.coaching.done)) return false;
    trial.finding = finding;
    trial.finishedAt = now;
    records.history.push(trial);
    records.current = null;
    return true;
  }

  function validTrial(trial, finished) {
    if (!exists(trial) || !timestamp(trial.startedAt) ||
        (finished ? !timestamp(trial.finishedAt) : trial.finishedAt !== null) || !Array.isArray(trial.attempts)) return false;
    const question = questionFor(trial);
    if (!question || ![1, version, ...(question.flagGroups ? [2] : [])].includes(trial.version) || question.scenario ||
        !Array.isArray(trial.original) || trial.original.length !== question.fields.length ||
        !trial.original.every((answer, index) => filled(answer) && validValue(question.fields[index], answer)) ||
        question.fields.every((field, index) => fieldCorrect(field, trial.original[index]))) return false;
    const replay = { ...startForQuestion(question.id, trial.original, trial.startedAt), version: trial.version };
    const validAttempt = (attempt, submitted) => {
      if (!exists(attempt) || !select(replay, attempt.stepId, attempt.source)) return false;
      const length = replay.current.answers.length;
      if (!Array.isArray(attempt.answers) || attempt.answers.length !== length ||
          !attempt.answers.every((answer, index) => update(replay, index, answer))) return false;
      return !submitted || (complete(replay) && equalLists(attempt.correct, replay.attempts.at(-1).correct));
    };
    for (const attempt of trial.attempts) if (!validAttempt(attempt, true)) return false;
    if (trial.coaching !== undefined && (!coaching.valid(trial.coaching, coachingFor(replay)) ||
        trial.current || (finished && !trial.coaching.done))) return false;
    if (!finished) return trial.finding === null && (trial.current === null || validAttempt(trial.current, false));
    const finding = evaluate(replay);
    return trial.current === null && Boolean(finding) && exists(trial.finding) &&
      Object.keys(finding).every(key => trial.finding[key] === finding[key]);
  }

  const validData = data => exists(data) && Array.isArray(data.history) && data.history.every(trial => validTrial(trial, true)) &&
    (data.current === null || validTrial(data.current, false));
  const coachingFor = trial => guidance.plan(questionFor(trial), stepsFor(trial), evaluate(trial), trial.attempts);

  function requestContext(trial, choices) {
    const question = questionFor(trial);
    const type = bank.streamTypes.find(item => item.id === question.typeId);
    return { reviewKind: 'question', type: type.title, form: bank.describeForm(question)?.label,
      question: question.prompt, diagram: question.diagram,
      original: question.fields.map(({ label, expected }, index) => ({ label, expected, answer: trial.original[index] })),
      observations: trial.attempts.map(({ stepId, correct }) => ({ stepId, correct })),
      candidates: choices.map(({ id, title }) => ({ id, focus: title })) };
  }

  return Object.freeze({ empty, questionFor, startForQuestion, stepsFor, evaluate, available, select, update, complete, finish,
    requestContext, validData, coachingFor, registeredTypes: probes.types });
});
