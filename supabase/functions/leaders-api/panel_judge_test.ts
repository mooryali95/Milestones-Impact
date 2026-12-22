// لجنة التحكيم (التصور 2026-12-06، المرحلة الثالثة): تجربة المحكّم ومركز الإشعارات.
// العزل: حمولة المحكّم قبل التسليم وبعده بلا درجات الزملاء ولا المتوسط ولا التباين ولا مسودة الرئيس. الصفحات بلا سقف.
// التسليم مسار مستقل لا يمس قرار الوثيقة، والإشعار عنصر واحد لكل إسناد يُحدَّث في مكانه، والملخص للرئيس وحده بعد الإغلاق.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const J = await import('./panel-judge.js');
const JT = await import('./panel-judge.ts');
const PN = await import('./panel.ts');
const { participantSafe } = await import('./panel.js');
const { latestScored } = await import('./capstone-journey.js');
const { assessmentRow } = await import('./capstone-assessments.js');
const { panelInboxSrc } = await import('./panel-admin.js');
const { RUBRIC } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(990001), C = U(990010), V1 = U(990020), PR = U(990030), E1 = U(990040), E2 = U(990041), E3 = U(990042);
const D = 86400000;
const NOW = Date.parse('2026-12-06T00:00:00Z');
const PEER_KEYS = ['score', 'scores', 'spread', 'aggregate', 'mean', 'per_criterion', 'peers', 'summary_text', 'confidence', 'n'];

Deno.test('judgeItem: حقول مسماة وحدها، بلا شيء من الزملاء ولو مُرّر الصف كاملًا', () => {
  const a = { id: 'a1', participant_id: P, version_id: V1, cohort_id: C, status: 'assigned', due_date: new Date(NOW + 2 * D).toISOString(), opened_at: null,
    no_conflict_at: null, settings_snapshot: { per_initiative: 2 }, assessment_id: null, scores: { x: 4 }, spread: 30, meta: { summary: 'سر' } };
  const v: Row = J.judgeItem(a, { name: 'قائد', now: NOW, closed: false });
  for (const k of PEER_KEYS) assert(!(k in v), k);
  assertEquals([v.state, v.due_soon, v.overdue, v.my_score], ['open', true, false, null]);
  const s: Row = J.judgeItem({ ...a, status: 'submitted' }, { own: { score: 75 }, now: NOW, closed: true, chair: true });
  assertEquals([s.state, s.my_score, s.summary_needed], ['submitted', 75, true]);
  assertEquals(J.judgeItem({ ...a, status: 'released', release_reason: 'conflict' }, {}).release_reason, 'conflict');
});

Deno.test('رأس التقدم والترشيح والصفحات بلا سقف، والترتيب بالاستحقاق', () => {
  const items = Array.from({ length: 45 }, (_, i) => J.judgeItem({ id: `a${String(i).padStart(2, '0')}`, cohort_id: i % 2 ? 'c1' : 'c2', status: i < 7 ? 'submitted' : i === 44 ? 'released' : 'assigned',
    due_date: new Date(NOW + (i % 10) * D - D).toISOString() }, { now: NOW }));
  const pl = J.progressLine(items);
  assertEquals([pl.done, pl.total], [7, 44]);
  assertEquals(pl.open, items.filter((i) => i.state === 'open').length);
  assert(pl.text.startsWith('سلّمت 7 من 44'));
  const p1 = J.pageItems(items, {});
  assertEquals([p1.items.length, p1.pages, p1.total], [20, 3, 45]);
  assertEquals(J.pageItems(items, { page: 3 }).items.length, 5);
  assertEquals(J.pageItems(items, { page: 99 }).page, 3);
  const dues = p1.items.map((x: Row) => Date.parse(x.due_date));
  assertEquals(dues, [...dues].sort((a, b) => a - b));
  assert(J.pageItems(items, { cohort: 'c1' }).items.every((x: Row) => x.cohort_id === 'c1'));
  assert(items.every((x: Row) => !('org' in x) && !('participant_id' in x)), 'لا جهة ولا معرّف مشارك عند المحكّم');
  assert(J.pageItems(items, { status: 'submitted', size: 100 }).items.every((x: Row) => x.state === 'submitted'));
  assert(J.pageItems(items, { due: 'late', size: 100 }).items.every((x: Row) => x.overdue));
});

