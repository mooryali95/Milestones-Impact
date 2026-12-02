// ترحيل 20261201710000 (حد المشاريع وطلب الترقية) على قاعدة مؤقتة حقيقية (PGlite): الحد يُفرض عند الإنشاء لا عند الحفظ،
// ولا يمس مشروعًا قائمًا، ودور المالك ومشاريع اللوحة خارجه، وطلب الترقية واحد معلّق، وقرار المالك يرفع الحد في معاملة.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const mig = (f) => readFileSync(join(__dirname, '../../supabase/migrations', f), 'utf8');
const MIGS = ['20261201320000_ecosystem_members.sql', '20261201510000_ecosystem_gateway.sql', '20261201520000_ecosystem_registry_tickets.sql', '20261201710000_ecosystem_project_limit.sql'].map(mig);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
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
  create table sspdf.project_members (id uuid primary key default gen_random_uuid(), project_id uuid not null, user_id uuid, role text, email text, created_at timestamptz not null default now());
  insert into auth.users (id, email) values ('${U(1)}', 'Sara@x.sa'), ('${U(2)}', 'owner@x.sa');
  insert into public.planner_profiles (id, email, status, role) values ('${U(1)}', 'Sara@x.sa', 'approved', 'member'), ('${U(2)}', 'owner@x.sa', 'approved', 'owner');`;

async function db() {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  for (const m of MIGS) await pg.exec(m);
  return pg;
}
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;
const add = (pg, id, owner = U(1), origin = 'native') => pg.query(`insert into public.planner_projects (id, owner, origin) values ($1, $2, $3)`, [id, owner, origin]);

describe('حد المشاريع في المخطِّط', () => {
  it('خمسة تمر والسادس يُرفض برسالة مميزة، وحفظ مشروع قائم ليس إنشاءً', async () => {
    const pg = await db();
    for (let i = 1; i <= 5; i += 1) await add(pg, `p${i}`);
    await expect(add(pg, 'p6')).rejects.toThrow(/ECO_PROJECT_LIMIT: بلغت حد المشاريع في حسابك \(5\)/);
    await pg.query(`insert into public.planner_projects (id, owner, name) values ('p3', '${U(1)}', 'حفظ') on conflict (id) do update set name = excluded.name`);
    expect(await one(pg, `(select name from public.planner_projects where id = 'p3')`)).toBe('حفظ');
    expect(await one(pg, `(select count(*)::int from public.planner_projects)`)).toBe(5);
  });

  it('دور المالك ومشاريع اللوحة خارج الحد، ومن تجاوزه قبل الترحيل يحتفظ بمشاريعه ويعدّلها', async () => {
    const pg = await db();
    for (let i = 1; i <= 8; i += 1) await add(pg, `o${i}`, U(2));
    for (let i = 1; i <= 5; i += 1) await add(pg, `p${i}`);
    await add(pg, 'm1', U(1), 'manzuma');
    await pg.exec(`alter table public.planner_projects disable trigger eco_planner_project_limit;
      insert into public.planner_projects (id, owner) values ('old6', '${U(1)}'), ('old7', '${U(1)}');
      alter table public.planner_projects enable trigger eco_planner_project_limit;`);
    await pg.exec(`update public.planner_projects set name = 'تعديل' where id = 'old7'`);
    await expect(add(pg, 'p9')).rejects.toThrow(/ECO_PROJECT_LIMIT/);
    expect(await one(pg, `public.eco_projects_used('sara@x.sa', 'planner')`)).toBe(7);
  });

  it('رفع الحد من الإدارة يفتح الإنشاء حتى الحد الجديد', async () => {
    const pg = await db();
    for (let i = 1; i <= 5; i += 1) await add(pg, `p${i}`);
    await pg.exec(`insert into public.eco_quotas (email, app, project_limit) values ('sara@x.sa', 'planner', 6)`);
    await add(pg, 'p6');
    await expect(add(pg, 'p7')).rejects.toThrow(/\(6\)/);
  });
});

describe('حد المشاريع في SSPDF', () => {
  const create = async (pg, email = 'sara@x.sa') => {
    const id = (await pg.query(`insert into sspdf.projects (name) values ('م') returning id`)).rows[0].id;
    await pg.query(`insert into sspdf.project_members (project_id, user_id, role, email) values ($1, '${U(1)}', 'admin', $2)`, [id, email]);
    return id;
  };
  it('منشئ المشروع يُحسب عليه، والمدعو مديرًا إلى مشروع قائم لا يُحسب عليه إنشاء', async () => {
    const pg = await db();
    const first = await create(pg);
    for (let i = 0; i < 4; i += 1) await create(pg);
    await expect(create(pg, 'Sara@x.sa')).rejects.toThrow(/ECO_PROJECT_LIMIT/);
    await pg.query(`insert into sspdf.project_members (project_id, role, email) values ($1, 'admin', 'guest@x.sa'), ($1, 'viewer', 'v@x.sa')`, [first]);
    const other = await create(pg, 'other@x.sa');
    await pg.query(`insert into sspdf.project_members (project_id, role, email) values ($1, 'admin', 'sara@x.sa')`, [other]);
    expect(await one(pg, `public.eco_projects_used('sara@x.sa', 'sspdf')`)).toBe(6);
  });
});

describe('طلب الترقية وقراره', () => {
  it('صاحب الجلسة يرى حده وما استعمله، ويطلب مرة واحدة، وبلا جلسة لا شيء', async () => {
    const pg = await db();
    for (let i = 1; i <= 5; i += 1) await add(pg, `p${i}`);
    expect(await one(pg, `public.eco_my_quota('planner')`)).toEqual({ ok: false });
    await pg.exec(`set test.uid = '${U(1)}'`);
    expect(await one(pg, `public.eco_my_quota('planner')`)).toEqual({ ok: true, limit: 5, used: 5, pending: false });
    expect(await one(pg, `public.eco_request_upgrade('planner')`)).toEqual({ ok: true, limit: 5, used: 5, pending: true });
    await pg.query(`select public.eco_request_upgrade('planner')`);
    expect(await one(pg, `(select count(*)::int from public.eco_upgrade_requests)`)).toBe(1);
    expect(await one(pg, `public.eco_request_upgrade('leaders')`)).toEqual({ ok: false });
  });

  it('المنح يكتب الحد ويغلق الطلب، والرفض يغلقه بلا حد، والمحسوم لا يُحسم ثانية', async () => {
    const pg = await db();
    await pg.exec(`set test.uid = '${U(1)}'`);
    await pg.query(`select public.eco_request_upgrade('planner')`);
    await pg.query(`select public.eco_request_upgrade('sspdf')`);
    const list = await one(pg, `public.eco_upgrades_admin()`);
    expect(list.map((r) => [r.app, r.status, r.limit]).sort()).toEqual([['planner', 'pending', 5], ['sspdf', 'pending', 5]]);
    const pid = list.find((r) => r.app === 'planner').id, sid = list.find((r) => r.app === 'sspdf').id;
    const after = await one(pg, `public.eco_upgrade_decide('${pid}', 10, 'admin@x.sa')`);
    expect(after.find((r) => r.id === pid)).toMatchObject({ status: 'granted', limit: 10, decided_by: 'admin@x.sa' });
    expect(await one(pg, `public.eco_project_limit('SARA@x.sa', 'planner')`)).toBe(10);
    await pg.query(`select public.eco_upgrade_decide('${sid}', null, 'admin@x.sa')`);
    expect(await one(pg, `public.eco_project_limit('sara@x.sa', 'sspdf')`)).toBe(5);
    await expect(pg.query(`select public.eco_upgrade_decide('${pid}', 20, 'a')`)).rejects.toThrow(/لا طلب معلّق/);
    expect(await one(pg, `public.eco_request_upgrade('planner')`)).toMatchObject({ limit: 10, pending: true });
    await expect(pg.query(`select public.eco_upgrade_decide('${sid}', 0, 'a')`)).rejects.toThrow();
  });
});

describe('الحماية', () => {
  it('الجدولان بـRLS وبلا منح، ودالتا صاحب الجلسة لـauthenticated وحده من غير الخادم، والباقي للخادم وحده', async () => {
    const pg = await db();
    await pg.exec(MIGS[3]);
    const f = Object.fromEntries((await pg.query(`select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('eco_my_quota', 'eco_request_upgrade', 'eco_upgrade_decide', 'eco_upgrades_admin', 'eco_project_limit', 'eco_projects_used')`)).rows.map((r) => [r.proname, [r.anon, r.auth]]));
    expect(f).toEqual({ eco_my_quota: [false, true], eco_request_upgrade: [false, true], eco_upgrade_decide: [false, false], eco_upgrades_admin: [false, false], eco_project_limit: [false, false], eco_projects_used: [false, false] });
    const t = (await pg.query(`select c.relname, c.relrowsecurity, has_table_privilege('authenticated', c.oid, 'select') as auth from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('eco_quotas', 'eco_upgrade_requests') order by 1`)).rows;
    expect(t).toEqual([{ relname: 'eco_quotas', relrowsecurity: true, auth: false }, { relname: 'eco_upgrade_requests', relrowsecurity: true, auth: false }]);
  });
});
