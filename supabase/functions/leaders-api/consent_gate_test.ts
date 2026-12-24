// بوابة D18 على الخادم (الإصلاح 3): كانت الواجهة وحدها تعرض سطر الموافقة للمنسق والخبير، والخادم يجيب أفعال
// بيانات المشاركين لمن لم يوافق إن طلبها مباشرة. على الموجّه الحقيقي (index.ts) وقاعدة في الذاكرة (_fake_db.ts):
// قبل الموافقة يُرفض فعل البيانات بـconsent_needed، وأفعال عرض الموافقة وقبولها تمر، وبعدها يمر الفعل نفسه
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { hash, resetConsentSeen } = await import('./core.ts');

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
await import('./index.ts');

type Row = Record<string, any>;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const ORG = 'org-consent-1';
const COORD = 'coord-consent-1';
const XP = 'xp-consent-1';
const CTOKEN = 'coord-token-consent-0123456789';
const XTOKEN = 'xp-token-consent-0123456789';

async function world(opts: { consent?: Row[]; fail?: boolean; roles?: string[] } = {}) {
  resetConsentSeen();
  const tables: Record<string, Row[]> = {
    organizations: [{ id: ORG, name: 'جهة الاختبار', status: 'active' }],
    org_coordinators: [{ id: COORD, email: 'coord@org.test', full_name: 'منسق', organization_id: ORG, status: 'active', permissions: { list: true }, organizations: { id: ORG, name: 'جهة الاختبار', status: 'active' } }],
    coordinator_sessions: [{ id: 'cs1', coordinator_id: COORD, token_hash: await hash(CTOKEN), revoked_at: null, expires_at: iso(864e5) }],
    experts: [{ id: XP, email: 'xp@x.test', full_name: 'خبير', status: 'active', roles: opts.roles ?? ['coach'], committees: [] }],
    expert_sessions: [{ id: 'xs1', expert_id: XP, token_hash: await hash(XTOKEN), revoked_at: null, expires_at: iso(864e5) }],
    consent_events: opts.consent ?? [],
    participants: [], expert_requests: [], coaching_sessions: [], expert_ratings: [], cohorts: [], cohort_experts: [], cohort_groups: [],
    enrollments: [], placements: [], audit_log: [], app_settings: [], messages: [], mail_prefs: [], cohort_roles: [],
    participant_mail_prefs: [], programs: [{ id: 'prog-consent-1', is_default: true, name: 'برنامج' }],
    // رسالة عمل الخبير عن مشارك باسمه (كما يكتبها capstone.ts): صندوقه قبل الموافقة يكشف الاسم
    participant_notifications: [{ id: 'n1', expert_id: XP, category: 'expert_work', title: 'طلب تحديث لوثيقة مبادرة معتمدة: مشارك سري', excerpt: 'مشارك سري', emailed: false, read_at: null, created_at: iso(-6e4), ref: null, action_until: null, resolved_at: null }],
  };
  return installFake(tables, opts.fail ? { fail: (t, op) => (t === 'consent_events' && op.kind === 'select' ? { message: 'down' } : null) } : {});
}
const call = async (token: string, action: string, body: Row = {}) => {
  const r = await handler(new Request('https://x.test/leaders-api', {
    method: 'POST', headers: { origin: 'https://leaders.test', 'content-type': 'application/json' },
    body: JSON.stringify({ action, token, ...body }),
  }));
  return { status: r.status, body: await r.json() as Row };
};
const refused = (r: { status: number; body: Row }) => r.status === 403 && r.body.code === 'consent_needed' && r.body.consent_needed === true;

Deno.test('منسق لم يوافق: أفعال بيانات المشاركين ترفض بـconsent_needed، وعرض الموافقة وقبولها يمران، وبعدها يمر الفعل', async () => {
  const f = await world();
  try {
    for (const a of ['coord.dashboard', 'coord.participants-export', 'coord.capstone', 'coord.rater-confirm', 'coord.nudge-preview']) {
      const r = await call(CTOKEN, a, { participant_id: 'p1' });
      assert(refused(r), `${a}: ${r.status} ${r.body.code}`);
    }
    // ما يلزم لعرض الموافقة وقبولها والخروج: لا يُرفض بها
    const me = await call(CTOKEN, 'coord.me', { with_dashboard: true });
    assertEquals(me.body.success, true);
    assertEquals(me.body.consent_needed, true);
    assertEquals(me.body.preload, undefined, 'لا لوحة قبل الموافقة');
    for (const a of ['coord.mail-prefs', 'coord.sus-state']) assert(!refused(await call(CTOKEN, a)), a);
    const ok = await call(CTOKEN, 'coord.consent');
    assertEquals(ok.body.success, true);
    assertEquals(ok.body.consent_needed, false);
    assertEquals(f.writes.filter((w) => w.table === 'consent_events').length, 1);
    const after = await call(CTOKEN, 'coord.dashboard');
    assertEquals([after.status, after.body.success], [200, true], JSON.stringify(after.body).slice(0, 300));
    // الخروج يمر قبل الموافقة وبعدها
    assertEquals((await call(CTOKEN, 'coord.logout')).body.success, true);
  } finally { f.restore(); }
});

Deno.test('منسق وافق سابقًا: لا يُرفض فعل البيانات بـconsent_needed', async () => {
  const { POLICY_MATERIAL_VERSION } = await import('./labels.js');
  const f = await world({ consent: [{ id: 'ce1', subject: 'coordinator', subject_id: COORD, kind: 'accept', version: POLICY_MATERIAL_VERSION }] });
  try {
    const r = await call(CTOKEN, 'coord.dashboard');
    assertEquals([r.status, r.body.success], [200, true], JSON.stringify(r.body).slice(0, 300));
  } finally { f.restore(); }
});

