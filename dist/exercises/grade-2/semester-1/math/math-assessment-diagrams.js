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

  function arrow(ctx, start, degrees, length) {
    const end = polar(start, degrees, length);
    line(ctx, start, end, 2.5);
    for (const turn of [-30, 30]) line(ctx, end, polar(end, degrees + 180 + turn, 9), 2.5);
  }

  const optionCentre = [60, 43];
  const optionPainters = {
    'cake-cuts'(ctx, { index }, accent) {
      circle(ctx, optionCentre, 33);
      ctx.save();
      ctx.clip();
      line(ctx, [22, 43], [98, 43], 3);
      ctx.strokeStyle = accent;
      ctx.setLineDash([5, 4]);
      const cuts = [
        [[22, 43], [98, 43]], [[39, 78], [81, 8]], [[22, 28], [98, 28]]
      ];
      line(ctx, ...cuts[index], 3.5);
      ctx.restore();
    },
    shape(ctx, { name }) {
      if (name === 'circle') circle(ctx, optionCentre, 23);
      else if (name === 'rectangle') ctx.strokeRect(27, 24, 66, 38);
      else if (name === 'edge') line(ctx, [60, 19], [60, 67], 3);
      else {
        line(ctx, [29, 66], [60, 18]);
        line(ctx, [60, 18], [91, 66]);
        line(ctx, [91, 66], [29, 66]);
      }
    },
    angle(ctx, { index }, accent) {
      const vertex = [40, 64];
      line(ctx, vertex, [95, 64], 3);
      ctx.strokeStyle = accent;
      line(ctx, vertex, polar(vertex, [56, 0, -32][index], 47), 3);
      if (index === 1) {
        line(ctx, [40, 53], [51, 53]);
        line(ctx, [51, 53], [51, 64]);
      }
    },
    'angle-rays'(ctx, { rotation, degrees }, accent) {
      line(ctx, optionCentre, polar(optionCentre, rotation, 33), 3);
      circle(ctx, optionCentre, 3, true);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = accent;
      line(ctx, optionCentre, polar(optionCentre, rotation + degrees, 33), 3);
    },
    direction(ctx, { index }) {
      circle(ctx, optionCentre, 4, true);
      arrow(ctx, optionCentre, index * 90, 28);
    },
    'direction-pair'(ctx, { index }) {
      const start = [[65, 52], [37, 61], [62, 64]][index];
      arrow(ctx, [37, 34], 90, 34);
      arrow(ctx, start, [270, 90, 0][index], 31);
    },
    ends(ctx, { index }) {
      const positions = [[33, 43], optionCentre, [87, 43]];
      positions.forEach(point => circle(ctx, point, 4, true));
      circle(ctx, positions[index * 2], 10);
    },
    'box-side'(ctx, { index }) {
      ctx.strokeRect(37, 20, 46, 46);
      const from = [[37, 20], [83, 20], [83, 66], [37, 66]];
      line(ctx, from[index], from[(index + 1) % 4], 5);
    },
    viewpoint(ctx, { index }) {
      ctx.strokeRect(52, 43, 31, 27);
      line(ctx, [52, 43], [63, 35]);
      line(ctx, [63, 35], [94, 35]);
      line(ctx, [94, 35], [83, 43]);
      line(ctx, [94, 35], [94, 62]);
      line(ctx, [94, 62], [83, 70]);
      arrow(ctx, index ? [15, 55] : [71, 8], index ? 90 : 180, 20);
    },
    'grid-cells'(ctx, { index }, accent) {
      ctx.strokeRect(32, 15, 56, 56);
      line(ctx, [60, 15], [60, 71]);
      line(ctx, [32, 43], [88, 43]);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(36, 19, 20, 20);
      ctx.strokeRect(index === 1 ? 36 : 64, index === 0 ? 19 : 47, 20, 20);
    },
    queue(ctx, { index }) {
      arrow(ctx, [91, 63], 270, 62);
      const positions = [[33, 35], [60, 35], [87, 35]];
      positions.forEach(point => circle(ctx, point, 5, true));
      circle(ctx, positions[index], 10);
    },
    'cut-rope'(ctx, { index }) {
      ctx.beginPath();
      ctx.lineWidth = 4;
      ctx.moveTo(20, 43);
      if (index) {
        ctx.quadraticCurveTo(36, 24, 52, 43);
        ctx.moveTo(68, 43);
        ctx.quadraticCurveTo(84, 62, 100, 43);
      } else {
        ctx.bezierCurveTo(45, 11, 75, 75, 100, 43);
      }
      ctx.stroke();
    },
    'box-contents'(ctx, { index }) {
      ctx.strokeRect(30, 18, 60, 50);
      if (index === 2) return;
      circle(ctx, [47, 43], 6, true);
      if (index) ctx.fillRect(67, 37, 12, 12);
      else circle(ctx, [73, 43], 6, true);
    },
    scale(ctx, { index }) {
      line(ctx, [16, 30], [82, 30]);
      line(ctx, [49, 30], [49, 66]);
      line(ctx, [34, 66], [64, 66]);
      for (const x of [24, 74]) {
        line(ctx, [x, 30], [x, 42]);
        line(ctx, [x - 12, 54], [x, 42]);
        line(ctx, [x + 12, 54], [x, 42]);
        line(ctx, [x - 12, 54], [x + 12, 54]);
      }
      const positions = [[102, 61], [24, 48], [74, 48]];
      positions.forEach(point => circle(ctx, point, 3));
      circle(ctx, positions[index], 7, true);
    },
    'clock-hand'(ctx, { index }) {
      circle(ctx, optionCentre, 32);
      circle(ctx, optionCentre, 3, true);
      arrow(ctx, optionCentre, 30, index ? 27 : 16);
    },
    'clock-position'(ctx, { from, range, short }, accent) {
      circle(ctx, optionCentre, 36);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '11px system-ui, sans-serif';
      for (let hour = 1; hour <= 12; hour++) ctx.fillText(String(hour), ...polar(optionCentre, hour * 30, 29));
      if (range) {
        const start = (from * 30 - 90) * Math.PI / 180;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(...optionCentre, 20, start, start + Math.PI / 6);
        ctx.stroke();
      } else {
        circle(ctx, optionCentre, 3, true);
        arrow(ctx, optionCentre, from * 30, short ? 14 : 22);
      }
    },
    color(ctx, { name }) {
      ctx.fillStyle = { red: '#be4642', yellow: '#e6ba3b', blue: '#3b75b7', green: '#448156' }[name];
      circle(ctx, optionCentre, 22, true);
      circle(ctx, optionCentre, 22);
    }
  };

  function drawOption(canvas, diagram) {
    canvas.width = 240;
    canvas.height = 172;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const style = getComputedStyle(canvas);
    ctx.scale(2, 2);
    ctx.fillStyle = style.color;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    optionPainters[diagram.kind](ctx, diagram, style.getPropertyValue('--project-focus').trim());
  }

  function elapsedClockLabels({ hour, minute, remaining }) {
    const start = `${hour}:00`;
    const activity = `${hour}:${String(minute).padStart(2, '0')}`;
    const end = `${hour + 1}:00`;
    return {
      whole: `${start} → ${end}`, elapsed: `已过 ${minute} 分钟`, elapsedRange: `${start} → ${activity}`,
      remaining: remaining === null ? '还差 ？分钟' : `还差 ${remaining} 分钟`, remainingRange: `${activity} → ${end}`
    };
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
      paint(ctx, { hour, minute, hide }) {
        const centre = [115, 115];
        circle(ctx, centre, 106);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let mark = 0; mark < 60; mark++) {
          const major = mark % 5 === 0;
          line(ctx, polar(centre, mark * 6, 101), polar(centre, mark * 6, major ? 93 : 97), major ? 2 : 1);
          if (major) ctx.fillText(String(mark / 5 || 12), ...polar(centre, mark * 6, 81));
        }
        if (hide !== 'hour') line(ctx, centre, polar(centre, hour * 30 + minute * .5, 51), 6);
        if (hide !== 'minute') line(ctx, centre, polar(centre, minute * 6, 73), 3);
        circle(ctx, centre, 4, true);
      }
    },
    'review-elapsed-clock': {
      label(diagram) {
        const labels = elapsedClockLabels(diagram);
        return `钟面按顺时针走一圈：${labels.whole}，共 60 分钟。${labels.elapsedRange}，${labels.elapsed}；${labels.remainingRange}，${labels.remaining}。`;
      },
      size: [300, 344],
      paint(ctx, diagram, style) {
        const centre = [150, 174];
        const radius = 113;
        const angle = minute => minute * Math.PI / 30 - Math.PI / 2;
        const ink = ctx.fillStyle;
        const elapsedColor = style.getPropertyValue('--project-focus').trim() || ink;
        const remainingColor = style.getPropertyValue('--project-primary').trim() || ink;
        const arc = (from, to, color) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(...centre, radius, angle(from), angle(to));
          ctx.stroke();
        };
        const labels = elapsedClockLabels(diagram);

        ctx.save();
        ctx.translate(centre[0] - 115, centre[1] - 115);
        figures.clock.paint(ctx, diagram);
        ctx.restore();
        arc(0, diagram.minute, elapsedColor);
        arc(diagram.minute, 60, remainingColor);

        const mark = polar(centre, diagram.minute * 6, radius);
        ctx.fillStyle = elapsedColor;
        circle(ctx, mark, 5.5, true);
        ctx.strokeStyle = ink;
        line(ctx, [150, 49], polar(centre, 0, radius), 1.5);
        ctx.fillStyle = ink;
        circle(ctx, polar(centre, 0, radius), 5.5, true);
        ctx.textAlign = 'center';
        ctx.font = '650 20px system-ui, sans-serif';
        ctx.fillText(labels.whole, 150, 24);
        ctx.font = '16px system-ui, sans-serif';
        ctx.fillText('一圈 60 分钟', 150, 45);

        for (const [x, color, duration, range] of [
          [76, elapsedColor, labels.elapsed, labels.elapsedRange],
          [224, remainingColor, labels.remaining, labels.remainingRange]
        ]) {
          ctx.fillStyle = color;
          ctx.font = '650 17px system-ui, sans-serif';
          ctx.fillText(duration, x, 313);
          ctx.fillStyle = ink;
          ctx.font = '15px system-ui, sans-serif';
          ctx.fillText(range, x, 336);
        }
      }
    },
    'clock-pair': {
      label: '左边是开始时刻，右边是结束时刻', size: [480, 230],
      paint(ctx, { start, end }) {
        figures.clock.paint(ctx, start);
        ctx.translate(250, 0);
        figures.clock.paint(ctx, end);
      }
    },
    'review-ruler': {
      label: ({ known, fromRight }) => `厘米尺，标记${fromRight ? '右' : '左'}端刻度 ${known}`,
      size: [350, 76],
      paint(ctx, { known }) {
        const x = value => 20 + value * 25;
        ctx.strokeRect(10, 31, 320, 36);
        ctx.textAlign = 'center';
        for (let value = 0; value <= 12; value++) {
          line(ctx, [x(value), 31], [x(value), 45]);
          ctx.fillText(String(value), x(value), 61);
        }
        circle(ctx, [x(known), 17], 5, true);
        line(ctx, [x(known), 20], [x(known), 30]);
      }
    },
    'review-grid': {
      label({ rows, columns, highlight }) {
        const grid = `${rows} 行 ${columns} 列的方格`;
        if (!highlight) return grid;
        const { row, column, width, height } = highlight;
        return `${grid}，从第 ${row + 1} 行第 ${column + 1} 列框出宽 ${width} 格、高 ${height} 格的长方形`;
      },
      size: [280, 145],
      paint(ctx, { rows, columns, highlight }, style) {
        const cell = Math.min(220 / columns, 104 / rows, 43);
        const left = (280 - cell * columns) / 2;
        const top = (145 - cell * rows) / 2;
        const outline = highlight && [
          left + highlight.column * cell, top + highlight.row * cell, highlight.width * cell, highlight.height * cell
        ];
        if (outline) {
          ctx.fillStyle = style.getPropertyValue('--project-soft').trim();
          ctx.fillRect(...outline);
        }
        for (let row = 0; row <= rows; row++) line(ctx, [left, top + row * cell], [left + cell * columns, top + row * cell]);
        for (let col = 0; col <= columns; col++) line(ctx, [left + col * cell, top], [left + col * cell, top + cell * rows]);
        if (outline) {
          ctx.strokeStyle = style.getPropertyValue('--project-primary').trim();
          ctx.lineWidth = 4;
          ctx.strokeRect(...outline);
        }
      }
    },
    'review-ring': {
      label: ({ gap }) => `首尾相接的一圈，相邻位置间隔 ${gap}`, size: [255, 160],
      paint(ctx, { gap }) {
        circle(ctx, [125, 80], 57);
        circle(ctx, [125, 23], 5, true);
        circle(ctx, [174, 51], 5, true);
        ctx.textAlign = 'center';
        ctx.fillText('起点', 125, 17);
        ctx.fillText(gap, 181, 30);
      }
    },
    'review-cake': {
      label: ({ cuts }) => `圆形蛋糕，用直线切 ${cuts} 刀的示意`, size: [226, 137],
      paint(ctx, { cuts }) {
        circle(ctx, [112, 64], 51);
        line(ctx, [61, 64], [163, 64], 3);
        ctx.textAlign = 'center';
        ctx.fillText(`共切 ${cuts} 刀`, 112, 131);
      }
    },
    'review-solid': {
      label: ({ type, side }) => `${['圆柱', '圆锥', '长方体'][type]}，从${side ? '侧面' : '上方'}观察`, size: [245, 160],
      paint(ctx, { type, side }) {
        const oval = y => {
          ctx.beginPath();
          ctx.ellipse(120, y, 35, 10, 0, 0, 2 * Math.PI);
          ctx.stroke();
        };
        if (type === 2) {
          ctx.strokeRect(81, 73, 64, 51);
          line(ctx, [81, 73], [99, 57]);
          line(ctx, [99, 57], [163, 57]);
          line(ctx, [163, 57], [145, 73]);
          line(ctx, [163, 57], [163, 108]);
          line(ctx, [163, 108], [145, 124]);
        } else {
          oval(113);
          if (type === 0) oval(64);
          line(ctx, [85, 113], type === 0 ? [85, 64] : [120, 53]);
          line(ctx, [155, 113], type === 0 ? [155, 64] : [120, 53]);
        }
        ctx.textAlign = 'center';
        ctx.fillText(side ? '从侧面看' : '从正上方看', side ? 45 : 120, side ? 75 : 19);
        if (side) {
          line(ctx, [28, 88], [70, 88]);
          line(ctx, [65, 83], [70, 88]);
          line(ctx, [65, 93], [70, 88]);
        } else {
          line(ctx, [120, 26], [120, 47]);
          line(ctx, [115, 42], [120, 47]);
          line(ctx, [125, 42], [120, 47]);
        }
      }
    },
    'review-climb': {
      label: ({ up, down }) => `白天向上 ${up} 米，没到顶时夜里向下 ${down} 米`, size: [260, 118],
      paint(ctx, { up, down }) {
        line(ctx, [130, 14], [130, 104], 5);
        line(ctx, [112, 104], [148, 104]);
        line(ctx, [110, 88], [110, 38]);
        line(ctx, [105, 43], [110, 38]);
        line(ctx, [115, 43], [110, 38]);
        line(ctx, [150, 37], [150, 65]);
        line(ctx, [145, 60], [150, 65]);
        line(ctx, [155, 60], [150, 65]);
        ctx.fillText(`白天 ${up} 米`, 24, 62);
        ctx.fillText(`夜里 ${down} 米`, 169, 58);
      }
    },
    'review-balance': {
      label: ({ count, situation }) => `左右盘各 ${count} 个球，${['两边平衡', '左盘较轻', '右盘较轻'][situation]}，另有一组没称`,
      size: [300, 154],
      paint(ctx, { count, situation }) {
        const incline = [0, 12, -12][situation];
        line(ctx, [150, 42], [150, 110], 4);
        line(ctx, [130, 110], [170, 110], 4);
        line(ctx, [64, 42 - incline], [236, 42 + incline]);
        ctx.textAlign = 'center';
        for (const [x, y] of [[64, 42 - incline], [236, 42 + incline]]) {
          line(ctx, [x, y], [x - 21, y + 23]);
          line(ctx, [x, y], [x + 21, y + 23]);
          line(ctx, [x - 30, y + 26], [x + 30, y + 26]);
          ctx.fillText(`${count} 个球`, x, y + 44);
        }
        ctx.fillText(`${['两边平衡', '左轻', '右轻'][situation]} · 另有一组没称`, 150, 143);
      }
    },
    'review-route': {
      label: ({ directions, distances, names }) => [names?.[0] ?? '起点', ...directions.map((value, index) =>
        `向${['北', '东', '南', '西'][value]}${distances ? ` ${distances[index]} 米` : ''}`), names?.[1] ?? '终点'].join('，'),
      size: [320, 190],
      paint(ctx, { directions, distances, names }) {
        const points = [[151, 101]];
        directions.forEach((value, index) => points.push(polar(points[index], value * 90, distances ? 56 + 2 * distances[index] : 61)));
        ctx.textAlign = 'center';
        ctx.fillText('北 ↑', 283, 27);
        directions.forEach((value, index) => {
          const start = points[index];
          const end = points[index + 1];
          line(ctx, start, end, 2.5);
          for (const turn of [-30, 30]) line(ctx, end, polar(end, value * 90 + 180 + turn, 9));
          if (distances) ctx.fillText(`${distances[index]} 米`, (start[0] + end[0]) / 2 + (value % 2 ? 0 : -20),
            (start[1] + end[1]) / 2 - (value % 2 ? 8 : 0));
        });
        points.forEach((point, index) => {
          circle(ctx, point, 3.5, true);
          if (index === 0 || index === points.length - 1) ctx.fillText(names?.[Number(index !== 0)] ??
            (index ? '到达' : '出发'), point[0], point[1] + (point[1] > 158 ? -11 : 19));
        });
      }
    }
  };

  function node(tag, className = '', label) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (label !== undefined) {
      element.textContent = label;
      element.dataset.pinyin = '';
    }
    return element;
  }

  function renderTimeline({ points, duration }) {
    const figure = node('figure', 'review-timeline');
    figure.setAttribute('role', 'img');
    const labels = points.map(({ label, value }) => [label, value].filter(Boolean).join(' '));
    figure.setAttribute('aria-label', ['时间轴，从左到右', ...labels, duration].filter(Boolean).join('，'));
    const track = node('div', 'review-timeline-track');
    if (points.length > 2 || duration) track.dataset.detail = '';
    points.forEach(({ label, value, position }, index) => {
      const point = node('div', 'review-time-point');
      point.style.setProperty('--time-position', `${position * 100}%`);
      if (index > 0 && index < points.length - 1) point.dataset.middle = '';
      point.append(node('span', 'review-time-label', label));
      if (value) point.append(node('span', 'review-time-value', value));
      track.append(point);
    });
    if (duration) track.append(node('span', 'review-time-duration', duration));
    figure.append(track);
    return figure;
  }

  function renderRectanglePositions(placeholder, { rows, columns, width, height, positions, index, count }) {
    const figure = node('figure', 'review-rectangle-positions');
    const diagram = node('div');
    const progress = node('span', 'review-rectangle-position');
    progress.setAttribute('role', 'status');
    const previous = node('button', 'secondary', '上个位置');
    const next = node('button', 'secondary', '下个位置');
    const controls = node('div', 'review-rectangle-controls');
    let position = 0;
    function show() {
      const [row, column] = positions[position];
      render(diagram, { kind: 'review-grid', rows, columns, highlight: { row, column, width, height } });
      progress.textContent = `位置 ${position + 1} / ${positions.length}`;
      progress.dataset.pinyin = '';
      window.PinyinAid.annotate(progress);
      previous.setAttribute('aria-disabled', String(position === 0));
      next.setAttribute('aria-disabled', String(position === positions.length - 1));
    }
    for (const [button, delta] of [[previous, -1], [next, 1]]) {
      button.type = 'button';
      button.addEventListener('click', () => {
        const target = position + delta;
        if (!positions[target]) return;
        position = target;
        show();
      });
    }
    controls.append(previous, progress, next);
    figure.append(node('figcaption', '', `第 ${index} / ${count} 类`), diagram);
    if (positions.length > 1) figure.append(controls);
    placeholder.replaceChildren(figure);
    show();
  }

  function renderAllocation({ shape, capacity, per, item, seats, groups }) {
    const figure = node('figure', 'review-allocation');
    figure.dataset.shape = shape;
    for (const { label, count, occupied, stage } of groups) {
      const panel = node('div', 'review-allocation-panel');
      panel.dataset.stage = stage;
      panel.setAttribute('role', 'img');
      const empty = capacity - occupied;
      const places = node('div', 'review-allocation-places');
      places.setAttribute('aria-hidden', 'true');
      const upper = Math.ceil(capacity / 2);
      places.style.setProperty('--place-columns', String(upper));
      const onFoot = stage === 'waiting';
      const itemClass = seats ? 'review-allocation-person' : 'review-allocation-item';
      for (let index = 0; index < (onFoot ? occupied : capacity); index++) {
        if (seats && !onFoot && index === upper) places.append(node('span', 'review-allocation-surface'));
        places.append(node('span', index < occupied ? itemClass : 'review-allocation-empty'));
      }
      const details = onFoot ? '' : empty ?
        `${occupied} ${item} · 空 ${empty} ${seats ? '座' : '位'}` : `${per} ${capacity} ${item}`;
      panel.setAttribute('aria-label', [label, details, count > 1 ? '图中画出其中一份' : ''].filter(Boolean).join('，'));
      panel.append(node('span', 'review-allocation-name', label), places);
      if (details) panel.append(node('span', 'review-allocation-caption', details));
      figure.append(panel);
    }
    return figure;
  }

  const reviewFigures = {
    'review-flow': () => node('ol', 'review-flow'),
    'review-track': () => node('ol', 'review-track'),
    'review-groups': () => node('figure', 'review-groups'),
    'review-bars': () => node('figure', 'review-bars'),
    animals: () => node('ul', 'review-animals')
  };

  function renderReviewFigure(diagram) {
    const root = reviewFigures[diagram.kind]();
    if (diagram.kind === 'review-flow' || diagram.kind === 'review-track') {
      for (const text of diagram.cells ?? diagram.points) root.append(node('li', '', text));
    } else if (diagram.kind === 'review-groups') {
      for (const { count, each, name, tone, unit = '个点' } of diagram.sets) {
        const section = node('div', 'review-group-set');
        if (tone) section.dataset.tone = tone;
        if (name) {
          const label = node('p', '', name);
          if (tone) label.dataset.pinyin = '';
          section.append(label);
        }
        const groups = node('ul', 'review-dot-sets');
        for (let group = 0; group < count; group++) {
          const item = node('li', 'review-dot-set');
          for (let index = 0; index < each; index++) item.append(node('i'));
          item.setAttribute('aria-label', each ? `${each} ${unit}` : '一个空格');
          groups.append(item);
        }
        section.append(groups);
        root.append(section);
      }
    } else if (diagram.kind === 'review-bars') {
      const max = Math.max(...diagram.rows.map(row => row.parts.reduce((sum, part) => sum + part.size, row.offset ?? 0)));
      for (const { name, parts, offset } of diagram.rows) {
        const row = node('div', 'review-bar-row');
        const label = [name, ...parts.map(part => part.text)].filter(Boolean).join(' · ');
        if (label) row.append(node('p', '', label));
        const track = node('div', 'review-bar-track');
        track.setAttribute('aria-hidden', 'true');
        if (offset) track.style.paddingInlineStart = `${100 * offset / max}%`;
        for (const part of parts) {
          const segment = node('span', 'review-bar-segment');
          if (part.tone) segment.dataset.tone = part.tone;
          segment.style.inlineSize = `${100 * part.size / (max - (offset ?? 0))}%`;
          track.append(segment);
        }
        row.append(track);
        root.append(row);
      }
    } else {
      const { names, icons, total, replaced, highlight = true, pair } = diagram;
      root.setAttribute('aria-label', pair ? '一只鸡和一只兔' : `${total - replaced} 只${names[0]}，${replaced} 只${names[1]}`);
      for (let index = 0; index < total; index++) {
        const type = Number(index < replaced);
        const card = node('li', 'review-animal');
        const changed = highlight && replaced > 0 && index === replaced - 1;
        if (changed) card.dataset.replaced = '';
        const icon = node('span', 'review-animal-icon', icons[type]);
        icon.setAttribute('aria-hidden', 'true');
        const feet = node('div', 'review-animal-legs');
        feet.setAttribute('aria-hidden', 'true');
        for (let leg = 0; leg < (type ? 4 : 2); leg++) {
          const marker = node('i');
          if (changed && leg >= 2) marker.dataset.added = '';
          feet.append(marker);
        }
        card.append(icon, feet, node('span', 'review-animal-name', names[type]));
        root.append(card);
      }
    }
    return root;
  }

  function renderBlockClassification({ target, counts }) {
    const colorNames = { red: '红色', blue: '蓝色' };
    const shapeNames = { triangle: '三角形', circle: '圆形' };
    const blocks = Object.entries(counts).flatMap(([color, shapes]) =>
      Object.entries(shapes).flatMap(([shape, count]) => Array.from({ length: count }, () => ({ color, shape }))));
    const mixed = [...blocks];
    // 固定打散顺序，刷新或进入追问后还能在原位置继续数。
    let seed = mixed.length;
    for (let index = mixed.length - 1; index > 0; index--) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const other = seed % (index + 1);
      [mixed[index], mixed[other]] = [mixed[other], mixed[index]];
    }

    function group(items, title) {
      const area = node('div', 'classification-group');
      if (title) area.append(node('p', '', title));
      const tray = node('div', 'classification-tray');
      if (title) {
        tray.setAttribute('role', 'group');
        tray.setAttribute('aria-label', title);
      }
      for (const { color, shape } of items) {
        const block = node('span', 'classification-block');
        block.dataset.color = color;
        block.dataset.shape = shape;
        block.setAttribute('role', 'img');
        block.setAttribute('aria-label', colorNames[color] + shapeNames[shape]);
        tray.append(block);
      }
      area.append(tray);
      return area;
    }

    function stage(name, title, ...groups) {
      const section = node('section', 'classification-stage');
      section.dataset.classificationStage = name;
      section.append(node('p', 'classification-title', title), ...groups);
      return section;
    }

    const colors = Object.entries(colorNames).map(([color, label]) => group(mixed.filter(block => block.color === color), label));
    const selected = blocks.filter(block => block.color === target);
    const shapes = Object.entries(shapeNames).map(([shape, label]) => group(selected.filter(block => block.shape === shape), label));
    const figure = node('figure', 'block-classification');
    const stages = node('div', 'classification-stages');
    stages.append(stage('mixed', '分类前', group(mixed)),
      stage('color', '先按颜色分', ...colors),
      stage('shape', `${colorNames[target]}积木按形状分`, ...shapes));
    figure.append(node('figcaption', '', '一个图形代表一块积木。'), stages);
    return figure;
  }

  function renderFlagRoad({ length, gap, showExample, showAnswer, exampleStep, showOriginalHeading, highlightEnds }) {
    const figure = node('figure', 'review-flag-road');
    figure.toggleAttribute('data-example', showExample);
    figure.toggleAttribute('data-complete', showAnswer);

    function road(distance, step, complete, mode) {
      const track = node('div', 'flag-road-track');
      const segments = distance / step;
      const practiceExample = mode === 'segments' || mode === 'flags';
      const marks = complete ? Array.from({ length: segments + 1 }, (_, index) => index * step) : [0, step, distance];
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', practiceExample ? `旗位在 ${marks.join('、')} 米处，相邻旗位之间是一段。` :
        `从 0 米到 ${distance} 米，每隔 ${step} 米插旗，两端都插` +
        (complete ? `，共 ${segments} 段、${segments + 1} 面旗` : '，中间部分旗位省略'));
      const line = node('div', 'flag-road-line');
      if (complete) {
        for (let index = 0; index < segments; index++) {
          const segment = node('span', 'flag-road-segment');
          if (mode === 'example' || mode === 'flags') {
            segment.append(node('span', 'flag-road-segment-label', `第 ${index + 1} 段`));
          }
          line.append(segment);
        }
      } else {
        line.append(node('span', 'flag-road-stroke'), node('span', 'flag-road-omitted', '…'), node('span', 'flag-road-stroke'));
      }
      track.append(line);
      for (const mark of marks) {
        const position = node('span', 'flag-road-position');
        position.style.setProperty('--flag-road-position', `${100 * mark / distance}%`);
        const point = node('span', 'flag-road-point');
        point.toggleAttribute('data-highlight', mode === 'flags' || (mode === 'ends' && (mark === 0 || mark === distance)));
        position.append(point);
        if (mark <= step || mark === distance) {
          position.append(node('span', 'flag-road-distance', mark === distance ? `${mark} 米` : String(mark)));
        }
        track.append(position);
      }
      return track;
    }

    if (exampleStep) {
      const example = node('div', 'flag-road-example');
      example.append(road(exampleStep.length, exampleStep.gap, true, exampleStep.stage));
      if (exampleStep.hint) {
        const hint = node('p', 'flag-road-explanation', exampleStep.hint);
        hint.setAttribute('role', 'status');
        example.append(hint);
      }
      figure.append(example);
      return figure;
    }
    if (showExample) {
      const example = node('div', 'flag-road-example');
      example.append(node('p', 'flag-road-heading', '先看小例子'), road(2, 1, true, 'example'),
        node('p', 'flag-road-explanation', '起点先插 1 面，每走完一段再插 1 面。2 段就有 3 面旗。'));
      figure.append(example);
    }
    const original = node('div', 'flag-road-actual');
    if (showExample || showOriginalHeading) original.append(node('p', 'flag-road-heading', '回到原题'));
    original.append(road(length, gap, showAnswer, highlightEnds ? 'ends' : undefined));
    figure.append(original);
    return figure;
  }

  function renderPeriodFlags({ redEvery, blueEvery, positions, complete }) {
    const figure = node('figure', 'review-period-flags');
    figure.toggleAttribute('data-complete', complete);
    function flag(color) {
      const icon = node('span', 'review-period-flag');
      icon.dataset.color = color;
      icon.setAttribute('aria-hidden', 'true');
      return icon;
    }
    const legend = node('figcaption', 'review-period-legend');
    for (const [color, label, interval] of [['red', '红旗', redEvery], ['blue', '蓝旗', blueEvery]]) {
      const entry = node('span');
      entry.append(flag(color), node('span', '', `${label}每隔 ${interval} 个位置`));
      legend.append(entry);
    }
    const queue = node('ol', 'review-flag-queue');
    queue.setAttribute('role', 'list');
    queue.setAttribute('aria-label', '排队顺序');
    for (const { number, red, blue } of positions) {
      const item = node('li');
      const position = node('span', 'review-flag-position');
      const names = [red && '红旗', blue && '蓝旗'].filter(Boolean);
      position.setAttribute('role', 'img');
      position.setAttribute('aria-label', [`第 ${number} 人`, ...names].join('，'));
      const flags = node('span', 'review-flag-pair');
      if (red) flags.append(flag('red'));
      if (blue) flags.append(flag('blue'));
      position.append(flags, node('span', 'review-flag-number', String(number)));
      item.append(position);
      queue.append(item);
    }
    figure.append(legend, queue);
    return figure;
  }

  function renderQueueComparison({ orders, comparison, duration }) {
    const figure = node('figure', 'review-queue');
    const minimum = Math.min(...orders.map(order => order.total));
    figure.append(node('figcaption', '', '虚线是等待，实线是自己做。只加等待的时间。'));

    function chart(heading, { order, waits, total }) {
      const section = node('section', 'review-queue-chart');
      const header = node('header', 'review-queue-chart-header');
      const title = node('p', 'review-queue-title', heading);
      const sequence = node('p', 'review-queue-sequence', `${order.map(person => person.duration).join(' → ')} 分钟`);
      header.append(title, sequence);
      const finishHeading = node('p', 'review-queue-finish-heading', '做完时（分钟）');
      finishHeading.setAttribute('aria-hidden', 'true');
      const rows = node('ol', 'review-queue-rows');
      order.forEach((person, index) => {
        const row = node('li', 'review-queue-row');
        const caption = node('span', 'review-queue-person', `第 ${index + 1} 人`);
        const track = node('span', 'review-queue-track');
        const finish = waits[index] + person.duration;
        track.setAttribute('aria-label', `先等 ${waits[index]} 分钟，自己做 ${person.duration} 分钟，第 ${finish} 分钟做完`);
        track.setAttribute('role', 'img');
        for (const segment of order.slice(0, index + 1)) {
          const bar = node('span', 'review-queue-segment');
          bar.textContent = segment.duration;
          bar.style.inlineSize = `${100 * segment.duration / duration}%`;
          bar.dataset.person = segment.index;
          bar.dataset.phase = segment === person ? 'working' : 'waiting';
          track.append(bar);
        }
        const finishValue = node('span', 'review-queue-finish');
        finishValue.textContent = finish;
        finishValue.setAttribute('aria-hidden', 'true');
        row.append(caption, track, finishValue);
        rows.append(row);
      });
      const result = node('p', 'review-queue-total', `总等待 ${waits.join(' ＋ ')} ＝ ${total} 分钟${total === minimum ? '（最少）' : ''}`);
      section.append(header, finishHeading, rows, result);
      return section;
    }

    const pager = node('div', 'review-queue-pager');
    pager.setAttribute('role', 'group');
    pager.setAttribute('aria-label', '切换对照排法');
    const previous = node('button', 'secondary', '上一种');
    const next = node('button', 'secondary', '下一种');
    const position = node('span', 'review-queue-position');
    const alternate = node('div', 'review-queue-comparison');
    alternate.id = 'review-queue-comparison';
    alternate.setAttribute('aria-live', 'polite');
    let current = comparison;
    const drawComparison = () => {
      position.textContent = `${current + 1} / ${orders.length}`;
      position.setAttribute('aria-label', `第 ${current + 1} 种，共 ${orders.length} 种`);
      alternate.replaceChildren(chart('对照排法', orders[current]));
      window.PinyinAid.annotate(alternate);
    };
    function turnPage(offset) {
      current = (current + offset + orders.length) % orders.length;
      drawComparison();
    }
    for (const button of [previous, next]) {
      button.type = 'button';
      button.setAttribute('aria-controls', alternate.id);
    }
    previous.addEventListener('click', () => turnPage(-1));
    next.addEventListener('click', () => turnPage(1));
    pager.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turnPage(event.key === 'ArrowLeft' ? -1 : 1);
    });
    pager.append(previous, position, next);
    drawComparison();
    figure.append(chart('题目顺序', orders[0]), pager, alternate);
    return figure;
  }

  function renderLabelBoxes({ labels, things, sourceBox, branches }) {
    const figure = node('figure', 'review-label-boxes');
    figure.dataset.labelStage = branches?.[0].contents ? 'explained' : branches ? 'outcomes' : 'labels';
    const boxes = node('ol', 'review-label-row');
    labels.forEach((label, index) => {
      const box = node('li', 'review-label-box');
      box.toggleAttribute('data-source', index === sourceBox);
      box.append(node('span', 'review-label-number', `${index + 1} 号盒`), node('span', 'review-label-tag', label));
      boxes.append(box);
    });
    figure.append(boxes);
    if (!branches) return figure;

    const root = node('p', 'review-label-root', `从 ${sourceBox + 1} 号盒里摸一次`);
    const tree = node('ul', 'review-label-branches');
    const symbols = { 苹果: '🍎', 梨: '🍐', 红球: '●', 蓝球: '◆' };
    function pictures(contents) {
      const icons = node('span', 'review-label-icons');
      for (const item of contents === '混合' ? things : [contents]) {
        const icon = node('span', '', symbols[item]);
        if (item === '红球' || item === '蓝球') icon.dataset.ball = item === '红球' ? 'red' : 'blue';
        icons.append(icon);
      }
      icons.setAttribute('aria-hidden', 'true');
      return icons;
    }
    for (const { picked, contents } of branches) {
      const branch = node('li', 'review-label-branch');
      const condition = node('p', 'review-label-condition');
      condition.append(pictures(picked), node('span', '', `摸到${picked}`));
      branch.append(condition);
      if (contents) {
        const result = node('ol', 'review-label-result');
        contents.forEach((value, index) => {
          const item = node('li', 'review-label-outcome');
          item.append(node('span', '', `${index + 1} 号`), pictures(value),
            node('span', '', value === '混合' ? '混合' : `全是${value}`));
          result.append(item);
        });
        branch.append(result);
      }
      tree.append(branch);
    }
    figure.append(root, tree);
    return figure;
  }

  function render(placeholder, diagram) {
    if (!diagram) return;
    if (diagram.kind === 'review-flag-road') {
      placeholder.replaceChildren(renderFlagRoad(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'block-classification') {
      placeholder.replaceChildren(renderBlockClassification(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-period-flags') {
      placeholder.replaceChildren(renderPeriodFlags(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-queue') {
      placeholder.replaceChildren(renderQueueComparison(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-label-boxes') {
      placeholder.replaceChildren(renderLabelBoxes(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'rope-ruler') {
      placeholder.innerHTML = window.MathLengthDiagrams.render(diagram);
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-timeline') {
      placeholder.replaceChildren(renderTimeline(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-rectangle-positions') {
      renderRectanglePositions(placeholder, diagram);
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-allocation') {
      placeholder.replaceChildren(renderAllocation(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (Object.hasOwn(reviewFigures, diagram.kind)) {
      placeholder.replaceChildren(renderReviewFigure(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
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
    const figure = figures[diagram.kind];
    const { size, paint } = figure;
    const label = typeof figure.label === 'function' ? figure.label(diagram) : figure.label;
    const canvas = document.createElement('canvas');
    canvas.className = diagram.kind === 'clock' ? 'diagram face' : 'diagram';
    canvas.classList.toggle('cake-overview', diagram.kind === 'review-cake');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    [canvas.width, canvas.height] = size.map(value => value * 2);
    canvas.textContent = label;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      const style = getComputedStyle(placeholder);
      const ink = style.color;
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.font = '14px system-ui, sans-serif';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      paint(ctx, diagram, style);
    }
    placeholder.replaceChildren(canvas);
  }

  window.MathAssessmentDiagrams = Object.freeze({ render, drawOption });
})();
