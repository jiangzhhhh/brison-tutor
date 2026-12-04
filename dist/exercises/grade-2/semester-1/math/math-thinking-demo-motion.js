(() => {
  'use strict';

  function createAnimator() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const animations = new Set();
    let paintRequest = 0;
    const shape = element => {
      const bounds = element.getBoundingClientRect();
      return { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height };
    };

    function cancel() {
      for (const animation of animations) animation.cancel();
      animations.clear();
      cancelAnimationFrame(paintRequest);
      paintRequest = 0;
    }

    function animate(element, frames, duration, delay = 0, fill = 'backwards') {
      if (reduced.matches || !element?.animate) return;
      const animation = element.animate(frames, { duration, delay, easing: 'cubic-bezier(.22,.72,.3,1)', fill });
      animations.add(animation);
      animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
      return animation;
    }

    function capture(root) {
      const origin = shape(root);
      return new Map([...root.querySelectorAll('[data-motion]')].map(element => {
        const bounds = shape(element);
        return [element.dataset.motion, { ...bounds, x: bounds.x - origin.x, y: bounds.y - origin.y,
          state: element.dataset.motionState }];
      }));
    }

    function fly(element, start, delay = 0) {
      if (!element || !start) return;
      const target = shape(element);
      const x = start.x - target.x;
      const y = start.y - target.y;
      return animate(element, [
        { transform: `translate(${x}px,${y}px)`, opacity: 0.88 },
        { transform: `translate(${x * 0.42 + 12}px,${y * 0.42 - 9}px)`, offset: 0.55 },
        { transform: 'translate(0,0)', opacity: 1 },
      ], 570, delay);
    }

    function animateApples(root, { from, count, max }) {
      const label = root.querySelector('[data-demo-apple-count]');
      if (from === count || !label.animate) return;
      const duration = 900;
      const bar = root.querySelector('[data-demo-apple-bar]');
      const departing = [];
      let finished;
      if (bar) {
        finished = [animate(bar, [{ width: `${from * 100 / max}%` }, { width: `${count * 100 / max}%` }], duration)?.finished];
      } else {
        const strip = root.querySelector('.demo-apple-strip');
        const adding = count > from;
        for (let index = count; index < from; index++) {
          const apple = document.createElement('span');
          apple.className = 'demo-apple';
          apple.textContent = '🍎';
          strip.append(apple);
          departing.push(apple);
        }
        const changing = adding ? [...strip.children].slice(from) : departing;
        const visible = { opacity: 1, transform: 'scale(1)' };
        const hidden = { opacity: 0, transform: 'scale(.65)' };
        const frames = adding ? [hidden, visible] : [visible, hidden];
        finished = changing.map((apple, index) =>
          animate(apple, frames, duration, Math.min(index, 4) * 45, 'both')?.finished);
      }
      label.textContent = from;
      Promise.allSettled(finished).then(() => {
        departing.forEach(apple => apple.remove());
        label.textContent = count;
      });
    }

    function balanceUnits(root, previous, current, before) {
      const delta = current.transfer.amount - (previous?.transfer?.amount ?? 0);
      if (!delta || !previous?.rows) return;
      const donor = delta > 0 ? 0 : 1;
      const receiver = 1 - donor;
      const count = Math.abs(delta);
      const recipientBefore = previous.rows[receiver][1];
      const donorBefore = previous.rows[donor][1];
      const origin = shape(root);
      for (let index = 0; index < count; index++) {
        const from = before.get(`unit-${donor}-${donorBefore - count + index}`);
        const to = root.querySelector(`[data-motion="unit-${receiver}-${recipientBefore + index}"]`);
        if (from) fly(to, { x: origin.x + from.x, y: origin.y + from.y }, Math.min(index, 7) * 30);
      }
    }

    function animateKeyed(root, before) {
      const after = capture(root);
      let motionTime = 0;
      for (const element of root.querySelectorAll('[data-motion]')) {
        const key = element.dataset.motion;
        const old = before.get(key);
        const effect = element.dataset.motionEffect;
        const state = element.dataset.motionState;
        if (effect === 'unit') continue;
        if (effect === 'tilt') {
          const from = Number(old?.state ?? state);
          const to = Number(state);
          if (from !== to) animate(element, [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], 540);
          continue;
        }
        const now = after.get(key);
        if (effect === 'stretch') {
          const start = old?.state === state ? old?.width ?? 0 : 0;
          if (Math.abs(now.width - start) > 0.5) {
            animate(element, [{ width: `${start}px` }, { width: `${now.width}px` }], 540);
          }
          continue;
        }
        const delay = Number(element.dataset.motionDelay ?? 0);
        if (!old) {
          if (effect === 'flag') {
            const duration = 200;
            if (animate(element, [
              { transform: 'translateY(-12px)', opacity: 0 },
              { opacity: 1, offset: .45 },
              { transform: 'translateY(0)', opacity: 1 },
            ], duration, delay)) motionTime = Math.max(motionTime, delay + duration);
            continue;
          }
          if (effect === 'road-tree' || effect === 'road-line' || effect === 'road-mark') {
            const duration = Number(element.dataset.motionDuration);
            const frames = effect === 'road-line' ? [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }]
              : effect === 'road-tree' ? [{ opacity: 0, transform: 'translateY(-17px)' }, { opacity: 1, transform: 'translateY(0)' }]
                : [{ opacity: 0 }, { opacity: 1 }];
            if (animate(element, frames, duration, delay)) motionTime = Math.max(motionTime, delay + duration);
            continue;
          }
          if (effect === 'reveal') {
            animate(element, [{ opacity: 0 }, { opacity: 1 }], 390, delay);
            continue;
          }
          const start = effect === 'draw' ? 'scaleX(0)' : 'translateY(-13px) scale(.88)';
          animate(element, [{ transform: start, opacity: 0.22 }, { transform: 'none', opacity: 1 }], 460, delay);
          continue;
        }
        // 已插好的旗跟着所属编号移动，避免父子元素重复平移。
        if (effect === 'flag') continue;
        const x = old.x - now.x;
        const y = old.y - now.y;
        if (Math.abs(x) > 1 || Math.abs(y) > 1) {
          animate(element, [{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], 540, delay);
        } else if (state !== old.state) {
          animate(element, [
            { transform: 'scale(.92)', opacity: 0.62 }, { transform: 'scale(1.06)', offset: 0.6 },
            { transform: 'scale(1)', opacity: 1 },
          ], 420, delay);
        }
      }
      return motionTime;
    }

    function play(root, before, previous, current) {
      if (reduced.matches) return 0;
      if (current?.kind === 'apples') {
        animateApples(root, current);
        return 0;
      }
      const motionTime = animateKeyed(root, before);
      if (current?.transfer?.kind === 'balance') balanceUnits(root, previous, current, before);
      const clue = root.querySelector('.demo-fruit-clue');
      if (clue && previous?.kind === 'label-picker') {
        const picked = root.querySelector('.demo-box-row:not(.rejected) .demo-fruit-box.chosen .demo-fruit-inside');
        if (picked) {
          const symbol = clue.querySelector('[data-demo-drawn-symbol]');
          fly(symbol, shape(picked), 110);
        }
      }
      return motionTime;
    }

    function paint(render, duration = 650) {
      if (reduced.matches) {
        render(1);
        return;
      }
      const started = performance.now();
      function tick(now) {
        const progress = Math.min(1, (now - started) / duration);
        render(progress);
        paintRequest = progress < 1 ? requestAnimationFrame(tick) : 0;
      }
      render(0);
      paintRequest = requestAnimationFrame(tick);
    }

    return { capture, play, paint, cancel, fly };
  }

  window.MathThinkingDemoMotion = { createAnimator };
})();
