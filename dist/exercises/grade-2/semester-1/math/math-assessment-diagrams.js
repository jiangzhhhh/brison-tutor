(() => {
  'use strict';

  const polar = (centre, degrees, length) => {
    const rad = degrees * Math.PI / 180;
    return [centre[0] + Math.sin(rad) * length, centre[1] - Math.cos(rad) * length];
  };

  function line(ctx, from, to, width = 2) {
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
  }

  function circle(ctx, centre, radius, fill = false) {
    ctx.beginPath();
    ctx.arc(...centre, radius, 0, Math.PI * 2);
    if (fill) ctx.fill();
    else ctx.stroke();
  }

  const figures = {
    'uneven-rows': {
      label: '分行排布的同学人数图',
      size: [266, 156],
      paint(ctx, { counts }) {
        counts.forEach((count, row) => {
          for (let column = 0; column < count; column++) circle(ctx, [25 + 28 * column, 20 + 23 * row], 5, true);
        });
      }
    },
    seating: {
      label: '带座位和停用标记的桌子示意图',
      size: [300, 142],
      paint(ctx, { tables, seats, unavailable }) {
        for (let index = 0; index < tables; index++) {
          const x = 49 + (index % 3) * 100;
          const y = 34 + Math.floor(index / 3) * 71;
          ctx.strokeRect(x - 17, y - 10, 34, 20);
          const places = [[x - 25, y], [x + 25, y], [x, y - 18], [x, y + 18]];
          places.slice(0, seats).forEach(spot => circle(ctx, spot, 3, true));
          if (index === unavailable) {
            line(ctx, [x - 12, y - 7], [x + 12, y + 7], 2);
            line(ctx, [x + 12, y - 7], [x - 12, y + 7], 2);
          }
        }
      }
    },
    'box-view': {
      label: '盒子侧面的图案和四位同学站位的俯视图',
      size: [260, 170],
      paint(ctx, { symbols, players }) {
        ctx.strokeRect(90, 45, 80, 80);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const faces = [[130, 56], [156, 85], [130, 112], [103, 85]];
        const positions = [[130, 22], [199, 85], [130, 149], [61, 85]];
        for (let side = 0; side < 4; side++) {
          ctx.fillText(symbols[side], ...faces[side]);
          ctx.fillText(String(players[side]), ...positions[side]);
          circle(ctx, positions[side], 12);
        }
      }
    },
    array: {
      label: '横竖对齐排列的圆点图', size: [290, 155],
      paint(ctx, { rows, columns }) {
        for (let row = 0; row < rows; row++) {
          for (let column = 0; column < columns; column++) circle(ctx, [20 + 26 * column, 18 + 23 * row], 5, true);
        }
      }
    },
    ruler: {
      label: '铅笔放在有厘米刻度的直尺上方', size: [350, 105],
      paint(ctx, { start, end }) {
        const left = value => 16 + value * 25;
        const startX = left(start);
        const endX = left(end);
        ctx.fillRect(startX, 18, endX - startX - 10, 12);
        ctx.beginPath();
        ctx.moveTo(endX - 10, 18);
        ctx.lineTo(endX, 24);
        ctx.lineTo(endX - 10, 30);
        ctx.fill();
        ctx.setLineDash([2, 3]);
        line(ctx, [startX, 32], [startX, 58], 1);
        line(ctx, [endX, 26], [endX, 58], 1);
        ctx.setLineDash([]);
        ctx.strokeRect(8, 58, 321, 36);
        ctx.textAlign = 'center';
        for (let value = 0; value <= 12; value++) {
          line(ctx, [left(value), 58], [left(value), 72], 1.5);
          ctx.fillText(String(value), left(value), 88);
        }
        ctx.fillText('cm', 313, 49);
      }
    },
    angle: {
      label: '两条射线画出的角', size: [240, 158],
      paint(ctx, { degrees, rotation }) {
        const vertex = [120, 78];
        line(ctx, vertex, polar(vertex, rotation, 58), 3);
        line(ctx, vertex, polar(vertex, rotation + degrees, 58), 3);
        ctx.beginPath();
        ctx.lineWidth = 1.5;
        ctx.arc(...vertex, 20, (rotation - 90) * Math.PI / 180, (rotation + degrees - 90) * Math.PI / 180);
        ctx.stroke();
      }
    },
    'angle-rays': {
      label: '一条实线和三条标为甲、乙、丙的虚线从同一个顶点出发', size: [220, 180],
      paint(ctx, { rotation, degrees, rays }) {
        const vertex = [110, 90];
        line(ctx, vertex, polar(vertex, rotation, 62), 3);
        ctx.setLineDash([4, 4]);
        for (const degree of degrees) line(ctx, vertex, polar(vertex, rotation + degree, 56));
        ctx.setLineDash([]);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        degrees.forEach((degree, index) => ctx.fillText(rays[index], ...polar(vertex, rotation + degree, 74)));
        circle(ctx, vertex, 3, true);
      }
    },
    triangle: {
      label: '用来数角的三角形', size: [180, 160],
      paint(ctx, { points, rotation }) {
        ctx.translate(90, 80);
        ctx.rotate(rotation * Math.PI / 180);
        ctx.scale(1.5, 1.5);
        ctx.translate(-30, -17);
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.closePath();
        ctx.stroke();
      }
    },
    polygon: {
      label: '由线段围成的图形', size: [260, 160],
      paint(ctx, { sides, tilt, diagonals = 0 }) {
        const vertex = index => polar([130, 78], tilt * 15 + index * 360 / sides, 65);
        ctx.beginPath();
        ctx.moveTo(...vertex(0));
        for (let index = 1; index < sides; index++) {
          ctx.lineTo(...vertex(index));
        }
        ctx.closePath();
        ctx.lineWidth = 3;
        ctx.stroke();
        for (let index = 0; index < diagonals; index++) line(ctx, vertex(0), vertex(index + 2));
      }
    },
    clock: {
      label: '带时针和分针的钟面', size: [230, 230],
      paint(ctx, { hour, minute }) {
        const centre = [115, 115];
        circle(ctx, centre, 106);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let mark = 0; mark < 60; mark++) {
          const major = mark % 5 === 0;
          line(ctx, polar(centre, mark * 6, 101), polar(centre, mark * 6, major ? 93 : 97), major ? 2 : 1);
          if (major) ctx.fillText(String(mark / 5 || 12), ...polar(centre, mark * 6, 81));
        }
        line(ctx, centre, polar(centre, hour * 30 + minute * .5, 51), 6);
        line(ctx, centre, polar(centre, minute * 6, 73), 3);
        circle(ctx, centre, 4, true);
      }
    },
    'clock-pair': {
      label: '左边是开始时刻，右边是结束时刻', size: [480, 230],
      paint(ctx, { start, end }) {
        figures.clock.paint(ctx, start);
        ctx.translate(250, 0);
        figures.clock.paint(ctx, end);
      }
    }
  };

  function render(placeholder, diagram) {
    if (!diagram) return;
    if (diagram.kind === 'table') {
      const table = document.createElement('table');
      table.className = 'assessment-table';
      const head = table.createTHead().insertRow();
      for (const label of diagram.headers) {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.dataset.pinyin = '';
        cell.textContent = label;
        head.append(cell);
      }
      const body = table.createTBody();
      for (const values of diagram.rows) {
        const row = body.insertRow();
        for (const value of values) {
          const cell = row.insertCell();
          cell.dataset.pinyin = '';
          cell.textContent = value;
        }
      }
      placeholder.replaceChildren(table);
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'view') {
      placeholder.className = 'diagram objects';
      placeholder.textContent = diagram.objects.join(' ');
      return;
    }
    const { label, size, paint } = figures[diagram.kind];
    const canvas = document.createElement('canvas');
    canvas.className = diagram.kind === 'clock' ? 'diagram face' : 'diagram';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    [canvas.width, canvas.height] = size.map(value => value * 2);
    canvas.textContent = label;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      const ink = getComputedStyle(placeholder).color;
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.font = '14px system-ui, sans-serif';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      paint(ctx, diagram);
    }
    placeholder.replaceChildren(canvas);
  }

  window.MathAssessmentDiagrams = Object.freeze({ render });
})();
