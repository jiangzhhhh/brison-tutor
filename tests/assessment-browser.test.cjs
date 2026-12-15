const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join, resolve, sep } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { coverageHistory } = require('./math-sampling-helpers.cjs');

const dist = resolve(__dirname, '../dist');
const math = 'exercises/grade-2/semester-1/math';
const bank = require(join(dist, math, 'math-assessment-bank.js'));
const model = require(join(dist, math, 'math-assessment-model.js'));
const sources = require(join(dist, math, 'math-assessment-sources.js'));
const key = 'brison-tutor:progress:math-assessment:v1';
const now = '2026-12-10T00:00:00.000Z';
const reducedMotion = { name: 'prefers-reduced-motion', value: 'reduce' };
const executable = process.env.CHROME_BIN || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].find(existsSync);

async function waitFor(check, message, timeoutMs = 5000) {
  const end = Date.now() + timeoutMs;
  do {
    const result = await check();
    if (result) return result;
    await delay(20);
  } while (Date.now() < end);
  assert.fail(message);
}

async function startBrowser(t, { mockAgent = false, pagePath = `${math}/math-assessment.html`, fixture } = {}) {
  assert.ok(executable && existsSync(executable), '请安装 Chrome 或 Chromium，或将 CHROME_BIN 设为浏览器可执行文件路径。');

  const server = createServer(async (request, response) => {
    const path = resolve(dist, '.' + new URL(request.url, 'http://127.0.0.1').pathname);
    if (!path.startsWith(dist + sep)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const contents = await readFile(path);
      const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(contents);
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/${pagePath}`;

  const profile = await mkdtemp(join(tmpdir(), 'brison-math-review-'));
  const started = Date.now();
  const chrome = spawn(executable, ['--headless=new', '--no-first-run', '--remote-debugging-port=0',
    '--disable-background-networking', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let startupLog = '';
  let listeningPort;
  let spawnError;
  chrome.stderr.setEncoding('utf8');
  chrome.stderr.on('data', chunk => {
    startupLog = (startupLog + chunk).slice(-4000);
    listeningPort ??= startupLog.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\//)?.[1];
  });
  chrome.once('error', error => { spawnError = error; });
  let socket;
  t.after(async () => {
    if (!spawnError && chrome.exitCode === null && chrome.signalCode === null) {
      const closed = once(chrome, 'exit');
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
      } else {
        chrome.kill();
      }
      const exited = await Promise.race([closed, delay(3000, null, { ref: false })]);
      if (!exited && chrome.exitCode === null && chrome.signalCode === null) {
        chrome.kill('SIGKILL');
        await closed;
      }
    }
    socket?.close();
    // Chrome 主进程退出后，辅助进程可能仍在收尾。
    await rm(profile, { recursive: true, force: true, maxRetries: 6 });
  });
  const port = await waitFor(() => {
    if (spawnError) throw spawnError;
    if (chrome.exitCode !== null || chrome.signalCode !== null) {
      assert.fail(`Chrome 在打开调试端口前退出（${chrome.exitCode ?? chrome.signalCode}）`);
    }
    return listeningPort;
  }, 'Chrome 未能打开调试端口', 20_000).catch(error => {
    throw new Error(`${error.message}\n${startupLog.trim()}`, { cause: error });
  });
  t.diagnostic(`Chrome 调试端口就绪用时 ${Date.now() - started} ms`);
  const target = await waitFor(async () => {
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    return tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl;
  }, 'Chrome 没有可用的页面');
  socket = new WebSocket(target);
  await once(socket, 'open');

  const pending = new Map();
  const errors = [];
  let sequence = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') {
      const { exception, text } = message.params.exceptionDetails;
      errors.push(exception?.description ?? text);
    }
    const receiver = pending.get(message.id);
    if (!receiver) return;
    pending.delete(message.id);
    if (message.error) receiver.reject(new Error(message.error.message));
    else receiver.fulfill(message.result);
  });
  const command = (method, params = {}) => new Promise((fulfill, reject) => {
    pending.set(++sequence, { fulfill, reject });
    socket.send(JSON.stringify({ id: sequence, method, params }));
  });
  const evaluate = async (fn, arg) => {
    const { result, exceptionDetails } = await command('Runtime.evaluate', {
      expression: `(${fn})(${JSON.stringify(arg)})`, awaitPromise: true, returnByValue: true
    });
    assert.ok(!exceptionDetails, exceptionDetails?.exception?.description ?? exceptionDetails?.text);
    assert.deepEqual(errors, [], '练习页出现 JavaScript 异常');
    return result.value;
  };
  async function load(method, params) {
    let listener;
    let timer;
    const loaded = new Promise((fulfill, reject) => {
      timer = setTimeout(() => reject(new Error('练习页未加载完成')), 5000);
      listener = ({ data }) => {
        if (JSON.parse(data).method === 'Page.loadEventFired') fulfill();
      };
      socket.addEventListener('message', listener);
    });
    try {
      await Promise.all([loaded, command(method, params)]);
    } finally {
      clearTimeout(timer);
      socket.removeEventListener('message', listener);
    }
  }
  await command('Page.enable');
  await command('Runtime.enable');
  await command('Emulation.setEmulatedMedia', { features: [reducedMotion] });
  const installFixture = fixture ?? (mockAgent ? installMathAgentFixture : null);
  if (installFixture) await command('Page.addScriptToEvaluateOnNewDocument', { source: `(${installFixture})()` });
  await load('Page.navigate', { url });

  let seededRounds = 0;
  async function seed(id, width, queued = [], { version = bank.bankVersion, answers = {}, exam = false,
    history = [], covered = false, preserveQueue = false } = {}) {
    errors.length = 0;
    await command('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 600 });
    const data = model.emptyState();
    data.history.push(...history);
    if (id) {
      const startedAt = new Date(Date.parse(now) + ++seededRounds * 1000).toISOString();
      if (covered) {
        data.history.push(...coverageHistory(now));
        // 保持五题周期完整，且让刚做过的题型与本次追问错开。
        const recentTypes = new Set(['borrow', 'same-add-sub', 'mixed-add-sub', 'array', 'comparison', 'view']);
        data.history.push(...coverageHistory(startedAt,
          (type, form) => recentTypes.has(type.id) && bank.formsFor(type.id)[0] === form));
      }
      data.draft = model.startStream(null, [], { now: startedAt, random: () => .61 });
      data.draft.questionIds = [id, ...queued];
      data.draft.bankVersion = version;
      data.draft.answers = answers;
      if (exam) data.draft.adaptive.exam = true;
      if (preserveQueue) data.draft.adaptive.carried = data.draft.questionIds.length;
    }
    assert.ok(model.validData(data));
    const record = { exerciseId: 'math-assessment', schemaVersion: 1, bankVersion: version, updatedAt: now, data };
    await evaluate(({ key, record }) => navigator.locks.request(key, () => {
      localStorage.setItem(key, JSON.stringify(record));
    }), { key, record });
    if (id) await load('Page.reload');
    else await load('Page.navigate', { url });
  }
  const waitForProgressSave = () => evaluate(() => {
    const currentKey = window.EXERCISES?.find(item => item.id === window.ProgressBridge?.exerciseId)?.storage.currentKey;
    if (currentKey) return navigator.locks.request(currentKey, { mode: 'shared' }, () => {});
  });
  return {
    seed, evaluate,
    insertText: text => command('Input.insertText', { text }),
    resize: (width, height = 820) => command('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 600
    }),
    reduceMotion: enabled => command('Emulation.setEmulatedMedia', { features: enabled ? [reducedMotion] :
      [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }),
    async movePointer(type, point, touch) {
      const { x, y } = point;
      if (touch) {
        const touchType = { mousePressed: 'touchStart', mouseMoved: 'touchMove', mouseReleased: 'touchEnd' }[type];
        await command('Input.dispatchTouchEvent', { type: touchType, touchPoints: touchType === 'touchEnd' ? [] : [{ x, y }] });
      } else {
        // 整段拖动保持同一个按钮，避免 Headless Chrome 中途释放指针捕获。
        await command('Input.dispatchMouseEvent', { type, x, y, button: 'left',
          buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 });
      }
    },
    async press(key, code, windowsVirtualKeyCode) {
      await command('Input.dispatchKeyEvent', {
        type: 'keyDown', key, code, windowsVirtualKeyCode, text: key === 'Enter' ? '\r' : undefined
      });
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
    },
    async reload() {
      await waitForProgressSave();
      await load('Page.reload');
    },
    async open(path) {
      await waitForProgressSave();
      await load('Page.navigate', { url: new URL(path, url).href });
    }
  };
}

function installMathAgentFixture() {
  const http = window.fetch.bind(window);
  const pending = window.mathAgentFixture = [];
  const complete = payload => new Response(JSON.stringify({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(payload) } }]
  }));
  window.fetch = (url, options) => {
    if (url !== 'https://api.deepseek.com/chat/completions') return http(url, options);
    const input = JSON.parse(JSON.parse(options.body).messages[1].content);
    const kind = input.global ? 'recommend' : input.turn ? 'guide' : input.seatDiagnostic !== undefined || input.total ? 'summary' : 'probe';
    if (kind === 'probe') return Promise.resolve(complete({ stepId: input.candidates[0].id }));
    if (kind === 'summary') return Promise.resolve(complete({ overview: '这次练了读尺子。', findings: [] }));
    return new Promise((resolve, reject) => {
      pending.push({ kind, input, reply: payload => resolve(complete(payload)) });
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    });
  };
}

async function pageState(browser) {
  // 页面可先刷新界面，等已经排队的保存完成后再读取两者。
  return browser.evaluate(key => navigator.locks.request(key, { mode: 'shared' }, () => {
    const data = JSON.parse(localStorage.getItem(key)).data;
    const { draft } = data;
    if (!draft) return {};
    const slide = document.querySelector('.seat-slide:last-child');
    const text = node => {
      const copy = node?.cloneNode(true);
      copy?.querySelectorAll('rt,rp').forEach(child => child.remove());
      return copy?.textContent.replace(/\s+/g, '');
    };
    const why = slide?.querySelector('.age-why');
    const shape = slide?.querySelector('canvas');
    const original = document.querySelector('#adaptive-answer-form');
    return {
      id: draft.questionIds[draft.current],
      topic: draft.adaptive.topic,
      review: draft.adaptive.questionReview?.current,
      history: draft.adaptive.questionReview?.history ?? [],
      title: text(slide?.querySelector('h3') ?? document.querySelector('#assessment h2')),
      submit: text(document.querySelector('#seat-confirm')),
      position: text(slide?.querySelector('.review-rectangle-position')),
      shape: shape?.getAttribute('aria-label'),
      equation: text(slide?.querySelector('.age-equation')),
      walkthrough: Boolean(why),
      clipped: Boolean(why && why.getBoundingClientRect().bottom > slide.getBoundingClientRect().bottom + 1),
      overflow: document.documentElement.scrollWidth > innerWidth + 1 ||
        [...(slide?.querySelectorAll('.review-allocation-panel') ?? [])].some(panel => panel.scrollWidth > panel.clientWidth + 1),
      panels: Array.from(slide?.querySelectorAll('.review-allocation-panel') ?? [], panel => ({
        stage: panel.dataset.stage,
        people: panel.querySelectorAll('.review-allocation-person').length,
        empty: panel.querySelectorAll('.review-allocation-empty').length
      })),
      original: Boolean(original),
      valid: window.MathAssessment.validData(data),
      deferred: draft.deferred,
      confirmed: draft.current,
      currentAnswers: draft.answers
    };
  }), key);
}

function click(browser, selector) {
  return browser.evaluate(selector => document.querySelector(selector).click(), selector);
}

async function tapVisible(browser, selector) {
  const target = await browser.evaluate(selector => {
    const element = document.querySelector(selector);
    if (!element || element.disabled || element.closest('[inert]')) return null;
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return element.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  }, selector);
  assert.ok(target, `触屏无法点击 ${selector}`);
  await browser.movePointer('mousePressed', target, true);
  await browser.movePointer('mouseReleased', target, true);
}

function practiceEvents(browser, question, actions) {
  return browser.evaluate(({ key, question, actions }) => navigator.locks.request(key, { mode: 'shared' }, () => {
    const { events } = JSON.parse(localStorage.getItem(key)).data.practiceJournal;
    return events.filter(event => event.question === question && actions.includes(event.action))
      .map(({ action, details }) => ({ action, details }));
  }), { key, question, actions });
}

function submit(browser, values, original = false) {
  return browser.evaluate(({ original, values }) => {
    const form = document.querySelector(original ? '#adaptive-answer-form' : '#seat-trial-form');
    const scope = original ? form : form.querySelector('.seat-slide:last-child');
    values.forEach((value, index) => {
      const fields = [...scope.querySelectorAll(`[data-answer="${index}"]`)];
      if (fields[0]?.type === 'radio') {
        fields.find(field => field.value === value).click();
      } else {
        fields[0].value = value;
        fields[0].dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    form.querySelector('button[type=submit]').click();
  }, { original, values });
}

async function until(browser, predicate, message) {
  return waitFor(async () => {
    const state = await pageState(browser);
    return predicate(state) && state;
  }, message);
}

function untilPractice(browser, topic, predicate, message) {
  return until(browser, state => state.topic === topic && predicate(state), message);
}

test('整数填空使用数字键盘，拦截非数字并保存规范化后的草稿', async t => {
  const browser = await startBrowser(t, { fixture: () => { Math.random = () => 0; } });
  const verifyField = async (selector, maxLength, initial = '') => {
    assert.deepEqual(await browser.evaluate(selector => {
      const field = document.querySelector(selector);
      field.focus();
      field.select();
      return [field.type, field.inputMode, field.maxLength, field.value];
    }, selector), ['text', 'numeric', maxLength, initial]);
    await browser.insertText('1e2');
    assert.equal(await browser.evaluate(selector => document.querySelector(selector).value, selector), initial);
    assert.equal(await browser.evaluate(selector => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', '1.2');
      return document.querySelector(selector).dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, selector), false);
    await browser.insertText('６');
    assert.equal(await browser.evaluate(selector => document.querySelector(selector).value, selector), '6');
    await browser.reload();
    assert.equal(await browser.evaluate(selector => document.querySelector(selector).value, selector), '6');
  };

  const id = 'segments:param-v1:rectangles-on-grid:2-3';
  await browser.seed(id, 320, [], { answers: { [id]: [' ５ '] }, covered: true });
  await until(browser, state => state.original && state.id === id, '原题未显示');
  await verifyField('#adaptive-answer-form input[data-answer]', 3, '5');
  await click(browser, '#adaptive-answer-form button[type="submit"]');
  await until(browser, state => state.review?.current?.stepId === 'grid-cells', '提交后未进入追问');
  await verifyField('#seat-trial-form .seat-slide:last-child input[data-answer]', 3);

  await browser.open(`/${math}/math-thinking.html`);
  await click(browser, '[data-group="spacing"] > summary');
  await click(browser, '[data-demo-open="spacing-seven"]');
  await click(browser, '.demo-parameters > summary');
  const exactField = '[data-demo-exact]';
  await browser.evaluate(selector => { document.querySelector(selector).select(); }, exactField);
  await browser.insertText('999');
  assert.deepEqual(await browser.evaluate(selector => {
    const exact = document.querySelector(selector);
    const range = exact.closest('[data-field]').querySelector('[type="range"]');
    const before = [exact.checkValidity(), range.value];
    range.value = '12';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    return [...before, exact.checkValidity(), exact.value];
  }, exactField), [false, '7', true, '12']);
  await click(browser, '[data-demo-close]');
  await click(browser, '[data-open="spacing-six"]');
  await verifyField('#blank-0', 3);

  await browser.open(`/${math}/math-thinking-streak.html`);
  await click(browser, '[data-action="round-start"]');
  await verifyField('#blank-0', 3);

  await browser.open(`/${math}/reversed-digits.html`);
  await verifyField('.response input', 2);
});

async function finishReview(browser, id, answer) {
  const former = bank.getQuestion(id);
  if ((await pageState(browser)).title !== '按提示试一次') await click(browser, '#seat-confirm');
  await until(browser, state => state.title === '按提示试一次', '图解后没有进入提示重答');
  await submit(browser, [answer]);
  await until(browser, state => state.title === '看一看' && state.review?.coaching?.result?.correct, '提示重答未正确判分');
  await click(browser, '#seat-confirm');
  const state = await until(browser, state => state.title === '换题复测' && state.id !== id && state.original,
    '没有显示换题复测');
  const retest = bank.getQuestion(state.id);
  assert.equal(bank.describeForm(retest).form, bank.describeForm(former).form);
  assert.ok(state.history.at(-1)?.coaching?.done);
  await submit(browser, retest.fields.map(field => String(field.expected)), true);
  const next = await until(browser, item => item.original && item.id !== retest.id && item.currentAnswers[retest.id],
    '复测提交后没有继续练习');
  assert.equal(model.grade(retest, next.currentAnswers[retest.id]), 'correct');
  assert.equal(next.valid, true);
}

async function rectangles(browser, width) {
  const id = 'segments:param-v1:rectangles-on-grid:2-3';
  await browser.seed(id, width, [], { covered: true });
  await submit(browser, ['6'], true);
  await until(browser, state => state.review?.current?.stepId === 'grid-cells', '没有进入最小长方形追问');
  await submit(browser, ['0']);

  const cases = [[1, 1, 6], [2, 1, 4], [3, 1, 2], [1, 2, 3], [2, 2, 2], [3, 2, 1]];
  for (const [wide, high, count] of cases) {
    const title = `宽${wide}格×高${high}格`;
    const state = await until(browser, state => state.title === title && state.shape, `没有显示 ${title}`);
    assert.equal(state.clipped || state.overflow, false, `${width}px 下类目说明被裁切`);
    if (count > 1) {
      await click(browser, '.seat-slide:last-child .review-rectangle-controls button:last-child');
      const moved = await pageState(browser);
      assert.equal(moved.title, title, '位置按钮误提交了外层表单');
      assert.equal(moved.position, `位置2/${count}`);
      assert.notEqual(moved.shape, state.shape);
    }
    if (wide === 3 && high === 1) {
      const next = '.seat-slide:last-child .review-rectangle-controls button:last-child';
      assert.equal(await browser.evaluate(selector => document.querySelector(selector).getAttribute('aria-disabled'), next), 'true');
      await click(browser, next);
      assert.equal((await pageState(browser)).position, '位置2/2', '方格类内翻页到末尾时应保持原位');
    }
    if (wide === 2 && high === 1) {
      await until(browser, state => state.review?.walkthrough === 1, '分类索引没有保存');
      await browser.reload();
      const resumed = await until(browser, state => state.title === title, '刷新后没有恢复原来的分类');
      assert.equal(resumed.position, '位置1/4');
    }
    await click(browser, '#seat-confirm');
  }
  const total = await until(browser, state => state.title === '把各类加起来', '没有显示分类合计');
  assert.equal(total.equation, '6＋4＋2＋3＋2＋1＝18（个）');
  await finishReview(browser, id, '18');
}

async function tables(browser, width, capacity = 5) {
  const id = `minimum-needed:param-v1:add-capacity:${capacity}-2-${capacity + 2}-1`;
  await browser.seed(id, width, [], { covered: true });
  await submit(browser, ['1'], true);
  await until(browser, state => state.review?.current?.stepId === 'round-up', '没有追问余下的人是否需要另一张桌');
  await submit(browser, ['不要']);

  const first = await until(browser, state => state.submit === '添一张桌', '没有显示还站着的人');
  assert.equal(first.clipped || first.overflow, false, `${width}px 下还没有座位的提示被裁切`);
  assert.deepEqual(first.panels.at(-1), { stage: 'waiting', people: 2, empty: 0 });
  await click(browser, '#seat-confirm');
  const last = await until(browser, state => state.title === '让剩下的人也坐下', '没有显示添桌后的座位');
  assert.equal(last.clipped || last.overflow, false, `${width}px 下添桌后空座位的说明被裁切`);
  assert.deepEqual(last.panels.at(-1), { stage: 'last', people: 2, empty: capacity - 2 });
  assert.equal(last.equation, '1＋1＝2张桌');
  await finishReview(browser, id, '2');
}

test('数学题号旁反映 Agent 状态，本机书架配置可续用', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t, { mockAgent: true });
  const readBadge = () => browser.evaluate(() => {
    const badge = document.querySelector('.assessment-question-heading [role="img"]');
    return { label: badge.getAttribute('aria-label'), symbol: getComputedStyle(badge, '::before').content };
  });
  const ready = { label: 'Agent 已就绪', symbol: '"✦"' };
  await t.test('未配置显示本地图标，数学页读到配置后显示星星', async () => {
    assert.equal((await readBadge()).symbol, '"▤"');
    await browser.open('?api_key=test-preview-agent');
    assert.deepEqual(await readBadge(), ready);
    assert.equal(await browser.evaluate(() => new URL(location.href).searchParams.has('api_key')), false);
  });
  await t.test('从本机书架传入密钥，进入数学页和刷新后仍显示星星', async () => {
    await browser.open('/index.html?api_key=test-shelf-agent');
    assert.equal(await browser.evaluate(() => new URL(location.href).searchParams.has('api_key')), false);
    await browser.open('/exercises/grade-2/semester-1/math/math-assessment.html');
    assert.deepEqual(await readBadge(), ready);
    await browser.reload();
    assert.deepEqual(await readBadge(), ready);
  });
});

test('综合练习由本地出题，Agent 仍可提供追问引导', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t, { mockAgent: true });
  const state = () => browser.evaluate(key => navigator.locks.request(key, { mode: 'shared' }, () =>
    JSON.parse(localStorage.getItem(key)).data), key);
  const request = kind => waitFor(() => browser.evaluate(kind => {
    const requests = window.mathAgentFixture;
    const index = requests.findIndex(item => item.kind === kind && !item.used);
    return index === -1 ? null : { index, input: requests[index].input };
  }, kind), `没有发出 ${kind} 请求`);
  const reply = (index, payload) => browser.evaluate(({ index, payload }) => {
    const item = window.mathAgentFixture[index];
    item.used = true;
    item.reply(payload);
  }, { index, payload });
  const enterStuckReview = async (first, { answers = ['0'], probe = ['0'], width = 320 } = {}) => {
    await browser.evaluate(() => { if (location.hash) location.hash = ''; });
    await browser.seed(first, width);
    await submit(browser, answers, true);
    await until(browser, item => item.review?.current, '没有显示本地诊断追问');
    await submit(browser, probe);
    await until(browser, item => item.walkthrough || item.title === '按提示试一次', '没有显示本地图解');
    for (let step = 0; (await pageState(browser)).walkthrough; step++) {
      assert.ok(step < 5);
      await click(browser, '#seat-confirm');
    }
    assert.equal(await browser.evaluate(() => window.mathAgentFixture.some(item => item.kind === 'guide')), false);
    await submit(browser, answers);
    return request('guide');
  };
  await t.test('配置 Agent 后仍本地出题，跳过和撤销后可续练，查看学习情况不请求总结', async () => {
    const first = 'ruler:param-v1:offset-mark:3-9';
    await browser.seed(first, 914);
    await browser.open('?api_key=math-fixture');
    const recommendationCount = () => browser.evaluate(() => window.mathAgentFixture.filter(item => item.kind === 'recommend').length);
    const local = (await state()).draft.questionIds[1];
    assert.ok(local);
    assert.equal(await recommendationCount(), 0);
    await submit(browser, ['6'], true);
    await until(browser, item => item.id === local && item.original, '没有展示本地题');
    const fallback = (await state()).draft.questionIds[2];
    await click(browser, '[data-action="defer-question"]');
    await until(browser, item => item.id === fallback && item.original, '跳过后没有显示本地题');
    await click(browser, '[data-action="undo-skip"]');
    await until(browser, item => item.id === local && item.original, '不能撤销跳过');
    assert.equal(await recommendationCount(), 0);
    await click(browser, '#practice-link');
    await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未打开学习情况');
    assert.ok(await browser.evaluate(() => !document.querySelector('#practice-summary') &&
      !window.mathAgentFixture.some(item => item.kind === 'summary')));
    await click(browser, '#assessment a.primary.route-link');
    await until(browser, item => item.id === local && item.original, '没有从学习情况恢复本地题');
    await browser.reload();
    await until(browser, item => item.id === local && item.original, '刷新后没有恢复已展示的题');
    assert.equal(await recommendationCount(), 0);
    const events = (await state()).practiceJournal.events;
    const exposures = events.filter(event => event.action === 'question' && event.question === local);
    assert.equal(exposures.length, 1, '跳过后撤销并刷新只计一次曝光');
    assert.equal(exposures[0].details.source, 'local');
    assert.ok(!events.some(event => event.action === 'answer' && event.question === local));
    assert.ok(events.some(event => event.action === 'answer' && event.question === first && event.details.correct));
    assert.ok(events.some(event => event.action === 'skip' && event.question === local));
    assert.ok(events.some(event => event.action === 'undoSkip' && event.question === local));
  });

  await t.test('二次错答触发 A2UI，刷新保留画面，点击后继续引导并回原问', async () => {
    const first = 'ruler:param-v1:offset-mark:3-9';
    const turn1 = await enterStuckReview(first);
    assert.equal(await browser.evaluate(() => document.querySelector('[data-action="close-agent-guide"]').disabled), true);
    assert.equal(turn1.input.latestAssisted.correct, false);
    assert.ok(turn1.input.attempts.some(item => item.correct.includes(false)));
    assert.equal(turn1.input.scene.figure, true);
    const styles = () => browser.evaluate(() => {
      const slider = document.querySelector('#seat-slider');
      const style = getComputedStyle(slider);
      return { guide: slider.hasAttribute('data-agent-guide'), animation: style.animationName, border: style.borderColor };
    });
    assert.deepEqual(await browser.evaluate(() => document.querySelector('#seat-slider').hasAttribute('data-agent-guide')), true);
    assert.equal((await styles()).animation, 'none');
    await browser.reduceMotion(false);
    assert.equal((await styles()).animation, 'math-guide-glow');
    await browser.reduceMotion(true);
    await reply(turn1.index, { components: guideComponents('先沿着尺子从左端向右数小格。', true), frames: [
      { label: '找铅笔', words: ['这支铅笔', '不存在的词'], areas: [{ shape: 'oval', x: .1, y: .2, width: .25, height: .3, label: '左边' },
        { shape: 'box', x: .9, y: .1, width: .4, height: .2 }] },
      { label: '看厘米', words: ['厘米'], tiles: [{ text: '从左端数', emphasized: true }, { text: '数到右端' }, { text: '<img src="bad">' }] }
    ] });
    const guide = '.seat-slide:last-child .review-agent-content';
    const readGuide = () => browser.evaluate(selector => document.querySelector(selector)?.textContent.replace(/\s/g, ''), guide);
    await waitFor(async () => (await readGuide())?.includes('先沿着尺子'), '没有渲染引导组件');
    assert.equal(await browser.evaluate(() => document.querySelector('[data-action="close-agent-guide"]').disabled), false);
    assert.equal((await pageState(browser)).overflow, false);
    assert.deepEqual(await browser.evaluate(() => {
      const figure = document.querySelector('.seat-scene canvas.diagram');
      const labels = document.querySelector('.seat-scene .guide-figure-labels');
      const overlay = document.querySelector('.guide-figure-overlay');
      const area = getComputedStyle(overlay.querySelector('.guide-figure-area'));
      return { clear: !overlay.textContent.trim(), below: Boolean(labels &&
        labels.getBoundingClientRect().top >= figure.getBoundingClientRect().bottom - .5), outline: area.outlineStyle,
        highlighted: area.backgroundColor !== 'rgba(0, 0, 0, 0)' };
    }), { clear: true, below: true, outline: 'none', highlighted: true });
    const scene = () => browser.evaluate(() => {
      const root = document.querySelector('.seat-scene');
      const figure = root.querySelector('canvas.diagram');
      const overlay = root.querySelector('.guide-figure-overlay');
      const text = node => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('ruby rt,rp').forEach(child => child.remove());
        return copy.textContent.replace(/\s/g, '');
      };
      return { words: [...root.querySelectorAll('[data-agent-keyword]')].map(text),
        areas: root.querySelectorAll('.guide-figure-area').length,
        aligned: overlay ? Math.abs(overlay.getBoundingClientRect().width - figure.getBoundingClientRect().width) < 1 : false,
        tiles: [...root.querySelectorAll('.guide-scene-tiles li')].map(text) };
    });
    assert.deepEqual(await scene(), { words: ['这支铅笔'], areas: 1, aligned: true, tiles: [] });
    await tapVisible(browser, `${guide} .guide-scene-controls button:nth-child(2)`);
    const secondFrame = { words: ['厘米'], areas: 0, aligned: false, tiles: ['从左端数', '数到右端'] };
    assert.deepEqual(await scene(), secondFrame);
    await browser.reload();
    assert.ok((await readGuide()).includes('先沿着尺子'));
    assert.deepEqual(await scene(), secondFrame);
    await tapVisible(browser, `${guide} .guide-column button.secondary`);
    const turn2 = await request('guide');
    assert.equal(turn2.input.turn, 2);
    assert.equal(turn2.input.action.action.name, 'more-help');
    assert.deepEqual(turn2.input.scene.previousFrame.words, ['厘米']);
    await reply(turn2.index, { components: guideComponents('从找到的起点开始数，起点本身不算一格。') });
    await waitFor(async () => (await readGuide())?.includes('起点本身'), '第二屏未回应孩子的选择');
    await tapVisible(browser, `${guide} button.primary`);
    await until(browser, item => item.title === '按提示试一次', '没有回到本地重答');
    assert.equal((await styles()).guide, false);
    assert.deepEqual(await scene(), { words: [], areas: 0, aligned: false, tiles: [] });
    await submit(browser, ['6']);
    await until(browser, item => item.review?.coaching?.result?.correct, '回到本地后未按原答案判分');
    await click(browser, '#seat-confirm');
    const next = await until(browser, item => item.original && item.id !== first, '引导后未进入下一题');
    assert.ok(next.valid);
    const saved = await state();
    assert.deepEqual(saved.practiceJournal.events.filter(event => event.action === 'coachedAnswer')
      .map(({ details }) => [details.correct, details.afterAgent]), [[false, false], [true, true]]);
    const guideEvents = saved.practiceJournal.events.filter(event => event.question === first && event.action.startsWith('guide'));
    assert.deepEqual(guideEvents.map(({ action, details }) => [action, details.turn, details.action ?? details.outcome]), [
      ['guideRequest', 1, undefined], ['guideResult', 1, 'accepted'], ['guideShown', 1, undefined],
      ['guideAction', 1, 'scene'], ['guideAction', 1, 'more-help'],
      ['guideRequest', 2, undefined], ['guideResult', 2, 'accepted'], ['guideShown', 2, undefined],
      ['guideAction', 2, 'try-again']
    ]);
    await click(browser, '#practice-link');
    await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未打开学习情况');
    assert.equal(await browser.evaluate(() => !!document.querySelector('[data-action="export-practice-journal"]')), false);
    const totals = await browser.evaluate(events => window.MathPracticeJournal.totals(events), (await state()).practiceJournal);
    assert.equal(totals.agentGuided, 1);
    assert.equal(totals.assistedWrong, 1);
    assert.equal(totals.correct, 0);
  });

  await t.test('数线段的 Agent 引导沿原边着色，切换和刷新不叠提示框', async () => {
    const turn = await enterStuckReview('segments:param-v1:all-segments:4-0-1');
    const read = () => browser.evaluate(() => {
      const scene = document.querySelector('.seat-scene');
      const canvas = scene.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      const opaque = (x, y) => ctx.getImageData(x * 2, y * 2, 1, 1).data[3] > 200;
      return { focus: canvas.dataset.segmentFocus ?? null, outside: opaque(162.5, 45.5), inside: opaque(130, 78),
        boxes: scene.querySelectorAll('.guide-figure-area').length, numbered: canvas.ariaLabel.includes('编号') };
    });
    const area = { shape: 'box', x: .1, y: .1, width: .8, height: .8 };
    await reply(turn.index, { components: guideComponents('先看外边，再看里面。'), frames: [
      { label: '先数外边', words: ['外边'], areas: [area] },
      { label: '再看里面', targets: ['polygon-inside'], areas: [area] }
    ] });
    await waitFor(() => browser.evaluate(() => document.querySelector('.guide-scene-controls')?.children.length === 2),
      '没有显示线段引导的图例切换按钮');
    assert.deepEqual(await read(), { focus: 'outside', outside: true, inside: false, boxes: 0, numbered: false });
    assert.ok(turn.input.scene.targets.includes('polygon-outside'));
    assert.ok(turn.input.scene.targets.includes('polygon-inside'));
    await click(browser, '.guide-scene-controls button:nth-child(2)');
    const inside = { focus: 'inside', outside: false, inside: true, boxes: 0, numbered: false };
    assert.deepEqual(await read(), inside);
    await browser.reload();
    assert.deepEqual(await read(), inside);
    await click(browser, '[data-action="close-agent-guide"]');
    await until(browser, item => item.title === '看一看', '没有回到本地解析');
    assert.deepEqual(await read(), { focus: null, outside: true, inside: true, boxes: 0, numbered: false });
  });

  await t.test('表格引导突出完整单元格，说明放在读数下方', async () => {
    const turn = await enterStuckReview('combined-constraints:param-v1:square-in-range:9-1-2', {
      answers: ['0', '0'], probe: ['比份数多一颗'], width: 914
    });
    const area = await browser.evaluate(() => {
      const table = document.querySelector('.seat-scene table');
      const bodyRow = table.tBodies[0].rows[0].getBoundingClientRect();
      const bounds = table.getBoundingClientRect();
      return { shape: 'box', x: .02, y: (bodyRow.top - bounds.top) / bounds.height,
        width: .96, height: bodyRow.height / bounds.height, label: '80 到 83 之间' };
    });
    await reply(turn.index, { components: guideComponents('从表格里找两个数。'), frames: [{ areas: [area] }] });
    await waitFor(() => browser.evaluate(() => document.querySelector('.review-agent-content .guide-column')?.textContent.includes('两个数')),
      '没有渲染表格引导');
    const read = () => browser.evaluate(() => {
      const root = document.querySelector('.seat-scene');
      const table = root.querySelector('table');
      const labels = root.querySelector('.guide-figure-labels');
      return { focused: [...table.querySelectorAll('[data-guide-table-focus]')].map(cell => cell.textContent.trim()),
        overlay: Boolean(root.querySelector('.guide-figure-overlay')),
        below: Boolean(labels && labels.getBoundingClientRect().top >= table.getBoundingClientRect().bottom - .5),
        rows: [...table.tBodies[0].rows].map(row => row.cells[1].textContent.trim()) };
    });
    const expected = { focused: ['1', '80 颗'], overlay: false, below: true, rows: ['80 颗', '83 颗'] };
    assert.deepEqual(await read(), expected);
    await browser.reload();
    assert.deepEqual(await read(), expected);
    await click(browser, '[data-action="close-agent-guide"]');
    assert.deepEqual(await read(), { ...expected, focused: [], below: false });
    assert.deepEqual(turn.input.learner, { grade: 2, semester: 1 });
  });

  await t.test('摆数引导可以聚焦左侧已有分组，退出时保留摆好的数字', async () => {
    await browser.evaluate(() => { if (location.hash) location.hash = ''; });
    await browser.seed('arrangement:param-v1:two-digit-numbers:0-7-8', 914);
    await submit(browser, ['3'], true);
    await click(browser, '.seat-slide:last-child [data-digit-tens="7"]');
    await click(browser, '.seat-slide:last-child [data-digit-card="0"]');
    await click(browser, '#seat-confirm');
    await click(browser, '#seat-confirm');
    const turn = await request('guide');
    assert.deepEqual(turn.input.scene.targets, ['tens-7', 'number-70']);
    await reply(turn.index, { components: guideComponents('看一看十位是 7 的这一组。'), frames: [
      { label: '找这一组', words: ['两位数'], targets: ['tens-7', 'number-99'] },
      { label: '看已经摆的数', targets: ['number-70'] }
    ] });
    const readBoard = () => browser.evaluate(() => [...document.querySelectorAll('.review-digit-board [data-guide-focus]')]
      .map(node => node.dataset.agentTarget));
    await waitFor(async () => (await readBoard()).includes('tens-7'), '未聚焦左侧分组');
    assert.deepEqual(await readBoard(), ['tens-7']);
    await click(browser, '.seat-slide:last-child .guide-scene-controls button:nth-child(2)');
    assert.deepEqual(await readBoard(), ['number-70']);
    await browser.reload();
    assert.deepEqual(await readBoard(), ['number-70']);
    await click(browser, '[data-action="close-agent-guide"]');
    await until(browser, item => item.title === '摆两位数' && item.review?.current?.stepId === 'digit-card-ones-7', '未回到摆数步骤');
    assert.deepEqual(await readBoard(), []);
    assert.equal(await browser.evaluate(() => document.querySelector('[data-agent-target="number-70"]').textContent), '70');
  });

  await t.test('非法的 A2UI 回到本地讲解，进度仍可保存和校验', async () => {
    const turn = await enterStuckReview('ruler:param-v1:offset-mark:4-9');
    await reply(turn.index, { components: guideComponents('<img src="bad">') });
    await until(browser, item => item.title === '看一看' && item.review?.coaching?.result?.correct === false,
      '非法组件没有回退到本地结果');
    const saved = await state();
    assert.ok(model.validData(saved));
    assert.ok(saved.practiceJournal.events.some(event => event.action === 'guideResult' && event.details.outcome === 'invalid'));
  });

  await t.test('Agent 尚在准备时，回到这一步先禁用再开放', async () => {
    const turn = await enterStuckReview('ruler:param-v1:offset-mark:4-8');
    const close = '[data-action="close-agent-guide"]';
    const isDisabled = () => browser.evaluate(selector => document.querySelector(selector)?.disabled, close);
    assert.equal(await isDisabled(), true);
    await click(browser, close);
    assert.equal((await pageState(browser)).review?.agentGuide.stage, 'loading');
    await waitFor(async () => (await isDisabled()) === false, '等待结束后仍不能返回');
    assert.equal((await pageState(browser)).review?.agentGuide.stage, 'loading');
    await click(browser, close);
    await until(browser, item => item.title === '看一看' && item.review?.agentGuide.stage === 'done', '未返回本地讲解');
    await reply(turn.index, { components: guideComponents('这条引导来晚了。') });
    await waitFor(async () => (await state()).practiceJournal.events.some(event => event.action === 'guideResult' &&
      event.details.outcome === 'stale'), '未丢弃迟到的引导');
  });

  await t.test('专项推荐携带全局和近期记录，越权推荐后继续出本地题', async () => {
    const topic = 'ruler/offset-mark';
    await browser.evaluate(topic => { location.hash = `#practice/${topic}`; }, topic);
    await untilPractice(browser, topic, item => item.original, '没有进入尺子专项');
    const { index, input } = await request('recommend');
    assert.ok(input.candidates.length > 0 && input.candidates.length <= 48);
    assert.ok(input.candidates.every(({ id }) => id.startsWith('ruler:param-v1:offset-mark:')));
    assert.deepEqual(input.global.types.map(type => type.id).sort(), bank.streamTypes.map(type => type.id).sort());
    assert.ok(Array.isArray(input.recentAnswers) && input.recentAnswers.length <= 16);
    assert.ok(input.recentActions.length > 0 && input.recentActions.length <= 12);

    const { draft } = await state();
    const [current, fallback] = draft.questionIds.slice(draft.current);
    assert.ok(fallback, '应先预排本地下一题');
    await reply(index, { questionId: 'carry:param-v1:exact-ten:12-18', reason: '超出当前专项' });
    await waitFor(async () => (await practiceEvents(browser, current, ['recommend']))
      .some(({ details }) => details.outcome === 'result'), '未记录候选范围外的推荐被拒绝');
    await submit(browser, bank.getQuestion(current).fields.map(field => String(field.expected)), true);
    await untilPractice(browser, topic, item => item.original && item.id === fallback, '推荐被拒绝后未展示本地下一题');

    await request('recommend');
    const { draft: afterFallback } = await state();
    const timedFallback = afterFallback.questionIds[afterFallback.current + 1];
    assert.ok(timedFallback, '等待推荐时应保留本地下一题');
    await waitFor(async () => (await practiceEvents(browser, fallback, ['recommend']))
      .some(({ details }) => details.outcome === 'timeout'), '未记录专项推荐超时', 6000);
    await submit(browser, bank.getQuestion(fallback).fields.map(field => String(field.expected)), true);
    await untilPractice(browser, topic, item => item.original && item.id === timedFallback, '推荐超时后未展示本地下一题');
  });
});

