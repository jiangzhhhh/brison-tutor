((root, factory) => {
  const sources = factory();
  if (typeof module === 'object' && module.exports) module.exports = sources;
  else root.MathAssessmentSources = sources;
})(globalThis, () => {
  'use strict';

  const slots = Object.freeze([
    'mental', 'vertical', 'length', 'representation', 'clock', 'angles',
    'application', 'view', 'paper', 'arrangement', 'application', 'support'
  ]);
  const exam = (district, page, question) => Object.freeze({
    paper: `广州${district}卷`, question, page, documentId: `2020-广州市${district}区-math`
  });
  const brison = (date, question) => Object.freeze({
    paper: 'Brison 的练习', question, documentId: `brison-errors/${date}`
  });
  const teacher = Object.freeze({ paper: '老师期末复习指导', question: '表内除法' });
  const byForm = new Map();
  const bySlot = new Map();

  function add(slot, typeId, forms, action, ...refs) {
    const source = Object.freeze({ slot, tier: slot === 'support' ? 'support' : 'core', action, refs: Object.freeze(refs) });
    const entries = bySlot.get(slot) ?? [];
    for (const form of forms) {
      byForm.set(`${typeId}/${form}`, source);
      entries.push(Object.freeze({ typeId, form }));
    }
    bySlot.set(slot, entries);
  }

  add('mental', 'product', ['multiplication'], '直接计算表内乘法',
    exam('天河', 3, '第13题'), exam('花都', 4, '第16题'));
  add('mental', 'product', ['recite-tables'], '补完整的乘法口诀',
    exam('天河', 3, '第11题'), exam('黄埔', 2, '第4题'));
  add('mental', 'missing-factor', ['missing-left', 'missing-right'], '根据积补乘数',
    exam('白云', 1, '一·第2题'), exam('越秀', 3, '第10题'));
  add('mental', 'missing-factor', ['below-product'], '确定方框里能填的最大乘数',
    exam('白云', 2, '二·第3题'), exam('越秀', 3, '第11题'));
  add('mental', 'no-carry-borrow', ['plain-add', 'plain-subtract'], '口算百以内不进位加法和不退位减法',
    exam('白云', 1, '一·第1题'), exam('荔湾', 3, '第15题'));
  add('mental', 'order', ['left-add', 'right-add', 'right-subtract'], '先算乘法，再算加法或减法',
    exam('天河', 4, '第13题'), exam('花都', 4, '第16题'));
  add('mental', 'parentheses', ['subtract-sum', 'subtract-difference'], '先算括号里面，再做减法',
    exam('天河', 4, '第14题'), exam('荔湾', 4, '第16题第（6）小题'));
  add('vertical', 'carry', ['written-column'], '按数位对齐，写进位和得数',
    exam('白云', 1, '一·第3题'), exam('花都', 4, '第17题'), exam('黄埔', 5, '第17题'));
  add('vertical', 'borrow', ['written-column'], '按数位对齐，写退位和得数',
    exam('天河', 4, '第14题'), exam('越秀', 1, '第3题'), exam('黄埔', 5, '第17题'));

  add('length', 'length-unit', ['small-object', 'large-object'], '选厘米或米',
    exam('白云', 1, '二·第1题'), exam('黄埔', 1, '第1题'));
  add('length', 'length-convert', ['equal-units', 'near-unit'], '比较米和厘米表示的长度',
    exam('荔湾', 1, '第1题'), exam('黄埔', 2, '第6题'));
  add('length', 'length-convert', ['convert-length'], '换算米和厘米',
    exam('天河', 2, '第5题'));
  add('length', 'ruler', ['zero-mark', 'offset-mark'], '读尺子的起止刻度，求长度',
    exam('白云', 1, '二·第2题'), exam('荔湾', 2, '第8题'), exam('黄埔', 1, '第2题'));
  add('representation', 'array', ['write-array-expression'], '从等量分组的图中取数并写乘法算式',
    exam('荔湾', 1, '第3题'), exam('花都', 1, '第1题'), exam('越秀', 2, '第5题'));

  add('clock', 'clock', ['five-minute-marks'], '读钟面并写出时和分',
    exam('天河', 3, '第9题'), exam('花都', 2, '第8题'), exam('黄埔', 2, '第5题'));
  add('clock', 'clock', ['later-same-hour', 'clock-plus'], '读出原时刻，再推算过几分钟后的时刻',
    exam('黄埔', 3, '第10题'));
  add('clock', 'elapsed', ['two-clock-faces'], '读两个钟面并算经过的时间',
    exam('荔湾', 1, '第5题'));
  add('clock', 'time-convert', ['equal-units', 'near-unit'], '比较时和分表示的时长',
    exam('荔湾', 1, '第1题'), exam('黄埔', 2, '第6题'));
  add('clock', 'time-convert', ['convert-hours-minutes'], '换算时和分',
    exam('天河', 2, '第5题'));
  add('angles', 'angle', ['acute', 'right', 'obtuse'], '辨认锐角、直角和钝角',
    exam('天河', 1, '第2题'), exam('花都', 3, '第11题'), exam('黄埔', 3, '第11题'));
  add('angles', 'angle', ['count-corners'], '按锐角、直角和钝角分类计数',
    exam('越秀', 4, '第17题第（3）小题'));
  add('angles', 'segments', ['outline'], '数外轮廓的线段',
    exam('越秀', 4, '第17题第（1）小题'));

  add('application', 'comparison', ['more-or-less'], '求两种数量相差多少',
    exam('花都', 1, '第3题'), exam('天河', 5, '第20题第（2）小题'));
  add('application', 'given-difference', ['known-reference'], '根据已知的量和相差数求另一个量',
    exam('白云', 2, '二·第4题'), exam('黄埔', 5, '第18题'));
  add('application', 'given-difference', ['compare-and-sum'], '先求另一个量，再求总数',
    exam('荔湾', 4, '第18题'), exam('黄埔', 5, '第19题'));
  add('application', 'two-step', ['return-after'], '根据先减少再增加的变化求最后的数量',
    exam('白云', 4, '四·第4题'));
  add('application', 'two-step', ['lend-twice'], '根据连续两次减少求剩余数量',
    exam('花都', 5, '第22题'));
  add('application', 'two-step', ['total-used-and-left'], '先求一共用去多少，再求还剩多少',
    exam('天河', 3, '第12题'), exam('越秀', 4, '第20题'));
  add('application', 'equal-total', ['equal-sets', 'select-table-row'], '按每份数量和份数求总数或总价',
    exam('荔湾', 4, '第20题第（2）小题'), exam('花都', 5, '第23题'), exam('黄埔', 5, '第20题'));
  add('application', 'equal-total', ['read-choice-of-package'], '分别求同规格买多份和不同规格各买一份的数量',
    exam('越秀', 3, '第14题'));
  add('application', 'buy-together', ['bill'], '把多份商品的总价和一份商品的单价相加',
    exam('天河', 5, '第20题第（3）小题'), exam('越秀', 5, '第21题第（1）小题'), exam('黄埔', 6, '第22题第（2）小题'));
  add('application', 'enough', ['seating-exact', 'seating-surplus', 'seating-deficit'], '算座位总数，再判断够不够',
    exam('花都', 5, '第24题'));
  add('application', 'intervals', ['distance-from-flags'], '数两端之间的间隔，再用每段的长度求全长',
    exam('荔湾', 4, '第17题'));

  add('view', 'view', ['match-perspectives'], '把观察者与看到的视图配对',
    exam('白云', 2, '二·第6题'), exam('天河', 1, '第1题'), exam('荔湾', 3, '第14题'),
    exam('越秀', 4, '第18题'), exam('黄埔', 3, '第13题'));
  add('paper', 'ruler', ['paper-segment'], '用尺画指定长度的线段',
    exam('天河', 1, '第3题'), exam('荔湾', 2, '第11题'), exam('黄埔', 4, '第14题'));
  add('paper', 'angle', ['paper-angle'], '从给定点画出指定类型的角',
    exam('白云', 3, '三·第5题'), exam('花都', 5, '第19题'), exam('黄埔', 4, '第15题'));
  add('arrangement', 'arrangement', ['two-digit-numbers'], '用不重复的数字卡片摆两位数并数种数',
    exam('黄埔', 2, '第7题'));

  add('support', 'quotient', ['division', 'missing-dividend', 'missing-divisor'], '计算表内除法或补算式里的数', teacher);
  add('support', 'equal-share', ['share-stickers'], '已知总量和份数，求每份的数量', teacher);
  add('support', 'equal-groups', ['pack-blocks'], '已知总量和每份的数量，求可以分几份',
    teacher, brison('2026-11-17', '第21题第（2）小题'));
  add('support', 'equal-share', ['choose-division-question'], '根据同一组条件选能用除法解决的问题',
    brison('2026-11-17', '错题001'));
  add('support', 'unit-price', ['compare-packages', 'compare-labels'], '分别计算单价，再比较两种包装',
    brison('2026-11-17', '错题002'));
  add('support', 'number-pattern', ['nearby-product'], '用相邻乘法口诀推算乘积',
    brison('2026-11-17', '错题004'));
  add('support', 'number-pattern', ['round-to-ten-product'], '先凑整十，再减去多算的部分',
    brison('2026-12-03', '第4题'));
  add('support', 'intervals', ['cuts-and-time'], '先找分段操作次数，再求总用时',
    brison('2026-12-03', '第5题'));

  const measurement = question => Object.freeze({
    paper: '长度与线段练习', question, documentId: 'brison-errors/2026-12-15'
  });
  add('support', 'enough', ['rope-supply'], '判断剩绳是否够用', measurement('015'));
  add('support', 'ruler', ['place-marks'], '从同一处量距离', measurement('013'));
  add('support', 'ruler', ['broken-scale'], '量破损尺', measurement('016'));
  add('support', 'length-unit', ['height-clues'], '匹配身高', measurement('008'));
  add('support', 'length-convert', ['sort-mixed'], '混合单位排序', measurement('002'));
  add('support', 'length-convert', ['track-left'], '比较已走和剩余路程', measurement('010、011'));
  add('support', 'length-convert', ['cut-fold'], '对折剪绳', measurement('004'));
  add('support', 'length-convert', ['equal-poles'], '比较水深', measurement('012'));
  add('support', 'length-convert', ['near-far'], '比较最近和最远距离', measurement('007'));
  add('support', 'segments', ['segment-divisions'], '反推添点数', measurement('图2附题'));
  add('support', 'segments', ['collinear-pairs'], '按起点数线段', measurement('014'));

  for (const entries of bySlot.values()) Object.freeze(entries);
  const noEntries = Object.freeze([]);
  const entriesFor = slot => bySlot.get(slot) ?? noEntries;
  const forForm = (typeId, form) => byForm.get(`${typeId}/${form}`);
  // 龙岗诊断卷各板块总分；综合卷补充同一板块的问法，不虚构分值。
  const longgang = [
    [32, 'exchange-notes square-sequence count-money compare-cash paired-sequence equal-products split-product equal-jumps below-product missing-left missing-right missing-addend missing-subtraction missing-divisor compare-expressions offset-mark fold-in-equal-parts recite-tables compare-and-sum return-after'],
    [14, 'closest-sum reasonable-length reverse-total-choice count-expressions choose-subtraction pay-exact table-family exclude-division whole-packs find-base single-price repeated-versus-two-addends nearby-product equal-sets select-expression'],
    [18, 'cash-change multiplication division written-column add-add subtract-subtract subtract-add add-subtract convert-length plain-add plain-subtract'],
    [11, 'circle-sharing draw-multiple circle-two-ways unfold-paper paper-segment'],
    [25, 'trip-groups sticks-left song-lines compose-product craft-market budget-notes complete-division shop-questions linked-score exchange-price find-multiple find-scaled choose-division-question pack-blocks share-stickers same-book-two-readers regroup-total compare-packages compare-labels seating-exact seating-deficit']
  ].map(([weight, forms]) => ({ weight, forms: new Set(forms.split(' ')) }));

  const references = {
    'count-money':'B1', 'pay-exact':'B12', 'compare-cash':'B10', 'paired-sequence':'B7',
    'equal-products':'B16', 'split-product':'A14', 'table-family':'A7', 'exclude-division':'A9',
    'whole-packs':'A10', 'find-base':'B13', 'find-scaled':'A16', 'find-multiple':'A25',
    'single-price':'B15', 'exchange-price':'A24', 'complete-division':'B23', 'shop-questions':'B23', 'linked-score':'A25',
    'draw-multiple':'B20', 'circle-two-ways':'A21', 'unfold-paper':'B21'
  };
  const futian = {
    'exchange-notes':['23.6','24.4'], 'cash-change':['26.4'], 'square-sequence':['23.10'],
    'closest-sum':['26.2'], 'reasonable-length':['26.6'], 'reverse-total-choice':['23.14'],
    'count-expressions':['26.7'], 'circle-sharing':['24.17','26.18'], 'trip-groups':['24.20'],
    'sticks-left':['23.21'], 'song-lines':['26.20'], 'choose-subtraction':['26.10'],
    'compose-product':['26.21'], 'craft-market':['26.21'], 'budget-notes':['23.22','24.22']
  };
  function shenzhenSource(question) {
    if (Object.hasOwn(futian,question?.form)) {
      return {tier:'core',action:question.shenzhenLabel,refs:futian[question.form].map(ref=>{
        const [year,number]=ref.split('.');
        return {paper:'深圳福田 20'+year+(year==='26'?' 课堂素养综合练习':' 期末卷'),
          question:'第 '+number+' 题',documentId:'futian/f'+year+'.pdf'};
      })};
    }
    const ref = references[question?.form];
    if (!ref) return;
    const diagnostic = ref.startsWith('B');
    return {tier:'core', action:question.shenzhenLabel ?? "辨认数量关系", refs:[{
      paper:'深圳龙岗 2025 '+(diagnostic?'期末诊断卷':'期末综合卷'),
      question:'第 '+ref.slice(1)+' 题', documentId:'2025-2026-sources/'+(diagnostic?'lg':'la')+'.pdf'
    }]};
  }
  const sourceFor = question => {
    const form = question?.form === 'seating-compare' ? 'seating-exact' : question?.form;
    return forForm(question?.typeId, form) ?? shenzhenSource(question);
  };
  return Object.freeze({ slots, longgang, entriesFor, forForm, sourceFor });
});
