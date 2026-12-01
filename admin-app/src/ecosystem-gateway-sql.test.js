// ترحيل 20261201330000 (بوابة المنظومة وصورة كل أداة) على قاعدة مؤقتة حقيقية (PGlite): الانضمام باختيار صاحب البريد وربط ما
// أكّده وحده، والخروج يفك الروابط، وحساب مربوط بعضو لا يُنتزع، وصورة الأداة أعداد بلا محتوى، والدوال لـservice_role وحده.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const mig = (f) => readFileSync(join(__dirname, '../../supabase/migrations', f), 'utf8');
const MIG1 = mig('20261201320000_ecosystem_members.sql');
const MIG = mig('20261201330000_ecosystem_gateway.sql');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key, full_name text, email text, status text not null default 'registered',
    is_demo boolean not null default false, created_at timestamptz not null default now());
  create table public.registrations (id text primary key, name text, email text not null, "registeredAt" timestamptz default now(), is_test boolean not null default false);
  create table public.planner_profiles (id uuid primary key, email text not null, status text not null default 'pending', role text not null default 'member',
    approved_at timestamptz, created_at timestamptz not null default now());
  create table public.planner_projects (id text primary key, name text, data jsonb, owner uuid not null, updated_at timestamptz not null default now());
  create table public.planner_project_shares (id uuid primary key default gen_random_uuid(), project_id text, shared_with uuid);
  create table public.admin_roles (id text primary key, name_ar text not null);
  create table public.admin_role_permissions (id serial primary key, role_id text not null, system text not null, permission text not null, unique (role_id, system, permission));`;
const SSPDF = `create schema sspdf;
  create table sspdf.projects (id uuid primary key, name text, status text default 'draft', created_at timestamptz not null default now(), updated_at timestamptz);
  create table sspdf.project_members (id uuid primary key default gen_random_uuid(), project_id uuid not null, user_id uuid, role text, email text, created_at timestamptz not null default now());`;
const DATA = `
  insert into leaders.participants (id, full_name, email, status, created_at) values ('${U(1)}', 'سارة', 'Sara@x.sa', 'enrolled', '2026-11-10');
  insert into public.registrations (id, email, "registeredAt", is_test) values ('r1', 'sara@x.sa', '2026-10-01', false), ('r9', 'omar@x.sa', '2026-10-02', true);
  insert into public.planner_profiles (id, email, status, role, created_at) values ('${U(9)}', 'SARA@x.sa', 'approved', 'owner', '2026-11-20'), ('${U(8)}', 'omar@x.sa', 'pending', 'member', '2026-11-21');
  insert into public.planner_projects (id, name, data, owner, updated_at) values ('p1', 'خطة سرية', '{"x":1}', '${U(9)}', '2026-11-28'), ('p2', 'أخرى', '{}', '${U(9)}', '2026-11-29');
  insert into public.planner_project_shares (project_id, shared_with) values ('p1', '${U(8)}');`;

async function db({ sspdf = true } = {}) {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  if (sspdf) await pg.exec(SSPDF);
  await pg.exec(MIG1); await pg.exec(MIG); await pg.exec(DATA);
  return pg;
}
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;

describe('عضوية المنظومة من التطبيق', () => {
  it('قبل الانضمام: ليس عضوًا، ويُعرف أين وُجد حسابه بالبريد بلا حساسية لحالة الحروف، وحساب الاختبار لا يُحسب', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_member_state('SARA@x.sa')`)).toEqual({ member: false, joined_at: null, found: { matrix: true, planner: true, sspdf: false }, links: [] });
    expect((await one(pg, `public.eco_member_state('omar@x.sa')`)).found).toEqual({ matrix: false, planner: true, sspdf: false });
  });

  it('الانضمام يربط تطبيق الدخول وما أكّده وحده، ولا يربط ما لم يؤكده ولا ما ليس له فيه حساب', async () => {
    const pg = await db();
    const s = await one(pg, `public.eco_join('Sara@x.sa', 'leaders', '${U(1)}', array['planner', 'sspdf', 'admin'])`);
    expect(s).toMatchObject({ member: true, links: ['leaders', 'planner'] });
    const rows = (await pg.query(`select m.email, m.origin_app, m.origin_via, l.app, l.ref from public.eco_members m join public.eco_links l on l.member_id = m.id order by l.app`)).rows;
    expect(rows).toEqual([
      { email: 'sara@x.sa', origin_app: 'leaders', origin_via: 'self', app: 'leaders', ref: U(1) },
      { email: 'sara@x.sa', origin_app: 'leaders', origin_via: 'self', app: 'planner', ref: U(9) },
    ]);
  });

  it('الانضمام مرتين بلا أثر زائد، والخروج يفك الروابط ويبقي سطر العضوية، والعودة تحفظ المصدر', async () => {
    const pg = await db();
    await pg.query(`select public.eco_join('sara@x.sa', 'leaders', '${U(1)}', array['matrix'])`);
    await pg.query(`select public.eco_join('sara@x.sa', 'leaders', '${U(1)}', array['matrix'])`);
    expect(await one(pg, `(select count(*)::int from public.eco_links)`)).toBe(2);
    expect(await one(pg, `public.eco_leave('sara@x.sa')`)).toMatchObject({ member: false, joined_at: null, links: [] });
    expect((await pg.query(`select count(*)::int as links, (select left_at is not null from public.eco_members) as gone from public.eco_links`)).rows[0]).toEqual({ links: 0, gone: true });
    const back = await one(pg, `public.eco_join('sara@x.sa', 'leaders', '${U(1)}')`);
    expect(back).toMatchObject({ member: true, links: ['leaders'] });
    expect(await one(pg, `(select origin_app from public.eco_members)`)).toBe('leaders');
  });

  it('حساب مربوط بعضو لا يُنتزع منه، والانضمام نفسه ينجح', async () => {
    const pg = await db();
    await pg.exec(`insert into public.eco_members (id, email, origin_app) values ('${U(70)}', 'other@x.sa', 'planner');
      insert into public.eco_links (member_id, app, ref) values ('${U(70)}', 'planner', '${U(9)}');`);
    const s = await one(pg, `public.eco_join('sara@x.sa', 'leaders', '${U(1)}', array['planner'])`);
    expect(s).toMatchObject({ member: true, links: ['leaders'] });
    expect(await one(pg, `(select member_id::text from public.eco_links where app = 'planner')`)).toBe(U(70));
  });

  it('SSPDF: يُربط بمعرّف الدخول إن وُجد وإلا بالبريد، وقبل وجود مخططه لا يُحسب', async () => {
    const pg = await db();
    await pg.exec(`insert into sspdf.projects (id, name) values ('${U(50)}', 'مشروع'), ('${U(51)}', 'آخر');
      insert into sspdf.project_members (project_id, user_id, role, email) values ('${U(50)}', '${U(9)}', 'admin', 'sara@x.sa'), ('${U(51)}', null, 'viewer', 'Sara@x.sa'), ('${U(51)}', null, 'viewer', 'lina@x.sa');`);
    expect(await one(pg, `public.eco_ref('sara@x.sa', 'sspdf')`)).toBe(U(9));
    expect(await one(pg, `public.eco_ref('lina@x.sa', 'sspdf')`)).toBe('lina@x.sa');
    expect(await one(pg, `public.eco_ref('none@x.sa', 'sspdf')`)).toBeNull();
    expect(await one(await db({ sspdf: false }), `public.eco_ref('sara@x.sa', 'sspdf')`)).toBeNull();
  });

  it('بلا بريد أو بلا حساب تطبيق الدخول يُرفض الانضمام', async () => {
    const pg = await db();
    await expect(pg.query(`select public.eco_join('', 'leaders', 'x')`)).rejects.toThrow(/eco_join/);
    await expect(pg.query(`select public.eco_join('a@x.sa', 'leaders', '')`)).rejects.toThrow(/eco_join/);
  });
});

