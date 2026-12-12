((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChineseDiagnosticSources = factory();
})(globalThis, () => {
  'use strict';

  // 出处标明题型或素材形式的参考题，练习题面仍使用自编变式。
  const entries = new Map();
  function add(id, location, types) {
    for (const type of types) entries.set(type, { id, location });
  }
  add('2020-广州市天河区-chinese', '广州天河卷第 1–2 题', ['sounds', 'polyphonic', 'write-word']);
  add('2020-广州市天河区-chinese', '广州天河卷第 6–7 题', ['homophones', 'lookalike']);
  add('2020-广州市黄浦区-chinese', '广州黄埔旧卷第 4–8 题', ['form-character', 'word-building']);
  add('2020-广州市花都区-chinese', '广州花都卷第 3、6 题', ['dictionary', 'strokes']);
  add('2020-广州市花都区-chinese', '广州花都卷第 4–7 题', ['word-class', 'classifier', 'word-match', 'word-pattern']);
  add('2020-广州市花都区-chinese', '广州花都卷第 10–14 题', ['idiom', 'classic', 'classic-use']);
  add('2020-广州市花都区-chinese', '广州花都卷第 8–9 题', ['punctuation', 'imitate']);
  add('2021-广州市黄埔区-chinese', '广州黄埔 2021 卷第 2–3 页', ['speaking']);
  add('2020-广州市黄浦区-chinese', '广州黄埔旧卷词句运用、教材同类练习', ['near-meaning', 'sentence-order', 'sentence-rewrite']);
  add('2020-广州市花都区-chinese', '广州花都卷第 16–17 题阅读材料', [
    'read-detail', 'read-order', 'read-meaning', 'read-reason', 'read-main', 'read-reference', 'read-evidence'
  ]);
  add('2020-广州市黄浦区-chinese', '广州黄埔旧卷自然段题', ['read-structure']);
  add('2020-广州市天河区-chinese', '广州天河卷第 14、16 题', ['picture', 'note']);
  return Object.freeze({ forType: type => entries.get(type) });
});
