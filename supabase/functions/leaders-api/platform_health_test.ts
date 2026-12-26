// «صحة المنصة» في النظرة العامة (admin.platform-health): الفحوص الخمسة بأحكامها وسطر علاج لكل منها، وتعذّر أي قراءة
// «غير معروف» لا «سليم»، ولا قيمة سر في الرد. بقاعدة في الذاكرة (_fake_db.ts) ودالة cron_job_status محاكاة.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { CONFIG } = await import('./core.ts');
const S = await import('./system.ts');
const { MIGRATIONS, MIGRATION_GATES } = await import('./migrations.js');
// آخر ترحيل حاجب (لا مؤجل ولا متسامح): غيابه وحده يجعل فحص الترحيلات أحمر، أيًا كان آخر ترحيل في المجلد
const LAST_BLOCKING = [...MIGRATIONS].reverse().find((n: string) => !(n in MIGRATION_GATES)) as string;
const { alertHistory, HEALTH_SERVICES, platformChecks, platformLevel, DIGEST_STALE_HOURS, CRON_PROOF_HOURS, CRON_FIRE_HOURS } = await import('./platform-health.js');
const { LEADERS_ADMIN_READS } = await import('../_shared/action-kinds.js');

type Row = Record<string, any>;
const NOW = Date.parse('2026-11-23T12:00:00Z');
const levels = (r: any) => Object.fromEntries(r.checks.map((c: any) => [c.key, c.level]));

function world(over: { cron?: any; tables?: Record<string, Row[]>; fail?: string[] } = {}) {
  const tables: Record<string, Row[]> = {
    schema_migrations: MIGRATIONS.map((name: string) => ({ name })),
    audit_log: [{ id: 1, action: 'system.model-digest', entity_id: '2026-11-23', created_at: '2026-11-23T05:17:00Z' }],
    organizations: [{ id: 'o1', name: 'جهة أ', status: 'active' }, { id: 'o2', name: 'جهة ب', status: 'active' }, { id: 'o3', name: 'موقوفة', status: 'inactive' }],
    sponsor_codes: [{ organization_id: 'o1', active: true, expires_at: null, max_uses: null, used: 0 }, { organization_id: 'o2', active: true, expires_at: null, max_uses: 1, used: 1 }],
    ...over.tables,
  };
  const cron = over.cron === undefined ? { data: [{ job_exists: true, job_active: true, last_status: 'succeeded', last_run: '2026-11-23T11:17:00Z' }], error: null } : over.cron;
  return installFake(tables, {
    rpc: (n) => (n === 'cron_job_status' ? cron : null),
    fail: (t) => (over.fail?.includes(t) ? { code: '42P01', message: 'x' } : null),
  });
}

Deno.test('admin.platform-health قراءة للإدارة، والفحوص الخمسة بحكمها: سليم، وجهة بلا رمز فعّال كهرماني', async () => {
  assert(LEADERS_ADMIN_READS.has('admin.platform-health'));
  const saved = CONFIG.alertEmail;
  Object.assign(CONFIG, { alertEmail: 'team@x.sa' });
  const w = world();
  try {
    const r: any = await S.platformHealth(NOW);
    assertEquals(levels(r), { migrations: 'ok', alert_email: 'ok', cron: 'ok', digest: 'ok', sponsor_codes: 'warn' });
    assertEquals(r.level, 'warn');
    const sc = r.checks.find((c: any) => c.key === 'sponsor_codes');
    assert(sc.line.includes('جهة ب') && !sc.line.includes('موقوفة'));   // المستنفد ليس فعّالًا، والموقوفة لا تُعدّ
    assert(sc.remedy.length > 0);
    assert(!JSON.stringify(r).includes('team@x.sa'));   // لا قيمة سر
    assertEquals(w.writes.length, 0);
  } finally { w.restore(); Object.assign(CONFIG, { alertEmail: saved }); }
});

