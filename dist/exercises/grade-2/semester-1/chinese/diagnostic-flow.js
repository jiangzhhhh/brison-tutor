((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./diagnostic-model.js'), require('./diagnostic-review.js'), require('./diagnostic-reading-pilot.js'));
  } else root.ChineseDiagnosticFlow = factory(root.ChineseDiagnostic, root.ChineseDiagnosticReview, root.ChineseReadingPilot);
})(globalThis, (M, review, pilot) => {
  'use strict';

  const types = M.variants.types;
  const byType = new Map(types.map(type => [type.id, type]));
  const bufferSize = 3;
  const sections = [
    { id: 'characters', label: '字音与字形' },
    { id: 'language', label: '词句与积累' },
    { id: 'reading', label: '阅读与写话' }
  ];
  const scopes = new Map(sections.map(({ id, label }) => [id, { id, label, section: label }]));
  for (const type of types) {
    scopes.set(type.id, { id: type.id, label: type.label, typeId: type.id });
    for (const form of M.variants.formsFor(type.id)) {
      const id = `${type.id}/${form.id}`;
      scopes.set(id, { id, label: form.label, typeId: type.id, form: form.id });
    }
  }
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

  const scopeFor = state => scopes.get(state.scope);
  const scopeNamed = id => scopes.get(id);
  const queueKeys = ['current', 'carried', 'buffer', 'deferred', 'undoSkip', 'recent', 'helpOpen', 'recommended'];
  const queueFor = state => Object.fromEntries(queueKeys.filter(key => state[key] !== undefined).map(key => [key, state[key]]));
  const allowsType = (scope, type) => (!scope?.section || type.section === scope.section) &&
    (!scope?.typeId || type.id === scope.typeId);
  const allowsQuestion = (scope, q) => allowsType(scope, byType.get(q.type)) &&
    (!scope?.form || displayForm(q).id === scope.form);

  function switchScope(state, id) {
    const key = id || 'comprehensive';
    if ((state.scope ?? 'comprehensive') === key || (id && !scopes.has(id))) return false;
    const drafts = state.practiceDrafts ??= {};
    drafts[state.scope ?? 'comprehensive'] = queueFor(state);
    for (const field of queueKeys) delete state[field];
    Object.assign(state, drafts[key] ?? { current: null, carried: [], buffer: [] });
    delete drafts[key];
    if (id) state.scope = id;
    else delete state.scope;
    delete state.advice;
    delete state.source;
    delete state.pilotRetest;
    touch(state);
    return true;
  }

  function show(state) {
    const { current } = state;
    if (!current || current.shown) return false;
    current.shown = true;
    const shown = state.exposures ??= {};
    shown[current.id] = (shown[current.id] ?? 0) + 1;
    state.recent = [...(state.recent ?? recentRecords(state)), M.getQuestion(current.id).type].slice(-4);
    return true;
  }

  function skip(state) {
    if (!state.current || state.helpOpen || activeReview(state)) return false;
    (state.deferred ??= []).push(state.current);
    state.current = null;
    state.undoSkip = true;
    touch(state);
    return true;
  }

  function undoSkip(state) {
    if (!state.undoSkip || !state.deferred?.length || state.helpOpen || activeReview(state)) return false;
    if (state.current) state.carried.unshift(state.current);
    state.current = state.deferred.pop();
    delete state.undoSkip;
    touch(state);
    return true;
  }

  function openHelp(state) {
    if (!state.current || state.helpOpen || activeReview(state)) return false;
    state.helpOpen = true;
    state.current.hinted = true;
    delete state.undoSkip;
    touch(state);
    return true;
  }

  function closeHelp(state) {
    if (!state.helpOpen) return false;
    delete state.helpOpen;
    touch(state);
    return true;
  }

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

  function pilotThemes(state, source) {
    const used = new Set(Object.values(state.pilotQuestions ?? {}).map(entry => entry.draft.theme));
    const original = source && M.getQuestion(source.id);
    if (original?.examSource) used.add(original.parameters);
    return Object.keys(pilot.themes).filter(theme => !used.has(theme));
  }

  function preparePilotRetest(state, source, id, draft, request, audit) {
    const entry = pilot.accept(draft, request, audit);
    if (!entry || !pilot.validId(id) || state.scope !== pilot.scope || state.pilotRetest ||
        source.diagnostic?.version !== 3 || activeReview(state) !== source || state.records.at(-1) !== source ||
        state.current || state.carried.length || !pilotThemes(state, source).includes(entry.draft.theme) || state.pilotQuestions?.[id]) return false;
    state.pilotRetest = { sourceId: source.id, answeredAt: source.answeredAt, id, entry };
    return true;
  }

  function takePilotRetest(state, random = Math.random) {
    const ready = state.pilotRetest;
    if (!ready || state.current || state.carried.length || activeReview(state)) return false;
    delete state.pilotRetest;
    const source = state.records.at(-1);
    if (state.scope !== pilot.scope || source?.id !== ready.sourceId || source.answeredAt !== ready.answeredAt) return false;
    const questions = { ...state.pilotQuestions, [ready.id]: ready.entry };
    if (!pilot.restore(questions)) return false;
    state.pilotQuestions = questions;
    state.current = data(ready.id, random);
    state.source = 'generated';
    delete state.recommended;
    return true;
  }

  function submit(state, now = new Date().toISOString()) {
    const item = state.current;
    if (!item || state.helpOpen || activeReview(state) || !M.ready(M.getQuestion(item.id), item.answer) ||
        !M.validAnswer(M.getQuestion(item.id), item.answer)) return null;
    delete state.undoSkip;
    if (state.scope) item.scope = state.scope;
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
  const evidenceRow = () => ({ shown: 0, attempted: 0, correct: 0, assisted: 0, samples: new Map(), last: null, lastTime: 0 });
  const independent = item => !item.hinted && ['correct', 'wrong', 'partial'].includes(status(item));
  const materialKey = M.variants.materialKey;
  const formKey = q => `${q.type}/${displayForm(q).id}`;

  function evidenceLabel({ attempted, assisted, samples, last }) {
    if (!attempted) return assisted ? '待独立验证' : '未测';
    if (['wrong', 'partial'].includes(last)) return '优先复测';
    if (samples.size < 4) return '样本较少';
    const correct = [...samples.values()].filter(item => item.result === 'correct').length;
    return correct / samples.size >= .8 ? '表现稳定' : '继续验证';
  }

  function report(state) {
    const groups = types.map(type => ({ ...type, counts: groupStats(), evidence: evidenceRow(), forms: M.variants.formsFor(type.id)
      .map(form => ({ id: form.id, label: form.label, counts: groupStats(), evidence: evidenceRow() })) }));
    const rows = new Map(groups.map(row => [row.id, row]));
    const total = groupStats();
    const history = new Map();
    function pair(question) {
      const row = rows.get(question.type);
      const form = displayForm(question);
      let found = row.forms.find(entry => entry.id === form.id);
      if (!found) {
        found = { ...form, counts: groupStats(), evidence: evidenceRow() };
        row.forms.push(found);
      }
      return [row, found];
    }
    let assisted = 0;
    for (const [index, item] of state.records.entries()) {
      const question = M.getQuestion(item.id);
      const [row, form] = pair(question);
      const result = status(item);
      if (!item.hinted) {
        for (const counts of [total, row.counts, form.counts]) add(counts, result);
      } else {
        assisted++;
      }
      for (const { evidence } of [row, form]) {
        if (!item.shown) evidence.shown++;
        if (item.hinted) evidence.assisted++;
        if (!independent(item)) continue;
        evidence.attempted++;
        evidence.correct += Number(result === 'correct');
        const time = Date.parse(item.answeredAt);
        const key = materialKey(question);
        if ((evidence.samples.get(key)?.time ?? -Infinity) <= time) evidence.samples.set(key, { result, time });
        if (time >= evidence.lastTime) {
          evidence.last = result;
          evidence.lastTime = time;
        }
      }
      history.set(item.id, index);
    }
    for (const [id, count] of Object.entries(state.exposures ?? {})) {
      for (const { evidence } of pair(M.getQuestion(id))) evidence.shown += count;
    }
    return { groups, rows, total, history, assisted };
  }

  const observations = state => state.records.slice(-12).map(item => {
    const q = M.getQuestion(item.id);
    const guided = item.diagnostic?.coaching;
    return { id: item.id, type: byType.get(q.type).label, form: displayForm(q).label, result: status(item), hinted: item.hinted,
      evidence: item.diagnostic?.finding ?? undefined,
      assisted: item.hinted ? { correct: status(item) === 'pending' ? null : status(item) === 'correct' } :
        guided?.done ? { correct: guided.result.correct } : undefined };
  });

  function recentRecords(state) {
    return state.records.filter(item => item.scope === state.scope).slice(-4).map(item => M.getQuestion(item.id).type);
  }

  function pendingRetests(records) {
    const pending = new Map();
    for (const item of records) {
      const question = M.getQuestion(item.id);
      const key = formKey(question);
      const previous = pending.get(key);
      if (previous && independent(item) && previous.material !== materialKey(question)) pending.delete(key);
      if (item.hinted || item.diagnostic?.finding) {
        pending.set(key, { material: materialKey(question), label: item.diagnostic?.finding?.label ?? '提示后待复测' });
      }
    }
    return pending;
  }

  const unseenEvidence = ({ counts, evidence }) => !counts.total && !evidence.assisted;
  const evidenceTier = (row, retest) => unseenEvidence(row) ? 0 :
    retest || ['wrong', 'partial'].includes(row.evidence.last) ? 1 : 2;

  function plannerRequest(state, random = Math.random) {
    const { rows, history } = report(state);
    const scope = scopeFor(state);
    const spacingLimit = scope?.typeId ? 5 : 2;
    const retests = pendingRetests(state.records);
    const locked = new Set([state.current?.id, ...state.carried.map(item => item.id), ...(state.deferred ?? []).map(item => item.id)]);
    const recentTypes = state.recent ?? [...recentRecords(state), ...(state.current ? [M.getQuestion(state.current.id).type] : [])].slice(-4);
    const recentlyRead = new Set([...state.records.slice(-5), state.current].filter(Boolean).map(item => materialKey(M.getQuestion(item.id))));
    const candidates = [];

    for (const type of types.filter(type => allowsType(scope, type))) {
      const row = rows.get(type.id);
      for (const form of M.variants.formsFor(type.id).filter(form => !scope?.form || form.id === scope.form)) {
        const stats = row.forms.find(item => item.id === form.id);
        const { evidence } = stats;
        const pending = retests.get(`${type.id}/${form.id}`);
        const buffered = state.buffer.filter(id => {
          const question = M.getQuestion(id);
          return question.type === type.id && displayForm(question).id === form.id && M.variants.availableForPractice(id);
        });
        const ids = [...new Set([...M.variants.candidatesFor(form, random), ...form.ids, ...buffered])].filter(id => !locked.has(id));
        const choices = M.shuffle(ids, random).map(id => {
          const question = M.getQuestion(id);
          const material = materialKey(question);
          const retest = pending && pending.material !== material ? pending.label : undefined;
          return { id, typeId: type.id, type: type.label, section: type.section, form: form.label, formId: form.id,
            coverage: !row.evidence.attempted, formCoverage: !evidence.attempted, formAttempts: evidence.attempted,
            latest: evidence.last ?? undefined, retest, recentMaterial: recentlyRead.has(material),
            formTier: evidenceTier(stats, retest), seen: history.get(id) ?? -1 };
        });
        choices.sort((a, b) => Number(Boolean(b.retest)) - Number(Boolean(a.retest)) ||
          Number(a.recentMaterial) - Number(b.recentMaterial) || a.seen - b.seen);
        candidates.push(...choices.slice(0, bufferSize));
      }
    }
    const neededTypes = new Set(candidates.filter(candidate => candidate.retest).map(candidate => candidate.typeId));
    for (const candidate of candidates) {
      const row = rows.get(candidate.typeId);
      candidate.typeTier = evidenceTier(row, neededTypes.has(candidate.typeId) || row.forms.some(unseenEvidence));
      candidate.typeAttempts = row.counts.total + row.evidence.assisted;
    }
    return { subject: 'chinese', streaming: true, revision: state.revision, scope: state.scope,
      current: state.current?.id ?? null, slots: Math.min(candidates.length, bufferSize),
      recentTypes, spacingLimit, candidates, answers: observations(state) };
  }

  function localIds({ candidates, slots, recentTypes, spacingLimit }, preferred) {
    const last = [...recentTypes];
    const remaining = [...candidates];
    const chosen = [];
    const chosenForms = new Set();
    const chosenTypes = new Set();
    while (chosen.length < slots) {
      const eligible = remaining.filter(item => last.filter(type => type === item.typeId).length < spacingLimit);
      if (!eligible.length) break;
      eligible.sort((a, b) => {
        const typeOrder = a.typeTier - b.typeTier || Number(chosenTypes.has(a.typeId)) - Number(chosenTypes.has(b.typeId));
        const formOrder = a.formTier - b.formTier || Number(Boolean(b.retest)) - Number(Boolean(a.retest)) ||
          Number(chosenForms.has(`${a.typeId}/${a.formId}`)) - Number(chosenForms.has(`${b.typeId}/${b.formId}`));
        return typeOrder || formOrder || Number(a.recentMaterial) - Number(b.recentMaterial) ||
          a.typeAttempts - b.typeAttempts || a.formAttempts - b.formAttempts || a.seen - b.seen;
      });
      const first = eligible[0];
      const proposed = !chosen.length && eligible.find(item => item.id === preferred);
      const compatible = proposed && proposed.typeTier === first.typeTier && proposed.formTier === first.formTier &&
        Boolean(proposed.retest) === Boolean(first.retest) && (!proposed.recentMaterial || first.recentMaterial);
      const item = compatible ? proposed : first;
      chosen.push(item.id);
      chosenTypes.add(item.typeId);
      chosenForms.add(`${item.typeId}/${item.formId}`);
      remaining.splice(remaining.indexOf(item), 1);
      last.push(item.typeId);
      if (last.length > 4) last.shift();
    }
    return chosen;
  }

  function next(state, random = Math.random) {
    if (state.current || activeReview(state)) return false;
    if (state.carried.length) {
      state.current = state.carried.shift();
      state.source = 'local';
    } else {
      state.buffer = state.buffer.filter(M.variants.availableForPractice);
      if (!state.buffer.includes(state.recommended)) delete state.recommended;
      if (!state.buffer.length) {
        state.buffer = localIds(plannerRequest(state, random));
      }
      if (!state.buffer.length) return false;
      const id = state.buffer.shift();
      state.current = data(id, random);
      state.source = state.recommended === id ? 'agent' : 'local';
      delete state.recommended;
    }
    return true;
  }

  function apply(state, request, decision) {
    if (state.scope !== request.scope || state.revision !== request.revision ||
        (state.current?.id ?? null) !== request.current || activeReview(state) || state.helpOpen) return false;
    const proposed = state.scope && state.current && !state.carried.length && decision?.action === 'continue' &&
      Array.isArray(decision.ids) && decision.ids.length === 1 ?
      decision.ids[0] : undefined;
    const ids = localIds(request, proposed);
    const accepted = Boolean(proposed && proposed === ids[0]);
    if (decision && !accepted) return false;
    state.buffer = ids;
    if (accepted) state.recommended = proposed;
    else delete state.recommended;
    delete state.advice;
    return true;
  }

  function validItem(item, answered) {
    const question = item && M.getQuestion(item.id);
    if (!question || !M.validAnswer(question, item.answer) ||
        !M.isSelection(item.options, question.options ?? []) || item.options.length !== (question.options?.length ?? 0)) return false;
    if (['shown', 'hinted'].some(key => item[key] !== undefined && item[key] !== true)) return false;
    if (!answered) return item.answeredAt === undefined && item.scope === undefined && item.review === null && item.diagnostic === undefined;
    if (item.scope !== undefined && (!scopes.has(item.scope) || !allowsQuestion(scopes.get(item.scope), question))) return false;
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

  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);

  function validQueue(queue, scope) {
    const draft = item => validItem(item, false) && allowsQuestion(scope, M.getQuestion(item.id));
    if (!record(queue) || !(queue.current === null || draft(queue.current)) ||
        !Array.isArray(queue.carried) || !queue.carried.every(draft) ||
        (queue.deferred !== undefined && (!Array.isArray(queue.deferred) || !queue.deferred.every(draft))) ||
        !Array.isArray(queue.buffer) || queue.buffer.length > bufferSize ||
        queue.buffer.some(id => !M.variants.getQuestion(id) || !allowsQuestion(scope, M.getQuestion(id))) ||
        (queue.undoSkip !== undefined && (queue.undoSkip !== true || !queue.deferred?.length)) ||
        (queue.helpOpen !== undefined && (queue.helpOpen !== true || !queue.current?.hinted)) ||
        (queue.recommended !== undefined && !queue.buffer.includes(queue.recommended)) ||
        (queue.recent !== undefined && (!Array.isArray(queue.recent) || queue.recent.length > 4 ||
          queue.recent.some(id => !byType.has(id) || !allowsType(scope, byType.get(id)))))) return false;
    const queued = [...queue.carried.map(item => item.id), ...(queue.deferred ?? []).map(item => item.id), ...queue.buffer];
    if (queue.current) queued.unshift(queue.current.id);
    return new Set(queued).size === queued.length;
  }

  function validStateWithBank(state) {
    if (!state || (state.scope !== undefined && !scopes.has(state.scope)) || !validQueue(state, scopeFor(state)) ||
        !Array.isArray(state.records) || !state.records.every(item => validItem(item, true)) ||
        !Number.isInteger(state.revision) || state.revision < 0 ||
        (state.summary !== undefined && !validSummary(state.summary)) ||
        (state.advice !== undefined && (typeof state.advice !== 'string' || state.advice.length > 180))) return false;
    if (state.practiceDrafts !== undefined && (!record(state.practiceDrafts) ||
        Object.entries(state.practiceDrafts).some(([key, queue]) => key === (state.scope ?? 'comprehensive') ||
          (key !== 'comprehensive' && !scopes.has(key)) || !validQueue(queue, scopes.get(key))))) return false;
    if (state.pilotRetest !== undefined) {
      const ready = state.pilotRetest;
      const source = state.records.at(-1);
      if (!record(ready) || state.scope !== pilot.scope || source?.diagnostic?.version !== 3 ||
          ready.sourceId !== source.id || ready.answeredAt !== source.answeredAt || !pilot.validId(ready.id) ||
          state.pilotQuestions?.[ready.id] || !pilot.validEntry(ready.entry) || !pilotThemes(state, source).includes(ready.entry.draft.theme)) return false;
    }
    return state.exposures === undefined || (record(state.exposures) && Object.entries(state.exposures).every(([id, count]) =>
      Boolean(M.getQuestion(id)) && Number.isSafeInteger(count) && count > 0));
  }
  const validState = state => !!state && pilot.validateWithBank(state.pilotQuestions, () => validStateWithBank(state));
  return Object.freeze({ types, sections, scopeFor, scopeNamed, switchScope, empty, migrate, show, skip, undoSkip, openHelp, closeHelp,
    activeReview, pilotThemes, preparePilotRetest, takePilotRetest, submit, evaluate, completeReview, touch, displayForm, status, report, evidenceLabel,
    observations, plannerRequest, next, apply, validState, validSummary });
});
