((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./diagnostic-model.js'), require('./diagnostic-review.js'));
  } else root.ChineseDiagnosticFlow = factory(root.ChineseDiagnostic, root.ChineseDiagnosticReview);
})(globalThis, (M, review) => {
  'use strict';

  const types = M.variants.types;
  const byType = new Map(types.map(type => [type.id, type]));
  const bufferSize = 3;
  const empty = () => ({ current: null, carried: [], buffer: [], records: [], revision: 0 });
  const isDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const data = (id, random) => ({
    id, options: M.shuffle(M.getQuestion(id).options ?? [], random), answer: null, review: null
  });
  const status = item => M.outcome(item);
  const touch = state => {
    state.revision++;
    delete state.summary;
  };

  function migrate(legacy) {
    const state = empty();
    for (const round of legacy.history) {
      for (const item of round.items) {
        if (!M.ready(M.getQuestion(item.id), item.answer)) continue;
        state.records.push({ ...item, answeredAt: round.finishedAt });
      }
    }
    if (legacy.active) {
      const { current, items } = legacy.active;
      state.current = items[current];
      state.carried = items.filter((item, index) => index !== current && item.answer !== null &&
        (!Array.isArray(item.answer) || item.answer.length));
    }
    return state;
  }

  const activeReview = state => state.records.findLast(item => item.diagnostic &&
    (!item.diagnostic.finding || (item.diagnostic.coaching && !item.diagnostic.coaching.done)));

  function submit(state, now = new Date().toISOString()) {
    const item = state.current;
    if (!item || activeReview(state) || !M.ready(M.getQuestion(item.id), item.answer) ||
        !M.validAnswer(M.getQuestion(item.id), item.answer)) return null;
    item.answeredAt = now;
    state.records.push(item);
    state.current = null;
    if (status(item) === 'wrong') review.start(item);
    touch(state);
    return item;
  }

  function evaluate(state, item, flags, { source = 'parent', note, evidence } = {}) {
    if (!state.records.includes(item) || status(item) !== 'pending') return false;
    const rubric = M.criteria(M.getQuestion(item.id), item.answer);
    if (!Array.isArray(flags) || flags.length !== rubric.length || flags.some(flag => typeof flag !== 'boolean')) return false;
    const question = M.getQuestion(item.id);
    if (!rubric.length || !['agent', 'parent'].includes(source) ||
        (source === 'agent' && (item.answer === true || question.paperOnly || question.manualRubric !== undefined ||
        !Array.isArray(evidence) || evidence.length !== rubric.length || evidence.some(value =>
          typeof value !== 'string' || !value.trim() || value.length > 300)))) return false;
    item.review = flags;
    item.reviewSource = source;
    if (note?.trim()) item.note = note.slice(0, M.noteLimit);
    if (evidence?.length) item.evidence = evidence;
    if (['wrong', 'partial'].includes(status(item))) review.start(item);
    touch(state);
    return true;
  }

  function completeReview(state) {
    const item = activeReview(state);
    if (!item || !review.confirm(item)) return false;
    if (item.diagnostic.finding) touch(state);
    return true;
  }

  const displayForm = question => {
    if (question.form) return { id: question.form, label: question.formLabel };
    const forms = M.variants.formsFor(question.type);
    const mapped = forms.find(form => form.ids.some(id => id.endsWith(':' + question.id.split(':').at(-1))));
    return mapped ?? { id: 'legacy', label: '旧题作答' };
  };
  const groupStats = () => ({ total: 0, correct: 0, partial: 0, wrong: 0, pending: 0 });
  const add = (counts, result) => { counts.total++; counts[result]++; };

  function report(state) {
    const groups = types.map(type => ({ ...type, counts: groupStats(), forms: M.variants.formsFor(type.id)
      .map(form => ({ id: form.id, label: form.label, counts: groupStats(), last: null })) }));
    const rows = new Map(groups.map(row => [row.id, row]));
    const total = groupStats();
    const history = new Map();
    for (const [index, item] of state.records.entries()) {
      const question = M.getQuestion(item.id);
      const row = rows.get(question.type);
      const result = status(item);
      const form = displayForm(question);
      let found = row.forms.find(entry => entry.id === form.id);
      if (!found) {
        found = { ...form, counts: groupStats(), last: null };
        row.forms.push(found);
      }
      add(total, result);
      add(row.counts, result);
      add(found.counts, result);
      found.last = result;
      history.set(item.id, index);
    }
    return { groups, rows, total, history };
  }

  const observations = state => state.records.slice(-12).map(item => {
    const q = M.getQuestion(item.id);
    const guided = item.diagnostic?.coaching;
    return { id: item.id, type: byType.get(q.type).label, form: displayForm(q).label, result: status(item),
      evidence: item.diagnostic?.finding ?? undefined, assisted: guided?.done ? { correct: guided.result.correct } : undefined };
  });

  function plannerRequest(state, random = Math.random) {
    const { rows, history } = report(state);
    const latest = state.records.at(-1);
    const previous = latest && M.getQuestion(latest.id);
    const retest = latest?.diagnostic?.finding;
    const formId = previous && displayForm(previous).id;
    const locked = new Set([state.current?.id, ...state.carried.map(item => item.id)]);
    const selected = new Set([...locked, ...state.buffer]);
    const recentTypes = [...state.records.slice(-4).map(item => M.getQuestion(item.id).type),
      ...(state.current ? [M.getQuestion(state.current.id).type] : [])].slice(-4);
    const lastFamilies = state.records.slice(-5).map(item => M.getQuestion(item.id).family);
    const ordered = M.shuffle(types, random).sort((a, b) => {
      const priority = type => {
        const row = rows.get(type.id);
        return row.counts.total === 0 ? 0 : row.forms.some(form => ['wrong', 'partial'].includes(form.last)) ? 1 : 2;
      };
      return priority(a) - priority(b);
    });
    const pool = [...state.buffer];
    for (const type of ordered) {
      const ranked = M.shuffle(M.variants.formsFor(type.id), random).sort((a, b) => {
        const score = form => {
          const stats = rows.get(type.id).forms.find(item => item.id === form.id);
          return (stats?.counts.total ?? 0) - Number(['wrong', 'partial'].includes(stats?.last)) * .5 -
            (retest && type.id === previous.type && form.id === formId ? state.records.length + 1 : 0);
        };
        return score(a) - score(b);
      });
      let added = 0;
      for (const form of ranked) {
        const ids = M.shuffle(form.ids, random).filter(id => !selected.has(id));
        const seenRank = id => (history.get(id) ?? -1) + (lastFamilies.includes(M.getQuestion(id).family) ? state.records.length + 1 : 0);
        ids.sort((a, b) => seenRank(a) - seenRank(b));
        if (!ids.length) continue;
        pool.push(ids[0]);
        if (++added === 2) break;
      }
    }
    const candidates = pool.filter(id => !locked.has(id)).map(id => {
      const q = M.getQuestion(id);
      const row = rows.get(q.type);
      const form = row.forms.find(item => item.id === q.form);
      const matched = q.type === previous?.type && q.form === formId && q.family !== previous.family;
      return { id, typeId: q.type, type: row.label, section: row.section, form: q.formLabel ?? displayForm(q).label,
        coverage: !row.counts.total, formCoverage: !form?.counts.total, formAttempts: form?.counts.total ?? 0,
        latest: form?.last, retest: matched ? retest?.label : undefined };
    });
    return { subject: 'chinese', streaming: true, revision: state.revision, current: state.current?.id ?? null,
      buffer: [...state.buffer], slots: Math.min(candidates.length, bufferSize), recentTypes, candidates, answers: observations(state) };
  }

  function keepSpaced(request, ids) {
    const candidates = new Map(request.candidates.map(item => [item.id, item]));
    const queue = [...new Set([...ids, ...candidates.keys()])];
    const last = [...request.recentTypes];
    const chosen = [];
    while (chosen.length < request.slots && queue.length) {
      const index = queue.findIndex(id => last.filter(type => type === candidates.get(id).typeId).length < 2);
      if (index === -1) break;
      const [id] = queue.splice(index, 1);
      chosen.push(id);
      last.push(candidates.get(id).typeId);
      if (last.length > 4) last.shift();
    }
    return chosen;
  }

  function localIds(request) {
    const buffered = request.buffer;
    const selected = request.candidates.filter(item => buffered.includes(item.id));
    const sections = new Set(selected.map(item => item.section));
    const ordered = request.candidates.filter(item => !buffered.includes(item.id));
    const score = item => 4 * Number(item.coverage) + 2 * Number(item.formCoverage) + Number(!sections.has(item.section)) +
      Number(['wrong', 'partial'].includes(item.latest));
    ordered.sort((a, b) => score(b) - score(a));
    const retest = selected.some(item => item.retest) ? [] : ordered.filter(item => item.retest).slice(0, 1).map(item => item.id);
    return keepSpaced(request, [...buffered, ...retest, ...ordered.map(item => item.id)]);
  }

  function next(state, random = Math.random) {
    if (state.current || activeReview(state)) return false;
    if (state.carried.length) {
      state.current = state.carried.shift();
      state.source = 'local';
    }
    else {
      if (!state.buffer.length) {
        state.buffer = localIds(plannerRequest(state, random));
        state.nextSource = 'local';
      }
      if (!state.buffer.length) return false;
      state.current = data(state.buffer.shift(), random);
      // 已经呈现的题不再允许被旧的出题响应改动。
      state.source = state.nextSource ?? 'local';
    }
    return true;
  }

  function apply(state, request, decision) {
    if (state.revision !== request.revision || (state.current?.id ?? null) !== request.current || activeReview(state)) return false;
    const allowed = new Set(request.candidates.map(item => item.id));
    const valid = ['continue', 'pause'].includes(decision?.action) && Array.isArray(decision.ids) &&
      decision.ids.length === request.slots && new Set(decision.ids).size === decision.ids.length &&
      decision.ids.every(id => allowed.has(id));
    // 本地每次补满缓冲；有接口时只调整还没有显示的题。
    state.buffer = valid ? keepSpaced(request, decision.ids) : localIds(request);
    state.nextSource = valid ? 'agent' : 'local';
    if (valid && decision.action === 'pause' && typeof decision.reason === 'string' && decision.reason.trim()) {
      state.advice = decision.reason.trim().slice(0, 180);
    } else delete state.advice;
    return true;
  }

  function validItem(item, answered) {
    const question = item && M.getQuestion(item.id);
    if (!question || !M.validAnswer(question, item.answer) ||
        !M.isSelection(item.options, question.options ?? []) || item.options.length !== (question.options?.length ?? 0)) return false;
    if (!answered) return item.answeredAt === undefined && item.review === null && item.diagnostic === undefined;
    if (!isDate(item.answeredAt) || !M.ready(question, item.answer)) return false;
    const rubric = M.criteria(question, item.answer);
    if (item.review !== null && (!rubric.length || !Array.isArray(item.review) ||
        item.review.length !== rubric.length || item.review.some(value => typeof value !== 'boolean'))) return false;
    if (item.reviewSource !== undefined && (item.review === null || !['agent', 'parent'].includes(item.reviewSource))) return false;
    if (item.note !== undefined && (typeof item.note !== 'string' || item.note.length > M.noteLimit)) return false;
    if (item.evidence !== undefined && (item.reviewSource !== 'agent' || !Array.isArray(item.evidence) ||
        item.evidence.length !== rubric.length || !item.evidence.every(value => typeof value === 'string' && value.length <= 300))) return false;
    return item.diagnostic === undefined || (['wrong', 'partial'].includes(status(item)) && review.valid(item));
  }

  const validSummary = value => value && typeof value.overview === 'string' && value.overview.trim() && value.overview.length <= 500 &&
    Array.isArray(value.findings) && value.findings.length <= 3 && value.findings.every(row => row &&
      ['observation', 'practice'].every(key => typeof row[key] === 'string' && row[key].trim() && row[key].length <= 150));

  function validState(state) {
    if (!state || !(state.current === null || validItem(state.current, false)) ||
        !Array.isArray(state.records) || !state.records.every(item => validItem(item, true)) ||
        !Array.isArray(state.carried) || !state.carried.every(item => validItem(item, false)) ||
        !Array.isArray(state.buffer) || state.buffer.length > bufferSize || !state.buffer.every(id => M.variants.getQuestion(id)) ||
        !Number.isInteger(state.revision) || state.revision < 0 ||
        (state.summary !== undefined && !validSummary(state.summary)) ||
        (state.advice !== undefined && (typeof state.advice !== 'string' || state.advice.length > 180))) return false;
    const queued = [...state.carried.map(item => item.id), ...state.buffer];
    if (state.current) queued.unshift(state.current.id);
    return new Set(queued).size === queued.length;
  }
  return Object.freeze({ types, empty, migrate, activeReview, submit, evaluate, completeReview, touch, displayForm, status, report,
    observations, plannerRequest, next, apply, validState, validSummary });
});