Deno.test('بطاقة الدعوة وانتقالات العضوية', () => {
  const s = { enabled: true, seats: 2, per_initiative: 2, review_days: 7, call_closes_at: '2026-12-12T00:00:00Z', brief_note: 'ملاحظة' };
  const m = [{ expert_id: 'x', status: 'accepted' }];
  const c: Row = J.callCard(s, m, { id: C, name: 'الدفعة' }, 8, 'me', NOW);
  assertEquals([c.state, c.seats_left, c.load, c.can.volunteer, c.brief_note], ['open', 1, 8, true, null]);
  assert(c.line.includes('بقي 1 من 2 مقاعد') && c.line.includes('تُغلق 2026-12-12'));
  const full: Row = J.callCard(s, [...m, { expert_id: 'y', status: 'accepted' }, { expert_id: 'me', status: 'volunteered' }], { id: C, name: 'د' }, 8, 'me', NOW);
  assertEquals([full.state, full.waiting, full.can.withdraw, full.brief_note], ['full', true, true, 'ملاحظة']);
  assertEquals(J.volunteerMove('volunteer', null, 'open'), 'volunteered');
  assertEquals(J.volunteerMove('volunteer', null, 'closed'), null);
  assertEquals(J.volunteerMove('accept_invite', 'invited', 'closed'), 'accepted');
  assertEquals(J.volunteerMove('withdraw', 'accepted', 'open'), null);
  assertEquals(J.volunteerMove('decline', 'accepted', 'open'), 'declined');
  assert('error' in J.cleanSummary('قصير'));
  assertEquals(J.noteOf('assigned', { name: 'سارة' })?.action, true);
  assertEquals(J.noteOf('submitted', {})?.resolve, true);
});

Deno.test('المشارك يرى ملخص الرئيس مع النتيجة المنشورة وحدها، والمحكّم الفرد ليس الدرجة الحالية ولا المراجع الأول', () => {
  const close = { kind: 'panel', decision: 'panel_close', version_id: V1, scores: { a: 3 }, author: 'sys', meta: { provisional_until: null }, created_at: '2026-12-02' };
  const sum = { kind: 'panel', decision: 'panel_summary', version_id: V1, note: 'ملخص', author: 'chair@x', author_role: 'panel', created_at: '2026-12-03' };
  const judge = { kind: 'expert', decision: 'accept', author_role: 'panel', scores: { a: 4 }, author: 'j@x', created_at: '2026-12-04' };
  const safe = participantSafe([close, sum, judge], NOW);
  assertEquals(safe.map((r: Row) => r.decision), ['panel_close', 'panel_summary']);
  assert(safe.every((r: Row) => !('author' in r)));
  assertEquals(participantSafe([sum, judge], NOW).length, 0);
  assertEquals(latestScored([judge]), null);
  const row = assessmentRow({ participantId: P, versionId: V1, kind: 'panel', decision: 'panel_summary', note: 'نص', rubric: [], scale: 'x', by: 'c@x', as: 'panel' });
  assertEquals([row.kind, row.decision, row.note], ['panel', 'panel_summary', 'نص']);
  const out = panelInboxSrc({ members: [], assignments: [], capstones: {}, names: {}, experts: {}, cohorts: {}, now: NOW,
    closes: [{ ...close, participant_id: P, created_at: new Date(NOW - 5 * D).toISOString() }, { ...sum, participant_id: P }] });
  assertEquals(out.panel_no_summary.length, 0);
});

// ── القاعدة في الذاكرة: من الترشح إلى الملخص ──
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const expert = (id: string, email: string) => ({ id, email, full_name: email, status: 'active', roles: ['advisor'] });
function world() {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, doc_options: {} }],
    cohorts: [{ id: C, name: 'الدفعة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {}, final_eval: null }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active' }], cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { sections: [] }, created_at: '2026-11-01T00:00:00Z' }],
    capstone_assessments: [], organizations: [], participant_notifications: [],
    experts: [expert(E1, 'j1@example.sa'), expert(E2, 'j2@example.sa'), expert(E3, 'j3@example.sa')],
    cohort_experts: [{ cohort_id: C, expert_id: E1 }, { cohort_id: C, expert_id: E2 }, { cohort_id: C, expert_id: E3 }],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    cohort_panels: [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2 }],
    panel_members: [], panel_assignments: [],
  };
  installFake(tables);
  return tables;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const ex = (id: string, n: number) => ({ id, email: `j${n}@example.sa` });

