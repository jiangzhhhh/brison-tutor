((root, factory) => {
  const recovery = factory();
  if (typeof module === 'object' && module.exports) module.exports = recovery;
  else root.MathRecovery = recovery;
})(globalThis, () => {
  'use strict';
  const version = 19;
  const supports = q => q.typeId === 'calculation-recovery' && ['wrong-number', 'wrong-operator'].includes(q.form);
  const isTrial = trial => trial.version === version;

  function scene(q) {
    const [start, add, delta, mode] = q.parameters;
    const wrongNumber = q.form === 'wrong-number';
    const minus = Boolean(wrongNumber ? mode : delta);
    const wrongMinus = wrongNumber ? minus : !minus;
    const operand = wrongNumber ? add + delta : add;
    return { start, add, operand, op: minus ? '−' : '+', actual: wrongMinus ? '−' : '+',
      total: start + (wrongMinus ? -operand : operand), result: q.fields.at(-1).expected };
  }

  function steps(q) {
    const { start, result } = scene(q);
    return [
      { id: 'recover-original', title: '还原原来的数', prompt: '原来的数是多少？',
        fields: [{ label: '原来的数', expected: start }] },
      { id: 'retry', title: '计算正确结果', prompt: '正确结果是多少？',
        requires: ['recover-original'], fields: [{ label: '正确结果', expected: result }] }
    ];
  }

  function finding(trial) {
    if (!trial.attempts.some(a => a.stepId === 'retry' && a.correct[0])) return null;
    const miss = trial.attempts.find(a => !a.correct[0]);
    if (!miss) return { code: 'needs-retest', label: '需要换数字复测', status: 'unresolved', stepId: 'retry', corrected: true };
    const first = miss.stepId === 'recover-original';
    return { code: first ? 'recover-original' : 'correct-result', label: first ? '还原原来的数' : '计算正确结果',
      status: 'observed', stepId: miss.stepId, corrected: true };
  }

  function markup(q, back) {
    const { add, operand, op, actual, total } = scene(q);
    const stem = q.prompt.slice(0, q.prompt.indexOf('。') + 1);
    const text = window.AssessmentControls.escape(stem).replace('一个数','<mark>一个数</mark>');
    const input = (label, symbol) => `<input data-integer-input inputmode="numeric" maxlength="2" autocomplete="off"
      aria-label="${label}" placeholder="${symbol}">`;
    return `<form class="recovery" data-pinyin>
      <p>${text}</p><p>① 原来的数是多少？<br>② 正确结果是多少？</p>
      <div class="sums">
        <small>实际算了</small>${input('原来的数','□')} ${actual} <span>${operand}</span> = <span>${total}</span>
        <small>本来要算</small><output>□</output> ${op} <span>${add}</span> = ${input('正确结果','○')}
      </div>
      <p>两个方框里是同一个数，就是题目问的“原来的数”。</p>
      <p role="status"></p>${back}
    </form>`;
  }

  function bind(container, q, trial, edit, submit) {
    const form = container.querySelector('.recovery');
    const { start, operand, actual, total, result } = scene(q);
    const [first, second] = form.querySelectorAll('input');
    const last = trial.current.stepId === 'retry';
    const field = last ? second : first;
    const expected = last ? result : start;
    if (last) {
      first.value = start;
      first.readOnly = true;
      form.querySelector('output').textContent = start;
    } else second.disabled = true;
    const previous = trial.attempts.at(-1);
    const retry = previous?.stepId === trial.current.stepId;
    field.value = trial.current.answers[0] || (retry ? previous.answers[0] : '');
    const status = form.querySelector('[role=status]');
    if (retry) {
      status.textContent = last ? '再看本来要算的那一行。' : `哪个数 ${actual} ${operand} 等于 ${total}？`;
      window.PinyinAid.annotate(form);
    }
    field.focus({ preventScroll: true });
    field.select();
    field.oninput = () => {
      status.textContent = '';
      edit(field.value);
      // 只在输完一整个数后判分，避免把十位上的草稿记成错答。
      if (field.value.length === 2 || field.value === String(expected)) submit();
    };
    form.onsubmit = event => {
      event.preventDefault();
      if (field.value) { edit(field.value); submit(); }
    };
  }
  return Object.freeze({ version, supports, isTrial, scene, steps, finding, markup, bind });
});
