((root, factory) => {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math-assessment-bank.js'), require('./math-assessment-model.js'),
      require('./math-question-review.js'), require('./math-seat-review.js'));
  } else root.MathReviewLibrary = factory(root.MathAssessmentBank, root.MathAssessment, root.MathQuestionReview, root.MathSeatReview);
})(globalThis, (bank, model, review, seat) => {
  'use strict';

  const catalog = bank.streamTypes.flatMap(type => bank.formsFor(type.id).map(variant => ({
    type, variant, key: type.id + '/' + variant.form
  })));
  const fixed = {
    'calculation-recovery/wrong-number': '48-6-10-0',
    'calculation-recovery/wrong-operator': '36-7-0',
    'sum-and-difference/age-difference': '5-4-4',
    'sum-and-difference/two-and-four-legs': '5-3',
    'arrangement/two-digit-numbers': '0-7-8'
  };

  function sample(entry, previous, random = Math.random) {
    const { type, variant, key } = entry;
    if (!previous && fixed[key]) {
      const q = bank.getQuestion(type.id + ':param-v1:' + variant.form + ':' + fixed[key]);
      if (q) return q;
    }
    const options = { random, exclude: previous ? [previous] : [], relation: variant.relation, form: variant.form };
    return variant.seat ? bank.seating.generate(variant.seat, options) : bank.variants.generate(type.id, options);
  }

  function url(q, stage = '', wrong = false) {
    const params = new URLSearchParams({ review: q.id });
    if (stage) params.set('stage', stage);
    if (wrong) params.set('wrong', '1');
    return '?' + params;
  }

  function shelf(app) {
    const { escape } = window.AssessmentControls;
    const groups = new Map();
    for (const item of catalog) {
      if (!groups.has(item.type.group)) groups.set(item.type.group, new Map());
      const types = groups.get(item.type.group);
      if (!types.has(item.type)) types.set(item.type, []);
      types.get(item.type).push(item);
    }
    const aliases = {'two-and-four-legs':'鸡兔同笼','age-difference':'年龄问题','two-digit-numbers':'摆两位数','wrong-number':'错算还原'};
    const link = item => `<a data-alias="${aliases[item.variant.form] ?? ''}" href="?review=${encodeURIComponent(item.key)}">${escape(item.variant.label)}</a>`;
    app.innerHTML = `<section class="review-library">
      <input type="search" aria-label="搜索题型或问法" placeholder="搜索题型或问法">
      <p role="status"></p>
      <div class="review-featured">${Object.keys(fixed).filter(key=>!key.endsWith('wrong-operator')).map(key => {
        const entry = catalog.find(item => item.key === key);
        const title = aliases[entry.variant.form];
        return `<a class="secondary" href="${url(sample(entry))}">${title}</a>`;
      }).join('')}</div>
      ${[...groups].map(([group,types]) => `<section><h2>${escape(group)}</h2>
        ${[...types].map(([type,items]) => `<details><summary>${escape(type.title)} · ${items.length}</summary>
          <div>${items.map(link).join('')}</div></details>`).join('')}</section>`).join('')}</section>`;
    const input = app.querySelector('input');
    function filter() {
      const term = input.value.trim();
      let count = 0;
      app.querySelector('.review-featured').hidden = Boolean(term);
      for (const group of app.querySelectorAll('.review-library > section')) {
        let visible = false;
        for (const list of group.querySelectorAll('details')) {
          const match = (group.querySelector('h2').textContent + list.querySelector('summary').textContent).includes(term);
          const links = [...list.querySelectorAll('a')];
          for (const a of links) {
            a.hidden = !match && !(a.textContent + a.dataset.alias).includes(term);
            if (!a.hidden) count++;
          }
          list.hidden = links.every(a => a.hidden);
          list.open = Boolean(term) && !list.hidden;
          if (!list.hidden) visible = true;
        }
        group.hidden = !visible;
      }
      app.querySelector('[role=status]').textContent = term ? '找到 ' + count + ' 种问法' :
        bank.streamTypes.length + ' 个题型 · ' + count + ' 种问法';
    }
    input.oninput = filter;
    filter();
  }

  // 按正式协议回放前置题，不修改原题答案，也不跳过依赖校验。
  const wrongValue = f => f.options ? f.options.find(v => v !== f.expected) : String(f.expected === 0 ? 1 : 0);
  function answer(protocol, trial, step, miss = -1) {
    if (!protocol.select(trial, step.id, 'local')) return false;
    for (const [i,field] of step.fields.entries()) {
      const value = miss === i ? wrongValue(field) : String(field.expected);
      if (value === undefined || !protocol.update(trial,i,value)) return false;
    }
    return protocol.complete(trial);
  }

  function checkpoints(protocol, initial) {
    const trial = structuredClone(initial);
    const list = [];
    const add = (id, title) => list.push({id, title, trial:structuredClone(trial)});
    const limit = protocol.stepsFor(trial).length;
    for (let i = 0; i <= limit; i++) {
      let frame = protocol.walkthroughFrame(trial);
      while (frame) {
        add('frame-' + frame.index, frame.title);
        if (!protocol.moveWalkthrough(trial, 1)) break;
        frame = protocol.walkthroughFrame(trial);
      }
      if (protocol.evaluate(trial)) {
        if (protocol.coachingFor(trial)) add('coaching', '按提示重答');
        break;
      }
      const step = protocol.available(trial)[0];
      if (!step) break;
      add(step.id, step.title);
      if (!answer(protocol,trial,step)) break;
    }
    return list;
  }

  // 合并会回到同一步的重复错答，避免把原地重试展开成无限树。
  function flow(protocol, initial, path = '') {
    return checkpoints(protocol, initial).map(point => {
      const step = protocol.available(point.trial).find(s => s.id === point.id);
      const node = { ...point, path, branches: [] };
      if (!step) return node;
      for (const index of step.fields.keys()) {
        const trial = structuredClone(point.trial);
        if (!answer(protocol, trial, step, index)) continue;
        const branch = path + (path ? ',' : '') + step.id + '.' + index;
        const loop = protocol.available(trial).some(s => s.id === step.id);
        const children = loop ? [{ ...point, path: branch, title: '再试这一步', trial, branches: [] }]
          : flow(protocol, trial, branch);
        node.branches.push({ label: step.fields.length > 1 ? '第' + (index+1) + '格答错' : '答错', children });
      }
      return node;
    });
  }

  function routes(q, protocol) {
    const result = [];
    const seen = new Set();
    function add(label, answers, help = false) {
      const trial = protocol.startForQuestion(q.id, q.scenario ? answers[0] : answers, undefined, help ? 'help' : undefined);
      const signature = checkpoints(protocol, trial).map(p => p.id).join('/');
      if (!help && seen.has(signature)) return;
      if (!help) seen.add(signature);
      result.push({ label, answers, nodes: flow(protocol, trial) });
    }
    add('主动看提示', q.fields.map(() => ''), true);
    add('原题答错', q.fields.map(wrongValue));
    const correct = q.fields.map(f => String(f.expected));
    function variant(i, value) {
      const answers = [...correct];
      answers[i] = String(value);
      if (answers[i] !== correct[i]) add('第' + (i+1) + '格填 ' + value, answers);
    }
    if (q.fields.length > 1) q.fields.forEach((f,i) => variant(i,wrongValue(f)));
    for (const step of protocol.stepsFor(result[1].nodes[0].trial)) {
      for (const signal of step.signals ?? []) variant(signal.index,signal.value);
    }
    if (q.typeId === 'given-difference' && q.parameters?.length === 3) {
      const [known,gap] = q.parameters;
      for (const value of [known,gap,2*known-Number(correct[0])]) variant(0,value);
    }
    return result;
  }

  function previewSteps(tools, round, q, params) {
    const protocol = q.scenario ? seat : review;
    const groups = routes(q,protocol);
    const stage = params.get('stage');
    const active = stage === 'original' ? -1 : params.has('wrong') ? Number(params.get('route')) || 1 : 0;
    const group = groups[active] ?? groups[1];
    const path = params.get('path') || (params.has('miss') ? stage + '.0' : '');
    const { escape } = window.AssessmentControls;
    const href = (node,i) => url(q,node.id,i>0) + (i>1?'&route='+i:'') +
      (node.path?'&path='+encodeURIComponent(node.path):'');
    let target;
    function render(nodes,i) {
      return '<ol>' + nodes.map(node => {
        const selected = active !== -1 && group === groups[i] && node.path === path && node.id === stage;
        if (selected) target = node;
        const branches = node.branches.map(b => {
          const open = group === groups[i] && (path === b.children[0]?.path || path.startsWith(b.children[0]?.path+','));
          return b.children.length ? '<details'+(open?' open':'')+'><summary>'+b.label+' · '+
            (b.children[0].id.startsWith('frame-')?'看图解':escape(b.children[0].title))+'</summary>'+
            render(b.children,i)+'</details>' : '<small>'+b.label+' → 换题复测</small>';
        }).join('');
        return '<li><a data-step="'+escape(node.id)+'" data-path="'+escape(node.path)+'" href="'+escape(href(node,i))+'">'+
          escape(node.title)+'</a>'+branches+'</li>';
      }).join('') + '</ol>';
    }
    const root = '<a data-step="original" href="'+url(q,'original',false)+'">原题</a>';
    // 比较完整的追问和错答分支。只合并展示，回放仍使用各自的触发记录。
    const shape = nodes => nodes.map(n => [n.id, n.title, n.branches.map(b => [b.label, shape(b.children)])]);
    const shared = JSON.stringify(shape(groups[0].nodes)) === JSON.stringify(shape(groups[1].nodes));
    const rows = groups.map((g,i) => {
      if (shared && i === 1) return '';
      const merged = shared && i === 0;
      const route = merged && group === groups[1] && active !== -1 ? 1 : i;
      const heading = merged ? [0,1].map(index =>
        '<a data-trigger="'+index+'" href="'+escape(href({id:stage === 'original' ? '' : stage, path},index))+'"'+
        (active === index ? ' class="active-trigger"' : '')+'>'+escape(groups[index].label)+'</a>').join(' / ') : escape(g.label);
      return '<details data-route="'+(merged?'0 1':i)+'"'+(i<2 || g===group?' open':'')+'><summary>'+heading+'</summary>'+
        render(groups[route].nodes,route)+'<small>结束后换题复测</small></details>';
    }).join('');
    tools.insertAdjacentHTML('beforeend','<details class="flow-tree" open><summary>引导流程</summary>'+
      root+'<small>答对 → 下一题</small><button type="button" class="secondary" data-expand>全部展开</button><div>'+
      rows+'</div></details>');
    const expand = tools.querySelector('[data-expand]');
    const tree = tools.querySelector('.flow-tree');
    const branches = [...tree.querySelectorAll('details')];
    const expanded = () => branches.every(item => item.open);
    tree.addEventListener('toggle', () => {
      expand.textContent = expanded() ? '全部收起' : '全部展开';
    }, true);
    expand.onclick = () => {
      const open = !expanded();
      for (const item of branches) item.open = open;
    };
    if (active === -1) {
      tools.querySelector('[data-step]').setAttribute('aria-current','step');
      return;
    }
    target ??= group.nodes[0];
    if (group === groups[0]) model.requestReview(round);
    else {
      round.answers[q.id] = group.answers;
      model.confirmAdaptive(round);
    }
    const records = model.pendingReview(round);
    records.current = target.trial;
    const next = protocol.available(target.trial).find(s => s.id === target.id);
    if (next?.cards && stage && protocol.isDigitColumnsTrial?.(target.trial)) {
      protocol.chooseDigitTens(target.trial,next.cards.tens);
    }
    const branch = tools.querySelector('[data-route~="'+groups.indexOf(group)+'"]');
    mark(branch,target.id,target.path);
  }

  function mark(branch,id,path) {
    const link = [...branch.querySelectorAll('a')].find(a => a.dataset.step === id && a.dataset.path === path);
    if (!link) return;
    const nav = branch.closest('nav');
    nav.querySelector('[aria-current="step"]')?.removeAttribute('aria-current');
    link.setAttribute('aria-current','step');
    for (let el = link.closest('details'); el && !el.classList.contains('flow-tree'); el = el.parentElement.closest('details')) el.open = true;
    const params = new URL(link.href).searchParams;
    for (const trigger of branch.querySelectorAll('[data-trigger]')) {
      const change = new URLSearchParams(params);
      if (trigger.dataset.trigger === '1') change.set('wrong','1');
      else change.delete('wrong');
      trigger.href = '?' + change;
    }
    history.replaceState(null,'','?'+params);
  }

  function sync(trial, protocol) {
    const params = new URLSearchParams(location.search);
    if (!trial || trial.questionId !== params.get('review')) return;
    const frame = protocol.walkthroughFrame(trial);
    const id = frame ? 'frame-' + frame.index : trial.coaching ? 'coaching' : trial.current?.stepId;
    if (!id) return;
    const route = trial.trigger === 'help' ? 0 : Number(params.get('route')) || 1;
    const path = trial.attempts.filter(a => a.correct.includes(false)).map(a => a.stepId+'.'+a.correct.indexOf(false)).join(',');
    function update(doc) {
      const branch = doc.querySelector('[data-route~="'+route+'"]');
      if (!branch) return;
      // 从原题实际提交后，公共节点跟随这次触发方式。
      if (branch.dataset.route === '0 1') {
        for (const a of branch.querySelectorAll('[data-step]')) {
          const next = new URL(a.href);
          if (route === 1) next.searchParams.set('wrong','1');
          else next.searchParams.delete('wrong');
          a.href = next.href;
        }
        for (const a of branch.querySelectorAll('[data-trigger]')) {
          a.classList.toggle('active-trigger', Number(a.dataset.trigger) === route);
        }
      }
      const paths = path.split(',');
      while (paths.length && ![...branch.querySelectorAll('a')].some(a => a.dataset.step === id && a.dataset.path === paths.join(','))) paths.pop();
      mark(branch,id,paths.join(','));
    }
    update(document);
  }

  // 仅在当前标签页内保留同一道题的目录状态。
  function keepDirectory(tools, tree, q) {
    const key = 'brison.math.review.directory';
    const branches = [...tree.querySelectorAll('details')];
    const compact = matchMedia('(max-width: 639px)').matches;
    tree.open = !compact;
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(key));
    } catch {
      // 存储不可用时仍可按链接打开当前步骤。
    }
    if (saved?.id === q.id && Array.isArray(saved.open) && saved.open.length === branches.length) {
      if (saved.compact === compact) tree.open = saved.root;
      branches.forEach((branch,i) => {
        branch.open = saved.open[i] || Boolean(branch.querySelector('[aria-current="step"]'));
      });
      tools.scrollTop = saved.top;
    } else {
      tree.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
    }
    window.addEventListener('pagehide', () => {
      try {
        sessionStorage.setItem(key, JSON.stringify({
          id:q.id, compact, root:tree.open, open:branches.map(branch => branch.open), top:tools.scrollTop
        }));
      } catch {
        // 目录偏好不影响作答与进度保存。
      }
    });
  }

  function start(app, params, state) {
    const title = document.querySelector('.assessment-header h1');
    document.querySelector('#practice-link').href = 'math-assessment.html#practice';
    document.querySelector('#learning-status-link').href = 'math-assessment.html#learning-status';
    title.textContent = document.title = '数学引导书架';
    const key = params.get('review');
    const source = catalog.find(item => item.key === key);
    const q = source ? sample(source) : key && key !== 'library' ? bank.getQuestion(key) : null;
    const entry = q && catalog.find(item => item.type.id === q.typeId && item.variant.form === bank.describeForm(q)?.form);
    if (!entry) { shelf(app); return; }
    const wrong = params.has('wrong');
    if (source) {
      params.set('review',q.id);
      history.replaceState(null, '', '?' + params);
    }
    title.textContent = document.title = entry.type.title + ' · 引导预览';
    model.switchPractice(state, entry.key);
    const round = state.draft;
    round.questionIds = [q.id];
    delete round.adaptive.randomQuestions;
    const { escape } = window.AssessmentControls;
    const tools = document.createElement('nav');
    tools.className = 'review-preview';
    tools.setAttribute('aria-label', '引导预览工具');
    app.before(tools);
    tools.innerHTML = `<strong>${escape(entry.variant.label)}</strong>
      <button class="secondary" data-next>换一题</button>`;
    tools.querySelector('[data-next]').onclick = () => {
      const next = sample(entry, q);
      if (next && next.id !== q.id) location.href = url(next,'',wrong);
      else tools.querySelector('[data-next]').textContent = '暂无其他变式';
    };
    previewSteps(tools, round, q, params);
    document.body.classList.add('review-workspace');
    const header = title.parentElement;
    const heading = document.createElement('div');
    heading.append(title, tools.querySelector('strong'));
    header.append(heading, tools.querySelector('[data-next]'));
    const tree = tools.querySelector('.flow-tree');
    tree.querySelector('summary').after(tools.querySelector('[data-expand]'));
    keepDirectory(tools,tree,q);
    return true;
  }
  return Object.freeze({ start, catalog, sample, url, checkpoints, routes, sync });
});
