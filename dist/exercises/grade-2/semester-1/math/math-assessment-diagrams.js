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

  function routePoints(directions, lengths, start) {
    const points = [start];
    directions.forEach((direction, index) => points.push(polar(points[index], direction * 90, lengths[index])));
    return points;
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
      else {
        line(ctx, [29, 66], [60, 18]);
        line(ctx, [60, 18], [91, 66]);
        line(ctx, [91, 66], [29, 66]);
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
    'route-segment'(ctx, { directions, distances, highlight }, accent) {
      const points = routePoints(directions, distances, [0, 0]);
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const left = Math.min(...xs);
      const right = Math.max(...xs);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      const scale = Math.min(84 / (right - left), 52 / (bottom - top));
      const route = points.map(([x, y]) => [optionCentre[0] + (x - (left + right) / 2) * scale,
        optionCentre[1] + (y - (top + bottom) / 2) * scale]);
      const ink = ctx.strokeStyle;
      directions.forEach((direction, index) => {
        const active = highlight === 'both' || highlight === (index === 0 ? 'first' : 'second');
        const end = route[index + 1];
        ctx.strokeStyle = active ? accent : ink;
        ctx.globalAlpha = active ? 1 : .42;
        line(ctx, route[index], end, active ? 4.5 : 2);
        for (const turn of [-30, 30]) line(ctx, end, polar(end, direction * 90 + 180 + turn, 6), active ? 2.5 : 1.5);
      });
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      circle(ctx, route[0], 3.5, true);
      circle(ctx, route[2], 3.5);
      if (highlight === 'both') {
        const [x, y] = route[1];
        ctx.fillStyle = ink;
        ctx.font = '650 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x + 12 * Math.sign(optionCentre[0] - x), y + 12 * Math.sign(optionCentre[1] - y));
      }
    },
    'box-side'(ctx, { index }) {
      ctx.strokeRect(37, 20, 46, 46);
      const from = [[37, 20], [83, 20], [83, 66], [37, 66]];
      line(ctx, from[index], from[(index + 1) % 4], 5);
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
    'clock-position'(ctx, { from, range, short, minute = 0 }, accent) {
      circle(ctx, optionCentre, 36);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '11px system-ui, sans-serif';
      for (let hour = 1; hour <= 12; hour++) ctx.fillText(String(hour), ...polar(optionCentre, hour * 30, 29));
      const shortHand = range || short;
      const hourDegrees = from * 30;
      if (shortHand) {
        // 刚过整点时，区间和整点的短针很接近，用弧线和圆点区分。
        ctx.save();
        ctx.fillStyle = accent;
        ctx.strokeStyle = accent;
        if (range) {
          const start = (hourDegrees - 90) * Math.PI / 180;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(...optionCentre, 22, start, start + Math.PI / 6);
          ctx.stroke();
        } else {
          circle(ctx, polar(optionCentre, hourDegrees, 22), 1.8, true);
        }
        ctx.restore();
      }
      line(ctx, optionCentre, polar(optionCentre, hourDegrees + minute * .5, shortHand ? 17 : 23), shortHand ? 4 : 2.5);
      circle(ctx, optionCentre, 3, true);
    },
    color(ctx, { name }) {
      ctx.fillStyle = { red: '#be4642', yellow: '#e6ba3b', blue: '#3b75b7', green: '#448156' }[name];
      circle(ctx, optionCentre, 22, true);
      circle(ctx, optionCentre, 22);
    }
  };

  function drawOption(canvas, diagram) {
    if (!Object.hasOwn(optionPainters, diagram.kind)) return false;
    canvas.width = 240;
    canvas.height = 172;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const style = getComputedStyle(canvas);
    ctx.scale(2, 2);
    ctx.fillStyle = style.color;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    optionPainters[diagram.kind](ctx, diagram, style.getPropertyValue('--project-focus').trim());
    return true;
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

  function paintDepartureArcLabels(ctx, centre, parts, colors, surface) {
    ctx.font = '650 14px system-ui, sans-serif';
    for (const [index, [from, to]] of parts.entries()) {
      const bearing = (from + to) * 3;
      const anchor = polar(centre, bearing, 108);
      const [naturalX] = polar(centre, bearing, 132);
      const [, y] = polar(centre, bearing, 124);
      const text = `${from - to} 分钟`;
      const half = ctx.measureText(text).width / 2 + 3;
      // 短弧都靠近 12 点时，左右分开标注并用引线指回各自的色带。
      const side = index === 0 ? 1 : -1;
      const nearY = Math.max(0, Math.abs(y - centre[1]) - 9);
      const clearX = nearY < 112 ? Math.sqrt(112 ** 2 - nearY ** 2) + half : 0;
      const room = ctx.canvas.width / 4 - half - 1;
      const offset = Math.min(room, Math.max(Math.abs(naturalX - centre[0]), half + 4, clearX));
      const x = centre[0] + side * offset;
      ctx.strokeStyle = colors[index];
      line(ctx, anchor, [x, y], 1.25);
      ctx.fillStyle = surface;
      ctx.fillRect(x - half, y - 9, 2 * half, 18);
      ctx.fillStyle = colors[index];
      ctx.fillText(text, x, y);
    }
  }

  function paintDepartureClock(ctx, diagram, style) {
    const { minute, rewind, parts } = diagram;
    const centre = [115, 115];
    const radius = 105;
    const accent = style.getPropertyValue('--project-primary').trim();
    const extra = style.getPropertyValue('--project-focus').trim();
    const surface = style.getPropertyValue('--project-surface').trim();
    const colors = [accent, extra];
    const angle = value => (value % 60 - 15) * Math.PI / 30;
    const point = (value, distance = radius) => polar(centre, value % 60 * 6, distance);
    ctx.translate(ctx.canvas.width / 4 - centre[0], ctx.canvas.height / 4 - centre[1]);
    figures.clock.paint(ctx, diagram, style);
    ctx.save();
    if (parts?.length) {
      ctx.lineCap = 'butt';
      ctx.lineWidth = 12;
      ctx.globalAlpha = .35;
      parts.forEach(([from, to], index) => {
        ctx.strokeStyle = colors[index];
        ctx.beginPath();
        ctx.arc(...centre, radius, angle(from), angle(from) - (from - to) * Math.PI / 30, true);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      ctx.lineCap = 'round';
      if (!rewind) {
        const departure = parts.at(-1)[1];
        ctx.strokeStyle = parts.length === 1 ? accent : extra;
        const tip = point(departure);
        line(ctx, point(departure + 1.2, radius - 4), tip, 2);
        line(ctx, tip, point(departure + 1.2, radius + 4), 2);
      }
      if (parts.length === 2) {
        ctx.fillStyle = accent;
        circle(ctx, point(parts[0][1]), 3, true);
      }
    }
    ctx.fillStyle = accent;
    circle(ctx, point(minute), 4, true);
    if (rewind) {
      const selected = minute - rewind.minutes;
      const handle = point(selected, 97);
      ctx.strokeStyle = ctx.fillStyle = extra;
      const tip = point(selected, 72);
      line(ctx, centre, tip, 3);
      ctx.globalAlpha = .35;
      line(ctx, tip, handle, 2);
      ctx.globalAlpha = 1;
      circle(ctx, handle, 7, true);
      ctx.strokeStyle = surface;
      ctx.lineWidth = 1.5;
      circle(ctx, handle, 7);
    }
    if (parts?.length === 2) paintDepartureArcLabels(ctx, centre, parts, colors, surface);
    ctx.restore();
  }

  function paintClockProgress(ctx, centre, { hour, minute, focus }, style) {
    const accent = style.getPropertyValue('--project-primary').trim();
    const extra = style.getPropertyValue('--project-focus').trim();
    const isMinute = focus === 'minute';
    const whole = isMinute ? minute - minute % 5 : (hour % 12) * 5;
    const radius = 94;
    const angle = mark => (mark - 15) * Math.PI / 30;
    const arc = (start, end, color, opacity) => {
      if (end <= start) return;
      ctx.strokeStyle = color;
      ctx.globalAlpha = opacity;
      ctx.lineCap = 'butt';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(...centre, radius, angle(start), angle(end));
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    ctx.save();
    arc(0, whole, accent, .25);
    ctx.fillStyle = accent;
    circle(ctx, polar(centre, 0, radius), 2.5, true);
    if (isMinute) {
      arc(whole, minute, extra, .35);
      ctx.font = '600 11px system-ui, sans-serif';
      for (let mark = 0; mark <= whole; mark += 5) {
        ctx.fillText(String(mark), ...polar(centre, mark * 6, 84));
      }
      ctx.font = '650 14px system-ui, sans-serif';
      ctx.fillStyle = ctx.strokeStyle = extra;
      const remainder = minute - whole;
      for (let offset = 1; offset <= remainder; offset++) {
        const markAngle = (whole + offset) * 6;
        // 扇开小格标签，让每条引线仍指向对应的刻度。
        const labelAngle = markAngle + (offset - (remainder + 1) / 2) * 8;
        const tick = polar(centre, markAngle, 106);
        line(ctx, tick, polar(centre, labelAngle, 117), 1);
        circle(ctx, tick, 2, true);
        ctx.fillText(`+${offset}`, ...polar(centre, labelAngle, 127));
      }
    } else {
      ctx.globalAlpha = .21;
      circle(ctx, polar(centre, whole * 6, 81), 10, true);
    }
    ctx.restore();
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
      label: ({ reviewSeats }) => reviewSeats ? '桌位图，点线圆表示空座，有叉号的桌子停用' : '带座位和停用标记的桌子示意图',
      size: [300, 142],
      paint(ctx, { tables, seats, unavailable, reviewSeats, occupied = 0 }) {
        for (let index = 0; index < tables; index++) {
          const x = 49 + (index % 3) * 100;
          const y = 34 + Math.floor(index / 3) * 71;
          ctx.strokeRect(x - 17, y - 10, 34, 20);
          const offset = reviewSeats ? [29, 23] : [25, 18];
          const places = [[x - offset[0], y], [x + offset[0], y], [x, y - offset[1]], [x, y + offset[1]]];
          for (const spot of places.slice(0, seats)) {
            const filled = index !== unavailable && occupied > 0;
            if (filled) occupied--;
            ctx.save();
            if (reviewSeats && !filled) ctx.setLineDash([1, 3]);
            circle(ctx, spot, reviewSeats ? 6 : 3, !reviewSeats || filled);
            ctx.restore();
          }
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
      label: ({ rays }) => rays.length === 1 ? `实线和虚线「${rays[0]}」从同一个顶点出发` :
        `实线和标为${rays.join('、')}的虚线从同一个顶点出发`, size: [220, 180],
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
      label({ sides, diagonals, focus, showNumbers = true }) {
        if (focus === 'outside') return showNumbers ? `图形外轮廓已高亮，从 1 编号到 ${sides}` : '图形外轮廓已高亮';
        if (focus === 'inside') return showNumbers ? `图形内部线段已高亮，从 1 编号到 ${diagonals}` : '图形内部线段已高亮';
        return '由线段围成的图形';
      },
      size: [260, 160],
      paint(ctx, { sides, tilt, diagonals = 0, focus, showNumbers = true }, style) {
        const centre = [130, 78];
        const vertex = index => polar(centre, tilt * 15 + index * 360 / sides, focus && showNumbers ? 56 : 65);
        const inside = Array.from({ length: diagonals }, (_, index) => [vertex(0), vertex(index + 2)]);
        if (focus) {
          const outer = focus === 'outside';
          const outside = Array.from({ length: sides }, (_, index) => [vertex(index), vertex((index + 1) % sides)]);
          const highlighted = outer ? outside : inside;
          const background = outer ? inside : outside;
          ctx.save();
          ctx.globalAlpha = .28;
          for (const edge of background) line(ctx, ...edge);
          ctx.restore();
          const accent = outer ? style.getPropertyValue('--project-primary').trim() : '#305b91';
          const surface = style.getPropertyValue('--project-surface').trim();
          ctx.strokeStyle = accent;
          for (const edge of highlighted) line(ctx, ...edge, 2.7);
          if (!showNumbers) return;
          ctx.font = '650 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          highlighted.forEach(([start, end], index) => {
            const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
            const dx = outer ? middle[0] - centre[0] : start[1] - end[1];
            const dy = outer ? middle[1] - centre[1] : end[0] - start[0];
            const scale = (outer ? 13 : 8) / Math.hypot(dx, dy);
            const position = [middle[0] + dx * scale, middle[1] + dy * scale];
            ctx.fillStyle = surface;
            circle(ctx, position, 7.5, true);
            ctx.fillStyle = accent;
            ctx.fillText(String(index + 1), ...position);
          });
          return;
        }
        ctx.beginPath();
        ctx.moveTo(...vertex(0));
        for (let index = 1; index < sides; index++) {
          ctx.lineTo(...vertex(index));
        }
        ctx.closePath();
        ctx.lineWidth = 3;
        ctx.stroke();
        for (const edge of inside) line(ctx, ...edge);
      }
    },
    clock: {
      label: '带时针和分针的钟面', size: [230, 230],
      paint(ctx, { hour, minute, hide, focus }, style) {
        const centre = [115, 115];
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (focus) paintClockProgress(ctx, centre, { hour, minute, focus }, style);
        circle(ctx, centre, 106);
        for (let mark = 0; mark < 60; mark++) {
          const major = mark % 5 === 0;
          line(ctx, polar(centre, mark * 6, 101), polar(centre, mark * 6, major ? 93 : 97), major ? 2 : 1);
          if (major) ctx.fillText(String(mark / 5 || 12), ...polar(centre, mark * 6, focus === 'minute' ? 66 : 81));
        }
        const hands = focus === 'hour' ? ['minute', 'hour'] : ['hour', 'minute'];
        for (const hand of hands) {
          if (hand === hide) continue;
          ctx.globalAlpha = focus && focus !== hand ? .32 : 1;
          if (hand === 'hour') line(ctx, centre, polar(centre, hour * 30 + minute * .5, 51), 6);
          else line(ctx, centre, polar(centre, minute * 6, 73), 3);
        }
        ctx.globalAlpha = 1;
        circle(ctx, centre, 4, true);
      }
    },
    'review-clock-reading': {
      label({ hour, minute, focus }) {
        if (focus === 'hour') return `短针从 12 顺时针走，最后经过的小时刻度是 ${hour}`;
        const remainder = minute % 5;
        const labels = Array.from({ length: remainder }, (_, index) => `+${index + 1}`);
        return `长针从 12 顺时针走，每大格 5 分钟，到 ${minute - remainder} 分${remainder ? `，再数小格 ${labels.join('、')}` : ''}`;
      },
      size: [282, 282],
      paint(ctx, diagram, style) {
        ctx.translate(26, 26);
        figures.clock.paint(ctx, diagram, style);
      }
    },
    'review-departure-clock': {
      label: ({ hour, minute, arrivalLabel, parts, rewind }) => {
        const time = `${arrivalLabel}时刻的钟面，${hour} 时 ${minute} 分`;
        if (parts) return `${time}，沿色带逆时针往回数，${parts.map(([from, to]) => `${from - to} 分钟`).join('，再往回 ')}`;
        return rewind ? `${time}，带圆点的长针可以往回拨` : time;
      },
      size: ({ rewind, parts }) => rewind || parts?.length === 2 ? [328, 280] : [244, 244], paint: paintDepartureClock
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
    'paper-angle-grid': {
      label: ({ stage }) => ['方格中的顶点已高亮', '从顶点向右画出的第一条边已高亮',
        '从同一个顶点画出的第二条边已高亮', '画出的两条边和用虚线标出的直角参考边'][stage] ?? '有一个给定顶点的方格纸',
      size: [280, 186],
      paint(ctx, { vertex, secondSide, stage }, style) {
        const point = ([column, row]) => [16 + column * 31, 16 + row * 31];
        const [column, row] = vertex;
        const start = point(vertex);
        const focus = style.getPropertyValue('--project-focus').trim();
        const ink = ctx.strokeStyle;
        ctx.save();
        ctx.globalAlpha = .38;
        ctx.strokeStyle = style.getPropertyValue('--project-muted').trim();
        for (let y = 0; y <= 5; y++) line(ctx, point([0, y]), point([8, y]), 1);
        for (let x = 0; x <= 8; x++) line(ctx, point([x, 0]), point([x, 5]), 1);
        ctx.restore();
        if (stage === 3) {
          ctx.strokeStyle = style.getPropertyValue('--project-muted').trim();
          ctx.setLineDash([5, 4]);
          line(ctx, start, point([column, .35]), 2);
          ctx.setLineDash([]);
          const [x, y] = start;
          line(ctx, [x, y - 13], [x + 13, y - 13], 1.5);
          line(ctx, [x + 13, y - 13], [x + 13, y], 1.5);
        }
        if (stage >= 1) {
          ctx.strokeStyle = stage === 1 ? focus : ink;
          line(ctx, start, point([column + 3, row]), 3.5);
        }
        if (stage >= 2) {
          ctx.strokeStyle = focus;
          line(ctx, start, point([column + secondSide[0], row + secondSide[1]]), 3.5);
        }
        ctx.fillStyle = stage === 0 ? focus : ink;
        circle(ctx, start, stage === 0 ? 6 : 4.5, true);
      }
    },
    'review-grid': {
      label({ rows, columns, highlight, markRightAngles }) {
        if (markRightAngles) return `用 ${columns} 个正方形拼成的长方形外框，四个直角已高亮`;
        const grid = `${rows} 行 ${columns} 列的方格`;
        if (!highlight) return grid;
        const { row, column, width, height } = highlight;
        return `${grid}，从第 ${row + 1} 行第 ${column + 1} 列框出宽 ${width} 格、高 ${height} 格的长方形`;
      },
      size: [280, 145],
      paint(ctx, { rows, columns, highlight, markRightAngles }, style) {
        const cell = Math.min(220 / columns, 104 / rows, 43);
        const left = (280 - cell * columns) / 2;
        const top = (145 - cell * rows) / 2;
        const right = left + cell * columns;
        const bottom = top + cell * rows;
        if (markRightAngles) {
          ctx.lineWidth = 2;
          ctx.strokeRect(left, top, right - left, bottom - top);
          const mark = cell * .22;
          ctx.strokeStyle = style.getPropertyValue('--project-focus').trim();
          ctx.lineWidth = 3;
          for (const [x, dx] of [[left, mark], [right, -mark]]) {
            for (const [y, dy] of [[top, mark], [bottom, -mark]]) {
              ctx.beginPath();
              ctx.moveTo(x + dx, y);
              ctx.lineTo(x, y);
              ctx.lineTo(x, y + dy);
              ctx.stroke();
            }
          }
          return;
        }
        const outline = highlight && [
          left + highlight.column * cell, top + highlight.row * cell, highlight.width * cell, highlight.height * cell
        ];
        if (outline) {
          ctx.fillStyle = style.getPropertyValue('--project-soft').trim();
          ctx.fillRect(...outline);
        }
        for (let row = 0; row <= rows; row++) line(ctx, [left, top + row * cell], [right, top + row * cell]);
        for (let col = 0; col <= columns; col++) line(ctx, [left + col * cell, top], [left + col * cell, bottom]);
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
        const lengths = directions.map((_, index) => distances ? 56 + 2 * distances[index] : 61);
        const points = routePoints(directions, lengths, [151, 101]);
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

  function departureClockDial(canvas, hour, arrivalMinute, { minutes, limit, onChange }, redraw) {
    const dial = node('div', 'departure-clock-dial');
    const badge = node('span', 'departure-clock-minutes');
    badge.setAttribute('aria-hidden', 'true');
    const count = node('strong', '', minutes);
    badge.append(count, node('span', '', ' 分钟'));
    dial.append(canvas, badge);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', String(limit));
    const centre = [canvas.width / 4, canvas.height / 4];

    let saved = minutes;
    const clamp = value => Math.max(0, Math.min(value, limit));
    const update = value => {
      minutes = Math.round(clamp(value));
      const parts = window.MathReviewVisuals.departureClockParts(hour * 60 + arrivalMinute, minutes);
      let description = `已往回 ${minutes} 分钟`;
      if (parts.length === 2) {
        const [whole, remainder] = parts.map(([from, to]) => from - to);
        description += `，到 ${hour}:00 用了 ${whole} 分钟，再往回 ${remainder} 分钟`;
      }
      count.textContent = minutes;
      canvas.setAttribute('aria-valuenow', String(minutes));
      canvas.setAttribute('aria-valuetext', description);
      const [x, y] = polar(centre, (arrivalMinute - minutes) * 6 + 36, 49);
      badge.style.left = `${x / centre[0] * 50}%`;
      badge.style.top = `${y / centre[1] * 50}%`;
      redraw(minutes, parts);
    };
    const save = () => {
      if (minutes === saved) return;
      onChange(minutes);
      saved = minutes;
    };
    let drag;
    const stepByKey = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
    canvas.addEventListener('keydown', event => {
      const step = stepByKey[event.key];
      if (!step || drag) return;
      event.preventDefault();
      update(minutes + step);
      save();
    });
    const pointerAngle = event => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      return Math.hypot(x, y) < rect.width * .08 ? null : Math.atan2(y, x);
    };
    const move = event => {
      if (event.pointerId !== drag?.id) return;
      const angle = pointerAngle(event);
      if (angle !== null && drag.angle !== null) {
        // 把两次指针方向的差折回半圈以内，跨过 12 点时仍继续累计。
        const turn = (drag.angle - angle + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
        drag.value = clamp(drag.value + turn * 30 / Math.PI);
        if (Math.round(drag.value) !== minutes) update(drag.value);
      }
      drag.angle = angle;
    };
    const stop = event => {
      if (event.pointerId !== drag?.id) return;
      drag = undefined;
      save();
    };
    canvas.addEventListener('pointerdown', event => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      canvas.focus({ preventScroll: true });
      drag = { id: event.pointerId, angle: pointerAngle(event), value: minutes };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', event => { move(event); stop(event); });
    canvas.addEventListener('lostpointercapture', stop);
    canvas.addEventListener('pointercancel', stop);
    update(minutes);
    return dial;
  }

  function renderDepartureClock({ hour, minute, arrivalLabel, departureLabel, durationLabel, parts, rewind }, canvas, redraw) {
    const formatTime = value => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
    const figure = node('figure', 'review-departure-clock');
    const caption = node('figcaption', 'departure-clock-caption');
    const destination = parts ? formatTime(parts.at(-1)[1]) : '？';
    caption.append(node('span', '', `${arrivalLabel} ${formatTime(hour * 60 + minute)}`),
      node('span', '', `${departureLabel} ${destination}`), node('span', 'departure-clock-duration', durationLabel));
    if (rewind) {
      figure.append(node('p', 'departure-clock-instruction', '拖动带圆点的长针往回拨。'), departureClockDial(canvas, hour, minute, rewind, redraw));
    } else {
      figure.append(canvas);
    }
    figure.append(caption);
    return figure;
  }

  function renderTimeline({ points }) {
    const figure = node('figure', 'review-timeline');
    figure.setAttribute('role', 'img');
    const labels = points.map(({ label, value }) => [label, value].filter(Boolean).join(' '));
    figure.setAttribute('aria-label', ['时间轴，从左到右', ...labels].join('，'));
    const track = node('div', 'review-timeline-track');
    if (points.length > 2) track.dataset.detail = '';
    points.forEach(({ label, value, position }, index) => {
      const point = node('div', 'review-time-point');
      point.style.setProperty('--time-position', `${position * 100}%`);
      if (index > 0 && index < points.length - 1) point.dataset.middle = '';
      point.append(node('span', 'review-time-label', label));
      if (value) point.append(node('span', 'review-time-value', value));
      track.append(point);
    });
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
    if (seats) figure.dataset.seats = '';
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
      if (diagram.kind === 'review-track' && diagram.equalSpacing) {
        const figure = node('figure', 'review-sequence-track');
        figure.style.setProperty('--sequence-columns', diagram.points.length);
        figure.append(root);
        if (diagram.showNeighborGap) {
          const gap = node('span', 'review-track-gap', '?');
          const [left, right] = diagram.points;
          gap.setAttribute('role', 'img');
          gap.setAttribute('aria-label', `${left} 和 ${right} 相差多少？`);
          figure.append(gap);
        }
        return figure;
      }
    } else if (diagram.kind === 'review-groups') {
      let groups;
      for (const { count, each, name, tone, occupied = 0, unit = '个点' } of diagram.sets) {
        if (!groups || tone !== 'remainder-dots') {
          const section = node('div', 'review-group-set');
          if (tone) section.dataset.tone = tone;
          if (name) {
            const label = node('p', '', name);
            if (tone) label.dataset.pinyin = '';
            section.append(label);
          }
          groups = node('ul', 'review-dot-sets');
          section.append(groups);
          root.append(section);
        }
        for (let group = 0; group < count; group++) {
          const item = node('li', 'review-dot-set');
          if (tone) item.dataset.tone = tone;
          const seated = Math.max(0, Math.min(each, occupied - group * each));
          for (let index = 0; index < each; index++) {
            const dot = node('i');
            if (index < seated) dot.dataset.occupied = '';
            item.append(dot);
          }
          item.setAttribute('aria-label', seated ? `${each} ${unit}，已坐 ${seated} 人` : each ? `${each} ${unit}` : '一个空格');
          groups.append(item);
        }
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

  const blockColors = { red: '红色', blue: '蓝色' };
  const blockShapes = { triangle: '三角形', circle: '圆形', square: '方形' };

  function classificationGroup(items, title) {
    const area = node('div', 'classification-group');
    if (title) area.append(node('p', '', title));
    const tray = node('div', 'classification-tray');
    if (title) {
      tray.setAttribute('role', 'group');
      tray.setAttribute('aria-label', title);
    }
    for (const { color, shape, size } of items) {
      const block = node('span', 'classification-block');
      block.dataset.color = color;
      block.dataset.shape = shape;
      if (size) block.dataset.size = size;
      block.setAttribute('role', 'img');
      const sizeName = size === 'large' ? '大' : size === 'small' ? '小' : '';
      block.setAttribute('aria-label', `${sizeName}${blockColors[color]}${blockShapes[shape]}积木`);
      tray.append(block);
    }
    area.append(tray);
    return area;
  }

  function renderBlockClassification({ target, counts }) {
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

    function stage(name, title, ...groups) {
      const section = node('section', 'classification-stage');
      section.dataset.classificationStage = name;
      section.append(node('p', 'classification-title', title), ...groups);
      return section;
    }

    const colors = Object.entries(blockColors).map(([color, label]) => classificationGroup(mixed.filter(block => block.color === color), label));
    const selected = blocks.filter(block => block.color === target);
    const shapes = Object.keys(counts[target]).map(shape => classificationGroup(selected.filter(block => block.shape === shape), blockShapes[shape]));
    const figure = node('figure', 'block-classification');
    const stages = node('div', 'classification-stages');
    stages.append(stage('mixed', '分类前', classificationGroup(mixed)),
      stage('color', '先按颜色分', ...colors),
      stage('shape', `${blockColors[target]}积木按形状分`, ...shapes));
    figure.append(node('figcaption', '', '一个图形代表一块积木。'), stages);
    return figure;
  }

  function renderFlagRoad({ length, gap, showExample, showAnswer, exampleStep, showOriginalHeading, highlightEnds,
    ends = [true, true], lamps = false, distanceUnknown = false }) {
    const figure = node('figure', 'review-flag-road');
    figure.toggleAttribute('data-example', showExample);
    figure.toggleAttribute('data-complete', showAnswer);

    function road(distance, step, reveal, mode) {
      const track = node('div', 'flag-road-track');
      const segments = distance / step;
      const complete = reveal || segments <= 2 || distanceUnknown;
      const practiceExample = mode === 'segments' || mode === 'flags';
      const marks = complete ? Array.from({ length: segments + 1 }, (_, index) => index * step) : [0, step, distance];
      const object = lamps ? '灯' : '旗';
      const endLabel = ends[1] ? '两端都放' : ends[0] ? '起点放，终点不放' : '两端都不放';
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', practiceExample ? `旗位在 ${marks.join('、')} 米处，相邻旗位之间是一段。` :
        distanceUnknown && !reveal ? `从第一面${object}到最后一面${object}，每隔 ${step} 米，总长度待求` :
          `从 0 米到 ${distance} 米，每隔 ${step} 米放${object}，${endLabel}` +
          (complete ? `，共 ${segments} 段、${segments - 1 + ends.filter(Boolean).length} ${lamps ? '盏灯' : '面旗'}` : `，中间部分${object}位省略`));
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
        point.toggleAttribute('data-empty', (mark === 0 && !ends[0]) || (mark === distance && !ends[1]));
        point.toggleAttribute('data-highlight', mode === 'flags' || (mode === 'ends' && (mark === 0 || mark === distance)));
        position.append(point);
        if (mark <= step || mark === distance) {
          const label = distanceUnknown && !reveal ? '？米' : `${mark} 米`;
          position.append(node('span', 'flag-road-distance', mark === distance ? label : String(mark)));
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
    const mode = highlightEnds ? 'ends' : undefined;
    if (lamps) original.append(node('p', 'flag-road-heading', '路的一侧'));
    original.append(road(length, gap, showAnswer, mode));
    if (lamps) original.append(node('p', 'flag-road-heading', '路的另一侧'), road(length, gap, showAnswer, mode));
    figure.append(original);
    return figure;
  }

  function flagIcon(color) {
    const icon = node('span', 'review-period-flag');
    icon.dataset.color = color;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function renderFlagCycle({ colors, counted }) {
    const queue = node('ol', 'review-flag-queue');
    queue.setAttribute('aria-label', '一组彩旗的排列顺序');
    colors.forEach((color, index) => {
      const item = node('li', 'review-flag-position');
      item.toggleAttribute('data-counted', index < counted);
      item.setAttribute('aria-label', `第 ${index + 1} 面，${color === 'red' ? '红旗' : '蓝旗'}${index < counted ? '，已数' : ''}`);
      item.append(flagIcon(color), node('span', 'review-flag-number', String(index + 1)));
      queue.append(item);
    });
    return queue;
  }

  function renderLanternCycle({ rows, grouped, more, stepId, showAnswer }) {
    const figure = node('figure', 'review-lantern-cycle');
    figure.setAttribute('aria-label', '灯笼排列图');
    figure.dataset.step = stepId ?? '';
    figure.toggleAttribute('data-grouped', grouped);
    figure.toggleAttribute('data-revealed', showAnswer);
    let number = 0;
    for (const [groupIndex, colors] of rows.entries()) {
      const row = node('ol', 'review-lantern-row');
      row.setAttribute('role', 'list');
      if (grouped && colors.length === rows[0].length) {
        row.setAttribute('data-full-group', '');
        row.setAttribute('aria-label', `第 ${groupIndex + 1} 组`);
      }
      row.style.setProperty('--lantern-positions', colors.length);
      colors.forEach(color => {
        const item = node('li');
        const lantern = node('span', 'review-lantern', color ? undefined : '？');
        if (color) lantern.dataset.color = color;
        lantern.setAttribute('role', 'img');
        lantern.setAttribute('aria-label', `第 ${++number} 盏，${color ? color + '色' : '颜色待填'}`);
        const index = node('span', '', String(number));
        index.setAttribute('aria-hidden', 'true');
        item.append(lantern, index);
        row.append(item);
      });
      figure.append(row);
    }
    if (more) {
      const rest = node('span', 'review-lantern-more', '…');
      rest.setAttribute('role', 'img');
      rest.setAttribute('aria-label', '后面继续按同样的顺序排');
      figure.append(rest);
    }
    return figure;
  }

  function renderPeriodFlags({ redEvery, blueEvery, positions, complete }) {
    const figure = node('figure', 'review-period-flags');
    figure.toggleAttribute('data-complete', complete);
    const legend = node('figcaption', 'review-period-legend');
    for (const [color, label, interval] of [['red', '红旗', redEvery], ['blue', '蓝旗', blueEvery]]) {
      const entry = node('span');
      entry.append(flagIcon(color), node('span', '', `${label}每隔 ${interval} 个位置`));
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
      if (red) flags.append(flagIcon('red'));
      if (blue) flags.append(flagIcon('blue'));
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

  function renderBoxTransfer({ before, from, amount, after, unit = '颗' }) {
    const figure = node('figure', 'review-box-transfer');
    figure.dataset.from = from;
    figure.toggleAttribute('data-complete', Boolean(after));
    const names = ['甲盒', '乙盒'];
    const to = 1 - from;

    function row(counts, movingBox, finished) {
      const containers = node('div', 'review-transfer-row');
      counts.forEach((count, index) => {
        const box = node('div', 'review-transfer-box');
        const tray = node('div', 'review-transfer-tray');
        tray.setAttribute('role', 'img');
        tray.setAttribute('aria-label', index === movingBox ? `其中 ${amount} ${unit}是橙色的` : '盒内物品');
        for (let dot = 0; dot < count; dot++) {
          const bead = node('span', 'review-transfer-bead');
          const nearArrow = index === 0 ? dot >= count - amount : dot < amount;
          bead.toggleAttribute('data-moving', index === movingBox && nearArrow);
          tray.append(bead);
        }
        box.append(node('p', 'review-transfer-label', `${names[index]} ${count} ${unit}`), tray);
        containers.append(box);
      });
      if (!finished) {
        const arrow = node('div', 'review-transfer-arrow');
        arrow.dataset.from = from;
        arrow.setAttribute('role', 'img');
        arrow.setAttribute('aria-label', `从${names[from]}移 ${amount} ${unit}到${names[to]}`);
        arrow.append(node('span', 'review-transfer-amount', `${amount} ${unit}`), node('span', 'review-transfer-shaft'));
        containers.insertBefore(arrow, containers.lastElementChild);
      }
      return containers;
    }

    if (after) figure.append(node('p', 'review-transfer-heading', '移动前'));
    figure.append(row(before, from, false));
    if (after) figure.append(node('p', 'review-transfer-heading', '移动后'), row(after, to, true));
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
    root.dataset.sourceBox = sourceBox;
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

  function renderVerticalCalculation({ top, bottom, operator }) {
    const figure = node('figure', 'review-vertical-calculation');
    figure.setAttribute('role', 'img');
    figure.setAttribute('aria-label', `竖式，${top} ${operator === '＋' ? '加' : '减'} ${bottom}`);
    const first = node('div', 'vertical-calculation-top');
    const second = node('div', 'vertical-calculation-bottom');
    first.append(node('span', 'vertical-calculation-number', top));
    second.append(node('span', 'vertical-calculation-operator', operator), node('span', 'vertical-calculation-number', bottom));
    figure.append(first, second);
    return figure;
  }

  function render(placeholder, diagram) {
    if (!diagram) return;
    if (diagram.kind === 'exam-perspectives') {
      placeholder.replaceChildren(window.MathAssessmentExamUI.renderPerspectives(diagram));
      return;
    }
    if (diagram.kind === 'review-vertical-calculation') {
      placeholder.replaceChildren(renderVerticalCalculation(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
    if (diagram.kind === 'review-box-transfer') {
      placeholder.replaceChildren(renderBoxTransfer(diagram));
      window.PinyinAid.annotate(placeholder);
      return;
    }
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
    if (diagram.kind === 'review-classification-groups') {
      const figure = node('figure', 'block-classification');
      for (const { count, ...block } of diagram.sets) {
        figure.append(classificationGroup(Array.from({ length: count }, () => block)));
      }
      placeholder.replaceChildren(figure);
      return;
    }
    if (diagram.kind === 'review-flag-cycle') {
      placeholder.replaceChildren(renderFlagCycle(diagram));
      return;
    }
    if (diagram.kind === 'review-lantern-cycle') {
      placeholder.replaceChildren(renderLanternCycle(diagram));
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
    if (diagram.kind === 'table' || diagram.kind === 'campus-map') {
      const isCampusMap = diagram.kind === 'campus-map';
      const table = node('table', isCampusMap ? 'assessment-table assessment-campus-map' : 'assessment-table');
      if (isCampusMap) table.setAttribute('aria-label', '校园图，上方是北');
      if (diagram.headers) {
        const head = table.createTHead().insertRow();
        for (const label of diagram.headers) {
          const cell = node('th', '', label);
          cell.scope = 'col';
          head.append(cell);
        }
      }
      const body = table.createTBody();
      for (const values of diagram.rows) {
        const row = body.insertRow();
        for (const value of values) {
          const cell = row.insertCell();
          if (isCampusMap) {
            if (value) cell.append(node('span', 'campus-map-place', value));
          } else {
            cell.dataset.pinyin = '';
            cell.textContent = value;
          }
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
    const { paint } = figure;
    const size = typeof figure.size === 'function' ? figure.size(diagram) : figure.size;
    const label = typeof figure.label === 'function' ? figure.label(diagram) : figure.label;
    const canvas = document.createElement('canvas');
    canvas.className = diagram.kind === 'clock' ? 'diagram face' : 'diagram';
    canvas.classList.toggle('cake-overview', diagram.kind === 'review-cake');
    if (diagram.kind === 'review-clock-reading') canvas.dataset.clockHand = diagram.focus;
    if (diagram.kind === 'paper-angle-grid') canvas.dataset.paperAngleStage = diagram.stage ?? 'question';
    if (diagram.kind === 'polygon' && diagram.focus) canvas.dataset.segmentFocus = diagram.focus;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    [canvas.width, canvas.height] = size.map(value => value * 2);
    canvas.textContent = label;
    const ctx = canvas.getContext('2d');
    const style = getComputedStyle(placeholder);
    const repaint = current => {
      if (!ctx) return;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, ...size);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = style.color;
      ctx.font = '14px system-ui, sans-serif';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      paint(ctx, current, style);
      ctx.restore();
    };
    if (!diagram.rewind) repaint(diagram);
    if (diagram.kind === 'review-departure-clock') {
      const redraw = (minutes, parts) => repaint({ ...diagram, parts, rewind: { ...diagram.rewind, minutes } });
      placeholder.replaceChildren(renderDepartureClock(diagram, canvas, redraw));
      window.PinyinAid.annotate(placeholder);
    } else {
      placeholder.replaceChildren(canvas);
    }
  }

  window.MathAssessmentDiagrams = Object.freeze({ render, drawOption });
})();
