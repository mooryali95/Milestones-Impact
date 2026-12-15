// ملف الرحلة الموحد، المرحلة 5: نطاق السجل و«من اعتمد» لكل جمهور (journey-scope.js) من مصدر واحد، وبوابات المنسق قائمة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { journeyLedger } from './journey-ledger.js';
import { staffDirectory } from './journey-who.js';
import { scopeJourney, scopeLedger } from './journey-scope.js';
const C = await import('./coordinator.ts');

const PID = '00000000-0000-4000-8000-000000880001';
const people = staffDirectory({
  admins: [{ email: 'admin@x.sa', name: 'نورة المدير', role_id: 'r' }], roles: [{ id: 'r', name_ar: 'مدير البرنامج' }],
  experts: [{ email: 'coach@x.sa', full_name: 'خالد الخبير', roles: ['advisor'] }, { email: 'mentor@x.sa', full_name: 'سلمان المرشد', roles: ['mentor'] }],
});
const journey = [{ key: 'training', title_ar: 'التدريب', items: [{ id: 'q1', title_ar: 'بند' }] }, { key: 'ojt', title_ar: 'التوجيه', items: [] }];
const L: any[] = journeyLedger({
  participantId: PID, people, journey,
  capItems: [
    { card_item: true, key: 'card_returned', at: '2026-11-01T08:00:00Z', by: 'coach@x.sa', reason: 'حسّن الهدف' },
    { decision_item: true, key: 'approve', at: '2026-11-05T08:00:00Z', by: 'coach@x.sa', reason: 'سبب الاعتماد الداخلي' },
    { decision_item: true, key: 'return', at: '2026-11-03T08:00:00Z', by: 'admin@x.sa', reason: 'أعد الميزانية' },
  ],
  submissions: [{ id: 's1', status: 'reviewed', submitted_at: '2026-11-02T08:00:00Z', learning_models: { key: 'm', title_ar: 'نموذج' } }],
  reviews: [{ entity_id: 's1', actor: 'mentor@x.sa', actor_type: 'expert', after: { status: 'reviewed' }, created_at: '2026-11-04T08:00:00Z' }],
  reqs: [{ requirement_id: 'q1', status: 'returned', note: 'ناقص التوقيع', reviewed_by: 'admin@x.sa', reviewed_at: '2026-11-06T08:00:00Z' }],
  overrides: [{ stage_key: 'ojt', action: 'skip', note: 'سبب-التدخل', by_email: 'mentor@x.sa', created_at: '2026-11-07T08:00:00Z' }],
});
const STAFF = ['نورة', 'خالد', 'سلمان'];
const flat = (x: any) => JSON.stringify(x);

Deno.test('الإدارة: الناتج كما كان (أسماء وصفات وملاحظات) بلا فاعل خام ولا بريد', () => {
  const a: any[] = scopeLedger(L, 'admin');
  assertEquals(a.length, L.length);
  assertEquals(a.find((e: any) => e.kind === 'override_skip').who, { name: 'سلمان المرشد', role: 'مرشد' });
  assertEquals(a.find((e: any) => e.kind === 'override_skip').note, 'سبب-التدخل');
  assert(!flat(a).includes('@') && !flat(a).includes('"by":') && !flat(a).includes('"kind":"admin"'));
});

Deno.test('الخبير: اسمه هو وصفة غيره، وملاحظات الإعادة دون سبب التدخّل، وأبواب نطاقه', () => {
  const adv: any[] = scopeLedger(L, 'expert', { viewerEmail: 'Coach@x.sa', advisor: true, docSees: true });
  assertEquals(adv.length, L.length);
  assertEquals(adv.find((e: any) => e.kind === 'returned' && e.domain === 'card').who, { name: 'خالد الخبير', role: 'مستشار' });
  assertEquals(adv.find((e: any) => e.kind === 'req_returned').who, { name: 'الإدارة', role: null });
  assertEquals(adv.find((e: any) => e.kind === 'req_returned').note, 'ناقص التوقيع');
  assertEquals(adv.find((e: any) => e.kind === 'return').note, 'أعد الميزانية');
  assertEquals(adv.find((e: any) => e.kind === 'override_skip').note, null);
  assertEquals(adv.find((e: any) => e.kind === 'override_skip').who, { name: 'مرشد', role: null });
  const s = flat(adv);
  assert(!s.includes('@') && !s.includes('سبب-التدخل') && !s.includes('نورة') && !s.includes('سلمان') && !s.includes('"by":'));
  // المسند بلا رؤية المبادرة: المراحل والمعالم، وما راجعه هو من كتاب القائد
  const asg: any[] = scopeLedger(L, 'expert', { viewerEmail: 'mentor@x.sa', advisor: false, docSees: false });
  assert(asg.every((e: any) => ['stage', 'milestone', 'book'].includes(e.domain)));
  assertEquals(asg.filter((e: any) => e.domain === 'book').map((e: any) => e.kind), ['reviewed']);
  assertEquals(asg.find((e: any) => e.domain === 'book').who, { name: 'سلمان المرشد', role: 'مرشد' });
  assert(!flat(asg).includes('خالد') && !flat(asg).includes('@'));
});

