(() => {
  'use strict';

  const bridge = window.ProgressBridge;
  const exercise = window.EXERCISES.find(item => item.id === bridge.exerciseId);
  const { currentKey, schemaVersion } = exercise.storage;
  const bank = window.MathAssessmentBank;
  const model = window.MathAssessment;
  const seatReview = window.MathSeatReview;
  const questionReview = window.MathQuestionReview;
  const reviewVisuals = window.MathReviewVisuals;
  const examUI = window.MathAssessmentExamUI;
  const examSources = window.MathAssessmentSources;
  const coaching = window.ReviewCoaching;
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
  const statusLink = document.getElementById('learning-status-link');
  const practiceLink = document.getElementById('practice-link');
  const practicePrefix = '#practice/';
  const practiceHash = topic => `${practicePrefix}${topic}`;
  const expandedPractice = new Set();
  const practiceLessons = new Map([
    ['equal-share', { title: '用除法编题', href: 'arithmetic.html?mode=classified&skill=compose' }],
    ['order', { title: '分步练运算顺序', href: 'arithmetic.html?mode=classified&skill=order' }],
    ['number-pattern', { title: '交换数位找规律', href: 'reversed-digits.html' }]
  ]);
  const notice = document.getElementById('storage-error');
  const adaptiveErrorCodes = new Set(['authorization', 'balance', 'rate_limit', 'timeout', 'network', 'truncated', 'result', 'http']);
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const pinyin = value => `<span data-pinyin>${escape(value)}</span>`;
  const button = (action, label, style = 'secondary', extra = '') =>
    `<button type="button" class="${style}" data-action="${action}" ${extra}>${pinyin(label)}</button>`;
  const heading = text => `<h2 tabindex="-1" data-pinyin>${escape(text)}</h2>`;
  const sourceLabels = { agent: 'Agent 出题', local: '本地出题' };
  const keyStatusLabels = {
    key_missing: 'API Key 未配置', key: 'API Key 无效', authorization: 'API Key 授权失败', balance: 'API Key 不可用（余额不足）'
  };
  const sourceLabel = source => source === 'unavailable' ? keyStatusLabels[adaptiveUnavailable] ?? 'API Key 不可用' : sourceLabels[source];
  function practiceHeading(text, source, action = '', { name, references } = {}) {
    const title = source ? `<h2 class="assessment-question-heading" tabindex="-1"><span data-question-source="${source}" role="img"
      aria-label="${sourceLabel(source)}" title="${sourceLabel(source)}"></span>${pinyin(text)}</h2>` : heading(text);
    const namedTitle = name || references ? `<div class="assessment-question-title">${title}
      <button type="button" class="question-name-trigger" data-action="toggle-question-name"
        aria-label="${references ? '查看题目名称和出处' : '查看题目名称'}"
        aria-expanded="false" aria-controls="question-name-tip"><span aria-hidden="true">?</span></button>
      <div id="question-name-tip" class="question-name-tip" hidden>
        ${name ? `<strong class="question-name-text" data-pinyin>${escape(name)}</strong>` : ''}${references ?? ''}
      </div>
    </div>` : title;
    return `<div class="assessment-view-header">${namedTitle}${action}</div>`;
  }
  const card = content => `<section class="card">${content}</section>`;
  let state = model.emptyState();
  let lastSaved = null;
  let blocked = false;
  let pendingUpgrade;
  let pendingResumedBackup = null;
  let view;
  let pendingSummary;
  let reviewRevision = 0;
  let seatClient = null;
  let visibleReview = null;
  const pendingReviewStep = new WeakSet();
  let adaptiveClient = null;
  let agentPlanRound = null;
  let pendingAdaptive = null;
  let adaptiveOrderRevision = 0;
  let adaptiveRetryAt = 0;
  let adaptiveUnavailable = 'key_missing';
  let repairSavedBuffer = true;

  function storageError(message) {
    notice.hidden = false;
    notice.textContent = message;
  }

  function load() {
    try {
      lastSaved = localStorage.getItem(currentKey);
      if (lastSaved === null) return;
      pendingUpgrade = [...bank.previousBankVersions, '1.0'].find(version => validRecord(lastSaved, version));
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
      const backups = [pendingUpgrade && `${currentKey}:backup:${pendingUpgrade}`, pendingResumedBackup].filter(Boolean);
      for (const backupKey of backups) {
        const backup = localStorage.getItem(backupKey);
        if (backup === null) localStorage.setItem(backupKey, lastSaved);
        if (localStorage.getItem(backupKey) !== lastSaved) throw new Error('无法核验数学卷进度备份');
      }
      if (backups.length && !validRecord(raw)) throw new Error('无法核验数学卷进度升级');
      localStorage.setItem(currentKey, raw);
      lastSaved = raw;
      pendingUpgrade = undefined;
      pendingResumedBackup = null;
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
    drawOptions(app);
    if (focus) app.querySelector('h2')?.focus();
  }

  function questionText(question) {
    let prompt = escape(question.prompt).replace(/[○□]/g, '<span class="question-blank" role="img" aria-label="待填空格"></span>');
    if (question.exam?.kind === 'paper-angle') {
      question.exam.instructions.forEach((part, index) => {
        const text = escape(part);
        prompt = prompt.replace(text, `<span data-paper-angle-order="${index}">${text}</span>`);
      });
    }
    return `<p class="question" data-pinyin>${prompt}</p>${question.diagram ? '<div data-diagram></div>' : ''}`;
  }

  function questionSource(question) {
    const source = examSources.sourceFor(question);
    if (!source?.refs.length) return '';
    const references = source.refs.map(({ paper, question, page }) =>
      `<li data-pinyin>${escape([paper, question, page && `第 ${page} 页`].filter(Boolean).join(' · '))}</li>`).join('');
    const kind = source.tier === 'core' ? '真题考法变式' : '老师和错题补充';
    return `<div class="exam-question-source">
      <p><strong data-pinyin>题目出处</strong></p>
      <p data-pinyin>${escape(kind)}。练习内容是${escape(source.action)}。</p>
      <ul>${references}</ul></div>`;
  }

  function draw(container, question) {
    if (question.diagram) window.MathAssessmentDiagrams.render(container.querySelector('[data-diagram]'), question.diagram);
  }

  function statText(counts) {
    return `${counts.total} 题 · ${counts.correct} 对 · ${counts.wrong} 错`;
  }

  function bar(counts) {
    return `<div class="bar" aria-hidden="true"><span style="flex:${counts.correct}"></span><span style="flex:${counts.wrong}"></span><span style="flex:${counts.blank}"></span></div>`;
  }

  function groupedRows(rows, renderRow, renderGroup = group => group) {
    const groups = [...new Set(rows.map(row => row.group))];
    return groups.map(group => {
      const groupRows = rows.filter(row => row.group === group);
      return `<details data-group="${escape(group)}"><summary data-pinyin>${escape(renderGroup(group, groupRows))}</summary>
        <ul class="rows">${groupRows.map(renderRow).join('')}</ul></details>`;
    }).join('');
  }

  function renderPracticeMenu() {
    view = 'practice';
    const link = (title, href, label = title) =>
      `<a class="secondary route-link" href="${escape(href)}" aria-label="${escape(label)}">${pinyin(title)}</a>`;
    const randomLink = (topic, title) => `<a class="primary route-link" href="${practiceHash(topic.id)}"
      aria-label="${escape(`${title}：${topic.title}`)}">${pinyin(title)}</a>`;
    const typeRow = type => {
      const lesson = practiceLessons.get(type.id);
      return `<li><details data-practice-type="${type.id}"><summary data-pinyin>${escape(type.title)}</summary>
        <div class="practice-type-options">
          <div class="practice-type-actions">
            ${randomLink(type, '本题型随机练')}
            ${lesson ? link(lesson.title, lesson.href) : ''}
          </div>
          <ul class="practice-forms">${type.variants.map(variant =>
            `<li>${link(variant.title, practiceHash(variant.id), `随机练这个问法：${variant.title}`)}</li>`).join('')}</ul>
        </div>
      </details></li>`;
    };
    const library = model.practiceSections.map(section => `<details data-group="${escape(section.title)}">
      <summary data-pinyin>${escape(section.title)}</summary>
      <div class="practice-section-action">${randomLink(section, '本板块随机练')}</div>
      <ul class="rows">${section.types.map(typeRow).join('')}</ul></details>`).join('');
    mount(card(`${heading('专项练习')}
      <section class="practice-library"><h3 data-pinyin>按范围随机练</h3>${library}</section>
      <div class="actions"><a class="primary route-link" href="#">${pinyin('继续综合练习')}</a></div>`), true);
    for (const disclosure of app.querySelectorAll('.practice-library details')) {
      const id = disclosure.dataset.group ?? disclosure.dataset.practiceType;
      disclosure.open = expandedPractice.has(id);
      disclosure.addEventListener('toggle', () => {
        if (disclosure.open) expandedPractice.add(id);
        else expandedPractice.delete(id);
      });
    }
  }

  function resumePractice(topic) {
    if (model.switchPractice(state, topic)) {
      repairSavedBuffer = true;
      save();
    }
    resumeAdaptive();
  }

  function renderRoute() {
    const practicing = location.hash === '#practice' || location.hash.startsWith(practicePrefix);
    if (practicing) practiceLink.setAttribute('aria-current', 'page');
    else practiceLink.removeAttribute('aria-current');
    if (practicing) {
      statusLink.removeAttribute('aria-current');
      const topic = model.practiceTopic(location.hash.slice(practicePrefix.length));
      if (topic) resumePractice(topic.id);
      else renderPracticeMenu();
      return;
    }
    if (location.hash === '#seat-review') {
      statusLink.removeAttribute('aria-current');
      startSeatTrial();
      return;
    }
    if (location.hash === '#learning-status' || /^#history(?:\/\d+)?$/.test(location.hash)) {
      statusLink.setAttribute('aria-current', 'page');
      renderLearningStatus();
      return;
    }
    statusLink.removeAttribute('aria-current');
    if (/^#(?:debug|given-difference)(?:\/|$)/.test(location.hash)) {
      const url = new URL(location.href);
      url.hash = '';
      history.replaceState(history.state, '', url);
    }
    resumePractice();
  }

  function getCurrent() {
    return bank.getQuestion(state.draft.questionIds[state.draft.current]);
  }

  function drawOptions(container) {
    for (const canvas of container.querySelectorAll('canvas[data-option-figure]')) {
      const drawn = window.MathAssessmentDiagrams.drawOption(canvas, JSON.parse(canvas.dataset.optionFigure));
      canvas.hidden = !drawn;
      canvas.parentElement.querySelector('.option-fallback')?.toggleAttribute('hidden', drawn);
    }
  }

  function answerFields(item, values, group = 'answer', original = item) {
    const stepId = original === item ? undefined : item.id;
    if (!stepId || stepId === 'retry') {
      const examFields = examUI.renderAnswer(original, values, { escape, pinyin, group }, item.fields);
      if (examFields) return examFields;
    }
    return `<div class="fields">${item.fields.map((field, index) => {
      if (!field.options) return `<label class="numeric">${pinyin(field.label)}<input type="text" data-answer="${index}"
        maxlength="3" inputmode="numeric" autocomplete="off" value="${escape(values[index])}"></label>`;
      const figures = reviewVisuals.forOptions(original, stepId, field);
      const options = field.options.map((option, position) => {
        const label = field.optionLabels?.[option] ?? option;
        const figure = figures?.[position];
        const picture = figure ? `<canvas data-option-figure="${escape(JSON.stringify(figure))}" aria-hidden="true"></canvas>` : '';
        const text = !figure || figure.showLabel ? pinyin(label) : `<span class="option-fallback" hidden>${pinyin(label)}</span>`;
        return `<label class="option${figure ? ' option-picture' : ''}"><input type="radio" name="${group}-${index}"
          data-answer="${index}" value="${escape(option)}"${figure ? ` aria-label="${escape(label)}"` : ''}${values[index] === option ? ' checked' : ''}>
          ${picture}${text}</label>`;
      }).join('');
      const compact = figures && item.fields.length === 1;
      return `<fieldset${figures ? ' class="picture-field"' : ''}>
        <legend${compact ? ' class="picture-legend"' : ''} data-pinyin>${escape(field.label)}</legend>
        <div class="options">${options}</div></fieldset>`;
    }).join('')}</div>`;
  }

  function renderAdaptive() {
    view = 'adaptive';
    const round = state.draft;
    const question = bank.getQuestion(round.questionIds[round.current]);
    const previous = model.canUndoSkip(round) ? button('undo-skip', '回到上一题') : '';
    if (!question) {
      const message = round.deferred?.length ? '当前没有新题。' : '正在准备下一题。';
      mount(card(`${practiceHeading('数学练习', undefined, previous ? `<div class="assessment-question-actions">${previous}</div>` : '')}
        <p role="status" data-pinyin>${message}</p>`), true);
      return;
    }
    const number = state.history.filter(model.isStream).reduce((count, item) => count + item.current, round.current + 1);
    const retest = model.isReviewRetest(state, question);
    const title = retest ? '换题复测' : `第 ${number} 题`;
    const topic = model.topicFor(round);
    const scope = topic ? `<p class="muted practice-scope" data-pinyin>${escape(topic.title)}</p>` : '';
    const navigation = `<div class="assessment-question-actions">${previous}${button('defer-question', '暂时跳过')}</div>`;
    // 座位比较的专项名称包含作答结果，题目名只显示统一的问法。
    const questionName = question.form === 'seating-compare' ? '看图判断座位够不够' :
      bank.describeForm(question)?.label ?? bank.streamTypes.find(type => type.id === question.typeId)?.title;
    const details = { name: questionName, references: questionSource(question) };
    mount(card(`${practiceHeading(title, adaptiveQuestionSource(round), navigation, details)}${scope}${questionText(question)}
      <form id="adaptive-answer-form">${answerFields(question, round.answers[question.id] ?? model.emptyAnswers(question))}
      <p class="feedback" id="adaptive-answer-notice" role="alert" data-pinyin></p>
      <div class="actions"><button type="submit" class="primary" data-pinyin>确认答案</button>
      ${button('request-review', '提示')}</div></form>`), true);
    draw(app, question);
    logAdaptive(round, 'question-shown', { type: question.typeId, form: question.form, transfer: Boolean(question.transfer) });
    updateAdaptiveStatus(round);
  }

  function showPaperResult(question, guide) {
    view = 'paper-result';
    const result = question.exam.kind === 'paper-segment' ? '长度填对了。' : '角的种类选对了。';
    mount(card(`${heading('对照纸上的图')}<p class="feedback" data-pinyin>${result}</p>
      ${guide}
      <div class="actions">${button('continue-after-paper', '继续练习', 'primary')}</div>`), true);
    app.querySelector('.exam-paper-guide').open = true;
  }

  function logAgent(entry) {
    console.log('[数学智能测验]', { at: new Date().toISOString(), ...entry });
  }

  function logAdaptive(round, action, fields = {}) {
    const current = round.questionIds[round.current] ?? null;
    logAgent({ roundStartedAt: round.startedAt, after: round.current, action, current, before: [],
      next: round.questionIds.slice(round.current + Number(current !== null)), ...fields });
  }

  function logAdaptivePlan(round, request, decision, error, applied, rejections) {
    const source = round.adaptive.source;
    const action = !applied ? 'stale' : source === 'local' ? 'fallback' : decision?.action === 'pause' ? 'pause-suggested' : 'continue';
    const candidates = new Set(request.candidates.map(item => item.id));
    const proposed = Array.isArray(decision?.ids) ? decision.ids.filter(id => candidates.has(id)).slice(0, 4) : undefined;
    const scheduled = request.slots > 0 ? round.questionIds.slice(-request.slots) : [];
    const spacing = applied && source === 'agent' && request.typeSpacing && proposed?.some((id, index) => id !== scheduled[index]) ?
      { ...request.typeSpacing, scheduled } : undefined;
    const suggestion = ['continue', 'pause'].includes(decision?.action) ? decision.action : undefined;
    const reason = typeof decision?.reason === 'string' ? decision.reason.trim().slice(0, 280) : undefined;
    logAdaptive(round, action, { after: request.answers.length, current: request.current, before: request.buffer,
      requestId: decision?.requestId, applied, source: applied ? source : undefined, reason, proposed, suggestion, remaining: request.coverageRemaining,
      reserved: request.coverageSlots, error: error ?? rejections?.[0]?.rule, rejections: error ? undefined : rejections, spacing });
  }

  function adaptiveQuestionSource(round) {
    if (model.topicFor(round) || model.isExamStream(round)) return 'local';
    if (!adaptiveClient) return 'unavailable';
    return agentPlanRound === round && round.adaptive.source === 'agent' ? 'agent' : 'local';
  }

  function updateAdaptiveStatus(round) {
    const icon = app.querySelector('[data-question-source]');
    const source = adaptiveQuestionSource(round);
    const fallback = source === 'local' && round.adaptive.source === 'local' && !model.topicFor(round) && !model.isExamStream(round);
    if (icon && (icon.dataset.questionSource !== source || icon.hasAttribute('data-local-fallback') !== fallback)) {
      const label = fallback ? '暂用本地题库' : sourceLabel(source);
      icon.dataset.questionSource = source;
      icon.toggleAttribute('data-local-fallback', fallback);
      icon.setAttribute('aria-label', label);
      icon.title = label;
    }
    updateAdvice(round.adaptive.advice);
  }

  function updateAdvice(advice) {
    statusLink.toggleAttribute('data-pause-suggested', Boolean(advice));
    statusLink.setAttribute('aria-label', advice ? '学习情况，可以休息一下' : '学习情况');
    const message = app.querySelector('#practice-advice');
    if (!message) return;
    message.hidden = !advice;
    message.textContent = advice ? `可以休息一下。 ${advice}` : '';
    window.PinyinAid.annotate(message);
  }

  async function requestAdaptive(operation, request) {
    const skipped = !adaptiveClient ? adaptiveUnavailable ?? 'unavailable' : Date.now() < adaptiveRetryAt ? 'cooldown' : null;
    if (skipped) {
      logAgent({ action: 'agent-skipped', operation, error: skipped,
        retryAfterMs: skipped === 'cooldown' ? Math.max(0, adaptiveRetryAt - Date.now()) : undefined });
      return { error: skipped };
    }
    try {
      return { value: await request(adaptiveClient) };
    } catch (error) {
      const code = adaptiveErrorCodes.has(error?.code) ? error.code : 'network';
      if (code === 'authorization' || code === 'balance') {
        adaptiveClient = null;
        adaptiveUnavailable = code;
        logAgent({ action: 'agent-disabled', operation, error: code });
      } else if (code === 'rate_limit') {
        adaptiveRetryAt = Date.now() + 10_000;
        logAgent({ action: 'agent-cooldown', operation, error: code, retryAfterMs: 10_000 });
      }
      return { error: code };
    }
  }

  async function assessAdaptive() {
    const round = state.draft;
    if (!model.isStream(round) || pendingAdaptive === round) return;
    pendingAdaptive = round;
    const currentRound = () => state.draft === round && !bridge.invalidated;
    try {
      while (currentRound() && !model.pendingReview(round)) {
        if (round.adaptive.reviewed === round.current) return;
        const orderRevision = adaptiveOrderRevision;
        const request = model.adaptiveRequest(round, state.history, { seatTrials: state.seatReview?.history });
        if (!request.slots && round.deferred?.length) return;
        const last = request.answers.at(-1);
        logAdaptive(round, 'plan-input', { last: last && { id: last.id, type: last.type, form: last.form, status: last.status, review: last.review },
          canStop: request.canStop, slots: request.slots, reserved: request.coverageSlots, remaining: request.coverageRemaining,
          seatRetest: request.seatRetest, candidates: request.candidates.map(({ id, type, form, coverage, formCoverage, seatVariant, retestFinding, reviewUse }) =>
            ({ id, type, form, coverage, formCoverage, seatVariant, retestFinding, reviewUse })) });
        const { value: decision, error } = model.topicFor(round) || model.isExamStream(round) ? {} :
          await requestAdaptive('plan', client => client.planAssessment(request));
        if (!currentRound()) return;
        if (orderRevision !== adaptiveOrderRevision) continue;
        let rejections;
        const applied = model.applyAdaptivePlan(round, request, decision, details => { rejections = details; });
        logAdaptivePlan(round, request, decision, error, applied, rejections);
        if (!applied) continue;
        agentPlanRound = round.adaptive.source === 'agent' ? round : null;
        save();
        if (view === 'adaptive' && request.current === null) renderAdaptive();
        else updateAdaptiveStatus(round);
      }
    } finally {
      if (pendingAdaptive === round) pendingAdaptive = null;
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
    const previous = state.draft;
    state.draft = model.startExamStream(previous, state.history, { seatTrials: state.seatReview?.history });
    if (state.draft !== previous) {
      if (previous && !model.isStream(previous)) pendingResumedBackup = `${currentKey}:backup:stream:${previous.startedAt}`;
      else if (previous) pendingResumedBackup = `${currentKey}:backup:exam:${previous.startedAt}`;
      save();
    }
    const refreshed = model.refreshBuffer(state.draft);
    const archived = model.archiveStream(state);
    const round = state.draft;
    const records = model.pendingReview(round);
    if (records) {
      if (refreshed || pendingUpgrade) save();
      const protocol = records === round.adaptive.seatReview ? seatReview : questionReview;
      void continueReview(records, protocol);
      return;
    }
    const refilled = model.refillAdaptive(round, state.history, { seatTrials: state.seatReview?.history, repairBuffer: repairSavedBuffer });
    repairSavedBuffer = false;
    if (refilled || archived || refreshed || pendingUpgrade) save();
    if (refilled) logAdaptive(round, 'refill', { source: 'local' });
    renderAdaptive();
    void assessAdaptive();
  }

  function mountReview(question, protocol = seatReview, ageDiagram, digitCards = false) {
    const scene = { ...question, diagram: ageDiagram || digitCards ? undefined : reviewVisuals.overview(question) };
    mount(card(`${practiceHeading(protocol === seatReview ? '座位够不够' : '再想一步')}
      <form id="seat-trial-form">
        <div class="seat-layout">
          <div class="seat-scene">${questionText(scene)}${ageDiagram ? ageDiagramFigure(ageDiagram, true) : ''}
            ${digitCards ? '<div class="review-digit-board" role="region" aria-label="按十位分组" hidden></div>' : ''}</div>
          <div class="seat-slider" id="seat-slider"></div>
        </div>
        <div class="seat-footer">
          <div class="seat-feedback">
            <p id="seat-answer-notice" role="alert" class="feedback" data-pinyin></p>
            <p id="seat-status" role="status" data-pinyin></p>
          </div>
          <div class="actions">
            <button id="seat-confirm" class="primary" type="submit" data-pinyin>确认答案</button>
            ${button('return-from-help', '回去答题', 'secondary', 'hidden')}
            <button id="walkthrough-back" class="secondary" type="button" hidden data-pinyin>上一步</button>
          </div>
        </div>
      </form>`), true);
    draw(app, scene);
  }

  function showSeatSlide(title, content = '', diagram) {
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
    drawOptions(slide);
    if (diagram) draw(slide, { diagram });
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

  function ageDiagramFigure(frame, guided = false) {
    const length = size => `${100 * size / frame.scale}%`;
    const rows = frame.rows?.map(row => `<div class="age-row">
      <div class="age-row-label"><span data-pinyin>${escape(row.label)}</span>${row.value ? pinyin(row.value) : ''}</div>
      <div class="age-track" aria-hidden="true">${row.segments.map(segment =>
        `<span class="age-segment age-${segment.kind}" style="--length:${length(segment.size)}" data-pinyin>${escape(segment.text)}</span>`).join('')}</div>
    </div>`).join('');
    const bracket = frame.bracket;
    const brace = guided ? `<svg class="age-brace" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
      <path d="M1 1 Q1 6 8 6 H42 Q50 6 50 11 Q50 6 58 6 H92 Q99 6 99 1" vector-effect="non-scaling-stroke" fill="none" stroke="currentColor" stroke-width="1.5"/>
    </svg>` : '';
    return `<figure class="age-diagram${guided ? ' age-practice-diagram' : ''}"${frame.description ? ` aria-label="${escape(frame.description)}"` : ''}>
      ${frame.caption ? `<figcaption data-pinyin>${escape(frame.caption)}</figcaption>` : ''}
      ${rows}${bracket ? `<div class="age-bracket" style="--start:${length(bracket.from)};--length:${length(bracket.size)}">
        ${brace}<span data-pinyin>${escape(bracket.label)}</span></div>` : ''}</figure>`;
  }

  function showWalkthrough(frame, trial, protocol) {
    showSeatSlide(frame.title, `
      ${frame.diagram ? '<div data-diagram></div>' : frame.rows ? ageDiagramFigure(frame) : ''}
      ${frame.equation ? `<p class="age-equation" data-pinyin>${escape(frame.equation)}</p>` : ''}
      <p class="age-why" data-pinyin>${escape(frame.why)}</p>
      ${frame.check ? `<p class="age-check" data-pinyin>${escape(frame.check)}</p>` : ''}`, frame.diagram);
    const button = app.querySelector('#seat-confirm');
    button.textContent = frame.nextLabel ??
      (frame.index + 1 < frame.count ? '下一步' : protocol.coachingFor(trial) ? '再答一问' : '继续练习');
    window.PinyinAid.annotate(button);
    const back = app.querySelector('#walkthrough-back');
    if (!back.hidden) {
      back.textContent = frame.backLabel ?? '上一步';
      window.PinyinAid.annotate(back);
    }
    showSeatWaiting(false);
  }

  function renderDigitBoard(trial, steps) {
    const board = app.querySelector('.review-digit-board');
    const completed = trial.attempts.filter(attempt => attempt.correct.every(Boolean));
    const order = questionReview.isDigitColumnsTrial(trial) ?
      [...completed.map(attempt => attempt.stepId), trial.current?.stepId].map(id => steps.find(step => step.id === id)) : steps;
    const groups = order.filter(step => step?.cards?.tens).flatMap(step => {
      const attempt = completed.find(item => item.stepId === step.id);
      const editing = trial.current?.stepId === step.id;
      if (!attempt && !editing) return [];
      const { tens, eligible } = step.cards;
      const selected = editing ? trial.current.answers[0] : attempt.answers[0];
      const numbers = eligible.filter(digit => selected.includes(digit)).map(digit => tens + digit);
      const cards = numbers.map(number => `<li>${escape(number)}</li>`).join('');
      return `<div class="review-digit-group"${editing ? ' data-editing' : ''}>
        <p data-pinyin>十位是 <strong>${escape(tens)}</strong></p>
        <ul aria-label="摆出的数">${cards || '<li class="review-digit-placeholder" aria-hidden="true">□</li>'}</ul>
      </div>`;
    });
    board.innerHTML = groups.join('');
    board.hidden = !groups.length;
    window.PinyinAid.annotate(board);
  }

  function digitCardFeedback(step, selected, attempted) {
    const { tens, digits, eligible } = step.cards;
    if (digits.some(digit => selected.includes(digit) && !eligible.includes(digit))) {
      return tens ? `${tens} 已经放在十位了，同一张卡片只能用一次。` : '0 放在最前面摆不成两位数。';
    }
    return attempted && selected !== step.fields[0].expected ? '还有能用的卡片，再找一找。' : '';
  }

  function digitCardChoices(step, trial) {
    const selected = trial.current.answers[0];
    const attempted = trial.attempts.some(attempt => attempt.stepId === step.id);
    const cards = step.cards.digits.map(digit => `<button type="button" class="secondary" data-digit-card="${escape(digit)}"
      aria-pressed="${selected.includes(digit)}">${escape(digit)}</button>`).join('');
    return `<div class="review-digit-choices" role="group" aria-label="选择数字卡片">${cards}</div>
      <p class="review-guidance review-digit-message" role="status" data-pinyin>${escape(digitCardFeedback(step, selected, attempted))}</p>`;
  }

  function digitColumns(question) {
    const column = (label, attribute) => `<fieldset><legend data-pinyin>${label}</legend>
      ${question.parameters.map(digit => `<button type="button" class="secondary" ${attribute}="${digit}"
        aria-pressed="false">${digit}</button>`).join('')}</fieldset>`;
    return `<p class="question" data-pinyin>先选一张放十位，再选所有能放个位的卡片。</p>
      <div class="review-digit-columns">${column('十位', 'data-digit-tens')}${column('个位', 'data-digit-card')}</div>`;
  }

  function updateDigitColumns(slide, trial, step) {
    const tens = step?.cards.tens;
    const selected = trial.current?.answers[0] ?? '';
    const stepId = trial.current?.stepId;
    const finished = new Set(trial.attempts.filter(attempt => attempt.correct.every(Boolean)).map(attempt => attempt.stepId));
    for (const button of slide.querySelectorAll('[data-digit-tens]')) {
      const digit = button.dataset.digitTens;
      const completed = finished.has(`digit-card-ones-${digit}`);
      button.disabled = digit === '0' || completed;
      button.setAttribute('aria-pressed', String(digit === tens));
      button.toggleAttribute('data-done', completed);
      button.setAttribute('aria-label', completed ? `${digit}，已摆完` : digit === '0' ? '0 不能放在十位' : digit);
    }
    for (const button of slide.querySelectorAll('[data-digit-card]')) {
      const digit = button.dataset.digitCard;
      button.disabled = !tens || digit === tens;
      button.toggleAttribute('data-eligible', !button.disabled);
      button.toggleAttribute('data-used', digit === tens);
      button.setAttribute('aria-pressed', String(selected.includes(digit)));
      button.setAttribute('aria-label', digit === tens ? `${digit} 已放在十位` : digit);
    }
    const attempted = trial.attempts.some(attempt => attempt.stepId === stepId);
    const feedback = app.querySelector('#seat-answer-notice');
    feedback.textContent = tens && attempted ? digitCardFeedback(step, selected, true) : '';
    window.PinyinAid.annotate(feedback);
    app.querySelector('#seat-confirm').setAttribute('aria-disabled', String(!tens));
  }

  function renderReview(records, protocol) {
    const trial = records.current;
    const entering = view !== 'seat-trial' || visibleReview?.records !== records;
    visibleReview = { records, protocol };
    view = 'seat-trial';
    const question = protocol.questionFor(trial);
    const age = protocol === questionReview && questionReview.isAgeTrial(trial) ? window.MathReviewGuidance.agePractice(question) : null;
    const flagRoad = protocol === questionReview && questionReview.isFlagRoadTrial(trial);
    const digitCards = protocol === questionReview && questionReview.isDigitCardsTrial(trial);
    const columns = digitCards && questionReview.isDigitColumnsTrial(trial);
    const steps = trial.current || digitCards ? protocol.stepsFor(trial) : [];
    const active = steps.find(item => item.id === trial.current?.stepId);
    if (entering) mountReview(question, protocol, age?.diagram, digitCards);
    if (digitCards) renderDigitBoard(trial, steps);
    const returnButton = app.querySelector('[data-action="return-from-help"]');
    returnButton.hidden = trial.trigger !== 'help';
    if (!returnButton.hidden) window.PinyinAid.annotate(returnButton);
    const frame = protocol.walkthroughFrame?.(trial);
    const showingHint = Boolean(frame || trial.coaching);
    const scene = app.querySelector('.seat-scene');
    const paperAngle = protocol === questionReview && questionReview.isPaperAngleTrial(trial);
    if (paperAngle) {
      const stage = frame?.paperAngleStage ?? (active?.id === 'paper-angle-aperture' ? 3 : 2);
      if (scene.querySelector('canvas')?.dataset.paperAngleStage !== String(stage)) {
        draw(scene, { diagram: { ...question.diagram, stage } });
      }
      for (const part of scene.querySelectorAll('[data-paper-angle-order]')) {
        part.toggleAttribute('data-highlighted', Number(part.dataset.paperAngleOrder) === Math.min(stage, 2));
      }
    }
    if (!paperAngle && showingHint && trial.trigger !== 'help' && !scene.querySelector('.exam-paper-guide')) {
      const guide = examUI.renderPromptSupport(question);
      if (guide) {
        scene.insertAdjacentHTML('beforeend', guide);
        window.PinyinAid.annotate(scene.lastElementChild);
      }
    }
    if (question.lanternColors) {
      const stepId = active?.id ?? (frame ? protocol.evaluate(trial)?.stepId : undefined);
      const figure = scene.querySelector('.review-lantern-cycle');
      if (!figure || figure.dataset.step !== (stepId ?? '') || figure.hasAttribute('data-revealed') !== Boolean(frame)) {
        draw(scene, { diagram: reviewVisuals.overview(question, { stepId, showAnswer: Boolean(frame) }) });
      }
    }
    if (question.form === 'pay-fee-first' && Boolean(scene.querySelector('.review-flow')) !== (active?.id === 'fixed-cost')) {
      draw(scene, { diagram: reviewVisuals.overview(question, { stepId: active?.id }) });
    }
    if (question.form === 'share-with-left' && showingHint && !scene.querySelector('[data-tone="complete"]')) {
      draw(scene, { diagram: reviewVisuals.overview(question, { showAnswer: true }) });
    }
    app.querySelector('#walkthrough-back').hidden = !frame || frame.index === 0;
    const road = scene.querySelector('.review-flag-road');
    if (road) {
      const showExample = ['flags', 'flags-from-distance'].includes(question.form) && (trial.trigger === 'help' || showingHint);
      const countedSegments = trial.attempts.some(attempt => attempt.stepId === 'interval-count' && attempt.correct.every(Boolean));
      const distanceUnknown = ['distance', 'distance-from-flags'].includes(question.form);
      const showAnswer = showingHint || (countedSegments && !distanceUnknown);
      if (flagRoad) {
        const step = active ?? protocol.available(trial)[0];
        const diagram = reviewVisuals.overview(question, { showAnswer });
        const example = step?.flagRoadExample;
        const retrying = example && trial.attempts.some(attempt => attempt.stepId === step.id && !attempt.correct.every(Boolean));
        draw(scene, { diagram: { ...diagram, exampleStep: example && { ...example, hint: retrying ? step.hint : '' },
          showOriginalHeading: true, highlightEnds: step?.id === 'count-ends' } });
      } else if (road.hasAttribute('data-example') !== showExample || road.hasAttribute('data-complete') !== showAnswer) {
        draw(scene, { diagram: reviewVisuals.overview(question, { showExample, showAnswer }) });
      }
    }
    if (question.form === 'take-stones' && showingHint) {
      if (!scene.querySelector('[data-tone="remainder"]')) draw(scene, { diagram: reviewVisuals.overview(question, { showAnswer: true }) });
    }
    if (question.form === 'equal-jumps') {
      const showNeighborGap = active?.id === 'pattern-step';
      if (Boolean(scene.querySelector('.review-track-gap')) !== showNeighborGap) {
        draw(scene, { diagram: reviewVisuals.overview(question, { showNeighborGap }) });
      }
    }
    if (question.form === 'transfer-containers' && showingHint && !scene.querySelector('.review-box-transfer[data-complete]')) {
      draw(scene, { diagram: reviewVisuals.overview(question, { showAnswer: true }) });
    }
    if (question.form === 'two-transfers') {
      const stepId = active?.id ?? protocol.evaluate(trial)?.stepId;
      const diagram = reviewVisuals.overview(question, { stepId, showAnswer: showingHint });
      const figure = scene.querySelector('.review-box-transfer');
      if (!figure || figure.dataset.from !== String(diagram.from) || figure.hasAttribute('data-complete') !== showingHint) {
        draw(scene, { diagram });
      }
    }
    if (question.typeId === 'segments' && question.diagram?.kind === 'polygon') {
      const stepId = active?.id ?? (frame && protocol.evaluate(trial)?.stepId);
      const focus = { 'outside-segments': 'outside', 'inside-segments': 'inside' }[stepId];
      if (scene.querySelector('canvas')?.dataset.segmentFocus !== focus) {
        draw(scene, { diagram: { ...question.diagram, focus } });
      }
    }
    if (question.diagram?.kind === 'clock') {
      const stepId = active?.id ?? (showingHint && protocol.evaluate(trial)?.stepId);
      const focus = { 'read-hour': 'hour', 'read-minute': 'minute' }[stepId];
      if (scene.querySelector('canvas')?.dataset.clockHand !== focus) {
        const diagram = focus ? { ...question.diagram, kind: 'review-clock-reading', focus } : question.diagram;
        draw(scene, { diagram });
      }
    }
    if (question.form === 'latest-start') {
      const interactive = active?.id === 'departure-minute';
      if (Boolean(scene.querySelector('.departure-clock-dial')) !== interactive) {
        const diagram = reviewVisuals.overview(question);
        if (interactive) {
          diagram.rewind = {
            minutes: trial.current.rewindMinutes ?? 0,
            limit: questionReview.departureRewindLimit,
            onChange(minutes) {
              if (records.current === trial && questionReview.updateDepartureRewind(trial, minutes)) save();
            }
          };
        }
        draw(scene, { diagram });
      }
    }
    if (question.form === 'meet-two-periods' && showingHint && !scene.querySelector('.review-period-flags[data-complete]')) {
      draw(scene, { diagram: reviewVisuals.overview(question, { showAnswer: true }) });
    }
    if (question.diagram?.kind === 'block-classification') {
      const colorConfirmed = trial.attempts.some(attempt => attempt.stepId === 'first-filter' && attempt.correct.every(Boolean));
      const shapeStage = scene.querySelector('[data-classification-stage="shape"]');
      shapeStage.hidden = !showingHint && !colorConfirmed;
      if (!shapeStage.hidden) window.PinyinAid.annotate(shapeStage);
    }
    const queue = scene.querySelector('.review-queue');
    queue?.toggleAttribute('data-show-totals', Boolean(trial.coaching?.result));
    queue?.toggleAttribute('data-count-first-wait', active?.id === 'short-first');
    if (question.form === 'incorrect-labels') {
      const showBranches = trial.attempts.some(attempt => attempt.stepId === 'exclude-label' && attempt.correct.every(Boolean));
      const stage = showingHint ? 'explained' : showBranches ? 'outcomes' : 'labels';
      if (scene.querySelector('[data-label-stage]')?.dataset.labelStage !== stage) {
        draw(scene, { diagram: reviewVisuals.overview(question, { showAnswer: showingHint, showBranches }) });
      }
    }

    if (frame) {
      showWalkthrough(frame, trial, protocol);
      return;
    }

    if (trial.coaching && !trial.coaching.done) {
      const plan = protocol.coachingFor(trial);
      const result = trial.coaching.result;
      if (result && question.typeId === 'elapsed') {
        const diagram = reviewVisuals.overview(question, { showAnswer: true });
        if (['review-elapsed-clock', 'review-departure-clock'].includes(diagram?.kind)) draw(scene, { diagram });
      }
      const replay = { ...plan.step, diagram: reviewVisuals.forStep(question, plan.step) };
      const content = result ?
        `<p class="review-guidance" role="status" data-pinyin>${result.correct ? '这一步答对了。' : `这一步的答案是 ${escape(plan.expected)}。`}</p>
         <p data-pinyin>${escape(plan.explanation)}</p>` :
        `${trial.walkthrough === undefined ? `<p class="review-guidance" data-pinyin>${escape(plan.hint)}</p>` : ''}
         ${questionText(replay)}${answerFields(plan.step, trial.coaching.draft, 'seat-coaching', question)}`;
      showSeatSlide(result ? '看一看' : '按提示试一次', content, result ? undefined : replay.diagram);
      const button = app.querySelector('#seat-confirm');
      button.textContent = result ? '继续练习' : '确认答案';
      window.PinyinAid.annotate(button);
      showSeatWaiting(false);
    } else if (trial.original === null) {
      showSeatSlide('原题', answerFields(question, [trial.draft], 'seat-original'));
    } else if (columns && (active?.cards || protocol.available(trial)[0]?.cards)) {
      showSeatSlide('摆两位数', digitColumns(question));
      showSeatWaiting(false);
      updateDigitColumns(app.querySelector('.seat-slide:last-child'), trial, active);
    } else if (trial.current) {
      const step = { ...active, diagram: reviewVisuals.forStep(question, active) };
      const title = `第 ${trial.attempts.length + 1} 问`;
      if (age && step.id !== 'age-bar-gap') {
        const label = app.querySelector('.age-practice-diagram .age-bracket span');
        if (!label.hasAttribute('data-age-confirmed')) {
          label.setAttribute('data-age-confirmed', '');
          label.textContent = `相差 ${age.gap} 岁`;
          window.PinyinAid.annotate(label.parentElement);
        }
      }
      const attempts = age ? trial.attempts.filter(attempt => attempt.stepId === step.id).length : 0;
      const hint = attempts ? `<p class="review-guidance" role="status" data-pinyin>${escape(step.hint)}
        ${escape(`${step.expression} ＝ ${attempts > 1 ? step.fields[0].expected : '□'}`)}</p>` : '';
      const fields = step.cards ? digitCardChoices(step, trial) :
        answerFields(step, trial.current.answers, `seat-${step.id}`, question);
      showSeatSlide(age || flagRoad || digitCards ? step.title : protocol === seatReview ? `${title} · ${step.title}` : title,
        `${questionText(step)}${hint}${fields}`, step.diagram);
      showSeatWaiting(false);
    } else {
      showSeatWaiting(true);
    }
  }

  function renderSeatComplete(trial) {
    if (view !== 'seat-trial') mountReview(seatReview.questionFor(trial));
    view = 'seat-complete';
    showSeatSlide('已完成');
    const next = app.querySelector('#seat-confirm');
    next.type = 'button';
    next.dataset.action = 'seat-start';
    next.textContent = '再试一题';
    window.PinyinAid.annotate(next);
    showSeatWaiting(false);
  }

  async function continueReview(records, protocol = seatReview) {
    const trial = records.current;
    const round = state.draft;
    const adaptive = records === round?.adaptive?.seatReview || records === round?.adaptive?.questionReview;
    const category = protocol === seatReview ? 'seat-review' : 'question-review';
    const reviewLog = entry => logAgent({ question: trial.questionId, reviewMode: adaptive ? 'adaptive' : 'standalone',
      trigger: trial.trigger, ...entry });
    if (protocol.walkthroughFrame?.(trial)) {
      renderReview(records, protocol);
      return;
    }
    if (protocol.evaluate(trial)) {
      if (!trial.coaching) {
        const next = coaching.start(protocol.coachingFor(trial));
        if (next) {
          trial.coaching = next;
          save();
        }
      }
      if (trial.coaching && !trial.coaching.done) {
        renderReview(records, protocol);
        return;
      }
      protocol.finish(records);
      if (records.current) return;
      if (adaptive) {
        model.scheduleReviewRetest(state, trial);
        delete state.streamSummary;
        reviewRevision++;
      }
      reviewLog({ action: `${category}-completed`, finding: trial.finding.code, status: trial.finding.status,
        attempts: trial.attempts.length, original: trial.original, evidence: trial.attempts,
        assisted: trial.coaching?.result });
      save();
      if (adaptive) resumeAdaptive();
      else renderSeatComplete(trial);
      return;
    }
    renderReview(records, protocol);
    const choices = protocol.available(trial);
    if (!choices.length || pendingReviewStep.has(trial)) return;
    if (protocol === questionReview && questionReview.isDigitColumnsTrial(trial) && choices[0].cards) return;
    pendingReviewStep.add(trial);
    let stepId = choices[0].id;
    let source = 'local';
    let error;
    try {
      const context = protocol.requestContext(trial, choices);
      reviewLog({ action: `${category}-input`, candidates: context.candidates,
        observed: context.observations.map(({ stepId, correct }) => ({ stepId, correct })) });
      const immediate = trial.trigger === 'help' && !trial.attempts.length;
      const response = immediate || choices.length === 1 || (protocol === questionReview && !adaptiveClient) ? {} :
        adaptive ? await requestAdaptive(category, client => client.chooseReviewStep(context)) :
          seatClient ? { value: await seatClient.chooseReviewStep(context) } : { error: 'unavailable' };
      const result = response.value;
      error = response.error;
      if (result) {
        stepId = result;
        source = 'agent';
      }
    } catch (failure) {
      error = adaptiveErrorCodes.has(failure?.code) ? failure.code : 'network';
    } finally {
      pendingReviewStep.delete(trial);
    }
    const applied = (!adaptive || state.draft === round) && records.current === trial && protocol.select(trial, stepId, source);
    reviewLog({ action: `${category}-decision`, source, step: stepId, applied, error });
    if (!applied) return;
    save();
    if (view === 'seat-trial' && visibleReview?.records === records) renderReview(records, protocol);
  }

  function startSeatTrial() {
    const records = state.seatReview ??= seatReview.empty();
    if (!records.current) {
      records.current = seatReview.start(records.history);
      save();
    }
    void continueReview(records);
  }

  function changeSeatAnswer(index, value) {
    const { records, protocol } = visibleReview;
    const trial = records.current;
    let changed;
    if (trial.coaching) {
      const answers = [...trial.coaching.draft];
      answers[index] = value;
      changed = coaching.update(trial.coaching, protocol.coachingFor(trial), answers);
    } else changed = trial.original === null ? seatReview.updateOriginal(trial, value) : protocol.update(trial, index, value);
    if (!changed) return false;
    save();
    app.querySelector('#seat-answer-notice').textContent = '';
    return true;
  }

  function toggleDigitCard(button) {
    const { records, protocol } = visibleReview;
    const trial = records.current;
    const steps = protocol.stepsFor(trial);
    const step = steps.find(item => item.id === trial.current?.stepId);
    if (!step?.cards) return;
    const digit = button.dataset.digitCard;
    const previous = trial.current.answers[0];
    const selected = step.cards.digits.filter(value => value === digit ? !previous.includes(value) : previous.includes(value)).join('');
    if (!changeSeatAnswer(0, selected)) return;
    button.setAttribute('aria-pressed', String(selected.includes(digit)));
    renderDigitBoard(trial, steps);
    if (questionReview.isDigitColumnsTrial(trial)) {
      updateDigitColumns(button.closest('.seat-slide'), trial, step);
      return;
    }
    const feedback = button.closest('.seat-slide').querySelector('.review-digit-message');
    feedback.textContent = digitCardFeedback(step, selected, false);
    window.PinyinAid.annotate(feedback);
  }

  function submitSeatAnswer() {
    const { records, protocol } = visibleReview;
    const trial = records.current;
    if (protocol.moveWalkthrough?.(trial, 1)) {
      save();
      void continueReview(records, protocol);
      return;
    }
    if (trial.original !== null && !trial.current && !trial.coaching) return;
    const notice = app.querySelector('#seat-answer-notice');
    if (trial.coaching) {
      if (trial.coaching.result) coaching.proceed(trial.coaching);
      else if (!coaching.submit(trial.coaching, protocol.coachingFor(trial))) {
        notice.textContent = '请完成这一问。';
        window.PinyinAid.annotate(notice);
        return;
      }
    } else if (trial.original === null) {
      if (!trial.draft.trim()) {
        notice.textContent = '请先完成这道题。';
        window.PinyinAid.annotate(notice);
        return;
      }
      trial.original = trial.draft;
    } else if (!protocol.complete(trial)) {
      notice.textContent = '请完成这一问。';
      window.PinyinAid.annotate(notice);
      return;
    }
    if (protocol === questionReview && questionReview.isDigitColumnsTrial(trial)) {
      const last = trial.attempts.at(-1);
      const step = protocol.stepsFor(trial).find(candidate => candidate.id === last.stepId);
      if (step.cards && last.correct.includes(false)) protocol.chooseDigitTens(trial, step.cards.tens);
    }
    notice.textContent = '';
    save();
    void continueReview(records, protocol);
  }

  function groupCounts(rows) {
    const stats = { correct: 0, wrong: 0, blank: 0, total: 0, covered: 0 };
    for (const row of rows) {
      for (const status of ['correct', 'wrong', 'blank', 'total']) stats[status] += row.counts[status];
      if (row.counts.total) stats.covered++;
    }
    return stats;
  }

  function summarizeGroup(group, rows) {
    const stats = groupCounts(rows);
    return `${group} · ${stats.total ? statText(stats) : '未测'}`;
  }

  function renderPerformanceChart(rows) {
    const groups = [...new Set(rows.map(row => row.group))];
    const items = groups.map(group => {
      const types = rows.filter(row => row.group === group);
      const counts = groupCounts(types);
      const result = counts.total ? `答对 ${counts.correct} / ${counts.total} 题` : '未测';
      return `<li>
        <div class="performance-label"><h3 data-pinyin>${escape(group)}</h3><span data-pinyin>${result}</span></div>
        ${counts.total ? bar(counts) : '<div class="performance-empty" aria-hidden="true"></div>'}
        <small class="muted" data-pinyin>已测 ${counts.covered} / ${types.length} 类</small>
      </li>`;
    }).join('');
    return card(`${heading('板块表现')}
      <div class="performance-legend"><span data-pinyin>答对</span><span data-pinyin>答错</span></div>
      <ul class="performance-chart">${items}</ul>`);
  }

  function seatResult(history, trials) {
    const diagnostic = model.seatDiagnostic(history, trials);
    if (!diagnostic.previous) return;
    const row = (title, prefix, items) => {
      const correct = items.filter(item => item.status === 'correct').length;
      const status = !items.length ? `${prefix}未测` : prefix === '原题' ?
        (correct ? '原题答对' : '原题答错') : `${prefix}${items.at(-1).status === 'correct' ? '通过' : '待巩固'}`;
      return { title, status, correct, wrong: items.length - correct };
    };
    return [row('原题', '原题', diagnostic.original), row('换数字', '复测', diagnostic.retest),
      row('换问法', '迁移', diagnostic.migration)];
  }

  function renderLearningStatus() {
    view = 'summary';
    const topic = model.topicFor(state.draft);
    const { rounds, distribution, total, forms, recent } = model.practiceContext(state);
    const rows = bank.streamTypes.map(type => ({ ...type, counts: distribution[type.id], forms: forms[type.id] }));
    const seat = seatResult(rounds, state.seatReview?.history);
    const seatSection = seat ? card(`${heading('座位题诊断')}<ul class="rows" data-seat-evidence>${seat.map(item =>
      `<li><h3 data-pinyin>${item.title}</h3><small data-pinyin>${item.status}${item.correct + item.wrong ?
        ` · 答对 ${item.correct} · 答错 ${item.wrong}` : ''}</small></li>`).join('')}</ul>`) : '';
    const cached = state.streamSummary?.count === total.total ? state.streamSummary : null;
    const recentReviews = recent.filter(item => item.review).slice(-5).reverse();
    const remaining = rows.filter(row => !row.counts.total).length;
    mount([
      card(`${heading('学习情况')}
        <p class="stat-line" data-pinyin>${statText(total)} · ${remaining} 类未测</p>${bar(total)}
        <p id="practice-advice" class="muted" role="status" hidden data-pinyin></p>
        <div id="practice-summary" aria-live="polite">${cached ? summaryText(cached) :
          `<p class="muted" data-pinyin>${!recent.length ? '答几道题后，这里会显示学习情况。' : total.total && adaptiveClient ?
            '正在整理学习情况。' : '下方是作答记录。'}</p>`}</div>
        <div class="actions"><a class="primary route-link" href="${topic ? practiceHash(topic.id) : '#'}">${pinyin('继续练习')}</a></div>`),
      renderPerformanceChart(rows),
      seatSection,
      recentReviews.length ? card(`${heading('最近追问')}<ul class="rows">${recentReviews.map(item =>
        `<li><h3 data-pinyin>${escape(item.formLabel ?? item.type)}</h3>
        <small data-pinyin>${item.trigger === 'help' ? '主动求助 · ' : ''}${escape(item.review.label)}${item.assisted ?
          item.assisted.correct ? ' · 提示后答对' : ' · 提示后仍需练习' : ''}</small></li>`).join('')}</ul>`) : '',
      card(`${heading('题型分布')}${groupedRows(rows, row => `<li><h3 data-pinyin>${escape(row.title)}</h3>
        ${row.counts.total ? `<small data-pinyin>${statText(row.counts)}</small>${bar(row.counts)}` : '<small data-pinyin>未测</small>'}
        <details class="variant-distribution"><summary data-pinyin>已测 ${row.forms.filter(form => form.counts.total).length} / ${row.forms.length} 种问法</summary>
          <ul class="rows">${row.forms.map(form => `<li><p data-pinyin>${escape(form.label)}</p><small data-pinyin>${form.counts.total ?
            statText(form.counts) : '未测'}</small></li>`).join('')}</ul></details></li>`, summarizeGroup)}`)
    ].join(''), true);
    updateAdvice(state.draft?.adaptive?.advice);
    if (total.total && adaptiveClient && !cached) void refreshLearningStatus({ total, rows, recent, seat });
  }

  function summaryText(summary) {
    return `<p data-pinyin>${escape(summary.overview)}</p>${summary.findings?.length ? `<ul class="rows">${summary.findings.map(item =>
      `<li><h3 data-pinyin>${escape(item.observation)}</h3><p data-pinyin>${escape(item.practice)}</p></li>`).join('')}</ul>` : ''}`;
  }

  async function refreshLearningStatus({ total, rows, recent, seat }) {
    const count = total.total;
    const revision = reviewRevision;
    const key = `${count}:${revision}`;
    if (pendingSummary === key) return;
    pendingSummary = key;
    try {
      const { value } = await requestAdaptive('summary', client => client.summarizeAssessment({
        streaming: true, answers: recent, total, seatDiagnostic: seat,
        history: rows.map(({ title, counts, forms }) => ({ type: title, correct: counts.correct, wrong: counts.wrong,
          untestedForms: forms.filter(form => !form.counts.total).length,
          forms: forms.filter(form => form.counts.total).map(form => ({ name: form.label, transfer: Boolean(form.transfer),
            correct: form.counts.correct, wrong: form.counts.wrong })) }))
      }));
      if (bridge.invalidated || reviewRevision !== revision || model.practiceContext(state).total.total !== count) return;
      const text = (value, limit) => typeof value === 'string' && Boolean(value.trim()) && value.length <= limit;
      if (text(value?.overview, 500)) {
        const findings = Array.isArray(value.findings) ? value.findings.filter(item =>
          text(item?.observation, 120) && text(item?.practice, 120)).slice(0, 3) : [];
        state.streamSummary = { count, overview: value.overview, findings: findings.map(({ observation, practice }) => ({ observation, practice })) };
        save();
      }
      const panel = app.querySelector('#practice-summary');
      if (!panel) return;
      panel.innerHTML = state.streamSummary?.count === count ? summaryText(state.streamSummary) :
        '<p class="muted" data-pinyin>这次先看下方的作答记录。</p>';
      window.PinyinAid.annotate(panel);
    } finally {
      if (pendingSummary === key) pendingSummary = undefined;
    }
  }

  app.addEventListener('input', event => {
    const input = event.target;
    if (input.dataset.answer === undefined || input.closest('[inert]')) return;
    const index = Number(input.dataset.answer);
    const radio = input.type === 'radio';
    const value = radio && !input.checked ? '' : input.value;
    if (view === 'adaptive') changeAdaptiveAnswer(index, value);
    else if (view === 'seat-trial' && !changeSeatAnswer(index, value)) {
      const trial = visibleReview.records.current;
      input.value = trial.coaching?.draft[index] ?? (trial.original === null ? trial.draft : trial.current?.answers[index] ?? '');
    }
  });
  app.addEventListener('submit', event => {
    const form = event.target;
    if (form.id === 'adaptive-answer-form') {
      event.preventDefault();
      if (view !== 'adaptive') return;
      const round = state.draft;
      const question = getCurrent();
      if (model.confirmAdaptive(round)) {
        const status = model.grade(question, round.answers[question.id]);
        logAdaptive(round, 'answer-confirmed', { answered: question.id, status, reviewPending: Boolean(model.pendingReview(round)) });
        save();
        const guide = status === 'correct' && examUI.renderPromptSupport(question);
        if (guide) showPaperResult(question, guide);
        else resumeAdaptive();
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
  });

  function cancelSelectedChoice(option) {
    const index = Number(option.dataset.answer);
    if (view === 'seat-trial') {
      const trial = visibleReview.records.current;
      const answer = trial.coaching?.draft[index] ?? (trial.original === null ? trial.draft : trial.current?.answers[index]);
      if (answer !== option.value) return false;
      option.checked = false;
      changeSeatAnswer(index, '');
      return true;
    }
    if (state.draft.answers[getCurrent().id]?.[index] !== option.value) return false;
    option.checked = false;
    changeAdaptiveAnswer(index, '');
    return true;
  }

  function toggleQuestionName(trigger) {
    const tip = app.querySelector('#question-name-tip');
    tip.hidden = !tip.hidden;
    trigger.setAttribute('aria-expanded', String(!tip.hidden));
  }

  app.addEventListener('keydown', event => {
    const option = event.target;
    if (event.key === 'Escape' && option.matches('.question-name-trigger[aria-expanded="true"]')) {
      toggleQuestionName(option);
      return;
    }
    if (!['seat-trial', 'adaptive'].includes(view) || option.closest('[inert]') || option.type !== 'radio' ||
        option.dataset.answer === undefined || event.key !== ' ') return;
    if (event.repeat || cancelSelectedChoice(option)) event.preventDefault();
  });

  app.addEventListener('click', event => {
    const option = event.target;
    const nameTrigger = option.closest('[data-action="toggle-question-name"]');
    if (nameTrigger) {
      toggleQuestionName(nameTrigger);
      return;
    }
    const digitTens = option.closest('[data-digit-tens]');
    if (view === 'seat-trial' && digitTens && !digitTens.disabled && !digitTens.closest('[inert]')) {
      const { records, protocol } = visibleReview;
      const trial = records.current;
      const result = protocol.chooseDigitTens(trial, digitTens.dataset.digitTens);
      if (result === 'selected') {
        save();
        app.querySelector('#seat-answer-notice').textContent = '';
        const steps = protocol.stepsFor(trial);
        renderDigitBoard(trial, steps);
        updateDigitColumns(digitTens.closest('.seat-slide'), trial, steps.find(step => step.id === trial.current.stepId));
      } else if (result === 'incomplete') {
        const notice = app.querySelector('#seat-answer-notice');
        notice.textContent = '先选齐这一组的个位卡片，再换十位。';
        window.PinyinAid.annotate(notice);
      }
      return;
    }
    const digitCard = option.closest('[data-digit-card]');
    if (view === 'seat-trial' && digitCard && !digitCard.disabled && !digitCard.closest('[inert]')) {
      toggleDigitCard(digitCard);
      return;
    }
    if (view === 'paper-result' && option.closest('[data-action="continue-after-paper"]')) {
      resumeAdaptive();
      return;
    }
    const skipAction = option.closest('[data-action="defer-question"], [data-action="undo-skip"]')?.dataset.action;
    if (view === 'adaptive' && skipAction) {
      const updateOrder = skipAction === 'undo-skip' ? model.undoSkip : model.deferQuestion;
      if (updateOrder(state.draft)) {
        adaptiveOrderRevision++;
        save();
        resumeAdaptive();
      }
      return;
    }
    if (view === 'adaptive' && option.closest('[data-action="request-review"]')) {
      const round = state.draft;
      const question = getCurrent();
      if (model.requestReview(round)) {
        logAdaptive(round, 'review-requested', { question: question.id, trigger: 'help' });
        save();
        resumeAdaptive();
      }
      return;
    }
    if (view === 'seat-trial' && option.closest('[data-action="return-from-help"]')) {
      const round = state.draft;
      if (visibleReview.records === model.pendingReview(round) && model.returnFromHelp(round)) {
        visibleReview = null;
        save();
        renderAdaptive();
        void assessAdaptive();
      }
      return;
    }
    if (view === 'seat-trial' && option.closest('#walkthrough-back') &&
        visibleReview.protocol.moveWalkthrough?.(visibleReview.records.current, -1)) {
      save();
      renderReview(visibleReview.records, visibleReview.protocol);
      return;
    }
    if (['seat-trial', 'adaptive'].includes(view) && !option.closest('[inert]') && option.type === 'radio' && option.dataset.answer !== undefined) {
      cancelSelectedChoice(option);
      return;
    }
    if (event.target.closest('[data-action="seat-start"]')) startSeatTrial();
  });

  try {
    const apiKey = window.BrisonGrading.consumeApiKey(location, history, document, logAgent);
    if (apiKey) {
      seatClient = window.BrisonGrading.createClient({ apiKey, timeoutMs: 8000, onTrace: logAgent });
      adaptiveClient = window.BrisonGrading.createClient({ apiKey, timeoutMs: 18_000, onTrace: logAgent });
      adaptiveUnavailable = null;
    }
  } catch (error) {
    adaptiveUnavailable = ['key', 'key_url', 'key_duplicate'].includes(error?.code) ? error.code : 'key_initialization';
    logAgent({ action: 'api-key-error', error: adaptiveUnavailable });
  }
  logAgent({ action: 'agent-ready', enabled: Boolean(adaptiveClient), streaming: true });

  load();
  if (adaptiveClient && model.isStream(state.draft)) state.draft.adaptive.reviewed = -1;
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
})();
