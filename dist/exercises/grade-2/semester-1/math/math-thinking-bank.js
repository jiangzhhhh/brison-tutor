(() => {
  'use strict';

  const step = (prompt, expression, answers, hint) => ({ prompt, expression, answers, hint, diagram: [] });
  const choose = (prompt, choices, answer, hint) => ({ ...step(prompt, '□', [answer], hint), choices });
  const question = (id, title, prompt, steps, explanation, demo) => ({ id, title, prompt, steps, explanation, ...(demo && { demo }) });
  const group = (id, title, [original, ...variants]) => ({ id, title, questions: [{ ...original, original: true }, ...variants] });

  function reverse(id, title, item, amount, end) {
    const middle = (end + amount) * 2;
    const start = (middle + amount) * 2;
    return question(id, title, `篮子里有一些${item}。第一次拿走当时的一半再多拿 ${amount} 个，第二次又拿走当时剩下的一半再多拿 ${amount} 个，最后还剩 ${end} 个。原来有多少个？`, [
      step('先倒推第二次拿之前的数量。', `（${end}＋${amount}）×2＝□（个）`, [middle], '先把多拿的加回来，得到拿走一半后本来应该剩下的数量，再乘 2。'),
      step('再倒推第一次拿之前的数量。', `（${middle}＋${amount}）×2＝□（个）`, [start], '第一次也做了同样的操作，按同样的顺序还原。'),
    ], `倒推每一次都先加回 ${amount} 个，再把数量加倍。${end} → ${middle} → ${start}，原来有 ${start} 个。`,
    { rounds: 2, extra1: amount, extra2: amount, count: end });
  }

  function rectangles(id, rows, columns) {
    const widths = columns * (columns + 1) / 2;
    const heights = rows * (rows + 1) / 2;
    return { ...question(id, `${rows}×${columns} 方格里有几个长方形？`, `一个方格图有 ${rows} 行 ${columns} 列。沿格线围成的长方形有多少个？正方形也算。`, [
      step('先只数左右边。沿着最上面一行，选一段连续的格子，共有几种选法？', '左右边有 □ 种选法', [widths], `宽 1 格有 ${columns} 种，宽 2 格有 ${columns - 1} 种……最宽时只有 1 种。`),
      step('再只数上下边。沿着最左边一列，选一段连续的格子，共有几种选法？', '上下边有 □ 种选法', [heights], `高 1 格有 ${rows} 种，高 2 格有 ${rows - 1} 种……最高时只有 1 种。`),
      step('把选定的左右边和上下边配起来。', `${widths}×${heights}＝□（个）`, [widths * heights], '每种左右边都可以搭配所有的上下边选法。'),
    ], `左右边有 ${widths} 种选法，上下边有 ${heights} 种选法。任意搭配就得到一个长方形，共 ${widths * heights} 个。`,
    { rows, columns }), grid: { rows, columns } };
  }

  const fruitPremise = '三个盒子分别装着全是苹果、全是橘子、苹果和橘子混在一起的水果。盒子上的「苹果」「橘子」「混合」三个标签都贴错了。';
  const fruitTypes = ['全是苹果', '全是橘子', '两种水果都有'];

  function labelDraw(id, fruit, other, answer, alternate) {
    return question(id, `摸到${fruit}后，三盒各装什么？`, `${fruitPremise}从贴「混合」的盒子里摸出一个${fruit}。三个盒子实际上各装什么？`, [
      choose('贴「混合」的盒子实际装什么？', fruitTypes, answer, '「混合」是错标签。这盒只可能装摸到的这一种水果。'),
      choose(`贴「${other}」的盒子实际装什么？`, fruitTypes, 2, `只剩全是${other}和混合两种可能，贴「${other}」的盒子也贴错了。`),
      choose(`贴「${fruit}」的盒子实际装什么？`, fruitTypes, alternate, '排除前面已确定的两种内容。'),
    ], `摸到${fruit}的这盒全是${fruit}。贴「${other}」的盒子只能是混合，贴「${fruit}」的盒子全是${other}。`, { box: 2, fruit: answer });
  }

  function stones(id, total, max) {
    const pair = max + 1;
    const first = total % pair;
    return question(id, `${total} 颗石子怎么拿才能赢？`, `桌上有 ${total} 颗石子。两人轮流拿，每次至少拿 1 颗，最多拿 ${max} 颗，拿到最后一颗的人获胜。先手怎样拿才能保证赢？`, [
      step('先手第一次拿几颗？', '先拿 □ 颗', [first], `先手第一次拿完后，留下的数量应该能按每组 ${pair} 颗分完。`),
      step('对手之后拿 1 颗，你拿几颗？', '我拿 □ 颗', [max], `让对手拿的颗数加上你拿的颗数，合起来是 ${pair}。`),
    ], `先拿 ${first} 颗，把剩下的分成每组 ${pair} 颗。以后对手拿几颗，就拿剩下的补成 ${pair} 颗。最后一组由先手拿完。`, { total, limit: max });
  }

  function cake(id, cuts) {
    const last = 1 + (cuts - 1) * cuts / 2;
    return question(id, `${cuts} 刀最多切成几块？`, `在一个方形蛋糕上用竖直的直刀切 ${cuts} 刀，切的过程中不能移动蛋糕块。最多能切成几块？`, [
      step(`第 ${cuts} 刀与前面的切线分别交在不同的点上。它最多能穿过几块蛋糕？`, '最多穿过 □ 块', [cuts], `这一刀最多遇到 ${cuts - 1} 个交点，交点把新切线分成一段一段。`),
      step('每穿过一块，就把它分成两块。现在最多有几块？', `${last}＋${cuts}＝□（块）`, [last + cuts], '每把一块分成两块，蛋糕总块数就增加 1 块。'),
    ], `每条新切线都与前面的切线交在蛋糕内的不同点上时，第 ${cuts} 刀可以多切出 ${cuts} 块。最多有 ${last + cuts} 块。`, { cuts });
  }

  function flags(id, total, red, yellow) {
    let period = red;
    while (period % yellow !== 0) period += red;
    const count = 1 + Math.floor((total - 1) / period);
    return question(id, `${total} 人中有几人拿到两种旗？`, `${total} 人排队。第 1 人同时得到红旗和黄旗。相邻两面红旗之间隔 ${red - 1} 人，相邻两面黄旗之间隔 ${yellow - 1} 人。队伍里有几人同时得到两种旗？`, [
      step('每隔多少个位置会再次同时发两种旗？', '共同的步长是 □', [period], `红旗每次向后数 ${red} 个位置，黄旗每次向后数 ${yellow} 个位置。按两种步长数，找出两边第一次共同数到的距离。`),
      step('把第 1 人也算进去，一共有几人？', '共有 □ 人', [count], `从第 1 人开始，每次再向后数 ${period} 个位置，到队尾就停。`),
    ], `从第 1 人开始，每隔 ${period} 个位置就同时发两种旗。得到两种旗的是第 ${Array.from({length: count}, (_, index) => 1 + index * period).join('、')} 人，共 ${count} 人。`,
    { total, red, yellow });
  }

  function queue(id, place, fast, middle, slow) {
    return question(id, `${place}里谁该排在前面？`, `在${place}，有三人分别需要 ${middle} 分钟、${slow} 分钟和 ${fast} 分钟，一次只能服务一人。怎样排队，才能使三人的等待时间总和最短？等待时间不包括自己的服务时间。`, [
      step('第一个人应该需要几分钟？', '第一个人需要 □ 分钟', [fast], '第一个人服务多久，后两人都要等多久。让服务时间最短的人先来。'),
      step('第二个人应该需要几分钟？', '第二个人需要 □ 分钟', [middle], '剩下两人中，先服务时间较短的人。'),
      step('第一个人不用等，第二个人和第三个人分别要等多久？把它们相加。', '总等待时间是 □ 分钟', [2 * fast + middle], `第二个人等 ${fast} 分钟。第三个人要等前两人的服务都结束。`),
    ], `先 ${fast} 分钟，再 ${middle} 分钟，最后 ${slow} 分钟。三人的等待时间分别是 0、${fast}、${fast + middle} 分钟，合计 ${2 * fast + middle} 分钟。`,
    { a: middle, b: slow, c: fast });
  }

  function animals(id, heads, feet, two = '鸡', four = '兔') {
    const extra = feet - heads * 2;
    return question(id, `${feet} 条腿，${two}和${four}各几只？`, `${two}和${four}一共 ${heads} 只，一共 ${feet} 条腿。${two}和${four}各有几只？`, [
      step(`如果全是${two}，会有多少条腿？`, `${heads}×2＝□（条）`, [heads * 2], `${two}每只有两条腿。`),
      step(`把一只${two}换成一只${four}，就多出 2 条腿。需要换几只？`, `（${feet}－${heads * 2}）÷2＝□（只）`, [extra / 2], '先算真正的腿数比假设的多几条，再看能分成几个 2 条。'),
      step(`剩下的是${two}。还有几只？`, `${heads}－${extra / 2}＝□（只）`, [heads - extra / 2], `总只数减去${four}的只数。`),
    ], `先假设全是${two}。实际多了 ${extra} 条腿，每只${four}多 2 条，所以${four}有 ${extra / 2} 只，${two}有 ${heads - extra / 2} 只。`,
    { total: heads, feet, species: two === '鸭' ? 1 : four === '羊' ? 2 : 0 });
  }

  function age(id, older, younger, times) {
    const difference = older - younger;
    const target = difference / (times - 1);
    return question(id, `${older} 岁和 ${younger} 岁，何时是 ${times} 倍？`, `今年大人 ${older} 岁，小朋友 ${younger} 岁。几年后大人的年龄是小朋友的 ${times} 倍？`, [
      step('每年两人都长 1 岁，两人的年龄一直相差多少？', `${older}－${younger}＝□（岁）`, [difference], '用大人的年龄减去小朋友的年龄。'),
      step(`到那一年，小朋友的年龄是 1 份，大人的年龄是 ${times} 份。小朋友几岁？`, `${difference}÷${times - 1}＝□（岁）`, [target], `去掉两人共有的 1 份，年龄差就是 ${times - 1} 份。`),
      step('从现在的小朋友年龄长到那一岁，需要几年？', `${target}－${younger}＝□（年）`, [target - younger], '用目标年龄减去现在的年龄。'),
    ], `年龄差一直是 ${difference} 岁。达到 ${times} 倍时，小朋友 ${target} 岁，所以还要等 ${target - younger} 年。`,
    { older, younger, ratio: times });
  }

  function climb(id, height, up, down) {
    const net = up - down;
    const days = 1 + Math.ceil((height - up) / net);
    return question(id, `爬上 ${height} 米高的杆要几天？`, `猴子爬一根 ${height} 米高的杆。每天白天上爬 ${up} 米，晚上下滑 ${down} 米。白天一旦到顶就下杆。第几天能到顶？`, [
      step('在到顶前，经过一个白天和一个晚上，实际升高几米？', `${up}－${down}＝□（米）`, [net], '白天上爬的高度减去晚上滑下的高度。'),
      step('到顶的最后一天只用白天上爬。第几天能到顶？', '第 □ 天', [days], `最后一天只要再爬 ${up} 米。先看哪天早晨已经离顶端不超过 ${up} 米。`),
    ], `到顶前每天留下 ${net} 米的高度。第 ${days} 天一早在 ${(days - 1) * net} 米处，白天就能到顶。`, { height, up, down });
  }

  function spacing(id, trees, gap, inverse = false) {
    const length = (trees - 1) * gap;
    return question(id, inverse ? `${length} 米长的路要栽几棵树？` : `${trees} 棵树排一行，路有多长？`, inverse
      ? `一条 ${length} 米长的直路，每隔 ${gap} 米栽一棵树，两端都栽。一共要栽几棵？`
      : `沿一条直路栽 ${trees} 棵树，两端都栽树，相邻两棵间隔 ${gap} 米。这条路有多长？`, [
      inverse
        ? step('先算有几个间隔。', `${length}÷${gap}＝□（个）`, [trees - 1], '把整条路按每段同样长分开。')
        : step('从第一棵数到最后一棵，经过几个间隔？', `${trees}－1＝□（个）`, [trees - 1], '两棵树之间有一个间隔，每走到下一棵就经过一个间隔。'),
      inverse
        ? step('间隔数和树的棵数相差 1。算树的棵数。', `${trees - 1}＋1＝□（棵）`, [trees], '两端都栽，起点还有一棵树。')
        : step('用间隔数和每个间隔的长度求全长。', `${trees - 1}×${gap}＝□（米）`, [length], '把所有间隔的长度加起来。'),
    ], `两端都栽树，${trees} 棵树之间有 ${trees - 1} 个间隔。每个间隔 ${gap} 米，路长 ${length} 米。`,
    { known: Number(inverse), number: inverse ? length : trees, gap });
  }

  function balance(id, more, less, item, unit) {
    const difference = more - less;
    return question(id, `给几${unit}${item}才能一样多？`, `哥哥有 ${more} ${unit}${item}，弟弟有 ${less} ${unit}。哥哥给弟弟几${unit}，两人就一样多？`, [
      step(`转给弟弟前，哥哥比弟弟多几${unit}？`, `${more}－${less}＝□（${unit}）`, [difference], '先比较两人的数量。'),
      step(`每给 1 ${unit}，哥哥少 1 ${unit}，弟弟多 1 ${unit}。要给几${unit}？`, `${difference}÷2＝□（${unit}）`, [difference / 2], '每转移一次，两人的差就缩小 2。'),
    ], `哥哥比弟弟多 ${difference} ${unit}。转移 ${difference / 2} ${unit}，两人各有 ${(more + less) / 2} ${unit}。`, { more, less, unit });
  }

  function sumAndGap(id, total, difference, item, unit) {
    const less = (total - difference) / 2;
    return question(id, `共 ${total} ${unit}${item}，两人各有多少？`, `小安和小文共有 ${total} ${unit}${item}，小安比小文多 ${difference} ${unit}。两人各有几${unit}？`, [
      step(`先从总数里减去小安多出来的部分，还剩几${unit}？`, `${total}－${difference}＝□（${unit}）`, [total - difference], '减掉两人不一样多的那一段，剩下两份同样多。'),
      step(`把剩下的数量平均分两份，算小文有几${unit}。`, `${total - difference}÷2＝□（${unit}）`, [less], '小文有其中的一份。'),
      step(`算小安有几${unit}。`, `${less}＋${difference}＝□（${unit}）`, [less + difference], '小安在同样多的一份上还有那段多出来的。'),
    ], `两份一样多的部分合起来是 ${total - difference} ${unit}。小文有 ${less} ${unit}，小安有 ${less + difference} ${unit}。`,
    { total, difference, unit });
  }

  function linked(id, first, times, gap, item, verb = '少') {
    const second = first * times;
    const third = second + (verb === '多' ? gap : -gap);
    return question(id, `小红有 ${first} 张${item}，三人共有多少？`, `小红有 ${first} 张${item}，小明的是小红的 ${times} 倍，小刚比小明${verb} ${gap} 张。三人一共有多少张？`, [
      step('先求小明有几张。', `${first}×${times}＝□（张）`, [second], `小明有 ${times} 个 ${first} 张。`),
      step('再求小刚有几张。', `${second}${verb === '多' ? '＋' : '－'}${gap}＝□（张）`, [third], `把小刚和小明的数量比较。小刚比小明${verb} ${gap} 张。`),
      step('把三个人的数量加起来。', `${first}＋${second}＋${third}＝□（张）`, [first + second + third], '题目问的是三个人的总数。'),
    ], `小红 ${first} 张，小明 ${second} 张，小刚 ${third} 张。相加是 ${first + second + third} 张。`,
    { first, times, gap, sign: Number(verb === '多') });
  }

  const initialGroups = [
    group('reverse', '倒推还原', [
      reverse('reverse-apples', '剩 3 个苹果，篮里原来有几个？', '苹果', 1, 3),
      reverse('reverse-pears', '只剩 2 个梨，原来有几个？', '梨', 1, 2),
      reverse('reverse-oranges', '两次各多拿 2 个橘子', '橘子', 2, 4),
      reverse('reverse-plums', '李子每次多拿 3 个', '李子', 3, 1),
    ]),
    group('rectangles', '方格数长方形', [
      rectangles('rectangles-three-square', 3, 3), rectangles('rectangles-two-three', 2, 3),
      rectangles('rectangles-two-four', 2, 4), rectangles('rectangles-three-four', 3, 4),
    ]),
    group('labels', '错标签推理', [
      question('labels-fruit-boxes', '标签全错了，先摸哪一盒？', `${fruitPremise}只允许挑一个盒子摸一个水果，怎样保证能把三个标签都贴对？`, [
        choose('从贴哪个标签的盒子摸，一定能确定这盒装什么？', ['苹果', '橘子', '混合'], 2, '哪一个标签贴错以后，盒里一定只装一种水果？'),
        choose('从选中的盒子摸到苹果，贴「橘子」的盒子里装什么？', fruitTypes, 2, '第一个盒子全是苹果。贴「橘子」的盒子也贴错了。'),
        choose('贴「苹果」的盒子装什么？', fruitTypes, 1, '排除前面已经确定的两种内容。'),
      ], '先摸贴「混合」的盒子。它只装一种水果，摸到什么就全是什么。再用其余两个标签也贴错这个条件，排除不可能的排法。'),
      labelDraw('labels-drawn-apple', '苹果', '橘子', 0, 1),
      labelDraw('labels-drawn-orange', '橘子', '苹果', 1, 0),
      question('labels-insufficient', '苹果标签的盒里摸到了橘子', `${fruitPremise}从贴「苹果」的盒子里摸到一个橘子。现在能确定三个盒子的内容吗？`, [
        choose('贴「苹果」的盒子可能是什么？', ['一定全是橘子', '可能全是橘子，也可能是混合', '一定是混合'], 1, '全是橘子和混合这两种盒子里都能摸到橘子。'),
        choose('这次能确定三个盒子的内容吗？', ['还不能确定', '已经可以确定'], 0, '如果有两种排法都说得通，就不能确定唯一答案。'),
      ], '贴「苹果」的盒子可以是全橘子，也可以是混合。两种摆法都能让所有标签出错，这次看到的橘子不足以区分它们。'),
    ]),
    group('weighing', '天平称球', [
      question('weighing-nine', '9 个球只准称两次', '9 个外观一样的小球中有 1 个较轻，其余同样重。只用无砝码天平，怎样保证称两次找到轻球？', [
        step('第一次把球平均分成三组，每组几个？', '每组 □ 个', [3], '用两组上天平，第三组留在桌上。三组应同样多。'),
        choose('如果第一次两边一样重，轻球在哪里？', ['左盘那组', '右盘那组', '桌上那组'], 2, '有轻球的一组一定比同样多的正常球轻。'),
        choose('已经知道是哪一组，再怎样称？', ['这组任选两球各放一盘', '把这组全放左盘', '称其他两组'], 0, '用两球上秤，第三球留在桌上。'),
      ], '分成 3、3、3 三组。第一次若不平，轻球在较轻的一盘；若平，轻球在桌上。再从那组拿两球比较，较轻的就是，平衡时桌上的第三球就是。'),
      question('weighing-eight', '8 个球第一次怎么分？', '8 个球里有 1 个较轻。只能称两次，第一次两盘各放同样多的球。哪种分法能保证第一次以后最多只剩 3 个可疑球？', [
        choose('左盘、右盘和桌上各放几个？', ['4、4、0', '2、2、4', '3、3、2'], 2, '可能要保留较轻的一组，也可能要保留桌上那组。看看三组里最多有几个。'),
      ], '分成 3、3、2。天平不平，保留轻的一盘共 3 个；平衡，保留桌上的 2 个。剩下最多 3 个，一次就能找出。'),
      question('weighing-six-balanced', '6 个球，平衡后称哪两个？', '6 个球中有 1 个较轻。第一次左、右盘各放 2 球，桌上还剩 2 球。天平平衡。', [
        choose('第二次称哪两个球？', ['左盘的两个', '桌上的两个', '右盘的两个'], 1, '两盘平衡，盘上的四个球排除。'),
        choose('把选中的两个分别放进两盘，哪盘的球是轻球？', ['较轻的一盘', '较重的一盘'], 0, '可疑球比正常球轻。'),
      ], '两盘一样重，轻球在桌上。桌上两球各放一盘，较轻的一盘就是。'),
      question('weighing-lighter-set', '剩 3 个球，天平平衡说明什么？', '第一次称过后发现 A、B、C 三球中正好有 1 个较轻。再把 A 和 B 放在天平两盘，天平平衡。', [
        choose('轻球是哪一个？', ['B', 'C', 'A'], 1, '如果 A 或 B 较轻，天平就不会平衡。'),
      ], 'A 和 B 同样重，两个都排除，所以 C 是轻球。'),
    ]),
    group('stones', '轮流拿石子', [
      stones('stones-seven', 7, 2), stones('stones-eight', 8, 2),
      stones('stones-ten', 10, 2), stones('stones-eleven', 11, 3),
    ]),
    group('cake', '直线切蛋糕', [cake('cake-three', 3), cake('cake-two', 2), cake('cake-four', 4), cake('cake-five', 5)]),
    group('flags', '周期重合', [flags('flags-thirty', 30, 3, 4), flags('flags-twenty', 20, 2, 3), flags('flags-twenty-five', 25, 2, 4), flags('flags-forty', 40, 4, 6)]),
    group('queue', '最优排队', [queue('queue-clinic', '诊室', 2, 5, 8), queue('queue-library', '图书馆', 1, 4, 6), queue('queue-shop', '商店', 2, 3, 7), queue('queue-bank', '银行', 3, 4, 9)]),
    group('animals', '鸡兔同笼', [animals('animals-ten', 10, 28), animals('animals-eight', 8, 22), animals('animals-twelve', 12, 34), animals('animals-dogs-ducks', 9, 26, '鸭', '狗')]),
    group('age', '年龄差不变', [age('age-father', 36, 8, 3), age('age-double', 26, 10, 2), age('age-triple', 30, 6, 3), age('age-fourfold', 35, 5, 4)]),
    group('climb', '爬升与下滑', [climb('climb-ten', 10, 4, 2), climb('climb-twelve', 12, 5, 3), climb('climb-fifteen', 15, 6, 2), climb('climb-eleven', 11, 5, 2)]),
    group('spacing', '间隔与端点', [spacing('spacing-seven', 7, 5), spacing('spacing-six', 6, 4), spacing('spacing-nine', 9, 3), spacing('spacing-count-trees', 8, 4, true)]),
    group('balance', '转移后一样多', [balance('balance-candies', 24, 12, '糖果', '颗'), balance('balance-stickers', 18, 10, '贴纸', '张'), balance('balance-marbles', 28, 14, '玻璃珠', '颗'), balance('balance-beads', 26, 16, '彩珠', '颗')]),
    group('sum-gap', '已知和与差', [sumAndGap('sum-gap-candies', 48, 6, '糖果', '颗'), sumAndGap('sum-gap-shells', 30, 8, '贝壳', '个'), sumAndGap('sum-gap-pencils', 42, 12, '铅笔', '支'), sumAndGap('sum-gap-cards', 35, 7, '号码牌', '张')]),
    group('linked', '多条件数量关系', [linked('linked-cards', 8, 3, 6, '卡片'), linked('linked-stickers', 6, 2, 3, '贴纸'), linked('linked-bookmarks', 5, 3, 4, '书签', '多'), linked('linked-postcards', 7, 4, 8, '明信片')]),
  ];

  const oneChoice = (id, title, prompt, ask, options, answer, hint, explanation) =>
    question(id, title, prompt, [choose(ask, options, answer, hint)], explanation);
  const oneNumber = (id, title, prompt, ask, expression, answer, hint, explanation) =>
    question(id, title, prompt, [step(ask, expression, [answer], hint)], explanation);

  function undoMoves(id, title, item, extras, remaining) {
    let count = remaining;
    const chain = [remaining];
    const steps = [...extras].reverse().map((extra, index) => {
      const after = count;
      count = (count + extra) * 2;
      chain.push(count);
      return step(`倒推第 ${extras.length - index} 次拿之前有多少个。`, `（${after}＋${extra}）×2＝□（个）`, [count],
        `先加回多拿的 ${extra} 个，这时正好是拿之前的一半，所以再加倍。`);
    });
    return question(id, title, `盒里有一些${item}。每次都拿走当时的一半，再多拿一些。第 1 次到第 ${extras.length} 次分别多拿 ${extras.join('、')} 个，最后剩 ${remaining} 个。原来有多少个？`, steps,
      `从最后一次往前算，每次先加回多拿的，再加倍。${chain.join(' → ')}，所以原来有 ${count} 个。`,
      { rounds: extras.length, count: remaining, ...Object.fromEntries(extras.map((extra, index) => [`extra${index + 1}`, extra])) });
  }

  function countTrees(id, title, length, gap, edges, rule) {
    const intervals = length / gap;
    const trees = intervals + edges - 1;
    return question(id, title, `一条 ${length} 米长的直路，每隔 ${gap} 米留一个栽树的位置。${rule}要栽几棵？`, [
      step('这条路一共有几个间隔？', `${length}÷${gap}＝□（个）`, [intervals], '先按间隔长度把全长分成相等的几段。'),
      step('根据两端的要求，数实际栽树的位置。', '要栽 □ 棵', [trees], '可以先想象两端都栽，再把题目规定不栽的端点去掉。'),
    ], `全路有 ${intervals} 个间隔。两头都算时有 ${intervals + 1} 个位置，按要求去掉 ${2 - edges} 个端点，剩 ${trees} 棵。`,
    { known: 1, number: length, gap, ends: edges });
  }

  function equalAfter(id, title, more, less, targetGap) {
    const difference = more - less;
    const move = (difference - targetGap) / 2;
    return question(id, title, `姐姐有 ${more} 张贴纸，弟弟有 ${less} 张。姐姐给弟弟一些，之后姐姐比弟弟多 ${targetGap} 张。姐姐给了几张？`, [
      step('先算原来的差要缩小多少张。', `${difference}－${targetGap}＝□（张）`, [difference - targetGap], `原来相差 ${difference} 张，给完还差 ${targetGap} 张。`),
      step('每送一张，差就缩小 2 张。送了几张？', `${difference - targetGap}÷2＝□（张）`, [move], '姐姐少 1 张，弟弟同时多 1 张，差就少 2 张。'),
    ], `送完姐姐有 ${more - move} 张，弟弟有 ${less + move} 张，正好相差 ${targetGap} 张，所以送了 ${move} 张。`,
    { more, less, targetGap, unit: '张', giver: '姐姐' });
  }

  const additions = {
    reverse: [
      reverse('reverse-peaches', '篮里原来有几个桃子？', '桃子', 1, 5),
      reverse('reverse-eggs', '鸡蛋拿了两次，只剩 1 个', '鸡蛋', 2, 1),
      undoMoves('reverse-different-extras', '两次多拿的玻璃珠不一样多', '玻璃珠', [1, 3], 4),
      undoMoves('reverse-three-draws', '拿了 3 次，棋子原来有几颗？', '棋子', [1, 1, 1], 2),
      undoMoves('reverse-three-extras', '从最后 1 块橡皮倒着算', '橡皮', [2, 1, 3], 1),
      question('reverse-extra-before-half', '乒乓球先拿 2 个，再拿一半', '盒里有一些乒乓球。先拿出 2 个，再拿走剩下的一半，最后还有 5 个。原来有多少个？', [
        step('先还原「拿走一半」这一步。', '5×2＝□（个）', [10], '最后剩的 5 个是拿走一半之前数量的一半。'),
        step('再找回最先拿出去的 2 个。', '10＋2＝□（个）', [12], '最先拿走的 2 个是在还原出 10 个之前发生的。'),
      ], '按相反的顺序倒推：先把 5 加倍得到 10，再加 2 得 12。'),
      oneChoice('reverse-check-order', '倒推时先加 2 还是先加倍？', '小乐拿走一半苹果，又多拿 2 个，最后剩 6 个。小乐想倒推原来的数量。',
        '该先做哪一步？', ['先把 6 加倍，再加 2', '先把 2 加回去，再把结果加倍', '先把 6 减 2，再加倍'], 1,
        '倒推先撤销最后做的操作。最后做的是又多拿 2 个。', '先得 6＋2＝8，这是原来的一半，所以原来是 16 个。'),
    ],
    rectangles: [
      rectangles('rectangles-two-square', 2, 2), rectangles('rectangles-three-five', 3, 5),
      rectangles('rectangles-four-square', 4, 4), rectangles('rectangles-four-five', 4, 5),
      { ...oneNumber('rectangles-one-five', '一排 5 格有几个长方形？', '一个方格图只有 1 行 5 列。沿格线围成的长方形有几个？正方形也算。',
        '按宽度分类后把个数加起来。', '5＋4＋3＋2＋1＝□（个）', 15,
        '宽 1 格有 5 个，宽 2 格有 4 个，继续数到宽 5 格。', '高度只能是 1 格。按宽度分类，得 5＋4＋3＋2＋1＝15 个。'), grid: { rows: 1, columns: 5 } },
      { ...question('rectangles-only-squares', '3×4 方格里有几个正方形？', '一个方格图有 3 行 4 列。沿格线能围出多少个正方形？', [
        step('边长为 1 格、2 格、3 格的正方形各有几个？', '边长 1 格：□ 个；2 格：□ 个；3 格：□ 个', [12, 6, 2],
          '固定大小后数左上角可以放在哪里。2 格正方形的左上角可以放在前 2 行、前 3 列。'),
        step('把不同大小的个数加起来。', '12＋6＋2＝□（个）', [20], '同一个正方形只有一种边长，这三类不会重复。'),
      ], '边长 1 格有 12 个，边长 2 格有 2×3＝6 个，边长 3 格有 1×2＝2 个，共 20 个。'), grid: { rows: 3, columns: 4 } },
      { ...oneNumber('rectangles-wide-two', '宽 2 格、高 3 格的长方形有几个？', '一个方格图有 4 行 5 列。只数宽 2 格、高 3 格的长方形，有多少个？',
        '用左上角能放的位置数来算。', '共有 □ 个', 8, '从左到右有 4 个起点，从上到下有 2 个起点。', '每行有 4 种放法，一共能放在 2 行，所以有 4×2＝8 个。'), grid: { rows: 4, columns: 5 } },
    ],
    labels: [
      oneChoice('labels-opposite-ambiguous', '橘子标签的盒里摸到了苹果', `${fruitPremise}从贴「橘子」的盒里摸到一个苹果。`,
        '凭这次抽取能确定三盒吗？', ['不能，摸的盒子可能全是苹果，也可能是混合', '能，摸的盒子一定全是苹果', '能，摸的盒子一定是混合'], 0,
        '看看哪些盒子都可能拿出苹果，再删去原标签所说的那一种。', '全是苹果与混合都可以摸到苹果，两种盘面都能让三个标签贴错。'),
      oneChoice('labels-same-apple', '苹果标签的盒里也摸到了苹果', `${fruitPremise}从贴「苹果」的盒里摸到一个苹果。`,
        '这盒实际装什么？', fruitTypes, 2, '摸到苹果就不可能是全橘子。标签写苹果又一定是错的。', '只剩混合。剩下全苹果与全橘子，贴橘子的那盒全是苹果，贴混合的那盒全是橘子。'),
      oneChoice('labels-same-orange', '摸到橘子，苹果标签那盒装什么？', `${fruitPremise}从贴「橘子」的盒里摸到一个橘子。`,
        '贴「苹果」的盒里装什么？', fruitTypes, 1, '先确定摸过的盒子只能是混合，再看贴苹果的盒子还能是什么。', '摸过的盒子是混合。贴苹果的盒子不能是全苹果，所以它全是橘子。'),
      oneChoice('labels-pencils', '从哪一筒摸铅笔最有用？', '三个笔筒一个全是红铅笔，一个全是蓝铅笔，一个两色都有。「红」「蓝」「两色」三个标签全部贴错。选一个笔筒摸一支。',
        '从哪个笔筒摸可以保证确定全部？', ['贴「红」的', '贴「两色」的', '贴「蓝」的'], 1,
        '先找出内容一定只有一种颜色的笔筒。', '贴两色标签的笔筒只可能有一种颜色，摸一次就能确定，再排除另外两个错误标签。'),
      oneChoice('labels-bags', '贴着「红糖」的袋里装什么？', '三袋糖分别全是白糖、全是红糖、两种都有。三个标签都贴错了。从贴「两种都有」的袋里摸出一块白糖。',
        '贴「红糖」的袋子实际装什么？', ['全是红糖', '全是白糖', '白糖红糖都有'], 2,
        '摸过的袋子全是白糖。贴红糖的袋子也贴错了。', '贴红糖的袋子只能装混合糖。贴白糖的袋子全是红糖。'),
      oneChoice('labels-only-one-mixed', '还没摸，哪盒已经能排除混合？', fruitPremise,
        '还没摸水果，哪个盒子一定只有一种水果？', ['贴「混合」的', '贴「苹果」的', '贴「橘子」的'], 0,
        '每张标签都错。哪个标签一错，就排除了混合？', '只有贴混合标签的盒子一定不是混合，另外两盒都有可能是混合。'),
      oneChoice('labels-extra-clue', '知道了哪盒是混合，另外两盒呢？', `${fruitPremise}小文还知道，贴「橘子」的盒里两种水果都有。`,
        '这时贴「混合」的盒里装什么？', fruitTypes, 0,
        '混合已被确定。剩下两盒中，贴苹果的盒子不能装全苹果。', '贴苹果的盒子全是橘子，剩下贴混合的盒子只能全是苹果。'),
    ],
    weighing: [
      oneChoice('weighing-three', '左盘较轻，哪个是轻球？', '三个球中有一个较轻，其余同样重。把甲和乙各放一盘，发现左盘的甲较轻。',
        '哪一个球较轻？', ['乙', '甲', '丙'], 1, '天平较轻的一盘有异常球。', '甲所在的盘更轻，所以甲就是要找的球。'),
      oneChoice('weighing-five-balanced', '5 个球怎么分，平衡就能找到？', '五个球中有一个较轻，其余同样重。两盘必须放同样多的球。',
        '怎样放，天平一平衡就能直接找出轻球？', ['两盘各放 1 个', '五个全上天平', '两盘各放 2 个'], 2,
        '如果两边平衡，轻球只能在桌上。怎样让桌上只剩一个？', '两盘各放 2 个，平衡时桌上只剩 1 个球，它一定较轻。'),
      oneChoice('weighing-seven-balanced', '7 个球怎么分，平衡就能找到？', '七个球中有一个较轻，其余同样重。称一次要让两盘都放同样多的球。',
        '哪种分组能在平衡时立刻认出轻球？', ['3、3、1', '2、2、3', '1、1、5'], 0,
        '两盘平衡时只看桌上的球。桌上有几个才能立刻知道？', '把七个球分成 3、3、1。平衡时，桌上唯一的球就是轻球。'),
      oneChoice('weighing-four-candidates', '4 个球，平衡后该称谁？', '四个球中有一个较轻，其余同样重。第一次用一球对一球，结果平衡。',
        '下一次怎么称？', ['再称刚才的两个', '称没上秤的两个，每盘一个', '把没上秤的两个放同一盘'], 1,
        '第一轮平衡，已经排除刚才称的两个球。', '没称过的两球中正好有一个较轻，各放一盘即可比较。'),
      oneChoice('weighing-six-max', '6 个球怎么分，待查的球最少？', '六个球有一个较轻，其余同样重。第一次左盘和右盘必须放同样多的球。',
        '哪种分法能让第一次后剩下的候选最少，且候选最多只有两个？', ['3、3、0', '1、1、4', '2、2、2'], 2,
        '比较每种分法中最大的一组。轻球有可能在任一组。', '分成 2、2、2 时不管天平怎样，待查组都只有两个球。'),
      oneChoice('weighing-nine-tilted', '9 个球，右盘轻了该去哪组找？', '九个球中有一个较轻，其余同样重。三球放左盘，三球放右盘，另三球放桌上。右盘较轻。',
        '下一次应从哪组里挑球称？', ['桌上那组', '右盘那组', '左盘那组'], 1,
        '两盘球数相同，较轻的一组里有不一样的球。', '轻球在右盘的三球中。任选两球各放一盘就能在下一次找到它。'),
      oneNumber('weighing-twenty-seven', '27 个球，第一次每盘放几个？', '27 个球中有一个较轻，其余同样重。第一次想把待查范围缩小到最多 9 个。',
        '第一次天平两盘各放几个球？', '每盘放 □ 个', 9,
        '天平有三种结果。把球尽量平均分给左盘、右盘和桌面。', '把 27 球分成三组，每组 9 个。第一次后只用在一组里继续找。'),
    ],
    stones: [
      stones('stones-five', 5, 2), stones('stones-thirteen', 13, 2), stones('stones-fourteen', 14, 3), stones('stones-seventeen', 17, 4),
      oneChoice('stones-six-no-win', '只有 6 颗石子，谁能保证赢？', '有 6 颗石子，每次只能拿 1 或 2 颗，拿到最后一颗的人赢。',
        '谁能保证自己获胜？', ['先手先拿 1 颗就能赢', '先手先拿 2 颗就能赢', '后手可以保证赢'], 2,
        '看看后手能不能每次把先手这一轮拿的数补成 3。', '后手把每轮合拿的颗数补成 3。6 可以分成两组 3，后手会拿到最后一颗。'),
      oneNumber('stones-reply-two', '对手拿了 2 颗，我该拿几颗？', '每次可以拿 1 到 3 颗，拿最后一颗的人赢。你上次拿完后剩 8 颗。对手接着拿 2 颗。',
        '你这次拿几颗，才能把剩下的数保持为 4 的倍数？', '我拿 □ 颗', 2,
        '你和对手这一轮一共应该拿掉 4 颗。', '对手拿 2 颗，你也拿 2 颗，8－2－2＝4。'),
      oneNumber('stones-last-four', '剩 4 颗石子，第一把拿几颗？', '有 4 颗石子，轮到你拿。每次可拿 1 或 2 颗，拿到最后一颗的人赢。',
        '要先拿几颗，才能保证赢？', '先拿 □ 颗', 1,
        '把能让你和对手合拿 3 颗的局面留到下一轮。', '先拿 1 颗，剩 3 颗。对手拿 1 颗你拿 2 颗，对手拿 2 颗你拿 1 颗。'),
    ],
    cake: [
      cake('cake-six', 6), cake('cake-seven', 7),
      oneNumber('cake-parallel-four', '平行切 4 刀会分成几块？', '方形蛋糕沿平行的直线切 4 刀，每刀都划过整块蛋糕，不移动蛋糕。',
        '切完有几块？', '共有 □ 块', 5, '平行的切线不相交，每一刀只多分出一块。', '起初是 1 块，4 刀各多 1 块，所以是 5 块。'),
      oneNumber('cake-single-intersection', '三刀都经过蛋糕中心', '一个方形蛋糕切三刀，三条切线方向各不相同，都经过蛋糕中心。',
        '一共切成几块？', '共有 □ 块', 6, '前两刀得 4 块。第三刀与前面两刀只在同一个点相交。', '第三刀只被切成两段，穿过两块，所以由 4 块变为 6 块。'),
      oneNumber('cake-parallel-third', '第 3 刀只交到一条旧切线', '前两刀相交，把蛋糕切成 4 块。第三刀和其中一刀平行，只在蛋糕内部与另一刀相交一次。',
        '第三刀切完一共几块？', '共有 □ 块', 6, '一个交点把第三刀分成两段。', '第三刀穿过两块，把每块再分成两块，总数增加 2，所以共有 6 块。'),
      oneNumber('cake-from-eleven', '切出 11 块最少要几刀？', '不移动蛋糕，每次只切一条直线。想把方形蛋糕切成 11 块。',
        '最少要几刀？', '最少 □ 刀', 4, '按 1、2、3、4 块的顺序逐刀增加，看看哪一步达到 11。', '三刀最多 7 块。第四刀可再增加 4 块，刚好 11 块。'),
      oneChoice('cake-best-fourth', '怎么让第 4 刀多切出 4 块？', '三条不同方向的切线已把蛋糕切成七块。现在要切第四刀。',
        '第四刀怎样才能多分出四块？', ['和三条旧切线都在同一点相交', '在蛋糕里与三条旧切线分别有三个不同交点', '沿着原来的一刀再切'], 1,
        '三处不同的交点才能把新切线分成四段。', '第四刀每穿过一块就增加一块。三个不同交点产生四段，因此多分四块。'),
    ],
    flags: [
      flags('flags-nineteen', 19, 2, 5), flags('flags-thirty-two', 32, 3, 5), flags('flags-fifty', 50, 4, 7), flags('flags-twenty-four', 24, 3, 6),
      oneNumber('flags-different-start', '发旗起点不同，第一次在哪儿碰上？', '第 1、4、7……号得到红旗，第 2、6、10……号得到黄旗。两组分别按原来的步长继续发。',
        '第一次领到两种旗的是第几号？', '第一次重合是第 □ 号', 10,
        '红旗每次加 3，黄旗每次加 4。继续往后写，找两边第一次相同的号。', '红旗号码从 1、4、7 到 10，黄旗号码从 2、6 到 10，第一次都数到第 10 号。'),
      oneNumber('flags-exact-end', '第三次再同时发旗是在第几人？', '两种旗从第 1 人开始发。红旗每次向后数 4 人，黄旗每次向后数 6 人。第 1 人之后，第三个同时拿到两种旗的人排第几？',
        '找出第 1 人之后的第三个重合位置。', '第 □ 人', 37,
        '从第 1 人起，每向后走 12 个位置就再重合一次。', '第 1 人之后依次是第 13、25、37 人，第三个是第 37 人。'),
      oneChoice('flags-no-overlap', '按单双号发旗，有人能领两种吗？', '第 1、3、5……号领红旗，第 2、4、6……号领黄旗。',
        '继续按这个规律发，有人会同时领到两种旗吗？', ['有，第 6 人两种都领', '有，从第 7 人开始', '没有'], 2,
        '红旗号码都分不成两个一样多的整数份，黄旗号码都可以。', '红旗只发给奇数号，黄旗只发给偶数号，任何编号都不可能同时是奇数和偶数。'),
    ],
    queue: [
      queue('queue-post-office', '邮局', 2, 4, 7), queue('queue-checkout', '超市', 3, 5, 10), queue('queue-workshop', '修理店', 1, 3, 8),
      question('queue-two-speeds', '办 2 分钟和 6 分钟，谁先办？', '小岚办手续需要 6 分钟，小宇需要 2 分钟。窗口一次只能服务一人。', [
        choose('谁先办理，两个孩子合计等得最少？', ['小岚先办', '两种次序一样', '小宇先办'], 2, '一个人先办理时，只有后面的人要等。'),
        step('这时两个人共等多少分钟？', '合计 □ 分钟', [2], '小宇先办不等待，小岚只等小宇的 2 分钟。'),
      ], '小宇先办，总等待 2 分钟。小岚先办，小宇就要等 6 分钟。'),
      oneNumber('queue-four-visitors', '4 个人排好队，一共等多久？', '四人办事分别需要 1、2、4、5 分钟。一次服务一人，把用时短的排在前面。等待时间不包括自己的办理时间。',
        '四人的总等待时间是多少分钟？', '合计 □ 分钟', 11,
        '第一个不等，后面三人分别等前面所有人的办理时间。', '按 1、2、4、5 排，分别等 0、1、3、7 分钟，合计 11 分钟。'),
      oneChoice('queue-tied-times', '用时相同的两个人换位置', '甲需要 2 分钟，乙也需要 2 分钟，丙需要 5 分钟。一次服务一人。原来按甲、乙、丙服务。',
        '只交换甲和乙，三人的总等待时间怎样变化？', ['总等待多 2 分钟', '总等待不变', '总等待少 2 分钟'], 1,
        '交换前后前两人办理时间一样，分别算第 2 人和第 3 人各等多久。', '交换前后，两种次序的等待都是 0、2、4 分钟，合计都是 6 分钟。'),
      oneNumber('queue-cost-of-swap', '换一下前两个人会多等多久？', '三个人分别要办理 2、4、7 分钟。两种排法是按 2、4、7 和按 4、2、7 办理。等待不包括自己的办理时间。',
        '第二种排法比第一种总共多等多少分钟？', '多等 □ 分钟', 2,
        '两种排法的最后一人等待时间一样，只比较第二个人等多久。', '最后一人都等 6 分钟。第二人分别等 2 和 4 分钟，所以第二种总共多等 2 分钟。'),
    ],
    animals: [
      animals('animals-seven', 7, 18), animals('animals-eleven', 11, 30), animals('animals-fourteen', 14, 40), animals('animals-chickens-goats', 12, 38, '鸡', '羊'),
      question('animals-count-wheels', '22 个轮子，两轮车和三轮车各几辆？', '院子里有两轮车和三轮车共 9 辆。车轮一共 22 个。两种车各有几辆？', [
        step('先按 9 辆两轮车算，一共有几个车轮？', '9×2＝□（个）', [18], '每辆两轮车有 2 个车轮。'),
        step('换成三轮车时每辆多 1 个车轮。三轮车有几辆？', '22－18＝□（辆）', [4], '多出来的车轮一个对应一辆三轮车。'),
        step('再求两轮车有几辆。', '9－4＝□（辆）', [5], '总车数去掉三轮车数。'),
      ], '假设全是两轮车，共 18 个轮子。多出来的 4 个轮子来自 4 辆三轮车，另外 5 辆是两轮车。'),
      question('animals-assume-rabbits', '先当成 8 只兔，要把几只换成鸡？', '鸡和兔共 8 只，有 24 条腿。试试先假设 8 只全是兔，再把一些兔换成鸡。', [
        step('8 只都是兔时会有多少条腿？', '8×4＝□（条）', [32], '兔每只有 4 条腿。'),
        step('换成一只鸡少 2 条腿，要换几只？', '（32－24）÷2＝□（只）', [4], '多算的 8 条腿，每换一次可以去掉 2 条。'),
      ], '从假设的 32 条腿减到 24 条腿，需要把 4 只兔换成鸡，所以鸡和兔各 4 只。'),
      oneChoice('animals-impossible-legs', '鸡和兔的腿加起来可能是 15 条吗？', '有人数了 6 只鸡和兔，说一共有 15 条腿，每一只的腿都完整。',
        '他的腿数可能数对吗？', ['可能，有 3 只鸡', '不可能，每只动物都有偶数条腿', '可能，兔比鸡多'], 1,
        '每只动物的腿都可以两条两条配对。', '鸡有 2 条腿，兔有 4 条腿，合起来只能是偶数。15 是奇数，所以数错了。'),
    ],
    age: [
      age('age-twice-twenty-eight', 28, 8, 2), age('age-three-forty-two', 42, 10, 3), age('age-four-forty-six', 46, 7, 4), age('age-three-thirty-eight', 38, 10, 3),
      question('age-past-four', '几年前爸爸的年龄是小雨的 4 倍？', '今年爸爸 38 岁，小雨 14 岁。几年前爸爸的年龄是小雨的 4 倍？', [
        step('两人一直相差几岁？', '38－14＝□（岁）', [24], '两人每年都长 1 岁，年龄差始终不变。'),
        step('相差 3 份，那年小雨几岁？', '24÷3＝□（岁）', [8], '爸爸有 4 份，小雨有 1 份，相差 3 份。'),
        step('从那年到现在经过几年？', '14－8＝□（年）', [6], '小雨是从 8 岁长到 14 岁的。'),
      ], '年龄差一直是 24 岁。4 倍时小雨 8 岁，爸爸 32 岁，是 6 年前。'),
      question('age-same-time', '再过 3 年，两人一共几岁？', '弟弟现在 6 岁，哥哥现在 10 岁。再过 3 年，两人的年龄一共几岁？', [
        step('现在两人的年龄加起来是多少？', '6＋10＝□（岁）', [16], '先把现在的年龄相加。'),
        step('再过 3 年，每个人都长 3 岁。年龄总和是多少？', '16＋3＋3＝□（岁）', [22], '两个人各增加 3 岁。'),
      ], '两人都长 3 岁，年龄总和加 6，变成 22 岁，仍相差 4 岁。'),
      oneNumber('age-known-gap', '两人差 27 岁，小安那时几岁？', '爸爸和小安一直相差 27 岁。某一年，爸爸的年龄是小安的 4 倍。',
        '那一年小安几岁？', '27÷3＝□（岁）', 9,
        '小安的年龄算 1 份，爸爸的年龄算 4 份。差的 27 岁是 3 份。', '27 岁正好是 3 份，一份 9 岁，所以那一年小安 9 岁。'),
    ],
    climb: [
      climb('climb-eight', 8, 3, 1), climb('climb-seventeen', 17, 6, 3), climb('climb-fourteen', 14, 5, 1), climb('climb-nine', 9, 5, 4),
      oneNumber('climb-first-day', '猴子哪天能爬上 6 米高的杆？', '杆高 6 米。猴子每天白天最多爬 6 米，夜里会滑下 2 米。白天到顶就下杆。',
        '它在第几天到顶？', '第 □ 天', 1, '白天只要到顶，当天晚上就不再滑。', '第一次白天爬到 6 米就到顶，因此是第 1 天。'),
      oneNumber('climb-second-dawn', '第二天一早，猴子在多高处？', '杆高 12 米。猴子第一天白天爬 5 米，第一晚滑下 2 米。',
        '第二天早晨开始爬时，已经在离地多高的位置？', '5－2＝□（米）', 3, '第二天早晨是第一次下滑之后。', '先到 5 米，再下滑 2 米，第二天早晨在 3 米处。'),
      question('climb-height-at-noon', '第三天白天爬完，猴子有多高？', '一根杆高 20 米。猴子白天爬 6 米，晚上滑下 2 米。求第 3 天白天爬完时的高度。', [
        step('第 3 天早晨前，经历了两个完整的一天一夜，已经离地多高？', '（6－2）×2＝□（米）', [8], '前两天都没到顶，每天一共升高 4 米。'),
        step('再算第 3 天白天爬完时的高度。', '8＋6＝□（米）', [14], '题目问的是白天爬完，晚上还没下滑。'),
      ], '两个完整的一天一夜共升高 8 米，再爬一个白天到 14 米。'),
    ],
    spacing: [
      spacing('spacing-five', 5, 6), spacing('spacing-eleven', 11, 2), spacing('spacing-forty', 9, 5, true),
      countTrees('spacing-one-end', '20 米的路，只有一端栽树', 20, 4, 1, '起点栽树，另一端不栽。'),
      countTrees('spacing-neither-end', '24 米的路，两端都不栽', 24, 4, 0, '两个端点都不栽。'),
      oneNumber('spacing-circle', '绕 30 米一圈能栽几棵？', '一圈小路长 30 米。每隔 5 米栽一棵树，沿路绕一圈，回到同一棵起点树。',
        '一共栽几棵？', '30÷5＝□（棵）', 6, '最后回到起点时，不会再多出一棵树。', '一圈有 6 个间隔。每段从一棵树出发，走完最后一段回到起点，所以共 6 棵。'),
      oneNumber('spacing-know-place', '从第 1 根旗杆走到第 5 根有多远？', '路旁从第一根旗杆起，每隔 3 米有下一根旗杆。',
        '从第 1 根走到第 5 根，共走几米？', '共走 □ 米', 12, '从第 1 根到第 5 根，要走过几个间隔？', '走过 5－1＝4 个间隔，每个间隔 3 米，一共走 12 米。'),
    ],
    balance: [
      balance('balance-books', 20, 8, '故事书', '本'), balance('balance-postcards', 32, 18, '明信片', '张'), balance('balance-crayons', 14, 6, '蜡笔', '支'),
      equalAfter('balance-keep-two', '送完贴纸还差 2 张', 17, 7, 2), equalAfter('balance-keep-four', '送完贴纸还差 4 张', 28, 12, 4),
      oneNumber('balance-before-gap', '给了 5 颗糖，原来差几颗？', '哥哥给弟弟 5 颗糖后，两人一样多。',
        '原来哥哥比弟弟多几颗？', '5×2＝□（颗）', 10, '哥哥原来比现在多 5 颗，弟弟原来比现在少 5 颗。', '把给出的糖还回哥哥手中，哥哥多 5 颗，弟弟少 5 颗，所以原来相差 10 颗。'),
      question('balance-known-total', '倒了 3 颗珠子，甲盒原来有几颗？', '两盒珠子一共 32 颗。甲盒拿 3 颗放入乙盒后，两盒一样多。', [
        step('调整后每盒有几颗？', '32÷2＝□（颗）', [16], '珠子只在两盒间移动，总数一直是 32。'),
        step('调整前甲盒有几颗？', '16＋3＝□（颗）', [19], '甲盒原来多放了后来拿走的 3 颗。'),
      ], '调整后每盒 16 颗。原来甲盒有 19 颗，乙盒有 13 颗。'),
    ],
    'sum-gap': [
      sumAndGap('sum-gap-twenty-six', 26, 4, '玻璃珠', '颗'), sumAndGap('sum-gap-fifty', 50, 14, '积分卡', '张'),
      sumAndGap('sum-gap-odd', 33, 5, '小旗', '面'), sumAndGap('sum-gap-forty-four', 44, 8, '积木', '块'),
      question('sum-gap-increase-average', '36 支笔，先平分再调一调', '甲、乙共有 36 支笔，甲比乙多 8 支。可以把 36 先平均分，再调整。', [
        step('如果两人一样多，每人几支？', '36÷2＝□（支）', [18], '拿总数除以 2。'),
        step('让甲比乙多 8 支。要从乙的平均份转给甲几支？', '8÷2＝□（支）', [4], '从乙拿 1 支给甲，两人的差增加 2 支。'),
        step('算出甲实际有几支笔。', '18＋4＝□（支）', [22], '把从乙那边调来的 4 支加给甲。'),
      ], '以平均的 18 支为起点，甲加 4 支，乙减 4 支。甲有 22 支，乙有 14 支。'),
      question('sum-gap-extra-to-less', '捡到新贝壳之前各有几个？', '小清原来比小灵多 6 个贝壳。小灵又捡到 4 个，两人这时共有 38 个。两人原来各有几个？', [
        step('去掉新捡的 4 个，两人原来一共有几个？', '38－4＝□（个）', [34], '38 是小灵捡完之后的总数。'),
        step('小灵原来有几个？', '（34－6）÷2＝□（个）', [14], '减去小清多出来的 6 个，剩下两份一样多。'),
        step('小清原来有几个？', '14＋6＝□（个）', [20], '小清原来比小灵多 6 个。'),
      ], '原来共有 34 个，相差 6 个，小清 20 个，小灵 14 个。'),
      oneChoice('sum-gap-check-pair', '25 片拼图相差 7 片，哪组对？', '两盒拼图片共有 25 片，甲盒比乙盒多 7 片。',
        '哪一组同时满足总数和差？', ['甲 18 片，乙 7 片', '甲 14 片，乙 11 片', '甲 16 片，乙 9 片'], 2,
        '三个选项的总数相同，还要检查相差几片。', '16＋9＝25，16－9＝7，两条条件都成立。'),
    ],
    linked: [
      linked('linked-cards-two-groups', 9, 2, 4, '卡片'), linked('linked-photos', 4, 4, 3, '照片', '多'),
      linked('linked-ticket-cards', 6, 3, 5, '游戏卡'), linked('linked-paper', 8, 2, 7, '彩纸', '多'),
      question('linked-start-from-middle', '小明有 18 张画片，三人一共几张？', '小明有 18 张画片，是小红的 3 倍。小刚比小红多 4 张。三人一共有几张？', [
        step('先求小红有几张。', '18÷3＝□（张）', [6], '18 等于 3 个小红的数量，取其中 1 份。'),
        step('再求小刚有几张。', '6＋4＝□（张）', [10], '小刚和小红比较。'),
        step('三个人的画片一共几张？', '18＋6＋10＝□（张）', [34], '把已知的和刚求出的两个人一起加。'),
      ], '小红 6 张，小刚 10 张，小明 18 张，合计 34 张。'),
      question('linked-compare-two', '小夏比小晴多几张邮票？', '小晴有 7 张邮票。小冬的是小晴的 3 倍，小夏比小冬少 5 张。小夏比小晴多几张？', [
        step('先算小冬有几张。', '7×3＝□（张）', [21], '小冬有 3 个 7 张。'),
        step('再算小夏有几张。', '21－5＝□（张）', [16], '小夏比小冬少 5 张。'),
        step('比较小夏和小晴。', '16－7＝□（张）', [9], '用小夏的数量减去小晴的数量。'),
      ], '小冬 21 张，小夏 16 张，小夏比 7 张的小晴多 9 张。'),
      question('linked-fold-after-change', '小乐比小安多几张贴纸？', '小安有 5 张贴纸。小文比小安多 3 张。小乐的贴纸是小文的 2 倍。', [
        step('算小文有几张。', '5＋3＝□（张）', [8], '小文比小安多 3 张。'),
        step('算小乐有几张。', '8×2＝□（张）', [16], '小乐和小文比较，是小文的 2 倍。'),
        step('小乐比小安多几张？', '16－5＝□（张）', [11], '把小乐的数量和起点小安的数量比较。'),
      ], '先求小文 8 张，再求小乐 16 张，小乐比小安多 11 张。'),
    ],
  };

  const previousGroups = initialGroups.map(group => ({ ...group, questions: [...group.questions, ...additions[group.id]] }));
  // 变式换用表内除法。旧题仍按原 ID 和原分步答案恢复。
  const revise = (id, build, ...args) => [id, build(`${id}-table`, ...args)];
  const replacements = new Map([
    revise('age-father', age, 30, 6, 4),
    revise('age-double', age, 29, 5, 4),
    revise('age-triple', age, 25, 7, 3),
    revise('age-fourfold', age, 22, 4, 4),
    revise('age-twice-twenty-eight', age, 23, 7, 3),
    revise('age-three-forty-two', age, 34, 6, 5),
    revise('age-four-forty-six', age, 37, 5, 5),
    revise('age-three-thirty-eight', age, 41, 6, 6),
    revise('sum-gap-candies', sumAndGap, 22, 6, '糖果', '颗'),
    revise('sum-gap-shells', sumAndGap, 20, 8, '贝壳', '个'),
    revise('sum-gap-pencils', sumAndGap, 30, 12, '铅笔', '支'),
    revise('sum-gap-cards', sumAndGap, 21, 7, '号码牌', '张'),
    revise('sum-gap-twenty-six', sumAndGap, 16, 4, '玻璃珠', '颗'),
    revise('sum-gap-fifty', sumAndGap, 28, 14, '积分卡', '张'),
    revise('sum-gap-odd', sumAndGap, 19, 5, '小旗', '面'),
    revise('sum-gap-forty-four', sumAndGap, 26, 8, '积木', '块'),
    revise('balance-known-total', question, '倒了 3 颗珠子，甲盒原来有几颗？',
      '两盒珠子一共 18 颗。甲盒拿 3 颗放入乙盒后，两盒一样多。', [
        step('调整后每盒有几颗？', '18÷2＝□（颗）', [9], '珠子只在两盒间移动，总数一直是 18。'),
        step('调整前甲盒有几颗？', '9＋3＝□（颗）', [12], '甲盒原来多放了后来拿走的 3 颗。'),
      ], '调整后每盒 9 颗。原来甲盒有 12 颗，乙盒有 6 颗。'),
    revise('sum-gap-increase-average', question, '18 支笔，先平分再调一调',
      '甲、乙共有 18 支笔，甲比乙多 8 支。可以把 18 先平均分，再调整。', [
        step('如果两人一样多，每人几支？', '18÷2＝□（支）', [9], '拿总数除以 2。'),
        step('让甲比乙多 8 支。要从乙的平均份转给甲几支？', '8÷2＝□（支）', [4], '从乙拿 1 支给甲，两人的差增加 2 支。'),
        step('算出甲实际有几支笔。', '9＋4＝□（支）', [13], '把从乙那边调来的 4 支加给甲。'),
      ], '以平均的 9 支为起点，甲加 4 支，乙减 4 支。甲有 13 支，乙有 5 支。',
      { total: 18, difference: 8, unit: '支', average: true }),
    revise('sum-gap-extra-to-less', question, '捡到新贝壳之前各有几个？',
      '小清原来比小灵多 6 个贝壳。小灵又捡到 4 个，两人这时共有 26 个。两人原来各有几个？', [
        step('去掉新捡的 4 个，两人原来一共有几个？', '26－4＝□（个）', [22], '26 是小灵捡完之后的总数。'),
        step('小灵原来有几个？', '（22－6）÷2＝□（个）', [8], '减去小清多出来的 6 个，剩下两份一样多。'),
        step('小清原来有几个？', '8＋6＝□（个）', [14], '小清原来比小灵多 6 个。'),
      ], '原来共有 22 个，相差 6 个，小清 14 个，小灵 8 个。')
  ]);
  window.MathThinkingBankV1 = initialGroups;
  window.MathThinkingBankV2 = previousGroups;
  window.MathThinkingBank = previousGroups.map(group => ({ ...group, questions: window.MathPracticeConstraints.assertQuestions(group.questions.map(old => {
    const replacement = replacements.get(old.id);
    return replacement ? { ...replacement, previousId: old.id, original: old.original } : old;
  })) }));
})();
