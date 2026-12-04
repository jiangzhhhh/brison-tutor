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
      animate(element, [
        { transform: `translate(${x}px,${y}px)`, opacity: 0.88 },
        { transform: `translate(${x * 0.42 + 12}px,${y * 0.42 - 9}px)`, offset: 0.55 },
        { transform: 'translate(0,0)', opacity: 1 },
      ], 570, delay);
    }

    function reverseApples(root, transfer) {
      const adding = transfer.to > transfer.from;
      const duration = 760;
      const delayAt = index => Math.min(index, 7) * 38;
      const enter = (items, lane) => {
        const { x, width } = shape(lane);
        items.forEach((item, index) => {
          const bounds = shape(item);
          const distance = x + width - bounds.width - bounds.x;
          animate(item, [
            { transform: `translate(${distance}px,0)`, opacity: 0 },
            { transform: `translate(${distance * .55}px,-9px)`, opacity: 1, offset: .45 },
            { transform: 'none', opacity: 1 },
          ], duration, delayAt(index));
        });
      };
      const leave = (items, lane) => {
        const { x, width } = shape(lane);
        const exits = items.map(item => {
          const copy = document.createElement('span');
          copy.className = `${item.className} demo-apple-exit`;
          copy.textContent = item.textContent;
          copy.setAttribute('aria-hidden', 'true');
          lane.append(copy);
          return copy;
        });
        // 保留离场苹果的位置，直到整组飞完，避免后面的苹果中途换行。
        const flights = exits.map((item, index) => {
          const bounds = shape(item);
          const distance = x + width - bounds.width - bounds.x;
          return animate(item, [
            { transform: 'none', opacity: 1 },
            { transform: `translate(${distance * .55}px,-9px)`, opacity: 1, offset: .45 },
            { transform: `translate(${distance}px,0)`, opacity: 0, visibility: 'hidden' },
          ], duration, delayAt(index), 'both')?.finished;
        });
        Promise.allSettled(flights).then(() => exits.forEach(item => item.remove()));
      };
      const bulk = root.querySelector('.demo-bulk');
      if (bulk) {
        const result = root.querySelector('.demo-bar:last-child > div');
        if (adding) enter([bulk], result);
        else leave([bulk], result);
        return;
      }
      const result = root.querySelector('[data-demo-basket="after"] .demo-units');
      if (adding) enter([...result.querySelectorAll('.changed')], result);
      else leave([...root.querySelectorAll('[data-demo-basket="before"] .changed')], result);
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
          if (effect === 'reveal') {
            animate(element, [{ opacity: 0 }, { opacity: 1 }], 390, delay);
            continue;
          }
          const start = effect === 'flag' ? 'translateY(16px) scale(.7)' : effect === 'draw' ? 'scaleX(0)' : 'translateY(-13px) scale(.88)';
          animate(element, [{ transform: start, opacity: 0.22 }, { transform: 'none', opacity: 1 }], 460, delay);
          continue;
        }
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
    }

    function play(root, before, previous, current) {
      if (reduced.matches) return;
      if (current?.transfer?.kind === 'reverse') {
        reverseApples(root, current.transfer);
        return;
      }
      animateKeyed(root, before);
      if (current?.transfer?.kind === 'balance') balanceUnits(root, previous, current, before);
      const clue = root.querySelector('.demo-fruit-clue');
      if (clue && previous?.drawn === null) {
        const picked = root.querySelector('.demo-box-row:not(.rejected) .demo-fruit-box.chosen .demo-fruit-inside');
        if (picked) {
          const symbol = clue.querySelector('[data-demo-drawn-symbol]');
          fly(symbol, shape(picked), 110);
        }
      }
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

    return { capture, play, paint, cancel };
  }

  window.MathThinkingDemoMotion = { createAnimator };
})();
