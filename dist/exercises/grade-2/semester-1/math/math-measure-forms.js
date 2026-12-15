((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./measure-bank.js'));
  else root.MathMeasureForms = factory(root.measureQuestion);
})(globalThis, measure => {
  'use strict';

  function register({ field, item, result, bits, range }, add) {
    const select = (label, options, expected) => ({ label, options, expected });
    const table = (headers, ...rows) => ({ kind: 'table', headers, rows });
    const bars = (...rows) => ({ kind: 'review-bars', rows: rows.map(([name, a, b]) => ({
      name, parts: [{ size: a }, { size: b, tone: 'accent' }]
    })) });
    const probe = (prompt, expected, hint) => ({
      id: 'relation', title: '找出数量关系', prompt, hint, fields: [field('填数字', expected)]
    });
    function form(type, id, label, domains, solve) {
      add(type, id, label, domains, (...values) => {
        const [question, relationProbe, follow, relationFigure] = solve(...values);
        const targets = question.fields.map((_, index) => index);
        const measureSteps = [
          { ...relationProbe, targets },
          { ...follow, id: 'compare-parts', title: '再看各部分', requires: ['relation'], targets }
        ];
        return { ...question, measureSteps, relationFigure };
      }, true);
    }

    for (const reverse of bits) {
      form('segments', reverse ? 'segment-divisions' : 'collinear-pairs',
        reverse ? '按线段总数反推添点数' : '按起点数同一直线上的线段', [range(3, 6)], n => {
          const q = measure(3, 1, n - 3);
          if (reverse) return [
            result(`一条线段已有两个端点。在中间添几个不同的点，用所有标出的点作端点，正好能数出 ${q.answer} 条不同的线段？`,
              n - 2, `共有 ${n} 个点时，${q.explanation}去掉原有的两个端点，要添 ${n - 2} 个点。`, '添点数'),
            probe(`先试一试，连同两端共 ${n-1} 个点时，能数出几条线段？`, (n-1)*(n-2)/2, '按起点依次往右连，只有两个点时只能连一条。'),
            probe(`在这 ${n-1} 个点的右边再添一个点，会多出几条线段？`, n-1, '每个旧点都能与新点连成一条线段。'),
            { kind: 'point-line', labels: q.labels.slice(0,-1), example: true }
          ];
          return [
            result(q.prompt, q.answer, q.explanation, '条数', { diagram: { kind: 'point-line', labels: q.labels } }),
            { ...probe('只从 A 向右连，可以连到几个点？', n - 1, q.hint), diagram: { kind: 'point-line', labels: q.labels, arcs: 1 } },
            { ...probe('改从 B 向右连，还能连到几个点？', n-2, '不要再连回 A，沿着直线向右数。'), diagram: { kind: 'point-line', labels: q.labels, arcs: 1 } },
            { kind: 'point-line', labels: q.labels }
          ];
        });
    }

    form('length-convert', 'near-far', '同侧与两侧的最近、最远距离', [range(2, 6), range(1, 5)], (b, gap) => {
      const a = b + gap;
      return [
        item(`在一条直线上，甲距星号 ${a} 厘米，乙距星号 ${b} 厘米。甲、乙最近和最远相距多少厘米？`,
          [field('最近（厘米）', gap), field('最远（厘米）', a + b)],
          `在同一侧时最近，${a}－${b}＝${gap}（厘米）。在两侧时最远，${a}＋${b}＝${a+b}（厘米）。`),
        probe('甲固定在星号右边，乙有几个可能的位置？', 2, '从星号向左、向右各量一次。'),
        probe('甲和乙都在星号右侧时，两人相距多少厘米？', gap, '把两段重合的部分去掉。'),
        table(['甲距星号', '乙距星号'], [a+' 厘米', b+' 厘米'])
      ];
    });

    form('length-convert', 'equal-poles', '看等长竹竿露出的长度比水深', [range(1, 5), range(1, 4), bits], (a, d, swap) => {
      const short = a * 5, long = short + d * 5;
      const [x, y] = swap ? [long, short] : [short, long];
      const deep = swap ? '乙池' : '甲池';
      return [
        item(`两根同样长的竹竿竖直插到池底。甲池的竹竿露出水面 ${x} 厘米，乙池的露出 ${y} 厘米。哪个池更深？深多少厘米？`,
          [select('更深的池', ['甲池', '乙池'], deep), field('深多少厘米', long-short)],
          `竹竿一样长，露出越少，水下部分越长。${deep}更深，深 ${long}－${short}＝${long-short}（厘米）。`),
        probe('露出较少的那根竹竿露出了多少厘米？', short, '只比较两根竿露在水面上的部分。'),
        probe('两根竿露出水面的部分相差多少厘米？', long-short, '两段露出的长度相减。'),
        bars([`甲池 · 露出 ${x} 厘米`, x, 60-x], [`乙池 · 露出 ${y} 厘米`, y, 60-y])
      ];
    });

    form('length-convert', 'cut-fold', '对折后剪开，展开看各段', [range(1, 9)], a => [
      item(`把一根 ${4*a} 米长的绳子对折，在折好后的正中间把两层一起剪断。剪成几段？最长的一段比最短的一段长多少米？`,
        [field('段数', 3), field('相差（米）', a)],
        `展开后有两个剪口。三段依次长 ${a}、${2*a}、${a} 米，相差 ${2*a}－${a}＝${a}（米）。`),
      probe('剪刀同时剪过两层，展开后原绳上有几个剪口？', 2, '在每一层的中间各标一个剪口。'),
      probe('折好后，每层从一端到剪口有多少米？', a, '对折后长度减半，再从中间剪开，又减半。'),
      bars(['上层 · 中间剪', a, a], ['下层 · 中间剪', a, a])
    ]);

    form('length-convert', 'track-left', '从剩余路程求已走路程和差', [range(7, 10), range(1, 3), range(1, 4), bits], (u, v, d, swap) => {
      const total = u*10;
      const [x, y] = swap ? [v*5, (v+d)*5] : [(v+d)*5, v*5];
      return [
        item(`甲、乙从同一起点沿同一条路去终点。甲走了 ${total-x} 米，还剩 ${x} 米。乙还剩 ${y} 米。乙走了多少米？两人相距多少米？`,
          [field('乙已走（米）', total-y), field('相距（米）', d*5)],
          `全长 ${total-x}＋${x}＝${total}（米）。乙走了 ${total}－${y}＝${total-y}（米）。剩余路程相差 ${Math.max(x,y)}－${Math.min(x,y)}＝${d*5}（米）。`),
        probe('从起点到终点一共多少米？', total, '把甲已走和剩下的两段合起来。'),
        probe('从终点往回看，两人剩下的路程相差多少米？', d*5, '用较长的剩余路程减较短的。'),
        bars([`甲 · 已走 ${total-x} 米 · 还剩 ${x} 米`, total-x, x], [`乙 · 还剩 ${y} 米`, total-y, y])
      ];
    });

    form('length-convert', 'sort-mixed', '按长度从短到长排列', [range(2, 9), range(1, 8), range(0, 3)], (a, b, shift) => {
      const values = [a*10+' 厘米', '1 米', (100+b*10)+' 厘米', '2 米'];
      const order = [2, 0, 3, 1].map(i => (i+shift)%4);
      const ids = values.map((_, i) => order.indexOf(i)+1);
      return [
        item(`把这些长度从短到长排列，依次填序号。\n${order.map((i,j) => '①②③④'[j]+values[i]).join('，')}。`,
          ids.map((id,i) => field(`第 ${i+1} 个序号`, id)),
          `1 米是 100 厘米，2 米是 200 厘米。从短到长是 ${values.join('、')}，序号为 ${ids.join('、')}。`),
        probe('1 米是多少厘米？', 100, '先把所有长度换成厘米。'),
        probe('2 米是多少厘米？', 200, '两个 100 厘米合起来。'),
        table(['米','厘米'], ['1','？'], ['2','？'])
      ];
    });

    form('length-unit', 'height-clues', '根据身高条件匹配人物', [range(92, 99), range(1, 5), bits], (h, a, swap) => {
      const low = 110+a*5, high = low+5;
      const [x,y] = swap ? [high,low] : [low,high];
      return [
        item(`三人的身高分别是 ${low} 厘米、${h} 厘米、${high} 厘米。小林不到 1 米，小禾比小雨${swap?'高':'矮'}一点。三人各高多少厘米？`,
          [field('小林（厘米）',h),field('小禾（厘米）',x),field('小雨（厘米）',y)],
          `只有 ${h} 厘米不到 1 米。剩下的两个数中，${high} 比 ${low} 大，所以小禾高 ${x} 厘米，小雨高 ${y} 厘米。`),
        probe('三人中，不到 1 米的那个人高多少厘米？',h,'找出小于 100 的数。'),
        probe('小禾和小雨中，较高的那个人有多少厘米？', high, '在剩余的两个身高中挑较大的。'),
        table(['小林','小禾与小雨相比'],['不到 1 米',swap?'高一点':'矮一点'])
      ];
    });

    form('ruler', 'broken-scale', '求破损尺能量的最大长度', [range(24,39),range(81,98)], (a,b) => [
      result(`一把米尺两端都断了，只剩下刻度 ${a} 到刻度 ${b} 的一段。一次最长能量多少厘米？`,b-a,
        `两端刻度相减，${b}－${a}＝${b-a}（厘米）。`,'厘米'),
      probe('从较小的刻度量到刻度 40，是几厘米？',40-a,'先从左端数到下一个整十刻度，再数到 40。'),
      probe('从刻度 40 量到右端，有多少厘米？', b-40, '从右端的刻度减去 40，最后把两段合起来。'),
      table(['左端','中间','右端'],[a,40,b])
    ]);

    form('ruler', 'place-marks', '从同一起点标出多个位置', [range(1,4),range(2,4),range(5,8)], (s,a,b) => [
      item(`树在尺的刻度 ${s} 处。沿尺向右，在离树 ${a} 厘米处插旗，离树 ${b} 厘米处放球。旗和球分别在哪个刻度？`,
        [field('旗的刻度',s+a),field('球的刻度',s+b)],
        `两次都从树量起。旗在 ${s}＋${a}＝${s+a}，球在 ${s}＋${b}＝${s+b}。`),
      probe('量球离树的距离时，应从哪个刻度开始？',s,'找树的位置。'),
      probe('球比旗离树远多少厘米？', b-a, '两个距离从同一个地方量起。'),
      table(['树的刻度','旗离树','球离树'],[s,a+' 厘米',b+' 厘米'])
    ]);

    form('enough', 'rope-supply', '连续用去两段后判断够不够', [range(4,9),range(2,6),range(3,8),range(0,3)], (a,b,left,k) => {
      const total = a+b+left, need = left+k-1, answer = left>=need?'够':'不够';
      return [
        item(`一捆绳长 ${total} 米，第一次用去 ${a} 米，第二次用去 ${b} 米。一共用去多少米？还要用 ${need} 米，剩下的够吗？`,
          [field('共用（米）',a+b),select('剩下的够吗',['够','不够'],answer)],
          `共用 ${a}＋${b}＝${a+b}（米），剩 ${total}－${a+b}＝${left}（米）。还要 ${need} 米，${left===need?'正好够':answer}。`),
        probe('第一次用完后剩多少米？',total-a,'从原长中减去第一次用去的长度。'),
        probe('两次用完后还剩多少米？', left, '从第一次用完剩下的米数中再减去第二次用的。'),
        table(['原长','第一次用','第二次用'],[total,a,b])
      ];
    });
  }
  return { register };
});
