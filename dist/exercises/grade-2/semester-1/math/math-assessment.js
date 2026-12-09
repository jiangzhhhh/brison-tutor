(() => {
  'use strict';

  const bridge = window.ProgressBridge;
  const exercise = window.EXERCISES.find(item => item.id === bridge.exerciseId);
  const { currentKey, schemaVersion } = exercise.storage;
  const bank = window.MathAssessmentBank;
  const model = window.MathAssessment;
  const seatReview = window.MathSeatReview;
  const { bankVersion } = bank;

  function validRecord(raw, version = bankVersion) {
    try {
      const record = JSON.parse(raw);
      return record.exerciseId === exercise.id && record.schemaVersion === schemaVersion && record.bankVersion === version &&
        model.validTimestamp(record.updatedAt) && model.validData(record.data);
    } catch {
      return false;
    }
  }

  bridge.validateCurrent = validRecord;
  if (navigator.locks) bridge.withWriteLock = callback => navigator.locks.request(currentKey, callback);
  if (bridge.isManagementFrame) return;

  const app = document.getElementById('assessment');
  const historyLink = document.getElementById('history-link');
  const notice = document.getElementById('storage-error');
  const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
  const statuses = { correct: '正确', wrong: '答错', blank: '未答完' };
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const pinyin = value => `<span data-pinyin>${escape(value)}</span>`;
  const button = (action, label, style = 'secondary', extra = '') =>
    `<button type="button" class="${style}" data-action="${action}" ${extra}>${pinyin(label)}</button>`;
  const heading = text => `<h2 tabindex="-1" data-pinyin>${escape(text)}</h2>`;
  const card = content => `<section class="card">${content}</section>`;
  const groupsByType = new Map(bank.types.map(type => [type.id, type.group]));
  let state = model.emptyState();
  let lastSaved = null;
  let blocked = false;
  let pendingUpgrade = false;
  let view = 'menu';
  let unansweredOnly = false;
  let selectedReport = null;
  let seatClient = null;
  let pendingSeat = null;
  let adaptiveClient = null;
  let pendingAdaptive = null;

  function storageError(message) {
    notice.hidden = false;
    notice.textContent = message;
  }

  function load() {
    try {
      lastSaved = localStorage.getItem(currentKey);
      if (lastSaved === null) return;
      pendingUpgrade = validRecord(lastSaved, '1.0');
      if (validRecord(lastSaved) || pendingUpgrade) {
        state = JSON.parse(lastSaved).data;
      } else {
        blocked = true;
        if (!bridge.invalidated) storageError('无法恢复上次作答，本次作答不会保存。');
      }
    } catch {
      blocked = true;
      storageError('无法读取浏览器存储，本次作答不会保存。');
    }
  }

  function persist() {
    if (blocked || bridge.invalidated) return;
    try {
      if (localStorage.getItem(currentKey) !== lastSaved) {
        blocked = true;
        storageError('进度已在其他页面更改，请刷新后继续。');
        return;
      }
      const raw = JSON.stringify({ exerciseId: exercise.id, schemaVersion, bankVersion, updatedAt: new Date().toISOString(), data: state });
      if (pendingUpgrade) {
        const backupKey = `${currentKey}:backup:1.0`;
        const backup = localStorage.getItem(backupKey);
        if (backup === null) localStorage.setItem(backupKey, lastSaved);
        if (localStorage.getItem(backupKey) !== lastSaved || !validRecord(raw)) {
          throw new Error('无法核验数学摸底进度升级');
        }
      }
      localStorage.setItem(currentKey, raw);
      lastSaved = raw;
      pendingUpgrade = false;
      notice.hidden = true;
    } catch {
      storageError('进度保存失败，离开页面后可能丢失。');
    }
  }

  function save() {
    if (bridge.withWriteLock) return bridge.withWriteLock(persist).catch(() => storageError('进度保存失败，离开页面后可能丢失。'));
    return persist();
  }

  function mount(html, focus) {
    app.innerHTML = html;
    window.PinyinAid.annotate(document);
    if (focus) app.querySelector('h2')?.focus();
  }

  function questionText(question) {
    return `<p class="question" data-pinyin>${escape(question.prompt)}</p>${question.diagram ? '<div data-diagram></div>' : ''}`;
  }

  function draw(container, question) {
    if (question.diagram) window.MathAssessmentDiagrams.render(container.querySelector('[data-diagram]'), question.diagram);
  }

  function statText(counts) {
    return `${counts.total} 题 · ${counts.correct} 对 · ${counts.wrong} 错 · ${counts.blank} 未答完`;
  }

  function bar(counts) {
    return `<div class="bar" aria-hidden="true"><span style="flex:${counts.correct}"></span><span style="flex:${counts.wrong}"></span><span style="flex:${counts.blank}"></span></div>`;
  }

  function measure(round) {
    return model.summarize(round).total;
  }

  function groupedRows(rows, renderRow, renderGroup = group => group) {
    const groups = [...new Set(rows.map(row => row.group))];
    return groups.map(group => {
      const groupRows = rows.filter(row => row.group === group);
      return `<details data-group="${escape(group)}"><summary data-pinyin>${escape(renderGroup(group, groupRows))}</summary>
        <ul class="rows">${groupRows.map(renderRow).join('')}</ul></details>`;
    }).join('');
  }

  function renderPlan(mode) {
    const length = app.querySelector('#plan-length');
    const preview = app.querySelector('#plan-distribution').closest('details');
    const start = app.querySelector('#start-round');
    preview.hidden = mode === 'adaptive';
    if (mode === 'adaptive') {
      length.textContent = `智能测验 · 最多 ${model.adaptiveLimit} 题`;
      window.PinyinAid.annotate(length);
      return;
    }
    const profile = model.profile(state.history, state.seatReview?.history);
    const entries = model.plan(mode, profile);
    const count = entries.reduce((total, entry) => total + entry.count, 0);
    const types = entries.filter(entry => entry.count).length;
    const transfers = entries.reduce((total, entry) => total + entry.transfer, 0);
    const expanded = new Set([...app.querySelectorAll('#plan-distribution details[open]')].map(details => details.dataset.group));
    length.textContent = count ? `重点复测 · ${types} 类 · ${count} 题 · 其中迁移题 ${transfers} 道` : '本次没有待复测的题。';
    const distribution = app.querySelector('#plan-distribution');
    distribution.innerHTML = groupedRows(entries, entry => {
      const counts = profile[entry.id];
      const status = state.history.length || entry.status === 'weak' ? ` · ${model.labels[entry.status]}` : '';
      const quota = entry.transfer ? `（含 ${entry.transfer} 道迁移题）` : '';
      return `<li>${pinyin(entry.title)}<br><small data-pinyin>本次 ${entry.count} 题${quota}${status}${counts.total ? ` · 历史 ${statText(counts)}` : ''}</small></li>`;
    });
    for (const details of distribution.querySelectorAll('details')) details.open = expanded.has(details.dataset.group);
    start.disabled = count === 0;
    window.PinyinAid.annotate(app);
  }

  function renderMenu(focus = false) {
    view = 'menu';
    const round = state.draft;
    const progress = round?.mode === 'adaptive' ? `已确认 ${round.current} 题` : round &&
      `已答完 ${round.questionIds.length - measure(round).blank} / ${round.questionIds.length} 题`;
    const current = round ? card(`${heading('继续上次测验')}<p data-pinyin>${escape(model.modes[round.mode])} · ${progress}</p>
      ${button('continue', '继续练习', 'primary')}`) : card(`${heading('开始测验')}
      <p id="plan-length" role="status" data-pinyin></p>
      <details><summary data-pinyin>查看出题分布${state.history.length ? '与掌握情况' : ''}</summary>
      ${state.history.length ? `<p class="muted" data-pinyin>至少 ${model.minimumMastery} 道不同题跨两次独立答对。含迁移题的题型还需两轮迁移题均答对。</p>` : ''}<div id="plan-distribution"></div></details>
      <div class="actions">${button('start', '开始测验', 'primary', 'id="start-round"')}</div>`);
    mount(current, focus);
    if (!round) renderPlan(adaptiveClient ? 'adaptive' : 'review');
  }

  function renderHistory() {
    view = 'history';
    const history = state.history.length ? `<ul class="rows history-list">${state.history.map((item, index) => {
      const summary = `${dateFormat.format(new Date(item.finishedAt))} · ${model.modes[item.mode]} · ${statText(measure(item))}`;
      return `<li><a class="secondary" href="#history/${index + 1}">${pinyin(summary)}</a></li>`;
    }).reverse().join('')}</ul>` : '<p class="muted" data-pinyin>暂无已提交记录。</p>';
    mount(card(`${heading('历史测验')}${history}
      <div class="actions"><a class="secondary route-link" href="#">${pinyin('返回测验首页')}</a></div>`), true);
  }

  function renderRoute(focus) {
    if (location.hash === '#seat-review') {
      historyLink.removeAttribute('aria-current');
      startSeatTrial();
      return;
    }
    const match = /^#history(?:\/(\d+))?$/.exec(location.hash);
    if (!match) {
      historyLink.removeAttribute('aria-current');
      renderMenu(focus);
      return;
    }
    historyLink.setAttribute('aria-current', 'page');
    const index = Number(match[1]) - 1;
    if (state.history[index]) renderResult(index, true);
    else renderHistory();
  }

  function getCurrent() {
    return bank.getQuestion(state.draft.questionIds[state.draft.current]);
  }

  const hasAnswer = (values = []) => values.some(value => value.trim() !== '');
  const nextLabel = values => hasAnswer(values) ? '下一题' : '先跳过';
  const answerLabel = (index, complete, started) =>
    `第 ${index + 1} 题 · ${complete ? '已答' : started ? '未答完' : '未作答'}`;

  function answerFields(question, values, group = 'answer') {
    return `<div class="fields">${question.fields.map((field, index) => field.options ?
      `<fieldset><legend data-pinyin>${escape(field.label)}</legend><div class="options">${field.options.map(option =>
        `<label class="option"><input type="radio" name="${group}-${index}" data-answer="${index}" value="${escape(option)}"${values[index] === option ? ' checked' : ''}>${pinyin(option)}</label>`).join('')}</div></fieldset>` :
      `<label class="numeric">${pinyin(field.label)}<input type="text" data-answer="${index}" maxlength="3" inputmode="numeric" autocomplete="off" value="${escape(values[index])}"></label>`).join('')}</div>`;
  }

  function renderAdaptive() {
    view = 'adaptive';
    const round = state.draft;
    const question = bank.getQuestion(round.questionIds[round.current]);
    if (!question) {
      const message = round.adaptive.stop ? '正在生成测验总结。' : '正在准备下一题。';
      mount(card(`${heading('智能测验')}<p role="status" data-pinyin>${message}</p>
        <div class="actions">${button('menu', '返回测验首页')}</div>`), true);
      return;
    }
    mount(card(`${heading(`第 ${round.current + 1} 题`)}${questionText(question)}
      <form id="adaptive-answer-form">${answerFields(question, round.answers[question.id] ?? model.emptyAnswers(question))}
      <p class="feedback" id="adaptive-answer-notice" role="alert" data-pinyin></p>
      <p class="muted" id="adaptive-status" role="status" data-pinyin></p>
      <div class="actions"><button type="submit" class="primary" data-pinyin>确认答案</button>
      ${button('menu', '返回测验首页')}</div></form>`), true);
    draw(app, question);
    updateAdaptiveStatus(round);
  }

  function updateAdaptiveStatus(round) {
    const status = app.querySelector('#adaptive-status');
    if (!status) return;
    const message = round.adaptive.stop ? '答完这题后生成总结。' :
      round.adaptive.source === 'local' ? '暂用题库继续出题。' : '';
    if (status.dataset.message === message) return;
    status.dataset.message = message;
    status.textContent = message;
    window.PinyinAid.annotate(status);
  }

  async function assessAdaptive() {
    const round = state.draft;
    if (round?.mode !== 'adaptive' || pendingAdaptive === round) return;
    pendingAdaptive = round;
    const currentRound = () => state.draft === round && !bridge.invalidated;
    try {
      while (currentRound()) {
        if (round.adaptive.stop) {
          if (round.current < round.questionIds.length) return;
          let summary;
          try {
            summary = await adaptiveClient?.summarizeAssessment({ answers: model.adaptiveEvidence(round) });
          } catch {
            // 总结接口失败时用实际作答生成本地总结。
          }
          if (!currentRound()) return;
          const index = model.finishAdaptive(state, summary);
          await save();
          if (view === 'adaptive') {
            location.hash = `history/${index + 1}`;
          } else if (view === 'menu') renderMenu();
          return;
        }
        if (round.adaptive.reviewed === round.current) return;
        const request = model.adaptiveRequest(round, state.history, { seatTrials: state.seatReview?.history });
        let decision;
        try {
          decision = await adaptiveClient?.planAssessment(request);
        } catch {
          // 保留已经准备的题，并从本地题库补充。
        }
        if (!currentRound()) return;
        if (!model.applyAdaptivePlan(round, request, decision)) continue;
        save();
        if (view === 'adaptive') {
          if (request.current === null) renderAdaptive();
          else updateAdaptiveStatus(round);
        }
      }
    } finally {
      pendingAdaptive = null;
    }
  }

  function changeAdaptiveAnswer(index, value) {
    const round = state.draft;
    const question = bank.getQuestion(round.questionIds[round.current]);
    if (!question?.fields[index] || !model.validAnswer(question.fields[index], value)) return;
    (round.answers[question.id] ??= model.emptyAnswers(question))[index] = value;
    app.querySelector('#adaptive-answer-notice').textContent = '';
    save();
  }

  function resumeAdaptive() {
    renderAdaptive();
    void assessAdaptive();
  }

  function mountSeatTrial(question) {
    mount(card(`${heading('座位够不够')}
      <form id="seat-trial-form">
        <div class="seat-layout">
          <div class="seat-scene">${questionText(question)}</div>
          <div class="seat-slider" id="seat-slider"></div>
        </div>
        <div class="seat-footer">
          <div class="seat-feedback">
            <p id="seat-answer-notice" role="alert" class="feedback" data-pinyin></p>
            <p id="seat-status" role="status" data-pinyin></p>
          </div>
          <div class="actions"><button id="seat-confirm" class="primary" type="submit" data-pinyin>确认答案</button>
          ${button('menu', '返回测验首页')}</div>
        </div>
      </form>`), true);
    draw(app, question);
  }

  function showSeatSlide(title, content = '') {
    const slider = app.querySelector('#seat-slider');
    const previous = slider.lastElementChild;
    const slide = document.createElement('section');
    slide.className = 'seat-slide';
    slide.innerHTML = `<h3 tabindex="-1" data-pinyin>${escape(title)}</h3>${content}`;

    if (previous && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (slider.firstElementChild !== previous) slider.firstElementChild.remove();
      previous.inert = true;
      slider.append(slide);
      const motion = { duration: 220, easing: 'ease-out' };
      const exit = previous.animate({ transform: ['translateX(0)', 'translateX(-100%)'] }, motion);
      exit.addEventListener('finish', () => previous.remove());
      slide.animate({ transform: ['translateX(100%)', 'translateX(0)'] }, motion);
    } else {
      slider.replaceChildren(slide);
    }
    window.PinyinAid.annotate(slide);
    if (previous) slide.querySelector('h3').focus({ preventScroll: true });
  }

  function showSeatWaiting(waiting) {
    const status = app.querySelector('#seat-status');
    const slider = app.querySelector('#seat-slider');
    const confirm = app.querySelector('#seat-confirm');
    if (waiting && slider.contains(document.activeElement)) confirm.focus({ preventScroll: true });
    if (waiting && slider.lastElementChild) slider.lastElementChild.inert = true;
    confirm.setAttribute('aria-disabled', String(waiting));
    status.textContent = waiting ? '正在准备追问。' : '';
    window.PinyinAid.annotate(status);
  }

  function renderSeatTrial(trial) {
    const entering = view !== 'seat-trial';
    view = 'seat-trial';
    const question = seatReview.questionFor(trial);
    if (entering) mountSeatTrial(question);

    if (trial.original === null) {
      showSeatSlide('原题', answerFields(question, [trial.draft], 'seat-original'));
    } else if (trial.current) {
      const step = seatReview.stepsFor(trial).find(item => item.id === trial.current.stepId);
      showSeatSlide(`第 ${trial.attempts.length + 1} 问 · ${step.title}`,
        `<p class="question" data-pinyin>${escape(step.prompt)}</p>${answerFields(step, trial.current.answers, `seat-${step.id}`)}`);
      showSeatWaiting(false);
    } else {
      showSeatWaiting(true);
    }
  }

  function renderSeatComplete(trial) {
    if (view !== 'seat-trial') mountSeatTrial(seatReview.questionFor(trial));
    view = 'seat-complete';
    showSeatSlide('已完成');
    const next = app.querySelector('#seat-confirm');
    next.type = 'button';
    next.dataset.action = 'seat-start';
    next.textContent = '再试一题';
    window.PinyinAid.annotate(next);
    showSeatWaiting(false);
  }

  async function continueSeatTrial(trial) {
    if (seatReview.evaluate(trial)) {
      seatReview.finish(state.seatReview);
      save();
      renderSeatComplete(trial);
      return;
    }
    renderSeatTrial(trial);
    const choices = seatReview.available(trial);
    if (!choices.length || pendingSeat === trial) return;
    pendingSeat = trial;
    let stepId = choices[0].id;
    let source = 'local';
    if (seatClient) {
      try {
        stepId = await seatClient.chooseReviewStep(seatReview.requestContext(trial, choices));
        source = 'agent';
      } catch {
        // 连接失败时仍然能完成同一追问流程。
      }
    }
    pendingSeat = null;
    if (state.seatReview.current !== trial || !seatReview.select(trial, stepId, source)) return;
    save();
    if (view === 'seat-trial') renderSeatTrial(trial);
  }

  function startSeatTrial() {
    const records = state.seatReview ??= seatReview.empty();
    if (!records.current) {
      records.current = seatReview.start(records.history);
      save();
    }
    continueSeatTrial(records.current);
  }

  function changeSeatAnswer(index, value) {
    const trial = state.seatReview.current;
    if (trial.original === null) trial.draft = value;
    else if (!seatReview.update(trial, index, value)) return false;
    save();
    app.querySelector('#seat-answer-notice').textContent = '';
    return true;
  }

  function submitSeatAnswer() {
    const trial = state.seatReview.current;
    if (trial.original !== null && !trial.current) return;
    const notice = app.querySelector('#seat-answer-notice');
    if (trial.original === null) {
      if (!trial.draft) {
        notice.textContent = '请先选择答案。';
        return;
      }
      trial.original = trial.draft;
    } else if (!seatReview.complete(trial)) {
      notice.textContent = '请完成这一问。';
      return;
    }
    notice.textContent = '';
    save();
    continueSeatTrial(trial);
  }

  function applyQuestionFilter() {
    for (const control of app.querySelectorAll('[data-action="question-filter"]')) {
      control.setAttribute('aria-pressed', String((control.dataset.filter === 'unanswered') === unansweredOnly));
    }
    let hasVisibleQuestions = false;
    for (const group of app.querySelectorAll('.question-list-group')) {
      let hasVisibleInGroup = false;
      for (const control of group.querySelectorAll('button')) {
        control.hidden = unansweredOnly && control.dataset.started === 'true';
        if (!control.hidden) hasVisibleInGroup = true;
      }
      group.hidden = !hasVisibleInGroup;
      if (hasVisibleInGroup) hasVisibleQuestions = true;
    }
    app.querySelector('#question-filter-empty').hidden = hasVisibleQuestions;
  }

  function updateFilled() {
    const round = state.draft;
    const done = round.questionIds.length - measure(round).blank;
    const progress = app.querySelector('#answered-count');
    progress.textContent = `已答完 ${done} / ${round.questionIds.length} 题`;
    const current = app.querySelector('.question-list [aria-current="step"]');
    const question = getCurrent();
    const values = round.answers[question.id];
    const complete = model.grade(question, values) !== 'blank';
    const started = hasAnswer(values);
    current.classList.toggle('filled', complete);
    current.dataset.started = String(started);
    current.setAttribute('aria-label', answerLabel(round.current, complete, started));
    window.PinyinAid.annotate(progress);
    const next = app.querySelector('#next-question');
    if (next && next.dataset.started !== String(started)) {
      next.dataset.started = String(started);
      next.textContent = nextLabel(values);
      window.PinyinAid.annotate(next);
    }
    if (unansweredOnly) {
      applyQuestionFilter();
      window.PinyinAid.annotate(app.querySelector('#question-items'));
    }
  }

  function renderTest({ focus = true, openList = app.querySelector('#question-navigation')?.open ?? false } = {}) {
    view = 'test';
    const round = state.draft;
    const count = round.questionIds.length;
    const question = getCurrent();
    const last = round.current === count - 1;
    const values = round.answers[question.id] ?? model.emptyAnswers(question);
    const groups = new Map([...groupsByType.values()].map(group => [group, []]));
    round.questionIds.forEach((id, index) => {
      const listedQuestion = bank.getQuestion(id);
      const complete = model.grade(listedQuestion, round.answers[id]) !== 'blank';
      const started = hasAnswer(round.answers[id]);
      groups.get(groupsByType.get(listedQuestion.typeId)).push(
        button('jump', index + 1, `secondary${complete ? ' filled' : ''}`,
          `data-index="${index}" data-started="${started}" aria-label="${answerLabel(index, complete, started)}"${index === round.current ? ' aria-current="step"' : ''}`));
    });
    const items = [...groups].filter(([, entries]) => entries.length).map(([group, entries]) =>
      `<div class="question-list-group"><h3 data-pinyin>${escape(group)}</h3><div class="question-list">${entries.join('')}</div></div>`
    ).join('');
    mount(card(`<div class="status-line">${heading(`第 ${round.current + 1} / ${count} 题`)}<p id="answered-count" role="status" data-pinyin></p></div>
      ${questionText(question)}${question.notation ? '<p class="muted" data-pinyin>可以在纸上列竖式，再填写得数。</p>' : ''}
      <form id="answer-form">${answerFields(question, values)}
      <div class="actions">${button('previous', '上一题', 'secondary', round.current === 0 ? 'disabled' : '')}
      <button class="primary push" type="submit" data-pinyin ${last ? '' : `id="next-question" data-started="${hasAnswer(values)}"`}>
        ${last ? '检查并交卷' : nextLabel(values)}</button></div></form>
      <details id="question-navigation"${openList ? ' open' : ''}>
        <summary data-pinyin>查看题目列表</summary>
        <div class="practice-categories question-list-filter" role="group" aria-label="筛选题目">
          ${button('question-filter', '全部题目', 'secondary', 'data-filter="all" aria-controls="question-items"')}
          ${button('question-filter', '仅未作答', 'secondary', 'data-filter="unanswered" aria-controls="question-items"')}
        </div>
        <div id="question-items">${items}
          <p id="question-filter-empty" class="muted" role="status" data-pinyin hidden>没有未作答的题目。</p>
        </div>
      </details>
      <div class="actions">${button('menu', '返回测验首页')}${last ? '' : button('check', '检查并交卷')}</div>
      <dialog aria-labelledby="submit-title"><h2 id="submit-title" data-pinyin>确认交卷</h2><p id="submit-info" data-pinyin></p>
      <div class="actions">${button('cancel', '返回检查', 'secondary', 'autofocus')}${button('submit', '确认交卷', 'primary')}</div></dialog>`), focus);
    draw(app, question);
    if (!unansweredOnly) applyQuestionFilter();
    updateFilled();
  }

  function navigate(index, skip = false) {
    const round = state.draft;
    if (index === round.current) return;
    if (skip) model.recordActivity(round, round.questionIds[round.current], 'skips');
    round.current = index;
    model.recordActivity(round, round.questionIds[index], 'visits');
    save();
    renderTest();
  }

  function changeAnswer(index, raw, choice = false) {
    const question = getCurrent();
    if (!model.validAnswer(question.fields[index], raw)) return;
    const round = state.draft;
    const values = round.answers[question.id] ?? model.emptyAnswers(question);
    if (values[index] === raw) return;
    if (choice && values[index]) model.recordActivity(round, question.id, 'changes');
    values[index] = raw;
    round.answers[question.id] = values;
    save();
    updateFilled();
  }

  function checkBeforeSubmit() {
    const counts = measure(state.draft);
    const allBlank = counts.blank === counts.total;
    const message = allBlank ? '请至少答完一题再交卷。' :
      counts.blank ? `还有 ${counts.blank} 题未答完。交卷后，未填完的题会计入「未答完」。` : '全部题目已答完。交卷后可以查看结果和解析。';
    app.querySelector('#submit-info').textContent = message;
    app.querySelector('[data-action="submit"]').disabled = allBlank;
    window.PinyinAid.annotate(app);
    app.querySelector('dialog').showModal();
  }

  function renderReview(details, round, index) {
    const question = bank.getQuestion(round.questionIds[index]);
    const values = round.answers[question.id] ?? model.emptyAnswers(question);
    const body = document.createElement('div');
    body.className = 'result-question';
    const answers = question.fields.map((field, index) => `${field.label}：${values[index].trim() || '未填'}`);
    const reference = question.fields.map(field => `${field.label}：${field.expected}`);
    const activity = round.activity?.[question.id];
    const actionText = activity && [
      activity.skips > 0 ? `跳过 ${activity.skips} 次` : '',
      activity.visits > 1 ? `回访 ${activity.visits - 1} 次` : '',
      activity.changes > 0 ? `改选或取消 ${activity.changes} 次` : ''
    ].filter(Boolean).join(' · ');
    body.innerHTML = `${questionText(question)}<ul>${answers.map(answer => `<li data-pinyin>${escape(answer)}</li>`).join('')}</ul>
      ${actionText ? `<p class="muted" data-pinyin>${escape(actionText)}</p>` : ''}
      ${question.probe && model.grade(question, values) === 'wrong' ? renderProbe(round, question) : ''}
      <details><summary data-pinyin>查看参考答案</summary>
        <ul>${reference.map(answer => `<li data-pinyin>${escape(answer)}</li>`).join('')}</ul>
        <p data-pinyin>${escape(question.explanation)}</p></details>`;
    const previous = details.querySelector('.result-question');
    if (previous) previous.replaceWith(body);
    else details.append(body);
    draw(body, question);
    window.PinyinAid.annotate(details);
  }

  function renderProbe(round, question) {
    const attempt = round.probes?.[question.id];
    if (attempt) return `<p data-pinyin tabindex="-1" data-probe-result>
      追问（${escape(question.probe.skill)}）：${escape(question.probe.label)} 你填了 ${escape(attempt.answer)}。${statuses[model.probeStatus(question, attempt)]}。</p>`;
    return `<details class="assessment-probe"><summary data-pinyin>做一道追问</summary>
      <form data-probe="${escape(question.id)}">
        <label class="numeric">${pinyin(question.probe.label)}
          <input name="probe-answer" type="text" maxlength="3" inputmode="numeric" pattern="[0-9０-９]+" required autocomplete="off">
        </label>
        <div class="actions"><button class="secondary" type="submit" data-pinyin>提交追问</button></div>
      </form>
    </details>`;
  }

  function summarizeGroup(group, rows) {
    const stats = { correct: 0, wrong: 0, blank: 0, total: 0 };
    for (const row of rows) {
      for (const status of Object.keys(stats)) stats[status] += row.counts[status];
    }
    return `${group} · ${stats.total ? statText(stats) : '本次未出题'}`;
  }

  function renderResult(index, fromHistory = false) {
    view = 'result';
    const round = state.history[index];
    selectedReport = round;
    const { total, distribution, tiers, typeTiers, firstForms } = model.summarize(round, state.history.slice(0, index));
    const rows = bank.types.map(type => ({ ...type, counts: distribution[type.id], tiers: typeTiers[type.id] }));
    const items = round.questionIds.map((id, questionIndex) => {
      const status = model.grade(bank.getQuestion(id), round.answers[id]);
      return { index: questionIndex, status, type: bank.types.find(type => type.id === bank.getQuestion(id).typeId) };
    });
    const sections = [
      card(`${heading('测验结果')}<p class="muted" data-pinyin>${escape(dateFormat.format(new Date(round.finishedAt)))} · ${escape(model.modes[round.mode])}</p>
        <p class="stat-line" data-pinyin>${statText(total)}</p>${bar(total)}
        ${round.blueprint ? `<p data-pinyin>常规题 · ${statText(tiers.direct)}</p><p data-pinyin>迁移题 · ${statText(tiers.transfer)}</p>` : ''}
        ${firstForms.total ? `<p class="muted" data-pinyin>历史中首次出题的迁移问法 · ${statText(firstForms)}</p>` : ''}
        <div class="actions">${fromHistory ? `<a class="primary route-link" href="#history">${pinyin('返回历史测验')}</a>` :
          button('menu', '返回测验首页', 'primary')}</div>`),
      card(`${heading('题型分布')}${groupedRows(rows, row => `<li><h3 data-pinyin>${escape(row.title)}</h3>
        ${row.counts.total ? `<small data-pinyin>${statText(row.counts)}</small>${bar(row.counts)}` : '<small data-pinyin>本次未出题</small>'}
        ${row.tiers.transfer.total ? `<small data-pinyin>迁移题 · ${statText(row.tiers.transfer)}</small><br>
          ${row.tiers.direct.total ? `<small data-pinyin>常规题 · ${statText(row.tiers.direct)}</small>` : ''}` : ''}</li>`, summarizeGroup)}`),
      card(`${heading('逐题回顾')}<div class="result-review">${items.map(item => `<details data-review="${item.index}"><summary data-pinyin>
        第 ${item.index + 1} 题 · ${escape(item.type.title)}${bank.getQuestion(round.questionIds[item.index]).transfer ? ' · 迁移题' : ''} · ${statuses[item.status]}</summary></details>`).join('')}</div>`),
    ];
    const summary = round.adaptive?.summary;
    if (summary) {
      const details = summary.findings.map(item => {
        const references = item.ids.map(id => round.questionIds.indexOf(id) + 1).join('、');
        return `<li><h3 data-pinyin>第 ${references} 题</h3><p data-pinyin>${escape(item.observation)}</p>
          <p data-pinyin>${escape(item.practice)}</p></li>`;
      }).join('');
      sections.unshift(card(`${heading('测验总结')}<div data-adaptive-summary>
        ${summary.source === 'local' ? '<p class="muted" data-pinyin>根据本次作答生成。</p>' : ''}
        <p data-pinyin>${escape(summary.overview)}</p>${details ? `<ul class="rows">${details}</ul>` : ''}</div>`));
    }
    mount(sections.join(''), true);
    app.querySelector('.result-review').addEventListener('toggle', event => {
      const details = event.target;
      if (details.open && details.dataset.review !== undefined && !details.querySelector('.result-question')) {
        renderReview(details, round, Number(details.dataset.review));
      }
    }, true);
  }

  app.addEventListener('input', event => {
    const input = event.target;
    if (input.dataset.answer === undefined) return;
    const index = Number(input.dataset.answer);
    const radio = input.type === 'radio';
    const value = radio && !input.checked ? '' : input.value;
    if (view === 'test') changeAnswer(index, value, radio);
    else if (view === 'adaptive') changeAdaptiveAnswer(index, value);
    else if (view === 'seat-trial' && !changeSeatAnswer(index, value)) {
      input.value = state.seatReview.current.current.answers[index];
    }
  });
  app.addEventListener('submit', event => {
    const form = event.target;
    if (form.id === 'adaptive-answer-form') {
      event.preventDefault();
      if (view !== 'adaptive') return;
      if (model.confirmAdaptive(state.draft)) {
        save();
        resumeAdaptive();
      } else {
        const message = app.querySelector('#adaptive-answer-notice');
        message.textContent = '请先完成这道题。';
        window.PinyinAid.annotate(message);
      }
      return;
    }
    if (form.id === 'seat-trial-form') {
      event.preventDefault();
      if (view === 'seat-trial') submitSeatAnswer();
      return;
    }
    if (view === 'result' && form.dataset.probe) {
      event.preventDefault();
      const answer = new FormData(form).get('probe-answer');
      if (!model.recordProbe(selectedReport, form.dataset.probe, answer)) return;
      const detail = form.closest('[data-review]');
      save();
      renderReview(detail, selectedReport, Number(detail.dataset.review));
      detail.querySelector('[data-probe-result]').focus();
      return;
    }
    if (event.target.id !== 'answer-form') return;
    event.preventDefault();
    if (state.draft.current + 1 < state.draft.questionIds.length) {
      navigate(state.draft.current + 1, !hasAnswer(state.draft.answers[getCurrent().id]));
    }
    else checkBeforeSubmit();
  });

  function cancelSelectedChoice(option) {
    const index = Number(option.dataset.answer);
    if (view === 'seat-trial') {
      const trial = state.seatReview.current;
      const answer = trial.original === null ? trial.draft : trial.current?.answers[index];
      if (answer !== option.value) return false;
      option.checked = false;
      changeSeatAnswer(index, '');
      return true;
    }
    if (state.draft.answers[getCurrent().id]?.[index] !== option.value) return false;
    option.checked = false;
    if (view === 'adaptive') changeAdaptiveAnswer(index, '');
    else changeAnswer(index, '', true);
    return true;
  }

  app.addEventListener('keydown', event => {
    const option = event.target;
    if (!['test', 'seat-trial', 'adaptive'].includes(view) || option.type !== 'radio' || option.dataset.answer === undefined || event.key !== ' ') return;
    if (event.repeat || cancelSelectedChoice(option)) event.preventDefault();
  });

  app.addEventListener('click', event => {
    const option = event.target;
    if (['test', 'seat-trial', 'adaptive'].includes(view) && option.type === 'radio' && option.dataset.answer !== undefined) {
      cancelSelectedChoice(option);
      return;
    }
    const target = event.target.closest('button[data-action]');
    if (!target) return;
    switch (target.dataset.action) {
      case 'menu':
        if (location.hash) location.hash = '';
        else renderMenu(true);
        break;
      case 'seat-start': startSeatTrial(); break;
      case 'continue':
        if (state.draft.mode === 'adaptive') resumeAdaptive();
        else renderTest();
        break;
      case 'start': {
        const mode = adaptiveClient ? 'adaptive' : 'review';
        const round = model.startRound(mode, state.history, { seatTrials: state.seatReview?.history });
        if (round) {
          state.draft = round;
          unansweredOnly = false;
          save();
          if (mode === 'adaptive') resumeAdaptive();
          else renderTest();
        }
        break;
      }
      case 'check': checkBeforeSubmit(); break;
      case 'cancel': app.querySelector('dialog').close(); break;
      case 'previous': navigate(state.draft.current - 1); break;
      case 'jump': navigate(Number(target.dataset.index)); break;
      case 'question-filter': {
        unansweredOnly = target.dataset.filter === 'unanswered';
        applyQuestionFilter();
        window.PinyinAid.annotate(app.querySelector('#question-items'));
        break;
      }
      case 'submit': {
        const index = model.submit(state);
        if (index !== null) {
          save();
          renderResult(index);
        }
        break;
      }
    }
  });

  try {
    const apiKey = window.BrisonGrading.consumeApiKey(location, history);
    if (apiKey) {
      seatClient = window.BrisonGrading.createClient({ apiKey, timeoutMs: 8000 });
      adaptiveClient = window.BrisonGrading.createClient({ apiKey, timeoutMs: 18_000 });
    }
  } catch {
    // 密钥不可用时，试做继续使用本地追问。
  }

  load();
  window.addEventListener('hashchange', () => renderRoute(true));
  renderRoute(false);
})();
