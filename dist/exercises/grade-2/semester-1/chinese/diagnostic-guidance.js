((root, factory) => {
  const guidance = factory();
  if (typeof module === 'object' && module.exports) module.exports = guidance;
  else root.ChineseReviewGuidance = guidance;
})(globalThis, () => {
  'use strict';

  const hints = {
    sounds: '先慢慢念题里的词，听清字音的开头、结尾和声调。两个读音相近时，只比较不同的地方。',
    polyphonic: '在这一句里先圈出和这个字连在一起的词，再说说词的意思。',
    'write-word': '按拼音把词完整念一遍，再把每个字放回词里检查。想想这个偏旁能不能表示这个意思。',
    homophones: '先把两个字各组成一个词。读回原句，选意思和这句话贴合的那个。',
    lookalike: '用手指指出两个字不同的部件，再想这个部件和句子里的意思有没有关系。',
    'form-character': '先说空格所在的词是什么意思，再想哪一个偏旁能提示这类意思。',
    'word-building': '让指定字和另一个字连起来读，看看它们一起能说清什么。第二个词换一个搭配。',
    dictionary: '第一步找字典里用来归类的部首。找到以后，把这个部首遮住，再数剩下的笔画。',
    strokes: '先看这个字由哪几部分组成，按题目问的是整字还是一个部件，用手指在桌面上写一遍。',
    'word-class': '先找三个词共同表示的是哪类事物或活动，再看看哪一项没有这个特点。',
    classifier: '先找量词后面的名词，再把数字、量词、名词连起来念一遍。',
    'word-match': '先圈出谁在做什么，或者是什么发出的声音。把词放回句中读一遍。',
    'word-pattern': '用手指指出哪两个字一样，再比一比相同的字挨在一起还是隔一个重复。',
    idiom: '把四个字当作一个整体读。先想它描述的情景，再回头检查空格。',
    classic: '先读题里给出的一句，想想背诵时它前面或后面哪一句和它连在一起。',
    'classic-use': '先用自己的话说说题里发生了什么，再找讲同一个道理的句子。',
    punctuation: '把句子读出声音，注意空格处是在提问、感叹、停一下，还是把话说完了。',
    imitate: '先圈出例句里的句式，再用一个新的情境说一句。读一遍，看看两个部分的关系还在不在。',
    speaking: '想想你在和谁说话。先交代对方需要知道的事，再把话说完整。',
    'read-detail': '圈出题目问的人、地方或动作，带着这个词回到文中，找到直接写到它的那一句。',
    'read-order': '先找“先、再、后来”等词，再沿着事情的发展一件一件排。',
    'read-meaning': '找出带这个词的整句话。把选项换进去读，看看前后意思还能不能接上。',
    'read-reason': '找到人物做的动作，再往前找是什么让他这样做，也可以看他这样做想达到什么目的。',
    'read-main': '先用一句“谁做了什么”说完整篇。只写一个开头、地点或小动作，通常概括不全。',
    picture: '从图里指出人物和动作。用一句话交代他们先做什么，再想一想结果或心情。',
    note: '先分清是谁写、写给谁。正文把对方需要知道的事写清，最后放署名和日期。',
    'near-meaning': '把词换回原句，比较句意有没有变成相反的意思，还是基本一样。',
    'sentence-order': '先找做动作的人，再找在哪里、做了什么。排完从头读一遍。',
    'sentence-rewrite': '改写前先找谁做了什么、影响了什么对象。换句式后把这几个信息对一遍。',
    'read-structure': '数自然段时找分段和开头缩进，数句子时找一句话说完的标点。先确认原题要数哪一个。',
    'read-reference': '找到带代词的句子，再回到前一句。把可能的人或事物替换进去，读读哪一个说得通。',
    'read-evidence': '先圈出要证明的结论，再回原文找直接说到它的一句。开头和经过可以帮助理解，但要和结论对得上。'
  };

  const stepHints = {
    radical: '把字拆开看。部首是字典用来归类的部件，不一定是笔画更多的部分。',
    'stroke-count': '把已经选出的部首盖住，只用手指点数还露在外面的笔画。',
    'first-reading': '只读第一句，找出目标字和哪个字组成了一个词。',
    'second-reading': '只读第二句，先说清这一句的意思，再挑在这里合适的读音。',
    'picture-context': '先找表示什么时候的词，再找表示在哪里的词。这两个信息合在一起才交代了场景。',
    'picture-event': '看看画面上人物的手在做什么。对照选项里的人物和动作。',
    'picture-format': '把题目放在第一行。另起一行开始写正文之前，先留两个空格。',
    'note-audience': '想想写好后谁先读到留言。可以从这个人称呼起。',
    'note-ending': '把写条的人和读条的人分开。末尾要让读到的人知道这是谁什么时候写的。',
    'note-purpose': '读一遍原题，看收到留言的人接下来要知道哪件具体的事。',
    'evidence-purpose': '先分清题目在问发生前、发生时，还是发生完之后。接着找对应的句子。'
  };
  const note = [
    '开头用收到留言的人的称呼。',
    '把收条人接下来需要知道的具体事情写进正文，再读一遍。',
    '结尾写自己的署名和题目给的日期。',
    '把称呼、正文、署名和日期按老师教的格式分开放。'
  ];
  const picture = [
    '先补一句，交代大约是什么时候、在哪里。',
    '用一句话写清图里的谁在做什么，注意抓住动作。',
    '接着补一句事情后来怎样，或人物是什么心情。',
    '先在第一行居中写标题，再另起一行空两格写正文。',
    '再检查每个标点的格子和写过的拼音。'
  ];

  const hintFor = (question, step) => stepHints[step] ?? hints[question.type];
  const reviseHint = (question, item) => {
    const choices = question.type === 'note' ? note : question.type === 'picture' ? picture : null;
    const failed = item.review?.indexOf(false);
    return (failed >= 0 ? choices?.[failed] : undefined) ?? hints[question.type];
  };

  return Object.freeze({ hints, hintFor, reviseHint });
});
