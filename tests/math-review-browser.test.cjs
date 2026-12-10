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

const dist = resolve(__dirname, '../dist');
const math = 'exercises/grade-2/semester-1/math';
const bank = require(join(dist, math, 'math-assessment-bank.js'));
const model = require(join(dist, math, 'math-assessment-model.js'));
const key = 'brison-tutor:progress:math-assessment:v1';
const now = '2026-12-10T00:00:00.000Z';
const reducedMotion = { name: 'prefers-reduced-motion', value: 'reduce' };
const executable = process.env.CHROME_BIN || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].find(existsSync);

async function waitFor(check, message) {
  const end = Date.now() + 5000;
  do {
    const result = await check();
    if (result) return result;
    await delay(20);
  } while (Date.now() < end);
  assert.fail(message);
}

async function startBrowser(t) {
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
  const url = `http://127.0.0.1:${server.address().port}/${math}/math-assessment.html`;

  const profile = await mkdtemp(join(tmpdir(), 'brison-math-review-'));
  const chrome = spawn(executable, ['--headless=new', '--no-first-run', '--remote-debugging-port=0',
    '--disable-background-networking', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let socket;
  t.after(async () => {
    socket?.close();
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const closed = once(chrome, 'exit');
      chrome.kill();
      await closed;
    }
    await rm(profile, { recursive: true, force: true });
  });
  const port = await waitFor(async () => {
    const file = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    return file.split('\n')[0];
  }, 'Chrome 未能打开调试端口');
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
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
  await load('Page.navigate', { url });

  async function seed(id, width) {
    errors.length = 0;
    await command('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 600 });
    const data = model.emptyState();
    data.draft = model.startStream(null, [], { now, random: () => .61 });
    data.draft.questionIds = [id];
    assert.ok(model.validData(data));
    const record = { exerciseId: 'math-assessment', schemaVersion: 1, bankVersion: bank.bankVersion, updatedAt: now, data };
    await evaluate(({ key, record }) => localStorage.setItem(key, JSON.stringify(record)), { key, record });
    await load('Page.reload');
  }
  return { seed, reload: () => load('Page.reload'), evaluate };
}

async function pageState(browser) {
  return browser.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)).data;
    const { draft } = data;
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
      review: draft.adaptive.questionReview?.current,
      history: draft.adaptive.questionReview?.history ?? [],
      title: text(slide?.querySelector('h3') ?? document.querySelector('#assessment h2')),
      submit: text(document.querySelector('#seat-confirm')),
      position: text(slide?.querySelector('.review-rectangle-position')),
      shape: shape?.getAttribute('aria-label'),
      equation: text(slide?.querySelector('.age-equation')),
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
      currentAnswers: draft.answers
    };
  }, key);
}

function click(browser, selector) {
  return browser.evaluate(selector => document.querySelector(selector).click(), selector);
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

async function finishReview(browser, id, answer) {
  const former = bank.getQuestion(id);
  await click(browser, '#seat-confirm');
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
  await browser.seed(id, width);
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
  await browser.seed(id, width);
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
});
