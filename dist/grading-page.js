(() => {
  'use strict';

  const { consumeApiKey, createClient, defaultEndpoint, defaultModel } = window.BrisonGrading;
  const verdictLabels = {
    correct: '正确',
    partial: '部分正确',
    incorrect: '错误',
    needs_review: '需人工复核'
  };
  let apiKey = '';
  let connectionError = '';
  try {
    apiKey = consumeApiKey(window.location, window.history);
  } catch (error) {
    connectionError = error.message;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const byId = id => document.getElementById(id);
    const form = byId('grading-form');
    const fields = byId('grading-fields');
    const gradeButton = byId('grade-button');
    const sampleButton = byId('sample-button');
    const endpoint = byId('endpoint');
    const model = byId('model');
    const question = byId('question');
    const rubric = byId('rubric');
    const answer = byId('answer');
    const error = byId('grading-error');
    const status = byId('grading-status');
    const result = byId('grading-result');
    endpoint.value = defaultEndpoint;
    model.value = defaultModel;
    gradeButton.disabled = !apiKey;
    sampleButton.disabled = false;
    byId('connection-status').textContent = apiKey
      ? '已载入 API 密钥。提交时会把题目、评分依据和作答发送到所选接口。'
      : '请用带有 api_key 的链接打开此页。';
    error.textContent = connectionError;

    function clearResult() {
      result.hidden = true;
      status.textContent = '';
    }

    form.addEventListener('input', clearResult);
    sampleButton.addEventListener('click', () => {
      question.value = '有 15 本书，平均放进 3 个箱子。每个箱子放多少本？写出算式和单位。';
      rubric.value = '应列出 15 ÷ 3 ＝ 5，单位为「本」。算式及结果正确但漏写单位时判部分正确。';
      answer.value = '15 ÷ 3 ＝ 5。';
      clearResult();
      question.focus();
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!apiKey || fields.disabled) return;
      const item = { id: 'sample', question: question.value, rubric: rubric.value, answer: answer.value };
      clearResult();
      fields.disabled = true;
      error.textContent = '';
      status.textContent = '正在阅卷…';
      try {
        const client = createClient({ apiKey, endpoint: endpoint.value, model: model.value });
        const { items: [graded] } = await client.grade([item]);
        byId('verdict').textContent = verdictLabels[graded.verdict];
        byId('evidence').textContent = graded.evidence;
        byId('feedback').textContent = graded.feedback;
        result.hidden = false;
        status.textContent = '阅卷完成。';
      } catch (failure) {
        status.textContent = '';
        error.textContent = failure.message;
      } finally {
        fields.disabled = false;
        gradeButton.focus();
      }
    });
  });
})();
