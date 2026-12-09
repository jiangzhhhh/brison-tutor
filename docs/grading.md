# Agent 阅卷接入

[阅卷接口试用页](../dist/grading.html)支持提交一道文本作答，显示判定、证据与反馈。用「填入样例」可以从虚拟作答试起。调用以实际点击「提交阅卷」为准。

## 连接

首次连接时，在 HTTPS 站点的阅卷页或数学卷地址末尾加上 `?api_key=密钥`。如果密钥包含 `+`、`&`、`#` 等字符，请先对密钥做 URL 编码。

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

在数学卷地址后加 `#seat-review` 可单独试做座位题。已连接 Agent 时，原题确认答错后，页面把场景、原答、已经完成的追问和可选步骤提交给 `chooseReviewStep`。接口只返回一个候选步骤 ID。请求失败或未连接时按本地规则选择。重点复测读取本地记录来调整座位题的抽题。

## 智能测验

数学卷的「开始测验」在已加载密钥时开启智能测验，否则使用重点复测。智能测验从题库即时准备当前题及最多三道缓冲题。`planAssessment` 接收已确认的作答、本地判分、历史摘要和候选题。它返回按顺序排列的候选题 ID，或决定结束。新作答到来时，迟到的决策不会修改已展示的题，下一次请求会带上最新已提交的数据。接口不可用时用题库补齐缓冲；测验上限为 24 题。

Agent 决定结束后，已展示的题仍可确认。`summarizeAssessment` 依据最终作答生成总评，并为每条观察引用已答题 ID。接口失败时根据已答题生成本地总结。两种总结都保存到历史测验并留在结果页可回看。
