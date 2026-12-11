((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathPracticeConstraints = factory();
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  function textHasOnlyTableDivision(text) {
    return [...(text ?? '').matchAll(/(\d+)\s*(?:÷|除以)\s*(\d+)/g)].every(([, total, divisor]) =>
      inTimesTables(Number(divisor), Math.floor(Number(total) / Number(divisor))));
  }

  function inTimesTables(divisor, quotient) {
    return Number.isInteger(divisor) && divisor >= 1 && divisor <= 9 &&
      Number.isInteger(quotient) && quotient >= 0 && quotient <= 9;
  }

  function tableDivision(question) {
    // 文字算式检查直接写出的除法，应用题和多步算式声明真正要算的中间步骤。
    if (!(question.divisionSteps ?? []).every(([divisor, quotient]) => inTimesTables(divisor, quotient))) return false;
    const choices = [...(question.choices ?? []), ...(question.fields ?? [])
      .filter(field => field.id !== 'first').flatMap(field => field.options ?? [])];
    if (![question.prompt, question.explanation, ...choices.map(choice => typeof choice === 'string' ? choice : choice.label ?? choice.text)]
      .every(textHasOnlyTableDivision)) return false;
    return (question.steps ?? []).every(step => {
      const divisor = step.expression.match(/÷\s*(\d+)\s*[＝=]/)?.[1];
      return divisor === undefined ? textHasOnlyTableDivision(step.expression) :
        step.answers.every(quotient => inTimesTables(Number(divisor), quotient));
    });
  }

  const rules = Object.freeze({
    tableDivision: Object.freeze({ title: '除法限乘法口诀范围', allows: tableDivision })
  });
  const allowsQuestion = question => Object.values(rules).every(rule => rule.allows(question));

  function assertQuestions(questions) {
    const rejected = questions.find(question => !allowsQuestion(question));
    if (rejected) throw new Error(`题目 ${rejected.id} 超出二年级上册出题约束。`);
    return questions;
  }

  return Object.freeze({ rules, allowsQuestion, assertQuestions });
});
