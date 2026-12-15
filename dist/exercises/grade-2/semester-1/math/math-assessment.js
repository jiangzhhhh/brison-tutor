(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const preview = params.has('review');
  const bridge = window.ProgressBridge;
  const exercise = window.EXERCISES.find(item => item.id === bridge.exerciseId);
  const { currentKey, schemaVersion } = exercise.storage;
  const bank = window.MathAssessmentBank;
  const model = window.MathAssessment;
  const seatReview = window.MathSeatReview;
  const questionReview = window.MathQuestionReview;
  const reviewVisuals = window.MathReviewVisuals;
  const { render: renderDiagram, drawOption } = window.MathAssessmentDiagrams;
  const examUI = window.MathAssessmentExamUI;
  const examSources = window.MathAssessmentSources;
  const coaching = window.ReviewCoaching;
  const journal = window.MathPracticeJournal;
  const a2ui = window.MathReviewA2UI;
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
  const { escape, pinyin, practiceHeader, renderFields, drawOptions } = window.AssessmentControls;
  const button = (action, label, style = 'secondary', extra = '') =>
    `<button type="button" class="${style}" data-action="${action}" ${extra}>${pinyin(label)}</button>`;
  const heading = text => `<h2 tabindex="-1" data-pinyin>${escape(text)}</h2>`;
  const agentStatusLabels = { ready: 'Agent 已就绪', local: '本地出题 · Agent 未配置' };
  const keyStatusLabels = {
    key_missing: 'API Key 未配置', key: 'API Key 无效', authorization: 'API Key 授权失败', balance: 'API Key 不可用（余额不足）'
  };
  const agentStatus = () => adaptiveClient ? 'ready' : adaptiveUnavailable === 'key_missing' ? 'local' : 'unavailable';
  const agentStatusLabel = status => agentStatusLabels[status] ?? keyStatusLabels[adaptiveUnavailable] ?? 'API Key 不可用';
  function practiceHeading(text, status, navigation, { name, references } = {}) {
    const title = status ? `<h2 class="assessment-question-heading" tabindex="-1"><span data-agent-status="${status}" role="img"
      aria-label="${agentStatusLabel(status)}" title="${agentStatusLabel(status)}"></span>${pinyin(text)}</h2>` : heading(text);
    const namedTitle = name || references ? `<div class="assessment-question-title">${title}
      <button type="button" class="question-name-trigger" data-action="toggle-question-name"
        aria-label="${references ? '查看题目名称和出处' : '查看题目名称'}"
        aria-expanded="false" aria-controls="question-name-tip"><span aria-hidden="true">?</span></button>
      <div id="question-name-tip" class="question-name-tip" hidden>
        ${name ? `<strong class="question-name-text" data-pinyin>${escape(name)}</strong>` : ''}${references ?? ''}
      </div>
    </div>` : title;
    return practiceHeader(namedTitle, navigation);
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
  let adaptiveRetryAt = 0;
  let adaptiveUnavailable = 'key_missing';
  let repairSavedBuffer = true;
  const recommendComprehensiveQuestions = false;
  const session = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let presentation;
  let probePresentation;
  let recommendation;
  const guideRequests = new WeakSet();
  const firstGuideReturnDelayMs = 3000;
  let guideOverlay;

  function record(action, details, { round = state.draft, question = round?.questionIds[round.current] ?? null,
    scope = model.topicFor(round)?.id ?? 'comprehensive' } = {}) {
    if (bridge.invalidated) return;
    return journal.append(state, { session, scope, batch: round?.startedAt ?? null, question }, action, details);
  }

  function elapsedSince(start) {
    return start === undefined ? {} : { elapsedMs: Math.max(0, Math.round(performance.now() - start)) };
  }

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
    if (preview) return;
    if (bridge.withWriteLock) return bridge.withWriteLock(persist).catch(() => storageError('进度保存失败，离开页面后可能丢失。'));
    return persist();
  }

  function mount(html, focus) {
    guideOverlay?.disconnect();
    guideOverlay = undefined;
    app.innerHTML = html;
    window.PinyinAid.annotate(document);
    drawOptions(app, drawOption);
    if (focus) app.querySelector('h2')?.focus();
  }

  function questionPrompt(question, { showKeywords = false, words = [] } = {}) {
    const keywords = showKeywords && (question.form === 'two-digit-numbers' || question.form === 'even-numbers') ?
      ['两位数', '只能用一次', '个位必须是偶数'] : [];
    const emphasis = [...new Set([...words, ...keywords])].sort((a, b) => b.length - a.length);
    const pattern = emphasis.length && new RegExp(`(${emphasis.map(word => word.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('|')})`, 'g');
    const render = text => (pattern ? text.split(pattern) : [text]).map(part => {
      const content = escape(part).replace(/[○□]/g, '<span class="question-blank" role="img" aria-label="待填空格"></span>');
      if (words.includes(part)) return `<mark class="question-keyword" data-agent-keyword>${content}</mark>`;
      return keywords.includes(part) ? `<mark class="question-keyword">${content}</mark>` : content;
    }).join('');
    if (question.exam?.kind === 'paper-angle') {
      let prompt = '';
      let offset = 0;
      question.exam.instructions.forEach((part, index) => {
        const start = question.prompt.indexOf(part, offset);
        if (start < 0) return;
        prompt += `${render(question.prompt.slice(offset, start))}<span data-paper-angle-order="${index}">${render(part)}</span>`;
        offset = start + part.length;
      });
      return prompt + render(question.prompt.slice(offset));
    }
    return render(question.prompt);
  }

  function questionText(question, options) {
    return `<p class="question" data-pinyin>${questionPrompt(question, options)}</p>${question.diagram ? '<div data-diagram></div>' : ''}`;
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
    if (question.diagram) renderDiagram(container.querySelector('[data-diagram]'), question.diagram);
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
    const base = preview ? 'math-assessment.html' : '';
    const aliases = {'two-and-four-legs':'鸡兔同笼','age-difference':'年龄问题','two-digit-numbers':'摆两位数','wrong-number':'错算还原'};
    const link = (title, href, label = title) =>
      `<a class="secondary route-link" href="${escape(href)}" aria-label="${escape(label)}">${pinyin(title)}</a>`;
    const randomLink = (topic, title) => `<a class="primary route-link" href="${base}${practiceHash(topic.id)}"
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
            `<li data-search="${escape(type.title + variant.title + (aliases[variant.forms[0]] ?? ''))}">
              ${link(variant.title, base + practiceHash(variant.id), `随机练这个问法：${variant.title}`)}
              <a class="primary route-link practice-guide" href="?review=${encodeURIComponent(variant.id)}"
                aria-label="${escape('进入引导：' + variant.title)}">${pinyin('进入引导')}</a>
            </li>`).join('')}</ul>
        </div>
      </details></li>`;
    };
    const library = model.practiceSections.map(section => `<details data-group="${escape(section.title)}">
      <summary data-pinyin>${escape(section.title)}</summary>
      <div class="practice-section-action">${randomLink(section, '本板块随机练')}</div>
      <ul class="rows">${section.types.map(typeRow).join('')}</ul></details>`).join('');
    mount(card(`${heading('专项练习')}
      <section class="practice-library"><p data-pinyin>点问法自己练，点「进入引导」跟着步骤学。</p>
        <input type="search" aria-label="搜索题型或问法" placeholder="搜索题型或问法">
        <p role="status"></p>${library}</section>
      <div class="actions"><a class="primary route-link" href="${base}#">${pinyin('继续综合练习')}</a></div>`), true);
    const menu = app.querySelector('.practice-library');
    const search = menu.querySelector('input');
    for (const disclosure of menu.querySelectorAll('details')) {
      const id = disclosure.dataset.group ?? disclosure.dataset.practiceType;
      disclosure.open = expandedPractice.has(id);
      disclosure.addEventListener('toggle', () => {
        if (search.value.trim()) return;
        if (disclosure.open) expandedPractice.add(id);
        else expandedPractice.delete(id);
      });
    }
    function filter() {
      const term = search.value.trim();
      let count = 0;
      for (const group of menu.querySelectorAll('[data-group]')) {
        const before = count;
        for (const type of group.querySelectorAll('[data-practice-type]')) {
          const start = count;
          for (const row of type.querySelectorAll('[data-search]')) {
            row.hidden = !group.dataset.group.includes(term) && !row.dataset.search.includes(term);
            if (!row.hidden) count++;
          }
          type.parentElement.hidden = count === start;
          type.open = term ? count > start : expandedPractice.has(type.dataset.practiceType);
        }
        group.hidden = count === before;
        group.open = term ? count > before : expandedPractice.has(group.dataset.group);
      }
      menu.querySelector('[role=status]').textContent = term ? `找到 ${count} 种问法` : '';
    }
    search.addEventListener('input', filter);
    const focus = params.get('focus');
    if (focus) {
      const guide = [...menu.querySelectorAll('.practice-guide')].find(a => a.search === '?review=' + encodeURIComponent(focus));
      if (guide) {
        guide.closest('[data-group]').open = guide.closest('[data-practice-type]').open = true;
        guide.focus();
        guide.scrollIntoView({block: 'center'});
      }
      params.delete('focus');
      const url = new URL(location.href);
      url.searchParams.delete('focus');
      history.replaceState(history.state, '', url);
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
    const route = location.hash.slice(1) || 'comprehensive';
    if (route === 'comprehensive' || route === 'practice' || route.startsWith('practice/') ||
        route === 'learning-status' || route === 'seat-review' || /^history(?:\/\d+)?$/.test(route)) {
      record('scope', { route });
      save();
    }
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

  function answerFields(item, values, group = 'answer', original = item) {
    const stepId = original === item ? undefined : item.id;
    if (!stepId || stepId === 'retry') {
      const examFields = examUI.renderAnswer(original, values, item.fields);
      if (examFields) return examFields;
    }
    if (item.cellLabels) {
      const [field] = item.fields;
      const optionLabels = Object.fromEntries(field.options.map((value, i) => [value, item.cellLabels[i]]));
      return `<div class="recovery-cells">${renderFields([{ ...field, optionLabels }], values, { group })}</div>`;
    }
    return renderFields(item.fields, values, { group, figuresFor: field => reviewVisuals.forOptions(original, stepId, field) });
  }

  function renderAdaptive() {
    view = 'adaptive';
    const round = state.draft;
    const question = bank.getQuestion(round.questionIds[round.current]);
    const undo = model.canUndoSkip(round);
    if (!question) {
      const message = round.deferred?.length ? '当前没有新题。' : '正在准备下一题。';
      mount(card(`${practiceHeading('数学练习', undefined, { undo })}
        <p role="status" data-pinyin>${message}</p>`), true);
      return;
    }
    const number = state.history.filter(model.isStream).reduce((count, item) => count + item.current, round.current + 1);
    const retest = model.isReviewRetest(state, question);
    const title = retest ? '换题复测' : `第 ${number} 题`;
    const topic = model.topicFor(round);
    const scope = topic ? `<p class="muted practice-scope" data-pinyin>${escape(topic.title)}</p>` : '';
    const navigation = { undo, skip: 'defer-question' };
    // 座位比较的专项名称包含作答结果，题目名只显示统一的问法。
    const questionName = question.form === 'seating-compare' ? '看图判断座位够不够' :
      bank.describeForm(question)?.label ?? bank.streamTypes.find(type => type.id === question.typeId)?.title;
    const details = { name: questionName, references: questionSource(question) };
    mount(card(`${practiceHeading(title, agentStatus(), navigation, details)}${scope}${questionText(question)}
      <form id="adaptive-answer-form">${answerFields(question, round.answers[question.id] ?? model.emptyAnswers(question))}
      <p class="feedback" id="adaptive-answer-notice" role="alert" data-pinyin></p>
      <div class="actions"><button type="submit" class="primary" data-pinyin>确认答案</button>
      ${button('request-review', '提示')}</div></form>`), true);
    draw(app, question);
    logAdaptive(round, 'question-shown', { type: question.typeId, form: question.form, transfer: Boolean(question.transfer) });
    if (presentation?.round !== round || presentation?.id !== question.id) {
      const scopeId = topic?.id ?? 'comprehensive';
      const events = state.practiceJournal?.events;
      const sameQuestion = event => event.scope === scopeId && event.question === question.id;
      // 延期题跨批次恢复后，仍沿用跳过前的曝光。
      const restoredSkip = !topic && events?.some(event => sameQuestion(event) &&
        event.batch === round.startedAt && event.action === 'undoSkip');
      const shown = events?.findLast(event => sameQuestion(event) && event.action === 'question' &&
        (restoredSkip || event.batch === round.startedAt));
      const selected = round.adaptive.recommendation?.id === question.id ? round.adaptive.recommendation.requested : undefined;
      const source = shown?.details.source ?? (selected ? 'agent' : 'local');
      presentation = { round, id: question.id, at: performance.now() };
      if (!shown) {
        const random = round.adaptive.randomQuestions?.includes(question.id);
        record('question', { type: question.typeId, form: question.form, transfer: Boolean(question.transfer), source, retest,
          ...(selected ? { recommendedBy: selected } : {}), ...(random ? { random: true } : {}) }, { round, question: question.id });
        save();
      }
    }
    updateAdvice(round.adaptive.advice);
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
        const indicator = app.querySelector('[data-agent-status]');
        if (indicator) {
          indicator.dataset.agentStatus = agentStatus();
          indicator.title = agentStatusLabel(indicator.dataset.agentStatus);
          indicator.setAttribute('aria-label', indicator.title);
        }
        logAgent({ action: 'agent-disabled', operation, error: code });
      } else if (code === 'rate_limit') {
        adaptiveRetryAt = Date.now() + 10_000;
        logAgent({ action: 'agent-cooldown', operation, error: code, retryAfterMs: 10_000 });
      }
      return { error: code };
    }
  }

  function practiceScheduleOptions() {
    return { seatTrials: state.seatReview?.history, practiceJournal: state.practiceJournal, practiceDrafts: state.practiceDrafts };
  }

  function assessAdaptive() {
    const round = state.draft;
    if (!model.isStream(round) || bridge.invalidated || model.pendingReview(round) || round.adaptive.reviewed === round.current) return;
    const request = model.adaptiveRequest(round, state.history, practiceScheduleOptions());
    if (!request.slots && round.deferred?.length) return;
    if (!model.applyAdaptivePlan(round, request)) return;
    logAdaptive(round, 'plan-local', { remaining: request.coverageRemaining });
    if (request.slots) record('recommend', { outcome: 'local', slots: request.slots });
    save();
    if (view === 'adaptive' && request.current === null) renderAdaptive();
    const recommend = recommendComprehensiveQuestions || model.topicFor(round);
    if (recommend && request.current && request.slots && adaptiveClient) void recommendNext(round, request);
  }

  async function recommendNext(round, request) {
    const { distribution, forms, total, recent } = model.practiceContext(state);
    const candidates = request.candidates.slice(0, 48).map(({ id, type, formLabel, coverage, formCoverage, reviewUse, retestFinding }) =>
      ({ id, type, form: formLabel, coverage, formCoverage, reviewUse, retestFinding }));
    const context = { global: { total, interaction: journal.totals(state.practiceJournal),
      types: bank.streamTypes.map(({ id, title }) => ({ id, title, ...distribution[id],
        untestedForms: forms[id].filter(form => !form.counts.total).length,
        testedForms: forms[id].filter(form => form.counts.total).map(({ form, transfer, counts }) => ({ form, transfer, ...counts })) })) },
      recentAnswers: recent, recentActions: state.practiceJournal?.events.slice(-12).map(({ action, question, scope, details }) =>
        ({ action, question, scope, correct: details.correct, outcome: details.outcome, finding: details.finding })), candidates };
    const attempt = recommendation = { round, current: request.current };
    const requested = record('recommend', { outcome: 'requested', candidates: candidates.length }, { round, question: request.current });
    save();
    const started = performance.now();
    const { value, error } = await requestAdaptive('recommendation', client => client.recommendMathQuestion(context));
    if (bridge.invalidated) return;
    const stale = attempt !== recommendation || round !== state.draft || request.current !== round.questionIds[round.current] ||
      model.pendingReview(round);
    const accepted = !stale && value && model.applyRecommendation(round, request, value.questionId);
    if (accepted) round.adaptive.recommendation = { id: value.questionId, requested };
    const outcome = stale ? 'stale' : accepted ? 'accepted' : error ?? 'rejected';
    record('recommend', { requested, outcome, ...elapsedSince(started), ...(value ? { id: value.questionId } : {}),
      ...(value?.reason ? { reason: value.reason.slice(0, 240) } : {}) }, { round, question: request.current });
    save();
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
    state.draft = model.startStream(previous, state.history, practiceScheduleOptions());
    if (state.draft !== previous) {
      if (previous && !model.isStream(previous)) pendingResumedBackup = `${currentKey}:backup:stream:${previous.startedAt}`;
      else if (previous) pendingResumedBackup = `${currentKey}:backup:full-bank:${previous.startedAt}`;
      save();
    }
    const refreshed = model.refreshBuffer(state.draft);
    const archived = model.archiveStream(state);
    if (archived) record('archive', { answered: state.history.at(-1).current }, { round: state.history.at(-1) });
    const round = state.draft;
    const records = model.pendingReview(round);
    if (records) {
      if (refreshed || pendingUpgrade) save();
      const protocol = records === round.adaptive.seatReview ? seatReview : questionReview;
      void continueReview(records, protocol);
      return;
    }
    const refilled = model.refillAdaptive(round, state.history, { ...practiceScheduleOptions(), repairBuffer: repairSavedBuffer });
    repairSavedBuffer = false;
    if (refilled || archived || refreshed || pendingUpgrade) save();
    if (refilled) logAdaptive(round, 'refill', { source: 'local' });
    renderAdaptive();
    assessAdaptive();
  }

  function mountReview(question, protocol = seatReview, ageDiagram, digitCards = false) {
    const scene = { ...question, diagram: ageDiagram || digitCards ? undefined : reviewVisuals.overview(question) };
    mount(card(`${practiceHeading(protocol === seatReview ? '座位够不够' : '再想一步')}
      <form id="seat-trial-form">
        <div class="seat-layout">
          <div class="seat-scene">${questionText(scene, { showKeywords: true })}${ageDiagram ? ageDiagramFigure(ageDiagram, true) : ''}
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
    drawOptions(slide, drawOption);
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
      const cards = numbers.map(number => `<li data-agent-target="number-${escape(number)}">${escape(number)}</li>`).join('');
      return `<div class="review-digit-group" data-agent-target="tens-${escape(tens)}"${editing ? ' data-editing' : ''}>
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
    const canReturn = !preview && trial.trigger === 'help';
    if (preview) window.MathReviewLibrary.sync(trial, protocol);
    const entering = view !== 'seat-trial' || visibleReview?.records !== records;
    visibleReview = { records, protocol };
    view = 'seat-trial';
    const question = protocol.questionFor(trial);
    if (protocol === questionReview && window.MathRecovery.isTrial(trial)) {
      if (!trial.current) return;
      const back = canReturn ? button('return-from-help', '回去答题') : '';
      mount(card(window.MathRecovery.markup(question, back)), false);
      noteProbe(trial);
      window.MathRecovery.bind(app, question, trial, value => {
        if (protocol.update(trial, 0, value)) save();
      }, () => {
        if (records.current !== trial || !protocol.complete(trial)) return;
        const last = trial.attempts.at(-1);
        recordReview(trial, 'probeAnswer', { step: last.stepId, source: last.source, correct: last.correct[0],
          fields: last.correct, ...elapsedSince(probePresentation?.at) });
        save();
        void continueReview(records, protocol);
      });
      return;
    }
    const age = protocol === questionReview && questionReview.isAgeTrial(trial) ? window.MathReviewGuidance.agePractice(question) : null;
    const flagRoad = protocol === questionReview && questionReview.isFlagRoadTrial(trial);
    const digitCards = protocol === questionReview && questionReview.isDigitCardsTrial(trial);
    const columns = digitCards && questionReview.isDigitColumnsTrial(trial);
    const steps = trial.current || digitCards ? protocol.stepsFor(trial) : [];
    const active = steps.find(item => item.id === trial.current?.stepId);
    if (entering) mountReview(question, protocol, age?.diagram, digitCards);
    const confirm = app.querySelector('#seat-confirm');
    confirm.hidden = false;
    if (digitCards) renderDigitBoard(trial, steps);
    const guide = trial.agentGuide;
    if (guide?.stage === 'loading' || guide?.stage === 'shown') {
      if (renderAgentGuide(records, protocol, guide)) return;
      guide.stage = 'done';
      save();
    }
    app.querySelector('#seat-slider').removeAttribute('data-agent-guide');
    if (app.querySelector('.seat-scene[data-agent-scene]')) applyAgentScene(question);
    const returnButton = app.querySelector('[data-action="return-from-help"]');
    returnButton.hidden = !canReturn;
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
    if (question.diagram?.kind === 'point-line' && trial.coaching?.result) {
      draw(scene, { diagram: reviewVisuals.overview(question, { showAnswer: true }) });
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

    if (trial.current || trial.coaching && !trial.coaching.result) noteProbe(trial);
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
         ${questionText(replay, { showKeywords: true })}${answerFields(plan.step, trial.coaching.draft, 'seat-coaching', question)}`;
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
        `${questionText(step, { showKeywords: true })}${hint}${fields}`, step.diagram);
      showSeatWaiting(false);
    } else {
      showSeatWaiting(true);
    }
  }

  function recordReview(trial, action, details = {}, round = state.draft) {
    const standalone = state.seatReview?.current === trial || state.seatReview?.history.includes(trial);
    return record(action, { review: trial.startedAt, ...details }, { round: standalone ? null : round,
      ...(standalone ? { scope: 'seat-review' } : {}), question: trial.questionId });
  }

  function noteProbe(trial) {
    const step = trial.current?.stepId ?? 'assisted';
    const key = `${trial.startedAt}:${trial.attempts.length}:${step}:${trial.agentGuide?.stage ?? ''}`;
    if (probePresentation?.key === key) return;
    probePresentation = { key, at: performance.now() };
    recordReview(trial, 'probe', { step, source: trial.current?.source ?? 'local' });
    save();
  }

  function guideFigure(scene) {
    const diagram = scene.querySelector('[data-diagram]');
    return scene.querySelector('.review-digit-board:not([hidden])') ??
      diagram?.querySelector('canvas.diagram') ?? diagram?.firstElementChild ?? scene.querySelector('figure');
  }

  function polygonGuideTargets(question) {
    if (question.typeId !== 'segments' || question.diagram?.kind !== 'polygon') return [];
    return question.diagram.diagonals ? ['polygon-outside', 'polygon-inside'] : ['polygon-outside'];
  }

  function guidePolygonFocus(question, frame) {
    const supported = polygonGuideTargets(question);
    if (!frame || !supported.length) return;
    const targets = supported.filter(target => frame.targets.includes(target));
    if (targets.length) return targets.length === 1 ? targets[0].slice('polygon-'.length) : undefined;
    // 兼容只保存了关键词和坐标区域的旧引导。
    const text = [frame.label, ...frame.words].join(' ');
    const outside = /外边|外面|外侧|外轮廓/u.test(text);
    const inside = /里面|内部|内线/u.test(text);
    if (outside && !inside) return 'outside';
    if (inside && !outside && supported.includes('polygon-inside')) return 'inside';
  }

  function drawGuideAreas(scene, figure, areas) {
    const anchor = figure.closest('[data-diagram]') ?? scene;
    const overlay = document.createElement('div');
    overlay.className = 'guide-figure-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.toggleAttribute('data-canvas', figure.matches('canvas'));
    for (const area of areas) {
      const outline = document.createElement('div');
      outline.className = 'guide-figure-area';
      outline.dataset.shape = area.shape;
      Object.assign(outline.style, { left: `${area.x * 100}%`, top: `${area.y * 100}%`,
        width: `${area.width * 100}%`, height: `${area.height * 100}%` });
      overlay.append(outline);
    }
    anchor.append(overlay);
    const align = () => {
      const bounds = figure.getBoundingClientRect();
      const container = anchor.getBoundingClientRect();
      Object.assign(overlay.style, { left: `${bounds.left - container.left}px`, top: `${bounds.top - container.top}px`,
        width: `${bounds.width}px`, height: `${bounds.height}px` });
    };
    align();
    if (typeof ResizeObserver === 'function') {
      guideOverlay = new ResizeObserver(align);
      guideOverlay.observe(figure);
      guideOverlay.observe(anchor);
    }
  }

  function highlightGuideCells(figure, table, areas) {
    const bounds = figure.getBoundingClientRect();
    const cells = [...table.querySelectorAll('th, td')].map(cell => [cell, cell.getBoundingClientRect()]);
    for (const area of areas) {
      const left = bounds.left + area.x * bounds.width;
      const top = bounds.top + area.y * bounds.height;
      const right = left + area.width * bounds.width;
      const bottom = top + area.height * bounds.height;
      const selected = cells.filter(([, rect]) => {
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        return x >= left && x <= right && y >= top && y <= bottom;
      });
      if (!selected.length) {
        const x = (left + right) / 2;
        const y = (top + bottom) / 2;
        const containing = cells.find(([, rect]) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
        if (containing) selected.push(containing);
      }
      for (const [cell] of selected) cell.setAttribute('data-guide-table-focus', '');
    }
  }

  function appendGuideLabels(scene, areas) {
    const labels = areas.flatMap(area => area.label ? [area.label] : []);
    if (!labels.length) return;
    const list = document.createElement('ul');
    list.className = 'guide-figure-labels';
    list.setAttribute('aria-label', '图例标注');
    for (const label of labels) {
      const item = document.createElement('li');
      item.dataset.pinyin = '';
      item.textContent = label;
      list.append(item);
    }
    scene.append(list);
    window.PinyinAid.annotate(list);
  }

  function applyAgentScene(question, frame) {
    const scene = app.querySelector('.seat-scene');
    const prompt = scene.querySelector('p.question');
    const hasHighlights = prompt.querySelector('[data-agent-keyword]');
    guideOverlay?.disconnect();
    guideOverlay = undefined;
    scene.querySelector('.guide-figure-overlay')?.remove();
    scene.querySelector('.guide-figure-labels')?.remove();
    scene.querySelector('.guide-scene-tiles')?.remove();
    for (const cell of scene.querySelectorAll('[data-guide-table-focus]')) cell.removeAttribute('data-guide-table-focus');
    scene.toggleAttribute('data-agent-scene', Boolean(frame));
    const polygonFocus = guidePolygonFocus(question, frame);
    if (polygonFocus !== scene.dataset.guidePolygonFocus) {
      draw(scene, { diagram: polygonFocus ? { ...question.diagram, focus: polygonFocus, showNumbers: false } : question.diagram });
      if (polygonFocus) scene.dataset.guidePolygonFocus = polygonFocus;
      else delete scene.dataset.guidePolygonFocus;
    }
    if (hasHighlights || frame?.words.length) {
      prompt.innerHTML = questionPrompt(question, { showKeywords: true, words: frame?.words });
      window.PinyinAid.annotate(prompt);
    }
    for (const target of scene.querySelectorAll('[data-agent-target]')) {
      target.toggleAttribute('data-guide-focus', Boolean(frame?.targets.includes(target.dataset.agentTarget)));
    }
    if (!frame) return;
    const figure = guideFigure(scene);
    if (figure && frame.areas.length) {
      const table = figure.matches('table') ? figure : figure.querySelector('table');
      if (table) highlightGuideCells(figure, table, frame.areas);
      else if (!polygonFocus) drawGuideAreas(scene, figure, frame.areas);
      appendGuideLabels(scene, frame.areas);
    }
    if (frame.tiles.length) {
      const row = document.createElement('ul');
      row.className = 'guide-scene-tiles';
      row.setAttribute('aria-label', '图例演示');
      for (const tile of frame.tiles) {
        const item = document.createElement('li');
        item.dataset.pinyin = '';
        item.toggleAttribute('data-guide-focus', tile.emphasized);
        item.textContent = tile.text;
        row.append(item);
      }
      scene.append(row);
      window.PinyinAid.annotate(row);
    }
  }

  function renderGuideControls(trial, guide, question, frames, panel) {
    const index = frames[guide.frame] ? guide.frame : 0;
    applyAgentScene(question, frames[index]);
    if (frames.length < 2) return;
    const controls = document.createElement('div');
    controls.className = 'guide-scene-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', '切换图例');
    for (const [i, frame] of frames.entries()) {
      const step = document.createElement('button');
      step.type = 'button';
      step.className = 'secondary';
      step.textContent = frame.label;
      step.dataset.pinyin = '';
      step.setAttribute('aria-pressed', String(i === index));
      step.addEventListener('click', () => {
        if (guide.stage !== 'shown' || step.getAttribute('aria-pressed') === 'true') return;
        controls.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
        step.setAttribute('aria-pressed', 'true');
        guide.frame = i;
        applyAgentScene(question, frame);
        recordReview(trial, 'guideAction', { turn: guide.turn, action: 'scene', component: `scene-${i + 1}` });
        save();
      });
      controls.append(step);
    }
    panel.prepend(controls);
  }

  function renderAgentGuide(records, protocol, guide) {
    const trial = records.current;
    const question = protocol.questionFor(trial);
    const surface = guide.stage === 'shown' && a2ui.render(guide.messages, document,
      message => handleGuideAction(records, protocol, guide, message), guide.turn);
    if (guide.stage === 'shown' && !surface) return false;
    const initialWait = guide.stage === 'loading' && guide.turn === 1;
    const now = Date.now();
    if (initialWait) guide.returnAvailableAt ??= now + firstGuideReturnDelayMs;
    const returnDelay = initialWait ? Math.max(0, guide.returnAvailableAt - now) : 0;
    app.querySelector('#seat-slider').setAttribute('data-agent-guide', '');
    showSeatSlide('换个办法想', `<div class="review-agent-content"${surface ? '' : ' role="status"'}>
      ${surface ? '' : '<p data-pinyin>正在准备另一种提示。</p>'}</div>
      ${button('close-agent-guide', '回到这一步', 'secondary', returnDelay > 0 ? 'disabled' : '')}`);
    const slide = app.querySelector('.seat-slide:last-child');
    if (returnDelay > 0) {
      const back = slide.querySelector('[data-action="close-agent-guide"]');
      setTimeout(() => { if (back.isConnected) back.disabled = false; }, returnDelay);
    }
    const panel = slide.querySelector('.review-agent-content');
    if (surface) {
      panel.append(surface);
      const frames = a2ui.sceneFrames(guide.frames, question.prompt);
      renderGuideControls(trial, guide, question, frames, panel);
      window.PinyinAid.annotate(panel);
      if (guide.shown !== guide.turn) {
        guide.shown = guide.turn;
        recordReview(trial, 'guideShown', { turn: guide.turn });
        save();
      }
    } else applyAgentScene(question);
    slide.querySelector('h3').focus({ preventScroll: true });
    showSeatWaiting(false);
    app.querySelector('#seat-confirm').hidden = true;
    return records.current === trial;
  }

  function handleGuideAction(records, protocol, guide, message) {
    const trial = records.current;
    const action = message.action;
    if (!guide || trial?.agentGuide !== guide || guide.stage === 'done' || (guide.stage === 'loading' && action.name !== 'close')) return;
    recordReview(trial, 'guideAction', { turn: guide.turn, action: action.name, component: action.sourceComponentId });
    if (action.name === 'try-again' || action.name === 'close' || guide.turn >= 2) {
      guide.stage = 'done';
      delete guide.messages;
      delete guide.action;
      delete guide.frames;
      delete guide.frame;
      delete guide.returnAvailableAt;
      if (action.name === 'try-again' && trial.coaching?.result?.correct === false) {
        trial.coaching = coaching.start(protocol.coachingFor(trial));
      }
    } else {
      guide.action = message;
      guide.turn++;
      guide.stage = 'loading';
    }
    save();
    void continueReview(records, protocol);
  }

  async function requestGuide(records, protocol, round, guide) {
    const trial = records.current;
    if (guideRequests.has(trial)) return;
    guideRequests.add(trial);
    const turn = guide.turn;
    const plan = protocol.coachingFor(trial);
    const step = plan?.step ?? protocol.stepsFor(trial).find(item => item.id === trial.attempts.at(-1)?.stepId);
    const question = protocol.questionFor(trial);
    const scene = app.querySelector('.seat-scene');
    const figure = guideFigure(scene);
    const bounds = figure?.getBoundingClientRect();
    const targets = Array.from(scene.querySelectorAll('[data-agent-target]'), node => node.dataset.agentTarget);
    targets.push(...polygonGuideTargets(question));
    const context = { ...protocol.requestContext(trial, []),
      attempts: trial.attempts.slice(-6).map(({ stepId, answers, correct }) => ({ stepId, answers, correct })),
      step: step && { id: step.id, prompt: step.prompt, hint: plan?.hint ?? step.hint, diagram: step.diagram,
        fields: step.fields.map(({ label, expected, options }) => ({ label, expected, options })) },
      latestAssisted: trial.coaching?.result, previous: guide.messages, action: guide.action, turn,
      scene: { figure: Boolean(figure), kind: figure?.tagName === 'CANVAS' ? 'canvas' :
        figure?.matches('table') || figure?.querySelector('table') ? 'table' : figure && 'html',
        size: bounds && { width: Math.round(bounds.width), height: Math.round(bounds.height) },
        targets,
        previousFrame: guide.frames?.[guide.frame ?? 0] } };
    recordReview(trial, 'guideRequest', { turn }, round);
    save();
    const started = performance.now();
    const { value, error } = await requestAdaptive('guide', client => client.guideMathReview(context));
    guideRequests.delete(trial);
    if (bridge.invalidated) return;
    const stale = records.current !== trial || guide.stage !== 'loading' || guide.turn !== turn;
    const messages = value && a2ui.messagesFor(value.components);
    const accepted = !stale && Boolean(a2ui.parse(messages));
    recordReview(trial, 'guideResult', { turn, outcome: stale ? 'stale' : accepted ? 'accepted' : error ?? 'invalid',
      ...elapsedSince(started) }, round);
    if (!stale) {
      guide.stage = accepted ? 'shown' : 'done';
      delete guide.returnAvailableAt;
      if (accepted) {
        guide.messages = messages;
        guide.frames = a2ui.sceneFrames(value.frames, question.prompt);
        guide.frame = 0;
      } else {
        delete guide.messages;
        delete guide.frames;
        delete guide.frame;
      }
      delete guide.action;
    }
    save();
    if (!stale && state.draft === round && view === 'seat-trial' && visibleReview?.records === records) {
      void continueReview(records, protocol);
    }
  }

  function maybeGuide(records, protocol, round) {
    const trial = records.current;
    if (!trial.agentGuide && adaptiveClient) {
      let misses = Number(trial.coaching?.result?.correct === false);
      for (let index = trial.attempts.length - 1; index >= 0 && misses < 2; index--) {
        if (trial.attempts[index].correct.every(Boolean)) break;
        misses++;
      }
      if (misses >= 2) trial.agentGuide = { stage: 'loading', turn: 1 };
    }
    const guide = trial.agentGuide;
    if (!guide || guide.stage === 'done') return false;
    renderReview(records, protocol);
    if (guide.stage === 'loading') void requestGuide(records, protocol, round, guide);
    return guide.stage !== 'done';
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
    if (!trial.journalStarted) {
      trial.journalStarted = true;
      recordReview(trial, 'reviewStart', { trigger: trial.trigger ?? 'wrong' });
      save();
    }
    if (adaptive && !window.MathRecovery.isTrial(trial) && maybeGuide(records, protocol, round)) return;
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
        const scheduled = model.scheduleReviewRetest(state, trial);
        recordReview(trial, 'retest', { stage: 'scheduled', immediate: scheduled,
          ...(scheduled ? { id: round.questionIds[round.current] } : {}) });
        delete state.streamSummary;
        reviewRevision++;
      }
      recordReview(trial, 'reviewFinish', { finding: trial.finding.code, attempts: trial.attempts.length,
        ...(trial.coaching?.result ? { assistedCorrect: trial.coaching.result.correct } : {}) });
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
    if (['shown', 'loading'].includes(trial.agentGuide?.stage)) return;
    if (protocol.moveWalkthrough?.(trial, 1)) {
      recordReview(trial, 'walkthrough', { direction: 1 });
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
      } else {
        recordReview(trial, 'coachedAnswer', { correct: trial.coaching.result.correct, afterAgent: trial.agentGuide?.stage === 'done',
          ...elapsedSince(probePresentation?.at) });
      }
    } else if (trial.original === null) {
      if (!trial.draft.trim()) {
        notice.textContent = '请先完成这道题。';
        window.PinyinAid.annotate(notice);
        return;
      }
      trial.original = trial.draft;
      recordReview(trial, 'answer', { correct: model.grade(protocol.questionFor(trial), [trial.original]) === 'correct',
        standalone: true });
    } else if (!protocol.complete(trial)) {
      notice.textContent = '请完成这一问。';
      window.PinyinAid.annotate(notice);
      return;
    } else {
      const last = trial.attempts.at(-1);
      recordReview(trial, 'probeAnswer', { step: last.stepId, source: last.source, correct: last.correct.every(Boolean),
        fields: last.correct, ...elapsedSince(probePresentation?.at) });
    }
    probePresentation = null;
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

  function masteryText({ status, shown, attempted, correct, sampleSize }) {
    if (!shown) return status;
    const samples = sampleSize !== undefined && sampleSize < attempted ? ` · 不同题 ${sampleSize} 道` : '';
    return `${status} · 曝光 ${shown} 次${attempted ? ` · 无提示答对 ${correct} / ${attempted}` : ' · 暂无独立作答'}${samples}`;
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
    const activity = journal.totals(state.practiceJournal);
    const recentReviews = recent.filter(item => item.review).slice(-5).reverse();
    const mastery = model.practiceMastery(state);
    const remaining = rows.filter(row => !mastery[row.id].attempted).length;
    mount([
      card(`${heading('学习情况')}
        <p class="stat-line" data-pinyin>${statText(total)} · ${remaining} 类未测</p>${bar(total)}
        <p id="practice-advice" class="muted" role="status" hidden data-pinyin></p>
        <div id="practice-summary" aria-live="polite">${cached ? summaryText(cached) :
          `<p class="muted" data-pinyin>${!recent.length ? '答几道题后，这里会显示学习情况。' : total.total && adaptiveClient ?
            '正在整理学习情况。' : '下方是作答记录。'}</p>`}</div>
        <div class="actions"><a class="primary route-link" href="${topic ? practiceHash(topic.id) : '#'}">${pinyin('继续练习')}</a></div>`),
      renderPerformanceChart(rows),
      activity.shown ? card(`${heading('练习记录')}
        <p data-pinyin>提交 ${activity.submitted} 次 · 跳过 ${activity.skipped} 次 · 求助 ${activity.help} 次</p>
        <p data-pinyin>Agent 推荐后展示 ${activity.agentShown} 题 · 引导 ${activity.agentGuided} 次 · 独立复测 ${activity.retests} 次</p>
        <div class="actions">${button('export-practice-journal', '导出练习记录')}</div>`) : '',
      seatSection,
      recentReviews.length ? card(`${heading('最近追问')}<ul class="rows">${recentReviews.map(item =>
        `<li><h3 data-pinyin>${escape(item.formLabel ?? item.type)}</h3>
        <small data-pinyin>${item.trigger === 'help' ? '主动求助 · ' : ''}${escape(item.review.label)}${item.assisted ?
          item.assisted.correct ? ' · 提示后答对' : ' · 提示后仍需练习' : ''}</small></li>`).join('')}</ul>`) : '',
      card(`${heading('题型分布')}${groupedRows(rows, row => {
        const evidence = mastery[row.id];
        const covered = row.forms.filter(({ form }) => evidence.forms[form].attempted).length;
        return `<li><h3 data-pinyin>${escape(row.title)}</h3><small data-pinyin>${masteryText(evidence)}</small>
          ${row.counts.total ? bar(row.counts) : ''}
          <details class="variant-distribution"><summary data-pinyin>已测 ${covered} / ${row.forms.length} 种问法</summary>
            <ul class="rows">${row.forms.map(({ form, label }) => `<li><p data-pinyin>${escape(label)}</p>
              <small data-pinyin>${masteryText(evidence.forms[form])}</small></li>`).join('')}</ul></details></li>`;
      }, summarizeGroup)}`)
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
    const requested = record('summaryRequest', { answers: recent.length, total: count });
    save();
    const started = performance.now();
    try {
      const { value, error } = await requestAdaptive('summary', client => client.summarizeAssessment({
        streaming: true, answers: recent, total, seatDiagnostic: seat,
        history: rows.map(({ title, counts, forms }) => ({ type: title, correct: counts.correct, wrong: counts.wrong,
          untestedForms: forms.filter(form => !form.counts.total).length,
          forms: forms.filter(form => form.counts.total).map(form => ({ name: form.label, transfer: Boolean(form.transfer),
            correct: form.counts.correct, wrong: form.counts.wrong })) }))
      }));
      const text = (value, limit) => typeof value === 'string' && Boolean(value.trim()) && value.length <= limit;
      if (bridge.invalidated) return;
      const stale = reviewRevision !== revision || model.practiceContext(state).total.total !== count;
      const accepted = text(value?.overview, 500);
      record('summaryResult', { requested, outcome: stale ? 'stale' : accepted ? 'accepted' : error ?? 'invalid', ...elapsedSince(started) });
      if (!stale && accepted) {
        const findings = Array.isArray(value.findings) ? value.findings.filter(item =>
          text(item?.observation, 120) && text(item?.practice, 120)).slice(0, 3) : [];
        state.streamSummary = { count, overview: value.overview, findings: findings.map(({ observation, practice }) => ({ observation, practice })) };
      }
      save();
      if (stale) return;
      const panel = app.querySelector('#practice-summary');
      if (!panel) return;
      panel.innerHTML = state.streamSummary?.count === count ? summaryText(state.streamSummary) :
        '<p class="muted" data-pinyin>这次先看下方的作答记录。</p>';
      window.PinyinAid.annotate(panel);
    } finally {
      if (pendingSummary === key) pendingSummary = undefined;
    }
  }

  function exportPracticeJournal() {
    const events = state.practiceJournal;
    const report = { ...events, totals: journal.totals(events) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'math-practice-journal.json';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      const retest = question && model.isReviewRetest(state, question);
      if (model.confirmAdaptive(round)) {
        recommendation = null;
        const status = model.grade(question, round.answers[question.id]);
        const details = { correct: status === 'correct', type: question.typeId, form: question.form,
          ...elapsedSince(presentation?.id === question.id ? presentation.at : undefined) };
        record('answer', details, { round, question: question.id });
        if (retest) record('retest', { stage: 'answer', correct: details.correct }, { round, question: question.id });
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
    if (option.closest('[data-action="export-practice-journal"]')) {
      exportPracticeJournal();
      return;
    }
    const closeGuide = option.closest('[data-action="close-agent-guide"]');
    if (view === 'seat-trial' && closeGuide) {
      if (closeGuide.disabled || closeGuide.closest('[inert]')) return;
      const { records, protocol } = visibleReview;
      handleGuideAction(records, protocol, records.current.agentGuide, { action: { name: 'close', sourceComponentId: 'local' } });
      return;
    }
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
        noteProbe(trial);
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
      record('paperChecked', {}, { question: presentation?.id ?? null });
      save();
      resumeAdaptive();
      return;
    }
    const skipAction = option.closest('[data-action="defer-question"], [data-action="undo-skip"]')?.dataset.action;
    if (view === 'adaptive' && skipAction) {
      const updateOrder = skipAction === 'undo-skip' ? model.undoSkip : model.deferQuestion;
      const previousId = getCurrent()?.id;
      if (updateOrder(state.draft)) {
        recommendation = null;
        const question = skipAction === 'undo-skip' ? getCurrent()?.id : previousId;
        record(skipAction === 'undo-skip' ? 'undoSkip' : 'skip', elapsedSince(presentation?.at), { question });
        presentation = null;
        save();
        resumeAdaptive();
      }
      return;
    }
    if (view === 'adaptive' && option.closest('[data-action="request-review"]')) {
      const round = state.draft;
      const question = getCurrent();
      if (model.requestReview(round)) {
        recommendation = null;
        record('help', elapsedSince(presentation?.at), { round, question: question.id });
        presentation = null;
        logAdaptive(round, 'review-requested', { question: question.id, trigger: 'help' });
        save();
        resumeAdaptive();
      }
      return;
    }
    if (!preview && view === 'seat-trial' && option.closest('[data-action="return-from-help"]')) {
      const round = state.draft;
      const trial = visibleReview.records.current;
      if (visibleReview.records === model.pendingReview(round) && model.returnFromHelp(round)) {
        recordReview(trial, 'return', {}, round);
        visibleReview = null;
        save();
        renderAdaptive();
        void assessAdaptive();
      }
      return;
    }
    if (view === 'seat-trial' && option.closest('#walkthrough-back') &&
        visibleReview.protocol.moveWalkthrough?.(visibleReview.records.current, -1)) {
      recordReview(visibleReview.records.current, 'walkthrough', { direction: -1 });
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

  // 预览只使用内存中的独立练习，不读取学习进度或初始化远程服务。
  if (preview) {
    if (window.MathReviewLibrary.start(app, params, state)) resumeAdaptive();
    else renderPracticeMenu();
    return;
  }

  try {
    const apiKey = window.BrisonGrading.consumeApiKey(location, history, document, logAgent);
    if (apiKey) {
      const learner = { grade: exercise.grade, semester: exercise.semester };
      seatClient = window.BrisonGrading.createClient({ apiKey, learner, timeoutMs: 8000, onTrace: logAgent });
      adaptiveClient = window.BrisonGrading.createClient({ apiKey, learner, timeoutMs: 18_000, onTrace: logAgent });
      adaptiveUnavailable = null;
    }
  } catch (error) {
    adaptiveUnavailable = ['key', 'key_url', 'key_duplicate'].includes(error?.code) ? error.code : 'key_initialization';
    logAgent({ action: 'api-key-error', error: adaptiveUnavailable });
  }
  logAgent({ action: 'agent-ready', enabled: Boolean(adaptiveClient), streaming: true });

  load();
  record('open', { agent: Boolean(adaptiveClient) });
  if (adaptiveClient && model.isStream(state.draft)) state.draft.adaptive.reviewed = -1;
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
})();
