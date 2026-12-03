# 错题归档格式

以下路径以仓库根目录为基准。已有批次应先读现有文件，追加而非覆盖历史记录。

## 路径与文件

```text
corpus/grade-N/semester-N/<subject>/brison-errors/
  README.md
  YYYY-MM-DD/
    README.md
    records.json
    transcription.md
    manifest.json
    raw/
      user-messages.json
      01-<topic>.png
```

`subject` 使用已有的 `math`、`chinese`、`english` 等学科名。年级册别沿用用户已确认或工程已有的分类；分类的证据和卷面元信息分开。没有可用分类时，暂存 `corpus/unclassified/<subject-or-unknown>/brison-errors/`，记录待确认事项；不为归档而虚构年级。

同一日期同一学科追加到同一批次；不同图片属于同一题时合并来源。稳定 ID 使用 `brison-<subject>-YYYYMMDD-NNN`，读取已有 ID 后顺延，已发布给用户的 ID 不重排。

## 文件职责

- `raw/user-messages.json`：用户与本次题目有关的原话摘录，按对话顺序追加；不是助手总结或完整会话导出。每条含 `id`、`role: "user"`、`text`、`images`，图片路径相对于日期批次。文件头写明摘录范围和路径基准。保留原话中的错别字。
- `manifest.json`：`schemaVersion`、`archivedDate`、`sourceType`、`files`。每个原件含 `path`、`originalFilename`、`role: "original_user_image"`、`description`、`bytes`、`sha256`、`transformation: "none"`。纯文字批次的 `files` 可为空；保留实际上传类型，不把 JPEG 改后缀冒充 PNG。
- `transcription.md`：逐题写原件相对链接、原题、孩子作答、批改与不确定字迹。图形用文字辅助检索，原图仍是图形依据。标点和算式符号可以规范化，数量或选项不擅自更改。
- `README.md`：日期批次的记录索引、家长观察、已登记需求、关键证据限制；上级 README 登记批次和记录数，指出待核条数。

## records.json

批次顶层保留 `schemaVersion: 1`、`student: "Brison"`、`archivedDate`、`examDate`、`subject`、`filing`、`examMetadata`、`sourceType`、`sourceAnswerKeyProvided`、`rawMessageFile`、`transcriptionFile`、`analysisStatus`、`records`、`sessionLimits`。未知试卷元数据用 `null`。具体结构以工程已有批次为准；保留旧字段，不顺手迁移历史格式。

每题基本字段：

| 字段 | 内容 |
| --- | --- |
| `id`、`title` | 稳定 ID、具体题型标题 |
| `sourceImages` | 原件相对路径数组，纯文字题为 `[]` |
| `question` | `printedLocator`、`text`，适用时加 `options`、图形描述、计价等上下文；未提供部分为空并说明 |
| `studentResponse` | 仅记录实际提供或可见的作答；缺失为 `null`，或在对象中明确缺失项、转写不确定性 |
| `reportedAsWrong` | 用户是否标为错题；与核算判断独立 |
| `reviewStatus` | 可使用 `visible_answer_incorrect`、`needs_clarification_visible_answer_matches_derived_answer`、`insufficient_evidence`；确认为订正图时注明原作答仍是否已知 |
| `observations` | 可核实事实数组，不将原因猜测当事实 |
| `parentMessageRefs` | 指向原始消息中的 ID |
| `hypotheses` | 可为空；每条含 `text`、`source`、`messageRefs`、`status: "unverified"` |
| `derivedReference` | 可核算时写 `kind: "reasoned_answer_not_source_answer_key"`、答案和必要步骤；不能核算时为空并说明缺失信息；用户提供的标准答案另注明来源 |
| `trainingRequest` | 按用户当前要求记状态；明确暂缓用 `recorded_deferred_by_user`，仅归档用 `not_requested_archive_only`；无实施证据时 `completionEvidence: null` |

例如，用户称“这道是错题”，照片的可见答案却与推算答案相同：同时记录 `reportedAsWrong: true` 和 `reviewStatus: "needs_clarification_visible_answer_matches_derived_answer"`，记录可见答案，原始错误答案未知；不据此推断孩子的错误原因。

`contextEvidence`、`teacherMarks`、`clarification` 等按实际证据补充。修订已有记录时增加修订说明与新原话引用，旧照片、旧原话保持可追溯。格式化记录不是原始语料，二者均应保存。

## 工具边界

现有 `corpus/tools/build_index.py`、`verify.py` 面向地区公开试卷及其 `metadata.json` 格式。错题使用 `records.json`，不伪装为公开试卷的 `metadata.json`，不为了接入而改写公开试卷目录或计数。
