const { test } = require('node:test');
const assert = require('node:assert/strict');
const { consumeApiKey, createClient, defaultEndpoint } = require('../dist/grading-client.js');

const items = [
  { id: 'one', question: '3×5 是多少？', rubric: '15', answer: '15' },
  { id: 'two', question: '画一个直角。', rubric: '有两边且相互垂直', answer: '已画在纸上' }
];
const correct = { id: 'one', verdict: 'correct', evidence: '作答为 15', feedback: '结果正确。' };
const review = { id: 'two', verdict: 'needs_review', evidence: '未提供图', feedback: '请人工查看图。' };

function completion(graded, reason = 'stop') {
  return new Response(JSON.stringify({
    choices: [{ finish_reason: reason, message: { content: JSON.stringify({ items: graded }) } }]
  }));
}

test('密钥从查询参数中移除，保留其他参数、锚点和历史状态', () => {
  const location = { href: 'https://example.com/grading.html?mode=test&api_key=fake%2Bkey#result' };
  const calls = [];
  const history = { state: { tab: 1 }, replaceState: (...args) => calls.push(args) };
  assert.equal(consumeApiKey(location, history), 'fake+key');
  assert.deepEqual(calls, [[{ tab: 1 }, '', 'https://example.com/grading.html?mode=test#result']]);

  location.href = 'https://example.com/grading.html?api_key=a&api_key=b';
  assert.throws(() => consumeApiKey(location, history), { code: 'key_duplicate' });
  assert.equal(calls[1][2], 'https://example.com/grading.html');
  history.replaceState = () => { throw new Error('无法改地址'); };
  assert.throws(() => consumeApiKey(location, history), { code: 'key_url' });
});

test('同一站点通过 Cookie 复用密钥，有效期一年，新链接可以更新', () => {
  const location = { href: 'https://example.com/grading.html?api_key=fake%2Bkey%3B%25' };
  const history = { replaceState: (_, __, href) => { location.href = href; } };
  let assignment;
  const document = {
    set cookie(value) { assignment = value; },
    get cookie() { return `unrelated=other; ${assignment.split(';')[0]}`; }
  };

  assert.equal(consumeApiKey(location, history, document), 'fake+key;%');
  assert.equal(assignment, 'brison_tutor_api_key=fake%2Bkey%3B%25; Path=/; Max-Age=31536000; SameSite=Strict; Secure');
  assert.equal(consumeApiKey(location, history, document), 'fake+key;%');

  location.href = 'https://example.com/math.html?api_key=new-key';
  assert.equal(consumeApiKey(location, history, document), 'new-key');
  assert.equal(consumeApiKey(location, history, document), 'new-key');
  location.href += '?api_key=bad%20key';
  consumeApiKey(location, history, document);
  assert.equal(consumeApiKey(location, history, document), 'new-key');
});

test('无法使用 Cookie 时仍接受本次链接的密钥', () => {
  const history = { replaceState() {} };
  const document = {
    get cookie() { throw new Error('禁用 Cookie'); },
    set cookie(_) { throw new Error('禁用 Cookie'); }
  };
  const page = 'https://example.com/grading.html';
  assert.equal(consumeApiKey({ href: `${page}?api_key=fake` }, history, document), 'fake');
  assert.equal(consumeApiKey({ href: page }, history, document), '');
  assert.equal(consumeApiKey({ href: page }, history, { cookie: 'brison_tutor_api_key=invalid%' }), '');
});

test('本地文件和普通 HTTP 只使用本次传入的查询参数', () => {
  const history = { replaceState() {} };
  let sessionAccesses = 0;
  const document = { cookie: 'brison_tutor_api_key=saved', defaultView: {
    get sessionStorage() { sessionAccesses++; }
  } };
  for (const page of ['file:///math.html', 'http://example.com/math.html']) {
    assert.equal(consumeApiKey({ href: `${page}?api_key=fake` }, history, document), 'fake');
    assert.equal(consumeApiKey({ href: page }, history, document), '');
    assert.equal(document.cookie, 'brison_tutor_api_key=saved');
  }
  assert.equal(sessionAccesses, 0);
});

test('密钥日志区分查询参数、Cookie 和缺失，记录只含状态', () => {
  const apiKey = 'test-api-key-not-for-console';
  let assignment = '';
  const events = [];
  const trace = event => events.push(event);
  const document = {
    set cookie(value) { assignment = value; },
    get cookie() { return assignment.split(';')[0]; }
  };
  const location = { href: `https://example.com/math.html?api_key=${apiKey}` };
  const history = { replaceState: (_, __, href) => { location.href = href; } };
  assert.equal(consumeApiKey(location, history, document, trace), apiKey);
  assert.equal(consumeApiKey(location, history, document, trace), apiKey);
  assignment = '';
  assert.equal(consumeApiKey(location, history, document, trace), '');
  assert.deepEqual(events, [
    { action: 'api-key', source: 'query', state: 'loaded', persistence: 'cookie', queryRemoved: true },
    { action: 'api-key', source: 'cookie', state: 'loaded', persistence: 'cookie' },
    { action: 'api-key', source: 'none', state: 'missing', persistence: 'none' }
  ]);
  assert.ok(!JSON.stringify(events).includes(apiKey));
});

test('按 DeepSeek 协议提交，密钥只出现在认证头，结果按题序返回', async () => {
  const client = createClient({
    apiKey: 'fictional-key',
    fetchImpl: async (url, options) => {
      assert.equal(url, defaultEndpoint);
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.Authorization, 'Bearer fictional-key');
      assert.equal(options.referrerPolicy, 'no-referrer');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'deepseek-flash');
      assert.equal(body.thinking.type, 'disabled');
      assert.deepEqual(body.response_format, { type: 'json_object' });
      assert.deepEqual(JSON.parse(body.messages[1].content), { items });
      assert.doesNotMatch(options.body, /fictional-key/);
      return completion([review, correct]);
    }
  });
  assert.deepEqual(await client.grade(items), { items: [correct, review] });
});

