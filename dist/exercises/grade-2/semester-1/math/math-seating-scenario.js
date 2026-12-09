((root, factory) => {
  const seating = factory();
  if (typeof module === 'object' && module.exports) module.exports = seating;
  else root.MathSeatingScenario = seating;
})(globalThis, () => {
  'use strict';

  const prefix = 'enough:seat-v1:';
  const forms = ['compare', 'shortage'];
  const range = (start, end) => Array.from({ length: end - start + 1 }, (_, index) => start + index);
  const within = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

  function solve({ tables, seats, occupied, arriving }) {
    const usableTables = tables - 1;
    const capacity = usableTables * seats;
    const free = capacity - occupied;
    const difference = free - arriving;
    return { usableTables, capacity, free, shortage: Math.max(0, -difference),
      sign: difference === 0 ? '＝' : difference > 0 ? '＞' : '＜', expression: `${usableTables} × ${seats}` };
  }

  function build(form, scene) {
    if (!forms.includes(form) || !scene) return;
    const { tables, seats, closed, occupied, arriving } = scene;
    if (!within(tables, 3, 6) || !within(seats, 2, 4) || !within(closed, 0, tables - 1) ||
        !within(occupied, 0, (tables - 1) * seats - 1)) return;
    const { usableTables, capacity, free, shortage, sign, expression } = solve(scene);
    const compare = form === 'compare';
    if (compare ? occupied !== 0 || !within(arriving, Math.max(1, free - 3), free + 4) :
      occupied === 0 || !within(arriving, free + 1, free + 5)) return;

    const setup = '图里一个圆点代表一个座位，打叉的桌子今天停用。';
    const count = `有 ${usableTables} 张可用的桌子，${expression} ＝ ${capacity}（个座位）。`;
    const expected = compare ? (shortage > 0 ? '不够' : '够') : shortage;
    return {
      id: `${prefix}${form}:${tables}-${seats}-${closed}-${occupied}-${arriving}`, typeId: 'enough',
      form: compare ? 'seating-compare' : 'seating-shortage', transfer: !compare,
      scenario: { form, tables, seats, closed, occupied, arriving },
      diagram: { kind: 'seating', tables, seats, unavailable: closed, people: arriving },
      prompt: compare ? `${setup}来了 ${arriving} 人，座位够吗？` :
        `${setup}已经坐了 ${occupied} 人，又来了 ${arriving} 人。新来的还有几人没座位？`,
      fields: compare ? [{ label: '选择答案', options: ['够', '不够'], expected }] : [{ label: '答案（人）', expected }],
      explanation: compare ? `${count}${capacity} ${sign} ${arriving}，${sign === '＝' ? '恰好坐满' : expected}。` :
        `${count}还空 ${capacity} － ${occupied} ＝ ${free}（个座位）。${arriving} － ${free} ＝ ${shortage}（人）。`,
      probe: compare ? { label: '图里有几张可以使用的桌子？', expected: usableTables, skill: '从图里筛选条件' } :
        { label: '新来的人到场前，还空几个座位？', expected: free, skill: '找中间量' }
    };
  }

  function read(id) {
    if (typeof id !== 'string' || !id.startsWith(prefix)) return;
    const match = /^(compare|shortage):(\d)-(\d)-(\d)-(\d{1,2})-(\d{1,2})$/.exec(id.slice(prefix.length));
    if (!match) return;
    const [tables, seats, closed, occupied, arriving] = match.slice(2).map(Number);
    const question = build(match[1], { tables, seats, closed, occupied, arriving });
    if (question?.id === id) return question;
  }

  function scenarioFor(question) {
    if (question?.scenario) return question.scenario;
    if (question?.typeId !== 'enough' || question.diagram?.kind !== 'seating') return;
    const { tables, seats, unavailable, people } = question.diagram;
    return { form: 'compare', tables, seats, closed: unavailable, occupied: 0, arriving: people };
  }

  // 停用标记移到另一张桌子并不会改变数字复测的数量关系。
  const numberKey = ({ form, tables, seats, occupied, arriving }) => `${form}:${tables}-${seats}-${occupied}-${arriving}`;

  const retestConditions = {
    // 把停用桌算进去会让原本不够的座位变成够用。
    'table-count': (scene, result) => result.shortage > 0 && result.shortage <= scene.seats,
    expression: (scene, result) => result.usableTables * scene.seats !== result.usableTables + scene.seats,
    calculation: (_scene, result) => result.capacity >= 12,
    comparison: (_scene, result) => result.sign === '＝',
    free: (scene, result) => scene.occupied >= 2 && result.free >= 2,
    shortage: (_scene, result) => result.shortage >= 2
  };

  function generate(form, { random = Math.random, relation, focus, seen = [], exclude = [] } = {}) {
    if (!forms.includes(form)) return;
    const condition = retestConditions[focus];
    const keys = questions => new Set(questions.map(scenarioFor).filter(Boolean).map(numberKey));
    const tried = keys(seen);
    const omitted = keys(exclude);
    const choices = [];
    for (const tables of range(3, 6)) {
      for (const seats of range(2, 4)) {
        const capacity = (tables - 1) * seats;
        const occupancy = form === 'compare' ? [0] : range(1, capacity - 1);
        for (const occupied of occupancy) {
          const free = capacity - occupied;
          const arrivals = form === 'compare' ? range(Math.max(1, free - 3), free + 4) : range(free + 1, free + 5);
          for (const arriving of arrivals) {
            const scene = { form, tables, seats, occupied, arriving };
            const key = numberKey(scene);
            if (omitted.has(key)) continue;
            const result = solve(scene);
            if (condition ? condition(scene, result) : !relation || result.sign === relation) {
              choices.push({ scene, fresh: !tried.has(key) });
            }
          }
        }
      }
    }
    const fresh = choices.filter(item => item.fresh);
    const pool = fresh.length ? fresh : choices;
    if (!pool.length) return;
    const { scene } = pool[Math.floor(random() * pool.length)];
    return build(form, { ...scene, closed: Math.floor(random() * scene.tables) });
  }

  return Object.freeze({ build, read, solve, scenarioFor, numberKey, generate });
});
