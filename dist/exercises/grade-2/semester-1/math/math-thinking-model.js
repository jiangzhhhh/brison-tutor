(() => {
  'use strict';

  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const validTime = value => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
  const emptyWork = () => ({ confirmed: 0, draft: {}, wrongSteps: [] });

  function validSteps(indices, limit) {
    return Array.isArray(indices) && new Set(indices).size === indices.length &&
      indices.every(index => Number.isInteger(index) && index >= 0 && index < limit);
  }

  function validWork(work, steps) {
    if (!isObject(work) || !Number.isInteger(work.confirmed) || work.confirmed < 0 || work.confirmed > steps.length) return false;
    const step = steps[work.confirmed];
    return isObject(work.draft) && Object.entries(work.draft).every(([key, value]) =>
      /^\d$/.test(key) && Number(key) < (step?.answers.length ?? 0) && typeof value === 'string' &&
      (step.choices ? /^[0-9]$/.test(value) && Number(value) < step.choices.length : value.length <= 3)
    ) && validSteps(work.wrongSteps, Math.min(work.confirmed + 1, steps.length));
  }

  function createStreak(groups, previousGroups = []) {
    const target = 2;
    const slot = question => question.previousId ?? question.id;
    const earlier = new Map(previousGroups.map(group => [group.id, group.questions]));
    const categories = groups.map(group => ({
      id: group.id, questions: group.questions.filter(question => !question.original)
    }));
    const items = new Map(categories.flatMap(category => [...(earlier.get(category.id) ?? []).filter(question => !question.original),
      ...category.questions].map(question => [question.id, { question, category }])));

    function available(category, progress) {
      if (progress.correct === target) return [];
      const remaining = category.questions.filter(question => slot(question) !== progress.lastId);
      const unseen = remaining.filter(question => !progress.seen.has(slot(question)));
      return unseen.length ? unseen : remaining;
    }

    function replay(round) {
      const progress = new Map(categories.map(({ id }) => [id, { correct: 0, seen: new Set(), lastId: null }]));
      let timestamp = round.startedAt;
      for (const result of round.results) {
        const entry = items.get(result?.questionId);
        if (!entry || !validSteps(result.wrongSteps, entry.question.steps.length) ||
            !validTime(result.submittedAt) || result.submittedAt < timestamp) return null;
        const record = progress.get(entry.category.id);
        if (!available(entry.category, record).some(question => slot(question) === slot(entry.question))) return null;
        record.correct = result.wrongSteps.length ? 0 : record.correct + 1;
        record.lastId = slot(entry.question);
        record.seen.add(record.lastId);
        timestamp = result.submittedAt;
      }
      return progress;
    }

    function mastered(progress) {
      return [...progress.values()].filter(record => record.correct === target).length;
    }

    function draw(round, random) {
      const progress = replay(round);
      const pools = categories.map(category => available(category, progress.get(category.id))).filter(pool => pool.length);
      const pool = pools[Math.floor(random() * pools.length)];
      return pool[Math.floor(random() * pool.length)].id;
    }

    function start(data, now = Date.now(), random = Math.random) {
      if (data.round && data.round.completedAt === null) return null;
      const round = { startedAt: now, completedAt: null, results: [], work: emptyWork() };
      round.questionId = draw(round, random);
      return { round, history: data.round ? [...data.history, data.round] : data.history };
    }

    function commit(round, now = Date.now()) {
      const question = items.get(round.questionId)?.question;
      if (!question || round.completedAt !== null || round.work.confirmed !== question.steps.length ||
          !validWork(round.work, question.steps)) return null;
      const last = round.results.at(-1);
      if (last?.questionId === round.questionId) return null;
      const submittedAt = Math.max(now, last?.submittedAt ?? round.startedAt);
      const result = { questionId: round.questionId, wrongSteps: [...round.work.wrongSteps], submittedAt };
      const next = { ...round, results: [...round.results, result] };
      const progress = replay(next);
      if (!progress) return null;
      if (mastered(progress) === categories.length) next.completedAt = submittedAt;
      return next;
    }

    function advance(round, random = Math.random) {
      if (round.completedAt !== null || round.results.at(-1)?.questionId !== round.questionId) return null;
      return { ...round, questionId: draw(round, random), work: emptyWork() };
    }

    function validRound(round) {
      const entry = items.get(round?.questionId);
      if (!entry || !validTime(round.startedAt) || !Array.isArray(round.results) ||
          !validWork(round.work, entry.question.steps)) return false;
      const progress = replay(round);
      if (!progress) return false;
      const last = round.results.at(-1);
      const done = round.work.confirmed === entry.question.steps.length;
      const allMastered = mastered(progress) === categories.length;
      if (done) {
        return last?.questionId === round.questionId &&
          JSON.stringify(last.wrongSteps) === JSON.stringify(round.work.wrongSteps) &&
          round.completedAt === (allMastered ? last.submittedAt : null);
      }
      return round.completedAt === null && !allMastered &&
        available(entry.category, progress.get(entry.category.id)).some(question => slot(question) === slot(entry.question));
    }

    function validData(data) {
      return Array.isArray(data?.history) &&
        data.history.every(round => validRound(round) && round.completedAt !== null) &&
        (data.round === null ? !data.history.length : validRound(data.round));
    }

    return { target, start, commit, advance, validRound, validData, countMastered: round => mastered(replay(round)) };
  }

  function createUpgradedStreak(groups, previousGroups, bankVersion, { previousBankVersion, expandedGroups } = {}) {
    const current = createStreak(groups, expandedGroups);
    const replacements = new Map(groups.flatMap(group => group.questions.filter(question => question.previousId)
      .map(question => [question.previousId, question])));
    const previous = createStreak(previousGroups.map(group => ({ ...group, questions: group.questions.map(question =>
      replacements.get(question.id) ?? question) })), previousGroups);
    const engine = round => round?.bankVersion === undefined ? previous :
      [bankVersion, previousBankVersion].includes(round.bankVersion) ? current : null;
    const validRound = round => engine(round)?.validRound(round) === true;

    return {
      start(data, now, random) {
        const started = current.start(data, now, random);
        if (started) started.round.bankVersion = bankVersion;
        return started;
      },
      commit: (round, now) => engine(round).commit(round, now),
      advance: (round, random) => engine(round).advance(round, random),
      countMastered: round => engine(round).countMastered(round),
      validPrevious: data => previous.validData(data) && data.round?.bankVersion === undefined &&
        data.history.every(round => round.bankVersion === undefined),
      validData: data => Array.isArray(data?.history) &&
        data.history.every(round => validRound(round) && round.completedAt !== null) &&
        (data.round === null ? !data.history.length : validRound(data.round)),
    };
  }

  const model = { isObject, emptyWork, validWork, validSteps, createStreak, createUpgradedStreak };
  if (typeof module === 'object' && module.exports) module.exports = model;
  else window.MathThinkingModel = model;
})();
