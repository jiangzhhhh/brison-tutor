(() => {
  'use strict';

  const escape = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const pinyin = value => `<span data-pinyin>${escape(value)}</span>`;

  function numberInput(index, value, label) {
    const name = label === undefined ? '' : ` aria-label="${escape(label)}"`;
    return `<input type="text" data-answer="${index}"${name}
      maxlength="3" inputmode="numeric" autocomplete="off" value="${escape(value ?? '')}">`;
  }

  function selectInput(index, field, value, placeholder) {
    const options = field.options.map(option =>
      `<option value="${escape(option)}"${value === option ? ' selected' : ''}>${escape(option)}</option>`);
    return `<select data-answer="${index}" aria-label="${escape(field.label)}" data-pinyin>
      <option value="">${escape(placeholder)}</option>${options.join('')}
      </select>`;
  }

  function radioGroup(field, value, index, name, figures, singleField) {
    const options = field.options.map((option, position) => {
      const label = field.optionLabels?.[option] ?? option;
      const figure = figures?.[position];
      const picture = figure ? `<canvas data-option-figure="${escape(JSON.stringify(figure))}" aria-hidden="true"></canvas>` : '';
      const text = !figure || figure.showLabel ? pinyin(label) : `<span class="option-fallback" hidden>${pinyin(label)}</span>`;
      return `<label class="option${figure ? ' option-picture' : ''}"><input type="radio" name="${escape(name)}"
        data-answer="${index}" value="${escape(option)}"${figure ? ` aria-label="${escape(label)}"` : ''}${value === option ? ' checked' : ''}>
        ${picture}${text}</label>`;
    }).join('');
    return `<fieldset${figures ? ' class="picture-field"' : ''}>
      <legend${figures && singleField ? ' class="picture-legend"' : ''} data-pinyin>${escape(field.label)}</legend>
      <div class="options">${options}</div></fieldset>`;
  }

  function renderFields(fields, values, { group = 'answer', figuresFor } = {}) {
    return `<div class="fields">${fields.map((field, index) => {
      if (!field.options) {
        return `<label class="numeric">${pinyin(field.label)}${numberInput(index, values[index])}</label>`;
      }
      const figures = figuresFor?.(field);
      return radioGroup(field, values[index], index, `${group}-${index}`, figures, fields.length === 1);
    }).join('')}</div>`;
  }

  function drawOptions(container, drawFigure) {
    for (const canvas of container.querySelectorAll('canvas[data-option-figure]')) {
      const drawn = drawFigure(canvas, JSON.parse(canvas.dataset.optionFigure));
      canvas.hidden = !drawn;
      canvas.parentElement.querySelector('.option-fallback')?.toggleAttribute('hidden', drawn);
    }
  }

  window.MathAnswerControls = Object.freeze({ escape, pinyin, numberInput, selectInput, renderFields, drawOptions });
})();
