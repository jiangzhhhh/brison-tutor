((root, factory) => {
  const review = factory();
  if (typeof module === 'object' && module.exports) module.exports = review;
  else root.MathDifferenceReview = review;
})(globalThis, () => {
  'use strict';

  const version = 6;
  const forms = new Set(['known-reference', 'compare-and-sum', 'known-compared', 'reverse-and-sum']);
  const supports = question => question?.typeId === 'given-difference' &&
    forms.has(question.form) && question.parameters?.length === 3;

  function scene(question) {
    const [known, gap] = question.parameters;
    const reference = question.fields[0].expected;
    return { known, gap, reference, change: reference - known, sum: question.fields.length === 2 };
  }

  function choice(id, title, prompt, expected, options, target) {
    return { id, title, prompt, fields: [{ label: '选一项', expected, options }], targets: [target] };
  }

  function steps(question) {
    const { known, gap, change, sum } = scene(question);
    const minus = `${known} － ${gap}`;
    const plus = `${known} ＋ ${gap}`;
    return [
      choice('difference-known', '找出已知的是谁的人数', `题目直接告诉了哪一班有 ${known} 人？`,
        '二班', ['一班', '二班'], 0),
      choice('compare-target-direction', '用参照关系判断所求量大小', '一班的人数比二班多还是少？',
        change > 0 ? '多' : '少', ['多', '少'], 0),
      choice('difference-operation', '根据数量关系选算式', '要算一班人数，该用哪个算式？',
        change > 0 ? plus : minus, [plus, minus], 0),
      ...(sum ? [choice('compare-sum-operation', '区分先找另一组和最后求合计',
        '求两班一共有多少人，怎样用两个班的人数？', '把两班人数相加',
        ['把两班人数相加', '用多的人数减少的人数', '把相差的人数再加一次'], 1)] : [])
    ];
  }

  function wrongFields(question, trial, matches) {
    return question.fields.flatMap((field, index) =>
      trial.trigger === 'help' || !matches(field, trial.original[index]) ? [index] : []);
  }

  function remainingFields(question, trial, matches) {
    const retry = trial.attempts.find(attempt => attempt.stepId === 'retry');
    return wrongFields(question, trial, matches).filter((_, index) => !retry?.correct[index]);
  }

  function deeperProbe(trial) {
    const asked = id => trial.attempts.some(attempt => attempt.stepId === id);
    const failed = id => trial.attempts.find(attempt => attempt.stepId === id)?.correct.includes(false);
    if (failed('compare-target-direction') && !asked('difference-known')) return 'difference-known';
    if (failed('difference-operation') && !asked('compare-target-direction')) return 'compare-target-direction';
    return null;
  }

  function next(question, trial, matches) {
    if (trial.attempts.some(attempt => attempt.correct.includes(false))) return deeperProbe(trial);
    const wrong = wrongFields(question, trial, matches);
    const { known, gap, change } = scene(question);
    const first = trial.original[0];
    const isValue = value => matches({ expected: value }, first);
    const route = [];
    if (wrong.includes(0)) {
      if (trial.trigger === 'help' || isValue(known) || isValue(gap)) route.push('difference-known');
      if (route.length || isValue(known - change)) route.push('compare-target-direction');
      route.push('difference-operation');
    }
    if (wrong.includes(1)) route.push('compare-sum-operation');
    return [...route, 'retry'].find(id => !trial.attempts.some(attempt => attempt.stepId === id));
  }

  function finding(trial, allSteps) {
    if (deeperProbe(trial)) return null;
    const failed = trial.attempts.findLast(attempt => attempt.correct.includes(false));
    if (failed && failed.stepId !== 'retry') {
      const step = allSteps.find(item => item.id === failed.stepId);
      return { code: step.id, label: step.title, status: 'observed', stepId: step.id };
    }
    const retry = trial.attempts.find(attempt => attempt.stepId === 'retry');
    return retry ? { code: 'needs-retest', label: '需要换数字复测', status: 'unresolved',
      stepId: 'retry', corrected: retry.correct.every(Boolean) } : null;
  }

  function walkthrough(question, trial, matches) {
    const fields = remainingFields(question, trial, matches);
    if (!fields.length) return [];
    const { known, gap, change, reference } = scene(question);
    const more = change > 0;
    const segment = (size, kind = 'same') => ({ size, kind, text: '' });
    const row = (label, value, segments) => ({ label, value, segments });
    const smaller = Math.min(known, reference);
    const rows = [
      row('二班', `${known} 人`, more ? [segment(known)] : [segment(smaller), segment(gap, 'difference')]),
      row('一班', fields.includes(0) ? '？人' : `${reference} 人`,
        more ? [segment(smaller), segment(gap, 'difference')] : [segment(reference)])
    ];
    const scale = Math.max(known, reference) + 1;
    const frames = [];
    if (fields.includes(0)) {
      frames.push({
        title: '对齐两班人数', why: `已知的是二班。一班比二班${more ? '多' : '少'} ${gap} 人，彩色的一段就是相差的人数。`,
        equation: `一班比二班${more ? '多' : '少'} ${gap} 人`, rows, scale
      }, {
        title: '先算一班人数', why: `从二班的 ${known} 人出发，${more ? '加上多出的' : '减去多出的'} ${gap} 人。`,
        equation: `${known} ${more ? '＋' : '－'} ${gap} ＝ □（人）`, rows, scale
      });
    }
    if (fields.includes(1)) {
      if (!fields.includes(0)) frames.push({ title: '找出要合起来的人数', why: '一班人数已经算对了。图里还有已知的二班人数。',
        equation: `一班 ${reference} 人，二班 ${known} 人`, rows, scale });
      frames.push({ title: '再看两班合计', why: '合计要把两班的人数都数进去。',
        equation: `${known} ＋ ${fields.includes(0) ? '一班人数' : reference} ＝ □（人）`, rows, scale });
    }
    return frames;
  }

  return Object.freeze({ version, supports, steps, wrongFields, next, finding, walkthrough });
});
