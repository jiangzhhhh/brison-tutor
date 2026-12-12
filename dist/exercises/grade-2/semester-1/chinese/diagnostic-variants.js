((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./diagnostic-bank.js'), require('./diagnostic-reading.js'));
  } else root.ChineseDiagnosticVariants = factory(root.ChineseDiagnosticBank, root.ChineseDiagnosticReading);
})(globalThis, (bank, reading) => {
  'use strict';

  const additions = [
    ['near-meaning', '近义词与反义词', '词句与积累'],
    ['sentence-order', '词语排序成句', '词句与积累'],
    ['sentence-rewrite', '按要求改写句子', '词句与积累'],
    ['read-structure', '自然段、句子与文本结构', '阅读与写话'],
    ['read-reference', '找出代词指的对象', '阅读与写话'],
    ['read-evidence', '找出支持答案的原文', '阅读与写话']
  ].map(([id, label, section]) => ({ id, label, section }));
  const types = [...bank.types, ...additions];
  const forms = new Map();
  const questions = new Map();
  const source = type => bank.questions.filter(question => question.type === type);
  const keyOf = question => question.id.split(':').at(-1);
  const choice = (stem, correct, other, extra) => ({
    kind: 'choice', stem, correct, options: [correct, ...new Set(other.filter(option => option !== correct))], ...extra
  });
  const open = (stem, rubric, extra) => ({ kind: 'open', stem, rubric, ...extra });
  const probe = (id, focus, stem, correct, ...other) => ({ id, focus, stem, correct, options: [correct, ...other.filter(value => value !== correct)] });

  function register(type, form, label, rows, build) {
    if (!forms.has(type)) forms.set(type, []);
    const ids = [];
    for (const [key, params] of rows) {
      const question = build(params);
      if (!question) continue;
      const id = `zh1:${type}:${form}:${key}`;
      if (questions.has(id)) throw new Error(`题目编号重复 ${id}`);
      ids.push(id);
      questions.set(id, { ...question, id, type, form, formLabel: label, family: question.family ?? key, parameters: key });
    }
    forms.get(type).push({ id: form, label, ids });
  }
  const from = (type, form, label, build, filter = () => true) =>
    register(type, form, label, source(type).filter(filter).map(question => [keyOf(question), question]), build);
  const rowsFor = rows => rows.map(([key, ...values]) => [key, values]);
  const matrix = (rows, modifiers) => rows.flatMap(([key, values]) =>
    modifiers.map(([suffix, setting]) => [`${key}-${suffix}`, [values, setting]]));
  const bare = question => ({ ...question, family: question.family });
  const word = value => `「${value}」`;

  const readingForms = {
    'read-detail': ['detail', '人物、地点、物品或时间'],
    'read-order': ['events', '排列事情的发展顺序'],
    'read-meaning': ['meaning', '根据句子解释词义'],
    'read-reason': ['reason', '用事情前后判断原因'],
    'read-main': ['main', '概括人物和主要事情']
  };
  const labels = {
    sounds: ['reading', '在词语中辨析读音'], polyphonic: ['context', '用句意决定多音字读音'],
    'write-word': ['dictation', '看拼音写词'], homophones: ['homophone', '在句中选同音字'],
    lookalike: ['lookalike', '结合词义选形近字'], 'form-character': ['radical', '选偏旁组成新字'],
    'word-building': ['two-words', '一字组两个词'], dictionary: ['radical-count', '填写部首和部外笔画'],
    strokes: ['paper', '纸笔展示笔顺'], 'word-class': ['classify', '给同类词归类'],
    classifier: ['fill', '结合名词填量词'], 'word-match': ['match', '按语境选搭配'],
    'word-pattern': ['analogy', '选同形式的词'], idiom: ['dictation', '补齐四字词语'],
    classic: ['next-line', '补写诗文和日积月累'], 'classic-use': ['meaning', '按情境选积累句'],
    punctuation: ['fill', '选句中或句末的标点'], imitate: ['model', '照句型独立仿写'],
    speaking: ['reply', '根据对象和要求表达'], picture: ['scene', '看图写完整事件'], note: ['format', '给指定的人写留言条']
  };
  for (const [type, [form, label]] of Object.entries({ ...labels, ...readingForms })) {
    if (type === 'read-detail') {
      from(type, form, label, bare, q => Boolean(q.passage));
      from(type, 'cover', '读封面找作者', bare, q => !q.passage);
    } else if (type === 'picture' || type === 'note') {
      from(type, form, label, q => ({ ...q, paperOnly: false, manualRubric: q.rubric.length - (type === 'picture' ? 2 : 1) }));
    } else from(type, form, label, bare);
  }

  const sounds = [
    ['neighbor', '邻', 'lín', 'líng', 'nǐn', '邻居', '邻里'],
    ['paper', '纸', 'zhǐ', 'zǐ', 'zhì', '纸船', '白纸'],
    ['pine', '松', 'sōng', 'shōng', 'sōu', '松树', '松果'],
    ['deep', '深', 'shēn', 'sēn', 'shēng', '深处', '深水'],
    ['eagle', '鹰', 'yīng', 'yīn', 'yíng', '老鹰', '雄鹰']
  ];
  register('sounds', 'contrast', '从同音和近音干扰中辨字', rowsFor(sounds), ([char, right, wrong, tone, a, b]) =>
    choice(`${word(a)}和${word(b)}都写了${word(char)}。哪一项是它们共同的读音？`, right, [wrong, tone], { noPinyin: true,
      probes: [probe('sound-contrast', '分辨容易混淆的读音', '再看两个词。给这个字选一个读音。', right, wrong, tone)] }));

  const polyphonic = [
    ['good', '好', 'hǎo', 'hào', '天气很好。', '他爱好跑步。'],
    ['long', '长', 'cháng', 'zhǎng', '这条绳子很长。', '树苗长高了。'],
    ['music', '乐', 'yuè', 'lè', '妹妹在听音乐。', '他快乐地跳起来。'],
    ['change', '转', 'zhuǎn', 'zhuàn', '他转身往回走。', '电扇不停地转动。'],
    ['again', '重', 'chóng', 'zhòng', '把这一句重新读一遍。', '这个箱子太重了。'],
    ['shop', '铺', 'pū', 'pù', '小路铺上了石子。', '前面有一家店铺。']
  ];
  register('polyphonic', 'two-contexts', '对比同一字在两个句子里的读音', matrix(rowsFor(polyphonic), [['normal', false], ['reverse', true]]),
    ([[char, a, b, s1, s2], reverse]) => {
      const first = reverse ? b : a;
      const second = reverse ? a : b;
      return choice(`读两句，按顺序选择${word(char)}的读音。`, `${first}、${second}`,
        [`${second}、${first}`, `${first}、${first}`], { context: reverse ? `① ${s2}\n② ${s1}` : `① ${s1}\n② ${s2}`, noPinyin: true,
          probes: [probe('first-reading', '分辨第一句里的读音', '只看第一句，选这个字的读音。', first, second),
            probe('second-reading', '分辨第二句里的读音', '只看第二句，选这个字的读音。', second, first)] });
    });
  register('polyphonic', 'oral-groups', '按两个读音分别认读和口头组词', rowsFor(polyphonic),
    ([char, a, b, first, second]) => open(`读出两句中${word(char)}的读音，再用每个读音各组一个新词。`,
      [`第一句读作 ${a}，能用这个读音再组一个词`, `第二句读作 ${b}，能用这个读音再组一个词`],
      { context: `① ${first}\n② ${second}`, noPinyin: true, paperOnly: true, oral: true,
        probes: [probe('first-reading', '分辨第一句里的读音', '只看第一句，选这个字的读音。', a, b),
          probe('second-reading', '分辨第二句里的读音', '分辨第二句里的读音。', b, a)] }));

  const wordPairs = [
    ['park', '公园', '公圆', 'gōng yuán', '我们周末去□散步。'],
    ['weather', '天气', '天汽', 'tiān qì', '今天的□很晴朗。'],
    ['seat', '座位', '坐位', 'zuò wèi', '请回到自己的□。'],
    ['bright', '晴天', '睛天', 'qíng tiān', '今天是个□，我们出去玩。'],
    ['eyes', '眼睛', '眼晴', 'yǎn jing', '小猫闭上了□。'],
    ['drink', '喝水', '渴水', 'hē shuǐ', '运动后记得□。']
  ];
  register('write-word', 'sentence-dictation', '根据拼音和语境写词', rowsFor(wordPairs),
    ([right, other, pinyin, context]) => ({ kind: 'text', stem: `看拼音，把空里的词写出来。\n${pinyin}`, correct: right, context, allowPaper: true,
      probes: [probe('word-shape', '区分同音或形近的写法', '选能填进原句的完整词语。', right, other)] }));
  register('sounds', 'read-and-group', '认读一个字并口头组词', rowsFor(sounds),
    ([char, right, wrong, tone, a]) => open(`先认读${word(char)}，再用这个字口头组两个不同的词。`,
      [`认读时发音为 ${right}`, '第一个词用上了这个字，词语成立', '第二个词与第一个不同，词语成立'],
      { paperOnly: true, oral: true, noPinyin: true, example: a,
        probes: [probe('sound-contrast', '核对该字的读音', '给这个字选一个读音。', right, wrong, tone)] }));
  for (const [type, keys] of [['homophones', ['park', 'weather', 'seat']], ['lookalike', ['bright', 'eyes', 'drink']]]) {
    register(type, 'word-in-context', '把易混字放回完整词语辨析', rowsFor(wordPairs.filter(([key]) => keys.includes(key))),
      ([a, b, , context]) => choice('选一个词填进方框。', a, [b], { context, noPinyin: true }));
  }

  const characterParts = [
    ['ask', '请', '讠', '青', '说话和请求', '太阳和光照'],
    ['clear', '晴', '日', '青', '太阳和光照', '眼睛和观看'],
    ['feel', '情', '忄', '青', '心情和感受', '树木和植物'],
    ['river', '河', '氵', '可', '水和河流', '金属和工具'],
    ['bell', '铜', '钅', '同', '金属和工具', '水和河流']
  ];
  register('form-character', 'reason-radical', '从字义反推偏旁', rowsFor(characterParts),
    ([char, radical, part, meaning, distractor]) => choice(`看${word(char)}。哪个部分更能提示它和${meaning}有关？`, radical, [part], { noPinyin: true,
      probes: [probe('radical-meaning', '理解偏旁与字义的联系', `${word(radical)}在这个字里提示哪类意思？`, meaning, distractor)] }));
  register('dictionary', 'steps', '分开判断查部首和数部外笔画', matrix(source('dictionary').map(q => [keyOf(q), q]), [['radical', true], ['strokes', false]]),
    ([q, radicalFirst]) => {
      const [radical, strokes] = q.correct.split('，');
      const char = q.stem.match(/「(.)」/u)[1];
      const correct = radicalFirst ? radical : strokes;
      const options = radicalFirst ? q.options.map(option => option.split('，')[0]) :
        [strokes, `${Number.parseInt(strokes) + 1}画`, `${Number.parseInt(strokes) + 2}画`];
      return choice(radicalFirst ? `用部首查字法查${word(char)}，第一步找哪个部首？` :
        `用部首查字法查${word(char)}，已经查到${radical}，下一步查几画？`, correct, options, { noPinyin: true,
        probes: [probe('radical-step', '分清部首与剩余笔画', '第二步数的是哪些笔画？', '去掉部首后剩下的笔画', '整个字的所有笔画')] });
    });
  from('word-building', 'fit-sentence', '判断用指定字组成的词能不能填句',
    q => {
      const [first, second] = q.example.split('、');
      const contexts = {
        lamp: '写作业时，我打开了桌上的□。', flag: '操场上升起了鲜艳的□。', thing: '小狗是一种□。',
        cold: '这个地方的冬天很□。', bridge: '雨后我从溪上的□走过去。', forest: '校园后面有一小片□。',
        voice: '请大家说话时放低□。', paper: '请在这张□上写出答案。'
      };
      const stem = contexts[keyOf(q)];
      if (['bridge', 'forest', 'flag'].includes(keyOf(q))) return;
      return choice('选一个适合放进原句的词。', first, [second], { context: stem });
    });

  const strokeChecks = [
    ['sky', '天', '第一笔', '横', '撇', '捺'], ['sun', '日', '第一笔', '竖', '横折', '横'],
    ['king', '王', '最后一笔', '横', '竖', '点'], ['walk', '远', '先写的部分', '元', '走之', '先都写一笔'],
    ['forest', '林', '左边部件的最后一笔', '点', '捺', '横']
  ];
  register('strokes', 'rule', '辨认关键笔画或部件顺序', rowsFor(strokeChecks), ([char, position, correct, ...other]) =>
    choice(`${word(char)}的${position}是什么？`, correct, other, { noPinyin: true }));

  const categories = [
    ['fruit', '水果', ['苹果','梨','橘子'], ['松树','铅笔','跳绳']],
    ['birds', '鸟类', ['黄鹂','喜鹊','鸽子'], ['蜜蜂','乌龟','青蛙']],
    ['tools', '文具', ['铅笔','橡皮','直尺'], ['书桌','篮球','梨']],
    ['wind', '风', ['微风','阵风','狂风'], ['毛毛雨','白云','暴雨']]
  ];
  register('word-class', 'exclude', '找出和其他词不同类的一项', matrix(rowsFor(categories), [['a', 0], ['b', 1], ['c', 2]]),
    ([[category, words, wrong], index]) => choice('哪一项和另外三个不是一类？', wrong[index], words,
      { probes: [probe('category-feature', '先找共同类别', '剩下同一类的三个词是什么类别？', category, '玩具', '表示心情的词')] }));
  from('classifier', 'find-target', '根据量词选择合适对象', q => {
    const targets = {
      boat: ['小船','信','画'], letter: ['信','石桥','马'], flower: ['小花','直尺','队员'], bridge: ['石桥','小船','信'],
      horse: ['马','石桥','铅笔'], picture: ['画','小花','信'], team: ['少先队员','云','马'], rain: ['小雨','故事书','树苗']
    };
    const [correct, ...other] = targets[keyOf(q)];
    return choice(`下面哪个词能和「一${q.correct}」搭配？`, correct, other);
  });
  from('word-match', 'match-object', '从动词或拟声词找搭配对象', q => {
    const answers = { kite: ['风筝','二胡','门铃'], opera: ['京戏','足球','雨伞'], erhu: ['二胡','京戏','风筝'],
      origami: ['彩纸','月亮','雨点'], wind: ['北风','小猫','敲门'], rain: ['大雨','火车进站','小猫轻叫'],
      knock: ['敲门声','小猫叫','水声'], round: ['小皮球','细杆','长绳'] };
    const [correct, ...other] = answers[keyOf(q)];
    return choice(`哪一种事物最适合用${word(q.correct)}来搭配或形容？`, correct, other, { family: q.family });
  });
  function pattern(value) {
    if (value.length === 3 && value[1] === value[2]) return 'ABB';
    if (value.length === 4 && value[0] === value[1] && value[2] === value[3]) return 'AABB';
    if (value.length === 4 && value[0] === value[2] && value[1] === value[3]) return 'ABAB';
  }
  from('word-pattern', 'identify-form', '直接辨认重复形式', q =>
    choice(`${word(q.correct)}属于哪种词语形式？`, pattern(q.correct), ['ABB', 'ABAB', 'AABB']));
  const idioms = [
    ['sky', '坐井观天', '看问题只看见很小的一部分', '看得很全面', '形容雪下得很大'],
    ['snow', '大雪纷飞', '雪花很多，在空中飘落', '鸟受了惊吓', '天气突然变热'],
    ['fox', '狐假虎威', '借别人的威势来吓人', '一同帮助别人', '藏起来不见朋友'],
    ['cry', '鸡鸣狗吠', '听见鸡叫和狗叫', '形容非常安静', '形容龙凤起舞']
  ];
  register('idiom', 'meaning-use', '根据意思选相配的四字词语', rowsFor(idioms), ([phrase, meaning]) =>
    choice(`想表达「${meaning}」，用哪个四字词语最合适？`, phrase, idioms.map(row => row[1])));
  const verses = [
    ['tower', '白日依山尽', '黄河入海流', '登鹳雀楼'],
    ['waterfall', '飞流直下三千尺', '疑是银河落九天', '望庐山瀑布'],
    ['snow', '千山鸟飞绝', '万径人踪灭', '江雪'],
    ['plum', '墙角数枝梅', '凌寒独自开', '梅花']
  ];
  register('classic', 'previous-line', '依据下一句补写上一句', rowsFor(verses),
    ([previous, next, title]) => ({ kind: 'text', stem: `补写《${title}》的上一句。\n□，${next}。`, correct: previous, noPinyin: true, allowPaper: true,
      probes: [probe('line-recall', '辨认缺少的诗句', '这两句出自同一首诗。选出缺少的上一句。', previous, ...verses.map(row => row[1]))] }));

  from('classic-use', 'explain-meaning', '用生活语言解释积累句', q => {
    const meanings = {
      ambition: '有志向并坚持努力，能做成事情', books: '读书能帮助人增长知识', reason: '声音大不能证明有道理',
      mistake: '愿意听取意见，发现错误就改正', roots: '树再高，叶子也会落回根旁', future: '要给自己定下远大的志向'
    };
    return choice(`${word(q.correct)}这句话的意思最接近哪一项？`, meanings[keyOf(q)], ['遇到困难就停下来', '只要声音响亮就可以']);
  });
  const punctuation = [
    ['question','你看见我的铅笔了吗','？','疑问'],
    ['request','请把书放回原处','。','陈述或请求'],
    ['exclaim','今天的彩虹真美呀','！','强烈感叹'],
    ['quote','小雨说□“我找到书了！”','：','提示后面是谁说的话'],
    ['list','我带了铅笔□橡皮和尺子。','、','分隔并列的词语']
  ];
  register('punctuation', 'reason-punctuation', '根据语气或句子关系选标点', rowsFor(punctuation), ([sentence, mark, classify]) =>
    choice(`这句话的方框应该填什么？\n${sentence.includes('□') ? sentence : sentence + '□'}`, mark, ['。','？','！','：','、'], {
      probes: [probe('sentence-purpose', '先辨认语气或结构', '方框这里需要表达什么？', classify, ...punctuation.map(row => row[3]))] }));

  const speech = [
    ['books', '小雨', '我先收书本', '等会儿再收纸笔'],
    ['plants', '小安', '我先把土松一松', '然后给小苗浇水'],
    ['class', '小林', '我们先把桌子排齐', '再一起扫地'],
    ['library', '小文', '我先去找这本书', '找到后再去登记']
  ];
  for (const [id, label, between] of [
    ['speech-before', '提示语在前时选标点', false], ['speech-between', '提示语在中间时选标点', true]
  ]) {
    register('punctuation', id, label, rowsFor(speech), ([person, first, second]) => {
      const context = between ? `“${first}，”${person}说□“${second}。”` : `${person}说□“${first}，${second}。”`;
      const position = between ? '两段话的中间' : '整段话的前面';
      return choice('方框里应该填什么标点？', between ? '，' : '：', ['，', '：', '。'], { context,
        probes: [probe('speech-position', '先看提示语在说话内容的哪里', `“${person}说”在什么位置？`,
          position, '两段话的中间', '整段话的前面', '整段话的后面')],
        hints: { 'speech-position': '先用手指沿着引号找出说的两段话，再看看“说”字在哪里。' }
      });
    });
  }

  const sentenceFrames = [
    ['ordering', '先……再……', '回到家', '两个动作的先后顺序', '我先洗手，再坐下吃饭。'],
    ['cause', '因为……所以……', '天气有变化', '前面说明原因，后面写结果', '因为风很大，所以我们关上窗户。'],
    ['compare', '像', '观察天上的事物', '写出两件事物相像的地方', '弯弯的月亮像一条小船。'],
    ['together', '一边……一边……', '课间活动', '写可以同时做的两个动作', '我一边走，一边和同学聊天。']
  ];
  register('imitate', 'new-context', '限定场景独立仿写', rowsFor(sentenceFrames), ([frame, context, rule, example]) =>
    open(`围绕「${context}」，用「${frame}」写一句自己的话。`, [`按「${frame}」${rule}`, '句意完整，意思通顺'], { example,
      probes: [probe('sentence-relation', '理解句型表达的关系', `「${frame}」在这道题里要写什么？`, rule, ...sentenceFrames.map(row => row[3]))] }));

  const people = [['friend','小文'], ['desk','同桌'], ['club','小青']];
  const talk = [
    ['borrow','借一支铅笔，用完归还','请问能借我一支铅笔吗？我用完就还给你。','借铅笔并说明会归还'],
    ['invite','邀请对方周六上午到操场跳绳','周六上午你愿意到操场一起跳绳吗？','时间、地点和活动'],
    ['remind','提醒对方把借的故事书放回书架','读完了请把故事书放回书架，好吗？','归还的物品和放回的位置']
  ];
  register('speaking', 'role-and-purpose', '换听话人和交流目的', matrix(rowsFor(talk), people), ([[task, example, facts], name]) =>
    open(`请对${name}说一句话，${task}。你会怎么说？`, [`明确说清${facts}`, '表达完整，语气适合对象'], { example,
      probes: [probe('message-purpose', '确定说话要传达的信息', '先想想，最要紧的是说清什么？', facts, ...talk.map(row => row[3]))] }));

  const synonyms = [
    ['quiet','安静','宁静','热闹','小路上没有人说话，十分□。'],
    ['happy','高兴','开心','难过','看到好朋友，小明特别□。'],
    ['often','经常','常常','偶尔','她每周来好几次，□能遇见她。'],
    ['protect','保护','爱护','损坏','我们要□校园里的花草树木。']
  ];
  register('near-meaning', 'synonym', '在具体句子里换近义词', rowsFor(synonyms), ([word, synonym, opposite, context]) =>
    choice(`哪个词在句中可以替换${'「' + word + '」'}？`, synonym, [opposite,'走路'], { context: context.replace('□', word) }));
  register('near-meaning', 'antonym', '在对照情境里找反义词', rowsFor(synonyms), ([word, synonym, opposite]) =>
    choice(`哪个词和「${word}」的意思相反？`, opposite, [synonym, '仔细']));

  const actors = [['yu','小雨'], ['an','小安'], ['wen','小文']];
  const events = [
    ['library','在图书馆','安静地','看书'],
    ['play','在操场上','认真地','练习跳绳'],
    ['yard','在院子里','轻轻地','放下花盆'],
    ['path','在小路上','慢慢地','往前走']
  ];
  register('sentence-order', 'make-sentence', '按人物、地点、动作组成一句话', matrix(rowsFor(events), actors),
    ([[place, manner, action], actor]) => ({ kind: 'order', stem: '给下面几项排序，先写谁，再交代地点和动作。', options: [actor, place, `${manner}${action}。`],
      probes: [probe('sentence-subject', '找到句子的主语', '句子里是谁在做事？', actor, place, action)] }));
  const rewrites = [
    ['door','小雨关上了门。','小雨把门关上了。','门把小雨关上了。','小雨把窗关上了。'],
    ['book','小安整理好了书包。','小安把书包整理好了。','书包把小安整理好了。','小安把桌子整理好了。'],
    ['cup','弟弟洗干净了杯子。','弟弟把杯子洗干净了。','杯子把弟弟洗干净了。','弟弟把水盆洗干净了。']
  ];
  register('sentence-rewrite', 'ba', '改为把字句并保留原意', rowsFor(rewrites), ([context, correct, ...other]) =>
    choice('选一句带「把」、意思和原句相同的话。', correct, other, { context }));
  register('sentence-rewrite', 'bei', '改为被字句并保留原意', rowsFor([
    ['wind','风吹倒了花盆。','花盆被风吹倒了。','风被花盆吹倒了。','椅子被风吹倒了。'],
    ['rain','雨淋湿了书包。','书包被雨淋湿了。','雨被书包淋湿了。','衣服被雨淋湿了。'],
    ['ball','小雨找到了皮球。','皮球被小雨找到了。','小雨被皮球找到了。','跳绳被小雨找到了。']
  ]), ([context, correct, ...other]) => choice('选一句带「被」、意思和原句相同的话。', correct, other, { context }));

  register('sentence-rewrite', 'keep-essential', '去掉修饰语并保留人物、动作和对象', rowsFor([
    ['window', '值日生', '在午休后', '轻轻地', '关上了', '教室的', '窗户', '门'],
    ['umbrella', '小文', '在校门口', '赶紧', '收起了', '蓝色的', '雨伞', '书包'],
    ['book', '小雨', '在读书角', '轻轻地', '合上了', '新借的', '故事书', '画册'],
    ['cup', '小林', '在厨房里', '仔细地', '洗干净了', '白色的', '杯子', '勺子']
  ]), ([person, place, manner, action, description, object, distractor]) =>
    choice('哪一句去掉了修饰的话，并保留了谁做了什么？', `${person}${action}${object}。`,
      [`${person}${action}${distractor}。`, `${object}${action}${person}。`, `${person}。`], {
        context: `${person}${place}${manner}${action}${description}${object}。`,
        probes: [probe('essential-object', '核对动作落在哪个事物上', `原句里，${person}${action}什么？`, object, distractor, person)],
        hints: { 'essential-object': '先圈出做动作的人，再找动作后面写的事物。表示颜色、时间的话可以先遮起来。' }
      }));

  const scenes = [
    ['seed', '花坛边', '一株小苗', '有些歪', '扶正它', '插了一根小竹条', '小苗站直了'],
    ['book', '读书角', '一本图画书', '封面沾了灰', '擦干净它', '放回原来的格子', '封面干净了'],
    ['kite', '操场边', '一只风筝', '线缠在草里', '把它拿起来', '解开缠住的线', '风筝又飞起来了'],
    ['ball', '体育室门口', '一只小皮球', '滚到了墙角', '捡起它', '放回收纳筐', '墙角整齐了']
  ];
  for (const [mode, label] of [['paragraphs', '判断自然段个数'], ['sentences', '数一段里的句子']]) {
    register('read-structure', mode, label, matrix(rowsFor(scenes), [['joined', false], ['split', true]]), ([[place, object, state, action], split]) => {
      const first = `小安来到${place}。她看见${object}${state}。`;
      const second = `她走过去，${action}。`;
      return choice(mode === 'paragraphs' ? '这段材料共有几个自然段？' : '第一自然段有几句话？',
        mode === 'paragraphs' ? split ? '2' : '1' : split ? '2' : '3', ['1','2','3'],
        { passage: `　　${first}${split ? '\n\n　　' : ''}${second}`,
          probes: [probe('structure-marker', '判断分段或句末标记', '数原题的时候，主要依据是什么？',
            mode === 'paragraphs' ? '段落的另起一行和缩进' : '表示话说完的句末标点', '段落的另起一行和缩进', '表示话说完的句末标点','字的笔画')] });
    });
  }
  const narratives = matrix(rowsFor(scenes), actors);
  register('read-reference', 'pronoun', '回到前文找「它」指的事物', narratives, ([[place, object, state, action, follow], actor]) =>
    choice(`短文中的「它」指什么？`, object, [place, actor], {
      passage: `${actor}在${place}看到${object}。${object}${state}。${actor}${action}，又${follow}。`,
      probes: [probe('reference-candidate', '定位代词前面出现的事物', '带「它」的句子前面，写到哪件需要处理的东西？', object, place, actor)]
    }));
  register('read-evidence', 'find-sentence', '为结论找直接支持的句子', narratives, ([[place, object, state, action, follow, result], actor]) => {
    const setup = `${actor}在${place}看到${object}。`;
    const issue = `${object}${state}。`;
    const process = `${actor}${action}，又${follow}。`;
    const outcome = `${result}。`;
    return choice('哪一句最直接写出了事情最后变得怎么样？', outcome, [setup, issue, process], { passage: setup + issue + process + outcome,
      probes: [probe('evidence-purpose', '分清结果与经过', '原题要求找到开头、经过还是结果？', '结果','开头','经过')] });
  });
  register('read-detail', 'sequence-detail', '从同一材料区分第一步和后一步', matrix(rowsFor(scenes), [['first', true], ['after', false]]),
    ([[place, object, state, action, follow, result], first]) => choice(first ? '小安先做了什么？' : '小安后来又做了什么？', first ? action : follow,
      [action, follow, result], { passage: `小安在${place}看到${object}，发现它${state}。小安先${action}，再${follow}。${result}。`,
        probes: [probe('sequence-marker', '根据问法找顺序词', '原题要找的内容应该从哪个词后面找？', first ? '先' : '再', '先', '再')] }));

  const story = (scene, actor) => {
    const [place, object, state, action, follow, result] = scene;
    const setup = `${actor}走到${place}。`;
    const issue = `在那里，${actor}看见${object}，发现${state}。`;
    const change = `${actor}先${action}，再${follow}。`;
    return { place, object, state, action, follow, result, setup, issue, change, passage: setup + issue + change + result + '。' };
  };
  register('read-order', 'chain', '排列发现问题、解决问题和结果', narratives, ([values, actor]) => {
    const { setup, issue, action, follow, result, passage } = story(values, actor);
    return { kind: 'order', stem: '按事情发展的先后顺序点选。', passage, options: [setup, issue, action, follow, result] };
  });
  register('read-reason', 'cause-before-action', '先找发现的问题，再解释行动原因', narratives, ([values, actor]) => {
    const { action, place, result, issue, setup, passage } = story(values, actor);
    return choice(`${actor}为什么要${action}？`, issue,
      [`因为${result}。`, `想换一个地方去${place}。`], { passage,
        probes: [probe('cause-sentence', '找出行动前发生的事', '行动之前，哪句话写了看到的问题？', issue, setup, result + '。')] });
  });
  register('read-main', 'title', '给全文选能概括主要事件的标题', narratives, ([values, actor]) => {
    const { passage, issue, result, action, setup, change } = story(values, actor);
    return choice('给这篇短文选一个最能概括主要内容的标题。', `${actor}${action}`,
      [`放学后的一场大雨`, `热闹的运动会`, `在家里做饭`], { passage,
        probes: [probe('main-action', '区分主要行动与开头和结果', '哪一句最直接写出人物做的主要事情？', change,
          setup, result + '。', issue)] });
  });
  const meaningPairs = [
    ['slow','轻轻地','动作不重，不弄出太大声音','动作非常急','声音很响','弟弟睡着了，小安轻轻地关上门。'],
    ['under','躲','藏起来，不让人一下看到','走到最显眼的地方','使劲奔跑','玩捉迷藏时，小雨躲到树后面。'],
    ['observe','端详','仔细看了又看','随手扔掉','转身不看','小文把石头拿在手里，翻来翻去端详着花纹。'],
    ['relief','松了口气','不再那么担心','更加害怕','一直不停地说话','终于找到钥匙，小安松了口气。']
  ];
  register('read-meaning', 'replace-in-sentence', '用合适的话替换带语境的词语', rowsFor(meaningPairs),
    ([target, correct, other, opposite, passage]) =>
      choice(`哪句话最能说明${word(target)}在这里的意思？`, correct, [other, opposite], { passage }));
  register('read-reference', 'person', '从动作和人称判断「她」指谁', matrix(rowsFor([
    ['teacher','老师','把借书证交给老师','帮他登记借书信息'],
    ['classmate','小青','把橡皮递给小青','帮他把掉在地上的尺子捡起来'],
    ['grandma','奶奶','把散落的花盆交给奶奶','帮他放回窗台上']
  ]), [['qi','小奇'], ['dong','小东']]), ([[recipient, lead, action], actor]) =>
    choice('短文里的「她」指谁？', recipient, [actor, '没出现的人'], {
      passage: `${actor}${lead}。她${action}，${actor}向她道了谢。`
    }));
  register('sentence-rewrite', 'expand', '给原句补充时间或地点并保留原意', rowsFor([
    ['bird','小鸟唱歌。','清早，小鸟在枝头唱歌。','清早，小猫在枝头唱歌。','傍晚，小鸟在枝头睡觉。'],
    ['rain','同学们扫地。','放学后，同学们在教室里扫地。','放学后，老师在教室里扫地。','放学后，同学们在教室里画画。'],
    ['runner','哥哥跑步。','早上，哥哥在操场上跑步。','早上，弟弟在操场上跑步。','早上，哥哥在操场上跳远。']
  ]), ([context, correct, ...other]) => choice('选一句补充了地点和时间又保留原意的话。', correct, other, { context }));

  const pictureFocus = [['events','动作的先后和结果'], ['people','两个人分别做了什么']];
  register('picture', 'focused-scene', '用同类画面变换写话重点', matrix(source('picture').map(q => [keyOf(q), q]), pictureFocus),
    ([q, focus]) => ({ ...q, stem: `看图写一段话，要有标题。这次写清「${focus}」，同时交代时间、地点、人物和事情。`,
      paperOnly: false, manualRubric: 3 }));
  const noteDates = [['early','3 月 12 日'], ['later','11 月 6 日']];
  const noteTasks = [
    ['return','把借来的故事书放在老师桌上','故事书已经放在老师桌上'],
    ['notify','通知对方周五下午到操场练习','周五下午到操场练习'],
    ['leave','告诉对方自己去图书馆，四点前回来','去图书馆，四点前回来']
  ];
  register('note', 'compose', '组合同学、日期和留言事项', matrix(matrix(rowsFor(noteTasks), actors), noteDates),
    ([[[task, required], name], date]) => open(`${date}，${name}找不到老师，想${task}。请替${name}写给王老师。`,
      ['称呼是王老师', `正文写清${required}`, `署名是${name}，日期是${date}`, '称呼、正文、署名、日期按课堂格式排列'],
      { manualRubric: 3, probes: [probe('note-purpose', '写清留言的事项', '正文要保留哪条信息？', required, ...noteTasks.map(row => row[2]))] }));

  register('read-reference', 'competing-people', '两个候选人物都在时用动作线索判断指代', rowsFor([
    ['books', '小宁', '小青', '登记借还情况', '把还回来的书放上书架', '书架很快整理好了'],
    ['garden', '小兰', '小静', '给花坛除草', '给小苗浇水', '水慢慢渗进泥土里'],
    ['table', '小雪', '小禾', '把椅子推回去', '用布擦桌子', '桌面干净了'],
    ['paper', '小叶', '小白', '发彩笔', '把画纸一张张分下去', '每个同学都有了一张画纸']
  ]), ([first, second, firstAction, secondAction, result]) => {
    const firstLine = `${first}负责${firstAction}。`;
    const secondLine = `${second}负责${secondAction}。`;
    const resultLine = `一会儿，${result}。`;
    return choice('短文里的「她」指谁？', second, [first], {
      passage: `${secondLine}${firstLine}她做完手上的事以后，${resultLine}`,
      probes: [probe('who-did-it', '用发生的变化核对前文的动作', '哪句话写出的动作能直接带来这个变化？',
        secondLine, firstLine, resultLine)],
      hints: { 'who-did-it': '先读变成什么样，再向前找谁做了能让它变成这样的事。' }
    });
  });

  // 旧顺序题继续用于回看与续答，新题在原文中明确标出先后。
  const oldOrder = 'zh1:read-order:events:flowerpot';
  const newOrder = `${oldOrder}-sequenced`;
  const oldQuestion = questions.get(oldOrder);
  questions.set(newOrder, { ...oldQuestion, id: newOrder, parameters: 'flowerpot-sequenced',
    passage: oldQuestion.passage.replace('他给花浇了水，并和同桌约好轮流照看。', '他先给花浇了水，再和同桌约好轮流照看。') });
  const orderForm = forms.get('read-order').find(form => form.id === 'events');
  orderForm.ids = orderForm.ids.map(id => id === oldOrder ? newOrder : id);

  const finiteIds = new Set([...forms.values()].flatMap(group => group.flatMap(form => form.ids)));
  const finiteSize = finiteIds.size;
  for (const form of reading.forms) forms.get(form.type).push(form);
  const getQuestion = id => questions.get(id) ?? reading.getQuestion(id);
  const availableForPractice = id => finiteIds.has(id) ||
    (Boolean(reading.getQuestion(id)) && !id.startsWith('zh2:read-reason:combine-clues:'));
  const formsFor = type => forms.get(type) ?? [];
  const candidatesFor = (form, random) => form.generated ? reading.candidates(form.id, random) : form.ids;
  const materialKey = question => {
    const scene = question.passage && /^(seed|book|kite|ball)-/u.exec(question.parameters);
    const family = question.family.replace(/-(normal|reverse)$/u, '');
    return scene ? `legacy-reading-scene:${scene[1]}` : question.passage ? family : `${question.type}:${family}`;
  };
  const formsCount = [...forms.values()].reduce((sum, group) => sum + group.length, 0);
  const size = finiteSize + reading.forms.reduce((sum, form) => sum + form.ids.length, 0);
  return Object.freeze({ types, formsFor, getQuestion, availableForPractice, candidatesFor, materialKey, formsCount, size, finiteSize });
});
