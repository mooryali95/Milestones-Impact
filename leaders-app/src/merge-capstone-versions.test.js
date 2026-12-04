// الترحيل 20261204150100: دمج حسابين لكل منهما نسخ للوثيقة بالأرقام نفسها، بصلاحية الخادم (service_role) كما يستدعيه الإنتاج.
// قبله: القيد الفريد (participant_id, version) يرسل نسخة المكرر إلى merge_resolve فتُحذف ويُنقل تقييمها إلى نسخة الباقي بالرقم نفسه،
// وسجل التقييمات يرد ذلك فيفشل الدمج كله. بعده: تُرقَّم نسخ أحد الحسابين بعد آخر رقم للآخر، فلا تُحذف نسخة ويبقى كل تقييم وطلب
// على نسخته بعينها، وتاريخ الوثيقة الباقية آخرًا، والفك يعيد الأرقام والوسم كما كانت.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { PRELUDE } from '../../scripts/db/local-db.mjs';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const mig = (n) => read(`supabase/migrations/${n}.sql`);
const has = (n) => existsSync(join(root, `supabase/migrations/${n}.sql`));
const NAME = '20261204150100_leaders_merge_capstone_versions';
const SQL = mig(NAME);
// إصلاح صلاحية نقل سجل التقييمات (20261204140000) شرط لأي دمج بعد سجل التقييمات؛ إن لم يكن في الشجرة بعد تُمنح الصلاحية نفسها هنا
const LIVING = '20261204140000_leaders_merge_living_tables';
// التعريف السابق (20261128190000) لحالة «قبل»: اللقطة المودعة صارت تحمل التعريف الجديد
const M3 = mig('20261128190000_leaders_account_emails_merge');
const OLD = M3.slice(M3.indexOf('create or replace function leaders.merge_participants('), M3.indexOf('end $f$;', M3.indexOf('create or replace function leaders.merge_participants(')) + 'end $f$;'.length);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const K = U(1), D = U(2);
const KB = U(11), KS = U(12), DB = U(21), DS1 = U(22), DS2 = U(23);

