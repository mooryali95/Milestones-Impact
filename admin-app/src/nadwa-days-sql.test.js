// ترحيل 20261201500000 على قاعدة مؤقتة حقيقية (PGlite): كتابة الأيام في معاملة واحدة (workshop_days_apply)، والفهرس الفريد يحمي
// اليوم بلا مجموعة كما يحمي يوم المجموعة، ويوم خارج الدفعة يُلغي الخطة كلها، وإعادة التشغيل بلا أثر.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const NAME = '20261201500000_leaders_nadwa_days';
const SQL = readFileSync(join(__dirname, `../../supabase/migrations/${NAME}.sql`), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C1 = U(1), C2 = U(2), R = U(3), G1 = U(4);
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.cohorts (id uuid primary key);
  create table leaders.cohort_groups (id uuid primary key, cohort_id uuid);
  create table leaders.coaching_groups (id uuid primary key);
  create table leaders.workshop_sessions (id uuid primary key default gen_random_uuid(), requirement_id uuid not null, title_ar text not null,
    location_ar text, starts_at timestamptz, ends_at timestamptz, secret text not null, active boolean not null default true, mode text not null default 'in_person',
    join_url text, cohort_id uuid, capacity integer check (capacity is null or capacity between 1 and 10000), expert_id uuid,
    check ((starts_at is null and ends_at is null) or (starts_at is not null and ends_at is not null and ends_at > starts_at)));
  insert into leaders.cohorts values ('${C1}'), ('${C2}');
  insert into leaders.cohort_groups values ('${G1}', '${C1}');`;

async function db() { const d = new PGlite(); await d.exec(BEFORE); await d.exec(SQL); return d; }
const apply = (d, ops, { cohort = C1, req = R, group = null } = {}) => d.query('select leaders.workshop_days_apply($1, $2, $3, $4::jsonb) n', [cohort, req, group, JSON.stringify(ops)]);
const day = (key, extra = {}) => ({ op: 'create', secret: 's', day: { day_key: key, title_ar: key, starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', ...extra } });
const count = async (d) => (await d.query('select count(*)::int n from leaders.workshop_sessions')).rows[0].n;

describe(`ترحيل ${NAME}`, { timeout: 60000 }, () => {
  it('الخطة كلها في معاملة واحدة: خطوة أخيرة مرفوضة لا تترك ما قبلها', async () => {
    const d = await db();
    expect((await apply(d, [day('يوم 1'), day('يوم 2')], { group: G1 })).rows[0].n).toBe(2);
    await expect(apply(d, [day('يوم 3'), day('يوم 4', { ends_at: '2027-01-01T00:00:00Z' })], { group: G1 })).rejects.toThrow();
    expect(await count(d)).toBe(2);
  });

  it('اليوم بلا مجموعة محمي بالفهرس الفريد كيوم المجموعة، والمفتاح نفسه لمجموعة أخرى يُقبل', async () => {
    const d = await db();
    await apply(d, [day('يوم 1')]);
    await expect(apply(d, [day('يوم 2'), day('يوم 1')])).rejects.toThrow(/workshop_sessions_day_uidx/);
    expect(await count(d)).toBe(1);
    await apply(d, [day('يوم 1')], { group: G1 });
    await expect(apply(d, [day('يوم 1')], { group: G1 })).rejects.toThrow(/workshop_sessions_day_uidx/);
    expect(await count(d)).toBe(2);
  });

  it('التحديث والإلغاء لأيام الدفعة وحدها: يوم خارجها يُلغي الخطة كلها، ولا حذف', async () => {
    const d = await db();
    await apply(d, [day('يوم 1'), day('يوم 2')], { group: G1 });
    const [a, b] = (await d.query(`select id from leaders.workshop_sessions order by day_key`)).rows.map((r) => r.id);
    await expect(apply(d, [{ op: 'cancel', id: a }], { cohort: C2 })).rejects.toThrow(/outside cohort/);
    await expect(apply(d, [{ op: 'update', id: a, day: { day_goal_ar: 'هدف' } }, { op: 'cancel', id: U(99) }], { group: G1 })).rejects.toThrow(/outside cohort/);
    expect((await d.query(`select day_goal_ar from leaders.workshop_sessions where id = $1`, [a])).rows[0].day_goal_ar).toBe(null);
    await apply(d, [{ op: 'update', id: a, day: { day_goal_ar: 'هدف', capacity: 9 } }, { op: 'cancel', id: b }, { op: 'keep', id: a }], { group: G1 });
    const rows = (await d.query(`select day_key, active, day_goal_ar, capacity from leaders.workshop_sessions order by day_key`)).rows;
    expect(rows).toEqual([{ day_key: 'يوم 1', active: true, day_goal_ar: 'هدف', capacity: 9 }, { day_key: 'يوم 2', active: false, day_goal_ar: null, capacity: null }]);
    await expect(apply(d, [{ op: 'burn' }])).rejects.toThrow(/bad op/);
  });

  it('إعادة التشغيل بلا أثر، ولا علَم عد مخزّن على الدفعة', async () => {
    const d = await db();
    await apply(d, [day('يوم 1')]);
    await d.exec(SQL);
    expect(await count(d)).toBe(1);
    const cols = (await d.query(`select column_name from information_schema.columns where table_schema = 'leaders' and table_name = 'cohorts'`)).rows.map((r) => r.column_name);
    expect(cols).not.toContain('day_counting');
  });
});
