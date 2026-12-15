((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathSzRatio = factory();
})(globalThis, () => {
  'use strict';

  const bars = (...rows) => ({ kind: 'review-bars', rows });
  const part = (size, text = '', tone = 'same') => ({ size, text, tone });
  const row = (name, ...parts) => ({ name, parts });
  const groups = (name, count, size) => row(name, ...Array.from({length: count},
    (_, i) => part(size, '', i % 2 ? 'accent' : 'same')));
  const step = (id, title, prompt, expected, hint, targets, meta = {}) => ({
    id, title, prompt, hint, targets,
    fields: [Array.isArray(expected) ? {label:'选一项', expected:expected[0], options:expected} :
      {label:'填数字', expected}], ...meta
  });
  const signal = (q, index, value) => q.fields[index].expected === value ? [] : [{index, value:String(value)}];

  function ratio(q) {
    const [a,b,swap] = q.parameters;
    const [more,less] = swap ? ['黄花','红花'] : ['红花','黄花'];
    const n = a*b;
    const base = q.form === 'find-base';
    const scaled = q.form === 'find-scaled';
    const one = base ? '？' : a;
    const total = scaled ? '？' : n;
    const divisor = base ? b : a;
    const whole = row(more + ' ' + total + ' 朵', part(n));
    const unit = row(less + ' ' + one + ' 朵', part(a));
    // 求倍数时不预先画出所有分组，避免直接数出答案。
    const diagram = bars(unit, base || scaled ? groups(more+' '+total+' 朵，分成 '+b+' 份',b,a) :
      row(more+' '+n+' 朵',part(a,'第一份','accent'),part(n-a)));
    return [
      step('base-flower','找到一份','把哪种花的朵数看作一份？',[less,more],
        '读一读“是谁的几倍”，把“的”前面的花看作一份。',[0]),
      step('measure','看清要找的量', '题目要你求什么？',
        base ? ['一份有几朵','一共有几份'] : scaled ? ['几份合起来有几朵','一份有几朵'] : ['有几份','相差几朵'],
        base ? '把长条分成几份，短条和其中一份一样长。' : scaled ?
          '短条是一份，想想长条由几份拼成。' : '把短条沿着长条摆一摆，看能摆多少次。',[0],
        {requires:['base-flower'],diagram:bars(unit,whole)}),
      step('operation','选择算法', '根据线段图，应该怎样算？',
        scaled ? [a+' × '+b,a+' ＋ '+b] : [n+' ÷ '+divisor,n+' － '+divisor],
        scaled ? '每份一样多，把这些份合起来。' : base ? '已知总数和份数，求平均每份有多少。' :
          '求长条里有几条短条，用长条表示的数量除以一份的数量。',[0],
        {diagram,requires:['measure'],signals:signal(q,0,scaled?a+b:n-divisor)})
    ];
  }

  function reverse(q) {
    const [a,b] = q.parameters;
    const diagram = bars(row('女生 '+a+' 个',part(a-b),part(b,'多 '+b+' 个','accent')),
      row('男生 ？个',part(a-b)));
    return [
      step('larger','判断谁做得多','哪一组多做了 '+b+' 个中国结？',['女生','男生'],
        '找出“比男生多做”说的是谁。',[0]),
      step('boys','找出较少的量','男生做了多少个中国结？',a-b,
        '从女生的长条中去掉多出的部分。',[0],{diagram,requires:['larger']}),
      step('total','求全班合计','求全班做的中国结总数，还要把男生做的个数和哪个数相加？',
        [a+' 个',b+' 个'],'合计时要加上女生做的全部中国结。',[0],
        {diagram,requires:['boys'],signals:signal(q,0,a+' － '+b)})
    ];
  }

  function trip(q) {
    const [cars,teams,k] = q.parameters;
    const people = cars*teams;
    const seats = teams+k-1;
    const capacity = cars*seats;
    return [
      step('capacity','求座位总数','全部车共有多少个学生座位？',capacity,
        '每辆车的座位一样多，按车数把各辆车的座位合起来。',[0],
        {diagram:bars(groups(cars+' 辆车，每辆 '+seats+' 个座位',cars,seats))}),
      step('compare-seats','比较人数与座位','座位数和人数相比怎么样？',
        [['少','一样多','多'],['一样多','少','多'],['多','一样多','少']][k],
        '两条线段从同一处开始，一样长表示每人正好有座。',[0],
        {requires:['capacity'],diagram:bars(row('学生 '+people+' 人',part(people)),row('座位 '+capacity+' 个',part(capacity)))}),
      step('team-total','选择要分的数量','到馆后要把什么平均分成队？',['全体学生','全部座位'],
        '先不看车辆，把要参加活动的人找出来。',[1]),
      step('team-operation','选择分队算式','哪道算式能求出每队人数？',
        [people+' ÷ '+teams,people+' － '+teams],'用实际学生人数除以队数。',[1],
        {requires:['team-total'],diagram:bars(groups(people+' 人平均分成 '+teams+' 队',teams,cars))})
    ];
  }

  function sticks(q) {
    const [a,b,c,d] = q.parameters;
    const used=a*b, rest=c*d, total=used+rest;
    return [
      step('pattern-size','读懂图案','摆一个图案需要几根小棒？',a,
        '找出“每个用”后面的数。',[0]),
      step('used','求已用数量','求摆图案用去的根数，应该怎样算？',
        [a+' × '+b,a+' ＋ '+b],'每个图案用的根数相同，按图案数合计。',[0],
        {requires:['pattern-size'],diagram:bars(groups(b+' 个图案，每个用 '+a+' 根',b,a))}),
      step('left','求剩余数量','可以拿去扎捆的小棒有几根？',rest,
        '从总数里减去摆图案已经用掉的部分。',[1],
        {requires:['used'],diagram:bars(row('共 '+total+' 根',part(used,'摆图案','accent'),part(rest,'剩余')))}),
      step('bundle','求捆数','求能扎几捆，要把剩下的根数除以几？',c,
        '看清每捆有几根。每捆的根数和每个图案用的根数不同。',[1],
        {requires:['left'],signals:signal(q,1,rest)})
    ];
  }

  function packs(q) {
    const [a,b]=q.parameters;
    return [
      step('two-turns','试拿两次','拿两次共取走多少颗？',2*a,'两次拿走的数量一样，把它们合起来。',[0],
        {diagram:bars(groups('两次，每次 '+a+' 颗',2,a))}),
      step('exact','想想正好拿完','正好拿完的数量有什么特点？',
        ['能分成完整的几组','最后一组可以少一颗'],'每一组都要有 '+a+' 颗，最后也不能剩下。',[0]),
      step('previous','找相邻的整组数','拿 '+(b-1)+' 次一共取走多少颗？',a*(b-1),
        '用每次拿的颗数乘拿的次数，再检查下一次能拿够吗？',[0],
        {requires:['two-turns','exact'],diagram:bars(groups((b-1)+' 次，每次 '+a+' 颗',b-1,a))})
    ];
  }

  return Object.freeze({'find-base':ratio,'find-multiple':ratio,'find-scaled':ratio,
    'reverse-total-choice':reverse,'trip-groups':trip,'sticks-left':sticks,'whole-packs':packs});
});
