((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./diagnostic-model.js'), require('./diagnostic-guidance.js'),
      require('../../../../review-coaching.js'), require('./diagnostic-reading-pilot.js'));
  } else root.ChineseDiagnosticReview = factory(root.ChineseDiagnostic, root.ChineseReviewGuidance, root.ReviewCoaching, root.ChineseReadingPilot);
})(globalThis, (M, guidance, coaching, pilot) => {
  'use strict';

  const select = (id, focus, stem, correct, ...alternatives) => ({
    id, focus, stem, correct, options: [...new Set([correct, ...alternatives])]
  });
  const basic = (focus, stem, correct, ...other) => select('rule', focus, stem, correct, ...other);
  const split = text => (text ?? '').match(/[^。？！]+[。？！]?/gu) ?? [];

  function readingDetail(q) {
    if (!q.passage) return [basic('按封面的姓名标签找信息', '要知道是谁写的，应该找哪一栏？', '作者', '书名', '价格')];
    const sentences = split(q.passage);
    const direct = sentences.find(sentence => sentence.includes(q.correct));
    if (direct && sentences.length > 1) return [select('source-sentence', '找到明写答案的句子', '原题问的细节在哪一句直接说到了？',
      direct, ...sentences.filter(sentence => sentence !== direct).slice(0, 2))];
    return [basic('按题目问的细节回原文找信息', '遇到问地点、动作等细节的题，先去哪里找？', '短文里写到这件事的地方', '书名旁边', '只看第一行')];
  }

  function pronunciation(q) {
    const reading = q.correct?.split('、')[0];
    if (reading && q.options) {
      const plain = value => value.normalize('NFD').replace(/\p{M}/gu, '');
      const checks = [
        { expression: /(?:n|ng)$/u, get: val => val.endsWith('ng') ? '后鼻音' : '前鼻音', focus: '前鼻音与后鼻音' },
        { expression: /^(?:[zcs]h?|r)/u, get: val => /^[zcs]h|^r/.test(val) ? '翘舌音' : '平舌音', focus: '平舌音与翘舌音' }
      ];
      const match = checks.find(check => check.expression.test(plain(reading)) &&
        q.options.some(value => check.expression.test(plain(value)) && check.get(plain(value)) !== check.get(plain(reading))));
      if (match) return [basic(match.focus, '原题这个字正确的读音属于哪一类？',
        match.get(plain(reading)), ...q.options.filter(value => match.expression.test(plain(value))).map(value => match.get(plain(value))))];
    }
    return [basic('结合这个词确定字音', '这道题要判断的是字音、字形还是字的笔顺？', '字音', '字形', '笔顺')];
  }

  function writtenRecognition(q) {
    const other = M.bank.questions.filter(item => item.type === q.type && item.correct && item.correct !== q.correct)
      .map(item => item.correct).filter((value, index, all) => all.indexOf(value) === index).slice(0, 3);
    return [select('recognition', '识别正确写法', '选出原题空格处缺少的内容。', q.correct, ...other)];
  }

  const mapped = {
    sounds: pronunciation,
    polyphonic: () => [basic('靠上下文区分多音字', '一个字有两个读音时，原题哪部分能帮助选对？', '整句话的意思', '它有几笔', '字的位置在第几个')],
    'write-word': writtenRecognition,
    homophones: () => [basic('用词义区分同音字', '几个字读音一样。放到原句中，要靠什么选字？', '句子里这个词的意思', '字的读音本身', '哪个字笔画多')],
    lookalike: () => [basic('看清偏旁和字义', '两个字长得很像。要把它们分清，可以先对照什么？', '它们不同的部件和各自的意思', '它们共同的笔画', '哪一个字写在前面')],
    'form-character': () => [basic('把新字放回原词检查', '给原来的字加上偏旁后，怎样检查选得对不对？', '把新字放进题目的词里读一遍', '看哪个偏旁笔画最多', '选位置最靠前的偏旁')],
    'word-building': () => [basic('两个词都要用指定的字且不同', '两个词都含着指定的字，但是写了同一个词两次。符合要求吗？', '不符合，两个词还要不一样', '符合，写了两次就行')],
    dictionary: q => {
      const parts = q.correct.split('，');
      return parts.length === 2 ? [
        select('radical', '辨认部首', '查原题里的字，先选它的部首。', parts[0], ...q.options.map(option => option.split('，')[0])),
        select('stroke-count', '数部首以外的笔画', '已找出部首。还剩几画？', parts[1], `${parseInt(parts[1], 10) + 1}画`, `${parseInt(parts[1], 10) + 2}画`)
      ] : [basic('区分部首和部外笔画', '查字的第二步，要数哪部分？', '去掉部首后剩下的笔画', '整个字的全部笔画')];
    },
    strokes: q => {
      const correct = q.example?.split(/[、；]/u)[0];
      return correct ? [select('first-stroke', '辨认实际书写的第一笔', '先想一下，原题这个字第一笔怎么写？', correct, '横', '竖', '点', '撇')] :
        [basic('区分笔顺和笔画总数', '要检查笔顺，最需要知道什么？', '每一笔先写还是后写', '这个字是否写得大', '总共写了几遍')];
    },
    'word-class': () => [basic('根据共同特征分组', '这几个词放在同一类，应该有什么共同点？', '表示的事物或活动属于同类', '每个词的字数一样', '每个词都有相同的读音')],
    classifier: () => [basic('先找到量词修饰的对象', '选量词时，应该先看方框后面哪个信息？', '被数的是什么事物', '事情发生在哪里', '谁说了这句话')],
    'word-match': () => [basic('把词放回句子检验搭配', '检查词语搭配时，应该怎么读？', '把选的词放回原句，看动作和对象是否合适', '只读这个词，不管旁边的词', '只看词是不是两个字')],
    'word-pattern': () => [basic('辨认哪些字在什么位置重复', '判断两个词的形式是否一样，主要对照什么？', '重复的是哪几个字，它们出现在哪些位置', '两个词的意思是否一样', '各字笔画是否一样')],
    idiom: q => q.kind === 'text' ? writtenRecognition(q) :
      [basic('用四字词的整体意思匹配语境', '判断这个词能不能用在原题里，应该先看什么？', '四个字合在一起的意思', '第一个字的笔画', '词是不是读起来押韵')],
    classic: writtenRecognition,
    'classic-use': () => [basic('用积累句的意思对照情境', '选积累句时，哪句话更适合？', '和题目里的事情或道理相符的句子', '看上去最长的句子', '最后一个字相同的句子')],
    punctuation: q => {
      const map = { '？':'问问题', '！':'表达强烈的感叹', '。':'把要说的话说完', '，':'在一句话里面略停一下',
        '、':'分开并列的词', '：':'提示接下来说的话' };
      return [select('usage', '先识别标点所在位置的作用', '读原题。空格的位置起什么作用？',
        map[q.correct], ...Object.values(map).filter(value => value !== map[q.correct]).slice(0, 3))];
    },
    imitate: q => {
      const frame = [q.context, q.stem, q.rubric?.[0]].join('');
      const relations = ['同时发生', '有先后次序', '说原因和结果', '两样东西相像', '分别列出不同活动', '前一件发生，后一件紧跟着发生'];
      const index = ['一边','先','因为','像','有的','就'].findIndex(word => frame.includes(word));
      return [select('frame-relation', '说清句型表示的关系', '原题这个句型主要表示哪种关系？',
        relations[index < 0 ? 1 : index], ...relations.filter((_, i) => i !== index).slice(0, 3))];
    },
    speaking: () => [basic('区分对象和交流任务', '开始说之前，先想清楚什么？', '和谁说，还要让对方知道什么', '一句话一定要很长', '先说与题目无关的事')],
    'read-detail': readingDetail,
    'read-order': q => [
      select('first-event', '找到最先出现的事件', '先只选最先发生的一件事。', q.options[0], ...q.options.slice(1)),
      select('last-event', '区分后续和最后结果', '接着只选最后发生的一件事。', q.options.at(-1), ...q.options.slice(0, -1))
    ],
    'read-meaning': q => {
      const phrase = q.stem.match(/「(.+?)」/)?.[1];
      const lines = split(q.passage);
      const clue = lines.find(value => value.includes(phrase));
      return clue && lines.length > 1 ? [select('word-context', '定位含目标词的句子', '哪一句出现了原题问的词？', clue, ...lines.filter(value => value !== clue).slice(0, 2))] :
        [basic('用上下文猜词义', '不懂一个词的意思时，可以先读什么？', '带这个词的句子和它的前后句', '只看短文末尾', '只数这个词的字数')];
    },
    'read-reason': () => [basic('区分事情发生的原因与结果', '问“为什么做这件事”，应找什么？', '事情发生的原因或做这件事的目的', '事情发生以后所有的结果', '文中说到的人数')],
    'read-main': () => [basic('用人物和主要事情概括', '概括主要内容时，应该选哪类句子？', '说明谁做了什么主要事情', '只写短文里的一个小细节', '写短文没有说过的情节')],
    picture: q => {
      const events = { umbrella: '两个孩子共撑一把伞', sapling: '两个孩子一起给树苗浇水',
        crayons: '两个孩子把掉在地上的彩笔捡起来', park: '一个孩子和一位老人一起清理纸团' };
      const event = events[q.image?.split('/').at(-1).split('.')[0]];
      return [
        select('picture-context', '交代时间和地点', '写话时，哪一项在交代时间和地点？', '放学后，在校门口', '小明和小雨', '帮忙收好了东西'),
        select('picture-event', '看清图中关键动作', '选出图中正在发生的事。', event, ...Object.values(events)),
        select('picture-format', '掌握标题和正文位置', '写在方格里，第一行的标题和正文开头怎么安排？',
          '标题居中，正文开头空两格', '第一格就写标题，正文不空格', '把标题写在最后一行')
      ];
    },
    note: () => [select('note-audience', '区分称呼与写条的人', '留言条开头写谁？', '收到留言的人', '写留言的人', '随便找一个人'),
      select('note-ending', '核对署名和日期', '正文写完后，还要写什么？', '写留言的人和日期', '再写一次收条人的名字', '只写要通知的事情')],
    'near-meaning': q => [basic('区分意思接近和意思相反', '原题要找哪一种关系？',
      q.form === 'antonym' ? '意思相反' : '意思接近，可以替换', '意思相反', '意思接近，可以替换', '读音相同')],
    'sentence-order': q => [select('who', '先找句子里的动作发出者', '句子里是谁做这件事？', q.options[0], ...q.options.slice(1))],
    'sentence-rewrite': () => [basic('改写时保留动作双方', '改成另一种句式后，哪些内容必须和原句一致？', '谁做了什么，影响的是哪一件事物', '每个词所在的位置', '原句的每一个字都不能换')],
    'read-structure': () => [basic('区分自然段和句子', '哪些标点可以帮助找到一句话的结束？', '句号、问号和感叹号', '逗号和顿号', '引号和书名号')],
    'read-reference': () => [basic('找代词前面最近且意思相符的对象', '找“它”指什么，应该先看哪里？', '这句话前面写到的相关事物', '只看题目标题', '短文的最后一句')],
    'read-evidence': () => [basic('找原文里直接支持结论的句子', '哪种句子最适合当答案的依据？', '短文里直接说到这件事的句子', '和结论没关系的第一句', '自己另外猜的一句话')]
  };

  const wordSenses = {
    道: '表示知道一件事', 园: '表示游玩的场所', 已: '表示事情已经做了', 金: '形容金黄色',
    座: '表示一个固定的位置', 再: '表示还要做一次', 鱼: '表示在水里生活的动物', 幕: '指演出开始或结束时的幕布',
    渴: '嘴里干、想喝水', 绿: '像树叶的颜色', 河: '有水流过的地方', 吵: '声音太大、很闹',
    爪: '动物脚上的尖指甲', 外: '和屋里相对的地方', 睛: '和用来看的眼睛有关', 吹: '风让东西移动',
    公园: '可以去散步、游玩的地方', 天气: '天空是晴是阴等情况', 座位: '坐下来的地方',
    晴天: '天空晴朗的一天', 眼睛: '用来看东西的器官', 喝水: '把水喝进嘴里'
  };
  const radicalSenses = { 日: '太阳和光照', 口: '嘴和发出的声音', 氵: '水和河流', 钅: '金属和工具',
    木: '树木和木材', 忄: '心情和感受', 讠: '说话和交流', 火: '火和加热' };
  const causes = { library: '「用完放回原处」', bird: '一只猫正靠近', flowerpot: '土也干裂了', announcer: '总担心自己忘词',
    'lost-scarf': '大家都摇摇头', trail: '两人停下来仔细看路牌', 'paper-boat': '刚漂出去就歪倒了', market: '他又看了一遍清单' };
  const actions = { library: 2, bird: 2, flowerpot: 1, announcer: 2, 'lost-scarf': 2, trail: 1, 'paper-boat': 2, market: 2 };

  function focusedChecks(q, item, base) {
    switch (q.type) {
      case 'sounds': {
        if (!q.correct || q.probes || base[0]?.focus !== '结合这个词确定字音') return base;
        const tone = syllable => {
          const marks = ['\u0304', '\u0301', '\u030c', '\u0300'];
          const index = marks.findIndex(mark => syllable.normalize('NFD').includes(mark));
          return index < 0 ? '轻声' : `第 ${index + 1} 声`;
        };
        const tones = new Set(q.options.map(tone));
        if (tones.size > 1) return [select('read-tone', '辨清这一读音的声调', '把原题里的词完整念一遍。题目问的这个字读第几声？',
          tone(q.correct), ...tones)];
        return base;
      }
      case 'homophones':
      case 'lookalike': {
        const sense = wordSenses[q.correct];
        if (!sense) return base;
        return [select('context-meaning', '从原句判断所缺的意思', '把原句读一遍。空格所在的词，在这里表示什么意思？',
          sense, '表示物体有多重', '表示有几个人', '表示音调的高低')];
      }
      case 'form-character': {
        const sense = radicalSenses[q.correct];
        return q.probes || !sense ? base : [select('radical-category', '从词义判断偏旁表达的类别', '先想空格里的词。要找的偏旁在这里和什么有关？',
          sense, ...Object.values(radicalSenses).filter(word => word !== sense).slice(0, 3))];
      }
      case 'word-building': {
        const correct = q.kind === 'open' && q.example?.includes('、') ? q.example : null;
        const char = q.stem.match(/「(.)」/u)?.[1];
        if (!correct || !char) return base;
        const [first] = correct.split('、');
        const other = ['苹果', '书包', '树叶'].find(word => !word.includes(char));
        return [select('both-words', '区分重复组词和漏用指定字', `哪一组是两个不同的词，而且都用上了「${char}」？`,
          correct, `${first}、${first}`, `${first}、${other}`)];
      }
      case 'word-pattern': {
        const word = q.stem.match(/「([^」]+)」/u)?.[1];
        if (!word) return base;
        const chars = [...word];
        const pattern = chars.length === 3 ? '第 2、3 个字相同' : chars[0] === chars[1] ?
          '第 1、2 个字相同，第 3、4 个字也相同' : '第 1、3 个字相同，第 2、4 个字也相同';
        return [select('repeat-positions', '读出原词字与字的重复位置', `先观察「${word}」。哪些位置的字重复了？`, pattern,
          '第 2、3 个字相同', '第 1、2 个字相同，第 3、4 个字也相同', '第 1、3 个字相同，第 2、4 个字也相同')];
      }
      case 'read-reason': {
        if (q.probes || !q.passage) return base;
        const lines = split(q.passage);
        const direct = lines.find(line => causes[q.family] && line.includes(causes[q.family]));
        if (!direct) return base;
        return [select('cause-detail', '定位原文里能帮助解释行动的线索', '哪句话能帮助回答原题问的原因或目的？',
          direct, ...lines.filter(line => line !== direct).slice(0, 2))];
      }
      case 'read-main': {
        if (q.probes) return base;
        const events = M.bank.questions.find(row => row.type === 'read-order' && row.family === q.family)?.options;
        const action = actions[q.family];
        if (!events || action === undefined) return base;
        return [select('main-event', '区分人物解决问题的动作与开头结尾', '先找主人公解决问题时做的事。哪一项写到了这个动作？',
          events[action], events[0], events.at(-1))];
      }
      case 'note': {
        const recipient = mapped.note()[0];
        const ending = mapped.note()[1];
        const format = select('note-layout', '区分留言条的四个部分', '哪一种排列能让收条人顺着读下去？',
          '称呼、正文、署名和日期', '日期、称呼、署名和正文', '正文、日期、称呼和署名');
        const target = item.review?.findIndex(value => !value);
        if (target === 0) return [recipient];
        if (target === 2) return [ending];
        if (target === 3) return [format];
        return q.probes ?? [select('note-message', '分清正文要交代的事情', '留言条的正文主要写什么？',
          '对方需要从这张留言条里知道的事', '对方的名字和日期', '写留言的人叫什么')];
      }
      case 'sentence-order': {
        if (q.options.length !== 3) return base;
        return [...base, select('sentence-action', '找出句子的主要动作', '哪个片段写的是这个人做了什么？',
          q.options[2], ...q.options.slice(0, 2))];
      }
      default: return base;
    }
  }

  function steps(item) {
    const question = M.getQuestion(item.id);
    const base = question.probes ?? mapped[question.type](question);
    const version = item.diagnostic?.version;
    const specialized = version === 3 ? pilot.steps(question, item) : version === 2 ? focusedChecks(question, item, base) : base;
    if (question.type === 'picture' && Array.isArray(item.review)) {
      const scores = [item.review[0], item.review[1], item.review[3]];
      specialized.sort((a, b) => {
        const ids = ['picture-context', 'picture-event', 'picture-format'];
        return Number(scores[ids.indexOf(a.id)] !== false) - Number(scores[ids.indexOf(b.id)] !== false);
      });
    }
    // 用可评分的识别题检查开放题的准备步骤，原文与评分证据仍单独保留。
    const retry = ['choice', 'order', 'text'].includes(question.kind) && item.answer !== true;
    if (!retry) return specialized;
    return [...specialized, { ...question, id: 'retry', focus: '再答原题', stem: '看上面的原题，再答一次。' }];
  }

  function correct(step, answer) {
    if (step.kind === 'order') return step.options.every((value, i) => answer[i] === value);
    if (step.kind === 'text') return answer.normalize('NFKC').trim().replace(/[。.!！?？]+$/u, '') ===
      step.correct.normalize('NFKC').trim().replace(/[。.!！?？]+$/u, '');
    return answer === step.correct;
  }
  function validAnswer(step, value) {
    if (step.kind === 'text') return typeof value === 'string' && value.length <= M.textLimit;
    if (step.kind === 'order') return M.isSelection(value, step.options);
    return value === null || step.options.includes(value);
  }
  const ready = (step, answer) => step.kind === 'order' ? Array.isArray(answer) && answer.length === step.options.length :
    typeof answer === 'string' && Boolean(answer.trim());

  function finding(item, attempts) {
    const last = attempts.at(-1);
    if (!last) return null;
    const definitions = steps(item);
    const step = definitions.find(q => q.id === last.id);
    if (last.id !== 'retry' && !last.correct) return { code: last.id, label: step.focus, status: 'observed' };
    if (attempts.length === definitions.length || last.id === 'retry') {
      return { code: 'needs-retest', label: '需要换材料复测', status: 'unresolved' };
    }
    return null;
  }

  function available(item, attempts = item.diagnostic.attempts) {
    const answered = new Set(attempts.map(attempt => attempt.id));
    const remaining = steps(item).filter(step => !answered.has(step.id));
    if (item.diagnostic.version === 3) {
      const readingChecks = remaining.filter(step => step.id !== 'retry');
      if (answered.has('find-situation') && answered.has('find-need')) return remaining.filter(step => step.id === 'retry');
      return readingChecks.length ? readingChecks : remaining;
    }
    if (['two-contexts', 'oral-groups'].includes(M.getQuestion(item.id).form) && !attempts.length) return remaining.slice(0, 2);
    return remaining.slice(0, 1);
  }
  const pickStep = item => {
    const choices = available(item);
    return choices.find(step => step.id === item.diagnostic.selection?.id) ?? choices[0];
  };
  const start = item => {
    const version = pilot.usable(item, M.getQuestion(item.id)) ? 3 : 2;
    item.diagnostic = { version, attempts: [], selection: null, draft: null, finding: null };
  };
  function choose(item, id, source) {
    if (item.diagnostic.finding || item.diagnostic.selection || !['local', 'agent'].includes(source) ||
        !available(item).some(step => step.id === id)) return false;
    item.diagnostic.selection = { id, source };
    return true;
  }
  function update(item, answer) {
    if (item.diagnostic.finding || !validAnswer(pickStep(item), answer)) return false;
    item.diagnostic.draft = answer;
    return true;
  }
  function confirm(item) {
    const step = pickStep(item);
    const { draft, attempts } = item.diagnostic;
    if (!step || !ready(step, draft)) return false;
    attempts.push({ id: step.id, source: item.diagnostic.selection?.source ?? 'local', answer: draft, correct: correct(step, draft) });
    item.diagnostic.selection = null;
    item.diagnostic.draft = null;
    item.diagnostic.finding = finding(item, attempts);
    return true;
  }

  function coachingFor(item) {
    const record = item.diagnostic;
    const finding = record?.finding;
    if (!finding) return null;
    const question = M.getQuestion(item.id);
    const last = record.attempts.at(-1);
    if (last.id === 'retry' && last.correct) return null;
    if (finding.status === 'unresolved' && item.review) {
      const pencil = item.answer === true || question.paperOnly;
      const step = { kind: pencil ? 'paper' : 'open', stem: pencil ? '按提示改一处，再读给家长听。' : '按提示改一处，写下改过的句子。' };
      return { step, hint: guidance.reviseHint(question, item), expected: '', explanation: question.example,
        empty: pencil ? true : '', valid: value => pencil ? value === true : typeof value === 'string' && value.length <= M.textLimit,
        ready: value => pencil ? value === true : Boolean(value.trim()), correct: () => null };
    }
    const step = steps(item).find(step => step.id === last.id);
    return {
      step: { ...step, stem: step.id === 'retry' ? '按这个方法，再答一次。' : step.stem },
      hint: question.hints?.[last.id] ?? guidance.hintFor(question, last.id),
      expected: step.kind === 'order' ? step.options.join(' → ') : step.correct,
      explanation: last.id === 'retry' ? question.explanation : undefined,
      empty: step.kind === 'order' ? [] : step.kind === 'text' ? '' : null,
      valid: value => validAnswer(step, value), ready: value => ready(step, value), correct: value => correct(step, value)
    };
  }
  function valid(item) {
    const record = item.diagnostic;
    if (!record || ![1, 2, 3].includes(record.version) || !Array.isArray(record.attempts) ||
        (record.version === 3 && !pilot.usable(item, M.getQuestion(item.id)))) return false;
    if (record.readingGuide !== undefined) {
      if (!record.readingGuide || typeof record.readingGuide !== 'object' || Array.isArray(record.readingGuide) ||
          record.version !== 3 || !record.coaching || !record.finding || !record.attempts.length ||
          (record.readingGuide.highlighted !== undefined && record.readingGuide.highlighted !== true)) return false;
      const cueId = record.readingGuide.cueId;
      if (cueId !== undefined && !pilot.cues(record.attempts.at(-1).id).some(cue => cue.id === cueId)) return false;
    }
    const definitions = steps(item);
    if (record.attempts.length > definitions.length) return false;
    for (const [i, attempt] of record.attempts.entries()) {
      const step = attempt && available(item, record.attempts.slice(0, i)).find(step => step.id === attempt.id);
      if (!step || !['local', 'agent'].includes(attempt.source) || !validAnswer(step, attempt.answer) || !ready(step, attempt.answer) ||
          attempt.correct !== correct(step, attempt.answer) || (i < record.attempts.length - 1 && finding(item, record.attempts.slice(0, i + 1)))) return false;
    }
    const observed = finding(item, record.attempts);
    if (observed) return record.finding?.code === observed.code && record.finding.label === observed.label &&
      record.finding.status === observed.status && record.draft === null && record.selection === null &&
      coaching.valid(record.coaching, coachingFor(item));
    if (record.coaching !== undefined) return false;
    if (record.selection !== null && (!['local', 'agent'].includes(record.selection?.source) ||
        !available(item).some(step => step.id === record.selection.id))) return false;
    return record.finding === null && (record.draft === null || validAnswer(pickStep(item), record.draft));
  }
  function firstHint(item) {
    const question = M.getQuestion(item.id);
    const step = steps(item)[0];
    return question.hints?.[step.id] ?? guidance.hintFor(question, step.id);
  }

  return Object.freeze({ steps, start, confirm, update, choose, available, valid, pickStep, coachingFor, firstHint, types: Object.keys(mapped) });
});
