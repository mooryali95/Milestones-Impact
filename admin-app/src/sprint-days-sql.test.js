// ترحيل 20261222110000 على قاعدة مؤقتة حقيقية (PGlite): أيام أنشطة ومجموعات عدة بالكاتب نفسه في معاملة واحدة، وأي عنصر يفشل يلغي
// الكل، ولا عنصر بلا نشاط أو مجموعة، والصلاحية لدور الخدمة وحده، وإعادة التشغيل بلا أثر
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const NAME = '20261222110000_leaders_sprint_days';
const SQL = readFileSync(join(__dirname, `../../supabase/migrations/${NAME}.sql`), 'utf8');
const BASE = readFileSync(join(__dirname, '../../supabase/schema/baseline.sql'), 'utf8');
const WRITER = /CREATE OR REPLACE FUNCTION leaders\.workshop_days_apply\([\s\S]*?\n\$function\$\n;/.exec(BASE)[0];
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(1), R1 = U(2), R2 = U(3), G1 = U(4), G2 = U(5);
const make = async () => {
  const d = new PGlite();
  await d.exec(`create role anon; create role authenticated; create role service_role; create schema leaders; grant usage on schema leaders to anon, service_role;
    create table leaders.schema_migrations (name text primary key);
    create table leaders.workshop_sessions (id uuid primary key default gen_random_uuid(), requirement_id uuid, cohort_id uuid, group_id uuid, active boolean, secret text, title_ar text, starts_at timestamptz,
      ends_at timestamptz, mode text, join_url text, location_ar text, capacity integer, expert_id uuid, day_key text, day_goal_ar text, day_moved_from timestamptz);
    create unique index workshop_sessions_day_uidx on leaders.workshop_sessions (cohort_id, requirement_id, group_id, day_key);
    ${WRITER}`);
  await d.exec(SQL); await d.exec(SQL);
  return d;
};
const day = (k = 'يوم 1') => ({ op: 'create', secret: 's', day: { day_key: k, title_ar: k, starts_at: '2027-01-10T06:00:00Z', ends_at: '2027-01-10T12:00:00Z' } });
const apply = (d, sets) => d.query('select leaders.workshop_days_apply_many($1, $2::jsonb) n', [C, JSON.stringify(sets)]);
const rows = async (d) => (await d.query('select requirement_id r, group_id g, day_key k from leaders.workshop_sessions order by 1, 2, 3')).rows;

describe('workshop_days_apply_many', () => {
  it('تكتب لكل نشاط ومجموعة، وتعيد العدد', async () => {
    const d = await make();
    const sets = [R1, R2].flatMap((requirement) => [G1, G2].map((group) => ({ requirement, group, ops: [day()] })));
    expect((await apply(d, sets)).rows[0].n).toBe(4);
    expect(await rows(d)).toHaveLength(4);
  });
  it('عنصر يفشل يلغي ما قبله، وعنصر بلا مجموعة أو نشاط يُرفض', async () => {
    const d = await make();
    await apply(d, [{ requirement: R2, group: G1, ops: [day()] }]);
    const before = await rows(d);
    await expect(apply(d, [{ requirement: R1, group: G1, ops: [day()] }, { requirement: R2, group: G1, ops: [day()] }])).rejects.toMatchObject({ code: '23505' });
    await expect(apply(d, [{ requirement: R1, group: G1, ops: [day()] }, { requirement: R1, ops: [day('يوم 2')] }])).rejects.toMatchObject({ code: '22023' });
    await expect(apply(d, { a: 1 })).rejects.toMatchObject({ code: '22023' });
    expect(await rows(d)).toEqual(before);
  });
  it('لدور الخدمة وحده', async () => {
    const d = await make();
    const can = async (r) => (await d.query("select has_function_privilege($1, 'leaders.workshop_days_apply_many(uuid, jsonb)', 'execute') x", [r])).rows[0].x;
    expect([await can('anon'), await can('authenticated'), await can('service_role')]).toEqual([false, false, true]);
  });
});
