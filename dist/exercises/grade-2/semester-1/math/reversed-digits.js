(() => {
  'use strict';

  const bridge = window.ProgressBridge;
  const exercise = window.EXERCISES.find(item => item.id === bridge.exerciseId);
  const { currentKey, schemaVersion, bankVersion } = exercise.storage;
  const { labels, getQuestion, startRound, independent, requiredStreak, guidedStreak, hideStepsWhenReady,
    validData, upgradeRound } = window.ReversedDigits;
  const previousBankVersions = ['1.5', '1.4', '1.3', '1.2', '1.1', '1.0'];

  function validRecord(raw, version = bankVersion) {
    try {
      const record = JSON.parse(raw);
      return record.exerciseId === exercise.id && record.schemaVersion === schemaVersion && record.bankVersion === version &&
        typeof record.updatedAt === 'string' && Number.isFinite(Date.parse(record.updatedAt)) && validData(record.data);
    } catch {
      return false;
    }
  }

  bridge.validateCurrent = validRecord;
  if (navigator.locks) bridge.withWriteLock = callback => navigator.locks.request(currentKey, callback);
  if (bridge.isManagementFrame) return;

  const app = document.getElementById('exercise');
  const progress = document.getElementById('round-progress');
  const storageNotice = document.getElementById('storage-error');
  let state = { round: null, history: [] };
  let lastSaved = null;
  let blocked = false;
  let pendingUpgrade = null;

  function storageError(message) {
    storageNotice.textContent = message;
    storageNotice.hidden = false;
  }

  function load() {
    try {
      lastSaved = localStorage.getItem(currentKey);
      if (lastSaved === null) return;
      if (validRecord(lastSaved)) {
        state = JSON.parse(lastSaved).data;
        return;
      }
      const previousVersion = previousBankVersions.find(version => validRecord(lastSaved, version));
      if (previousVersion) {
        state = upgradeRound(JSON.parse(lastSaved).data, previousVersion);
        pendingUpgrade = previousVersion;
        return;
      }
      blocked = true;
      if (!bridge.invalidated) storageError('无法恢复上次进度，本次作答不会保存。');
    } catch {
      blocked = true;
      storageError('无法读取浏览器存储，本次作答不会保存。');
    }
  }

  function writeProgress() {
    if (bridge.invalidated || blocked) return;
    try {
      if (localStorage.getItem(currentKey) !== lastSaved) {
        blocked = true;
        storageError('进度已在其他页面更改，请刷新后继续。');
        return;
      }
      const raw = JSON.stringify({ exerciseId: exercise.id, schemaVersion, bankVersion, updatedAt: new Date().toISOString(), data: state });
      if (pendingUpgrade) {
        const backupKey = `${currentKey}:backup:${pendingUpgrade}`;
        const backup = localStorage.getItem(backupKey);
        if (backup !== null && backup !== lastSaved) throw new Error('已有不同的练习备份');
        if (backup === null) localStorage.setItem(backupKey, lastSaved);
        if (localStorage.getItem(backupKey) !== lastSaved || !validRecord(raw)) throw new Error('无法核验进度升级');
      }
      localStorage.setItem(currentKey, raw);
      lastSaved = raw;
      pendingUpgrade = null;
      storageNotice.hidden = true;
    } catch {
      storageError('进度保存失败，离开页面后可能丢失。');
    }
  }

  function save() {
    if (bridge.withWriteLock) {
      bridge.withWriteLock(writeProgress).catch(() => storageError('进度保存失败，离开页面后可能丢失。'));
    } else {
      writeProgress();
    }
  }

  const button = (action, text, style = 'primary') => `<button type="button" data-action="${action}" class="${style}" data-pinyin>${text}</button>`;
  const heading = text => `<h2 tabindex="-1" data-pinyin>${text}</h2>`;
  const panel = content => `<section class="card question-card">${content}</section>`;
  const currentItem = () => state.round.items[state.round.current];

  function placeTable({ a, b, large, small }) {
    return `<table class="place-table" aria-label="十位与个位对照">
      <thead><tr><th scope="col" data-pinyin>数</th><th scope="col" data-pinyin>十位</th><th scope="col" data-pinyin>个位</th></tr></thead>
      <tbody><tr><th scope="row">${large}</th><td>${a}</td><td>${b}</td></tr>
      <tr><th scope="row">${small}</th><td>${b}</td><td>${a}</td></tr></tbody></table>`;
  }

  function hintFor(question, stage) {
    const showTable = ['difference', 'explain'].includes(question.kind);
    return `<div class="hint"><p data-pinyin>${question.steps[stage].hint ?? question.hint}</p>${showTable ? placeTable(question.pairs[0]) : ''}</div>`;
  }

  function formFor(question, work) {
    const active = question.steps[work.stage];
    const last = work.stage === question.steps.length - 1;
    const hinted = work.hints.includes(work.stage);
    const fields = active.formula.split('□').map((part, index) => {
      const input = index < active.answers.length ? `<input name="${index}" value="${work.draft[index]}"
        aria-label="${active.fields[index]}" aria-describedby="feedback" inputmode="numeric" maxlength="2"
        type="text" autocomplete="off" spellcheck="false">` : '';
      return `${part ? `<span data-pinyin>${part}</span>` : ''}${input}`;
    }).join('');
    return `<form class="step-form" novalidate>
      <p data-pinyin>${active.prompt}</p>
      <div class="response">${fields}</div>
      <p class="feedback" id="feedback" role="alert"></p>
      <div class="actions"><button class="primary" type="submit" data-pinyin>${last ? '提交答案' : '下一步'}</button>
      ${hinted ? '' : button('hint', '提示', 'secondary')}</div>
      ${hinted ? hintFor(question, work.stage) : ''}
      </form>`;
  }

  function renderQuestion({ id, work }) {
    const question = getQuestion(id);
    const equations = [question.heading].flat().map(line => `<span>${line}</span>`).join('');
    const questionTitle = ['guided', 'difference'].includes(question.kind)
      ? `<h2 class="equations" tabindex="-1">${equations}</h2>`
      : `${heading(labels[question.kind])}<div class="equations">${equations}</div>`;
    const earlier = question.steps.slice(0, work.stage).map(step => `<p data-pinyin>${step.solved}</p>`).join('');
    const answered = work.stage === question.steps.length;
    const streak = question.kind === 'guided' ? guidedStreak(state) : 0;
    const streakText = question.kind === 'guided' && question.steps.length === 4 && (answered || streak > 0)
      ? `<p role="status" data-pinyin>已连对 ${streak} / ${requiredStreak} 道。</p>` : '';
    return panel(`${questionTitle}
      ${question.showPlaces && !answered ? placeTable(question.pairs[0]) : ''}
      ${earlier ? `<div class="solved" aria-label="已完成的步骤">${earlier}</div>` : ''}
      ${answered ? `<p role="status" data-pinyin>${work.wrong.length ? '已订正' : '答对了'}</p>
        ${streakText}
        <details><summary data-pinyin>查看解析</summary><p data-pinyin>${question.explanation}</p></details>
        <div class="actions">${button('next', state.round.current === state.round.items.length - 1 ? '查看本轮结果' : '下一题')}</div>`
      : streakText + formFor(question, work)}`);
  }

  function resultFor({ items, mode }) {
    const weak = items.filter(item => !independent(item.work));
    const hints = items.filter(item => item.work.hints.length).length;
    const rows = items.map(item => {
      const question = getQuestion(item.id);
      const { wrong, hints } = item.work;
      const marks = [wrong.length && '已订正', hints.length && '用过提示'].filter(Boolean).join('、') || '首次独立答对';
      const stepMarks = index => hints.includes(index) ? '用过提示' : wrong.includes(index) ? '已订正' : '首次答对';
      const detail = question.kind === 'explain' ? `（计算${stepMarks(0)}，解释${stepMarks(1)}）` : '';
      const label = typeof question.heading === 'string' ? question.heading : labels[question.kind];
      return `<li data-pinyin>${label} · ${marks}${detail}</li>`;
    }).join('');
    return panel(`${heading(mode === 'review' ? '复习完成' : '本轮完成')}
      <dl class="results"><div><dt data-pinyin>首次独立答对</dt><dd>${items.length - weak.length} / ${items.length}</dd></div>
      <div><dt data-pinyin>用过提示</dt><dd data-pinyin>${hints} 题</dd></div></dl>
      ${weak.length ? `<p data-pinyin>需要复习 ${weak.length} 题</p>` : ''}
      <details><summary data-pinyin>查看本轮作答</summary><ol class="results-list">${rows}</ol></details>
      <div class="actions">${weak.length ? button('review', '换数字复习') : ''}
      ${button('start', '再练一次', weak.length ? 'secondary' : 'primary')}</div>`);
  }

  function render(focus = false) {
    const round = state.round;
    const item = round.items[round.current];
    progress.innerHTML = item ? `<span data-pinyin>第 ${round.current + 1} / ${round.items.length} 题</span>
      <div class="round-meter" aria-hidden="true">${round.items.map((_, index) =>
        `<span class="${index < round.current ? 'complete' : index === round.current ? 'current' : ''}"></span>`).join('')}</div>` : '';
    app.innerHTML = item ? renderQuestion(item) : resultFor(round);
    window.PinyinAid.annotate(document.querySelector('main'));
    if (focus) app.querySelector('h2')?.focus();
  }

  function begin(review) {
    const previous = state.round;
    const round = startRound(previous, review);
    if (previous) state.history.push(previous);
    state.round = round;
    state = hideStepsWhenReady(state);
    save();
    render(true);
  }

  app.addEventListener('click', event => {
    const control = event.target.closest('button[data-action]');
    if (!control) return;
    const action = control.dataset.action;
    if (action === 'start' || action === 'review') {
      begin(action === 'review');
    } else if (action === 'hint') {
      const { work, id } = currentItem();
      work.hints.push(work.stage);
      const hint = document.createElement('div');
      hint.innerHTML = hintFor(getQuestion(id), work.stage);
      control.closest('form').append(hint);
      window.PinyinAid.annotate(hint);
      hint.tabIndex = -1;
      hint.focus();
      control.remove();
      save();
    } else if (action === 'next') {
      state.round.current++;
      save();
      render(true);
    }
  });

  app.addEventListener('input', event => {
    const input = event.target;
    if (!input.matches('.response input')) return;
    input.value = input.value.normalize('NFKC').replace(/\D/g, '').slice(0, 2);
    input.removeAttribute('aria-invalid');
    currentItem().work.draft[Number(input.name)] = input.value;
    save();
  });

  app.addEventListener('submit', event => {
    event.preventDefault();
    const { id, work } = currentItem();
    const question = getQuestion(id);
    const step = question.steps[work.stage];
    const inputs = [...event.target.querySelectorAll('input')];
    const feedback = event.target.querySelector('#feedback');
    const missing = work.draft.indexOf('');
    if (missing !== -1) {
      feedback.textContent = '请把空填完。';
      inputs[missing].focus();
      return;
    }
    const incorrect = inputs.filter((input, index) => {
      const wrong = Number(work.draft[index]) !== step.answers[index];
      if (wrong) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      return wrong;
    });
    if (incorrect.length) {
      if (!work.wrong.includes(work.stage)) work.wrong.push(work.stage);
      feedback.textContent = incorrect.length === 1 ? `再检查「${step.fields[Number(incorrect[0].name)]}」。` : '再检查标出的空。';
      feedback.setAttribute('data-pinyin', '');
      window.PinyinAid.annotate(feedback.parentElement);
      incorrect[0].focus();
      save();
      return;
    }
    work.stage++;
    work.draft = question.steps[work.stage]?.answers.map(() => '') ?? [];
    if (question.kind === 'guided' && work.stage === question.steps.length) state = hideStepsWhenReady(state);
    save();
    render(true);
  });

  load();
  if (!state.round) {
    state.round = startRound(null, false);
    save();
  } else if (pendingUpgrade) {
    save();
  }
  render();
})();
