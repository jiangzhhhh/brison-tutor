((root, factory) => {
  const review = factory();
  if (typeof module === 'object' && module.exports) module.exports = review;
  else root.MathReviewArithmeticTree = review;
})(globalThis, () => {
  'use strict';

  const number = (id, title, prompt, expected, options = {}) => {
    const { label = '填数字', ...metadata } = options;
    return { id, title, prompt, fields: [{ label, expected }], ...metadata };
  };

  function choice(id, title, prompt, expected, alternatives, metadata) {
    const options = [...new Set([expected, ...alternatives])];
    return { id, title, prompt, fields: [{ label: '选一项', expected, options }], ...metadata };
  }

  const digitsIn = value => value.match(/\d+/g)?.map(Number) ?? [];
  const comparison = (left, right) => left < right ? '＜' : left > right ? '＞' : '＝';
  const signs = ['＜', '＝', '＞'];
  const allFields = question => question.fields.map((_, index) => index);
  const withStep = (base, id, metadata) => ({ ...base.find(step => step.id === id), ...metadata });

  function markSignal(question, index, value) {
    const field = question.fields[index];
    if (!field || value === field.expected) return [];
    if (field.options ? !field.options.includes(value) : !Number.isInteger(value) || value < 0) return [];
    return [{ index, value: String(value) }];
  }

  function columnSteps(question, a, b, subtract, positions = [0, 0]) {
    const left = a % 10;
    const right = b % 10;
    const raw = subtract ? left - right : left + right;
    const regroup = subtract ? raw < 0 : raw >= 10;
    const [ruleField, answerField] = positions;
    const expected = question.fields[answerField].expected;
    const action = subtract ? '退位' : '进位';
    const operation = subtract ? '－' : '＋';
    const ones = (raw + 10) % 10;
    const tens = Math.floor(expected / 10);
    const missedRegroup = expected + (subtract ? 10 : -10);
    const base = [
      choice('regrouping', `判断是否${action}`, `只看个位。用 ${left} ${operation} ${right}，需要${action}吗？`,
        regroup ? '需要' : '不需要', ['需要', '不需要'], {
          targets: [ruleField], signals: regroup ? markSignal(question, answerField, missedRegroup) : [],
          hint: subtract ? '先比两个个位。上面的个位比下面小，就从高一位借 1 个十。' : '先加两个个位，数到 10 就把这 10 个一换作 1 个十。'
        }),
      number('ones-digit', '算出个位', '只填原题得数的个位数字。', ones, {
        targets: [answerField], hint: subtract ? '个位够减就直接减。借来一个十时，把它换成十个一再减。' : '把两个个位相加。满十就圈出十个一，留下的个数写在个位。'
      })
    ];
    if (a >= 10 || b >= 10 || expected >= 10) base.push(
      number('tens-result', '核对结果里的整十', '原题得数里一共包含几个完整的十？如果满一百，也把这一百算成十。', tens, {
        targets: [answerField], requires: ['regrouping'],
        hint: subtract ? '数两个数各有几个十，先减。个位借过一个十，再少数 1 个十。' : '先合计两个数原来的整十。个位满十时，再把新凑出的一整个十加进去。'
      })
    );
    return base;
  }

  function columns(question) {
    const [a, b] = digitsIn(question.prompt);
    return columnSteps(question, a, b, question.prompt.includes('－'));
  }

  function chain(question) {
    const [a, b, c] = digitsIn(question.prompt);
    const [first, second] = question.prompt.match(/[＋－]/g);
    const middle = first === '＋' ? a + b : a - b;
    return [
      number('first-operation', '先算左边一步', `只算最左边的 ${a} ${first} ${b}，得多少？`, middle, {
        targets: [0], hint: '先用手遮住右边最后一个数，只算左边的两个数。'
      }),
      choice('second-operation', '接上最后的运算', `左边算完后，原算式还要求怎样用 ${c}？`,
        second === '＋' ? '再加上它' : '再减去它', ['再加上它', '再减去它'], {
          targets: [0], signals: markSignal(question, 0, middle),
          hint: '看最后一个数前面的符号，再决定把它添上还是拿走。'
        })
    ];
  }

  function withinTwenty(question, base) {
    const bridge = base.find(step => step.id === 'bridge-ten');
    if (!bridge) return columns(question);
    const [a, b] = digitsIn(question.prompt);
    const subtract = question.prompt.includes('－');
    if (subtract) return [
      { ...bridge, targets: [0], hint: '先从这个十几里分出一整捆十，数在这捆十之外还有几个一。' },
      number('subtract-from-ten', '先从整十里减', `单独算 10 － ${b}，还剩几个？`, 10 - b, {
        targets: [0], signals: markSignal(question, 0, 10 - b),
        hint: '只在一整捆十里拿走要减的个数，十以外的个位先放一边。'
      })
    ];
    const move = 10 - a;
    return [
      { ...bridge, targets: [0], hint: `从 ${a} 接着往上数到 10，数走了几步，就先从另一个数拿出几个。` },
      number('left-after-bridge', '把凑十后留下的数接上', `从 ${b} 里拿出 ${move} 个凑十后，另一个加数还剩几个？`, b - move, {
        requires: ['bridge-ten'], targets: [0], signals: markSignal(question, 0, 10),
        hint: '从第二个加数里划去已经拿去凑十的部分。剩下的还要加到十上。'
      })
    ];
  }

  function placeValue(question) {
    const [a, b, subtract] = question.parameters;
    if (question.form === 'carry-check') return columnSteps(question, a, b, Boolean(subtract), [0, 1]);
    if (question.form === 'compose') return [
      number('compose-tens', '认清十位表示多少', `${a} 个十一共是多少？`, a * 10, {
        targets: [0], signals: markSignal(question, 0, a + b),
        hint: '每一个十是一捆 10 个一。有几捆，就把 10 加几次。'
      }),
      number('compose-ones', '认清个位表示多少', `${b} 个一一共是多少？`, b, {
        targets: [0], hint: '每一个一表示一个，数清楚有没有零个。'
      })
    ];
    const original = a * 10 + b;
    const swapped = b * 10 + a;
    return [
      number('swap-tens', '找交换后的十位', '原数交换十位和个位后，哪个数字在十位？', b, {
        targets: [0], hint: '先找到原数右边的数字。交换后，把它写到左边的十位。'
      }),
      number('swap-number', '写出交换后的整个数', '把交换后的两位数完整写出来。', swapped, {
        targets: [0], requires: ['swap-tens'], hint: '把原来的十位挪到个位，再把两个新数位合起来读。'
      }),
      choice('swap-compare', '求差时先找大数', `算 ${original} 和 ${swapped} 相差多少时，用哪个数放在减号左边？`,
        String(Math.max(original, swapped)), [String(original), String(swapped)], {
          targets: [0], requires: ['swap-number'], hint: '先比十位，十位大的整个数更大。用大的数减小的数。'
        })
    ];
  }

  function equationRelation(question, base) {
    const [a, b, c, mixed] = question.parameters;
    if (question.form === 'compare-expressions') {
      const left = a * b;
      const right = mixed ? a + c : b * c;
      return [
        withStep(base, 'left-value', { targets: [0], hint: '先只做比较符左边，把那里的乘法算出一个数。' }),
        withStep(base, 'right-value', { targets: [0], hint: '先只读比较符右边。看清右边用的是加法还是乘法。' }),
        choice('expression-comparison', '比较两边已经算出的数', `${left} □ ${right}，选填哪个符号？`, comparison(left, right), signs, {
          targets: [0], requires: ['left-value', 'right-value'], hint: '可以先找较大的数，让开口朝它。两边同样大就写等号。'
        })
      ];
    }

    const missingTotal = question.form === 'missing-subtraction' && c;
    const names = question.form === 'missing-addend' ? ['一部分', '两部分合起来的总数'] :
      ['被减数，也就是原来的量', '减数，也就是拿走的量'];
    const name = question.form === 'missing-addend' || missingTotal ? names[0] : names[1];
    return [
      choice('missing-role', '分清空格表示的量', '原算式的方框里缺什么？', name, names, {
        targets: [0], hint: '看方框是在加号或减号的哪一侧，说一说哪个数量还不知道。'
      }),
      withStep(base, 'inverse-operation', {
        targets: [0], requires: ['missing-role'],
        hint: missingTotal ? '把剩下的和已经拿走的合起来，就能找回原数。' : '把已知的一部分从整个量里减去，剩下的就是缺的部分。'
      })
    ];
  }

  function product(question, base) {
    const [a, b, mode] = question.parameters ?? digitsIn(question.prompt);
    if (question.form === 'zero-and-one') return [
      number('identity-factor', '找到特殊乘数', '原算式里那个特殊的乘数是 0 还是 1？', b, {
        targets: [0], hint: '看乘号两边，找出等于 0 或等于 1 的那个数。'
      }),
      withStep(base, 'zero-one-rule', { requires: ['identity-factor'], targets: [0],
        hint: '想成一组一组数。没有一组，结果是 0。只有一组，就读那一组的个数。' })
    ];
    if (question.form === 'recite-tables') return [
      choice('table-part', '看空格在口诀前还是后', '原口诀的方框要填什么？', mode ? '其中一个乘数' : '两个数乘出来的得数',
        ['其中一个乘数', '两个数乘出来的得数'], { targets: [0], hint: '乘法口诀开头是两个乘数，后面是它们的积。' }),
      ...(mode ? [number('spoken-factor', '从口诀里读出已知乘数', '方框后那个乘数是多少？用数字写。', b, {
        targets: [0], hint: '方框替代了第一个乘数。只读紧跟在方框后面的那个字。'
      })] : [withStep(base, 'table-product', { requires: ['table-part'], targets: [0],
        hint: '把口诀开头的两个数写成乘法，再用相同的加数核对。' })])
    ];
    if (question.form === 'repeated-versus-two-addends') return [
      withStep(base, 'repeated-addends', { targets: [0], signals: markSignal(question, 0, a + b),
        hint: '在「几个几」里，前一个数说有几个，后一个数才是重复相加的数。' }),
      choice('two-different-addends', '把两次数学表达分清', `只看「${a} 和 ${b} 相加」，要用哪个算式？`, `${a} ＋ ${b}`,
        [`${a} × ${b}`, `${b} ＋ ${b}`], { targets: [1], signals: markSignal(question, 1, a * b),
          hint: '「几和几相加」明确给出了两个加数，把这两个数用加号连起来。' })
    ];
    const sumForm = question.form === 'sum-to-product';
    const [groups, each] = sumForm ? [b, a] : [a, b];
    return [
      withStep(base, 'repeated-addends', {
        ...(sumForm ? { prompt: '连加算式里反复相加的数是几？' } : {}),
        targets: [0], signals: sumForm ? markSignal(question, 0, `${b} × ${b}`) : markSignal(question, 0, a + b),
        hint: '数的是每一组里有几个。连加时，看看每次加上的是哪一个数。'
      }),
      sumForm ? number('count-addends', '数相同加数的次数', '原算式里，有几个相同的加数连在一起？', groups, {
        targets: [0], signals: markSignal(question, 0, `${a} × ${a}`), hint: '一个一个点过去，每看见一个加数就记一笔。加号本身不计数。'
      }) : withStep(base, 'nearby-product', {
        targets: [0], hint: `画出 ${groups + 1} 组一样多的东西，只圈最后新添的一组。`
      })
    ];
  }

  function missingFactor(question, base) {
    const symbol = question.prompt.match(/[＜＞≤≥]/)?.[0];
    const known = Number(question.prompt.match(/×\s*(\d+)/)?.[1] ?? question.prompt.match(/^(\d+)\s*×/)?.[1]);
    if (!symbol) return [
      withStep(base, 'inverse-operation', { targets: [0],
        hint: '把积想成一堆等量分好的东西。知道一共多少和一份多少，可以用除法找份数。' }),
      number('verify-other-factor', '用乘法试填一个邻近数',
        `如果在方框试填 ${question.fields[0].expected - 1}，两个乘数相乘得多少？`, known * (question.fields[0].expected - 1), {
        targets: [0], hint: '把给出的试填数只放进空的位置，保留题里已经写出的那个乘数。'
      })
    ];
    const limit = digitsIn(question.prompt).at(-1);
    const minimum = ['＞', '≥'].includes(symbol);
    const neighbor = question.fields[0].expected + (minimum ? -1 : 1);
    const trialProduct = known * neighbor;
    return [
      withStep(base, 'bound-equality', {
        targets: [0], signals: trialProduct === limit ? markSignal(question, 0, neighbor) : [],
        hint: '看原题比较符。带下面一横，才把刚好等于的情况算进去。'
      }),
      number('factor-neighbor-product', '靠近界限时先验算乘积', `如果在方框里试填 ${neighbor}，这个数和 ${known} 的积是多少？`, trialProduct,
        { targets: [0], signals: trialProduct !== limit ? markSignal(question, 0, neighbor) : [],
          hint: '先用试填的数乘已经给的那个数，得到积之后再和界限比较。' }),
      choice('factor-neighbor-check', '判断试出的积是否符合条件',
        `试填 ${neighbor} 得到的积是 ${trialProduct}。原题要求积 ${symbol} ${limit}。能填 ${neighbor} 吗？`,
        '不能', ['不能', '能'], {
          targets: [0], requires: ['bound-equality', 'factor-neighbor-product'],
          hint: '按题目里的同一个比较符检查左右两边。先看大小，再看等号是否允许。'
        })
    ];
  }

  function quotient(question, base) {
    const [divisor, value] = question.parameters ?? (() => {
      const [total, known] = digitsIn(question.prompt);
      return [known, total / known];
    })();
    const missingDividend = question.form === 'missing-dividend';
    const missingDivisor = question.form === 'missing-divisor';
    const role = missingDividend ? '一共有多少' : missingDivisor ? '除以多少' : '除出来的得数';
    const alternatives = ['一共有多少', '除以多少', '除出来的得数'];
    return [
      choice('division-slot', '从空的位置找到要算的量', '原题的空格是要求哪一个量？', role, alternatives, {
        targets: [0], hint: '先看方框在除号前、除号后，还是等号后，按这个位置读算式。'
      }),
      withStep(base, 'inverse-operation', {
        targets: [0], requires: ['division-slot'],
        hint: missingDividend ? '用分出的份数和每份数量相乘，可以把原来的总数拼回来。' :
          `想哪个乘法能得到原来的总数。用已知的 ${missingDivisor ? value : divisor} 乘另一个数，乘积要对得上。`
      })
    ];
  }

  function order(question, base) {
    if (['grouped-add', 'grouped-subtract', 'regroup'].includes(question.form)) return [
      withStep(base, 'group-count', {
        targets: allFields(question), hint: '这一步只动包数或组数。增加就相加，送走就相减，先把每包数量放一边。'
      }),
      choice('group-then-multiply', '辨认先数份数再相乘', '包数或组数已经合并完。接下来怎样求所有物品一共有多少？',
        '乘每组的数量', ['乘每组的数量', '加每组的数量', '减每组的数量'], {
          targets: allFields(question), requires: ['group-count'],
          hint: '画出刚数好的每一组。一组一组一样多，可以用乘法求总数。'
        })
    ];
    const [a, b, c] = digitsIn(question.prompt);
    let mistakenFirst;
    if (question.prompt.match(/^\d+\s*[＋－]/)) mistakenFirst = question.prompt.includes('＋') ? a + b : a - b;
    else if (question.prompt.includes('－')) mistakenFirst = b - c;
    else mistakenFirst = b + c;
    const first = question.fields[0].expected;
    const secondSymbol = question.prompt.includes('＋') ? '加法' : '减法';
    return [
      withStep(base, 'operation-order', {
        targets: [0], signals: markSignal(question, 0, mistakenFirst),
        hint: '先圈出乘号或除号连着的两个数。这一小段先算。'
      }),
      withStep(base, 'first-operation', {
        targets: [0], requires: ['operation-order'],
        hint: '先把加号或减号以及另一边的数遮住，只计算刚才圈出的部分。'
      }),
      choice('finish-operation', '辨认最后一步的运算', '乘法或除法算好后，还要做什么运算？', secondSymbol, ['加法', '减法', '乘法', '除法'], {
        targets: [1], signals: markSignal(question, 1, first),
        hint: '看原式还没处理的符号，按它把另一个数接进来。'
      })
    ];
  }

  function parentheses(question, base) {
    const remaining = question.prompt.startsWith('（') ? '在括号外右边' : '在括号外左边';
    const expected = question.fields[0].expected;
    return [
      withStep(base, 'operation-order', { targets: [0], hint: '找到成对的小括号。先圈住括号里的算式。' }),
      withStep(base, 'first-operation', { targets: [0], requires: ['operation-order'],
        hint: '只算括号里的两个数和它们之间的符号，括号外先保留。' }),
      choice('outside-operand', '保留括号外参与计算的数', '除了算好的括号，还要用到原式中的哪个位置？', remaining,
        ['在括号外左边', '在括号外右边', '括号内第一个数'], {
          targets: [1], signals: markSignal(question, 1, expected),
          hint: '在纸上把整个括号改写成它算出的一个数，再看哪个数还留在外边。'
        })
    ];
  }

  function array(question) {
    const { diagram, parameters = [] } = question;
    if (diagram.counts) {
      const { counts } = diagram;
      const rows = counts.length;
      const common = parameters[1] ?? digitsIn(question.id).at(-1);
      const difference = counts.reduce((sum, size) => sum + size, 0) - rows * common;
      const ordinary = counts.indexOf(common);
      return [
        number('normal-row', '数出作为基准的一行', `从上往下数，第 ${ordinary + 1} 行有几个点？`, common, {
          targets: [0], hint: '从这一行的左边起，一个一个点过去，只数这一行。'
        }),
        choice('uneven-adjustment', '判断不齐的圆点要加还是减', '看图，用整齐的点阵估一估。最后要补加多出的点，还是要减掉缺的点？',
          difference > 0 ? '加上多出的' : '减掉缺少的', ['加上多出的', '减掉缺少的'], {
            targets: [0], signals: markSignal(question, 0, rows * common),
            hint: '沿着左右边界看。有行比齐线伸出去就要补加，有行没到齐线就要减掉。'
          }),
        number('uneven-amount', '数齐线外多或少的点', `如果每一行都对齐成 ${common} 个，原图比齐线${difference > 0 ? '多出' : '少了'}几个点？`,
          Math.abs(difference), {
            targets: [0], requires: ['normal-row', 'uneven-adjustment'],
            hint: '一行一行比齐线，只数超过齐线的点或齐线内的空位。'
          })
      ];
    }

    const transposed = Boolean(parameters[2] && question.form === 'rows');
    const groups = transposed ? diagram.columns : diagram.rows;
    const each = transposed ? diagram.rows : diagram.columns;
    const axis = transposed ? '列' : '行';
    const expression = question.form === 'select-expression';
    const numerical = question.fields.length > 1;
    return [
      number('count-row', '数一组里有几个', `只数第一${axis}有几个点。`, each, {
        targets: [0],
        signals: expression ? markSignal(question, 0, `${groups} × ${each - 1}`) : numerical ? markSignal(question, 0, groups) : [],
        hint: transposed ? '用手指沿最左边从上往下数一列。' : '用手指沿最上面从左往右数一行。'
      }),
      number('count-groups', '数这样的组有几组', `从图的边上数，一共有几${axis}？`, groups, {
        targets: numerical ? [1] : [0], signals: numerical ? markSignal(question, 1, each) : [],
        hint: transposed ? '从左往右，每到一列的第一个点时做一个记号。' : '从上往下，每到一行的第一个点时做一个记号。'
      }),
      choice('array-operation', '从等量分组想到乘法', '图里的每组一样多，怎样算所有点的数量？',
        '组数乘每组的点数', ['组数乘每组的点数', '组数加每组的点数'], {
          targets: numerical ? [2] : [0], signals: markSignal(question, numerical ? 2 : 0, expression ? `${groups} ＋ ${each}` : groups + each),
          hint: '想象用笔分别圈起每组。每一组都贡献同样多的点，要把这份数量重复好几次。'
        })
    ];
  }

  function compareQuantity(question, base) {
    const [a, b] = digitsIn(question.prompt);
    return [
      choice('compare-quantities', '找作差时用的较大数', `原题的两个数量是 ${a} 和 ${b}。先找出较大的那一个。`, String(Math.max(a, b)),
        [String(a), String(b)], { targets: [0], hint: '先比十位，十位相同时再比个位。' }),
      withStep(base, 'difference-operation', {
        targets: [0], signals: markSignal(question, 0, a + b),
        hint: '把两个人的数量从同一起点对齐。多出来的那一截用大的数量减去小的数量。'
      })
    ];
  }

  function givenDifference(question, base) {
    const [known, gap] = digitsIn(question.prompt);
    const expected = question.fields[0].expected;
    const both = question.fields.length === 2;
    const larger = expected > known;
    const direction = choice('compare-target-direction', '用参照关系判断所求量大小', '原题想知道的第一个数量，比已经直接给出的数量大还是小？',
      larger ? '大' : '小', ['大', '小'], { targets: [0], signals: markSignal(question, 0, larger ? known - gap : known + gap),
        hint: '把写有数量的那个对象先圈出来。再读题里谁比谁多或少。' });
    const formula = withStep(base, 'comparison-reference', {
      targets: [0], requires: ['compare-target-direction'],
      hint: '从题里已经知道的数量出发。要求比它更多的量就加上差，要求更少的量就减去差。'
    });
    if (!both) return [direction, formula];
    return [
      direction,
      formula,
      withStep(base, 'other-quantity', {
        targets: [0], requires: ['comparison-reference'], hint: '用刚选好的运算，把已知的一个数量和相差数合起来算。'
      }),
      choice('compare-sum-operation', '区分先找另一组和最后求合计', '最后一问要算两组一共有多少，应该怎样用两个组的数量？',
        '把两组数量相加', ['把两组数量相加', '求两组数量的差', '再把题里的相差数加一次'], {
          targets: [1], signals: markSignal(question, 1, expected), hint: '合计要把两组都数进去。相差数已经用来找另一组。'
        })
    ];
  }

  function equalTotal(question, base) {
    const [a, b, amount, second] = question.parameters ?? digitsIn(question.id);
    const operation = () => choice('equal-group-operation', '用等量分组求总数', '原题的每一份一样多。求总数应该怎么做？',
      '组数乘每组数量', ['组数乘每组数量', '组数加每组数量', '组数减每组数量'], {
        targets: [0], hint: '写下每一组的数量。加数一样，就数一共有几个这样的加数。'
      });
    if (question.form === 'count-including-self') return [
      withStep(base, 'group-count', { prompt: '先只数原题里去栽树的人，一共有几人？', targets: [0], signals: markSignal(question, 0, a * b),
        hint: '先把小雨画成一个点，再给每位和她一起的同学画一个点，点数就是人数。' }),
      operation()
    ];
    if (question.form === 'select-table-row') {
      const row = question.diagram.rows.find(([name]) => question.prompt.includes(name));
      const groupCount = question.parameters ? a : digitsIn(question.prompt)[0] + 1;
      return [
        number('condition-from-table', '从相关的一行查单价', '只看题目在买的那一项，每件或每张票需要多少元？', parseInt(row[1], 10), {
          targets: [0], hint: '找原题买的是哪种商品或哪个时段，在表里沿同一行读对应的价钱。'
        }),
        number('groups-to-buy', '分清买的数量和每份单价', '原题一共要买几件商品或几张票？', groupCount, {
          targets: [0], hint: '先数购买的件数或要买票的人数。每件或每张的价格是另一个量。'
        }),
        operation()
      ];
    }
    if (question.form === 'read-choice-of-package') return [
      number('read-package-count', '确认选中的每板规格', '第一小问要买的那一种，每板有几节电池？', second ? b : a, {
        targets: [0], signals: markSignal(question, 0, amount * (second ? a : b)),
        hint: '只看第一小问选的是每板几节。另一个规格暂时划去。'
      }),
      choice('same-package-operation', '区分买多板同规格电池', '买几板同样的电池，先用哪一种办法算电池总数？', '把每板节数和板数相乘',
        ['把每板节数和板数相乘', '把每板节数和板数相加'], {
          targets: [0], hint: '每一板都一样多，有几板就加几次。'
        }),
      choice('each-package-operation', '区分两种规格各买一板', '两种电池各买一板，应该怎么算？', '把两种的一板节数相加',
        ['把两种的一板节数相加', '把两种的一板节数相乘'], {
          targets: [1], signals: markSignal(question, 1, a * b),
          hint: '先各画一板电池，再把两板中的所有电池合在一起数。'
        })
    ];
    return [
      number('group-quantity', '找出每份的数量', '原题每盒或每组有几个？', b, {
        targets: [0], hint: '找「一盒」或「每盒」附近的数量。盒子总数是另一个量。'
      }),
      number('group-count', '找出有多少份', '原题有多少盒或多少组？', a, {
        targets: [0], hint: '找题面一共有几个盒。每盒里的物品先不用数。'
      }),
      operation()
    ];
  }

  function equalShare(question, base) {
    if (question.form === 'choose-division-question') {
      const [a, b, grouping] = question.parameters;
      return [
        withStep(base, 'choose-operation', {
          targets: [0], hint: '要用除法，需要知道总价和每件的价钱，再问能买几件。'
        }),
        choice('division-price', '找匹配所问商品的单价', '用总价除以哪一个单价，才能回答选出的那个问题？',
          grouping ? `彩笔每盒 ${a} 元` : `橡皮每块 ${b} 元`, [`彩笔每盒 ${a} 元`, `橡皮每块 ${b} 元`], {
            targets: [1], requires: ['choose-operation'], hint: '先读要买的是哪一种。总价要除以这件商品自己的单价。'
          })
      ];
    }
    const [groups, each, left = 0] = question.parameters ?? digitsIn(question.id);
    const count = withStep(base, 'group-count', {
      targets: [0], signals: markSignal(question, 0, groups), hint: '在人名或小朋友前面圈人数。每个人都分到一份。'
    });
    const meaning = choice('unknown-group-size', '辨认平均分要求的量', '平均分以后，第一问要填的结果表示什么？',
      '每人分到多少', ['每人分到多少', '一共分给几人', '东西原来一共有多少'], {
        targets: [0], hint: '先指着题目最后的问句，看它问的是每人、人数，还是总数。'
      });
    if (!left) return [count, meaning];

    return [
      count,
      meaning,
      choice('leftover-operation', '认清没有分完的量', '要找还剩多少张，用总张数减去哪个量？',
        '已经分给所有人的总张数', ['已经分给所有人的总张数', '每人分到的张数', '分到贴纸的人数'], {
          targets: [1], signals: markSignal(question, 1, each), hint: '所有分出去的贴纸都从总数里拿走，桌上还没发的才是剩余。'
        }),
      number('distributed-total', '从每人份数求发出的总量', '按原题每人分得的张数，全部小朋友一共分掉多少张？', groups * each, {
        targets: [1], requires: ['group-count', 'unknown-group-size'],
        hint: '先找出每人能分几张。用每人张数乘人数，算出已经分掉的张数。'
      })
    ];
  }

  function equalGroups(question, base) {
    const [a, b, c] = question.parameters ?? digitsIn(question.id);
    if (question.form === 'same-book-two-readers') {
      return [
        withStep(base, 'different-divisors', { targets: [0], signals: markSignal(question, 0, a * b / c),
          hint: '求小青用了几天，只能用小青一天的页数来分整本书的页数。' }),
        choice('reader-days-divisor', '用天数平均分书的页数', '求小明每天读多少页，总页数要除以什么？',
          `小明读的 ${c} 天`, [`小明读的 ${c} 天`, `小青每天读的 ${a} 页`, '整本书的页数'], {
            targets: [1], signals: markSignal(question, 1, b), hint: '把整本书的页数分成小明阅读的天数份，一天就是其中一份。'
          })
      ];
    }
    if (question.form === 'regroup-total') return [
      withStep(base, 'unchanged-total', { targets: [0], hint: '先用原来有几袋乘每袋几颗。分法变了，原有的颗数没变。' }),
      number('new-pack-size', '使用新的每袋数量', '重新分装之后，每袋要装几颗？', c, {
        targets: [1], signals: markSignal(question, 1, a), hint: '圈出「改成每袋」后面的数。原来的每袋个数只用来找原总数。'
      })
    ];
    return [
      number('fixed-group-size', '读出每袋或每盒的固定个数', '按照原题，装满一袋或一盒要放几个？', b, {
        targets: [0], signals: markSignal(question, 0, b), hint: '在题里找到「每几个装一袋或一盒」，先确定一份的大小。',
        ...(question.form === 'pack-blocks' ? {
          label: '每盒块数',
          reconnect: { equation: `每盒装 ${b} 块`, why: `用 ${a * b} ÷ ${b} 求能装几盒。` }
        } : {})
      }),
      withStep(base, 'unknown-group-count', { targets: [0], hint: '按同样大小的份不断圈，数能圈几份。问的是圈的份数。' })
    ];
  }

  function twoStep(question, base) {
    const used = ['used-and-left', 'total-used-and-left'].includes(question.form);
    const both = question.fields.length > 1;
    const hasRefill = question.form.includes('refill');
    const comesBack = question.form === 'returned' || question.form.includes('return-after');
    const middle = base.find(step => step.id === 'intermediate-quantity').fields[0].expected;
    return [
      withStep(base, 'intermediate-quantity', {
        targets: [0], hint: used ? '只数两次用去的长度。把用去的两段接在一起。' :
          hasRefill ? '只发生了上午放回这一步，把放回的数量加到原来的书上。' :
            '只发生了第一次借出这一步，从原有数量里减去借出的本数。'
      }),
      choice('second-change', '判断第二步接着加还是减', used ? '算好两次一共用去多长之后，怎样从原来的长度求还剩多长？' :
        '还要处理题里的第二次变化，这一次书架上的书是变多还是变少？',
        used ? '原来的长度减去用去的长度' : comesBack ? '变多' : '变少',
        used ? ['原来的长度减去用去的长度', '原来的长度加上用去的长度'] : ['变多', '变少'], {
          targets: [both ? 1 : 0], signals: markSignal(question, both ? 1 : 0, middle),
          hint: used ? '从整条彩带上先划掉已经用掉的部分，别把用掉的长度再加回来。' :
            '只读第二次动作。放回到书架会增多，从书架借出会减少。'
        })
    ];
  }

  function buyTogether(question, base) {
    const [quantity, price] = question.parameters ?? digitsIn(question.id);
    const sub = quantity * price;
    const total = question.fields[0].expected;
    const other = total - sub;
    const priceList = question.form === 'price-list';
    return [
      withStep(base, 'repeated-price', {
        targets: [0], hint: '只圈买了好几件的同一种商品。用它的单价乘件数，暂时别把别的商品算进去。'
      }),
      number('other-item-price', '核对只买一件的商品价格', '除了重复购买的商品，还有一件不同的商品。这一件多少钱？', other, {
        targets: [0], signals: markSignal(question, 0, sub),
        hint: '对照题目中的两种商品，找只买一件的那一种。看价目表时沿这一行读单价。'
      }),
      ...(priceList ? [choice('change-operation', '分清花了多少钱和还剩多少', '已经算出买东西的总价。还剩的钱要怎样算？',
        '带的钱减去买东西的钱', ['带的钱减去买东西的钱', '两笔钱相加', '只填买东西的钱'], {
          targets: [1], signals: markSignal(question, 1, total),
          hint: '把带的钱画成一整条。划掉付出去的一段，留下的才是找回或还剩的钱。'
        })] : [])
    ];
  }

  function compareSeats(question, capacity, demand, prerequisites) {
    return [
      ...(capacity === demand ? [
        choice('capacity-boundary', '恰好坐满也算够', '如果座位刚好和要坐下的人一样多，会有人没有座位吗？',
          '不会', ['不会', '会'], {
            targets: [0], signals: markSignal(question, 0, '不够'),
            hint: '在纸上让每个人用一个座位，一一配对。一个人都没落下，就是够坐。'
          })
      ] : []),
      choice('capacity-comparison', '按座位数对照要坐下的人数', `座位有 ${capacity} 个，需要坐下 ${demand} 人。按「座位数 □ 人数」比较，选哪个符号？`,
        comparison(capacity, demand), signs, {
          targets: [0], requires: prerequisites,
          hint: '先把座位数放左边、人数放右边，按题面要求比较。开口朝较大的数。'
        })
    ];
  }

  function enough(question) {
    const [a, b, c, d] = question.parameters ?? digitsIn(question.id);
    if (question.form === 'mixed-capacity') {
      const large = a * b;
      const small = c * (b - 1);
      const total = large + small;
      const demand = total + d - 4;
      return [
        number('first-capacity', '先算大桌的容量', '只数大桌，合计能坐下几人？', large, {
          targets: [0], hint: '只圈大桌的张数，再乘大桌每张能坐的人数。小桌暂时放一边。'
        }),
        number('other-capacity', '单独算小桌的容量', '只数小桌，合计能坐下几人？', small, {
          targets: [0], hint: '只数小桌有几张，要用小桌自己的每桌人数相乘。'
        }),
        number('total-capacity', '合计两种桌子的座位', `大桌可以坐 ${large} 人，小桌可以坐 ${small} 人。两种桌子共可以坐几人？`, total, {
          targets: [0], requires: ['first-capacity', 'other-capacity'], hint: '把两种桌子已经算出来的人数相加。'
        }),
        ...compareSeats(question, total, demand, ['total-capacity'])
      ];
    }
    const diagram = question.diagram?.kind === 'seating' ? question.diagram : null;
    const occupied = question.scenario?.occupied ?? (question.form === 'remaining-seats' ? a + 3 : 0);
    const active = diagram && diagram.unavailable >= 0 ? diagram.tables - 1 : a;
    const seats = diagram?.seats ?? b;
    const capacity = active * seats;
    const [,,demandFromText] = digitsIn(question.prompt);
    const questionAsksEmpty = question.form === 'remaining-capacity';
    const demand = diagram?.people ?? demandFromText;
    const first = number('total-capacity', '算可用座位总数', '先找能用的桌子、车里的座位排数。只算原题共有几个可用座位。', capacity, {
      targets: [0], requires: diagram && diagram.unavailable >= 0 ? ['table-count'] : [],
      hint: '可用的桌子或排数乘每张、每排的座位数。打叉的桌子跳过。'
    });
    const availableTable = number('table-count', '先排除停用桌', '图中没有打叉、仍然能用的桌子有几张？', active, {
      targets: [0], hint: '从左到右逐张看。看到打叉标记时跳过。'
    });
    const steps = diagram && diagram.unavailable >= 0 ? [availableTable, first] : [first];
    if (questionAsksEmpty) return [...steps,
      choice('remaining-capacity-rule', '区分空座和已坐下的人', '大家人人坐下以后，求空座位怎么列式？',
        '可用座位减去已坐的人数', ['可用座位减去已坐的人数', '可用座位加上已坐的人数'], {
          targets: [0], signals: markSignal(question, 0, demand),
          hint: '先从所有座位里把坐了人的座位划去，剩下的是空着的。'
        })];
    if (question.form === 'remaining-seats' || question.scenario?.form === 'shortage') return [...steps,
      number('empty-before-new-people', '先算新来的人到之前还空多少', `原来可用 ${capacity} 个座位，已经有人坐了 ${occupied} 个。先算剩下几处空座位。`,
        capacity - occupied, { targets: [0], requires: ['total-capacity'], hint: '只从可用座位里减去原先已经有人坐的，接着才轮到新来的人。' })];
    if (question.form === 'more-tables') {
      const shortage = question.probe.expected;
      return [...steps, number('capacity-shortage', '先算还差几个座位', `已经安排了 ${capacity} 个座位，现在来了 ${capacity + shortage} 人。还差几个座位？`,
        shortage, { targets: [0], requires: ['total-capacity'], hint: '让现有座位先坐满，剩下未坐的人数就是缺少的座位数。' })];
    }
    return [...steps, ...compareSeats(question, capacity, demand, ['total-capacity'])];
  }

  function parsePackages(question) {
    if (question.diagram?.kind === 'table') return question.diagram.rows.slice(0, 2).map(([label, count, price]) =>
      ({ label, size: parseInt(count, 10), price: parseInt(price, 10) }));
    const [a, b, p, q] = question.parameters ?? [];
    if (Number.isFinite(p)) return [{ label: '甲', size: a, price: a * p }, { label: '乙', size: b, price: b * q }];
    const [numberA, priceA, numberB, priceB] = digitsIn(question.prompt);
    return [{ label: '第一种', size: numberA, price: priceA }, { label: '第二种', size: numberB, price: priceB }];
  }

  function unitPrice(question) {
    const [a, b] = parsePackages(question);
    const sameCount = question.form === 'same-quantity' || question.form === 'same-total-count';
    const labels = question.fields[0].options;
    const firstWholePrice = a.price < b.price ? labels[0] : a.price > b.price ? labels[1] : labels[2];
    if (sameCount) {
      const goal = question.parameters ? a.size * b.size : digitsIn(question.prompt)[0];
      return [
        number('matching-quantity', '把甲的购买数量换到同一标准', `按${a.label}包装，买够 ${goal} 支要买几包？`, goal / a.size, {
          targets: [0], signals: markSignal(question, 0, firstWholePrice), hint: '只用想买的总支数除以这一种包装每包的支数。'
        }),
        number('other-matching-quantity', '把乙的购买数量换到同一标准', `按${b.label}包装，买够 ${goal} 支要买几包？`, goal / b.size, {
          targets: [0], hint: '总支数和刚才一样。只把每包支数换成这一种的。'
        }),
        number('matched-expense', '用相同数量计算甲的实际费用', `如果买 ${goal / a.size} 包${a.label}，每包 ${a.price} 元，总共几元？`,
          goal / a.size * a.price, {
            targets: [0], requires: ['matching-quantity'], hint: '同一种包装的总价就是包数乘每包多少钱。'
          }),
        number('other-matched-expense', '用相同数量计算乙的实际费用', `如果买 ${goal / b.size} 包${b.label}，每包 ${b.price} 元，总共几元？`,
          goal / b.size * b.price, {
            targets: [0], requires: ['other-matching-quantity'], hint: '再用这一种包装的包数乘每包多少钱。'
          })
      ];
    }
    return [
      choice('compare-unit-quantity', '识别比较时必须统一数量', '原题问哪种包装每件更便宜，先把两种价格换成什么再比？',
        '都换成一件的价钱', ['都换成一件的价钱', '直接比整包的价钱', '只比每包有几件'], {
          targets: [0], signals: markSignal(question, 0, firstWholePrice),
          hint: '两包可能装的件数不同。分别只拿出其中一件，用同样的一件来比。'
        }),
      number('unit-price', '计算第一种的一件多少钱', `${a.label}包装 ${a.size} 件一共 ${a.price} 元，一件多少钱？`, a.price / a.size, {
        targets: [0], requires: ['compare-unit-quantity'], hint: '把整包价格平均分到所有件数上。'
      }),
      number('other-unit-price', '计算第二种的一件多少钱', `${b.label}包装 ${b.size} 件一共 ${b.price} 元，一件多少钱？`, b.price / b.size, {
        targets: [0], requires: ['compare-unit-quantity'], hint: '这次只用这一包的价格和这一包的件数。'
      })
    ];
  }

  const builders = Object.freeze({
    carry: columns,
    borrow: columns,
    'same-add-sub': chain,
    'mixed-add-sub': chain,
    'within-twenty': withinTwenty,
    'no-carry-borrow': columns,
    'place-value': placeValue,
    'equation-relation': equationRelation,
    product,
    'missing-factor': missingFactor,
    quotient,
    order,
    parentheses,
    array,
    comparison: compareQuantity,
    'given-difference': givenDifference,
    'equal-total': equalTotal,
    'equal-share': equalShare,
    'equal-groups': equalGroups,
    'two-step': twoStep,
    'buy-together': buyTogether,
    enough,
    'unit-price': unitPrice
  });

  return Object.freeze({ builders });
});
