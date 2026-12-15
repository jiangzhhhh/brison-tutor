((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathSzVisual = factory();
})(globalThis, () => {
  'use strict';

  const diagram = data => ({ kind: 'sz-visual', ...data });
  const dots = (rows, cols, mode) => diagram({ rows, cols, mode });
  function step(id, title, prompt, expected, hint, targets, figure, requires = [], options) {
    const field = options ? { label: '选一项', options, expected } : { label: '填数字', expected };
    return { id, title, prompt, fields: [field], hint, targets, requires, ...(figure ? { diagram: figure } : {}) };
  }

  function multiple({ parameters: [size, count] }) {
    return [
      step('one-set', '数清一份', '把这一排圆点看作一份，一份有几个点？', size,
        '从左到右数，每个点只数一次。', [0], dots(1,size,'row')),
      step('copies', '理解倍数', `三角形的个数是圆点的 ${count} 倍，要画这样的几份？`, count,
        '每份画得一样多，几倍就画几份。', [0], dots(1,size,'triangles'), ['one-set']),
      step('combine', '合成总数', '每行画一份。怎样求所有三角形的个数？', '每份个数乘份数',
        '沿每一行看，把相同的个数连加，可以写成乘法。', [0], dots(count,size,'triangles'), ['copies'],
        ['每份个数乘份数','每份个数加份数'])
    ];
  }

  function circle({ parameters: [r,c] }) {
    const rows = step('row-size','横着圈','横着圈一行，这一圈有几个点？',c,
      '只数横框里的点。求组数时，再从上到下数这样的行。',[0,2],dots(r,c,'row'));
    const cols = step('column-size','竖着圈','竖着圈一列，这一圈有几个点？',r,
      '只数竖框里的点。求组数时，再从左到右数这样的列。',[1],dots(r,c,'column'));
    rows.signals = [{index:0,value:c}];
    cols.signals = [{index:1,value:r}];
    return [rows, cols, step('row-count','按行合计',`每行 ${c} 个点，求总数要把几个 ${c} 相加？`,r,
      '每个横框算一组，依次往下数。',[2],dots(r,c,'rows'),['row-size'])];
  }

  function sharing({ parameters: [a,b,k] }) {

    const names = ['一共几份','每份几个'];
    return [
      step('given-part','读懂分法',`题目中的 ${a} 告诉我们什么？`,names[k],
        '“每几个”说的是一份里的点数，“分成几份”说的是份数。',[0,1],null,[],names),
      step('first-circle','试圈一份', k ? '第一个圈里应该有几个点？' : '每一份先放一个点，一共要放几个点？',a,
        k ? '先从上往下圈够一份。' : '先给每一行放一个点，再继续平均分。',[0,1],
        dots(a,b,k?'column':'first'),['given-part']),
      step('share-unit','看懂商', `${a*b} ÷ ${a} 算出的是哪一个量？`,names[1-k],
        `每个框是一份。数框得到份数，数一个框中的点得到每份个数。`,[1-k],
        dots(a,b,k?'columns':'rows'),['first-circle'],names)
    ];
  }

  function expressions({ parameters: [r,c,k] }) {
    const sum = Array(r).fill(c).join('＋');
    const other = k===0 ? `${r}＋${c}` : k===1 ? `${r*c}÷${c}` : Array(c).fill(r).join('＋');
    return [
      step('array-total','核对总数','先不看算式，图中共有几个点？',r*c,
        '数出一行有几个点，再乘行数。',[0],dots(r,c,'rows')),
      step('same-sum','检查连加',`${sum} 表示几个 ${c} 相加？`,r,
        '数一数相同加数出现了几次，和横框数对照。',[0],dots(r,c,'rows'),['array-total']),
      step('test-expression','逐式核对',`${other} 能算出图中所有点的个数吗？`,k===2?'能':'不能',
        ['行数加每行个数，与每行个数连加不同。','总数除以每行个数，求到的是行数。','也能按列数，每列一样多。'][k],
        [0],dots(r,c,k===2?'columns':'rows'),['array-total'],['能','不能'])
    ];
  }

  function unfold({parameters:[shape,pos,vertical]}) {
    const sheet = phase => diagram({shape,vertical,phase});
    const layers = step('layers','看折纸','沿虚线对折一次，剪孔处有几层纸？',2,
      '想一想，两半叠在一起时，剪刀穿过几层。',[0],sheet(0));
    const same = step('same-cut','看孔的形状','两层纸一次剪透，两个孔的形状怎样？','相同',
      '两层纸同时剪，剪刀走过的路线相同。',[0],sheet(1),['layers'],['相同','不同']);
    const distance = step('mirror','沿折痕展开','把纸展平，两个孔的中心离折痕的距离怎样？','一样远',
      '把纸折回去，两个孔要正好重合。沿折痕两边的短线比一比。',[0],sheet(2),['layers'],['一样远','不一样远']);
    same.signals=[{index:0,value:'甲乙丙'[(pos+2)%3]}];
    distance.signals=[{index:0,value:'甲乙丙'[(pos+1)%3]}];
    return [layers,same,distance];
  }

  function length({parameters:[n,h,pos,large],diagram:table}) {
    const names=['甲','乙','丙'];
    const pencil=step('pencil','用尺估量',`新铅笔长约 ${n} 个什么单位？`,'厘米',
      '用文具尺比一比，铅笔通常比一米短得多。',[0],table,[],['厘米','米']);
    const tree=step('tree','用身高估量',`一棵大树高约 ${h} 个什么单位？`,'米',
      '大树通常比小朋友高，几厘米还没有手掌长。',[0],table,[],['厘米','米']);
    const last=step('room','对照教室里的物品',large?'教室门高约 2 个什么单位？':'课桌高约 70 个什么单位？',
      large?'米':'厘米',large?'人能站着走过门，想想门和身高。':'课桌通常不到一米高。',[0],table,[],['厘米','米']);
    (large?pencil:tree).signals=[{index:0,value:names[(4-pos)%3]}];
    last.signals=[{index:0,value:names[(5-pos)%3]}];
    return [pencil,tree,last];
  }

  function render(el, data) {
    const {rows,cols,mode,shape,phase,vertical} = data;
    const canvas=document.createElement('canvas');
    const w=mode ? cols*26+8 : 196, h=mode ? rows*26+8 : 150;
    canvas.width=w*2; canvas.height=h*2;
    canvas.style.cssText=`display:block;width:${w}px;max-width:100%;height:auto;margin:8px auto`;
    canvas.setAttribute('role','img');
    const labels={row:'横向圈第一行',column:'竖向圈第一列',rows:'每行一组',columns:'每列一组',first:'每行先分一个点',triangles:'每行一组三角形'};
    canvas.setAttribute('aria-label',mode?labels[mode]:['对折后剪孔','沿虚线展开一部分','展开后比较两孔到折痕的距离'][phase]);
    el.replaceChildren(canvas);
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.scale(2,2);
    ctx.fillStyle='#253c35';ctx.strokeStyle='#256657';ctx.lineWidth=1.6;
    if(mode){
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const x=17+j*26,y=17+i*26;
        ctx.fillStyle=mode==='first' && j?'#cfd8d3':'#253c35';
        ctx.beginPath();
        if(mode==='triangles'){ctx.moveTo(x,y-7);ctx.lineTo(x+7,y+6);ctx.lineTo(x-7,y+6);}
        else ctx.arc(x,y,5,0,Math.PI*2);
        ctx.fill();
      }
      const horizontal=['row','rows','triangles'].includes(mode);
      const groups=['row','column','first'].includes(mode)?1:horizontal?rows:cols;
      for(let i=0;i<groups;i++){
        ctx.strokeStyle=i%2?'#a76524':'#256657';
        ctx.beginPath();
        ctx.roundRect(horizontal?5:5+i*26,horizontal?5+i*26:5,horizontal?w-10:24,horizontal?24:h-10,10);
        ctx.stroke();
      }
      return;
    }
    ctx.translate(w/2,h/2);
    if(vertical)ctx.rotate(Math.PI/2);
    function hole(x,scale){
      ctx.save();ctx.translate(x,0);ctx.scale(scale,1);
      ctx.fillStyle='#253c35';ctx.beginPath();
      if(shape===0)ctx.arc(0,0,10,0,Math.PI*2);
      else if(shape===1)ctx.rect(-10,-10,20,20);
      else {ctx.moveTo(0,-14);ctx.lineTo(14,0);ctx.lineTo(0,14);ctx.lineTo(-14,0);}
      ctx.fill();ctx.restore();
    }
    const extent=[0,0.48,1][phase];
    ctx.fillStyle='#e3eee7';ctx.fillRect(0,-52,66,104);
    ctx.strokeRect(0,-52,66,104);
    if(phase){
      ctx.fillStyle='#f7ead3';ctx.fillRect(-66*extent,-52,66*extent,104);
      ctx.strokeRect(-66*extent,-52,66*extent,104);
      hole(-35*extent,1);
    } else {
      ctx.strokeRect(0,-49,62,98);
    }
    ctx.strokeStyle='#fffefa';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-52);ctx.lineTo(0,52);ctx.stroke();
    ctx.strokeStyle='#256657';ctx.lineWidth=2;ctx.setLineDash([5,4]);
    ctx.beginPath();ctx.moveTo(0,-53);ctx.lineTo(0,53);ctx.stroke();
    if(phase===2){
      ctx.setLineDash([]);ctx.strokeStyle='#a76524';ctx.beginPath();ctx.moveTo(-35,0);ctx.lineTo(35,0);ctx.stroke();
    }
    hole(35,1);
  }

  return {'draw-multiple':multiple,'circle-two-ways':circle,'circle-sharing':sharing,
    'unfold-paper':unfold,'count-expressions':expressions,'reasonable-length':length,render};
});
