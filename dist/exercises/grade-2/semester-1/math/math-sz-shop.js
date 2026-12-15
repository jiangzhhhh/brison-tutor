((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathSzShop = factory();
})(globalThis, () => {
  'use strict';

  const table = (headers, ...rows) => ({ kind: 'table', headers, rows });
  const row = (name, ...sizes) => ({ name, parts: sizes.map(size => ({ size, text: String(size) })) });
  const bars = (...rows) => ({ kind: 'review-bars', rows });
  const signal = (index, value) => [{ index, value }];
  function probe(id, title, prompt, answer, hint, targets, diagram, extra = {}) {
    const field = Array.isArray(answer) ? { label: '选一项', expected: answer[0], options: answer } :
      { label: '填数字', expected: answer };
    return { id, title, prompt, fields: [field], hint, targets, diagram, ...extra };
  }

  // Only partition the longer bar after checking the unit independently.
  function multiples(q, index, large, small, total, unit) {
    const diagram = bars(row(large, total), row(small, unit));
    const gap = total - unit;
    return [
      probe('multiple-unit', '辨认一份量', `求${large}的价钱是${small}的几倍，把谁的价钱看作一份？`,
        [small, large], '看“是”后面的物品，把它的价钱看作一份。', [index], diagram),
      probe('multiple-method', '分清相差与倍数', `求 ${total} 元里有几个 ${unit} 元，选哪个算式？`,
        [`${total} ÷ ${unit}`, `${total} － ${unit}`, `${total} ＋ ${unit}`],
        '想一想，求有几份和求多出几元有什么不同。', [index],
        bars(row(large, ...Array(total / unit).fill(unit)), row(small, unit)),
        { requires: ['multiple-unit'], signals: gap === q.fields[index].expected ? [] : signal(index, gap) })
    ];
  }

  function shop(q) {
    const [rubber, times, toy] = q.parameters;
    const ticket = table(['付款', '玩具', '橡皮'], ['50 元', toy+' 元', rubber+' 元']);
    return [
      probe('spent', '合计实际花费', '买一个玩具和一块橡皮要付多少元？', toy + rubber,
        '只合计买下的两种物品。', [0], ticket),
      probe('change', '区分花费与找回', '付了 50 元，怎样求找回的钱？',
        ['50 元减去花费', '50 元加上花费', '直接填花费'], '付款分成花掉和找回的两部分。', [0],
        bars(row('付款', 50), row('花费', toy, rubber)),
        { requires:['spent'], signals:signal(0,toy+rubber) }),
      probe('division-target', '辨认除法问题', '哪种问法是在求一个量里有多少份？',
        ['是几倍', '贵多少元', '共多少元'], '合并求总价，比较差价求多出的部分。', [1],
        table(['笔袋','橡皮'],[rubber*times+' 元',rubber+' 元'])),
      ...multiples(q, 2, '笔袋', '橡皮', rubber*times, rubber)
    ];
  }

  function craft(q) {
    const [fan, times, knot, count] = q.parameters;
    const mask = fan * times;
    const goods = table(['脸谱','漆扇'],[mask+' 元',fan+' 元']);
    return [
      probe('basket', '选出两件商品', '求一个脸谱和一把漆扇的总价，不需要哪一行？',
        ['中国结','脸谱','漆扇'], '在原表里找要买的两件物品。', [0], q.diagram),
      probe('combine', '合计总价', '把这两件商品的价钱合起来，用什么方法？',
        ['加法','乘法','减法'], '两种价钱不同，不能按同一个价钱算两件。', [0], goods, {requires:['basket']}),
      probe('knot-count', '确认总价对应的个数', `${knot*count} 元是几个中国结的总价？`,
        count, '找到中国结，再看数量一栏。', [1], q.diagram, {signals:signal(1,knot*count)}),
      probe('knot-price', '由总价求单价', '每个中国结同样贵，求一个的价钱用哪个算式？',
        [`${knot*count} ÷ ${count}`,`${knot*count} × ${count}`,`${knot*count} － ${count}`],
        '把总价平均分，每一份是一个中国结的价钱。', [1],
        bars({ name:`共 ${knot*count} 元`, parts:Array.from({length:count},()=>({size:1,text:'？'})) }),
        {requires:['knot-count']}),
      ...multiples(q, 2, '脸谱', '漆扇', mask, fan)
    ];
  }

  function scores(q) {
    const [an,b,c] = q.parameters;
    const qing = an*b+c, more = an*2-c;
    const pair = bars(row('小青',qing),row('小安',an));
    return [
      probe('score-order','比较多少','小安和小青，谁跳得多？',['小青','小安'],
        '先比两人的下数。',[0],pair),
      probe('score-gap','判断相差的部分','要算小安少跳几下，选哪个算式？',
        [`${qing} － ${an}`,`${qing} ＋ ${an}`],'把两人一样多的部分去掉。',[0],pair,
        {requires:['score-order'],signals:signal(0,qing+an)}),
      probe('score-sum','找到比较的总数','小青和小安合起来跳了几下？',qing+an,
        '把两人的下数相加。',[1,2],bars(row('两人合计',qing,an))),
      probe('score-extra','补上多跳的部分','小林的下数怎样从两人的合计数得到？',
        [`再加 ${more}`,`再减 ${more}`],'小林比两个人合起来还多。',[1,2],
        bars(row('两人合计',qing+an),row('小林',qing+an,more)),
        {requires:['score-sum'],signals:signal(1,qing+an)}),
      probe('score-base','找倍数的基准','求小林跳的下数是小安的几倍，应除以谁的下数？',
        ['小安','小青','小林'],'把小安的下数看作一份。',[2],
        table(['小林','小安'],['两人合计再加 '+more,an]),{requires:['score-extra']})
    ];
  }

  function subtract(q) {
    const [ball,times] = q.parameters;
    const bat = ball*times;
    return [
      probe('gap-question','分清所求','用减法比较两种商品的价钱，可以问什么？',
        ['贵多少元','是几倍','一共多少元'],'找出问差价的一项。',[0],q.diagram),
      probe('higher-price','确认被减数','一副球拍和一个球，价钱较高的是多少元？',bat,
        '在表中比较两个单价。',[1],q.diagram),
      probe('price-gap','去掉相同部分','求差价，要从较高的价钱里减去多少元？',ball,
        '看较短的线段表示多少钱。',[1],bars(row('球拍',bat),row('球',ball)),{requires:['higher-price']})
    ];
  }

  function product(q) {
    const [price,count] = q.parameters;
    const goods = q.relationFigure;
    return [
      probe('fan-unit','找到单价',`把 ${price} 元看成单价，买的是哪种商品？`,
        ['漆扇','脸谱'],'对照单价表，找到对应物品。',[0],goods),
      probe('fan-count','分清单价和数量',`用 ${price} 元乘 ${count} 求漆扇的总价，${count} 表示什么？`,
        ['漆扇的把数','一个脸谱的价格'],'同一个数在新问题里可以表示不同的量。',[0],goods,{requires:['fan-unit']}),
      probe('fan-repeat','用连加理解乘法',`${count} 把漆扇共多少钱，就是把几个 ${price} 元相加？`,
        count,'每一把都是一组。',[1],{kind:'array',rows:count,columns:price}),
      probe('fan-add','从一组到多组',`照这样算，两把漆扇要多少元？`,price*2,
        '每把的价钱相同，先算两把。',[1],goods,{requires:['fan-repeat']})
    ];
  }

  function division(q) {
    const [a,b,,groups] = q.parameters;
    const diagram = q.relationFigure;
    return [
      probe('pencil-known','辨认已知量',`题目中的 ${a} 表示什么？`,groups?['每盒支数','盒数']:['盒数','每盒支数'],
        '看这个数后面跟着支还是盒。',[0],diagram),
      probe('pencil-unit','补全问题', '未知量应该用什么单位？',groups?['盒','支']:['支','盒'],
        '已经知道的量不必再问。',[0],diagram,{requires:['pencil-known']}),
      probe('pencil-total','找出被除数','要分的铅笔一共有多少支？',a*b,
        '先看分装前的铅笔总数。',[1],diagram),
      probe('pencil-check','用乘法验算',`哪个算式能检验 ${a*b} ÷ ${a} 的商？`,
        [`商 × ${a} ＝ ${a*b}`,`商 ＋ ${a} ＝ ${a*b}`],
        '每盒支数乘盒数就是总支数。',[1],diagram,{requires:['pencil-total']})
    ];
  }

  function exclude(q) {
    const [a,b]=q.parameters;
    const diagram=q.relationFigure;
    return [
      probe('candy-share','等分和分组',`把 ${a*b} 颗糖平均装进 ${a} 袋，求每袋几颗，用什么运算？`,
        ['除法','减法'],'每袋一样多。',[0],diagram),
      probe('candy-groups','求份数',`把 ${a*b} 颗糖每 ${a} 颗分一袋，求袋数，用什么运算？`,
        ['除法','减法'],'想一共有几组。',[0],diagram),
      probe('candy-rest','判断是否分组','吃掉一些糖，求还剩几颗，用什么运算？',
        ['减法','除法'],'从原来的糖中去掉吃掉的部分。再看原题要求选能用还是不能用除法的。',[0],
        bars(row('原来',a*b),row('吃掉',a)),{requires:['candy-share','candy-groups']})
    ];
  }

  function song(q) {
    const [lines,chars]=q.parameters;
    return [
      probe('verse-data','按单位选条件','求儿歌的字数，应该用哪组条件？',
        ['行数和每行字数','节气数和季节数'],'看问题最后问的是字还是节气。',[0],q.relationFigure),
      probe('verse-total','合并相同的组',`每行 ${chars} 个字，一共 ${lines} 行，用什么方法求字数？`,
        ['乘法','除法'],'每个点代表一个字，按行合起来。',[0],{kind:'array',rows:lines,columns:chars},{requires:['verse-data']}),
      probe('season-data','找出总量','平均分节气，要分的是多少个节气？',24,
        '先从题干中找到节气总数。',[1],q.relationFigure),
      probe('season-groups','确定份数','按春夏秋冬平均分，要分成几份？',4,
        '一个季节算一份。',[1],table(['春','夏','秋','冬'],['？','？','？','？']),{requires:['season-data']})
    ];
  }

  return Object.freeze({
    'shop-questions':shop, 'linked-score':scores, 'craft-market':craft, 'choose-subtraction':subtract,
    'compose-product':product, 'complete-division':division, 'exclude-division':exclude, 'song-lines':song
  });
});
