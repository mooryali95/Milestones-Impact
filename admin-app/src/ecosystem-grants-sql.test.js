// ترحيل 20261203150000 (سجل منح الأدوات) على قاعدة مؤقتة حقيقية (PGlite): المنح لأداة يُعبر إليها بتذكرة وحدها،
// والمنتهية والمفصولة لا تُحسب، والسحب يحذف الصف وحده، ولا يصل الجدول ولا دواله زائر ولا مستخدم.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const mig = (f) => readFileSync(join(__dirname, '../../supabase/migrations', f), 'utf8');
const MIGS = ['20261201320000_ecosystem_members.sql', '20261201510000_ecosystem_gateway.sql', '20261201520000_ecosystem_registry_tickets.sql', '20261201530000_ecosystem_sso_on.sql', '20261203150000_ecosystem_grants.sql'].map(mig);
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create schema auth; create schema sspdf;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key, full_name text, email text, status text not null default 'registered', is_demo boolean not null default false, created_at timestamptz not null default now());
  create table public.registrations (id text primary key, name text, email text not null, "registeredAt" timestamptz default now(), is_test boolean not null default false);
  create table public.planner_profiles (id uuid primary key, email text not null, status text not null default 'pending', role text not null default 'member', approved_at timestamptz, created_at timestamptz not null default now());
  create table public.planner_projects (id text primary key, name text default '', data jsonb not null default '{}', owner uuid not null, origin text not null default 'native', updated_at timestamptz not null default now());
  create table public.planner_project_shares (id uuid primary key default gen_random_uuid(), project_id text, shared_with uuid);
  create table public.admin_roles (id text primary key, name_ar text not null);
  create table public.admin_role_permissions (id serial primary key, role_id text not null, system text not null, permission text not null, unique (role_id, system, permission));
  create table sspdf.projects (id uuid primary key default gen_random_uuid(), name text);
  create table sspdf.project_members (id uuid primary key default gen_random_uuid(), project_id uuid not null, user_id uuid, role text, email text, created_at timestamptz not null default now());`;

async function db() {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  for (const m of MIGS) await pg.exec(m);
  return pg;
}
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;

describe('سجل منح الأدوات', () => {
  it('المنح يفتح الأداة للحساب ببريده بحروف صغيرة، وتكراره صف واحد', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_granted('sara@x.sa')`)).toEqual([]);
    await pg.query(`select public.eco_grant_set(' Sara@X.sa ', 'planner', 'owner@x.sa')`);
    await pg.query(`select public.eco_grant_set('sara@x.sa', 'planner', 'owner@x.sa')`);
    await pg.query(`select public.eco_grant_set('sara@x.sa', 'sspdf', 'owner@x.sa')`);
    expect(await one(pg, `public.eco_granted('SARA@x.sa')`)).toEqual(['planner', 'sspdf']);
    expect(await one(pg, `(select count(*)::int from public.eco_grants)`)).toBe(2);
    expect(await one(pg, `public.eco_granted('other@x.sa')`)).toEqual([]);
  });

  it('لا تُمنح أداة بلا عبور بتذكرة ولا مصدر الهوية ولا مجهولة ولا مفصولة، ولا بريد فاسد ولا انتهاء مضى', async () => {
    const pg = await db();
    for (const app of ['matrix', 'leaders', 'nothing']) await expect(pg.query(`select public.eco_grant_set('a@x.sa', $1, 'o')`, [app])).rejects.toThrow(/أداة لا تُمنح/);
    await pg.exec(`update public.eco_apps set connected = false where key = 'sspdf'`);
    await expect(pg.query(`select public.eco_grant_set('a@x.sa', 'sspdf', 'o')`)).rejects.toThrow(/أداة لا تُمنح/);
    await expect(pg.query(`select public.eco_grant_set('not-an-email', 'planner', 'o')`)).rejects.toThrow(/eco_grants_email_shape_chk/);
    await expect(pg.query(`select public.eco_grant_set('a@x.sa', 'planner', 'o', now() - interval '1 day')`)).rejects.toThrow(/انتهاء مضى/);
    expect(await one(pg, `(select count(*)::int from public.eco_grants)`)).toBe(0);
  });

  it('المنتهية لا تُحسب وتبقى ظاهرة للإدارة، والمفصولة لا تُحسب حتى تُوصل', async () => {
    const pg = await db();
    await pg.query(`select public.eco_grant_set('a@x.sa', 'planner', 'o', now() + interval '1 day')`);
    await pg.query(`select public.eco_grant_set('a@x.sa', 'sspdf', 'o')`);
    await pg.exec(`update public.eco_grants set expires_at = now() - interval '1 minute' where app = 'planner'`);
    expect(await one(pg, `public.eco_granted('a@x.sa')`)).toEqual(['sspdf']);
    const list = await one(pg, `public.eco_grants_admin()`);
    expect(list.map((g) => [g.app, g.active])).toEqual([['sspdf', true], ['planner', false]]);
    await pg.exec(`update public.eco_apps set connected = false where key = 'sspdf'`);
    expect(await one(pg, `public.eco_granted('a@x.sa')`)).toEqual([]);
  });

  it('السحب يحذف الصف وحده، وسحب ما ليس موجودًا خطأ', async () => {
    const pg = await db();
    await pg.query(`select public.eco_grant_set('a@x.sa', 'planner', 'o')`);
    await pg.query(`select public.eco_grant_set('b@x.sa', 'planner', 'o')`);
    const left = await one(pg, `public.eco_grant_revoke('A@x.sa', 'planner')`);
    expect(left.map((g) => g.email)).toEqual(['b@x.sa']);
    await expect(pg.query(`select public.eco_grant_revoke('a@x.sa', 'planner')`)).rejects.toThrow(/لا منحة/);
  });

  it('الجدول ودواله للخادم وحده', async () => {
    const pg = await db();
    expect(await one(pg, `(select relrowsecurity from pg_class where oid = 'public.eco_grants'::regclass)`)).toBe(true);
    for (const r of ['anon', 'authenticated']) {
      expect(await one(pg, `has_table_privilege('${r}', 'public.eco_grants', 'select')`)).toBe(false);
      for (const f of ['eco_granted(text)', 'eco_grants_admin()', 'eco_grant_set(text, text, text, timestamptz)', 'eco_grant_revoke(text, text)']) {
        expect(await one(pg, `has_function_privilege('${r}', 'public.${f}', 'execute')`)).toBe(false);
      }
    }
    expect(await one(pg, `has_function_privilege('service_role', 'public.eco_granted(text)', 'execute')`)).toBe(true);
    expect(await one(pg, `(select count(*)::int from leaders.schema_migrations where name = '20261203150000_ecosystem_grants')`)).toBe(1);
  });
});