Deno.test('خبير الرحلة لم يوافق: أفعال المشاركين ترفض، واللوحة والموافقة والرسائل تمر، وبعد الموافقة يمر الفعل', async () => {
  const f = await world();
  try {
    for (const a of ['xp.participants', 'xp.participant', 'xp.queue', 'xp.reviews', 'xp.review-item', 'xp.capstones', 'xp.participants-export']) {
      const r = await call(XTOKEN, a, { participant_id: 'p1' });
      assert(refused(r), `${a}: ${r.status} ${r.body.code}`);
    }
    const d = await call(XTOKEN, 'xp.dashboard');
    assertEquals(d.body.success, true);
    assertEquals(d.body.consent_needed, true);
    assertEquals(d.body.preload, undefined, 'لا بيانات مشاركين قبل الموافقة');
    // العدّ وحده يمر، والصندوق (عناوين بأسماء المشاركين) ووسم قراءته يُرفضان قبل الموافقة
    const unread = await call(XTOKEN, 'xp.messages-unread');
    assertEquals([unread.status, unread.body.success, unread.body.unread], [200, true, 1]);
    for (const a of ['xp.messages', 'xp.messages-read']) {
      const r = await call(XTOKEN, a, { ids: ['n1'] });
      assert(refused(r), `${a}: ${r.status} ${r.body.code} ${JSON.stringify(r.body).slice(0, 120)}`);
      assert(!JSON.stringify(r.body).includes('مشارك سري'), `${a} كشف اسم المشارك`);
    }
    const ok = await call(XTOKEN, 'xp.consent');
    assertEquals(ok.body.success, true);
    assertEquals(ok.body.consent_needed, false);
    const after = await call(XTOKEN, 'xp.participants');
    assert(!refused(after), JSON.stringify(after.body).slice(0, 200));
    // كل عرض في البوابة يأخذ أقسامه وحدها والباقي مُرجأ، وبلا view (واجهة أقدم) الكل كما كان
    const held = async (view?: string) => (await call(XTOKEN, 'xp.dashboard', view ? { view } : {})).body.preload || {};
    const people = await held('people');
    for (const k of ['reviews', 'workshops', 'second', 'panel_items']) assert(people.deferred?.includes(k) && !(k in people), `people: ${k}`);
    assert(!people.deferred.includes('f360'));
    const sessions = await held('sessions');
    assert(!sessions.deferred.includes('workshops') && sessions.deferred.includes('participants'));
    const box = await held('inbox');
    assert(box.deferred.includes('participants') && box.deferred.includes('f360') && !box.deferred.includes('reviews'));
    assertEquals(box.proofs?.success, true, 'إثبات المستوى مع صندوقه في الرحلة نفسها');
    assert(people.deferred.includes('proofs'));
    assert(!((await held()).deferred || []).includes('participants'));
    // صندوقه وحده بلا صفوف المشاركين
    const part = await call(XTOKEN, 'xp.participants', { part: 'queue' });
    assertEquals([part.body.success, !!part.body.queue, 'items' in part.body], [true, true, false]);
    const inbox = await call(XTOKEN, 'xp.messages');
    assertEquals([inbox.status, inbox.body.success, inbox.body.items?.length], [200, true, 1], JSON.stringify(inbox.body).slice(0, 200));
  } finally { f.restore(); }
});

Deno.test('عضو اللجنة بلا دور (لا يُطلب منه D18): صندوقه يمر كما كان بلا موافقة', async () => {
  const f = await world({ roles: [] });
  try {
    const r = await call(XTOKEN, 'xp.messages');
    assertEquals([r.status, r.body.success, r.body.items?.length], [200, true, 1], JSON.stringify(r.body).slice(0, 200));
  } finally { f.restore(); }
});

Deno.test('تعذّر قراءة الموافقة: يُرفض فعل البيانات (consent_unavailable) ولا يُعفى أحد بعطل', async () => {
  const f = await world({ fail: true });
  try {
    const c = await call(CTOKEN, 'coord.dashboard');
    assertEquals([c.status, c.body.code], [503, 'consent_unavailable']);
    const x = await call(XTOKEN, 'xp.participants');
    assertEquals([x.status, x.body.code], [503, 'consent_unavailable']);
  } finally { f.restore(); }
});

Deno.test('الموافقة المقبولة تُحفظ في العامل فلا يُعاد قراءتها، والرفض لا يُحفظ', async () => {
  const f = await world();
  try {
    assertEquals((await call(XTOKEN, 'xp.participants')).body.code, 'consent_needed');
    assertEquals((await call(XTOKEN, 'xp.participants')).body.code, 'consent_needed');
  } finally { f.restore(); }
  const g = await world({ consent: [{ id: 'c1', subject: 'expert', subject_id: XP, kind: 'accept', version: '9999-12-31' }] });
  try {
    assertEquals((await call(XTOKEN, 'xp.participants')).status, 200);
  } finally { g.restore(); }
  // العالم التالي بلا موافقة ولا قراءة ممكنة: المحفوظ في العامل يمر (الموافقة لا تُسحب)
  const h = await installFake({ experts: [{ id: XP, email: 'xp@x.test', full_name: 'خبير', status: 'active', roles: ['coach'], committees: [] }],
    expert_sessions: [{ id: 'xs1', expert_id: XP, token_hash: await hash(XTOKEN), revoked_at: null, expires_at: iso(864e5) }], consent_events: [] },
  { fail: (t: string, op: any) => (t === 'consent_events' && op.kind === 'select' ? { message: 'down' } : null) });
  try {
    const code = (await call(XTOKEN, 'xp.participants')).body.code;
    assert(code !== 'consent_unavailable' && code !== 'consent_needed', String(code));
  } finally { h.restore(); }
});
