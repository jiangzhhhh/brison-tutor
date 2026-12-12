((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./diagnostic-reading-pilot.js'));
  else root.ChineseDiagnosticReading = factory(root.ChineseReadingPilot);
})(globalThis, pilot => {
  'use strict';

  // 事实、需要、行动、后果来自同一个情境，姓名和背景句可以单独变换。
  const scenes = [
    { id: 'umbrella', fact: '教室外下起了雨', need: '小岚没有带雨伞', action: '把自己的伞借给小岚',
      reason: '小岚没带伞，出门会淋雨', outcome: '小岚撑着伞出了校门', unrelated: '小岚想借一本书' },
    { id: 'water', fact: '花盆里的泥土裂开了', need: '值日表上写着今天要照顾小苗', action: '给小苗浇水',
      reason: '小苗的泥土太干，需要浇水', outcome: '花盆里的泥土湿了', unrelated: '想把花盆搬到走廊' },
    { id: 'pencil', fact: '铅笔盒里正好有一支多余的铅笔', need: '小岚的铅笔断了，而且没有备用的', action: '把多余的铅笔递给小岚',
      reason: '小岚的铅笔断了，需要一支铅笔写字', outcome: '小岚接过铅笔，继续写字', unrelated: '小岚想换一块橡皮' },
    { id: 'door', fact: '走廊里很吵', need: '教室里的同学正在听老师讲故事', action: '轻轻关上门',
      reason: '走廊的声音会打扰同学听故事', outcome: '门关上后，教室里安静多了', unrelated: '担心门上的贴纸掉下来' },
    { id: 'lamp', fact: '放作业本的那一角很暗', need: '小岚要在那里看清作业本上的字', action: '打开那一角的灯',
      reason: '那里光线太暗，小岚需要看清字', outcome: '灯亮了，小岚看清了本子上的字', unrelated: '小岚要给书包换个位置' },
    { id: 'path', fact: '小路上有一摊积水', need: '同学们马上要从小路经过', action: '提醒同学从旁边绕过去',
      reason: '小路有积水，经过的同学可能踩湿鞋', outcome: '同学们从旁边绕过了积水', unrelated: '想让同学早点到操场' },
    { id: 'bench', fact: '长椅的座面还带着雨水', need: '小岚马上要坐在那条长椅上', action: '用干布擦一擦座面',
      reason: '座面有水，小岚坐下会弄湿衣服', outcome: '座面干了，小岚坐下来休息', unrelated: '想看看长椅是什么颜色' },
    { id: 'window', fact: '窗外的雨顺着窗缝飘进来', need: '窗边的桌上放着一摞图书', action: '把窗户关严',
      reason: '飘进来的雨水可能淋湿窗边的书', outcome: '窗外的雨水没有再飘到桌边', unrelated: '想把桌子搬到教室中间' }
  ];
  const actors = ['小安', '小雨', '小林', '小文'];
  const openings = ['上午', '下午', '课间'];
  // 荔湾卷阅读第 6 小题让孩子从同一故事的三个真实细节中判断原因。
  const examScenes = [
    { theme: 'ice-slip', title: '台阶上的白霜', actor: '小鹏',
      lead: '冬天的早晨，小鹏和爷爷提着一篮菜从市场回来，两人一边走一边数路旁的松树',
      situation: '走到楼下，小鹏看见台阶结了一层薄冰，脚踩上去直打滑',
      bridge: '他把菜篮放在墙边，菜篮边放着擦泥用的垫子，远处传来熟悉的招呼声',
      need: '原来是腿脚不方便的方奶奶，她提着大包小包，正朝这几级台阶走来',
      action: '把家门口的旧垫子铺在台阶上', outcome: '方奶奶踩着垫子，一步一步上了台阶',
      answer: '台阶结冰打滑，方奶奶马上要从这里经过', distractor: '菜篮边放着擦泥用的垫子' },
    { theme: 'wet-paint', title: '走廊里的小木凳', actor: '小雯',
      lead: '美术课上，老师带着同学们修好了几张小木凳，最小的一张留给一年级的弟弟妹妹',
      situation: '小雯走过那张凳子时，闻到一股油漆味，凳面上的红油漆还亮亮的，没干透',
      bridge: '走廊里只有这一张凳子漆成红色，小雯把刷子交回去，远远就看见了它',
      need: '几个一年级的孩子刚跑完步，正要在走廊里的凳子上坐下休息',
      action: '把那张红凳子搬到空教室里', outcome: '孩子们坐上了走廊里已经干透的凳子',
      answer: '红凳子的油漆还没干，孩子们可能会坐上去', distractor: '走廊里只有这一张凳子漆成红色' },
    { theme: 'food-spill', title: '一路走到海边', actor: '小禾',
      lead: '午饭后，一家人带着水和水果去海边，弟弟把自己最喜欢的贝壳放进了口袋里',
      situation: '转过一个弯，小禾发现前面的小路高一块低一块，脚下的石子还会滚动',
      bridge: '妈妈停下来给大家拍了张照片，弟弟想把果汁带到海边再喝，他一直捧着杯子',
      need: '杯子装得满满的，上面没有盖子，弟弟还要捧着它走完这段路',
      action: '让弟弟把果汁先倒进带盖的水壶里', outcome: '弟弟提着水壶走到了海边，果汁一滴也没洒',
      answer: '小路不平，没加盖的一满杯果汁容易洒出来', distractor: '弟弟想把果汁带到海边再喝' },
    { theme: 'book-sign', title: '午读的一页', actor: '小桃',
      lead: '午读时间，小桃和小秋共读一本故事书，两人读得入了迷，连上课铃都没听见',
      situation: '故事还没读完，书里又有好几张相像的插图，合上以后很容易翻错页',
      bridge: '老师来叫她们去送作业本，桌上正好有几张做书签用的纸条，小桃起身时看了一眼',
      need: '下午轮到小杰接着读这本书，他没和她们一起读，也不知道故事停在哪儿',
      action: '回到桌边把一张纸条夹在读到的那一页', outcome: '小杰一翻到夹着纸条的地方，就接着读了下去',
      answer: '书页容易翻错，小杰接着读时需要找到她们停下的地方', distractor: '桌上正好有几张做书签用的纸条' },
    { theme: 'soft-bag', title: '送给奶奶的礼物', actor: '小禾',
      lead: '星期天，小禾和爸爸坐车去看奶奶，车窗外一排排小树往后退，小禾一路看着它们',
      situation: '车到站时上来很多人，小禾的布袋放在脚边，一会儿就被旁边的几个行李挤住了',
      bridge: '小禾挪到走道旁边，又看了看脚边，奶奶想看看小禾学做的纸花，已经盼了好多天',
      need: '袋子里装着她亲手做给奶奶的纸花，花瓣是薄薄的纸，一压就会变形',
      action: '把布袋拿起来抱在怀里', outcome: '到奶奶家时，纸花的花瓣还是好好的',
      answer: '行李挤住了布袋，袋里的纸花花瓣容易压坏', distractor: '奶奶想看看小禾学做的纸花' }
  ];
  const examQuestions = new Map(examScenes.map(scene => {
    const id = `zh4:read-reason:combine-clues:${scene.theme}`;
    return [id, pilot.examQuestion(id, scene)];
  }));
  const definitions = [
    { type: 'read-reason', id: 'stated-cause', label: '从原文找直接写出的行动原因', level: '基础' },
    { type: 'read-reason', id: 'combine-clues', label: '合并前后线索推断行动原因', level: '迁移' },
    { type: 'read-reason', id: 'cause-or-result', label: '区分行动原因和后来结果', level: '基础' },
    { type: 'read-evidence', id: 'evidence-pair', label: '为推断找出两处能相互印证的线索', level: '迁移' }
  ];
  const byForm = new Map(definitions.map(form => [form.id, form]));
  const idFor = (form, scene, actor, opening) => `zh2:${form.type}:${form.id}:${scene.id}-${actor}-${opening}`;
  const choice = (stem, correct, ...distractors) => ({ stem, correct, options: [correct, ...distractors] });
  const probe = (id, focus, stem, correct, ...other) => ({ id, focus, ...choice(stem, correct, ...other) });

  function getQuestion(id) {
    if (typeof id !== 'string') return;
    if (examQuestions.has(id)) return examQuestions.get(id);
    const match = /^zh2:([a-z-]+):([a-z-]+):([a-z]+)-([0-3])-([0-2])$/u.exec(id);
    if (!match) return;
    const [, type, formId, sceneId, actorIndex, timeIndex] = match;
    const form = byForm.get(formId);
    const scene = scenes.find(candidate => candidate.id === sceneId);
    if (form?.type !== type || !scene) return;
    const { fact, need, action, reason, outcome, unrelated } = scene;
    const actor = actors[actorIndex];
    const opening = `${openings[timeIndex]}，${actor}注意到${fact}。`;
    const needLine = `${need}。`;
    const actionLine = `${actor}${action}。`;
    const outcomeLine = `后来，${outcome}。`;
    const given = [opening, needLine].join('');
    const passage = formId === 'stated-cause' ?
      `${given}${actor}想：“${reason}。”${actionLine}${outcomeLine}` : `${given}${actionLine}${outcomeLine}`;
    const clueChecks = [
      probe('find-situation', '定位行动前的现场线索', '原文哪一句交代了当时的情况？', opening, actionLine, outcomeLine),
      probe('find-need', '定位当时的需要', '哪一句说明了当时需要照顾的人或事？', needLine, actionLine, outcomeLine)
    ];
    let task;
    let probes;
    if (formId === 'evidence-pair') {
      const pair = `${opening}${needLine}`;
      task = choice(`题目说「${reason}」。哪两句话合起来能说明这个判断？`, pair,
        `${opening}${outcomeLine}`, `${actionLine}${outcomeLine}`);
      probes = clueChecks;
    } else if (formId === 'cause-or-result') {
      task = choice(`${actor}这样做以后，发生了什么？`, outcome, reason, fact);
      probes = [probe('find-outcome', '区分行动后的结果和行动前的情况', '哪一句写的是做完以后的结果？', outcomeLine, opening, needLine)];
    } else {
      task = choice(`${actor}为什么要${action}？`, reason, outcome, unrelated);
      const stated = `${actor}想：“${reason}。”`;
      probes = formId === 'stated-cause' ?
        [probe('find-stated-cause', '找到人物说明原因的话', '哪一句直接说出了原因？', stated, actionLine, outcomeLine)] : clueChecks;
    }
    const hints = {
      'find-situation': '先找人物行动以前看见的情况，划下那句话。',
      'find-need': '再找当时谁遇到了困难，或者哪件事需要照顾。',
      'find-outcome': '顺着“后来”找动作发生以后才出现的变化。',
      'find-stated-cause': '看人物心里想的那句话，找出他为什么要这样做。'
    };
    return { id, type, form: formId, formLabel: form.label, kind: 'choice', passage, ...task, probes, hints,
      ...(formId === 'combine-clues' ? { readingLines: [opening, needLine, actionLine, outcomeLine], readingOutcome: outcome } : {}),
      family: `reading-scene:${sceneId}`, parameters: `${sceneId}-${actorIndex}-${timeIndex}`,
      explanation: formId === 'cause-or-result' ? outcomeLine :
        `${opening}${needLine}两处线索合起来，可以知道：${reason}。` };
  }

  const forms = definitions.map(form => form.id === 'combine-clues' ? {
    ...form, ids: [...examQuestions.keys()], materialFamilies: examQuestions.size
  } : { ...form, generated: true, materialFamilies: scenes.length, ids: scenes.map(scene => idFor(form, scene, 0, 0)) });

  function candidates(formId, random) {
    const form = byForm.get(formId);
    if (!form) return [];
    if (formId === 'combine-clues') return [];
    return scenes.map(scene =>
      idFor(form, scene, Math.floor(random() * actors.length), Math.floor(random() * openings.length)));
  }

  return Object.freeze({ forms, getQuestion, candidates });
});
