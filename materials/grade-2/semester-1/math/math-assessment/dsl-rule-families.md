# 数学期末综合练习 DSL 复用规则

以提交 `6da9e34` 的题库 `1.2` 为准。按 `streamTypes` 和 `formsFor(typeId)` 核对 **50 类、213 种登记问法**，包含座位场景的四种问法。上一份 [逐问法审计](dsl-audit.md) 记录表达模型与实际样题，本页进一步回答哪些问法能从同一套关系组合出来。

[典型组合](#典型组合) · [复用规则及问法清单](#复用规则及问法清单) · [单独定义的问法](#单独定义的问法) · [验证](#验证)

[DSL 子题设计](dsl-subquestions.md)说明如何让原题、分步追问和讲解引用同一份推导。

## 归并结果

| 规则范围 | 套数 | 覆盖问法 |
| --- | ---: | ---: |
| 同一套规则覆盖多个现有问法 | 30 | 204 |
| 仅对应一个现有问法的专门定义 | 9 | 9 |
| 合计 | **39** | **213** |

这里的一套规则，是一份可以独立评审的数量关系、过程或求解目标，再配上允许变化的维度。例如「比较量、参照量、相差量」是一套，已知哪一方、求哪个量、是否追问合计是它的维度。两题同样用乘法或求最值，只能说明它们共享引擎操作。若题意仍需单独解释，例如「令总等待最短」和「保证赢」，就各有自己的规则。

每个问法只计入一个主要归属。跨规则的部分在条目里注明，例如「先按价目表取条件，再求总价」同时复用查表与计价。板块、题型和问法 ID 保留给选题、复测和历史；可以用一组规则加显式列出的合法组合生成登记项。39 是按上述粒度得到的一版设计拆分。实现工作另含图表、题面、追问策略、素材和旧题恢复。

## 典型组合

### 有向差与合计覆盖 6 种问法

共享两条关系：比较量等于参照量加或减差，两方的合计等于两量之和。下面的组合来自现行出题，问法保留原 ID。

| 已知 | 按顺序问 | 实例 | 结果 |
| --- | --- | --- | --- |
| 二班 24 人，一班比二班多 6 人 | 比较量 | `known-reference:24-6-1` | 30 |
| 同上 | 比较量、合计 | `compare-and-sum:24-6-1` | 30、54 |
| 二班 24 人，二班比一班多 6 人 | 参照量 | `known-compared:24-6-1` | 18 |
| 同上 | 参照量、合计 | `reverse-and-sum:24-6-1` | 18、42 |
| 两个人分别有 24 张、18 张卡片 | 相差量 | `comparison/more-or-less` | 6 |
| 两盒合计 42 个，其中一盒多 6 个 | 比较量、参照量 | `given-sum-and-gap:18-6` | 24、18 |

前四条可由「已知哪一方」与「是否追加合计」两轴登记。单问与合计的参数范围分别配置。第五条把两方给出、取差。第六条给总量和差，额外检查整数解及奇偶，仍然消费同两条关系。 [差量的生成器](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-variants.js#L194) · [总差同给的生成器](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-enrichment.js#L260)

### 连续两步加减可以声明事件和所求快照

用「原有 38 本，第一次变化 22 本，第二次变化 7 本」的实际参数。两步分别绑定为借出或放回，现行三种事件序列再各配两种所求。

| 事件序列 | 只问最后 | 问第一次变化后和最后 |
| --- | ---: | --- |
| 借出 22、放回 7 | 23 | 16、23 |
| 借出 22、再借出 7 | 9 | 16、9 |
| 放回 22、借出 7 | 53 | 60、53 |

倒推、公交和库存复用同一类有序状态。倒推反过来走事件，公交读取每站发车后的快照，库存把事件渲染成表格。爬杆另外需要在白天爬完、夜滑还未发生时检查是否结束，所以另立状态阶段规则。 [两步变化的原始注册](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-variants.js#L238) · [爬杆终止条件](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-enrichment.js#L203)

### 商、余数、向上取整来自同一个关系

现行题库用 27 和 4 能造出下面三题。配置中要显式写出要保留的是全部需求、预算上限还是满份及余量。

| 实例 | 目标 | 答案 |
| --- | --- | --- |
| `all-with-extra:4-6-3-1`，27 人同时过河，每船限 4 人 | 覆盖全部需求的最小份数 | 7 条 |
| `budget-extra:4-6-3-1`，27 元买 4 元一盒的彩笔 | 预算内能买的最大整份数 | 6 盒 |
| `full-packs-and-left:4-6-3`，27 个面包装袋，每袋必须满 4 个 | 取整份数和余数 | 6 袋、3 个 |

固定费用、已有容器、余量恰好为零，以及问「能否达到最低购买量」，都能增加到同一套参数和目标定义中。 [容量、预算与余数的现行规则](../../../../../dist/exercises/grade-2/semester-1/math/math-assessment-extensions.js#L158)

### 遇到同样的算式，仍要核对所表达的对象

- **一维计数。** 长 14 米、每段 2 米，直绳 `length-to-cuts:7-2-0` 要剪 6 次，闭环 `length-to-cuts:7-2-1` 要剪 7 次。两者共用空间拓扑。`cuts-and-time:7-2-2` 则给 7 声钟响，每声相隔 2 分钟，问 6 个间隔和 12 分钟。钟声这个子分支走相邻事件关系，可复用等距点规则。
- **分配与筛选。** 用 0、1、2 摆两位偶数时，`even-numbers:0-1-2` 的有效数是 10、12、20。改成两位可重复且不要求偶数，`reusable-digit:0-1-2` 有 6 个。上衣裤子搭配和柜格分配走同一类角色选择：各角色给候选域，再声明是否全异、是否允许特定组合。
- **选择观察与读取观察。** 错标签 `incorrect-labels:1-0` 要从 2 号盒抽，因为每一种可能的抽取结果都能确定摆法。天平 `weighing-light-ball:9-0` 已给定平衡，可以直接排除左右盘。这两种问法共享观察排除，但各自有语义约束和观测表。 [切分与观察实例](dsl-audit.md#边界实例)

## 复用规则及问法清单

每条保留现有题型和问法 ID，便于程序核对及评审对照。

### 1. 数位条件下的单步加减 · 15 种

和、差与操作数的关系共用，个位是否跨十由位值规则检查。

**组合维度**　加或减、操作数位数、未知位置、是否进退位、个位为零或恰跨十、是否另问进退位。

**接入时核对**　保留补未知的逆运算和凑十、破十等解析步骤。

- 两位数进位加法 `carry`：`exact-ten`、`over-ten`、`one-digit`
- 两位数退位减法 `borrow`：`zero-ones`、`borrow-ones`、`one-digit`
- 20 以内加减 `within-twenty`：`plain-add`、`bridge-add`、`plain-subtract`、`bridge-subtract`
- 百以内不进位不退位加减 `no-carry-borrow`：`plain-add`、`plain-subtract`
- 数位与计算检查 `place-value`：`carry-check`
- 算式比较与求未知数 `equation-relation`：`missing-addend`、`missing-subtraction`

### 2. 多步算式的求值顺序 · 13 种

用有序算式树表达先算的子式和最终式。

**组合维度**　两个运算符、子式所在侧、括号、第一步得数、比较两棵算式树。

**接入时核对**　「乘除优先」解析与式子展示共用算式树。题面比较实例只用当前题库实际支持的运算组合。

- 连加与连减 `same-add-sub`：`add-add`、`subtract-subtract`
- 加减混合计算 `mixed-add-sub`：`add-subtract`、`subtract-add`
- 乘加与乘减的顺序 `order`：`left-add`、`right-add`、`left-subtract`、`right-subtract`、`division-mixed`
- 有小括号的加减 `parentheses`：`subtract-sum`、`sum-then-subtract`、`subtract-difference`
- 算式比较与求未知数 `equation-relation`：`compare-expressions`

### 3. 十进制位权与换位 · 3 种

两位数由两位数字及位权确定。

**组合维度**　组数或换位、交换后求差、差除以 9 的系数、示例数。

**接入时核对**　显式保留正反相减的方向与绝对差，例子与答案用同一恒等式。

- 数位与计算检查 `place-value`：`compose`、`swap-digits`
- 数与算式的规律 `number-pattern`：`reversed-digit-difference`

### 4. 等量分组与分层 · 29 种

总量等于份数乘每份量，可正求或反推，并把同一关系放到多层或多个分组里。

**组合维度**　哪个量已知、份数或每份量变化、单层或多层、目标字段、是否先合并或比较。

**接入时核对**　直接题、折叠、手掌估量共用数量关系。口诀文案、先合并包数的算式选择、不同分组计划可做成绑定或显式组合步骤。

- 表内乘法 `product`：`multiplication`、`sum-to-product`、`recite-tables`、`zero-and-one`、`repeated-versus-two-addends`
- 按口诀补乘数 `missing-factor`：`missing-left`、`missing-right`
- 表内除法 `quotient`：`division`、`missing-dividend`、`missing-divisor`
- 乘加与乘减的顺序 `order`：`grouped-add`、`grouped-subtract`
- 每份一样多，求总数 `equal-total`：`equal-sets`、`read-choice-of-package`、`count-including-self`
- 平均分，求每份数 `equal-share`：`share-stickers`
- 按每份数量分组，求份数 `equal-groups`：`pack-blocks`、`same-book-two-readers`、`regroup-total`
- 选择合适的长度单位 `length-unit`：`body-ruler`
- 米和厘米换算比较 `length-convert`：`fold-in-equal-parts`
- 分层计算与合并分组 `nested-groups`：`total-at-two-levels`、`share-combined`、`reverse-per-level`、`scale-per-group`、`share-across-shelves`
- 根据问题选择运算 `problem-target`：`product-minus`、`compare-products`、`multiply-and-compare`

### 5. 整数乘积的候选约束 · 6 种

把两个整数因子的乘积交给等式与上下界筛选。

**组合维度**　固定哪个因子、严格或含等号的上下界、最小或最大、两因子相等、唯一整除方案。

**接入时核对**　共用候选求解。检查答案所求是每排人数、排数还是总量，避免把多个可行候选误当唯一。

- 按口诀补乘数 `missing-factor`：`below-product`、`above-product`、`inclusive-inequality`
- 同时满足多个条件 `combined-constraints`：`factor-range`、`square-in-range`、`equal-rows-in-range`

### 6. 商余与容量预算 · 10 种

总量等于整份数乘每份量再加余量，且余量小于一份。

**组合维度**　是否必须覆盖全部、整份或零余量、已有份数、固定费用、最低目标、输出商或余数。

**接入时核对**　向上取整、向下取整和再问余量由明确的目标决定。新增容器数量设非负，预算不足一份时也有定义。

- 全部装下至少需要多少 `minimum-needed`：`all-exact`、`all-with-extra`、`add-capacity`
- 按限制最多能取多少 `maximum-affordable`：`budget-exact`、`budget-extra`、`full-packs-and-left`、`pay-fee-first`
- 平均分，求每份数 `equal-share`：`share-with-left`
- 根据问题选择运算 `problem-target`：`leftover-only`
- 同时满足多个条件 `combined-constraints`：`budget-and-minimum`

### 7. 有向差与合计 · 6 种

比较量等于参照量加或减差，两量可以再求和。

**组合维度**　已知哪一方、问差还是另一方、正推或反推、是否追加合计、是否已知差和总量反求两方。

**接入时核对**　「已知差」4 种问法可由两个维度登记。总差联立额外检查同奇偶、非负和唯一整数解。

- 求多几或少几 `comparison`：`more-or-less`
- 已知多几或少几，求数量 `given-difference`：`known-reference`、`compare-and-sum`、`known-compared`、`reverse-and-sum`
- 用总数和差找两个量 `sum-and-difference`：`given-sum-and-gap`

### 8. 计价与同量比较 · 7 种

数量乘单价得到行金额，多行可合计，也可折成单位成本。

**组合维度**　从文字或表格取价、求总价或找零、比较单价或相同总量的整包成本。

**接入时核对**　保留币值单位、同价、整包可行及表格绑定。可复用同一行计价关系求未知件数。

- 乘后再加，求合计 `buy-together`：`bill`、`price-list`
- 两种包装比单价 `unit-price`：`compare-packages`、`compare-labels`、`same-quantity`
- 每份一样多，求总数 `equal-total`：`select-table-row`
- 根据问题选择运算 `problem-target`：`same-story-new-question`

### 9. 可用座位与需求 · 6 种

筛出可用桌，求座位容量，再扣已占和比较到场人数。

**组合维度**　桌型、停用、已占、到场、恰好/够且有余/不足、问够不够或问差几人。

**接入时核对**　读图、等号判作够、诊断性漏计或误计停用桌、复测去重各有明确字段。座位容量与最少装几份可以复用不等式，座位题额外需要场景和诊断数据。

- 先算再比较够不够 `enough`：`seating-exact`、`seating-surplus`、`seating-deficit`、`seating-shortage`、`remaining-capacity`、`mixed-capacity`

### 10. 单量事件的正推与逆推 · 13 种

沿事件顺序更新一个数量。当前事件可描述为加减固定量，或按倍率变化再加减。

**组合维度**　事件顺序、正推或倒推、问初态/中间/末态/累计、按站分组、文字或表格。

**接入时核对**　倍率与加减的逆操作按逆序执行，分半须整除。公交的先下后上、库存不为负等检查发生在事件之间。

- 应用题中连续两步加减 `two-step`：`return-after`、`middle-return-after`、`lend-twice`、`middle-lend-twice`、`refill-then-lend`、`middle-refill-then-lend`、`total-used-and-left`
- 根据变化倒推原数 `reverse-operation`：`before-giving`、`before-receiving`、`undo-two-changes`、`half-and-extra`
- 跟踪连续的数量变化 `state-tracking`：`bus-stops`、`stock-table`

### 11. 两端增减与总量守恒 · 4 种

同一次变化对两个量作相反更新。

**组合维度**　往哪一端变、一次或多次、给变化求两端或给相等目标反求变化。

**接入时核对**　转移限制源量和非负状态；两端距离限制不越界；移到相等时需有唯一整数转移量。

- 米和厘米换算比较 `length-convert`：`move-to-next-sign`
- 跟踪连续的数量变化 `state-tracking`：`transfer-containers`、`two-transfers`
- 用总数和差找两个量 `sum-and-difference`：`transfer-to-equal`

### 12. 阶段循环与停止 · 2 种

重复白天爬升、未到顶才夜滑的状态过程。

**组合维度**　目标高度、升滑量、问首次到顶或指定日的两个阶段。

**接入时核对**　必须在两事件之间查终止；预设夜滑后答案时，该阶段须确实发生。

- 跟踪连续的数量变化 `state-tracking`：`climb-and-slip`、`height-after-slide`

### 13. 错式还原 · 2 种

错误与正确表达式共享同一个原数，由错误结果逆求原数，再代入正确式。

**组合维度**　错运算符或错操作数、只问正确结果或同时问原数。

**接入时核对**　另设错误表达式与可见观察。通用算式求值和逆推可以共用。

- 根据错算还原正确结果 `calculation-recovery`：`wrong-operator`、`wrong-number`

### 14. 带单位的换算与比较 · 7 种

同一维度的量换成统一单位后求值、比较或相减。

**组合维度**　米/厘米或小时/分钟、正反换算、等值或近界、是否做减法。

**接入时核对**　单位维度、倍率和答题格要求为整数时的整除。时间长度与一天中的时刻用不同类型。

- 米和厘米换算比较 `length-convert`：`equal-units`、`near-unit`、`convert-length`、`mixed-length-difference`
- 小时和分钟换算比较 `time-convert`：`equal-units`、`near-unit`、`convert-hours-minutes`

### 15. 生活尺度素材 · 3 种

从审核过的实物、尺寸属性及合理选项生成估测题。

**组合维度**　物品、被测属性、米或厘米、问单位或最合理数值。

**接入时核对**　物品尺度及干扰值需要人审。确定的单位换算、选项检查和渲染由程序完成。

- 选择合适的长度单位 `length-unit`：`small-object`、`large-object`、`estimate-object`

### 16. 点阵的行列与计数 · 4 种

由同一点位或逐行占用结构得到相同加数、份数、总数或对应算式。

**组合维度**　按行或按列、是否齐整、哪行多点或缺点、算答案还是选算式。

**接入时核对**　图和计算由同一占用数据生成。判断算式的行列语义，并校验选项等价和唯一性。

- 看图理解相同加数 `array`：`rows`、`uneven-rows`、`missing-dot`、`select-expression`

### 17. 一维坐标与沿路长度 · 8 种

端点、位置、中点及有序路径共用坐标关系。

**组合维度**　起点是否为零、选哪一端、问距离或位置、单程/往返/折回、比较顺序、已跑或剩余。

**接入时核对**　折回按各段绝对差累加。路牌写明同一直线与方向，尺图和表格使用同一刻度。

- 看尺子量长度 `ruler`：`zero-mark`、`offset-mark`、`offset-and-compare`、`compare-pencil`、`place-endpoint`、`folded-rope-markings`
- 米和厘米换算比较 `length-convert`：`road-sign`、`middle-runner`

### 18. 重叠拼接 · 2 种

拼接后的净长是各原段长度之和减去每个接头的重叠。

**组合维度**　段数、接头数、是否等长、问净长/原段/重叠。

**接入时核对**　链式的接头数为段数减一，条件须保证题面里的重叠可以按给定结构计算。

- 米和厘米换算比较 `length-convert`：`overlap-joined`、`overlap-at-many-joins`

### 19. 射线夹角与角的分类 · 5 种

根据共同顶点和射线得到夹角，再分锐直钝。

**组合维度**　旋转、目标类别、识别一个角、从候选补角、各类别个数。

**接入时核对**　候选补角应唯一，三角形来自有效几何场景，渲染和分类共用角度。

- 辨认锐角、直角和钝角 `angle`：`acute`、`right`、`obtuse`、`complete-corner`、`count-corners`

### 20. 图形外轮廓与内边 · 5 种

图形的外边、内部线段和外轮廓拐点由同一场景派生。

**组合维度**　多边形或一排方块、问外边/内边/合计或外角。

**接入时核对**　拼缝不计作外轮廓，边上的共线节点不构成新角；线段按题面的计数约定处理交点。

- 数图形的边和线段 `segments`：`outline`、`interior`、`all-segments`、`three-counts`
- 辨认锐角、直角和钝角 `angle`：`right-corner-combination`

### 21. 等距点与间隔 · 7 种

相邻点的距离相等，点集按直线或环形确定边界。

**组合维度**　由点求距或由距求点、包含哪端、闭环、单侧或双侧、问两人中间。

**接入时核对**　闭环合并首尾的同一点；钟声子分支也可复用按事件计相邻间隔。

- 等距排列中的间隔数 `intervals`：`distance-from-flags`、`flags-from-distance`、`one-end`、`no-ends`、`around-closed-path`、`lamps-two-sides`、`position-among-runners`

### 22. 一维切割与用时 · 4 种

根据初始开闭状态，把切数、段数和用时联在一起。

**组合维度**　直绳或绳圈、已知段长或切数、单根或多根、是否再乘每次耗时。

**接入时核对**　闭环第一剪改变形态，直段切开后才增加段数。同一登记问法里的钟声子分支复用等距事件间隔，按情境选择分支。

- 等距排列中的间隔数 `intervals`：`cuts-and-time`、`length-to-cuts`、`recover-original-length`、`separate-logs`

### 23. 时刻、时长与钟面 · 11 种

时刻可投影到钟面，两个时刻可形成时段。

**组合维度**　整五分/非整五分、长短针、跨整点、向前或向后、活动区间、比较顺序、钟面或表格。

**接入时核对**　短针角度随分钟移动；求活动总时长按区间合计，休息不算；给两个钟面时不要在文字泄露数值。

- 读钟面时刻 `clock`：`five-minute-marks`、`minute-marks`、`later-same-hour`、`clock-plus`、`hand-position`
- 求经过的时间 `elapsed`：`same-hour`、`cross-hour`、`latest-start`、`activity-with-break`、`compare-calendar`、`two-clock-faces`

### 24. 按角色选项与组合 · 7 种

为每个角色选一个对象，按约束过滤可能的分配再计数。

**组合维度**　十位个位/衣裤/人和柜格、允许重复、全异、可选域、配对限制、必选对象、预算。

**接入时核对**　有序数位、不同人分配、同一购买组合使用各自明确的身份与去重规则。预算走共享计价关系。

- 按顺序搭配或摆两位数 `arrangement`：`outfits`、`two-digit-numbers`、`even-numbers`、`one-pair-excluded`、`one-to-one`、`reusable-digit`
- 同时满足多个条件 `combined-constraints`：`required-item`

### 25. 相对方位与回程 · 3 种

用同一坐标方向体系表达参照点和有向路段。

**组合维度**　交换目标与参照、读位置、沿原路返回、多个路段。

**接入时核对**　返回需同时逆序和逐段取反，方向从与题面一致的坐标定向读取。

- 辨认方向与看路线 `direction`：`opposite-direction`、`read-map`、`route-undo`

### 26. 对面视角的物体顺序 · 2 种

从对面观察时反转可见对象的相对顺序。

**组合维度**　目标是左还是右、是否先移除一个对象。

**接入时核对**　删除和视角反转的顺序需明确。两问法用同一视点关系与选择投影。

- 从对面观察左右顺序 `view`：`opposite-view`、`remove-one`

### 27. 等步长与基准修正 · 4 种

用基准加「每份差乘份数」表达线性增减。

**组合维度**　填序列的某项、比较相邻口诀、以 10 为每份基准、求变化量/份数/实际总量。

**接入时核对**　等差序列在约定的规律族内判唯一，乘法修正的方向从每份差决定。

- 数与算式的规律 `number-pattern`：`equal-jumps`、`round-to-ten-product`、`nearby-product`、`equal-target-around-ten`

### 28. 周期位置与重复计数 · 5 种

按约定起点索引周期数组，拆整组与前缀，或对多周期取交集。

**组合维度**　中间或组末、重复颜色、单点取值或前缀计数、单周期或双周期。

**接入时核对**　一基位置与零基取模转换、余段到底数了哪些位置、重合总数包含起始点。

- 按周期找指定位置 `cycle-position`：`middle-position`、`last-position`、`repeated-colors`、`count-through-position`、`meet-two-periods`

### 29. 按属性查询、分类和汇总 · 9 种

对象记录保留身份与属性，筛选、分组和计数在同一份数据上完成。

**组合维度**　按人名或单一/多重属性查值、相减或求和、读取符号表、换分类维度、补缺份额、识别分类依据。

**接入时核对**　识别分类依据须有可区分的线索；补缺须知分类互斥及全覆盖；符号计数用图例倍率。

- 筛选对象和已知条件 `select-conditions`：`subset-total`、`two-properties`、`nearby-distractor`、`sum-table-column`
- 分类、计数和整理数据 `classification`：`choose-rule`、`count-pictogram`、`regroup`、`missing-and-compare`、`classify-by-two-steps`

### 30. 观察与排除 · 2 种

先列满足条件的状态，再按观察结果排除状态。

**组合维度**　已给观察求剩余结论，或找一个能在每种观察结果下唯一确定结论的动作。

**接入时核对**　错标签的抽色表和天平的称量结果表分别定义。两者共用枚举、观察和唯一性检查。

- 根据条件排除和推理 `logic-deduction`：`incorrect-labels`、`weighing-light-ball`

## 单独定义的问法

以下 9 条在现有题库中各自保留一份规则。其中 5 条可以直接组合已有运算、候选或事件机制，仍需单独写明题目的关系或目标。另 4 条需要专门的空间语义、几何定理或博弈能力。图表和生活素材也有独立的渲染或审核工作，见各归属规则。

### 31. 选择一个可用除法解答的问题 · 1 种

候选项是另一个小问题，带有所求量、已知量和运算。

**可用已有机制组合**　选可由除法回答的一项，再取它的数值。

**接入时核对**　单独定义问题选择和数值格的依赖。计价、求商和唯一选择复用已有规则。

- 平均分，求每份数 `equal-share`：`choose-division-question`

### 32. 绕盒站位与所见侧面 · 1 种

站位、侧面和法向之间有对应关系。

**需专门的领域规则**　站位旋转、贴图位置、所问侧面。

**接入时核对**　单独定义侧面可见性。复用方位坐标和场景渲染。

- 从对面观察左右顺序 `view`：`four-faces`

### 33. 立体物体的轮廓投影 · 1 种

根据物体形状、摆放和观察方向得到外轮廓。

**需专门的领域规则**　立体形状、视向和选项顺序。

**接入时核对**　单独定义投影表或几何投影。复用空间坐标与唯一选项。

- 从对面观察左右顺序 `view`：`flat-view-of-solid`

### 34. 网格长方形计数 · 1 种

每个长方形由横竖各两条格线唯一确定。

**可用已有机制组合**　行列数、是否包含正方形、边界去重。

**接入时核对**　单独声明什么算一个可数对象。选择与计数共用组合原语。

- 数图形的边和线段 `segments`：`rectangles-on-grid`

### 35. 排队的总等待评分 · 1 种

给定顺序后，每人等待时间为前面所有人的处理时间之和。

**可用已有机制组合**　待排序的处理时间、取最小总等待。

**接入时核对**　单独定义目标函数。排列搜索、事件累计与求最值可以复用。

- 找最优方案 `optimization`：`queue-order`

### 36. 轮流取石子的胜负 · 1 种

取走最后一颗获胜，双方轮流选合法行动。

**需专门的领域规则**　初始量、每次可取范围、先手与终局。

**接入时核对**　需要对所有对手回应检查存在制胜后续；共用候选枚举，单独定义对抗求解。

- 找最优方案 `optimization`：`take-stones`

### 37. 平面切分的最大可达块数 · 1 种

每刀新增块数由有效交点决定。

**需专门的领域规则**　切线条数、不可挪动或叠放、可实现的一般位置。

**接入时核对**　单独记录上界依据与能达到上界的布局。不能用一条绳的每切多一段推断。

- 找最优方案 `optimization`：`cake-cuts`

### 38. 鸡兔数量与带权总量 · 1 种

两类数量相加得头数，乘各自的腿数再相加得腿数。

**可用已有机制组合**　各类腿数、两种总量、求各类正整数数量。

**接入时核对**　单独定义两个观测总量及从全当一种开始的解析。方程唯一性与人数范围可复用。

- 用总数和差找两个量 `sum-and-difference`：`two-and-four-legs`

### 39. 同龄增长下的年龄倍数 · 1 种

两个人同时长同样的岁数，年龄差保持不变，求满足倍数的未来年份。

**可用已有机制组合**　起始年龄、指定倍数、所求时距。

**接入时核对**　单独定义共用时间变量和年龄倍数约束。复用整系数方程求解以及正整数和唯一解检查。

- 用总数和差找两个量 `sum-and-difference`：`age-difference`

## 验证

- 按题库逐条核对题型和问法 ID。本页的 39 套规则覆盖 213 种问法，每个问法在清单里出现一次。
- 针对共享关系单独写了临时计算对照。差量和合计验证 6 种问法，商余和容量预算验证 10 种，两步加减验证 6 种。**共核验 22 种问法的 114,159 组可出题参数，以及 7,370 组应过滤参数。** 有效实例逐组与现行标准答案和本地判分对照。
- 现有覆盖和追问回归共 18 项通过。39 套是对整库的规则设计，临时验证覆盖上述关系，图形、追问、历史恢复和完整 DSL 解释器仍需在接入时分别验证。