function guideComponents(text, extra = false) {
  const items = [
    { id: 'root', component: 'Column', children: extra ? ['hint', 'try', 'more'] : ['hint', 'try'] },
    { id: 'hint', component: 'Text', text },
    { id: 'try', component: 'Button', child: 'try-label', action: { event: { name: 'try-again' } } },
    { id: 'try-label', component: 'Text', text: '再试一次' }
  ];
  if (extra) items.push({ id: 'more', component: 'Button', child: 'more-label', action: { event: { name: 'more-help' } } },
    { id: 'more-label', component: 'Text', text: '再给一点提示' });
  return items;
}

test('学习情况以边框标识问法，标题同行常显图例', { skip: !executable }, async t => {
  const browser = await startBrowser(t);
  const history = [];
  for (const [type, form, size, correct] of [
    ['carry', 'over-ten', 16, 16], ['borrow', 'zero-ones', 5, 1], ['borrow', 'borrow-ones', 5, 5]
  ]) {
    const questions = [];
    while (questions.length < size) {
      const question = bank.variants.generate(type, { form, exclude: questions, random: () => .37 });
      assert.ok(question);
      questions.push(question);
    }
    const [round] = coverageHistory(now, (item, variant) => item.id === type && variant.form === form);
    history.push({ ...round, questionIds: questions.map(q => q.id), current: size,
      answers: Object.fromEntries(questions.map((q, i) => [q.id, q.fields.map(f => String(Number(f.expected) + (i < correct ? 0 : 1)))])) });
  }
  await browser.seed('ruler:param-v1:offset-mark:3-9', 320, [], { history });
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.mastery-key'))), '未显示图例入口');
  assert.deepEqual(await browser.evaluate(() => [...document.querySelectorAll('.mastery-key [data-mastery]')].map(sample => {
    const link = document.querySelector(`.practice-forms a[data-mastery="${sample.dataset.mastery}"]`);
    if (!sample.getClientRects().length || !link || getComputedStyle(link).border !== getComputedStyle(sample).border) return null;
    return getComputedStyle(link).borderTopStyle;
  })), ['dashed', 'solid', 'dotted', 'double']);
  for (const width of [820, 390, 320]) {
    await browser.resize(width);
    assert.ok(await browser.evaluate(() => {
      const title = document.querySelector('.library-heading h2').getBoundingClientRect();
      const key = document.querySelector('.mastery-key').getBoundingClientRect();
      const parent = document.querySelector('.library-heading').getBoundingClientRect();
      return title.right <= key.left && Math.abs(parent.right - key.right) < 1 &&
        Math.abs(title.top + title.bottom - key.top - key.bottom) < 2 && document.documentElement.scrollWidth <= innerWidth;
    }), `${width}px 图例应与标题同行且靠右`);
  }
  assert.deepEqual(await browser.evaluate(() => {
    const summary = document.querySelector('[data-group="计算"] > summary');
    return {
      result: summary.querySelector('.section-results').textContent.replace(/[^0-9/]/g, ''),
      visible: !!summary.querySelector('.bar').getClientRects().length,
      measured: document.querySelectorAll('.practice-library .section-performance').length,
      fits: document.documentElement.scrollWidth <= innerWidth + 1
    };
  }), { result: '22/26', visible: true, measured: 1, fits: true });
  await click(browser, '.weak-filter input');
  const weakLink = '.practice-library a[data-mastery="weak"]';
  assert.deepEqual(await browser.evaluate(selector => ({
    border: getComputedStyle(document.querySelector(selector)).borderTopStyle,
    visible: [...document.querySelectorAll('.practice-forms a.secondary')].filter(a => a.getClientRects().length).map(a => a.hash),
    fits: document.documentElement.scrollWidth <= innerWidth + 1,
    guide: Boolean(document.querySelector(selector).closest('li').querySelector('.practice-guide').getClientRects().length)
  }), weakLink), { border: 'solid', visible: ['#practice/borrow/zero-ones'], fits: true, guide: true });
  await click(browser, weakLink);
  await untilPractice(browser, 'borrow/zero-ones', state => state.original, '未直接进入薄弱问法');
  await browser.evaluate(() => { location.hash = '#learning-status'; });
  await waitFor(() => browser.evaluate(() => document.querySelector('.practice-library') &&
    document.querySelector('.practice-library .section-performance') && document.querySelector('#practice-link').ariaCurrent === 'page'),
    '旧学习情况链接没有打开合并页');
});

test('数学错题图解在桌面和窄屏可完成重答与换题复测', {
  timeout: 45000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t);
  for (const width of [814, 320]) {
    await t.test(`${width}px 数长方形`, () => rectangles(browser, width));
    await t.test(`${width}px 添桌`, () => tables(browser, width));
  }
  await t.test('320px 每桌 9 个座位', () => tables(browser, 320, 9));
  await t.test('年龄倍数错答后直接用固定线段完成三步和换题复测', () => guidedAge(browser, false));
  await t.test('320px 年龄倍数主动求助后可刷新并续做同一张图', () => guidedAge(browser, true));
  await t.test('分类题求助后可按键返回原题，恢复已选答案并正常提交', () => returnFromHelp(browser));
  await t.test('算式选项和数字框同排对齐，窄屏换行', () => alignedMixedFields(browser));
  await t.test('加减法提示用竖式对齐数位并将运算符放在左侧', () => verticalCalculations(browser));
  await t.test('题卡误跳后可以回到上一题，两题草稿都能刷新恢复', () => deferredPractice(browser));
  await t.test('第 5 道保留随机位，跳过、撤销并刷新后同一曝光只记一次', () => randomExposure(browser));
  await t.test('学习情况在独立作答不足时隐藏掌握反馈和次数', async () => {
    const id = 'ruler:param-v1:offset-mark:3-9';
    const question = bank.getQuestion(id);
    await browser.seed(id, 320);
    await submit(browser, question.fields.map(field => String(field.expected)), true);
    await until(browser, item => item.id !== id && item.confirmed === 1, '没有保存无提示作答');
    await click(browser, '#practice-link');
    const display = () => browser.evaluate(() => {
      const typeRow = document.querySelector('[data-practice-type="ruler"]');
      if (!typeRow) return null;
      typeRow.closest('details[data-group]').open = typeRow.open = true;
      const formRow = typeRow.querySelector('[href="#practice/ruler/offset-mark"]')?.closest('li');
      if (!formRow) return null;
      return { type: !!typeRow.querySelector('summary small'), form: !!formRow.querySelector('small'),
        border: getComputedStyle(formRow.querySelector('a.secondary')).borderTopStyle,
        overflow: document.documentElement.scrollWidth > innerWidth };
    });
    const evidence = await waitFor(display, '没有显示题型和问法');
    assert.equal(evidence.type, false);
    assert.equal(evidence.form, false);
    assert.equal(evidence.border, 'dashed');
    assert.equal(evidence.overflow, false);
    await browser.reload();
    assert.deepEqual(await waitFor(display, '刷新后没有恢复掌握状态'), evidence);
    await click(browser, '#assessment a.primary.route-link');
    await until(browser, item => item.original && item.id !== id, '没有从学习情况续练');
  });
  await t.test('错题复测后连续跳过，刷新后仍会轮换题型', () => skipReviewRetests(browser));
  await t.test('题名和出处用浮层显示，开关和切题不挤压题卡', () => questionNameTip(browser));
  await t.test('窄屏切蛋糕用三张图区分切法，刷新保留点选并按原值判分', () => cakePictures(browser));
  await t.test('比较角大小显示关系文字，题图保留原来的角', () => angleRelationAnswers(browser));
  await t.test('纸上画角给出顶点，提示逐步添边并高亮题干顺序', () => paperAngleGuide(browser));
  await t.test('两步分类展示同一批积木的三种状态，追问按步骤公开细分', () => blockClassification(browser));
  await t.test('灯笼从少量实物图到两轮排列，续答后回到原题和换题复测', () => lanternPatterns(browser));
  await t.test('两列摆数禁用已用卡、高亮可用卡，刷新续做并换题复测', () => digitCardGroups(browser, 914, '167'));
  await t.test('窄屏摆数区分 0 的数位，能用 0 作个位', () => digitCardGroups(browser, 320, '049'));
  await t.test('摆偶数仅在追问突出个位条件并保留注音', async () => {
    await browser.seed('arrangement:param-v1:even-numbers:0-7-8', 320);
    const expected = ['两位数', '只能用一次', '个位必须是偶数'];
    assert.deepEqual(await questionKeywords(browser, 'p.question'), []);
    await click(browser, '[data-action="request-review"]');
    const scene = '.seat-scene p.question';
    assert.deepEqual(await questionKeywords(browser, scene), expected);
    assert.ok(await browser.evaluate(() => [...document.querySelectorAll('.seat-scene .question-keyword rt')]
      .some(node => node.textContent === 'ǒu')));
    assert.equal((await pageState(browser)).overflow, false);
    await click(browser, '[data-action="return-from-help"]');
    await until(browser, state => state.original, '没有从提示回到正题');
    assert.deepEqual(await questionKeywords(browser, 'p.question'), []);
  });
  await t.test('双周期发旗用编号图示范间隔，提示和刷新后画出完整排队图', () => periodFlags(browser));
  await t.test('两端插旗的线在端点处结束，由两段小例子回到原题', () => closedFlagRoad(browser));
  await t.test('珠子移出和移入用两个盒子与方向箭头表示', () => boxTransfer(browser));
  await t.test('按追问顺序给外轮廓和内部线段分别编号', () => numberedSegments(browser));
  await t.test('拼正方形的提示图只标出外侧四个直角', () => outerRightAngles(browser));
  await t.test('装盒和购物追问按整份交替染色，余数直接接在后面', () => coloredPortions(browser));
  await t.test('桌位提示用放大的空心点线圆，窄屏也能按桌数座位', () => emptySeatCircles(browser));
  await t.test('积木装盒提示明确区分每盒 5 块和一共 7 盒', () => packBlocksReview(browser));
  await t.test('取石子提示才圈整组，刷新和结果页保留组外石子', () => stoneGroups(browser));
  await t.test('排队图标出每段分钟数和累计时间，可用按钮和键盘翻遍六种排法', () => queueComparison(browser));
  await t.test('错标签先展示盒子，再分两支，提示后才显示实际内容', () => labelBranches(browser));
  await t.test('钟针原题直接选钟面图并按原值判分', () => clockPictures(browser));
  await t.test('原路返回的追问可点选高亮路段，换方向和窄屏时图示仍对应选项', () => routeSegmentPictures(browser));
  await t.test('校园图去掉表头，带注音和无注音的地点沿中线对齐', () => campusMapAlignment(browser));
  await t.test('读钟面追问随长短针切换色带，并标出余下的小格', () => clockReadingProgress(browser));
  await t.test('倒推时刻用钟面显示到达时间，重答后画出跨整点的两段', () => departureClock(browser));
  await t.test('倒推第三问可用鼠标和触屏拨长针，跨整点实时累计并恢复拨针位置', () => departureClockRewind(browser));
  await t.test('找规律第二问用带问号的横括号连接相邻数点', () => sequenceNeighborGap(browser));
  await t.test('数学书架和长度专项保留独立草稿、追问和换题复测', () => focusedLength(browser));
  await t.test('窄屏可按板块混练、按具体问法续答', () => focusedCatalog(browser));
  await t.test('六个真题考法各自只在所属题型下提供入口', () => examPracticeMenu(browser));
  await t.test('专项菜单下能编除法题、分步做算式、继续数位练习', () => focusedSkills(browser));
  await t.test('全题库综合入口继续支持竖式、列式、配对和纸笔作图', () => examPractice(browser));
  await t.test('旧版综合进度备份后按完整题库续练，保留当前题和草稿', () => examMigration(browser));
  await t.test('看图列式完整显示运算符下拉文字并恢复所选符号', () => equationOperator(browser));
});

async function randomExposure(browser) {
  await browser.seed(null, 320);
  let current = await until(browser, item => item.original && item.valid, '没有开始新的综合练习');
  const ids = [current.id];
  for (let index = 0; index < 5; index++) {
    const previous = current.id;
    await click(browser, '[data-action="defer-question"]');
    current = await until(browser, item => item.original && item.id !== previous && item.deferred?.length === index + 1,
      '跳过后没有继续出题');
    ids.push(current.id);
  }
  const randomized = ids[4];
  await click(browser, '[data-action="undo-skip"]');
  await until(browser, item => item.original && item.id === randomized, '没有恢复被跳过的随机题');
  await browser.reload();
  await until(browser, item => item.original && item.id === randomized && item.valid, '刷新后没有保留随机题');
  const events = await browser.evaluate(key => navigator.locks.request(key, { mode: 'shared' }, () =>
    JSON.parse(localStorage.getItem(key)).data.practiceJournal.events), key);
  const exposures = events.filter(event => event.action === 'question');
  assert.deepEqual(exposures.map(event => event.question), ids);
  assert.deepEqual(exposures.filter(event => event.details.random).map(event => event.question), [randomized]);
  assert.equal(events.filter(event => event.action === 'answer').length, 0);
}

async function skipReviewRetests(browser) {
  const id = 'ruler:param-v1:offset-mark:3-9';
  await browser.seed(id, 914, [], { covered: true });
  await submit(browser, ['0'], true);
  await until(browser, state => state.review?.current, '没有进入尺子的追问');
  await submit(browser, ['0']);
  await until(browser, state => state.walkthrough || state.title === '按提示试一次', '没有显示尺子的提示');
  while ((await pageState(browser)).walkthrough) await click(browser, '#seat-confirm');
  await until(browser, state => state.title === '按提示试一次', '没有进入提示重答');
  await submit(browser, ['6']);
  await until(browser, state => state.review?.coaching?.result?.correct, '尺子提示重答没有完成');
  await click(browser, '#seat-confirm');
  let current = await until(browser, state => state.original && state.title === '换题复测', '没有进入尺子的换题复测');
  const types = new Set();
  for (let index = 0; index < 12; index++) {
    const previous = current.id;
    types.add(bank.getQuestion(previous).typeId);
    await click(browser, '[data-action="defer-question"]');
    current = await until(browser, state => state.original && state.id !== previous && state.deferred?.length === index + 1,
      '跳过后没有继续出题');
    assert.equal(current.confirmed, 1);
    if (index === 5) {
      await browser.reload();
      const restored = await until(browser, state => state.original && state.id === current.id, '刷新后没有恢复到跳过后的题');
      assert.deepEqual(restored.deferred, current.deferred);
      assert.equal(restored.valid, true);
    }
  }
  assert.ok(types.size >= 9, `连续跳过后只出现 ${types.size} 个题型`);
}

