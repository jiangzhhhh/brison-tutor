((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-assessment-bank.js'), require('./math-question-review-probes.js'),
      require('./math-review-guidance.js'), require('../../../../review-coaching.js'), require('./math-review-tree.js'),
      require('./math-difference-review.js'), require('./math-assessment-exam-formats.js'), require('./math-recovery.js'), require('./math-sz-review.js'));
  } else root.MathQuestionReview = factory(root.MathAssessmentBank, root.MathQuestionReviewProbes, root.MathReviewGuidance,
    root.ReviewCoaching, root.MathReviewTree, root.MathDifferenceReview, root.MathAssessmentExamFormats, root.MathRecovery, root.MathSzReview);
})(globalThis, (bank, probes, guidance, coaching, tree, difference, exam, recovery, shenzhen) => {
  'use strict';

  const questionFor = trial => bank.getQuestion(trial.questionId);
  const version = 4;
  const animalVersion = 5;
  const guidedVersion = 7;
  const rectangleVersion = 8;
  const allocationVersion = 9;
  const ageVersion = 10;
  const flagRoadVersion = 11;
  const segmentCountVersion = 12;
  const lanternVersion = 13;
  const examVersion = 14;
  const digitCardsVersion = 15;
  const digitColumnsVersion = 16;
  const paperAngleVersion = 17;
  const recoveryVersion = 18;
  const departureRewindLimit = 60;
  const isAnimalQuestion = question => question?.form === 'two-and-four-legs';
  const isRectangleQuestion = question => question?.form === 'rectangles-on-grid';
  const isAgeQuestion = question => question?.form === 'age-difference' && question.parameters?.length === 3;
  const isAgeTrial = trial => trial.version === ageVersion;
  const isFlagRoadQuestion = question => question?.typeId === 'intervals' && ['flags', 'flags-from-distance'].includes(question.form);
  const isFlagRoadTrial = trial => trial.version === flagRoadVersion;
  const isSegmentCountQuestion = question => question?.typeId === 'segments' &&
    question.diagram?.kind === 'polygon' && question.diagram.diagonals > 0 && question.form !== 'interior';
  const isDifferenceTrial = trial => trial.version === difference.version;
  const isDigitCardsQuestion = question => question?.form === 'two-digit-numbers' && question.parameters?.length === 3;
  const isDigitColumnsTrial = trial => trial.version === digitColumnsVersion;
  const isDigitCardsTrial = trial => trial.version === digitCardsVersion || isDigitColumnsTrial(trial);
  const isPaperAngleQuestion = question => question?.exam?.kind === 'paper-angle';
  const isPaperAngleTrial = trial => trial.version === paperAngleVersion;
  const isExamTrial = trial => trial.version === examVersion || isPaperAngleTrial(trial);
  const isGuidedTrial = trial => [guidedVersion, rectangleVersion, allocationVersion, flagRoadVersion, segmentCountVersion,
    lanternVersion, examVersion, digitCardsVersion, digitColumnsVersion, paperAngleVersion, recoveryVersion, recovery.version, shenzhen.version].includes(trial.version);
  const isTreeTrial = trial => trial.version === version || trial.version === animalVersion || isGuidedTrial(trial);
  const guidesOriginal = trial => isDifferenceTrial(trial) || isGuidedTrial(trial);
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

  function startForQuestion(questionId, original, now = new Date().toISOString(), trigger) {
    const question = bank.getQuestion(questionId);
    const reviewVersion = shenzhen.supports(question) ? shenzhen.version : isPaperAngleQuestion(question) ? paperAngleVersion : question.exam ? examVersion :
      recovery.supports(question) ? recovery.version : isAgeQuestion(question) ? ageVersion : difference.supports(question) ? difference.version : isAnimalQuestion(question) ? animalVersion :
      isRectangleQuestion(question) ? rectangleVersion : guidance.allocationFor(question) ? allocationVersion :
        isFlagRoadQuestion(question) ? flagRoadVersion : isSegmentCountQuestion(question) ? segmentCountVersion :
          question.lanternColors ? lanternVersion : isDigitCardsQuestion(question) ? digitColumnsVersion : guidedVersion;
    return { version: reviewVersion, questionId, original: [...original],
      startedAt: now, finishedAt: null, current: null, attempts: [], finding: null,
      ...(trigger === 'help' ? { trigger } : {}) };
  }

  function presentStep(question, step) {
    if (question.form !== 'queue-order' || step?.id !== 'short-first') return step;
    const [short, middle, long, rotation] = question.parameters;
    const firstDuration = [short, middle, long][rotation];
    const [field] = step.fields;
    // 旧答案按位置保存，保留原值。三个位置开始做时分别有 2、1、0 人等待。
    const optionLabels = Object.fromEntries(field.options.map((option, position) => [option, `${2 - position} 人`]));
    return { ...step,
      prompt: `第 1 人用机器的这 ${firstDuration} 分钟，有几个人在等？`,
      hint: '看「题目顺序」这张图。沿着第 1 人做的第一段往下看，数一数有几条虚线。',
      fields: [{ ...field, label: '等待人数', optionLabels }]
    };
  }

  function digitCardSteps(question, columns = false) {
    const digits = question.parameters.map(String);
    const tensDigits = digits.filter(digit => digit !== '0');
    const subsets = cards => cards.reduce((sets, digit) => [...sets, ...sets.map(set => set + digit)], ['']).slice(1);
    const pick = (id, title, prompt, eligible, tens) => ({
      id, title, prompt, cards: { digits, eligible, tens },
      fields: [{ label: '选择所有符合条件的卡片', options: subsets(columns ? eligible : digits), expected: eligible.join('') }]
    });
    const groups = tensDigits.map(tens => pick(`digit-card-ones-${tens}`, `十位放 ${tens}`,
      '点出所有还能放在个位的卡片。图里会摆出对应的两位数。',
      digits.filter(digit => digit !== tens), tens));
    if (!columns && digits.includes('0')) {
      groups.unshift(pick('digit-card-tens', '先看十位', '哪些卡片能放在十位？把它们都点出来。', tensDigits));
    }
    return [...groups, { id: 'retry', title: '数一数', prompt: '数一数图中各组，一共摆出了几个不同的两位数？',
      fields: question.fields }];
  }

  function stepsFor(trial) {
    const question = questionFor(trial);
    if (recovery.isTrial(trial)) return recovery.steps(question);
    if (isAgeTrial(trial)) return guidance.agePractice(question).steps;
    if (isDigitCardsTrial(trial)) return digitCardSteps(question, isDigitColumnsTrial(trial));
    const offset = [...question.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const legacy = isDifferenceTrial(trial) || isExamTrial(trial) ? [] : probes.steps(question, Math.min(trial.version, 3));
    const steps = trial.version === shenzhen.version ? shenzhen.steps(question) :
      isExamTrial(trial) ? exam.reviewSteps(question, { angleDemonstrated: isPaperAngleTrial(trial) }) : isDifferenceTrial(trial) ? difference.steps(question) :
      isTreeTrial(trial) ? tree.build(question, legacy, {
        recoveryDiagram: trial.version === recoveryVersion,
        replacementProbes: trial.version === animalVersion,
        lanternExample: trial.version === lanternVersion
      }) : legacy;
    if (isFlagRoadTrial(trial)) steps.unshift(...guidance.flagRoadExampleSteps());
    const retry = question.fields.filter((field, index) => trial.trigger === 'help' || !fieldCorrect(field, trial.original[index]));
    if (steps.at(-1)?.id !== 'retry') {
      steps.push({ id: 'retry', title: '再答原题', prompt: '看上面的原题，再答这一问。', fields: retry,
        ...(trial.version === shenzhen.version ? {hint: '回看刚才的步骤，核对题目问的是什么，再检查计算和单位。'} : {}) });
    }
    return steps.map((baseStep, index) => {
      const step = presentStep(question, baseStep);
      return { ...step, fields: step.fields.map(field => {
        if (!field.options) return field;
        if (step.cellLabels) return field;
        const start = (offset + index) % field.options.length;
        return { ...field, options: [...field.options.slice(start), ...field.options.slice(0, start)] };
      }) };
    });
  }

  function evaluate(trial) {
    if (recovery.isTrial(trial)) return recovery.finding(trial);
    if (trial.version === animalVersion && trial.trigger === 'help') {
      return { code: 'needs-retest', label: '需要换数字复测', status: 'unresolved', stepId: 'retry', corrected: false };
    }
    const steps = stepsFor(trial);
    if (isDifferenceTrial(trial)) return difference.finding(trial, steps);
    if (isDigitCardsTrial(trial)) {
      const last = trial.attempts.at(-1);
      if (last?.stepId !== 'retry') return null;
      const failed = trial.attempts.find(attempt => attempt.stepId !== 'retry' && attempt.correct.includes(false));
      const corrected = last.correct.every(Boolean);
      return failed ? { code: failed.stepId, label: steps.find(step => step.id === failed.stepId).title,
        status: 'observed', stepId: failed.stepId, corrected } :
        { code: 'needs-retest', label: '需要换数字复测', status: 'unresolved', stepId: 'retry', corrected };
    }
    if (isAgeTrial(trial)) {
      if (!trial.attempts.some(attempt => attempt.stepId === 'retry' && attempt.correct.every(Boolean))) return null;
      const failed = trial.attempts.find(attempt => attempt.correct.includes(false));
      const step = steps.find(item => item.id === failed?.stepId);
      return step ? { code: step.id, label: step.title, status: 'observed', stepId: step.id, corrected: true } :
        { code: 'needs-retest', label: '需要换数字复测', status: 'unresolved', stepId: 'retry', corrected: true };
    }
    for (const attempt of trial.attempts) {
      const step = steps.find(step => step.id === attempt.stepId);
      if (step.flagRoadExample) continue;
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
    if (trial.current || (isPaperAngleTrial(trial) && walkthroughFrame(trial)) || evaluate(trial)) return [];
    const steps = stepsFor(trial);
    if (recovery.isTrial(trial) || isAgeTrial(trial) || isFlagRoadTrial(trial) || isDigitCardsTrial(trial) || trial.version === segmentCountVersion) {
      const passed = new Set(trial.attempts.filter(attempt => attempt.correct.every(Boolean)).map(attempt => attempt.stepId));
      const remaining = steps.filter(step => !passed.has(step.id));
      if (isDigitColumnsTrial(trial) && remaining.length > 1) return remaining.filter(step => step.cards);
      return remaining.slice(0, 1);
    }
    if (isDifferenceTrial(trial)) {
      const id = difference.next(questionFor(trial), trial, fieldCorrect);
      return steps.filter(step => step.id === id);
    }
    if (isTreeTrial(trial)) return tree.available(questionFor(trial), trial.trigger === 'help' ? [] : trial.original,
      trial.attempts, steps, fieldCorrect, isGuidedTrial(trial));
    const asked = new Set(trial.attempts.map(attempt => attempt.stepId));
    const remaining = steps.filter(step => !asked.has(step.id));
    const next = remaining[0];
    const independent = [['ruler-start', 'ruler-end'], ['read-minute', 'read-hour'], ['left-value', 'right-value'], ['count-row', 'count-groups']];
    // 只让 Agent 调整互不依赖的追问，避免后问泄露前问需要自行找出的数量。
    if (independent.some(pair => pair.every(id => remaining.some(step => step.id === id)))) return remaining.slice(0, 2);
    return next ? [next] : [];
  }

  function select(trial, stepId, source) {
    const step = available(trial).find(item => item.id === stepId);
    if (!step || !usableSource(source) || (isAgeTrial(trial) && source !== 'local')) return false;
    const previous = step.cards && trial.attempts.findLast(attempt => attempt.stepId === stepId);
    trial.current = { stepId, source, answers: previous ? [...previous.answers] : step.fields.map(() => '') };
    return true;
  }

  function chooseDigitTens(trial, digit) {
    if (!isDigitColumnsTrial(trial) || trial.current?.stepId === 'retry') return;
    const stepId = `digit-card-ones-${digit}`;
    if (trial.current?.stepId === stepId) return;
    const pending = { ...trial, current: null };
    const chosen = trial.current?.answers[0];
    if (filled(chosen)) {
      const active = stepsFor(trial).find(step => step.id === trial.current.stepId);
      if (!fieldCorrect(active.fields[0], chosen)) return 'incomplete';
      pending.attempts = [...trial.attempts];
      pending.current = trial.current;
      complete(pending);
    }
    if (!select(pending, stepId, 'local')) return;
    trial.attempts = pending.attempts;
    trial.current = pending.current;
    return 'selected';
  }

  function update(trial, index, value) {
    const field = stepsFor(trial).find(step => step.id === trial.current?.stepId)?.fields[index];
    if (!field || !validValue(field, value)) return false;
    trial.current.answers[index] = value;
    return true;
  }

  function updateDepartureRewind(trial, minutes) {
    if (trial.current?.stepId !== 'departure-minute' || questionFor(trial)?.form !== 'latest-start' ||
        !Number.isInteger(minutes) || minutes < 0 || minutes > departureRewindLimit) return false;
    trial.current.rewindMinutes = minutes;
    return true;
  }

  function complete(trial) {
    const attempt = trial.current;
    if (!attempt?.answers.every(filled)) return false;
    const { stepId, source, answers } = attempt;
    const step = stepsFor(trial).find(item => item.id === stepId);
    trial.attempts.push({ stepId, source, answers, correct: step.fields.map((field, index) => fieldCorrect(field, answers[index])) });
    trial.current = null;
    return true;
  }

  function finish(records, now = new Date().toISOString()) {
    const trial = records.current;
    const finding = trial && evaluate(trial);
    if (!finding || trial.current || walkthroughFrame(trial) || (trial.coaching && !trial.coaching.done)) return false;
    if (guidesOriginal(trial) && coachingFor(trial) && !trial.coaching?.done) return false;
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
    const help = trial.trigger === 'help';
    if (!question || Boolean(question.exam) !== isExamTrial(trial) ||
        ![1, 3, version, guidedVersion, examVersion, ...(question.flagGroups ? [2] : []),
      ...(shenzhen.supports(question) ? [shenzhen.version] : []),
      ...(isRectangleQuestion(question) ? [rectangleVersion] : []),
      ...(isAgeQuestion(question) ? [ageVersion] : []),
      ...(isFlagRoadQuestion(question) ? [flagRoadVersion] : []),
      ...(isSegmentCountQuestion(question) ? [segmentCountVersion] : []),
      ...(question.lanternColors ? [lanternVersion] : []),
      ...(question.typeId === 'calculation-recovery' ? [recoveryVersion, recovery.version] : []),
      ...(isPaperAngleQuestion(question) ? [paperAngleVersion] : []),
      ...(isDigitCardsQuestion(question) ? [digitCardsVersion, digitColumnsVersion] : []),
      ...(guidance.allocationFor(question) ? [allocationVersion] : []),
      ...(isAnimalQuestion(question) ? [animalVersion] : []), ...(difference.supports(question) ? [difference.version] : [])]
      .includes(trial.version) || question.scenario ||
        (trial.trigger !== undefined && (!help || (!isTreeTrial(trial) && !isDifferenceTrial(trial) && !isAgeTrial(trial)))) ||
        !Array.isArray(trial.original) || trial.original.length !== question.fields.length ||
        !trial.original.every((answer, index) => validValue(question.fields[index], answer) && (help || filled(answer))) ||
        (!help && question.fields.every((field, index) => fieldCorrect(field, trial.original[index])))) return false;
    const replay = { ...startForQuestion(question.id, trial.original, trial.startedAt, trial.trigger), version: trial.version };
    if (isPaperAngleTrial(trial)) {
      const length = exam.paperAngleFrames(question).length;
      const index = trial.walkthrough === undefined ? 0 : trial.walkthrough;
      if (!Number.isInteger(index) || index < 0 || index > length ||
          ((trial.current || trial.attempts.length || trial.coaching || finished) && index !== length)) return false;
      replay.walkthrough = trial.walkthrough;
    }
    const validAttempt = (attempt, submitted) => {
      if (!exists(attempt) || !select(replay, attempt.stepId, attempt.source)) return false;
      if (attempt.rewindMinutes !== undefined && (submitted || !updateDepartureRewind(replay, attempt.rewindMinutes))) return false;
      const length = replay.current.answers.length;
      if (!Array.isArray(attempt.answers) || attempt.answers.length !== length ||
          !attempt.answers.every((answer, index) => update(replay, index, answer))) return false;
      return !submitted || (complete(replay) && equalLists(attempt.correct, replay.attempts.at(-1).correct));
    };
    for (const attempt of trial.attempts) if (!validAttempt(attempt, true)) return false;
    const finding = evaluate(replay);
    if (trial.walkthrough !== undefined && !isPaperAngleTrial(trial)) {
      const length = walkthroughFor(trial, question).length;
      if (!length || !finding || trial.current || !Number.isInteger(trial.walkthrough) ||
          trial.walkthrough < 0 || trial.walkthrough > length ||
          ((finished || trial.coaching) && trial.walkthrough !== length)) return false;
    }
    if (trial.coaching !== undefined && (!coaching.valid(trial.coaching, coachingFor(replay)) ||
        trial.current || (finished && !trial.coaching.done))) return false;
    if (guidesOriginal(trial) && (trial.coaching || finished)) {
      const length = walkthroughFor(trial, question).length;
      if (length && trial.walkthrough !== length) return false;
    }
    if (!finished) return trial.finding === null && (trial.current === null || validAttempt(trial.current, false));
    if (guidesOriginal(trial) && Boolean(coachingFor(replay)) !== Boolean(trial.coaching)) return false;
    return trial.current === null && Boolean(finding) && exists(trial.finding) &&
      Object.keys(finding).every(key => trial.finding[key] === finding[key]);
  }

  const validData = data => exists(data) && Array.isArray(data.history) && data.history.every(trial => validTrial(trial, true)) &&
    (data.current === null || validTrial(data.current, false));
  function coachingFor(trial) {
    if (recovery.isTrial(trial) || isAgeTrial(trial)) return null;
    const question = questionFor(trial);
    const finding = evaluate(trial);
    const steps = stepsFor(trial);
    if (guidesOriginal(trial) && finding) {
      const retry = steps.find(step => step.id === 'retry');
      retry.hint = '用刚才的提示，重新回答原题里要再试的部分。';
      return guidance.plan(question, steps, { ...finding, stepId: 'retry' }, trial.attempts);
    }
    return guidance.plan(question, steps, finding, trial.attempts);
  }
  function diagnosticStep(question, id) {
    if (shenzhen.supports(question) && id !== 'relation') return shenzhen.steps(question).find(step => step.id === id);
    if (question.exam) return exam.reviewSteps(question).find(step => step.id === id);
    if (isDigitCardsQuestion(question) && id?.startsWith('digit-card-')) {
      return digitCardSteps(question).find(step => step.id === id);
    }
    if (isAgeQuestion(question)) {
      const step = guidance.agePractice(question).steps.find(step => step.id === id);
      if (step) return step;
    }
    const step = (difference.supports(question) ? difference.steps(question).find(step => step.id === id) : undefined) ??
      tree.build(question, probes.steps(question, 3), {
        replacementProbes: isAnimalQuestion(question),
        lanternExample: id === 'lantern-next-color' && Boolean(question.lanternColors)
      }).find(step => step.id === id);
    return presentStep(question, step);
  }
  function walkthroughFor(trial, question) {
    if (recovery.isTrial(trial) || isAgeTrial(trial)) return [];
    if (isPaperAngleTrial(trial)) return exam.paperAngleFrames(question);
    if (isDigitCardsTrial(trial)) {
      const counts = digitCardSteps(question).filter(step => step.cards?.tens).map(step => step.cards.eligible.length);
      return [{ title: '把各组合起来', equation: `${counts.join(' ＋ ')} ＝ ${question.fields[0].expected}（个）`,
        why: '每个摆出的两位数只数一次。' }];
    }
    if (isDifferenceTrial(trial)) return difference.walkthrough(question, trial, fieldCorrect);
    if (trial.version === animalVersion) return guidance.animalWalkthrough(question);
    if (trial.version === rectangleVersion) return guidance.rectangleWalkthrough(question);
    if (trial.version === allocationVersion) return guidance.allocationWalkthrough(question);
    return isGuidedTrial(trial) && question.form !== 'age-difference' ?
      guidance.stepWalkthrough(question, stepsFor(trial), evaluate(trial), trial.attempts) : guidance.ageWalkthrough(question);
  }

  function walkthroughFrame(trial) {
    if (trial.current || trial.coaching) return null;
    const paperAngle = isPaperAngleTrial(trial);
    const finding = paperAngle ? null : evaluate(trial);
    if (!paperAngle && !finding) return null;
    const frames = walkthroughFor(trial, questionFor(trial));
    if (!frames.length) return null;
    const start = {
      'age-gap-in-one-year': 1, 'age-extra-parts': 2, 'age-gap-as-parts': 2,
      'age-one-part': 3, 'age-target-quantity': 4, 'age-elapsed-years': 4
    };
    const stepId = finding?.stepId;
    const shortcut = stepId === 'retry' && trial.attempts.length === 2 && trial.attempts[0].stepId === 'age-target-quantity';
    const index = trial.walkthrough ?? (shortcut ? 4 : start[stepId] ?? 0);
    const frame = frames[index];
    return frame ? { ...frame, index, count: frames.length } : null;
  }

  function moveWalkthrough(trial, direction) {
    const frame = walkthroughFrame(trial);
    if (!frame || (direction !== 1 && direction !== -1) || frame.index + direction < 0) return false;
    trial.walkthrough = frame.index + direction;
    return true;
  }

  function requestContext(trial, choices) {
    const question = questionFor(trial);
    const type = bank.streamTypes.find(item => item.id === question.typeId);
    return { reviewKind: 'question', type: type.title, form: bank.describeForm(question)?.label,
      question: question.prompt, diagram: question.diagram, trigger: trial.trigger,
      original: question.fields.map(({ label, expected }, index) => ({ label, expected,
        answer: trial.trigger === 'help' ? '' : trial.original[index] })),
      observations: trial.attempts.map(({ stepId, correct }) => ({ stepId, correct })),
      candidates: choices.map(({ id, title }) => ({ id, focus: title })) };
  }

  return Object.freeze({ empty, questionFor, startForQuestion, stepsFor, evaluate, available, select, update, complete, finish,
    requestContext, validData, coachingFor, diagnosticStep, walkthroughFrame, moveWalkthrough, isRecoveryTrial: recovery.isTrial, isAgeTrial, isFlagRoadTrial, isDigitCardsTrial,
    isDigitColumnsTrial, chooseDigitTens, isPaperAngleTrial,
    updateDepartureRewind, departureRewindLimit, registeredTypes: tree.registeredTypes });
});