Deno.test('المنسق: صفة بلا اسم ولا ملاحظة ولا رابط، والمبادرة بإذنها ومفتاح الرؤية', () => {
  const all = scopeLedger(L, 'coord', { perms: { list: true, activity: true, initiatives: true }, vis: {} });
  assertEquals(all.length, L.length);
  for (const e of all) assertEquals(Object.keys(e).sort(), ['at', 'domain', 'kind', 'text', 'who']);
  const s = flat(all);
  assert(!s.includes('@') && !STAFF.some((n) => s.includes(n)) && !s.includes('سبب') && !s.includes('ناقص التوقيع') && !s.includes('حسّن'));
  // بلا «المبادرات»: الوثيقة المعتمدة وحدها من أبواب المبادرة
  // والاعتماد السابق لوثيقة أُعيدت أو استُبدلت لا يظهر
  const was = scopeLedger(L, 'coord', { perms: { list: true, activity: true }, vis: {} });
  assert(was.every((e: any) => e.domain === 'stage' || e.domain === 'milestone'));
  const noIni = scopeLedger(L, 'coord', { perms: { list: true, activity: true }, vis: {}, docApprovedNow: true });
  assertEquals(noIni.filter((e: any) => ['card', 'doc', 'book'].includes(e.domain)).map((e: any) => e.kind), ['approve']);
  // مفتاح الرؤية مغلق: لا شيء من المبادرة ولو بالإذن
  const off = scopeLedger(L, 'coord', { perms: { list: true, activity: true, initiatives: true }, vis: { coord_initiatives: false } });
  assert(off.every((e: any) => e.domain === 'stage' || e.domain === 'milestone'));
});

Deno.test('scopeJourney: الخبير بالصفة لغيره بلا سبب، والمنسق بلا حقول المراجِع', () => {
  const ann = [{ key: 'ojt', override: 'skip', items: [{ id: 'q1', auto: true, note: 'سبب آلي', reviewed: { name: 'نورة', role: 'مدير', kind: 'admin', by: 'admin@x.sa', at: 't', status: 'done' } }],
    override_by: { name: 'خالد', role: 'مستشار', kind: 'expert', by: 'coach@x.sa', at: 't', note: 'سبب-التدخل', action: 'skip' } }];
  const xp: any = scopeJourney(ann, 'expert', { viewerEmail: 'coach@x.sa' });
  assertEquals(xp[0].override_by, { name: 'خالد', role: 'مستشار', at: 't', note: null, action: 'skip' });
  assertEquals(xp[0].items[0].reviewed, { name: 'الإدارة', role: null, at: 't', status: 'done' });
  assertEquals(xp[0].items[0].note, null);
  const co = flat(scopeJourney(ann, 'coord'));
  assert(!co.includes('override_by') && !co.includes('reviewed') && !co.includes('@'));
  const ad: any = scopeJourney(ann, 'admin');
  assertEquals(ad[0].override_by.note, 'سبب-التدخل');
  assert(!flat(ad).includes('@'));
});

Deno.test('participantDetail مع طلب السجل: البوابات نفسها (إذن، جهة أخرى)', async () => {
  const f = installFake({ participants: [{ id: PID, organization_id: 'other-org', is_demo: false, is_test: false }] });
  try {
    await assertRejects(() => C.participantDetail({ organization_id: 'org', permissions: { list: true, activity: false, initiatives: true } }, { participant_id: PID, ledger: true }), Error, 'فريق البرنامج');
    await assertRejects(() => C.participantDetail({ organization_id: 'org', permissions: { list: true, activity: true, initiatives: true } }, { participant_id: PID, ledger: true }), Error, 'ليس من جهتك');
  } finally { f.restore?.(); }
});

Deno.test('الخبير المسند: مفاتيح رؤية الدفعة (المستويات والنماذج) تحجب المعالم والكتاب، ولا رابط', () => {
  const ctx = { viewerEmail: 'mentor@x.sa', advisor: false, docSees: false };
  const lv: any[] = scopeLedger(L, 'expert', { ...ctx, levels: false });
  assert(!lv.some((e: any) => e.domain === 'milestone'));
  const wk: any[] = scopeLedger(L, 'expert', { ...ctx, work: false });
  assert(!wk.some((e: any) => e.domain === 'book'));
  assert(scopeLedger(L, 'expert', { ...ctx, advisor: true, work: false }).every((e: any) => e.domain !== 'book'));
  assert(scopeLedger(L, 'expert', { ...ctx, advisor: true }).every((e: any) => !('link' in e)));
});

Deno.test('ملاحظة إعادة البند للخبير كما رآها المشارك وحدها، لا وسم البند الآلي، ولا سبب تدخّل للخبير ولا للمنسق', () => {
  const list = [
    { at: 't1', domain: 'stage', kind: 'req_returned', text: 'أعيد', who: { name: 'نورة', role: 'مدير', kind: 'admin', by: 'admin@x.sa' }, note: 'وسم-آلي', shown: null },
    { at: 't2', domain: 'stage', kind: 'override_skip', text: 'تجاوز', who: { name: 'خالد', role: 'مستشار', kind: 'expert', by: 'coach@x.sa' }, note: 'سبب-خاص' },
    { at: 't3', domain: 'doc', kind: 'approve', text: 'اعتمدت', who: { name: 'خالد', role: 'مستشار', kind: 'expert', by: 'coach@x.sa' }, note: 'سبب-القرار' },
  ];
  const xp: any[] = scopeLedger(list, 'expert', { viewerEmail: 'coach@x.sa', advisor: true, docSees: true });
  assertEquals(xp.find((e: any) => e.kind === 'req_returned').note, null);
  assert(!flat(xp).includes('وسم-آلي') && !flat(xp).includes('سبب-خاص') && !flat(xp).includes('"shown"'));
  const co = scopeLedger(list, 'coord', { perms: { list: true, initiatives: true }, vis: {} });
  assert(!flat(co).includes('سبب') && !flat(co).includes('وسم') && !flat(co).includes('نورة') && !flat(co).includes('خالد'));
  assert(!flat(scopeLedger(list, 'admin')).includes('"shown"'));
});
