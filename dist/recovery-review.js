'use strict';

// 预览只保存示例和步骤，不写入孩子的练习记录。
const examples = [[48,6,16],[41,8,12],[35,7,15]];
const params = new URLSearchParams(location.hash.slice(1));
let index = Number(params.get('case')) || 0;
if (!examples[index]) index = 0;
let embedded = params.get('view') === 'embedded';
let step = Number(params.get('step'));
if (![-1,0,1,2].includes(step)) step = 0;
const root = document.querySelector('#guide');
const mode = document.querySelector('#mode');
const steps = document.querySelector('#steps');
let draft = ['', ''];

function position(n) {
  step = n;
  history.replaceState(null,'','#case='+index+'&step='+step+'&view='+(embedded?'embedded':'review'));
  steps.innerHTML = ['找原数','算结果','看答案'].map((name,i)=>
    `<button data-step="${i}" ${step===i?'aria-current="step"':''}>${name}</button>`).join('');
}

function render(n) {
  position(n);
  document.querySelector('h1').textContent = embedded?'数学期末综合练习':'错算还原';
  mode.textContent = embedded?'独立 Review':'嵌入预览';
  document.querySelector('#tools').hidden = embedded;
  const [start,add,wrong] = examples[index];
  const total = start+wrong, result = start+add;
  const stem = `小明本来要给一个数加 ${add}，却加了 ${wrong}，得了 ${total}。`;
  const original = step===-1;
  const fields = AssessmentControls.renderFields([{label:'原来的数'},{label:'正确结果'}],draft);
  root.innerHTML = original ?
    `<div class="assessment"><section class="card" data-pinyin>
      <p class="problem">${stem}原来的数是多少？正确结果是多少？</p>
      <form>${fields}<div class="actions"><button class="primary">确认答案</button>
      <button type="button" class="secondary" id="help">提示</button></div></form>
      <p role="status"></p></section></div>` :
    `<form class="lesson" data-pinyin>
      <p class="problem">${stem.replace('一个数','<mark>一个数</mark>')}</p>
      <p>① 原来的数是多少？<br>② 正确结果是多少？</p>
      <div class="sums">
        <span>实际算了</span><input aria-label="原来的数" placeholder="□"> + <span>${wrong}</span> = <span>${total}</span>
        <span>本来要算</span><output>□</output> + <span>${add}</span> = <input aria-label="正确结果" placeholder="○">
      </div>
      <p>两个方框里是同一个数，就是题目问的“原来的数”。</p>
      <p role="status"></p>
      <div class="actions"><button type="button" class="secondary" id="back">回去答题</button></div>
    </form>`;
  PinyinAid.annotate(root);
  const [first,second] = root.querySelectorAll('input');
  const status = root.querySelector('[role=status]');
  const note = text => {status.textContent=text; PinyinAid.annotate(root);};
  const matches = (field,value) => field.value===String(value);
  function update(check=false) {
    const known = matches(first,start);
    const done = known && matches(second,result);
    if (!original) {
      root.querySelector('output').textContent = known?first.value:'□';
      second.disabled = !known;
      if (!known) second.value='';
      position(done?2:known?1:0);
    }
    if(done) note('两问都答对了。');
    else if(!known && (check || first.value.length===2)) note('想一想，哪个数加 '+wrong+' 等于 '+total+'？');
    else if(known && (check || second.value.length===2)) note('再看“本来要加”的数。');
    else note('');
  }
  for(const field of [first,second]){
    field.inputMode='numeric';
    field.maxLength=2;
    field.autocomplete='off';
    field.oninput=()=>{
      field.value=field.value.normalize('NFKC').replace(/[^0-9]/g,'').slice(0,2);
      if(original){draft=[first.value,second.value];note('');return;}
      update();
      if(field===first && !second.disabled) second.focus();
    };
  }
  root.querySelector('form').onsubmit=e=>{e.preventDefault();update(true);};
  if(original) root.querySelector('#help').onclick=()=>render(0);
  else {
    root.querySelector('#back').onclick=()=>render(-1);
    if(step>=1) first.value=start;
    if(step===2) second.value=result;
    update();
  }
}
steps.onclick=e=>{if(e.target.dataset.step)render(Number(e.target.dataset.step));};
document.querySelector('#change').onclick=()=>{index=(index+1)%examples.length;draft=['',''];render(step);};
mode.onclick=()=>{embedded=!embedded;render(embedded?-1:0);};
render(step);