Deno.test('دورة المحكّم: تطوع، إسناد بإشعار واحد، لا تسريب قبل التسليم، التسليم لا يمس الوثيقة، والملخص للرئيس وحده', async () => {
  const t = world();
  const before = structuredClone(t.capstones);
  const calls: Row = await JT.xpPanelCalls(ex(E1, 1));
  assertEquals([calls.calls.length, calls.calls[0].can.volunteer], [1, true]);
  await quiet(() => JT.xpPanelVolunteer(ex(E1, 1), { cohort_id: C, op: 'volunteer' }));
  assertEquals(t.panel_members.find((m) => m.expert_id === E1)?.status, 'volunteered');
  await quiet(() => PN.setMemberStatus('admin@x', 'admin', C, E1, 'accepted'));
  await quiet(() => PN.setMemberStatus('admin@x', 'admin', C, E2, 'accepted'));
  await JT.xpPanelBriefAck(ex(E1, 1), { cohort_id: C });
  assert(t.panel_members.find((m) => m.expert_id === E1)?.brief_ack_at);
  for (const e of [E1, E2]) await quiet(() => PN.assign('admin@x', { participantId: P, versionId: V1, cohortId: C, expertId: e }));
  const notes = () => t.participant_notifications.filter((n) => n.category === 'panel' && String(n.ref).startsWith('panel:a:'));
  assertEquals(notes().length, 2);
  const a1 = t.panel_assignments.find((a) => a.expert_id === E1)!;
  // E3 ليس مسندًا إليه: لا يفتح ولا يسلّم بند غيره
  await assertRejects(() => JT.xpPanelSubmit(ex(E3, 3), { id: a1.id, scores: ALL(3) }));
  // بلا إقرار عدم التضارب لا تسليم
  await assertRejects(() => JT.xpPanelSubmit(ex(E1, 1), { id: a1.id, scores: ALL(3) }));
  a1.no_conflict_at = new Date().toISOString();
  const r: Row = await quiet(() => JT.xpPanelSubmit(ex(E1, 1), { id: a1.id, scores: ALL(3), note: 'ملاحظة' }));
  assert(r.success);
  assertEquals(t.capstones, before);
  // E2 قبل تسليمه: حمولته بلا شيء من تقييم E1
  const items: Row = await quiet(() => JT.xpPanelItems(ex(E2, 2), {}));
  const body = JSON.stringify(items);
  for (const k of ['"spread"', '"per_criterion"', '"aggregate"', '"confidence"', 'j1@example.sa', 'ملاحظة']) assert(!body.includes(k), k);
  assertEquals(items.items[0].my_score, null);
  // E1 يرى درجته هو، والإشعار نفسه حُدّث في مكانه
  const mineItems: Row = await quiet(() => JT.xpPanelItems(ex(E1, 1), {}));
  assertEquals(mineItems.items[0].state, 'submitted');
  assertEquals(notes().length, 2);
  assert(notes().find((n) => n.expert_id === E1)?.resolved_at);
  // الملخص قبل الإغلاق مرفوض
  await assertRejects(() => JT.xpPanelSummary(ex(E1, 1), { version_id: V1, text: 'ملخص اللجنة للمشارك بما يكفي من الطول' }));
  const a2 = t.panel_assignments.find((a) => a.expert_id === E2)!;
  a2.no_conflict_at = new Date().toISOString();
  // إقرار الموجز يسبق التسليم: E2 لم يقر بعد فيُرفض تسليمه بسببه، ولا يُكتب صف
  const rows0 = t.capstone_assessments.length;
  const e = await assertRejects(() => JT.xpPanelSubmit(ex(E2, 2), { id: a2.id, scores: ALL(4) })) as any;
  assertEquals([e.code, t.capstone_assessments.length], ['brief_ack', rows0]);
  await JT.xpPanelBriefAck(ex(E2, 2), { cohort_id: C });
  await quiet(() => JT.xpPanelSubmit(ex(E2, 2), { id: a2.id, scores: ALL(4) }));
  assertEquals(t.capstone_assessments.filter((x) => x.kind === 'panel' && x.decision === 'panel_close').length, 1);
  assertEquals(t.capstones, before);
  // الرئيس: أقدم المقبولين (E1). غيره مرفوض، وهو يحفظ مرة ويُغلق عنصره
  await assertRejects(() => JT.xpPanelSummary(ex(E2, 2), { version_id: V1, text: 'ملخص اللجنة للمشارك بما يكفي من الطول' }));
  const chair: Row = await quiet(() => JT.xpPanelItems(ex(E1, 1), {}));
  assertEquals(chair.summaries.length, 1);
  await quiet(() => JT.xpPanelSummary(ex(E1, 1), { version_id: V1, text: 'ملخص اللجنة للمشارك بما يكفي من الطول' }));
  assertEquals(t.capstone_assessments.filter((x) => x.decision === 'panel_summary').length, 1);
  assertEquals(((await quiet(() => JT.xpPanelItems(ex(E1, 1), {}))) as Row).summaries.length, 0);
});

Deno.test('الإعادة بسبب المحكّم وحده (لا أستطيع/تضارب)، ومرة واحدة', async () => {
  const t = world();
  await quiet(() => PN.setMemberStatus('admin@x', 'admin', C, E1, 'accepted'));
  await quiet(() => PN.assign('admin@x', { participantId: P, versionId: V1, cohortId: C, expertId: E1 }));
  const a = t.panel_assignments[0];
  await assertRejects(() => JT.xpPanelRelease(ex(E1, 1), { id: a.id, reason: 'admin' }));
  await quiet(() => JT.xpPanelRelease(ex(E1, 1), { id: a.id, reason: 'conflict' }));
  assertEquals([a.status, a.release_reason], ['released', 'conflict']);
  await assertRejects(() => quiet(() => JT.xpPanelRelease(ex(E1, 1), { id: a.id, reason: 'cannot' })));
});
