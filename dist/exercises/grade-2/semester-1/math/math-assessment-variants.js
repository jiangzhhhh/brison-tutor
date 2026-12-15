((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math-assessment-extensions.js'),
    require('./math-practice-constraints.js'), require('./math-assessment-exam-formats.js'));
  else root.MathAssessmentVariants = factory(root.MathAssessmentExtensions, root.MathPracticeConstraints, root.MathAssessmentExamFormats);
})(globalThis, (extensions, constraints, exam) => {
  'use strict';

  const range = (min, max) => Array.from({ length: max - min + 1 }, (_, index) => min + index);
  const bits = [0, 1];
  const digits = range(0, 9);
  const factors = range(2, 9);
  const specs = new Map();
  const types = new Map();
  const field = (label, expected) => ({ label, expected });
  const item = (prompt, fields, explanation, extra) => ({ prompt, fields, explanation, ...extra });
  const result = (prompt, answer, explanation, label = '得数', extra) => item(prompt, [field(label, answer)], explanation, extra);
  const choice = (prompt, options, expected, explanation, extra) =>
    item(prompt, [{ label: '选择答案', expected, options }], explanation, extra);
  const compare = (left, right) => left === right ? '＝' : left < right ? '＜' : '＞';
  const signs = ['＜', '＝', '＞'];
  const clockText = time => `${Math.floor(time / 60)} 时 ${time % 60} 分`;
  const sum = values => values.reduce((total, value) => total + value, 0);

  function register(typeId, form, domains, solve, transfer = false, label) {
    const id = `${typeId}:param-v1:${form}`;
    if (specs.has(id)) throw new Error(`问法 ID 重复 ${id}`);
    const spec = { id, typeId, form, domains, solve, transfer, label,
      size: domains.reduce((total, domain) => total * domain.length, 1) };
    specs.set(id, spec);
    if (!types.has(typeId)) types.set(typeId, []);
    types.get(typeId).push(spec);
  }

  function build(spec, values) {
    const question = spec.solve(...values);
    if (question) return { ...question, id: `${spec.id}:${values.join('-')}`, typeId: spec.typeId,
      form: spec.form, transfer: spec.transfer, parameters: values };
  }

  function getQuestion(id) {
    if (typeof id !== 'string' || !id.includes(':param-v1:')) return;
    const at = id.lastIndexOf(':');
    const spec = specs.get(id.slice(0, at));
    const raw = id.slice(at + 1);
    if (!spec || raw.length > spec.domains.length * 4 - 1 || !/^\d{1,3}(?:-\d{1,3})*$/.test(raw)) return;
    const values = raw.split('-').map(Number);
    if (values.length !== spec.domains.length || values.join('-') !== raw ||
        !values.every((value, index) => spec.domains[index].includes(value))) return;
    return build(spec, values);
  }

  function at(spec, index) {
    const values = [...spec.domains].reverse().map(domain => {
      const value = domain[index % domain.length];
      index = Math.floor(index / domain.length);
      return value;
    }).reverse();
    return build(spec, values);
  }

  const signature = question => JSON.stringify([question.prompt, question.diagram, question.fields.map(({ options }) => options && [...options].sort())]);

  function generate(typeId, { form, transfer = false, random = Math.random, seen = [], exclude = [], preferForm,
    diversify = false, accept } = {}) {
    const forms = (types.get(typeId) ?? []).filter(spec => form ? spec.form === form : spec.transfer === transfer);
    if (!forms.length) return;
    const offset = Math.floor(random() * forms.length);
    const ordered = [...forms.slice(offset), ...forms.slice(0, offset)];
    const omitted = new Set(exclude.map(signature));
    const tried = new Set(seen.map(signature));
    const seenForms = new Set(seen.map(question => question.form));
    const selectedForms = new Set(exclude.map(question => question.form));
    const rank = spec => (spec.form === preferForm ? -4 : 0) + (selectedForms.has(spec.form) ? 2 : 0) +
      (diversify && seenForms.has(spec.form) ? 1 : 0);
    ordered.sort((a, b) => rank(a) - rank(b));

    let fallback;
    for (const spec of ordered) {
      const start = Math.floor(random() * spec.size);
      for (let index = 0; index < spec.size; index++) {
        const question = at(spec, (start + index) % spec.size);
        if (!question || !constraints.allowsQuestion(question) || (accept && !accept(question))) continue;
        const key = signature(question);
        if (omitted.has(key)) continue;
        if (!tried.has(key)) return question;
        fallback ??= question;
      }
    }
    return fallback;
  }

  for (const [form, extra] of [['exact-ten', 0], ['over-ten', 1]]) {
    register('carry', form, [range(12, 89), range(11, 88)], (a, b) => {
      const ones = a % 10 + b % 10;
      if (a > b || a + b > 100 || (extra ? ones < 11 : ones !== 10)) return;
      return result(`${a} ＋ ${b} ＝`, a + b, `个位和是 ${ones}，向十位进 1。和是 ${a + b}。`, '得数', { notation: true });
    });
  }
  for (const [form, zero] of [['zero-ones', true], ['borrow-ones', false]]) {
    register('borrow', form, [range(20, 90), range(11, 88)], (a, b) => {
      if (a <= b || a % 10 >= b % 10 || (a % 10 === 0) !== zero) return;
      return result(`${a} － ${b} ＝`, a - b, `个位不够减，从十位退 1。差是 ${a - b}。`, '得数', { notation: true });
    });
  }

  for (const [type, forms] of [['same-add-sub', ['add-add', 'subtract-subtract']], ['mixed-add-sub', ['add-subtract', 'subtract-add']]]) {
    for (const form of forms) {
      const [left, right] = form.split('-').map(operator => operator === 'add' ? 1 : -1);
      register(type, form, [range(10, 84), range(5, 34), range(5, 28)], (a, b, c) => {
        const first = a + b * left;
        const total = first + c * right;
        if (first < 0 || first > 100 || total < 0 || total > 100) return;
        const op = sign => sign === 1 ? '＋' : '－';
        return result(`${a} ${op(left)} ${b} ${op(right)} ${c} ＝`, total,
          `先算 ${a} ${op(left)} ${b} ＝ ${first}，再算 ${first} ${op(right)} ${c} ＝ ${total}。`);
      });
    }
  }

  register('product', 'multiplication', [range(1, 9), range(1, 9)], (a, b) =>
    result(`${a} × ${b} ＝`, a * b, `有 ${a} 个 ${b} 相加，结果是 ${a * b}。`));
  for (const [form, first] of [['missing-left', true], ['missing-right', false]]) {
    register('missing-factor', form, [range(1, 9), factors], (a, b) => result(`${first ? `□ × ${a}` : `${a} × □`} ＝ ${a * b}`, b,
      `已知一个乘数是 ${a}，积是 ${a * b}，另一个乘数是 ${b}。`, '方框里的数'));
  }
  for (const [form, lower] of [['below-product', false], ['above-product', true]]) {
    register('missing-factor', form, [factors, range(2, 8), range(1, 8)], (a, b, offset) => {
      if (offset >= a) return;
      const boundary = a * b + (lower ? -offset : offset);
      const next = lower ? b - 1 : b + 1;
      return result(`□ 里最${lower ? '小' : '大'}能填几？\n□ × ${a} ${lower ? '＞' : '＜'} ${boundary}`, b,
        `${b} × ${a} ＝ ${a * b}，符合条件。${next} × ${a} ＝ ${next * a}，已经不符合条件了。`, '方框里的数');
    }, true);
  }
  register('quotient', 'division', [range(1, 9), range(1, 9)], (a, b) =>
    result(`${a * b} ÷ ${a} ＝`, b, `因为 ${a} × ${b} ＝ ${a * b}，所以商为 ${b}。`));

  for (const [form, position] of [['left-add', 0], ['right-add', 1], ['left-subtract', 2], ['right-subtract', 3]]) {
    register('order', form, [factors, factors, range(2, 36)], (a, b, c) => {
      const product = a * b;
      const total = [c + product, product + c, c - product, product - c][position];
      if (total < 0 || total > 100) return;
      const first = `${a} × ${b}`;
      const prompt = [`${c} ＋ ${first}`, `${first} ＋ ${c}`, `${c} － ${first}`, `${first} － ${c}`][position];
      return item(`${prompt} ＝`, [field('第一步的得数', product), field('最后的得数', total)],
        `先算乘法 ${first} ＝ ${product}，再算得 ${total}。`);
    });
  }
  register('order', 'grouped-add', [range(2, 6), range(2, 6), range(2, 4)], (each, first, other) => {
    const total = each * (first + other);
    const expected = `（${first} ＋ ${other}）× ${each}`;
    const options = [expected, `${first} × ${each} ＋ ${other}`, `${first} ＋ ${other} × ${each}`];
    return item(`每包有 ${each} 支彩笔。先拿了 ${first} 包，又拿了 ${other} 包。选出先算总包数的算式，再求一共有多少支彩笔。`,
      [{ label: '算式', options, expected }, field('彩笔支数', total)], `先合并包数，再算 ${first + other} × ${each} ＝ ${total}（支）。`);
  }, true);
  register('order', 'grouped-subtract', [factors, range(3, 9), range(1, 7)], (each, original, removed) => {
    if (removed >= original) return;
    const remaining = original - removed;
    const expected = `（${original} － ${removed}）× ${each}`;
    return item(`每包有 ${each} 粒种子。原有 ${original} 包，送走 ${removed} 包。选出先算剩下包数的算式，再求还剩多少粒种子。`,
      [{ label: '算式', options: [expected, `${original} × ${each} － ${removed}`], expected }, field('剩下的种子数', remaining * each)],
      `先算剩下 ${remaining} 包，再算 ${remaining} × ${each} ＝ ${remaining * each}（粒）。`);
  }, true);

  for (const [form, position] of [['subtract-sum', 0], ['sum-then-subtract', 1], ['subtract-difference', 2]]) {
    register('parentheses', form, [range(20, 65), range(8, 32), range(5, 25)], (a, b, c) => {
      const inside = position === 2 ? b - c : a + b;
      const total = [a - b - c, inside - c, a - inside][position];
      const nested = position === 0 ? b + c : inside;
      if (nested < 0 || nested > 100 || total < 0 || total > 100) return;
      const prompt = [`${a} －（${b} ＋ ${c}）`, `（${a} ＋ ${b}）－ ${c}`, `${a} －（${b} － ${c}）`][position];
      return item(`${prompt} ＝`, [field('括号里的得数', nested), field('最后的得数', total)],
        `先算括号里面，得到 ${nested}。再算括号外面，结果是 ${total}。`);
    });
  }

  register('array', 'rows', [range(2, 6), range(2, 8), bits], (rows, columns, byColumn) => {
    const count = byColumn ? rows : columns;
    const groups = byColumn ? columns : rows;
    const axis = byColumn ? '列' : '行';
    return item(`按${axis}数一数。相同加数是几？有几个这样的数？一共有几个圆点？`,
      [field('相同加数', count), field('几个这样的数', groups), field('圆点总数', rows * columns)],
      `有 ${groups} ${axis}，每${axis} ${count} 个。一共 ${groups} × ${count} ＝ ${rows * columns} 个。`,
      { diagram: { kind: 'array', rows, columns } });
  });
  for (const [form, difference] of [['uneven-rows', 1], ['missing-dot', -1]]) {
    register('array', form, [range(3, 6), range(3, 7), range(0, 5)], (rows, columns, offset) => {
      if (offset >= rows) return;
      const counts = Array.from({ length: rows }, (_, index) => columns + (index === offset ? difference : 0));
      return result('每个圆点代表一个同学。图上一共有多少个同学？', sum(counts),
        `先按每行 ${columns} 个算出 ${rows * columns} 个，再${difference === 1 ? '加上多出的' : '减去缺少的'} 1 个，得到 ${sum(counts)} 个。`,
        '人数', { diagram: { kind: 'uneven-rows', counts }, probe: { label: '第一行有几个同学？', expected: counts[0], skill: '读图' } });
    }, true);
  }

  register('comparison', 'more-or-less', [range(13, 78), range(2, 20), bits], (fewer, extra, more) => {
    const greater = fewer + extra;
    const names = more ? '小雨比小安多几张' : '小安比小雨少几张';
    return result(`小雨有 ${greater} 张卡片，小安有 ${fewer} 张。${names}？`, extra,
      `用多的减少的，${greater} － ${fewer} ＝ ${extra}（张）。`, '答案（张）');
  });

  function differenceProblem(base, gap, direction, reverse, both) {
    const other = base + gap * (reverse ? -direction : direction);
    if (other <= 0 || other > 100 || (both && base + other > 100)) return;
    const relation = direction === 1 ? '多' : '少';
    const condition = reverse ? `二班有 ${base} 人。二班比一班${relation} ${gap} 人。` :
      `二班有 ${base} 人。一班比二班${relation} ${gap} 人。`;
    const explanation = `一班有 ${base} ${other > base ? '＋' : '－'} ${gap} ＝ ${other} 人。`;
    return item(`${condition}一班有多少人？${both ? '两班一共有多少人？' : ''}`,
      both ? [field('一班人数', other), field('两班总人数', base + other)] : [field('一班人数', other)],
      explanation + (both ? `两班合起来有 ${base + other} 人。` : ''));
  }
  for (const [form, reverse] of [['known-reference', false], ['known-compared', true]]) {
    register('given-difference', form, [range(18, 74), range(2, 18), bits], (base, gap, more) =>
      differenceProblem(base, gap, more ? 1 : -1, reverse, false));
    register('given-difference', reverse ? 'reverse-and-sum' : 'compare-and-sum', [range(14, 47), range(2, 15), bits], (base, gap, more) =>
      differenceProblem(base, gap, more ? 1 : -1, reverse, true), true);
  }

  register('equal-total', 'equal-sets', [factors, factors, bits], (groups, each, reverse) =>
    result(reverse ? `有 ${groups} 个盒子，每盒放了 ${each} 个乒乓球。一共放了多少个？` :
      `每盒放了 ${each} 个乒乓球，有 ${groups} 盒。一共放了多少个？`,
    groups * each, `${groups} × ${each} ＝ ${groups * each}（个）。`, '答案（个）'));
  register('equal-total', 'select-table-row', [range(2, 6), range(3, 7), range(0, 2)], (quantity, price, target) => {
    const names = ['橡皮', '彩笔', '笔记本'];
    const rows = names.map((name, index) => [name, `${price + index} 元`]);
    const unit = price + target;
    return result(`按表中的单价，买 ${quantity} 件${names[target]}一共多少钱？`, quantity * unit,
      `查表得到单价 ${unit} 元，${quantity} × ${unit} ＝ ${quantity * unit}（元）。`, '答案（元）',
      { diagram: { kind: 'table', headers: ['商品', '单价'], rows }, probe: { label: '这种商品每件多少元？', expected: unit, skill: '从表格找条件' } });
  }, true);
  register('equal-share', 'share-stickers', [factors, range(1, 9)], (groups, each) =>
    result(`把 ${groups * each} 张卡片平均分给 ${groups} 个人，每人分到多少张？`, each,
      `把 ${groups * each} 张平均分成 ${groups} 份，每份 ${each} 张。`, '答案（张）', { divisionSteps: [[groups, each]] }));
  register('equal-groups', 'pack-blocks', [range(1, 9), factors], (groups, each) =>
    result(`${groups * each} 块积木，每 ${each} 块装一盒，正好装几盒？`, groups,
      `${groups * each} ÷ ${each} ＝ ${groups}（盒）。`, '答案（盒）'));

  function changes(form, total, a, b, askBoth) {
    const signs = { 'return-after': [-1, 1], 'lend-twice': [-1, -1], 'refill-then-lend': [1, -1] }[form];
    const middle = total + signs[0] * a;
    const remaining = middle + signs[1] * b;
    if (middle <= 0 || middle > 100 || remaining < 0 || remaining > 100) return;
    const action = sign => sign === -1 ? '借出' : '放回';
    return item(`阅览室书架原有 ${total} 本书，上午${action(signs[0])} ${a} 本，下午${action(signs[1])} ${b} 本。${askBoth ? '上午结束时还剩多少本？' : ''}现在还剩多少本？`,
      askBoth ? [field('上午结束时的本数', middle), field('现在的本数', remaining)] : [field('答案（本）', remaining)],
      `先按上午的变化算得 ${middle} 本，再按下午的变化算得 ${remaining} 本。`);
  }
  for (const form of ['return-after', 'lend-twice', 'refill-then-lend']) {
    register('two-step', form, [range(20, 70), range(4, 24), range(3, 18)], (a, b, c) => changes(form, a, b, c, false));
    register('two-step', `middle-${form}`, [range(20, 70), range(4, 24), range(3, 18)], (a, b, c) => changes(form, a, b, c, true), true);
  }

  register('buy-together', 'bill', [factors, range(3, 9), range(2, 15)], (quantity, unit, another) => {
    const total = quantity * unit + another;
    return result(`一支笔 ${unit} 元，一个文具盒 ${another} 元。买 ${quantity} 支笔和一个文具盒，一共要多少钱？`,
      total, `${quantity} × ${unit} ＋ ${another} ＝ ${total}（元）。`, '答案（元）');
  });
  register('buy-together', 'price-list', [range(2, 7), range(3, 8), range(3, 12), range(1, 25)], (quantity, unit, another, spare) => {
    const total = quantity * unit + another;
    return item(`带 ${total + spare} 元买 ${quantity} 支笔和一盒彩泥。一共花多少元？还剩多少元？`,
      [field('一共花（元）', total), field('还剩（元）', spare)],
      `${quantity} × ${unit} ＋ ${another} ＝ ${total}（元），剩下 ${spare} 元。`,
      { diagram: { kind: 'table', headers: ['商品', '单价'], rows: [['笔', `${unit} 元`], ['彩泥', `${another} 元`]] } });
  }, true);

  for (const [form, table] of [['compare-packages', false], ['compare-labels', true]]) {
    register('unit-price', form, [factors, factors, range(2, 9), range(2, 9)], (left, right, p, q) => {
      if (left === right) return;
      const billA = left * p;
      const billB = right * q;
      const expected = p === q ? '一样' : p < q ? '甲' : '乙';
      const context = table ? '看表格，' : `甲包装 ${left} 块卖 ${billA} 元，乙包装 ${right} 块卖 ${billB} 元。`;
      const diagram = table ? { kind: 'table', headers: ['包装', '每包块数', '每包价格'], rows: [['甲', String(left), `${billA} 元`], ['乙', String(right), `${billB} 元`]] } : undefined;
      return choice(`${context}同款橡皮哪种包装每块更便宜？`, ['甲', '乙', '一样'], expected,
        `甲每块 ${billA} ÷ ${left} ＝ ${p} 元，乙每块 ${billB} ÷ ${right} ＝ ${q} 元。${expected === '一样' ? '两种一样' : `${expected}更便宜`}。`, { diagram });
    }, table);
  }

  const measures = [
    ['一支铅笔长约', '厘米', [15, 16, 17, 18, 19]], ['一本书厚约', '厘米', [1, 2, 3]],
    ['一块橡皮长约', '厘米', [3, 4, 5, 6]], ['一张打印纸长约', '厘米', [21, 30]],
    ['课桌高约', '厘米', [65, 70, 75]], ['小朋友的手掌宽约', '厘米', [6, 7, 8]],
    ['一张床长约', '米', [2]], ['一棵大树高约', '米', [6, 8, 10, 12]],
    ['一间教室长约', '米', [7, 8, 9, 10]], ['一根旗杆高约', '米', [8, 10, 12]],
    ['一辆公交车长约', '米', [8, 10, 12]], ['教室的门高约', '米', [2]]
  ];
  for (const [form, unit] of [['small-object', '厘米'], ['large-object', '米']]) {
    register('length-unit', form, [range(0, measures.length - 1), range(0, 4)], (index, sample) => {
      const [subject, expected, lengths] = measures[index];
      if (expected !== unit || sample >= lengths.length) return;
      const value = lengths[sample];
      return choice(`${subject} ${value}（　）。`, ['厘米', '米'], unit, `${subject} ${value} ${unit}。`);
    });
  }

  for (const [type, units] of [['length-convert', ['米', '厘米', 100]], ['time-convert', ['小时', '分钟', 60]]]) {
    const [large, small, factor] = units;
    for (const [form, offsets] of [['equal-units', [20]], ['near-unit', range(1, 39).filter(value => value !== 20)]]) {
      register(type, form, [range(1, 5), offsets, bits], (base, offset, reversed) => {
        const converted = base * factor;
        const other = converted + offset - 20;
        const pair = [`${base} ${large}`, `${other} ${small}`];
        if (reversed) pair.reverse();
        const expected = reversed ? compare(other, converted) : compare(converted, other);
        return choice(pair.join('  ○  '), signs, expected, `${base} ${large} ＝ ${converted} ${small}，按题目顺序比较，应填 ${expected}。`);
      });
    }
  }

  for (const [form, starts] of [['zero-mark', [0]], ['offset-mark', range(1, 9)]]) {
    register('ruler', form, [starts, range(2, 12)], (start, end) => {
      if (end - start < 2) return;
      return result('看图。这支铅笔长多少厘米？', end - start, `${end} － ${start} ＝ ${end - start}（厘米）。`,
        '答案（厘米）', { diagram: { kind: 'ruler', start, end } });
    });
  }
  for (const [form, offset] of [['offset-and-compare', 0], ['compare-pencil', 1]]) {
    register('ruler', form, [range(1, 8), range(3, 10), range(0, 4)], (start, end, delta) => {
      const length = end - start;
      if (length < 2 || length + delta - 2 <= 0) return;
      const strip = length + delta - 2;
      const reversed = offset === 1;
      const expected = reversed ? compare(length, strip) : compare(strip, length);
      const names = reversed ? ['铅笔', '纸条'] : ['纸条', '铅笔'];
      return choice(`纸条长 ${strip} 厘米，铅笔的长度如图。比较 ${names.join(' 和 ')} 的长度。\n${names.join('  ○  ')}`,
        signs, expected, `铅笔长 ${end} － ${start} ＝ ${length}（厘米）。按照题目顺序，应填 ${expected}。`,
        { diagram: { kind: 'ruler', start, end }, probe: { label: '图中的铅笔长多少厘米？', expected: length, skill: '读尺子' } });
    }, true);
  }

  const angleKinds = [['acute', '锐角', [25, 40, 55, 65, 75, 80]], ['right', '直角', [90]],
    ['obtuse', '钝角', [100, 105, 115, 125, 140, 155]]];
  for (const [form, label, angles] of angleKinds) {
    register('angle', form, [angles, [0, 35, 45, 75, 120, 135, 165, 195, 225, 255, 285, 315, 345]], (degrees, rotation) =>
      choice('图中画的是什么角？', angleKinds.map(([, name]) => name), label,
        degrees === 90 ? '两条边互相垂直，是直角。' : `这个角比直角${degrees < 90 ? '小' : '大'}，是${label}。`,
        { diagram: { kind: 'angle', degrees, rotation } }));
  }

  register('segments', 'outline', [range(3, 8), range(0, 11)], (sides, tilt) =>
    result('只数外边。外边有几条线段？', sides, `沿着图形外边数，一共有 ${sides} 条。`,
      '答案（条）', { diagram: { kind: 'polygon', sides, tilt } }));
  for (const [form, whole] of [['interior', false], ['all-segments', true]]) {
    register('segments', form, [range(4, 8), range(0, 11), range(1, 5)], (sides, tilt, diagonals) => {
      if (diagonals > sides - 3) return;
      return result(whole ? '外边和里面画出的线段一共有几条？' : '不数外边，只数里面画出的线段。有几条？',
        whole ? sides + diagonals : diagonals, whole ? `外边 ${sides} 条，里面 ${diagonals} 条，合计 ${sides + diagonals} 条。` :
          `里面有 ${diagonals} 条线段。`, '答案（条）', { diagram: { kind: 'polygon', sides, tilt, diagonals } });
    }, true);
  }

  register('intervals', 'distance-from-flags', [range(3, 10), range(2, 9)], (flags, gap) =>
    result(`一排插了 ${flags} 面旗，相邻两面相隔 ${gap} 米。第一面到最后一面相距多少米？`, (flags - 1) * gap,
      `${flags} 面旗之间有 ${flags - 1} 个间隔，共 ${(flags - 1) * gap} 米。`, '答案（米）'));
  register('intervals', 'flags-from-distance', [range(3, 10), range(2, 9)], (gaps, step) =>
    result(`一条 ${gaps * step} 米长的小路两端各插一面旗，中间每隔 ${step} 米插一面。一共插几面？`, gaps + 1,
      `共有 ${gaps} 个间隔，两端都插旗，要插 ${gaps + 1} 面。`, '答案（面）', { divisionSteps: [[step, gaps]] }));
  for (const [form, ends] of [['one-end', 1], ['no-ends', 0]]) {
    register('intervals', form, [range(3, 10), range(2, 9)], (gaps, step) => {
      const count = gaps - 1 + ends;
      return result(`一条直路长 ${gaps * step} 米。从起点开始数，每隔 ${step} 米是一个插旗点。${ends ? '起点插旗，终点不插' : '起点和终点都不插'}，其他点各插一面。一共插几面？`,
        count, `共有 ${gaps} 个间隔，中间有 ${gaps - 1} 个点。${ends ? '还要在起点插一面' : '两端都不插'}，所以共 ${count} 面。`, '答案（面）',
        { divisionSteps: [[step, gaps]] });
    }, true);
  }

  for (const [form, minutes] of [['five-minute-marks', range(0, 11).map(index => index * 5)],
    ['minute-marks', range(1, 59).filter(minute => minute % 5 !== 0)]]) {
    register('clock', form, [range(1, 12), minutes], (hour, minute) =>
      item('钟面表示几时几分？', [field('时', hour), field('分', minute)],
        `短针表示时，长针表示分。钟面是 ${hour} 时 ${minute} 分。`, { diagram: { kind: 'clock', hour, minute } }));
  }
  for (const [form, cross] of [['later-same-hour', false], ['clock-plus', true]]) {
    register('clock', form, [range(1, 10), range(3, 58), range(5, 41)], (hour, minute, add) => {
      const elapsed = minute + add;
      if ((elapsed >= 60) !== cross) return;
      const time = hour * 60 + elapsed;
      return item(`钟面表示出发时刻。又过了 ${add} 分钟，现在是几时几分？`,
        [field('时', Math.floor(time / 60)), field('分', time % 60)], `出发时是 ${clockText(hour * 60 + minute)}，再过 ${add} 分钟是 ${clockText(time)}。`,
        { diagram: { kind: 'clock', hour, minute } });
    }, true);
  }

  for (const [form, cross] of [['same-hour', false], ['cross-hour', true]]) {
    register('elapsed', form, [range(7, 10), range(0, 59), range(5, 59)], (hour, minute, duration) => {
      if ((minute + duration >= 60) !== cross) return;
      const start = hour * 60 + minute;
      const end = start + duration;
      return result(`活动从上午 ${clockText(start)} 开始，到上午 ${clockText(end)} 结束。一共用了多少分钟？`,
        duration, cross ? `到 ${hour + 1} 时用了 ${60 - minute} 分钟，再经过 ${duration - 60 + minute} 分钟，共 ${duration} 分钟。` :
          `同一个小时，用 ${end % 60} － ${minute} 得 ${duration} 分钟。`, '答案（分钟）');
    });
  }
  register('elapsed', 'latest-start', [range(8, 11), range(0, 59), range(10, 55)], (hour, minute, duration) => {
    const end = hour * 60 + minute;
    const first = end - duration;
    return item(`步行需要 ${duration} 分钟。小雨要在上午 ${clockText(end)} 到学校，最晚几时几分出发？`,
      [field('时', Math.floor(first / 60)), field('分', first % 60)], `从到校时刻向前推 ${duration} 分钟，是 ${clockText(first)}。`);
  }, true);
  register('elapsed', 'activity-with-break', [range(7, 10), range(0, 59), range(8, 30), range(5, 18), range(8, 30)],
    (hour, minute, first, pause, second) => {
      const start = hour * 60 + minute;
      const restart = start + first + pause;
      const end = restart + second;
      if (end >= 12 * 60) return;
      const rows = [['第一次练习', clockText(start), clockText(start + first)], ['第二次练习', clockText(restart), clockText(end)]];
      return result('看上午的安排表。两次练习一共有多少分钟？', first + second,
        `两次分别练习 ${first} 和 ${second} 分钟，合起来是 ${first + second} 分钟。`, '答案（分钟）',
        { diagram: { kind: 'table', headers: ['活动', '开始', '结束'], rows } });
    }, true);

  register('arrangement', 'outfits', [range(2, 6), range(2, 5)], (tops, bottoms) =>
    result(`有 ${tops} 件不同的上衣和 ${bottoms} 条不同的裤子。选一件上衣和一条裤子，有几种穿法？`,
      tops * bottoms, `每件上衣都能配 ${bottoms} 条裤子，共 ${tops} × ${bottoms} ＝ ${tops * bottoms} 种。`, '答案（种）'));
  for (const [form, even] of [['two-digit-numbers', false], ['even-numbers', true]]) {
    register('arrangement', form, [digits, digits, digits], (a, b, c) => {
      if (a >= b || b >= c) return;
      const cards = [a, b, c];
      const available = cards.filter(tens => tens !== 0).flatMap(tens => cards.filter(ones => ones !== tens && (!even || ones % 2 === 0))
        .map(ones => tens * 10 + ones));
      if (!available.length) return;
      return result(`用 ${cards.join('、')} 三张卡片中的两张摆两位数，每张卡片只能用一次。${even ? '个位必须是偶数。' : ''}可以摆出几个？`,
        available.length, `十位不能用 0。符合条件的数有 ${available.join('、')}，一共 ${available.length} 个。`, '答案（个）');
    }, even);
  }
  register('arrangement', 'one-pair-excluded', [range(2, 6), range(2, 5), range(1, 3)], (tops, bottoms, forbidden) => {
    if (forbidden >= bottoms) return;
    const count = tops * bottoms - forbidden;
    return result(`有 ${tops} 件不同的上衣和 ${bottoms} 条不同的裤子。1 号上衣有 ${forbidden} 条裤子不能配，其他搭配都可以。选一件上衣和一条裤子，有几种穿法？`,
      count, `先算所有 ${tops * bottoms} 种搭配，再减去 ${forbidden} 种不允许的搭配，剩 ${count} 种。`, '答案（种）');
  }, true);

  const symbols = ['★', '●', '▲', '■', '♥', '◆'];
  for (const [form, remove] of [['opposite-view', false], ['remove-one', true]]) {
    register('view', form, [range(0, 5), range(0, 5), range(0, 5), bits, range(0, 2)], (a, b, c, right, removed) => {
      if (new Set([a, b, c]).size !== 3 || (!remove && removed !== 0)) return;
      const objects = [a, b, c].map(index => symbols[index]);
      const opposite = objects.filter((_, index) => !remove || index !== removed).reverse();
      const side = right ? '右' : '左';
      return choice(`图上是小雨看到的积木。${remove ? `先拿走 ${objects[removed]}。` : ''}小安站在小雨对面。他看到的最${side}边是哪块？`,
        objects, opposite[right ? opposite.length - 1 : 0], `${remove ? '先拿走指定的积木。' : ''}从对面看，顺序是 ${opposite.join('、')}。`,
        { diagram: { kind: 'view', objects } });
    }, remove);
  }
  register('view', 'four-faces', [range(0, 5), range(1, 3), range(0, 3), range(0, 3)], (first, stride, rotate, target) => {
    const faces = Array.from({ length: 4 }, (_, index) => symbols[(first + index * stride) % symbols.length]);
    if (new Set(faces).size !== 4) return;
    const players = range(0, 3).map(index => (index + rotate) % 4 + 1);
    return choice(`图是从上方看的。盒子侧面贴有图案，谁正对贴着「${faces[target]}」的那一面？`,
      ['1 号', '2 号', '3 号', '4 号'], `${players[target]} 号`, `「${faces[target]}」和 ${players[target]} 号同学在盒子的同一侧。`,
      { diagram: { kind: 'box-view', symbols: faces, players } });
  }, true);

  extensions.register({ register, field, result, choice, item, range, factors, bits, digits, compare, signs, sum, clockText });
  exam.register({ register, field, item, result, range, bits });
  const formsFor = typeId => (types.get(typeId) ?? []).map(({ form, transfer, label }) =>
    ({ form, transfer, label: label ?? extensions.labelFor(form) }));

  return Object.freeze({ generate, getQuestion, formsFor, extraTypes: extensions.types });
});
