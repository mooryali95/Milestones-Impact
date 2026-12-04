// الترحيل 20261204140000: دمج الحسابين يمر بصلاحية الخادم (service_role) كما يستدعيه الإنتاج، بعد جداول الوثيقة الحية
// (سجل التقييمات وطلبات التعديل وخط الأساس) وتأكيد المدير. قبله كان أمر النقل يُرد في capstone_assessments لكل دمج.
// الصلاحيات تُحاكى كما في Supabase: للخادم كل شيء في المخطط (والصلاحيات الافتراضية للجداول الجديدة) ويتجاوز RLS، ثم تُعاد
// ترحيلات الجداول الجديدة فتسري صلاحياتها الصريحة (وتنشأ agreement_confirmations الغائبة عن اللقطة المودعة).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { PRELUDE } from '../../scripts/db/local-db.mjs';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const mig = (n) => read(`supabase/migrations/${n}.sql`);
const NAME = '20261204140000_leaders_merge_living_tables';
const SQL = mig(NAME);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const K = U(1), D = U(2), KV = U(11), DV = U(12), DV2 = U(13), KS = U(21), DS = U(22), MODEL = U(31);

async function setup({ fix = true } = {}) {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(read('supabase/schema/baseline.sql'));
  await db.exec(`alter role service_role bypassrls; grant usage on schema leaders to service_role;
    grant all on all tables in schema leaders to service_role; grant all on all sequences in schema leaders to service_role;
    alter default privileges in schema leaders grant all on tables to service_role;
    alter default privileges in schema leaders grant all on sequences to service_role;`);
  for (const n of ['20261203120100_leaders_agreement_manager_confirm', '20261204100000_leaders_capstone_assessments', '20261204100200_leaders_capstone_change_requests']) await db.exec(mig(n));
  if (fix) { await db.exec(SQL); await db.exec(SQL); }
  await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'keep@example.sa', 'قائد'), ($2, 'dup@example.sa', 'قائد')`, [K, D]);
  return db;
}

// الباقي بلا نسخ للوثيقة وله تقييم آلي وطلب مفتوح، والمكرر له خط أساس ونسخة تسليم وتقييماهما وطلب مفتوح وآخر مغلق وتأكيد مدير
async function seed(db) {
  await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot, origin) values
    ($1, $3, 1, 'baseline', '{}', 'auto'), ($2, $3, 2, 'submit', '{}', null)`, [DV, DV2, D]);
  const ins = (p, v, kind, d) => db.query(`insert into leaders.capstone_assessments (participant_id, version_id, kind, decision, score, rubric_fingerprint, scale)
    values ($1, $2, $3, $4, 75, 'X', '1:linear')`, [p, v, kind, d]);
  await ins(K, null, 'expert', 'accept'); await ins(D, DV, 'expert', 'baseline'); await ins(D, DV2, 'expert', 'request');
  await db.query(`insert into leaders.capstone_change_requests (participant_id, scope, chapters, reason, due_date, source, version_id, status, closed_at, close_version_id) values
    ($1, 'chapters', '{raid}', 'وضّح المالك', '2027-01-01', 'expert', null, 'open', null, null),
    ($2, 'whole', '{}', 'أعد الصياغة', '2027-01-01', 'admin', $3, 'open', null, null),
    ($2, 'chapters', '{raid}', 'سابق', '2026-11-01', 'expert', $4, 'closed', now(), $3)`, [K, D, DV2, DV]);
  await db.query(`insert into leaders.learning_models (id, dimension, key, title_ar) select $1, key, 'agreement', 'اتفاق التعلم' from leaders.dimensions limit 1`, [MODEL]);
  await db.query(`insert into leaders.model_submissions (id, participant_id, model_id) values ($1, $3, $4), ($2, $5, $4)`, [KS, DS, K, MODEL, D]);
  await db.query(`insert into leaders.agreement_confirmations (participant_id, submission_id, manager_name, confirmed_at) values ($1, $2, 'مدير', now())`, [D, DS]);
}

const owners = async (db, t) => (await db.query(`select participant_id p, count(*)::int n from leaders.${t} group by 1 order by 1`)).rows;

