function measureQuestion(type,seed,level,legacy=false){
 let s=seed
 const pick=(a,b)=>a+Math.floor(((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)*(b-a+1))
 const q={id:[type,seed,level].join('-'),type,unit:'厘米'}
 if(type===0){
  const a=pick(1,3+level),b=a+pick(2,6)
  Object.assign(q,{a,b,offset:pick(0,Math.min(a,7-(b-a))),prompt:'图中的彩带长多少厘米？',answer:b-a,hint:'从彩带左端开始，每两个相邻刻度之间是 1 厘米。',explanation:`右端减左端，${b} − ${a} ＝ ${b-a} 厘米。`})
 }else if(type===1&&legacy){
  const layers=Array.from({length:level+2},(_,i)=>({h:pick(2,4),n:i===0?pick(2,3):pick(1,3)}))
  const answer=layers.reduce((n,l)=>n+l.h,0)
  Object.assign(q,{layers,answer,prompt:'这座积木塔高多少厘米？',hint:'并排的积木一样高。每层只取一个高度。',explanation:layers.map(l=>l.h).join(' ＋ ')+` ＝ ${answer} 厘米。`})
 }else if(type===1||type===5){
  const heights={slab:pick(1,2),cube:3,disk:pick(1,2),post:pick(4,6)}
  const pieces=Object.entries(heights).map(([shape,h])=>({shape,h}))
  // Bottom to top. Wide supports carry paired cubes, narrow posts are centered.
  const plans=[
   [['slab','pair'],['disk','pair'],['slab','post']],
   [['slab','disk','pair'],['disk','post','disk'],['slab','post','cube']],
   [['slab','disk','post','disk'],['disk','post','slab','pair'],['slab','pair','slab','cube']],
   [['slab','disk','post','slab','pair'],['disk','post','disk','slab','pair'],['slab','pair','slab','post','disk']]
  ]
  const layers=plans[level][pick(0,2)].map(name=>{
   const shape=name==='pair'?'cube':name
   return {shape,n:name==='pair'?2:1,h:heights[shape]}
  })
  const answer=layers.reduce((sum,l)=>sum+l.h,0)
  Object.assign(q,{pieces,layers,answer,prompt:'这座积木塔高多少厘米？',hint:'先看上面的积木图，找出每层的高度。并排的积木只算一次。',explanation:layers.map(l=>l.h).join(' ＋ ')+` ＝ ${answer} 厘米。`})
 }else if(type===2){
  const a=pick(5,10)*5,b=level?pick(5,10)*5:a,c=level>1?pick(6,18):pick(1,3)*5
  const total=a+b-c,reverse=level===3
  Object.assign(q,{a,b,c,reverse,answer:reverse?c:total,prompt:`两根竹竿分别长 ${a} 和 ${b} 厘米，`+(reverse?`接好后全长 ${total} 厘米。重叠多少厘米？`:`重叠 ${c} 厘米。接好后全长多少厘米？`),hint:'把两根长度相加，重叠部分就算了两次。',explanation:`${a} ＋ ${b} − ${reverse?total:c} ＝ ${reverse?c:total} 厘米。`})
 }else{
  const n=level+3,answer=n*(n-1)/2
  Object.assign(q,{n,labels:"ABCDEF".slice(0,n),answer,unit:'条',prompt:'用图上的点作端点，一共有多少条不同的线段？',hint:'从最左边的点向右连，再换下一个起点。反过来连是同一条。',explanation:'按起点从左往右数，'+Array.from({length:n-1},(_,i)=>n-i-1).join(' ＋ ')+` ＝ ${answer} 条。`})
 }
 return q
}
if(typeof module==='object')module.exports=measureQuestion
