((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-review-arithmetic-tree.js'), require('./math-review-geometry-tree.js'),
      require('./math-review-application-tree.js'));
  } else {
    root.MathReviewTree = factory(root.MathReviewArithmeticTree, root.MathReviewGeometryTree, root.MathReviewApplicationTree);
  }
})(globalThis, (arithmetic, geometry, application) => {
  'use strict';

  const groups = [arithmetic.builders, geometry.builders, application.builders];
  const builders = Object.assign({}, ...groups);

  function build(question, legacy, { recoveryDiagram = false, replacementProbes = false, lanternExample = false } = {}) {
    if (question.measureSteps) return [...question.measureSteps];
    if (question.relationProbe) return [question.relationProbe];
    const retry = legacy.find(step => step.id === 'retry');
    const nodes = recoveryDiagram ? application.recoverySteps(question) : lanternExample ? application.lanternSteps(question) :
      builders[question.typeId](question, legacy.filter(step => step.id !== 'retry'), replacementProbes);
    return retry ? [...nodes, retry] : nodes;
  }

  function available(question, original, attempts, steps, matches, guided = false) {
    const originalErrors = question.fields.flatMap((field, index) => matches(field, original[index]) ? [] : [index]);
    const pendingErrors = new Set(originalErrors);
    const answered = new Set(attempts.map(attempt => attempt.stepId));
    const retry = steps.find(step => step.id === 'retry');
    const nodes = steps.filter(step => step.id !== 'retry');
    const byId = new Map(nodes.map(step => [step.id, step]));
    const signals = step => (step.signals ?? []).filter(({ index, value }) => {
      const field = question.fields[index];
      return originalErrors.includes(index) &&
        matches({ ...field, expected: field.options ? String(value) : Number(value) }, original[index]);
    });

    // 典型错答只用于选择追问。该步独立答对之后，可以用原题重答继续核对。
    for (const attempt of attempts) {
      const step = byId.get(attempt.stepId);
      if (step && attempt.correct.every(Boolean)) {
        for (const { index } of signals(step)) pendingErrors.delete(index);
      }
    }
    if (!pendingErrors.size) return retry ? [retry] : [];

    const relevant = new Map();
    const queue = [];
    const include = (step, score) => queue.push({ step, score, depth: 0 });
    for (const step of nodes) {
      if (answered.has(step.id)) continue;
      if (signals(step).some(({ index }) => pendingErrors.has(index))) include(step, 2);
      else if (step.targets?.some(index => pendingErrors.has(index))) include(step, 1);
      else if (!step.targets?.length) include(step, 0);
    }
    if (!queue.length && !attempts.length) {
      for (const step of nodes) include(step, 0);
    }

    // 从错格相关节点按层检查前置条件。保留旧版的同级顺序。
    for (let index = 0; index < queue.length; index++) {
      const { step, score, depth } = queue[index];
      const weight = guided ? score * (nodes.length + 1) - depth : score;
      if ((relevant.get(step.id) ?? -Infinity) >= weight) continue;
      relevant.set(step.id, weight);
      for (const input of step.requires ?? []) queue.push({ step: byId.get(input), score, depth: depth + 1 });
    }
    const candidates = nodes.filter(step => relevant.has(step.id) && !answered.has(step.id) &&
      (step.requires ?? []).every(id => answered.has(id)));
    if (!candidates.length) return retry ? [retry] : [];
    const priority = Math.max(...candidates.map(step => relevant.get(step.id)));
    return candidates.filter(step => relevant.get(step.id) === priority).slice(0, 3);
  }

  return Object.freeze({ build, available, registeredTypes: groups.flatMap(group => Object.keys(group)) });
});
