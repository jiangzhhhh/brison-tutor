((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-assessment-bank.js'), require('./math-seat-review.js'));
  } else {
    root.MathAssessment = factory(root.MathAssessmentBank, root.MathSeatReview);
  }
})(globalThis, (bank, seatReview) => {
  'use strict';

  const modes = Object.freeze({ full: '完整摸底', review: '重点复测 · 少出已掌握题', focus: '重点复测 · 跳过已掌握题', adaptive: '智能测验' });
  const labels = Object.freeze({ new: '未测', weak: '优先复测', pending: '继续观察', mastered: '已掌握' });
  const minimumMastery = 4;
  const blueprint = 'transfer-1';
  const adaptiveBlueprint = 'adaptive-1';
  const adaptiveBuffer = 3;
  const adaptiveLimit = 24;
  const typesById = new Map(bank.types.map(type => [type.id, type]));
  const extraDirect = new Set(['borrow', 'comparison', 'equal-total', 'equal-share', 'equal-groups',
    'length-unit', 'length-convert', 'angle', 'clock', 'arrangement']);
  const transferQuotas = {
    'missing-factor': 1, order: 1, array: 1, 'given-difference': 1, 'equal-total': 1, 'two-step': 1,
    'buy-together': 1, enough: 2, 'unit-price': 1, ruler: 1, segments: 1, intervals: 1, clock: 1, elapsed: 1,
    arrangement: 2, view: 1
  };
  const emptyState = () => ({ draft: null, history: [] });
  const emptyCounts = () => ({ correct: 0, wrong: 0, blank: 0, total: 0 });
  const typeCounts = build => Object.fromEntries(bank.types.map(type => [type.id, build(type)]));
  const emptyAnswers = question => question.fields.map(() => '');
  const isFilled = raw => typeof raw === 'string' && raw.trim() !== '';
  const validMode = mode => Object.hasOwn(modes, mode);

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
    const distribution = typeCounts(emptyCounts);
    const total = emptyCounts();
    const tiers = { direct: emptyCounts(), transfer: emptyCounts() };
    const typeTiers = typeCounts(() => ({ direct: emptyCounts(), transfer: emptyCounts() }));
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

  function pendingSeatRetest(history, seatTrials) {
    const trial = seatTrials.at(-1);
    if (!trial || trial.finding.code === 'original-correct') return null;

    const reviewedAt = Date.parse(trial.finishedAt);
    for (let index = history.length - 1; index >= 0; index--) {
      const round = history[index];
      if (Date.parse(round.startedAt) < reviewedAt) continue;
      const grades = round.questionIds
        .filter(id => id !== trial.questionId && bank.getQuestion(id).diagram?.kind === 'seating')
        .map(id => grade(bank.getQuestion(id), round.answers[id]))
        .filter(status => status !== 'blank');
      if (grades.length) return grades.every(status => status === 'correct') ? null : trial.questionId;
    }
    return trial.questionId;
  }

  function profile(history, seatTrials = []) {
    const byType = typeCounts(() => ({ ...emptyCounts(), recent: new Map(), lastSeen: new Map(), directCorrect: 0 }));
    for (const [roundIndex, round] of history.entries()) {
      for (const id of round.questionIds) {
        const question = bank.getQuestion(id);
        const row = byType[question.typeId];
        const status = grade(question, round.answers[id]);
        row.total++;
        row[status]++;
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
    byType.enough.seatRetest = pendingSeatRetest(history, seatTrials);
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

  function startRound(mode, history, { random = Math.random, now = new Date().toISOString(), seatTrials = [] } = {}) {
    if (!validMode(mode)) return null;
    if (mode === 'adaptive') return startAdaptive(history, now, { random, seatTrials });
    const historyProfile = profile(history, seatTrials);
    const entries = plan(mode, historyProfile);
    const buckets = entries.map(entry => {
      const { lastSeen, seatRetest } = historyProfile[entry.id];
      const direct = chooseQuestions(entry.ids.filter(id => !bank.getQuestion(id).transfer), entry.direct, lastSeen, random);
      let transferIds = entry.ids.filter(id => bank.getQuestion(id).transfer);
      let retest = [];
      if (mode !== 'full' && seatRetest) {
        transferIds = transferIds.filter(id => id !== seatRetest);
        retest = chooseQuestions(transferIds.filter(id => bank.getQuestion(id).diagram?.kind === 'seating'), 1, lastSeen, random);
        transferIds = transferIds.filter(id => id !== retest[0]);
      }
      const transfer = chooseQuestions(transferIds, entry.transfer - retest.length, lastSeen, random, true);
      return shuffle([...direct, ...retest, ...transfer], random);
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
    return { id, type: type.title, group: type.group, transfer: Boolean(question.transfer),
      form: question.form, diagram: question.diagram?.kind, prompt: question.prompt };
  }

  function adaptiveEvidence(round) {
    return round.questionIds.slice(0, round.current).map(id => {
      const question = bank.getQuestion(id);
      const answer = round.answers[id];
      return { ...describeQuestion(id),
        fields: question.fields.map(({ label, expected }, index) => ({ label, expected, answer: answer[index] })),
        status: grade(question, answer) };
    });
  }

  function adaptiveRequest(round, history, { random = Math.random, seatTrials = [] } = {}) {
    const current = round.questionIds[round.current] ?? null;
    const fixed = round.current + Number(Boolean(current));
    const buffer = round.questionIds.slice(fixed);
    const used = new Set(round.questionIds);
    const evidence = adaptiveEvidence(round);
    const last = round.questionIds[round.current - 1];
    const lastType = last ? bank.getQuestion(last).typeId : null;
    const byType = profile(history, seatTrials);
    const groups = new Set(evidence.map(item => item.group));
    const rank = type => type.id === lastType && evidence.at(-1)?.status === 'wrong' ? -2 :
      groups.has(type.group) ? Number(byType[type.id].status === 'mastered') : -1;
    const types = shuffle(bank.types, random).sort((a, b) => rank(a) - rank(b));
    const choices = types.flatMap(type => {
      const available = type.ids.filter(id => !used.has(id));
      const selected = [];
      for (const transfer of [false, true]) {
        const ids = available.filter(id => Boolean(bank.getQuestion(id).transfer) === transfer);
        if (ids.length) selected.push(...chooseQuestions(ids, 1, byType[type.id].lastSeen, random, transfer));
      }
      return selected;
    });
    return {
      answers: evidence, current, buffer,
      candidates: [...buffer, ...choices].map(describeQuestion),
      slots: Math.min(adaptiveLimit - fixed, adaptiveBuffer + Number(current === null)),
      canStop: evidence.length > 0,
      seatRetest: byType.enough.seatRetest ? { id: byType.enough.seatRetest, finding: seatTrials.at(-1).finding.code } : null,
      history: types.filter(type => byType[type.id].total).map(type => {
        const { status, correct, wrong } = byType[type.id];
        return { type: type.title, status: labels[status], correct, wrong };
      })
    };
  }

  function fallbackAdaptiveIds(request) {
    const ids = [...request.buffer];
    const queue = request.candidates.filter(item => !ids.includes(item.id));
    const groups = new Set(request.candidates.filter(item => ids.includes(item.id)).map(item => item.group));
    while (ids.length < request.slots && queue.length) {
      const index = queue.findIndex(item => !groups.has(item.group));
      const [item] = queue.splice(Math.max(0, index), 1);
      ids.push(item.id);
      groups.add(item.group);
    }
    return ids;
  }

  function startAdaptive(history, now, options) {
    const round = { blueprint: adaptiveBlueprint, bankVersion: bank.bankVersion, mode: 'adaptive',
      startedAt: now, finishedAt: null, questionIds: [], current: 0, answers: {},
      adaptive: { reviewed: -1, stop: null, source: null, summary: null } };
    round.questionIds = fallbackAdaptiveIds(adaptiveRequest(round, history, options));
    return round;
  }

  function applyAdaptivePlan(round, request, result) {
    const progress = round.adaptive;
    if (progress.stop || round.current !== request.answers.length ||
        (round.questionIds[round.current] ?? null) !== request.current || progress.reviewed >= round.current) return false;
    const allowed = new Set(request.candidates.map(item => item.id));
    const validIds = Array.isArray(result?.ids) && new Set(result.ids).size === result.ids.length &&
      result.ids.every(id => allowed.has(id));
    const stop = validIds && result.action === 'stop' && request.canStop && result.ids.length === 0;
    const replace = validIds && result.action === 'continue' && result.ids.length === request.slots;
    const fixed = round.current + Number(Boolean(request.current));
    const next = stop || replace ? result.ids : fallbackAdaptiveIds(request);
    round.questionIds.splice(fixed, Infinity, ...next);
    progress.reviewed = round.current;
    progress.source = stop || replace ? 'agent' : 'local';
    if (stop) progress.stop = 'agent';
    return true;
  }

  function confirmAdaptive(round) {
    const id = round.questionIds[round.current];
    if (!id || grade(bank.getQuestion(id), round.answers[id]) === 'blank') return false;
    round.current++;
    if (round.current === adaptiveLimit && !round.adaptive.stop) round.adaptive.stop = 'limit';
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
    if (!round?.adaptive?.stop || round.current !== round.questionIds.length) return null;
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
    if (round.blueprint !== blueprint || round.bankVersion !== bank.bankVersion) return false;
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
    if (round.blueprint !== adaptiveBlueprint || round.bankVersion !== bank.bankVersion || !isRecord(adaptive) ||
        questionIds.length > adaptiveLimit || questionIds.length - current > adaptiveBuffer + 1 ||
        !Number.isInteger(adaptive.reviewed) || adaptive.reviewed < -1 || adaptive.reviewed > current ||
        ![null, 'agent', 'local'].includes(adaptive.source) || ![null, 'agent', 'limit'].includes(adaptive.stop) ||
        (adaptive.stop && questionIds.length - current > 1) ||
        (adaptive.stop === 'limit' && current !== adaptiveLimit)) return false;
    if (questionIds.slice(0, current).some(id => grade(bank.getQuestion(id), answers[id]) === 'blank') ||
        questionIds.slice(current + 1).some(id => Object.hasOwn(answers, id))) return false;
    if (!completed) return adaptive.summary === null;
    return current === questionIds.length && Boolean(adaptive.stop) && ['agent', 'local'].includes(adaptive.summary?.source) &&
      validAdaptiveSummary(adaptive.summary, questionIds);
  }

  function validRound(round, completed) {
    if (!isRecord(round) || !validMode(round.mode) || !validTimestamp(round.startedAt)) return false;
    if (completed ? !validTimestamp(round.finishedAt) : round.finishedAt !== null) return false;
    if (!Array.isArray(round.questionIds) || round.questionIds.length < 1 || round.questionIds.length > bank.types.length * 4 ||
      new Set(round.questionIds).size !== round.questionIds.length || !round.questionIds.every(bank.getQuestion)) return false;
    const adaptive = round.mode === 'adaptive';
    if (!Number.isInteger(round.current) || round.current < 0 || round.current > round.questionIds.length ||
        (!adaptive && (round.current === round.questionIds.length || !validCoverage(round)))) return false;
    if (!isRecord(round.answers) || Object.keys(round.answers).length > round.questionIds.length) return false;
    for (const [id, values] of Object.entries(round.answers)) {
      if (!round.questionIds.includes(id) || !Array.isArray(values)) return false;
      const fields = bank.getQuestion(id).fields;
      if (values.length !== fields.length || !values.every((value, index) => validAnswer(fields[index], value))) return false;
    }
    if (adaptive && !validAdaptive(round, completed)) return false;
    if (round.activity !== undefined && (!isRecord(round.activity) ||
        !Object.entries(round.activity).every(([id, row]) => round.questionIds.includes(id) &&
          isRecord(row) && activityKeys.every(key => Number.isSafeInteger(row[key]) && row[key] >= 0)))) return false;
    if (round.probes !== undefined && (!completed || !isRecord(round.probes) ||
        !Object.entries(round.probes).every(([id, attempt]) => {
          const question = bank.getQuestion(id);
          return round.questionIds.includes(id) && question?.probe && isRecord(attempt) && validTimestamp(attempt.submittedAt) &&
            grade(question, round.answers[id]) === 'wrong' && validProbeAnswer(question.probe, attempt.answer);
        }))) return false;
    return !completed || summarize(round).total.blank < round.questionIds.length;
  }

  function validAnswer(field, value) {
    return typeof value === 'string' && (field.options ? value === '' || field.options.includes(value) : value.length <= 3);
  }

  function validData(state) {
    return isRecord(state) && Array.isArray(state.history) && state.history.every(round => validRound(round, true)) &&
      (state.draft === null || validRound(state.draft, false)) &&
      (state.seatReview === undefined || seatReview.validData(state.seatReview));
  }

  return Object.freeze({ modes, labels, minimumMastery, adaptiveLimit, emptyState, emptyAnswers, grade, summarize,
    profile, plan, startRound, submit, validData, validTimestamp, validAnswer, recordActivity, recordProbe, probeStatus,
    adaptiveRequest, adaptiveEvidence, applyAdaptivePlan, confirmAdaptive, finishAdaptive });
});
