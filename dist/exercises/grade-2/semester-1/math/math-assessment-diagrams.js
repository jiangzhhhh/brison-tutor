(() => {
  'use strict';

  const { node } = window.MathAssessmentFigures;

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
    'fold-pair': {
      label:'上面是对折后剪孔的纸，下方甲乙丙是三种展开图', size:[300,180],
      paint(ctx,{shape,pos,vertical}) {
        const hole=(x,y,kind)=>{
          ctx.beginPath();
          if (kind===0) ctx.arc(x,y,6,0,2*Math.PI);
          else if (kind===1) ctx.rect(x-6,y-6,12,12);
          else {ctx.moveTo(x,y-8);ctx.lineTo(x+8,y);ctx.lineTo(x,y+8);ctx.lineTo(x-8,y);}
          ctx.fill();
        };
        ctx.save();
        ctx.translate(150,39);
        if (vertical) ctx.rotate(Math.PI/2);
        ctx.strokeRect(0,-28,36,56);
        ctx.clearRect(-1,-27,3,54);
        ctx.setLineDash([4,3]);
        ctx.beginPath(); ctx.moveTo(0,-28);ctx.lineTo(0,28);ctx.stroke();
        hole(19,0,shape);
        ctx.restore();
        ctx.textAlign='center';
        for(let i=0;i<3;i++){
          const x=50+100*i;
          ctx.save();
          ctx.translate(x,119);
          if(vertical) ctx.rotate(Math.PI/2);
          ctx.strokeRect(-36,-28,72,56);
          const wrong=(3+i-pos)%3;
          hole(-19,0,shape);
          hole(wrong===1?9:19,0,wrong===2?(shape+1)%3:shape);
          ctx.restore();
          ctx.fillText('甲乙丙'[i],x,172);
        }
      }
    },
    array: {
      label: '横竖对齐排列的圆点图', size: ({rows}) => [290, Math.max(155, rows * 23 + 12)],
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
      label: ({ up, down, perClimb }) => perClimb ? `上爬 ${up} 米，下滑 ${down} 米` : `白天向上 ${up} 米，没到顶时夜里向下 ${down} 米`,
      size: [260, 118],
      paint(ctx, { up, down, perClimb }) {
        line(ctx, [130, 14], [130, 104], 5);
        line(ctx, [112, 104], [148, 104]);
        line(ctx, [110, 88], [110, 38]);
        line(ctx, [105, 43], [110, 38]);
        line(ctx, [115, 43], [110, 38]);
        line(ctx, [150, 37], [150, 65]);
        line(ctx, [145, 60], [150, 65]);
        line(ctx, [155, 60], [150, 65]);
        ctx.fillText(`${perClimb ? '上爬' : '白天'} ${up} 米`, 24, 62);
        ctx.fillText(`${perClimb ? '下滑' : '夜里'} ${down} 米`, 169, 58);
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

  function renderCanvas(placeholder, diagram) {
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

  function render(placeholder, diagram) {
    if (window.MathSzReview?.render(placeholder, diagram)) return;
    if (diagram && !window.MathAssessmentFigures.render(placeholder, diagram, renderCanvas)) {
      renderCanvas(placeholder, diagram);
    }
  }

  window.MathAssessmentDiagrams = Object.freeze({ render, drawOption });
})();