test('拒绝会导致结果归错题的重复、缺失或未知 ID', async () => {
  for (const graded of [[correct, correct], [correct], [correct, { ...review, id: 'unexpected' }]]) {
    const client = createClient({ apiKey: 'fake', fetchImpl: async () => completion(graded) });
    await assert.rejects(client.grade(items), { code: 'result' });
  }
});

test('错误回执不回显接口正文，截断和超时可区分', async () => {
  const failure = createClient({
    apiKey: 'fake',
    fetchImpl: async () => new Response('private body', { status: 401 })
  });
  await assert.rejects(failure.grade(items), error => {
    return error.code === 'authorization' && !error.message.includes('private body');
  });
  const truncated = createClient({ apiKey: 'fake', fetchImpl: async () => completion([correct], 'length') });
  await assert.rejects(truncated.grade(items), { code: 'truncated' });
  const timeout = createClient({
    apiKey: 'fake',
    timeoutMs: 1,
    fetchImpl: async (_, { signal }) => {
      await new Promise(resolve => setTimeout(resolve, 10));
      throw signal.reason;
    }
  });
  await assert.rejects(timeout.grade(items), { code: 'timeout' });
});

test('通过显式配置支持兼容接口，并拒绝远程 HTTP', async () => {
  assert.throws(() => createClient({ apiKey: 'fake', endpoint: 'http://example.com/v1/chat/completions' }), {
    code: 'endpoint'
  });
  const endpoint = 'http://127.0.0.1:8766/v1/chat/completions';
  const compatible = createClient({
    apiKey: 'fake',
    endpoint,
    model: 'flash-alias',
    fetchImpl: async (url, { body }) => {
      assert.equal(url, endpoint);
      const request = JSON.parse(body);
      assert.equal(request.model, 'flash-alias');
      assert.equal(Object.hasOwn(request, 'thinking'), false);
      return completion([correct]);
    }
  });
  await assert.rejects(compatible.grade([items[0], items[0]]), { code: 'input' });
  assert.deepEqual(await compatible.grade([items[0]]), { items: [correct] });
});

test('座位题 Review 只接受 Agent 返回的候选追问 ID', async () => {
  const context = { answer: '够', candidates: [{ id: 'tables', focus: '找可用桌子' }, { id: 'capacity', focus: '求座位数' }] };
  let requested = 'capacity';
  let calls = 0;
  const client = createClient({
    apiKey: 'fake',
    fetchImpl: async (_, options) => {
      calls++;
      assert.equal(options.headers.Authorization, 'Bearer fake');
      const request = JSON.parse(options.body);
      assert.deepEqual(JSON.parse(request.messages[1].content), context);
      assert.equal(request.max_tokens, 160);
      return new Response(JSON.stringify({
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ stepId: requested }) } }]
      }));
    }
  });
  assert.equal(await client.chooseReviewStep(context), 'capacity');
  requested = 'arbitrary';
  await assert.rejects(client.chooseReviewStep(context), { code: 'result' });
  await assert.rejects(client.chooseReviewStep({ candidates: [null] }), { code: 'input' });
  assert.equal(calls, 2);
});

test('Agent 请求与响应可关联，授权拒绝和追问建议都有脱敏日志', async () => {
  const apiKey = 'test-api-key-not-for-console';
  const events = [];
  let status = 200;
  const client = createClient({ apiKey, onTrace: event => events.push(event),
    fetchImpl: async (_, { headers }) => {
      assert.equal(headers.Authorization, `Bearer ${apiKey}`);
      return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: {
        content: JSON.stringify({ stepId: 'tables', reason: `先读图。测试文本 ${apiKey}` })
      } }] }), { status });
    } });
  const context = { candidates: [{ id: 'tables', focus: '找桌数' }], answer: '测试作答不进入日志' };
  assert.equal(await client.chooseReviewStep(context), 'tables');
  assert.deepEqual(events.map(event => event.action), ['agent-request', 'agent-response', 'agent-review-proposal']);
  assert.ok(events.every(event => event.requestId === events[0].requestId && event.operation === 'seat-review'));
  assert.equal(events[1].status, 200);
  assert.equal(events[1].authorization, 'accepted');
  assert.equal(events[2].step, 'tables');
  assert.match(events[2].reason, /先读图/);
  status = 401;
  await assert.rejects(client.chooseReviewStep(context), { code: 'authorization' });
  assert.equal(events[4].authorization, 'rejected');
  assert.equal(events[5].error, 'authorization');
  assert.equal(events[5].status, 401);
  assert.notEqual(events[0].requestId, events[5].requestId);
  assert.ok(!JSON.stringify(events).includes(apiKey));
  assert.ok(!JSON.stringify(events).includes(context.answer));
});

test('数学引导的学习年级来自调用方配置', async () => {
  const requests = [];
  const fetchImpl = async (_, { body }) => {
    requests.push(JSON.parse(body).messages);
    return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ components: [] })
    } }] }));
  };
  for (const learner of [{ grade: 2, semester: 1 }, { grade: 5, semester: 2 }, undefined]) {
    const client = createClient({ apiKey: 'fake', learner, fetchImpl });
    await client.guideMathReview({ turn: 1 });
    const [system, input] = requests.at(-1);
    assert.doesNotMatch(system.content, /二年级/);
    assert.deepEqual(JSON.parse(input.content), learner ? { turn: 1, learner } : { turn: 1 });
  }
});
