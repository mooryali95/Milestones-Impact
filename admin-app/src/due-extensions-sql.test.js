// ترحيل 20261215100000 على قاعدة مؤقتة حقيقية (PGlite): جدول تمديد موعد المرحلة بمفتاحه وقيد سببه وصلاحياته، وقيد طلب
// تعديل الوثيقة يسمح بتأخير موعده وحده ما دام مفتوحًا وكل قاعدة قبله كما هي، وإعادة التطبيق بلا خطأ.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261215100000_leaders_participant_due_extensions.sql'), 'utf8');
const PRE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key);
  create table leaders.programs (id uuid primary key);
  create table leaders.capstone_change_requests (id uuid primary key, participant_id uuid not null, scope text not null default 'whole',
    chapters text[] not null default '{}', reason text not null default 'سبب', notes jsonb not null default '{}', due_date date not null,
    status text not null default 'open', source text not null default 'admin', created_by text, created_at timestamptz not null default now(),
    version_id uuid, closed_at timestamptz, closed_by text, close_version_id uuid);`;
const TRIGGER = `create trigger capstone_change_requests_guard before update on leaders.capstone_change_requests
  for each row execute function leaders.capstone_change_requests_guard();`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(1), PROG = U(2), CR = U(3), CR2 = U(4);
const why = 'طلب المشارك مهلة لظرف صحي';

let db;
const q = async (s, p) => (await db.query(s, p)).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(PRE);
  await db.exec(SQL);
  await db.exec(TRIGGER);
  await q(`insert into leaders.participants values ($1)`, [P]);
  await q(`insert into leaders.programs values ($1)`, [PROG]);
  await q(`insert into leaders.capstone_change_requests (id, participant_id, due_date) values ($1, $2, '2026-12-20'), ($3, $2, '2026-12-20')`, [CR, P, CR2]);
}, 60_000);

describe('participant_due_extensions', () => {
  it('الترحيل مسجل، ولا يُعاد تطبيقه بخطأ', async () => {
    expect(await q(`select name from leaders.schema_migrations`)).toEqual([{ name: '20261215100000_leaders_participant_due_extensions' }]);
    await db.exec(SQL);
  });

  it('صف واحد لكل مشارك وبرنامج ومرحلة (والمتطلب فارغ للمرحلة)، والسبب عشرة أحرف على الأقل', async () => {
    const put = (stage, code, note) => q(`insert into leaders.participant_due_extensions (participant_id, program_id, stage_key, requirement_code, due_until, note)
      values ($1, $2, $3, $4, '2026-12-30', $5)`, [P, PROG, stage, code, note]);
    await q(`insert into leaders.participant_due_extensions (participant_id, program_id, stage_key, due_until, note) values ($1, $2, 'training', '2026-12-30', $3)`, [P, PROG, why]);
    expect((await q(`select requirement_code from leaders.participant_due_extensions`))[0].requirement_code).toBe('');
    await expect(put('training', '', why)).rejects.toThrow(/duplicate key/);
    await put('training', 'E-POST', why);
    await expect(put('apply', '', 'قصير')).rejects.toThrow(/check/);
    await expect(put('apply', '', 'x'.repeat(1001))).rejects.toThrow(/check/);
    await expect(q(`insert into leaders.participant_due_extensions (participant_id, program_id, stage_key, due_until, note) values ($1, $2, 'x', '2026-12-30', $3)`, [U(9), PROG, why])).rejects.toThrow(/foreign key/);
  });

  it('محمي: RLS مفعّل ولا صلاحية لـ anon ولا authenticated', async () => {
    expect((await q(`select relrowsecurity from pg_class where oid = 'leaders.participant_due_extensions'::regclass`))[0].relrowsecurity).toBe(true);
    for (const r of ['anon', 'authenticated']) {
      expect((await q(`select has_table_privilege($1, 'leaders.participant_due_extensions', 'select') as ok`, [r]))[0].ok).toBe(false);
    }
    expect((await q(`select has_table_privilege('service_role', 'leaders.participant_due_extensions', 'insert') as ok`))[0].ok).toBe(true);
  });
});

describe('capstone_change_requests_guard بعد الترحيل', () => {
  const setDue = (id, d) => q(`update leaders.capstone_change_requests set due_date = $2 where id = $1`, [id, d]);
  it('يُؤخَّر موعد الطلب المفتوح، ولا يُقدَّم ولا يبقى كما هو بتغيير', async () => {
    await setDue(CR, '2026-12-25');
    expect((await q(`select due_date::text d from leaders.capstone_change_requests where id = $1`, [CR]))[0].d).toBe('2026-12-25');
    await expect(setDue(CR, '2026-12-22')).rejects.toThrow(/لا يُعدَّل/);
  });
  it('بقية الحقول كما كانت لا تُعدَّل، ولا مع تأخير الموعد', async () => {
    await expect(q(`update leaders.capstone_change_requests set reason = 'آخر' where id = $1`, [CR])).rejects.toThrow(/لا يُعدَّل/);
    await expect(q(`update leaders.capstone_change_requests set due_date = '2026-12-28', scope = 'chapters' where id = $1`, [CR])).rejects.toThrow(/لا يُعدَّل/);
  });
  it('الإغلاق كما كان، والمغلق لا يُمدّ ولا يُعاد فتحه، ولا يُمدّ مع الإغلاق نفسه', async () => {
    await expect(q(`update leaders.capstone_change_requests set due_date = '2026-12-29', status = 'closed', closed_at = now() where id = $1`, [CR2])).rejects.toThrow(/لا يُعدَّل/);
    await q(`update leaders.capstone_change_requests set status = 'closed', closed_at = now() where id = $1`, [CR2]);
    await expect(setDue(CR2, '2026-12-30')).rejects.toThrow(/لا يُعدَّل/);
    await expect(q(`update leaders.capstone_change_requests set status = 'open', closed_at = null where id = $1`, [CR2])).rejects.toThrow(/لا يُعاد فتحه/);
  });
});
