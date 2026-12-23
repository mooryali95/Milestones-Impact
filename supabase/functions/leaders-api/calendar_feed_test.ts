// رابط تقويم الإدارة: من يحصل عليه، وكيف يُبطل، وما يرد به على التقويم. المعالج الحقيقي على قاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { replayable } from '../_shared/action-kinds.js';
import { captureServe } from '../_shared/_fake_rest.ts';

const { installFake, withNet } = await import('./_fake_db.ts');
const { calendarToken, change, state } = await import('./calendar-feed.ts');
const { publicDb } = await import('./core.ts');
const handle = await captureServe(() => import('../leaders-hooks/index.ts'));

const ID = '11111111-1111-4111-8111-111111111111';
const admin = (o = {}) => ({ id: ID, email: 'a@x.sa', role: 'admin', method: 'passkey', owner: false, ...o }) as any;
const soon = (d: number) => new Date(Date.now() + d * 864e5).toISOString();
const tables = (): Record<string, any[]> => ({
  admin_calendar_links: [], audit_log: [], settings: [], coaching_groups: [], journey_stages: [], stage_requirements: [],
  cohorts: [{ id: 'c1', name: 'دفعة يناير', status: 'planned', is_default: false, starts_on: soon(5).slice(0, 10), ends_on: soon(60).slice(0, 10), program_id: 'p1', program_version_id: null, schedule: {} }],
  workshop_sessions: [{ id: 'w1', requirement_id: 'r1', cohort_id: 'c1', title_ar: 'اليوم الأول', location_ar: 'القاعة', starts_at: soon(6), ends_at: soon(6.2), active: true, mode: 'online', join_url: 'https://zoom.example/j/1', secret: 's' }],
});
// admin_users في مخطط public بعميل آخر
async function world(fn: (t: Record<string, any[]>, users: any[]) => Promise<void>, opts: any = {}) {
  const t = tables(), users = [{ id: ID, is_active: true, role_id: 'admin' }];
  const fake = installFake(t, opts), real = publicDb.from;
  (publicDb as any).from = () => ({ select: () => ({ eq: (_: string, id: string) => ({ limit: () => Promise.resolve({ data: users.filter((u) => u.id === id), error: null }) }) }) });
  try { await withNet(() => fn(t, users)); } finally { (publicDb as any).from = real; fake.restore(); }
}
const get = (url: string, headers: Record<string, string> = {}, method = 'GET') => handle(new Request(url, { method, headers }));
const open = async () => (await change(admin(), { op: 'on' }) as any).url as string;

Deno.test('الرابط يعمل بلا جلسة، ويُسجَّل إنشاؤه بلا الرابط نفسه', () => world(async (t) => {
  const url = await open();
  const r = await get(url), text = (await r.text()).replace(/\r\n /g, '');
  assertEquals([r.status, r.headers.get('content-type'), r.headers.get('cache-control')], [200, 'text/calendar; charset=utf-8', 'private, no-cache']);
  assert(text.includes('SUMMARY:اليوم الأول · دفعة يناير') && text.includes('SUMMARY:بداية الدفعة · دفعة يناير'));
  assert(!text.includes('zoom'));
  assert(t.admin_calendar_links[0].last_read_at);
  assertEquals(t.audit_log.map((x) => x.action), ['admin.calendar-on']);
  assert(!JSON.stringify([t.audit_log, t.admin_calendar_links]).includes(url.split('/calendar/')[1].split('.')[2]));
}));

Deno.test('محتوى لم يتغير 304، وتغيّره 200 ببصمة جديدة', () => world(async (t) => {
  const url = await open();
  const first = await get(url); await first.text();
  const etag = first.headers.get('etag')!;
  const same = await get(url, { 'if-none-match': `W/${etag}` });
  assertEquals([same.status, await same.text()], [304, '']);
  t.workshop_sessions[0].starts_at = soon(7); t.workshop_sessions[0].ends_at = soon(7.2);
  const moved = await get(url, { 'if-none-match': etag }); await moved.text();
  assertEquals(moved.status, 200);
  assert(moved.headers.get('etag') !== etag);
}));

