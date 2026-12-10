((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-assessment-bank.js'), require('./math-review-guidance.js'), require('../../../../review-coaching.js'));
  } else root.MathSeatReview = factory(root.MathAssessmentBank, root.MathReviewGuidance, root.ReviewCoaching);
})(globalThis, (bank, guidance, coaching) => {
  'use strict';

  const splitVersion = 2;
  const version = 3;
  const questionFor = trial => bank.getQuestion(trial.questionId);
  const empty = () => ({ current: null, history: [] });
  const filled = value => typeof value === 'string' && value.trim() !== '';
  const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const sources = ['agent', 'local'];

  function start(history, { random = Math.random, now = new Date().toISOString() } = {}) {
    const last = history.at(-1);
    const previous = questionFor(last ?? {});
    const scene = bank.seating.scenarioFor(previous);
    const retest = scene && last.finding.code !== 'original-correct';
    const form = retest ? scene.form : scene?.form === 'compare' ? 'shortage' : 'compare';
    const relation = form === 'compare' ? (retest ? bank.seating.solve(scene).sign : '＝') : undefined;
    const question = bank.seating.generate(form, {
      random, relation, focus: retest ? last.finding.code : undefined, seen: history.map(questionFor), exclude: [previous]
    });
    return startForQuestion(question.id, null, now);
  }

  function startForQuestion(questionId, original, now = new Date().toISOString(), trigger) {
    return {
      version, questionId, startedAt: now, finishedAt: null, draft: original ?? '', original,
      current: null, attempts: [], finding: null, ...(trigger === 'help' ? { trigger } : {})
    };
  }

  function stepsFor(trial) {
    const scene = bank.seating.scenarioFor(questionFor(trial));
    const { tables, seats, occupied, arriving, form } = scene;
    const { usableTables, capacity, free, shortage, sign, expression } = bank.seating.solve(scene);
    const expressionOptions = [`${tables} × ${seats}`, expression, `${usableTables} ＋ ${seats}`];
    if (tables % 2) expressionOptions.reverse();
    const steps = [
      {
        id: 'tables', title: '找可用桌子', prompt: '图中有几张可以使用的桌子？',
        fields: [{ label: '可用桌数', expected: usableTables }]
      },
      {
        id: 'capacity', title: '求座位数', prompt: '求一共有几个可用座位。选一个算式，再填得数。',
        fields: [{ label: '算式', options: expressionOptions, expected: expression }, { label: '得数', expected: capacity }]
      }
    ];
    if (form === 'compare') {
      steps.push({
        id: 'comparison', title: '比较座位与人数', prompt: `共有 ${capacity} 个可用座位，来了 ${arriving} 人。方框里填哪个符号？\n${capacity} □ ${arriving}`,
        fields: [{ label: '比较符号', options: ['＜', '＝', '＞'], expected: sign }]
      });
    } else {
      steps.push({ id: 'free', title: '求空座数', prompt: `共有 ${capacity} 个可用座位，已经坐了 ${occupied} 人。还空几个座位？`,
        fields: [{ label: '空座数', expected: free }] },
      { id: 'shortage', title: '求缺少的座位数', prompt: `有 ${free} 个空座，又来了 ${arriving} 人。还有几人没座位？`,
        fields: [{ label: '没座位的人数', expected: shortage }] });
    }
    if (trial.version === 1) return steps;

    const [table, combined, firstAfterCapacity, last] = steps;
    const list = [];
    if (trial.trigger !== 'help' && form === 'compare' && sign === '＝' && trial.original === '不够') {
      list.push({ id: 'exact-capacity', title: '判断恰好坐满', code: 'comparison',
        prompt: '假如座位数和人数一样多，每人坐一个，座位够吗？',
        fields: [{ label: '座位够吗', options: ['够', '不够'], expected: '够' }],
        hint: '想象每个人都能和一个座位对上。看看还有没有一个人站着。' });
    }
    if (trial.trigger !== 'help' && form === 'shortage' && fieldCorrect({ expected: free }, trial.original)) {
      list.push({ id: 'shortage-target', title: '分清空座和没有座位的人', code: 'shortage',
        prompt: '按原题最后一句，应该数哪个量？',
        fields: [{ label: '要数谁', options: ['没有坐下的人', '还空着的座位'], expected: '没有坐下的人' }],
        hint: '让新来的人先坐满空位，再看还有谁站着。' });
    }
    list.push({ ...table, code: 'table-count', requires: list.map(step => step.id) },
      { id: 'seat-expression', title: '选择座位数的算式', code: 'expression', requires: ['tables'],
        prompt: `有 ${usableTables} 张可用桌子，每张能坐 ${seats} 人。选求可用座位的算式。`, fields: [combined.fields[0]] },
      { id: 'seat-capacity', title: '计算可用座位数', code: 'calculation', requires: ['seat-expression'],
        prompt: `算一算 ${expression}，一共能坐几人？`, fields: [combined.fields[1]] },
      { ...firstAfterCapacity, code: firstAfterCapacity.id, requires: ['seat-capacity'] });
    if (last) list.push({ ...last, code: last.id, requires: [firstAfterCapacity.id] });
    if (trial.version === version) list.push({ id: 'retry', title: '再答原题',
      prompt: '看上面的原题，再答这一问。', fields: questionFor(trial).fields, requires: [list.at(-1).id] });
    return list;
  }

  function fieldValid(field, value) {
    return typeof value === 'string' && (field.options ? value === '' || field.options.includes(value) :
      value.length <= 3 && /^\d*$/.test(value.normalize('NFKC').trim()));
  }

  function fieldCorrect(field, value) {
    if (!filled(value)) return false;
    if (field.options) return value === field.expected;
    const normalized = value.normalize('NFKC').trim();
    return /^\d+$/.test(normalized) && Number(normalized) === field.expected;
  }

  function mark(step, answers) {
    return step.fields.map((field, index) => fieldCorrect(field, answers[index]));
  }

  function evaluate(trial) {
    const question = questionFor(trial);
    if (trial.original === null) return null;
    if (trial.trigger !== 'help' && fieldCorrect(question.fields[0], trial.original)) return { code: 'original-correct' };
    const attempts = new Map(trial.attempts.map(attempt => [attempt.stepId, attempt]));
    const steps = stepsFor(trial);
    if (trial.version >= splitVersion) {
      const failed = steps.find(step => attempts.has(step.id) && !mark(step, attempts.get(step.id).answers).every(Boolean));
      if (failed && failed.id !== 'retry') return { code: failed.code, stepId: failed.id };
      if (trial.version === version && attempts.has('retry')) return { code: 'needs-retest', stepId: 'retry' };
      return attempts.size === steps.length ? { code: 'needs-retest' } : null;
    }
    const [tables, capacity, ...later] = steps;
    const tableAttempt = attempts.get(tables.id);
    const capacityAttempt = attempts.get(capacity.id);

    if (tableAttempt && !mark(tables, tableAttempt.answers)[0]) return { code: 'table-count', stepId: tables.id };
    if (capacityAttempt) {
      const [relation, calculation] = mark(capacity, capacityAttempt.answers);
      if (relation && !calculation) return { code: 'calculation', stepId: capacity.id };
      if (!relation && tableAttempt) return { code: 'expression', stepId: capacity.id };
    }
    const failed = later.find(step => attempts.has(step.id) && !mark(step, attempts.get(step.id).answers)[0]);
    if (failed) return { code: failed.id, stepId: failed.id };
    return attempts.size === steps.length ? { code: 'needs-retest' } : null;
  }

  function available(trial) {
    if (trial.original === null || trial.current || evaluate(trial)) return [];
    const steps = stepsFor(trial);
    const asked = new Set(trial.attempts.map(attempt => attempt.stepId));
    if (trial.version >= splitVersion) return steps.filter(step => !asked.has(step.id) &&
      (step.requires ?? []).every(id => asked.has(id)));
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

  function updateOriginal(trial, value) {
    if (!fieldValid(questionFor(trial).fields[0], value)) return false;
    trial.draft = value;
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
    if (!finding || trial.current || walkthroughFrame(trial) || (trial.coaching && !trial.coaching.done)) return null;
    if (trial.version === version && coachingFor(trial) && !trial.coaching?.done) return null;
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
      scenario: bank.seating.scenarioFor(question),
      trigger: trial.trigger,
      answer: trial.trigger === 'help' ? '' : trial.original,
      expected: question.fields[0].expected,
      observations: trial.attempts.map(({ stepId, answers, correct }) => ({ stepId, answers, correct })),
      candidates: choices.map(({ id, title }) => ({ id, focus: title }))
    };
  }

  function validTrial(trial, finished) {
    if (!isRecord(trial) || ![1, splitVersion, version].includes(trial.version) || !bank.seating.scenarioFor(questionFor(trial)) ||
        !timestamp(trial.startedAt) || (finished ? !timestamp(trial.finishedAt) : trial.finishedAt !== null) ||
        !Array.isArray(trial.attempts) || trial.attempts.length > stepsFor(trial).length) return false;
    const field = questionFor(trial).fields[0];
    const validDraft = field.options ? fieldValid(field, trial.draft) : typeof trial.draft === 'string' && trial.draft.length <= 3;
    const help = trial.trigger === 'help';
    if (!validDraft || (trial.trigger !== undefined && (!help || trial.version < splitVersion)) ||
        (help ? trial.original !== trial.draft : trial.original !== null &&
          (!filled(trial.original) || trial.original !== trial.draft))) return false;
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
    if (trial.version === version) {
      const length = walkthroughFor(replay).length;
      if (trial.walkthrough !== undefined && (!length || !Number.isInteger(trial.walkthrough) ||
          trial.walkthrough < 0 || trial.walkthrough > length)) return false;
      if ((finished || trial.coaching) && ((length && trial.walkthrough !== length) ||
          (finished && Boolean(coachingFor(replay)) !== Boolean(trial.coaching)))) return false;
    }
    if (trial.coaching !== undefined && (!coaching.valid(trial.coaching, coachingFor(replay)) ||
        trial.current || (finished && !trial.coaching.done))) return false;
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

  function coachingFor(trial) {
    const finding = evaluate(trial);
    const steps = stepsFor(trial);
    const target = trial.version === version && finding ? { ...finding, stepId: 'retry' } : finding;
    return guidance.plan(questionFor(trial), steps, target, trial.attempts);
  }

  function walkthroughFor(trial) {
    if (trial.version !== version) return [];
    return guidance.stepWalkthrough(questionFor(trial), stepsFor(trial), evaluate(trial), trial.attempts);
  }

  function walkthroughFrame(trial) {
    if (trial.current || trial.coaching) return null;
    const frames = walkthroughFor(trial);
    const index = trial.walkthrough ?? 0;
    return frames[index] ? { ...frames[index], index, count: frames.length } : null;
  }

  function moveWalkthrough(trial, direction) {
    const frame = walkthroughFrame(trial);
    if (!frame || (direction !== 1 && direction !== -1) || frame.index + direction < 0) return false;
    trial.walkthrough = frame.index + direction;
    return true;
  }

  return Object.freeze({ empty, start, startForQuestion, questionFor, stepsFor, evaluate, available, select, update, updateOriginal, complete, finish,
    requestContext, validData, coachingFor, walkthroughFrame, moveWalkthrough });
});