async function setup({ fix = true } = {}) {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(read('supabase/schema/baseline.sql'));
  await db.exec(`alter role service_role bypassrls; grant usage on schema leaders to service_role;
    grant all on all tables in schema leaders to service_role; grant all on all sequences in schema leaders to service_role;
    alter default privileges in schema leaders grant all on tables to service_role;
    alter default privileges in schema leaders grant all on sequences to service_role;`);
  for (const n of ['20261203120100_leaders_agreement_manager_confirm', '20261204100000_leaders_capstone_assessments', '20261204100100_leaders_capstone_baseline',
    '20261204100200_leaders_capstone_change_requests', '20261204120000_leaders_capstone_ai_suggest', '20261204120100_leaders_capstone_second_opinion']) if (has(n)) await db.exec(mig(n));
  if (has(LIVING)) await db.exec(mig(LIVING));
  else await db.exec('grant update (participant_id) on leaders.capstone_assessments to service_role');
  if (fix) { await db.exec(SQL); await db.exec(SQL); } else await db.exec(OLD);
  await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'keep@example.sa', 'قائد'), ($2, 'dup@example.sa', 'قائد')`, [K, D]);
  return db;
}

// للحسابين وثيقة ونسخ تبدأ من 1 وخط أساس auto: الباقي (1 خط، 2 تسليم)، والمكرر (1 خط، 2 تسليم، 3 تسليم بعد التعديل)،
// ولكل نسخة تسليم تقييم، وللمكرر تقييم خط أساسه وطلب مغلق بنسخته 3، وللباقي طلب مفتوح على نسخته 2
async function seed(db, { keepDoc = true } = {}) {
  if (keepDoc) await db.query(`insert into leaders.capstones (participant_id) values ($1)`, [K]);
  await db.query(`insert into leaders.capstones (participant_id) values ($1)`, [D]);
  await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot, origin, created_at) values
    ($1, $3, 1, 'baseline', '{"o":"kb"}', 'auto', '2026-11-01'), ($2, $3, 2, 'submit', '{"o":"ks"}', null, '2026-11-05')`, [KB, KS, K]);
  await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot, origin, created_at) values
    ($1, $4, 1, 'baseline', '{"o":"db"}', 'auto', '2026-10-01'), ($2, $4, 2, 'submit', '{"o":"d1"}', null, '2026-10-05'), ($3, $4, 3, 'submit', '{"o":"d2"}', null, '2026-10-20')`, [DB, DS1, DS2, D]);
  const ins = (p, v, d) => db.query(`insert into leaders.capstone_assessments (participant_id, version_id, kind, decision, score, rubric_fingerprint, scale)
    values ($1, $2, 'expert', $3, 70, 'X', '1:linear')`, [p, v, d]);
  await ins(K, KS, 'return'); await ins(D, DB, 'baseline'); await ins(D, DS1, 'return'); await ins(D, DS2, 'accept');
  await db.query(`insert into leaders.capstone_change_requests (participant_id, scope, chapters, reason, due_date, source, version_id, status, closed_at, close_version_id) values
    ($1, 'whole', '{}', 'وضّح', '2027-01-01', 'expert', $2, 'open', null, null),
    ($3, 'chapters', '{raid}', 'سابق', '2026-11-01', 'expert', $4, 'closed', now(), $5)`, [K, KS, D, DS1, DS2]);
}

const versions = async (db) => (await db.query(`select id, participant_id p, version, origin from leaders.capstone_versions order by participant_id, version`)).rows;
const links = async (db) => ({
  a: (await db.query(`select version_id v, decision from leaders.capstone_assessments order by version_id, decision`)).rows,
  r: (await db.query(`select version_id v, close_version_id c, status from leaders.capstone_change_requests order by status`)).rows,
});
const snaps = async (db) => (await db.query(`select id, snapshot from leaders.capstone_versions order by id`)).rows;

describe('دمج حسابين لكل منهما نسخ للوثيقة بالأرقام نفسها', () => {
  it('قبل الإصلاح: يُرد الدمج كله، لأن نسخة المكرر تُحذف ويُنقل تقييمها إلى نسخة أخرى', async () => {
    const db = await setup({ fix: false });
    await seed(db);
    await db.exec('set role service_role');
    await expect(db.query(`select leaders.merge_participants($1, $2, 't')`, [K, D])).rejects.toThrow(/permission denied for table capstone_assessments/);
  }, 60000);

  it('قبل الإصلاح: طلب التعديل المربوط بنسخة يرد الدمج أيضًا، وبلا تقييم ولا طلب تُحذف نسخ المكرر المتعارضة', async () => {
    const db = await setup({ fix: false });
    await seed(db);
    await db.query(`delete from leaders.capstone_assessments`);
    await db.exec('set role service_role');
    await expect(db.query(`select leaders.merge_participants($1, $2, 't')`, [K, D])).rejects.toThrow(/capstone_change_requests/);
    await db.exec('reset role');
    await db.query(`delete from leaders.capstone_change_requests`);
    await db.exec('set role service_role');
    await db.query(`select leaders.merge_participants($1, $2, 't')`, [K, D]);
    expect((await versions(db)).map((v) => v.id)).toEqual([KB, KS, DS2]);
  }, 60000);

  it('وثيقة الباقي تبقى: نسخ المكرر أولًا ونسخ الباقي بعدها، لا تُحذف نسخة، وكل تقييم وطلب على نسخته، والفك يعيد كل شيء', async () => {
    const db = await setup();
    await seed(db);
    const before = { v: await versions(db), l: await links(db), s: await snaps(db) };
    await db.exec('set role service_role');

    const { rows: [pv] } = await db.query(`select leaders.merge_preview($1, $2) r`, [K, D]);
    expect(pv.r.summary.capstone_versions).toEqual({ moved: 3, version: 2, origin: 1 });
    expect(await versions(db)).toEqual(before.v);

    const { rows: [m] } = await db.query(`select leaders.merge_participants($1, $2, 't') mid`, [K, D]);
    expect(await versions(db)).toEqual([
      { id: DB, p: K, version: 1, origin: null }, { id: DS1, p: K, version: 2, origin: null }, { id: DS2, p: K, version: 3, origin: null },
      { id: KB, p: K, version: 4, origin: 'auto' }, { id: KS, p: K, version: 5, origin: null },
    ]);
    // الروابط بالمعرّف نفسه، واللقطات كما هي
    expect(await links(db)).toEqual(before.l);
    expect(await snaps(db)).toEqual(before.s);
    // النسخة الحالية (آخر نسخة غير خط الأساس) وخط الأساس الحالي (آخر baseline رقمًا) للوثيقة الباقية
    const { rows: [cur] } = await db.query(`select id from leaders.capstone_versions where participant_id = $1 and kind <> 'baseline' order by version desc limit 1`, [K]);
    const { rows: [base] } = await db.query(`select id from leaders.capstone_versions where participant_id = $1 and kind = 'baseline' order by version desc limit 1`, [K]);
    expect([cur.id, base.id]).toEqual([KS, KB]);

    const { rows: [u] } = await db.query(`select leaders.unmerge_participants($1, 'system', 't') r`, [m.mid]);
    expect(u.r.skipped).toBe(0);
    expect(await versions(db)).toEqual(before.v);
    expect(await links(db)).toEqual(before.l);
    expect(await snaps(db)).toEqual(before.s);
  }, 60000);

  it('وثيقة المكرر تُنسخ إلى الباقي (لا وثيقة له): نسخ المكرر بعد نسخ الباقي، والفك يعيدها', async () => {
    const db = await setup();
    await seed(db, { keepDoc: false });
    const before = { v: await versions(db), l: await links(db) };
    await db.exec('set role service_role');
    const { rows: [m] } = await db.query(`select leaders.merge_participants($1, $2, 't') mid`, [K, D]);
    expect(await versions(db)).toEqual([
      { id: KB, p: K, version: 1, origin: null }, { id: KS, p: K, version: 2, origin: null },
      { id: DB, p: K, version: 3, origin: 'auto' }, { id: DS1, p: K, version: 4, origin: null }, { id: DS2, p: K, version: 5, origin: null },
    ]);
    expect(await links(db)).toEqual(before.l);
    const { rows: [u] } = await db.query(`select leaders.unmerge_participants($1, 'system', 't') r`, [m.mid]);
    expect(u.r.skipped).toBe(0);
    expect(await versions(db)).toEqual(before.v);
    expect(await links(db)).toEqual(before.l);
  }, 60000);

  it('بلا تعارض: نسخ المكرر وحده تنتقل كما هي بلا ترقيم', async () => {
    const db = await setup();
    await db.query(`insert into leaders.capstones (participant_id) values ($1)`, [D]);
    await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot) values ($1, $2, 1, 'submit', '{}')`, [DS1, D]);
    await db.exec('set role service_role');
    const { rows: [pv] } = await db.query(`select leaders.merge_preview($1, $2) r`, [K, D]);
    expect(pv.r.summary.capstone_versions).toEqual({ moved: 1 });
  }, 60000);

  it('الترحيل متسامح، يسجل اسمه، لا يمس البيانات، ويحفظ صلاحية التنفيذ للخادم وحده', async () => {
    expect(SQL.split('\n').slice(0, 6).join('\n')).toMatch(/^-- deploy-gate: tolerant \S/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}') on conflict do nothing;`);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from leaders\.capstone_versions|truncate)\b/i);
    const db = await setup();
    const { rows: [g] } = await db.query(`select has_function_privilege('service_role', 'leaders.merge_participants(uuid, uuid, text, text, text)', 'EXECUTE') s,
      has_function_privilege('anon', 'leaders.merge_participants(uuid, uuid, text, text, text)', 'EXECUTE') a,
      (select proconfig from pg_proc where oid = 'leaders.merge_participants(uuid, uuid, text, text, text)'::regprocedure) cfg`);
    expect(g).toEqual({ s: true, a: false, cfg: ['search_path=leaders, public'] });
  }, 60000);
});
