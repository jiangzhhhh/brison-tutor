(() => {
  'use strict';

  const bridge = window.ProgressBridge;
  const exercise = window.EXERCISES.find(item => item.id === bridge.exerciseId);
  const { currentKey, schemaVersion, bankVersion } = exercise.storage;
  const groups = window.MathThinkingBank ?? window.MathPatternsBank;
  const demoModel = window.MathThinkingDemoModel;
  const paperGroups = new Map((window.MathPatternsPaper ?? []).map(group => [group.id, group]));
  const { createStreak, createUpgradedStreak, emptyWork, isObject, validSteps, validWork } = window.MathPatternsModel;
  const earlierThinking = window.MathThinkingBankV1;
  const streak = !exercise.parentId ? null : earlierThinking
    ? createUpgradedStreak(groups, earlierThinking, bankVersion) : createStreak(groups);
  const originalGroups = ['near-ten', 'cuts'];
  const groupsByPreviousVersion = new Map(exercise.id !== 'math-patterns' ? [] : [
    ['2026-12-03.1', new Set(originalGroups)],
    ['2026-12-03.2', new Set([...originalGroups, 'nine-patterns', 'near-ten-transfer', 'cuts-length', 'interval-transfer'])],
    ['2026-12-03.3', new Set(groups.map(group => group.id))]
  ]);
  if (earlierThinking) groupsByPreviousVersion.set('1.0', new Set(earlierThinking.map(group => group.id)));
  const previousIds = new Set((earlierThinking ?? groups).flatMap(group =>
    (earlierThinking ? group.questions : group.questions.slice(0, 6)).map(question => question.id)));
  const backupKeyFor = version => `${currentKey}:backup:${version}`;
  const backupKeys = new Set([...groupsByPreviousVersion.keys()].map(backupKeyFor));
  const questions = new Map(groups.flatMap(group => group.questions.map(question => [question.id, { question, group }])));
  const isDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

  function validRecord(raw, expectedBankVersion = bankVersion) {
    try {
      const envelope = JSON.parse(raw);
      if (envelope.exerciseId !== exercise.id || envelope.schemaVersion !== schemaVersion ||
          envelope.bankVersion !== expectedBankVersion || !isDate(envelope.updatedAt)) return false;
      const data = envelope.data;
      if (streak) return earlierThinking && expectedBankVersion === '1.0' ? streak.validPrevious(data) : streak.validData(data);
      if (!isObject(data) || !isObject(data.records) ||
          (data.currentQuestionId !== null && (!questions.has(data.currentQuestionId) ||
            !Object.hasOwn(data.records, data.currentQuestionId)))) return false;
      if (demoModel && data.demos !== undefined && (!isObject(data.demos) || !Object.entries(data.demos).every(([id, snapshot]) => {
        const entry = questions.get(id);
        return entry && demoModel.validSnapshot(demoModel.create(entry.group.id, entry.question), snapshot);
      }))) return false;
      const allowedGroups = groupsByPreviousVersion.get(expectedBankVersion);
      return Object.entries(data.records).every(([id, record]) => {
        const entry = questions.get(id);
        if (!entry || (allowedGroups && (!allowedGroups.has(entry.group.id) || !previousIds.has(id)))) return false;
        const { steps } = entry.question;
        return validWork(record, steps) && Array.isArray(record.attempts) && record.attempts.every(attempt =>
          isObject(attempt) && isDate(attempt.submittedAt) && validSteps(attempt.wrongSteps, steps.length)
        ) && (record.confirmed < steps.length ||
          JSON.stringify(record.attempts.at(-1)?.wrongSteps) === JSON.stringify(record.wrongSteps));
      });
    } catch {
      return false;
    }
  }

  bridge.validateCurrent = validRecord;
  if (navigator.locks) bridge.withWriteLock = callback => navigator.locks.request(currentKey, callback);
  if (bridge.isManagementFrame) return;

  const $ = id => document.getElementById(id);
  const app = $('app');
  const openGroups = new Set();
  const escape = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  let state = streak ? { round: null, history: [] } : { currentQuestionId: null, records: {} };
  const demoPlayer = demoModel && window.MathThinkingDemoPlayer.createPlayer($('thinking-demo'), (id, snapshot) => {
    (state.demos ??= {})[id] = snapshot;
    save();
  });
  let lastRaw = null;
  let blocked = false;
  let pendingBankVersion = null;
  const currentId = () => streak ? state.round?.questionId : state.currentQuestionId;
  const currentWork = () => streak ? state.round.work : state.records[currentId()];

  function storageError(message) {
    $('storage-message').textContent = message;
    $('storage-error').hidden = false;
  }

  function load() {
    try {
      lastRaw = localStorage.getItem(currentKey);
      if (lastRaw === null) {
        const otherRecords = window.ProgressStore.list(localStorage, exercise);
        if (!otherRecords.some(row => !backupKeys.has(row.key))) return;
      } else if (validRecord(lastRaw)) {
        state = JSON.parse(lastRaw).data;
        return;
      } else {
        const previousVersion = [...groupsByPreviousVersion.keys()].find(version => validRecord(lastRaw, version));
        if (previousVersion) {
          state = JSON.parse(lastRaw).data;
          pendingBankVersion = previousVersion;
          return;
        }
      }
      blocked = true;
      if (!bridge.invalidated) storageError('无法恢复上次进度，本次作答不会保存。');
    } catch {
      blocked = true;
      storageError('无法读取浏览器存储，本次作答不会保存。');
    }
  }

  function writeProgress() {
    if (blocked || bridge.invalidated) return;
    try {
      if (localStorage.getItem(currentKey) !== lastRaw) {
        blocked = true;
        storageError('进度已在其他页面更改，请刷新后继续。');
        return;
      }
      const envelope = { exerciseId: exercise.id, schemaVersion, bankVersion, updatedAt: new Date().toISOString(), data: state };
      const raw = JSON.stringify(envelope);
      if (pendingBankVersion) {
        const backupKey = backupKeyFor(pendingBankVersion);
        const backup = localStorage.getItem(backupKey);
        if (backup !== null && backup !== lastRaw) throw Error('已有不同的进度备份');
        if (backup === null) localStorage.setItem(backupKey, lastRaw);
        if (localStorage.getItem(backupKey) !== lastRaw || !validRecord(raw)) throw Error('无法验证进度升级');
      }
      localStorage.setItem(currentKey, raw);
      lastRaw = raw;
      pendingBankVersion = null;
      $('storage-error').hidden = true;
    } catch {
      storageError('进度保存失败，离开页面后可能丢失。');
    }
  }

  function save() {
    if (!bridge.withWriteLock) { writeProgress(); return; }
    bridge.withWriteLock(writeProgress).catch(() => storageError('进度保存失败，离开页面后可能丢失。'));
  }

  function diagram(pieceCounts) {
    if (!pieceCounts.length) return '';
    const figures = pieceCounts.map(count => {
      const pieces = '<span></span>'.repeat(count);
      return `<figure><div class="pattern-pieces" aria-hidden="true">${pieces}</div>
        <figcaption data-pinyin>${count - 1} 次 · ${count} 段</figcaption></figure>`;
    }).join('');
    return `<div class="pattern-diagram">${figures}</div>`;
  }

  function gridDiagram(grid) {
    if (!grid) return '';
    return `<div class="pattern-grid" role="img" aria-label="${grid.rows} 行 ${grid.columns} 列方格图"
      style="--columns:${grid.columns}">${'<span></span>'.repeat(grid.rows * grid.columns)}</div>`;
  }

  function completedSteps(question, record) {
    if (!record.confirmed) return '';
    const rows = question.steps.slice(0, record.confirmed).map(step => {
      let index = 0;
      const expression = step.expression.replaceAll('□', () => {
        const answer = step.answers[index++];
        return step.choices ? step.choices[answer] : answer;
      });
      return `<li><span data-pinyin>${escape(expression)}</span>${diagram(step.diagram)}</li>`;
    }).join('');
    return `<ol class="pattern-confirmed" aria-label="已完成的步骤">${rows}</ol>`;
  }

  function stepForm(step, record, isFinalStep) {
    const parts = step.expression.split('□');
    const fields = step.choices ? step.choices.map((text, index) => `<label class="pattern-choice">
      <input type="radio" name="0" value="${index}" ${record.draft[0] === String(index) ? 'checked' : ''} aria-describedby="step-hint">
      <span data-pinyin>${escape(text)}</span></label>`).join('') : parts.map((text, index) => {
      const input = index < step.answers.length
        ? `<input id="blank-${index}" name="${index}" aria-label="第 ${index + 1} 空"
            aria-describedby="step-hint" inputmode="numeric" maxlength="3" autocomplete="off"
            value="${escape(record.draft[index] ?? '')}">`
        : '';
      return `<span data-pinyin>${escape(text)}</span>${input}`;
    }).join('');
    const hint = record.wrongSteps.includes(record.confirmed) ? step.hint : '';
    return `<form id="step-form">
      <fieldset class="pattern-step">
        <legend id="step-title" tabindex="-1" data-pinyin>${escape(step.prompt)}</legend>
        <div class="${step.choices ? 'pattern-choices' : 'pattern-equation pattern-inputs'}">${fields}</div>
      </fieldset>
      <p id="step-hint" class="pattern-hint" role="status" data-pinyin>${escape(hint)}</p>
      <div class="actions"><button class="primary" type="submit">${isFinalStep ? '提交答案' : '下一步'}</button></div>
    </form>`;
  }

  function questionGroup(id, title, content) {
    return `<details class="practice-question-group" data-group="${id}" ${openGroups.has(id) ? 'open' : ''}>
      <summary data-pinyin>${escape(title)}</summary>${content}</details>`;
  }

  function paperQuestions(group) {
    if (!group) return '';
    const source = 'https://www.ncetm.org.uk/media/fckpucaj/ncetm_spine2_segment08_y3.pdf';
    const license = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';
    return `<div class="pattern-ncetm">${group.items.map(item => `<details class="pattern-paper-question">
      <summary data-pinyin>${escape(item.title)}</summary>
      <div class="ncetm-page">${item.content}
        <p class="meta"><a href="${source}#page=${item.page}">原稿第 ${item.page} 页</a>
          · © Crown Copyright 2019 · <a href="${license}" rel="license">开放许可</a></p>
      </div></details>`).join('')}</div>`;
  }

  function renderList() {
    const sections = groups.map(group => {
      const rows = group.questions.map(question => {
        const record = state.records[question.id];
        const status = record?.confirmed === question.steps.length ? '已提交' :
          record && (record.confirmed || Object.keys(record.draft).length) ? '有草稿' : '';
        return `<li><button type="button" id="list-${question.id}" data-open="${question.id}">
          <span data-pinyin>${escape(question.title)}</span><small class="practice-question-status">${status}</small>
        </button></li>`;
      }).join('');
      const supplement = paperGroups.get(group.id);
      const variants = group.questions.filter(question => !question.original).length;
      const original = exercise.id === 'math-patterns' && group.questions.some(question => question.original) ? '＋原题' : '';
      const interactive = `${variants} 道变式${original}`;
      const paper = supplement ? ` · ${supplement.items.length} 组纸笔题` : '';
      const section = questionGroup(group.id, `${group.title} · ${interactive}${paper}`, `<ul>${rows}</ul>${paperQuestions(supplement)}`);
      const example = demoPlayer && group.questions.find(question => question.original);
      const definition = example && demoModel.create(group.id, example);
      const game = definition && (definition.stoneGame || definition.scaleGame || definition.cakeGame || definition.candyGame);
      const entryLabel = game ? `玩${group.title}游戏` : `播放${group.title}演示`;
      return example ? `<div class="thinking-category">
        <button class="secondary thinking-play" type="button" data-demo-open="${example.id}"
          aria-label="${escape(entryLabel)}"><span aria-hidden="true">▶</span> ${game ? '游戏' : '播放'}</button>${section}</div>` : section;
    }).join('');
    const paperOnly = [...paperGroups.values()].filter(group => group.title).map(group =>
      questionGroup(group.id, `${group.title} · ${group.items.length} 组纸笔题`, paperQuestions(group))
    ).join('');
    return `<section class="practice-question-list" aria-labelledby="list-heading">
      <h2 id="list-heading" tabindex="-1">题目列表</h2>${sections}${paperOnly}</section>`;
  }

  function renderQuestion(id) {
    const { question, group } = questions.get(id);
    const record = currentWork();
    const step = question.steps[record.confirmed];
    const index = group.questions.indexOf(question);
    const next = group.questions[index + 1];
    const position = streak ? state.round.results.length + Number(Boolean(step)) : index + 1;
    const total = streak ? '' : ` / ${group.questions.length}`;
    const actions = streak
      ? state.round.completedAt === null ? '<button class="primary" type="button" data-action="round-next">下一题</button>' : ''
      : `<button class="secondary" type="button" data-action="retry">再练一次</button>
        ${next ? `<button class="primary" type="button" data-open="${next.id}">下一题</button>` : ''}`;
    const result = `<div class="feedback" role="status">
      <div class="result-title" tabindex="-1" id="result-title">${record.wrongSteps.length ? '订正完成' : '回答正确'}</div>
      <p data-pinyin>${escape(question.explanation)}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}`;
    const back = streak ? '' : '<button class="secondary back" type="button" data-action="home">返回题目列表</button>';
    return `${back}<section class="card" aria-labelledby="question-title">
        <div class="question-meta"><span class="meta" data-pinyin>${escape(group.title)} · 第 ${position}${total} 题</span>
          ${step ? `<span class="meta">第 ${record.confirmed + 1} / ${question.steps.length} 步</span>` : ''}</div>
        <h2 class="question-title" id="question-title" tabindex="-1" data-pinyin>${escape(question.title)}</h2>
        <p class="pattern-prompt" data-pinyin>${escape(question.prompt)}</p>${gridDiagram(question.grid)}${completedSteps(question, record)}
        ${step ? stepForm(step, record, record.confirmed === question.steps.length - 1) : result}
      </section>`;
  }

  function renderStreak() {
    const { round, history } = state;
    if (!round) return `<section class="card" aria-labelledby="round-heading">
      <h2 id="round-heading">随机闯关</h2>
      <p data-pinyin>${groups.length} 类变式混合出题。每类连续独立答对两道不同的题就达标，本轮会移出这一类。订正过的题会中断本类的连对。</p>
      <div class="actions"><button class="primary" type="button" data-action="round-start">开始练习</button></div>
    </section>`;
    const completion = round.completedAt === null ? '' : `<section class="card pattern-round-summary" aria-labelledby="completion-title">
      <h2 id="completion-title" tabindex="-1">本轮通关</h2>
      <p>已答 ${round.results.length} 题，${groups.length} 类全部达标。</p>
      <div class="actions"><button type="button" class="secondary" data-action="round-start">再练一次</button></div>
    </section>`;
    const historyList = history.length ? `<details class="card pattern-round-summary">
      <summary>历次通关</summary>
      <ol>${history.map(run => `<li>${escape(new Date(run.completedAt).toLocaleString('zh-CN'))}，已答 ${run.results.length} 题</li>`).join('')}</ol>
    </details>` : '';
    return renderQuestion(round.questionId) + completion + historyList;
  }

  function render(focusId) {
    const id = currentId();
    if (streak) {
      const mastered = state.round ? streak.countMastered(state.round) : 0;
      $('overall').textContent = `已达标 ${mastered} / ${groups.length} 类`;
      app.innerHTML = renderStreak();
    } else {
      const submitted = Object.values(state.records).filter(record => record.attempts.length).length;
      $('overall').textContent = `互动题已提交 ${submitted} / ${questions.size} 题`;
      app.innerHTML = id ? renderQuestion(id) : renderList();
    }
    window.PinyinAid.annotate(app);
    if (focusId) $(focusId)?.focus();
  }

  app.addEventListener('toggle', event => {
    const group = event.target.dataset?.group;
    if (!group) return;
    if (event.target.open) {
      openGroups.add(group);
      window.PinyinAid.annotate(event.target);
    } else {
      openGroups.delete(group);
    }
  }, true);

  app.addEventListener('click', event => {
    const play = event.target.closest('button[data-demo-open]');
    if (play && demoPlayer) {
      const { question, group } = questions.get(play.dataset.demoOpen);
      demoPlayer.open(group.id, question, state.demos?.[question.id]);
      return;
    }
    const button = event.target.closest('button[data-open], button[data-action]');
    if (!button) return;
    const id = currentId();
    const { open, action } = button.dataset;
    if (streak) {
      if (action === 'round-start') {
        const next = streak.start(state);
        if (!next) return;
        state = next;
      } else if (action === 'round-next') {
        const next = streak.advance(state.round);
        if (!next) return;
        state.round = next;
      } else return;
      save();
      render('question-title');
      return;
    }
    if (open) {
      openGroups.add(questions.get(open).group.id);
      state.currentQuestionId = open;
      state.records[open] ??= { ...emptyWork(), attempts: [] };
    } else if (action === 'home') {
      openGroups.add(questions.get(id).group.id);
      state.currentQuestionId = null;
    } else if (action === 'retry') {
      Object.assign(state.records[id], emptyWork());
    }
    save();
    render(action === 'home' ? `list-${id}` : 'question-title');
  });

  app.addEventListener('input', event => {
    const field = event.target;
    if (!field.matches('#step-form input')) return;
    const { draft } = currentWork();
    if (field.value) draft[field.name] = field.value;
    else delete draft[field.name];
    if (field.type === 'radio') {
      field.form.querySelectorAll('input[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
    }
    field.removeAttribute('aria-invalid');
    save();
  });

  app.addEventListener('submit', event => {
    if (event.target.id !== 'step-form') return;
    event.preventDefault();
    const { steps } = questions.get(currentId()).question;
    const record = currentWork();
    const step = steps[record.confirmed];
    const inputs = [...event.target.querySelectorAll('input')];
    const fields = step.choices ? inputs.filter(input => input.checked) : inputs;
    const values = fields.map(field => field.value.normalize('NFKC'));
    const missing = values.findIndex(value => !/^[0-9]{1,3}$/.test(value));
    const wrong = fields.filter((_, index) => Number(values[index]) !== step.answers[index]);
    const hint = $('step-hint');

    if (missing !== -1 || !fields.length) {
      hint.textContent = step.choices ? '请选择一个答案。' : '请在每个空里填一个数。';
      window.PinyinAid.annotate(hint);
      (fields[missing] ?? inputs[0]).focus();
      return;
    }
    if (wrong.length) {
      if (!record.wrongSteps.includes(record.confirmed)) record.wrongSteps.push(record.confirmed);
      fields.forEach(field => field.setAttribute('aria-invalid', String(wrong.includes(field))));
      hint.textContent = '再想一想。' + step.hint;
      window.PinyinAid.annotate(hint);
      wrong[0].focus();
      save();
      return;
    }

    record.confirmed++;
    record.draft = {};
    const finished = record.confirmed === steps.length;
    if (finished) {
      if (streak) state.round = streak.commit(state.round);
      else record.attempts.push({ submittedAt: new Date().toISOString(), wrongSteps: [...record.wrongSteps] });
    }
    save();
    const focus = !finished ? 'step-title' : streak && state.round.completedAt !== null ? 'completion-title' : 'result-title';
    render(focus);
  });

  load();
  if (pendingBankVersion) save();
  render();
})();
