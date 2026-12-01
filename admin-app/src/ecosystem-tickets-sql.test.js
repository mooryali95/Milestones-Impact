// ترحيل 20261201520000 (سجل المنتجات وتذاكر العبور) على قاعدة مؤقتة حقيقية (PGlite): منتج جديد صف جديد، والفصل يوقف الظهور
// والعبور بلا حذف، والتذكرة لمرة واحدة ولأداة بعينها وقصيرة العمر، والمدفوع يبقى مدفوعًا، وحساب المخطِّط يُعتمد للمستحق وحده.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const mig = (f) => readFileSync(join(__dirname, '../../supabase/migrations', f), 'utf8');
const MIGS = ['20261201320000_ecosystem_members.sql', '20261201510000_ecosystem_gateway.sql', '20261201520000_ecosystem_registry_tickets.sql'].map(mig);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const H = (c) => c.repeat(64);
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create schema auth;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
  create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key, full_name text, email text, status text not null default 'registered',
    is_demo boolean not null default false, created_at timestamptz not null default now());
  create table public.registrations (id text primary key, name text, email text not null, "registeredAt" timestamptz default now(), is_test boolean not null default false);
  create table public.planner_profiles (id uuid primary key, email text not null, status text not null default 'pending', role text not null default 'member',
    approved_at timestamptz, created_at timestamptz not null default now());
  create table public.planner_projects (id text primary key, name text, data jsonb, owner uuid not null, updated_at timestamptz not null default now());
  create table public.planner_project_shares (id uuid primary key default gen_random_uuid(), project_id text, shared_with uuid);
  create table public.admin_roles (id text primary key, name_ar text not null);
  create table public.admin_role_permissions (id serial primary key, role_id text not null, system text not null, permission text not null, unique (role_id, system, permission));
  insert into public.admin_roles values ('super_admin', 'مدير عام');`;
const DATA = `
  insert into leaders.participants (id, full_name, email, status) values ('${U(1)}', 'سارة', 'sara@x.sa', 'enrolled'), ('${U(2)}', 'عمر', 'omar@x.sa', 'placed');
  insert into auth.users (id, email) values ('${U(8)}', 'omar@x.sa'), ('${U(7)}', 'lina@x.sa');
  insert into public.planner_profiles (id, email, status) values ('${U(8)}', 'omar@x.sa', 'approved'), ('${U(7)}', 'lina@x.sa', 'pending');`;

async function db() {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  for (const m of MIGS) await pg.exec(m);
  await pg.exec(DATA);
  await pg.exec(`update public.eco_apps set sso = true where key = 'planner'`);
  await pg.query(`select public.eco_join('sara@x.sa', 'leaders', '${U(1)}')`);
  await pg.query(`select public.eco_join('omar@x.sa', 'leaders', '${U(2)}', array['planner'])`);
  return pg;
}
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;

describe('سجل المنتجات', () => {
  it('الأربعة مسجلة بترتيبها وبواباتها، والحال يحملها مع ما وُجد للعضو', async () => {
    const pg = await db();
    const s = await one(pg, `public.eco_member_state('omar@x.sa')`);
    expect(s.apps.map((a) => [a.key, a.gate])).toEqual([['leaders', 'home'], ['planner', 'program'], ['sspdf', 'program'], ['matrix', 'subscription']]);
    expect(s.found).toEqual({ planner: true, sspdf: false, matrix: false });
    expect(s.links).toEqual(['leaders', 'planner']);
  });

  it('منتج جديد صف جديد: يظهر للأعضاء ويُقبل مصدرًا ورابطًا بلا تعديل قيد', async () => {
    const pg = await db();
    await pg.exec(`insert into public.eco_apps (key, name_ar, url, gate, sort) values ('notes', 'المذكرات', 'https://notes.sunkvalue.com', 'free', 50)`);
    expect((await one(pg, `public.eco_member_state('sara@x.sa')`)).apps.map((a) => a.key)).toEqual(['leaders', 'planner', 'sspdf', 'matrix', 'notes']);
    await pg.exec(`insert into public.eco_members (email, origin_app) values ('new@x.sa', 'notes')`);
    await expect(pg.exec(`insert into public.eco_members (email, origin_app) values ('bad@x.sa', 'ghost')`)).rejects.toThrow(/eco_members_origin_app_fkey/);
  });

  it('الفصل يخفي المنتج ويوقف عبوره ويحرق تذاكره، ولا يحذف رابطًا. والوصل يعيده كما كان', async () => {
    const pg = await db();
    await pg.query(`select public.eco_ticket_issue('omar@x.sa', 'planner', '${H('a')}', false)`);
    const apps = await one(pg, `public.eco_app_set('planner', false, 'admin@x.sa')`);
    expect(apps.find((a) => a.key === 'planner')).toMatchObject({ connected: false, changed_by: 'admin@x.sa', links: 1 });
    const s = await one(pg, `public.eco_member_state('omar@x.sa')`);
    expect(s.apps.map((a) => a.key)).toEqual(['leaders', 'sspdf', 'matrix']);
    expect(s.links).toEqual(['leaders']);
    expect(await one(pg, `public.eco_ticket_redeem('${H('a')}', 'planner')`)).toEqual({ ok: false });
    expect(await one(pg, `public.eco_ticket_issue('omar@x.sa', 'planner', '${H('b')}', false)`)).toMatchObject({ ok: false, reason: 'disconnected' });
    expect(await one(pg, `(select count(*)::int from public.eco_links where app = 'planner')`)).toBe(1);
    await pg.query(`select public.eco_app_set('planner', true, 'admin@x.sa')`);
    expect((await one(pg, `public.eco_member_state('omar@x.sa')`)).links).toEqual(['leaders', 'planner']);
  });

  it('مصدر الهوية لا يُفصل، والمنتج المجهول يُرفض', async () => {
    const pg = await db();
    await expect(pg.query(`select public.eco_app_set('leaders', false, 'a')`)).rejects.toThrow(/الهوية/);
    await expect(pg.query(`select public.eco_app_set('ghost', false, 'a')`)).rejects.toThrow(/غير معروف/);
  });
});

describe('تذكرة العبور', () => {
  it('تصدر للعضو المستحق وتُستبدل مرة واحدة، ولأداتها وحدها', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_ticket_issue('sara@x.sa', 'planner', '${H('a')}', true)`)).toEqual({ ok: true, url: 'https://planner.sunkvalue.com' });
    expect(await one(pg, `public.eco_ticket_redeem('${H('a')}', 'sspdf')`)).toEqual({ ok: false });
    expect(await one(pg, `public.eco_ticket_redeem('${H('a')}', 'planner')`)).toEqual({ ok: true, email: 'sara@x.sa', entitled: true });
    expect(await one(pg, `public.eco_ticket_redeem('${H('a')}', 'planner')`)).toEqual({ ok: false });
    expect(await one(pg, `(select count(*)::int from public.eco_tickets where ticket_hash = '${H('a')}' and used_at is not null)`)).toBe(1);
  });

  it('المنتهية لا تُستبدل، وغير العضو ومن خرج لا تصدر له', async () => {
    const pg = await db();
    await pg.query(`select public.eco_ticket_issue('sara@x.sa', 'planner', '${H('a')}', true)`);
    await pg.exec(`update public.eco_tickets set expires_at = now() - interval '1 second'`);
    expect(await one(pg, `public.eco_ticket_redeem('${H('a')}', 'planner')`)).toEqual({ ok: false });
    expect(await one(pg, `public.eco_ticket_issue('none@x.sa', 'planner', '${H('b')}', true)`)).toMatchObject({ ok: false, reason: 'not_member' });
    await pg.query(`select public.eco_ticket_issue('sara@x.sa', 'planner', '${H('c')}', true)`);
    await pg.query(`select public.eco_leave('sara@x.sa')`);
    expect(await one(pg, `public.eco_ticket_redeem('${H('c')}', 'planner')`)).toEqual({ ok: false });
  });

  it('المدفوع يبقى مدفوعًا: بلا استحقاق لا يعبر إلا من له حساب قائم، والأداة التي لا تستقبل التذاكر تُفتح بدخولها', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_ticket_issue('sara@x.sa', 'planner', '${H('a')}', false)`)).toMatchObject({ ok: false, reason: 'not_entitled' });
    expect(await one(pg, `public.eco_ticket_issue('omar@x.sa', 'planner', '${H('b')}', false)`)).toMatchObject({ ok: true });
    expect(await one(pg, `public.eco_ticket_redeem('${H('b')}', 'planner')`)).toEqual({ ok: true, email: 'omar@x.sa', entitled: false });
    expect(await one(pg, `public.eco_ticket_issue('omar@x.sa', 'matrix', '${H('c')}', false)`)).toMatchObject({ ok: false, reason: 'no_sso' });
    expect(await one(pg, `public.eco_ticket_issue('omar@x.sa', 'planner', 'short', false)`)).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('حد الإصدار: عشر تذاكر للعضو في عشر دقائق', async () => {
    const pg = await db();
    for (let i = 0; i < 10; i += 1) await pg.query(`select public.eco_ticket_issue('sara@x.sa', 'planner', '${String(i).repeat(64)}', true)`);
    expect(await one(pg, `public.eco_ticket_issue('sara@x.sa', 'planner', '${H('f')}', true)`)).toMatchObject({ ok: false, reason: 'rate' });
  });
});

describe('حساب المخطِّط للعابر', () => {
  it('المعتمد يعبر، والمستحق المعلّق يُعتمد، والمستحق بلا حساب دخول يُنشأ له، وغير المستحق لا يُعتمد ولا يُنشأ له', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_planner_account('OMAR@x.sa', false)`)).toBe('approved');
    expect(await one(pg, `public.eco_planner_account('lina@x.sa', false)`)).toBe('denied');
    expect(await one(pg, `(select status from public.planner_profiles where id = '${U(7)}')`)).toBe('pending');
    expect(await one(pg, `public.eco_planner_account('lina@x.sa', true)`)).toBe('approved');
    expect(await one(pg, `(select status from public.planner_profiles where id = '${U(7)}')`)).toBe('approved');
    expect(await one(pg, `public.eco_planner_account('sara@x.sa', true)`)).toBe('create');
    expect(await one(pg, `public.eco_planner_account('sara@x.sa', false)`)).toBe('denied');
  });

  it('SSPDF بلا اعتماد حسابات: صاحب حساب الدخول يعبر، والمستحق بلا حساب يُنشأ له، وغيرهما لا', async () => {
    const pg = await db();
    expect(await one(pg, `public.eco_auth_account('OMAR@x.sa', false)`)).toBe('exists');
    expect(await one(pg, `public.eco_auth_account('sara@x.sa', true)`)).toBe('create');
    expect(await one(pg, `public.eco_auth_account('sara@x.sa', false)`)).toBe('denied');
    expect(await one(pg, `public.eco_auth_account('', true)`)).toBe('denied');
  });

  it('المرفوض لا يُعتمد بالعبور ولو استحق', async () => {
    const pg = await db();
    await pg.exec(`update public.planner_profiles set status = 'rejected' where id = '${U(7)}'`);
    expect(await one(pg, `public.eco_planner_account('lina@x.sa', true)`)).toBe('denied');
  });
});

