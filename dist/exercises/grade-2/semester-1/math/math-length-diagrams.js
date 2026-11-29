(() => {
  'use strict';

  function render({ rulerStart, rulerEnd, readings }) {
    const span = rulerEnd - rulerStart;
    const position = reading => (reading - rulerStart) / span * 100;
    const segments = readings.slice(0, -1).map((start, index) => {
      const end = readings[index + 1];
      return {
        left: position(Math.min(start, end)),
        width: Math.abs(end - start) / span * 100,
        turn: position(end),
        top: index * 16
      };
    });
    const path = segments.map(({ left, width, turn, top }, index) => {
      const line = `<span class="rope-segment" style="left:${left}%;width:${width}%;top:${top}px"></span>`;
      const joint = `<span class="rope-turn" style="left:${turn}%;top:${top}px"></span>`;
      return line + (index < segments.length - 1 ? joint : '');
    }).join('');
    const ticks = Array.from({ length: span + 1 }, (_, index) => {
      const reading = rulerStart + index;
      return `<span class="ruler-tick" style="left:${position(reading)}%">${reading}</span>`;
    }).join('');
    const label = `刻度尺以厘米为单位。沿绳子从最上段开始，依次经过 ${readings.join('、')} 厘米刻度。`;

    return `<figure class="ruler-diagram" role="img" aria-label="${label}">
      <div class="rope-path" style="height:${segments.at(-1).top + 16}px">${path}</div>
      <div class="ruler-scale">${ticks}</div>
      <div class="ruler-unit" data-pinyin>厘米</div>
    </figure>`;
  }

  window.MathLengthDiagrams = { render };
})();
