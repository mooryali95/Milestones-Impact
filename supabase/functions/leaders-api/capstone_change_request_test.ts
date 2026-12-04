// طلب التعديل (الوثيقة الحية، المرحلة الثانية، قرار المالك 2026-12-03): القرار الثالث في لوحة القرار، بنطاق وسبب وموعد
// وحالة ومصدر. إعادة بالمسار القائم نفسه وجولاتها من max_revisions، وما خارج نطاقه مقفل، ويُغلق بنسخة التسليم. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const PT = await import('./participant.ts');
const CR = await import('./capstone-change-request.js');
const { journeyItems, MILESTONE_AR } = await import('./capstone-journey.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), C = U(970010), V1 = U(970020), PR = U(970030), M1 = U(970041), M2 = U(970042);
const admin = { email: 'a@example.sa', role: 'admin' } as any;
const adv = { email: 'adv@example.sa', id: U(970050) } as any;
const p = { id: P, full_name: 'قائد', email: 'cr1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null };
const TODAY = new Date().toISOString().slice(0, 10);
const DUE = CR.addDays(TODAY, 14);
const field = (key: string) => ({ key, type: 'textarea', label: key, required: true });

function world(o: { cap?: Row; settings?: Row; extra?: Record<string, Row[]>; fail?: ((t: string, op: any) => any) | null } = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ ...p }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, sponsor_status: null, doc_options: {}, ...(o.cap || {}) }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, is_default: true, capstone_settings: { change_requests: true, ...(o.settings || {}) } }],
    learning_models: [
      { id: M1, key: 'raid', dimension: 'milestone', sort: 1, title_ar: 'المخاطر', min_level: 'beginner', points: 10, active: true, fields: [field('risk')], scopes: null, capstone_sort: 60 },
      { id: M2, key: 'benefits', dimension: 'impact', sort: 2, title_ar: 'المنافع', min_level: 'beginner', points: 10, active: true, fields: [field('benefit')], scopes: null, capstone_sort: 50 },
    ],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], final_evaluations: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { summary: '', sections: [] }, fingerprint: 'X' }],
    capstone_assessments: [], capstone_change_requests: [],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    ...(o.extra || {}),
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    ...(o.fail ? { fail: o.fail } : {}),
  });
  return tables;
}
const request = (over: Row = {}) => ({ participant_id: P, decision: 'request', note: 'وضّح مالك كل خطر', scope: 'chapters', chapters: ['raid'], due_date: DUE,
  chapter_notes: { raid: 'لكل خطر عالٍ مالك', benefits: 'خارج النطاق فلا تُحفظ' }, ...over });