Deno.test('الخلل والتعذّر: ترحيل ناقص وبريد غير مضبوط أحمران، والمهمة الموقوفة حمراء، وغياب الدالة أو الجدول «غير معروف»', async () => {
  const saved = CONFIG.alertEmail;
  Object.assign(CONFIG, { alertEmail: '' });
  const w = world({ tables: { schema_migrations: MIGRATIONS.filter((n: string) => n !== LAST_BLOCKING).map((name: string) => ({ name })) }, cron: { data: [{ job_exists: true, job_active: false }], error: null } });
  try {
    const r: any = await S.platformHealth(NOW);
    assertEquals(levels(r), { migrations: 'bad', alert_email: 'bad', cron: 'bad', digest: 'ok', sponsor_codes: 'warn' });
    assert(r.checks[0].line.includes(LAST_BLOCKING));
    assertEquals(r.level, 'bad');
  } finally { w.restore(); }
  const v = world({ cron: { data: null, error: { code: 'PGRST202', message: 'missing' } }, fail: ['sponsor_codes', 'audit_log'] });
  try {
    const r: any = await S.platformHealth(NOW);
    assertEquals([levels(r).cron, levels(r).digest, levels(r).sponsor_codes], ['unknown', 'unknown', 'unknown']);
  } finally { v.restore(); Object.assign(CONFIG, { alertEmail: saved }); }
});

Deno.test('الأحكام الخالصة: ملخص قديم أو لم يُرسل كهرماني، وآخر تشغيل فاشل كهرماني، والسليم بلا علاج', () => {
  const base = { migrations: { ledger: true, missing: [] }, alertEmail: true, cron: { readable: true, exists: true, active: true, last_status: 'failed', last_run: '2026-11-23T11:17:00Z' },
    digest: { readable: true, last: new Date(NOW - (DIGEST_STALE_HOURS + 1) * 36e5).toISOString() }, sponsors: { readable: true, without: [] } };
  const c = platformChecks(base, NOW);
  assertEquals(c.map((x: any) => x.level), ['ok', 'ok', 'warn', 'warn', 'ok']);
  assertEquals(c.filter((x: any) => x.level === 'ok').every((x: any) => x.remedy === ''), true);
  assertEquals(platformChecks({ ...base, digest: { readable: true, last: null } }, NOW)[3].level, 'warn');
  assertEquals(platformChecks({ ...base, cron: { readable: true, exists: false } }, NOW)[2].level, 'bad');
  assertEquals(platformChecks({ ...base, migrations: { ledger: false, missing: [] } }, NOW)[0].level, 'unknown');
  assertEquals(platformLevel([{ level: 'ok' }, { level: 'unknown' }]), 'unknown');
});

// المهمة الساعية تُطلق الدالة بطلب HTTP (pg_net): cron.job_run_details يكتب «succeeded» حين يُوضع الطلب في الطابور، لا حين
// تتمه الدالة، فكانت البطاقة خضراء والدالة ترفض (سر خاطئ) أو تسقط. الحكم الآن بأثر تكتبه الدالة نفسها في آخر تشغيلها
// (علامة الملخص اليومي أو ملخص النماذج في audit_log)، وjob_run_details إشارة ثانوية
Deno.test('المهمة الساعية: «succeeded» في سجل الجدولة لا يكفي للأخضر، والحكم بأثر أتمّته الدالة نفسها', async () => {
  const saved = CONFIG.alertEmail;
  Object.assign(CONFIG, { alertEmail: 'team@x.sa' });
  // الجدولة تقول نجح قبل ساعة، وآخر أثر أتمّته الدالة قبل ثلاثة أيام: أحمر لا أخضر
  const old = world({ tables: { audit_log: [{ id: 1, action: 'system.model-digest', entity_id: '2026-11-20', created_at: '2026-11-20T05:17:00Z' }] } });
  try {
    const r: any = await S.platformHealth(NOW);
    const c = r.checks.find((x: any) => x.key === 'cron');
    assertEquals(c.level, 'bad');
    assert(c.line.includes('2026-11-20') && c.remedy.length > 0);
  } finally { old.restore(); }
  // علامة الملخص اليومي (system.digest) أثر من الدالة أيضًا: تكفي وحدها
  const dg = world({ tables: { audit_log: [{ id: 2, action: 'system.digest', entity_id: '2026-11-23', created_at: '2026-11-23T06:17:00Z' }] } });
  try {
    assertEquals(levels(await S.platformHealth(NOW)).cron, 'ok');
  } finally { dg.restore(); Object.assign(CONFIG, { alertEmail: saved }); }
});

