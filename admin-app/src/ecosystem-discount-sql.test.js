// ترحيل 20261205160000 (خصم القادم من أداة) على قاعدة مؤقتة حقيقية (PGlite): النسبة في إعداد الدفع بحدها، والمنشأ
// يُقرأ لعضو قائم وحده، ولا يقرؤه anon ولا authenticated، وإعادة التطبيق لا تغيّر نسبة عدّلها المالك.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261205160000_ecosystem_origin_discount.sql'), 'utf8');
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.payment_settings (id boolean primary key default true check (id), enabled boolean not null default false, program_cents integer not null default 9900);
  insert into leaders.payment_settings (id) values (true);
  create table public.eco_members (id uuid primary key default gen_random_uuid(), email text not null unique, origin_app text not null, left_at timestamptz);
  insert into public.eco_members (email, origin_app, left_at) values ('a@x.sa', 'planner', null), ('b@x.sa', 'leaders', null), ('c@x.sa', 'sspdf', now());`;
async function db() { const pg = new PGlite(); await pg.exec(BEFORE); await pg.exec(SQL); return pg; }
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;

describe('خصم القادم من أداة: الترحيل', () => {
  it('النسبة 20 عند التطبيق، بحد من 0 إلى 90، وإعادة التطبيق لا تمس ما عدّله المالك ولو كان صفرًا', async () => {
    const pg = await db();
    expect(await one(pg, '(select eco_discount_pct from leaders.payment_settings)')).toBe(20);
    await expect(pg.exec('update leaders.payment_settings set eco_discount_pct = 91')).rejects.toThrow();
    await expect(pg.exec('update leaders.payment_settings set eco_discount_pct = -1')).rejects.toThrow();
    for (const n of [35, 0]) {
      await pg.exec(`update leaders.payment_settings set eco_discount_pct = ${n}`);
      await pg.exec(SQL);
      expect(await one(pg, '(select eco_discount_pct from leaders.payment_settings)')).toBe(n);
    }
    expect(await one(pg, `(select count(*)::int from leaders.schema_migrations where name = '20261205160000_ecosystem_origin_discount')`)).toBe(1);
  });

  it('المنشأ لعضو قائم وحده، بلا حساسية لحالة الحروف، وnull لمن غادر أو لم ينضم', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_origin(' A@X.sa ')`)).toBe('planner');
    expect(await one(pg, `public.eco_origin('b@x.sa')`)).toBe('leaders');
    expect(await one(pg, `public.eco_origin('c@x.sa')`)).toBeNull();
    expect(await one(pg, `public.eco_origin('none@x.sa')`)).toBeNull();
    expect(await one(pg, `public.eco_origin(null)`)).toBeNull();
  });

  it('الدالة لدور الخدمة وحده', async () => {
    const pg = await db();
    for (const [role, can] of [['anon', false], ['authenticated', false], ['service_role', true]]) {
      expect(await one(pg, `has_function_privilege('${role}', 'public.eco_origin(text)', 'execute')`)).toBe(can);
    }
  });
});
