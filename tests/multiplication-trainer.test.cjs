const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const bank = require.resolve('../dist/exercises/grade-2/semester-1/math/multiplication-bank.js');
const {BANK, Trainer, solutionsFor, validAnswer} = runInNewContext(
  readFileSync(bank, 'utf8') + '\n({BANK, Trainer, solutionsFor, validAnswer})'
);

test('乘法反向训练按积去重，接受交换乘数和含 1 的解', () => {
  assert.equal(BANK.size, 31);
  assert.equal(BANK.has(7), false);
  assert.equal(validAnswer(6, 6, 1), true);
  assert.equal(validAnswer(12, 1, 12), false);
  assert.equal(solutionsFor(6).join(';'), '1,6;2,3');
  assert.equal(solutionsFor(36).join(';'), '4,9;6,6');
  for (const p of BANK.keys()) {
    for (const [a,b] of solutionsFor(p)) assert(validAnswer(p,b,a));
  }
});

test('答错或不会后隔四题重练，连对重新计数', () => {
  for (const skip of [true,false]) {
    const t = new Trainer(() => 0.5);
    const first = t.current;
    assert.equal(t.answer(1,1,skip).ok,false);
    assert.equal(t.wrong,1);
    for (let i=0;i<4;i++) {
      assert.notEqual(t.next(),first);
      assert(t.answer(...solutionsFor(t.current)[0]).ok);
    }
    assert.equal(t.streak,4);
    assert.equal(t.next(),first);
    t.answer(null,null,true);
    assert.equal(t.streak,0);
    assert.equal(t.attempts.get(first).wrong,2);
  }
});