describe('eco_admin_tool: صورة أداة واحدة للإدارة', () => {
  it('المخطِّط: صف لكل حساب بحالته وعدد مشاريعه، ولا اسم خطة ولا محتواها', async () => {
    const pg = await db();
    await pg.query(`select public.eco_join('sara@x.sa', 'leaders', '${U(1)}')`);
    const o = await one(pg, `public.eco_admin_tool('planner')`);
    expect(o.totals).toEqual({ accounts: 2, approved: 1, pending: 1, projects: 2, shares: 1 });
    const by = Object.fromEntries(o.people.map((p) => [p.email, p]));
    expect(by['sara@x.sa']).toMatchObject({ status: 'approved', role: 'owner', projects: 2, shared: 0, member: true });
    expect(by['omar@x.sa']).toMatchObject({ status: 'pending', projects: 0, shared: 1, last_at: null, member: false });
    expect(JSON.stringify(o)).not.toMatch(/خطة سرية|"data"|"name"/);
  });

  it('SSPDF: أعضاء بعدد مشاريعهم ومشاريع بحالتها وعدد أعضائها، بلا اسم مشروع، وقبل مخططه أصفار', async () => {
    const pg = await db();
    await pg.exec(`insert into sspdf.projects (id, name, status, created_at) values ('${U(50)}', 'اسم سري', 'evaluating', '2026-11-25'), ('${U(51)}', 'آخر', 'draft', '2026-11-26');
      insert into sspdf.project_members (project_id, user_id, role, email) values ('${U(50)}', '${U(9)}', 'admin', 'sara@x.sa'), ('${U(51)}', null, 'viewer', 'Sara@x.sa'), ('${U(51)}', null, 'admin', 'lina@x.sa');`);
    const o = await one(pg, `public.eco_admin_tool('sspdf')`);
    expect(o.totals).toEqual({ accounts: 2, projects: 2, memberships: 3, linked: 1 });
    const by = Object.fromEntries(o.people.map((p) => [p.email, p]));
    expect(by['sara@x.sa']).toMatchObject({ projects: 2, admin_of: 1, linked: true, member: false });
    expect(by['lina@x.sa']).toMatchObject({ projects: 1, admin_of: 1, linked: false });
    expect(o.projects.map((p) => [p.status, p.members])).toEqual([['draft', 2], ['evaluating', 1]]);
    expect(JSON.stringify(o)).not.toMatch(/اسم سري|"name"/);
    const empty = await one(await db({ sspdf: false }), `public.eco_admin_tool('sspdf')`);
    expect(empty).toEqual({ people: [], projects: [], totals: { accounts: 0, projects: 0, memberships: 0, linked: 0 } });
  });

  it('أداة غير معروفة تُرفض', async () => {
    await expect((await db()).query(`select public.eco_admin_tool('leaders')`)).rejects.toThrow(/eco_admin_tool/);
  });
});

describe('الحماية', () => {
  it('الدوال الخمس لـservice_role وحده، وإعادة تشغيل الترحيل بلا أثر', async () => {
    const pg = await db();
    await pg.exec(MIG);
    const rows = (await pg.query(`select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
        has_function_privilege('service_role', p.oid, 'execute') as svc, p.prosecdef as definer, array_to_string(p.proconfig, ',') as cfg
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('eco_ref', 'eco_member_state', 'eco_join', 'eco_leave', 'eco_admin_tool') order by 1`)).rows;
    expect(rows.map((r) => r.proname)).toEqual(['eco_admin_tool', 'eco_join', 'eco_leave', 'eco_member_state', 'eco_ref']);
    for (const r of rows) expect(r).toMatchObject({ anon: false, auth: false, svc: true, definer: true, cfg: 'search_path=public, pg_temp' });
  });
});
