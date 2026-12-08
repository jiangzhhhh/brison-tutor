(() => {
  'use strict';

  const labels = {
    guided: '有步骤题', difference: '隐藏步骤题', next: '续写算式', same: '判断差的变化',
    inverse: '倒推个位', 'inverse-tens': '倒推十位', correct: '找错改正', explain: '说出乘数的来历'
  };
  const pair = (a, b) => ({ a, b, large: 10 * a + b, small: 10 * b + a, factor: a - b, difference: 9 * (a - b) });
  const pairId = ({ large }) => String(large);
  const expression = ({ large, small }) => `${large}－${small}`;
  const equation = p => `${expression(p)}＝${p.difference}＝9×${p.factor}`;
  const step = (prompt, formula, answers, fields, solved, hint) => ({ prompt, formula, answers, fields, solved, hint });
  const answerStep = (p, prompt = '填出差，再填 9 乘几。') =>
    step(prompt, `${expression(p)}＝□＝9×□`, [p.difference, p.factor], ['差', '9 后面的乘数'], equation(p));
  const placeExplanation = p => `${p.a}－${p.b}＝${p.factor}。从 ${p.small} 到 ${p.large}，先加 ${p.factor * 10}，再减 ${p.factor}。一共多了 ${p.factor} 个 9。`;
  const placeHint = '对齐十位和个位。先看多了几个十，再看少了几个一。';
  const questions = new Map();
  const guidedQuestions = [];
  const roundSize = 6;
  const requiredStreak = 2;

  function add(kind, pairs, heading, steps, explanation, hint, showPlaces = false, revision = '') {
    const id = `${kind}-${pairId(pairs[0])}${revision}`;
    const item = { id, kind, pairs, heading, steps, explanation, hint, showPlaces };
    questions.set(id, item);
    return item;
  }

  for (let a = 2; a <= 9; a++) {
    for (let b = 1; b < a; b++) {
      const p = pair(a, b);
      const counts = step('比较两个数的十位和个位。', '多 □ 个十，少 □ 个一', [p.factor, p.factor],
        ['多几个十', '少几个一'], `多 ${p.factor} 个十，少 ${p.factor} 个一`);
      const expanded = step('把几个十和几个一写成乘法。', `${p.factor}×□－${p.factor}×□`, [10, 1],
        ['一个十是多少', '一个一是多少'], `${p.factor}×10－${p.factor}×1＝${p.factor * 10}－${p.factor}`,
        '一个十是 10，一个一是 1。');
      const grouped = step('每个 10 减去 1。有几组？每组是多少？', `□×(10－1)＝${p.factor}×□`, [p.factor, 9],
        ['有几组', '每组是多少'], `${p.factor}×10－${p.factor}×1＝${p.factor}×(10－1)＝${p.factor}×9`,
        '看前一步里有几个 10。每个 10 都减去 1，就知道有几组、每组是多少。');
      const result = answerStep(p);
      const guided = add('guided', [p], expression(p), [counts, expanded, grouped, result], placeExplanation(p), placeHint, true, '-v3');
      guidedQuestions.push(guided);
      const legacyId = `guided-${pairId(p)}`;
      // 原版题仍用于续接已经开始的求差步骤和核验历史成绩。
      questions.set(legacyId, { ...guided, id: legacyId, steps: [
        { ...counts, solved: `${p.small} ＋ ${p.factor * 10} － ${p.factor} ＝ ${p.large}` }, result
      ] });
      const secondId = `${legacyId}-v2`;
      questions.set(secondId, { ...guided, id: secondId, steps: [counts, expanded, result] });
      add('difference', [p], expression(p), [answerStep(p)], `${grouped.solved}。${placeExplanation(p)}`, placeHint);
      add('inverse', [p], `${a}□－□${a}＝${p.difference}`, [
        step('两个空填同一个数字。这个数字是几？', '填 □', [b], ['两个空共同的数字'], equation(p))
      ], `${p.difference} 是 ${p.factor} 个 9。两个数字相差 ${p.factor}，所以填 ${a}－${p.factor}＝${b}。`,
      `先想 ${p.difference} 是几个 9，再从 ${a} 里面减去这个数。`);
      add('inverse-tens', [p], `□${b}－${b}□＝${p.difference}`, [
        step('两个空填同一个数字。这个数字是几？', '填 □', [a], ['两个空共同的数字'], equation(p))
      ], `${p.difference} 是 ${p.factor} 个 9。两个数字相差 ${p.factor}，所以填 ${b}＋${p.factor}＝${a}。`,
      `先想 ${p.difference} 是几个 9，再把这个数加到 ${b} 上。`);
      // 其他变式只用于核验旧轮次和续接已经开始的题。
      add('explain', [p], expression(p), [
        answerStep(p),
        step('用原来两个数字相减，说明乘数从哪里来。', `□－□＝${p.factor}`, [a, b],
          ['较大的数字', '较小的数字'], `${a}－${b}＝${p.factor}`)
      ], placeExplanation(p), placeHint);
      const wrongFactor = p.factor === 8 ? 7 : p.factor + 1;
      add('correct', [p], `${expression(p)}＝${p.difference}＝9×${wrongFactor}`, [
        step('把最后的乘数改对。', `${p.difference}＝9×□`, [p.factor], ['9 后面的乘数'], equation(p))
      ], placeExplanation(p), `先算 ${a}－${b}，再检查 9 乘这个数是不是 ${p.difference}。`);

      if (a <= 8) {
        const same = pair(a + 1, b + 1);
        add('same', [p, same], [equation(p), expression(same)], [
          step('两个数各增加了多少？', '被减数增加 □，减数增加 □', [11, 11],
            ['被减数增加多少', '减数增加多少'], '被减数加 11，减数也加 11'),
          answerStep(same, '填出新算式的差和乘数。')
        ], '被减数和减数都增加 11，差保持原样。', '对照两个算式，分别比较被减数和减数。');
      }
      if (a <= 7) {
        const middle = pair(a + 1, b);
        const next = pair(a + 2, b);
        add('next', [p, middle, next], [equation(p), equation(middle)], [
          step('从第一行到第二行，两个数各增加了多少？', '被减数增加 □，减数增加 □', [10, 1],
            ['被减数增加多少', '减数增加多少'], '被减数加 10，减数加 1'),
          step('照这个规律填下一行。', '□－□＝□＝9×□', [next.large, next.small, next.difference, next.factor],
            ['被减数', '减数', '差', '9 后面的乘数'], equation(next))
        ], '被减数加 10，减数加 1，差每次增加 9。', '第一行到第二行，左边两个数各加了多少？');
      }
    }
  }

  const getQuestion = id => questions.get(id);
  const independent = work => work.wrong.length === 0 && work.hints.length === 0;
  const hasStarted = work => work.stage > 0 || !independent(work) || work.draft.some(Boolean);
  const newWork = question => ({
    stage: 0, draft: question.steps[0].answers.map(() => ''), wrong: [], hints: []
  });

  function startRound(previous, review, random = Math.random) {
    const count = review ? previous.items.filter(item => !independent(item.work)).length : roundSize;
    const earlier = new Set(previous?.items.flatMap(item => getQuestion(item.id).pairs.map(pairId)) ?? []);
    const available = guidedQuestions.filter(question => !earlier.has(pairId(question.pairs[0])));
    const items = Array.from({ length: count }, () => {
      const [question] = available.splice(Math.floor(random() * available.length), 1);
      return { id: question.id, work: newWork(question) };
    });
    return { items, current: 0, mode: review ? 'review' : 'full' };
  }

  function guidedStreak({ round, history }) {
    let streak = 0;
    for (const savedRound of [...history, round]) {
      for (const { id, work } of savedRound.items) {
        const question = getQuestion(id);
        if (question.kind !== 'guided' || question.steps.length !== 4 || work.stage !== question.steps.length) continue;
        streak = work.wrong.length === 0 ? streak + 1 : 0;
        if (streak === requiredStreak) return streak;
      }
    }
    return streak;
  }

  const inverseKind = remaining => remaining === 1 ? 'inverse' : remaining === 3 ? 'inverse-tens' : null;

  function hideStepsWhenReady(state) {
    if (guidedStreak(state) < requiredStreak) return state;
    const { round, history } = state;
    const reviewing = round.mode === 'review';
    const reviewItems = reviewing ? history.at(-1)?.items.filter(item => !independent(item.work)) ?? [] : [];
    const kindsInRound = new Set(round.items.map(item => getQuestion(item.id).kind));
    const items = round.items.map((item, index) => {
      const question = getQuestion(item.id);
      if (question.kind !== 'guided' || hasStarted(item.work)) return item;
      const candidate = reviewing ? getQuestion(reviewItems[index]?.id)?.kind : inverseKind(round.items.length - index);
      const kind = ['inverse', 'inverse-tens'].includes(candidate) && !kindsInRound.has(candidate) ? candidate : 'difference';
      kindsInRound.add(kind);
      const hidden = getQuestion(`${kind}-${pairId(question.pairs[0])}`);
      return { id: hidden.id, work: newWork(hidden) };
    });
    return { ...state, round: { ...round, items } };
  }

  function validateWork(work, question) {
    if (!work || !Number.isInteger(work.stage) || work.stage < 0 || work.stage > question.steps.length) return false;
    const indices = values => Array.isArray(values) && new Set(values).size === values.length && values.every(i =>
      Number.isInteger(i) && i >= 0 && i <= work.stage && i < question.steps.length);
    return indices(work.wrong) && indices(work.hints) && Array.isArray(work.draft) &&
      work.draft.length === (question.steps[work.stage]?.answers.length ?? 0) &&
      work.draft.every(value => typeof value === 'string' && /^\d{0,2}$/.test(value));
  }

  function validateRound(round, archived) {
    if (!round || !Array.isArray(round.items) || !['full', 'review'].includes(round.mode)) return false;
    const { items, current, mode } = round;
    if (items.length < 1 || items.length > roundSize || (mode === 'full' && items.length !== roundSize) ||
        !Number.isInteger(current) || current < 0 || current > items.length ||
        (archived && current !== items.length)) return false;
    const used = new Set();
    for (const [index, item] of items.entries()) {
      const question = getQuestion(item?.id);
      if (!question || !validateWork(item.work, question) || question.pairs.some(p => used.has(pairId(p)))) return false;
      question.pairs.forEach(p => used.add(pairId(p)));
      if (index < current && item.work.stage !== question.steps.length) return false;
      if (index > current && hasStarted(item.work)) return false;
    }
    const kinds = items.map(item => getQuestion(item.id).kind);
    const currentKinds = ['guided', 'difference'];
    const oldKinds = kinds.filter(kind => !currentKinds.includes(kind));
    return new Set(oldKinds).size === oldKinds.length && (mode === 'review' || ['inverse', 'correct'].some(middle => {
      const previousOrder = ['guided', 'difference', 'next', 'same', middle, 'explain'];
      return kinds.every((kind, index) => currentKinds.includes(kind) || kind === inverseKind(items.length - index) || kind === previousOrder[index]);
    }));
  }

  function validData(state) {
    return Boolean(state && Array.isArray(state.history) && state.history.every(round => validateRound(round, true)) &&
      validateRound(state.round, false));
  }

  function upgradeRound(state, previousBankVersion) {
    const { round } = state;
    const items = round.items.map(item => {
      const question = getQuestion(item.id);
      const id = `guided-${pairId(question.pairs.at(-1))}-v3`;
      if (item.id === id) return item;
      if (question.kind !== 'guided') return hasStarted(item.work) ? item : { id, work: newWork(getQuestion(id)) };
      const { stage, draft, wrong, hints } = item.work;
      const finalStage = question.steps.length - 1;
      const startedFinal = stage === finalStage && (draft.some(Boolean) || wrong.includes(stage) || hints.includes(stage));
      return stage > finalStage || startedFinal ? item : { ...item, id };
    });
    return hideStepsWhenReady({ ...state, migratedFromBankVersion: state.migratedFromBankVersion ?? previousBankVersion,
      round: { ...round, items } });
  }

  window.ReversedDigits = Object.freeze({ labels, getQuestion, startRound, independent, requiredStreak,
    guidedStreak, hideStepsWhenReady, validData, upgradeRound });
})();
