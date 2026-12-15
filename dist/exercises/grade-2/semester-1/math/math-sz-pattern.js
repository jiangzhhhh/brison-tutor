((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathSzPattern = factory();
})(globalThis, () => {
  'use strict';

  function step(id, title, prompt, expected, hint, diagram, meta = {}) {
    const field = Array.isArray(expected)
      ? { label: '选一项', expected: expected[0], options: expected }
      : { label: '填数字', expected };
    return { id, title, prompt, fields: [field], hint, diagram, targets: [0], ...meta };
  }
  const grid = (rows, focus = -1) => ({ kind: 'sz-pattern', rows, focus });
  const dots = (height, width, cut = 0) => ({ kind: 'sz-pattern', height, width, cut });
  const signal = (index, value) => [{ index, value: String(value) }];

  const builders = {
    'paired-sequence'({ parameters: [a,b] }) {
      const rows = [[0,1,2].map(i => a*(b-i)), [b,b-1,b-2]];
      return rows.map((row,i) => step('pair-gap-'+i, '看第'+(i+1)+'行',
        '每组的第'+(i+1)+'个数排成一行。这一行每次减少几？', row[0]-row[1],
        '沿这一行，用第一个数减第二个数，再用第二个数减第三个数。',
        grid(rows.map(line => [...line,'？']), i), {targets:[i], signals:signal(i,(i ? a : 1)*(b-3))}));
    },
    'square-sequence'({ parameters: [a,reverse] }) {
      const side = i => reverse ? a+4-i : a+i;
      const row = [0,1,2,3,4].map(i => i===2 || i===3 ? '□' : side(i)**2);
      return [
        step('square-side','找相同的乘数','第一个点阵每行有几个点？',side(0),
          '数第一行，再数有几行。两个数应该相同。',dots(side(0),side(0)),{targets:[0,1]}),
        ...[0,1].map(i => step('square-next-'+i,'看每行点数',
          '第 '+(i+3)+' 个点阵每行有几个点？',side(i+2),
          '先看每行点数是逐个增加还是逐个减少，再按顺序往下数。用每行点数乘行数才是总点数。',
          grid([row,[side(0),side(1),i===0?'？':'□',i===1?'？':'□',side(4)]],1),
          {targets:[i], requires:['square-side']}))
      ];
    },
    'equal-products'({ parameters:[a,b] }) {
      const x=2*a, total=x*b;
      return [
        step('known-product','算已知的积',x+' × '+b+' 的积是多少？',total,
          '数一数，每行有几个点，一共有几行？',dots(b,x)),
        step('equal-regroup','找缺少的乘数','把这些点改成每组 '+a+' 个，求组数用哪道算式？',
          [total+' ÷ '+a,total+' － '+a,total+' ＋ '+a],
          '等号两边点数一样。已知总数和每组个数，求能分成几组。',
          grid([['每组','组数','总数'],[x,b,total],[a,'？',total]],2),
          {requires:['known-product'],signals:signal(0,total)})
      ];
    },
    'split-product'({parameters:[a,b,c]}) {
      return [
        step('split-rows','认清每一组','一行是一组，原来一共有几组？',b,
          '从上到下数行数，每一行都只算一组。',dots(b,a)),
        step('split-rest','找剩余的组数','分界线上方已经取走 '+c+' 组，求剩下的组数用哪道算式？',
          [b+' － '+c,b+' ＋ '+c,b+' × '+c],
          '看横线下方的行数。方框填的是组数。',dots(b,a,c),
          {requires:['split-rows'],signals:signal(0,a*(b-c))})
      ];
    },
    'table-family'({parameters:[a,b]}) {
      const p=a*b;
      return [
        step('family-product','想口诀',a+' × '+b+' 等于几？',p,
          '看点阵，每行的个数乘行数。',dots(a,b)),
        ...[a,b].map((divisor,i) => step('family-inverse-'+i,'用乘法想除法',
          p+' ÷ '+divisor+' 的商是几？',p/divisor,
          '想一想，哪个数乘除数能得到被除数？',
          grid([['每组','组数','总数'],[divisor,'？',p]],1),
          {requires:['family-product'],signals:signal(0,p+' ÷ '+divisor)})),
        step('family-operation','辨认运算','原题让你找的是哪一类算式？',
          ['不能用这句口诀的','能用这句口诀的'],'读题时圈出“不能”。',
          grid([[a+' × '+b,b+' × '+a]]),{signals:signal(0,b+' × '+a)})
      ];
    },
    'closest-sum'({parameters:[t],diagram:{rows}}) {
      const target=t*10;
      return rows.flatMap(([name,expression],i) => {
        const [x,y]=expression.match(/\d+/g).map(Number);
        const id='estimate-'+i;
        return [
          step(id,'核对得数',name+'的算式 '+expression+' 等于几？',x+y,
            '先把两个数的个位相加，满十进一。',grid(rows,i)),
          step(id+'-gap','比较距离',name+'的得数和 '+target+' 相差几？',target-x-y,
            '用目标数减去这个得数。算完后比一比，谁的差最小？',
            grid([[name,x+y,'相差？',target]],0),{requires:[id]})
        ];
      });
    }
  };

  // 同行等宽格便于比较，各行以边框与颜色共同区分。
  function render(el, {rows,focus,height,width,cut}) {
    const box=document.createElement('div');
    box.style.cssText='display:grid;gap:4px;max-width:100%;margin:12px auto';
    if (!rows) box.style.width=(width*20)+'px';
    const data=rows ?? Array.from({length:height},()=>Array(width).fill('●'));
    data.forEach((values,i)=>{
      const line=document.createElement('div');
      line.style.cssText='display:grid;text-align:center;align-items:center;grid-template-columns:repeat('+values.length+',minmax(0,1fr))';
      const active=rows ? i===focus : i<cut;
      if (active) {
        line.style.background='var(--project-soft)';
        line.style.border='2px solid var(--project-primary)';
      }
      if (!rows && cut && i===cut) line.style.borderTop='2px dashed var(--project-focus)';
      values.forEach(value=>{
        const cell=document.createElement('span');
        cell.textContent=String(value);
        if (rows) cell.dataset.pinyin='';
        cell.style.cssText=rows?'padding:4px 0;overflow-wrap:anywhere':'line-height:16px;font-size:14px';
        line.append(cell);
      });
      box.append(line);
    });
    el.replaceChildren(box);
    return true;
  }
  Object.defineProperty(builders,'render',{value:render});
  return Object.freeze(builders);
});
