(() => {
  'use strict';

  function node(tag, className = '', label) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (label !== undefined) {
      element.textContent = label;
      element.dataset.pinyin = '';
    }
    return element;
  }

  function bindFigurePager({ previous, next, count, initial = 0, wrap = false, keyboardTarget }, renderPage) {
    let position = initial;
    function update() {
      renderPage(position);
      if (!wrap) {
        previous.setAttribute('aria-disabled', String(position === 0));
        next.setAttribute('aria-disabled', String(position === count - 1));
      }
    }
    function turn(offset) {
      const target = position + offset;
      if (!wrap && (target < 0 || target >= count)) return;
      position = wrap ? (target + count) % count : target;
      update();
    }
    for (const [button, offset] of [[previous, -1], [next, 1]]) {
      button.type = 'button';
      button.addEventListener('click', () => turn(offset));
    }
    keyboardTarget?.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turn(event.key === 'ArrowLeft' ? -1 : 1);
    });
    update();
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

  function renderRectanglePositions(placeholder, { rows, columns, width, height, positions, index, count }, drawCanvas) {
    const figure = node('figure', 'review-rectangle-positions');
    const diagram = node('div');
    const progress = node('span', 'review-rectangle-position');
    progress.setAttribute('role', 'status');
    const previous = node('button', 'secondary', '上个位置');
    const next = node('button', 'secondary', '下个位置');
    const controls = node('div', 'review-rectangle-controls');
    controls.append(previous, progress, next);
    figure.append(node('figcaption', '', `第 ${index} / ${count} 类`), diagram);
    if (positions.length > 1) figure.append(controls);
    placeholder.replaceChildren(figure);
    bindFigurePager({ previous, next, count: positions.length }, position => {
      const [row, column] = positions[position];
      drawCanvas(diagram, { kind: 'review-grid', rows, columns, highlight: { row, column, width, height } });
      progress.textContent = `位置 ${position + 1} / ${positions.length}`;
      progress.dataset.pinyin = '';
      window.PinyinAid.annotate(progress);
    });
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

  function renderFlow({ cells }) {
    const flow = node('ol', 'review-flow');
    for (const text of cells) flow.append(node('li', '', text));
    return flow;
  }

  function renderTrack({ points, equalSpacing, showNeighborGap }) {
    const track = node('ol', 'review-track');
    for (const text of points) track.append(node('li', '', text));
    if (!equalSpacing) return track;
    const figure = node('figure', 'review-sequence-track');
    figure.style.setProperty('--sequence-columns', points.length);
    figure.append(track);
    if (showNeighborGap) {
      const gap = node('span', 'review-track-gap', '?');
      const [left, right] = points;
      gap.setAttribute('role', 'img');
      gap.setAttribute('aria-label', `${left} 和 ${right} 相差多少？`);
      figure.append(gap);
    }
    return figure;
  }

  function renderGroups({ sets }) {
    const root = node('figure', 'review-groups');
    let groups;
    for (const { count, each, name, tone, occupied = 0, unit = '个点' } of sets) {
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
    return root;
  }

  function renderBars({ rows }) {
    const root = node('figure', 'review-bars');
    const max = Math.max(...rows.map(row => row.parts.reduce((sum, part) => sum + part.size, row.offset ?? 0)));
    for (const { name, parts, offset } of rows) {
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
    return root;
  }

  function renderAnimals({ names, icons, total, replaced, highlight = true, pair }) {
    const root = node('ul', 'review-animals');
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
    for (const button of [previous, next]) button.setAttribute('aria-controls', alternate.id);
    pager.append(previous, position, next);
    bindFigurePager({ previous, next, count: orders.length, initial: comparison, wrap: true, keyboardTarget: pager }, current => {
      position.textContent = `${current + 1} / ${orders.length}`;
      position.setAttribute('aria-label', `第 ${current + 1} 种，共 ${orders.length} 种`);
      alternate.replaceChildren(chart('对照排法', orders[current]));
      window.PinyinAid.annotate(alternate);
    });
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

  function renderTable(diagram) {
    const isCampusMap = diagram.kind === 'campus-map';
    const table = node('table', isCampusMap ? 'assessment-table assessment-campus-map' : 'assessment-table');
    if (diagram.equations) table.classList.add('review-equations');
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
    return table;
  }

  function renderClassificationGroups({ sets }) {
    const figure = node('figure', 'block-classification');
    for (const { count, ...block } of sets) {
      figure.append(classificationGroup(Array.from({ length: count }, () => block)));
    }
    return figure;
  }

  function renderPointLine({ labels, arcs = 0, example = false }) {
    const figure = node('figure', 'point-line');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 320 116');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '同一直线上的点，从左到右为 ' + [...labels].join('、'));
    const x = i => 20 + i * 280 / (labels.length - 1);
    function draw(tag, attributes) {
      const element = document.createElementNS(svg.namespaceURI, tag);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      svg.append(element);
      return element;
    }
    draw('path', { d: 'M20 80 H300', stroke: 'currentColor', 'stroke-width': 2 });
    for (let i = 0; i < labels.length; i++) {
      for (let j = i+1; j < labels.length && i < arcs; j++) {
        draw('path', { d: 'M'+x(i)+' 80 Q'+(x(i)+x(j))/2+' '+(80-(x(j)-x(i))*.49)+' '+x(j)+' 80',
          fill: 'none', stroke: 'var(--project-primary)', 'stroke-width': 1.6 });
      }
      draw('circle', { cx: x(i), cy: 80, r: 4, fill: 'currentColor' });
      draw('text', { x: x(i), y: 105, 'text-anchor': 'middle', fill: 'currentColor' }).textContent = labels[i];
    }
    if (example) figure.append(node('figcaption', '', '试画 · ' + labels.length + ' 个点'));
    figure.append(svg);
    return figure;
  }

  const plainFigures = {
    'point-line': renderPointLine,
    'review-classification-groups': renderClassificationGroups,
    'review-flag-cycle': renderFlagCycle,
    'review-lantern-cycle': renderLanternCycle
  };

  const annotatedFigures = {
    'exam-perspectives': diagram => window.MathAssessmentExamUI.renderPerspectives(diagram),
    'review-vertical-calculation': renderVerticalCalculation,
    'review-box-transfer': renderBoxTransfer,
    'review-flag-road': renderFlagRoad,
    'block-classification': renderBlockClassification,
    'review-period-flags': renderPeriodFlags,
    'review-queue': renderQueueComparison,
    'review-label-boxes': renderLabelBoxes,
    'review-timeline': renderTimeline,
    'review-allocation': renderAllocation,
    'review-flow': renderFlow,
    'review-track': renderTrack,
    'review-groups': renderGroups,
    'review-bars': renderBars,
    animals: renderAnimals,
    table: renderTable,
    'campus-map': renderTable
  };

  function render(placeholder, diagram, drawCanvas) {
    const { kind } = diagram;
    if (kind === 'view') {
      placeholder.className = 'diagram objects';
      placeholder.textContent = diagram.objects.join(' ');
      return true;
    }
    if (Object.hasOwn(plainFigures, kind)) {
      placeholder.replaceChildren(plainFigures[kind](diagram));
      return true;
    }
    if (kind === 'rope-ruler') {
      placeholder.innerHTML = window.MathLengthDiagrams.render(diagram);
    } else if (kind === 'review-rectangle-positions') {
      renderRectanglePositions(placeholder, diagram, drawCanvas);
    } else if (Object.hasOwn(annotatedFigures, kind)) {
      placeholder.replaceChildren(annotatedFigures[kind](diagram));
    } else {
      return false;
    }
    window.PinyinAid.annotate(placeholder);
    return true;
  }

  window.MathAssessmentFigures = Object.freeze({ render, node });
})();
