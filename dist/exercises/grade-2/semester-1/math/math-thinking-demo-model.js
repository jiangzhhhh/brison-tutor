(() => {
  'use strict';

  const number = (id, label, value, min, max) => ({ id, label, value, min, max });
  const select = (id, label, value, options) => ({ id, label, value, options });
  const frame = (title, detail, visual = null, action = '') => ({ title, detail, visual, action });
  const tile = (text, tone = '', note = '') => ({ text, tone, note });
  const tiles = (items, label) => ({ kind: 'tiles', items, label });
  const bars = (rows, unit = '', max) => ({ kind: 'bars', rows, unit, max });
  const quantity = (rows, unit, symbol, max, transfer) => ({ kind: 'quantity', rows, unit, symbol, max, transfer });
  const grid = (rows, columns, active = null) => ({ kind: 'grid', rows, columns, active });
  const sum = values => values.reduce((total, value) => total + value, 0);
  const range = count => Array.from({ length: count }, (_, index) => index);
  const fruit = ['苹果', '橘子', '混合'];
  const permutations = [[1, 2, 0], [2, 0, 1]];
  const labelPossibilities = fruit.map((_, box) => permutations.map(order => order[box]).sort((a, b) => a - b));
  const stoneFields = [number('total', '石子总数', 7, 1, 30), number('limit', '每次最多拿', 2, 1, 30)];
  const cakeCutField = number('cuts', '切几刀', 3, 1, 8);
  const scaleBalls = Object.freeze(range(9).map(index => index + 1));
  const scaleLimit = 2;
  function scaleResult({ left, right }, light) {
    // 轻球仍有重量，少一个球造成的重量差总比轻球造成的差更大。
    if (left.length !== right.length) return left.length < right.length ? 'left' : 'right';
    return left.includes(light) ? 'left' : right.includes(light) ? 'right' : 'level';
  }

  const presets = {
    'reverse-extra-before-half': { rounds: 1, extra1: 2, count: 5, order: 1 },
    'reverse-check-order': { rounds: 1, extra1: 2, count: 6 },
    'rectangles-one-five': { rows: 1, columns: 5 },
    'rectangles-only-squares': { rows: 3, columns: 4, mode: 1 },
    'rectangles-wide-two': { rows: 4, columns: 5, mode: 2, width: 2, height: 3 },
    'labels-fruit-boxes': { box: 2, fruit: 0 },
    'labels-insufficient': { box: 0, fruit: 1 },
    'labels-opposite-ambiguous': { box: 1, fruit: 0 },
    'labels-same-apple': { box: 0, fruit: 0 },
    'labels-same-orange': { box: 1, fruit: 1 },
    'weighing-nine': { total: 9, each: 3, light: 8 },
    'weighing-six-balanced': { total: 6, each: 2, light: 5 },
    'weighing-three': { total: 3, each: 1, light: 1 },
    'weighing-four-candidates': { total: 4, each: 1, light: 3 },
    'weighing-five-balanced': { total: 5, each: 2, light: 5 },
    'weighing-seven-balanced': { total: 7, each: 3, light: 7 },
    'weighing-six-max': { total: 6, each: 2, light: 5 },
    'weighing-nine-tilted': { total: 9, each: 3, light: 5 },
    'weighing-twenty-seven': { total: 27, each: 9, light: 21 },
    'stones-six-no-win': { total: 6, limit: 2 },
    'stones-last-four': { total: 4, limit: 2 },
    'cake-parallel-four': { cuts: 4, mode: 1 },
    'cake-single-intersection': { cuts: 3, mode: 2 },
    'cake-parallel-third': { cuts: 3, mode: 3 },
    'flags-different-start': { total: 22, red: 3, yellow: 4, redStart: 1, yellowStart: 2, first: true },
    'flags-no-overlap': { total: 16, red: 2, yellow: 2, redStart: 1, yellowStart: 2 },
    'queue-two-speeds': { a: 6, b: 2, c: 0 },
    'queue-four-visitors': { a: 1, b: 2, c: 4, d: 5 },
    'queue-tied-times': { a: 2, b: 2, c: 5, swap: true },
    'queue-cost-of-swap': { a: 2, b: 4, c: 7, swap: true },
    'age-past-four': { older: 38, younger: 14, ratio: 4 },
    'climb-first-day': { height: 6, up: 6, down: 2 },
    'climb-second-dawn': { height: 12, up: 5, down: 2, until: 2 },
    'climb-height-at-noon': { height: 20, up: 6, down: 2, until: 5 },
    'spacing-circle': { known: 1, number: 30, gap: 5, ends: 3 },
    'sum-gap-increase-average': { total: 36, difference: 8, unit: '支', average: true },
    'sum-gap-check-pair': { total: 25, difference: 7, unit: '片' },
  };

  function reverse(p) {
    const transitions = [];
    const extras = range(p.rounds).map(index => p['extra' + (index + 1)]);
    let count = p.count;
    const add = (round, operation, amount, value) => {
      transitions.push({ from: count, to: value, round, operation, amount });
      count = value;
    };
    if (p.known === 0) {
      for (let index = p.rounds - 1; index >= 0; index--) {
        const extra = extras[index];
        if (p.order === 0) add(index + 1, 'add', extra, count + extra);
        add(index + 1, 'double', 2, count * 2);
        if (p.order === 1) add(index + 1, 'add', extra, count + extra);
      }
    } else {
      for (const [index, extra] of extras.entries()) {
        const round = index + 1;
        if (p.order === 1) add(round, 'subtract', extra, count - extra);
        if (count < 0 || count % 2 !== 0) return `第 ${round} 次拿一半前有 ${count} 个，无法按题意分成两份整数。`;
        add(round, 'halve', 2, count / 2);
        if (p.order === 0) add(round, 'subtract', extra, count - extra);
        if (count < 0) return `第 ${round} 次没有足够的数量可拿，请调整参数。`;
      }
    }
    const invert = { add: 'subtract', subtract: 'add', double: 'halve', halve: 'double' };
    const usingKnownDirection = p.direction === p.known;
    const moves = usingKnownDirection ? transitions : [...transitions].reverse().map(move => ({
      ...move, from: move.to, to: move.from, operation: invert[move.operation],
    }));
    const start = moves[0].from;
    const finish = moves.at(-1).to;
    const symbols = { add: '＋', subtract: '－', double: '×', halve: '÷' };
    const max = Math.max(start, finish, 1);
    const startTitle = p.direction === 0 ? '从最后剩下的数量倒推' : '从原来的数量正推';
    const descriptions = {
      add: amount => `把多拿的 ${amount} 个加回来`,
      subtract: amount => `再拿走 ${amount} 个`,
      double: () => '把一半的数量加倍',
      halve: () => '拿走当时的一半',
    };
    const show = (count, from = count) => ({ kind: 'apples', count, from, max });
    return [
      frame(startTitle, `${start} 个`, show(start)),
      ...moves.map(({ from, to, round, operation, amount }) => {
        const detail = `${from}${symbols[operation]}${amount}＝${to}`;
        return frame(`第 ${round} 次：${descriptions[operation](amount)}`, detail, show(to, from));
      }),
    ];
  }

  function rectangles({ rows, columns, mode, width, height }) {
    const base = frame('先观察方格', `${rows} 行 ${columns} 列`, grid(rows, columns));
    if (mode === 1) {
      const counts = range(Math.min(rows, columns)).map(index => (rows - index) * (columns - index));
      return [base, ...counts.map((count, index) => frame(`数边长 ${index + 1} 格的正方形`,
        `${rows - index}×${columns - index}＝${count} 个`, grid(rows, columns, [0, 0, index + 1, index + 1]))),
      frame('把各个大小的正方形加起来', `${counts.join('＋')}＝${sum(counts)} 个`, grid(rows, columns))];
    }
    if (mode === 2) {
      if (width > columns || height > rows) return '要数的长方形放不进方格图，请缩小宽或高。';
      return [base, frame('固定长方形的宽和高', `宽 ${width} 格，高 ${height} 格`, grid(rows, columns, [0, 0, height, width])),
        frame('数左上角可以放在哪里', `${rows - height + 1}×${columns - width + 1}＝${(rows - height + 1) * (columns - width + 1)} 个`,
          grid(rows, columns, [rows - height, columns - width, height, width]))];
    }
    const horizontal = range(columns).map(index => columns - index);
    const vertical = range(rows).map(index => rows - index);
    return [base,
      frame('先数左右边的选法', `${horizontal.join('＋')}＝${sum(horizontal)} 种`, grid(rows, columns, [0, 0, 1, columns])),
      frame('再数上下边的选法', `${vertical.join('＋')}＝${sum(vertical)} 种`, grid(rows, columns, [0, 0, rows, 1])),
      frame('随便选一对左右边，都能配任意一对上下边', `${sum(horizontal)}×${sum(vertical)}＝${sum(horizontal) * sum(vertical)} 个`,
        grid(rows, columns, [0, 0, Math.min(2, rows), Math.min(2, columns)]))];
  }

  function labels({ box, fruit: observed }) {
    const remaining = permutations.filter(order => order[box] === observed || order[box] === 2);
    const afterDraw = remaining.map(order => order[box]).sort((a, b) => a - b);
    const picker = draw => ({ kind: 'label-picker', draw, box, observed, options: labelPossibilities, afterDraw });
    const boxes = (rows, compare = false) => ({
      kind: 'boxes', box, drawn: observed, rows,
      rejected: compare ? rows.map(order => !remaining.includes(order)) : [],
    });
    return [
      frame('三个标签都贴错了', '点一个盒子，看看里面可能装什么。', picker(false)),
      frame('摸一次水果', '先点一个盒子，再选摸到的水果。', picker(true)),
      frame('检查两种摆法', `从贴「${fruit[box]}」的盒子摸到${fruit[observed]}，看看哪种摆法符合。`,
        boxes(permutations, true)),
      frame(remaining.length === 1 ? '只剩一种摆法，可以确定' : '两种摆法都符合，暂时无法确定',
        box === 2 ? '贴「混合」的盒一定只装一种水果，摸到什么就全是什么。' : '回到第二步换一种摸法，看看哪些摆法还成立。', boxes(remaining)),
    ];
  }

  function weighing({ total, each, light }) {
    if (each * 2 > total || light > total) return '两盘上秤的球不能超过总球数，轻球编号也不能超过总数。';
    const all = range(total).map(index => index + 1);
    const makePiles = (balls, count, tilt = '', kept = null) => ({ kind: 'scale', tilt, kept,
      left: balls.slice(0, count), right: balls.slice(count, count * 2), table: balls.slice(count * 2) });
    const offScale = total - each * 2;
    const steps = [frame('先把相同数量的球放进两盘', `两盘各 ${each} 个，桌上 ${offScale} 个。称完最多还要查 ${Math.max(each, offScale)} 个。`,
      makePiles(all, each))];
    let candidates = all;
    let count = each;
    let step = 1;
    while (candidates.length > 1) {
      const piles = makePiles(candidates, count);
      const branches = [
        { tilt: 'left', title: '左盘升高', location: '左盘', balls: piles.left },
        { tilt: 'right', title: '右盘升高', location: '右盘', balls: piles.right },
        { tilt: 'level', title: '两盘平衡', location: '桌上', balls: piles.table },
      ];
      const { tilt, title: balance, balls: next } = branches.find(branch => branch.tilt === scaleResult(piles, light));
      steps.push(frame(`第 ${step} 次称：${balance}`,
        tilt === 'level' ? '两盘都排除，只在桌上找。' : '轻球只可能在升高的那一盘。',
        { ...piles, tilt, kept: next, branches: step === 1 ? branches : undefined }));
      candidates = next;
      if (candidates.length > 1) {
        count = Math.floor((candidates.length + 1) / 3);
        step++;
        steps.push(frame('只给剩下的候选球重新分组',
          `两盘各放 ${count} 个，桌上留下 ${candidates.length - count * 2} 个。`, makePiles(candidates, count)));
      }
    }
    steps.push(frame('只剩一个候选球', `第 ${light} 号球较轻，共称了 ${step} 次。`, makePiles([light], 0, '', [light])));
    return steps;
  }

  function startScaleGame(random = Math.random) {
    return { light: scaleBalls[Math.floor(random() * scaleBalls.length)], rounds: [], draft: { left: [], right: [] }, chosen: null, guess: null };
  }

  function canArrangeScale({ rounds, guess }) {
    return guess === null && rounds.length < scaleLimit;
  }

  function moveScaleBall(game, ball, zone) {
    if (!canArrangeScale(game) || !scaleBalls.includes(ball) || !['left', 'right', 'table'].includes(zone)) return game;
    const { left, right } = game.draft ?? game.rounds.at(-1);
    const origin = left.includes(ball) ? 'left' : right.includes(ball) ? 'right' : 'table';
    if (zone === origin) return game;
    const draft = { left: left.filter(id => id !== ball), right: right.filter(id => id !== ball) };
    if (zone !== 'table') draft[zone].push(ball);
    return { ...game, draft, chosen: null };
  }

  function canWeighScale({ draft }) {
    return Boolean(draft && (draft.left.length || draft.right.length));
  }

  function weighScale(game) {
    return canWeighScale(game) ? { ...game, rounds: [...game.rounds, game.draft], draft: null, chosen: null } : game;
  }

  function continueScale(game) {
    if (game.draft || !canArrangeScale(game)) return game;
    const { left, right } = game.rounds.at(-1);
    return { ...game, draft: { left: [...left], right: [...right] }, chosen: null };
  }

  function submitScaleGuess(game, ball) {
    return !game.draft && game.guess === null && scaleBalls.includes(ball) ? { ...game, guess: ball, chosen: null } : game;
  }

  function validScaleGame(game) {
    const validLayout = layout => {
      if (!Array.isArray(layout?.left) || !Array.isArray(layout?.right)) return false;
      const balls = [...layout.left, ...layout.right];
      return new Set(balls).size === balls.length && balls.every(ball => scaleBalls.includes(ball));
    };
    if (!scaleBalls.includes(game?.light) || game.chosen !== null && (!scaleBalls.includes(game.chosen) || game.guess !== null) ||
        !Array.isArray(game.rounds) || game.rounds.length > scaleLimit ||
        !game.rounds.every(round => validLayout(round) && canWeighScale({ draft: round }))) return false;
    if (game.draft === null) return game.rounds.length > 0 && (game.guess === null || scaleBalls.includes(game.guess));
    return validLayout(game.draft) && game.rounds.length < scaleLimit && game.guess === null;
  }

  function stones({ total, limit, opponent }) {
    if (opponent > limit) return '对手每次拿的颗数也不能超过上限。';
    const pair = limit + 1;
    const opening = stoneOpening(total, limit);
    let left = total;
    let player = 0;
    let taken = opening || Math.min(opponent, left);
    const names = ['先手', '后手'];
    const winner = opening ? 0 : 1;
    const show = (count, moved = 0, name = '') => ({ kind: 'stones', count, pair, moved, name });
    const steps = [frame('想办法把石子留成整组', `每组 ${pair} 颗，${total} 颗石子分组后余 ${opening} 颗。`, show(total))];
    while (left > 0) {
      const before = left;
      left -= taken;
      steps.push(frame(`${names[player]}拿 ${taken} 颗`, `${before}－${taken}＝${left} 颗`, show(left, taken, names[player])));
      const next = player === winner ? opponent : pair - taken;
      player = 1 - player;
      taken = Math.min(left, next);
    }
    return [...steps, frame(`${names[winner]}拿到最后一颗`, `配对时每轮合拿 ${pair} 颗。`, show(0, steps.at(-1).visual.moved, names[winner]))];
  }

  const [stoneTotal, stoneLimit] = stoneFields;
  const stoneOpening = (total, limit) => total % (limit + 1);
  const computerTake = (left, limit) => stoneOpening(left, limit) || 1;
  const stoneTrialKey = (limit, total) => `${limit}:${total}`;

  function validStoneSettings(settings) {
    return stoneFields.every(({ id, min, max }) => Number.isInteger(settings?.[id]) && settings[id] >= min && settings[id] <= max);
  }

  function startStones({ total = stoneTotal.min, limit = stoneLimit.value } = {}, previous) {
    const game = { total, limit, moves: [], selected: [] };
    if (previous) {
      const results = stoneResults(previous, stoneTrial(previous));
      if (Object.keys(results).length) game.results = results;
    }
    return game;
  }

  function remainingStones({ total, moves }) {
    const taken = new Set(moves.flat());
    return range(total).map(index => index + 1).filter(id => !taken.has(id));
  }

  function stoneTrial(game) {
    if (remainingStones(game).length) return null;
    const { total, limit, moves } = game;
    const won = moves.length % 2 === 1;
    const opening = stoneOpening(total, limit);
    const nextTotal = (won || opening === 0) && total < stoneTotal.max ? total + 1 : null;
    return { won, opening, nextTotal };
  }

  function stoneResults(game, trial) {
    const { total, limit, results = {} } = game;
    const key = stoneTrialKey(limit, total);
    return trial && results[key] !== true ? { ...results, [key]: trial.won } : results;
  }

  function hasPlayedStoneTotal({ limit, results = {} }, total) {
    return Object.hasOwn(results, stoneTrialKey(limit, total));
  }

  function playStoneRound(game) {
    if (!game.selected.length) return game;
    const user = [...game.selected];
    const left = remainingStones(game).filter(id => !user.includes(id));
    const moves = [...game.moves, user];
    if (left.length) moves.push(left.slice(-computerTake(left.length, game.limit)));
    return { ...game, moves, selected: [] };
  }

  function validStoneGame(game) {
    if (!validStoneSettings(game) || !Array.isArray(game.moves) || game.moves.length > game.total || !Array.isArray(game.selected)) return false;
    const { results } = game;
    if (results !== undefined && (!results || typeof results !== 'object' || Array.isArray(results) ||
        !Object.entries(results).every(([key, won]) => {
          const [limit, total] = key.split(':').map(Number);
          return typeof won === 'boolean' && key === stoneTrialKey(limit, total) && validStoneSettings({ limit, total }) &&
            (!won || stoneOpening(total, limit) !== 0);
        }))) return false;
    const left = new Set(range(game.total).map(index => index + 1));
    for (const [index, move] of game.moves.entries()) {
      if (!Array.isArray(move) || !move.length || move.length > game.limit ||
          (index % 2 === 1 && move.length !== computerTake(left.size, game.limit))) return false;
      for (const id of move) {
        if (!left.delete(id)) return false;
      }
    }
    return (left.size === 0 || game.moves.length % 2 === 0) && game.selected.length <= game.limit &&
      new Set(game.selected).size === game.selected.length && game.selected.every(id => left.has(id));
  }

  function cake({ cuts, mode }) {
    if (mode === 3 && cuts !== 3) return '这个摆法只演示 3 刀，请把刀数设成 3。';
    let pieces = 1;
    const steps = [frame('整块蛋糕', '还没有切时有 1 块。', { kind: 'cake', mode, cut: 0, total: cuts })];
    range(cuts).forEach((_, index) => {
      const number = index + 1;
      const added = mode === 0 ? number : mode === 1 ? 1 : Math.min(2, number);
      const previous = pieces;
      pieces += added;
      steps.push(frame(`第 ${number} 刀多分出 ${added} 块`, `${previous}＋${added}＝${pieces} 块`, { kind: 'cake', mode, cut: number, total: cuts }));
    });
    return steps;
  }

  const cakeEpsilon = 1e-9;
  const cakeSquare = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const cakeDistance = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay);

  function cakeCutFromDrag(start, end) {
    if (cakeDistance(start, end) < 0.045) return null;
    const direction = end.map((value, axis) => value - start[axis]);
    let enter = -Infinity;
    let exit = Infinity;
    for (const [axis, origin] of start.entries()) {
      const delta = direction[axis];
      if (Math.abs(delta) < cakeEpsilon) {
        if (origin <= 0 || origin >= 1) return null;
        continue;
      }
      const first = -origin / delta;
      const last = (1 - origin) / delta;
      enter = Math.max(enter, Math.min(first, last));
      exit = Math.min(exit, Math.max(first, last));
    }
    if (Math.min(1, exit) - Math.max(0, enter) <= cakeEpsilon) return null;
    const cut = [enter, exit].map(t => start.map((origin, axis) => {
      const value = origin + t * direction[axis];
      return value <= cakeEpsilon ? 0 : value >= 1 - cakeEpsilon ? 1 : value;
    }));
    return cut.sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  }

  function splitCakePolygon(points, [[ax, ay], [bx, by]]) {
    const signs = points.map(([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax));
    if (!signs.some(side => side > cakeEpsilon) || !signs.some(side => side < -cakeEpsilon)) return null;
    const halves = [[], []];
    for (const [index, point] of points.entries()) {
      const side = signs[index];
      const next = (index + 1) % points.length;
      const after = signs[next];
      if (side >= -cakeEpsilon) halves[0].push(point);
      if (side <= cakeEpsilon) halves[1].push(point);
      if (side > cakeEpsilon && after < -cakeEpsilon || side < -cakeEpsilon && after > cakeEpsilon) {
        const cross = point.map((value, axis) => value + side / (side - after) * (points[next][axis] - value));
        halves[0].push(cross);
        halves[1].push(cross);
      }
    }
    return halves;
  }

  function cakePolygonArea(points) {
    return points.reduce((area, [x, y], index) => {
      const [nextX, nextY] = points[(index + 1) % points.length];
      return area + x * nextY - y * nextX;
    }, 0) / 2;
  }

  function cakeLayout(cuts) {
    const pieces = [cakeSquare];
    const counts = [1];
    for (const cut of cuts) {
      const before = pieces.length;
      for (let index = 0; index < before; index++) {
        const halves = splitCakePolygon(pieces[index], cut);
        if (!halves) continue;
        halves.sort((a, b) => cakePolygonArea(b) - cakePolygonArea(a));
        pieces[index] = halves[0];
        pieces.push(halves[1]);
      }
      counts.push(pieces.length);
    }
    return { pieces, counts };
  }

  function validCakeGame(game) {
    const { limit, cuts } = game ?? {};
    if (!Number.isInteger(limit) || limit < cakeCutField.min || limit > cakeCutField.max ||
        !Array.isArray(cuts) || cuts.length > limit) return false;
    function edgePoint(point) {
      return Array.isArray(point) && point.length === 2 && point.every(value => Number.isFinite(value) && value >= 0 && value <= 1) &&
        point.some(value => value === 0 || value === 1);
    }
    if (!cuts.every(cut => Array.isArray(cut) && cut.length === 2 && cut.every(edgePoint) && cakeDistance(...cut) > cakeEpsilon)) return false;
    const { counts } = cakeLayout(cuts);
    return counts.slice(1).every((count, index) => count > counts[index]);
  }

  function flags({ total, red, yellow, redStart, yellowStart }, preset) {
    if (redStart > total || yellowStart > total) return '第一次发旗的位置要在队伍里。';
    let period = red;
    while (period % yellow !== 0) period += red;
    const groupByPeriod = period < total;
    const numbers = range(total).map(index => index + 1);
    const gets = (index, start, gap) => index >= start && (index - start) % gap === 0;
    const display = phase => ({ kind: 'flags', highlight: phase === 3, period: phase === 3 && groupByPeriod ? period : 0, people: numbers.map(index => ({
      index, red: phase >= 1 && gets(index, redStart, red), yellow: phase >= 2 && gets(index, yellowStart, yellow),
    })) });
    const both = numbers.filter(index => gets(index, redStart, red) && gets(index, yellowStart, yellow));
    const result = both.length ? (preset.first ? `第一次重合在第 ${both[0]} 人。` : `第 ${both.join('、')} 人，共 ${both.length} 人。`)
      : '这列队伍里没有同时拿到两种旗的人。';
    return [
      frame('先给每个人编号', `从 1 数到 ${total}。`, display(0)),
      frame('沿队伍发红旗', `从第 ${redStart} 人起，每次向后走 ${red} 个位置。`, display(1)),
      frame('再沿队伍发黄旗', `从第 ${yellowStart} 人起，每次向后走 ${yellow} 个位置。`, display(2)),
      frame('找同时拿到两种旗的人', `${groupByPeriod ? `每 ${period} 个位置一组。` : ''}${result}`, display(3)),
    ];
  }

  function queue({ a, b, c, d }, preset) {
    const line = [a, b, c, d].map((time, index) => ({ time, name: ['甲', '乙', '丙', '丁'][index] })).filter(person => person.time > 0);
    const reordered = preset.swap ? [line[1], line[0], ...line.slice(2)] : [...line].sort((one, two) => one.time - two.time);
    function waiting(people) {
      let elapsed = 0;
      return people.map(({ time, name }) => {
        const wait = elapsed;
        elapsed += time;
        return [name, time, wait];
      });
    }
    const before = waiting(line);
    const after = waiting(reordered);
    const timeline = rows => ({ kind: 'waiting', rows, duration: sum(line.map(person => person.time)) });
    const initialTotal = sum(before.map(row => row[2]));
    const newTotal = sum(after.map(row => row[2]));
    const difference = newTotal - initialTotal;
    const comparison = difference === 0 ? '交换后一样多。' : `交换后${difference > 0 ? '多' : '少'}等 ${Math.abs(difference)} 分钟。`;
    return [
      frame('先算按题目顺序排队时各等多久', '每个人只等排在自己前面的人。', timeline(before)),
      frame(preset.swap ? '交换前两人的顺序' : '把办理用时短的人移到前面', '排在越前面，自己的办理用时就会让越多的人等待。', timeline(after)),
      frame('比较两次的总等待', `${initialTotal} 分钟 → ${newTotal} 分钟${preset.swap ? '。' + comparison : ''}`,
        bars([['原来', initialTotal, 'muted'], ['调整后', newTotal]], '分钟')),
    ];
  }

  function animals({ total, feet, species }) {
    const [two, four] = [['鸡', '兔'], ['鸭', '狗'], ['鸡', '羊']][species];
    const icons = [['🐔', '🐇'], ['🦆', '🐕'], ['🐔', '🐐']][species];
    const extra = feet - total * 2;
    if (extra < 0 || extra > total * 2 || extra % 2 !== 0) return '腿数需要是偶数，并且在每只 2 条到每只 4 条之间。';
    const show = replaced => ({ kind: 'animals', names: [two, four], icons, total, replaced });
    const steps = [frame(`先假设全是${two}`, `${total}×2＝${total * 2} 条腿，题目一共有 ${feet} 条腿。`, show(0))];
    for (let n = 1; n <= extra / 2; n++) {
      const legs = total * 2 + 2 * n;
      steps.push(frame(`把第 ${n} 只${two}换成${four}`, `${legs - 2}＋2＝${legs} 条腿`, show(n)));
    }
    return [...steps, frame('腿数刚好符合题目', `${two}有 ${total - extra / 2} 只，${four}有 ${extra / 2} 只。`, show(extra / 2))];
  }

  function age({ older, younger, ratio }) {
    const difference = older - younger;
    const target = difference / (ratio - 1);
    if (older <= younger || !Number.isInteger(target)) return '大人应更年长，年龄差应能按倍数分成整数份。';
    const delta = target - younger;
    const when = delta === 0 ? '现在就是该倍数。' : `${Math.abs(delta)} 年${delta > 0 ? '后' : '前'}，大人的年龄是小朋友的 ${ratio} 倍。`;
    const comparison = (big, small, time) => bars([
      [`大人${time}`, big, 'active', [[small, 'active'], [difference, 'accent']]],
      [`小朋友${time}`, small],
    ], '岁', Math.max(older, target * ratio));
    return [
      frame('比较两人的年龄', `${older}－${younger}＝${difference} 岁`, comparison(older, younger, '现在')),
      frame('年龄差不变，用几份来表示差', `${ratio}－1＝${ratio - 1} 份，所以一份是 ${difference}÷${ratio - 1}＝${target} 岁。`,
        tiles(range(ratio).map((_, index) => tile(`${target} 岁`, index ? 'accent' : 'active')), '大人的年龄分成几份')),
      frame('与现在比较', when, comparison(target * ratio, target, '那时')),
    ];
  }

  // 沿用共享版的逐次上爬、下滑、到顶终止和运动记录。
  function climb({ height, up, down }, preset) {
    let position = 0;
    let count = 0;
    let goingUp = true;
    const history = [];
    const until = preset.until;
    const view = phase => ({ kind: 'climb', height, position, count, history: [...history], phase });
    const steps = [frame('猴子站在竹竿底部', `竹竿高 ${height} 米，每次上爬 ${up} 米、下滑 ${down} 米。`, view('准备'))];
    while (position < height) {
      const before = position;
      const action = goingUp ? '上爬' : '下滑';
      if (goingUp) {
        count++;
        position = Math.min(height, position + up);
      } else {
        position = Math.max(0, position - down);
      }
      history.push({ from: before, to: position, up: goingUp, count });
      const reached = position === height;
      const stuck = !goingUp && up <= down;
      const detail = reached ? `第 ${count} 次爬到了顶部，这一次不用再下滑。`
        : stuck ? '每次上爬不超过下滑距离，猴子到不了顶部。' : `从 ${before} 米${goingUp ? '爬' : '滑'}到 ${position} 米。`;
      steps.push(frame(`第 ${count} 次${action}`, detail, view(reached ? '到顶' : action), goingUp ? '向上爬 ↑' : '向下滑 ↓'));
      if (reached || stuck || history.length === until) break;
      goingUp = !goingUp;
    }
    return steps;
  }

  function spacing({ known, number: value, gap, ends }) {
    const ring = ends === 3;
    const extraPosition = Number(!ring);
    const omitted = ring ? 0 : 2 - ends;
    const intervals = known ? value / gap : value + omitted - extraPosition;
    if (!Number.isInteger(intervals) || intervals < 1 || intervals > 24) {
      return known ? '请让路长能被每段长度整除，分成 1 到 24 段。' : '请调整棵数，让路上有 1 到 24 个间隔。';
    }
    const positions = intervals + extraPosition;
    const count = positions - omitted;
    const length = intervals * gap;
    const rule = ['两端都不栽树', '起点栽树，终点不栽', '两端都栽树', '绕一圈回到起点'][ends];
    const road = ({ divide = false, plant = false, measure = Boolean(known) } = {}) => {
      const visibleLength = measure ? length : null;
      const markers = range(positions).flatMap(index => {
        const endpoint = index === 0 || index === intervals;
        if (!divide && !endpoint) return [];
        const empty = (ends === 0 && index === 0) || (ends < 2 && index === intervals);
        const kind = plant && !empty ? 'tree' : divide ? 'point' : 'endpoint';
        return [{ index, kind }];
      });
      const description = [ring ? '环形路' : '直路', rule, measure ? `全长 ${length} 米` : '',
        divide ? `${intervals} 个间隔，每段 ${gap} 米` : '', plant ? `${count} 棵树` : ''].filter(Boolean).join('，');
      return { kind: 'road', ring, intervals, gap, divide, plant, markers, visibleLength, description };
    };
    const given = known ? `全长 ${length} 米，每段 ${gap} 米。` : `有 ${count} 棵树，每段 ${gap} 米。`;
    const countGaps = ring ? `每棵树后面各接一个间隔，共 ${intervals} 个间隔。`
      : `${omitted ? `也数上 ${omitted} 个不栽树的端点，共 ${positions} 个位置。` : ''}${positions}－1＝${intervals} 个间隔。`;
    const countTrees = ring ? `${intervals} 个间隔对应 ${count} 棵树。`
      : `${intervals}＋1＝${positions} 个位置。${omitted ? `去掉 ${omitted} 个不栽树的位置，剩 ${count} 棵。` : `两端都栽，共 ${count} 棵。`}`;
    return [
      frame('先看道路和栽树要求', `${given}${rule}。`, road()),
      frame(known ? '按每段的长度分路' : '沿路一棵棵种', known ? `${length}÷${gap}＝${intervals} 个间隔。` : `每向前 ${gap} 米，到下一个位置。`,
        road({ divide: true, plant: !known })),
      frame(known ? '根据端点要求种树' : '数间隔，算路长', known ? countTrees : `${countGaps}${intervals}×${gap}＝${length} 米。`,
        road({ divide: true, plant: true, measure: true })),
    ];
  }

  function candyCounts({ more, less }, moved) {
    if (!Number.isInteger(moved) || moved < 0 || moved > more) return null;
    const giver = more - moved;
    const receiver = less + moved;
    return { giver, receiver, gap: giver - receiver };
  }

  function balanceTransfer(params, moved) {
    const { more, less, targetGap } = params;
    const limit = (more - less - targetGap) / 2;
    const counts = candyCounts(params, moved);
    if (!counts || !Number.isInteger(limit) || moved > limit) return null;
    return { ...counts, limit };
  }

  function candyPiles({ more, less }, transfers) {
    const older = new Set(range(more).map(index => index + 1));
    const younger = new Set(range(less).map(index => more + index + 1));
    // 正数从哥哥移给弟弟，负数从弟弟移给哥哥。
    for (const move of transfers) {
      if (!Number.isInteger(move)) return null;
      const id = Math.abs(move);
      const fromOlder = move > 0;
      const source = fromOlder ? older : younger;
      const destination = fromOlder ? younger : older;
      if (!source.delete(id)) return null;
      destination.add(id);
    }
    return { older: [...older], younger: [...younger] };
  }

  function candySelectionSide(piles, selected) {
    if (!selected.length || new Set(selected).size !== selected.length) return undefined;
    return ['older', 'younger'].find(side => selected.every(id => piles[side].includes(id)));
  }

  function candyTransfersFromSnapshot({ params, candyTransfers, candyMoved = 0 }) {
    return candyTransfers ?? range(candyMoved).map(index => params.more - index);
  }

  function balance(params, preset) {
    const initial = balanceTransfer(params, 0);
    if (!initial) return '需要原来的差不少于目标差，并且两者相差偶数。';
    const { more, less, targetGap } = params;
    const { gap: difference, limit: moved } = initial;
    const unit = preset.unit ?? '颗';
    const giver = preset.giver ?? '哥哥';
    const show = amount => quantity([[giver, more - amount], ['弟弟', less + amount, 'active', amount]], unit,
      '🍬', Math.max(1, more), { kind: 'balance', amount });
    const steps = [frame('先比较原来的数量', `${more}－${less}＝${difference} ${unit}`, show(0))];
    if (moved > 0) steps.push(frame(`先给弟弟 1 ${unit}`, `一个少 1，一个多 1，两人的差缩小 2 ${unit}。`, show(1)));
    return [...steps, frame('求一共要转移多少', `（${difference}－${targetGap}）÷2＝${moved} ${unit}`, show(moved))];
  }

  function sumGap({ total, difference }, preset) {
    const small = (total - difference) / 2;
    if (small < 0 || !Number.isInteger(small)) return '总数要不少于差，而且减去差之后要能平分。';
    const unit = preset.unit ?? '颗';
    const twoParts = [[small, 'active'], [small, 'muted']];
    if (preset.average && total % 2 === 0) return [
      frame('先把总数平均分成两份', `${total}÷2＝${total / 2} ${unit}`, bars([['甲', total / 2], ['乙', total / 2]], unit, total)),
      frame('把一半的差从乙移给甲', `${difference}÷2＝${difference / 2} ${unit}`, bars([['甲', small + difference], ['乙', small]], unit, total)),
      frame('核对总数与相差的数量', `甲有 ${small + difference} ${unit}，乙有 ${small} ${unit}。`, bars([['甲', small + difference], ['乙', small]], unit, total)),
    ];
    return [
      frame('先找出多出来的一段', `合计 ${total} ${unit}，相差 ${difference} ${unit}。`,
        bars([['总数', total, 'active', [...twoParts, [difference, 'accent']]]], unit, total)),
      frame('去掉多出来的一段，剩下的两份一样多', `${total}－${difference}＝${total - difference} ${unit}`,
        bars([['两份一样多的部分', total - difference, 'active', [...twoParts, [0, 'accent']]]], unit, total)),
      frame('平分后再把多的加回去', `${total - difference}÷2＝${small}，${small}＋${difference}＝${small + difference}`,
        bars([['小安', small + difference, 'active', [[small, 'active'], [difference, 'accent']]], ['小文', small]], unit, total)),
    ];
  }

  function linked({ first, times, gap, sign }) {
    const second = first * times;
    const third = second + (sign ? gap : -gap);
    if (third < 0) return '小刚的数量不能是负数，请缩小相差的张数。';
    const chain = (revealed, combined = false) => ({ kind: 'chain', values: [first, second, third], revealed,
      changes: [`× ${times}`, `${sign ? '＋' : '－'} ${gap}`], combined });
    return [
      frame('从小红已知的数量开始', `小红有 ${first} 张。`, chain(1)),
      frame('根据倍数关系算小明', `${first}×${times}＝${second} 张`, chain(2)),
      frame('根据相差关系算小刚', `${second}${sign ? '＋' : '－'}${gap}＝${third} 张`, chain(3)),
      frame('把三个人的数量相加', `${first}＋${second}＋${third}＝${first + second + third} 张`,
        chain(3, true)),
    ];
  }

  const definitions = {
    reverse: { build: reverse, fields: [
      select('known', '已知的是', 0, ['最后剩下', '原来有']),
      number('count', '已知数量', 3, 0, 2000), number('rounds', '拿了几次', 2, 1, 4),
      select('order', '每次的顺序', 0, ['先拿一半，再多拿', '先拿一些，再拿一半']),
      ...range(4).map(index => ({ ...number('extra' + (index + 1), `第 ${index + 1} 次多拿几个`, 1, 0, 20), round: index + 1 })),
    ] },
    rectangles: { build: rectangles, fields: [number('rows', '行数', 3, 1, 8), number('columns', '列数', 3, 1, 8),
      select('mode', '要数的图形', 0, ['所有长方形', '只数正方形', '固定宽高的长方形']),
      { ...number('width', '宽（格）', 2, 1, 8), mode: 2 }, { ...number('height', '高（格）', 3, 1, 8), mode: 2 }] },
    labels: { build: labels, fields: [select('box', '摸哪张标签的盒', 2, fruit), select('fruit', '摸到什么', 0, fruit.slice(0, 2))] },
    weighing: { build: weighing, fields: [number('total', '球数', 9, 2, 27), number('each', '第一次两盘各放几个', 3, 1, 13), number('light', '假设轻球的编号', 8, 1, 27)] },
    stones: { build: stones, fields: [...stoneFields, number('opponent', '对手每次拿', 1, 1, 6)] },
    cake: { build: cake, fields: [cakeCutField, select('mode', '切线摆法', 0, ['交点各不相同', '互相平行', '都经过中心', '第三刀平行于第一刀'])] },
    flags: { build: flags, fields: [number('total', '排队人数', 30, 1, 60), number('red', '红旗步长', 3, 1, 12), number('yellow', '黄旗步长', 4, 1, 12),
      number('redStart', '红旗从第几人开始', 1, 1, 60), number('yellowStart', '黄旗从第几人开始', 1, 1, 60)] },
    queue: { build: queue, fields: [number('a', '甲（分钟）', 5, 1, 20), number('b', '乙（分钟）', 8, 1, 20), number('c', '丙（0 表示无人）', 2, 0, 20),
      number('d', '丁（0 表示无人）', 0, 0, 20)] },
    animals: { build: animals, fields: [number('total', '总只数', 10, 1, 24), number('feet', '腿的总数', 28, 2, 96),
      select('species', '动物', 0, ['鸡和兔', '鸭和狗', '鸡和羊'])] },
    age: { build: age, fields: [number('older', '大人现在几岁', 36, 1, 99), number('younger', '小朋友现在几岁', 8, 0, 60), number('ratio', '是几倍', 3, 2, 8)] },
    climb: { build: climb, fields: [number('height', '竹竿高度（米）', 10, 2, 30), number('up', '每次上爬（米）', 4, 1, 30), number('down', '每次下滑（米）', 2, 0, 30)] },
    spacing: { build: spacing, fields: [select('known', '已知的是', 0, ['树的棵数', '路的长度']), number('number', '已知数量', 7, 1, 240),
      number('gap', '每段间隔（米）', 5, 1, 12), select('ends', '怎样栽', 2, ['两端都不栽', '只栽起点', '两端都栽', '绕一圈'])] },
    balance: { build: balance, fields: [number('more', '给出的人原有多少', 24, 0, 100), number('less', '收到的人原有多少', 12, 0, 100), number('targetGap', '给完后相差多少', 0, 0, 100)] },
    'sum-gap': { build: sumGap, fields: [number('total', '两人总数', 48, 0, 150), number('difference', '两人相差', 6, 0, 150)] },
    linked: { build: linked, fields: [number('first', '小红有几张', 8, 1, 20), number('times', '小明是小红的几倍', 3, 1, 10),
      select('sign', '小刚和小明比', 0, ['少一些', '多一些']), number('gap', '相差几张', 6, 0, 40)] },
  };

  function create(group, question) {
    const preset = question.demo ?? presets[question.id];
    if (preset && Object.hasOwn(definitions, group)) {
      const { fields, build } = definitions[group];
      const defaults = Object.fromEntries(fields.map(field => [field.id, preset[field.id] ?? field.value]));
      if (group === 'reverse') defaults.direction = 0;
      return {
        fields, defaults, directional: group === 'reverse', stoneGame: group === 'stones' && question.original,
        scaleGame: group === 'weighing' && question.original,
        cakeGame: group === 'cake' && question.original,
        candyGame: group === 'balance' && question.original,
        build: params => build(params, { ...preset, until: params.height === defaults.height && params.up === defaults.up &&
          params.down === defaults.down ? preset.until : undefined }),
      };
    }
    const frames = [frame('先读题', question.prompt, question.grid ? grid(question.grid.rows, question.grid.columns) : null)];
    for (const step of question.steps) {
      let index = 0;
      const answer = step.choices ? step.choices[step.answers[0]] : step.expression.replaceAll('□', () => step.answers[index++]);
      const visual = step.choices ? tiles(step.choices.map((choice, position) => tile(choice, position === step.answers[0] ? 'active' : '',
        position === step.answers[0] ? '答案' : '')), '选项') : null;
      frames.push(frame(step.prompt, answer + '。' + step.hint, visual));
    }
    frames.push(frame('得到答案', question.explanation));
    return { fields: [], defaults: {}, directional: false, build: () => frames };
  }

  function validParams(demo, params) {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return false;
    const fields = demo.fields;
    return Object.keys(params).length === fields.length + Number(demo.directional) &&
      fields.every(({ id, options, min, max }) => Number.isInteger(params[id]) &&
        (options ? params[id] >= 0 && params[id] < options.length : params[id] >= min && params[id] <= max)) &&
      (!demo.directional || [0, 1].includes(params.direction));
  }

  function validSnapshot(demo, snapshot) {
    if (!validParams(demo, snapshot?.params) || !Number.isInteger(snapshot.index) || snapshot.index < 0) return false;
    const frames = demo.build(snapshot.params);
    if (!Array.isArray(frames) || snapshot.index >= frames.length) return false;
    const { labelSelection, stoneGame, scaleGame, cakeGame, candyMoved, candyTransfers, candySelected, candyLastBatch } = snapshot;
    if (stoneGame !== undefined && (!demo.stoneGame || !validStoneGame(stoneGame))) return false;
    if (scaleGame !== undefined && (!demo.scaleGame || !validScaleGame(scaleGame))) return false;
    if (cakeGame !== undefined && (!demo.cakeGame || !validCakeGame(cakeGame))) return false;
    if ([candyMoved, candyTransfers, candySelected, candyLastBatch].some(value => value !== undefined)) {
      if (!demo.candyGame || (candyMoved !== undefined && !candyCounts(snapshot.params, candyMoved)) ||
          (candyTransfers !== undefined && !Array.isArray(candyTransfers))) return false;
      const transfers = candyTransfersFromSnapshot(snapshot);
      if (candyMoved !== undefined && candyMoved !== transfers.length) return false;
      const piles = candyPiles(snapshot.params, transfers);
      if (!piles) return false;
      const selected = candySelected === undefined ? [] : [].concat(candySelected);
      if (selected.length && !candySelectionSide(piles, selected)) return false;
      if (candyLastBatch !== undefined) {
        const amount = Math.abs(candyLastBatch);
        if (!Number.isInteger(candyLastBatch) || amount < 1 || amount > transfers.length ||
            !transfers.slice(-amount).every(move => Math.sign(move) === Math.sign(candyLastBatch))) return false;
      }
    }
    if (labelSelection === undefined) return true;
    if (frames[0].visual?.kind !== 'label-picker' || !labelSelection || typeof labelSelection !== 'object' || Array.isArray(labelSelection)) return false;
    const { exploredBox, pick } = labelSelection;
    return (exploredBox === undefined || Number.isInteger(exploredBox) && exploredBox >= 0 && exploredBox < labelPossibilities.length) &&
      (pick === undefined || pick === 'box' || pick === 'fruit');
  }

  const model = { create, validParams, validSnapshot, startStones, remainingStones, stoneTrial, hasPlayedStoneTotal, playStoneRound, validStoneSettings,
    scaleBalls, startScaleGame, canArrangeScale, moveScaleBall, canWeighScale, weighScale, continueScale, submitScaleGuess, scaleResult,
    cakeCutFromDrag, cakeLayout, balanceTransfer, candyCounts, candyPiles, candySelectionSide, candyTransfersFromSnapshot };
  if (typeof module === 'object' && module.exports) module.exports = model;
  else window.MathThinkingDemoModel = model;
})();
