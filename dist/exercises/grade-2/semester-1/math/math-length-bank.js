(() => {
  'use strict';

  function question(id, prompt, options, answer, explanation, diagram) {
    return {
      id,
      revision: 1,
      prompt,
      choices: options.map((text, index) => ({ id: 'ABC'[index], text })),
      answer,
      explanation,
      ...(diagram ? { diagram } : {})
    };
  }

  const groups = [
    {
      id: 'length-overlap',
      title: '搭接与重叠',
      sourceQuestionId: 'length-20261129-01',
      questions: [
        question('length-overlap-1',
          '把 4 根各长 7 厘米的小棒依次捆成一根长棒，相邻两根重叠 2 厘米。捆好后一共长多少厘米？',
          ['28 厘米', '22 厘米', '20 厘米'], 'B',
          '4 根小棒的长度相加是 4×7＝28（厘米）。相邻小棒之间有 3 处接头，每处的 2 厘米都多算了一次。28－3×2＝22（厘米）。'),
        question('length-overlap-2',
          '小雨把 5 段各长 9 厘米的纸条依次粘成一条长纸带，每个接头重叠 2 厘米。纸带长多少厘米？',
          ['37 厘米', '35 厘米', '45 厘米'], 'A',
          '5 段纸条有 4 个接头。先算 5×9＝45（厘米），再扣掉重复算的 4×2＝8（厘米），得到 45－8＝37（厘米）。'),
        question('length-overlap-3',
          '3 段各长 8 厘米的彩带依次粘在一起，两个接头重叠的长度相同。粘好后长 20 厘米。每处重叠多少厘米？',
          ['4 厘米', '1 厘米', '2 厘米'], 'C',
          '三段原来合计 3×8＝24（厘米），粘好后少了 24－20＝4（厘米）。这 4 厘米分在两个相同的接头里，4÷2＝2（厘米）。')
      ]
    },
    {
      id: 'length-ruler',
      title: '刻度尺量绳子',
      sourceQuestionId: 'length-20261129-02',
      questions: [
        question('length-ruler-1',
          '对照刻度尺，这段拉直的绳子长多少厘米？',
          ['5 厘米', '9 厘米', '4 厘米'], 'A',
          '绳子从 4 厘米刻度到 9 厘米刻度。从结束刻度减去开始刻度，9－4＝5（厘米）。',
          { rulerStart: 3, rulerEnd: 10, readings: [4, 9] }),
        question('length-ruler-2',
          '沿着绳子从上往下看，图中的绳子约长多少厘米？',
          ['13 厘米', '8 厘米', '12 厘米'], 'C',
          '沿绳子的三段分别约长 7－2＝5、7－5＝2、10－5＝5（厘米）。折回去的那一段也要加上，5＋2＋5＝12（厘米）。',
          { rulerStart: 1, rulerEnd: 11, readings: [2, 7, 5, 10] }),
        question('length-ruler-3',
          '从最上面一段的右端开始，沿着绳子量。整根绳子约长多少厘米？',
          ['5 厘米', '13 厘米', '11 厘米'], 'B',
          '绳子从 11 厘米依次经过 7 厘米、9 厘米、4 厘米，最后到 6 厘米。每段都用较大的刻度减去较小的刻度，所以全长约为 4＋2＋5＋2＝13（厘米）。',
          { rulerStart: 3, rulerEnd: 12, readings: [11, 7, 9, 4, 6] })
      ]
    },
    {
      id: 'length-sign',
      title: '读道路指示牌',
      sourceQuestionId: 'length-20261129-03',
      questions: [
        question('length-sign-1',
          '一块指示牌立在小路上，上面写着「离起点 3 米，离终点 9 米」。这条小路全长多少米？',
          ['6 米', '12 米', '9 米'], 'B',
          '从起点走 3 米到这块牌，再走 9 米到终点。两段合起来是 3＋9＝12（米）。'),
        question('length-sign-2',
          '小路全长 16 米，从起点出发每走 4 米就有一块指示牌，终点处没有牌。离终点最近的牌上应该怎么写？',
          ['离起点 4 米，离终点 12 米', '离起点 16 米，离终点 0 米', '离起点 12 米，离终点 4 米'], 'C',
          '从起点数，牌在 4 米、8 米和 12 米处。离终点最近的是 12 米处的牌，还要走 16－12＝4（米）到终点。'),
        question('length-sign-3',
          '小路上相邻两块指示牌相距 3 米。这块牌上写着「离起点 6 米，离终点 12 米」。从这儿往终点走，到前方第二块牌时，牌上应该怎么写？',
          ['离起点 12 米，离终点 6 米', '离起点 9 米，离终点 9 米', '离起点 6 米，离终点 12 米'], 'A',
          '从现在这块牌到前方第二块牌，要走两个间隔，共 2×3＝6（米）。离起点的距离增加到 6＋6＝12（米），离终点的距离减少到 12－6＝6（米）。')
      ]
    },
    {
      id: 'length-climb',
      title: '爬升与下滑',
      sourceQuestionId: 'length-20261129-04',
      questions: [
        question('length-climb-1',
          '小猴从地面爬一根 6 米高的竹竿。它每次爬 4 米，没到顶就下滑 2 米。小猴爬几次到顶？',
          ['3 次', '1 次', '2 次'], 'C',
          '第 1 次爬到 4 米，滑回 2 米处。第 2 次从 2 米处爬 4 米，刚好到 6 米处，已经到顶。'),
        question('length-climb-2',
          '小熊从地面爬一棵 10 米高的树。它每次爬 4 米，没到树顶就滑下 2 米。小熊第几次爬到树顶？',
          ['4 次', '5 次', '3 次'], 'A',
          '前三次分别爬到 4 米、6 米和 8 米，再分别滑到 2 米、4 米和 6 米。第 4 次从 6 米处再爬 4 米，正好到树顶。'),
        question('length-climb-3',
          '小猴从地面爬竹竿，每次爬 5 米，没到顶就下滑 2 米。第 3 次它刚好爬了 5 米到顶。竹竿高多少米？',
          ['9 米', '11 米', '15 米'], 'B',
          '前两次爬完又下滑，每次实际升高 5－2＝3（米）。第 3 次从 6 米处再爬 5 米就到顶，竹竿高 6＋5＝11（米）。')
      ]
    },
    {
      id: 'length-race',
      title: '赛跑中的等距位置',
      sourceQuestionId: 'length-20261129-05',
      questions: [
        question('length-race-1',
          '赛道全长 24 米。①号还差 6 米到终点，③号已经跑了 8 米。②号在两人中间，离两人的距离相等。②号已经跑了多少米？',
          ['5 米', '13 米', '18 米'], 'B',
          '①号已跑 24－6＝18（米），比③号多跑 18－8＝10（米）。②号在正中间，比③号多跑 10÷2＝5（米），所以已跑 8＋5＝13（米）。'),
        question('length-race-2',
          '③号已经跑了 9 米，②号已经跑了 13 米。②号在③号和①号的正中间。①号已经跑了多少米？',
          ['4 米', '22 米', '17 米'], 'C',
          '②号比③号多跑 13－9＝4（米）。①号也比②号多跑 4 米，所以①号已跑 13＋4＝17（米）。'),
        question('length-race-3',
          '赛道全长 30 米。①号还差 6 米到终点，③号已经跑了 8 米。②号在①号和③号的正中间。②号还要跑多少米到终点？',
          ['14 米', '16 米', '8 米'], 'A',
          '①号已跑 30－6＝24（米），比③号多跑 24－8＝16（米）。②号比③号多跑 16÷2＝8（米），已跑 8＋8＝16（米），还要跑 30－16＝14（米）。')
      ]
    }
  ];

  window.MathLengthBank = {
    exerciseId: 'math-length',
    version: '2026-11-29.1',
    nextQuestion: true,
    rounds: groups.map(({ id, title, sourceQuestionId, questions }) => ({
      id,
      title,
      sourceQuestionId,
      section: 'word-problems',
      questionIds: questions.map(item => item.id),
      immediateCount: questions.length
    })),
    questions: groups.flatMap(group => group.questions)
  };
})();
