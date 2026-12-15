((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-assessment-bank.js'), require('./math-seat-review.js'),
      require('./math-question-review.js'), require('./math-difference-review.js'), require('./math-assessment-sources.js'),
      require('./math-practice-journal.js'));
  } else {
    root.MathAssessment = factory(root.MathAssessmentBank, root.MathSeatReview, root.MathQuestionReview,
      root.MathDifferenceReview, root.MathAssessmentSources, root.MathPracticeJournal);
  }
})(globalThis, (bank, seatReview, questionReview, difference, sources, journal) => {
  'use strict';

  const modes = Object.freeze({ full: '完整摸底', review: '重点复测 · 少出已掌握题', focus: '重点复测 · 跳过已掌握题', adaptive: '智能测验' });
  const labels = Object.freeze({ new: '未测', weak: '优先复测', pending: '继续观察', mastered: '已掌握' });
  const minimumMastery = 4;
  const blueprint = 'transfer-1';
  const legacyAdaptiveBlueprint = 'adaptive-1';
  const adaptiveBlueprint = 'adaptive-2';
  const resumedAdaptiveBlueprint = 'adaptive-resume-1';
  const streamBlueprint = 'stream-1';
  const streamArchiveSize = 24;
  const streamTypeWindow = 5;
  const streamTypeLimit = 2;
  const adaptiveBuffer = 3;
  const explorationInterval = 5;
  const streamReviewInterval = 14 * 24 * 60 * 60 * 1000;
  const unshownFormBonus = 0.5;
  const reviewGapWeights = new Map([
    [0.25, new Set(['calculation', 'pattern-product', 'pattern-step', 'total-excess'])],
    [0.6, new Set(['comparison', 'free', 'shortage', 'compare-sum-operation', 'compare-two-totals', 'compare-category',
      'compare-matched-units', 'angle-comparison'])]
  ]);
  const noScheduleEvidence = Object.freeze({ shown: 0, attempted: 0, correct: 0, weightedWrong: 0, lastShown: 0 });
  const legacyAdaptiveLimit = 24;
  const adaptiveLimit = bank.types.length * 2;
  const hasProtectedCoverage = round => [adaptiveBlueprint, resumedAdaptiveBlueprint].includes(round.blueprint);
  const isStream = round => round?.blueprint === streamBlueprint;
  const isExamStream = round => isStream(round) && round.adaptive?.exam === true;
  const pendingReview = round => [round?.adaptive?.seatReview, round?.adaptive?.questionReview].find(records => records?.current);
  const typesById = new Map(bank.streamTypes.map(type => [type.id, type]));
  const legacyLengthTopics = [
    { id: 'length-overlap', title: '搭接与重叠', typeId: 'length-convert', forms: ['overlap-joined', 'overlap-at-many-joins', 'unequal-overlaps'] },
    { id: 'length-ruler', title: '刻度尺量绳子', typeId: 'ruler', forms: ['folded-rope-markings', 'rope-path'] },
    { id: 'length-sign', title: '读道路指示牌', typeId: 'length-convert', forms: ['road-sign', 'move-to-next-sign', 'sign-between-ends'] },
    { id: 'length-climb', title: '爬升与下滑', typeId: 'state-tracking', forms: ['climb-and-slip', 'height-after-slide', 'climb-last-step'] },
    { id: 'length-race', title: '赛跑中的等距位置', typeId: 'length-convert', forms: ['middle-runner', 'runner-equal-gaps'] }
  ];
  const practiceCatalog = bank.streamTypes.map(({ id, title, group }) => ({ id, typeId: id, title, group,
    variants: bank.formsFor(id).map(({ form, label }) => ({ id: `${id}/${form}`, typeId: id, title: label, forms: [form] }))
  }));
  const practiceSections = [
    ['calculation', '计算'], ['word-problems', '解决问题'], ['measurement', '测量与图形'], ['time', '认识时间'],
    ['patterns', '搭配与观察'], ['data', '分类与整理'], ['reasoning', '拓展推理']
  ].map(([id, title]) => ({ id: `group/${id}`, title, types: practiceCatalog.filter(type => type.group === title) }));
  const practiceTopics = new Map([
    ...practiceSections,
    ...practiceCatalog.flatMap(type => [type, ...type.variants]),
    ...legacyLengthTopics
  ].map(topic => [topic.id, topic]));
  const practiceTopic = id => practiceTopics.get(id);
  const topicFor = round => practiceTopic(round?.adaptive?.topic);
  const allowedPracticeType = (topic, typeId) => {
    if (!topic) return true;
    return topic.types ? topic.types.some(type => type.id === typeId) : topic.typeId === typeId;
  };
  const allowedForm = (topic, form) => !topic?.forms || topic.forms.includes(form);
  const examQuotas = new Map();
  for (const slot of sources.slots) examQuotas.set(slot, (examQuotas.get(slot) ?? 0) + 1);
  const practiceTypeLimit = topic => {
    if (!topic) return streamTypeLimit;
    return Math.max(streamTypeLimit, Math.ceil(streamTypeWindow / (topic.types?.length ?? 1)));
  };
  const draftKey = round => topicFor(round)?.id ?? 'mixed';
  const fixedTypeIds = new Set(bank.types.map(type => type.id));
  const extraDirect = new Set(['borrow', 'comparison', 'equal-total', 'equal-share', 'equal-groups',
    'length-unit', 'length-convert', 'angle', 'clock', 'arrangement']);
  const transferQuotas = {
    'missing-factor': 1, order: 1, array: 1, 'given-difference': 1, 'equal-total': 1, 'two-step': 1,
    'buy-together': 1, enough: 2, 'unit-price': 1, ruler: 1, segments: 1, intervals: 1, clock: 1, elapsed: 1,
    arrangement: 2, view: 1
  };
  const emptyState = () => ({ draft: null, history: [] });
  const emptyCounts = () => ({ correct: 0, wrong: 0, blank: 0, total: 0 });
  const typeCounts = (build, types = bank.types) => Object.fromEntries(types.map(type => [type.id, build(type)]));
  const emptyAnswers = question => question.fields.map(() => '');
  const isFilled = raw => typeof raw === 'string' && raw.trim() !== '';
  const validMode = mode => Object.hasOwn(modes, mode);
  const knownBankVersion = version => version === bank.bankVersion || bank.previousBankVersions.includes(version);
  const canDraw = id => bank.allowsQuestion(bank.getQuestion(id));

  function answerMatches(field, raw) {
    const normalized = raw.trim().normalize('NFKC');
    if (typeof field.expected === 'number') return /^\d+$/.test(normalized) && Number(normalized) === field.expected;
    return raw === field.expected;
  }

  function grade(question, answers = emptyAnswers(question)) {
    if (!answers.every(isFilled)) return 'blank';
    return question.fields.every((field, index) => answerMatches(field, answers[index])) ? 'correct' : 'wrong';
  }

  const formKey = question => `${question.typeId}:${question.form}`;

  function summarize(round, previousRounds = []) {
    const types = isStream(round) ? bank.streamTypes : bank.types;
    const distribution = typeCounts(emptyCounts, types);
    const total = emptyCounts();
    const tiers = { direct: emptyCounts(), transfer: emptyCounts() };
    const typeTiers = typeCounts(() => ({ direct: emptyCounts(), transfer: emptyCounts() }), types);
    const firstForms = emptyCounts();
    const previousForms = new Set(previousRounds.flatMap(previous => previous.questionIds)
      .map(bank.getQuestion).filter(question => question.transfer).map(formKey));
    for (const id of round.questionIds) {
      const question = bank.getQuestion(id);
      const status = grade(question, round.answers[id]);
      distribution[question.typeId][status]++;
      distribution[question.typeId].total++;
      total[status]++;
      total.total++;
      const tier = question.transfer ? 'transfer' : 'direct';
      for (const row of [tiers[tier], typeTiers[question.typeId][tier]]) {
        row[status]++;
        row.total++;
      }
      if (question.transfer && !previousForms.has(formKey(question))) {
        firstForms[status]++;
        firstForms.total++;
      }
    }
    return { total, distribution, tiers, typeTiers, firstForms };
  }

  function seatDiagnostic(history, seatTrials = []) {
    const { seating } = bank;
    const observations = [];
    function record(id, answers, finishedAt, finding, probe) {
      const question = bank.getQuestion(id);
      const scene = seating.scenarioFor(question);
      if (!scene) return;
      const status = grade(question, answers);
      if (status === 'blank') return;
      const failedProbe = status === 'wrong' && question.probe && probe && probeStatus(question, probe) === 'wrong';
      const cause = finding ?? (failedProbe ? scene.form === 'compare' ? 'table-count' : 'free' : undefined);
      observations.push({ id, scene, status, finding: cause, finishedAt });
    }
    for (const round of history) {
      const reviews = new Map(round.adaptive?.seatReview?.history.map(trial => [trial.questionId, trial.finding.code]));
      for (const id of round.questionIds) record(id, round.answers[id], round.finishedAt, reviews.get(id), round.probes?.[id]);
    }
    for (const trial of seatTrials) record(trial.questionId, [trial.original], trial.finishedAt, trial.finding.code);
    observations.sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt));

    const groups = { original: [], retest: [], migration: [] };
    const seen = new Set();
    const pending = new Map();
    let previous;
    for (const item of observations) {
      const { form } = item.scene;
      const key = seating.numberKey(item.scene);
      if (!seen.has(key)) {
        const originalForm = groups.original[0]?.scene.form;
        const sameForm = form === originalForm || pending.has(form) || previous?.scene.form === form;
        // 回到原问法或重复刚做过的问法时，只记录换数字的表现。
        const kind = !originalForm ? 'original' : sameForm ? 'retest' : 'migration';
        groups[kind].push(item);
        seen.add(key);
        if (item.status === 'correct') pending.delete(form);
        previous = item;
      }
      if (item.status === 'wrong') {
        const earlier = pending.get(form);
        if (!earlier || (item.finding && item.finding !== 'needs-retest')) {
          pending.delete(form);
          pending.set(form, item);
        }
      }
    }
    const issues = [...pending.values()];
    const issue = issues.findLast(item => item.finding && item.finding !== 'needs-retest') ?? issues.at(-1);
    return { ...groups, issue, previous, migrationPassed: groups.migration.at(-1)?.status === 'correct' };
  }

  function nextSeatQuestion(diagnostic, lastSeen, random) {
    const { issue, previous, migrationPassed } = diagnostic;
    const anchor = issue ?? previous;
    if (!anchor || (!issue && migrationPassed)) return;
    const form = issue ? anchor.scene.form : anchor.scene.form === 'compare' ? 'shortage' : 'compare';
    const relation = issue ? bank.seating.solve(anchor.scene).sign : form === 'compare' ? '＝' : undefined;
    const exclude = [...lastSeen.keys(), ...['original', 'retest', 'migration'].flatMap(kind => diagnostic[kind].map(item => item.id))].map(bank.getQuestion);
    return bank.seating.generate(form, { random, relation, focus: issue?.finding, exclude });
  }

  function profile(history, seatTrials = [], types = bank.types) {
    const rowFor = () => ({ ...emptyCounts(), recent: new Map(), lastSeen: new Map(), directCorrect: 0 });
    const byType = typeCounts(rowFor, types);
    for (const [roundIndex, round] of history.entries()) {
      for (const id of round.questionIds) {
        const question = bank.getQuestion(id);
        const row = byType[question.typeId] ??= rowFor();
        const status = grade(question, round.answers[id]);
        row.total++;
        row[status]++;
        if (status !== 'blank') row.latestAnswer = status;
        row.recent.delete(id);
        row.recent.set(id, { status, roundIndex, transfer: Boolean(question.transfer) });
        row.lastSeen.set(id, roundIndex);
        if (!question.transfer && status === 'correct') row.directCorrect++;
      }
    }
    for (const [typeId, row] of Object.entries(byType)) {
      const samples = [...row.recent.values()];
      const latestRound = samples.at(-1)?.roundIndex;
      const latest = samples.filter(item => item.roundIndex === latestRound);
      const older = samples.filter(item => item.roundIndex !== latestRound);
      const recent = [...older.slice(-Math.max(1, minimumMastery - latest.length)), ...latest];
      const distinctRounds = new Set(recent.map(item => item.roundIndex)).size;
      const transfers = samples.filter(item => item.transfer);
      const recentTransferRounds = new Set([...new Set(transfers.map(item => item.roundIndex))].slice(-2));
      const transfer = transfers.filter(item => recentTransferRounds.has(item.roundIndex));
      const transferRequired = Boolean(transferQuotas[typeId]);
      const hasTransferEvidence = !transferRequired || (row.directCorrect > 0 &&
        recentTransferRounds.size >= 2 && transfer.every(item => item.status === 'correct'));
      row.transferNeedsPractice = transferRequired && (transfer.length === 0 || transfer.some(item => item.status !== 'correct'));
      if (recent.length === 0) row.status = 'new';
      else if ([...recent, ...transfer].some(item => item.status === 'wrong')) row.status = 'weak';
      else if (recent.length >= minimumMastery && distinctRounds >= 2 && hasTransferEvidence &&
          recent.every(item => item.status === 'correct')) row.status = 'mastered';
      else row.status = 'pending';
    }
    const diagnostic = seatDiagnostic(history, seatTrials);
    byType.enough.seatDiagnostic = diagnostic;
    byType.enough.seatRetest = diagnostic.issue?.id ?? null;
    if (byType.enough.status === 'mastered' && diagnostic.previous && !diagnostic.migrationPassed) byType.enough.status = 'pending';
    return byType;
  }

  function defaultQuota(typeId) {
    return { direct: typeId === 'view' ? 3 : extraDirect.has(typeId) ? 2 : 1, transfer: transferQuotas[typeId] ?? 0 };
  }

  function masteredQuota(mode, transfer) {
    if (mode === 'focus') return { direct: 0, transfer: 0 };
    return transfer ? { direct: 0, transfer: 1 } : { direct: 1, transfer: 0 };
  }

  function plan(mode, historyProfile) {
    if (mode === 'adaptive') return [];
    return bank.types.map(type => {
      const row = historyProfile[type.id];
      const seatRetest = mode !== 'full' && row.seatRetest;
      const status = seatRetest ? 'weak' : row.status;
      const quota = defaultQuota(type.id);
      if (mode !== 'full' && status === 'weak') quota[seatRetest || row.transferNeedsPractice ? 'transfer' : 'direct']++;
      const allocation = mode !== 'full' && status === 'mastered' ? masteredQuota(mode, quota.transfer) : quota;
      return { ...type, status, ...allocation, count: allocation.direct + allocation.transfer };
    });
  }

  function shuffle(values, random) {
    const result = [...values];
    for (let index = result.length - 1; index > 0; index--) {
      const next = Math.floor(random() * (index + 1));
      [result[index], result[next]] = [result[next], result[index]];
    }
    return result;
  }

  function chooseQuestions(ids, count, lastSeen, random, preferNewForms = false) {
    // 未见过的题优先；使用过的题按最久未见的次序回抽。
    const previousForms = new Set(ids.filter(id => lastSeen.has(id)).map(id => bank.getQuestion(id).form));
    const newFormRank = id => Number(preferNewForms && previousForms.has(bank.getQuestion(id).form));
    const pool = shuffle(ids, random).sort((left, right) =>
      (lastSeen.get(left) ?? -1) - (lastSeen.get(right) ?? -1) || newFormRank(left) - newFormRank(right));
    const selected = [];
    const forms = new Set();
    while (selected.length < count) {
      const earliest = lastSeen.get(pool[0]) ?? -1;
      const diverse = pool.findIndex(id => (lastSeen.get(id) ?? -1) === earliest && !forms.has(bank.getQuestion(id).form));
      const [id] = pool.splice(Math.max(0, diverse), 1);
      forms.add(bank.getQuestion(id).form);
      selected.push(id);
    }
    return selected;
  }

  function chooseVariants(type, count, options) {
    if (!count) return [];
    const { transfer, lastSeen, random, exclude = [], preferForm, ids = type.ids } = options;
    const seen = [...lastSeen.keys()].map(bank.getQuestion);
    const omitted = exclude.map(bank.getQuestion);
    const generated = [];
    while (generated.length < count) {
      let question;
      if (type.id === 'enough') {
        // 其余迁移题用不同问法，保留座位题以外的材料。
        if (transfer && omitted.some(question => question?.scenario?.form === 'shortage')) break;
        question = bank.seating.generate(transfer ? 'shortage' : 'compare', { random, seen, exclude: omitted });
      } else {
        question = bank.variants.generate(type.id, { transfer, random, seen, exclude: omitted, preferForm, diversify: transfer });
      }
      if (!question) break;
      generated.push(question.id);
      omitted.push(question);
    }
    const missing = count - generated.length;
    if (!missing) return generated;
    const used = new Set([...exclude, ...generated]);
    const available = ids.filter(id => !used.has(id) && canDraw(id) && Boolean(bank.getQuestion(id).transfer) === transfer);
    return [...generated, ...chooseQuestions(available, Math.min(missing, available.length), lastSeen, random, transfer)];
  }

  function startRound(mode, history, { random = Math.random, now = new Date().toISOString(), seatTrials = [] } = {}) {
    if (!validMode(mode)) return null;
    if (mode === 'adaptive') return startAdaptive(history, now, { random, seatTrials });
    const historyProfile = profile(history, seatTrials);
    const entries = plan(mode, historyProfile);
    const seat = historyProfile.enough;
    const target = mode === 'full' ? undefined : nextSeatQuestion(seat.seatDiagnostic, seat.lastSeen, random);
    const buckets = entries.map(entry => {
      const { lastSeen } = historyProfile[entry.id];
      const reserved = entry.id === 'enough' && target && entry[target.transfer ? 'transfer' : 'direct'] > 0 ? target : undefined;
      const exclude = reserved ? [reserved.id] : [];
      const direct = chooseVariants(entry, entry.direct - Number(reserved?.transfer === false), { transfer: false, lastSeen, random, exclude });
      const transfer = chooseVariants(entry, entry.transfer - Number(reserved?.transfer === true), { transfer: true, lastSeen, random, exclude });
      return [...exclude, ...shuffle([...direct, ...transfer], random)];
    });
    // 每批次只给同类一道题，打散顺序，避免连着做相似题。
    const batchCount = Math.max(...buckets.map(items => items.length));
    const questionIds = Array.from({ length: batchCount }, (_, batch) =>
      shuffle(buckets.flatMap(items => items[batch] ? [items[batch]] : []), random)).flat();
    if (!questionIds.length) return null;
    const round = { blueprint, bankVersion: bank.bankVersion, mode, startedAt: now, finishedAt: null, questionIds, current: 0, answers: {} };
    recordActivity(round, questionIds[0], 'visits');
    return round;
  }

  function describeQuestion(id) {
    const question = bank.getQuestion(id);
    const type = typesById.get(question.typeId);
    const variant = bank.describeForm(question);
    return { id, type: type.title, group: type.group, transfer: Boolean(question.transfer),
      form: variant?.form ?? question.form, formLabel: variant?.label,
      diagram: question.diagram?.kind, diagramData: question.parameters ? question.diagram : undefined,
      scenario: question.scenario, prompt: question.prompt };
  }

  function questionReviews(round) {
    const details = (trial, review) => ({ trigger: trial.trigger, review,
      assisted: trial.coaching?.done ? { correct: trial.coaching.result.correct } :
        (questionReview.isAgeTrial(trial) || questionReview.isRecoveryTrial(trial)) ? { correct: review.corrected } : undefined });
    const reviews = new Map(round.adaptive?.questionReview?.history.map(trial => [trial.questionId, details(trial, trial.finding)]));
    for (const trial of round.adaptive?.seatReview?.history ?? []) {
      if (trial.trigger !== 'help' && !isStream(round)) continue;
      const step = seatReview.stepsFor(trial).find(item => item.id === trial.finding.stepId);
      reviews.set(trial.questionId, details(trial, { ...trial.finding, label: step?.title ?? '需要换数字复测',
        status: step && trial.finding.code !== 'needs-retest' ? 'observed' : 'unresolved' }));
    }
    return reviews;
  }

  function adaptiveEvidence(round) {
    const reviews = questionReviews(round);
    return round.questionIds.slice(0, round.current).map(id => {
      const question = bank.getQuestion(id);
      const answer = round.answers[id];
      const review = reviews.get(id);
      return { ...describeQuestion(id),
        fields: question.fields.map(({ label, expected }, index) => ({ label, expected, answer: answer[index] })),
        status: review?.trigger === 'help' ? 'help' : grade(question, answer), ...review };
    });
  }

  function adaptiveTypeCounts(ids) {
    const counts = new Map();
    for (const id of ids) {
      const { typeId } = bank.getQuestion(id);
      counts.set(typeId, (counts.get(typeId) ?? 0) + 1);
    }
    return counts;
  }

  const carriedCounts = round => adaptiveTypeCounts(round.questionIds.slice(0, round.adaptive.carried ?? 0));
  const adaptiveFixedLength = round => Math.max(round.adaptive.carried ?? 0,
    round.current + Number(round.current < round.questionIds.length));

  function refreshBuffer(round) {
    const id = round.questionIds[round.current];
    const replaceCurrent = id && !canDraw(id) && !round.answers[id]?.some(isFilled) && round.current >= (round.adaptive.carried ?? 0);
    const fixed = replaceCurrent ? round.current : adaptiveFixedLength(round);
    const buffer = round.questionIds.slice(fixed);
    const eligible = buffer.filter(canDraw);
    if (eligible.length === buffer.length) return false;
    if (replaceCurrent) {
      delete round.answers[id];
      if (round.activity) delete round.activity[id];
    }
    replaceAdaptiveBuffer(round, fixed, eligible, (round.adaptive.randomQuestions ?? []).filter(id => eligible.includes(id)));
    round.adaptive.reviewed = Math.min(round.adaptive.reviewed, round.current - 1);
    return true;
  }

  function adaptiveLimitFor(round) {
    if (round.blueprint === legacyAdaptiveBlueprint) return legacyAdaptiveLimit;
    // 旧卷已经作答的同类题可以超过两道，追加的题仍沿用原配额。
    return adaptiveLimit + [...carriedCounts(round).values()].reduce((extra, count) => extra + Math.max(0, count - 2), 0);
  }

  function adaptiveSeatingChoices(previous, seen, exclude, random, focus) {
    const { seating } = bank;
    const scene = seating.scenarioFor(previous);
    const propose = (form, purpose, relation, retestFocus) => {
      const question = seating.generate(form, { seen, exclude, relation, random, focus: retestFocus });
      if (!question) return [];
      exclude.push(question);
      return [{ id: question.id, purpose }];
    };
    if (!scene) return [...propose('compare', 'boundary', '＝'), ...propose('shortage', 'migration')];
    const same = propose(scene.form, 'retest', seating.solve(scene).sign, focus);
    const other = scene.form === 'compare' ? propose('shortage', 'migration') : propose('compare', 'migration', '＝');
    return [...same, ...other];
  }

  function confirmedForms(history, evidence) {
    const counts = new Map();
    const record = (id, status) => {
      if (status === 'blank' || status === 'help') return;
      const question = bank.getQuestion(id);
      const variant = bank.describeForm(question);
      if (!variant) return;
      const key = `${question.typeId}:${variant.form}`;
      const row = counts.get(key) ?? emptyCounts();
      row[status]++;
      row.total++;
      row.latest = status;
      counts.set(key, row);
    };
    for (const round of history) {
      for (const id of round.questionIds) record(id, grade(bank.getQuestion(id), round.answers[id]));
    }
    for (const { id, status } of evidence) record(id, status);
    return counts;
  }

  function reviewGap(trial, question) {
    const finding = trial?.finding;
    if (!finding || finding.status === 'unresolved' || finding.stepId === 'retry' ||
        trial.trigger === 'help' || questionReview.isAgeTrial(trial)) return 1;
    const probe = trial.attempts.find(item => item.stepId === finding.stepId);
    if (!probe?.correct.includes(false)) return 1;
    // 同一个子题可以有多个格，按实际判出的错因取权重。
    const code = bank.seating.scenarioFor(question) ? finding.code : finding.stepId;
    for (const [weight, ids] of reviewGapWeights) {
      if (ids.has(code)) return weight;
    }
    return 1;
  }

  function streamSchedule(round, rounds, practiceJournal, { fixed = 0, now, observe } = {}) {
    const types = new Map();
    const forms = new Map();
    const exposed = new Set();
    const comprehensiveExposed = new Set();
    const skippedExposures = new Set();
    const randomTypes = new Map();
    const randomForms = new Map();
    const journalTypes = [];
    const helped = new Set();
    const answeredAt = new Map();
    let comprehensiveShown = 0;
    const keyFor = (batch, scope, id) => `${scope}\n${batch}\n${id}`;
    function row(counts, key) {
      if (!counts.has(key)) counts.set(key, { ...noScheduleEvidence });
      return counts.get(key);
    }
    function rowsFor(question) {
      const type = row(types, question.typeId);
      const form = reviewFormKey(question);
      return form ? [type, row(forms, form)] : [type];
    }
    function expose(key, question, time, comprehensive, exploratory) {
      if (exposed.has(key)) return;
      exposed.add(key);
      for (const counts of rowsFor(question)) {
        counts.shown++;
        counts.lastShown = Math.max(counts.lastShown, Date.parse(time));
      }
      if (!comprehensive) return;
      comprehensiveShown++;
      comprehensiveExposed.add(question.id);
      if (exploratory) {
        addCount(randomTypes, question.typeId);
        addCount(randomForms, reviewFormKey(question));
      }
    }
    for (const event of practiceJournal?.events ?? []) {
      if (!event.batch || !event.question) continue;
      const comprehensive = event.scope === 'comprehensive';
      const key = keyFor(event.batch, event.scope, event.question);
      if (event.action === 'skip' && comprehensive) skippedExposures.add(event.question);
      if (event.action === 'undoSkip' && comprehensive && skippedExposures.delete(event.question) && comprehensiveExposed.has(event.question)) {
        exposed.add(key);
      }
      if (event.action === 'help') helped.add(key);
      if (event.action === 'answer') answeredAt.set(key, Date.parse(event.at));
      if (event.action !== 'question') continue;
      // 延期题跨批次迁移后撤销跳过时沿用本次曝光。
      if (comprehensive && skippedExposures.delete(event.question) && comprehensiveExposed.has(event.question)) {
        exposed.add(key);
        continue;
      }
      const question = bank.getQuestion(event.question);
      if (!question) continue;
      if (comprehensive && !exposed.has(key)) {
        journalTypes.push(typesById.get(question.typeId).title);
        if (journalTypes.length >= streamTypeWindow) journalTypes.shift();
      }
      expose(key, question, event.at, comprehensive, event.details?.random === true);
    }
    for (const batch of rounds) {
      const scope = topicFor(batch)?.id ?? 'comprehensive';
      const comprehensive = isStream(batch) && !isExamStream(batch) && scope === 'comprehensive';
      const confirmed = batch.mode === 'adaptive' ? batch.questionIds.slice(0, batch.current) : batch.questionIds;
      const randomized = new Set(batch.adaptive?.randomQuestions);
      const deferred = new Set(batch.deferred);
      const trials = new Map([...(batch.adaptive?.seatReview?.history ?? []), ...(batch.adaptive?.questionReview?.history ?? [])]
        .map(trial => [trial.questionId, trial]));
      for (const id of [...confirmed, ...deferred]) {
        const question = bank.getQuestion(id);
        const key = keyFor(batch.startedAt, scope, id);
        const status = grade(question, batch.answers[id]);
        if (comprehensive && deferred.has(id) && comprehensiveExposed.has(id)) continue;
        if (batch.mode === 'adaptive' || status !== 'blank' || batch.activity?.[id]?.visits) {
          expose(key, question, batch.finishedAt ?? batch.startedAt, comprehensive, randomized.has(id));
        }
      }
      for (const id of confirmed) {
        const question = bank.getQuestion(id);
        const status = grade(question, batch.answers[id]);
        const trial = trials.get(id);
        if (status === 'blank' || trial?.trigger === 'help' || helped.has(keyFor(batch.startedAt, scope, id))) continue;
        const gap = status === 'wrong' ? reviewGap(trial, question) : 0;
        const at = answeredAt.get(keyFor(batch.startedAt, scope, id)) ?? Date.parse(batch.finishedAt ?? batch.startedAt);
        observe?.(question, status, at);
        for (const counts of rowsFor(question)) {
          counts.attempted++;
          counts.correct += Number(status === 'correct');
          counts.weightedWrong += gap;
          counts.weightedWrongSquares = (counts.weightedWrongSquares ?? 0) + gap * gap;
          if (at >= (counts.lastAttempt ?? 0)) {
            counts.lastAttempt = at;
            counts.latest = status;
          }
        }
      }
    }
    // 预排的题只参与本次轮换，真正展示后才累计曝光。
    const fixedQuestions = round?.questionIds.slice(round.current, fixed).map(bank.getQuestion) ?? [];
    const unshown = fixedQuestions.filter(question => !exposed.has(keyFor(round.startedAt, 'comprehensive', question.id)) &&
      !skippedExposures.has(question.id));
    const recentTypes = journalTypes.length >= streamTypeWindow - 1 || journalTypes.length === comprehensiveShown ?
      [...journalTypes.slice(1 - streamTypeWindow), ...unshown.map(question => typesById.get(question.typeId).title)]
        .slice(1 - streamTypeWindow) : undefined;
    return { types, forms, fixedQuestions, unshown, randomTypes, randomForms, comprehensiveShown, recentTypes, now: Date.parse(now) };
  }

  const addCount = (counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1);

  function schedulingPriority(counts = noScheduleEvidence, reserved = 0) {
    return 2 / (counts.shown + reserved + 1) + (counts.weightedWrong + 1) / (counts.attempted + 2);
  }

  function schedulingVariance(counts = noScheduleEvidence) {
    // 用 0 和 1 平滑稀疏样本，估计独立作答的加权错答均值方差。
    const size = counts.attempted + 2;
    const mean = (counts.weightedWrong + 1) / size;
    return ((1 + (counts.weightedWrongSquares ?? 0)) / size - mean * mean) / (size - 1);
  }

  function adaptiveTemperature(candidates) {
    const [first, second] = [...candidates].sort((a, b) => b.score - a.score);
    return second && first ? scoreGapStandardError(first, second) : 0;
  }

  const scoreGapStandardError = (first, second) => Math.sqrt(Math.max(0, first.variance + second.variance));

  function samplePriority(candidates, random) {
    if (candidates.length < 2) return candidates[0];
    const sorted = [...candidates].sort((a, b) => b.score - a.score);
    const [first, second] = sorted;
    const temperature = scoreGapStandardError(first, second);
    const weights = sorted.map(item => temperature ? Math.exp((item.score - first.score) / temperature) : Number(item.score === first.score));
    let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
    return sorted.find((item, index) => (draw -= weights[index]) < 0) ?? sorted.at(-1);
  }

  function evidenceTier(counts = noScheduleEvidence, reserved, retest, now) {
    if (!counts.attempted && !reserved) return 0;
    if (!reserved && (retest || counts.latest === 'wrong')) return 1;
    if (!reserved && counts.lastAttempt && now - counts.lastAttempt >= streamReviewInterval) return 2;
    return 3;
  }

  function streamChoices(type, { counts, practiceVisits, skippedForms, retests, seen, exclude, diagnostic, random, purposes, topic, schedule }) {
    const choices = [];
    const forms = shuffle(bank.formsFor(type.id).filter(variant => allowedForm(topic, variant.form)), random);
    const visits = variant => {
      const key = `${type.id}:${variant.form}`;
      if (practiceVisits) return practiceVisits.get(key) ?? 0;
      return (counts.get(key)?.total ?? 0) + (skippedForms.get(key) ?? 0);
    };
    const previousFor = variant => retests.get(`${type.id}:${variant.form}`)?.question;
    if (!schedule) forms.sort((a, b) => Number(Boolean(previousFor(b))) - Number(Boolean(previousFor(a))) || visits(a) - visits(b));
    if (type.id === 'enough' && diagnostic.issue) {
      const issue = diagnostic.issue;
      const followups = adaptiveSeatingChoices(bank.getQuestion(issue.id), seen, exclude, random, issue.finding);
      for (const { id, purpose } of followups) {
        if (!allowedForm(topic, bank.describeForm(bank.getQuestion(id))?.form)) continue;
        purposes.set(id, purpose);
        choices.push(id);
      }
    }
    let generated = 0;
    for (const variant of forms) {
      const pending = retests.get(`${type.id}:${variant.form}`);
      const draw = { seen, exclude, random };
      const question = generateForm(type.id, variant, { ...draw, previous: pending?.question,
        focus: schedule ? pending?.finding.code : undefined }) ?? (schedule && pending && generateForm(type.id, variant, draw));
      if (!question) continue;
      choices.push(question.id);
      exclude.push(question);
      if (!schedule && ++generated === 2) break;
    }
    return choices;
  }

  function examQuestionIds(round, history, { fixed, size, buffer, forms, retests, random }) {
    const counts = new Map();
    const fixedIds = [...round.questionIds.slice(0, fixed), ...(round.deferred ?? [])];
    const seen = history.flatMap(batch => batch.questionIds.map(bank.getQuestion));
    const excluded = fixedIds.map(bank.getQuestion);
    const buffered = buffer.map(bank.getQuestion);
    function count(slot) {
      if (slot) counts.set(slot, (counts.get(slot) ?? 0) + 1);
    }
    for (const batch of history.filter(isExamStream)) {
      for (const id of batch.questionIds) count(sources.sourceFor(bank.getQuestion(id))?.slot);
    }
    for (const question of excluded) count(sources.sourceFor(question)?.slot);

    function choose(slot) {
      const key = entry => `${entry.typeId}:${entry.form}`;
      const entries = shuffle(sources.entriesFor(slot), random).sort((left, right) =>
        Number(retests.has(key(right))) - Number(retests.has(key(left))) ||
        (forms.get(key(left))?.total ?? 0) - (forms.get(key(right))?.total ?? 0));
      for (const entry of entries) {
        const { typeId, form } = entry;
        const variant = bank.formsFor(typeId).find(item => item.form === form);
        if (!variant) continue;
        const previous = retests.get(key(entry))?.question;
        const saved = buffered.find(question => question.typeId === typeId && bank.describeForm(question)?.form === form &&
          !excluded.some(item => item.id === question.id) && (!previous || isRetestVariant(previous, question)));
        const question = saved ?? generateForm(typeId, variant, { random, previous,
          seen: seen.filter(item => item.typeId === typeId), exclude: excluded.filter(item => item.typeId === typeId) });
        if (question) return question;
      }
    }

    const ids = [];
    const exhausted = new Set();
    while (ids.length < size && exhausted.size < examQuotas.size) {
      const completed = Math.min(...[...examQuotas].filter(([slot]) => !exhausted.has(slot))
        .map(([slot, quota]) => Math.floor((counts.get(slot) ?? 0) / quota)));
      const positions = new Map();
      const next = sources.slots.find(slot => {
        if (exhausted.has(slot)) return false;
        positions.set(slot, (positions.get(slot) ?? 0) + 1);
        return (counts.get(slot) ?? 0) < completed * examQuotas.get(slot) + positions.get(slot);
      });
      const question = choose(next);
      if (!question) {
        exhausted.add(next);
        continue;
      }
      ids.push(question.id);
      excluded.push(question);
      count(next);
      retests.delete(reviewFormKey(question));
    }
    return ids;
  }

  function adaptiveRequest(round, history, { random = Math.random, seatTrials = [], practiceJournal, practiceDrafts,
    now = new Date().toISOString() } = {}) {
    const current = round.questionIds[round.current] ?? null;
    const fixed = adaptiveFixedLength(round);
    const streaming = isStream(round);
    const topic = topicFor(round);
    const schedule = streaming && !topic && !isExamStream(round) ?
      streamSchedule(round, [...history, ...Object.values(practiceDrafts ?? {}), round], practiceJournal, { fixed, now }) : null;
    const recentAnswers = streaming ? recentPracticeEvidence(history, 8) : undefined;
    const protectedCoverage = hasProtectedCoverage(round);
    const tested = protectedCoverage ? adaptiveTypeCounts(round.questionIds.slice(0, round.current)) : new Map();
    const locked = protectedCoverage ? adaptiveTypeCounts(round.questionIds.slice(0, fixed)) : new Map();
    const currentType = current && bank.getQuestion(current).typeId;
    const eligible = typeId => !protectedCoverage || (typeId !== currentType && (locked.get(typeId) ?? 0) < 2);
    const buffer = round.questionIds.slice(fixed).filter(id => canDraw(id) && eligible(bank.getQuestion(id).typeId));
    const used = new Set(round.questionIds);
    const evidence = adaptiveEvidence(round);
    const latestInStream = streaming ? new Map(evidence.map(item => [bank.getQuestion(item.id).typeId, item.status])) : null;
    const forms = streaming ? confirmedForms(history, evidence) : null;
    const shown = streaming ? round.questionIds.map(bank.getQuestion) : null;
    const deferred = round.deferred?.map(bank.getQuestion) ?? [];
    // 连续跳过时按已展示的题轮换，答题统计仍只使用提交记录。
    const skipped = round.adaptive.undoSkip ? deferred : [];
    const skippedTypes = adaptiveTypeCounts(skipped.map(question => question.id));
    const skippedForms = new Map();
    for (const question of skipped) {
      const key = reviewFormKey(question);
      skippedForms.set(key, (skippedForms.get(key) ?? 0) + 1);
    }
    const practiceQuestions = topic && [
      ...history.filter(batch => batch.adaptive?.topic === topic.id)
        .flatMap(batch => batch.questionIds.slice(0, batch.current).map(bank.getQuestion)),
      ...shown.slice(0, fixed)
    ];
    const practiceVisits = topic && new Map();
    const typeVisits = topic && new Map();
    for (const question of practiceQuestions ? [...practiceQuestions, ...skipped] : []) {
      const key = reviewFormKey(question);
      addCount(typeVisits, question.typeId);
      practiceVisits.set(key, (practiceVisits.get(key) ?? 0) + 1);
    }
    const retests = streaming ? pendingStreamRetests(round, history) : new Map();
    for (const question of skipped) {
      const key = reviewFormKey(question);
      if (isRetestVariant(retests.get(key)?.question, question)) retests.delete(key);
    }
    for (const question of shown?.slice(round.current, fixed) ?? []) {
      const key = reviewFormKey(question);
      if (isRetestVariant(retests.get(key)?.question, question)) retests.delete(key);
    }
    const lastEvidence = evidence.at(-1) ?? recentAnswers?.at(-1);
    const last = lastEvidence?.id;
    const lastType = last ? bank.getQuestion(last).typeId : null;
    const lastNeedsPractice = lastEvidence?.status === 'wrong' || lastEvidence?.status === 'help';
    const availableTypes = streaming ? bank.streamTypes : bank.types;
    const byType = profile(history, seatTrials, availableTypes);
    const groups = new Set(evidence.map(item => item.group));
    const confirmed = round.questionIds.slice(0, round.current);
    const recentSeat = confirmed.map(bank.getQuestion).findLast(bank.seating.scenarioFor);
    const diagnostic = recentSeat ? seatDiagnostic([...history, { ...round, questionIds: confirmed, finishedAt: round.startedAt }], seatTrials) :
      byType.enough.seatDiagnostic;
    const issue = diagnostic.issue;
    const purposes = new Map();
    const covered = typeId => Boolean(byType[typeId].correct || byType[typeId].wrong || latestInStream?.has(typeId));
    const missingForm = typeId => bank.formsFor(typeId).some(variant => !forms.has(`${typeId}:${variant.form}`));
    const rank = type => streaming && !covered(type.id) ? -3 : type.id === lastType && lastNeedsPractice ? -2 :
      streaming && missingForm(type.id) ? -1.5 : groups.has(type.group) ? Number(byType[type.id].status === 'mastered') : -1;
    const eligibleTypes = availableTypes.filter(type => allowedPracticeType(topic, type.id));
    const types = shuffle(eligibleTypes, random);
    if (!schedule) types.sort((a, b) => rank(a) - rank(b));
    const previous = bank.getQuestion(last);
    const examIds = isExamStream(round) ? examQuestionIds(round, history, {
      fixed, size: adaptiveBuffer + Number(current === null), buffer, forms, retests: new Map(retests), random
    }) : undefined;
    const choices = examIds ?? types.filter(type => eligible(type.id)).flatMap(type => {
      if (streaming) {
        const excluded = topic && !shown.length && previous ? [previous, ...deferred] : [...shown, ...deferred];
        return streamChoices(type, { counts: forms, practiceVisits, skippedForms, retests, topic, schedule,
          seen: [...byType[type.id].lastSeen.keys()].map(bank.getQuestion),
          exclude: excluded.filter(question => question.typeId === type.id), diagnostic, random, purposes });
      }
      if (protectedCoverage && type.id === 'enough') {
        const previous = bank.getQuestion(issue?.id) ?? recentSeat;
        const seen = [...byType.enough.lastSeen.keys()].map(bank.getQuestion);
        const selected = adaptiveSeatingChoices(previous, seen, [...used].map(bank.getQuestion).concat(previous), random, issue?.finding);
        for (const choice of selected) purposes.set(choice.id, choice.purpose);
        if (selected.length) return selected.map(choice => choice.id);
      }
      const available = type.ids.filter(id => !used.has(id) && canDraw(id));
      const selected = [];
      for (const transfer of [false, true]) {
        const ids = available.filter(id => Boolean(bank.getQuestion(id).transfer) === transfer);
        if (ids.length && protectedCoverage) {
          const preferForm = type.id === lastType && Boolean(previous.transfer) === transfer ? previous.form : undefined;
          selected.push(...chooseVariants(type, 1, { transfer, lastSeen: byType[type.id].lastSeen, random,
            exclude: round.questionIds.filter(id => bank.getQuestion(id).typeId === type.id), preferForm, ids }));
        } else if (ids.length) selected.push(...chooseQuestions(ids, 1, byType[type.id].lastSeen, random, transfer));
      }
      return selected;
    });
    const candidates = (examIds ?? [...buffer, ...choices]).map(id => ({ ...describeQuestion(id), seatVariant: purposes.get(id) }));
    const candidateTypes = new Set(candidates.map(item => bank.getQuestion(item.id).typeId));
    const slots = Math.min(streaming ? Infinity : adaptiveLimitFor(round) - fixed, adaptiveBuffer + Number(current === null),
      protectedCoverage ? candidateTypes.size : candidates.length);
    const uncovered = bank.types.length - tested.size;
    if (protectedCoverage) {
      for (const candidate of candidates) candidate.coverage = !locked.has(bank.getQuestion(candidate.id).typeId);
    }
    if (streaming) {
      for (const candidate of candidates) {
        const question = bank.getQuestion(candidate.id);
        const variant = bank.describeForm(question);
        const key = variant && `${question.typeId}:${variant.form}`;
        const counts = forms.get(key);
        candidate.skippedType = skippedTypes.get(question.typeId) ?? 0;
        candidate.skippedForm = skippedForms.get(key) ?? 0;
        candidate.coverage = !covered(question.typeId);
        candidate.formCoverage = Boolean(variant && !counts);
        candidate.formAttempts = counts?.total ?? 0;
        if (counts) {
          candidate.formWrong = counts.wrong;
          candidate.formLatest = counts.latest;
        }
        const pending = retests.get(key);
        if (topic) {
          candidate.practiceTypeVisits = typeVisits.get(question.typeId) ?? 0;
          candidate.practiceForm = key;
          candidate.practiceVisits = practiceVisits.get(candidate.practiceForm) ?? 0;
        }
        if (isRetestVariant(pending?.question, question)) {
          candidate.retestFinding = pending.finding.label;
          if (pending.question.id !== last) candidate.deferredRetestOf = pending.question.id;
          if (topic) candidate.practiceRetestOf = pending.question.id;
          candidate.reviewUse = 'same-form';
        } else if (lastEvidence?.review?.status === 'observed' && lastEvidence.type === candidate.type && !question.scenario) {
          const step = questionReview.diagnosticStep(question, lastEvidence.review.stepId);
          if (step?.title === lastEvidence.review.label) {
            candidate.retestFinding = lastEvidence.review.label;
            candidate.reviewUse = 'changed-form';
          }
        }
      }
    }
    if (skipped.length) candidates.sort((a, b) => a.skippedType - b.skippedType || a.skippedForm - b.skippedForm);
    const typeSpacing = streaming ? {
      window: streamTypeWindow, maxPerType: practiceTypeLimit(topic),
      recentTypes: schedule?.recentTypes ?? (practiceQuestions ? practiceQuestions.slice(1 - streamTypeWindow).map(question => typesById.get(question.typeId).title) :
        [...recentAnswers.map(item => item.type),
        ...round.questionIds.slice(Math.max(0, fixed - streamTypeWindow + 1), fixed).map(id => typesById.get(bank.getQuestion(id).typeId).title)
      ].slice(1 - streamTypeWindow))
    } : undefined;
    return {
      answers: evidence, current, buffer,
      candidates: topic ? shuffle(candidates, random) : candidates, slots,
      ...(schedule ? { schedule: { ...schedule, random, plannedRandom: new Set(round.adaptive.randomQuestions) } } : {}),
      ...(examIds ? { examIds } : {}),
      randomPractice: Boolean(topic),
      streaming: streaming || undefined,
      afterSkip: Boolean(skipped.length),
      recentAnswers, typeSpacing,
      coverageRemaining: streaming ? eligibleTypes.filter(type => !covered(type.id)).length : protectedCoverage ? uncovered : undefined,
      coverageSlots: protectedCoverage ? Math.min(bank.types.length - locked.size, slots, Math.max(1, slots - 1)) : undefined,
      canStop: streaming ? undefined : protectedCoverage ? uncovered === 0 && fixed <= round.current + 1 : evidence.length > 0,
      seatRetest: issue ? { id: issue.id, finding: issue.finding ?? 'needs-retest' } : null,
      history: types.filter(type => byType[type.id].total).map(type => {
        const { status, correct, wrong, latestAnswer } = byType[type.id];
        return { type: type.title, status: labels[status], correct, wrong,
          latest: streaming ? latestInStream.get(type.id) ?? latestAnswer : undefined };
      })
    };
  }

  function spaceStreamQuestions(request, preferred) {
    const { window, maxPerType, recentTypes } = request.typeSpacing;
    const candidates = new Map(request.candidates.map(item => [item.id, item]));
    const queue = [...new Set([...preferred, ...candidates.keys()])];
    const recent = [...recentTypes];
    const selected = [];
    const scheduled = new Set();
    const queuedTypes = new Map();
    if (request.afterSkip && request.current) {
      queuedTypes.set(typesById.get(bank.getQuestion(request.current).typeId).title, 1);
    }
    const fits = id => recent.filter(type => type === candidates.get(id).type).length < maxPerType;
    const compareSkips = (id, other) => {
      const first = candidates.get(id);
      const second = candidates.get(other);
      const visits = item => item.skippedType + (queuedTypes.get(item.type) ?? 0);
      return visits(first) - visits(second) || first.skippedForm - second.skippedForm;
    };
    while (selected.length < request.slots) {
      const retestIndex = queue.findIndex(id => {
        const { deferredRetestOf } = candidates.get(id);
        return deferredRetestOf && !scheduled.has(deferredRetestOf) && fits(id);
      });
      let index = retestIndex;
      if (index < 0) {
        index = request.afterSkip ? queue.reduce((best, id, index) =>
          fits(id) && (best < 0 || compareSkips(id, queue[best]) < 0) ? index : best, -1) : queue.findIndex(fits);
      }
      if (index < 0) break;
      const [id] = queue.splice(index, 1);
      const { deferredRetestOf, type } = candidates.get(id);
      if (deferredRetestOf) scheduled.add(deferredRetestOf);
      if (request.afterSkip) queuedTypes.set(type, (queuedTypes.get(type) ?? 0) + 1);
      selected.push(id);
      recent.push(type);
      if (recent.length >= window) recent.shift();
    }
    return selected;
  }

  function randomPracticeIds({ candidates, slots, typeSpacing }) {
    const queue = [...candidates];
    const recentTypes = [...typeSpacing.recentTypes];
    const visits = new Map(queue.map(item => [item.practiceForm, item.practiceVisits]));
    const typeVisits = new Map(queue.map(item => [item.type, item.practiceTypeVisits]));
    const scheduledRetests = new Set();
    const ids = [];
    const recentCount = item => recentTypes.filter(type => type === item.type).length;
    const retest = item => Number(Boolean(item.practiceRetestOf && !scheduledRetests.has(item.practiceRetestOf) &&
      recentCount(item) < typeSpacing.maxPerType));
    while (ids.length < slots && queue.length) {
      // 同一范围内优先抽练得少的问法。次数相同时先轮换题型，再按打乱后的顺序抽题。
      queue.sort((a, b) => retest(b) - retest(a) ||
        visits.get(a.practiceForm) - visits.get(b.practiceForm) ||
        typeVisits.get(a.type) - typeVisits.get(b.type) || recentCount(a) - recentCount(b));
      const item = queue.shift();
      ids.push(item.id);
      addCount(typeVisits, item.type);
      visits.set(item.practiceForm, visits.get(item.practiceForm) + 1);
      if (item.practiceRetestOf) scheduledRetests.add(item.practiceRetestOf);
      recentTypes.push(item.type);
      if (recentTypes.length >= typeSpacing.window) recentTypes.shift();
    }
    return ids;
  }

  function lowestBy(items, value) {
    const lowest = Math.min(...items.map(value));
    return items.filter(item => value(item) === lowest);
  }

  function streamPlan({ schedule, candidates, slots, typeSpacing, afterSkip }) {
    const recent = [...typeSpacing.recentTypes];
    const queuedTypes = new Map();
    const queuedForms = new Map();
    const randomTypes = new Map(schedule.randomTypes);
    const randomForms = new Map(schedule.randomForms);
    const lockedTypes = new Set(schedule.fixedQuestions.map(question => question.typeId));
    const lockedForms = new Set(schedule.fixedQuestions.map(reviewFormKey));
    const reserved = (counts, key) => counts.get(key) ?? 0;
    for (const question of schedule.unshown) {
      addCount(queuedTypes, question.typeId);
      addCount(queuedForms, reviewFormKey(question));
      if (schedule.plannedRandom.has(question.id)) {
        addCount(randomTypes, question.typeId);
        addCount(randomForms, reviewFormKey(question));
      }
    }
    const groups = new Map();
    for (const candidate of candidates) {
      const question = bank.getQuestion(candidate.id);
      const key = reviewFormKey(question);
      if (!groups.has(question.typeId)) groups.set(question.typeId, new Map());
      const forms = groups.get(question.typeId);
      if (!forms.has(key)) forms.set(key, new Map());
      forms.get(key).set(candidate.id, candidate);
    }
    // 只在同一证据档内按卷面分值选板块。无可用问法时按原策略抽取。
    function longgangPool(types) {
      const eligible = lowestBy(types, t => t.tier);
      if (eligible.length < 2 || eligible[0].tier === 1 || eligible[0].tier === 2) return types;
      // 不让已覆盖的深圳问法长期挤占其他未测问法。
      const unseen = eligible.filter(t => t.forms.some(f => f.tier === 0));
      const pool = unseen.length ? unseen : eligible;
      const buckets = sources.longgang.map(({weight, forms}) => ({
        weight, types: pool.flatMap(type => {
          const matched = lowestBy(skipCooldown(type.forms), f => f.tier)
            .filter(f => forms.has(f.key.split(':')[1]));
          return matched.length ? [{...type, forms:matched}] : [];
        })
      })).filter(b => b.types.length);
      if (!buckets.length) return pool;
      let draw = schedule.random() * buckets.reduce((total,b) => total+b.weight,0);
      return (buckets.find(b => (draw -= b.weight)<0) ?? buckets.at(-1)).types;
    }
    const chooseUniform = pool => pool[Math.floor(schedule.random() * pool.length)];
    function ranked(items) {
      return samplePriority(lowestBy(items, item => item.tier), schedule.random);
    }
    function skipCooldown(items) {
      return afterSkip ? lowestBy(items, item => item.skipped) : items;
    }
    const ids = [];
    const randomQuestions = [];
    while (ids.length < slots) {
      const exploring = (schedule.comprehensiveShown + schedule.unshown.length + ids.length + 1) % explorationInterval === 0;
      const eligible = [...groups].flatMap(([typeId, group]) => {
        if (!group.size || recent.filter(type => type === typesById.get(typeId).title).length >= typeSpacing.maxPerType) return [];
        const forms = [...group].map(([key, variants]) => {
          const items = [...variants.values()];
          const counts = schedule.forms.get(key);
          const retest = items.find(item => item.reviewUse === 'same-form');
          return { key, variants, items, retest, tier: evidenceTier(counts, lockedForms.has(key), retest, schedule.now),
            skipped: items[0].skippedForm, score: schedulingPriority(counts, reserved(queuedForms, key)), variance: schedulingVariance(counts) };
        });
        const counts = schedule.types.get(typeId);
        const tier = evidenceTier(counts, lockedTypes.has(typeId), forms.some(form => form.retest && !lockedForms.has(form.key)), schedule.now);
        const untriedForm = forms.some(form => form.tier === 0);
        return [{ typeId, group, forms, tier, skipped: forms[0].items[0].skippedType + reserved(queuedTypes, typeId),
          score: schedulingPriority(counts, reserved(queuedTypes, typeId)) + (untriedForm ? unshownFormBonus : 0),
          variance: schedulingVariance(counts) }];
      });
      if (!eligible.length) break;
      // 随机位仅按已随机抽到的次数轮换，每层等概率抽取次数最少的合规项。
      const activeTypes = skipCooldown(eligible);
      const { typeId, group, forms } = exploring ?
        chooseUniform(lowestBy(activeTypes, item => reserved(randomTypes, item.typeId))) : ranked(longgangPool(activeTypes));
      const activeForms = skipCooldown(forms);
      const form = exploring ? chooseUniform(lowestBy(activeForms, item => reserved(randomForms, item.key))) : ranked(activeForms);
      const chosen = exploring ? chooseUniform(form.items) : form.retest ?? form.items[0];
      if (exploring) {
        randomQuestions.push(chosen.id);
        addCount(randomTypes, typeId);
        addCount(randomForms, form.key);
      }
      form.variants.delete(chosen.id);
      if (!form.variants.size) group.delete(form.key);
      addCount(queuedTypes, typeId);
      addCount(queuedForms, form.key);
      lockedTypes.add(typeId);
      lockedForms.add(form.key);
      ids.push(chosen.id);
      recent.push(chosen.type);
      if (recent.length >= typeSpacing.window) recent.shift();
    }
    return { ids, randomQuestions };
  }

  function fallbackAdaptiveIds(request) {
    if (request.examIds) return request.examIds;
    if (request.randomPractice) return randomPracticeIds(request);
    if (request.coverageSlots !== undefined) {
      const selected = [];
      const types = new Set();
      const groups = new Set();
      const queue = [...request.candidates];
      function fill(count, accept) {
        while (selected.length < count) {
          const eligible = item => accept(item) && !types.has(bank.getQuestion(item.id).typeId);
          const preferred = queue.findIndex(item => eligible(item) && !groups.has(item.group));
          const index = preferred < 0 ? queue.findIndex(eligible) : preferred;
          if (index < 0) break;
          const [item] = queue.splice(index, 1);
          selected.push(item.id);
          types.add(bank.getQuestion(item.id).typeId);
          groups.add(item.group);
        }
      }
      fill(request.coverageSlots, item => item.coverage);
      fill(request.slots, () => true);
      return selected;
    }
    const ids = [...request.buffer];
    const queue = request.candidates.filter(item => !ids.includes(item.id));
    const groups = new Set(request.candidates.filter(item => ids.includes(item.id)).map(item => item.group));
    let retestScheduled = request.candidates.some(item => item.reviewUse === 'same-form' && ids.includes(item.id));
    while (ids.length < request.slots && queue.length) {
      const rank = item => Number(!groups.has(item.group)) + (request.streaming ?
        4 * Number(item.coverage) + 2 * Number(item.formCoverage) + 7 * Number(!retestScheduled && item.reviewUse === 'same-form') : 0);
      let index = 0;
      for (let i = 1; i < queue.length; i++) if (rank(queue[i]) > rank(queue[index])) index = i;
      const [item] = queue.splice(index, 1);
      ids.push(item.id);
      groups.add(item.group);
      retestScheduled ||= item.reviewUse === 'same-form';
    }
    return request.streaming ? spaceStreamQuestions(request, ids) : ids;
  }

  function localAdaptivePlan(request) {
    return request.schedule ? streamPlan(request) : { ids: fallbackAdaptiveIds(request) };
  }

  function replaceAdaptiveBuffer(round, fixed, ids, randomized = []) {
    const alreadyFixed = round.questionIds.slice(0, fixed).concat(round.deferred ?? []);
    const marks = [...(round.adaptive.randomQuestions ?? []).filter(id => alreadyFixed.includes(id)), ...randomized];
    if (marks.length) round.adaptive.randomQuestions = marks;
    else delete round.adaptive.randomQuestions;
    round.questionIds.splice(fixed, Infinity, ...ids);
  }

  function startAdaptive(history, now, options, planVersion = adaptiveBlueprint) {
    const round = { blueprint: planVersion, bankVersion: bank.bankVersion, mode: 'adaptive',
      startedAt: now, finishedAt: null, questionIds: [], current: 0, answers: {},
      adaptive: { reviewed: -1, stop: null, source: null, summary: null } };
    if (options.topic) round.adaptive.topic = options.topic;
    else if (options.exam) round.adaptive.exam = true;
    else if (planVersion !== streamBlueprint) {
      const seat = profile(history, options.seatTrials).enough;
      const target = nextSeatQuestion(seat.seatDiagnostic, seat.lastSeen, options.random);
      if (target) round.questionIds.push(target.id);
    }
    const { ids, randomQuestions } = localAdaptivePlan(adaptiveRequest(round, history, { ...options, now }));
    replaceAdaptiveBuffer(round, round.questionIds.length, ids, randomQuestions);
    return round;
  }

  function promoteDraft(draft) {
    const current = draft.questionIds[draft.current];
    const answered = [];
    const partial = [];
    for (const id of draft.questionIds) {
      if (id === current || !draft.answers[id]?.some(isFilled)) continue;
      if (grade(bank.getQuestion(id), draft.answers[id]) === 'blank') partial.push(id);
      else answered.push(id);
    }
    const questionIds = [...answered, current, ...partial];
    const retained = entries => Object.fromEntries(questionIds.filter(id => Object.hasOwn(entries, id)).map(id => [id, entries[id]]));
    return {
      ...draft, blueprint: resumedAdaptiveBlueprint, bankVersion: bank.bankVersion, mode: 'adaptive', questionIds,
      current: answered.length, answers: retained(draft.answers), activity: draft.activity && retained(draft.activity),
      adaptive: { carried: questionIds.length, reviewed: -1, stop: null, source: null, summary: null }
    };
  }

  function startStream(draft, history, { now = new Date().toISOString(), ...options } = {}) {
    if (isExamStream(draft)) {
      const adaptive = { ...draft.adaptive, reviewed: -1 };
      delete adaptive.exam;
      return { ...draft, adaptive };
    }
    if (isStream(draft)) return draft;
    if (draft) {
      const base = draft.mode === 'adaptive' ? draft : promoteDraft(draft);
      return { ...base, blueprint: streamBlueprint, bankVersion: bank.bankVersion,
        adaptive: { ...base.adaptive, reviewed: -1, stop: null, summary: null } };
    }
    return startAdaptive(history, now, options, streamBlueprint);
  }

  function startExamStream(draft, history, { random = Math.random, now = new Date().toISOString(), seatTrials = [] } = {}) {
    if (!draft) return startAdaptive(history, now, { random, seatTrials, exam: true }, streamBlueprint);
    if (isExamStream(draft)) return draft;
    const stream = startStream(draft, history, { random, now, seatTrials });
    if (topicFor(stream)) return stream;
    const migrated = { ...stream, questionIds: stream.questionIds.slice(0, adaptiveFixedLength(stream)),
      adaptive: { ...stream.adaptive, exam: true, reviewed: -1, advice: undefined } };
    delete migrated.adaptive.randomQuestions;
    const request = adaptiveRequest(migrated, history, { random, seatTrials });
    migrated.questionIds.push(...fallbackAdaptiveIds(request));
    return migrated;
  }

  function switchPractice(state, topic, { random = Math.random, now = new Date().toISOString() } = {}) {
    if ((topic && !practiceTopics.has(topic)) || draftKey(state.draft) === (topic ?? 'mixed')) return false;
    const drafts = state.practiceDrafts ??= {};
    if (state.draft) drafts[draftKey(state.draft)] = state.draft;
    const key = topic ?? 'mixed';
    state.draft = drafts[key] ?? (topic ? startAdaptive(state.history, now, { random, topic }, streamBlueprint) : null);
    delete drafts[key];
    if (!Object.keys(drafts).length) delete state.practiceDrafts;
    delete state.streamSummary;
    return true;
  }

  function archiveStream(state, now = new Date().toISOString(), options) {
    const round = state.draft;
    if (!isStream(round) || pendingReview(round)) return false;
    if (round.current < streamArchiveSize) {
      // 单个问法的变式用完后开启下一批，继续用原问法出题。
      if (!topicFor(round) || !round.current || round.current !== round.questionIds.length ||
          adaptiveRequest(round, state.history, { seatTrials: state.seatReview?.history, ...options }).candidates.length) return false;
    }
    function segment(ids, start, finishedAt, current, adaptive, deferred) {
      const retained = ids.concat(deferred ?? []);
      const retain = entries => Object.fromEntries(retained.filter(id => Object.hasOwn(entries, id)).map(id => [id, entries[id]]));
      const randomQuestions = round.adaptive.randomQuestions?.filter(id => retained.includes(id));
      if (randomQuestions?.length) adaptive.randomQuestions = randomQuestions;
      else delete adaptive.randomQuestions;
      return { ...round, startedAt: start, finishedAt, current, questionIds: ids, deferred, answers: retain(round.answers),
        activity: round.activity && retain(round.activity), adaptive };
    }
    const carried = round.adaptive.carried ?? 0;
    const confirmed = round.questionIds.slice(0, round.current);
    const queued = round.questionIds.slice(round.current);
    state.history.push(segment(confirmed, round.startedAt, now, confirmed.length, {
      ...round.adaptive, carried: undefined, reviewed: confirmed.length, advice: undefined, undoSkip: undefined
    }));
    state.draft = segment(queued, now, null, 0, {
      carried: Math.max(0, carried - round.current) || undefined, reviewed: -1, stop: null, summary: null,
      source: round.adaptive.source, advice: round.adaptive.advice,
      ...(isExamStream(round) ? { exam: true } : {}),
      ...(round.adaptive.undoSkip ? { undoSkip: true } : {}),
      ...(topicFor(round) ? { topic: round.adaptive.topic } : {})
    }, round.deferred);
    const recommendation = round.adaptive.recommendation;
    if (queued.includes(recommendation?.id)) state.draft.adaptive.recommendation = recommendation;
    return true;
  }

  function previousPractice(state) {
    const round = state.draft?.current ? state.draft : state.history.at(-1);
    const id = round?.questionIds[round.current - 1];
    if (!id) return null;
    const records = round.adaptive;
    return { id, retest: [records?.seatReview, records?.questionReview].some(review => review?.history.some(trial => trial.questionId === id)) };
  }

  const meaning = question => JSON.stringify([question.prompt, question.diagram, question.fields.map(field => field.expected)]);

  function reviewFormKey(question) {
    const form = bank.describeForm(question);
    if (form) return `${question.typeId}:${form.form}`;
  }

  function isRetestVariant(previous, question) {
    if (!previous || previous.id === question.id || reviewFormKey(previous) !== reviewFormKey(question)) return false;
    const seat = bank.seating.scenarioFor(previous);
    if (seat) return bank.seating.numberKey(seat) !== bank.seating.numberKey(bank.seating.scenarioFor(question));
    return question.reviewVariant === previous.reviewVariant && meaning(question) !== meaning(previous) && (!difference.supports(previous) ||
      (question.parameters[2] === previous.parameters[2] &&
        question.fields.every((field, index) => field.expected !== previous.fields[index].expected)));
  }

  function pendingStreamRetests(round, history) {
    const pending = new Map();
    // 只由已提交的独立作答和已完成的复盘更新待复测，归档和穿插题不会丢掉它。
    for (const batch of [...history, round].filter(isStream)) {
      const reviews = questionReviews(batch);
      for (const id of batch.questionIds.slice(0, batch.current)) {
        const question = bank.getQuestion(id);
        const key = reviewFormKey(question);
        if (!key) continue;
        const finding = reviews.get(id)?.review;
        if (finding) pending.set(key, { question, finding });
        else if (isRetestVariant(pending.get(key)?.question, question) && grade(question, batch.answers[id]) !== 'blank') {
          pending.delete(key);
        }
      }
    }
    return pending;
  }

  function isReviewRetest(state, question) {
    const prior = pendingStreamRetests(state.draft, state.history).get(reviewFormKey(question));
    return isRetestVariant(prior?.question, question);
  }

  function generateForm(type, variant, { random, seen = [], exclude = [], previous, focus }) {
    if (variant.seat) {
      const options = { relation: variant.relation, seen, exclude, random };
      const targeted = focus && bank.seating.generate(variant.seat, { ...options, focus });
      // 部分错因会指定不同的座位关系，同问法复测仍须保留原关系。
      return targeted && bank.describeForm(targeted)?.form === variant.form ? targeted : bank.seating.generate(variant.seat, options);
    }
    const accept = previous && (question => isRetestVariant(previous, question));
    return bank.variants.generate(type, { form: variant.form, random, seen, exclude, accept });
  }

  function scheduleReviewRetest(state, trial, { random = Math.random, ...options } = {}) {
    const round = state.draft;
    if (!isStream(round) || pendingReview(round) || round.questionIds[round.current - 1] !== trial.questionId ||
        (round.adaptive.carried ?? 0) > round.current ||
        round.questionIds.slice(round.current).some(id => Object.hasOwn(round.answers, id))) return false;
    const previous = bank.getQuestion(trial.questionId);
    if (!topicFor(round) && !isExamStream(round)) {
      const queued = new Set(round.questionIds.slice(round.current));
      if (state.practiceJournal?.events.some(event => event.scope === 'comprehensive' && event.batch === round.startedAt &&
          event.action === 'question' && queued.has(event.question))) return false;
      const draft = { ...round, questionIds: round.questionIds.slice(0, round.current) };
      const { ids, randomQuestions } = localAdaptivePlan(adaptiveRequest(draft, state.history, {
        practiceJournal: state.practiceJournal, practiceDrafts: state.practiceDrafts,
        seatTrials: state.seatReview?.history, ...options, random
      }));
      replaceAdaptiveBuffer(round, round.current, ids, randomQuestions);
      round.adaptive.source = 'local';
      return Boolean(ids.length && isRetestVariant(previous, bank.getQuestion(ids[0])));
    }
    const variant = bank.describeForm(previous);
    const recent = [...state.history.flatMap(batch => batch.questionIds.slice(0, batch.current)),
      ...round.questionIds.slice(0, round.current)].slice(1 - streamTypeWindow);
    if (!variant || recent.filter(id => bank.getQuestion(id).typeId === previous.typeId).length >= practiceTypeLimit(topicFor(round))) return false;
    const seen = state.history.flatMap(batch => batch.questionIds.map(bank.getQuestion));
    const exclude = round.questionIds.slice(0, round.current).concat(round.deferred ?? []).map(bank.getQuestion);
    const next = generateForm(previous.typeId, variant, { random, previous, seen, exclude });
    if (!next) return false;
    round.questionIds.splice(round.current, Infinity, next.id);
    round.adaptive.source = 'local';
    return true;
  }

  function recentPracticeEvidence(rounds, limit = 16) {
    const recent = [];
    for (let index = rounds.length - 1; index >= 0 && recent.length < limit; index--) {
      const round = rounds[index];
      const ids = round.mode === 'adaptive' ? round.questionIds.slice(0, round.current) : round.questionIds;
      const reviews = questionReviews(round);
      for (let pos = ids.length - 1; pos >= 0 && recent.length < limit; pos--) {
        const id = ids[pos];
        const question = bank.getQuestion(id);
        const answer = round.answers[id];
        const review = reviews.get(id);
        const status = review?.trigger === 'help' ? 'help' : grade(question, answer);
        if (status !== 'blank') recent.push({ ...describeQuestion(id), status, ...review,
          fields: question.fields.map(({ label, expected }, fieldIndex) => ({ label, expected, answer: answer[fieldIndex] })) });
      }
    }
    return recent.reverse();
  }

  function practiceContext(state) {
    const drafts = [...Object.values(state.practiceDrafts ?? {}), state.draft].filter(Boolean);
    const rounds = [...state.history, ...drafts.flatMap(draft => {
      const questionIds = draft.mode === 'adaptive' ? draft.questionIds.slice(0, draft.current) : draft.questionIds;
      return questionIds.length ? [{ ...draft, questionIds, finishedAt: new Date().toISOString() }] : [];
    })];
    const distribution = typeCounts(emptyCounts, bank.streamTypes);
    const total = emptyCounts();
    for (const round of rounds) {
      for (const id of round.questionIds) {
        const question = bank.getQuestion(id);
        const status = grade(question, round.answers[id]);
        if (status === 'blank') continue;
        for (const row of [distribution[question.typeId], total]) {
          row[status]++;
          row.total++;
        }
      }
    }
    const counts = confirmedForms(rounds, []);
    const forms = typeCounts(type => bank.formsFor(type.id).map(variant => ({ ...variant,
      counts: counts.get(`${type.id}:${variant.form}`) ?? emptyCounts() })), bank.streamTypes);
    return { rounds, distribution, total, forms, recent: recentPracticeEvidence(rounds) };
  }

  function formMastery(samples, assisted) {
    const size = samples?.size ?? 0;
    if (!size) return assisted ? '待独立验证' : '未测';
    if (size < 5) return '样本较少';
    // 95% Wilson 区间用于判定状态，页面显示原始作答次数。
    const target = 0.8;
    const z = 1.96;
    const squared = z * z;
    const correct = [...samples.values()].filter(sample => sample.status === 'correct').length;
    const proportion = correct / size;
    const center = proportion + squared / (2 * size);
    const halfWidth = z * Math.sqrt((proportion * (1 - proportion) + squared / (4 * size)) / size);
    const boundary = target * (1 + squared / size);
    if (center - halfWidth >= boundary) return '完全掌握';
    if (center + halfWidth < boundary) return '需要加强';
    return '继续验证';
  }

  function practiceMastery(state) {
    const drafts = [...Object.values(state.practiceDrafts ?? {}), state.draft].filter(Boolean);
    const rounds = [...state.history, ...drafts];
    const assistedTypes = new Set();
    const assistedForms = new Set();
    for (const round of rounds) {
      const trials = [...(round.adaptive?.questionReview?.history ?? []), ...(round.adaptive?.seatReview?.history ?? [])];
      for (const trial of trials) {
        if (trial.trigger !== 'help') continue;
        const corrected = trial.coaching?.done ? trial.coaching.result.correct :
          trial.finding?.corrected ?? trial.attempts.findLast(item => item.stepId === 'retry')?.correct.every(Boolean);
        if (!corrected) continue;
        const question = bank.getQuestion(trial.questionId);
        assistedTypes.add(question.typeId);
        assistedForms.add(reviewFormKey(question));
      }
    }
    const seen = new Map();
    const observe = (question, status, at) => {
      const key = reviewFormKey(question);
      if (!key) return;
      if (!seen.has(key)) seen.set(key, new Map());
      const samples = seen.get(key);
      const seat = bank.seating.scenarioFor(question);
      const instance = seat ? bank.seating.numberKey(seat) : meaning(question);
      // 重做同一题保留原始计数，掌握度取该题最近一次独立作答。
      if ((samples.get(instance)?.at ?? -Infinity) <= at) samples.set(instance, { status, at });
    };
    const { types, forms } = streamSchedule(null, rounds, state.practiceJournal, { observe });
    const raw = (counts = noScheduleEvidence) => ({ shown: counts.shown, attempted: counts.attempted, correct: counts.correct });
    return typeCounts(type => {
      const counts = raw(types.get(type.id));
      const byForm = Object.fromEntries(bank.formsFor(type.id).map(({ form }) => {
        const key = `${type.id}:${form}`;
        const samples = seen.get(key);
        return [form, { ...raw(forms.get(key)), sampleSize: samples?.size ?? 0, status: formMastery(samples, assistedForms.has(key)) }];
      }));
      const states = Object.values(byForm).map(item => item.status);
      const status = !counts.attempted ? formMastery(undefined, assistedTypes.has(type.id)) :
        states.includes('需要加强') ? '需要加强' : states.some(item => item === '未测' || item === '待独立验证') ? '问法待补' :
          states.includes('样本较少') ? '样本较少' :
          states.includes('继续验证') ? '继续验证' : '完全掌握';
      return { ...counts, status, forms: byForm };
    }, bank.streamTypes);
  }

  function refillAdaptive(round, history, options) {
    if (round.adaptive.stop || pendingReview(round)) return false;
    const hasCurrent = round.current !== round.questionIds.length;
    if (hasCurrent && !(isStream(round) && options?.repairBuffer && !topicFor(round))) return false;
    const request = adaptiveRequest(round, history, options);
    const plan = hasCurrent && !isExamStream(round) ? { ...request, slots: request.buffer.length } : request;
    const { ids, randomQuestions } = localAdaptivePlan(plan);
    const sameIds = ids.length === request.buffer.length && ids.every((id, index) => id === request.buffer[index]);
    if (sameIds && ids.every(id => Boolean(randomQuestions?.includes(id)) === Boolean(round.adaptive.randomQuestions?.includes(id)))) return false;
    replaceAdaptiveBuffer(round, adaptiveFixedLength(round), ids, randomQuestions);
    if (isStream(round)) round.bankVersion = bank.bankVersion;
    round.adaptive.source = 'local';
    return true;
  }

  function adaptivePlanRejections(round, request, result) {
    if (!isRecord(result)) return [{ rule: 'missing_decision' }];
    const { action, ids } = result;
    const rejections = [];
    const actions = request.streaming ? ['continue', 'pause'] : ['continue', 'stop'];
    if (!actions.includes(action)) rejections.push({ rule: 'invalid_action', allowed: actions });
    if (!Array.isArray(ids)) return [...rejections, { rule: 'ids_not_array' }];

    const allowed = new Map(request.candidates.map(item => [item.id, item]));
    const seen = new Set();
    const duplicatePositions = [];
    const outsidePositions = [];
    for (const [index, id] of ids.entries()) {
      if (seen.has(id)) duplicatePositions.push(index + 1);
      if (!allowed.has(id)) outsidePositions.push(index + 1);
      seen.add(id);
    }
    if (duplicatePositions.length) rejections.push({ rule: 'duplicate_question', positions: duplicatePositions });
    if (outsidePositions.length) rejections.push({ rule: 'question_outside_candidates', positions: outsidePositions });

    if (action === 'stop' && !request.streaming) {
      if (ids.length) rejections.push({ rule: 'wrong_question_count', required: 0, actual: ids.length });
      if (!request.canStop) {
        const pending = Math.max(0, (round.adaptive.carried ?? 0) - round.current - 1);
        if (request.coverageRemaining > 0) rejections.push({ rule: 'coverage_pending', remaining: request.coverageRemaining });
        if (pending) rejections.push({ rule: 'saved_questions_pending', remaining: pending });
        if (!request.coverageRemaining && !pending) rejections.push({ rule: 'stop_not_allowed', answered: request.answers.length });
      }
      return rejections;
    }
    if (!actions.includes(action)) return rejections;
    if (ids.length !== request.slots) rejections.push({ rule: 'wrong_question_count', required: request.slots, actual: ids.length });
    if (request.coverageSlots === undefined) return rejections;

    const questionsByType = new Map();
    const coverage = new Map();
    for (const id of seen) {
      const candidate = allowed.get(id);
      if (!candidate) continue;
      const { typeId } = bank.getQuestion(id);
      if (!questionsByType.has(typeId)) questionsByType.set(typeId, []);
      questionsByType.get(typeId).push(id);
      if (candidate.coverage) coverage.set(typeId, id);
    }
    const duplicates = [...questionsByType.values()].filter(ids => ids.length > 1);
    if (duplicates.length) rejections.push({ rule: 'duplicate_question_type', groups: duplicates });
    if (coverage.size < request.coverageSlots) {
      rejections.push({ rule: 'insufficient_coverage', required: request.coverageSlots, actual: coverage.size, coverageIds: [...coverage.values()] });
    }
    return rejections;
  }

  function applyAdaptivePlan(round, request, result, onRejected) {
    const progress = round.adaptive;
    const exam = isExamStream(round);
    if (progress.stop || pendingReview(round) || round.current !== request.answers.length ||
        (round.questionIds[round.current] ?? null) !== request.current || progress.reviewed >= round.current ||
        (exam && !request.examIds)) return false;
    const rejections = exam ? [] : adaptivePlanRejections(round, request, result);
    const accepted = !exam && rejections.length === 0;
    const next = accepted ? { ids: request.streaming ? spaceStreamQuestions(request, result.ids) : result.ids } : localAdaptivePlan(request);
    replaceAdaptiveBuffer(round, adaptiveFixedLength(round), next.ids, next.randomQuestions);
    if (request.streaming) round.bankVersion = bank.bankVersion;
    progress.reviewed = round.current;
    progress.source = accepted ? 'agent' : 'local';
    if (accepted && result.action === 'stop') progress.stop = 'agent';
    if (accepted && request.streaming) {
      const reason = typeof result.reason === 'string' ? result.reason.trim().slice(0, 280) : '';
      progress.advice = result.action === 'pause' ? (reason || '下次可以从当前题接着做。') : undefined;
    }
    if (!accepted) onRejected?.(rejections);
    return true;
  }

  function applyRecommendation(round, request, id) {
    if (!isStream(round) || isExamStream(round) || pendingReview(round) || round.current !== request.answers.length ||
        round.questionIds[round.current] !== request.current || !request.slots) return false;
    const candidate = request.candidates.find(item => item.id === id);
    const fixed = adaptiveFixedLength(round);
    if (fixed !== round.current + 1 || !candidate || (round.questionIds.includes(id) && round.questionIds.indexOf(id) < fixed) ||
        round.deferred?.includes(id) || round.questionIds.slice(fixed).some(queued => Object.hasOwn(round.answers, queued))) return false;
    if (candidate.reviewUse !== 'same-form') {
      if (!candidate.coverage && request.candidates.some(item => item.coverage)) return false;
      if (!candidate.coverage && !candidate.formCoverage && request.candidates.some(item => item.formCoverage)) return false;
    }
    const next = spaceStreamQuestions(request, [id, ...round.questionIds.slice(fixed)]);
    if (next[0] !== id) return false;
    replaceAdaptiveBuffer(round, fixed, next);
    round.adaptive.source = 'agent';
    return true;
  }

  function confirmAdaptive(round) {
    const id = round.questionIds[round.current];
    if (!id || pendingReview(round)) return false;
    const question = bank.getQuestion(id);
    const status = grade(question, round.answers[id]);
    if (status === 'blank') return false;
    delete round.adaptive.undoSkip;
    if (question.scenario && status === 'wrong') {
      const review = round.adaptive.seatReview ??= seatReview.empty();
      review.current = seatReview.startForQuestion(id, round.answers[id][0]);
    } else if (isStream(round) && status === 'wrong') {
      const review = round.adaptive.questionReview ??= questionReview.empty();
      review.current = questionReview.startForQuestion(id, round.answers[id]);
    }
    round.current++;
    if (!isStream(round) && round.current === adaptiveLimitFor(round) && !round.adaptive.stop) round.adaptive.stop = 'limit';
    return true;
  }

  function deferQuestion(round) {
    if (!isStream(round) || pendingReview(round)) return false;
    const id = round.questionIds[round.current];
    if (!id) return false;
    (round.deferred ??= []).push(id);
    round.questionIds.splice(round.current, 1);
    if (round.current < (round.adaptive.carried ?? 0)) {
      const carried = round.adaptive.carried - 1;
      round.adaptive.carried = carried || undefined;
    }
    round.adaptive.reviewed = round.current - 1;
    round.adaptive.undoSkip = true;
    return true;
  }

  function canUndoSkip(round) {
    return Boolean(isStream(round) && round.adaptive.undoSkip && round.deferred?.length && !pendingReview(round));
  }

  function undoSkip(round) {
    if (!canUndoSkip(round)) return false;
    const fixed = adaptiveFixedLength(round);
    round.questionIds.splice(round.current, 0, round.deferred.pop());
    if (!round.deferred.length) delete round.deferred;
    // 保留已经显示的下一题和草稿，避免后台出题重新排列它们。
    round.adaptive.carried = fixed + 1;
    round.adaptive.reviewed = round.current - 1;
    delete round.adaptive.undoSkip;
    return true;
  }

  function requestReview(round) {
    if (!isStream(round) || pendingReview(round)) return false;
    const id = round.questionIds[round.current];
    if (!id) return false;
    const question = bank.getQuestion(id);
    const blank = emptyAnswers(question);
    const draft = round.answers[id] ?? blank;
    delete round.adaptive.undoSkip;
    if (question.scenario) {
      const records = round.adaptive.seatReview ??= seatReview.empty();
      records.current = seatReview.startForQuestion(id, draft[0], undefined, 'help');
    } else {
      const records = round.adaptive.questionReview ??= questionReview.empty();
      records.current = questionReview.startForQuestion(id, draft, undefined, 'help');
    }
    round.answers[id] = blank;
    round.current++;
    return true;
  }

  function returnFromHelp(round) {
    if (!isStream(round)) return false;
    const records = pendingReview(round);
    const trial = records?.current;
    const index = round.current - 1;
    if (trial?.trigger !== 'help' || trial.questionId !== round.questionIds[index]) return false;
    round.answers[trial.questionId] = records === round.adaptive.seatReview ? [trial.original] : [...trial.original];
    records.current = null;
    round.current = index;
    round.adaptive.reviewed = Math.min(round.adaptive.reviewed, index);
    return true;
  }

  function validAdaptiveSummary(summary, ids) {
    const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
    return text(summary?.overview, 500) && Array.isArray(summary.findings) && summary.findings.length <= 4 &&
      summary.findings.every(item => Array.isArray(item?.ids) && item.ids.length > 0 && item.ids.length <= ids.length &&
        new Set(item.ids).size === item.ids.length && item.ids.every(id => ids.includes(id)) &&
        text(item.observation, 300) && text(item.practice, 300));
  }

  function finishAdaptive(state, summary, now = new Date().toISOString()) {
    const round = state.draft;
    if (!round?.adaptive?.stop || pendingReview(round) || round.current !== round.questionIds.length) return null;
    const ids = round.questionIds;
    const evidence = adaptiveEvidence(round);
    const correct = evidence.filter(item => item.status === 'correct').length;
    const note = correct === ids.length ? '可以换不同问法多测几题。' : '可以从答错的题型开始复测。';
    round.adaptive.summary = validAdaptiveSummary(summary, ids)
      ? { source: 'agent', overview: summary.overview, findings: summary.findings.map(({ ids, observation, practice }) => ({ ids, observation, practice })) }
      : { source: 'local', overview: `本次答了 ${ids.length} 道题，答对 ${correct} 道。${note}`, findings: [] };
    return submit(state, now);
  }

  function submit(state, now = new Date().toISOString()) {
    const round = state.draft;
    if (!round || (round.mode === 'adaptive' && !round.adaptive.summary) ||
        summarize(round).total.blank === round.questionIds.length) return null;
    const index = state.history.length;
    state.history.push({ ...round, finishedAt: now });
    state.draft = null;
    return index;
  }

  function validTimestamp(value) {
    return typeof value === 'string' && Number.isFinite(Date.parse(value));
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  const activityKeys = ['visits', 'skips', 'changes'];

  function recordActivity(round, id, field) {
    round.activity ??= {};
    round.activity[id] ??= { visits: 0, skips: 0, changes: 0 };
    round.activity[id][field]++;
  }

  function recordProbe(round, id, answer, now = new Date().toISOString()) {
    const question = bank.getQuestion(id);
    if (!round.finishedAt || !round.questionIds.includes(id) || round.probes?.[id] || !question?.probe ||
        grade(question, round.answers[id]) !== 'wrong' || !validProbeAnswer(question.probe, answer)) return false;
    round.probes ??= {};
    round.probes[id] = { answer: answer.trim(), submittedAt: now };
    return true;
  }

  function validProbeAnswer(probe, answer) {
    return isFilled(answer) && validAnswer(probe, answer) && /^\d+$/.test(answer.trim().normalize('NFKC'));
  }

  const probeStatus = (question, attempt) => answerMatches(question.probe, attempt.answer) ? 'correct' : 'wrong';

  function validCoverage(round) {
    const counts = new Map();
    for (const id of round.questionIds) {
      const { typeId, transfer } = bank.getQuestion(id);
      if (!fixedTypeIds.has(typeId)) return false;
      const row = counts.get(typeId) ?? { direct: 0, transfer: 0 };
      row[transfer ? 'transfer' : 'direct']++;
      counts.set(typeId, row);
    }
    const blank = { direct: 0, transfer: 0 };
    if (round.blueprint === undefined) {
      const allowed = { full: [2], review: [1, 2, 3], focus: [0, 2, 3] }[round.mode];
      return bank.types.every(type => {
        const row = counts.get(type.id) ?? blank;
        return row.transfer === 0 && allowed.includes(row.direct);
      });
    }
    if (round.blueprint !== blueprint || !knownBankVersion(round.bankVersion)) return false;
    return bank.types.every(type => {
      const quota = defaultQuota(type.id);
      const row = counts.get(type.id) ?? blank;
      const matches = ({ direct, transfer }) => row.direct === direct && row.transfer === transfer;
      if (matches(quota)) return true;
      if (round.mode === 'full') return false;
      return matches(masteredQuota(round.mode, quota.transfer)) ||
        matches({ ...quota, direct: quota.direct + 1 }) ||
        (quota.transfer > 0 && matches({ ...quota, transfer: quota.transfer + 1 }));
    });
  }

  function validAdaptive(round, completed) {
    const { adaptive, current, questionIds, answers } = round;
    const streaming = isStream(round);
    const protectedCoverage = hasProtectedCoverage(round);
    if (!streaming && questionIds.some(id => !fixedTypeIds.has(bank.getQuestion(id).typeId))) return false;
    if ((!streaming && !protectedCoverage && round.blueprint !== legacyAdaptiveBlueprint) || !knownBankVersion(round.bankVersion) || !isRecord(adaptive)) return false;
    if (adaptive.exam !== undefined && (adaptive.exam !== true || !streaming || adaptive.topic !== undefined)) return false;
    if (adaptive.randomQuestions !== undefined) {
      const { randomQuestions } = adaptive;
      const tracked = new Set(questionIds.concat(round.deferred ?? []));
      if (!streaming || adaptive.exam || adaptive.topic !== undefined || !Array.isArray(randomQuestions) ||
          !randomQuestions.length || new Set(randomQuestions).size !== randomQuestions.length ||
          randomQuestions.some(id => !tracked.has(id))) return false;
    }
    if (adaptive.topic !== undefined) {
      const topic = topicFor(round);
      if (!streaming || !topic || questionIds.concat(round.deferred ?? []).some(id => {
        const question = bank.getQuestion(id);
        return !allowedPracticeType(topic, question.typeId) || !allowedForm(topic, bank.describeForm(question)?.form);
      })) return false;
    }
    const resumed = round.blueprint === resumedAdaptiveBlueprint;
    const { carried } = adaptive;
    if (resumed || carried !== undefined) {
      if ((!resumed && !streaming) || !Number.isInteger(carried) || carried < 1 || carried > questionIds.length) return false;
    }
    if (adaptive.advice !== undefined && (!streaming || typeof adaptive.advice !== 'string' || !adaptive.advice.trim() || adaptive.advice.length > 280)) return false;
    if (adaptive.undoSkip !== undefined && (adaptive.undoSkip !== true || !canUndoSkip(round))) return false;
    const limit = adaptiveLimitFor(round);
    if ((!streaming && questionIds.length > limit) || questionIds.length - adaptiveFixedLength(round) > adaptiveBuffer ||
        !Number.isInteger(adaptive.reviewed) || adaptive.reviewed < -1 || adaptive.reviewed > current ||
        ![null, 'agent', 'local'].includes(adaptive.source) || ![null, 'agent', 'limit'].includes(adaptive.stop) ||
        (adaptive.stop && questionIds.length - current > 1) ||
        (adaptive.stop === 'limit' && current !== limit)) return false;
    const carriedByType = carriedCounts(round);
    if (protectedCoverage && ([...adaptiveTypeCounts(questionIds)].some(([type, count]) => count > Math.max(2, carriedByType.get(type) ?? 0)) ||
        (adaptive.stop && adaptiveTypeCounts(questionIds.slice(0, current)).size !== bank.types.length))) return false;
    if (questionIds.slice(adaptiveFixedLength(round)).some(id => Object.hasOwn(answers, id))) return false;
    const helpIds = new Set();
    const answeredIds = new Set(questionIds.slice(0, current));
    const validHelp = id => {
      if (!streaming || !answers[id]?.every(value => value === '')) return false;
      helpIds.add(id);
      return true;
    };
    const review = adaptive.seatReview;
    if (review !== undefined) {
      if (!seatReview.validData(review) || (review.current && (completed || review.current.questionId !== questionIds[current - 1]))) return false;
      const trials = review.current ? [...review.history, review.current] : review.history;
      if (new Set(trials.map(trial => trial.questionId)).size !== trials.length || trials.some(trial => {
        const id = trial.questionId;
        if (!bank.getQuestion(id)?.scenario || !answeredIds.has(id)) return true;
        if (trial.trigger === 'help') return !validHelp(id);
        return trial.original !== answers[id]?.[0] || grade(bank.getQuestion(id), answers[id]) !== 'wrong';
      })) return false;
    }
    const general = adaptive.questionReview;
    if (general !== undefined) {
      if (!streaming || !questionReview.validData(general) ||
          (general.current && (completed || review?.current || general.current.questionId !== questionIds[current - 1]))) return false;
      const trials = general.current ? [...general.history, general.current] : general.history;
      if (new Set(trials.map(trial => trial.questionId)).size !== trials.length || trials.some(trial => {
        const id = trial.questionId;
        if (!answeredIds.has(id) || !Array.isArray(answers[id])) return true;
        if (trial.trigger === 'help') return !validHelp(id);
        return trial.original.some((value, index) => value !== answers[id][index]);
      })) return false;
    }
    if ([...answeredIds].some(id => !helpIds.has(id) && grade(bank.getQuestion(id), answers[id]) === 'blank')) return false;
    if (streaming) return adaptive.stop === null && adaptive.summary === null && (!completed || current === questionIds.length);
    if (!completed) return adaptive.summary === null;
    return current === questionIds.length && Boolean(adaptive.stop) && ['agent', 'local'].includes(adaptive.summary?.source) &&
      validAdaptiveSummary(adaptive.summary, questionIds);
  }


  function validRound(round, completed) {
    if (!isRecord(round) || !validMode(round.mode) || !validTimestamp(round.startedAt)) return false;
    if (completed ? !validTimestamp(round.finishedAt) : round.finishedAt !== null) return false;
    if (round.deferred !== undefined && (completed || !isStream(round) || !Array.isArray(round.deferred) ||
        !round.deferred.length)) return false;
    const carried = isStream(round) ? round.adaptive?.carried ?? 0 : 0;
    if (!Array.isArray(round.questionIds) || round.questionIds.length > bank.types.length * 4 + carried) return false;
    const ids = round.questionIds.concat(round.deferred ?? []);
    const knownIds = new Set(ids);
    if (!ids.length || knownIds.size !== ids.length || !ids.every(bank.getQuestion)) return false;
    const adaptive = round.mode === 'adaptive';
    if (!Number.isInteger(round.current) || round.current < 0 || round.current > round.questionIds.length ||
        (!adaptive && (round.current === round.questionIds.length || !validCoverage(round)))) return false;
    if (!isRecord(round.answers) || Object.keys(round.answers).length > knownIds.size) return false;
    for (const [id, values] of Object.entries(round.answers)) {
      if (!knownIds.has(id) || !Array.isArray(values)) return false;
      const fields = bank.getQuestion(id).fields;
      if (values.length !== fields.length || !values.every((value, index) => validAnswer(fields[index], value))) return false;
    }
    if (adaptive && !validAdaptive(round, completed)) return false;
    if (round.activity !== undefined && (!isRecord(round.activity) ||
        !Object.entries(round.activity).every(([id, row]) => knownIds.has(id) &&
          isRecord(row) && activityKeys.every(key => Number.isSafeInteger(row[key]) && row[key] >= 0)))) return false;
    if (round.probes !== undefined && (!completed || !isRecord(round.probes) ||
        !Object.entries(round.probes).every(([id, attempt]) => {
          const question = bank.getQuestion(id);
          return round.questionIds.includes(id) && question?.probe && isRecord(attempt) && validTimestamp(attempt.submittedAt) &&
            grade(question, round.answers[id]) === 'wrong' && validProbeAnswer(question.probe, attempt.answer);
        }))) return false;
    return !completed || isStream(round) || summarize(round).total.blank < round.questionIds.length;
  }

  function validAnswer(field, value) {
    return typeof value === 'string' && (field.options ? value === '' || field.options.includes(value) : value.length <= 3);
  }

  function validData(state) {
    return isRecord(state) && Array.isArray(state.history) && state.history.every(round => validRound(round, true)) &&
      (state.draft === null || validRound(state.draft, false)) &&
      (state.practiceDrafts === undefined || (isRecord(state.practiceDrafts) &&
        Object.entries(state.practiceDrafts).every(([key, draft]) =>
          validRound(draft, false) && key === draftKey(draft) && key !== draftKey(state.draft)))) &&
      (state.seatReview === undefined || seatReview.validData(state.seatReview)) &&
      (state.practiceJournal === undefined || journal.valid(state.practiceJournal)) &&
      (state.streamSummary === undefined || validStreamSummary(state.streamSummary));
  }

  function validStreamSummary(summary) {
    const text = (value, limit) => typeof value === 'string' && Boolean(value.trim()) && value.length <= limit;
    return Number.isSafeInteger(summary?.count) && summary.count > 0 && text(summary.overview, 500) &&
      Array.isArray(summary.findings) && summary.findings.length <= 3 &&
      summary.findings.every(item => text(item?.observation, 120) && text(item?.practice, 120));
  }

  return Object.freeze({ modes, labels, minimumMastery, adaptiveLimit, emptyState, emptyAnswers, grade, summarize,
    profile, plan, seatDiagnostic, startRound, promoteDraft, submit, validData, validTimestamp, validAnswer, recordActivity, recordProbe, probeStatus,
    adaptiveRequest, adaptiveEvidence, applyAdaptivePlan, applyRecommendation, refreshBuffer, refillAdaptive, confirmAdaptive, finishAdaptive,
    isStream, isExamStream, startStream, startExamStream, switchPractice, practiceCatalog, practiceSections, practiceTopic, topicFor,
    archiveStream, practiceContext, practiceMastery,
    pendingReview, requestReview, returnFromHelp, deferQuestion, canUndoSkip, undoSkip,
    previousPractice, isReviewRetest, scheduleReviewRetest, adaptiveTemperature });
});
