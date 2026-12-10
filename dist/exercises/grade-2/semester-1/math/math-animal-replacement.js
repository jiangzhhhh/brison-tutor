((root, factory) => {
  const replacement = factory();
  if (typeof module === 'object' && module.exports) module.exports = replacement;
  else root.MathAnimalReplacement = replacement;
})(globalThis, () => {
  'use strict';

  const species = [
    { names: ['鸡', '兔'], icons: ['🐔', '🐇'] },
    { names: ['鸭', '狗'], icons: ['🦆', '🐕'] },
    { names: ['鸡', '羊'], icons: ['🐔', '🐐'] }
  ];

  function build(total, target, pair = 0) {
    const base = total * 2;
    const extra = target - base;
    const needed = extra / 2;
    if (!Number.isInteger(needed) || needed < 0 || needed > total) return;
    const states = Array.from({ length: needed + 1 }, (_, replaced) => ({
      kind: 'animals', ...species[pair], total, replaced, legs: base + 2 * replaced
    }));
    return { base, extra, needed, states };
  }

  return Object.freeze({ build });
});