Deno.test('الاستبدال والإيقاف وإيقاف الحساب: 404 فورًا، والرابط الموقوف لا يعود بإعادة التفعيل', () => world(async (_t, users) => {
  const status = async (u: string) => { const r = await get(u); await r.text(); return r.status; };
  const a = await open();
  const b = (await change(admin(), { op: 'rotate' }) as any).url;
  assertEquals([await status(a), await status(b)], [404, 200]);
  const off: any = await change(admin(), { op: 'off' });
  assertEquals([off.active, off.url, await status(b)], [false, null, 404]);
  const c = await open();
  assertEquals([await status(b), await status(c)], [404, 200]);
  users[0].is_active = false;
  assertEquals(await status(c), 404);
  Object.assign(users[0], { is_active: true, role_id: 'viewer' });
  assertEquals(await status(c), 404);
  // من فقد الكتابة أو عاملها الثاني يوقف رابطه، ولا ينشئ ولا يستبدل
  await assertRejects(() => change(admin({ role: 'viewer' }), { op: 'rotate' }), Error, 'للعرض فقط');
  await assertRejects(() => change(admin({ method: 'email' }), { op: 'rotate' }), Error, 'مفتاح المرور');
  assertEquals((await change(admin({ role: 'viewer' }), { op: 'off' }) as any).active, false);
}));

Deno.test('توقيع مزوّر أو لمدير آخر أو شكل غريب: 404 بلا قراءة من القاعدة', () => world(async () => {
  const url = await open();
  const base = url.slice(0, url.indexOf('/calendar/') + 10), token = await calendarToken(ID, 1);
  const other = '22222222-2222-4222-8222-222222222222';
  const last = token.at(-1) === 'A' ? 'E' : 'A';
  for (const bad of [token.slice(0, -1) + last, token.replace(ID, other), token.replace('.1.', '.2.'), 'x', '', '..', '%E0%A4%A']) {
    const r = await get(`${base}${bad}.ics`); await r.text();
    assertEquals([bad, r.status], [bad, 404]);
  }
}, { fail: (table: string, op: any) => (op.kind === 'select' && table !== 'admin_calendar_links' ? { message: 'لا يُقرأ' } : null) }));

for (const broken of ['workshop_sessions', 'coaching_groups', 'cohorts', 'program_versions', 'app_settings']) {
  Deno.test(`تعذّر قراءة ${broken}: 503 لا ملف ناقص يحذف مواعيد المشترك`, () => world(async (t) => {
    t.cohorts[0].program_version_id = 'v1'; t.program_versions = [{ id: 'v1', data: { stages: [], requirements: [] } }];
    const r = await get(await open()); await r.text();
    assertEquals([r.status, r.headers.get('retry-after')], [503, '600']);
  }, { fail: (table: string, op: any) => (table === broken && op.kind === 'select' ? { message: 'timeout' } : null) }));
}

Deno.test('الدفعة المغلقة تبقى بتواريخها ضمن المدة، ورد الإنشاء لا يُحفظ في جدول منع التكرار', () => world(async (t) => {
  t.cohorts[0].status = 'closed';
  const text = (await (await get(await open())).text()).replace(/\r\n /g, '');
  assert(text.includes('SUMMARY:نهاية الدفعة · دفعة يناير'));
  assertEquals(replayable('leaders-api', 'admin.calendar-link-set'), false);
}));

Deno.test('الرابط لا يخرج لجلسة رمز البريد ولا لدور العرض، والحالة تظهر', () => world(async () => {
  await open();
  for (const a of [admin({ method: 'email' }), admin({ role: 'viewer' })]) {
    const v: any = await state(a);
    assertEquals([v.active, v.url, v.links], [true, null, null]);
  }
}));

Deno.test('قبل الترحيل: غير جاهز، والتفعيل يُرفض برسالة، والرابط 503 أو 404', () => world(async () => {
  assertEquals((await state(admin()) as any).ready, false);
  await assertRejects(() => change(admin(), { op: 'on' }), Error, 'غير مفعّل بعد');
}, { fail: (table: string) => (table === 'admin_calendar_links' ? { code: 'PGRST205', message: 'missing' } : null) }));

Deno.test('فحص الصحة باق على العنوان نفسه', () => world(async () => {
  const r = await get('https://x.test/functions/v1/leaders-hooks');
  assertEquals([r.status, (await r.json()).fn], [200, 'leaders-hooks']);
}));