async function equationOperator(browser) {
  const id = 'array:param-v1:write-array-expression:4-5';
  for (const width of [688, 320]) {
    await browser.seed(id, width);
    const read = () => browser.evaluate(() => {
      const select = document.querySelector('#adaptive-answer-form .exam-equation select');
      const probe = select.cloneNode(true);
      Object.assign(probe.style, {
        position: 'absolute', visibility: 'hidden',
        inlineSize: 'max-content', minInlineSize: '0', maxInlineSize: 'none'
      });
      select.after(probe);
      const fitsLabel = select.getBoundingClientRect().width + 1 >= probe.getBoundingClientRect().width;
      probe.remove();
      return {
        placeholder: select.options[0].text,
        value: select.value,
        fitsLabel,
        fitsPage: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const empty = await read();
    assert.equal(empty.placeholder, '选符号');
    assert.equal(empty.value, '');
    assert.ok(empty.fitsLabel, `${width}px 下运算符控件截断了占位文字`);
    assert.ok(empty.fitsPage);
    await browser.evaluate(() => {
      const select = document.querySelector('#adaptive-answer-form .exam-equation select');
      select.value = '×';
      select.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await browser.reload();
    await until(browser, state => state.id === id && state.original, '刷新未恢复列式题');
    assert.deepEqual(await read(), { ...empty, value: '×' });
    await submit(browser, ['5', '4', '20', '×'], true);
    await until(browser, state => state.original && state.id !== id && state.confirmed === 1, '列式题未按正确符号判分');
  }
}

async function examMigration(browser) {
  const id = 'order:param-v1:grouped-subtract:7-7-1';
  const queued = 'optimization:param-v1:queue-order:1-5-10-2';
  const answer = String(bank.getQuestion(id).fields[0].expected);
  const answers = { [id]: [answer, ''], [queued]: ['5'] };
  await browser.seed(id, 960, [queued], { version: '1.3', answers, preserveQueue: true });
  const resumed = await until(browser, state => state.original && state.id === id && state.valid, '旧综合题未恢复');
  assert.deepEqual(resumed.currentAnswers[id], [answer, '']);
  assert.deepEqual(resumed.currentAnswers[queued], ['5']);
  const stored = await browser.evaluate(key => navigator.locks.request(key, { mode: 'shared' }, () => {
    const original = JSON.parse(localStorage.getItem(`${key}:backup:1.3`));
    const current = JSON.parse(localStorage.getItem(key));
    return { previousVersion: original.bankVersion, originalQueue: original.data.draft.questionIds,
      version: current.bankVersion, exam: current.data.draft.adaptive.exam, newQueue: current.data.draft.questionIds };
  }), key);
  assert.deepEqual(stored.originalQueue, [id, queued]);
  assert.equal(stored.previousVersion, '1.3');
  assert.equal(stored.version, bank.bankVersion);
  assert.equal(stored.exam, undefined);
  assert.ok(stored.newQueue.slice(1).length > 0);
  assert.ok(stored.newQueue.slice(1).includes(queued));
  await browser.reload();
  await until(browser, state => state.id === id && state.currentAnswers[id][0] === answer, '刷新后旧题草稿丢失');

  await browser.seed(id, 960, [queued], { exam: true, answers, preserveQueue: true });
  const exam = await until(browser, state => state.original && state.id === id && state.valid, '按真题配额的当前题未恢复');
  assert.deepEqual(exam.currentAnswers[queued], ['5']);
  const migrated = await browser.evaluate(key => navigator.locks.request(key, { mode: 'shared' }, () => {
    const current = JSON.parse(localStorage.getItem(key));
    const previous = JSON.parse(localStorage.getItem(`${key}:backup:full-bank:${current.data.draft.startedAt}`));
    return { before: previous.data.draft.adaptive.exam, after: current.data.draft.adaptive.exam,
      previousQueue: previous.data.draft.questionIds, currentQueue: current.data.draft.questionIds };
  }), key);
  assert.equal(migrated.before, true);
  assert.equal(migrated.after, undefined);
  assert.deepEqual(migrated.previousQueue, [id, queued]);
  assert.ok(migrated.currentQueue.includes(queued));
}

async function examPractice(browser) {
  await browser.seed(null, 320);
  await until(browser, state => state.original && state.valid, '完整题库的首页没有出题');
  const fixtures = [
    ['vertical', 'carry:param-v1:written-column:35-18'],
    ['representation', 'array:param-v1:write-array-expression:3-4'],
    ['view', 'view:param-v1:match-perspectives:4-2-3-4'],
    ['paper', 'angle:param-v1:paper-angle:2-1']
  ];
  for (const [slot, id] of fixtures) {
    await browser.seed(id, 320);
    const state = await until(browser, item => item.original && item.id === id, `没有进入综合题 ${slot}`);
    assert.ok(state.valid && !state.overflow, state.id);
    const question = bank.getQuestion(state.id);
    const source = sources.sourceFor(question);
    assert.equal(source.slot, slot, state.id);
    const values = question.fields.map(field => String(field.expected));
    if (question.exam) {
      const layouts = {
        vertical: '.exam-vertical', 'array-expression': '.exam-equation', perspectives: '.exam-match',
        'paper-segment': '.fields', 'paper-angle': '.fields'
      };
      const selector = layouts[question.exam.kind];
      assert.ok(selector, question.exam.kind);
      const fits = await browser.evaluate(selector => {
        const target = document.querySelector(selector);
        if (!target) return false;
        const bounds = target.getBoundingClientRect();
        return bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth + 1;
      }, selector);
      assert.ok(fits, state.id);
    }
    if (slot === 'view') {
      await click(browser, '.question-name-trigger');
      assert.equal(await browser.evaluate(() => document.querySelector('#question-name-tip').hidden), false);
      assert.match(await browser.evaluate(() => {
        const source = document.querySelector('#question-name-tip .exam-question-source').cloneNode(true);
        source.querySelectorAll('rt, rp').forEach(note => note.remove());
        return source.textContent;
      }), /荔湾.*14/);
    }
    if (slot === 'paper') {
      assert.equal(await browser.evaluate(() => document.querySelector('.exam-paper-guide')), null, '答案提交前不展示纸笔参考图');
    }
    if (slot === 'vertical' || slot === 'view') {
      await browser.evaluate(value => {
        const input = document.querySelector('#adaptive-answer-form [data-answer="0"]');
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, values[0]);
      await browser.reload();
      const restored = await until(browser, item => item.id === question.id && item.original, '未恢复真题变式草稿');
      assert.equal(restored.currentAnswers[question.id][0], values[0]);
      assert.equal(await browser.evaluate(() => document.querySelector('#adaptive-answer-form [data-answer="0"]').value), values[0]);
    }
    await submit(browser, values, true);
    if (slot === 'paper') {
      await waitFor(() => browser.evaluate(() => document.querySelector('.exam-paper-guide')?.open), '答对后没有展开参考图');
      assert.equal(await browser.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      await click(browser, '[data-action="continue-after-paper"]');
    }
    const completed = await until(browser, item => item.original && item.id !== id, '真题变式作答后未继续');
    assert.equal(completed.confirmed, 1);
  }
}

async function verticalCalculations(browser) {
  for (const [id, width, first, operator, second] of [
    ['carry:param-v1:over-ten:12-29', 816, '12', '＋', '29'],
    ['borrow:param-v1:one-digit:100-9', 320, '100', '−', '9'],
    ['carry:param-v1:one-digit:98-2', 320, '98', '＋', '2']
  ]) {
    await browser.seed(id, width);
    await click(browser, '[data-action="request-review"]');
    const read = () => browser.evaluate(() => {
      const figure = document.querySelector('.seat-scene .review-vertical-calculation');
      if (!figure) return null;
      const numbers = [...figure.querySelectorAll('.vertical-calculation-number')];
      const sign = figure.querySelector('.vertical-calculation-operator');
      const top = numbers[0].getBoundingClientRect();
      const bottom = numbers[1].getBoundingClientRect();
      return {
        rows: [...figure.children].map(row => row.textContent),
        aligned: Math.abs(top.right - bottom.right) < 1,
        signAhead: sign.getBoundingClientRect().right < Math.min(top.left, bottom.left),
        rule: getComputedStyle(numbers[1].parentElement).borderBottomWidth,
        fits: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const layout = { rows: [first, operator + second], aligned: true, signAhead: true, rule: '2px', fits: true };
    assert.deepEqual(await waitFor(read, '没有显示纸笔竖式'), layout);
    await browser.reload();
    assert.deepEqual(await waitFor(read, '刷新后没有恢复纸笔竖式'), layout);
  }
}

async function alignedMixedFields(browser) {
  const read = () => browser.evaluate(() => {
    const fields = document.querySelector('#adaptive-answer-form > .fields');
    const { top: optionTop, bottom: optionBottom } = fields.querySelector('.option').getBoundingClientRect();
    const { top: inputTop, bottom: inputBottom } = fields.querySelector('.numeric input').getBoundingClientRect();
    return {
      topGap: optionTop - inputTop,
      bottomGap: optionBottom - inputBottom,
      sameRow: fields.querySelector('.numeric').getBoundingClientRect().left > fields.querySelector('fieldset').getBoundingClientRect().left,
      fits: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const subtraction = 'order:param-v1:grouped-subtract:7-7-1';
  for (const id of [subtraction, 'order:param-v1:grouped-add:5-4-2']) {
    await browser.seed(id, 816);
    const row = await read();
    assert.ok(row.sameRow && row.fits, '桌面端应并排显示算式选项和数字框');
    assert.ok(Math.abs(row.topGap) <= 1 && Math.abs(row.bottomGap) <= 1,
      `同一行的控件边缘应对齐，实际相差 ${row.topGap}px 和 ${row.bottomGap}px`);
  }
  await browser.seed(subtraction, 320);
  const narrow = await read();
  assert.ok(narrow.fits && !narrow.sameRow && narrow.bottomGap < 0, '窄屏的数字框应完整换到下一行');
}

async function questionNameTip(browser) {
  const seats = 'enough:seat-v1:compare:6-2-5-0-9';
  const angle = 'angle/paper-angle';
  const trigger = '.question-name-trigger';
  const read = () => browser.evaluate(() => {
    const button = document.querySelector('.question-name-trigger');
    const tip = document.getElementById(button.getAttribute('aria-controls'));
    const label = tip.querySelector('.question-name-text').cloneNode(true);
    label.querySelectorAll('rt,rp').forEach(item => item.remove());
    const anchor = innerWidth > 840 ? button : button.closest('.assessment-view-header');
    const anchorBounds = anchor.getBoundingClientRect();
    const popup = tip.getBoundingClientRect();
    const placement = innerWidth > 840 ? anchorBounds.right <= popup.left + 1 : anchorBounds.bottom <= popup.top;
    return { hidden: tip.hidden, expanded: button.getAttribute('aria-expanded'), name: label.textContent,
      placement, fits: popup.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  const layout = () => browser.evaluate(() => [...document.querySelectorAll(
    '.assessment-view-header, .assessment-question-actions, .card > .question, #adaptive-answer-form'
  )].map(element => element.getBoundingClientRect().toJSON()));
  await browser.seed(seats, 914);
  const desktop = await layout();
  await click(browser, trigger);
  assert.deepEqual(await read(), { hidden: false, expanded: 'true', name: '看图判断座位够不够', placement: true, fits: true });
  assert.deepEqual(await layout(), desktop);
  await browser.seed(seats, 320);
  assert.equal((await read()).hidden, true);
  const narrow = await layout();
  await browser.evaluate(selector => document.querySelector(selector).focus(), trigger);
  await browser.press('Enter', 'Enter', 13);
  assert.deepEqual(await read(), { hidden: false, expanded: 'true', name: '看图判断座位够不够', placement: true, fits: true });
  assert.deepEqual(await layout(), narrow);
  assert.deepEqual(await browser.evaluate(() => {
    const reference = document.querySelector('#question-name-tip .exam-question-source li')?.cloneNode(true);
    reference?.querySelectorAll('rt,rp').forEach(item => item.remove());
    return { reference: reference?.textContent, count: document.querySelectorAll('.exam-question-source').length };
  }), { reference: '广州花都卷 · 第24题 · 第 5 页', count: 1 });
  await browser.press('Escape', 'Escape', 27);
  assert.equal((await read()).hidden, true);
  await click(browser, trigger);
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未打开专项菜单');
  await expandPracticeType(browser, '测量与图形', 'angle');
  await click(browser, `[href="#practice/${angle}"]`);
  const next = await untilPractice(browser, angle, state => state.original, '没有进入画角专项');
  assert.equal((await read()).hidden, true);
  await click(browser, trigger);
  assert.deepEqual(await read(), { hidden: false, expanded: 'true', name: '以给出的关系在纸上画角', placement: true, fits: true });
  await browser.reload();
  const restored = await untilPractice(browser, angle, state => state.original && state.id === next.id, '没有恢复当前题');
  assert.equal(restored.valid, true);
  assert.equal((await read()).hidden, true);
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未返回专项菜单');
  await click(browser, '.actions > a[href="#"]');
  await until(browser, state => state.original && state.id === seats, '未返回原来的座位题');
}

async function deferredPractice(browser) {
  const first = 'order:param-v1:grouped-subtract:7-7-1';
  const next = 'minimum-needed:param-v1:add-capacity:5-2-7-1';
  const answer = String(bank.getQuestion(first).fields[0].expected);
  const skip = '[data-action="defer-question"]';
  const back = '[data-action="undo-skip"]';
  await browser.seed(first, 320, [next], { preserveQueue: true });
  assert.equal(await browser.evaluate(selector => document.querySelector(selector)?.textContent ?? null, back), null);
  const labels = () => browser.evaluate(() => {
    const text = element => {
      const copy = element.cloneNode(true);
      copy.querySelectorAll('rt,rp').forEach(child => child.remove());
      return copy.textContent.trim();
    };
    return [...document.querySelectorAll('#assessment button')].filter(button => !button.hidden).map(text);
  });
  const originalActions = await labels();
  assert.ok(originalActions.includes('提示') && originalActions.includes('暂时跳过'));
  assert.ok(!originalActions.some(label => /我不会|补做跳过的题/.test(label)));
  await browser.evaluate(value => {
    const choice = [...document.querySelectorAll('#adaptive-answer-form input[type="radio"]')].find(input => input.value === value);
    choice.click();
  }, answer);
  const buttonAtTop = await browser.evaluate(selector => {
    const button = document.querySelector(selector);
    const title = button.closest('.assessment-view-header').querySelector('h2');
    button.focus();
    return button.getBoundingClientRect().left > title.getBoundingClientRect().right;
  }, skip);
  assert.ok(buttonAtTop);
  await browser.press('Enter', 'Enter', 13);
  const skipped = await until(browser, state => state.id !== first && state.original && state.deferred?.length === 1, '跳过后未进入下一题');
  assert.equal(skipped.id, next);
  const skippedActions = await labels();
  assert.ok(skippedActions.includes('回到上一题') && skippedActions.includes('暂时跳过'));
  assert.ok(!skippedActions.some(label => /补做跳过的题/.test(label)));
  const nextDraft = model.emptyAnswers(bank.getQuestion(next));
  nextDraft[0] = '5';
  assert.equal(skipped.confirmed, 0);
  assert.deepEqual(skipped.currentAnswers[first], [answer, '']);
  assert.equal(skipped.overflow, false);
  await browser.evaluate(() => {
    const input = document.querySelector('#adaptive-answer-form input');
    input.value = '5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await browser.reload();
  const restored = await until(browser, state => state.id === next && state.deferred?.[0] === first, '刷新后跳过记录丢失');
  assert.equal(restored.confirmed, 0);
  assert.equal(restored.valid, true);
  assert.deepEqual(restored.currentAnswers[first], [answer, '']);
  const card = await browser.evaluate(selector => ({
    canSkip: Boolean(document.querySelector(selector)),
    answer: document.querySelector('#adaptive-answer-form input').value,
    actions: [...document.querySelectorAll('#adaptive-answer-form .actions button')].map(button => button.type)
  }), skip);
  assert.deepEqual(card, { canSkip: true, answer: '5', actions: ['submit', 'button'] });
  const navigation = await browser.evaluate(({ skip, back }) => {
    const previous = document.querySelector(back);
    const forward = document.querySelector(skip);
    const left = previous.getBoundingClientRect();
    const right = forward.getBoundingClientRect();
    previous.focus();
    return { placed: left.right < right.left && left.top === right.top, focused: document.activeElement === previous,
      fits: document.documentElement.scrollWidth <= innerWidth };
  }, { skip, back });
  assert.deepEqual(navigation, { placed: true, focused: true, fits: true });
  await browser.press('Enter', 'Enter', 13);
  const returned = await until(browser, state => state.id === first && !state.deferred, '没有回到刚跳过的题');
  assert.equal(returned.confirmed, 0);
  assert.equal(returned.valid, true);
  assert.deepEqual(returned.currentAnswers[next], nextDraft);
  assert.equal(await browser.evaluate(() => document.querySelector('#adaptive-answer-form input:checked')?.value), answer);
  assert.equal(await browser.evaluate(selector => document.querySelector(selector)?.textContent ?? null, back), null);
  await browser.reload();
  await browser.evaluate(value => {
    const input = document.querySelector('#adaptive-answer-form input[type="text"]');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#adaptive-answer-form button[type="submit"]').click();
  }, String(bank.getQuestion(first).fields[1].expected));
  await until(browser, state => state.id === next && state.confirmed === 1, '完成上一题后没有继续答下一题');
  assert.equal(await browser.evaluate(() => document.querySelector('#adaptive-answer-form input').value), '5');
  const actions = ['question', 'skip', 'undoSkip', 'answer'];
  assert.deepEqual((await practiceEvents(browser, first, actions)).map(item => item.action), actions);
  assert.deepEqual((await practiceEvents(browser, next, actions)).map(item => item.action), ['question']);
}

async function returnFromHelp(browser) {
  const id = 'classification:param-v1:choose-rule:0-3-3';
  const back = '[data-action="return-from-help"]';
  await browser.seed(id, 320);
  await click(browser, '#adaptive-answer-form input[value="形状"]');
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.trigger === 'help' && state.review.current, '没有进入主动求助追问');
  await browser.reload();
  await until(browser, state => state.review?.current, '刷新后未恢复追问');
  assert.equal(await browser.evaluate(selector => {
    const button = document.querySelector(selector);
    const confirm = document.querySelector('#seat-confirm').getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    button.focus();
    return !button.hidden && rect.left >= confirm.right && rect.top === confirm.top && rect.right <= innerWidth;
  }, back), true);
  await browser.press('Enter', 'Enter', 13);
  const returned = await until(browser, state => state.original && state.id === id, '没有回到原题');
  assert.deepEqual(returned.currentAnswers[id], ['形状']);
  assert.equal(returned.review, null);
  assert.deepEqual(returned.history, []);
  assert.equal(returned.valid, true);
  await browser.reload();
  assert.equal(await browser.evaluate(() => document.querySelector('#adaptive-answer-form input:checked')?.value), '形状');
  const actions = ['question', 'help', 'reviewStart', 'return', 'answer'];
  const beforeSubmit = await practiceEvents(browser, id, actions);
  assert.deepEqual(beforeSubmit.map(item => item.action), ['question', 'help', 'reviewStart', 'return']);
  assert.equal(beforeSubmit[2].details.trigger, 'help');
  await submit(browser, ['颜色'], true);
  await until(browser, state => state.original && state.id !== id, '提交正确答案后没有继续练习');
  const afterSubmit = await practiceEvents(browser, id, actions);
  assert.deepEqual(afterSubmit.map(item => item.action), actions);
  assert.equal(afterSubmit.at(-1).details.correct, true);
  await browser.seed(id, 814);
  await submit(browser, ['形状'], true);
  await until(browser, state => state.review?.current, '没有进入错答追问');
  assert.equal(await browser.evaluate(selector => document.querySelector(selector).hidden, back), true);
}

async function queueComparison(browser) {
  const id = 'optimization:param-v1:queue-order:1-5-10-2';
  const previous = '.review-queue-pager button:first-child';
  const next = '.review-queue-pager button:last-child';
  const read = () => browser.evaluate(() => {
    const diagram = document.querySelector('.review-queue');
    const charts = [...diagram.querySelectorAll('.review-queue-chart')];
    return {
      hasDropdown: Boolean(diagram.querySelector('select')),
      position: diagram.querySelector('.review-queue-position').textContent,
      sequences: charts.map(chart => chart.querySelector('.review-queue-sequence').innerText),
      rows: charts.map(chart => [...chart.querySelectorAll('.review-queue-track')].map(track =>
        [...track.children].map(segment => segment.dataset.phase))),
      segments: charts.map(chart => [...chart.querySelectorAll('.review-queue-track')].map(track =>
        [...track.children].map(segment => Number(segment.textContent)))),
      finishes: charts.map(chart => [...chart.querySelectorAll('.review-queue-finish')].map(value => Number(value.textContent))),
      aligned: charts.every(chart => {
        const origins = [...chart.querySelectorAll('.review-queue-track')].map(track => track.getBoundingClientRect().left);
        return Math.max(...origins) - Math.min(...origins) <= 1;
      }),
      totals: charts.map(chart => chart.querySelector('.review-queue-total').innerText),
      visible: charts.some(chart => chart.querySelector('.review-queue-total').getClientRects().length),
      fits: diagram.scrollWidth <= diagram.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const screenshotQuestion = 'optimization:param-v1:queue-order:4-6-12-1';
  await browser.seed(screenshotQuestion, 816);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'short-first', '截图例题未进入第一问');
  assert.ok(await browser.evaluate(() => document.querySelectorAll('.seat-scene .review-queue-chart').length === 2),
    '第一问应直接画原排法和对照排法的叠加线段图');
  const firstQuestion = await read();
  assert.deepEqual(firstQuestion.segments[0], [[6], [6, 12], [6, 12, 4]]);
  assert.deepEqual(firstQuestion.finishes[0], [6, 18, 22]);
  assert.ok(firstQuestion.fits && !firstQuestion.hasDropdown && !firstQuestion.visible);
  const firstPrompt = await browser.evaluate(() => {
    const slide = document.querySelector('.seat-slide:last-child').cloneNode(true);
    slide.querySelectorAll('rt, rp').forEach(node => node.remove());
    return {
      prompt: slide.querySelector('.question').textContent.trim(),
      options: [...slide.querySelectorAll('.options .option')].map(option => option.textContent.trim()).sort(),
      highlighted: Boolean(document.querySelector('.review-queue[data-count-first-wait]'))
    };
  });
  assert.equal(firstPrompt.prompt, '第 1 人用机器的这 6 分钟，有几个人在等？');
  assert.deepEqual(firstPrompt.options, ['0 人', '1 人', '2 人']);
  assert.ok(firstPrompt.highlighted);
  await click(browser, '.seat-slide:last-child input[value="第二位"]');
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'short-first', '未恢复第一问');
  assert.deepEqual(await read(), firstQuestion);
  assert.equal(await browser.evaluate(() => document.querySelector('.seat-slide:last-child input:checked')?.value), '第二位');
  await submit(browser, ['第一位']);
  await until(browser, state => state.review?.current?.stepId === 'choose-shortest', '数对 2 人后未进入下一问');
  assert.equal(await browser.evaluate(() => Boolean(document.querySelector('.review-queue[data-count-first-wait]'))), false);

  await browser.seed(id, 320);
  await submit(browser, ['1'], true);
  await until(browser, state => state.review?.current?.stepId === 'short-first', '没有进入排队追问');
  assert.deepEqual((await read()).segments[0], [[10], [10, 1], [10, 1, 5]]);
  await click(browser, next);
  assert.equal((await read()).position, '5 / 6');
  await submit(browser, ['第二位']);
  await until(browser, state => state.walkthrough, '排队答错后没有进入图解');
  const comparison = await read();
  assert.equal(comparison.hasDropdown, false);
  assert.equal(comparison.position, '5 / 6');
  await click(browser, previous);
  const originalComparison = await read();
  assert.deepEqual(originalComparison.sequences, ['10 → 1 → 5 分钟', '1 → 5 → 10 分钟']);
  assert.deepEqual(comparison.segments[0], [[10], [10, 1], [10, 1, 5]]);
  assert.deepEqual(comparison.finishes[0], [10, 11, 16]);
  assert.equal(comparison.aligned, true);
  assert.deepEqual(comparison.rows, [
    [['working'], ['waiting', 'working'], ['waiting', 'waiting', 'working']],
    [['working'], ['waiting', 'working'], ['waiting', 'waiting', 'working']]
  ]);
  assert.equal(comparison.visible, false);
  assert.equal(comparison.fits, true);
  const orders = new Set();
  for (const page of [5, 6, 1, 2, 3, 4]) {
    await click(browser, next);
    const { position, sequences, segments, finishes } = await read();
    assert.equal(position, `${page} / 6`);
    assert.equal(sequences[0], comparison.sequences[0]);
    const durations = sequences[1].match(/\d+/g).map(Number);
    assert.deepEqual(segments[1], durations.map((_, index) => durations.slice(0, index + 1)));
    assert.deepEqual(finishes[1], segments[1].map(parts => parts.reduce((sum, part) => sum + part, 0)));
    orders.add(sequences[1]);
  }
  assert.equal(orders.size, 6);
  await click(browser, previous);
  assert.equal((await read()).position, '3 / 6');
  for (let index = 0; (await pageState(browser)).walkthrough; index++) {
    assert.ok(index < 3, '排队图解没有进入提示重答');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '排队提示重答未显示');
  await browser.evaluate(selector => document.querySelector(selector).focus(), next);
  await browser.press('ArrowLeft', 'ArrowLeft', 37);
  assert.equal((await read()).position, '2 / 6');
  await browser.press('Enter', 'Enter', 13);
  assert.equal((await read()).position, '3 / 6');
  assert.equal(await browser.evaluate(selector => document.activeElement.matches(selector), next), true);
  assert.equal((await pageState(browser)).title, '按提示试一次');
  for (let index = 0; index < 3; index++) await click(browser, next);
  assert.equal((await read()).position, '6 / 6');
  await submit(browser, ['7']);
  await until(browser, state => state.review?.coaching?.result?.correct, '排队题的正确等待总数没有通过');
  const result = await read();
  assert.equal(result.visible, true);
  assert.match(result.totals[0], /0 ＋ 10 ＋ 11 ＝ 21/);
  assert.match(result.totals[1], /0 ＋ 5 ＋ 6 ＝ 11/);
  await click(browser, next);
  await click(browser, previous);
  assert.equal((await read()).position, '6 / 6');
  await browser.reload();
  await until(browser, state => state.review?.coaching?.result?.correct, '刷新后未恢复排队重答结果');
  assert.match((await read()).totals[1], /0 ＋ 1 ＋ 6 ＝ 7/);
}

test('错标签二叉树从选中的盒子连到两张分支卡片中心', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t);
  for (const [rotation, width] of [[0, 914], [1, 320], [2, 320]]) {
    await browser.seed(`logic-deduction:param-v1:incorrect-labels:${rotation}-1`, width);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'exclude-label', '没有进入排除混合的追问');
    await submit(browser, ['只有一种']);
    await until(browser, state => state.review?.current?.stepId === 'single-pick-meaning', '没有出现两条分支');
    const alignment = () => browser.evaluate(() => {
      const box = document.querySelector('.review-label-box[data-source]').getBoundingClientRect();
      const root = document.querySelector('.review-label-root');
      const tree = document.querySelector('.review-label-branches');
      const middle = rect => (rect.left + rect.right) / 2;
      const near = (a, b) => Math.abs(a - b) < .15;
      const line = (element, pseudo) => {
        const style = getComputedStyle(element, pseudo);
        if (style.content === 'none') return;
        const bounds = element.getBoundingClientRect();
        const left = bounds.left + parseFloat(style.left);
        const top = bounds.top + parseFloat(style.top);
        return { left, top, right: left + parseFloat(style.width), bottom: top + parseFloat(style.height) };
      };
      const rootStem = line(root, '::before');
      const elbow = line(root, '::after');
      const parent = line(tree, '::before');
      const fork = line(tree, '::after');
      const cards = Array.from(tree.querySelectorAll('.review-label-condition'), card => card.getBoundingClientRect());
      const [left, right] = cards.map(middle);
      const source = middle(box);
      const rootBounds = root.getBoundingClientRect();
      const rootCenter = middle(rootBounds);
      const captionTop = rootBounds.top + parseFloat(getComputedStyle(root).paddingTop);
      const boxConnected = rootStem && (elbow ? near(elbow.top, box.bottom) &&
        near(elbow.left + .5, Math.min(source, rootCenter)) && near(elbow.right - .5, Math.max(source, rootCenter)) &&
        near(elbow.bottom - 1, rootStem.top) : near(rootStem.top, box.bottom) && near(source, middle(rootStem)));
      return {
        boxConnected: Boolean(boxConnected),
        rootCentered: Boolean(rootStem && rootStem.bottom <= captionTop &&
          near(middle(rootStem), rootCenter) && near(middle(parent), rootCenter)),
        forkConnected: Boolean(fork && near(fork.left + .5, left) && near(fork.right - .5, right) && near(parent.bottom, fork.bottom)),
        branchesConnected: Boolean(fork && Array.from(tree.children).every((branch, index) => {
          const leg = line(branch, '::after');
          return near(leg.top, fork.top) && near(leg.bottom, cards[index].top) && near(middle(leg), middle(cards[index]));
        })),
        fits: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const expected = { boxConnected: true, rootCentered: true, forkConnected: true, branchesConnected: true, fits: true };
    assert.deepEqual(await alignment(), expected, `${width}px，选中 ${3 - rotation} 号盒`);
    await browser.reload();
    assert.deepEqual(await alignment(), expected);
  }
});

async function labelBranches(browser) {
  const id = 'logic-deduction:param-v1:incorrect-labels:1-1';
  const read = () => browser.evaluate(() => {
    const boxes = document.querySelector('.review-label-boxes');
    const plain = element => {
      const copy = element.cloneNode(true);
      copy.querySelectorAll('rt,rp').forEach(node => node.remove());
      return copy.textContent.trim();
    };
    return {
      stage: boxes.dataset.labelStage,
      labels: [...boxes.querySelectorAll('.review-label-tag')].map(plain),
      branches: [...boxes.querySelectorAll('.review-label-condition > span:last-child')].map(plain),
      results: [...boxes.querySelectorAll('.review-label-result')].map(list => [...list.querySelectorAll('li > span:last-child')].map(plain)),
      fits: boxes.scrollWidth <= boxes.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  await browser.seed(id, 320);
  assert.deepEqual(await read(), { stage: 'labels', labels: ['梨', '混合', '苹果'], branches: [], results: [], fits: true });
  await submit(browser, ['1 号盒'], true);
  await until(browser, state => state.review?.current?.stepId === 'exclude-label', '没有进入排除混合的追问');
  assert.equal((await read()).stage, 'labels');
  await submit(browser, ['只有一种']);
  await until(browser, state => state.review?.current?.stepId === 'single-pick-meaning', '未进入摸出一种物品的追问');
  assert.deepEqual(await read(), { stage: 'outcomes', labels: ['梨', '混合', '苹果'],
    branches: ['摸到苹果', '摸到梨'], results: [], fits: true });
  await submit(browser, ['全是梨']);
  await until(browser, state => state.walkthrough, '错标签错答后没有提示图解');
  const explained = { stage: 'explained', labels: ['梨', '混合', '苹果'], branches: ['摸到苹果', '摸到梨'],
    results: [['混合', '全是苹果', '全是梨'], ['全是苹果', '全是梨', '混合']], fits: true };
  assert.deepEqual(await read(), explained);
  await browser.reload();
  await until(browser, state => state.walkthrough, '刷新后未恢复错标签推理');
  assert.deepEqual(await read(), explained);
}

async function blockClassification(browser) {
  const read = () => browser.evaluate(() => {
    const figure = document.querySelector('.block-classification');
    return {
      stages: [...figure.querySelectorAll('[data-classification-stage]:not([hidden])')].map(section => ({
        stage: section.dataset.classificationStage,
        groups: [...section.querySelectorAll('.classification-tray')].map(tray =>
          [...tray.children].map(block => `${block.dataset.color}-${block.dataset.shape}`)),
        top: section.getBoundingClientRect().top
      })),
      fits: figure.scrollWidth <= figure.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const red = 'red';
  const blue = 'blue';
  const blocks = (color, triangles, circles) => [
    ...Array(triangles).fill(`${color}-triangle`), ...Array(circles).fill(`${color}-circle`)
  ];
  const expectStages = (diagram, a, b, c, d, target) => {
    assert.ok(diagram.fits);
    const [mixed, colors, shapes] = diagram.stages;
    assert.deepEqual(diagram.stages.map(state => state.stage), ['mixed', 'color', 'shape']);
    assert.deepEqual(mixed.groups[0].toSorted(), [...blocks(red, a, b), ...blocks(blue, c, d)].toSorted());
    assert.notDeepEqual(mixed.groups[0], colors.groups.flat());
    assert.deepEqual(colors.groups.map(group => group.toSorted()), [blocks(red, a, b).sort(), blocks(blue, c, d).sort()]);
    assert.deepEqual(shapes.groups, target === red ? [blocks(red, a, 0), blocks(red, 0, b)] :
      [blocks(blue, c, 0), blocks(blue, 0, d)]);
  };

  const blueQuestion = 'classification:param-v1:classify-by-two-steps:5-3-7-7-0';
  await browser.seed(blueQuestion, 816);
  const initial = await read();
  expectStages(initial, 5, 3, 7, 7, blue);
  assert.equal(new Set(initial.stages.map(stage => stage.top)).size, 1, '宽屏并排展示三步');
  await browser.reload();
  assert.deepEqual((await read()).stages[0].groups, initial.stages[0].groups);
  await submit(browser, ['5', '3', '8'], true);
  await until(browser, state => state.review?.current?.stepId === 'first-filter', '未进入选择颜色的追问');
  assert.deepEqual((await read()).stages.map(state => state.stage), ['mixed', 'color']);
  await submit(browser, ['蓝色']);
  await until(browser, state => ['triangle-category', 'round-category'].includes(state.review?.current?.stepId), '未进入数形状的追问');
  expectStages(await read(), 5, 3, 7, 7, blue);

  const redQuestion = 'classification:param-v1:classify-by-two-steps:8-7-6-5-1';
  await browser.seed(redQuestion, 320);
  const narrow = await read();
  expectStages(narrow, 8, 7, 6, 5, red);
  assert.equal(new Set(narrow.stages.map(stage => stage.top)).size, 3, '窄屏依次展示三步');
  await submit(browser, ['8', '7', '15'], true);
  await until(browser, state => state.original && state.id !== redQuestion && state.confirmed === 1, '未按原题数量判分并继续');
}

async function lanternPatterns(browser) {
  const first = 'cycle-position:param-v1:middle-position:3-2-5-1';
  const read = () => browser.evaluate(() => {
    const figure = document.querySelector('.seat-scene .review-lantern-cycle');
    const rows = [...figure.querySelectorAll('.review-lantern-row')];
    return {
      rows: rows.map(row =>
        [...row.querySelectorAll('.review-lantern')].map(lantern => lantern.dataset.color ?? '?')),
      framedGroups: rows.filter(row => {
        const style = getComputedStyle(row);
        return [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth]
          .every(width => parseFloat(width) > 0);
      }).length,
      sideBySide: rows.length === 2 && rows[0].getBoundingClientRect().right < rows[1].getBoundingClientRect().left,
      size: Math.round(figure.querySelector('.review-lantern').getBoundingClientRect().width),
      grouped: figure.hasAttribute('data-grouped'),
      fullGroups: figure.querySelectorAll('[data-full-group]').length,
      more: Boolean(figure.querySelector('.review-lantern-more')),
      fits: figure.scrollWidth <= figure.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const step = id => until(browser, state => state.review?.current?.stepId === id, `没有进入灯笼追问 ${id}`);
  await browser.seed(first, 960, [], { covered: true });
  await click(browser, '[data-action="request-review"]');
  await step('lantern-next-color');
  assert.deepEqual((await read()).rows, [['绿', '红', '?']]);
  await submit(browser, ['绿']);
  await step('period-length');
  const twoCycles = await read();
  assert.deepEqual(twoCycles.rows, [['绿', '红'], ['绿', '红']]);
  assert.equal(twoCycles.fullGroups, 2);
  assert.equal(twoCycles.framedGroups, 2);
  assert.ok(twoCycles.sideBySide);
  await browser.reload();
  await step('period-length');
  assert.deepEqual(await read(), twoCycles);
  await submit(browser, ['2']);
  await step('cycle-remainder');
  const original = await read();
  assert.deepEqual(original.rows, [['绿', '红'], ['绿', '红']]);
  assert.ok(original.grouped && original.more);
  await submit(browser, ['1']);
  await step('position-boundary');
  assert.deepEqual((await read()).rows, [['绿', '红']]);
  await submit(browser, ['1']);
  await step('retry');
  await submit(browser, ['绿']);
  await until(browser, state => state.title === '换题复测' && state.id !== first, '灯笼题未安排换题复测');

  const repeated = 'cycle-position:param-v1:repeated-colors:2-4-8-3';
  await browser.seed(repeated, 320, [], { covered: true });
  await submit(browser, ['绿'], true);
  await step('lantern-next-color');
  assert.deepEqual((await read()).rows, [['蓝', '蓝', '红', '黄', '?']]);
  await submit(browser, ['蓝']);
  await step('period-length');
  const narrow = await read();
  assert.deepEqual(narrow.rows, [['蓝', '蓝', '红', '黄'], ['蓝', '蓝', '红', '黄']]);
  assert.equal(narrow.framedGroups, 2);
  assert.ok(narrow.fits && narrow.sideBySide && narrow.size >= 20);
  await submit(browser, ['4']);
  await step('cycle-remainder');
  await submit(browser, ['0']);
  await until(browser, state => state.walkthrough, '算错剩余数量后没有灯笼图解');
  const explained = await read();
  assert.equal(explained.rows.flat().length, 35);
  assert.deepEqual(explained.rows.at(-1), ['蓝', '蓝', '红']);
  assert.equal(explained.fullGroups, 8);
  assert.ok(explained.fits && explained.grouped && !explained.more);
  await browser.reload();
  await until(browser, state => state.walkthrough, '刷新后未恢复灯笼图解');
  assert.deepEqual(await read(), explained);
  for (let index = 0; (await pageState(browser)).walkthrough; index++) {
    assert.ok(index < 4, '灯笼图解未进入重答');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '灯笼题未进入提示重答');
  await submit(browser, ['红']);
  await until(browser, state => state.review?.coaching?.result?.correct, '灯笼重答未正确判分');
  await click(browser, '#seat-confirm');
  await until(browser, state => state.title === '换题复测' && state.id !== repeated, '提示后未安排灯笼复测');
}

async function periodFlags(browser) {
  const id = 'cycle-position:param-v1:meet-two-periods:4-5-36';
  const read = () => browser.evaluate(() => {
    const scene = document.querySelector('.seat-scene');
    const figure = scene.querySelector('.review-period-flags');
    const positions = [...figure.querySelectorAll('.review-flag-position')];
    const numbers = nodes => nodes.map(node => Number(node.querySelector('.review-flag-number').textContent));
    return {
      complete: figure.hasAttribute('data-complete'),
      hasTable: Boolean(scene.querySelector('table')),
      count: positions.length,
      red: numbers(positions.filter(position => position.querySelector('[data-color="red"]'))),
      blue: numbers(positions.filter(position => position.querySelector('[data-color="blue"]'))),
      both: numbers(positions.filter(position => position.querySelectorAll('.review-period-flag').length === 2)),
      fits: figure.scrollWidth <= figure.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  await browser.seed(id, 320, [], { covered: true });
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'simultaneous-patterns', '没有进入发旗追问');
  assert.deepEqual(await read(), {
    complete: false, hasTable: false, count: 36, red: [1, 5], blue: [1, 6], both: [1], fits: true
  });
  await submit(browser, ['能']);
  await until(browser, state => state.walkthrough, '没有进入发旗图解');
  const explained = {
    complete: true, hasTable: false, count: 36, red: [1, 5, 9, 13, 17, 21, 25, 29, 33],
    blue: [1, 6, 11, 16, 21, 26, 31, 36], both: [1, 21], fits: true
  };
  assert.deepEqual(await read(), explained);
  await browser.reload();
  await until(browser, state => state.walkthrough, '刷新后未恢复发旗图解');
  assert.deepEqual(await read(), explained);
  for (let index = 0; (await pageState(browser)).walkthrough; index++) {
    assert.ok(index < 3, '发旗图解没有进入提示重答');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '没有进入发旗题重答');
  await submit(browser, ['21', '2']);
  await until(browser, state => state.review?.coaching?.result?.correct, '没有按原题答案判分');
  assert.deepEqual(await read(), explained);
  await click(browser, '#seat-confirm');
  const retest = await until(browser, state => state.title === '换题复测' && state.id !== id, '没有进入发旗题换数字复测');
  assert.equal(bank.getQuestion(retest.id).form, 'meet-two-periods');
}

async function closedFlagRoad(browser) {
  const id = 'intervals:param-v1:flags-from-distance:7-9';
  const read = () => browser.evaluate(() => {
    const scene = document.querySelector('.seat-scene');
    const example = scene.querySelector('.flag-road-example');
    const original = scene.querySelector('.flag-road-actual');
    const diagram = node => {
      if (!node) return null;
      const lineElement = node.querySelector('.flag-road-line');
      const line = lineElement.getBoundingClientRect();
      const points = [...node.querySelectorAll('.flag-road-point')];
      const center = point => {
        const box = point.getBoundingClientRect();
        return (box.left + box.right) / 2;
      };
      const omitted = node.querySelector('.flag-road-omitted');
      const gap = omitted?.getBoundingClientRect();
      const left = omitted?.previousElementSibling?.getBoundingClientRect();
      const right = omitted?.nextElementSibling?.getBoundingClientRect();
      return {
        ends: [center(points[0]) - line.left, line.right - center(points.at(-1))],
        marks: points.length,
        segments: node.querySelectorAll('.flag-road-segment').length,
        labels: [...node.querySelectorAll('.flag-road-distance')].map(item => item.textContent),
        numbered: node.querySelectorAll('.flag-road-segment-label').length,
        highlighted: node.querySelectorAll('.flag-road-point[data-highlight]').length,
        omission: omitted && {
          text: omitted.textContent,
          open: Boolean(left && right &&
            getComputedStyle(lineElement).backgroundColor === 'rgba(0, 0, 0, 0)' &&
            left.left === line.left && right.right === line.right &&
            right.left - left.right >= 20 && left.right <= gap.left && gap.right <= right.left &&
            Math.abs((gap.top + gap.bottom) / 2 - (line.top + line.bottom) / 2) <= 4)
        }
      };
    };
    return { example: diagram(example), original: diagram(original), hint: Boolean(example?.querySelector('[role="status"]')),
      fits: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  await browser.seed(id, 320, [], { covered: true });
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'flag-example-segments', '未从小例子开始求段数');
  const initial = await read();
  assert.equal(initial.original, null);
  assert.equal(initial.hint, false);
  assert.ok(initial.fits);
  assert.deepEqual(initial.example, {
    ends: [0, 0], marks: 3, segments: 2, labels: ['0', '1', '2 米'], numbered: 0, highlighted: 0, omission: null
  });
  await submit(browser, ['3']);
  await until(browser, state => state.review?.current?.stepId === 'flag-example-segments' && state.review.attempts.length === 1,
    '小例子段数答错后应留在这一问');
  assert.equal((await read()).hint, true);
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'flag-example-segments', '刷新后未恢复小例子');
  assert.equal((await read()).hint, true);
  await submit(browser, ['2']);
  await until(browser, state => state.review?.current?.stepId === 'flag-example-flags', '未进入数旗位');
  const flags = await read();
  assert.deepEqual(flags.example, { ...initial.example, numbered: 2, highlighted: 3 });
  assert.equal(flags.original, null);
  await submit(browser, ['2']);
  await until(browser, state => state.review?.current?.stepId === 'flag-example-flags' && state.review.attempts.length === 3,
    '旗数答错后应留在小例子');
  assert.equal((await read()).hint, true);
  await submit(browser, ['3']);
  await until(browser, state => state.review?.current?.stepId === 'interval-count', '小例子答对后未换回原路段');
  const before = await read();
  assert.equal(before.example, null);
  assert.deepEqual(before.original.ends, [0, 0]);
  assert.deepEqual(before.original.labels, ['0', '9', '63 米']);
  assert.equal(before.original.marks, 3);
  assert.deepEqual(before.original.omission, { text: '…', open: true }, '省略号应在两端对齐的线段断口中间');

  await submit(browser, ['7']);
  await until(browser, state => state.review?.current?.stepId === 'count-ends', '未从原题段数进入端点追问');
  const expanded = await read();
  assert.equal(expanded.original.marks, 8);
  assert.equal(expanded.original.segments, 7);
  assert.equal(expanded.original.highlighted, 2);
  assert.equal(expanded.original.omission, null);
  assert.deepEqual(expanded.original.ends, [0, 0]);
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'count-ends', '刷新后未恢复原题端点追问');
  assert.deepEqual(await read(), expanded);
  await submit(browser, ['2']);
  await until(browser, state => state.review?.current?.stepId === 'retry', '未进入原题重答');
  assert.equal((await read()).original.highlighted, 0);
  await submit(browser, ['8']);
  const retest = await until(browser, state => state.title === '换题复测' && state.id !== id, '未进入两端插旗的换数字复测');
  assert.equal(bank.getQuestion(retest.id).form, 'flags-from-distance');
}

async function boxTransfer(browser) {
  const id = 'state-tracking:param-v1:transfer-containers:15-21-11-1';
  const read = () => browser.evaluate(() => {
    const figure = document.querySelector('.review-box-transfer');
    return {
      from: figure.querySelector('.review-transfer-arrow').dataset.from,
      rows: [...figure.querySelectorAll('.review-transfer-row')].map(row =>
        [...row.querySelectorAll('.review-transfer-tray')].map(tray => [
          tray.children.length, tray.querySelectorAll('[data-moving]').length
        ])),
      fits: figure.scrollWidth <= figure.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  await browser.seed(id, 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'transfer-direction', '未进入珠子转移追问');
  assert.deepEqual(await read(), { from: '1', rows: [[[15, 0], [21, 11]]], fits: true });
  await submit(browser, ['甲盒']);
  await until(browser, state => state.walkthrough, '未显示珠子移完后的图解');
  const after = { from: '1', rows: [[[15, 0], [21, 11]], [[26, 11], [10, 0]]], fits: true };
  assert.deepEqual(await read(), after);
  await browser.reload();
  await until(browser, state => state.walkthrough, '刷新后没有恢复珠子移动结果');
  assert.deepEqual(await read(), after);

  await browser.seed('state-tracking:param-v1:transfer-containers:15-21-11-0', 816);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'transfer-direction', '未进入反方向的追问');
  assert.deepEqual(await read(), { from: '0', rows: [[[15, 11], [21, 0]]], fits: true });

  await browser.seed('state-tracking:param-v1:two-transfers:20-18-5-3', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'first-transfer-a', '未进入第一次转移追问');
  assert.deepEqual(await read(), { from: '0', rows: [[[20, 5], [18, 0]]], fits: true });
  await submit(browser, ['15']);
  await until(browser, state => state.review?.current?.stepId === 'first-transfer-b', '未进入第一次转移的另一盒');
  await submit(browser, ['23']);
  await until(browser, state => state.review?.current?.stepId === 'second-transfer', '未进入第二次转移追问');
  const returnMove = { from: '1', rows: [[[15, 0], [23, 3]]], fits: true };
  assert.deepEqual(await read(), returnMove);
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'second-transfer', '未恢复第二次转移追问');
  assert.deepEqual(await read(), returnMove);
}

async function numberedSegments(browser) {
  const id = 'segments:param-v1:all-segments:8-1-5';
  await browser.seed(id, 320);
  await browser.evaluate(() => {
    window.testSegmentNumbers = new WeakMap();
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.dataset.segmentFocus) {
        const numbers = window.testSegmentNumbers.get(this.canvas) ?? [];
        numbers.push(Number(text));
        window.testSegmentNumbers.set(this.canvas, numbers);
      }
      return fillText.call(this, text, ...args);
    };
  });
  const read = () => browser.evaluate(() => {
    const canvas = document.querySelector('.seat-scene canvas');
    return {
      focus: canvas.dataset.segmentFocus,
      numbers: window.testSegmentNumbers?.get(canvas),
      fits: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  await submit(browser, ['8'], true);
  await until(browser, state => state.review?.current?.stepId === 'outside-segments', '应先数外轮廓');
  assert.deepEqual(await read(), { focus: 'outside', numbers: [1, 2, 3, 4, 5, 6, 7, 8], fits: true });
  await submit(browser, ['8']);
  await until(browser, state => state.review?.current?.stepId === 'inside-segments', '第二步应数内部线段');
  assert.deepEqual(await read(), { focus: 'inside', numbers: [1, 2, 3, 4, 5], fits: true });
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'inside-segments', '刷新后未恢复内部线段追问');
  assert.equal((await read()).focus, 'inside');
  await submit(browser, ['5']);
  await until(browser, state => state.review?.current?.stepId === 'combine-segments', '未进入合计追问');
  assert.equal((await read()).focus, undefined);
}

async function outerRightAngles(browser) {
  await browser.seed('angle:param-v1:right-corner-combination:7', 320);
  assert.equal(await browser.evaluate(() => Boolean(document.querySelector('#adaptive-answer-form canvas'))), false);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'outer-corners', '未进入拼图数直角的追问');
  const read = () => browser.evaluate(() => {
    const canvas = document.querySelector('.seat-scene canvas');
    const { width, height } = canvas;
    const ctx = canvas.getContext('2d');
    const { data } = ctx.getImageData(0, 0, width, height);
    const marks = new Set();
    let left = width, right = 0, top = height, bottom = 0;
    let upperMarkEnd = 0, lowerMarkStart = height;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixel = 4 * (y * width + x);
        if (data[pixel + 3] < 240 || data[pixel] <= data[pixel + 1] + 30) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        if (y < height / 2) upperMarkEnd = Math.max(upperMarkEnd, y);
        else lowerMarkStart = Math.min(lowerMarkStart, y);
        marks.add(x < width / 5 ? (y < height / 2 ? '左上' : '左下') :
          x > width * 4 / 5 ? (y < height / 2 ? '右上' : '右下') : '中间');
      }
    }
    const inset = 9;
    const interior = ctx.getImageData(left + inset, top + inset, right - left - 2 * inset, bottom - top - 2 * inset);
    return {
      marks: [...marks].sort(),
      visibleGap: lowerMarkStart - upperMarkEnd > (bottom - top) / 3,
      emptyInterior: !interior.data.some((value, index) => index % 4 === 3 && value > 0),
      fits: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const highlighted = { marks: ['右上', '右下', '左上', '左下'], visibleGap: true, emptyInterior: true, fits: true };
  assert.deepEqual(await read(), highlighted);
  await submit(browser, ['不会']);
  await until(browser, state => state.review?.current?.stepId === 'outline-shape', '未进入外轮廓形状追问');
  await submit(browser, ['长方形']);
  await until(browser, state => state.review?.current?.stepId === 'retry', '未进入原题重答');
  await submit(browser, ['8 个']);
  await until(browser, state => state.walkthrough, '未显示直角追问的讲解');
  assert.deepEqual(await read(), highlighted);
  await browser.reload();
  await until(browser, state => state.walkthrough, '刷新后未恢复直角追问的讲解');
  assert.deepEqual(await read(), highlighted);
}

async function emptySeatCircles(browser) {
  const read = () => browser.evaluate(() => {
    const groups = [...document.querySelectorAll('.seat-scene .review-dot-set[data-tone="empty-seats"]')];
    return {
      sizes: groups.map(group => group.children.length),
      rings: groups.every(group => [...group.children].every(seat => {
        const style = getComputedStyle(seat);
        return style.borderStyle === 'dotted' && style.borderRadius === '50%' &&
          style.backgroundColor === 'rgba(0, 0, 0, 0)' && seat.getBoundingClientRect().width >= 18;
      })),
      aligned: groups.every(group => [...group.children].every(seat => seat.offsetTop === group.firstElementChild.offsetTop)),
      fits: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  await browser.seed('enough:param-v1:remaining-capacity:2-5-8', 816);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'total-capacity', '未进入可用座位总数追问');
  const example = { sizes: [5, 5], rings: true, aligned: true, fits: true };
  assert.deepEqual(await read(), example);
  await submit(browser, ['10']);
  await until(browser, state => state.review?.current?.stepId === 'remaining-capacity-rule', '未进入空座位列式追问');
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'remaining-capacity-rule', '未恢复空座位追问');
  assert.deepEqual(await read(), example);

  await browser.seed('enough:param-v1:remaining-capacity:2-9-1', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'total-capacity', '未进入每桌 9 座的追问');
  assert.deepEqual(await read(), { ...example, sizes: [9, 9] });

  await browser.seed('enough:param-v1:mixed-capacity:2-7-2-1', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'first-capacity', '未进入大小桌座位数追问');
  assert.deepEqual(await read(), { ...example, sizes: [7, 7, 6, 6] });
}

async function coloredPortions(browser) {
  const read = () => browser.evaluate(() => {
    const figure = document.querySelector('.seat-scene .review-groups');
    const full = [...figure.querySelectorAll('.review-dot-set[data-tone="complete"]')];
    const remainder = figure.querySelector('.review-dot-set:is([data-tone="remainder"], [data-tone="remainder-dots"])');
    const last = full.at(-1);
    const lastDot = last?.firstElementChild.getBoundingClientRect();
    const remainderDot = remainder?.firstElementChild.getBoundingClientRect();
    return {
      sizes: full.map(group => group.children.length),
      colors: full.map(group => getComputedStyle(group.firstElementChild).backgroundColor),
      remainder: remainder?.children.length ?? 0,
      groupCaptions: figure.querySelectorAll('.review-group-set > p').length,
      followsLastGroup: Boolean(remainder && remainder.previousElementSibling === last),
      alignsWithLastGroup: Boolean(remainderDot && lastDot && remainderDot.left > lastDot.left && remainderDot.top === lastDot.top),
      remainderColor: remainder ? getComputedStyle(remainder.firstElementChild).backgroundColor : null,
      borderStyle: remainder ? getComputedStyle(remainder).borderStyle : null,
      fits: figure.scrollWidth <= figure.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  await browser.seed('minimum-needed:param-v1:all-exact:5-6-0-0', 816);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'round-up', '未进入恰好装完的追问');
  const exact = await read();
  assert.deepEqual(exact.sizes, [5, 5, 5, 5, 5, 5]);
  assert.equal(exact.remainder, 0);
  assert.ok(exact.fits && exact.colors.every((color, index) => index === 0 || color !== exact.colors[index - 1]));

  await browser.seed('minimum-needed:param-v1:all-with-extra:8-7-6-0', 320);
  await submit(browser, ['7'], true);
  await until(browser, state => state.review?.current?.stepId === 'round-up', '未进入还有球没装进去的追问');
  const extra = await read();
  assert.deepEqual(extra.sizes, [8, 8, 8, 8, 8, 8, 8]);
  assert.ok(extra.fits);
  assert.equal(extra.borderStyle, 'none');
  assert.ok(extra.followsLastGroup);
  assert.equal(extra.remainder, 6);
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'round-up', '未恢复装盒追问');
  assert.deepEqual(await read(), extra);

  await browser.seed('maximum-affordable:param-v1:full-packs-and-left:5-3-2', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current, '未进入装面包的追问');
  const bread = await read();
  assert.deepEqual(bread.sizes, [5, 5, 5]);
  assert.equal(bread.remainder, 2);
  assert.ok(bread.fits);
  assert.equal(bread.borderStyle, 'none');
  assert.ok(bread.followsLastGroup);

  await browser.seed('minimum-needed:param-v1:add-capacity:4-4-9-0', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'round-up', '未进入已有箱子的追问');
  const add = await read();
  assert.deepEqual(add.sizes, [4, 4, 4, 4, 4, 4]);
  assert.equal(add.groupCaptions, 2);
  assert.equal(add.remainder, 1);
  assert.equal(add.borderStyle, 'none');
  assert.ok(add.followsLastGroup && add.fits);

  await browser.seed('maximum-affordable:param-v1:budget-exact:8-7-0-0', 816);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current, '未进入预算刚好用完的追问');
  const exactBudget = await read();
  assert.deepEqual(exactBudget.sizes, [8, 8, 8, 8, 8, 8, 8]);
  assert.equal(exactBudget.remainder, 0);
  assert.equal(new Set(exactBudget.colors).size, 2);
  assert.ok(exactBudget.fits && exactBudget.colors.every((color, index) => index === 0 || color !== exactBudget.colors[index - 1]));

  await browser.seed('maximum-affordable:param-v1:budget-extra:8-7-7-0', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current, '未进入有余款的追问');
  const extraBudget = await read();
  assert.deepEqual(extraBudget.sizes, exactBudget.sizes);
  assert.deepEqual(extraBudget.colors, exactBudget.colors);
  assert.equal(extraBudget.remainder, 7);
  assert.equal(extraBudget.groupCaptions, 1);
  assert.ok(extraBudget.followsLastGroup && extraBudget.alignsWithLastGroup);
  assert.equal(extraBudget.borderStyle, 'none');
  assert.ok(extraBudget.fits && !extraBudget.colors.includes(extraBudget.remainderColor));
  await browser.reload();
  await until(browser, state => state.review?.current, '未恢复有余款的追问');
  assert.deepEqual(await read(), extraBudget);
}

async function stoneGroups(browser) {
  const id = 'optimization:param-v1:take-stones:2-4-1';
  const figure = () => browser.evaluate(() => {
    const scene = document.querySelector('.seat-scene');
    const full = [...scene.querySelectorAll('[data-tone="complete"] .review-dot-set')];
    const rest = scene.querySelector('[data-tone="remainder"]');
    return { groups: full.map(row => row.children.length), rest: rest?.querySelectorAll('i').length ?? 0,
      dots: scene.querySelectorAll('.review-dot-set > i').length,
      fills: new Set(full.map(row => getComputedStyle(row).backgroundColor)).size,
      outline: rest && getComputedStyle(rest.querySelector('.review-dot-set')).borderStyle,
      fits: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  await browser.seed(id, 320, [], { covered: true });
  await submit(browser, ['0'], true);
  await until(browser, state => state.review?.current?.stepId === 'pair-total', '未进入取石子追问');
  await submit(browser, ['3']);
  await until(browser, state => state.review?.current?.stepId === 'leave-a-complete-group', '未进入整组追问');
  await submit(browser, ['刚好分成若干整组']);
  await until(browser, state => state.review?.current?.stepId === 'stones-remainder', '未进入余数追问');
  assert.deepEqual(await figure(), { groups: [], rest: 0, dots: 13, fills: 0, outline: null, fits: true });
  await submit(browser, ['2']);
  await until(browser, state => state.walkthrough, '答错余数后没有图解');
  const grouped = { groups: [3, 3, 3, 3], rest: 1, dots: 13, fills: 2, outline: 'dashed', fits: true };
  assert.deepEqual(await figure(), grouped);
  await browser.reload();
  await until(browser, state => state.walkthrough, '刷新后未恢复取石子图解');
  assert.deepEqual(await figure(), grouped);
  for (let step = 0; (await pageState(browser)).walkthrough; step++) {
    assert.ok(step < 3, '取石子图解没有结束');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '图解后未进入重答');
  await submit(browser, ['1']);
  await until(browser, state => state.title === '看一看' && state.review?.coaching?.result?.correct, '余数重答未正确判分');
  assert.deepEqual(await figure(), grouped);
  await click(browser, '#seat-confirm');
  await until(browser, state => state.title === '换题复测' && state.id !== id, '取石子提示后没有换题复测');
  assert.equal(await browser.evaluate(() => Boolean(document.querySelector('[data-tone="remainder"]'))), false);
}

async function paperAngleGuide(browser) {
  for (const [kind, width, relation] of [[0, 914, '直角里面'], [1, 320, '与另一边重合'], [2, 320, '直角外面']]) {
    const id = `angle:param-v1:paper-angle:${kind}-1`;
    const question = bank.getQuestion(id);
    const visual = () => browser.evaluate(({ vertex, secondSide }) => {
      const canvas = document.querySelector('canvas[data-paper-angle-stage]');
      const ctx = canvas.getContext('2d');
      const sample = ([x, y]) => ctx.getImageData((16 + x * 31) * 2, (16 + y * 31) * 2, 1, 1).data[3];
      return {
        stage: canvas.dataset.paperAngleStage,
        marked: [...document.querySelectorAll('[data-paper-angle-order][data-highlighted]')].map(part => part.dataset.paperAngleOrder),
        vertex: sample(vertex),
        side1: sample([vertex[0] + 1, vertex[1]]),
        side2: sample(vertex.map((coord, index) => coord + secondSide[index] / 2))
      };
    }, question.diagram);
    await browser.seed(id, width, [], { covered: true });
    const original = await visual();
    assert.deepEqual(original, { stage: 'question', marked: [], vertex: 255, side1: original.side1, side2: original.side2 });
    assert.ok(original.side1 < 255 && original.side2 < 255);
    if (kind === 2) await submit(browser, ['锐角'], true);
    else await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.title === '找顶点' && state.review?.questionId === id, '没有先演示给定的顶点');
    assert.deepEqual(await visual(), { ...original, stage: '0', marked: ['0'] });
    await click(browser, '#seat-confirm');
    await until(browser, state => state.title === '画第一条边', '没有演示第一条边');
    assert.deepEqual(await visual(), { ...original, stage: '1', marked: ['1'], side1: 255 });
    if (kind === 2) {
      await browser.reload();
      const restored = await until(browser, state => state.title === '画第一条边', '刷新后没有恢复第一条边');
      assert.equal(restored.valid, true);
      assert.equal(restored.overflow, false);
      await click(browser, '#walkthrough-back');
      await until(browser, state => state.title === '找顶点', '不能退回到顶点');
      assert.deepEqual(await visual(), { ...original, stage: '0', marked: ['0'] });
      await click(browser, '#seat-confirm');
    }
    await click(browser, '#seat-confirm');
    await until(browser, state => state.title === '添第二条边', '没有演示第二条边');
    assert.deepEqual(await visual(), { ...original, stage: '2', marked: ['2'], side1: 255, side2: 255 });
    await click(browser, '#seat-confirm');
    await until(browser, state => state.review?.current?.stepId === 'paper-angle-aperture', '演示后没有进入开口比较');
    assert.equal((await visual()).stage, '3');
    await submit(browser, [relation]);
    await until(browser, state => state.review?.current?.stepId === 'retry', '没有回到角的种类');
    await submit(browser, [question.fields[0].expected]);
    const retest = await until(browser, state => state.original && state.title === '换题复测' && state.id !== id, '没有换题复测');
    assert.equal(bank.getQuestion(retest.id).form, 'paper-angle');
    assert.equal(retest.valid, true);
    assert.equal((await visual()).stage, 'question');
  }
}

async function angleRelationAnswers(browser) {
  for (const [width, id, correct] of [[960, 'angle:right-60', '和直角一样大'], [320, 'angle:acute-60', '比直角小']]) {
    await browser.seed(id, width);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'angle-comparison', '未进入角大小比较');
    const read = () => browser.evaluate(() => {
      const slide = document.querySelector('.seat-slide:last-child');
      return {
        pictures: slide.querySelectorAll('.option-picture canvas').length,
        labels: [...slide.querySelectorAll('.options label')].map(option => option.innerText.trim()).sort(),
        actualFigure: Boolean(document.querySelector('.seat-scene canvas')),
        fits: slide.scrollWidth <= slide.clientWidth + 1
      };
    });
    const expected = { pictures: 0, labels: ['和直角一样大', '比直角大', '比直角小'], actualFigure: true, fits: true };
    assert.deepEqual(await read(), expected);
    await browser.reload();
    await until(browser, state => state.review?.current?.stepId === 'angle-comparison', '刷新未恢复角大小比较');
    assert.deepEqual(await read(), expected);
    await submit(browser, [correct]);
    await until(browser, state => state.review?.attempts.some(attempt => attempt.stepId === 'angle-comparison' && attempt.correct[0]),
      '角大小的关系选项未正确判分');

    const checkRotation = async () => {
      await until(browser, state => state.review?.current?.stepId === 'rotated-angle', '未进入旋转角追问');
      const rotation = await browser.evaluate(() => {
        const slide = document.querySelector('.seat-slide:last-child');
        const bottom = slide.getBoundingClientRect().bottom;
        const options = [...slide.querySelectorAll('.options label')];
        return {
          diagram: Boolean(slide.querySelector('canvas')),
          labels: options.map(option => option.querySelector('input').value).sort(),
          optionsFit: options.every(option => option.getBoundingClientRect().bottom <= bottom + 1),
          needsInnerScroll: slide.scrollHeight > slide.clientHeight + 1,
          fitsPage: document.documentElement.scrollWidth <= innerWidth + 1
        };
      });
      assert.ok(rotation.diagram);
      assert.deepEqual(rotation.labels, ['不变', '减小', '增大']);
      assert.ok(rotation.optionsFit, `${width}px 下旋转角选项超出追问面板底部`);
      assert.equal(rotation.needsInnerScroll, false);
      assert.ok(rotation.fitsPage);
    };
    await checkRotation();
    await browser.reload();
    await checkRotation();
    if (width === 320) {
      await tapVisible(browser, '.seat-slide:last-child label:has(input[value="不变"])');
      await tapVisible(browser, '#seat-confirm');
    } else {
      await submit(browser, ['不变']);
    }
    await until(browser, state => state.review?.attempts.some(attempt => attempt.stepId === 'rotated-angle' && attempt.correct[0]),
      '旋转角选项未正确判分');
  }
}

async function cakePictures(browser) {
  const id = 'optimization:param-v1:cake-cuts:4';
  const correctOption = '与第一刀的切线相交';
  await browser.seed(id, 320);
  await submit(browser, ['0'], true);
  await until(browser, state => state.review?.current?.stepId === 'cut-intersections', '切蛋糕追问未显示');
  const view = await browser.evaluate(() => {
    const slide = document.querySelector('.seat-slide:last-child');
    const pictures = [...slide.querySelectorAll('label.option-picture')];
    return {
      count: pictures.length,
      drawn: new Set(pictures.map(label => label.querySelector('canvas').toDataURL())).size,
      text: pictures.map(label => label.innerText.trim()),
      names: pictures.map(label => label.querySelector('input').ariaLabel),
      fits: slide.scrollWidth <= slide.clientWidth + 1,
      height: Math.min(...pictures.map(label => label.getBoundingClientRect().height))
    };
  });
  assert.deepEqual({ count: view.count, drawn: view.drawn, text: view.text, fits: view.fits },
    { count: 3, drawn: 3, text: ['', '', ''], fits: true });
  assert.equal(new Set(view.names).size, 3);
  assert.ok(view.names.includes(correctOption));
  assert.ok(view.height >= 44);
  await browser.evaluate(value => {
    const input = [...document.querySelectorAll('.seat-slide:last-child input')].find(item => item.value === value);
    input.closest('label').querySelector('canvas').click();
  }, correctOption);
  await until(browser, state => state.review?.current?.answers[0] === correctOption, '点图后未保存选项');
  await browser.reload();
  assert.equal(await browser.evaluate(() => document.querySelector('.seat-slide:last-child input:checked')?.value), correctOption);
  await click(browser, '#seat-confirm');
  const result = await until(browser, state => state.review?.attempts.length === 1, '图示选择未提交');
  assert.deepEqual(result.review.attempts[0].correct, [true]);

  await browser.seed(id, 320);
  await browser.evaluate(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (this.hasAttribute('data-option-figure')) return null;
      return getContext.apply(this, args);
    };
  });
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'cut-intersections', '没有进入图形不可用时的切蛋糕追问');
  const fallback = await browser.evaluate(() => {
    const options = [...document.querySelectorAll('.seat-slide:last-child .option-picture')];
    return options.every(option => {
      const label = option.querySelector('.option-fallback');
      const copy = label.cloneNode(true);
      copy.querySelectorAll('rt, rp').forEach(node => node.remove());
      return option.querySelector('canvas').hidden && !label.hidden && copy.textContent.trim() === option.querySelector('input').value;
    });
  });
  assert.ok(fallback, '图无法绘制时应显示完整的答案文字');
  await submit(browser, [correctOption]);
  await until(browser, state => state.review?.attempts[0]?.correct[0], '文字选项未按切法原值判分');
}

async function packBlocksReview(browser) {
  const id = 'equal-groups:param-v1:pack-blocks:7-5';
  const readBoxes = () => browser.evaluate(() => {
    const figure = document.querySelector('.seat-scene .review-groups');
    const boxes = [...figure.querySelectorAll('[data-tone="complete"] .review-dot-set')];
    return { sizes: boxes.map(box => box.children.length),
      colors: boxes.map(box => getComputedStyle(box.firstElementChild).backgroundColor),
      hasRemainder: Boolean(figure.querySelector('[data-tone="remainder"]')),
      fits: figure.scrollWidth <= figure.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  await browser.seed(id, 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'fixed-group-size', '没有进入每盒块数追问');
  const packed = await readBoxes();
  assert.deepEqual(packed.sizes, [5, 5, 5, 5, 5, 5, 5]);
  assert.ok(packed.fits && !packed.hasRemainder);
  assert.ok(packed.colors.every((color, index) => index === 0 || color !== packed.colors[index - 1]));
  await submit(browser, ['7']);
  await until(browser, state => state.walkthrough, '没有进入每盒块数讲解');
  await click(browser, '#seat-confirm');
  const bridge = await until(browser, state => state.title === '把这一步接回原题', '没有接回积木装盒原题');
  assert.equal(bridge.equation, '每盒装5块');
  const instruction = await browser.evaluate(() => {
    const text = document.querySelector('.seat-slide:last-child .age-why').cloneNode(true);
    text.querySelectorAll('rt,rp').forEach(node => node.remove());
    return text.textContent.replace(/\s+/g, '');
  });
  assert.equal(instruction, '用35÷5求能装几盒。');
  await browser.reload();
  assert.equal((await pageState(browser)).equation, bridge.equation);
  assert.deepEqual(await readBoxes(), packed);
  await click(browser, '#seat-confirm');
  await until(browser, state => state.title === '按提示试一次', '没有进入原题重答');
  await submit(browser, ['7']);
  await until(browser, state => state.title === '看一看' && state.review?.coaching?.result?.correct, '重答 7 盒未正确判分');
}

async function clockPictures(browser) {
  const id = 'clock:param-v1:hand-position:1-2-1';
  const question = bank.getQuestion(id);
  await browser.seed(id, 814);
  const pictures = await browser.evaluate(() => [...document.querySelectorAll('#adaptive-answer-form .option-picture')].map(label => ({
    text: label.innerText.trim(), alt: label.querySelector('input').ariaLabel, kind: JSON.parse(label.querySelector('canvas').dataset.optionFigure).kind
  })));
  assert.deepEqual(pictures, question.fields[0].options.map(alt => ({ text: '', alt, kind: 'clock-position' })));
  await submit(browser, [question.fields[0].expected], true);
  await until(browser, state => state.original && state.id !== id && state.currentAnswers[id]?.[0] === question.fields[0].expected,
    '钟针图示提交后未正常切题');
}

test('积木三视图的观察箭头分开，并能按左面视图完成复测', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t, { fixture: () => {
    const proto = CanvasRenderingContext2D.prototype;
    const { fillText, moveTo, lineTo } = proto;
    proto.fillText = function (label, ...args) {
      if (['左面', '前面', '右面'].includes(label)) {
        this.observerArrow = { label };
        (this.canvas.observerArrows ??= []).push(this.observerArrow);
      }
      return fillText.call(this, label, ...args);
    };
    proto.moveTo = function (x, y) {
      if (this.observerArrow) this.observerArrow.start = [x, y];
      return moveTo.call(this, x, y);
    };
    proto.lineTo = function (x, y) {
      if (this.observerArrow) {
        this.observerArrow.end = [x, y];
        this.observerArrow.beforeStroke = this.getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
        this.observerArrow = null;
      }
      return lineTo.call(this, x, y);
    };
  } });
  const id = 'view:param-v1:match-perspectives:4-2-3-4';
  const assertDirections = async () => {
    const arrows = await browser.evaluate(() => document.querySelector('.exam-pile-scene > canvas').observerArrows);
    // 将画布坐标还原成地面方格坐标，核对箭头在图外并垂直指向对应边的中点。
    const ground = ([x, y]) => {
      const difference = (x - 152) / 24;
      const sum = (y - 108) / 11;
      return [(sum + difference) / 2, (sum - difference) / 2];
    };
    assert.deepEqual(arrows.map(({ label }) => label), ['左面', '前面', '右面']);
    for (const [index, axis, outside, direction] of [[0, 0, 0, 1], [1, 1, 3, -1], [2, 0, 3, -1]]) {
      const { label, start, end, beforeStroke } = arrows[index];
      const from = ground(start);
      const to = ground(end);
      assert.equal(beforeStroke, 0, `${label}箭头尖应留在积木和底座外`);
      assert.ok(Math.abs(from[1 - axis] - 1.5) < 0.01 && Math.abs(to[1 - axis] - 1.5) < 0.01,
        `${label}箭头应垂直指向这一侧的中点`);
      assert.ok(direction * (to[axis] - from[axis]) > 0 && direction * (outside - to[axis]) > 0,
        `${label}箭头应从底座外侧向内指`);
    }
  };

  for (const width of [816, 320]) {
    await browser.seed(id, width);
    const state = await until(browser, item => item.original && item.id === id, '未打开积木三视图题');
    assert.ok(!state.overflow);
    await assertDirections();
  }

  const topic = 'view/match-perspectives';
  await click(browser, '#practice-link');
  await expandPracticeType(browser, '搭配与观察', 'view');
  await click(browser, `[href="#practice/${topic}"]`);
  const focused = await untilPractice(browser, topic, state => state.original, '未打开三视图专项题');
  await assertDirections();
  const [front, left, right] = bank.getQuestion(focused.id).fields.map(field => field.expected);
  await submit(browser, [front, right, right], true);
  const probe = await until(browser, state => state.review?.current?.stepId === 'perspective-first-column-1',
    '未追问左面视图的最左一列');
  assert.deepEqual(probe.review.original, [front, right, right]);
  await assertDirections();
  await browser.reload();
  await until(browser, state => state.review?.current?.stepId === 'perspective-first-column-1', '刷新后未保留观察题追问');
  await assertDirections();
  await submit(browser, ['1']);
  await until(browser, state => state.walkthrough && state.review?.attempts.at(-1)?.correct[0] === false,
    '把近排当作最左列时未显示视角讲解');
  for (let page = 0; (await pageState(browser)).walkthrough; page++) {
    assert.ok(page < 5, '视图讲解没有走到提示重答');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '观察题没有进入提示重答');
  await finishReview(browser, focused.id, left);
});

test('积木三视图可从带方向的俯视图读出被遮挡的积木', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t);
  const id = 'view:param-v1:match-perspectives:2-3-2-5';
  const readPlan = () => browser.evaluate(() => {
    const plan = document.querySelector('.exam-pile-plan');
    if (!plan) return null;
    const table = plan.querySelector('table');
    const left = plan.querySelector('.exam-pile-left');
    const right = plan.querySelector('.exam-pile-right');
    const front = plan.querySelector('.exam-pile-front');
    const text = node => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('rt, rp').forEach(note => note.remove());
      return copy.textContent.trim();
    };
    const tableBounds = table.getBoundingClientRect();
    return {
      heights: [...table.rows].map(row => [...row.cells].map(cell => Number(cell.textContent))),
      labels: [left, right, front].map(text),
      caption: text(plan.querySelector('p')),
      fits: plan.scrollWidth <= plan.clientWidth + 1 && tableBounds.width > 0 && tableBounds.right <= innerWidth,
      directions: left.getBoundingClientRect().right <= tableBounds.left &&
        right.getBoundingClientRect().left >= tableBounds.right && front.getBoundingClientRect().top >= tableBounds.bottom
    };
  });
  const expected = {
    heights: [[2, 1, 2], [1, 3, 1], [1, 1, 1]], labels: ['左面 →', '← 右面', '↑ 前面'],
    caption: '从上往下看，每格数字是这摞积木的层数。', fits: true, directions: true
  };
  for (const width of [816, 320]) {
    await browser.seed(id, width);
    const state = await until(browser, item => item.original && item.id === id, '未打开照片里的三视图题');
    assert.ok(!state.overflow);
    assert.deepEqual(await readPlan(), expected, '图中应读出被遮住的后排左摞有两层');
  }

  await click(browser, '[data-action="request-review"]');
  await until(browser, item => item.review?.current?.stepId === 'perspective-first-column-0', '未进入三视图提示');
  assert.deepEqual(await readPlan(), expected);
  await browser.reload();
  await until(browser, item => item.review?.current?.stepId === 'perspective-first-column-0', '刷新后未恢复三视图提示');
  assert.deepEqual(await readPlan(), expected);
  await click(browser, '[data-action="return-from-help"]');
  await until(browser, item => item.id === id && item.original, '未回到三视图原题');
  await submit(browser, ['C', 'B', 'A'], true);
  const next = await until(browser, item => item.original && item.id !== id, '按俯视图配对后未通过判分');
  assert.deepEqual(next.currentAnswers[id], ['C', 'B', 'A']);

  const variants = await browser.evaluate(() => {
    const checks = [];
    for (const rearLeft of [2, 3, 4]) for (const middle of [1, 2, 3]) for (const rearRight of [2, 3, 4]) {
      for (let order = 0; order < 6; order++) {
        const id = `view:param-v1:match-perspectives:${rearLeft}-${middle}-${rearRight}-${order}`;
        const question = window.MathAssessmentBank.getQuestion(id);
        const figure = window.MathAssessmentExamUI.renderPerspectives(question.diagram);
        const rows = [...figure.querySelector('.exam-pile-plan table').rows].map(row =>
          [...row.cells].map(cell => Number(cell.textContent)));
        checks.push({ id, rows, profiles: [...figure.querySelectorAll('.exam-view-choice canvas')].map(canvas =>
          [...canvas.getAttribute('aria-label').matchAll(/\d+/g)].map(match => Number(match[0]))) });
      }
    }
    return checks;
  });
  assert.equal(variants.length, 162);
  for (const { id, rows, profiles } of variants) {
    const [rearLeft, middle, rearRight] = id.split(':').at(-1).split('-').map(Number);
    assert.deepEqual(rows, [[rearLeft, 1, rearRight], [1, middle, 1], [1, 1, 1]], id);
    const front = rows[0].map((_, column) => Math.max(...rows.map(row => row[column])));
    const left = rows.map(row => Math.max(...row));
    const answers = [front, left, [...left].reverse()].map(profile => {
      const matches = profiles.flatMap((choice, index) => choice.join() === profile.join() ? ['ABC'[index]] : []);
      assert.equal(matches.length, 1, id);
      return matches[0];
    });
    assert.equal(new Set(answers).size, 3, id);
    assert.equal(model.grade(bank.getQuestion(id), answers), 'correct', id);
    assert.equal(model.grade(bank.getQuestion(id), [answers[2], answers[1], answers[2]]), 'wrong', id);
  }
});

test('爬升追问的画布标注与原题是否按昼夜计时一致', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t, { fixture: () => {
    const { fillText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      (this.canvas.drawnText ??= []).push(text);
      return fillText.call(this, text, ...args);
    };
  } });
  const prefix = 'state-tracking:param-v1:';
  const readDiagram = () => browser.evaluate(() => {
    const canvas = document.querySelector('.seat-scene canvas');
    return { text: canvas.drawnText, description: canvas.getAttribute('aria-label') };
  });
  for (const [variant, width, daily] of [
    ['climb-last-step:4-1-2-0', 816, false],
    ['climb-last-step:4-1-2-1', 320, false],
    ['climb-last-step:4-1-2-2', 320, false],
    ['climb-and-slip:4-1-2', 320, true],
    ['height-after-slide:4-1-2', 320, true]
  ]) {
    const id = prefix + variant;
    await browser.seed(id, width);
    await click(browser, '[data-action="request-review"]');
    const state = await until(browser, item => item.review?.current?.stepId === 'net-change', '未进入爬升提示');
    assert.ok(!state.overflow, id);
    const expected = daily ? { text: ['白天 4 米', '夜里 1 米'], description: '白天向上 4 米，没到顶时夜里向下 1 米' } :
      { text: ['上爬 4 米', '下滑 1 米'], description: '上爬 4 米，下滑 1 米' };
    assert.deepEqual(await readDiagram(), expected, id);
    if (variant.endsWith('-0')) {
      await browser.reload();
      await until(browser, item => item.review?.current?.stepId === 'net-change', '刷新后未保留爬升提示');
      assert.deepEqual(await readDiagram(), expected, id);
      await click(browser, '[data-action="return-from-help"]');
      await until(browser, item => item.original && item.id === id, '回去答题后未显示竹竿原题');
      await submit(browser, ['3'], true);
      await until(browser, item => item.original && item.id !== id, '提交正确答案后未切换下一题');
    }
  }

  await browser.seed(prefix + 'climb-last-step:4-1-2-3', 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, item => item.review?.current?.stepId === 'previous-start', '未进入求下滑量的提示');
  const labels = await browser.evaluate(() => {
    const flow = document.querySelector('.seat-scene .review-flow').cloneNode(true);
    flow.querySelectorAll('rt, rp').forEach(part => part.remove());
    return flow.textContent;
  });
  assert.match(labels, /第一次爬 4 米[\s\S]*下滑？[\s\S]*第二次爬 4 米/);
});

test('钟针选项从钟心画出指针，短针按分钟走过相应角度', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t);
  for (const { id, width, radius, angles } of [
    { id: 'clock:param-v1:hand-position:6-8-1', width: 914, radius: 14,
      angles: { '5 到 6 之间': 170, '6 到 7 之间': 200, '正好指 6': 180 } },
    { id: 'clock:param-v1:hand-position:1-2-1', width: 320, radius: 14,
      angles: { '12 到 1 之间': 5, '1 到 2 之间': 35, '正好指 1': 30 } },
    { id: 'clock:param-v1:hand-position:6-8-0', width: 320, radius: 20,
      angles: { '指 8': 240, '指 6': 180, '指 12': 0 } }
  ]) {
    await browser.seed(id, width);
    const read = () => browser.evaluate(({ radius, angles }) => {
      const labels = document.querySelectorAll('#adaptive-answer-form .option-picture');
      return Object.fromEntries(Array.from(labels, label => {
        const value = label.querySelector('input').value;
        const canvas = label.querySelector('canvas');
        const ctx = canvas.getContext('2d');
        const opaque = (angle, distance) => {
          const radians = angle * Math.PI / 180;
          const x = Math.round(canvas.width / 2 + 2 * distance * Math.sin(radians));
          const y = Math.round(canvas.height / 2 - 2 * distance * Math.cos(radians));
          return ctx.getImageData(x, y, 1, 1).data[3] > 200;
        };
        return [value, { centre: opaque(0, 0), shaft: opaque(angles[value], 8), tip: opaque(angles[value], radius),
          opposite: opaque(angles[value] + 180, radius) }];
      }));
    }, { radius, angles });
    const expected = Object.fromEntries(Object.keys(angles).map(value =>
      [value, { centre: true, shaft: true, tip: true, opposite: false }]));
    assert.deepEqual(await read(), expected, id);
    const answer = bank.getQuestion(id).fields[0].expected;
    await click(browser, `.option-picture:has(input[value="${answer}"]) canvas`);
    await browser.reload();
    assert.deepEqual(await read(), expected, '刷新后钟面方向应保持一致');
    assert.equal(await browser.evaluate(() => document.querySelector('#adaptive-answer-form input:checked')?.value), answer);
    await click(browser, '#adaptive-answer-form button[type=submit]');
    await until(browser, state => state.original && state.id !== id && state.currentAnswers[id]?.[0] === answer,
      '按钟面选中正确答案后没有继续出题');
  }
});

async function routeSegmentPictures(browser) {
  for (const [id, width, midpoints] of [
    ['direction:param-v1:route-undo:0-4-2-0', 816, [[73, 43], [60, 17]]],
    ['direction:param-v1:route-undo:2-2-8-1', 320, [[102, 43], [60, 53.5]]]
  ]) {
    await browser.seed(id, width);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'reverse-route-order', '没有进入选择回程路段的追问');
    const pictures = await browser.evaluate(midpoints => {
      const slide = document.querySelector('.seat-slide:last-child');
      return { fits: slide.scrollWidth <= slide.clientWidth + 1,
        options: Object.fromEntries([...slide.querySelectorAll('.option-picture')].map(label => {
          const input = label.querySelector('input');
          const canvas = label.querySelector('canvas');
          const ctx = canvas.getContext('2d');
          const highlighted = midpoints.map(([x, y]) => {
            const [red, green, , alpha] = ctx.getImageData(x * 2, y * 2, 1, 1).data;
            return alpha > 0 && red > green;
          });
          return [input.ariaLabel, highlighted];
        })) };
    }, midpoints);
    assert.deepEqual(pictures, { fits: true, options: {
      去程第一段: [true, false], 去程第二段: [false, true], 从哪里开始都行: [true, true]
    } });
    await click(browser, '.seat-slide:last-child label:has(input[value="去程第二段"]) canvas');
    await until(browser, state => state.review?.current?.answers[0] === '去程第二段', '没有保存点选的路线图');
    await browser.reload();
    const selected = await browser.evaluate(() => {
      const input = document.querySelector('.seat-slide:last-child input:checked');
      return { value: input.value, checkmark: getComputedStyle(input.closest('label'), '::after').content };
    });
    assert.equal(selected.value, '去程第二段');
    assert.ok(selected.checkmark.includes('✓'));
    await click(browser, '#seat-confirm');
    await until(browser, state => state.review?.attempts.some(attempt => attempt.stepId === 'reverse-route-order' && attempt.correct[0]),
      '选中去程第二段后没有正确判分');
  }
}

async function campusMapAlignment(browser) {
  for (const [id, width] of [['direction:param-v1:read-map:1-2-3', 816], ['direction:param-v1:read-map:1-3-3', 320]]) {
    const question = bank.getQuestion(id);
    const read = () => browser.evaluate(() => {
      const map = document.querySelector('.assessment-campus-map');
      const rows = [...map.tBodies[0].rows].map(row => [...row.cells].map(cell => {
        const copy = cell.cloneNode(true);
        copy.querySelectorAll('rt,rp').forEach(node => node.remove());
        return copy.textContent;
      }));
      const centered = [...map.querySelectorAll('.campus-map-place')].every(place => {
        const { x, width } = place.getBoundingClientRect();
        const { x: cellX, y: cellY, width: cellWidth, height: cellHeight } = place.closest('td').getBoundingClientRect();
        const text = document.createTreeWalker(place, NodeFilter.SHOW_TEXT).nextNode();
        const range = document.createRange();
        range.selectNodeContents(text);
        const { y, height } = range.getBoundingClientRect();
        return Math.abs(x + width / 2 - cellX - cellWidth / 2) < 1 &&
          Math.abs(y + height / 2 - cellY - cellHeight / 2) < 1;
      });
      const columns = [...map.rows[0].cells].map(cell => cell.getBoundingClientRect().width);
      return { rows, centered, hasHeader: Boolean(map.tHead), hasPinyin: Boolean(map.querySelector('rt')),
        equalColumns: Math.max(...columns) - Math.min(...columns) < 1, fits: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const expected = { rows: question.diagram.rows, centered: true, hasHeader: false, hasPinyin: true, equalColumns: true, fits: true };
    await browser.seed(id, width);
    assert.deepEqual(await read(), expected);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'map-orientation', '没有打开校园图追问');
    await browser.reload();
    assert.deepEqual(await read(), expected);
    await click(browser, '[data-action="return-from-help"]');
    await submit(browser, [question.fields[0].expected], true);
    await until(browser, state => state.original && state.id !== id && state.currentAnswers[id]?.[0] === question.fields[0].expected,
      '校园图的正确答案没有正常判分');
  }
}

async function clockReadingProgress(browser) {
  for (const [id, width, hour, minute, labels] of [
    ['clock:param-v1:later-same-hour:5-47-5', 816, 5, 47, ['+1', '+2']],
    ['clock:param-v1:five-minute-marks:12-0', 320, 12, 0, []],
    ['clock:param-v1:five-minute-marks:1-45', 320, 1, 45, []],
    ['clock:param-v1:minute-marks:1-59', 320, 1, 59, ['+1', '+2', '+3', '+4']]
  ]) {
    await browser.seed(id, width);
    await browser.evaluate(() => {
      const { fillText } = CanvasRenderingContext2D.prototype;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        (this.canvas.testLabels ??= []).push(text);
        fillText.call(this, text, ...args);
      };
    });
    const read = () => browser.evaluate(() => {
      const dial = document.querySelector('.seat-scene canvas');
      if (!dial) return null;
      return { hand: dial.dataset.clockHand, description: dial.ariaLabel,
        labels: dial.testLabels?.filter(label => label.startsWith('+')),
        fits: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    assert.equal(await browser.evaluate(() => document.querySelector('canvas[aria-label="带时针和分针的钟面"]')?.hasAttribute('data-clock-hand')), false);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'read-hour', '未进入短针追问');
    assert.deepEqual(await read(), { hand: 'hour', description: `短针从 12 顺时针走，最后经过的小时刻度是 ${hour}`, labels: [], fits: true });

    await submit(browser, [String(hour)]);
    await until(browser, state => state.review?.current?.stepId === 'read-minute', '未进入长针追问');
    const minutes = await read();
    assert.equal(minutes.hand, 'minute');
    assert.ok(minutes.fits);
    assert.match(minutes.description, new RegExp(`到 ${minute - minute % 5} 分`));
    assert.deepEqual(minutes.labels, labels);
    if (minute === 47) {
      await browser.reload();
      assert.equal((await read()).description, minutes.description);
    }
    await submit(browser, [String(minute)]);
    await until(browser, state => state.review?.attempts.some(attempt => attempt.stepId === 'read-minute' && attempt.correct[0]), '长针追问没有正确判分');
    assert.equal((await read()).hand, undefined, '后续问题应显示原钟面');
  }
}

async function departureClock(browser) {
  const id = 'elapsed:param-v1:latest-start:11-38-48';
  await browser.seed(id, 320);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'time-direction', '没有打开倒推出发时刻的追问');
  const readDirection = () => browser.evaluate(() => {
    const step = document.querySelector('.seat-slide:last-child').cloneNode(true);
    step.querySelectorAll('rt,rp').forEach(node => node.remove());
    const options = Object.fromEntries([...step.querySelectorAll('.option')].map(label =>
      [label.querySelector('input').value, label.textContent.trim()]));
    return { prompt: step.querySelector('.question').textContent.replace(/\s+/g, ''), options };
  });
  assert.deepEqual(await readDirection(), { prompt: '小雨要在11时38分到学校。她出发的时间比这个时间更早，还是更晚？',
    options: { 前面: '更早', 后面: '更晚' } });
  await click(browser, '.seat-slide:last-child input[value="后面"]');
  await browser.reload();
  assert.equal(await browser.evaluate(() => document.querySelector('.seat-slide:last-child input:checked')?.value), '后面');
  const read = () => browser.evaluate(() => {
    const figure = document.querySelector('.seat-scene .review-departure-clock');
    const caption = figure.querySelector('figcaption').cloneNode(true);
    caption.querySelectorAll('rt,rp').forEach(node => node.remove());
    return { dial: figure.querySelector('canvas').ariaLabel,
      labels: [...caption.querySelectorAll(':scope > span')].map(label => label.textContent),
      parts: [...caption.querySelectorAll('li')].map(part => part.textContent), fits: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  const pending = { dial: '到达时刻的钟面，11 时 38 分', labels: ['到达 11:38', '出发 ？', '步行 48 分钟'], parts: [], fits: true };
  assert.deepEqual(await read(), pending);
  await click(browser, '#seat-confirm');
  await until(browser, state => state.walkthrough, '方向答错后没有进入提示');
  await browser.reload();
  assert.deepEqual(await read(), pending);
  for (let step = 0; (await pageState(browser)).walkthrough; step++) {
    assert.ok(step < 4, '倒推提示没有进入重答');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '没有进入倒推重答');
  assert.deepEqual(await read(), pending);
  await submit(browser, ['10', '50']);
  await until(browser, state => state.title === '看一看' && state.review?.coaching?.result?.correct, '没有显示倒推结果');
  const explained = { dial: `${pending.dial}，沿色带逆时针往回数，38 分钟，再往回 10 分钟`,
    labels: ['到达 11:38', '出发 10:50', '步行 48 分钟'], parts: [], fits: true };
  assert.deepEqual(await read(), explained);
  await browser.reload();
  assert.deepEqual(await read(), explained);

  await browser.seed('elapsed:transfer-latest-start-8-5', 816);
  await click(browser, '[data-action="request-review"]');
  await until(browser, state => state.review?.current?.stepId === 'time-direction', '旧题没有打开倒推追问');
  assert.match((await readDirection()).prompt, /小安开始踢球的时间比开场时间更早，还是更晚/);
  await submit(browser, ['前面']);
  await until(browser, state => state.review?.current?.stepId === 'back-across-hour' && state.review.attempts.at(-1)?.correct[0],
    '选择更早后没有进入跨整点追问');
}

async function departureClockRewind(browser) {
  for (const width of [816, 320]) {
    await browser.seed('elapsed:param-v1:latest-start:11-38-48', width);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'time-direction', '没有进入倒推第一问');
    assert.equal(await browser.evaluate(() => document.querySelector('.departure-clock-dial')), null);
    await submit(browser, ['前面']);
    await until(browser, state => state.review?.current?.stepId === 'back-across-hour', '未进入跨整点追问');
    await submit(browser, ['会']);
    await until(browser, state => state.review?.current?.stepId === 'departure-minute', '未进入倒推出发分钟的追问');
    const dial = await browser.evaluate(() => {
      const canvas = document.querySelector('.review-departure-clock canvas');
      canvas.scrollIntoView({ block: 'center' });
      const { x, y, width, height } = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d');
      const fillText = ctx.fillText.bind(ctx);
      const clearRect = ctx.clearRect.bind(ctx);
      ctx.clearRect = (...args) => {
        canvas.segmentLabels = [];
        clearRect(...args);
      };
      ctx.fillText = (text, labelX, labelY) => {
        if (text.endsWith(' 分钟')) canvas.segmentLabels.push({ text, x: labelX });
        fillText(text, labelX, labelY);
      };
      return { x: x + width / 2, y: y + height / 2, radius: width * 194 / canvas.width };
    });
    const read = () => browser.evaluate(() => {
      const badge = document.querySelector('.departure-clock-minutes');
      const dial = badge.parentElement;
      const face = dial.querySelector('canvas');
      const frame = dial.getBoundingClientRect();
      const label = badge.getBoundingClientRect();
      const breakdown = face.getAttribute('aria-valuetext').match(/用了 (\d+) 分钟，再往回 (\d+) 分钟/);
      const sampleArc = minute => {
        const angle = minute * Math.PI / 30;
        const x = Math.round(face.width / 2 + Math.sin(angle) * 218);
        const y = Math.round(face.height / 2 - Math.cos(angle) * 218);
        return [...face.getContext('2d').getImageData(x, y, 1, 1).data];
      };
      return { minutes: Number(badge.querySelector('strong').textContent), spoken: Number(face.getAttribute('aria-valuenow')),
        position: [badge.style.left, badge.style.top], buttons: dial.closest('figure').querySelectorAll('button').length,
        parts: breakdown ? breakdown.slice(1).map(Number) : [],
        hasCaptionRanges: Boolean(dial.closest('figure').querySelector('figcaption ol')),
        arcColors: [sampleArc(20), sampleArc(56)],
        fits: label.left >= frame.left && label.right <= frame.right && label.top >= frame.top && label.bottom <= frame.bottom };
    });
    const pointer = (type, minute) => {
      const angle = minute * Math.PI / 30;
      return browser.movePointer(type, { x: dial.x + Math.sin(angle) * dial.radius, y: dial.y - Math.cos(angle) * dial.radius },
        width === 320);
    };
    const initial = await read();
    assert.equal(initial.minutes, 0);
    assert.equal(initial.buttons, 0);
    assert.deepEqual(initial.parts, []);
    assert.equal(initial.hasCaptionRanges, false);
    await pointer('mousePressed', 38);
    for (const mark of [30, 20, 10, 0]) await pointer('mouseMoved', mark);
    await waitFor(async () => (await read()).minutes === 38, '没有拨到整点');
    assert.deepEqual((await read()).parts, [], '恰好到整点时没有余下的一段');
    const drawnLabels = () => browser.evaluate(() => document.querySelector('.departure-clock-dial canvas').segmentLabels);
    assert.deepEqual(await drawnLabels(), []);
    await pointer('mouseMoved', 59);
    await waitFor(async () => (await read()).minutes === 39, '手指松开前，跨过整点就应继续累计');
    assert.deepEqual((await read()).parts, [38, 1]);
    assert.deepEqual((await drawnLabels()).map(label => label.text), ['38 分钟', '1 分钟']);
    await pointer('mouseMoved', 50);
    await waitFor(async () => (await read()).minutes === 48, '长针拨到 50 分的刻度时应累计 48 分钟');
    await pointer('mouseReleased', 50);
    const moved = await read();
    assert.notDeepEqual(moved.position, initial.position);
    assert.ok(moved.fits);
    assert.equal(moved.spoken, 48);
    assert.deepEqual(moved.parts, [38, 10]);
    const [firstLabel, secondLabel] = await drawnLabels();
    assert.deepEqual([firstLabel.text, secondLabel.text], ['38 分钟', '10 分钟']);
    assert.ok(firstLabel.x > 115 && secondLabel.x < 115, '分段标注应靠近各自的弧段');
    const [firstArc, secondArc] = moved.arcColors;
    assert.ok(firstArc[3] > 0 && firstArc[1] > firstArc[0], '到整点的弧段应为绿色');
    assert.ok(secondArc[3] > 0 && secondArc[0] > secondArc[1], '整点前的弧段应为橙色');
    assert.equal(await browser.evaluate(() => document.querySelector('.seat-slide:last-child input').value), '');
    await browser.evaluate(() => document.querySelector('.departure-clock-dial canvas').focus());
    await browser.press('ArrowRight', 'ArrowRight', 39);
    assert.equal((await read()).minutes, 49);
    assert.deepEqual((await read()).parts, [38, 11]);
    await browser.press('ArrowLeft', 'ArrowLeft', 37);
    assert.deepEqual(await read(), moved);
    await browser.reload();
    assert.deepEqual(await read(), moved);
    assert.equal((await pageState(browser)).review.current.rewindMinutes, 48);
    await submit(browser, ['50']);
    const answered = await until(browser, state => state.review?.attempts.some(item => item.stepId === 'departure-minute'),
      '未记录填入的出发分钟数');
    const attempt = answered.review.attempts.at(-1);
    assert.deepEqual(attempt.correct, [true]);
    assert.equal(attempt.rewindMinutes, undefined);
    assert.equal(await browser.evaluate(() => document.querySelector('.departure-clock-dial')), null);
  }
}

test('两位数正反相减的追问只对照被减数的十位和个位', {
  timeout: 30000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const browser = await startBrowser(t);
  for (const [parameters, width, digits] of [['2-5-0', 914, ['5', '2']], ['3-6-1', 320, ['7', '3']]]) {
    await browser.seed(`number-pattern:param-v1:reversed-digit-difference:${parameters}`, width);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'place-value-difference', '没有进入数位差追问');
    const cells = () => browser.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.seat-scene [data-diagram] tr'), row =>
        Array.from(row.cells, cell => {
          const text = cell.cloneNode(true);
          text.querySelectorAll('rt, rp').forEach(note => note.remove());
          return text.textContent.trim();
        }));
      return { rows, fits: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const expected = { rows: [['十位', '个位'], digits], fits: true };
    assert.deepEqual(await cells(), expected, '应只标出被减数的两个数位');
    await browser.reload();
    await until(browser, state => state.review?.current?.stepId === 'place-value-difference', '刷新后没有恢复数位差追问');
    assert.deepEqual(await cells(), expected);
    await submit(browser, [String(Number(digits[0]) - Number(digits[1]))]);
    await until(browser, state => state.review?.attempts.some(attempt => attempt.stepId === 'place-value-difference' &&
      attempt.correct[0]), '数位差答案没有正确判分');
  }
});

async function sequenceNeighborGap(browser) {
  for (const [id, width, points, direction] of [
    ['number-pattern:param-v1:equal-jumps:2-7-1', 816, ['30', '23', '16', '□', '2'], '逐个减小'],
    ['number-pattern:param-v1:equal-jumps:10-7-0', 320, ['10', '17', '24', '□', '38'], '逐个增大']
  ]) {
    await browser.seed(id, width);
    await click(browser, '[data-action="request-review"]');
    await until(browser, state => state.review?.current?.stepId === 'sequence-direction', '没有进入数列方向追问');
    assert.equal(await browser.evaluate(() => document.querySelector('.review-track-gap')), null);
    await submit(browser, [direction]);
    await until(browser, state => state.review?.current?.stepId === 'pattern-step', '没有进入相邻两项的差');
    const read = () => browser.evaluate(() => {
      const track = document.querySelector('.seat-scene .review-sequence-track');
      const gap = track.querySelector('.review-track-gap');
      const labels = [...track.querySelectorAll('li')];
      const [left, right] = labels.slice(0, 2).map(label => {
        const { x, width } = label.getBoundingClientRect();
        return x + width / 2;
      });
      const bounds = gap.getBoundingClientRect();
      return { points: labels.map(label => label.textContent), marker: gap.textContent, description: gap.ariaLabel,
        aligned: Math.abs(bounds.left - left) < 1 && Math.abs(bounds.right - right) < 1,
        below: bounds.top > track.querySelector('ol').getBoundingClientRect().bottom,
        fits: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const expected = { points, marker: '?', description: `${points[0]} 和 ${points[1]} 相差多少？`,
      aligned: true, below: true, fits: true };
    assert.deepEqual(await read(), expected);
    await browser.reload();
    assert.deepEqual(await read(), expected);
    await submit(browser, ['7']);
    await until(browser, state => state.review?.current?.stepId === 'retry', '答对后没有接回原题');
    assert.equal(await browser.evaluate(() => document.querySelector('.review-track-gap')), null);
  }
}

function questionKeywords(browser, selector) {
  return browser.evaluate(selector => [...document.querySelector(selector).querySelectorAll('.question-keyword')].map(mark => {
    const text = mark.cloneNode(true);
    text.querySelectorAll('rt, rp').forEach(node => node.remove());
    return text.textContent.replace(/\s+/g, '');
  }), selector);
}

async function digitCardGroups(browser, width, digits) {
  const id = `arrangement:param-v1:two-digit-numbers:${[...digits].join('-')}`;
  const tensDigits = [...digits].filter(digit => digit !== '0');
  const card = (kind, digit) => `.seat-slide:last-child [data-digit-${kind}="${digit}"]`;
  const pick = digit => click(browser, card('card', digit));
  const confirm = () => click(browser, '#seat-confirm');
  const groups = () => browser.evaluate(() => [...document.querySelectorAll('.review-digit-group ul')]
    .map(group => [...group.querySelectorAll('li:not([aria-hidden])')].map(item => item.textContent)));
  const waitStep = id => until(browser, state => state.review?.current?.stepId === id, `没有进入 ${id}`);
  const board = new Map();
  const completed = () => [...board.values()];
  const buttons = () => browser.evaluate(() => [...document.querySelectorAll('.seat-slide:last-child .review-digit-columns fieldset')]
    .map(column => [...column.querySelectorAll('button')].map(button => ({
      digit: button.textContent, disabled: button.disabled, eligible: button.hasAttribute('data-eligible'),
      pressed: button.getAttribute('aria-pressed') === 'true'
    }))));
  await browser.seed(id, width, [], { covered: true });
  const expectedKeywords = ['两位数', '只能用一次'];
  assert.deepEqual(await questionKeywords(browser, 'p.question'), []);
  await click(browser, '[data-action="request-review"]');
  assert.deepEqual(await questionKeywords(browser, '.seat-scene p.question'), expectedKeywords);
  const [left, right] = await buttons();
  assert.deepEqual(left.map(item => item.digit), [...digits]);
  assert.deepEqual(right.map(item => item.digit), [...digits]);
  assert.deepEqual(left.filter(item => item.disabled).map(item => item.digit), digits.includes('0') ? ['0'] : []);
  assert.ok(right.every(item => item.disabled));
  assert.deepEqual(await browser.evaluate(() => {
    const columns = document.querySelector('.seat-slide:last-child .review-digit-columns');
    return [...columns.querySelectorAll('fieldset')].map(column => getComputedStyle(column).borderTopStyle);
  }), ['solid', 'solid']);
  const order = digits.includes('0') ? [...tensDigits].reverse() : tensDigits;
  for (const [index, tens] of order.entries()) {
    const stepId = `digit-card-ones-${tens}`;
    await click(browser, card('tens', tens));
    const switched = await waitStep(stepId);
    assert.deepEqual(await groups(), [...completed(), []]);
    if (index > 0) {
      const previous = order[index - 1];
      assert.deepEqual(switched.review.attempts.at(-1), {
        stepId: `digit-card-ones-${previous}`, source: 'local', answers: [[...digits].filter(digit => digit !== previous).join('')], correct: [true]
      });
      assert.ok((await buttons())[0].find(item => item.digit === previous).disabled);
      await browser.reload();
      assert.equal((await waitStep(stepId)).valid, true);
      assert.deepEqual(await questionKeywords(browser, '.seat-scene p.question'), expectedKeywords);
      assert.deepEqual(await groups(), [...completed(), []]);
    }
    const onesDigits = [...digits].filter(digit => digit !== tens);
    const [activeLeft, activeRight] = await buttons();
    assert.deepEqual(activeLeft.filter(item => item.pressed).map(item => item.digit), [tens]);
    assert.deepEqual(activeRight.filter(item => item.disabled).map(item => item.digit), [tens]);
    assert.deepEqual(activeRight.filter(item => item.eligible).map(item => item.digit), onesDigits);
    assert.equal(await browser.evaluate(() => Boolean(document.querySelector('.seat-slide:last-child .review-digit-message'))), false);
    if (index === 0) {
      await pick(tens);
      assert.deepEqual(await groups(), [[]]);
      assert.deepEqual((await waitStep(stepId)).review.current.answers, ['']);
    }
    await pick(onesDigits[0]);
    board.set(tens, [tens + onesDigits[0]]);
    assert.deepEqual(await groups(), completed());
    if (index === 0) {
      await click(browser, card('tens', order[1]));
      assert.deepEqual((await waitStep(stepId)).review.current.answers, [onesDigits[0]]);
      assert.deepEqual(await groups(), completed());
      await confirm();
      await until(browser, state => state.review?.current?.stepId === stepId &&
        state.review.attempts.at(-1)?.correct[0] === false, '少选一张后没有停在当前组');
      assert.match(await browser.evaluate(() => document.querySelector('#seat-answer-notice').textContent), /还有能用/);
      await browser.reload();
      const restored = await waitStep(stepId);
      assert.equal(restored.review.current.answers[0], onesDigits[0]);
      assert.equal(restored.valid, true);
      assert.equal(restored.overflow, false);
      assert.deepEqual(await groups(), completed());
      assert.deepEqual((await buttons())[1].filter(item => item.pressed).map(item => item.digit), [onesDigits[0]]);
    }
    await pick(onesDigits[1]);
    board.set(tens, onesDigits.map(ones => tens + ones));
    assert.deepEqual(await groups(), completed());
    if (index === order.length - 1) await confirm();
  }
  const total = await waitStep('retry');
  assert.equal(total.equation, undefined);
  assert.deepEqual(await groups(), completed());
  await submit(browser, [String(tensDigits.length * 2)]);
  await until(browser, state => state.equation === `${tensDigits.map(() => 2).join('＋')}＝${tensDigits.length * 2}（个）`,
    '确认总数后没有显示分组合计');
  await confirm();
  const retest = await until(browser, state => state.original && state.title === '换题复测' && state.id !== id, '没有进入独立复测');
  assert.equal(bank.getQuestion(retest.id).form, 'two-digit-numbers');
  assert.deepEqual(await questionKeywords(browser, 'p.question'), []);
  assert.equal(retest.history.at(-1)?.questionId, id);
  assert.equal(retest.valid, true);
}

async function guidedAge(browser, help) {
  const id = 'sum-and-difference:param-v1:age-difference:5-4-4';
  await browser.seed(id, help ? 320 : 814, [], { covered: true });
  if (help) await click(browser, '[data-action="request-review"]');
  else await submit(browser, ['12'], true);
  await until(browser, state => state.review?.current?.stepId === 'age-bar-gap' && state.title === '先填年龄差', '没有直接进入年龄差填空');
  const diagram = await browser.evaluate(() => {
    const figure = window.testAgeFigure = document.querySelector('.age-practice-diagram');
    const parts = [...figure.querySelectorAll('.age-track')].map(track => track.children.length);
    const width = figure.querySelector('.age-bracket').getBoundingClientRect().width;
    return { parts, width, full: figure.querySelector('.age-track').getBoundingClientRect().width,
      brace: Boolean(figure.querySelector('.age-brace path')), hiddenAnswer: !figure.textContent.includes('27') };
  });
  assert.deepEqual(diagram.parts, [1, 4]);
  assert.ok(diagram.brace && diagram.hiddenAnswer);
  assert.ok(Math.abs(diagram.width - diagram.full * .75) < 1, '大括号只括住多出的三份');
  await submit(browser, ['30']);
  await waitFor(() => browser.evaluate(() => document.querySelector('.seat-slide:last-child .review-guidance')?.textContent.includes('32 − 5')),
    '第一步填错没有给出年龄差的提示');
  assert.equal(await browser.evaluate(() => document.querySelector('.age-practice-diagram') === window.testAgeFigure), true);
  await submit(browser, ['27']);
  await until(browser, state => state.review?.current?.stepId === 'age-bar-unit' && state.title === '再算一份是多少岁', '填对年龄差后未到第二步');
  assert.equal(await browser.evaluate(() => {
    const figure = document.querySelector('.age-practice-diagram');
    return figure === window.testAgeFigure && figure.querySelector('.age-bracket').textContent.includes('27');
  }), true);
  if (help) {
    await browser.evaluate(() => {
      const input = document.querySelector('.seat-slide:last-child input');
      input.value = '1';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await until(browser, state => state.review?.current?.answers[0] === '1', '第二步草稿未保存');
    await browser.reload();
    await until(browser, state => state.review?.current?.stepId === 'age-bar-unit' && state.review.current.answers[0] === '1', '刷新后未恢复第二步');
    assert.equal(await browser.evaluate(() => document.querySelector('.age-practice-diagram .age-bracket').textContent.includes('27')), true);
  }
  await submit(browser, ['8']);
  await waitFor(() => browser.evaluate(() => document.querySelector('.seat-slide:last-child .review-guidance')?.textContent.includes('27 ÷ 3')),
    '每份年龄算错后没有提示用年龄差除以多出来的三份');
  await submit(browser, ['9']);
  const finalStep = await until(browser, state => state.review?.current?.stepId === 'retry' && state.title === '最后算还要几年', '没进入最后一步');
  assert.equal(finalStep.overflow, false);
  assert.match(await browser.evaluate(() => document.querySelector('.seat-slide:last-child .question').textContent), /9.*5|5.*9/s);
  await submit(browser, ['4']);
  const retest = await until(browser, state => state.original && state.title === '换题复测' && state.id !== id &&
    state.history.at(-1)?.questionId === id, '没有保存年龄题复盘并切到换数字复测');
  assert.equal(bank.getQuestion(retest.id).form, 'age-difference');
  assert.ok(bank.allowsQuestion(bank.getQuestion(retest.id)));
  assert.deepEqual(retest.history.at(-1).attempts.map(attempt => attempt.stepId), ['age-bar-gap', 'age-bar-gap', 'age-bar-unit', 'age-bar-unit', 'retry']);
  assert.equal(retest.history.at(-1).trigger, help ? 'help' : undefined);
  assert.equal(retest.valid, true);
}

async function focusedLength(browser) {
  const mixed = 'minimum-needed:param-v1:add-capacity:5-2-7-1';
  const form = 'ruler/rope-path';
  const formLink = '[href="#practice/ruler/rope-path"]';
  await browser.seed(mixed, 320);
  await browser.evaluate(() => {
    const input = document.querySelector('#adaptive-answer-form input');
    input.value = '1';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await until(browser, state => state.currentAnswers[mixed]?.[0] === '1', '综合题草稿未保存');
  await browser.open('/index.html#grade=2&semester=1&subject=math');
  const cards = await browser.evaluate(() => [...document.querySelectorAll('#results h3')].map(node => node.textContent));
  assert.deepEqual(cards, ['测量与图形', '数学期末综合练习', '数学思维', '乘法反向训练']);
  const assessmentLink = await browser.evaluate(() => document.querySelector('#results .start[href$="math-assessment.html"]').href);
  await browser.open(assessmentLink);
  await click(browser, '#practice-link');
  const menu = await waitFor(() => browser.evaluate(() => {
    const groups = document.querySelectorAll('.practice-library > details');
    return groups.length && { size: groups.length, sections: document.querySelectorAll('#assessment .card > section').length,
      fits: document.documentElement.scrollWidth <= innerWidth + 1 };
  }), '专项练习菜单未显示');
  assert.deepEqual({ size: menu.size, sections: menu.sections }, { size: 7, sections: 1 });
  assert.ok(menu.fits, '窄屏专项菜单不应横向溢出');
  await expandPracticeType(browser, '测量与图形', 'ruler');
  await click(browser, formLink);
  const state = await untilPractice(browser, form, state => state.original, '刻度尺量绳问法未出题');
  const original = bank.getQuestion(state.id);
  assert.equal(original.form, 'rope-path');
  assert.equal(await browser.evaluate(() => Boolean(document.querySelector('.ruler-diagram .ruler-scale'))), true);
  await submit(browser, ['0'], true);
  await untilPractice(browser, form, state => state.review?.current, '长度题答错后没有子题');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未回到专项菜单');
  await click(browser, '.actions > a[href="#"]');
  const resumed = await until(browser, state => state.original && state.id === mixed, '恢复综合题失败');
  assert.equal(resumed.currentAnswers[mixed][0], '1');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(selector => Boolean(document.querySelector(selector)), formLink), '专项菜单未返回');
  await expandPracticeType(browser, '测量与图形', 'ruler');
  await click(browser, formLink);
  await untilPractice(browser, form, state => state.review?.questionId === original.id && state.review?.current, '切换后长度题追问未恢复');
  await browser.reload();
  await untilPractice(browser, form, state => state.review?.questionId === original.id && state.review?.current, '刷新后长度题追问未恢复');
  await submit(browser, ['0']);
  await until(browser, state => state.walkthrough, '长度题错答后没有讲解');
  for (let step = 0; (await pageState(browser)).walkthrough; step++) {
    assert.ok(step < 5, '讲解没有走到提示重答');
    await click(browser, '#seat-confirm');
  }
  await until(browser, state => state.title === '按提示试一次', '长度题没有出现提示重答');
  await finishReview(browser, original.id, String(original.fields[0].expected));
  await click(browser, '#practice-link');
  const resumeHref = await waitFor(() => browser.evaluate(() => location.hash === '#practice' &&
    document.querySelector('#assessment .primary.route-link')?.getAttribute('href')),
    '学习情况未提供续练');
  assert.equal(resumeHref, '#practice/ruler/rope-path');

  await expandPracticeType(browser, '解决问题', 'minimum-needed');
  await click(browser, '[href="#practice/minimum-needed"]');
  await until(browser, state => state.original && state.id?.startsWith('minimum-needed:'), '应用题专项未出题');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未回到专项菜单');
}

async function expandPracticeType(browser, section, type) {
  for (const selector of [`.practice-library [data-group="${section}"]`, `[data-practice-type="${type}"]`]) {
    const open = await browser.evaluate(selector => document.querySelector(selector).open, selector);
    if (!open) await click(browser, `${selector} > summary`);
  }
}

async function examPracticeMenu(browser) {
  const topics = [
    ['计算', 'carry', 'written-column'],
    ['计算', 'borrow', 'written-column'],
    ['解决问题', 'array', 'write-array-expression'],
    ['搭配与观察', 'view', 'match-perspectives'],
    ['测量与图形', 'ruler', 'paper-segment'],
    ['测量与图形', 'angle', 'paper-angle']
  ];
  for (const [section, type, form] of topics) {
    await expandPracticeType(browser, section, type);
    const topic = `${type}/${form}`;
    const href = `[href="#practice/${topic}"]`;
    assert.equal(await browser.evaluate(selector => document.querySelectorAll(selector).length, href), 1);
    await click(browser, `[data-practice-type="${type}"] ${href}`);
    await untilPractice(browser, topic, state => {
      const question = state.original && bank.getQuestion(state.id);
      return question?.typeId === type && question.form === form;
    }, `没有进入 ${topic}`);
    await click(browser, '#practice-link');
    await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '专项菜单未返回');
  }
}

async function focusedSkills(browser) {
  const launch = async (section, type) => {
    await expandPracticeType(browser, section, type);
    const href = await browser.evaluate(type => {
      const link = document.querySelector(`[data-practice-type="${type}"] .practice-type-actions a.secondary`);
      return link?.getClientRects().length ? link.href : undefined;
    }, type);
    assert.ok(href, `题型 ${type} 没有可操作的专项入口`);
    await browser.open(href);
  };
  assert.equal(await browser.evaluate(() => document.querySelectorAll('.practice-type-actions a.secondary').length), 3);
  await launch('解决问题', 'equal-share');
  assert.equal(await browser.evaluate(() => document.querySelectorAll('#category-options details').length), 1);
  await click(browser, '[data-question-id="compose-example"]');
  await browser.evaluate(() => {
    const question = window.ArithmeticBank.example;
    for (const [index, field] of question.fields.entries()) {
      const options = [...document.querySelectorAll('#fields fieldset')][index].querySelectorAll('.option');
      for (const id of field.correct) {
        const text = field.options.find(option => option.id === id).label;
        [...options].find(button => {
          const label = button.querySelector('[data-pinyin]').cloneNode(true);
          label.querySelectorAll('rt,rp').forEach(node => node.remove());
          return label.textContent === text;
        }).click();
      }
    }
    document.getElementById('submit').click();
  });
  assert.equal(await browser.evaluate(() => document.querySelector('#feedback [data-correct="false"]') === null && !document.getElementById('feedback').hidden), true);
  const back = await browser.evaluate(() => document.querySelector('nav a[href$="#practice"]').href);
  await browser.open(back);
  await launch('计算', 'order');
  assert.equal(await browser.evaluate(() => document.querySelectorAll('#category-options details').length), 5);
  await click(browser, '[data-question-id="mul-first-2"]');
  await click(browser, '.operator-row button:last-of-type');
  await click(browser, '#submit');
  assert.equal(await browser.evaluate(() => document.querySelector('#original-expression u').textContent), '3×5');
  const chooseNumber = value => browser.evaluate(value => {
    [...document.querySelectorAll('#fields fieldset:not([hidden]) .option')]
      .find(button => button.querySelector('[data-pinyin]').textContent === value).click();
    document.getElementById('submit').click();
  }, value);
  await chooseNumber('15');
  assert.equal(await browser.evaluate(() => document.getElementById('new-expression').textContent), '＝7＋15');
  await browser.reload();
  assert.equal(await browser.evaluate(() => document.getElementById('new-expression').textContent), '＝7＋15');
  await chooseNumber('22');
  assert.equal(await browser.evaluate(() => Boolean(document.querySelector('#feedback > [data-correct="true"]'))), true);
  const streak = await browser.evaluate(() => document.getElementById('random-mode').href);
  await browser.open(streak);
  assert.equal(await browser.evaluate(() => !document.getElementById('intro').hidden), true);
  await click(browser, '#start');
  assert.match(await browser.evaluate(() => document.getElementById('mastered').textContent), /0 \/ 10/);
  await browser.open(back);
  await launch('搭配与观察', 'number-pattern');
  await click(browser, '.step-form [data-action="hint"]');
  assert.equal(await browser.evaluate(() => document.querySelector('.step-form [data-action="hint"]') === null), true);
  await browser.reload();
  assert.equal(await browser.evaluate(() => Boolean(document.querySelector('.step-form input')) && !document.querySelector('.step-form [data-action="hint"]')), true);
}

async function focusedCatalog(browser) {
  const section = '.practice-library [data-group="认识时间"]';
  const sectionLink = '[href="#practice/group/time"]';
  const topic = '[data-practice-type="clock"]';
  const summary = `${topic} > summary`;
  const formLink = '[href="#practice/clock/minute-marks"]';
  assert.deepEqual(await browser.evaluate(() => [
    document.querySelectorAll('.practice-library .practice-section-action a').length,
    document.querySelectorAll('.practice-library [data-practice-type]').length,
    document.querySelectorAll('.practice-library .practice-forms a[href^="#practice/"]').length
  ]), [7, bank.streamTypes.length, bank.streamTypes.reduce((total, type) => total + bank.formsFor(type.id).length, 0)]);
  assert.ok(await browser.evaluate(() => [...document.querySelectorAll('.practice-forms li')].every(row => {
    const topic = row.querySelector('a.secondary').hash.slice('#practice/'.length);
    return new URL(row.querySelector('.practice-guide').href).searchParams.get('review') === topic;
  })));
  await click(browser, `${section} > summary`);
  assert.equal(await browser.evaluate(selector => document.querySelector(selector).getClientRects().length, sectionLink), 1);
  assert.equal(await browser.evaluate(selector => document.querySelector(selector).ariaLabel, sectionLink), '本板块随机练：认识时间');
  await click(browser, sectionLink);
  let next = await untilPractice(browser, 'group/time', state => state.original,
    '认识时间板块未出题');
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const question = bank.getQuestion(next.id);
    assert.equal(bank.streamTypes.find(type => type.id === question.typeId)?.group, '认识时间');
    seen.add(question.typeId);
    await submit(browser, question.fields.map(field => String(field.expected)), true);
    next = await untilPractice(browser, 'group/time', state => state.original && state.id !== question.id, '大类练习答对后没有出下一题');
  }
  assert.ok(seen.size > 1, '大类练习应轮换不同题型');
  const boardQuestion = next.id;
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(selector => document.querySelector(selector)?.open, section), '没有恢复大类展开状态');
  await click(browser, summary);
  assert.equal(await browser.evaluate(selector => {
    const form = document.querySelector(selector);
    return form.getClientRects().length === 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  }, formLink), true);
  assert.equal(await browser.evaluate(selector => document.querySelector(selector).ariaLabel, `${topic} [href="#practice/clock"]`),
    '本题型随机练：读钟面时刻');
  assert.match(await browser.evaluate(selector => document.querySelector(selector).ariaLabel, formLink), /^随机练这个问法：/);
  await click(browser, `${topic} [href="#practice/clock"]`);
  const type = await untilPractice(browser, 'clock', state => state.original && bank.getQuestion(state.id)?.typeId === 'clock', '读钟面题型未出题');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(selector => document.querySelector(selector)?.open &&
    document.querySelector(selector).closest('[data-group]').open, topic), '切回专项菜单后没有恢复展开状态');
  await click(browser, formLink);
  const selected = await untilPractice(browser, 'clock/minute-marks', state => state.original && bank.getQuestion(state.id)?.form === 'minute-marks',
    '没有进入非整五分的问法');
  const question = bank.getQuestion(selected.id);
  await submit(browser, [String(question.fields[0].expected), '0'], true);
  const reviewing = await untilPractice(browser, 'clock/minute-marks', state => state.review?.current, '具体问法错答后没有追问');
  assert.equal(reviewing.review.questionId, question.id);
  await browser.reload();
  await untilPractice(browser, 'clock/minute-marks', state => state.review?.current?.stepId === reviewing.review.current.stepId &&
    state.review.questionId === question.id, '刷新后没有恢复具体问法的追问');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '专项菜单未返回');
  await browser.evaluate(selector => {
    const details = document.querySelector(selector);
    details.closest('[data-group]').open = true;
    details.open = true;
  }, topic);
  await click(browser, `${topic} [href="#practice/clock"]`);
  await untilPractice(browser, 'clock', state => state.original && state.id === type.id, '练这一类原来的题未恢复');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '专项菜单未返回');
  await click(browser, sectionLink);
  await untilPractice(browser, 'group/time', state => state.original && state.id === boardQuestion, '大类练习按题型切换后未继续原题');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '专项菜单未返回');
}

test('语文综合与专项在窄屏上保留草稿、追问和评阅', {
  timeout: 60_000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const chinese = 'exercises/grade-2/semester-1/chinese';
  const browser = await startBrowser(t, { pagePath: `${chinese}/diagnostic.html` });
  await browser.resize(920);
  const key = 'brison-tutor:progress:chinese-diagnostic:v1';
  const read = () => browser.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const scopeLink = '#practice/read-reason/combine-clues';
  const go = hash => browser.evaluate(hash => { location.hash = hash; }, hash);
  const wait = (predicate, message) => waitFor(async () => {
    const record = await read();
    return predicate(record) && record;
  }, message);
  const dom = selector => browser.evaluate(selector => Boolean(document.querySelector(selector)), selector);
  const selectValue = (values, answer) => click(browser, `#answer-controls [data-choice="${values.indexOf(answer)}"]`);
  const questionActions = () => browser.evaluate(() => {
    const header = document.querySelector('.assessment-view-header');
    const navigation = header.querySelector('.assessment-question-actions');
    const form = document.querySelector('#practice-form');
    const buttons = [...navigation.querySelectorAll('button')];
    return {
      navigation: buttons.map(button => button.dataset.action),
      answerActions: [...form.querySelectorAll('.actions button')].map(button => button.dataset.action ?? button.type),
      aboveForm: header.getBoundingClientRect().bottom <= form.getBoundingClientRect().top,
      rightAligned: Math.abs(header.getBoundingClientRect().right - navigation.getBoundingClientRect().right) < 1,
      besideTitle: header.querySelector('h2').getBoundingClientRect().right < navigation.getBoundingClientRect().left,
      fits: document.documentElement.scrollWidth <= innerWidth && buttons.every(button => button.getBoundingClientRect().height >= 44)
    };
  });
  const assertActions = async ({ undo = false, wide = false } = {}) => {
    const { besideTitle, ...layout } = await questionActions();
    assert.deepEqual(layout, { navigation: undo ? ['undo-skip', 'skip'] : ['skip'], answerActions: ['submit', 'help'],
      aboveForm: true, rightAligned: true, fits: true });
    if (wide) assert.ok(besideTitle);
  };
  const original = await wait(record => record?.data.current, '综合入口未开始');
  const comprehensive = original.data.current.id;
  await assertActions({ wide: true });
  await browser.resize(320);

  await click(browser, '#practice-link');
  await waitFor(() => dom('.diagnostic-library'), '专项入口未出现');
  await click(browser, '[data-scope="reading"] > summary');
  await click(browser, '[data-scope="read-reason"] > summary');
  await click(browser, `a[href="${scopeLink}"]`);
  const scoped = await wait(record => record.data.scope === 'read-reason/combine-clues' && record.data.current,
    '按问法入口没有出题');
  const first = scoped.data.current;
  const variant = await browser.evaluate(id => window.ChineseDiagnostic.getQuestion(id), first.id);
  assert.equal(variant.form, 'combine-clues');
  assert.equal(scoped.data.practiceDrafts.comprehensive.current.id, comprehensive);
  await assertActions();
  const wrong = first.options.find(option => option !== variant.correct && option !== variant.readingOutcome);
  await selectValue(first.options, wrong);
  await browser.reload();
  assert.equal((await read()).data.current.answer, wrong);
  await browser.evaluate(() => document.querySelector('.assessment-question-actions [data-action="skip"]').focus());
  await browser.press('Enter', 'Enter', 13);
  const skipped = await wait(record => record.data.current?.id !== first.id && record.data.undoSkip, '没有进入下一题');
  const following = skipped.data.current;
  assert.equal(skipped.data.records.length, 0);
  await selectValue(following.options, following.options[0]);
  await browser.reload();
  await assertActions({ undo: true });
  await browser.evaluate(() => document.querySelector('.assessment-question-actions [data-action="undo-skip"]').focus());
  await browser.press('Enter', 'Enter', 13);
  const restored = await wait(record => record.data.current?.id === first.id, '撤销未回到原题');
  assert.equal(restored.data.current.answer, wrong);
  assert.equal(restored.data.carried[0].answer, following.options[0]);
  assert.equal(restored.data.exposures[first.id], 1);
  await assertActions();

  await click(browser, '#practice-form button[type="submit"]');
  const reviewed = await wait(record => record.data.records[0]?.diagnostic.selection, '错答没有进入阅读追问');
  assert.equal(reviewed.data.records[0].diagnostic.selection.id, 'find-situation');
  assert.equal(await browser.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const probe = variant.probes[0];
  await selectValue(probe.options, probe.options[1]);
  await click(browser, '#review-form button[type="submit"]');
  await wait(record => record.data.records[0].diagnostic.coaching?.draft === null, '没有进入提示后重试');
  await selectValue(probe.options, probe.correct);
  await click(browser, '#review-form button[type="submit"]');
  await wait(record => record.data.records[0].diagnostic.coaching.result?.correct, '提示后作答没有单独记录');
  await click(browser, '#review-form button[type="submit"]');
  await wait(record => record.data.current?.id === following.id, '已经展示的后续题没有恢复');
  assert.equal((await read()).data.records[0].answer, wrong);
  assert.equal((await read()).data.current.answer, following.options[0]);

  await click(browser, '[data-action="help"]');
  await wait(record => record.data.helpOpen, '没有保存主动提示状态');
  await browser.reload();
  assert.ok(await dom('[data-action="close-help"]'));
  await click(browser, '[data-action="close-help"]');
  await wait(record => !record.data.helpOpen && record.data.current?.hinted, '回去答题没有保留提示状态');
  const correct = await browser.evaluate(id => window.ChineseDiagnostic.getQuestion(id).correct, following.id);
  if (following.options[0] !== correct) await selectValue(following.options, correct);
  await click(browser, '#practice-form button[type="submit"]');
  await wait(record => record.data.records[1]?.hinted, '提示后提交未分开保存');

  await go('#practice/note/compose');
  await wait(record => record.data.scope === 'note/compose' && record.data.current, '留言条专项无法打开');
  await click(browser, '[data-paper]');
  await click(browser, '#practice-form button[type="submit"]');
  await wait(record => record.data.records.some(item => item.scope === 'note/compose' && item.answer === true), '纸笔答题未保存为待评');
  await click(browser, '#learning-status-link');
  await waitFor(() => dom('[data-manual]'), '待评作答缺少家长评阅入口');
  await browser.evaluate(() => {
    const form = document.querySelector('[data-manual]');
    form.closest('details').open = true;
    for (const criterion of form.querySelectorAll('input[type="checkbox"]')) criterion.click();
    form.requestSubmit();
  });
  const graded = await wait(record => record.data.records.some(item => item.scope === 'note/compose' && item.reviewSource === 'parent'),
    '家长评阅未保存');
  assert.ok(graded.data.records.find(item => item.scope === 'note/compose').review.every(Boolean));
  assert.ok(await dom('[data-action="export"]'));
  await go('#');
  await wait(record => record.data.current?.id === comprehensive, '返回综合没有恢复原题');

  await go('#practice/read-detail/cover');
  await wait(record => record.data.scope === 'read-detail/cover' && record.data.current, '读封面专项未出题');
  await click(browser, '.assessment-question-actions [data-action="skip"]');
  await wait(record => record.data.deferred?.length === 1 && record.data.current, '跳过后未展示第二道封面题');
  await click(browser, '.assessment-question-actions [data-action="skip"]');
  await wait(record => record.data.deferred?.length === 2 && !record.data.current, '跳完后仍有题');
  assert.ok(await dom('.assessment-question-actions [data-action="undo-skip"]'));
  assert.equal(await dom('.assessment-question-actions [data-action="skip"]'), false);
  await click(browser, '.assessment-question-actions [data-action="undo-skip"]');
  await wait(record => record.data.current?.shown && record.data.deferred?.length === 1, '没有从无新题页面恢复上一题');
});

for (const oldVersion of ['1.1', '1.2', '1.3']) {
  test(`语文 ${oldVersion} 旧记录在真实页面备份后继续作答`, {
    timeout: 45_000,
    skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
  }, async t => {
    const browser = await startBrowser(t, { pagePath: 'exercises/grade-2/semester-1/chinese/diagnostic.html' });
    const result = await browser.evaluate(version => {
      const key = 'brison-tutor:progress:chinese-diagnostic:v1';
      const id = 'zh1:write-word:sentence-dictation:park';
      const data = window.ChineseDiagnosticFlow.empty();
      data.current = { id, options: [], answer: '公', review: null };
      const old = { exerciseId: 'chinese-diagnostic', schemaVersion: 1, bankVersion: version, updatedAt: new Date().toISOString(), data };
      const serialized = JSON.stringify(old);
      return navigator.locks.request(key, () => {
        localStorage.setItem(key, serialized);
        return serialized;
      });
    }, oldVersion);
    await browser.reload();
    const compare = await waitFor(() => browser.evaluate(({ old, version }) => {
      const key = 'brison-tutor:progress:chinese-diagnostic:v1';
      const current = JSON.parse(localStorage.getItem(key));
      if (current.bankVersion !== '1.4') return null;
      return { exactBackup: localStorage.getItem(key + ':backup:' + version) === old,
        answer: document.querySelector('#diagnostic-answer')?.value, id: current.data.current.id };
    }, { old: result, version: oldVersion }), '旧进度未完成备份和保存');
    assert.deepEqual(compare, { exactBackup: true, answer: '公', id: 'zh1:write-word:sentence-dictation:park' });
  });
}

test('语文综合由本地排题，专项只采纳当前范围的新题推荐', {
  timeout: 45_000,
  skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
}, async t => {
  const pagePath = 'exercises/grade-2/semester-1/chinese/diagnostic.html';
  const browser = await startBrowser(t, { pagePath, fixture: () => {
    const fetch = window.fetch.bind(window);
    window.chinesePlanFixture = [];
    window.fetch = (url, options) => {
      if (url !== 'https://api.deepseek.com/chat/completions') return fetch(url, options);
      const { messages } = JSON.parse(options.body);
      const input = JSON.parse(messages[1].content);
      return new Promise(resolve => window.chinesePlanFixture.push({ input, answer(id) {
        resolve(new Response(JSON.stringify({ choices: [{ finish_reason: 'stop',
          message: { content: JSON.stringify({ action: 'continue', ids: [id] }) } }] })));
      } }));
    };
  } });
  const key = 'brison-tutor:progress:chinese-diagnostic:v1';
  const read = () => browser.evaluate(key => JSON.parse(localStorage.getItem(key)).data, key);
  await browser.open(`/${pagePath}?api_key=fixture-key`);
  await waitFor(() => browser.evaluate(() => document.querySelector('[data-question-source="ready"]')), '本机配置未接入');
  assert.equal(await browser.evaluate(() => window.chinesePlanFixture.length), 0);
  await browser.evaluate(() => { location.hash = '#practice/read-reason/combine-clues'; });
  const plan = await waitFor(() => browser.evaluate(() => window.chinesePlanFixture[0]?.input), '专项推荐未发起');
  assert.equal(plan.scope, 'read-reason/combine-clues');
  assert.equal(plan.slots, 1);
  assert.equal(plan.learner.grade, 2);
  const first = (await read()).current.id;
  const recommendation = plan.candidates.find(candidate => !candidate.recentMaterial);
  assert.ok(recommendation && recommendation.id !== first);
  await browser.evaluate(id => window.chinesePlanFixture[0].answer(id), recommendation.id);
  const applied = await waitFor(async () => {
    const current = await read();
    return current.recommended === recommendation.id ? current : null;
  }, '合规推荐没有采纳');
  assert.equal(applied.current.id, first);
  await click(browser, '[data-action="skip"]');
  const second = await waitFor(async () => {
    const state = await read();
    return state.current?.id === recommendation.id ? state : null;
  }, '推荐题没有成为后续题');
  assert.equal(second.source, 'agent');
});

function installReadingPilotFixture() {
  const fetch = window.fetch.bind(window);
  const trial = window.readingPilotFixture = { requests: [], mode: 'pass' };
  const draft = { theme: 'paper-wind', actor: '小宁', title: '窗边的作业纸',
    lead: '下午放学前，大家忙着收拾书包，小宁把课本放在靠窗的桌上，等同桌一起回家',
    situation: '窗外刮起了大风，刚翻开的书页被吹得哗哗响',
    bridge: '同桌想再检查一遍写好的作业，他刚站起来，就被老师叫到讲台边去了',
    need: '桌上摊着同桌还要交的几张作业纸，一张叠着一张，全都没有压住',
    action: '用书压住作业纸', outcome: '同桌回到座位，几张作业纸一张也没有被风吹走',
    answer: '大风可能吹走还要交的作业纸', distractor: '同桌想再检查一遍写好的作业' };
  const complete = data => new Response(JSON.stringify({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }]
  }));
  window.fetch = (url, options) => {
    if (url !== 'https://api.deepseek.com/chat/completions') return fetch(url, options);
    const { messages } = JSON.parse(options.body);
    const input = JSON.parse(messages[1].content);
    const task = input.task ?? (input.reviewKind ? 'probe' : input.slots ? 'plan' : 'summary');
    trial.requests.push({ task, input });
    if (task === 'reading-draft') return Promise.resolve(complete(draft));
    if (task === 'reading-audit') {
      const verdict = { choiceIndex: input.options.indexOf(draft.answer), unique: trial.mode !== 'reject',
        requiresBoth: true, gradeAppropriate: true, examFit: true, evidence: [`${draft.situation}。`, `${draft.need}。`],
        otherPlausible: trial.mode === 'reject' ? [(input.options.indexOf(draft.answer) + 1) % 3] : [] };
      const auditResponse = () => {
        const response = complete(verdict);
        const json = response.json.bind(response);
        response.json = async () => {
          const body = await json();
          trial.auditRead = true;
          return body;
        };
        return response;
      };
      if (trial.mode === 'late') return new Promise(resolve => {
        trial.releaseAudit = () => resolve(auditResponse());
      });
      return Promise.resolve(auditResponse());
    }
    if (task === 'probe') return Promise.resolve(complete({ stepId: input.candidates[0].id }));
    if (task === 'reading-hint') return Promise.resolve(complete({ cueId: 'read-later-marker' }));
    if (task === 'summary') return Promise.resolve(complete({ overview: '这次练了找阅读线索。', findings: [] }));
    return Promise.resolve(complete({ action: 'continue', ids: [] }));
  };
}

for (const [mode, label] of [['pass', '通过核验后呈现新题并可刷新续做'],
  ['reject', '拒绝有歧义的复测题'], ['late', '审题迟到后保留已展示题']]) {
  test(`语文阅读 Agent 试点${label}`, {
    timeout: 55_000,
    skip: executable ? false : '没有找到 Chrome 或 Chromium，可用 CHROME_BIN 指定浏览器'
  }, async t => {
    const pagePath = 'exercises/grade-2/semester-1/chinese/diagnostic.html';
    const browser = await startBrowser(t, { pagePath, fixture: installReadingPilotFixture });
    await browser.resize(320);
    const key = 'brison-tutor:progress:chinese-diagnostic:v1';
    const id = 'zh4:read-reason:combine-clues:ice-slip';
    await browser.evaluate(({ key, id }) => {
      const state = window.ChineseDiagnosticFlow.empty();
      state.scope = 'read-reason/combine-clues';
      state.current = { id, options: [...window.ChineseDiagnostic.getQuestion(id).options], answer: null, review: null };
      localStorage.setItem(key, JSON.stringify({ exerciseId: 'chinese-diagnostic', schemaVersion: 1, bankVersion: '1.4',
        updatedAt: new Date().toISOString(), data: state }));
    }, { key, id });
    await browser.open(`/${pagePath}?api_key=fixture-key#practice/read-reason/combine-clues`);
    await browser.evaluate(mode => { window.readingPilotFixture.mode = mode; }, mode);
    const read = () => browser.evaluate(key => JSON.parse(localStorage.getItem(key)).data, key);
    const wait = (predicate, message) => waitFor(async () => {
      const state = await read();
      return predicate(state) && state;
    }, message);
    const highlightCount = () => browser.evaluate(() => document.querySelectorAll('[data-reading-line][data-highlighted]').length);

    assert.deepEqual(await browser.evaluate(() => {
      const plainText = selector => {
        const copy = document.querySelector(selector).cloneNode(true);
        copy.querySelectorAll('rt, rp').forEach(node => node.remove());
        return copy.textContent.trim();
      };
      return { title: plainText('.diagnostic-passage-title'), paragraphs: document.querySelectorAll('.diagnostic-reading-paragraph').length,
        numbered: plainText('[data-choice="0"]').startsWith('①'), inViewport: document.documentElement.scrollWidth <= innerWidth,
        source: plainText('.diagnostic-question-source small') };
    }), { title: '台阶上的白霜', paragraphs: 3, numbered: true, inViewport: true,
      source: '真题变式参考：2020 年广州荔湾卷阅读第 6 小题' });
    await click(browser, '#practice-form [data-choice="1"]');
    await click(browser, '#practice-form button[type="submit"]');
    const first = await wait(state => state.records[0]?.diagnostic.selection, 'Agent 没有选出阅读追问');
    const record = first.records[0];
    assert.equal(record.answer, '方奶奶踩着垫子，一步一步上了台阶');
    assert.equal(record.diagnostic.selection.id, 'cause-timeline');
    assert.equal(record.diagnostic.selection.source, 'agent');
    assert.equal(await highlightCount(), 0);
    const prompt = await browser.evaluate(() => window.readingPilotFixture.requests.find(row => row.task === 'probe').input);
    assert.match(prompt.passage, /薄冰[\s\S]+腿脚不方便/u);
    assert.equal(prompt.original.answer, record.answer);

    await click(browser, '#review-form [data-choice="1"]');
    await click(browser, '#review-form button[type="submit"]');
    await wait(state => state.records[0].diagnostic.readingGuide?.cueId === 'read-later-marker', '没记录 Agent 所选提示');
    assert.equal(await highlightCount(), 0);
    await click(browser, '[data-action="reading-highlight"]');
    await wait(state => state.records[0].diagnostic.readingGuide.highlighted, '没保存逐步引导状态');
    assert.equal(await highlightCount(), 2);
    assert.deepEqual(await browser.evaluate(() => [...document.querySelectorAll('[data-reading-line][data-highlighted]')]
      .map(line => Number(line.dataset.readingLine))), [4, 5]);

    if (mode === 'pass') {
      const ready = await wait(state => state.pilotRetest?.entry, '已核验题未进入待复测队列');
      assert.deepEqual(ready.pilotRetest.entry.audit.evidence, ['窗外刮起了大风，刚翻开的书页被吹得哗哗响。',
        '桌上摊着同桌还要交的几张作业纸，一张叠着一张，全都没有压住。']);
      assert.equal(ready.pilotRetest.entry.audit.examFit, true);
      const request = await browser.evaluate(() => window.readingPilotFixture.requests.find(row => row.task === 'reading-audit').input);
      assert.equal(Object.hasOwn(request, 'answer'), false);
      assert.equal(Object.hasOwn(request, 'evidence'), false);
      await browser.reload();
      assert.equal(await highlightCount(), 2);
    } else {
      await waitFor(() => browser.evaluate(() => Boolean(window.readingPilotFixture.requests.find(row => row.task === 'reading-audit'))),
        '背景审题没有发起');
    }

    await click(browser, '#review-form [data-choice="0"]');
    await click(browser, '#review-form button[type="submit"]');
    await wait(state => state.records[0].diagnostic.coaching.result?.correct, '提示后重试没有保存');
    await click(browser, '#review-form button[type="submit"]');
    const next = await wait(state => state.current?.id && state.records[0].diagnostic.coaching.done, '未进入下一题');
    assert.equal(next.records[0].answer, record.answer);
    if (mode === 'pass') {
      assert.match(next.current.id, /^zh3:/u);
      await browser.reload();
      const restored = await read();
      assert.equal(restored.current.id, next.current.id);
      assert.ok(restored.pilotQuestions[next.current.id]);
      assert.equal(await browser.evaluate(() => document.querySelectorAll('.diagnostic-reading-paragraph').length), 3);
      const answerIndex = restored.current.options.indexOf('大风可能吹走还要交的作业纸');
      assert.notEqual(answerIndex, -1);
      await click(browser, `#practice-form [data-choice="${answerIndex}"]`);
      await click(browser, '#practice-form button[type="submit"]');
      const retest = await wait(state => state.records[1]?.id === next.current.id, '复测答案未作为独立作答保存');
      assert.equal(retest.records[1].hinted, undefined);
      assert.equal(await browser.evaluate(key => window.ChineseDiagnosticFlow.report(JSON.parse(localStorage.getItem(key)).data).total.correct, key), 1);
    } else {
      assert.match(next.current.id, /^zh4:/u);
      if (mode === 'late') await browser.evaluate(() => window.readingPilotFixture.releaseAudit());
      await waitFor(() => browser.evaluate(() => window.readingPilotFixture.auditRead), '页面没有读取背景审题结果');
      await browser.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      assert.equal((await read()).current.id, next.current.id);
      assert.equal((await read()).pilotRetest, undefined);
    }
  });
}

async function fillRecovery(browser, index, value) {
  await browser.evaluate(([i, v]) => {
    const input = document.querySelectorAll('.sums input')[i];
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, [index, value]);
}

test('错算双填空保留草稿、错因和换题复测', async t => {
  const browser = await startBrowser(t);
  const id = 'calculation-recovery:param-v1:wrong-number:48-6-10-0';
  await browser.seed(id, 320, [], { covered: true });
  await click(browser, '[data-action="request-review"]');
  await click(browser, '[data-action="return-from-help"]');
  await submit(browser, ['64', '70'], true);
  const check = () => browser.evaluate(() => {
    const [a,b] = document.querySelectorAll('.sums input');
    return [a.value, document.querySelector('.sums output').textContent, b.disabled,
      document.documentElement.scrollWidth <= innerWidth];
  });
  await fillRecovery(browser, 0, '64');
  await fillRecovery(browser, 0, '4');
  await browser.reload();
  assert.deepEqual(await check(), ['4', '□', true, true]);
  await fillRecovery(browser, 0, '48');
  await browser.reload();
  assert.deepEqual(await check(), ['48', '48', false, true]);
  await fillRecovery(browser, 1, '54');
  const state = await until(browser, s => s.original && s.id !== id, '没有复测');
  assert.equal(bank.getQuestion(state.id).form, 'wrong-number');
  assert.equal(state.history.at(-1).finding.code, 'recover-original');
  assert.ok(state.valid);
});

test('引导书架按问法检索，原题和双填空均不写学习记录', async t => {
  const browser = await startBrowser(t, { pagePath: math + '/math-assessment.html?review=library' });
  await browser.seed('calculation-recovery:param-v1:wrong-number:48-6-10-0', 788);
  const saved = () => browser.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), key);
  const before = await saved();
  assert.ok(before);
  await browser.open('?review=library');
  const entries = await browser.evaluate(() => {
    const input = document.querySelector('.practice-library input');
    input.value = '错算';
    input.dispatchEvent(new Event('input'));
    return [...document.querySelectorAll('.practice-library li:not([hidden]) > .practice-guide')].map(a => a.href);
  });
  assert.equal(entries.length, 2);
  await browser.open(entries.find(url => url.includes('wrong-number')));
  await fillRecovery(browser, 0, '48');
  await fillRecovery(browser, 1, '54');
  assert.ok(await browser.evaluate(() => Boolean(document.querySelector('#adaptive-answer-form'))));
  assert.equal(await saved(), before);
});

test('引导书架跨题型直达与刷新保留同一题图', async t => {
  const browser = await startBrowser(t, { pagePath: math + '/math-assessment.html?review=library' });
  const examples = [
    ['sum-and-difference/age-difference','age-bar-unit','.age-practice-diagram'],
    ['sum-and-difference/two-and-four-legs','frame-1','#seat-slider .seat-slide'],
    ['arrangement/two-digit-numbers','digit-card-ones-8','.review-digit-board'],
    ['calculation-recovery/wrong-number','retry','.sums output']
  ];
  for (const [topic, stage, selector] of examples) {
    await browser.open('?review=' + encodeURIComponent(topic) + '&stage=' + stage);
    for (const repeat of [false,true]) {
      assert.equal(await browser.evaluate(() => Boolean(document.querySelector('[data-action="return-from-help"]:not([hidden])'))), false, topic);
      if (repeat) await browser.reload();
      assert.deepEqual(await browser.evaluate(selector => [
        document.querySelector('.flow-tree [aria-current]')?.dataset.step,
        Boolean(document.querySelector(selector)?.getBoundingClientRect().width)
      ], selector), [stage,true], topic);
      if (stage === 'digit-card-ones-8') {
        assert.equal(await browser.evaluate(() => document.querySelector('[data-digit-tens="8"]').getAttribute('aria-pressed')), 'true');
      }
    }
  }
});

test('引导书架逐问法打开，预览可见且无脚本异常', async t => {
  const browser = await startBrowser(t, { pagePath: math + '/math-assessment.html?review=library' });
  const library = require(join(dist, math, 'math-review-library.js'));
  for (const entry of library.catalog) {
    const q = library.sample(entry, null, () => .41);
    await browser.open(library.url(q));
    assert.ok(await browser.evaluate(() => Boolean(document.querySelector('.flow-tree [aria-current]') &&
      document.querySelector('#seat-trial-form, form.recovery')?.getBoundingClientRect().height)), entry.key);
  }
});

test('分糖题流程树可展开第二问错答、直达图解并刷新', async t => {
  const browser = await startBrowser(t, { pagePath: math + '/math-assessment.html?review=sum-and-difference%3Aparam-v1%3Atransfer-to-equal%3A26-8&stage=difference-after-transfer&wrong=1' });
  assert.deepEqual(await browser.evaluate(() => [
    document.querySelectorAll('.flow-tree [data-step="current-difference"][data-path=""]').length,
    document.querySelectorAll('[data-route="0 1"] [data-trigger]').length,
    document.querySelector('[data-route="2"] summary')?.textContent
  ]), [1,2,'第1格填 16']);
  const href = await browser.evaluate(() => {
    const step = document.querySelector('.flow-tree [aria-current]');
    step.nextElementSibling.querySelector('summary').click();
    return step.nextElementSibling.querySelector('a').href;
  });
  assert.match(href, /path=difference-after-transfer.0/);
  await browser.open(href);
  await browser.reload();
  assert.deepEqual(await browser.evaluate(() => {
    const link = document.querySelector('.flow-tree [aria-current]');
    return [link.dataset.path, link.closest('details').open, link.dataset.step.startsWith('frame-')];
  }), ['difference-after-transfer.0',true,true]);
});

test('直接进入引导与答题时的卡片位置、宽度和内边距一致', async t => {
  const browser = await startBrowser(t);
  const sizes = [320, 375, 815, 1280, 1440, 1920];
  const measure = async () => {
    const result = [];
    for (const width of sizes) {
      await browser.resize(width);
      result.push(await browser.evaluate(() => {
        const card = document.querySelector('#assessment .card');
        const { left, width } = card.getBoundingClientRect();
        return [left, width, getComputedStyle(card).paddingInlineStart];
      }));
    }
    return result;
  };
  await browser.seed('calculation-recovery:param-v1:wrong-number:48-6-10-0', 320);
  const answer = await measure();
  await click(browser, '[data-action="request-review"]');
  assert.deepEqual(await measure(), answer);
  await browser.open('?review=calculation-recovery%2Fwrong-number');
  assert.deepEqual(await measure(), answer);
});

test('引导预览展开目录不挤动题面，窄屏可收起目录', async t => {
  const browser = await startBrowser(t, { pagePath: math + '/math-assessment.html?review=sum-and-difference%3Aparam-v1%3Atransfer-to-equal%3A26-8&stage=current-difference&wrong=1' });
  await browser.resize(1440);
  await waitFor(() => browser.evaluate(() => document.querySelector(".flow-tree").open), "宽屏目录未展开");
  assert.equal(await browser.evaluate(() => document.querySelectorAll('[data-width], #assessment iframe').length), 0);
  assert.deepEqual(await browser.evaluate(() => {
    const nav = document.querySelector('.review-preview');
    const app = document.querySelector('#assessment');
    const before = app.getBoundingClientRect();
    nav.querySelector('[data-expand]').click();
    const after = app.getBoundingClientRect();
    return [nav.getBoundingClientRect().right < after.left, before.top === after.top,
      nav.scrollHeight > nav.clientHeight, app.scrollHeight === app.clientHeight,
      document.documentElement.scrollWidth <= innerWidth];
  }), [true,true,true,true,true]);
  await browser.resize(375);
  await browser.reload();
  assert.ok(await browser.evaluate(() => !document.querySelector('.flow-tree').open &&
    document.documentElement.scrollWidth <= innerWidth));
});

test('切换图解保留目录各分支开合和滚动位置', async t => {
  const browser = await startBrowser(t, { pagePath: math + '/math-assessment.html?review=sum-and-difference%3Aparam-v1%3Atransfer-to-equal%3A26-8&stage=current-difference' });
  await browser.resize(1440, 680);
  await waitFor(() => browser.evaluate(() => document.querySelector(".flow-tree").open), "宽屏目录未展开");
  const snapshot = () => browser.evaluate(() => {
    const nav = document.querySelector('.review-preview');
    return [nav.scrollTop, ...Array.from(nav.querySelectorAll('details'), item => item.open)];
  });
  await browser.evaluate(() => {
    const nav = document.querySelector('.review-preview');
    nav.querySelector('[data-expand]').click();
    nav.querySelector('li details summary').click();
    nav.scrollTop = 105;
  });
  const before = await snapshot();
  assert.equal(before[0], 105);
  await browser.evaluate(() => document.querySelector('a[data-path="difference-after-transfer.0"]').click());
  await waitFor(() => browser.evaluate(() => document.querySelector('.flow-tree [aria-current]')?.dataset.path === 'difference-after-transfer.0'), '未进入第二问图解');
  assert.deepEqual(await snapshot(), before);
});

test('测量与图形在窄屏保留操作，四类五种练习和混合闯关均可完成', async t => {
  const browser = await startBrowser(t, { pagePath: `${math}/measure-lab.html` });
  await browser.resize(320);
  await browser.evaluate(() => {
    document.querySelector(".practice-question-group summary").click();
    document.querySelector('[data-act=start0]').click();
    if (document.querySelector('#handle, [data-act=mark1]')) throw Error('提前显示引导');
    document.querySelector('[data-act=hint]').click();
  });
  await browser.reload();
  assert.equal(await browser.evaluate(() =>
    Boolean(document.querySelector('#handle'))), true);
  for (const mode of [0,1,5,2,3,4]) {
    const types = await browser.evaluate(mode => {
      const click = id => document.querySelector('[data-act=' + id + ']').click();
      const read = () => JSON.parse(localStorage.getItem('brison-tutor:progress:measure-lab:v1')).data.runs.at(-1);
      if (mode === 4) document.querySelector('a[href="#streak"]').click();
      else if (mode) {
        const groups=document.querySelectorAll('.practice-question-group');
        const group=document.querySelector(`[data-group="${mode===5?1:mode}"]`);
        if(groups.length!==4 || !group.querySelector(`[data-act=start${mode}]`)) throw Error('分类入口错误');
        if(!group.open) group.querySelector('summary').click();
      }
      if (mode) click('start' + mode);
      const items = [];
      for (let k=0;k<(mode===4?10:6);k++) {
        const i=read().items[k];
        if(mode===3 && i.level===items.at(-1)?.level) throw Error('连续重复线段题');
        items.push(i);
        if (i.type === 0) {
          const submit = n => {
            const field = document.querySelector('form input');
            field.value = n;
            field.dispatchEvent(new Event('input', {bubbles:true}));
            click('submit');
          };
          const q = measureQuestion(0,i.seed,i.level);
          if (!i.ribbon && !i.level) {
            submit(q.answer);
            click('next');
            continue;
          }
          if (!i.ribbon) submit(q.b);
          for (let k=0;k<q.a;k++) click('left');
          click('shorter');
          click('same');
          submit(0);
          submit(q.answer);
          submit(q.answer);
          click('retest');
          const round=read();
          const fresh=measureQuestion(0,round.items[round.index].ribbon.seed,i.level);
          if (fresh.answer===q.answer || fresh.a===q.a || fresh.b===q.b) throw Error('复测重复');
          submit(fresh.answer);
          click('next');
          continue;
        }
        if (i.type === 2) {
          const slider = document.querySelector('input[type=range]');
          const {a,b} = measureQuestion(i.type, i.seed, i.level);
          for (const c of [0, 1, Math.min(a,b), 5]) {
            slider.value = c;
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            const values = Array.from(document.querySelectorAll('#rods text'), t => Number(t.textContent.match(/\d+/)[0]));
            if (values.join() !== [a,b,a-c,c,b-c,a+b-c].join()) throw Error('竹竿长度标注错误');
          }
        } else if (i.type === 3) {
          const n = i.level + 3;
          const arcs = () => document.querySelectorAll('.segment-arc').length;
          let drawn = 0;
          const point = k => document.querySelector('[data-point="' + k + '"]');
          for (let a=0; a<n-1; a++) {
            for (let b=n-1; b>a; b--) {
              if (!point(a).classList.contains('origin')) throw Error('起点错误');
              const origin = point(a).getBoundingClientRect();
              const label = point(a).querySelector('span').getBoundingClientRect();
              if (label.top - origin.top < 26) throw Error('按钮与起点外圈间距不足');
              point(b).click();
              if (arcs() !== ++drawn) throw Error('换起点后弧线丢失');
              if (b>a+1 && !point(b).disabled) throw Error('未锁定已连端点');
            }
          }
          if (document.querySelector('.origin')) throw Error('没有结束连线');
          click('undo');
          if (arcs() !== drawn-1) throw Error('撤销应只移除最后一条弧线');
          if (!point(n-2).classList.contains('origin')) throw Error('撤销未恢复起点');
          point(n-1).click();
          if (document.querySelectorAll('.pairs li').length!==n-1) throw Error('遗漏分组');
        } else {
          const tower=document.querySelector('.tower');
          if(tower.classList.contains('mono') !== (i.type===5)) throw Error('配色不符');
          if(tower.querySelectorAll('.piece-key svg').length!==4) throw Error('缺少高度图例');
          for(const k of [0,1]){
            const layer=tower=>tower.querySelector('[data-act=mark'+k+']');
            layer(document).querySelector('polygon,path').dispatchEvent(new MouseEvent('click',{bubbles:true}));
            if(layer(document).getAttribute('aria-pressed')!=='true')throw Error('无法选择积木');
          }
        }
        for (const value of [0, measureQuestion(i.type, i.seed, i.level).answer]) {
          const field = document.querySelector('form input');
          field.value = value;
          field.dispatchEvent(new Event('input', { bubbles: true }));
          click('submit');
          if (document.body.scrollWidth > innerWidth) throw Error('题目溢出 ' + i.type);
        }
        click('next');
      }
      if (read().index !== items.length) throw Error('未完成');
      if(mode!==4 && !read().items[6])throw Error('分类练习未继续随机出题');
      click('back');
      return items.map(i => i.type).sort();
    }, mode);
    assert.deepEqual(types, mode === 4 ? [0,0,1,1,2,2,3,3,5,5] : Array(6).fill(mode));
  }
});

test('测量与图形不覆盖未来版本或损坏记录，写入失败有提示', async t => {
  const browser = await startBrowser(t, {pagePath: `${math}/measure-lab.html`});
  const key = 'brison-tutor:progress:measure-lab:v1';
  for (const raw of ['{', JSON.stringify({schemaVersion: 2, bankVersion: '2'})]) {
    await browser.evaluate(([key, raw]) => localStorage.setItem(key, raw), [key, raw]);
    await browser.reload();
    assert.deepEqual(await browser.evaluate(key => {
      document.querySelector('a[href="#streak"]').click();
      document.querySelector('[data-act=start4]').click();
      return [Boolean(document.querySelector('.project-storage-notice')), localStorage.getItem(key)];
    }, key), [true, raw]);
  }
  await browser.evaluate(key => localStorage.removeItem(key), key);
  await browser.reload();
  assert.match(await browser.evaluate(() => {
    document.querySelector('a[href="#classified"]').click();
    Storage.prototype.setItem = () => {throw new Error('quota')};
    document.querySelector('[data-act=start1]').click();
    return document.querySelector('[role=alert]').textContent;
  }), /无法读写进度/);
});

test('测量与图形保留旧闯关草稿，立体彩色与黑白进度各自恢复', async t => {
  const browser = await startBrowser(t, {pagePath: `${math}/measure-lab.html`});
  const key = 'brison-tutor:progress:measure-lab:v1';
  const original = await browser.evaluate(key => {
    const items = [1,2,0,3,0,1,2,3].map(type => ({seed:17,type,level:1,marks:[],draft:'',tries:[]}));
    items[0].draft='7';
    const raw=JSON.stringify({exerciseId:'measure-lab',schemaVersion:1,bankVersion:'1',
      data:{active:0,runs:[{mode:4,items,index:0}]}});
    localStorage.setItem(key,raw);
    return raw;
  }, key);
  await browser.reload();
  assert.deepEqual(await browser.evaluate(key => [
    localStorage.getItem(key+':backup:1'),document.querySelector('form input').value,
    document.querySelectorAll('.layer').length
  ], key), [original,'7',3]);
  await browser.evaluate(() => {
    for (const type of [1,5]) {
      document.querySelector('a[href="#classified"]').click();
      document.querySelector('[data-act=start'+type+']').click();
      document.querySelector('[data-act=mark'+(type===1?0:1)+']').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    }
  });
  await browser.reload();
  assert.deepEqual(await browser.evaluate(() => {
    const selected=()=>document.querySelector('.tower-view [aria-pressed=true]').dataset.act;
    const bw=selected();
    document.querySelector('[data-act=back]').click();
    document.querySelector('[data-act=start1]').click();
    return [bw,selected()];
  }),['mark1','mark0']);
});

test('共线线段在窄屏按起点追问、恢复并独立复测', { skip: !executable, timeout: 30000 }, async t => {
  const browser = await startBrowser(t);
  const id = 'segments:param-v1:collinear-pairs:6';
  await browser.seed(id, 320, [], { covered: true });
  const counts = () => browser.evaluate(() => [
    document.querySelectorAll('.point-line circle').length,
    document.querySelectorAll('.point-line path').length
  ]);
  assert.deepEqual(await counts(), [6, 1]);
  await submit(browser, ['9'], true);
  await until(browser, s => s.review?.current?.stepId === 'relation', '没有进入起点追问');
  await browser.reload();
  assert.deepEqual(await counts(), [12, 7]);
  assert.equal((await pageState(browser)).overflow, false);
  await submit(browser, ['0']);
  await until(browser, state => state.walkthrough, '没有进入线段图解');
  for (let i = 0; (await pageState(browser)).walkthrough; i++) {
    assert.ok(i < 4);
    await click(browser, '#seat-confirm');
  }
  await finishReview(browser, id, '15');
});

test('测量与图形目录可直接练习测水深，换题后恢复', { skip: !executable, timeout: 30000 }, async t => {
  const browser = await startBrowser(t);
  await browser.seed(null, 320);
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('.practice-library'))), '未显示专项菜单');
  await expandPracticeType(browser, '测量与图形', 'length-convert');
  const topic = 'length-convert/equal-poles';
  await click(browser, '[href="#practice/length-convert/equal-poles"]');
  const first = await untilPractice(browser, topic, s => s.original, '没有出现测水深题');
  const question = bank.getQuestion(first.id);
  assert.equal(question.form, 'equal-poles');
  await submit(browser, question.fields.map(f => String(f.expected)), true);
  const next = await untilPractice(browser, topic, s => s.original && s.id !== first.id, '没有换题');
  await browser.reload();
  const resumed = await untilPractice(browser, topic, s => s.original && s.id === next.id, '没有恢复新题');
  assert.equal(resumed.overflow, false);
});
