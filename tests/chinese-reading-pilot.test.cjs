const test = require('node:test');
const assert = require('node:assert/strict');
const folder = '../dist/exercises/grade-2/semester-1/chinese/';
const pilot = require(folder + 'diagnostic-reading-pilot.js');
const flow = require(folder + 'diagnostic-flow.js');
const review = require(folder + 'diagnostic-review.js');
const M = require(folder + 'diagnostic-model.js');

const id = 'zh2:read-reason:combine-clues:door-0-0';
const generatedId = 'zh3:read-reason:combine-clues:49baaf1f-3f81-4da8-ac26-794231234567';
const draft = { theme: 'paper-wind', actor: '小宁', situation: '窗外刮起了大风', need: '桌上摊着还要交的作业纸',
  action: '用书压住作业纸', outcome: '作业纸没有被吹走', answer: '大风可能吹走还要交的作业纸', distractor: '想把书翻到下一页' };
const examDraft = { ...draft, title: '窗边的作业纸',
  lead: '下午放学前，大家忙着收拾书包，小宁把课本放在靠窗的桌上，等同桌一起回家',
  situation: '窗外刮起了大风，刚翻开的书页被吹得哗哗响',
  bridge: '同桌想再检查一遍写好的作业，他刚站起来，就被老师叫到讲台边去了',
  need: '桌上摊着同桌还要交的几张作业纸，一张叠着一张，全都没有压住',
  outcome: '同桌回到座位，几张作业纸一张也没有被风吹走',
  distractor: '同桌想再检查一遍写好的作业' };
const request = pilot.verificationRequest(draft, options => [...options].reverse());
const audit = { choiceIndex: 2, unique: true, requiresBoth: true, gradeAppropriate: true,
  evidence: ['窗外刮起了大风。', '桌上摊着还要交的作业纸。'], otherPlausible: [] };

function wrongInPilot() {
  const state = flow.empty();
  assert.ok(flow.switchScope(state, pilot.scope));
  const q = M.getQuestion(id);
  state.current = { id, options: q.options, answer: q.readingOutcome, review: null };
  const item = flow.submit(state, '2026-12-12T00:00:00Z');
  return { state, item };
}

test('阅读试点先诊断先后或查原文，已经核对的线索不再追问', () => {
  const { state, item } = wrongInPilot();
  assert.equal(item.diagnostic.version, 3);
  assert.deepEqual(review.available(item).map(step => step.id), ['cause-timeline', 'find-situation', 'find-need']);
  for (const node of ['find-need', 'find-situation', 'retry']) {
    assert.ok(review.choose(item, node, 'agent'));
    assert.ok(review.update(item, review.pickStep(item).correct));
    assert.ok(flow.completeReview(state));
  }
  assert.equal(item.diagnostic.finding.code, 'needs-retest');
  assert.equal(item.answer, M.getQuestion(id).readingOutcome);
  assert.equal(flow.report(state).total.wrong, 1);
  assert.ok(flow.validState(JSON.parse(JSON.stringify(state))));
});

test('生成题须有一致答案、两处原文证据及唯一性，审题请求隐藏生成侧答案', () => {
  assert.deepEqual(Object.keys(request).sort(), ['options', 'passage', 'stem']);
  assert.ok(pilot.accept(draft, request, audit));
  for (const change of [
    { choiceIndex: 1 }, { unique: false }, { requiresBoth: false }, { gradeAppropriate: false },
    { otherPlausible: [1] }, { evidence: ['窗外刮起了大风。', '后来，作业纸没有被吹走。'] }
  ]) assert.equal(pilot.accept(draft, request, { ...audit, ...change }), undefined);
  assert.equal(pilot.accept(draft, { ...request, options: [draft.answer, draft.answer, draft.answer] }, audit), undefined);
  assert.equal(pilot.readDraft({ ...draft, situation: draft.answer }), undefined);
  assert.equal(pilot.readDraft({ ...draft, theme: 'unknown-theme' }), undefined);
});

test('真题变式核对分段、原文细节、审题和跨段标记位置', () => {
  const parsed = pilot.readExamDraft(examDraft);
  assert.ok(parsed);
  for (const change of [{ lead: '' }, { title: '' }, { distractor: '老师有事找小明' },
    { lead: '大风可能吹走还要交的作业纸，大家忙着收拾书包' }]) {
    assert.equal(pilot.readExamDraft({ ...examDraft, ...change }), undefined);
  }
  const request = pilot.verificationRequest(parsed, options => options);
  assert.deepEqual(Object.keys(request).sort(), ['options', 'passage', 'stem']);
  assert.equal(request.passage.split('\n\n').length, 4);
  const q = pilot.examQuestion(generatedId, examDraft);
  const result = { ...audit, examFit: true, choiceIndex: 0, evidence: q.probes.map(step => step.correct) };
  assert.equal(pilot.accept(parsed, request, { ...result, examFit: false }), undefined);
  assert.equal(pilot.accept(parsed, request, { ...result, evidence: [q.readingLines[0], ...result.evidence.slice(1)] }), undefined);
  const accepted = pilot.accept(parsed, request, result);
  assert.ok(pilot.validEntry(accepted));
  assert.deepEqual(pilot.highlighted('retry', q).map(index => q.readingLines[index]), result.evidence);
  assert.deepEqual(pilot.highlighted('cause-timeline', q), [4, 5]);
  const state = flow.empty();
  assert.ok(!flow.pilotThemes(state, { id: 'zh4:read-reason:combine-clues:book-sign' }).includes('book-sign'));
});

test('复测题保留审题证据并按原快照续做，已有下一题时拒绝迟到的复测', () => {
  const { state, item } = wrongInPilot();
  assert.ok(flow.preparePilotRetest(state, item, generatedId, draft, request, audit));
  assert.equal(flow.takePilotRetest(state), false);
  assert.ok(review.choose(item, 'cause-timeline', 'agent'));
  assert.ok(review.update(item, '行动前的情况'));
  assert.ok(flow.completeReview(state));
  assert.ok(flow.takePilotRetest(state, () => .2));
  assert.equal(state.current.id, generatedId);
  assert.equal(state.current.answer, null);
  assert.equal(state.current.hinted, undefined);
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(flow.validState(restored));
  assert.equal(restored.pilotQuestions[generatedId].draft.answer, draft.answer);
  assert.deepEqual(restored.pilotQuestions[generatedId].audit.evidence, audit.evidence);
  assert.equal(flow.preparePilotRetest(state, item, generatedId, draft, request, audit), false);
  restored.pilotQuestions[generatedId].audit.evidence = ['后来，作业纸没有被吹走。'];
  assert.equal(flow.validState(restored), false);
  pilot.restore();
});
