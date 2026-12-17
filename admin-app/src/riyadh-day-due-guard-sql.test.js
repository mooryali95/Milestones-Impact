// ترحيل 20261217100000 على قاعدة مؤقتة حقيقية (PGlite): فحص مدة العقد في pin_sponsor_seat بيوم الرياض لا UTC،
// وقيد طلب تعديل الوثيقة يرفض الموعد الفارغ (NULL) بدل أن يمرره، وإعادة التطبيق بلا خطأ.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const NAME = '20261217100000_leaders_riyadh_day_and_due_guard';
const SQL = readFileSync(join(__dirname, `../../supabase/migrations/${NAME}.sql`), 'utf8');
const PRE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key, status text not null default 'active');
  create table leaders.organizations (id uuid primary key, seats int, contract_starts date, contract_ends date, status text not null default 'active');
  create table leaders.entitlements (participant_id uuid, item text, source text, organization_id uuid, granted_by text, note text,
    value_cents int, currency text, revoked_at timestamptz, primary key (participant_id, item, source));
  create function leaders.org_seat_room(p_org uuid, p_participant uuid) returns boolean language sql as 'select true';
  create table leaders.capstone_change_requests (id uuid primary key, scope text not null default 'whole',
    chapters text[] not null default '{}', reason text not null default 'سبب', notes jsonb not null default '{}', due_date date,
    status text not null default 'open', source text not null default 'admin', created_by text, created_at timestamptz not null default now(),
    version_id uuid, closed_at timestamptz, closed_by text, close_version_id uuid);`;
const TRIGGER = `create trigger capstone_change_requests_guard before update on leaders.capstone_change_requests
  for each row execute function leaders.capstone_change_requests_guard();`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const RIYADH = `(now() at time zone 'Asia/Riyadh')::date`;

let db;
const q = async (s, p) => (await db.query(s, p)).rows;
const pin = async (p, o) => (await q(`select leaders.pin_sponsor_seat($1, $2, 100, 'SAR', 'n') as r`, [p, o]))[0].r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(PRE);
  await db.exec(SQL);
  await db.exec(TRIGGER);
  // جلسة بتوقيت UTC كقاعدة الإنتاج
  await db.exec(`set timezone = 'UTC'`);
}, 60_000);

describe(NAME, () => {
  it('الترحيل مسجل، ولا يُعاد تطبيقه بخطأ', async () => {
    expect(await q(`select name from leaders.schema_migrations`)).toEqual([{ name: NAME }]);
    await db.exec(SQL);
  });

  it('pin_sponsor_seat: لا current_date في جسمها، ومدة العقد تُقاس بيوم الرياض', async () => {
    const body = (await q(`select prosrc from pg_proc where proname = 'pin_sponsor_seat'`))[0].prosrc;
    expect(body).not.toMatch(/current_date/);
    expect(body).toMatch(/now\(\) at time zone 'Asia\/Riyadh'/);
    await q(`insert into leaders.participants (id) values ($1), ($2), ($3)`, [U(1), U(2), U(3)]);
    // يبدأ العقد اليوم بالرياض: داخل المدة ولو كان يوم UTC ما زال أمس
    await q(`insert into leaders.organizations (id, contract_starts) values ($1, ${RIYADH})`, [U(10)]);
    expect(await pin(U(1), U(10))).toBe('granted');
    // انتهى العقد أمس بالرياض: خارج المدة ولو كان يوم UTC ما زال آخر يوم فيه
    await q(`insert into leaders.organizations (id, contract_ends) values ($1, ${RIYADH} - 1)`, [U(11)]);
    expect(await pin(U(2), U(11))).toBe('after');
    await q(`insert into leaders.organizations (id, contract_starts) values ($1, ${RIYADH} + 1)`, [U(12)]);
    expect(await pin(U(3), U(12))).toBe('before');
  });

  it('pin_sponsor_seat: التوقيع والصلاحيات كما هي (service_role وحده)', async () => {
    const fn = 'leaders.pin_sponsor_seat(uuid, uuid, integer, text, text)';
    for (const r of ['anon', 'authenticated']) {
      expect((await q(`select has_function_privilege($1, $2, 'execute') as ok`, [r, fn]))[0].ok).toBe(false);
    }
    expect((await q(`select has_function_privilege('service_role', $1, 'execute') as ok`, [fn]))[0].ok).toBe(true);
  });

  it('قيد الطلب: يُؤخَّر الموعد وهو مفتوح، ولا يُفرَّغ ولا يُعطى من فراغ ولا يُقدَّم', async () => {
    await q(`insert into leaders.capstone_change_requests (id, due_date) values ($1, '2026-12-20'), ($2, null)`, [U(20), U(21)]);
    await q(`update leaders.capstone_change_requests set due_date = '2026-12-25' where id = $1`, [U(20)]);
    await expect(q(`update leaders.capstone_change_requests set due_date = null where id = $1`, [U(20)])).rejects.toThrow(/لا يُعدَّل/);
    await expect(q(`update leaders.capstone_change_requests set due_date = '2026-12-21' where id = $1`, [U(20)])).rejects.toThrow(/لا يُعدَّل/);
    await expect(q(`update leaders.capstone_change_requests set due_date = '2026-12-30' where id = $1`, [U(21)])).rejects.toThrow(/لا يُعدَّل/);
    expect((await q(`select due_date::text as d from leaders.capstone_change_requests where id = $1`, [U(20)]))[0].d).toBe('2026-12-25');
  });
});
