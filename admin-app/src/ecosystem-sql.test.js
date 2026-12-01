// ترحيل 20261201320000 (عضوية المنظومة والصورة الشاملة) على قاعدة مؤقتة حقيقية (PGlite): الدالة تجمع الأشخاص بالبريد من
// جداول كل تطبيق بلا نسخ، وتستثني التجريبي والاختبار، وتعمل قبل وجود مخطط sspdf وبعده، والجدولان والدالة للدوال وحدها.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const MIG = readFileSync(join(__dirname, '../../supabase/migrations/20261201320000_ecosystem_members.sql'), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key, full_name text, email text, status text not null default 'registered',
    is_demo boolean not null default false, created_at timestamptz not null default now());
  create table public.registrations (id text primary key, name text, email text not null, "registeredAt" timestamptz default now(), is_test boolean not null default false);
  create table public.planner_profiles (id uuid primary key, email text not null, status text not null default 'pending', role text not null default 'member', created_at timestamptz not null default now());
  create table public.admin_roles (id text primary key, name_ar text not null);
  create table public.admin_role_permissions (id serial primary key, role_id text not null, system text not null, permission text not null, unique (role_id, system, permission));
  insert into public.admin_roles values ('super_admin', 'مدير عام');`;
const SSPDF = `create schema sspdf;
  create table sspdf.projects (id uuid primary key, name text);
  create table sspdf.project_members (id uuid primary key default gen_random_uuid(), project_id uuid not null, user_id uuid, role text, email text, created_at timestamptz not null default now());`;
const DATA = `
  insert into leaders.participants (id, full_name, email, status, is_demo, created_at) values
    ('${U(1)}', 'سارة', 'Sara@x.sa', 'enrolled', false, '2026-11-10'),
    ('${U(2)}', 'عمر', 'omar@x.sa', 'placed', false, '2026-11-12'),
    ('${U(3)}', 'تجريبي', 'demo@x.sa', 'enrolled', true, '2026-11-01');
  insert into public.registrations (id, email, "registeredAt", is_test) values
    ('r1', 'sara@x.sa', '2026-10-01', false), ('r2', 'lina@x.sa', '2026-10-05', false), ('r3', 'test@x.sa', '2026-10-06', true);
  insert into public.planner_profiles (id, email, status, created_at) values ('${U(9)}', 'omar@x.sa', 'approved', '2026-11-20');`;

async function db({ sspdf = true } = {}) {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  if (sspdf) await pg.exec(SSPDF);
  await pg.exec(MIG);
  await pg.exec(DATA);
  return pg;
}
const overview = async (pg) => (await pg.query('select public.eco_admin_overview() as o')).rows[0].o;
const by = (o) => Object.fromEntries(o.people.map((p) => [p.email, p]));

describe('eco_admin_overview: الصورة الشاملة من جداول التطبيقات', () => {
  it('صف لكل بريد، يجمع وجوده بين التطبيقات بلا حساسية لحالة الحروف، ويستثني التجريبي والاختبار', async () => {
    const pg = await db();
    await pg.exec(`insert into sspdf.projects values ('${U(50)}', 'مشروع'), ('${U(51)}', 'آخر');
      insert into sspdf.project_members (project_id, user_id, role, email, created_at) values
        ('${U(50)}', '${U(9)}', 'admin', 'omar@x.sa', '2026-11-25'), ('${U(51)}', null, 'viewer', 'OMAR@x.sa', '2026-11-26');`);
    const o = await overview(pg);
    const p = by(o);
    expect(Object.keys(p).sort()).toEqual(['lina@x.sa', 'omar@x.sa', 'sara@x.sa']);
    expect(p['sara@x.sa']).toMatchObject({ name: 'سارة', leaders: 'enrolled', matrix: true, planner: null, sspdf: 0, member: null });
    expect(p['omar@x.sa']).toMatchObject({ leaders: 'placed', matrix: false, planner: 'approved', sspdf: 2 });
    expect(p['lina@x.sa']).toMatchObject({ name: null, leaders: null, matrix: true, sspdf: 0 });
    expect(o.sspdf).toEqual({ projects: 2, members: 2, linked: 1 });
  });

  it('قبل وجود مخطط sspdf تعمل الدالة وتعدّه صفرًا', async () => {
    const o = await overview(await db({ sspdf: false }));
    expect(o.sspdf).toEqual({ projects: 0, members: 0, linked: 0 });
    expect(o.people).toHaveLength(3);
  });

  it('العضو يظهر بمصدره وروابطه، ومن ليس في تطبيق يظهر بعضويته وحدها', async () => {
    const pg = await db();
    await pg.exec(`insert into public.eco_members (id, email, origin_app, origin_via, joined_at) values
        ('${U(70)}', 'sara@x.sa', 'leaders', 'self', '2026-12-02'), ('${U(71)}', 'guest@x.sa', 'planner', 'invite', '2026-12-03');
      insert into public.eco_links (member_id, app, ref) values ('${U(70)}', 'leaders', '${U(1)}'), ('${U(70)}', 'matrix', 'r1');`);
    const p = by(await overview(pg));
    expect(p['sara@x.sa'].member).toMatchObject({ origin_app: 'leaders', origin_via: 'self', left_at: null, links: ['leaders', 'matrix'] });
    expect(p['guest@x.sa']).toMatchObject({ leaders: null, matrix: false, member: { origin_app: 'planner', origin_via: 'invite', links: [] } });
  });
});

describe('الحماية والقيود', () => {
  it('الجدولان بـRLS وبلا منح لـanon ولا authenticated، والدالة لـservice_role وحده', async () => {
    const pg = await db();
    const t = (await pg.query(`select c.relname, c.relrowsecurity,
        has_table_privilege('anon', c.oid, 'select') as anon, has_table_privilege('authenticated', c.oid, 'select') as auth
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('eco_members', 'eco_links') order by 1`)).rows;
    expect(t).toEqual([
      { relname: 'eco_links', relrowsecurity: true, anon: false, auth: false },
      { relname: 'eco_members', relrowsecurity: true, anon: false, auth: false },
    ]);
    const f = (await pg.query(`select has_function_privilege('anon', 'public.eco_admin_overview()', 'execute') as anon,
      has_function_privilege('authenticated', 'public.eco_admin_overview()', 'execute') as auth,
      has_function_privilege('service_role', 'public.eco_admin_overview()', 'execute') as svc`)).rows[0];
    expect(f).toEqual({ anon: false, auth: false, svc: true });
  });

  it('البريد بحروف صغيرة ولا يتكرر، والمصدر والتطبيق من القائمة، وحساب التطبيق لا يُربط بعضوين', async () => {
    const pg = await db();
    await pg.exec(`insert into public.eco_members (id, email, origin_app) values ('${U(70)}', 'a@x.sa', 'leaders'), ('${U(71)}', 'b@x.sa', 'matrix')`);
    await expect(pg.exec(`insert into public.eco_members (email, origin_app) values ('A@x.sa', 'leaders')`)).rejects.toThrow(/eco_members_email_lower_chk/);
    await expect(pg.exec(`insert into public.eco_members (email, origin_app) values ('a@x.sa', 'leaders')`)).rejects.toThrow(/eco_members_email_key/);
    await expect(pg.exec(`insert into public.eco_members (email, origin_app) values ('c@x.sa', 'admin')`)).rejects.toThrow(/eco_members_origin_app_chk/);
    await pg.exec(`insert into public.eco_links (member_id, app, ref) values ('${U(70)}', 'planner', 'acct-1')`);
    await expect(pg.exec(`insert into public.eco_links (member_id, app, ref) values ('${U(71)}', 'planner', 'acct-1')`)).rejects.toThrow(/eco_links_app_ref_key/);
  });

  it('إعادة تشغيل الترحيل بلا أثر، وصلاحية ECO:read للمدير العام مرة واحدة', async () => {
    const pg = await db();
    await pg.exec(MIG);
    const n = (await pg.query(`select count(*)::int as n from public.admin_role_permissions where role_id = 'super_admin' and system = 'ECO' and permission = 'read'`)).rows[0].n;
    expect(n).toBe(1);
  });
});
