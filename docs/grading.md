# Agent 阅卷接入

[阅卷接口试用页](../dist/grading.html)支持提交一道文本作答，显示判定、证据与反馈。用「填入样例」可以从虚拟作答试起。调用以实际点击「提交阅卷」为准。

## 连接

首次连接时，在 HTTPS 站点的练习书架、数学练习页或阅卷页加上 `?api_key=密钥`。如果密钥包含 `+`、`&`、`#` 等字符，请先对密钥做 URL 编码。

页面读取后立即移除 `api_key` 查询参数，保留其他参数与锚点，并将密钥保存到站点 Cookie，有效期设为 365 天。同一浏览器的数学卷和阅卷页会自动读取，重新打开或刷新也可使用。用带新密钥的链接打开即可更新。清除该站点的 Cookie 后需要重新传入密钥。

本地用 `file://` 直接打开练习时，可继续通过查询参数传入密钥，有效期为当前页面。托管服务器或代理仍可能记录第一次加载时的原始 URL。

默认接口为 DeepSeek 的 `https://api.deepseek.com/chat/completions`，模型 ID 为 `deepseek-flash`，对应 DeepSeek-V4.1-Flash。其他兼容网关可在页面中填写完整的 Chat Completions 接口地址和模型 ID。该接口需支持浏览器跨域访问和 JSON 对象输出。[DeepSeek API](https://api-docs.deepseek.com/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)

## 接入评估页

在页面头部先设置 `<meta name="referrer" content="no-referrer">`，加载 [grading-client.js](../dist/grading-client.js) 并在启动时消费密钥。收到用户提交操作后，才调用 `grade`。

```js
const apiKey = BrisonGrading.consumeApiKey(window.location, window.history);
const client = BrisonGrading.createClient({ apiKey });

const result = await client.grade([{
  id: 'math-9',
  question: '24 张贴纸平均分给 6 人。每人几张？',
  rubric: '算式为 24 ÷ 6 ＝ 4，单位为张。',
  answer: '24 ÷ 6 ＝ 4（张）'
}]);
```

每次接收 1–20 道文本题。每题提供唯一 `id`、题面 `question`、评分依据 `rubric` 和已提交的 `answer`。可给 `createClient` 传入 `endpoint` 和 `model` 覆盖默认配置。

返回 `{ items: [{ id, verdict, evidence, feedback }] }`，题序与输入一致。判定值为 `correct`、`partial`、`incorrect` 或 `needs_review`。客户端检查题目 ID 和必填字段。HTTP 错误、超时、截断以及无效结果会抛出带 `code` 的错误，调用页可保留原作答供重试。

试用页继续用于单道文本作答的接口检查。口头作答、笔顺和纸笔过程需要相应的作答材料才能评估。

## 座位题 Review

在数学卷地址后加 `#seat-review` 可单独试做座位题。智能测验中生成的座位题也在确认答错后进入同一追问流程。已连接 Agent 时，页面把场景、原答、已经完成的追问和可选步骤提交给 `chooseReviewStep`。接口只返回一个候选步骤 ID。请求失败或未连接时按本地规则选择。下一次智能选题会收到追问的结论，并可选择同问法换数字或换问法的候选。

## 连续练习

数学练习启动时读取 API Key，随后按已确认的作答调用 `planAssessment`。连续练习请求带有 `streaming: true`，传入当前题、后续候选及近期和累计作答。Agent 可以继续出题或建议暂停。它返回的题目必须来自候选且与缓冲题数一致。当前题不随响应替换。接口失败时本地题库接手。

「学习情况」按需调用 `summarizeAssessment`。请求带近期作答、累计题型分布与座位题诊断。页面先展示本地统计并保存收到的简短总结。连续作答不依赖总结接口。
