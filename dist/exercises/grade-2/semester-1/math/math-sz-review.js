((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-sz-money.js'), require('./math-sz-shop.js'),
      require('./math-sz-ratio.js'), require('./math-sz-pattern.js'), require('./math-sz-visual.js'));
  } else {
    root.MathSzReview = factory(root.MathSzMoney, root.MathSzShop, root.MathSzRatio, root.MathSzPattern, root.MathSzVisual);
  }
})(globalThis, (money, shop, ratio, pattern, visual) => {
  'use strict';

  const builders = new Map();
  const renderers = new Map();
  for (const [name, group] of Object.entries({money, shop, ratio, pattern, visual})) {
    if (group.render) renderers.set('sz-' + name, group.render);
    for (const [form, build] of Object.entries(group)) {
      if (form === 'render') continue;
      if (builders.has(form)) throw new Error('重复的追问 ' + form);
      builders.set(form, build);
    }
  }

  function render(el, diagram) {
    const draw = renderers.get(diagram?.kind);
    if (!draw) return false;
    el.replaceChildren();
    draw(el, diagram);
    window.PinyinAid.annotate(el);
    return true;
  }

  return Object.freeze({
    version: 20, render,
    supports: question => Boolean(question?.relationProbe && builders.has(question.form)),
    steps: question => builders.get(question.form)(question)
  });
});