Deno.test('المنطق الخالص: النطاق والفصول والموعد، والفصول المفتوحة، والتأخر، وعرض المشارك بلا معرّف ولا صاحب فعل', () => {
  const keys = ['raid', 'benefits'];
  assertEquals(CR.cleanChangeRequest({ scope: 'chapters', chapters: ['raid', 'raid'], due_date: DUE, chapter_notes: { raid: ' س ', benefits: 'ص' } }, keys, TODAY),
    { scope: 'chapters', chapters: ['raid'], due_date: DUE, notes: { raid: 'س' } });
  assertEquals(CR.cleanChangeRequest({ scope: 'whole', chapters: ['raid'], due_date: DUE, chapter_notes: { benefits: 'ص' } }, keys, TODAY).chapters, []);
  assertThrows(() => CR.cleanChangeRequest({ scope: 'chapters', chapters: [], due_date: DUE }, keys, TODAY), Error, CR.CHANGE_REQUEST_AR.chaptersRequired);
  assertThrows(() => CR.cleanChangeRequest({ scope: 'chapters', chapters: ['nope'], due_date: DUE }, keys, TODAY), Error, CR.CHANGE_REQUEST_AR.unknownChapter);
  assertThrows(() => CR.cleanChangeRequest({ scope: 'whole', due_date: TODAY }, keys, TODAY), Error, 'موعدًا');
  assertThrows(() => CR.cleanChangeRequest({ scope: 'whole', due_date: CR.addDays(TODAY, CR.DUE_MAX_DAYS + 1) }, keys, TODAY), Error, 'موعدًا');
  assertThrows(() => CR.cleanChangeRequest({ scope: 'maybe', due_date: DUE }, keys, TODAY));
  const open = { id: 'r1', status: 'open', scope: 'chapters', chapters: ['raid'], due_date: '2026-01-01', notes: { raid: 'ن' }, reason: 'س', created_by: 'adv@x' };
  assertEquals(CR.openChapters(open), ['raid']);
  assert(CR.chapterOpen(open, 'raid') && !CR.chapterOpen(open, 'benefits'));
  assert(CR.chapterOpen({ ...open, scope: 'whole' }, 'benefits') && CR.chapterOpen(null, 'benefits') && CR.chapterOpen({ ...open, status: 'closed' }, 'benefits'));
  assert(CR.overdue(open, '2026-01-02') && !CR.overdue(open, '2026-01-01') && !CR.overdue({ ...open, status: 'closed' }, '2027-01-01'));
  const v = CR.changeRequestView(open, [{ key: 'raid', title: 'المخاطر' }], '2026-01-02');
  assertEquals(v, { scope: 'chapters', reason: 'س', due_date: '2026-01-01', overdue: true, chapters: [{ key: 'raid', title: 'المخاطر', note: 'ن' }] });
  assertEquals((CR.changeRequestView(open, [], '2026-01-02', 'staff') as any).by, 'adv@x');
  assertEquals(CR.dueLineAr('١ يناير'), 'مطلوب تعديله قبل ١ يناير');
  for (const s of Object.values(CR.CHANGE_REQUEST_AR)) assert(!/[–—]| - /.test(s as string), `بلا شرطات: ${s}`);
});

Deno.test('غير مفعّل في البرنامج (الافتراض): يُرد ولا يتغير شيء، والإعادة كما كانت', async () => {
  const t = world({ settings: { change_requests: false } });
  await assertRejects(() => withNet(() => X.adminReview(admin, request())), Error, CR.CHANGE_REQUEST_AR.disabled);
  assertEquals([t.capstones[0].status, t.capstone_change_requests.length, t.capstone_assessments.length], ['submitted', 0, 0]);
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'return', note: 'حسّن' }));
  assertEquals([t.capstones[0].status, t.capstones[0].revisions, t.capstone_change_requests.length], ['returned', 1, 0]);
});

Deno.test('طلب الخبير: إعادة بالمسار نفسه ومحسوبة من الجولات، وطلب مفتوح بنطاقه وموعده ومصدره مربوط بنسخة الإرسال', async () => {
  const t = world();
  await assertRejects(() => withNet(() => X.adminReview(adv, request({ chapters: ['nope'] }), 'system', 'advisor')), Error, CR.CHANGE_REQUEST_AR.unknownChapter);
  await assertRejects(() => withNet(() => X.adminReview(adv, request({ note: ' ' }), 'system', 'advisor')), Error, CR.CHANGE_REQUEST_AR.reasonRequired);
  assertEquals(t.capstones[0].status, 'submitted', 'لا كتابة قبل التحقق');
  await withNet(() => X.adminReview(adv, request(), 'system', 'advisor'));
  const c = t.capstones[0];
  assertEquals([c.status, c.revisions, c.review_note], ['returned', 1, 'وضّح مالك كل خطر']);
  const r = t.capstone_change_requests[0];
  assertEquals([r.status, r.scope, r.chapters, r.due_date, r.source, r.version_id, r.reason, r.created_by], ['open', 'chapters', ['raid'], DUE, 'expert', V1, 'وضّح مالك كل خطر', 'adv@example.sa']);
  assertEquals(r.notes, { raid: 'لكل خطر عالٍ مالك' });
  assertEquals(t.capstone_assessments.map((a) => a.decision), ['request']);
  const au = t.audit_log.find((x) => x.action === 'capstone.return');
  assert(au && JSON.stringify(au).includes(DUE) && JSON.stringify(au).includes(r.id), 'النطاق والموعد ومعرّف الطلب في التدقيق');
  // ما يراه المشارك: «مطلوب تعديله قبل» بفصوله وملاحظاتها، وما خارجه مقفل
  const e = await PT.capstoneEdit(p);
  assertEquals([e.status, e.request?.id], ['returned', r.id]);
  assert(CR.chapterOpen(e.request, 'raid') && !CR.chapterOpen(e.request, 'benefits'));
});