describe('الحماية', () => {
  it('الجدولان بـRLS وبلا منح، والدوال لـservice_role وحده، وإعادة الترحيل بلا أثر', async () => {
    const pg = await db();
    await pg.exec(MIGS[2]);
    const t = (await pg.query(`select c.relname, c.relrowsecurity, has_table_privilege('anon', c.oid, 'select') as anon, has_table_privilege('authenticated', c.oid, 'select') as auth
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('eco_apps', 'eco_tickets') order by 1`)).rows;
    expect(t).toEqual([{ relname: 'eco_apps', relrowsecurity: true, anon: false, auth: false }, { relname: 'eco_tickets', relrowsecurity: true, anon: false, auth: false }]);
    const f = (await pg.query(`select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth, has_function_privilege('service_role', p.oid, 'execute') as svc
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('eco_apps_admin', 'eco_app_set', 'eco_ticket_issue', 'eco_ticket_redeem', 'eco_planner_account', 'eco_auth_account', 'eco_join', 'eco_member_state') order by 1`)).rows;
    expect(f).toHaveLength(8);
    for (const r of f) expect(r).toMatchObject({ anon: false, auth: false, svc: true });
    expect(await one(pg, `(select count(*)::int from public.eco_apps)`)).toBe(4);
    expect(await one(pg, `(select count(*)::int from public.admin_role_permissions where system = 'ECO' and permission = 'manage')`)).toBe(1);
  });
});
