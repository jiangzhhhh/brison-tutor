(() => {
  'use strict';

  const selector = 'input[data-integer-input]';
  const hasNonDigit = text => /[^0-9]/.test(text.normalize('NFKC'));

  document.addEventListener('beforeinput', event => {
    if (event.target.matches(selector) && event.data && hasNonDigit(event.data)) event.preventDefault();
  });

  document.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain');
    if (event.target.matches(selector) && text && hasNonDigit(text)) {
      event.preventDefault();
    }
  });

  // 先于练习页的 input 监听器处理，以便草稿保存实际显示的数字。
  document.addEventListener('input', event => {
    const input = event.target;
    if (!input.matches(selector)) return;
    const digits = text => text.normalize('NFKC').replace(/[^0-9]/g, '').slice(0, input.maxLength);
    const value = digits(input.value);
    if (value === input.value) return;
    const start = digits(input.value.slice(0, input.selectionStart)).length;
    const end = digits(input.value.slice(0, input.selectionEnd)).length;
    input.value = value;
    input.setSelectionRange(start, end);
  }, true);
})();
