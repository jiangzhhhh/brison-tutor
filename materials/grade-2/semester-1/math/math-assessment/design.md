# 数学期末综合练习设计

练习观察 Brison 能否从陌生材料中找对条件、决定怎么算，并完成学过的计算。真题用于确定知识范围和题目结构。常规题用直接条件测基础，迁移题改变呈现方式、所求方向或条件之间的关系。

## 连续出题

页面打开后接着答当前题。每次确认都保存作答和判分。已经显示的题和已填写的草稿固定，最多同时准备三道可调整的后续题。练习不设固定题数，也无需交卷。

综合练习由本地先选题型，再在该题型内选问法。两层都优先补没有独立作答的项目，其次安排需要加强的、很久没练的和日常抽查。每层在同一优先档内按权重抽取，并用得分最高的两个候选的分差估计误差作抽样温度。独立作答证据较少时，候选之间的抽中机会更接近。

综合练习每五道留一道独立随机题。随机位先从合规题型中等概率抽取随机位累计次数最少的题型，再以同样规则在该题型内抽问法。轮抽进度随练习保存，缓冲区内预排的随机题参与本次轮换，实际展示后才累计曝光。综合练习连续五道最多给同一题型两道。暂时跳过保留草稿和一次曝光，可撤回最近一次跳过。

已完成的错题追问可以安排同问法的新题。已确认是单纯计算错时权重为 0.25，比较或差额判断错为 0.6，关键条件或列式出错、证据不足时沿用普通错答权重 1。提示前已独立提交的原答保留原判分，提示后重答保留为教学记录。最近一次独立答对距今至少 14 天时进入到期抽查档。

专项练习已连接 Agent 时，可根据题型与问法统计、近期作答、动作摘要和专项候选推荐一道后续题。只有在切题前收到且通过本地规则时，才可调整缓冲中的第一道题。

每道题使用带版本的 ID 保存问法、参数、图示和答案。回看和恢复按原 ID 读取。

## 学习情况

题型和问法显示掌握状态、曝光次数和无提示作答的答对数。仅提示后答对的项目待独立验证。同一题重复提交的原始次数照常保留，掌握判断使用不同题目的最近一次独立作答。有 1–4 道不同题的独立作答时显示「样本较少」。从 5 道起，95% Wilson 区间的下界达到 80% 时显示「完全掌握」，上界低于 80% 时显示「需要加强」，其余显示「继续验证」。题型按问法汇总，所有问法都达到掌握线才显示「完全掌握」。

「学习情况」汇总历史批次和各草稿中已经确认的作答，展示答对、答错和未测题型。已连接 Agent 时，可根据这些数据与近期题目生成简评。未确认的草稿只用于续做。旧 `#history` 和 `#history/<轮次>` 地址均打开「学习情况」。[进度、事件和迁移规则](../../../../../docs/progress.md)

## 座位题 Review

题面、答案和追问从同一份场景生成。原题答错后，追问可用桌子、座位数、人数比较或空座数。把停用桌算进去会改判的题用来复测读图；恰好坐满的题用来复测等号边界。页面保留原答、各步作答、选题来源和归因。

「原题」「换数字」「换问法」分别累计。重复同问法的正确作答只计复测。换问法尚未独立作答时显示「迁移未测」。追问答案、未确认的草稿以及只移动停用桌的重复题不增加独立样本。

## 引导与练习记录

同一次追问连续两次答错后可进入 Agent 引导。引导沿用原题图，支持文字、行列和交互按钮。孩子可再看一屏或回到本地题，独立作答和提示后作答分别记录。练习记录按动作归档，推荐的请求、采纳、迟到和实际展示可分别统计。「学习情况」提供 JSON 导出。

## 工程入口与回归

| 核对范围 | 实现入口 | 回归用例 |
| --- | --- | --- |
| 题型、问法和真题出处 | [题库](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-bank.js)、[题源清单](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-sources.js) | [题库覆盖](../../../../../tests/math-assessment-coverage.test.cjs)检查题目恢复、判分、专项续练和连续作答覆盖 |
| 连续排题和存档 | [页面控制](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment.js)经 `resumeAdaptive` 调用[状态模型](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-model.js)的 `startStream` 和排题接口 | [分层排题](../../../../../tests/math-stream-scheduling.test.cjs)逐项检查优先位及抽样温度，[作答与进度](../../../../../tests/math-assessment.test.cjs)检查统计、随机位和归档，[综合流迁移](../../../../../tests/math-exam-sampling.test.cjs)同时保留旧真题配额的兼容测试 |
| 竖式、列式、视图和纸笔作图 | [作答形式与追问](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-exam-formats.js)、[页面控件](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-exam-ui.js) | [真题作答形式](../../../../../tests/math-exam-formats.test.cjs)检查逐格判分、草稿恢复、视图方向和画角步骤 |
| 页面交互及 Agent 边界 | [练习页面](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment.html)、[Agent 接入](../../../../../docs/grading.md) | [Chrome 回归](../../../../../tests/math-review-browser.test.cjs)检查跳过与撤销、换题复测、旧进度恢复、专项路径，以及模拟 Agent 下的推荐和引导 |

原题、追问和真题版式共用[作答控件](../../../../../dist/exercises/grade-2/semester-1/math/math-answer-controls.js)。控件沿用各作答格的索引，页面统一处理输入和保存。图形选项绘制失败时显示文字。增加图例时，先在[追问图例数据](../../../../../dist/exercises/grade-2/semester-1/math/math-review-visuals.js)复用已有的 `diagram.kind`。页面从同一个入口渲染[结构化图例](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-figures.js)和 [Canvas 图例](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-diagrams.js)。方格位置和排队图共用翻页控件，分别使用到边停止和循环翻页。

从仓库根目录运行以下命令。测试使用 Node.js 24。浏览器回归需要 Chrome 或 Chromium，可通过 `CHROME_BIN` 指定可执行文件，缺少浏览器时相关用例会显示跳过。Agent 浏览器测试使用模拟响应。

```sh
node tools/lint-pinyin.cjs
node --test tests/*.test.cjs
node --test tests/math-review-browser.test.cjs
```

[Pages 工作流](../../../../../.github/workflows/pages.yml)在部署前依次运行拼音 lint、Node.js 测试和独立的浏览器回归。仅改 Markdown 的提交可在本地运行上述检查。
