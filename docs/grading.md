# Agent 阅卷接入

[阅卷接口试用页](../dist/grading.html)支持提交一道文本作答，显示判定、证据与反馈。用「填入样例」可以从虚拟作答试起。调用以实际点击「提交阅卷」为准。

## 连接

首次连接时，在 HTTPS 站点或本机预览的练习书架、数学练习页或阅卷页加上 `?api_key=密钥`。如果密钥包含 `+`、`&`、`#` 等字符，请先对密钥做 URL 编码。

页面读取后立即移除 `api_key` 查询参数，保留其他参数与锚点。HTTPS 站点使用有效期为 365 天的安全 Cookie。本机 HTTP 预览（`localhost`、`127.0.0.1`、`[::1]`）仅在当前标签页和同一地址、端口下保留配置，支持刷新和同标签页切换练习。用带新密钥的链接打开即可更新。

本地用 `file://` 直接打开练习时，通过查询参数传入的密钥只在当前页面有效。托管服务器或代理仍可能记录第一次加载时的原始 URL。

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

数学练习先在浏览器内准备下一题。Agent 在孩子回答当前题期间读取全题型和问法的累计数据、最近 16 条作答和最近 12 个动作摘要，从当前范围的候选中返回一个题目 ID。只在响应及时、尚未展示下一题、候选符合题型间隔及覆盖要求时采纳。请求上限 3.5 秒。选不到、超时或迟到时继续使用本地题，原题判分和独立复测仍按题库规则完成。

题号旁的星星表示已读到 API Key 并初始化客户端。鉴权在实际请求时进行。已连接时，同一次追问中连续两次提交错误会触发引导，包含本地提示后仍答错的情况。`guideMathReview` 携带题面、图示、最近追问判分和错答，通过 JSON 返回 A2UI 组件列表。页面用 [A2UI v0.9.1](https://a2ui.org/specification/v0.9.1-a2ui/) 的 `createSurface` 和 `updateComponents` 渲染单个画面，支持 `Column`、`Row`、`Text` 和 `Button`。最多两屏，按钮可触发第二屏或回到本地重答。输出不合规或请求超过 8 秒时回到本地流程。

数学练习从书架配置读取 `learner.grade` 和 `learner.semester`，让 Agent 按当前年级和学期调整引导用语。缺少年级时采用通俗短句。

引导中，右侧边框显示流光，减少动态效果模式使用静态描边。模型可返回最多三步左侧演示。`words` 高亮原题中的词，`targets` 对应已登记的摆数组、数字或多边形的外边与内线。数线段时沿原图着色，保留图形尺寸。`areas` 以相对坐标选中表格单元格或在画布上加淡色标记，`tiles` 以纯文本绘制临时卡片。标注文字排在图例下方。演示可直接切换，刷新可恢复，退出引导后清除这些标注。原题内容、图例作答状态和评分仍由题库持有。

「学习情况」按需调用 `summarizeAssessment`。请求带近期作答、累计题型分布与座位题诊断。页面先展示本地统计并保存收到的简短总结。连续作答不依赖总结接口。