Deno.test('المهمة الساعية (أحكام خالصة): أثر حديث أخضر، ولا أثر بعد كهرماني، وتعذّر قراءة الأثر «غير معروف»، والجدولة المتوقفة كهرمانية', () => {
  const base = { migrations: { ledger: true, missing: [] }, alertEmail: true, cron: { readable: true, exists: true, active: true, last_status: 'succeeded', last_run: '2026-11-23T11:17:00Z' },
    digest: { readable: true, last: '2026-11-23T05:17:00Z' }, sponsors: { readable: true, without: [] } };
  const cron = (f: any) => platformChecks({ ...base, ...f }, NOW)[2];
  assertEquals(cron({ ran: { readable: true, last: '2026-11-23T05:17:00Z' } }).level, 'ok');
  assertEquals(cron({ ran: { readable: true, last: new Date(NOW - (CRON_PROOF_HOURS + 1) * 36e5).toISOString() } }).level, 'bad');
  assertEquals(cron({ ran: { readable: true, last: null } }).level, 'warn');
  assertEquals(cron({ ran: { readable: false } }).level, 'unknown');
  assertEquals(cron({}).level, 'unknown');
  // آخر إطلاق مسجل قبل أكثر من CRON_FIRE_HOURS: الجدولة نفسها لا تُطلق، ولو كان أثر الدالة حديثًا بعد
  assertEquals(cron({ cron: { ...base.cron, last_run: new Date(NOW - (CRON_FIRE_HOURS + 1) * 36e5).toISOString() }, ran: { readable: true, last: '2026-11-23T05:17:00Z' } }).level, 'warn');
  // وفشل الإطلاق نفسه يبقى كهرمانيًا كما كان
  assertEquals(cron({ cron: { ...base.cron, last_status: 'failed' }, ran: { readable: true, last: '2026-11-23T05:17:00Z' } }).level, 'warn');
});

Deno.test('آخر 30 يومًا: من سجل التنبيهات بيوم الرياض، والحرج يغلب، وما ليس عطلًا لا يدخل، وما لم يُقرأ لا يُقال «بلا تنبيه»', async () => {
  const { EVENTS } = await import('../_shared/notify-routing.js');
  const known = new Set(EVENTS.map((e: any) => e.key));
  for (const s of HEALTH_SERVICES) for (const k of s.kinds) assert(known.has(k), k);
  const rows = [
    { entity_id: 'mail_quota_70', created_at: '2026-11-23T08:00:00Z' }, { entity_id: 'mail_failed', created_at: '2026-11-23T07:00:00Z' },
    { entity_id: 'erase_request:9', created_at: '2026-11-22T07:00:00Z' },
    { entity_id: 'certificate_issue:c1', created_at: '2026-11-21T22:00:00Z' },   // الواحدة صباحًا يوم 22 بالرياض
  ];
  const h = Object.fromEntries(alertHistory(rows, NOW).map((s: any) => [s.key, s]));
  assertEquals(h.mail.days.length, 30);
  assertEquals([h.mail.days[29], h.mail.clean], [2, 29]);
  assertEquals([h.mail.last.label, h.mail.last.critical], ['تجاوز البريد 70% من حصة اليوم', false]);
  assertEquals([h.certificates.days[28], h.certificates.clean], [2, 29]);
  assertEquals([h.platform.clean, h.platform.last], [30, null]);
  const cut = alertHistory(rows, NOW, true).find((s: any) => s.key === 'payments') as any;
  assertEquals([cut.days[27], cut.days[28], cut.days[29], cut.clean], [null, null, 0, 1]);
  // والقراءة المتعذرة null، والفحوص باقية
  const w = world({ fail: ['audit_log'] });
  try { const r: any = await S.platformHealth(NOW); assertEquals(r.history, null); assertEquals(r.checks.length, 5); } finally { w.restore(); }
});
