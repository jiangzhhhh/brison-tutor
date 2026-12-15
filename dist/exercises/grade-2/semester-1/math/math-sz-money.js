((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathSzMoney = factory();
})(globalThis, () => {
  'use strict';

  // Only show known amounts, or a value already checked by a prerequisite.
  const row = (title, count, face) => ({ title, count, face });
  const notes = (count, face) => row('纸币', count, face);
  const number = (id, title, prompt, expected, label, hint, rows, targets = [0], meta = {}) =>
    ({ id, title, prompt, hint, targets, fields: [{ label, expected }],
      diagram: { kind: 'sz-money', rows }, ...meta });
  function choose(id, title, prompt, expected, other, hint, rows, targets, meta) {
    const step = number(id, title, prompt, expected, '选一项', hint, rows, targets, meta);
    step.fields[0].options = [expected, other];
    return step;
  }
  const signal = (index, value) => ({ index, value: String(value) });

  function render(el, diagram) {
    const box = document.createElement('div');
    box.style.cssText = 'display:grid;gap:10px;margin:10px 0;min-width:0';
    for (const { title, count, face } of diagram.rows) {
      const group = document.createElement('div');
      const caption = document.createElement('div');
      caption.textContent = title;
      caption.dataset.pinyin = '';
      group.append(caption);
      const strip = document.createElement('div');
      strip.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:stretch';
      for (let i = 0; i < count; i++) {
        const cell = document.createElement('span');
        cell.dataset.pinyin = '';
        cell.textContent = face;
        cell.style.cssText = 'display:grid;place-items:center;flex:1 1 48px;min-height:34px;' +
          'border:1px solid var(--project-primary);border-radius:6px;background:var(--project-soft);' +
          'font-size:15px;font-weight:600;padding:3px';
        if (face.includes('？')) {
          cell.style.borderStyle = 'dashed';
          cell.style.background = 'transparent';
        }
        strip.append(cell);
      }
      group.append(strip);
      box.append(group);
    }
    el.replaceChildren(box);
    return true;
  }

  const builders = {
    'count-money'({ parameters: [yuan, n] }) {
      const jiao = 5 * n;
      return [
        number('count-jiao', '合计角币', '只算这些 5 角，一共是多少角？', jiao, '角',
          '一张算 5 角，按 5 角、10 角、15 角接着数。', [notes(n, '5 角')], [0, 1]),
        number('carry-yuan', '换成整元', `${jiao} 角里有几个完整的 10 角？`, Math.floor(n/2), '个',
          '每两张 5 角放在一起，能换 1 元。数一数有几对。', [notes(n, '5 角')], [0],
          { requires: ['count-jiao'], signals: [signal(0, yuan)] }),
        number('loose-notes', '数零头', '把 5 角的纸币两张配成一对，最后有几张没有配成对？', n%2, '张',
          '每次拿走两张，看看最后还剩一张，还是一张也不剩。', [notes(n, '5 角')], [1],
          { requires: ['count-jiao'], signals: [signal(1, jiao)] })
      ];
    },
    'pay-exact'({ parameters: [n,,small] }) {
      const unit = small ? 5 : 2, price = 10*n + unit;
      return [
        number('whole-tens', '找整十元', `${price} 元里有几个完整的十元？`, n, '个',
          '看价钱十位上的数字。', [row('书包', 1, price+' 元')], [0],
          { signals: [signal(0, `${n-1} 张 10 元和 1 张 ${unit} 元`)] }),
        number('last-note', '补上零钱', `付了 ${n} 张 10 元，还差多少元？`, unit, '元',
          '从书包的价钱里去掉整十元。', [notes(n, '10 元'),row('还差',1,'？元')], [0],
          { requires: ['whole-tens'], signals: [signal(0, `${n} 张 10 元和 1 张 ${7-unit} 元`)] })
      ];
    },
    'compare-cash'({ parameters: [a,b,k] }) {
      const rows = [notes(a,'1 角'),row('零钱',1,b+' 分')];
      return [
        number('convert-fen','角换分',`${a} 角合多少分？`, a*10,'分',
          '1 角换 10 分，每张按 10 分数。',[rows[0]]),
        number('combine-fen','合成分',`把换来的分和另外的 ${b} 分合起来，左边一共是多少分？`,a*10+b,'分',
          '整角换成分后，还要加上原来的几分。',[row('换得',1,a*10+' 分'),rows[1]],[0],
          { requires:['convert-fen'], signals:k===1?[signal(0,'＜')]:[] })
      ];
    },
    'exchange-notes'({ parameters:[n,k] }) {
      const old = k?'10 元':'2 元', face = k?'5 元':'5 角';
      return [
        choose('same-value','换钱的条件','换零钱前后，什么一定一样？','总钱数','纸币张数',
          '想一想，换零钱后原来能买的东西还能不能买。',[notes(n,old),row('换成',1,'每张 '+face)]),
        number('change-one','先换一张',`只拿一张 ${old}，可以换几张 ${face}？`,k?2:4,'张',
          k?'5 元一张，数到 10 元。':'2 元是 20 角。每次加 5 角，数到 20 角。',
          [notes(1,old),row('零钱',1,'每张 '+face)],[0],{requires:['same-value']})
      ];
    },
    'cash-change'({parameters:[paid,y,j]}) {
      return [
        number('change-whole','先付整元',`先从 ${paid} 元里付掉 ${y} 元，还剩多少整元？`,paid-y,'元',
          '先不管角，只减去整元的部分。',[notes(paid,'1 元'),row('先付',1,y+' 元')],[0]),
        number('break-one','换出零钱','要付零头，把 1 元换成多少角？',10,'角',
          '从 1 角数到 10 角，正好是 1 元。',[notes(1,'1 元'),row('换成',1,'？角')],[0,1]),
        number('still-whole','核对整元',`剩下的 ${paid-y} 元中，拿出 1 元去换角，还留着几张 1 元？`,paid-y-1,'张',
          '把换走的那一张移开。如果只剩一张，换完就没有整元了。',[notes(paid-y,'1 元')],[0],
          {requires:['change-whole','break-one'],signals:[signal(0,paid-y)]}),
        number('change-loose','找出剩余的角',`从换来的 10 角里付掉 ${j} 角，剩几角？`,10-j,'角',
          '从 10 角中减去已经付出去的角数。',[row('换来的零钱',10,'1 角'),row('零头',1,j+' 角')],[1],
          {requires:['break-one']})
      ];
    },
    'budget-notes'({parameters:[a,b,c]}) {
      const cash=10*c+5, cost=a*b;
      return [
        number('tens-only','合计整十元','只看 10 元的纸币，一共有多少元？',10*c,'元',
          '先数 10 元的纸币，再把那张 5 元加回去。',[notes(c,'10 元')],[0],
          {signals:[signal(0,10*c)]}),
        choose('box-cost','求总价',`每盒 ${a} 元，买 ${b} 盒，怎样算总价？`,`${a} × ${b}`,`${a} ＋ ${b}`,
          '每盒一样贵，看看一共有几个相同的价钱。',[row('巧克力',b,a+' 元')],[1],
          {signals:[signal(1,a+b)]}),
        choose('afford-rule','判断够不够','带的钱和要付的钱一样多，够买吗？','够','不够',
          '刚好付完，一分钱也不用再添。',[row('带的钱',1,'5 元'),row('要付的钱',1,'5 元')],[2],
          {signals:cash===cost?[signal(2,'不够')]:[]}),
        choose('compare-wallet','比较两笔钱','要判断够不够，应拿带的总钱数和哪一个数比？','全部巧克力的价钱','一盒的价钱',
          '把每一盒都算进要付的钱里。',[notes(c,'10 元'),notes(1,'5 元'),row('巧克力',b,a+' 元')],[2])
      ];
    },
    'single-price'({parameters:[n,unit]}) {
      const total=n*unit, rows=[row('共用去',1,total+' 元'),row('杯子',n,'？元')];
      return [
        choose('one-or-all','确认所求','要求哪笔钱？','一个杯子的价钱','全部杯子的价钱',
          '圈出题里的“每个”，只看其中一份。',rows,[0],{signals:[signal(0,total)]}),
        number('cup-count','平均分总价','总价要平均分成几份？',n,'份',
          '一个杯子对应一份价钱，数一数杯子的个数。',rows,[0],{requires:['one-or-all']})
      ];
    },
    'exchange-price'({parameters:[a,b,c]}) {
      const unit=b*c, total=a*unit;
      const books=row('笔记本',a,unit+' 元'), cases=row('文具盒',b,'？元');
      return [
        choose('same-total','找相等的量','换购前后，哪两笔钱一样多？','两种商品各自的总价','一本和一个的价钱',
          '题中说买这些笔记本的钱正好买这些文具盒。',[books,cases],[0],{signals:[signal(0,unit)]}),
        number('book-total','合计笔记本的钱',`${a} 本笔记本一共要多少元？`,total,'元',
          '每本的价钱乘本数。',[books],[0],{requires:['same-total']}),
        number('case-count','平分到文具盒','把共同的总价平均分给文具盒，要分成几份？',b,'份',
          '现在只看文具盒，一个文具盒对应一份。',[row('共同总价',1,total+' 元'),cases],[0],
          {requires:['book-total'],signals:[signal(0,total)]})
      ];
    }
  };
  Object.defineProperty(builders, 'render', { value: render });
  return Object.freeze(builders);
});
