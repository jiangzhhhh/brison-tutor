((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MathReviewA2UI = api;
})(globalThis, () => {
  'use strict';

  const surfaceId = 'math-guide';
  const version = 'v0.9.1';
  const catalogId = 'https://a2ui.org/specification/v0_9_1/catalogs/basic/catalog.json';
  const actions = new Set(['try-again', 'more-help', 'choose']);
  const validId = value => typeof value === 'string' && /^[\w-]{1,40}$/u.test(value);
  const single = node => node && typeof node === 'object' && !Array.isArray(node) && Object.keys(node).length === 1;

  function messagesFor(components) {
    return [{ version, createSurface: { surfaceId, catalogId } }, { version, updateComponents: { surfaceId, components } }];
  }

  // A2UI 的单画面、字面量组件子集。组件树只生成本地 DOM 控件。
  function parse(messages) {
    if (!Array.isArray(messages) || messages.length !== 2 || !messages.every(item =>
      item?.version === version && Object.keys(item).length === 2)) return null;
    const [{ createSurface: start }, { updateComponents: surface }] = messages;
    if (surface?.surfaceId !== surfaceId || start?.surfaceId !== surfaceId || start.catalogId !== catalogId ||
        !Array.isArray(surface.components) || surface.components.length > 12) return null;
    const components = new Map();
    for (const item of surface.components) {
      if (!validId(item?.id) || components.has(item.id) || typeof item.component !== 'string') return null;
      components.set(item.id, item);
    }
    const seen = new Set();
    let retry = false;
    function read(id, depth) {
      if (!components.has(id) || seen.has(id) || depth > 5) return null;
      seen.add(id);
      const props = components.get(id);
      const type = props.component;
      if (type === 'Text') {
        const text = props.text;
        if (typeof text !== 'string' || !text.trim() || text.length > 180 || /[<>]/u.test(text)) return null;
        return { type, text: text.trim() };
      }
      if (type === 'Column' || type === 'Row') {
        const children = props.children;
        if (!Array.isArray(children) || !children.length || children.length > 8) return null;
        const nodes = children.map(child => read(child, depth + 1));
        return nodes.every(Boolean) ? { type, children: nodes } : null;
      }
      if (type !== 'Button' || !single(props.action) || !actions.has(props.action.event?.name)) return null;
      const child = read(props.child, depth + 1);
      if (child?.type !== 'Text' || child.text.length > 40) return null;
      const name = props.action.event.name;
      retry ||= name === 'try-again';
      return { type, id, name, text: child.text };
    }
    const tree = read('root', 0);
    return tree?.type === 'Column' && retry && seen.size === components.size ? tree : null;
  }

  function render(messages, document, onAction, turn) {
    const tree = parse(messages);
    if (!tree) return null;
    function element(node) {
      const el = document.createElement(node.type === 'Button' ? 'button' : node.type === 'Text' ? 'p' : 'div');
      if (node.children) {
        el.className = node.type === 'Row' ? 'guide-row' : 'guide-column';
        for (const child of node.children) el.append(element(child));
      } else {
        el.dataset.pinyin = '';
        el.textContent = node.text;
      }
      if (node.type === 'Button') {
        el.type = 'button';
        el.className = node.name === 'try-again' ? 'primary' : 'secondary';
        el.hidden = turn >= 2 && node.name !== 'try-again';
        el.addEventListener('click', () => onAction({ version, action: { name: node.name, surfaceId,
          sourceComponentId: node.id, timestamp: new Date().toISOString(), context: { label: node.text } } }));
      }
      return el;
    }
    return element(tree);
  }

  const plain = (text, limit) => typeof text === 'string' && Boolean(text.trim()) && text.length <= limit && !/[<>]/u.test(text);
  const fraction = value => Number.isFinite(value) && value >= 0 && value <= 1;

  function sceneFrames(frames, prompt) {
    if (!Array.isArray(frames)) return [];
    return frames.slice(0, 3).flatMap((frame, index) => {
      if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return [];
      const words = Array.isArray(frame.words) ? [...new Set(frame.words.slice(0, 4)
        .filter(word => plain(word, 22) && prompt.includes(word)))] : [];
      const targets = Array.isArray(frame.targets) ? frame.targets.slice(0, 4).filter(validId) : [];
      const areas = Array.isArray(frame.areas) ? frame.areas.slice(0, 3).flatMap(area => {
        if (!area || !['box', 'oval'].includes(area.shape)) return [];
        const { x, y, width, height, shape } = area;
        if (![x, y, width, height].every(fraction) || width < .04 || height < .04 || x + width > 1 || y + height > 1) return [];
        return [{ shape, x, y, width, height, ...(plain(area.label, 18) ? { label: area.label } : {}) }];
      }) : [];
      const tiles = Array.isArray(frame.tiles) ? frame.tiles.slice(0, 6).flatMap(tile => plain(tile?.text, 18) ?
        [{ text: tile.text, emphasized: tile.emphasized === true }] : []) : [];
      if (!words.length && !targets.length && !areas.length && !tiles.length) return [];
      return [{ label: plain(frame.label, 16) ? frame.label : `第 ${index + 1} 步`, words, targets, areas, tiles }];
    });
  }

  return Object.freeze({ messagesFor, parse, render, sceneFrames });
});
