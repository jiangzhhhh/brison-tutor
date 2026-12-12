((root) => {
  'use strict';

  const bank = typeof module === 'object' && module.exports ? require('./diagnostic-bank.js') : root.ChineseDiagnosticBank;
  const variants = typeof module === 'object' && module.exports ? require('./diagnostic-variants.js') : root.ChineseDiagnosticVariants;
  const pilot = typeof module === 'object' && module.exports ? require('./diagnostic-reading-pilot.js') : root.ChineseReadingPilot;
  const questions = new Map(bank.questions.map(question => [question.id, question]));
  const modes = { full: '完整摸底', reduce: '重点复测 · 少出已掌握题', omit: '重点复测 · 跳过已掌握题' };
  const masterySize = 4;
  const perType = 2;
  const textLimit = 1000;
  const noteLimit = 300;
  const getQuestion = id => questions.get(id) ?? variants.getQuestion(id) ?? pilot.getQuestion(id);

  function shuffle(values, random) {
    const items = [...values];
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function ready(question, answer) {
    if (question.kind === 'order') return Array.isArray(answer) && answer.length === question.options.length;
    return answer === true || (typeof answer === 'string' && answer.trim() !== '');
  }

  const criteria = (question, answer) => {
    if (question.kind === 'open') return question.rubric;
    return answer === true ? [`纸上写的是「${question.correct}」`] : [];
  };

  function normalize(text) {
    return text.normalize('NFKC').replace(/\s+/gu, '').replace(/[。.!！?？]+$/u, '');
  }

  function outcome(item) {
    const question = getQuestion(item.id);
    if (!ready(question, item.answer)) return 'unanswered';
    if (criteria(question, item.answer).length) {
      if (!item.review) return 'pending';
      if (item.review.every(Boolean)) return 'correct';
      return item.review.some(Boolean) ? 'partial' : 'wrong';
    }
    if (question.kind === 'order') {
      return question.options.every((option, index) => item.answer[index] === option) ? 'correct' : 'wrong';
    }
    const correct = question.kind === 'choice' ? item.answer === question.correct
      : normalize(item.answer) === normalize(question.correct);
    return correct ? 'correct' : 'wrong';
  }

  function distribution(items) {
    const counts = { total: items.length, correct: 0, partial: 0, wrong: 0, pending: 0, unanswered: 0 };
    for (const item of items) counts[outcome(item)]++;
    return counts;
  }

  function profile(history) {
    const rows = new Map(bank.types.map(type => [type.id, { items: [], recent: new Map() }]));
    for (const round of history) {
      for (const item of round.items) {
        const question = getQuestion(item.id);
        const row = rows.get(question.type);
        row.items.push(item);
        row.recent.delete(question.family);
        row.recent.set(question.family, { result: outcome(item), roundId: round.id });
      }
    }
    return Object.fromEntries([...rows].map(([id, { items, recent }]) => {
      const sample = [...recent.values()].slice(-masterySize);
      const mastered = sample.length === masterySize &&
        sample.every(entry => entry.result === 'correct') &&
        new Set(sample.map(entry => entry.roundId)).size >= 2;
      const needsPractice = sample.some(entry => ['wrong', 'partial'].includes(entry.result));
      return [id, { ...distribution(items), mastered, needsPractice }];
    }));
  }

  function quota(mode, row) {
    if (mode === 'full' || !row.mastered) return perType;
    return mode === 'reduce' ? 1 : 0;
  }

  function plan(mode, history) {
    const records = profile(history);
    return bank.types.map(type => ({ ...type, count: quota(mode, records[type.id]), ...records[type.id] }));
  }

  function createRound(mode, history, { id, startedAt, random = Math.random }) {
    const lastUsed = new Map();
    history.forEach((round, index) => round.items.forEach(item => lastUsed.set(item.id, index)));
    const usedPassages = new Set();
    const items = [];
    for (const { id: type, count } of plan(mode, history)) {
      const candidates = shuffle(bank.questions.filter(question => question.type === type), random);
      const usedFamilies = new Set();
      for (let i = 0; i < count; i++) {
        candidates.sort((a, b) =>
          Number(usedFamilies.has(a.family)) - Number(usedFamilies.has(b.family)) ||
          Number(usedPassages.has(a.family) && Boolean(a.passage)) - Number(usedPassages.has(b.family) && Boolean(b.passage)) ||
          (lastUsed.get(a.id) ?? -1) - (lastUsed.get(b.id) ?? -1));
        const question = candidates.shift();
        usedFamilies.add(question.family);
        if (question.passage) usedPassages.add(question.family);
        items.push({ id: question.id, options: shuffle(question.options ?? [], random), answer: null, review: null });
      }
    }
    return items.length ? { id, mode, startedAt, current: 0, items } : null;
  }

  const isDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

  function isSelection(values, options) {
    return Array.isArray(values) && values.length <= options.length &&
      new Set(values).size === values.length && values.every(value => options.includes(value));
  }

  function validAnswer(question, answer) {
    if (answer === null) return true;
    if (answer === true) return Boolean(question.kind === 'open' || question.allowPaper);
    if (question.kind === 'order') return isSelection(answer, question.options);
    if (question.kind === 'choice') return question.options.includes(answer);
    return !question.paperOnly && typeof answer === 'string' && answer.length <= textLimit;
  }

  function validRound(round, finished) {
    if (!round || typeof round.id !== 'string' || !round.id || !Object.hasOwn(modes, round.mode) ||
        !isDate(round.startedAt) || !Array.isArray(round.items) || !round.items.length ||
        !Number.isInteger(round.current) || round.current < 0 || round.current >= round.items.length ||
        (finished ? !isDate(round.finishedAt) || Date.parse(round.finishedAt) < Date.parse(round.startedAt)
          : round.finishedAt !== undefined)) return false;
    const seen = new Set();
    const byType = new Map();
    for (const item of round.items) {
      const question = item && getQuestion(item.id);
      if (!questions.has(item?.id) || seen.has(item.id) || !validAnswer(question, item.answer)) return false;
      seen.add(item.id);
      byType.set(question.type, (byType.get(question.type) ?? 0) + 1);
      if (byType.get(question.type) > perType ||
          !isSelection(item.options, question.options ?? []) || item.options.length !== (question.options?.length ?? 0)) return false;
      const checks = criteria(question, item.answer);
      if (item.review !== null && (!finished || !ready(question, item.answer) || !checks.length ||
          !Array.isArray(item.review) || item.review.length !== checks.length ||
          item.review.some(flag => typeof flag !== 'boolean'))) return false;
      if (item.note !== undefined && (!item.review || typeof item.note !== 'string' || item.note.length > noteLimit)) return false;
    }
    return round.mode !== 'full' || bank.types.every(type => byType.get(type.id) === perType);
  }

  function validData(data) {
    if (!data || !Array.isArray(data.history) || !(data.active === null || validRound(data.active, false))) return false;
    const ids = new Set(data.active ? [data.active.id] : []);
    for (const round of data.history) {
      if (!validRound(round, true) || ids.has(round.id)) return false;
      ids.add(round.id);
    }
    return true;
  }

  const api = { bank, variants, modes, perType, masterySize, textLimit, noteLimit, getQuestion, ready, criteria, outcome,
    distribution, profile, plan, createRound, validData, validAnswer, isSelection, shuffle };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChineseDiagnostic = api;
})(globalThis);
