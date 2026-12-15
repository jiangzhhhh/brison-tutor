// 新练习在此登记；路径相对于 dist/index.html。
window.EXERCISES = [
  {
    id: 'measure-lab', grade: 2, semester: 1, subject: 'math',
    title: '测量与图形', subtitle: '分类练习与随机闯关',
    description: '量长度、搭积木、拼竹竿、数线段。',
    tags: ['测量', '空间', '计数'],
    path: 'exercises/grade-2/semester-1/math/measure-lab.html',
    storage: {
      currentKey: 'brison-tutor:progress:measure-lab:v1', schemaVersion: 1,
      bankVersion: '2', legacyPrefixes: ['brison-tutor:progress:measure-lab:'],
      validate(record) {
        const between = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
        const validItem = i => i && Number.isSafeInteger(i.seed) && i.seed > 0 &&
          (between(i.type, 3) || i.type === 5) && between(i.level, 3) &&
          Array.isArray(i.tries) && i.tries.every(t => between(t, 99)) &&
          Array.isArray(i.marks) && i.marks.every(k => between(k, [7, i.level+1, 0, 45, 0, i.level+1][i.type])) &&
          (i.ribbon === undefined || (i.type === 0 && i.ribbon &&
            ['move','change','read','length','explain','check'].includes(i.ribbon.stage) &&
            between(i.ribbon.position,6) && Array.isArray(i.ribbon.choices) &&
            [i.ribbon.readings,i.ribbon.checks].every(a => Array.isArray(a) && a.every(v => between(v,99))) &&
            (i.ribbon.stage !== 'check' || Number.isSafeInteger(i.ribbon.seed)))) &&
          (i.slide === undefined || between(i.slide, 50)) &&
          (i.first === undefined || between(i.first, i.level+2)) &&
          typeof i.draft === 'string' && /^\d{0,2}$/.test(i.draft);
        const data = record.data;
        return record.exerciseId === 'measure-lab' && Array.isArray(data?.runs) &&
          (data.active === -1 || between(data.active, data.runs.length-1)) &&
          data.runs.every(r => r && between(r.mode, 5) && Array.isArray(r.items) &&
            (r.continuous === true
              ? r.mode !== 4 && !r.legacy && r.items.length === r.index+1 && r.items.every(i=>i?.type===r.mode)
              : r.items.length === (r.mode === 4 ? (r.legacy || record.bankVersion === "1" ? 8 : 10) : 4)) &&
            between(r.index, r.items.length) && r.items.every(validItem));
      }
    }
  },
  {
    id: 'semantic-blocks', storage: {currentKey: 'semantic-blocks-v4', schemaVersion: 4, bankVersion: 4, legacyPrefixes: ['semantic-blocks-v']}, grade: 2, semester: 1, subject: 'chinese',
    title: '语义积木', subtitle: '拆出骨干，拼懂一个故事',
    description: '阅读短文，完成缩句、事件排序和标题选择。',
    tags: ['缩句', '事件排序', '选择标题'],
    path: 'exercises/grade-2/semester-1/chinese/semantic-blocks.html'
  },
  {
    id: 'punctuation',
    storage: {
      currentKey: 'brison-tutor:progress:punctuation:v3', schemaVersion: 3, bankVersion: '2.1', legacyPrefixes: [],
      auxiliaryKeys: ['brison-tutor:progress:punctuation:migration:v2-v3'],
      validate: record => record.exerciseId === 'punctuation' && window.PunctuationTraining.validData(record.data)
    },
    grade: 2, semester: 1, subject: 'chinese',
    title: '标点应用', progressTitle: '标点应用 · 随机闯关', subtitle: '拖标点填空，在句子里找位置',
    description: '按题型练习七类标点用法，也可参加随机闯关。',
    tags: ['拖拽填空', '直接插入'],
    path: 'exercises/grade-2/semester-1/chinese/punctuation.html',
    shelfPath: 'exercises/grade-2/semester-1/chinese/punctuation.html?mode=classified'
  },
  {
    id: 'punctuation-classified', parentId: 'punctuation',
    storage: {
      currentKey: 'brison-tutor:progress:punctuation-classified:v2', schemaVersion: 2,
      bankVersion: '2.1', legacyPrefixes: [], auxiliaryKeys: ['brison-tutor:progress:punctuation-classified:migration:v1-v2'],
      validate: record => record.exerciseId === 'punctuation-classified' && window.PunctuationTraining.validClassifiedData(record.data)
    },
    title: '标点应用 · 分类练习',
    path: 'exercises/grade-2/semester-1/chinese/punctuation.html?mode=classified'
  },
  {
    id: 'reading-quest', storage: {
      currentKey: 'brison-tutor:progress:reading-quest:v1', schemaVersion: 1, bankVersion: '1.0',
      legacyPrefixes: ['brison-tutor:progress:reading-quest:']
    },
    grade: 2, semester: 1, subject: 'chinese',
    title: '中文阅读专项', progressTitle: '中文阅读专项 · 随机闯关',
    description: '按阅读技能自主选题，也可参加中文阅读闯关。',
    tags: ['指代', '时间顺序', '条件', '人物关系'],
    path: 'exercises/grade-2/semester-1/chinese/reading-quest.html',
    shelfPath: 'exercises/grade-2/semester-1/chinese/reading-quest.html?mode=classified'
  },
  {
    id: 'reading-quest-classified', parentId: 'reading-quest',
    storage: {
      currentKey: 'brison-tutor:progress:reading-quest-classified:v1', schemaVersion: 1,
      bankVersion: '1.0', legacyPrefixes: [], auxiliaryKeys: []
    },
    title: '中文阅读专项 · 分类练习',
    path: 'exercises/grade-2/semester-1/chinese/reading-quest.html?mode=classified'
  },
  {
    id: 'chinese-diagnostic',
    storage: {
      currentKey: 'brison-tutor:progress:chinese-diagnostic:v1', schemaVersion: 1,
      bankVersion: '1.4', legacyPrefixes: ['brison-tutor:progress:chinese-diagnostic:']
    },
    grade: 2, semester: 1, subject: 'chinese',
    title: '语文期末综合练习',
    description: '打开接着答，也可以按板块、题型或问法练习。',
    tags: ['期末', '连续练习', '题型分布'],
    path: 'exercises/grade-2/semester-1/chinese/diagnostic.html'
  },
  {
    id: 'math-assessment',
    storage: {
      currentKey: 'brison-tutor:progress:math-assessment:v1', schemaVersion: 1,
      bankVersion: '1.6', legacyPrefixes: ['brison-tutor:progress:math-assessment:']
    },
    grade: 2, semester: 1, subject: 'math',
    title: '数学期末综合练习',
    description: '打开接着答，也可以单练应用题、长度与距离、算式和数位。',
    tags: ['期末', '连续练习', '题型分布'],
    keywords: ['应用题分类练习', '乘除意义与运算顺序', '用除法编题', '交换数位找规律'],
    path: 'exercises/grade-2/semester-1/math/math-assessment.html'
  },
  {
    id: 'arithmetic-foundations', parentId: 'math-assessment',
    storage: {
      currentKey: 'brison-tutor:progress:arithmetic-foundations:v3', schemaVersion: 3, bankVersion: '1.2', legacyPrefixes: [],
      auxiliaryKeys: ['brison-tutor:progress:arithmetic-foundations:migration:v3', 'brison-tutor:progress:arithmetic-foundations:migration:v1-v2'],
      validate: record => record.exerciseId === 'arithmetic-foundations' && window.ArithmeticTraining.validData(record.data)
    },
    grade: 2, semester: 1, subject: 'math',
    title: '乘除意义与运算顺序', progressTitle: '乘除意义与运算顺序 · 随机闯关',
    description: '按题型练习选算式、用除法编题和判断运算顺序，也可参加随机闯关。',
    tags: ['用除法编题', '混合运算'],
    path: 'exercises/grade-2/semester-1/math/arithmetic.html',
    shelfPath: 'exercises/grade-2/semester-1/math/arithmetic.html?mode=classified'
  },
  {
    id: 'arithmetic-foundations-classified', parentId: 'arithmetic-foundations',
    storage: {
      currentKey: 'brison-tutor:progress:arithmetic-foundations-classified:v1', schemaVersion: 1,
      bankVersion: '1.2', legacyPrefixes: [], auxiliaryKeys: [],
      validate: record => record.exerciseId === 'arithmetic-foundations-classified' && window.ArithmeticTraining.validClassifiedData(record.data)
    },
    title: '乘除意义与运算顺序 · 分类练习',
    path: 'exercises/grade-2/semester-1/math/arithmetic.html?mode=classified'
  },
  {
    id: 'math-focus', parentId: 'math-assessment', storage: {currentKey: 'brison-tutor:progress:math-focus:v1', schemaVersion: 1, bankVersion: '2026-11-21.1', legacyPrefixes: ['brison-tutor:progress:math-focus:']}, grade: 2, semester: 1, subject: 'math',
    title: '应用题分类练习', subtitle: '',
    description: '按题型练习最少与最多、倒推、多条件筛选等应用题，也可参加应用题随机闯关。',
    tags: ['应用题', '数量关系', '审题', '计算检查', '随机抽题'],
    path: 'exercises/grade-2/semester-1/math/math-focus.html'
  },
  {
    id: 'math-length', parentId: 'math-assessment',
    storage: {
      currentKey: 'brison-tutor:progress:math-length:v1', schemaVersion: 1,
      bankVersion: '2026-11-29.2', legacyPrefixes: ['brison-tutor:progress:math-length:']
    },
    grade: 2, semester: 1, subject: 'math',
    title: '长度与距离', progressTitle: '长度与距离 · 分类练习',
    description: '五类共 28 题，练习搭接、量绳、读路牌、爬升与下滑和等距位置。支持分类练习和随机闯关。',
    tags: ['长度测量', '数量关系'],
    path: 'exercises/grade-2/semester-1/math/math-length.html'
  },
  {
    id: 'math-length-streak', parentId: 'math-length',
    storage: {
      currentKey: 'brison-tutor:progress:math-length-streak:v1', schemaVersion: 1,
      bankVersion: '2026-11-29.2', legacyPrefixes: ['brison-tutor:progress:math-length-streak:'],
      validate: record => record.exerciseId === 'math-length-streak' && typeof record.updatedAt === 'string' &&
        Number.isFinite(Date.parse(record.updatedAt)) && window.MathStreak.validData(record.data)
    },
    title: '长度与距离 · 随机闯关',
    description: '混合练习五种题型。每类连对两道不同的题目即达标。',
    tags: ['随机抽题', '随机闯关'],
    path: 'exercises/grade-2/semester-1/math/math-length-streak.html'
  },
  {
    id: 'reversed-digits', parentId: 'math-assessment',
    storage: {
      currentKey: 'brison-tutor:progress:reversed-digits:v1', schemaVersion: 1,
      bankVersion: '1.6', legacyPrefixes: ['brison-tutor:progress:reversed-digits:']
    },
    grade: 2, semester: 1, subject: 'math',
    title: '交换数位找规律',
    description: '每轮随机练习 6 道两位数换位相减题，练习求差和倒推数字。',
    tags: ['数位', '9 的乘法', '随机抽题'],
    path: 'exercises/grade-2/semester-1/math/reversed-digits.html'
  },
  {
    id: 'math-thinking',
    storage: {
      currentKey: 'brison-tutor:progress:math-thinking:v1', schemaVersion: 1,
      bankVersion: '1.2', legacyPrefixes: ['brison-tutor:progress:math-thinking:']
    },
    grade: 2, semester: 1, subject: 'math',
    title: '数学思维', progressTitle: '数学思维 · 分类练习',
    description: '15 类推理与数量关系题，每类有 1 道例题和 10 道变式。支持分类练习和随机闯关。',
    tags: ['逻辑推理', '排除法', '倒推', '数图形'],
    path: 'exercises/grade-2/semester-1/math/math-thinking.html'
  },
  {
    id: 'math-thinking-streak', parentId: 'math-thinking',
    storage: {
      currentKey: 'brison-tutor:progress:math-thinking-streak:v1', schemaVersion: 1,
      bankVersion: '1.2', legacyPrefixes: ['brison-tutor:progress:math-thinking-streak:']
    },
    title: '数学思维 · 随机闯关',
    path: 'exercises/grade-2/semester-1/math/math-thinking-streak.html'
  },
  {
    id: 'fruit-labels', parentId: 'math-thinking',
    storage: {
      currentKey: 'brison-tutor:progress:fruit-labels:v1', schemaVersion: 1,
      bankVersion: '1.0', legacyPrefixes: ['brison-tutor:progress:fruit-labels:']
    },
    title: '三个错标签 · 旧记录',
    path: 'exercises/grade-2/semester-1/math/fruit-labels.html'
  },
  {
    id: 'multiplication-trainer', grade: 2, semester: 1, subject: 'math',
    title: '乘法反向训练', subtitle: '乘法表',
    description: '看积填两个乘数，答错或不会的题会再次出现。',
    tags: ['乘法口诀', '反向口算'],
    storage: {
      currentKey: 'brison-tutor:progress:multiplication-trainer:v1', schemaVersion: 1,
      bankVersion: '1.0', legacyPrefixes: ['brison-tutor:progress:multiplication-trainer:'],
      validate: record => record.exerciseId === 'multiplication-trainer' && window.validMultiplicationProgress(record.data)
    },
    path: 'exercises/grade-2/semester-1/math/multiplication-trainer.html'
  },
  {
    id: 'math-streak', parentId: 'math-focus',
    storage: {
      currentKey: 'brison-tutor:progress:math-streak:v1', schemaVersion: 1, bankVersion: '2026-11-21.1', legacyPrefixes: [],
      validate: record => record.exerciseId === 'math-streak' && typeof record.updatedAt === 'string' &&
        Number.isFinite(Date.parse(record.updatedAt)) && window.MathStreak.validData(record.data)
    },
    grade: 2, semester: 1, subject: 'math',
    title: '应用题随机闯关',
    description: '混合练习十类应用题。每类连对两道不同的题目即达标。',
    tags: ['应用题', '随机抽题'],
    path: 'exercises/grade-2/semester-1/math/math-streak.html'
  }
];
