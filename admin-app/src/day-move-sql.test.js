// ترحيل 20261201600000 على قاعدة مؤقتة حقيقية (PGlite) بعد 20261201500000: الدالة الواحدة تكتب الموعد السابق لليوم المنقول حين
// يُمرر، ولا تمسه حين لا يُمرر، وإعادة التشغيل بلا أثر.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const read = (n) => readFileSync(join(__dirname, `../../supabase/migrations/${n}.sql`), 'utf8');
const BASE = read('20261201500000_leaders_nadwa_days');
const SQL = read('20261201600000_leaders_day_move');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C1 = U(1), R = U(3), G1 = U(4);
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.cohorts (id uuid primary key);
  create table leaders.cohort_groups (id uuid primary key, cohort_id uuid);
  create table leaders.coaching_groups (id uuid primary key);
  create table leaders.workshop_sessions (id uuid primary key default gen_random_uuid(), requirement_id uuid not null, title_ar text not null,
    location_ar text, starts_at timestamptz, ends_at timestamptz, secret text not null, active boolean not null default true, mode text not null default 'in_person',
    join_url text, cohort_id uuid, capacity integer, expert_id uuid);
  insert into leaders.cohorts values ('${C1}');
  insert into leaders.cohort_groups values ('${G1}', '${C1}');`;
const apply = (d, ops) => d.query('select leaders.workshop_days_apply($1, $2, $3, $4::jsonb) n', [C1, R, G1, JSON.stringify(ops)]);

describe('ترحيل 20261201600000_leaders_day_move', { timeout: 60000 }, () => {
  it('النقل يكتب الموعد السابق، والتحرير بلا المفتاح لا يمسه، ولا حذف، وإعادة التشغيل بلا أثر', async () => {
    const d = new PGlite();
    await d.exec(BEFORE); await d.exec(BASE); await d.exec(SQL); await d.exec(SQL);
    await apply(d, [{ op: 'create', secret: 's', day: { day_key: 'يوم 1', title_ar: 'أ', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' } }]);
    const id = (await d.query('select id from leaders.workshop_sessions')).rows[0].id;
    await apply(d, [{ op: 'update', id, day: { starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z', day_moved_from: '2027-01-03T06:00:00Z' } }]);
    let r = (await d.query('select starts_at, day_moved_from, day_key, active from leaders.workshop_sessions')).rows[0];
    expect([new Date(r.starts_at).toISOString(), new Date(r.day_moved_from).toISOString(), r.day_key, r.active]).toEqual(['2027-01-05T06:00:00.000Z', '2027-01-03T06:00:00.000Z', 'يوم 1', true]);
    await apply(d, [{ op: 'update', id, day: { day_goal_ar: 'هدف' } }, { op: 'cancel', id }]);
    r = (await d.query('select day_moved_from, active, count(*) over () n from leaders.workshop_sessions')).rows[0];
    expect([new Date(r.day_moved_from).toISOString(), r.active, r.n]).toEqual(['2027-01-03T06:00:00.000Z', false, 1]);
    expect((await d.query("select count(*)::int n from leaders.schema_migrations where name = '20261201600000_leaders_day_move'")).rows[0].n).toBe(1);
  });
});