Deno.test('طلب الإدارة مصدره admin، والطلب الأحدث يلغي المفتوح السابق', async () => {
  const t = world({ extra: { capstone_change_requests: [{ id: U(1), participant_id: P, status: 'open', scope: 'whole', chapters: [], notes: {}, reason: 'قديم', due_date: DUE, source: 'expert', created_at: '2026-11-01T00:00:00Z' }] } });
  await withNet(() => X.adminReview(admin, request({ scope: 'whole', chapters: [] })));
  assertEquals(t.capstone_change_requests.map((r) => [r.status, r.source]), [['cancelled', 'expert'], ['open', 'admin']]);
  assert(t.capstone_change_requests[0].closed_at, 'الإلغاء بتاريخه');
});

Deno.test('الجولات من max_revisions نفسها: بعد الاستنفاد يُرد الطلب كالإعادة', async () => {
  const t = world({ cap: { revisions: 1 }, settings: { max_revisions: 1 } });
  await assertRejects(() => withNet(() => X.adminReview(admin, request())), Error, 'استُنفد');
  assertEquals([t.capstones[0].status, t.capstone_change_requests.length], ['submitted', 0]);
});

Deno.test('قبل الترحيل: الطلب يمضي إعادةً كاملة بتنبيه للمراجع، وسجلها «إعادة»، وبلا قيد على المشارك', async () => {
  const t = world({ fail: (table) => (table === 'capstone_change_requests' ? { code: 'PGRST205', message: 'relation capstone_change_requests not found' } : null) });
  const r: any = await withNet(() => X.adminReview(admin, request()));
  assertEquals(r.warning, CR.CHANGE_REQUEST_AR.saveFailed);
  assertEquals(t.capstones[0].status, 'returned');
  assertEquals(t.capstone_assessments.map((a) => a.decision), ['return']);
  assertEquals((await PT.capstoneEdit(p)).request, null);
});

Deno.test('الإغلاق بنسخة التسليم، وفي المسيرة «طُلب تعديل» ثم «إغلاق طلب التعديل»', async () => {
  const t = world({ cap: { status: 'returned' }, extra: { capstone_change_requests: [{ id: U(2), participant_id: P, status: 'open', scope: 'chapters', chapters: ['raid'], notes: {}, reason: 'س', due_date: DUE, source: 'expert', created_at: '2026-11-02T00:00:00Z' }] } });
  const V2 = U(970021);
  t.capstone_versions.push({ id: V2, participant_id: P, version: 2, kind: 'submit', snapshot: { summary: '', sections: [] }, created_at: '2026-11-05T00:00:00Z' });
  assertEquals(await X.closeChangeRequest(P, V2, p.email), U(2));
  const r = t.capstone_change_requests[0];
  assertEquals([r.status, r.close_version_id, r.closed_by], ['closed', V2, p.email]);
  assertEquals(await X.closeChangeRequest(P, V2, p.email), null, 'لا طلب مفتوح بعده');
  assertEquals((await PT.capstoneEdit(p)).request, null);
  const items = journeyItems({ versions: [{ id: V1, version: 1, kind: 'submit', created_at: '2026-11-01T00:00:00Z' }, { id: V2, version: 2, kind: 'submit', created_at: '2026-11-05T00:00:00Z' }],
    assessments: [{ id: 'a', kind: 'expert', decision: 'request', version_id: V1, created_at: '2026-11-02T00:00:00Z' }], requests: [r] });
  assertEquals(items.map((x: Row) => x.label), [MILESTONE_AR.submit, MILESTONE_AR.request, MILESTONE_AR.request_closed]);
  assert(!items.some((x: Row) => 'version' in x || 'id' in x), 'بلا أرقام نسخ للمشارك');
});

