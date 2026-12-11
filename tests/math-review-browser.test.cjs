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

async function waitFor(check, message, timeoutMs = 5000) {
  const end = Date.now() + timeoutMs;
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
  await load('Page.navigate', { url });

  async function seed(id, width) {
    errors.length = 0;
    await command('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 600 });
    const data = model.emptyState();
    data.draft = model.startStream(null, [], { now, random: () => .61 });
    data.draft.questionIds = [id];
    assert.ok(model.validData(data));
    const record = { exerciseId: 'math-assessment', schemaVersion: 1, bankVersion: bank.bankVersion, updatedAt: now, data };
    await evaluate(({ key, record }) => navigator.locks.request(key, () => {
      localStorage.setItem(key, JSON.stringify(record));
    }), { key, record });
    await load('Page.reload');
  }
  const waitForProgressSave = () => evaluate(() => {
    const currentKey = window.EXERCISES?.find(item => item.id === window.ProgressBridge?.exerciseId)?.storage.currentKey;
    if (currentKey) return navigator.locks.request(currentKey, { mode: 'shared' }, () => {});
  });
  return {
    seed, evaluate,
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

async function pageState(browser) {
  // 页面可先刷新界面，等已经排队的保存完成后再读取两者。
  return browser.evaluate(key => navigator.locks.request(key, { mode: 'shared' }, () => {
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
      currentAnswers: draft.answers
    };
  }), key);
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

function untilPractice(browser, topic, predicate, message) {
  return until(browser, state => state.topic === topic && predicate(state), message);
}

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
  await t.test('年龄倍数错答后直接用固定线段完成三步和换题复测', () => guidedAge(browser, false));
  await t.test('320px 年龄倍数主动求助后可刷新并续做同一张图', () => guidedAge(browser, true));
  await t.test('数学书架和长度专项保留独立草稿、追问和换题复测', () => focusedLength(browser));
  await t.test('窄屏可按板块混练、按具体问法续答', () => focusedCatalog(browser));
  await t.test('专项菜单下能编除法题、分步做算式、继续数位练习', () => focusedSkills(browser));
});

async function guidedAge(browser, help) {
  const id = 'sum-and-difference:param-v1:age-difference:8-4-4';
  await browser.seed(id, help ? 320 : 814);
  if (help) await click(browser, '[data-action="request-review"]');
  else await submit(browser, ['12'], true);
  await until(browser, state => state.review?.current?.stepId === 'age-bar-gap' && state.title === '先填年龄差', '没有直接进入年龄差填空');
  const diagram = await browser.evaluate(() => {
    const figure = window.testAgeFigure = document.querySelector('.age-practice-diagram');
    const parts = [...figure.querySelectorAll('.age-track')].map(track => track.children.length);
    const width = figure.querySelector('.age-bracket').getBoundingClientRect().width;
    return { parts, width, full: figure.querySelector('.age-track').getBoundingClientRect().width,
      brace: Boolean(figure.querySelector('.age-brace path')), hiddenAnswer: !figure.textContent.includes('36') };
  });
  assert.deepEqual(diagram.parts, [1, 4]);
  assert.ok(diagram.brace && diagram.hiddenAnswer);
  assert.ok(Math.abs(diagram.width - diagram.full * .75) < 1, '大括号只括住多出的三份');
  await submit(browser, ['30']);
  await waitFor(() => browser.evaluate(() => document.querySelector('.seat-slide:last-child .review-guidance')?.textContent.includes('44 − 8')),
    '第一步填错没有给出年龄差的提示');
  assert.equal(await browser.evaluate(() => document.querySelector('.age-practice-diagram') === window.testAgeFigure), true);
  await submit(browser, ['36']);
  await until(browser, state => state.review?.current?.stepId === 'age-bar-unit' && state.title === '再算一份是多少岁', '填对年龄差后未到第二步');
  assert.equal(await browser.evaluate(() => {
    const figure = document.querySelector('.age-practice-diagram');
    return figure === window.testAgeFigure && figure.querySelector('.age-bracket').textContent.includes('36');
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
    assert.equal(await browser.evaluate(() => document.querySelector('.age-practice-diagram .age-bracket').textContent.includes('36')), true);
  }
  await submit(browser, ['9']);
  await waitFor(() => browser.evaluate(() => document.querySelector('.seat-slide:last-child .review-guidance')?.textContent.includes('36 ÷ 3')),
    '每份年龄算错后没有提示用年龄差除以多出来的三份');
  await submit(browser, ['12']);
  const finalStep = await until(browser, state => state.review?.current?.stepId === 'retry' && state.title === '最后算还要几年', '没进入最后一步');
  assert.equal(finalStep.overflow, false);
  assert.match(await browser.evaluate(() => document.querySelector('.seat-slide:last-child .question').textContent), /12.*8|8.*12/s);
  await submit(browser, ['4']);
  const retest = await until(browser, state => state.original && state.title === '换题复测' && state.id !== id &&
    state.history.at(-1)?.questionId === id, '没有保存年龄题复盘并切到换数字复测');
  assert.equal(bank.getQuestion(retest.id).form, 'age-difference');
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
  assert.deepEqual(cards, ['数学期末综合练习', '数学思维']);
  const assessmentLink = await browser.evaluate(() => document.querySelector('#results .start').href);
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
  await click(browser, '.practice-library + .actions > a');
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
  await click(browser, '#learning-status-link');
  const resumeHref = await waitFor(() => browser.evaluate(() => location.hash === '#learning-status' &&
    document.querySelector('#assessment .primary.route-link')?.getAttribute('href')),
    '学习情况未提供续练');
  assert.equal(resumeHref, '#practice/ruler/rope-path');
  await click(browser, '#practice-link');
  await waitFor(() => browser.evaluate(() => Boolean(document.querySelector('[href="#practice/minimum-needed"]'))), '专项菜单未返回');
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
    document.querySelectorAll('.practice-library .practice-forms a').length
  ]), [7, 50, 218]);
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
