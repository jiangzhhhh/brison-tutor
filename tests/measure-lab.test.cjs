const test=require('node:test')
const assert=require('node:assert/strict')
const generate=require('../dist/exercises/grade-2/semester-1/math/measure-bank.js')
const constraints=require('../dist/exercises/grade-2/semester-1/math/math-practice-constraints.js')
test('测量与图形：分层、刻度、长度并集与端点枚举独立验算',()=>{
 for(const type of [0,1,2,3,5])for(let level=0;level<4;level++)for(let s=1;s<=500;s++){
  const q=generate(type,s*15791,level)
  assert.deepEqual(q,generate(type,s*15791,level))
  assert.ok(constraints.allowsQuestion(q))
  let count=0
  if(type===0){
   assert.ok(q.a>0&&q.b<=q.a+6)
   assert.ok(q.a>=q.offset&&q.offset+q.answer<=7)
   for(let k=q.a;k<q.b;k++)count++
  }
  if(type===1||type===5){
   assert.equal(q.layers.length,level+2)
   for(const l of q.layers){
    const ref=q.pieces.find(p=>p.shape===l.shape)
    assert.equal(l.h,ref.h)
    count+=ref.h
   }
  }
  if(type===2){
   assert.ok(q.c>0&&q.c<Math.min(q.a,q.b))
   for(let k=0;k<q.a+q.b;k++){
    const left=k<q.a,right=k>=q.a-q.c&&k<q.a-q.c+q.b
    if(q.reverse?left&&right:left||right)count++
   }
  }
  if(type===3)assert.equal(q.labels,["ABC","ABCD","ABCDE","ABCDEF"][level])
  if(type===3)for(let a=0;a<q.n;a++)for(let b=a+1;b<q.n;b++)count++
  assert.equal(q.answer,count)
  assert.ok(count>0&&count<100)
 }
})