Deno.test('المشارك: الفصل خارج النطاق لا يُحفظ ويُعرض مقفلًا بسببه، والفصل المطلوب يُحفظ', async () => {
  const t = world({ cap: { status: 'returned' }, extra: { capstone_change_requests: [{ id: U(3), participant_id: P, status: 'open', scope: 'chapters', chapters: ['raid'], notes: {}, reason: 'س', due_date: DUE, source: 'expert', created_at: '2026-11-02T00:00:00Z' }] } });
  await assertRejects(() => PT.modelSave(p, { id: M2, answers: { benefit: 'منفعة' } }), Error, CR.CHANGE_REQUEST_AR.outside);
  const g: any = await PT.modelGet(p, { id: M2 });
  assertEquals([g.capstone.locked, g.capstone.outside, g.capstone.outside_ar], [true, true, CR.CHANGE_REQUEST_AR.outside]);
  const ok: any = await PT.modelSave(p, { id: M1, answers: { risk: 'خطر بمالكه' } });
  assert(ok.success);
  assertEquals((await PT.modelGet(p, { id: M1 }) as any).capstone.locked, false);
  assertEquals(t.model_submissions.map((s) => s.model_id), [M1]);
});

Deno.test('المشارك: الملخص خارج طلب بفصول لا يُحفظ، ويُحفظ إن شمله الطلب أو كان الطلب للوثيقة كلها', async () => {
  const req = (o: Row) => ({ capstone_change_requests: [{ id: U(4), participant_id: P, status: 'open', scope: 'chapters', chapters: ['raid'], notes: {}, reason: 'س', due_date: DUE, source: 'expert', created_at: '2026-11-02T00:00:00Z', ...o }] });
  let t = world({ cap: { status: 'returned', summary_ar: 'قديم' }, extra: req({}) });
  await assertRejects(() => X.saveSummary(p, { summary: 'جديد' }), Error, CR.CHANGE_REQUEST_AR.summaryOutside);
  assertEquals(t.capstones[0].summary_ar, 'قديم');
  t = world({ cap: { status: 'returned' }, extra: req({ chapters: ['raid', CR.SUMMARY_CHAPTER.key] }) });
  assert((await X.saveSummary(p, { summary: 'جديد' }) as any).success);
  assertEquals(t.capstones[0].summary_ar, 'جديد');
  t = world({ cap: { status: 'returned' }, extra: req({ scope: 'whole', chapters: [] }) });
  assert((await X.saveSummary(p, { summary: 'كلها' }) as any).success);
  // الملخص من فصول الطلب التي يُختار منها، والطلب يقبله
  assertEquals(CR.cleanChangeRequest({ scope: 'chapters', chapters: ['summary'], due_date: DUE }, ['raid', 'summary'], TODAY).chapters, ['summary']);
});

Deno.test('تعذّر قراءة الطلب: الحفظ يُرد ولا يفتح الوثيقة كلها، والقراءة للعرض تمضي، وغياب الجدول قبل الترحيل لا قيد', async () => {
  const busy = (table: string) => (table === 'capstone_change_requests' ? { code: '57014', message: 'canceling statement due to statement timeout' } : null);
  let t = world({ cap: { status: 'returned' }, fail: busy });
  await assertRejects(() => PT.modelSave(p, { id: M2, answers: { benefit: 'منفعة' } }), Error, CR.CHANGE_REQUEST_AR.busy);
  await assertRejects(() => X.saveSummary(p, { summary: 'جديد' }), Error, CR.CHANGE_REQUEST_AR.busy);
  assertEquals(t.model_submissions.length, 0);
  assertEquals((await PT.capstoneEdit(p)).request, null, 'القراءة للعرض متسامحة');
  t = world({ cap: { status: 'returned' }, fail: (table) => (table === 'capstone_change_requests' ? { code: '42P01', message: 'missing' } : null) });
  assert((await PT.modelSave(p, { id: M2, answers: { benefit: 'منفعة' } }) as any).success);
  assertEquals(t.model_submissions.length, 1);
});