describe('دمج الحسابين بصلاحية الخادم بعد جداول الوثيقة الحية', () => {
  it('قبل الإصلاح: يُرد الدمج كله في سجل التقييمات، ولو لم يكن للمكرر فيه صف', async () => {
    const db = await setup({ fix: false });
    await db.exec('set role service_role');
    await expect(db.query(`select leaders.merge_participants($1, $2, 't')`, [K, D])).rejects.toThrow(/permission denied for table capstone_assessments/);
  }, 60000);

  it('بعده: الدمج والمعاينة والفك تمر، والصفوف تنتقل كما هي، وما سوى participant_id يبقى مردودًا', async () => {
    const db = await setup();
    await seed(db);
    const before = (await db.query(`select id, to_jsonb(a) - 'participant_id' j from leaders.capstone_assessments a order by id`)).rows;
    await db.exec('set role service_role');

    const { rows: [pv] } = await db.query(`select leaders.merge_preview($1, $2) r`, [K, D]);
    expect(pv.r.summary.capstone_assessments).toEqual({ moved: 2 });
    expect(await owners(db, 'capstone_assessments')).toEqual([{ p: K, n: 1 }, { p: D, n: 2 }]);
    expect(await owners(db, 'capstone_change_requests')).toEqual([{ p: K, n: 1 }, { p: D, n: 2 }]);

    const { rows: [m] } = await db.query(`select leaders.merge_participants($1, $2, 't') mid`, [K, D]);
    expect(await owners(db, 'capstone_assessments')).toEqual([{ p: K, n: 3 }]);
    expect(await owners(db, 'capstone_versions')).toEqual([{ p: K, n: 2 }]);
    // طلبان مفتوحان لحساب واحد ممنوعان: يبقى طلب الباقي، ويُحفظ طلب المكرر المفتوح في سجل الدمج ويُحذف، وينتقل المغلق
    expect(await owners(db, 'capstone_change_requests')).toEqual([{ p: K, n: 2 }]);
    expect(await owners(db, 'agreement_confirmations')).toEqual([{ p: K, n: 1 }]);
    // المحتوى كما هو: لا يتغير إلا participant_id
    expect((await db.query(`select id, to_jsonb(a) - 'participant_id' j from leaders.capstone_assessments a order by id`)).rows).toEqual(before);

    // ما سوى participant_id مردود للخادم، بالصلاحية وبالمحفز
    await expect(db.query(`update leaders.capstone_assessments set score = 100`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`update leaders.capstone_assessments set participant_id = $1, score = 100`, [D])).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
    await expect(db.query(`update leaders.capstone_assessments set decision = 'accept'`)).rejects.toThrow(/لا يُعدَّل/);
    await expect(db.query(`update leaders.capstone_assessments set participant_id = $1, note = 'غيره'`, [D])).rejects.toThrow(/لا يُعدَّل/);
    await db.exec('set role service_role');

    const { rows: [u] } = await db.query(`select leaders.unmerge_participants($1, 'system', 't') r`, [m.mid]);
    expect(u.r.skipped).toBe(0);
    expect(await owners(db, 'capstone_assessments')).toEqual([{ p: K, n: 1 }, { p: D, n: 2 }]);
    expect(await owners(db, 'capstone_change_requests')).toEqual([{ p: K, n: 1 }, { p: D, n: 2 }]);
    expect(await owners(db, 'capstone_versions')).toEqual([{ p: D, n: 2 }]);
    expect(await owners(db, 'agreement_confirmations')).toEqual([{ p: D, n: 1 }]);
    expect((await db.query(`select id, to_jsonb(a) - 'participant_id' j from leaders.capstone_assessments a order by id`)).rows).toEqual(before);
  }, 60000);

  it('الترحيل متسامح، يسجل اسمه، ولا يمس البيانات، والصلاحية عمود participant_id وحده', async () => {
    expect(SQL.split('\n').slice(0, 6).join('\n')).toMatch(/^-- deploy-gate: tolerant \S/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}') on conflict do nothing;`);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
    expect(code).toMatch(/grant update \(participant_id\) on leaders\.capstone_assessments to service_role/);
    const db = await setup();
    const { rows: [g] } = await db.query(`select has_table_privilege('service_role', 'leaders.capstone_assessments', 'UPDATE') tbl,
      has_column_privilege('service_role', 'leaders.capstone_assessments', 'participant_id', 'UPDATE') pid,
      has_column_privilege('service_role', 'leaders.capstone_assessments', 'score', 'UPDATE') score,
      has_column_privilege('anon', 'leaders.capstone_assessments', 'participant_id', 'UPDATE') anon`);
    expect(g).toEqual({ tbl: false, pid: true, score: false, anon: false });
  }, 60000);
});
