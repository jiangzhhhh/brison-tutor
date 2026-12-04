(() => {
  'use strict';

  const html = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const model = window.MathThinkingDemoModel;

  function fieldMarkup(field, value) {
    const { id, label, options, min, max } = field;
    const control = options ? `<select name="${id}">${options.map((name, index) =>
      `<option value="${index}" ${value === index ? 'selected' : ''}>${html(name)}</option>`).join('')}</select>`
      : `<input type="number" inputmode="numeric" required name="${id}" value="${value}" min="${min}" max="${max}" step="1">`;
    return `<label data-field="${id}"><span data-pinyin>${html(label)}</span>${control}</label>`;
  }

  function barsGraphic(visual) {
    const max = Math.max(1, visual.max ?? 0, ...visual.rows.map(row => row[1]));
    const { transfer } = visual;
    const change = transfer?.kind === 'reverse' ? transfer.to - transfer.from : 0;
    return `<div class="demo-bars">${visual.rows.map(([name, value, tone = 'active', parts = [[value, tone]]], row) => `<div class="demo-bar">
        <div><span data-pinyin>${html(name)}</span> <strong data-pinyin>${html(value + ' ' + visual.unit)}</strong>
        ${change && row === Number(change > 0) ? `<span class="demo-bulk" aria-hidden="true">${visual.symbol} ${change > 0 ? '＋' : '－'}${Math.abs(change)}</span>` : ''}</div>
        <div class="demo-track" aria-hidden="true">${parts.map(([size, color], part) => `<span data-tone="${color}" data-motion="bar-${row}-${part}"
          data-motion-effect="stretch" data-motion-state="${color}" style="width:${size * 100 / max}%"></span>`).join('')}</div>
      </div>`).join('')}</div>`;
  }

  function quantitiesGraphic(visual) {
    const reverse = visual.transfer?.kind === 'reverse' ? visual.transfer : null;
    if (visual.rows.some(row => row[1] > 32)) {
      return barsGraphic({ ...visual, rows: visual.rows.map(row => row.slice(0, 3)) });
    }
    const basket = ([name, count, tone = 'active', changed = 0], row, location) => `<div class="demo-quantity" data-tone="${tone}" data-demo-basket="${location ?? ''}">
      <div><span data-pinyin>${html(name)}</span> <strong data-pinyin>${html(count + ' ' + visual.unit)}</strong></div>
      <div class="demo-units" aria-hidden="true">${Array.from({ length: count }, (_, index) =>
        `<span class="demo-unit${index >= count - changed ? ' changed' : ''}" data-motion="unit-${row}-${index}" data-motion-effect="unit">${visual.symbol}</span>`).join('')}</div>
    </div>`;
    const rows = visual.rows.map((row, index) => basket(row, index, reverse ? ['before', 'after'][index] : ''));
    return `<div class="demo-quantities">${rows.join('')}</div>`;
  }

  function boxesGraphic({ box, drawn, rows, rejected }) {
    const names = ['苹果', '橘子', '混合'];
    const icons = ['🍎 🍎', '🍊 🍊', '🍎 🍊'];
    const hasDrawn = drawn !== null;
    const clue = hasDrawn ? `<p class="demo-fruit-clue" data-pinyin>摸到：<span data-demo-drawn-symbol aria-hidden="true">${drawn === 0 ? '🍎' : '🍊'}</span> ${names[drawn]}</p>` : '';
    return `${clue}<div class="demo-boxes">${rows.map((order, index) => `<div class="demo-box-row${rejected[index] ? ' rejected' : ''}"
      data-motion="box-row-${order.join('') || 'sealed'}" data-motion-state="${rejected[index] ? 'out' : 'in'}">
      ${rejected.length ? `<small data-pinyin>${rejected[index] ? '排除这一组' : '保留这一组'}</small>` : ''}
      <div class="demo-box-cells">${order.map((type, position) => `<div class="demo-fruit-box${position === box ? ' chosen' : ''}">
        <div class="demo-fruit-inside${type === null ? ' covered' : ''}" aria-hidden="true">${type === null ? '' : icons[type]}</div>
        <span data-pinyin>贴「${names[position]}」</span>
        ${type === null ? '' : `<span class="sr-only">${['全是苹果', '全是橘子', '两种都有'][type]}</span>`}
      </div>`).join('')}</div></div>`).join('')}</div>`;
  }

  function scaleGraphic({ left, right, table, kept, tilt }) {
    const angle = tilt === 'left' ? 6 : tilt === 'right' ? -6 : 0;
    const tray = (numbers, name, side) => `<div class="demo-scale-tray" data-side="${side}">
      <div class="demo-ball-pile" role="group" aria-label="${name}">${numbers.map(number => {
        const status = kept ? kept.includes(number) ? 'kept' : 'ruled-out' : '';
        return `<span class="demo-ball ${status}" data-motion="ball-${number}" data-motion-state="${status}">${number}</span>`;
      }).join('')}</div>
      <span data-pinyin>${name}</span>
    </div>`;
    return `<div class="demo-scale" data-tilt="${tilt}">
      <div class="demo-scale-pans">${tray(left, '左盘', 'left')}${tray(right, '右盘', 'right')}</div>
      <div class="demo-scale-base" aria-hidden="true"><span class="demo-scale-beam" data-motion="scale-beam" data-motion-effect="tilt"
        data-motion-state="${angle}" style="transform:rotate(${angle}deg)"></span><i></i></div>
      ${tray(table, '桌上', 'table')}
    </div>`;
  }

  function stonesGraphic({ count, pair, moved, name }) {
    const dots = (amount, start) => Array.from({ length: amount }, (_, index) => `<i data-motion="stone-${start + index}"></i>`).join('');
    return `<div class="demo-stones">
      <div class="demo-stones-row"><span data-pinyin>桌上剩 ${count} 颗</span><div class="demo-stones-groups" aria-hidden="true">
        ${count ? Array.from({ length: Math.ceil(count / pair) }, (_, index) => `<div class="demo-stone-group">${dots(Math.min(pair, count - index * pair), index * pair)}</div>`).join('') : '<div class="demo-stone-group empty"></div>'}
      </div></div>
      ${moved ? `<div class="demo-stones-row"><span data-pinyin>${name}拿走 ${moved} 颗</span><div class="demo-stone-group moved" aria-hidden="true">${dots(moved, count)}</div></div>` : ''}
    </div>`;
  }

  function flagsGraphic({ people, highlight }) {
    const flag = (color, label, index) => `<i class="demo-flag ${color}" data-motion="${color}-${index}" data-motion-effect="flag"
      data-motion-delay="${Math.min(360, (index - 1) * 16)}"><span class="sr-only">${label}</span></i>`;
    return `<div class="demo-flags" role="group" aria-label="每个人领到的旗">
      ${people.map(({ index, red, yellow }) => `<div class="demo-flag-person${highlight && red && yellow ? ' both' : ''}"
        data-motion="person-${index}" data-motion-state="${highlight && red && yellow}">
        <div class="demo-flag-pair">${red ? flag('red', '红旗', index) : ''}${yellow ? flag('yellow', '黄旗', index) : ''}</div>
        <span>${index}</span>
      </div>`).join('')}
    </div>`;
  }

  function waitingGraphic({ rows, duration }) {
    return `<div class="demo-waiting">${rows.map(([name, time, wait]) => `<div data-motion="wait-row-${name}">
      <div class="demo-time-label" data-pinyin><strong>${name}</strong>等待 ${wait} 分钟 · 办理 ${time} 分钟</div>
      <div class="demo-track" aria-hidden="true"><span data-tone="accent" data-motion="wait-${name}" data-motion-effect="stretch"
        style="width:${wait / duration * 100}%"></span><span data-motion="service-${name}" data-motion-effect="stretch" style="width:${time / duration * 100}%"></span></div>
    </div>`).join('')}<div class="demo-time-legend"><span data-pinyin><i></i> 等待</span><span data-pinyin><i></i> 办理</span></div></div>`;
  }

  function animalsGraphic({ names, icons, total, replaced }) {
    return `<div class="demo-animals" role="group" aria-label="${names[0]}和${names[1]}的位置">${Array.from({ length: total }, (_, index) => {
      const type = Number(index < replaced);
      const feet = type ? 4 : 2;
      return `<div class="demo-animal${type ? ' replaced' : ''}" data-motion="animal-${index}" data-motion-state="${type}">
        <span aria-hidden="true">${icons[type]}</span><div class="demo-legs" aria-hidden="true">${'<i></i>'.repeat(feet)}</div>
        <span class="sr-only">${names[type]}，${feet} 条腿</span></div>`;
    }).join('')}</div>`;
  }

  function roadGraphic({ intervals, gap, ends, phase, lengthKnown }) {
    const ring = ends === 3;
    const arc = 360 / intervals;
    const gaps = phase >= 1 ? Array.from({ length: intervals }, (_, index) => {
      const delay = Math.min(index * 45, 420);
      return ring ? `<i class="demo-road-arc" data-motion="gap-${index}" data-motion-effect="reveal" data-motion-delay="${delay}"
        style="--arc-start:${index * arc + 3}deg;--arc-length:${arc - 6}deg"></i>`
        : `<div class="demo-road-gap" data-motion="gap-${index}" data-motion-effect="draw" data-motion-delay="${delay}"
          style="left:${index * 100 / intervals}%;width:${100 / intervals}%"></div>`;
    }).join('') : '';
    const markers = Array.from({ length: intervals + Number(!ring) }, (_, index) => {
      const empty = (ends === 0 && index === 0) || (ends < 2 && index === intervals);
      const angle = 2 * Math.PI * index / intervals;
      const left = ring ? 50 + Math.sin(angle) * 42 : index / intervals * 100;
      const top = ring ? 50 - Math.cos(angle) * 42 : 50;
      return `<span class="demo-tree${empty ? ' empty' : ''}${phase === 0 && (index === 0 || index === intervals) ? ' endpoint' : ''}"
        style="left:${left}%;top:${top}%">${empty ? '○' : '🌳'}</span>`;
    }).join('');
    const finish = lengthKnown || phase === 2 ? `${intervals * gap} 米` : '终点';
    return `<div role="img" aria-label="${intervals} 个间隔，每段 ${gap} 米，${['两端不栽', '只栽起点', '两端都栽', '绕一圈'][ends]}">
      <div class="demo-road${ring ? ' ring' : ''}${intervals > 12 ? ' dense' : ''}" aria-hidden="true">${gaps}${markers}</div>
      <div class="demo-road-labels" aria-hidden="true"><span>${ring ? '起点也是终点' : '0 米'}</span>
        ${phase >= 1 ? `<span>每段 ${gap} 米</span>` : ''}<span>${ring && finish === '终点' ? '' : finish}</span></div>
    </div>`;
  }

  function chainGraphic({ values, revealed, changes, combined }) {
    const names = ['小红', '小明', '小刚'];
    return `<div class="demo-chain" role="group" aria-label="三人的数量关系">${names.map((name, index) => `
      ${index ? `<div class="demo-chain-arrow" data-motion="chain-arrow-${index}" data-motion-state="${index < revealed}"><strong>${changes[index - 1]}</strong><span aria-hidden="true">→</span></div>` : ''}
      <div class="demo-chain-person${index < revealed ? ' known' : ''}" data-motion="chain-person-${index}" data-motion-state="${index < revealed}">
        <span data-pinyin>${name}</span><strong>${index < revealed ? values[index] : '？'}</strong></div>`).join('')}
      ${combined ? `<div class="demo-chain-total" data-motion="chain-total" data-pinyin>合计 ${values.reduce((sum, value) => sum + value, 0)} 张</div>` : ''}</div>`;
  }

  const graphics = { bars: barsGraphic, quantity: quantitiesGraphic, boxes: boxesGraphic, scale: scaleGraphic, stones: stonesGraphic,
    flags: flagsGraphic, waiting: waitingGraphic, animals: animalsGraphic, road: roadGraphic, chain: chainGraphic };

  function graphic(visual) {
    if (!visual) return '';
    if (graphics[visual.kind]) return graphics[visual.kind](visual);
    if (visual.kind === 'tiles') {
      const long = visual.items.some(item => item.text.length > 6 || item.note.length > 4);
      return `<div role="group" aria-label="${html(visual.label)}" class="demo-tiles ${long ? 'demo-tiles-wide' : ''}">
        ${visual.items.map(({ text, tone, note }, index) => `<div class="demo-tile" data-tone="${tone}" data-motion="tile-${index}">
          <span data-pinyin>${html(text)}</span>${note ? `<small data-pinyin>${html(note)}</small>` : ''}
        </div>`).join('')}
      </div>`;
    }
    if (visual.kind === 'grid') {
      const { rows, columns, active } = visual;
      const description = `${rows} 行 ${columns} 列方格图` + (active ? `，标出 ${active[2]} 行 ${active[3]} 列` : '');
      return `<div class="demo-grid" role="img" aria-label="${description}" style="--demo-columns:${columns}">
        ${Array.from({ length: rows * columns }, (_, index) => {
          const row = Math.floor(index / columns);
          const col = index % columns;
          const marked = active && row >= active[0] && row < active[0] + active[2] && col >= active[1] && col < active[1] + active[3];
          return `<span${marked ? ' class="marked"' : ''} data-motion="cell-${index}" data-motion-state="${marked ? 'marked' : ''}"
            data-motion-delay="${Math.min(index * 24, 240)}"></span>`;
        }).join('')}
      </div>`;
    }
    return '';
  }

  function drawCake(canvas, visual, progress = 1) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const edge = 90;
    const x = value => 120 + edge * value;
    const y = value => 100 - edge * value;
    ctx.fillStyle = '#fff0d8';
    ctx.fillRect(x(-1), y(1), edge * 2, edge * 2);
    ctx.strokeStyle = '#9f653b';
    ctx.lineWidth = 2;
    ctx.strokeRect(x(-1), y(1), edge * 2, edge * 2);
    const lines = Array.from({ length: visual.cut }, (_, index) => {
      const position = visual.total === 1 ? 0 : index / (visual.total - 1) * 2 - 1;
      if (visual.mode === 1) return [0, position * 0.7];
      if (visual.mode === 2) return [position * 1.4, 0];
      if (visual.mode === 3) return [[0, -0.35], [1, 0], [0, 0.35]][index];
      const slope = position * 1.3;
      return [slope, -0.16 * slope ** 2];
    });
    lines.forEach(([slope, offset], index) => {
      const ends = [[-1, offset - slope], [1, offset + slope]];
      if (slope) ends.push([(-1 - offset) / slope, -1], [(1 - offset) / slope, 1]);
      const legal = ends.filter(([a, b]) => Math.abs(a) <= 1.00001 && Math.abs(b) <= 1.00001);
      const start = legal[0];
      if (!start) return;
      const end = legal.find(([a, b]) => Math.abs(a - start[0]) + Math.abs(b - start[1]) > 0.0001);
      if (!end) return;
      const newest = index === lines.length - 1;
      const drawn = newest ? progress : 1;
      ctx.beginPath();
      ctx.moveTo(x(start[0]), y(start[1]));
      ctx.lineTo(x(start[0] + (end[0] - start[0]) * drawn), y(start[1] + (end[1] - start[1]) * drawn));
      ctx.strokeStyle = newest ? '#256657' : '#976747';
      ctx.lineWidth = newest ? 3 : 2;
      ctx.stroke();
    });
    if (lines.length < 2 || progress < 1) return;
    const [slope, offset] = lines.at(-1);
    for (const [oldSlope, oldOffset] of lines.slice(0, -1)) {
      if (slope === oldSlope) continue;
      const crossing = (oldOffset - offset) / (slope - oldSlope);
      ctx.beginPath();
      ctx.arc(x(crossing), y(slope * crossing + offset), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#256657';
      ctx.fill();
    }
  }

  // 竹竿、猴子图形和刻度坐标沿用分享版的原图。
  const climbArt = `<div class="demo-climb">
    <dl class="demo-climb-stats">
      <div><dt data-pinyin>当前位置</dt><dd data-climb-pos></dd></div>
      <div><dt data-pinyin>爬了几次</dt><dd data-climb-count></dd></div>
      <div><dt data-pinyin>当前动作</dt><dd data-climb-phase></dd></div>
    </dl>
    <svg viewBox="0 0 340 390" role="img" aria-label="猴子和带刻度的竹竿">
      <rect x="0" y="0" width="340" height="390" rx="14" fill="#eaf5fc"></rect>
      <rect x="0" y="350" width="340" height="40" fill="#b9d99a"></rect>
      <circle cx="293" cy="40" r="20" fill="#f6d678"></circle>
      <rect x="156" y="35" width="16" height="320" rx="7" fill="#77a648"></rect>
      <path d="M172 40 Q215 10 227 30 Q204 53 172 48" fill="#529448"></path>
      <g data-climb-ticks></g><g data-climb-trail></g>
      <g class="demo-monkey" data-climb-monkey transform="translate(0,350)">
        <path d="M192 -3 Q232 16 228 -13 Q226 -27 215 -19" stroke="#895a38" stroke-width="6" fill="none" stroke-linecap="round"></path>
        <ellipse cx="190" cy="-12" rx="16" ry="20" fill="#94613e"></ellipse>
        <ellipse cx="190" cy="-9" rx="10" ry="13" fill="#e7bc88"></ellipse>
        <path d="M182 -20 L164 -29 M181 -3 L164 0" stroke="#94613e" stroke-width="8" stroke-linecap="round"></path>
        <circle cx="174" cy="-40" r="8" fill="#94613e"></circle>
        <circle cx="207" cy="-40" r="8" fill="#94613e"></circle>
        <circle cx="190" cy="-40" r="21" fill="#94613e"></circle>
        <ellipse cx="190" cy="-36" rx="15" ry="15" fill="#f1c997"></ellipse>
        <circle cx="184" cy="-41" r="2.5" fill="#33241c"></circle>
        <circle cx="196" cy="-41" r="2.5" fill="#33241c"></circle>
        <path d="M184 -32 Q190 -26 196 -32" stroke="#68432e" stroke-width="2" fill="none"></path>
      </g>
      <text x="164" y="18" font-size="13" text-anchor="middle" fill="#426a32" font-weight="bold">终点</text>
    </svg>
    <details class="demo-climb-history"><summary data-pinyin>运动记录</summary><div data-climb-log></div></details>
  </div>`;

  function drawClimb(place, { height, position, count, history, phase }) {
    if (!place.querySelector('.demo-climb')) place.innerHTML = climbArt;
    const find = name => place.querySelector(`[data-climb-${name}]`);
    const y = value => 350 - value / height * 290;
    find('pos').textContent = position + ' 米';
    find('count').textContent = count + ' 次';
    find('phase').textContent = phase;
    find('monkey').style.transform = `translate(0,${y(position)}px)`;
    find('ticks').innerHTML = Array.from({ length: height + 1 }, (_, index) =>
      `<line x1="143" y1="${y(index)}" x2="156" y2="${y(index)}" stroke="#64776c"></line>
      <text x="135" y="${y(index) + 4}" text-anchor="end" font-size="${height > 20 ? 9 : 12}" fill="#34483d">${index} m</text>`).join('');
    find('trail').innerHTML = history.slice(-12).map(({ from, to, up }, index) => {
      const x = 30 + index * 7;
      const color = up ? '#32945b' : '#d88a39';
      return `<line x1="${x}" y1="${y(from)}" x2="${x}" y2="${y(to)}" stroke="${color}" stroke-width="3" stroke-linecap="round"></line>
        <circle cx="${x}" cy="${y(to)}" r="3" fill="${color}"></circle>`;
    }).join('');
    find('log').innerHTML = history.length
      ? [...history].reverse().map(({ count: n, up, from, to }) => `<p data-pinyin>第 ${n} 次${up ? '上爬' : '下滑'}，${from} → ${to} 米</p>`).join('')
      : '<p data-pinyin>尚未开始</p>';
  }

  function drawGraphic(place, visual, previous, animator) {
    if (visual?.kind === 'climb') {
      drawClimb(place, visual);
    } else if (visual?.kind === 'cake') {
      place.innerHTML = `<canvas class="demo-cake" width="240" height="200" role="img" aria-label="蛋糕上有 ${visual.cut} 条切线"></canvas>`;
      const canvas = place.querySelector('canvas');
      if (previous?.kind === 'cake' && visual.cut === previous.cut + 1) {
        animator.paint(progress => drawCake(canvas, visual, progress));
      } else if (previous?.kind === 'cake' && visual.cut === previous.cut - 1) {
        animator.paint(progress => progress < 1 ? drawCake(canvas, previous, 1 - progress) : drawCake(canvas, visual));
      } else {
        drawCake(canvas, visual);
      }
    } else {
      place.innerHTML = graphic(visual);
    }
  }

  function createPlayer(dialog, onSave) {
    const animator = window.MathThinkingDemoMotion.createAnimator();
    let active;
    let timer = null;
    const find = selector => dialog.querySelector(selector);
    const annotate = node => window.PinyinAid.annotate(node);

    function save() {
      onSave(active.id, { params: { ...active.params }, index: active.index });
    }

    function updateControls() {
      const { index, frames } = active;
      const last = index === frames.length - 1;
      find('[data-demo-position]').textContent = `第 ${index + 1} / ${frames.length} 步`;
      find('[data-demo-prev]').setAttribute('aria-disabled', String(index === 0));
      find('[data-demo-reset]').setAttribute('aria-disabled', String(index === 0 && !timer));
      const next = find('[data-demo-next]');
      next.setAttribute('aria-disabled', String(last));
      next.textContent = frames[index + 1]?.action || '下一步';
      find('[data-demo-auto]').textContent = timer ? '暂停播放' : last ? '重新播放' : '自动播放';
      annotate(find('.demo-controls'));
    }

    function stop() {
      clearInterval(timer);
      timer = null;
    }

    function draw(previous) {
      const { index, frames, params, definition } = active;
      const current = frames[index];
      const status = find('[data-demo-frame]');
      const place = find('[data-demo-visual]');
      animator.cancel();
      const before = previous ? animator.capture(place) : null;
      status.querySelector('h3').textContent = current.title;
      status.querySelector('p').textContent = current.detail;
      drawGraphic(place, current.visual, previous, animator);
      updateControls();
      if (definition.directional) {
        dialog.querySelectorAll('[data-demo-direction]').forEach(button =>
          button.setAttribute('aria-pressed', String(Number(button.dataset.demoDirection) === params.direction)));
      }
      annotate(status);
      annotate(place);
      if (before) animator.play(place, before, previous, current.visual);
    }

    function advance(delta) {
      const { frames } = active;
      const next = Math.max(0, Math.min(frames.length - 1, active.index + delta));
      if (next === active.index) return;
      const leaving = frames[active.index].visual;
      const backFromAppleStep = delta < 0 && leaving?.transfer?.kind === 'reverse';
      const previous = Math.abs(delta) === 1 && !backFromAppleStep ? leaving : null;
      active.index = next;
      if (next === frames.length - 1) stop();
      draw(previous);
      save();
    }

    function changeParameters(params) {
      const { definition } = active;
      const error = find('[data-demo-error]');
      const frames = model.validParams(definition, params) ? definition.build(params) : '请检查填写的参数。';
      if (typeof frames === 'string') {
        error.textContent = frames;
        error.hidden = false;
        annotate(error);
        return;
      }
      error.hidden = true;
      active.params = params;
      active.index = 0;
      active.frames = frames;
      draw();
      save();
    }

    function updateFields(form) {
      for (const field of active.definition.fields) {
        const wrapper = form.querySelector(`[data-field="${field.id}"]`);
        const hidden = field.round !== undefined && field.round > Number(form.elements.rounds.value) ||
          field.mode !== undefined && field.mode !== Number(form.elements.mode.value);
        wrapper.hidden = hidden;
        form.elements[field.id].disabled = hidden;
      }
    }

    function open(group, question, saved) {
      const definition = model.create(group, question);
      const snapshot = model.validSnapshot(definition, saved) ? saved : { params: definition.defaults, index: 0 };
      const params = { ...snapshot.params };
      active = { id: question.id, params, index: snapshot.index, frames: definition.build(params), definition };
      const { fields, directional } = definition;
      dialog.innerHTML = `
        <header class="demo-header"><h2 id="thinking-demo-title" data-pinyin>${html(question.title)}</h2>
          <button class="secondary" type="button" data-demo-close autofocus>关闭</button></header>
        <details class="demo-original"><summary data-pinyin>查看题目</summary><p data-pinyin>${html(question.prompt)}</p></details>
        ${fields.length ? `<details class="demo-parameters"><summary data-pinyin>演示参数</summary>
          <form data-demo-form><div class="demo-fields">${fields.map(field => fieldMarkup(field, params[field.id])).join('')}</div>
          <button class="secondary" type="submit">应用参数</button></form></details>` : ''}
        <p class="demo-error" data-demo-error data-pinyin role="alert" hidden></p>
        ${directional ? `<div class="demo-directions" role="group" aria-label="推算方向">
          <button class="secondary" type="button" data-demo-direction="0" data-pinyin>倒推</button>
          <button class="secondary" type="button" data-demo-direction="1" data-pinyin>正推</button>
        </div>` : ''}
        <section class="demo-step">
          <div data-demo-frame role="status" aria-atomic="true"><h3 data-pinyin></h3><p data-pinyin></p></div>
          <div data-demo-visual></div>
        </section>
        <footer class="demo-controls">
          <span class="meta" data-demo-position></span>
          <div class="demo-buttons"><button class="secondary" type="button" data-demo-prev>上一步</button>
          <button class="primary" type="button" data-demo-next>下一步</button>
          <button class="secondary" type="button" data-demo-auto>自动播放</button>
          <button class="secondary" type="button" data-demo-reset>重来</button></div>
        </footer>`;
      const form = find('[data-demo-form]');
      if (form) updateFields(form);
      dialog.showModal();
      dialog.scrollTop = 0;
      draw();
      annotate(dialog);
    }

    dialog.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-demo-close')) {
        stop();
        animator.cancel();
        dialog.close();
        return;
      }
      if (!active) return;
      if (button.hasAttribute('data-demo-auto')) {
        if (timer) stop();
        else {
          if (active.index === active.frames.length - 1) { active.index = 0; draw(); save(); }
          timer = setInterval(() => advance(1), 1800);
        }
        updateControls();
      } else if (button.hasAttribute('data-demo-prev') || button.hasAttribute('data-demo-next')) {
        stop();
        updateControls();
        advance(button.hasAttribute('data-demo-prev') ? -1 : 1);
      } else if (button.hasAttribute('data-demo-reset')) {
        stop();
        updateControls();
        advance(-active.index);
      } else if (button.hasAttribute('data-demo-direction')) {
        const direction = Number(button.dataset.demoDirection);
        if (direction === active.params.direction) return;
        stop();
        changeParameters({ ...active.params, direction });
      }
    });
    dialog.addEventListener('input', event => {
      const form = event.target.closest('[data-demo-form]');
      if (!form) return;
      stop();
      updateControls();
      updateFields(form);
    });
    dialog.addEventListener('submit', event => {
      const form = event.target.closest('[data-demo-form]');
      if (!form) return;
      event.preventDefault();
      stop();
      updateControls();
      const params = { ...active.params };
      for (const { id } of active.definition.fields) {
        const field = form.elements[id];
        if (!field.disabled) params[id] = Number(field.value);
      }
      changeParameters(params);
    });
    dialog.addEventListener('close', () => {
      // 上一次关闭事件可能在下一次打开之后才派发。
      if (dialog.open) return;
      stop();
      animator.cancel();
      active = undefined;
    });
    window.addEventListener('pagehide', () => {
      stop();
      if (active) draw();
      else animator.cancel();
    });
    return { open };
  }

  window.MathThinkingDemoPlayer = { createPlayer };
})();
