(() => {
  'use strict';

  const html = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const model = window.MathThinkingDemoModel;

  function fieldMarkup(field, value) {
    const { id, label, options, min, max } = field;
    const inputId = `demo-field-${id}`;
    const caption = `<label for="${inputId}" data-pinyin>${html(label)}</label>`;
    if (options) {
      return `<div class="demo-field" data-field="${id}">${caption}
        <select id="${inputId}" name="${id}">${options.map((name, index) =>
          `<option value="${index}" ${value === index ? 'selected' : ''}>${html(name)}</option>`).join('')}</select></div>`;
    }
    const bounds = `value="${value}" min="${min}" max="${max}" step="1"`;
    const precise = max - min > 100;
    return `<div class="demo-field" data-field="${id}">
      <div class="demo-field-heading">${caption}${precise ? '' : `<output for="${inputId}" class="demo-field-value" aria-hidden="true">${value}</output>`}</div>
      <div class="demo-range-control${precise ? ' with-exact' : ''}">
        <div class="demo-range-track">
          <input id="${inputId}" type="range" name="${id}" ${bounds}>
          <div class="demo-range-limits" aria-hidden="true"><span>${min}</span><span>${max}</span></div>
        </div>
        ${precise ? `<input type="text" inputmode="numeric" pattern="[0-9]*" data-integer-input data-demo-exact
          maxlength="${String(max).length}" aria-label="${html(label)}（精确值）" autocomplete="off" required value="${value}">` : ''}
      </div>
    </div>`;
  }

  function syncRange(control) {
    if (control.type === 'range') {
      const field = control.closest('[data-field]');
      const readout = field.querySelector('output, [data-demo-exact]');
      readout.value = control.value;
      if (readout.hasAttribute('data-demo-exact')) readout.setCustomValidity('');
    } else if (control.hasAttribute('data-demo-exact')) {
      const range = control.closest('[data-field]').querySelector('[type="range"]');
      const value = Number(control.value);
      const outOfRange = control.value !== '' && (value < Number(range.min) || value > Number(range.max));
      control.setCustomValidity(outOfRange ? `请输入 ${range.min} 到 ${range.max} 之间的整数。` : '');
      if (control.validity.valid) range.value = String(value);
    }
  }

  function barsGraphic(visual) {
    const max = Math.max(1, visual.max ?? 0, ...visual.rows.map(row => row[1]));
    return `<div class="demo-bars">${visual.rows.map(([name, value, tone = 'active', parts = [[value, tone]]], row) => `<div class="demo-bar">
        <div><span data-pinyin>${html(name)}</span> <strong data-pinyin>${html(value + ' ' + visual.unit)}</strong></div>
        <div class="demo-track" aria-hidden="true">${parts.map(([size, color], part) => `<span data-tone="${color}" data-motion="bar-${row}-${part}"
          data-motion-effect="stretch" data-motion-state="${color}" style="width:${size * 100 / max}%"></span>`).join('')}</div>
      </div>`).join('')}</div>`;
  }

  function applesGraphic({ count, max }) {
    const grouped = max > 20;
    const graphic = grouped ? `<div class="demo-track" aria-hidden="true"><span data-demo-apple-bar style="width:${count * 100 / max}%"></span></div>`
      : `<div class="demo-apple-strip" style="--apple-slots:${max}" aria-hidden="true">${'<span class="demo-apple">🍎</span>'.repeat(count)}</div>`;
    return `<div class="demo-quantity demo-apples">
      <div>当前 <strong><span data-demo-apple-count>${count}</span> 个</strong>${grouped ? ' <span aria-hidden="true">🍎</span>' : ''}</div>
      ${graphic}
    </div>`;
  }

  function quantitiesGraphic(visual) {
    if (visual.rows.some(row => row[1] > 32)) {
      return barsGraphic({ ...visual, rows: visual.rows.map(row => row.slice(0, 3)) });
    }
    const basket = ([name, count, tone = 'active', changed = 0], row) => `<div class="demo-quantity" data-tone="${tone}">
      <div><span data-pinyin>${html(name)}</span> <strong data-pinyin>${html(count + ' ' + visual.unit)}</strong></div>
      <div class="demo-units" aria-hidden="true">${Array.from({ length: count }, (_, index) =>
        `<span class="demo-unit${index >= count - changed ? ' changed' : ''}" data-motion="unit-${row}-${index}" data-motion-effect="unit">${visual.symbol}</span>`).join('')}</div>
    </div>`;
    return `<div class="demo-quantities">${visual.rows.map(basket).join('')}</div>`;
  }

  const fruitNames = ['苹果', '橘子', '混合'];
  const fruitIcons = ['🍎 🍎', '🍊 🍊', '🍎 🍊'];
  const fruitContents = ['全是苹果', '全是橘子', '苹果和橘子'];

  function labelPickerGraphic({ draw }) {
    const boxes = fruitNames.map((name, index) => `<button class="secondary demo-fruit-box" type="button" data-demo-label-box="${index}"
      aria-pressed="false" aria-label="贴「${name}」的盒子" aria-controls="demo-label-possibilities">
      <span class="demo-fruit-inside covered" aria-hidden="true"></span><span data-pinyin>${name}</span>
    </button>`).join('');
    return `<div class="demo-box-row demo-box-picker" data-demo-label-picker>
      <div class="demo-box-cells" role="group" aria-label="选择盒子">${boxes}</div>
      ${draw ? `<div class="demo-label-fruits" data-demo-label-fruits role="group" aria-label="摸到哪种水果" hidden>
        ${fruitNames.slice(0, 2).map((name, index) => `<button class="secondary" type="button" data-demo-label-fruit="${index}"
          aria-pressed="false" aria-controls="demo-label-possibilities" data-pinyin><span aria-hidden="true">${fruitIcons[index].split(' ')[0]}</span> ${name}</button>`).join('')}
      </div>` : ''}
      <div id="demo-label-possibilities" role="status" aria-atomic="true"></div>
    </div>`;
  }

  function showLabelSelection(picker, visual, { exploredBox, pick }) {
    const box = visual.draw ? (pick ? visual.box : undefined) : exploredBox;
    const drawn = visual.draw && pick === 'fruit';
    for (const button of picker.querySelectorAll('[data-demo-label-box]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.demoLabelBox) === box));
    }
    if (visual.draw) {
      picker.querySelector('[data-demo-label-fruits]').hidden = box === undefined;
      for (const button of picker.querySelectorAll('[data-demo-label-fruit]')) {
        button.setAttribute('aria-pressed', String(drawn && Number(button.dataset.demoLabelFruit) === visual.observed));
      }
    }
    const result = picker.querySelector('#demo-label-possibilities');
    const choices = visual.draw ? (drawn ? visual.afterDraw : undefined) : visual.options[box];
    if (!choices) {
      result.replaceChildren();
      return result;
    }
    const sourceX = visual.draw ? 75 + 150 * visual.observed : 50 + 100 * box;
    const branches = choices.map((_, i) => `<line x1="${sourceX}" y1="0" x2="${choices.length === 1 ? 150 : 75 + 150 * i}" y2="36"
      vector-effect="non-scaling-stroke" />`).join('');
    const cards = choices.map(type => `<div class="demo-label-option"><span aria-hidden="true">${fruitIcons[type]}</span>
      <span data-pinyin>${fruitContents[type]}</span></div>`).join('');
    const fruit = fruitNames[visual.observed];
    const explanation = visual.draw ? `盒里要有${fruit}，内容也要和标签不同。`
      : '标签贴错了，只有这两种可能。';
    result.innerHTML = `<svg class="demo-label-branches" viewBox="0 0 300 36" preserveAspectRatio="none" aria-hidden="true">${branches}</svg>
      <div class="demo-label-options">${cards}</div><p class="demo-label-note" data-pinyin>${explanation}</p>`;
    return result;
  }

  function boxesGraphic({ box, drawn, rows, rejected }) {
    const clue = `<p class="demo-fruit-clue" data-pinyin>摸到：<span data-demo-drawn-symbol aria-hidden="true">${drawn === 0 ? '🍎' : '🍊'}</span> ${fruitNames[drawn]}</p>`;
    return `${clue}<div class="demo-boxes">${rows.map((order, index) => `<div class="demo-box-row${rejected[index] ? ' rejected' : ''}"
      data-motion="box-row-${order.join('')}" data-motion-state="${rejected[index] ? 'out' : 'in'}">
      ${rejected.length ? `<small data-pinyin>${rejected[index] ? '排除这一组' : '保留这一组'}</small>` : ''}
      <div class="demo-box-cells">${order.map((type, position) => `<div class="demo-fruit-box${position === box ? ' chosen' : ''}">
        <div class="demo-fruit-inside" aria-hidden="true">${fruitIcons[type]}</div>
        <span data-pinyin>贴「${fruitNames[position]}」</span>
        <span class="sr-only">${fruitContents[type]}</span>
      </div>`).join('')}</div></div>`).join('')}</div>`;
  }

  function scaleGraphic({ left, right, table, kept, tilt, branches }) {
    const angle = tilt === 'left' ? 6 : tilt === 'right' ? -6 : 0;
    const tray = (numbers, name, side) => `<div class="demo-scale-tray" data-side="${side}">
      <div class="demo-ball-pile" role="group" aria-label="${name}">${numbers.map(number => {
        const status = kept ? kept.includes(number) ? 'kept' : 'ruled-out' : '';
        return `<span class="demo-ball ${status}" data-motion="ball-${number}" data-motion-state="${status}">${number}</span>`;
      }).join('')}</div>
      <span data-pinyin>${name}</span>
    </div>`;
    return `${branches ? `<p class="demo-scale-choice-hint" data-pinyin>点一种结果，看看要留下哪一组球。</p>
    <div class="demo-scale-choices" role="group" aria-label="第一次称重的可能结果">
      ${branches.map(({ tilt: result, title, location, balls }) => `<button class="secondary" type="button" data-demo-scale-result="${result}"
        aria-pressed="${result === tilt}" ${balls.length ? '' : 'disabled'}>
        <i aria-hidden="true"></i><span data-pinyin>${title}</span>
        <small data-pinyin>${balls.length ? `查${location} ${balls.length} 颗` : '桌上没有球'}</small>
      </button>`).join('')}
    </div>` : ''}<div class="demo-scale" data-tilt="${tilt}">
      <div class="demo-scale-pans">${tray(left, '左盘', 'left')}${tray(right, '右盘', 'right')}</div>
      <div class="demo-scale-base" aria-hidden="true"><span class="demo-scale-beam" data-motion="scale-beam" data-motion-effect="tilt"
        data-motion-state="${angle}" style="transform:rotate(${angle}deg)"></span><i></i></div>
      ${tray(table, '桌上', 'table')}
    </div>`;
  }

  const scaleZones = { left: '左盘', right: '右盘', table: '桌上' };
  const scaleResults = { left: '左盘升高', right: '右盘升高', level: '两盘平衡' };

  function scaleGameMarkup() {
    const zone = name => `<div class="demo-scale-tray" data-side="${name}" data-scale-zone="${name}">
      <button class="secondary demo-scale-drop" type="button" data-scale-place="${name}">
        <span data-pinyin>${scaleZones[name]}</span><span class="demo-scale-count"></span>
      </button>
      <div class="demo-scale-slots"></div></div>`;
    return `<div class="demo-scale-game" data-scale-board>
      <div class="demo-scale-machine">
        <div class="demo-scale-pans">${zone('left')}${zone('right')}</div>
        <div class="demo-scale-hardware" aria-hidden="true"><span class="demo-scale-arm"></span><span class="demo-scale-hinge"></span></div>
      </div>
      ${zone('table')}
    </div>
    <ol class="demo-scale-history" aria-label="称重记录" data-scale-history hidden></ol>
    <span class="demo-ball demo-scale-ghost" data-scale-ghost aria-hidden="true" hidden></span>`;
  }

  function candyGameMarkup() {
    return `<div class="demo-candy-board" data-candy-board>
      <div class="demo-candy-tray">
        <div class="demo-candy-tray-label"><span data-pinyin>哥哥</span><strong data-candy-count="older"></strong></div>
        <div class="demo-candy-pile" data-candy-pile="older" role="group" aria-label="哥哥的糖果"></div>
      </div>
      <div class="demo-candy-tray">
        <div class="demo-candy-tray-label"><span data-pinyin>弟弟</span><strong data-candy-count="younger"></strong></div>
        <div class="demo-candy-pile" data-candy-pile="younger" role="group" aria-label="弟弟的糖果"></div>
      </div>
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

  function flagsGraphic({ people, highlight, period }) {
    let redOrder = 0;
    let yellowOrder = 0;
    const flag = (color, label, index, order) => `<i class="demo-flag ${color}" data-motion="${color}-${index}" data-motion-effect="flag"
      data-motion-delay="${order * 280}"><span class="sr-only">${label}</span></i>`;
    const person = ({ index, red, yellow }) => `<div class="demo-flag-person${highlight && red && yellow ? ' both' : ''}"
        data-motion="person-${index}" data-motion-state="${highlight && red && yellow}">
        <div class="demo-flag-pair">${red ? flag('red', '红旗', index, redOrder++) : ''}${yellow ? flag('yellow', '黄旗', index, yellowOrder++) : ''}</div>
        <span>${index}</span>
      </div>`;
    if (!period) return `<div class="demo-flags" role="group" aria-label="每个人领到的旗">${people.map(person).join('')}</div>`;
    const groups = [];
    for (let start = 0; start < people.length; start += period) {
      const end = Math.min(start + period, people.length);
      groups.push(`<div class="demo-flag-period" role="group" aria-label="第 ${start + 1} 人到第 ${end} 人">
        ${people.slice(start, end).map(person).join('')}</div>`);
    }
    return `<div class="demo-flags-by-period" style="--flag-period:${period}" role="group" aria-label="每 ${period} 个位置一组">${groups.join('')}</div>`;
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

  function roadGraphic({ intervals, gap, ring, divide, plant, markers, visibleLength, description }) {
    const arc = 360 / intervals;
    const measureAlong = plant && !ring;
    const beat = Math.max(160, Math.min(530, 3200 / intervals));
    const plantingStart = 280;
    const treeDuration = measureAlong ? beat * .48 : Math.min(270, beat * .7);
    const lineDuration = beat * .36;
    const labelDuration = beat * .16;
    const dropAt = index => plantingStart + index * beat;
    const plantedAt = index => dropAt(index) + treeDuration;
    const narrowRows = intervals <= 6 ? 1 : Math.ceil(intervals / 5);
    const rows = Math.ceil(intervals / 12);
    const roadMotion = (key, index, effect, delay, duration) =>
      `data-motion="${key}-${index}" data-motion-effect="${effect}" data-motion-delay="${delay}" data-motion-duration="${duration}"`;
    const gaps = divide && !measureAlong ? Array.from({ length: intervals }, (_, index) => {
      const delay = Math.min(index * 45, 420);
      return ring ? `<i class="demo-road-arc" data-motion="gap-${index}" data-motion-effect="reveal" data-motion-delay="${delay}"
        style="--arc-start:${index * arc + 3}deg;--arc-length:${arc - 6}deg"></i>`
        : `<div class="demo-road-gap" data-motion="gap-${index}" data-motion-effect="draw" data-motion-delay="${delay}"
          style="left:${index * 100 / intervals}%;width:${100 / intervals}%"></div>`;
    }).join('') : '';
    let treeNumber = 0;
    const points = markers.map(({ index, kind }) => {
      const angle = 2 * Math.PI * index / intervals;
      const left = ring ? 50 + Math.sin(angle) * 42 : index / intervals * 100;
      const top = ring ? `${50 - Math.cos(angle) * 42}%` : measureAlong ? 'var(--road-tree-top)' : '50%';
      const position = `style="left:${left}%;top:${top}"`;
      if (kind !== 'tree') {
        return `<span class="demo-road-point${kind === 'endpoint' ? ' endpoint' : ''}" ${position}></span>`;
      }
      const number = ++treeNumber;
      return `<span class="demo-tree" ${position}><span class="demo-tree-drop" ${roadMotion('tree', index, 'road-tree', dropAt(index), treeDuration)}>
        <span class="demo-tree-number" style="--tree-number-row:${(number - 1) % 2}">${number}</span><span class="demo-tree-glyph">🌳</span>
      </span></span>`;
    }).join('');
    const units = measureAlong ? markers.map(({ index }) => {
      const left = index * 100 / intervals;
      const segment = index < intervals ? `<i class="demo-road-measure"
        ${roadMotion('distance-line', index, 'road-line', plantedAt(index + 1), lineDuration)} style="left:${left}%;width:${100 / intervals}%"></i>` : '';
      const labelAt = plantedAt(index) + (index === 0 ? 0 : lineDuration);
      return `${segment}<span class="demo-road-distance" ${roadMotion('distance', index, 'road-mark', labelAt, labelDuration)}
        style="left:${left}%;--road-label-row:${index % rows};--road-label-narrow-row:${index % narrowRows}">${index * gap} m</span>`;
    }).join('') : '';
    const finish = visibleLength === null ? ring ? '' : '终点' : `${visibleLength} 米`;
    return `<div role="img" aria-label="${description}">
      <div class="demo-road${ring ? ' ring' : ''}${intervals > 12 ? ' dense' : ''}${measureAlong ? ' measured' : ''}"
        ${measureAlong ? `style="--road-label-rows:${rows};--road-label-narrow-rows:${narrowRows}"` : ''}
        aria-hidden="true">${gaps}${points}${units}</div>
      ${measureAlong ? '' : `<div class="demo-road-labels" aria-hidden="true"><span>${ring ? '起点也是终点' : '0 米'}</span>
        ${divide ? `<span>每段 ${gap} 米</span>` : ''}<span>${finish}</span></div>`}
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

  const graphics = { bars: barsGraphic, apples: applesGraphic, quantity: quantitiesGraphic, 'label-picker': labelPickerGraphic,
    boxes: boxesGraphic, scale: scaleGraphic, stones: stonesGraphic,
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

  const cakeInset = 22;
  const cakeSize = 256;
  const cakeViewSize = cakeSize + cakeInset * 2;
  const cakeCoord = value => cakeInset + value * cakeSize;

  function cakeGameMarkup() {
    return `<p class="sr-only" id="cake-keyboard-help">用方向键移动光标，按回车选两点切一刀。</p>
      <svg class="demo-cake-board" data-cake-board viewBox="0 0 ${cakeViewSize} ${cakeViewSize}" tabindex="0"
        role="group" aria-label="方形蛋糕" aria-describedby="cake-keyboard-help">
        <g aria-hidden="true">
          <rect class="demo-cake-plate" x="9" y="9" width="282" height="282" rx="22" />
          <g data-cake-pieces></g>
          <rect class="demo-cake-edge" x="${cakeInset}" y="${cakeInset}" width="${cakeSize}" height="${cakeSize}" />
          <g data-cake-lines></g><g data-cake-labels></g><g data-cake-guide></g>
        </g>
      </svg>`;
  }

  function cakeLine([start, end], className = '') {
    return `<line class="${className}" x1="${cakeCoord(start[0])}" y1="${cakeCoord(start[1])}"
      x2="${cakeCoord(end[0])}" y2="${cakeCoord(end[1])}" />`;
  }

  function cakeLabel(points, index) {
    const x = points.reduce((sum, point) => sum + point[0], 0) / points.length;
    const y = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    const radius = Math.min(...points.map(([ax, ay], side) => {
      const [bx, by] = points[(side + 1) % points.length];
      const length = Math.hypot(bx - ax, by - ay);
      return length ? Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / length : Infinity;
    }));
    const size = Math.max(8, Math.min(23, radius * cakeSize * 1.55));
    return `<text data-cake-number="${index + 1}" x="${cakeCoord(x)}" y="${cakeCoord(y)}" font-size="${size}">${index + 1}</text>`;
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
    const stoneTurnDuration = 1200;
    let active;
    let timer = null;
    let autoReadyAt = 0;
    let stoneTurnTimer = null;
    let scaleDrag = null;
    let ignoreScaleClick = false;
    let cakeDrag = null;
    let cakeAnchor = null;
    let cakeCursor = [0.5, 0.5];
    const find = selector => dialog.querySelector(selector);
    const annotate = node => window.PinyinAid.annotate(node);
    const candyPile = side => find(`[data-candy-pile="${side}"]`);

    function save() {
      const snapshot = { params: { ...active.params }, index: active.index };
      if (Object.keys(active.labelSelection).length) snapshot.labelSelection = { ...active.labelSelection };
      if (active.stoneGame) snapshot.stoneGame = active.stoneGame;
      if (active.scaleGame) snapshot.scaleGame = active.scaleGame;
      if (active.cakeGame) snapshot.cakeGame = active.cakeGame;
      if (active.definition.candyGame) {
        snapshot.candyTransfers = active.candyTransfers;
        if (active.candySelected.length) snapshot.candySelected = active.candySelected;
        if (active.candyLastBatch) snapshot.candyLastBatch = active.candyLastBatch;
      }
      onSave(active.id, snapshot);
    }

    function drawCandyPile(pile, ids, paired, owner) {
      const keep = new Set(ids);
      const pieces = new Map();
      for (const piece of [...pile.children]) {
        const id = Number(piece.dataset.candyId);
        if (keep.has(id)) pieces.set(id, piece);
        else piece.remove();
      }
      ids.forEach((id, index) => {
        let item = pieces.get(id);
        if (!item) {
          item = document.createElement('button');
          item.type = 'button';
          item.className = 'demo-candy-slot';
          item.dataset.candyId = id;
          const piece = document.createElement('span');
          piece.className = 'demo-candy-piece';
          item.append(piece);
        }
        const number = index + 1;
        const piece = item.firstElementChild;
        piece.textContent = number;
        piece.classList.toggle('surplus', index >= paired);
        item.setAttribute('aria-label', `选择${owner}的 ${number} 号糖果`);
        item.setAttribute('aria-pressed', String(active.candySelected.includes(id)));
        const current = pile.children[index];
        if (current !== item) pile.insertBefore(item, current ?? null);
      });
    }

    function describeCandyGap(gap) {
      if (gap === 0) return '一样多';
      return `${gap > 0 ? '哥哥' : '弟弟'}多 ${Math.abs(gap)} 颗`;
    }

    function drawCandyGame() {
      const { params, candyTransfers, candySelected, candyLastBatch } = active;
      const piles = model.candyPiles(params, candyTransfers);
      const older = piles.older.length;
      const younger = piles.younger.length;
      const gap = older - younger;
      const amount = Math.abs(candyLastBatch);
      const fromOlder = candyLastBatch > 0;
      find('[data-candy-count="older"]').textContent = `${older} 颗`;
      find('[data-candy-count="younger"]').textContent = `${younger} 颗`;
      drawCandyPile(candyPile('older'), piles.older, younger, '哥哥');
      drawCandyPile(candyPile('younger'), piles.younger, older, '弟弟');
      const status = find('[data-demo-frame]');
      const currentGap = describeCandyGap(gap);
      status.querySelector('h3').textContent = currentGap;
      const previousGap = describeCandyGap(gap + 2 * candyLastBatch);
      const feedback = amount ? `${fromOlder ? '哥哥给弟弟' : '弟弟给哥哥'} ${amount} 颗。${previousGap} → ${currentGap}。` : '';
      const goal = params.targetGap ? `目标是哥哥多 ${params.targetGap} 颗。` : '';
      status.querySelector('p').textContent = `${goal}${feedback || '从任意一边选糖，可以多选。'}`;
      find('[data-candy-counts]').textContent = `哥哥 ${older} 颗，弟弟 ${younger} 颗。`;
      const confirm = find('[data-candy-give]');
      const selectedCount = candySelected.length;
      const source = model.candySelectionSide(piles, candySelected);
      if (source === 'younger') confirm.textContent = '给哥哥';
      else confirm.textContent = selectedCount ? `给弟弟 ${selectedCount} 颗` : '确认给出';
      confirm.setAttribute('aria-disabled', String(selectedCount === 0));
      find('[data-candy-reset]').setAttribute('aria-disabled', String(amount === 0 && selectedCount === 0));
      annotate(status);
      annotate(find('.demo-controls'));
    }

    function selectCandy(side, id) {
      const { params, candyTransfers, candySelected } = active;
      const piles = model.candyPiles(params, candyTransfers);
      const selected = piles[side].includes(candySelected[0]) ? candySelected : [];
      active.candySelected = selected.includes(id) ? selected.filter(candy => candy !== id) : [...selected, id];
      drawCandyGame();
      save();
    }

    function animateCandyTransfers(starts, destination) {
      const body = find('.demo-body');
      const scrollTop = body.scrollTop;
      destination.lastElementChild.firstElementChild.scrollIntoView({ block: 'nearest' });
      const viewport = body.getBoundingClientRect();
      const tray = destination.getBoundingClientRect();
      const scroll = body.scrollTop - scrollTop;
      starts.forEach(({ id, x, y }, index) => {
        const candy = destination.querySelector(`[data-candy-id="${id}"] .demo-candy-piece`);
        const bounds = candy.getBoundingClientRect();
        if (bounds.top < Math.max(viewport.top, tray.top) - 1 || bounds.bottom > Math.min(viewport.bottom, tray.bottom) + 1) return;
        const startY = Math.max(viewport.top + bounds.height / 2, Math.min(viewport.bottom - bounds.height / 2, y - scroll));
        const flying = candy.cloneNode(true);
        flying.classList.add('flying');
        flying.setAttribute('aria-hidden', 'true');
        flying.style.left = `${bounds.left}px`;
        flying.style.top = `${bounds.top}px`;
        find('[data-candy-board]').append(flying);
        const flight = animator.fly(flying, { x: x - bounds.width / 2, y: startY - bounds.height / 2 }, Math.min(index, 5) * 65);
        if (!flight) {
          flying.remove();
          return;
        }
        const slot = candy.parentElement;
        slot.style.visibility = 'hidden';
        const finish = () => {
          flying.remove();
          slot.style.visibility = '';
        };
        flight.finished.then(finish, finish);
      });
    }

    function changeCandyMove(transfers, starts = [], from) {
      animator.cancel();
      active.candyTransfers = transfers;
      active.candySelected = [];
      active.candyLastBatch = from === 'younger' ? -starts.length : starts.length;
      drawCandyGame();
      if (starts.length) animateCandyTransfers(starts, candyPile(from === 'older' ? 'younger' : 'older'));
      else {
        candyPile('older').scrollTop = 0;
        candyPile('younger').scrollTop = 0;
      }
      save();
    }

    function giveCandy() {
      const { params, candyTransfers, candySelected } = active;
      const side = model.candySelectionSide(model.candyPiles(params, candyTransfers), candySelected);
      if (!side) return;
      const source = candyPile(side);
      const { top, bottom } = source.getBoundingClientRect();
      const starts = candySelected.map(id => {
        const piece = source.querySelector(`[data-candy-id="${id}"] .demo-candy-piece`);
        const { x, y, width, height } = piece.getBoundingClientRect();
        return { id, x: x + width / 2, y: Math.max(top, Math.min(bottom, y + height / 2)) };
      });
      const moves = side === 'older' ? candySelected : candySelected.map(id => -id);
      changeCandyMove([...candyTransfers, ...moves], starts, side);
    }

    function cakePoint(board, event) {
      const rect = board.getBoundingClientRect();
      return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height]
        .map(fraction => (fraction * cakeViewSize - cakeInset) / cakeSize);
    }

    function drawCakeGuide(board, start = null, end = null) {
      const guide = board.querySelector('[data-cake-guide]');
      const cut = start && end && model.cakeCutFromDrag(start, end);
      const dot = point => `<circle cx="${cakeCoord(point[0])}" cy="${cakeCoord(point[1])}" r="4" />`;
      guide.innerHTML = `${cut ? cakeLine(cut, 'demo-cake-preview') : ''}${start ? dot(start) : ''}${end ? dot(end) : ''}`;
    }

    function drawCakeGame(layout = model.cakeLayout(active.cakeGame.cuts)) {
      const { cuts, limit } = active.cakeGame;
      const { pieces, counts } = layout;
      const board = find('[data-cake-board]');
      board.dataset.complete = String(cuts.length >= limit);
      board.querySelector('[data-cake-pieces]').innerHTML = pieces.map((points, index) =>
        `<polygon data-cake-piece="${index + 1}" data-tone="${index % 6}" points="${points.map(point => point.map(cakeCoord).join(',')).join(' ')}" />`).join('');
      board.querySelector('[data-cake-lines]').innerHTML = cuts.map((cut, index) =>
        cakeLine(cut, index === cuts.length - 1 ? 'demo-cake-latest' : '')).join('');
      board.querySelector('[data-cake-labels]').innerHTML = pieces.map(cakeLabel).join('');
      drawCakeGuide(board);
      const status = find('[data-demo-frame]');
      status.querySelector('h3').textContent = `共 ${pieces.length} 块`;
      status.querySelector('p').textContent = active.cakeFeedback || (cuts.length
        ? `第 ${cuts.length} 刀多切出 ${counts.at(-1) - counts.at(-2)} 块。${cuts.length === limit ? '已经切完。' : ''}`
        : '在蛋糕上拖出一刀，也可以点两处。');
      const controls = find('.demo-controls');
      controls.querySelector('[data-cake-position]').textContent = `已切 ${cuts.length} / ${limit} 刀`;
      for (const button of controls.querySelectorAll('button')) button.setAttribute('aria-disabled', String(!cuts.length));
      annotate(status);
      annotate(controls);
    }

    function cancelCakeCut() {
      const gesture = cakeDrag;
      cakeDrag = null;
      cakeAnchor = null;
      if (gesture?.board.hasPointerCapture(gesture.id)) gesture.board.releasePointerCapture(gesture.id);
      const board = find('[data-cake-board]');
      if (board) drawCakeGuide(board);
    }

    function submitCakeCut(start, end) {
      cancelCakeCut();
      const game = active.cakeGame;
      const cut = model.cakeCutFromDrag(start, end);
      const cuts = cut && [...game.cuts, cut];
      const layout = cuts && model.cakeLayout(cuts);
      if (!layout || layout.counts.at(-1) === layout.counts.at(-2)) {
        active.cakeFeedback = '这条线没有切出新的一块，换个位置试试。';
        drawCakeGame();
        return;
      }
      active.cakeGame = { ...game, cuts };
      active.cakeFeedback = '';
      drawCakeGame(layout);
      save();
    }

    function setCakePoint(board, point) {
      if (cakeAnchor) submitCakeCut(cakeAnchor, point);
      else {
        cakeAnchor = point;
        drawCakeGuide(board, point);
      }
    }

    function editCakeGame(cuts, limit = active.cakeGame.limit) {
      cancelCakeCut();
      active.cakeGame = { cuts, limit };
      active.cakeFeedback = '';
      drawCakeGame();
      save();
    }

    dialog.addEventListener('pointerdown', event => {
      const board = event.target.closest('[data-cake-board]');
      if (!board || cakeDrag || !event.isPrimary || event.button !== 0 || board.dataset.complete === 'true') return;
      cakeDrag = { board, id: event.pointerId, start: cakePoint(board, event), moved: false };
      board.setPointerCapture(event.pointerId);
    });
    dialog.addEventListener('pointermove', event => {
      if (cakeDrag?.id !== event.pointerId) return;
      const { board, start } = cakeDrag;
      const end = cakePoint(board, event);
      if (!cakeDrag.moved && Math.hypot(end[0] - start[0], end[1] - start[1]) < 0.045) return;
      cakeDrag.moved = true;
      drawCakeGuide(board, start, end);
    });
    dialog.addEventListener('pointerup', event => {
      if (cakeDrag?.id !== event.pointerId) return;
      const { board, start, moved } = cakeDrag;
      const end = cakePoint(board, event);
      cakeDrag = null;
      if (moved || Math.hypot(end[0] - start[0], end[1] - start[1]) >= 0.045) submitCakeCut(start, end);
      else setCakePoint(board, end);
    });
    for (const name of ['pointercancel', 'lostpointercapture']) {
      dialog.addEventListener(name, event => {
        if (cakeDrag?.id === event.pointerId) cancelCakeCut();
      });
    }
    dialog.addEventListener('keydown', event => {
      const board = event.target.closest('[data-cake-board]');
      if (!board || board.dataset.complete === 'true') return;
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const direction = arrows[event.key];
      if (direction) {
        event.preventDefault();
        cakeCursor = cakeCursor.map((value, axis) => Math.max(0, Math.min(1, value + direction[axis] * 0.05)));
        drawCakeGuide(board, cakeAnchor, cakeCursor);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) setCakePoint(board, cakeCursor);
      } else if (event.key === 'Escape' && (cakeAnchor || cakeDrag)) {
        event.preventDefault();
        cancelCakeCut();
      }
    });

    function drawScaleGame() {
      const { light, rounds, draft, chosen, guess } = active.scaleGame;
      const finished = guess !== null;
      const canArrange = model.canArrangeScale(active.scaleGame);
      const lastRound = rounds.at(-1);
      const tilt = lastRound && model.scaleResult(lastRound, light);
      const { left, right } = draft ?? lastRound;
      const table = model.scaleBalls.filter(ball => !left.includes(ball) && !right.includes(ball));
      const board = find('[data-scale-board]');
      board.dataset.tilt = draft ? 'level' : tilt;
      board.dataset.arranging = String(canArrange);
      for (const [name, balls] of Object.entries({ left, right, table })) {
        const label = board.querySelector(`[data-scale-place="${name}"]`);
        const canPlace = canArrange && chosen !== null && !balls.includes(chosen);
        label.lastElementChild.textContent = `${balls.length} 颗`;
        label.setAttribute('aria-disabled', String(!canPlace));
        label.parentElement.classList.toggle('can-place', Boolean(canPlace));
        label.tabIndex = canArrange ? 0 : -1;
        label.nextElementSibling.innerHTML = balls.map(ball => {
          const number = finished ? `<span class="demo-ball" data-answer="${ball === light ? 'light' : ball === guess ? 'wrong' : ''}">${ball}</span>`
            : `<button class="demo-ball" type="button" data-scale-ball="${ball}" aria-pressed="${ball === chosen}"
                aria-label="${ball} 号球，${scaleZones[name]}">${ball}</button>`;
          return number;
        }).join('');
      }
      const status = find('[data-demo-frame]');
      const heading = finished ? guess === light ? '找到了轻球' : '选错了'
        : draft ? `第 ${rounds.length + 1} 次称重` : scaleResults[tilt];
      const instruction = finished ? `${light} 号球最轻。`
        : draft ? '拖球上秤，或点球再点盘。'
          : canArrange ? '拖球可再称，也可选球提交答案。' : '选出轻球，再提交答案。';
      status.dataset.state = finished ? guess === light ? 'correct' : 'wrong' : draft ? 'arrange' : 'weighed';
      if (status.dataset.heading !== heading) {
        status.querySelector('h3').textContent = heading;
        status.querySelector('p').textContent = instruction;
        status.dataset.heading = heading;
        annotate(status);
      }
      const history = find('[data-scale-history]');
      history.hidden = !rounds.length;
      history.innerHTML = rounds.map((round, index) => {
        const pans = ['left', 'right'].map(side => {
          const balls = round[side];
          return `${scaleZones[side]}${balls.length ? ` ${balls.join('、')} 号` : '无球'}`;
        });
        return `<li data-pinyin><strong>第 ${index + 1} 次 · ${scaleResults[model.scaleResult(round, light)]}</strong>
          <span>${pans.join('，')}</span></li>`;
      }).join('');
      const primary = find('[data-scale-submit]');
      primary.textContent = draft ? '称一下' : '提交答案';
      primary.setAttribute('aria-disabled', String(draft ? !model.canWeighScale(active.scaleGame) : finished || chosen === null));
      find('[data-scale-continue]').setAttribute('aria-disabled', String(Boolean(draft) || !canArrange));
      annotate(board);
      annotate(history);
      annotate(find('.demo-controls'));
    }

    function updateScaleGame(next, focus) {
      if (next === active.scaleGame) return;
      active.scaleGame = next;
      drawScaleGame();
      if (focus) find(focus)?.focus({ preventScroll: true });
      save();
    }

    function handleScaleClick(button) {
      if (button.getAttribute('aria-disabled') === 'true') return;
      const game = active.scaleGame;
      const { scaleBall, scalePlace } = button.dataset;
      if (scaleBall !== undefined) {
        const ball = Number(scaleBall);
        updateScaleGame({ ...game, chosen: game.chosen === ball ? null : ball }, `[data-scale-ball="${ball}"]`);
      } else if (scalePlace) {
        updateScaleGame(model.moveScaleBall(game, game.chosen, scalePlace), `[data-scale-ball="${game.chosen}"]`);
      } else if (button.hasAttribute('data-scale-submit')) {
        updateScaleGame(game.draft ? model.weighScale(game) : model.submitScaleGuess(game, game.chosen));
      } else if (button.hasAttribute('data-scale-continue')) {
        updateScaleGame(model.continueScale(game));
      } else if (button.hasAttribute('data-scale-reset')) {
        updateScaleGame(model.startScaleGame());
      }
    }

    function scaleZoneAt(x, y) {
      return document.elementFromPoint(x, y)?.closest('[data-scale-zone]');
    }

    function cancelScaleDrag() {
      if (!scaleDrag) return;
      const { source, id, target } = scaleDrag;
      scaleDrag = null;
      source.classList.remove('dragging');
      target?.classList.remove('drop-ready');
      find('[data-scale-ghost]').hidden = true;
      if (source.hasPointerCapture(id)) source.releasePointerCapture(id);
    }

    dialog.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      ignoreScaleClick = false;
      const game = active?.scaleGame;
      if (scaleDrag || !game || !model.canArrangeScale(game)) return;
      const source = event.target.closest('[data-scale-ball]');
      if (!source) return;
      scaleDrag = { source, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, target: null };
      source.setPointerCapture(event.pointerId);
    });
    dialog.addEventListener('pointermove', event => {
      if (scaleDrag?.id !== event.pointerId) return;
      const { clientX: x, clientY: y } = event;
      if (!scaleDrag.moved && Math.hypot(x - scaleDrag.x, y - scaleDrag.y) < 6) return;
      scaleDrag.moved = true;
      scaleDrag.source.classList.add('dragging');
      const ghost = find('[data-scale-ghost]');
      ghost.textContent = scaleDrag.source.dataset.scaleBall;
      ghost.style.left = `${x}px`;
      ghost.style.top = `${y}px`;
      ghost.hidden = false;
      const target = scaleZoneAt(x, y);
      if (target !== scaleDrag.target) {
        scaleDrag.target?.classList.remove('drop-ready');
        target?.classList.add('drop-ready');
        scaleDrag.target = target;
      }
    });
    dialog.addEventListener('pointerup', event => {
      if (scaleDrag?.id !== event.pointerId) return;
      const { moved, source } = scaleDrag;
      const zone = moved && scaleZoneAt(event.clientX, event.clientY)?.dataset.scaleZone;
      ignoreScaleClick = moved;
      cancelScaleDrag();
      if (zone) updateScaleGame(model.moveScaleBall(active.scaleGame, Number(source.dataset.scaleBall), zone));
    });
    for (const name of ['pointercancel', 'lostpointercapture']) {
      dialog.addEventListener(name, event => {
        if (scaleDrag?.id === event.pointerId) cancelScaleDrag();
      });
    }

    function updateStoneSelection(computerCount = 0) {
      const { selected, limit } = active.stoneGame;
      const stones = dialog.querySelectorAll('[data-demo-stone]');
      for (const button of stones) {
        const chosen = selected.includes(Number(button.dataset.demoStone));
        button.setAttribute('aria-pressed', String(chosen));
        button.disabled = computerCount > 0 || !chosen && selected.length >= limit;
      }
      const selection = find('[data-demo-stone-selection]');
      selection.textContent = computerCount ? `电脑拿 ${computerCount} 颗` : stones.length ? `已选 ${selected.length} / ${limit} 颗` : '本局结束';
      const remaining = find('[data-demo-stones-left]');
      remaining.textContent = selected.length || computerCount
        ? `拿后剩 ${stones.length - selected.length} 颗` : `桌上剩 ${stones.length} 颗`;
      find('[data-demo-stone-submit]').setAttribute('aria-disabled', String(!selected.length || computerCount > 0));
      annotate(selection);
      annotate(remaining);
    }

    function drawStoneBoard(player = [], computer = []) {
      const game = active.stoneGame;
      const selected = new Set(game.selected);
      const computerStones = new Set(computer);
      const available = model.remainingStones(game);
      const remaining = [...available.filter(id => !selected.has(id)), ...computer].sort((a, b) => a - b);
      const picked = selected.size ? available.filter(id => selected.has(id)) : player;
      const tile = (id, takenBy) => takenBy
        ? `<span class="demo-stone-slot" aria-hidden="true"><span class="demo-game-stone" data-taken-by="${takenBy}"></span></span>`
        : `<button class="secondary" type="button" data-demo-stone="${id}" aria-label="第 ${id} 颗石子">
          <span class="demo-game-stone" aria-hidden="true"></span></button>`;

      const field = find('.demo-stone-field');
      const total = remaining.length + picked.length;
      field.style.setProperty('--stone-count', total);
      field.classList.toggle('empty', total === 0);
      find('.demo-stone-board').classList.toggle('no-remainder', remaining.length === 0);
      const remainingLane = find('.demo-stone-remainder');
      remainingLane.style.setProperty('--stone-lane-count', remaining.length);
      remainingLane.querySelector('.demo-stone-grid').innerHTML = remaining.map(id => tile(id, computerStones.has(id) ? 'computer' : '')).join('');
      remainingLane.querySelector('.demo-stone-brace').toggleAttribute('hidden', remaining.length === 0);
      const pickedLane = find('.demo-stone-picked');
      pickedLane.style.setProperty('--stone-lane-count', picked.length);
      pickedLane.hidden = picked.length === 0;
      pickedLane.innerHTML = picked.map(id => tile(id, selected.size ? '' : 'player')).join('');
    }

    function drawStoneGame(animateMoves = false) {
      const game = active.stoneGame;
      const { moves, limit, total } = game;
      const status = find('[data-demo-frame]');
      const userLast = moves.length % 2 === 1;
      const player = moves.at(userLast ? -1 : -2);
      const computer = userLast ? null : moves.at(-1);
      const computerTaking = stoneTurnTimer !== null && computer;
      const trial = computerTaking ? null : model.stoneTrial(game);
      const addOne = trial?.won && trial.nextTotal !== null;
      const winner = trial?.won ? '你赢了' : '电脑赢了';
      status.querySelector('h3').textContent = computerTaking ? '电脑回合' : trial ? `${active.stoneResultRestored ? '上局' : ''}${winner}`
        : player ? '轮到你' : `从 ${total} 颗开始`;
      let detail = `你先拿，每次最多拿 ${limit} 颗。拿到最后一颗的人获胜。`;
      if (trial) {
        if (total <= limit) detail = `${total} 颗可以一次拿完。`;
        else if (trial.opening) {
          const left = total - trial.opening;
          detail = `先拿 ${trial.opening} 颗，把 ${left} 颗留给电脑。轮到谁面对 ${left} 颗，谁就会输。`;
        } else if (total === limit + 1) detail = '你拿完以后，剩下的石子电脑能一次拿完。';
        else detail = `你拿完后，电脑总能补到两人一共拿 ${limit + 1} 颗，最后一颗就归电脑。`;
      } else if (player) {
        detail = `你拿了 ${player.length} 颗。电脑${computerTaking ? '要拿' : '拿了'} ${computer.length} 颗。`;
      }
      if (addOne) detail += ` 加 1 颗，下一局从 ${trial.nextTotal} 颗开始。`;
      status.querySelector('p').textContent = detail;
      if (animateMoves) drawStoneBoard(player ?? [], computer ?? []);
      else drawStoneBoard();
      updateStoneSelection(computerTaking ? computer.length : 0);
      const submit = find('[data-demo-stone-submit]');
      submit.textContent = '提交';
      if (trial) {
        const next = trial.nextTotal;
        submit.textContent = addOne ? `加到 ${next} 颗` : next ? `试试 ${next} 颗` : `再试 ${total} 颗`;
      }
      if (trial) submit.setAttribute('aria-disabled', 'false');
      find('[data-demo-stone-reset]').hidden = Boolean(trial && !trial.nextTotal);
      find('[data-demo-stone-first]').hidden = total === 1 || model.hasPlayedStoneTotal(game, 1);
      annotate(status);
      annotate(find('.demo-controls'));
    }

    function beginStoneGame(settings) {
      stop();
      active.stoneGame = model.startStones(settings, active.stoneGame);
      active.stoneResultRestored = false;
      const form = find('[data-demo-form]');
      for (const name of ['total', 'limit']) {
        const input = form.elements[name];
        input.value = String(settings[name]);
        syncRange(input);
      }
      drawStoneGame();
      find('.demo-body').scrollTop = 0;
      find('[data-demo-stone="1"]').focus({ preventScroll: true });
      save();
    }

    function handleStoneClick(button) {
      const game = active.stoneGame;
      if (button.hasAttribute('data-demo-stone')) {
        const id = Number(button.dataset.demoStone);
        if (button.disabled) return;
        const selected = game.selected.includes(id) ? game.selected.filter(stone => stone !== id) : [...game.selected, id];
        const focused = document.activeElement === button;
        active.stoneGame = { ...game, selected };
        drawStoneBoard();
        updateStoneSelection();
        if (focused) find(`[data-demo-stone="${id}"]`)?.focus({ preventScroll: true });
      } else if (button.hasAttribute('data-demo-stone-submit')) {
        if (button.getAttribute('aria-disabled') === 'true') return;
        const trial = model.stoneTrial(game);
        if (trial) {
          beginStoneGame({ total: trial.nextTotal ?? game.total, limit: game.limit });
          return;
        }
        if (!game.selected.length || stoneTurnTimer !== null) return;
        const next = model.playStoneRound(game);
        active.stoneGame = next;
        const animateRound = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const showComputer = animateRound && next.moves.length === game.moves.length + 2;
        if (animateRound) {
          const body = find('.demo-body');
          const originalScroll = body.scrollTop;
          stoneTurnTimer = setTimeout(() => {
            stoneTurnTimer = null;
            if (!dialog.open || active?.stoneGame !== next) return;
            drawStoneGame();
            body.scrollTop = originalScroll;
          }, showComputer ? stoneTurnDuration + 60 : 320);
        }
        drawStoneGame(animateRound);
        if (showComputer) find('[data-taken-by="computer"]')?.closest('.demo-stone-slot').scrollIntoView({ block: 'nearest' });
      } else if (button.hasAttribute('data-demo-stone-reset')) {
        beginStoneGame(game);
        return;
      } else if (button.hasAttribute('data-demo-stone-first')) {
        beginStoneGame({ total: 1, limit: game.limit });
        return;
      } else {
        return;
      }
      save();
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
      cancelScaleDrag();
      if (cakeDrag || cakeAnchor) cancelCakeCut();
      clearTimeout(timer);
      timer = null;
      clearTimeout(stoneTurnTimer);
      stoneTurnTimer = null;
    }

    function scheduleAuto() {
      timer = setTimeout(() => {
        advance(1);
        if (timer !== null) scheduleAuto();
      }, Math.max(1800, autoReadyAt - performance.now()));
    }

    function draw(previous) {
      if (active.definition.candyGame) {
        drawCandyGame();
        return;
      }
      if (active.cakeGame) {
        drawCakeGame();
        return;
      }
      if (active.scaleGame) {
        drawScaleGame();
        return;
      }
      if (active.stoneGame) {
        drawStoneGame();
        return;
      }
      const { index, frames, params, definition } = active;
      const current = frames[index];
      const status = find('[data-demo-frame]');
      const place = find('[data-demo-visual]');
      animator.cancel();
      const before = previous ? animator.capture(place) : null;
      status.querySelector('h3').textContent = current.title;
      status.querySelector('p').textContent = current.detail;
      drawGraphic(place, current.visual, previous, animator);
      if (current.visual?.kind === 'label-picker') {
        showLabelSelection(place.querySelector('[data-demo-label-picker]'), current.visual, active.labelSelection);
      }
      updateControls();
      if (definition.directional) {
        dialog.querySelectorAll('[data-demo-direction]').forEach(button =>
          button.setAttribute('aria-pressed', String(Number(button.dataset.demoDirection) === params.direction)));
      }
      annotate(status);
      annotate(place);
      const motionTime = before ? animator.play(place, before, previous, current.visual) : 0;
      autoReadyAt = motionTime ? performance.now() + motionTime + 350 : 0;
    }

    function advance(delta) {
      const { frames } = active;
      const next = Math.max(0, Math.min(frames.length - 1, active.index + delta));
      if (next === active.index) return;
      const leaving = frames[active.index].visual;
      const backFromAppleStep = delta < 0 && leaving?.kind === 'apples';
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
      delete active.labelSelection.pick;
      active.params = params;
      active.index = 0;
      active.frames = frames;
      if (definition.candyGame) {
        animator.cancel();
        active.candyTransfers = [];
        active.candySelected = [];
        active.candyLastBatch = 0;
        candyPile('older').scrollTop = 0;
        candyPile('younger').scrollTop = 0;
      }
      draw();
      save();
      return true;
    }

    function chooseLabel(button) {
      const { demoLabelBox, demoLabelFruit } = button.dataset;
      const { visual } = active.frames[active.index];
      if (!visual.draw) {
        active.labelSelection.exploredBox = Number(demoLabelBox);
      } else {
        const form = find('[data-demo-form]');
        if (demoLabelBox !== undefined) {
          const box = Number(demoLabelBox);
          if (active.params.box !== box || !active.labelSelection.pick) active.labelSelection.pick = 'box';
          active.params.box = box;
          form.elements.box.value = demoLabelBox;
        } else {
          active.labelSelection.pick = 'fruit';
          active.params.fruit = Number(demoLabelFruit);
          form.elements.fruit.value = demoLabelFruit;
        }
        active.frames = active.definition.build(active.params);
      }
      stop();
      updateControls();
      const picker = find('[data-demo-label-picker]');
      annotate(showLabelSelection(picker, active.frames[active.index].visual, active.labelSelection));
      picker.scrollIntoView({ block: 'nearest' });
      save();
    }

    function chooseScaleResult(button) {
      const previous = active.frames[active.index].visual;
      const result = button.dataset.demoScaleResult;
      const branch = previous.branches?.find(option => option.tilt === result);
      if (!branch?.balls.length) return;
      stop();
      if (previous.tilt === result) {
        updateControls();
        return;
      }
      const light = branch.balls[Math.floor(branch.balls.length / 2)];
      active.params = { ...active.params, light };
      active.frames = active.definition.build(active.params);
      const slider = find('[name="light"]');
      slider.value = String(light);
      syncRange(slider);
      draw(previous);
      find(`[data-demo-scale-result="${result}"]`)?.focus({ preventScroll: true });
      save();
    }

    function updateFields(form) {
      for (const field of active.definition.fields) {
        const wrapper = form.querySelector(`[data-field="${field.id}"]`);
        const hidden = field.round !== undefined && field.round > Number(form.elements.rounds.value) ||
          field.mode !== undefined && field.mode !== Number(form.elements.mode.value);
        wrapper.hidden = hidden;
        for (const control of wrapper.querySelectorAll('input, select')) control.disabled = hidden;
      }
    }

    function open(group, question, saved) {
      stop();
      const definition = model.create(group, question);
      const snapshot = model.validSnapshot(definition, saved) ? saved : { params: definition.defaults, index: 0 };
      const params = { ...snapshot.params };
      active = { id: question.id, params, index: snapshot.index, frames: definition.build(params), definition,
        labelSelection: { ...snapshot.labelSelection } };
      const { fields, directional } = definition;
      if (definition.stoneGame) {
        active.stoneGame = snapshot.stoneGame ?? model.startStones({ limit: params.limit });
        active.stoneResultRestored = Boolean(snapshot.stoneGame && model.stoneTrial(snapshot.stoneGame));
      }
      if (definition.scaleGame) active.scaleGame = snapshot.scaleGame ?? model.startScaleGame();
      if (definition.cakeGame) active.cakeGame = snapshot.cakeGame ?? { limit: params.cuts, cuts: [] };
      const game = active.stoneGame;
      const weighingGame = active.scaleGame;
      const cakeGame = active.cakeGame;
      const candyGame = definition.candyGame;
      if (candyGame) {
        active.candyTransfers = model.candyTransfersFromSnapshot(snapshot);
        active.candySelected = [].concat(snapshot.candySelected ?? []);
        active.candyLastBatch = snapshot.candyLastBatch ?? Math.sign(active.candyTransfers.at(-1) ?? 0);
      }
      const gameSettings = game || cakeGame || candyGame;
      const showQuestionBelow = weighingGame || cakeGame;
      cakeCursor = [0.5, 0.5];
      dialog.classList.toggle('demo-scale-dialog', Boolean(weighingGame));
      dialog.classList.toggle('demo-cake-dialog', Boolean(cakeGame));
      dialog.classList.toggle('demo-candy-dialog', Boolean(candyGame));
      const displayedFields = weighingGame ? [] : cakeGame ? fields.filter(field => field.id === 'cuts')
        : game ? fields.filter(field => field.id !== 'opponent') : fields;
      const original = `<details class="demo-original"><summary data-pinyin>查看题目</summary><p data-pinyin>${html(question.prompt)}</p></details>`;
      dialog.innerHTML = `
        <header class="demo-header"><h2 id="thinking-demo-title" data-pinyin>${game ? '轮流拿石子' : html(question.title)}</h2>
          <button class="secondary" type="button" data-demo-close autofocus>关闭</button></header>
        <div class="demo-body" role="region" aria-label="${gameSettings || weighingGame ? '游戏内容' : '演示内容'}" tabindex="0">
          ${showQuestionBelow ? '' : original}
          ${displayedFields.length ? `<details class="demo-parameters"><summary data-pinyin>${gameSettings ? '游戏设置' : '演示参数'}</summary>
            <form data-demo-form><div class="demo-fields">${displayedFields.map(field => fieldMarkup(field, cakeGame ? cakeGame.limit : (game ?? params)[field.id])).join('')}</div>
            <button class="secondary" type="submit">${gameSettings ? '应用设置并开局' : '应用参数'}</button></form></details>` : ''}
          <p class="demo-error" data-demo-error data-pinyin role="alert" hidden></p>
          ${directional ? `<div class="demo-directions" role="group" aria-label="推算方向">
            <button class="secondary" type="button" data-demo-direction="0" data-pinyin>倒推</button>
            <button class="secondary" type="button" data-demo-direction="1" data-pinyin>正推</button>
          </div>` : ''}
          <section class="demo-step${weighingGame ? ' demo-scale-step' : ''}${cakeGame ? ' demo-cake-step' : ''}">
            <div data-demo-frame role="status" aria-atomic="true"><h3 data-pinyin></h3><p data-pinyin></p>
              ${candyGame ? '<span class="sr-only" data-candy-counts></span>' : ''}</div>
            <div data-demo-visual>${candyGame ? candyGameMarkup() : cakeGame ? cakeGameMarkup() : weighingGame ? scaleGameMarkup() : game ? `<div class="demo-stone-field" style="--stone-turn-duration:${stoneTurnDuration}ms">
              <div class="demo-stone-board" role="group" aria-label="桌上的石子">
                <div class="demo-stone-lane demo-stone-remainder">
                  <div class="demo-stone-grid"></div>
                  <svg class="demo-stone-brace" viewBox="0 0 300 22" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M 1 2 Q 1 11 14 11 H 137 Q 150 11 150 20 Q 150 11 163 11 H 286 Q 299 11 299 2"
                      vector-effect="non-scaling-stroke" />
                  </svg>
                  <p class="demo-stones-left" data-demo-stones-left role="status" aria-atomic="true" data-pinyin></p>
                </div>
                <div class="demo-stone-lane demo-stone-grid demo-stone-picked" role="group" aria-label="已选石子" hidden></div>
              </div>
              <button class="secondary demo-stone-first" type="button" data-demo-stone-first data-pinyin hidden>从 1 颗开始</button>
            </div>` : ''}</div>
          </section>
          ${showQuestionBelow ? original : ''}
        </div>
        <footer class="demo-controls${game ? ' demo-stone-controls' : ''}${weighingGame ? ' demo-scale-controls' : ''}">
          ${candyGame ? `<div class="demo-buttons demo-candy-actions"><button class="secondary" type="button" data-candy-reset data-pinyin>重来</button>
          <button class="primary" type="button" data-candy-give data-pinyin>确认给出</button></div>`
          : cakeGame ? `<span class="meta" data-cake-position data-pinyin></span>
          <div class="demo-buttons demo-cake-actions"><button class="secondary" type="button" data-cake-reset data-pinyin>重来</button>
          <button class="secondary" type="button" data-cake-undo data-pinyin>撤销一刀</button></div>`
          : weighingGame ? `<div class="demo-buttons demo-scale-actions" data-pinyin>
          <button class="secondary" type="button" data-scale-reset>再玩一局</button>
          <button class="secondary" type="button" data-scale-continue>再称一次</button>
          <button class="primary" type="button" data-scale-submit></button></div>`
          : game ? `<span class="meta demo-stone-selection" data-demo-stone-selection role="status" aria-atomic="true" data-pinyin></span>
          <div class="demo-buttons demo-stone-actions"><button class="secondary" type="button" data-demo-stone-reset>再玩一局</button>
          <button class="primary" type="button" data-demo-stone-submit>提交</button></div>` : `
          <span class="meta" data-demo-position></span>
          <div class="demo-buttons"><button class="secondary" type="button" data-demo-prev>上一步</button>
          <button class="primary" type="button" data-demo-next>下一步</button>
          <button class="secondary" type="button" data-demo-auto>自动播放</button>
          <button class="secondary" type="button" data-demo-reset>重来</button></div>`}
        </footer>`;
      const form = find('[data-demo-form]');
      if (form && !game && !cakeGame) updateFields(form);
      dialog.showModal();
      draw();
      if (candyGame && active.candySelected.length) {
        find('[data-candy-pile] [aria-pressed="true"]').scrollIntoView({ block: 'nearest' });
      }
      annotate(dialog);
      if (weighingGame && !snapshot.scaleGame) save();
    }

    dialog.addEventListener('click', event => {
      const button = event.target.closest('button') ?? event.target.closest('[data-scale-zone]')?.querySelector('[data-scale-place]');
      if (!button) return;
      if (button.hasAttribute('data-demo-close')) {
        stop();
        animator.cancel();
        dialog.close();
        return;
      }
      if (!active) return;
      if (active.definition.candyGame) {
        if (button.getAttribute('aria-disabled') === 'true') return;
        if (button.hasAttribute('data-candy-id')) selectCandy(button.parentElement.dataset.candyPile, Number(button.dataset.candyId));
        if (button.hasAttribute('data-candy-give')) giveCandy();
        if (button.hasAttribute('data-candy-reset')) changeCandyMove([]);
        return;
      }
      if (active.cakeGame) {
        if (button.getAttribute('aria-disabled') === 'true') return;
        if (button.hasAttribute('data-cake-reset')) editCakeGame([]);
        if (button.hasAttribute('data-cake-undo')) editCakeGame(active.cakeGame.cuts.slice(0, -1));
        return;
      }
      if (active.scaleGame) {
        if (!ignoreScaleClick || event.detail === 0) handleScaleClick(button);
        return;
      }
      if (active.stoneGame) {
        handleStoneClick(button);
        return;
      }
      if (button.matches('[data-demo-label-box], [data-demo-label-fruit]')) {
        chooseLabel(button);
      } else if (button.hasAttribute('data-demo-scale-result')) {
        chooseScaleResult(button);
      } else if (button.hasAttribute('data-demo-auto')) {
        if (timer) stop();
        else {
          if (active.index === active.frames.length - 1) { active.index = 0; draw(); save(); }
          scheduleAuto();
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
      syncRange(event.target);
      if (active.stoneGame || active.cakeGame || active.definition.candyGame) return;
      stop();
      updateControls();
      updateFields(form);
    });
    dialog.addEventListener('submit', event => {
      const form = event.target.closest('[data-demo-form]');
      if (!form) return;
      event.preventDefault();
      if (active.cakeGame) {
        const input = form.elements.cuts;
        const limit = Number(input.value);
        if (!Number.isInteger(limit) || limit < Number(input.min) || limit > Number(input.max)) return;
        form.closest('details').open = false;
        editCakeGame([], limit);
        find('[data-cake-board]').focus();
        return;
      }
      if (active.stoneGame) {
        const { total, limit } = form.elements;
        const settings = { total: Number(total.value), limit: Number(limit.value) };
        if (!model.validStoneSettings(settings)) return;
        form.closest('details').open = false;
        beginStoneGame(settings);
        return;
      }
      stop();
      if (!active.definition.candyGame) updateControls();
      const params = { ...active.params };
      for (const { id } of active.definition.fields) {
        const field = form.elements[id];
        if (!field.disabled) params[id] = Number(field.value);
      }
      if (changeParameters(params) && active.definition.candyGame) {
        form.closest('details').open = false;
        find('[data-candy-give]').focus({ preventScroll: true });
      }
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
