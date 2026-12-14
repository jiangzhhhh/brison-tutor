(()=>{
 const bridge=ProgressBridge
 if(bridge.isManagementFrame)return
 const exercise=EXERCISES.find(e=>e.id===bridge.exerciseId)
 const {currentKey:key,schemaVersion,bankVersion}=exercise.storage
 const root=document.querySelector('#lab')
 const titles=['彩带测量','积木高度','竹竿拼接','数线段','随机闯关']
 const range=n=>Array.from({length:n},(_,i)=>i)
 const button=(action,text,primary=false)=>`<button class="${primary?'primary':'secondary'}" data-act="${action}">${text}</button>`
 let data={runs:[],active:-1},raw=null
 function warn(){
  bridge.invalidated=true
  document.querySelector('#warning').textContent='无法读写进度，请检查浏览器存储并刷新。'
 }
 try{
  if(!bridge.invalidated&&(raw=localStorage.getItem(key))!==null)data=JSON.parse(raw).data
 }catch{warn()}
 function save(){
  if(bridge.invalidated)return
  try{
   if(localStorage.getItem(key)!==raw)return warn()
   const next=JSON.stringify({exerciseId:exercise.id,schemaVersion,bankVersion,updatedAt:new Date().toISOString(),data})
   localStorage.setItem(key,next)
   raw=next
  }catch{warn()}
 }
 const latest=m=>data.runs.findLast(r=>r.mode===m)
 const done=r=>r.index===r.items.length
 function start(mode){
  let r=latest(mode)
  if(!r||done(r)){
   const items=[]
   for(let level=0;level<4;level+=mode===4?2:1){
    const types=mode===4?[0,1,2,3]:[mode]
    while(types.length){
     const type=types.splice(Math.floor(Math.random()*types.length),1)[0]
     const seed=1+Math.floor(Math.random()*1e9)
     const difficulty=mode===4?level+Math.floor(Math.random()*2):level
     MathPracticeConstraints.assertQuestions([measureQuestion(type,seed,difficulty)])
     items.push({type,seed,level:difficulty,marks:[],tries:[],draft:''})
    }

   }
   r={mode,index:0,items}
   data.runs.push(r)
  }
  data.active=data.runs.indexOf(r)
 }
 const independent=i=>i.tries.length===1&&!i.help
 function thumbnail(m){
  const shapes=[
   '<rect x="5" y="14" width="66" height="23" rx="4" fill="#f6dfaa"/>'+range(11).map(k=>`<path d="M${8+k*6} 14v${k%2?6:12}"/>`).join(''),
   '<rect x="8" y="29" width="60" height="13" rx="3"/><rect x="17" y="16" width="42" height="13" rx="3" fill="#efbe81"/><rect x="29" y="3" width="18" height="13" rx="3"/>',
   '<rect x="4" y="10" width="42" height="12" rx="5"/><rect x="30" y="24" width="42" height="12" rx="5" fill="#efbe81"/><path d="M30 5v36M46 5v36" stroke-dasharray="3 2"/>',
   '<path d="M8 33H68Q38 -21 8 33M28 33Q48 0 68 33" fill="none"/>'+range(4).map(k=>`<circle cx="${8+k*20}" cy="33" r="4"/>`).join('')
  ]
  return m===4?'':`<svg class="mini" viewBox="0 0 76 46" aria-hidden="true" fill="#a7d6ca" stroke="#256657" stroke-width="1.7">${shapes[m]}</svg>`
 }
 function menu(){
  const card=m=>{
   const r=latest(m)
   const status=r?(done(r)?'独立答对 '+r.items.filter(independent).length:'已完成 '+r.index):'共 '+(m===4?8:4)
   return `<article class="card">${thumbnail(m)}<small>${status} 题</small><h2>${titles[m]}</h2>${button('start'+m,!r?'开始练习':done(r)?'再练一次':'继续练习',m===4)}</article>`
  }
  return '<h1>测量与图形</h1><h2>分类练习</h2><div class="menu">'+range(4).map(card).join('')+'</div>'+card(4)
 }
 const svg=body=>`<svg viewBox="0 0 336 104" aria-hidden="true" fill="#253c35" text-anchor="middle" font-size="16">${body}</svg>`
 function diagram(q,i){
  const marked=k=>i.marks.includes(k)
  const track=(n,label,selected=marked)=>'<div class="track">'+range(n).map(k=>`<button class="secondary" data-act="mark${k}" aria-pressed="${selected(k)}">${label(k)}</button>`).join('')+'</div>'
  if(q.type===0){
   const base=q.a-q.offset, start=21+42*q.offset
   return svg(`<rect x="${start}" y="8" width="${42*q.answer}" height="30" rx="4" fill="#eaad72"/><path d="M${start} 38V58M${start+42*q.answer} 38V58" stroke="#253c35" stroke-dasharray="3 2"/><rect x="4" y="48" width="328" height="54" fill="#f6dfaa"/>`+range(8).map(k=>`<path d="M${21+k*42} 48v25${k<7?'m21 -25v12':''}" stroke="#253c35"/><text x="${21+k*42}" y="94">${base+k}</text>`).join(''))+track(8,k=>base+k)+ '点两个刻度，标出彩带两端。'+(i.marks.length===2?'<p>'+range(Math.abs(i.marks[0]-i.marks[1])).map(()=> '┃─').join('')+'┃</p>':'')
  }
  if(q.type===1)return '每块标出高度（厘米）'+q.layers.map(({h,n},k)=>`<button class="layer" data-act="mark${k}" aria-pressed="${marked(k)}" style="width:${66+k*7}%;height:${h*22}px">${('<span>'+h+'</span>').repeat(n)}</button>`).join('')+'点一层，取一次高度。<br>'+i.marks.map(k=>q.layers[k].h).join(' ＋ ')
  if(q.type===2){
   return '<div id="rods">'+rods(q,i.slide??0)+'</div><input aria-label="重叠厘米数" type="range" min="0" max="'+Math.min(q.a,q.b)+'" value="'+(i.slide??0)+'"><br>拖动第二根竹竿，试着拼一拼。'
  }
  const x=k=>18+300*k/(q.n-1)
  return svg(`<path d="M18 87H318" stroke="#253c35" stroke-width="2"/>`+i.marks.map(code=>{
   const a=x(Math.floor(code/10)),b=x(code%10)
   return `<path d="M${a} 87 Q${(a+b)/2} ${87-(b-a)*.51} ${b} 87" fill="none" stroke="#256657" stroke-width="2"/>`
  }).join('')+range(q.n).map(k=>`<circle cx="${x(k)}" cy="87" r="${i.first===k?10:6}"/>`).join(''))+track(q.n,k=>q.labels[k],k=>i.first===k)+'点两个端点记一条，再点同一对可取消。<br>'+i.marks.map(c=>q.labels[Math.floor(c/10)]+q.labels[c%10]).join(' · ')
 }
 function rods({a,b},c){
  const u=312/(a+b),left=12+(a-c)*u
  return svg(`<rect x="12" y="6" width="${a*u}" height="30" rx="8" fill="#9dd1b6"/><rect x="${left}" y="40" width="${b*u}" height="30" rx="8" fill="#efbe81"/><rect x="${left}" y="4" width="${c*u}" height="68" stroke="#884c25" stroke-dasharray="4 3" fill="#884c251c"/><text x="${12+a*u/2}" y="27">${a}</text><text x="${left+b*u/2}" y="61">${b}</text><text x="168" y="96">重叠 ${c} 厘米</text>`)
 }
 let r,i,q
 function page(){
  r=data.runs[data.active]
  if(!r)return menu()
  const back=button('back','返回分类')
  if(done(r))return `<article class="card"><h1>${titles[r.mode]} · 已完成</h1>独立答对 ${r.items.filter(independent).length} / ${r.index}${r.items.map(t=>'<p>'+titles[t.type]+' · '+(independent(t)?'独立答对':t.tries.length>1?'订正后答对':'提示后答对')+'</p>').join('')}<div class="row">${back}${button('start'+r.mode,'再练一次')}</div></article>`
  i=r.items[r.index]
  q=measureQuestion(i.type,i.seed,i.level)
  const ok=i.tries.at(-1)===q.answer
  const last=i.tries.at(-1)
  let hint=q.hint
  if(i.type===0&&last===q.b)hint='你填的是右端刻度。彩带从刻度几开始？'
  if(i.type===1&&last===q.layers.reduce((sum,l)=>sum+l.h*l.n,0))hint='同一层并排放两块，塔会变高吗？点一下这一层。'
  if(i.type===2&&last===q.a+q.b+q.c)hint='试着把两根竹竿叠在一起。重叠越多，全长越短还是越长？'
  if(i.type===3&&last===q.n-1)hint='除了相邻的点，试着连第一个点和第三个点。'
  const feedback=ok?'答对了。'+q.explanation:i.tries.length?'上次填了 '+i.tries.at(-1)+'，再试一次。'+(i.tries.length>1?q.explanation:hint):i.help?q.hint:''
  return `<div class="row">${back}<b>${titles[r.mode]} · ${r.index+1} / ${r.items.length}</b></div><progress value="${r.index+Number(ok)}" max="${r.items.length}"></progress><article class="card"><h2 data-pinyin>${q.prompt}</h2><figure>${diagram(q,i)}</figure>
  <form class="row"><label>答 <input type="text" data-integer-input aria-label="答案" maxlength="2" inputmode="numeric" required value="${i.draft}" ${ok?'disabled':''}> ${q.unit}</label>
  ${ok?'':button('submit','提交答案',true)}</form>
  ${feedback?'<aside role="status" data-pinyin>'+feedback+'</aside>':''}
  ${ok?button('next',r.index+1===r.items.length?'查看结果':'下一题',true):!feedback?'<p>'+button('hint','提示')+' <small>使用提示后不计独立答对</small></p>':''}</article>`
 }
 function render(){
  root.innerHTML=page()
  PinyinAid.annotate(root)
 }
 root.oninput=e=>{
  if(e.target.type==='range'){
   i.slide=+e.target.value
   root.querySelector('#rods').innerHTML=rods(q,i.slide)
  }else i.draft=/^\d{0,2}$/.test(e.target.value)?e.target.value:''
  save()
 }
 root.onsubmit=e=>{
  e.preventDefault()
  if(!i.draft)return
  i.tries.push(+i.draft)
  if(+i.draft!==q.answer)i.draft=''
  save();render()
  root.querySelector('[data-act=next],input[data-integer-input]:enabled')?.focus()
 }
 root.onclick=e=>{
  const act=e.target.closest('button')?.dataset.act
  if(!act||act==='submit')return
  e.preventDefault()
  if(act.startsWith('start'))start(+act.slice(5))
  if(act==='back')data.active=-1
  if(act==='hint')i.help=true
  if(act==='next')r.index++
  if(act.startsWith('mark')){
   let k=+act.slice(4)
   if(i.type===3){
    if(i.first==null){i.first=k;k=null}
    else{
     k=i.first===k?null:10*Math.min(i.first,k)+Math.max(i.first,k)
     delete i.first
    }
   }
   if(k!==null){
    if(i.marks.includes(k))i.marks=i.marks.filter(v=>v!==k)
    else{
     if(i.type===0&&i.marks.length===2)i.marks=[]
     i.marks.push(k)
    }
   }
  }
  save();render()
  root.querySelector('[data-act="'+act+'"]')?.focus({preventScroll:true})
 }
 render()
})()
