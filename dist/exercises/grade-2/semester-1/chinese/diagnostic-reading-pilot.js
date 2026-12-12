((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChineseReadingPilot = factory();
})(globalThis, () => {
  'use strict';

  const scope = 'read-reason/combine-clues';
  const type = 'read-reason';
  const form = 'combine-clues';
  const examProfile = Object.freeze({ id: '2020-广州市荔湾区-chinese', location: '2020 年广州荔湾卷阅读第 6 小题' });
  const idPattern = /^zh3:read-reason:combine-clues:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
  const themes = Object.freeze({
    'paper-wind': '风吹动了没有压住的纸',
    'ice-slip': '天气冷，结冰的地方容易打滑',
    'wet-paint': '油漆没干，需要保护它',
    'food-spill': '盘子或杯子快要倾倒',
    'pets-escape': '需要防止小动物从敞开的门跑出去',
    'snow-cover': '雪会盖住地上的物品或记号',
    'book-sign': '需要用标记帮助别人找到书页',
    'soft-bag': '包里的东西容易被挤坏'
  });
  const keys = ['theme', 'actor', 'situation', 'need', 'action', 'outcome', 'answer', 'distractor'];
  const examKeys = ['title', 'lead', 'bridge'];
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const safeText = (value, min, max) => typeof value === 'string' && value === value.trim() &&
    value.length >= min && value.length <= max && /^[\p{Script=Han}，、]+$/u.test(value);
  const normalize = value => value.normalize('NFKC').replace(/[^\p{Script=Han}]/gu, '');
  const exists = (text, value) => normalize(text).includes(normalize(value));
  const usable = (item, question) => item?.scope === scope && !item.hinted && question?.form === form && question?.readingLines;

  function readDraft(value) {
    if (!object(value) || !Object.hasOwn(themes, value.theme) || typeof value.actor !== 'string' ||
        !/^\p{Script=Han}{2,4}$/u.test(value.actor) ||
        keys.slice(2).some(key => !safeText(value[key], 4, 40))) return;
    const draft = Object.fromEntries(keys.map(key => [key, value[key]]));
    const parts = keys.slice(2).map(key => normalize(draft[key]));
    if (new Set(parts).size !== parts.length || parts.some(part => !part)) return;
    if ([draft.situation, draft.need, draft.action, draft.outcome].some(line => exists(line, draft.answer))) return;
    if (value.profile !== undefined) {
      if (value.profile !== examProfile.id || typeof value.title !== 'string' || !/^\p{Script=Han}{2,12}$/u.test(value.title) ||
          !safeText(value.lead, 18, 55) || !safeText(value.bridge, 18, 55)) return;
      const background = [value.lead, value.bridge];
      const material = [...background, draft.situation, draft.need, draft.action, draft.outcome];
      const length = material.reduce((sum, text) => sum + normalize(text).length, draft.actor.length);
      if (length < 120 || length > 220 || new Set(material.map(normalize)).size !== material.length ||
          !background.some(line => exists(line, draft.distractor)) ||
          [value.title, ...background].some(line => exists(line, draft.answer))) return;
      Object.assign(draft, Object.fromEntries(examKeys.map(key => [key, value[key]])), { profile: value.profile });
    }
    return draft;
  }

  function questionOf(id, draft) {
    const { actor, situation, need, action, outcome, answer, distractor, theme } = draft;
    const baseLines = [`${situation}。`, `${need}。`, `${actor}${action}。`, `后来，${outcome}。`];
    const exam = draft.profile === examProfile.id;
    const lines = exam ? [`${draft.lead}。`, baseLines[0], `${draft.bridge}。`, ...baseLines.slice(1)] : baseLines;
    const [situationIndex, needIndex, actionIndex, outcomeIndex] = exam ? [1, 3, 4, 5] : [0, 1, 2, 3];
    const readingClues = {
      'find-situation': [situationIndex], 'find-need': [needIndex], 'cause-timeline': [actionIndex, outcomeIndex],
      retry: [situationIndex, needIndex]
    };
    const readingParagraphs = exam ? [[0, 1], [2, 3], [4, 5]] : undefined;
    const passage = exam ? [draft.title, ...readingParagraphs.map(group => group.map(index => lines[index]).join(''))].join('\n\n') : lines.join('');
    const readProbe = (id, focus, stem, index, others) => ({
      id, focus, stem, correct: lines[index], options: [lines[index], ...others.map(alt => lines[alt])]
    });
    return {
      id, type, form, formLabel: '合并前后线索推断行动原因', kind: 'choice',
      passage, stem: exam ? `${actor}${action}的原因是（　　）。（填序号）` : `${actor}为什么要${action}？`,
      correct: answer, options: [answer, outcome, distractor],
      readingLines: lines, readingOutcome: outcome, family: `reading-pilot:${theme}`, parameters: theme,
      ...(exam ? { readingTitle: draft.title, readingParagraphs, readingClues, examSource: examProfile } : {}),
      probes: [
        readProbe('find-situation', '定位行动前的现场线索', '原文哪一句交代了当时的情况？', situationIndex, [actionIndex, outcomeIndex]),
        readProbe('find-need', '定位当时的需要', '哪一句说明了当时需要照顾的人或事？', needIndex, [actionIndex, outcomeIndex])
      ],
      explanation: `${lines[situationIndex]}${lines[needIndex]}把这两句连起来看，可以知道：${answer}。`
    };
  }

  const readExamDraft = value => object(value) ? readDraft({ ...value, profile: examProfile.id }) : undefined;

  function examQuestion(id, value) {
    const draft = readExamDraft(value);
    return draft ? questionOf(id, draft) : undefined;
  }

  function verificationRequest(draft, shuffle) {
    const q = questionOf(null, draft);
    return { passage: q.passage, stem: q.stem, options: shuffle(q.options) };
  }

  function verified(draft, request, result) {
    if (!object(result) || !object(request) || !Array.isArray(request.options) ||
        result.unique !== true || result.requiresBoth !== true || result.gradeAppropriate !== true ||
        (draft.profile !== undefined && result.examFit !== true) ||
        !Number.isInteger(result.choiceIndex) || request.options[result.choiceIndex] !== draft.answer ||
        !Array.isArray(result.otherPlausible) || result.otherPlausible.length ||
        !Array.isArray(result.evidence) || result.evidence.length !== 2) return false;
    const q = questionOf(null, draft);
    const evidence = q.probes.map(probe => probe.correct);
    return request.passage === q.passage && request.stem === q.stem && request.options.length === q.options.length &&
      new Set(request.options).size === q.options.length && q.options.every(value => request.options.includes(value)) &&
      new Set(result.evidence).size === 2 && evidence.every(line => result.evidence.includes(line));
  }

  function accept(value, request, result) {
    const draft = readDraft(value);
    if (!draft || !verified(draft, request, result)) return;
    const { choiceIndex, unique, requiresBoth, gradeAppropriate, evidence, otherPlausible } = result;
    return { draft, audit: { options: [...request.options], choiceIndex, unique, requiresBoth, gradeAppropriate,
      ...(draft.profile ? { examFit: true } : {}),
      evidence: [...evidence], otherPlausible: [...otherPlausible] } };
  }

  function validEntry(entry) {
    const draft = readDraft(entry?.draft);
    if (!draft || !object(entry.audit)) return false;
    const { passage, stem } = questionOf(null, draft);
    return verified(draft, { passage, stem, options: entry.audit.options }, entry.audit);
  }

  let bank = new Map();
  function parseBank(entries = {}) {
    if (!object(entries)) return;
    const next = new Map();
    const used = new Set();
    for (const [id, entry] of Object.entries(entries)) {
      if (!idPattern.test(id) || !validEntry(entry)) return;
      const draft = readDraft(entry.draft);
      if (used.has(draft.theme)) return;
      used.add(draft.theme);
      next.set(id, draft);
    }
    return next;
  }
  function restore(entries) {
    const next = parseBank(entries);
    if (!next) return false;
    bank = next;
    return true;
  }
  function validateWithBank(entries, validate) {
    const previous = bank;
    if (!restore(entries)) return false;
    try {
      return validate();
    } finally {
      bank = previous;
    }
  }
  function getQuestion(id) {
    const draft = bank.get(id);
    return draft ? questionOf(id, draft) : undefined;
  }

  const timeline = {
    id: 'cause-timeline', focus: '区分原因和行动后的变化',
    correct: '行动后的变化', options: ['行动后的变化', '行动前的情况']
  };

  function steps(question, item) {
    return item.answer === question.readingOutcome ?
      [{ ...timeline, stem: `你选的「${item.answer}」，写的是行动前的情况，还是行动后的变化？` }, ...question.probes] :
      question.probes;
  }

  const nudgePairs = {
    'cause-timeline': [
      { id: 'locate-action', text: '先找到人物做这件事的那一句，再看看你原来选的内容出现在它前面还是后面。' },
      { id: 'read-later-marker', text: '找一找文中的“后来”。它后面接的是哪一段事情？' }
    ],
    'find-situation': [
      { id: 'look-before-action', text: '先只读人物开始行动以前的部分，找一找当时发生了什么。' },
      { id: 'trace-observation', text: '哪一句写到人物看见或注意到的情况？先从开头找。' }
    ],
    'find-need': [
      { id: 'look-for-need', text: '想一想，当时有谁遇到了困难，或者有哪件事需要处理？' },
      { id: 'connect-person-and-task', text: '回到动作前面，找一找谁需要什么。' }
    ],
    retry: [
      { id: 'join-clues', text: '把前面的情况和当时的需要合起来想一想。' },
      { id: 'compare-before-after', text: '先分清楚行动前遇到了什么、行动后变成了什么，再回来答。' }
    ]
  };
  const cues = id => nudgePairs[id] ?? nudgePairs.retry;
  const legacyClues = { 'cause-timeline': [2, 3], 'find-situation': [0], 'find-need': [1], retry: [0, 1] };
  const highlighted = (id, question) => (question?.readingClues ?? legacyClues)[id] ?? [];

  return Object.freeze({ scope, themes, usable, steps, cues, highlighted, readDraft, readExamDraft, examQuestion, accept, validEntry, verificationRequest,
    restore, validateWithBank, getQuestion, validId: id => typeof id === 'string' && idPattern.test(id) });
});
