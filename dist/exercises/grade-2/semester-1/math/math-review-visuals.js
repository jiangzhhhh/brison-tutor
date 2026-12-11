((root, factory) => {
  const visuals = factory(typeof module === 'object' && module.exports ?
    require('./math-animal-replacement.js') : root.MathAnimalReplacement);
  if (typeof module === 'object' && module.exports) module.exports = visuals;
  else root.MathReviewVisuals = visuals;
})(globalThis, animalReplacement => {
  'use strict';

  const flow = (...cells) => ({ kind: 'review-flow', cells });
  const table = (headers, ...rows) => ({ kind: 'table', headers, rows });
  const groups = (...sets) => ({ kind: 'review-groups', sets });
  const bars = (...rows) => ({ kind: 'review-bars', rows });
  const numberLine = (...points) => ({ kind: 'review-track', points });
  const grid = (rows, columns) => ({ kind: 'review-grid', rows, columns });
  const given = prompt => [...new Set(prompt.match(/\d+(?:[：:]\d+)?\s*(?:厘米|毫米|分钟|小时|米|分|时|秒|元|岁|条|辆|颗|支|个|块|张|份|本|盒|袋|排|层|只|人|回|次|天|页|刀|声|倍)?/gu)
    ?.map(value => value.trim()) ?? [])];
  const columns = (a, b, symbol = '') => table(['十位', '个位'], [Math.floor(a / 10), a % 10],
    ...(b === undefined ? [] : [[`${symbol} ${Math.floor(b / 10)}`, b % 10]]), ['□', '□']);
  const grouped = (count, each, name = '') => groups({ count, each, name });
  const countDots = (total, name) => grouped(1, total, name);
  const pairBars = (left, right, names = ['第一个量', '第二个量']) => bars(
    { name: names[0], parts: [{ size: left, text: String(left) }] },
    { name: names[1], parts: [{ size: right, text: String(right) }] }
  );
  const conversion = (q, large, small) => {
    const values = given(q.prompt);
    return values.length > 1 ? flow(...values) : flow(values[0], '换单位', `□ ${values[0].endsWith(small) ? large : small}`);
  };
  const fmtTime = value => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
  const timeline = (points, duration) => ({ kind: 'review-timeline', points, ...(duration ? { duration } : {}) });
  const compass = ['北', '东', '南', '西'];

  function elapsedTimeline(start, end, showAnswer) {
    const hour = Math.floor(start / 60) * 60;
    const boundary = hour + 60;
    if (end === boundary) {
      return { kind: 'review-elapsed-clock', hour: hour / 60, minute: start - hour,
        remaining: showAnswer ? end - start : null };
    }
    const points = [{ label: '开始', value: fmtTime(start), position: 0 }];
    if (boundary < end) {
      points.push({ label: '整点', value: fmtTime(boundary), position: (boundary - start) / (end - start) });
    }
    points.push({ label: '结束', value: fmtTime(end), position: 1 });
    return timeline(points);
  }

  const departureTimeline = (end, duration) => timeline([
    { label: '出发', value: '？', position: 0 },
    { label: '到达', value: fmtTime(end), position: 1 }
  ], duration);

  function comparison(q, a, b) {
    const values = q.prompt.match(/\d+/g).map(Number);
    return q.typeId === 'comparison' ? pairBars(...values.slice(0, 2)) :
      bars({ name: '已知数量', parts: [{ size: values[0], text: String(values[0]) }] },
        { name: '相差数量', parts: [{ size: q.parameters ? b : values[1], text: String(q.parameters ? b : values[1]), tone: 'accent' }] });
  }

  function product(q, a, b) {
    if (q.form === 'repeated-versus-two-addends') {
      return groups({ count: b, each: a, name: `${b} 个 ${a}` }, { count: 2, each: a, name: `${a} 和 ${a}` });
    }
    return grouped(b, a, `每组 ${a}`);
  }

  function length(q, a, b, c) {
    switch (q.form) {
      case 'body-ruler': return grouped(b, 0, `每段 ${a} 厘米`);
      case 'overlap-joined': {
        const overlap = q.parameters[3] ? Math.min(a, b) / 3 : c;
        const label = q.parameters[3] ? '重叠？' : `重叠 ${c} 厘米`;
        return bars(
          { name: `第一条 ${a} 厘米`, parts: [{ size: a - overlap, text: '' }, { size: overlap, text: label, tone: 'accent' }] },
          { name: `第二条 ${b} 厘米`, offset: a - overlap, parts: [{ size: overlap, text: '', tone: 'accent' }, { size: b - overlap, text: '' }] }
        );
      }
      case 'overlap-at-many-joins': {
        const mode = q.parameters[3];
        const length = mode === 2 ? c * 3 : b;
        const overlap = mode === 1 ? b / 3 : c;
        return bars(...Array.from({ length: a }, (_, index) => ({
          name: `第 ${index + 1} 段`, offset: index * (length - overlap), parts: [{ size: length, text: mode === 2 ? '原长？' : `${b} 厘米` }]
        })));
      }
      case 'unequal-overlaps': {
        const [, , , first, second] = q.parameters;
        return bars({ name: `第一段 ${a} 厘米`, parts: [{ size: a - first }, { size: first, text: `重叠 ${first} 厘米`, tone: 'accent' }] },
          { name: `第二段 ${b} 厘米`, offset: a - first, parts: [{ size: first, tone: 'accent' }, { size: b - first - second },
            { size: second, text: `重叠 ${second} 厘米`, tone: 'accent' }] },
          { name: `第三段 ${c} 厘米`, offset: a + b - first - second, parts: [{ size: second, tone: 'accent' }, { size: c - second }] });
      }
      case 'sign-between-ends': {
        const mode = q.parameters[3];
        if (!mode) return numberLine('起点', '路牌', '终点');
        if (mode === 3) return numberLine('现在的牌', `向前 ${a} 米`, '下一块', `再走 ${a} 米`, '第二块');
        return numberLine('起点', `每隔 ${a} 米有一块牌`, '最后一块牌', '终点');
      }
      case 'runner-equal-gaps': return numberLine('起点', '丙', '乙在正中间', '甲', '终点');
      case 'road-sign': return numberLine('路牌', `花园 ${a} 米`, `书店 ${a + b} 米`);
      case 'move-to-next-sign': return numberLine('起点', `← ${a} 米`, '路牌', `${b} 米 →`, '终点');
      case 'middle-runner': return numberLine('起点', `丙已跑 ${a} 米`, '乙在正中间', `甲距终点 ${c} 米`, '终点');
      case 'fold-in-equal-parts': return grouped(a, 0, '每层一样长');
      case 'mixed-length-difference': return bars({ name: `共 ${a} 米`, parts: [
        { size: b, text: `用去 ${b} 厘米`, tone: 'accent' },
        { size: a * 100 - b, text: '剩下？' }
      ] });
      case 'small-object':
      case 'large-object':
      case 'estimate-object': return pairBars(10, 100, ['短尺（10 厘米）', '米尺（1 米）']);
      default: return conversion(q, '米', '厘米');
    }
  }

  function intervals(q, a, b) {
    switch (q.form) {
      case 'around-closed-path': return { kind: 'review-ring', gap: `${b} 米` };
      case 'length-to-cuts':
        return q.parameters[2] ? { kind: 'review-ring', gap: `${b} 米` } : numberLine('一端', `每段 ${b} 米`, '另一端');
      case 'distance-from-flags':
      case 'cuts-and-time':
        return q.form !== 'cuts-and-time' || q.parameters[2] === 2 ?
          numberLine(...Array.from({ length: a }, (_, index) => String(index + 1))) :
          numberLine('切开前', `${a} 段`, `每次 ${b} 分钟`);
      case 'recover-original-length':
        return numberLine('原木条', `锯 ${a} 次`, `每段 ${b} 米`);
      case 'lamps-two-sides':
        return table(['路的左侧', '路的右侧'], [`每隔 ${b} 米`, `每隔 ${b} 米`], ['两端都放', '两端都放']);
      case 'one-end':
      case 'no-ends':
        return numberLine('0', String(b), '…', String(a * b));
      case 'separate-logs':
        return groups({ count: a, each: 0, name: '第一根' }, { count: b, each: 0, name: '第二根' });
      default: return numberLine('起点', `每隔 ${b} 米`, '终点');
    }
  }

  function elapsed(q, a, b, c, showAnswer = false) {
    if (q.form === 'latest-start') return departureTimeline(a * 60 + b, `步行 ${c} 分钟`);
    if (q.form === 'compare-calendar') return timeline([
      { label: '更早', position: 0 },
      { label: '到校', value: fmtTime(a * 60 + b * 5), position: 0.5 },
      { label: '更晚', position: 1 }
    ]);
    const start = a * 60 + b;
    return elapsedTimeline(start, start + c, showAnswer);
  }

  function arrangement(q, a, b, c) {
    if (q.form === 'outfits' || q.form === 'one-pair-excluded') {
      return table(['上衣', '裤子'], [`共 ${a} 件`, `共 ${b} 条`], ['选 1 件', '选 1 条']);
    }
    if (q.form === 'one-to-one') return grid(a, a);
    return table(['十位', '个位'], ['□', '□'], [`可用数字 ${a}、${b}、${c}`, '']);
  }

  function prepareCycle(q) {
    if (q.flagGroups) {
      const width = q.flagGroups.width;
      const red = Boolean(q.parameters[2]) ? index => index >= width - 2 : index => index < 2;
      return flow(...Array.from({ length: width }, (_, index) => red(index) ? '红旗' : '蓝旗'), '再从头排');
    }
    const cycle = q.prompt.match(/「([^」]+)」/)?.[1].split('、') ?? [];
    return cycle.length ? flow(...cycle, '再从头排') : undefined;
  }

  function direction(q, a, b, c, d) {
    if (q.form === 'route-undo') {
      const directions = [a, (a + (d ? 1 : 3)) % 4];
      return { kind: 'review-route', directions, distances: [b, c] };
    }
    const places = q.prompt.match(/^(.+?)在(.+?)的([北东西南])面/);
    if (places) return { kind: 'review-route', directions: [compass.indexOf(places[3])], names: [places[2], places[1]] };
  }

  function sumAndDifference(q, a, b, c) {
    if (q.form === 'two-and-four-legs') {
      const total = a + b;
      return flow(`共 ${total} 只`, `共 ${2 * a + 4 * b} 条腿`);
    }
    if (q.form === 'age-difference') return pairBars(a, b * (a + c) - c, ['小雨今年', '姑姑今年']);
    if (q.form === 'transfer-to-equal') return pairBars(a + 2 * b, a, ['小宁', '小禾']);
    return bars({ name: '甲盒', parts: [{ size: 1, text: '' }, { size: .66, text: `多 ${b}`, tone: 'accent' }] },
      { name: '乙盒', parts: [{ size: 1, text: '' }] });
  }

  function boxBranches(diagram, showAnswer) {
    const { labels, things } = diagram;
    return { ...diagram, sourceBox: labels.indexOf('混合'), branches: things.map((picked, index) => {
      if (!showAnswer) return { picked };
      const other = things[1 - index];
      return { picked, contents: labels.map(label => label === '混合' ? picked : label === picked ? other : '混合') };
    }) };
  }

  function facts(q, names) {
    const values = given(q.prompt);
    return table(names, ...values.map((value, index) => [index + 1, value]));
  }

  const termFlow = (q, a, b, c) => flow(a, `${q.form.startsWith('add') || q.form.includes('refill') ? '＋' : '−'} ${b}`, '□',
    `${['add-add', 'subtract-add'].includes(q.form) || q.form.includes('return-after') ? '＋' : '−'} ${c}`, '□');

  const visualizers = {
    carry: (_q, a, b) => columns(a, b, '＋'),
    borrow: (_q, a, b) => columns(a, b, '−'),
    'no-carry-borrow': (q, a, b) => columns(a, b, q.form === 'plain-add' ? '＋' : '−'),
    'within-twenty': (q, a, b) => flow(a, q.form.endsWith('add') ? '＋' : '−', b, '＝', '□'),
    'place-value': (q, a, b) => q.form === 'carry-check' ? columns(a, b, q.parameters[2] ? '−' : '＋') : columns(a * 10 + b),
    'same-add-sub': termFlow,
    'mixed-add-sub': termFlow,
    parentheses: q => flow(...q.prompt.split(/([（(][^）)]+[）)])/u).map(text => text.trim()).filter(Boolean), '□'),
    order: (q, a, b, c) => q.form.startsWith('grouped-') ? groups({ count: b, each: a, name: '原有' },
      { count: c, each: a, name: q.form.endsWith('subtract') ? '送走' : '又拿' }) :
      flow(...q.prompt.match(/\d+\s*[×÷]\s*\d+|[＋－+−]|\d+/gu) ?? [], '□'),
    'equation-relation': q => flow(...q.prompt.match(/□|[\d]+|[＋－＝×÷○]/gu) ?? []),
    product,
    quotient: (q, a, b) => q.form === 'missing-dividend' ? grouped(b, a, `每组 ${a}`) : countDots(a * b, '全部'),
    'missing-factor': (q, a, b) => q.form.startsWith('missing-') ? countDots(a * b, '总数') : grouped(1, a, '一组'),
    array: q => q.diagram,
    comparison,
    'given-difference': comparison,
    'equal-total': (q, a, b) => q.form === 'read-choice-of-package' ?
      groups({ name: '第一种', count: 1, each: a }, { name: '第二种', count: 1, each: b }) :
      q.form === 'count-including-self' ? groups({ count: 1, each: b, name: '小雨' }, { count: a, each: b, name: '其余同学' }) : grouped(a, b),
    'equal-share': (q, a, b, c) => q.form === 'choose-division-question' ? facts(q, ['条件', '数量']) :
      groups({ count: 1, each: a * b + (c ?? 0), name: '还未分' }, { count: a, each: 0, name: '每人一格' }),
    'equal-groups': (q, a, b, c) => q.form === 'same-book-two-readers' ? facts(q, ['条件', '数量']) :
      q.form === 'regroup-total' ? groups({ count: a, each: b, name: '原来' }, { count: 1, each: c, name: '改后每袋' }) :
      groups({ count: 1, each: a * b, name: '全部' }, { count: 1, each: b, name: '每盒' }),
    'two-step': (q, a, b, c) => q.form === 'total-used-and-left' ? flow(`原长 ${a}`, `用去 ${b}`, `再用去 ${c}`, '剩下？') : termFlow(q, a, b, c),
    'buy-together': (_q, a, b, c) => table(['要买', '单价'], [`${a} 支笔`, `${b} 元`], ['1 个文具盒', `${c} 元`]),
    enough: (q, a, b, c) => q.form === 'remaining-capacity' ? grouped(a, b, '每点一个座位') :
      groups({ count: a, each: b, name: '大桌' }, { count: c, each: b - 1, name: '小桌' }),
    'unit-price': (_q, a, b, c, d) => table(['包装', '数量', '整包价'], ['甲', a, `${a * c} 元`], ['乙', b, `${b * d} 元`]),
    'length-unit': length,
    'length-convert': length,
    ruler: (q, a, b, c) => ({ kind: 'review-ruler', known: c ? a + b : a, fromRight: Boolean(c) }),
    angle: (q, a) => grid(1, a),
    segments: (q, a, b) => grid(a, b),
    intervals,
    clock: (q, a, b, c) => ({ kind: 'clock', hour: a, minute: b * 5, hide: c ? 'hour' : 'minute' }),
    'time-convert': q => conversion(q, '小时', '分钟'),
    arrangement,
    view: (_q, a, b) => ({ kind: 'review-solid', type: a, side: Boolean(b) }),
    'number-pattern': (q, a, b, c) => {
      if (q.form === 'equal-jumps') return numberLine(...q.prompt.match(/[\d]+|□/gu));
      if (q.form === 'equal-target-around-ten') return pairBars(10, c ? 10 + b : 10 - b, ['先按 10 颗', '每串实际']);
      if (q.form === 'round-to-ten-product') return pairBars(10, a, ['先按 10 颗', '每组实际']);
      if (q.form === 'nearby-product') return grouped(1, a, '一组');
      return facts(q, ['位置', '读数']);
    },
    'minimum-needed': (q, capacity, full, remainder) => {
      if (q.form === 'add-capacity') return groups({ count: full, each: capacity, name: '已有' });
      return groups(
        { count: full, each: capacity, name: '整份', tone: 'complete' },
        ...(remainder ? [{ count: 1, each: remainder, name: '余下', tone: 'remainder' }] : [])
      );
    },
    'maximum-affordable': (q, a, b, c, d) => q.form === 'full-packs-and-left' ?
      groups({ count: 1, each: a * b + c, name: '全部' }, { count: 1, each: a, name: '每满一袋' }) :
      q.form === 'pay-fee-first' ? flow(`带 ${a * b + c + d} 元`, `门票 ${d} 元`, `小火车每次 ${a} 元`) :
        bars({ name: '预算', parts: [{ size: a * b + c, text: `${a * b + c} 元` }] }, { name: '每件', parts: [{ size: a, text: `${a} 元` }] }),
    'reverse-operation': (q, a, b, c, d) => q.form === 'half-and-extra' ?
      flow('原来？', `拿走一半再拿 ${b} 个`, '□', `拿走一半再拿 ${c} 个`, `最后 ${a} 个`) :
      q.form === 'undo-two-changes' ? flow('原来？', `${d ? '拿走' : '放进'} ${b}`, '□', `${d ? '放进' : '拿走'} ${c}`, `最后 ${a}`) :
      flow('原来？', `${q.form === 'before-giving' ? '送出' : '收到'} ${b}`, `现在 ${a}`),
    'calculation-recovery': q => {
      const [intended, mistaken] = q.prompt.split(/错算成了|，却用了/u);
      return table(['原来要算', '实际算成'], [intended, mistaken?.split(/。/u)[0] ?? '']);
    },
    'combined-constraints': q => facts(q, ['条件', '数量']),
    'cycle-position': prepareCycle,
    'state-tracking': (q, a, b, c, d, e) => {
      if (q.form === 'transfer-containers' || q.form === 'two-transfers') {
        const fromB = q.form === 'transfer-containers' && d;
        return flow(`甲盒 ${a}`, `${fromB ? '←' : '→'} 移 ${c}`, `乙盒 ${b}`, ...(q.form === 'two-transfers' ? [`再移回甲 ${d}`] : []));
      }
      if (q.form === 'bus-stops') return flow(`原有 ${a} 人`, `第一站 ↓ ${b} ↑ ${c}`, `第二站 ↓ ${e} ↑ ${d}`);
      if (q.form === 'climb-last-step' && d === 3) return flow(`第一次爬 ${a} 米`, '下滑？', `第二次爬 ${a} 米`, '到顶');
      return { kind: 'review-climb', up: a, down: b };
    },
    'select-conditions': (q, a, b, c) => q.form === 'subset-total' ? table(['故事书', '画册', '连环画'], [a, b, c]) :
      bars(...[['小雨', a], ['小叶', b], ['小禾', c]].map(([name, size]) => ({ name, parts: [{ size, text: `${size} 下` }] }))),
    'nested-groups': (q, a, b, c) => q.form === 'total-at-two-levels' ?
      groups({ count: a, each: b, name: '每个框是一箱，每个点是一袋' }, { count: 1, each: c, name: '每袋' }) :
      q.form === 'share-combined' ? groups({ count: a, each: b, name: '原有的盒' }, { count: c, each: 0, name: '要分给的小组' }) :
      q.form === 'scale-per-group' ? grouped(a, b, '原来的排法') :
        grouped(a, b, q.form === 'reverse-per-level' ? '每个框是一个盒，每个点是一袋' : '每个框是一个书架，每个点是一层'),
    'problem-target': (q, a, b, c, d) => q.form === 'compare-products' ?
      groups({ count: a, each: b, name: '一班' }, { count: c, each: d, name: '二班' }) :
      q.form === 'leftover-only' ? groups({ count: 1, each: a * b + c, name: '全部' }, { count: 1, each: a, name: '每包' }) :
      q.form === 'multiply-and-compare' ? groups({ count: a, each: b, name: '甲组' }, { count: 1, each: c, name: '乙比甲多' }) :
      groups({ count: a, each: b, name: '原有' }, { count: 1, each: c, name: '拿走' }),
    direction,
    classification: (q, a, b, c) => flow(`○ × ${b}`, `□ × ${c}`),
    'logic-deduction': (_q, a, b) => ({ kind: 'review-balance', count: a / 3, situation: b }),
    optimization: (q, a, b, c) => q.form === 'queue-order' ?
      bars(...given(q.prompt).slice(0, 3).map(value => ({ name: '', parts: [{ size: Number.parseInt(value), text: value }] }))) :
      q.form === 'take-stones' ? countDots(b * (a + 1) + c, '石子') : { kind: 'review-cake', cuts: a },
    'sum-and-difference': sumAndDifference
  };

  function legacyOverview(q, showAnswer) {
    const [a, b, c] = q.prompt.match(/\d+/g)?.map(Number) ?? [];
    switch (q.typeId) {
      case 'carry': return columns(a, b, '＋');
      case 'borrow': return columns(a, b, '−');
      case 'product': return grouped(b, a);
      case 'quotient': return groups({ count: 1, each: a, name: '全部' }, { count: b, each: 0, name: '平均分' });
      case 'same-add-sub':
      case 'mixed-add-sub':
      case 'order':
      case 'missing-factor':
      case 'parentheses': {
        const expression = q.prompt.split('？')[0].includes('最大') || q.prompt.split('？')[0].includes('最小') ?
          q.prompt.split('？')[1] : q.prompt;
        const tokens = expression.match(/\d+\s*[×÷]\s*\d+|（[^）]+）|\d+|[＋－×÷＝□＜＞]/gu);
        return flow(...tokens, ...(tokens.at(-1) === '＝' ? ['□'] : []));
      }
      case 'comparison':
      case 'given-difference': return comparison(q, a, b);
      case 'equal-total': return grouped(b, a);
      case 'equal-share': return groups({ count: 1, each: a, name: '还未分' }, { count: b, each: 0, name: '每人一格' });
      case 'equal-groups': return groups({ count: 1, each: a, name: '全部' }, { count: 1, each: b, name: '每袋' });
      case 'two-step':
        return q.form === 'used-and-left' ? flow(`原长 ${a}`, `用去 ${b}`, `再用去 ${c}`, '剩下？') :
          flow(a, `− ${b}`, '□', `${q.form === 'returned' ? '＋' : '−'} ${c}`, '□');
      case 'buy-together': return table(['要买', '单价'], [`${c} 本笔记本`, `${a} 元`], ['1 支笔', `${b} 元`]);
      case 'enough': return grouped(a, b, '每点一个座位');
      case 'unit-price': {
        const [, , , fourth] = q.prompt.match(/\d+/g).map(Number);
        return table(['包装', '数量', '整包价'], ['第一种', a, `${b} 元`], ['第二种', c, `${fourth} 元`]);
      }
      case 'length-unit': return length({ form: 'estimate-object' });
      case 'length-convert': return conversion(q, '米', '厘米');
      case 'time-convert': return conversion(q, '小时', '分钟');
      case 'intervals':
        return q.form === 'distance' ? numberLine(...Array.from({ length: a }, (_, i) => String(i + 1))) :
          numberLine('0', `每隔 ${b} 米`, `${a} 米`);
      case 'elapsed': {
        const start = a * 60 + b;
        return q.form === 'latest-start' ? departureTimeline(start, given(q.prompt).slice(2).join(' ＋ ')) :
          elapsedTimeline(start, start + q.fields[0].expected, showAnswer);
      }
      case 'arrangement':
        return q.form === 'one-to-one' ? grid(3, 3) : arrangement({ form: q.form === 'clothes' ? 'outfits' : q.form }, a, b, c);
      default: return undefined;
    }
  }

  function overview(question, { showAnswer = false, showBranches = false, showExample = false } = {}) {
    if (question.diagram?.kind === 'review-label-boxes' && (showBranches || showAnswer)) return boxBranches(question.diagram, showAnswer);
    if (question.diagram) return question.diagram;
    if (question.typeId === 'intervals' && ['flags-from-distance', 'flags'].includes(question.form)) {
      const [length, gap] = question.parameters
        ? [question.parameters[0] * question.parameters[1], question.parameters[1]]
        : question.prompt.match(/\d+/g).map(Number);
      return { kind: 'review-flag-road', length, gap, showExample, showAnswer };
    }
    if (!question.parameters) return legacyOverview(question, showAnswer);
    if (question.form === 'meet-two-periods') {
      const [redEvery, blueEvery, total] = question.parameters;
      return {
        kind: 'review-period-flags', redEvery, blueEvery, complete: showAnswer,
        positions: Array.from({ length: total }, (_, index) => ({
          number: index + 1,
          red: showAnswer ? index % redEvery === 0 : index === 0 || index === redEvery,
          blue: showAnswer ? index % blueEvery === 0 : index === 0 || index === blueEvery
        }))
      };
    }
    if (question.form === 'take-stones' && showAnswer) {
      const [limit, count, remainder] = question.parameters;
      return groups(
        { count, each: limit + 1, name: `每 ${limit + 1} 颗一组`, tone: 'complete', unit: '颗石子' },
        { count: 1, each: remainder, name: `余 ${remainder} 颗，第一次取走`, tone: 'remainder', unit: '颗石子' }
      );
    }
    if (question.form === 'queue-order' && showAnswer) return queueOrders(question);
    if (question.typeId === 'elapsed') {
      const [hour, minute, duration] = question.parameters;
      return elapsed(question, hour, minute, duration, showAnswer);
    }
    return visualizers[question.typeId]?.(question, ...question.parameters);
  }

  function queueOrders(question) {
    const [short, middle, long, rotation] = question.parameters;
    const times = [short, middle, long];
    const people = times.map((_, index) => ({ duration: times[(index + rotation) % times.length], index }));
    const orders = people.flatMap(first => people.filter(second => second !== first).map(second => {
      const order = [first, second, people.find(person => person !== first && person !== second)];
      const waits = [0, first.duration, first.duration + second.duration];
      return { order, waits, total: waits[1] + waits[2] };
    }));
    const best = orders.reduce((least, order) => order.total < least.total ? order : least);
    const comparison = best === orders[0] ?
      orders.find(({ order }) => order[0].duration === middle && order[1].duration === short) : best;
    return { kind: 'review-queue', duration: short + middle + long, orders, comparison: orders.indexOf(comparison) };
  }

  function forStep(question, step) {
    if (step.diagram) return step.diagram;
    if (question.form !== 'two-and-four-legs') return;
    const [hens, rabbits] = question.parameters;
    const { states } = animalReplacement.build(hens + rabbits, 2 * hens + 4 * rabbits);
    if (step.id === 'excess-per-rabbit') return { ...states[1], total: 2, pair: true };
    if (['legs-if-all-hens', 'actual-extra-legs'].includes(step.id)) return states[0];
    if (step.id === 'rabbit-replacements') return grouped(1, rabbits * 2, '多出的腿');
  }

  const indexed = (kind, options) => option => {
    const index = options.indexOf(option);
    if (index !== -1) return { kind, index };
  };
  const shape = option => {
    const name = { 圆形: 'circle', 三角形: 'triangle', 长方形: 'rectangle',
      圆形底面: 'circle', 长方形面: 'rectangle', 高高的一条侧边: 'edge' }[option];
    if (name) return { kind: 'shape', name };
  };
  const relative = indexed('direction', ['正上方', '正右边', '正下方', '正左边']);
  const ends = option => {
    const match = /^(?:最)?([左右])(?:边)?$/.exec(option);
    if (match) return { kind: 'ends', index: Number(match[1] === '右') };
  };
  const angle = indexed('angle', ['比直角小', '和直角一样大', '比直角大']);
  const scale = indexed('scale', ['没上秤的球', '左盘上的球', '右盘上的球']);
  const color = option => {
    const name = { 红: 'red', 黄: 'yellow', 蓝: 'blue', 绿: 'green' }[option.replace(/色$/, '')];
    if (name) return { kind: 'color', name, showLabel: true };
  };
  const reviewChoices = {
    'optimization/cut-intersections': indexed('cake-cuts', ['沿第一刀重新切', '与第一刀的切线相交', '和第一刀平行']),
    'optimization/short-first': indexed('queue', ['第一位', '第二位', '第三位']),
    'angle/angle-comparison': angle,
    'angle/target-angle-size': angle,
    'angle/outline-shape': shape,
    'clock/clock-hand-role': indexed('clock-hand', ['管小时的短针', '管分钟的长针']),
    'intervals/first-cut': indexed('cut-rope', ['仍然是一条', '已经是两段']),
    'ruler/endpoint-direction': ends,
    'view/opposite-view': ends,
    'view/question-side': ends,
    'view/face-location': indexed('box-side', ['上边', '右边', '下边', '左边']),
    'view/viewpoint': indexed('viewpoint', ['正上方', '正侧面']),
    'view/top-outline-of-solid': shape,
    'direction/map-relative-position': relative,
    'direction/opposite-axis': indexed('direction-pair', ['两个方向相对', '两个方向相同', '两个方向拐直角']),
    'classification/regroup-rule': indexed('grid-cells', ['同一行', '同一列', '沿对角线']),
    'logic-deduction/exclude-label': indexed('box-contents', ['只有一种', '两种都有', '盒子里没有东西']),
    'select-conditions/table-row': color
  };

  function clockPosition(option) {
    const range = /^(\d+) 到 (\d+) 之间$/.exec(option);
    if (range) return { kind: 'clock-position', from: Number(range[1]), range: true };
    const exact = /^(正好)?指 (\d+)$/.exec(option);
    if (exact) return { kind: 'clock-position', from: Number(exact[2]), short: Boolean(exact[1]) };
  }

  const originalChoices = {
    'angle/complete-corner': (option, question) => {
      const { rays, rotation, degrees } = question.diagram;
      const index = rays.indexOf(option);
      if (index !== -1) return { kind: 'angle-rays', rotation, degrees: degrees[index], showLabel: true };
    },
    'view/flat-view-of-solid': shape,
    'clock/hand-position': clockPosition,
    'logic-deduction/weighing-light-ball': scale,
    'cycle-position/middle-position': color,
    'cycle-position/last-position': color,
    'cycle-position/repeated-colors': color
  };

  function forOptions(question, stepId, field) {
    if (!field.options) return;
    const original = !stepId || stepId === 'retry';
    const key = `${question.typeId}/${original ? question.form : stepId}`;
    const describe = original ? originalChoices[key] : reviewChoices[key] ??
      (question.typeId === 'angle' && /^check-ray-\d+$/.test(stepId) ? angle : undefined);
    if (!describe) return;
    const choices = field.options.map(option => describe(option, question));
    if (choices.every(Boolean)) return choices;
  }

  return Object.freeze({ overview, forStep, forOptions });
});
