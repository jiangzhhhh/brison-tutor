(() => {
  'use strict';

  const bridge = window.ProgressBridge;
  const exercise = window.EXERCISES.find(item => item.id === bridge.exerciseId);
  const { currentKey, schemaVersion, bankVersion } = exercise.storage;
  const M = window.ChineseDiagnostic;
  const flow = window.ChineseDiagnosticFlow;
  const review = window.ChineseDiagnosticReview;
  const coaching = window.ReviewCoaching;
  const app = document.getElementById('diagnostic-view');
  const notice = document.getElementById('storage-notice');
  const statusLink = document.getElementById('learning-status-link');
  const labels = { correct: '答对', partial: '部分正确', wrong: '答错', pending: '待评' };

  function validRecord(raw) {
    try {
      const record = JSON.parse(raw);
      if (record.exerciseId !== exercise.id || record.schemaVersion !== schemaVersion ||
          !Number.isFinite(Date.parse(record.updatedAt))) return false;
      if (record.bankVersion === bankVersion) return flow.validState(record.data);
      return record.bankVersion === '1.0' && M.validData(record.data);
    } catch {
      return false;
    }
  }

  bridge.validateCurrent = validRecord;
  if (navigator.locks) bridge.withWriteLock = callback => navigator.locks.request(currentKey, callback);
  if (bridge.isManagementFrame) return;

  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const pinyin = value => `<span data-pinyin>${esc(value)}</span>`;
  const blank = value => esc(value).replace(/□/gu, '<span class="question-blank" role="img" aria-label="待填空格"></span>');
  const heading = title => `<h2 tabindex="-1" data-pinyin>${esc(title)}</h2>`;
  const card = content => `<section class="card">${content}</section>`;
  const log = (action, detail = {}) => console.log('[语文连续练习]', { at: new Date().toISOString(), action, ...detail });

  let state = flow.empty();
  let lastSaved = null;
  let backupRequired = false;
  let blocked = false;
  let queued = false;
  let view;
  let shownReview = null;
  let grading = null;
  let pendingPlan = false;
  let lastPlan;
  let pendingSummary;
  const pendingReview = new WeakSet();
  let client;
  let unavailable = 'API Key 未配置';
  let cooldownUntil = 0;

  function inform(text) {
    notice.textContent = text;
    notice.hidden = false;
  }

  function load() {
    try {
      lastSaved = localStorage.getItem(currentKey);
      if (lastSaved === null) return;
      if (!validRecord(lastSaved)) {
        blocked = true;
        if (!bridge.invalidated) inform('无法恢复上次进度，本次作答不会保存。');
        return;
      }
      const record = JSON.parse(lastSaved);
      backupRequired = record.bankVersion === '1.0';
      state = backupRequired ? flow.migrate(record.data) : record.data;
      if (!flow.validState(state)) {
        blocked = true;
        state = flow.empty();
        inform('无法恢复上次进度，本次作答不会保存。');
      }
    } catch {
      blocked = true;
      inform('无法读取浏览器存储，本次作答不会保存。');
    }
  }

  function write() {
    if (blocked || bridge.invalidated) return;
    try {
      if (localStorage.getItem(currentKey) !== lastSaved) {
        blocked = true;
        inform('进度已在其他页面更改，请刷新后继续。');
        return;
      }
      const raw = JSON.stringify({ exerciseId: exercise.id, schemaVersion, bankVersion, updatedAt: new Date().toISOString(), data: state });
      if (backupRequired) {
        const key = `${currentKey}:backup:1.0`;
        if (localStorage.getItem(key) === null) localStorage.setItem(key, lastSaved);
        if (localStorage.getItem(key) !== lastSaved || !validRecord(raw)) throw new Error('升级校验未通过');
      }
      localStorage.setItem(currentKey, raw);
      lastSaved = raw;
      backupRequired = false;
      notice.hidden = true;
    } catch {
      inform('进度保存失败，离开页面后可能丢失。');
    }
  }

  function save() {
    if (blocked || bridge.invalidated || queued) return;
    if (!bridge.withWriteLock) return write();
    queued = true;
    bridge.withWriteLock(() => {
      queued = false;
      write();
    }).catch(() => {
      queued = false;
      inform('进度保存失败，离开页面后可能丢失。');
    });
  }

  function mount(content, focus = true) {
    app.innerHTML = content;
    window.PinyinAid.annotate(app);
    if (focus) app.querySelector('h2')?.focus();
  }

  function material(question) {
    const aid = question.noPinyin ? '' : 'data-pinyin';
    const source = question.passage || question.context;
    return `${question.image ? `<img class="diagnostic-image" src="${esc(question.image)}" alt="${esc(question.imageAlt)}">` : ''}
      ${source ? `<div class="diagnostic-passage" ${aid}>${blank(source)}</div>` : ''}
      <p class="question diagnostic-question" ${aid}>${blank(question.stem)}</p>`;
  }

  function selection(question, answer, options) {
    const aid = question.noPinyin ? '' : 'data-pinyin';
    const order = question.kind === 'order';
    const chosen = order && Array.isArray(answer) ? answer : [];
    return `${order ? `<p class="order-preview" aria-live="polite"${question.noPinyin ? '' : ' data-pinyin'}>${chosen.length ?
      chosen.map((value, i) => `${i + 1}. ${esc(value)}`).join('　') : '按顺序点选'} </p>` : ''}
      <div class="options diagnostic-options" role="group" aria-label="${order ? '排序选项' : '选择答案'}">${options.map((value, i) =>
        `<button type="button" class="option" data-choice="${i}" aria-pressed="${order ? chosen.includes(value) : answer === value}" ${aid}>
          ${order && chosen.includes(value) ? `<span class="order-position">${chosen.indexOf(value) + 1}</span> ` : ''}${esc(value)}</button>`).join('')}</div>`;
  }

  function answerControl(question, answer, options = question.options, followup = false) {
    if (options?.length) return selection(question, answer, options);
    const value = typeof answer === 'string' ? answer : '';
    const long = question.kind === 'open';
    const paper = !followup && (question.kind === 'open' || question.allowPaper);
    return `${!question.paperOnly && answer !== true ? `<label class="answer-label" for="diagnostic-answer">${pinyin(long ? '输入你的作答' : '输入答案')}</label>
        ${long ? `<textarea id="diagnostic-answer" class="diagnostic-answer" maxlength="${M.textLimit}" data-answer>${esc(value)}</textarea>` :
          `<input id="diagnostic-answer" class="diagnostic-answer" type="text" autocomplete="off" maxlength="${M.textLimit}" data-answer value="${esc(value)}">`}` : ''}
      ${paper || question.paperOnly ? `<label class="paper-choice"><input type="checkbox" data-paper ${answer === true ? 'checked' : ''}>
        ${pinyin(question.oral ? '已完成口头作答' : '已在纸上写好')}</label>` : ''}`;
  }

  function icon() {
    const source = !client ? 'unavailable' : state.source === 'agent' ? 'agent' : 'local';
    const label = source === 'unavailable' ? unavailable : source === 'agent' ? 'Agent 出题' : '本地出题';
    return `<span class="diagnostic-source" data-question-source="${source}" title="${esc(label)}" aria-label="${esc(label)}" role="img"></span>`;
  }

  function launchPractice() {
    const item = flow.activeReview(state);
    if (item) return renderReview(item);
    if (grading) return renderGrading();
    if (flow.next(state)) save();
    renderCurrent();
    void schedulePlan();
  }

  function renderCurrent() {
    view = 'practice';
    shownReview = null;
    const item = state.current;
    const question = M.getQuestion(item.id);
    mount(card(`<h2 class="diagnostic-heading" tabindex="-1">${icon()}${pinyin(`第 ${state.records.length + 1} 题`)}</h2>
      ${material(question)}<form id="practice-form"><div id="answer-controls">${answerControl(question, item.answer, item.options)}</div>
      <p class="feedback" role="alert" id="response-notice"></p>
      <div class="actions"><button type="submit" class="primary" data-pinyin>确认答案</button></div></form>`));
    log('question-shown', { id: item.id, source: state.source, form: question.form });
  }

  function renderGrading() {
    view = 'grading';
    mount(card(`${heading('正在评阅')}${material(M.getQuestion(grading.id))}<p role="status" data-pinyin>正在核对这道题的作答。</p>`));
  }

  function renderReview(item) {
    const change = view !== 'review' || shownReview !== item;
    view = 'review';
    shownReview = item;
    const original = M.getQuestion(item.id);
    if (change) {
      mount(card(`${heading('再想一步')}<form id="review-form"><div class="diagnostic-review-layout">
        <div>${material(original)}</div><div id="diagnostic-slider" class="diagnostic-slider"></div></div>
        <div class="diagnostic-review-footer"><p class="feedback" role="alert" id="response-notice"></p>
        <p role="status" id="review-waiting" hidden data-pinyin>正在准备追问。</p>
        <div class="actions"><button class="primary" type="submit" data-pinyin>确认答案</button></div></div></form>`));
    }
    const guided = item.diagnostic.coaching;
    if (guided && !guided.done) {
      const plan = review.coachingFor(item);
      const { step } = plan;
      const result = guided.result;
      const button = app.querySelector('#review-form button[type="submit"]');
      button.disabled = false;
      button.textContent = result ? '继续练习' : step.kind === 'paper' ? '我已修改' : '确认答案';
      window.PinyinAid.annotate(button);
      const feedback = !result ? '' : result.correct === null ? '这次修改已记下。' :
        result.correct ? '这一步答对了。' : `这一步可这样答：${plan.expected}`;
      const options = step.kind === 'order' ? item.options : step.options;
      const content = result ?
        `<p class="review-guidance" role="status" ${original.noPinyin ? '' : 'data-pinyin'}>${esc(feedback)}</p>
         ${plan.explanation ? `<p class="diagnostic-original" data-pinyin>${esc(plan.explanation)}</p>` : ''}` :
        `<p class="review-guidance" data-pinyin>${esc(plan.hint)}</p><p class="question diagnostic-question" data-pinyin>${esc(step.stem)}</p>
         <div id="answer-controls">${step.kind === 'paper' ? '' :
           answerControl({ ...step, noPinyin: original.noPinyin }, guided.draft, options, true)}</div>`;
      showReviewSlide(result ? '看一看' : '按提示试一次', content, change);
      return;
    }
    if (!item.diagnostic.selection) {
      const choices = review.available(item);
      if (client && choices.length > 1) {
        app.querySelector('#review-waiting').hidden = false;
        app.querySelector('#review-form button[type="submit"]').disabled = true;
        void selectReview(item, choices);
        return;
      }
      review.choose(item, choices[0].id, 'local');
      save();
    }
    app.querySelector('#review-waiting').hidden = true;
    app.querySelector('#review-form button[type="submit"]').disabled = false;
    const step = review.pickStep(item);
    const order = item.diagnostic.attempts.length + 1;
    const opts = step.kind === 'order' ? item.options : step.options;
    showReviewSlide(`第 ${order} 问`, `<p class="question diagnostic-question" ${original.noPinyin ? '' : 'data-pinyin'}>${blank(step.stem)}</p>
      <div id="answer-controls">${answerControl({ ...step, noPinyin: original.noPinyin }, item.diagnostic.draft, opts, true)}</div>`, change);
    log('review-step', { id: item.id, step: step.id, focus: step.focus });
  }

  function showReviewSlide(title, content, change) {
    const slide = document.createElement('section');
    slide.className = 'diagnostic-slide';
    slide.innerHTML = `<h3 tabindex="-1" data-pinyin>${esc(title)}</h3>${content}`;
    const slider = app.querySelector('#diagnostic-slider');
    const previous = slider.lastElementChild;
    if (previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (slider.firstElementChild !== previous) slider.firstElementChild.remove();
      previous.inert = true;
      previous.querySelector('#answer-controls')?.removeAttribute('id');
      slider.append(slide);
      previous.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], 200).finished.then(() => previous.remove()).catch(() => {});
      slide.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], 200);
    } else slider.replaceChildren(slide);
    window.PinyinAid.annotate(slide);
    if (!change) slide.querySelector('h3').focus({ preventScroll: true });
  }

  async function selectReview(item, choices) {
    if (pendingReview.has(item)) return;
    pendingReview.add(item);
    const question = M.getQuestion(item.id);
    const decision = await callAgent('review', api => api.chooseReviewStep({
      subject: 'chinese', reviewKind: 'question', question: question.stem, context: question.context,
      original: { answer: item.answer, expected: question.correct, checks: item.review },
      candidates: choices.map(({ id, focus }) => ({ id, focus }))
    }));
    pendingReview.delete(item);
    if (bridge.invalidated || item !== flow.activeReview(state)) return;
    const selected = choices.find(step => step.id === decision);
    if (!review.choose(item, (selected ?? choices[0]).id, selected ? 'agent' : 'local')) return;
    save();
    log('review-decision', { id: item.id, ...item.diagnostic.selection });
    if (view === 'review' && shownReview === item) renderReview(item);
  }

  const requestKey = () => `${state.revision}|${state.current?.id}`;
  async function schedulePlan() {
    if (pendingPlan || view !== 'practice' || lastPlan === requestKey() || bridge.invalidated) return;
    const request = flow.plannerRequest(state);
    if (!request.slots) return;
    const key = lastPlan = requestKey();
    pendingPlan = true;
    log('plan-input', { current: request.current, candidates: request.candidates, last: request.answers.at(-1) });
    const decision = await callAgent('plan', api => api.planAssessment(request));
    if (!bridge.invalidated && flow.apply(state, request, decision)) {
      save();
      statusLink.toggleAttribute('data-pause-suggested', Boolean(state.advice));
      if (view === 'practice') {
        const marker = app.querySelector('.diagnostic-source');
        if (marker && !client) marker.outerHTML = icon();
      }
      log('plan-applied', { source: state.nextSource, action: decision?.action, selected: state.buffer, reason: decision?.reason });
    }
    pendingPlan = false;
    if (key !== requestKey() && view === 'practice') void schedulePlan();
  }

  async function callAgent(operation, use) {
    if (!client || Date.now() < cooldownUntil) return;
    try {
      return await use(client);
    } catch (error) {
      if (['authorization', 'balance'].includes(error?.code)) {
        unavailable = error.code === 'authorization' ? 'API Key 授权失败' : 'API Key 余额不足';
        client = undefined;
      }
      if (error?.code === 'rate_limit') cooldownUntil = Date.now() + 10000;
      log('agent-fallback', { operation, code: error?.code ?? 'network' });
    }
  }

  async function checkOpen(item) {
    const question = M.getQuestion(item.id);
    if (!client || question.kind !== 'open' || item.answer === true || question.paperOnly ||
        question.manualRubric !== undefined) return false;
    grading = item;
    renderGrading();
    const rows = question.rubric.map((criterion, index) => ({
      id: `rubric-${index}`, question: [question.passage, question.context, question.stem].filter(Boolean).join('\n'),
      answer: item.answer, rubric: criterion
    }));
    const result = await callAgent('grade', api => api.grade(rows));
    const decisions = result?.items;
    if (!bridge.invalidated && decisions?.length === rows.length &&
        decisions.every(result => ['correct', 'incorrect'].includes(result.verdict))) {
      if (flow.evaluate(state, item, decisions.map(result => result.verdict === 'correct'), {
        source: 'agent', evidence: decisions.map(result => result.evidence.slice(0, 300))
      })) save();
    }
    grading = null;
    if (view === 'grading') launchPractice();
    else if (view === 'status') renderStatus(false);
    return true;
  }

  function countsText(counts) {
    return `${counts.total} 题 · ${counts.correct} 对 · ${counts.wrong} 错${counts.partial ? ` · ${counts.partial} 部分正确` : ''}
      ${counts.pending ? ` · ${counts.pending} 待评` : ''}`.trim();
  }
  function band(counts) {
    return `<div class="diagnostic-band" aria-hidden="true">${Object.keys(labels).map(status =>
      `<span class="${status}" style="flex:${counts[status]}"></span>`).join('')}</div>`;
  }
  const blocks = rows => [...new Set(rows.map(row => row.section))];
  const sumCounts = rows => rows.reduce((sum, row) => {
    for (const key of Object.keys(sum)) sum[key] += row.counts[key];
    return sum;
  }, { total: 0, correct: 0, partial: 0, wrong: 0, pending: 0 });

  function answerText(item) {
    return item.answer === true ? (M.getQuestion(item.id).oral ? '已口头作答' : '已在纸上作答') :
      Array.isArray(item.answer) ? item.answer.join(' → ') : item.answer;
  }
  function assessPanel(item, index) {
    const q = M.getQuestion(item.id);
    const criterion = M.criteria(q, item.answer);
    return `<details><summary data-pinyin>${esc(flow.displayForm(q).label)} · ${grading === item ? '正在评阅' : '待评'}</summary>
      ${material(q)}<p class="diagnostic-original" data-pinyin>${esc(answerText(item))}</p>
      ${q.example ? `<details><summary data-pinyin>参考示例</summary><p class="diagnostic-original" data-pinyin>${esc(q.example)}</p></details>` : ''}
      ${grading === item ? '' : `<form data-manual="${index}"><fieldset class="diagnostic-rubric"><legend data-pinyin>勾选达到的要求</legend>
        ${criterion.map((criterion, index) => `<label><input type="checkbox" name="criterion" value="${index}">${pinyin(criterion)}</label>`).join('')}</fieldset>
        <label class="answer-label" for="note-${index}" data-pinyin>评阅备注</label><input class="diagnostic-answer" id="note-${index}" name="note" maxlength="${M.noteLimit}">
        <div class="actions"><button type="submit" class="primary" data-pinyin>保存评阅</button></div></form>`}</details>`;
  }

  const summaryText = summary => summary ? `<p data-pinyin>${esc(summary.overview)}</p><ul class="rows">
    ${summary.findings.map(row => `<li><h3 data-pinyin>${esc(row.observation)}</h3><p data-pinyin>${esc(row.practice)}</p></li>`).join('')}</ul>` : '';

  function renderStatus(focus = true) {
    view = 'status';
    const { groups, total } = flow.report(state);
    const sections = blocks(groups);
    const pending = state.records.map((item, index) => [item, index]).filter(([item]) => flow.status(item) === 'pending');
    const history = state.records.map((item, index) => [item, index]).filter(([item]) => flow.status(item) !== 'pending').slice(-12).reverse();
    const remaining = groups.filter(row => !row.counts.total).length;
    mount([
      card(`${heading('学习情况')}<p data-pinyin>${countsText(total)} · ${remaining} 类未测</p>${band(total)}
        ${state.advice ? `<p data-pinyin>可以休息一下。 ${esc(state.advice)}</p>` : ''}
        <div id="diagnostic-summary" aria-live="polite">${summaryText(state.summary)}</div>
        <div class="actions"><a href="#" class="primary" data-pinyin>继续练习</a></div>`),
      card(`${heading('板块表现')}<ul class="performance-groups">${sections.map(section => {
        const rows = groups.filter(row => row.section === section);
        const counts = sumCounts(rows);
        return `<li><h3 data-pinyin>${esc(section)}</h3>${band(counts)}
          <small data-pinyin>已测 ${rows.filter(row => row.counts.total).length} / ${rows.length} 类 · ${countsText(counts)}</small></li>`;
      }).join('')}</ul>`),
      pending.length ? card(`${heading('待评作答')}${pending.map(([item, index]) => assessPanel(item, index)).join('')}`) : '',
      card(`${heading('题型分布')}${sections.map(section => {
        const rows = groups.filter(row => row.section === section);
        return `<details data-group="${esc(section)}"><summary data-pinyin>${esc(section)} · ${countsText(sumCounts(rows))}</summary>
          <ul class="rows">${rows.map(row => `<li><h3 data-pinyin>${esc(row.label)}</h3><small data-pinyin>
            ${row.counts.total ? countsText(row.counts) : '未测'}</small><details class="variant-distribution"><summary data-pinyin>
            已测 ${row.forms.filter(form => form.counts.total).length} / ${row.forms.length} 种问法</summary>
            <ul class="rows">${row.forms.map(form => `<li><p data-pinyin>${esc(form.label)}</p><small data-pinyin>
              ${form.counts.total ? countsText(form.counts) : '未测'}</small></li>`).join('')}</ul></details></li>`).join('')}</ul></details>`;
      }).join('')}`),
      history.length ? card(`${heading('近期作答')}${history.map(([item]) => `<details><summary data-pinyin>
        ${esc(flow.displayForm(M.getQuestion(item.id)).label)} · ${labels[flow.status(item)]}</summary>${material(M.getQuestion(item.id))}
        <p class="diagnostic-original" data-pinyin>${esc(answerText(item))}</p>
        ${item.diagnostic?.finding ? `<p data-pinyin>追问记录 · ${esc(item.diagnostic.finding.label)}</p>` : ''}
        ${item.diagnostic?.coaching?.done ? `<p data-pinyin>看提示后 · ${item.diagnostic.coaching.result.correct === null ?
          '已修改' : item.diagnostic.coaching.result.correct ? '答对' : '仍需练习'}</p>` : ''}
        ${item.note ? `<p class="diagnostic-original" data-pinyin>${esc(item.note)}</p>` : ''}
        ${item.evidence ? `<ul class="rows">${item.evidence.map(detail => `<li data-pinyin>${esc(detail)}</li>`).join('')}</ul>` : ''}</details>`).join('')}`) : ''
    ].join(''), focus);
    statusLink.setAttribute('aria-current', 'page');
    if (total.total && !state.summary) void refreshSummary(groups, total);
  }

  async function refreshSummary(groups, total) {
    const revision = state.revision;
    if (!client || pendingSummary === revision) return;
    pendingSummary = revision;
    const value = await callAgent('summary', api => api.summarizeAssessment({
      subject: 'chinese', streaming: true, total, answers: flow.observations(state),
      history: groups.map(row => ({ type: row.label, counts: row.counts, forms: row.forms
        .filter(form => form.counts.total).map(form => ({ name: form.label, counts: form.counts })) }))
    }));
    if (!bridge.invalidated && state.revision === revision && flow.validSummary(value)) {
      state.summary = { overview: value.overview, findings: value.findings.map(({ observation, practice }) => ({ observation, practice })) };
      save();
      const panel = app.querySelector('#diagnostic-summary');
      if (panel) {
        panel.innerHTML = summaryText(state.summary);
        window.PinyinAid.annotate(panel);
      }
    }
    if (pendingSummary === revision) pendingSummary = undefined;
  }

  function openRoute() {
    if (location.hash === '#learning-status' || location.hash.startsWith('#history') || location.hash === '#result') renderStatus();
    else {
      statusLink.removeAttribute('aria-current');
      launchPractice();
    }
  }

  function changeAnswer(answer) {
    if (view === 'practice') {
      if (!M.validAnswer(M.getQuestion(state.current.id), answer)) return;
      state.current.answer = answer;
    } else if (view === 'review') {
      const guided = shownReview.diagnostic.coaching;
      if (guided ? !coaching.update(guided, review.coachingFor(shownReview), answer) : !review.update(shownReview, answer)) return;
    } else return;
    app.querySelector('#response-notice').textContent = '';
    save();
  }

  app.addEventListener('click', event => {
    const button = event.target.closest('[data-choice]');
    if (!button || button.closest('[inert]') || !['practice', 'review'].includes(view)) return;
    const item = view === 'practice' ? state.current : shownReview;
    const guided = view === 'review' && item.diagnostic.coaching;
    const original = M.getQuestion(item.id);
    const q = view === 'practice' ? original : { ...(guided ? review.coachingFor(item).step : review.pickStep(item)), noPinyin: original.noPinyin };
    const previous = view === 'practice' ? item.answer : guided ? guided.draft : item.diagnostic.draft;
    const options = view === 'practice' || q.kind === 'order' ? item.options : q.options;
    const index = Number(button.dataset.choice);
    const option = options[index];
    const order = q.kind === 'order';
    const chosen = order && Array.isArray(previous) ? previous : [];
    const next = order ? chosen.includes(option) ? chosen.filter(value => value !== option) : [...chosen, option] :
      previous === option ? null : option;
    changeAnswer(next);
    const controls = app.querySelector('#answer-controls');
    controls.innerHTML = selection(q, next, options);
    window.PinyinAid.annotate(controls);
    controls.querySelectorAll('[data-choice]')[index]?.focus({ preventScroll: true });
  });

  app.addEventListener('input', event => {
    if (event.target.matches('[data-answer]') && !event.target.closest('[inert]')) changeAnswer(event.target.value);
  });

  app.addEventListener('change', event => {
    if (!event.target.matches('[data-paper]') || view !== 'practice') return;
    changeAnswer(event.target.checked ? true : null);
    const controls = app.querySelector('#answer-controls');
    controls.innerHTML = answerControl(M.getQuestion(state.current.id), state.current.answer, state.current.options);
    window.PinyinAid.annotate(controls);
    controls.querySelector('[data-paper]')?.focus({ preventScroll: true });
  });

  app.addEventListener('submit', async event => {
    const form = event.target;
    event.preventDefault();
    if (form.id === 'practice-form' && view === 'practice') {
      const item = flow.submit(state);
      if (!item) return reportBlank();
      save();
      log('answer-confirmed', { id: item.id, result: flow.status(item) });
      if (flow.status(item) === 'pending' && await checkOpen(item)) return;
      launchPractice();
    } else if (form.id === 'review-form' && view === 'review') {
      const item = shownReview;
      const guided = item.diagnostic.coaching;
      if (guided) {
        if (guided.result) {
          coaching.proceed(guided);
          flow.touch(state);
          save();
          log('review-guidance', { id: item.id, assisted: guided.result });
          launchPractice();
        } else {
          if (!coaching.submit(guided, review.coachingFor(item))) return reportBlank();
          save();
          renderReview(item);
        }
        return;
      }
      if (!shownReview.diagnostic.selection) return;
      if (!flow.completeReview(state)) return reportBlank();
      if (item.diagnostic.finding) {
        log('review-completed', { id: item.id, original: item.answer, attempts: item.diagnostic.attempts, finding: item.diagnostic.finding });
        const guided = coaching.start(review.coachingFor(item));
        if (guided) item.diagnostic.coaching = guided;
      }
      save();
      if (item.diagnostic.finding && !item.diagnostic.coaching) launchPractice();
      else renderReview(item);
    } else if (form.dataset.manual !== undefined && view === 'status') {
      const item = state.records[Number(form.dataset.manual)];
      if (!item) return;
      const selected = new FormData(form);
      const flags = M.criteria(M.getQuestion(item.id), item.answer).map((_, index) => selected.getAll('criterion').includes(String(index)));
      if (flow.evaluate(state, item, flags, { note: selected.get('note') })) {
        save();
        renderStatus(false);
      }
    }
  });

  function reportBlank() {
    const feedback = app.querySelector('#response-notice');
    feedback.textContent = '请先完成这一问。';
    feedback.dataset.pinyin = '';
    window.PinyinAid.annotate(feedback);
  }

  try {
    const apiKey = window.BrisonGrading.consumeApiKey(location, history, document, entry => log(entry.action, entry));
    if (apiKey) client = window.BrisonGrading.createClient({ apiKey, timeoutMs: 8000,
      onTrace: entry => log(entry.action, entry) });
  } catch {
    unavailable = 'API Key 不可用';
  }
  log('agent-ready', { enabled: Boolean(client) });
  load();
  if (backupRequired) save();
  statusLink.toggleAttribute('data-pause-suggested', Boolean(state.advice));
  window.addEventListener('hashchange', openRoute);
  openRoute();
})();
