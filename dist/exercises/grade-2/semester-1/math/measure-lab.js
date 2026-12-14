(()=>{
 const bridge=ProgressBridge
 if(bridge.isManagementFrame)return
 const exercise=EXERCISES.find(e=>e.id===bridge.exerciseId)
 const {currentKey:key,schemaVersion,bankVersion}=exercise.storage
 const root=document.querySelector('#lab')
 // Mode 4 remains reserved for mixed rounds.
 const groupsByTopic=[[0],[1,5],[2],[3]]
 const categories=groupsByTopic.flat()
 const titles=['彩带测量','积木高度 · 彩色','竹竿拼接','数线段','随机闯关','积木高度 · 黑白']
 const range=n=>Array.from({length:n},(_,i)=>i)
 const button=(action,text,primary=false)=>`<button class="${primary?'primary':'secondary'}" data-act="${action}">${text}</button>`
 let data={runs:[],active:-1},raw=null
 function warn(){
  document.querySelector("#warning").classList.add("project-storage-notice")
  bridge.invalidated=true
  document.querySelector('#warning').textContent='无法读写进度，请检查浏览器存储并刷新。'
 }
 try{
  if(!bridge.invalidated&&(raw=localStorage.getItem(key))!==null){
   const record=JSON.parse(raw)
   if(record.schemaVersion!==schemaVersion||!exercise.storage.validate(record))throw Error()
   if(record.bankVersion==='1'){
    const backup=key+':backup:1'
    if(localStorage.getItem(backup)===null)localStorage.setItem(backup,raw)
    if(localStorage.getItem(backup)!==raw)throw Error()
    for(const run of record.data.runs)run.legacy=true
    record.bankVersion=bankVersion
    if(!exercise.storage.validate(record))throw Error()
    data=record.data
    save()
   }else if(record.bankVersion===bankVersion)data=record.data
   else throw Error()
  }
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
 const latest=m=>data.runs.findLast(r=>r.mode===m&&!(m===1&&r.legacy))
 const unfinishedTower=()=>data.runs.findLast(r=>r.mode===1&&r.legacy&&!done(r))
 const done=r=>r.index===r.items.length
 const continuous=run=>run.mode!==4&&!run.legacy
 function randomItem(type,previous){
  const seed=1+Math.floor(Math.random()*1e9)
  const level=Math.floor(Math.random()*4)
  const generate=item=>measureQuestion(type,item.seed,item.level)
  const signature=q=>JSON.stringify([q.a,q.b,q.c,q.reverse,q.n,q.layers])
  const last=previous&&signature(generate(previous))
  for(let attempt=0;attempt<32;attempt++){
   const item={type,seed:seed+attempt*7919,level:(level+attempt)%4,marks:[],tries:[],draft:''}
   const task=generate(item)
   if(signature(task)===last)continue
   MathPracticeConstraints.assertQuestions([task])
   return item
  }
  throw Error('无法生成不同的题目')
 }
 function start(mode){
  let r=latest(mode)
  if(!r||done(r)){
   const items=[]
   const pool=mode===4?[...categories,...categories]:[mode]
   while(pool.length){
    const type=pool.splice(Math.floor(Math.random()*pool.length),1)[0]
    const previous=items.findLast(item=>item.type===type)??r?.items.findLast(item=>item.type===type)
    items.push(randomItem(type,previous))
   }
   r={mode,index:0,items,continuous:mode!==4}
   data.runs.push(r)
  }
  data.active=data.runs.indexOf(r)
 }
 const independent=i=>i.tries.length===1&&!i.help
 let streak=location.hash==='#streak'||(!location.hash&&data.runs[data.active]?.mode===4)
 const labels=['在尺上量彩带','分层计算积木高度 · 彩色','拼接与重叠','按端点连线','','分层计算积木高度 · 黑白']
 const expanded=new Set()
 function menu(){
  if(streak){
   const round=latest(4)
   const label=!round?'开始练习':done(round)?'再练一次':'继续练习'
   return `<section class="card"><h2>随机闯关</h2>
    <p data-pinyin>${round?.legacy&&!done(round)?'本轮 8 题，四类题各 2 道。':'每轮 10 题，积木彩色、黑白各 2 道，其余三类各 2 道。'}答错后先订正，再进入下一题。</p>
    <div class="actions">${button('start4',label,true)}</div></section>`
  }
  const row=m=>{
   const round=latest(m)
   const status=!round?'开始练习':done(round)?'再练一次':'继续练习'
   const name=m===1?'彩色积木塔':m===5?'黑白积木塔':labels[m]
   return `<li><button data-act="start${m}"><span data-pinyin>${name}</span>
    <small class="practice-question-status">${round?'已练 '+round.index+' 题 · ':''}${status}</small></button></li>`
  }
  const group=modes=>{
   const id=modes[0]
   const name=id===1?'积木高度':titles[id]
   return `<details class="practice-question-group" data-group="${id}" ${expanded.has(id)?'open':''}>
    <summary data-pinyin>${name}</summary>
    <ul>${modes.map(row).join('')}</ul></details>`
  }
  return '<section class="practice-question-list"><h2>题目列表</h2>'+groupsByTopic.map(group).join('')+
    (unfinishedTower()?button('resumeTower','继续未完成的平面积木题'):'')+'</section>'
 }
 root.addEventListener('toggle',event=>{
  const group=event.target
  if(group.matches('details'))expanded[group.open?'add':'delete'](+group.dataset.group)
 },true)
 const svg=body=>`<svg viewBox="0 0 336 104" aria-hidden="true" fill="#253c35" text-anchor="middle" font-size="16">${body}</svg>`
 function diagram(q,i){
  const marked=k=>i.marks.includes(k)
  if(q.pieces)return towerDiagram(q,i)
  if(q.type===1)return '每块标出高度（厘米）'+q.layers.map(({h,n},k)=>`<button class="layer" data-act="mark${k}" aria-pressed="${marked(k)}" style="width:${66+k*7}%;height:${h*22}px">${('<span>'+h+'</span>').repeat(n)}</button>`).join('')+'点一层，取一次高度。<br>'+i.marks.map(k=>q.layers[k].h).join(' ＋ ')
  if(q.type===2){
   return '<small>单位：厘米</small><div id="rods">'+rods(q,i.slide??0)+'</div><input aria-label="重叠厘米数" type="range" min="0" max="'+Math.min(q.a,q.b)+'" value="'+(i.slide??0)+'"><br>拖动滑块，观察重叠段和全长。'
  }
  return segments(q,i)
 }
 // Derive the first unfinished group, including lines saved before guided drawing.
 function segmentGroups(q,i){
  return range(q.n-1).map(a=>{
   const ends=range(q.n).filter(b=>b>a&&i.marks.includes(10*a+b))
   return {a,ends,full:ends.length===q.n-a-1}
  })
 }
 function segments(q,i){
  const groups=segmentGroups(q,i)
  const current=groups.find(g=>!g.full)
  const a=current?.a
  const step=336/q.n
  const x=k=>(k+.5)*step
  const arcs=groups.flatMap(group=>group.ends.map(b=>{
   const left=x(group.a),right=x(b)
   const active=group===current||!current
   return `<path class="segment-arc" d="M${left} 80 Q${(left+right)/2} ${80-(right-left)*.49} ${right} 80"
    stroke="${active?'#256657':'#77998e'}" stroke-width="${active?3:2}" fill="none"/>`
  })).join('')
  const points=range(q.n).map(k=>{
   const active=k===a, linked=current?.ends.includes(k)
   const locked=!current||k<=a||linked
   return `<button type="button" class="point${active?' origin':''}" data-point="${k}"
    aria-label="${q.labels[k]}${active?' 起点':linked?' 已连接':''}"
    ${active?'aria-disabled="true"':locked?'disabled':''}><span>${q.labels[k]}${linked?' ✓':''}</span></button>`
  }).join('')
  const rows=groups.filter(g=>g.ends.length).map(g=>
   `<li><b>${q.labels[g.a]} 起点</b><span>${g.ends.map(b=>q.labels[g.a]+q.labels[b]).join('、')}</span><strong>${g.ends.length} 条</strong></li>`
  ).join('')
  const instruction=current?`从 ${q.labels[a]} 向右拉线，也可以点右边的点。`:'都连好了，把每组的条数加起来。'
  return `<div role="status" data-pinyin>${instruction}</div>
   <div class="connections">
    ${svg(`<path d="M${x(0)} 80H${x(q.n-1)}" stroke="#253c35" stroke-width="2"/>
     ${arcs}
     <line class="pull" stroke="#a76524" stroke-width="4" stroke-linecap="butt" y1="80" y2="80"/>`)}
    <div class="points">${points}</div>
   </div>
   ${rows?`<ul class="pairs">${rows}</ul>${button('undo','撤销上一条')}`:''}`
 }
 function connect(b){
  const group=segmentGroups(q,i).find(g=>!g.full)
  if(!group||b<=group.a||b>=q.n||group.ends.includes(b))return
  i.marks.push(group.a*10+b)
  delete i.first
  save();render()
  root.querySelector('.point:not(:disabled):not(.origin),form input:enabled')?.focus({preventScroll:true})
 }
 function pullLine(e){
  const origin=e.target.closest('.origin')
  if(!origin||!e.isPrimary||e.button!==0)return
  const box=origin.parentNode.getBoundingClientRect()
  const a=+origin.dataset.point
  const line=root.querySelector('.pull')
  const endAt=event=>Math.floor((event.clientX-box.left)*q.n/box.width)
  const start=(a+.5)*336/q.n
  line.setAttribute('x1',start)
  line.setAttribute('x2',start)
  origin.setPointerCapture(e.pointerId)
  origin.onpointermove=event=>{
   const pos=(event.clientX-box.left)*336/box.width
   line.setAttribute('x2',Math.max(start,Math.min(336,pos)))
  }
  origin.onpointerup=event=>{
   line.setAttribute('x2',start)
   if(event.clientY>=box.top-48&&event.clientY<=box.bottom+12)connect(endAt(event))
  }
  origin.onpointercancel=()=>line.setAttribute('x2',start)
 }
 function rods({a,b},c){
  const scale=312/(a+b)
  const left=12, joint=left+(a-c)*scale, end=left+a*scale, right=joint+b*scale
  const green='#256657', brown='#884c25', ink='#253c35'
  function brace(x,z,y,up,label,color){
   const mid=(x+z)/2
   const d=Math.min(6,(z-x)/4)
   // A collapsed interval has one endpoint. Keep its zero label visible.
   const path=d===0?'M0 0V12':
    `M0 0 Q0 6 ${d} 6 H${mid-x-d} Q${mid-x} 6 ${mid-x} 12
     Q${mid-x} 6 ${mid-x+d} 6 H${z-x-d} Q${z-x} 6 ${z-x} 0`
   return `<g fill="${color}">
    <path transform="translate(${x} ${y}) scale(1 ${up?-1:1})" d="${path}" fill="none" stroke="${color}" stroke-width="1.6"/>
    <text x="${mid}" y="${y+(up?-17:31)}">${label}</text></g>`
  }
  const total=a+b-c
  return `<svg viewBox="0 0 336 242" role="img" text-anchor="middle" font-size="18" font-weight="600"
    aria-label="单位厘米，第一根 ${a}，第二根 ${b}，左段 ${a-c}，重叠 ${c}，右段 ${b-c}，全长 ${total}">
    ${brace(left,end,39,true,'第一根 '+a,green)}
    <rect x="${left}" y="43" width="${a*scale}" height="23" rx="5" fill="#9dd1b6"/>
    <rect x="${joint}" y="70" width="${b*scale}" height="23" rx="5" fill="#efbe81"/>
    <rect x="${joint}" y="41" width="${c*scale}" height="54" fill="#884c2526" stroke="${brown}" stroke-dasharray="4 3"/>
    ${brace(joint,right,97,false,'第二根 '+b,brown)}
    <path d="M${left} 66V144 M${joint} 95V144 M${end} 95V144 M${right} 93V144" stroke="#687970" stroke-dasharray="3 4" opacity=".55"/>
    ${brace(left,joint,145,false,a-c,green)}
    ${brace(joint,end,145,false,c,brown)}
    ${brace(end,right,145,false,b-c,green)}
    ${brace(left,right,190,false,'全长 '+total+' 厘米',ink)}
   </svg>`
 }
 function ruler(task,position,movable,showOriginal){
  const n=Math.max(7,task.b), step=300/n
  const x=k=>18+step*k
  const width=step*task.answer
  const ticks=range(n+1).map(k=>`<path d="M${x(k)} 48v23${k<n?'m'+step/2+' -23v10':''}" stroke="#253c35"/>
   <text x="${x(k)}" y="94">${k}</text>`).join('')
  return svg(`<rect x="4" y="48" width="328" height="54" fill="#f6dfaa"/>${ticks}
   ${showOriginal?`<rect x="${x(task.a)}" y="4" width="${width}" height="38" rx="5" fill="none" stroke="#95602d" stroke-dasharray="4 3"/>`:''}
   <g id="strip" transform="translate(${x(position)} 0)">
    <rect y="7" width="${width}" height="32" rx="5" fill="#eaad72"/>
    <path d="M0 39V49M${width} 39V49" stroke="#253c35" stroke-dasharray="3 2"/>
    ${movable?`<rect id="handle" width="${width}" height="47" fill="transparent" style="touch-action:none;cursor:grab"/>`:''}
   </g>`)
 }
 function guide(){
  i.draft=''
  i.ribbon={stage:'move',position:q.a,choices:[],readings:[],checks:[]}
 }
 function newExample(){
  // Vary both the origin and the length, without changing the original score.
  let seed=i.seed, task
  do{
   task=measureQuestion(0,++seed,i.level)
  }while(task.a===q.a||task.b===q.b||task.answer===q.answer)
  MathPracticeConstraints.assertQuestions([task])
  i.ribbon.seed=seed
  i.ribbon.stage='check'
  i.draft=''
 }
 function ribbonPage(){
  const g=i.ribbon
  const stage=g?.stage||'initial'
  const check=stage==='check'
  const task=check?measureQuestion(0,g.seed,i.level):q
  const aligned=['change','read','length','explain'].includes(stage)
  const moving=stage==='move'
  const position=moving?g.position:aligned?0:task.a
  const complete=check?g.checks.at(-1)===task.answer:stage==='initial'&&i.tries.at(-1)===task.answer
  const prompt={
   move:'拖动彩带，让左端对准刻度 0。',
   change:'彩带平移后，长度变了吗？',
   read:'现在彩带的右端对准哪个刻度？',
   length:'原来的彩带长多少厘米？',
   explain:'平移前后，彩带一样长。',
   check:'换一条彩带，它长多少厘米？'
  }[stage]||task.prompt
  let message='',controls=''
  const next=button('next',!continuous(r)&&r.index+1===r.items.length?'查看结果':'下一题',true)
  if(complete){
   message='答对了。'+task.explanation
   controls=next
  }else if(moving){
   if(i.tries.length)message=i.tries.at(-1)===q.b?'你填的是右端刻度。试着把彩带移到左边。':'再量一次，尺子保持不动。'
   controls=button('left','向左移一格')+button('right','向右移一格')
  }else if(stage==='change'){
   if(g.choices.length)message='虚线是原来的位置。彩带只换了位置，有拉长或剪短吗？'
   controls=button('shorter','变短了')+button('same','没变')+button('longer','变长了')
  }else if(stage==='explain'){
   message=q.explanation
   controls=button('retest','换题复测',true)
  }else{
   if(stage==='read'&&g.readings.length)message='沿着右端的虚线向下看。'
   if(stage==='length'&&i.tries.length>1)message='左端对准 0 后，右端的刻度就是长度。'
   if(check&&g.checks.length)message=g.checks.length===1?'再检查一下两个端点。':task.explanation
   controls=`<form><label class="pattern-inputs">${stage==='read'?'刻度':'答'}
    <input type="text" data-integer-input aria-label="答案" maxlength="2" inputmode="numeric" required value="${i.draft}"> ${stage==='read'?'':'厘米'}</label>
    <div class="actions">${button('submit','提交答案',true)}</div></form>`
   if(stage==='initial')controls+='<p>'+button('hint','提示')+' <small>使用提示后不计独立答对</small></p>'
  }
  return `<p class="pattern-prompt" data-pinyin>${prompt}</p>
   <figure>${ruler(task,position,moving,aligned||moving)}${aligned?'原来的位置用虚线标出':''}</figure>
   ${message?`<aside role="status" data-pinyin>${message}</aside>`:''}
   <div class="ribbon-controls">${controls}</div>`
 }
 function moveTo(position){
  const g=i.ribbon
  g.position=Math.max(0,Math.min(q.a,Math.round(position)))
  if(!g.position)g.stage='change'
  save();render()
 }
 root.onpointerdown=e=>{
  if(e.target.closest(".origin"))return pullLine(e)
  if(e.target.id!=='handle'||!e.isPrimary)return
  const handle=e.target,strip=handle.parentNode
  const step=300/Math.max(7,q.b)
  const scale=handle.ownerSVGElement.getScreenCTM().a
  const initial=i.ribbon.position
  const at=event=>Math.max(0,Math.min(q.a,initial+(event.clientX-e.clientX)/scale/step))
  handle.setPointerCapture(e.pointerId)
  handle.onpointermove=event=>strip.setAttribute('transform',`translate(${18+step*at(event)} 0)`)
  handle.onpointerup=event=>moveTo(at(event))
  handle.onpointercancel=()=>moveTo(initial)
 }
 let r,i,q
 function page(){
  r=data.runs[data.active]
  if(!r)return menu()
  const back=button('back',streak?'返回闯关':'返回题目列表')
  if(done(r))return `<article class="card"><h2>${r.legacy&&r.mode===1?'积木高度':titles[r.mode]} · 已完成</h2>独立答对 ${r.items.filter(independent).length} / ${r.index}${r.items.map(t=>'<p>'+(r.legacy&&t.type===1?'积木高度':titles[t.type])+' · '+(independent(t)?'独立答对':t.tries.length>1?'订正后答对':'提示后答对')+(t.ribbon?.checks.length?(t.ribbon.checks.length===1?' · 复测一次答对':' · 复测订正'):'')+'</p>').join('')}<div class="actions">${back}${button('start'+r.mode,'再练一次')}</div></article>`
  i=r.items[r.index]
  q=measureQuestion(i.type,i.seed,i.level,r.legacy)
  const header= `<div class="back-list">${back}</div><article class="card">
  <div class="question-meta"><span class="meta">${r.legacy&&r.mode===1?'积木高度':titles[r.mode]} · 第 ${r.index+1}${continuous(r)?'':' / '+r.items.length} 题</span></div>
  <h2 class="question-title" data-pinyin>${r.legacy&&i.type===1?'分层计算积木高度':labels[i.type]}</h2>
`
  if(i.type===0){
   if(!i.ribbon&&i.tries.at(-1)!==q.answer&&(i.help||i.tries.length))guide()
   return header+ribbonPage()+'</article>'
  }
  const ok=i.tries.at(-1)===q.answer
  const last=i.tries.at(-1)
  let hint=q.hint

  if(q.layers&&last===q.layers.reduce((sum,l)=>sum+l.h*l.n,0))hint='同一层并排放两块，塔会变高吗？点一下这一层。'
  if(i.type===2&&last===q.a+q.b+q.c)hint='试着把两根竹竿叠在一起。重叠越多，全长越短还是越长？'
  if(i.type===3&&last===q.n-1)hint='除了相邻的点，试着连第一个点和第三个点。'
  const feedback=ok?'答对了。'+q.explanation:i.tries.length?'上次填了 '+i.tries.at(-1)+'，再试一次。'+(i.tries.length>1?q.explanation:hint):i.help?q.hint:''
  return header+`
  <p class="pattern-prompt" data-pinyin>${q.prompt}</p><figure>${diagram(q,i)}</figure>
  <form><label class="pattern-inputs">答 <input type="text" data-integer-input aria-label="答案" maxlength="2" inputmode="numeric" required value="${i.draft}" ${ok?'disabled':''}> ${q.unit}</label>
  ${ok?'':'<div class="actions">'+button('submit','提交答案',true)+'</div>'}</form>
  ${feedback?'<aside role="status" data-pinyin>'+feedback+'</aside>':''}
  ${ok?button('next',!continuous(r)&&r.index+1===r.items.length?'查看结果':'下一题',true):!feedback?'<p>'+button('hint','提示')+' <small>使用提示后不计独立答对</small></p>':''}</article>`
 }
 function render(){
  root.innerHTML=page()
  const current=streak?'#streak':'#classified'
  for(const a of document.querySelectorAll('.practice-modes a')){
   if(a.hash===current)a.setAttribute('aria-current','page')
   else a.removeAttribute('aria-current')
  }
  const rounds=streak?[latest(4)]:categories.map(latest)
  document.querySelector('#overall').textContent='已完成 '+rounds.reduce((sum,t)=>sum+(t?.index||0),0)+(streak?' / '+(latest(4)?.items.length??10):'')+' 题'
  PinyinAid.annotate(root)
 }
 function switchMode(random){
  streak=random
  data.active=-1
  save()
  render()
 }
 document.querySelector('.practice-modes').onclick=e=>{
  const a=e.target.closest('a')
  if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return
  e.preventDefault()
  history.replaceState(null,'',a.hash)
  switchMode(a.hash==='#streak')
 }
 if(data.runs[data.active]){
  if((data.runs[data.active].mode===4)!==streak)data.active=-1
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
  const stage=i.ribbon?.stage
  if(stage==='read'){
   i.ribbon.readings.push(+i.draft)
   if(+i.draft===q.answer)i.ribbon.stage='length'
   i.draft=''
  }else if(stage==='check'){
   i.ribbon.checks.push(+i.draft)
   i.draft=''
  }else{
   i.tries.push(+i.draft)
   if(i.type===0){
    if(stage==='length'&&+i.draft===q.answer)i.ribbon.stage='explain'
    if(!stage&&+i.draft!==q.answer)guide()
   }
  }
  if(+i.draft!==q.answer)i.draft=''
  save();render()
  if(i.ribbon?.stage==='explain'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const start=q.a*300/Math.max(7,q.b)
   root.querySelector('#strip').animate([
    {transform:'translateX('+(18+start)+'px)'},{transform:'translateX(18px)'}
   ],{duration:1100,easing:'ease-in-out'})
   root.querySelector('aside').animate([{opacity:0},{opacity:1}],{delay:850,duration:300,fill:'backwards'})
  }
  root.querySelector('[data-act=next],input[data-integer-input]:enabled')?.focus()
 }
 root.onkeydown=e=>{
  if(e.target.matches('.tower-view [data-act]')&&['Enter',' '].includes(e.key)){
   e.preventDefault()
   if(!e.repeat)e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
  }
 }
 root.onclick=e=>{
  const point=e.target.closest('.point')
  if(point)return connect(+point.dataset.point)
  const act=e.target.closest('[data-act]')?.dataset.act
  if(!act||act==='submit')return
  e.preventDefault()
  if(act.startsWith('start'))start(+act.slice(5))
  if(act==='resumeTower')data.active=data.runs.indexOf(unfinishedTower())
  if(act==='back')data.active=-1
  if(act==='hint'){
   i.help=true
   if(i.type===0)guide()
  }
  if(act==='left'||act==='right')return moveTo(i.ribbon.position+(act==='left'?-1:1))
  if(['shorter','same','longer'].includes(act)){
   i.ribbon.choices.push(act)
   if(act==='same')i.ribbon.stage='read'
  }
  if(act==='retest')newExample()
  if(act==='next'){
   // Old fixed rounds may still have unattempted, pre-generated questions.
   if(continuous(r)){
    r.items.splice(r.index+1, r.items.length, randomItem(r.mode,i))
    r.continuous=true
   }
   r.index++
  }
  if(act==='undo')i.marks.pop()
  if(act.startsWith('mark')){
   const k=+act.slice(4)
   if(i.marks.includes(k))i.marks=i.marks.filter(v=>v!==k)
   else i.marks.push(k)
  }
  save();render()
  root.querySelector('[data-act="'+act+'"]')?.focus({preventScroll:true})
 }
 render()
})()
