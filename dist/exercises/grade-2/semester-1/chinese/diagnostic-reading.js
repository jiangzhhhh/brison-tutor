((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChineseDiagnosticReading = factory();
})(globalThis, () => {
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

  const forms = definitions.map(form => ({
    ...form, generated: true, materialFamilies: scenes.length,
    ids: scenes.map(scene => idFor(form, scene, 0, 0))
  }));

  function candidates(formId, random) {
    const form = byForm.get(formId);
    if (!form) return [];
    return scenes.map(scene =>
      idFor(form, scene, Math.floor(random() * actors.length), Math.floor(random() * openings.length)));
  }

  return Object.freeze({ forms, getQuestion, candidates });
});
