// ترحيل 20261205100000 (الهوية المفتوحة والخطة المجانية) على قاعدة مؤقتة حقيقية (PGlite): المخطِّط وSSPDF مفتوحان لكل عضو،
// وحساب المخطِّط الجديد يُعتمد عند إنشائه بدور عضو وحده، والمرفوض والمعلّق قبله كما هما، وحد المشاريع الخمسة قائم.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const mig = (f) => readFileSync(join(__dirname, '../../supabase/migrations', f), 'utf8');
const BASE = ['20261201320000_ecosystem_members.sql', '20261201510000_ecosystem_gateway.sql', '20261201520000_ecosystem_registry_tickets.sql', '20261201530000_ecosystem_sso_on.sql', '20261201710000_ecosystem_project_limit.sql'].map(mig);
const OPEN = mig('20261205100000_ecosystem_open_identity.sql');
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
  insert into public.planner_profiles (id, email) values ('${U(9)}', 'old@x.sa');`;

async function db() {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  for (const m of BASE) await pg.exec(m);
  await pg.exec(OPEN);
  return pg;
}
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;

describe('الهوية المفتوحة والخطة المجانية', () => {
  it('المخطِّط وSSPDF مفتوحان لكل عضو، والقادة والمصفوفة كما هما، والقيم السابقة محفوظة', async () => {
    const pg = await db();
    const gates = (await pg.query(`select key, gate from public.eco_apps order by key`)).rows.map((r) => `${r.key}:${r.gate}`);
    expect(gates).toEqual(['leaders:home', 'matrix:subscription', 'planner:free', 'sspdf:free']);
    const kept = (await pg.query(`select key, gate from public.backup_20261205_eco_apps_gate order by key`)).rows.map((r) => `${r.key}:${r.gate}`);
    expect(kept).toEqual(['planner:program', 'sspdf:program']);
    expect(await one(pg, `has_table_privilege('anon', 'public.backup_20261205_eco_apps_gate', 'select')`)).toBe(false);
  });

  it('حساب المخطِّط الجديد يُعتمد عند إنشائه، والمعلّق قبل الترحيل والمرفوض ودور المالك لا تُمس', async () => {
    const pg = await db();
    await pg.query(`insert into public.planner_profiles (id, email) values ($1, 'new@x.sa')`, [U(1)]);
    expect(await one(pg, `(select status || ':' || (approved_at is not null) from public.planner_profiles where id = '${U(1)}')`)).toBe('approved:true');
    expect(await one(pg, `(select status from public.planner_profiles where id = '${U(9)}')`)).toBe('pending');
    await pg.query(`insert into public.planner_profiles (id, email, status) values ($1, 'no@x.sa', 'rejected')`, [U(2)]);
    expect(await one(pg, `(select status from public.planner_profiles where id = '${U(2)}')`)).toBe('rejected');
    await pg.query(`insert into public.planner_profiles (id, email, role) values ($1, 'boss@x.sa', 'owner')`, [U(3)]);
    expect(await one(pg, `(select status from public.planner_profiles where id = '${U(3)}')`)).toBe('pending');
  });

  it('حد المشاريع الخمسة قائم على الحساب المعتمد آليًا، وإعادة الترحيل بلا أثر', async () => {
    const pg = await db();
    await pg.exec(OPEN);
    await pg.query(`insert into public.planner_profiles (id, email) values ($1, 'new@x.sa')`, [U(1)]);
    for (let i = 1; i <= 5; i += 1) await pg.query(`insert into public.planner_projects (id, owner) values ($1, $2)`, [`p${i}`, U(1)]);
    await expect(pg.query(`insert into public.planner_projects (id, owner) values ('p6', $1)`, [U(1)])).rejects.toThrow(/ECO_PROJECT_LIMIT/);
    expect((await pg.query(`select key from public.backup_20261205_eco_apps_gate`)).rows.length).toBe(2);
    expect(await one(pg, `has_function_privilege('authenticated', 'public.eco_planner_trial_approve()', 'execute')`)).toBe(false);
  });
});
