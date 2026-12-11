(() => {
  'use strict';

  function renderAnswer(question, values, { escape, pinyin }, fields = question.fields) {
    if (!question.exam || fields.length !== question.fields.length) return;

    const label = index => escape(fields[index].label);
    const input = index => `<input type="text" data-answer="${index}" aria-label="${label(index)}"
      maxlength="3" inputmode="numeric" autocomplete="off" value="${escape(values[index] ?? '')}">`;
    const select = (index, placeholder) => `<select data-answer="${index}" aria-label="${label(index)}" data-pinyin>
      <option value="">${placeholder}</option>
      ${fields[index].options.map(option => `<option value="${escape(option)}"${values[index] === option ? ' selected' : ''}>${escape(option)}</option>`).join('')}
      </select>`;

    const { kind, top, bottom, operator } = question.exam;
    const digits = number => [...String(number)].map(digit => `<span>${digit}</span>`).join('');
    if (kind === 'vertical') return `<div class="exam-vertical">
      <label class="exam-vertical-mark"><span>${pinyin(fields[1].label)}</span>${input(1)}</label>
      <div class="exam-vertical-top">${digits(top)}</div>
      <div class="exam-vertical-bottom"><span>${operator}</span>${digits(bottom)}</div>
      <label class="exam-vertical-result">${input(0)}</label>
    </div>`;
    if (kind === 'array-expression') return `<div class="exam-equation">
      ${input(1)}${select(3, '选符号')}${input(0)}<span>＝</span>${input(2)}
    </div>`;
    if (kind === 'perspectives') return `<div class="exam-match">
      ${fields.map((field, index) => `<label><span>${pinyin(field.label)}</span>${select(index, '选图')}</label>`).join('')}
    </div>`;
  }

  function renderPromptSupport(question) {
    const { exam, fields } = question;
    if (exam?.kind === 'paper-segment') {
      const length = fields[0].expected;
      return `<details class="exam-paper-guide"><summary data-pinyin>画完后对照</summary>
        <p data-pinyin>下图是示意。用尺从 0 刻度画到 ${length} 厘米的刻度，再在纸上复量两端的距离。</p>
        <div class="exam-paper-demo" role="img" aria-label="标出 0 和 ${length} 厘米的线段示意">
          <div class="exam-paper-line" style="--exam-length:${100 * length / 11}%"><span>0</span><span data-pinyin>${length} 厘米</span></div>
        </div></details>`;
    }
    if (exam?.kind === 'paper-angle') {
      const name = fields[0].expected;
      return `<details class="exam-paper-guide"><summary data-pinyin>画完后对照</summary>
        <p data-pinyin>下图是一种画法。用三角尺在纸上对准顶点和一条边，再比较另一条边。</p>
        <div class="exam-paper-demo" role="img" aria-label="${name}示意">
          <div class="exam-paper-angle"><span class="exam-paper-ray"></span><span class="exam-paper-ray" style="--exam-angle:-${exam.degrees}deg"></span></div>
        </div></details>`;
    }
    return '';
  }

  function makeCanvas(width, height, label) {
    const canvas = document.createElement('canvas');
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.inlineSize = `${width}px`;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    const ctx = canvas.getContext('2d');
    ctx?.scale(ratio, ratio);
    return { canvas, ctx };
  }

  function renderPile(heights) {
    const label = `积木立体图。沿前面看从远到近，每排从左到右的积木层数依次是：${heights.map(row => row.join('、')).join('；')}。`;
    const { canvas, ctx } = makeCanvas(300, 199, label);
    if (!ctx) return canvas;

    const at = (x, y, z) => [152 + (x - y) * 24, 108 + (x + y) * 11 - z * 21];
    const drawFace = (coords, color) => {
      ctx.beginPath();
      const points = coords.map(([x, y, z]) => at(x, y, z));
      ctx.moveTo(...points[0]);
      points.slice(1).forEach(point => ctx.lineTo(...point));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.stroke();
    };
    ctx.strokeStyle = '#295245';
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';

    const cubes = heights.flatMap((row, y) => row.flatMap((height, x) =>
      Array.from({ length: height }, (_, z) => [x, y, z])));
    cubes.sort(([x, y, z], [otherX, otherY, otherZ]) => (x + y + z) - (otherX + otherY + otherZ));
    for (const [x, y, z] of cubes) {
      const nextX = x + 1;
      const nextY = y + 1;
      const nextZ = z + 1;
      drawFace([[x, nextY, z], [nextX, nextY, z], [nextX, nextY, nextZ], [x, nextY, nextZ]], '#a9d1be');
      drawFace([[nextX, nextY, z], [nextX, y, z], [nextX, y, nextZ], [nextX, nextY, nextZ]], '#79ad9a');
      drawFace([[x, y, nextZ], [nextX, y, nextZ], [nextX, nextY, nextZ], [x, nextY, nextZ]], '#dceee4');
    }

    ctx.fillStyle = '#253c35';
    ctx.font = '16px system-ui';
    ctx.textAlign = 'center';
    for (const [text, fromX, fromY, toX, toY] of [
      ['左面', 64, 112, 96, 127], ['前面', 98, 178, 123, 158], ['右面', 242, 172, 210, 154]
    ]) {
      ctx.fillText(text, fromX, fromY);
      const start = [fromX, fromY - 5];
      const stop = [toX, toY];
      const angle = Math.atan2(stop[1] - start[1], stop[0] - start[0]);
      ctx.beginPath();
      ctx.moveTo(...start);
      ctx.lineTo(...stop);
      for (const offset of [-0.4, 0.4]) {
        ctx.moveTo(...stop);
        ctx.lineTo(stop[0] - 7 * Math.cos(angle + offset), stop[1] - 7 * Math.sin(angle + offset));
      }
      ctx.stroke();
    }
    return canvas;
  }

  function renderProfile(profile) {
    const { canvas, ctx } = makeCanvas(66, 66, `从左到右分别有 ${profile.join('、')} 层。`);
    if (!ctx) return canvas;
    const unit = 14;
    ctx.fillStyle = '#b3d7c7';
    ctx.strokeStyle = '#295245';
    ctx.lineWidth = 1;
    profile.forEach((height, column) => {
      for (let row = 0; row < height; row++) {
        const left = 12 + column * unit;
        const top = 62 - (row + 1) * unit;
        ctx.fillRect(left, top, unit, unit);
        ctx.strokeRect(left + 0.5, top + 0.5, unit, unit);
      }
    });
    return canvas;
  }

  function renderPerspectives({ heights, pictures }) {
    const figure = document.createElement('figure');
    figure.className = 'exam-perspectives';
    figure.append(renderPile(heights));
    const choices = document.createElement('div');
    choices.className = 'exam-view-choices';
    pictures.forEach((profile, index) => {
      const card = document.createElement('div');
      card.className = 'exam-view-choice';
      const label = document.createElement('span');
      label.textContent = ['A', 'B', 'C'][index];
      card.append(renderProfile(profile), label);
      choices.append(card);
    });
    figure.append(choices);
    return figure;
  }

  window.MathAssessmentExamUI = Object.freeze({ renderAnswer, renderPromptSupport, renderPerspectives });
})();
