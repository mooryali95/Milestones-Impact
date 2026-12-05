// ترحيل 20261205190000 على قاعدة مؤقتة حقيقية (PGlite):
// (أ) planner_transfer_ownership تنقل الملكية ولا تذكر عمودًا غائبًا (shared_email)،
// (ب) وسم manzuma لا يضعه عضو عادي فيتجاوز حد المشاريع أو يكشف خطته لأدوار المنظومة، ويبقى لأدوار المنظومة والخادم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const mig = (f) => readFileSync(join(__dirname, "../../supabase/migrations", f), "utf8");
const FIX = mig("20261205190000_planner_transfer_origin_fix.sql");
const ECO = ["20261201320000_ecosystem_members.sql", "20261201510000_ecosystem_gateway.sql", "20261201520000_ecosystem_registry_tickets.sql", "20261201710000_ecosystem_project_limit.sql"].map(mig);
const BASELINE = readFileSync(join(__dirname, "../../supabase/schema/baseline.sql"), "utf8");
const fn = (name) => BASELINE.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$\\n;`))[0];
// الدالة المعيبة نصًّا ثابتًا كما كانت في اللقطة (baseline.sql قبل 2026-12-05) وعلى الإنتاج قبل الترحيل،
// لا تُقرأ من baseline.sql: اللقطة تُعاد توليدها بعد الترحيل فتحمل الدالة المصلحة.
const OLD = String.raw`CREATE OR REPLACE FUNCTION public.planner_transfer_ownership(pid text, new_owner uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  cur uuid;
  me  uuid := auth.uid();
  em  text;
begin
  if me is null then
    raise exception 'لا جلسة' using errcode = '42501';
  end if;

  select owner into cur from public.planner_projects where id = pid;
  if cur is null then
    raise exception 'لا توجد خطة بهذا المعرّف' using errcode = 'P0002';
  end if;

  -- مالك الخطة وحده، أو مشرف المنظومة
  if not (cur = me or public.planner_is_owner (me)) then
    raise exception 'نقل الملكية لمالك الخطة وحده' using errcode = '42501';
  end if;

  if new_owner = cur then
    raise exception 'هو مالكها أصلاً' using errcode = '22023';
  end if;

  -- لا تُنقَل خطةٌ إلى من لا يستطيع فتحها: غيرُ المعتمَد لا تراه
  -- سياسةُ القراءة، فالنقل إليه إخفاءٌ للخطة لا تسليمٌ لها
  if not public.planner_is_approved (new_owner) then
    raise exception 'المنقول إليه غير معتمَد في المنظومة' using errcode = '42501';
  end if;

  -- المالك السابق يصير محرِّراً: النقل تسليمُ قرارٍ لا مصادرةُ عمل،
  -- وسحبُ وصولِ صاحبها فجأةً أثرٌ لا يطلبه من ينقل
  select email into em from public.planner_profiles where id = cur;
  insert into public.planner_project_shares (project_id, shared_with, shared_by, shared_email, permission)
       values (pid, cur, me, em, 'edit')
  on conflict (project_id, shared_with)
    do update set permission = 'edit';

  -- ومشاركةُ المالك الجديد تُحذَف: دورُه الآن فوقها، وبقاؤها يُظهره
  -- في قائمة «المُشارَك معهم» بدورٍ أدنى ممّا يملك
  delete from public.planner_project_shares
   where project_id = pid and shared_with = new_owner;

  -- الرايةُ تُرفَع للمعاملة وحدها، فيعرف الحارسُ أن هذا نقلٌ مسمّى
  perform set_config('planner.transfer_ok', '1', true);
  update public.planner_projects set owner = new_owner where id = pid;
  perform set_config('planner.transfer_ok', '', true);
  return new_owner;
end $function$`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SARA = U(1); const OWNER = U(2); const MANZ = U(3); const ALI = U(4); const PENDING = U(5);
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create schema auth; create schema sspdf;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key, full_name text, email text, status text not null default 'registered', is_demo boolean not null default false, created_at timestamptz not null default now());
  create table public.registrations (id text primary key, name text, email text not null, "registeredAt" timestamptz default now(), is_test boolean not null default false);
  create table public.planner_profiles (id uuid primary key, email text not null, status text not null default 'pending', role text not null default 'member', approved_by uuid, approved_at timestamptz, created_at timestamptz not null default now());
  create table public.planner_projects (id text primary key, name text default '' not null, data jsonb not null default '{}', owner uuid not null default auth.uid(), origin text not null default 'native',
    updated_at timestamptz not null default now(), constraint planner_projects_origin_check check (origin = any (array['native', 'manzuma'])));
  create table public.planner_project_shares (id uuid default gen_random_uuid() primary key, project_id text not null references public.planner_projects(id) on delete cascade,
    shared_with uuid not null, permission text default 'view' not null, shared_by uuid, created_at timestamptz default now() not null, unique (project_id, shared_with));
  create table public.admin_roles (id text primary key, name_ar text not null);
  create table public.admin_role_permissions (id serial primary key, role_id text not null, system text not null, permission text not null, unique (role_id, system, permission));
  create table sspdf.projects (id uuid primary key default gen_random_uuid(), name text);
  create table sspdf.project_members (id uuid primary key default gen_random_uuid(), project_id uuid not null, user_id uuid, role text, email text, created_at timestamptz not null default now());
  insert into auth.users (id, email) values ('${SARA}', 'sara@x.sa'), ('${OWNER}', 'owner@x.sa'), ('${MANZ}', 'm@x.sa'), ('${ALI}', 'ali@x.sa'), ('${PENDING}', 'p@x.sa');
  insert into public.planner_profiles (id, email, status, role) values ('${SARA}', 'sara@x.sa', 'approved', 'member'), ('${OWNER}', 'owner@x.sa', 'approved', 'owner'),
    ('${MANZ}', 'm@x.sa', 'approved', 'manzuma'), ('${ALI}', 'ali@x.sa', 'approved', 'member'), ('${PENDING}', 'p@x.sa', 'pending', 'member');`;
// المساعدات والسياسات كما في اللقطة
const HELPERS = ['planner_is_approved', 'planner_is_owner', 'planner_is_manzuma', 'planner_owns_project', 'planner_shared_with_me', 'planner_shared_with_me_edit', 'planner_guard_owner'].map(fn).join('\n');
const RLS = `
  create trigger planner_projects_owner_guard before update on public.planner_projects for each row execute function planner_guard_owner();
  alter table public.planner_projects enable row level security; alter table public.planner_project_shares enable row level security;
  grant select, insert, update, delete on public.planner_projects, public.planner_project_shares to authenticated, service_role;
  alter role service_role bypassrls;
  create policy planner_projects_insert on public.planner_projects for insert with check (planner_is_approved(auth.uid()) and owner = auth.uid());
  create policy planner_projects_select on public.planner_projects for select using (planner_is_approved(auth.uid()) and (owner = auth.uid() or planner_is_owner(auth.uid())
    or (origin = 'manzuma' and planner_is_manzuma(auth.uid())) or planner_shared_with_me(id, auth.uid())));
  create policy planner_projects_update on public.planner_projects for update using (owner = auth.uid() or planner_is_owner(auth.uid()) or planner_shared_with_me_edit(id, auth.uid()))
    with check (owner = auth.uid() or planner_is_owner(auth.uid()) or planner_shared_with_me_edit(id, auth.uid()));
  create policy planner_shares_select on public.planner_project_shares for select using (shared_with = auth.uid() or shared_by = auth.uid() or planner_is_owner(auth.uid()) or planner_owns_project(project_id, auth.uid()));`;

async function db({ fix = true } = {}) {
  const pg = new PGlite();
  await pg.exec(BEFORE);
  for (const m of ECO) await pg.exec(m);
  await pg.exec(HELPERS); await pg.exec(RLS); await pg.exec(OLD);
  if (fix) await pg.exec(FIX);
  return pg;
}
// يُنفَّذ بجلسة مستخدم مسجَّل (دور authenticated) كما يصل الطلب من المتصفح
async function as(pg, uid, sql, params = []) {
  await pg.query(`select set_config('test.uid', $1, false)`, [uid]);
  await pg.exec('set role authenticated');
  try { return (await pg.query(sql, params)).rows; } finally { await pg.exec('reset role'); await pg.query(`select set_config('test.uid', '', false)`); }
}
const one = async (pg, sql) => (await pg.query(`select ${sql} as v`)).rows[0].v;
const add = (pg, uid, id, origin = 'native') => as(pg, uid, `insert into public.planner_projects (id, owner, origin) values ($1, $2, $3)`, [id, uid, origin]);
const originOf = (pg, id) => one(pg, `(select origin from public.planner_projects where id = '${id}')`);

describe('ترحيل 20261205190000 (أ) نقل ملكية الخطة', { timeout: 60000 }, () => {
  it('الدالة المعيبة تفشل في كل نقل لأنها تُدرج عمود shared_email الغائب', async () => {
    const pg = await db({ fix: false });
    await add(pg, SARA, 'p1');
    await expect(as(pg, SARA, `select public.planner_transfer_ownership('p1', $1)`, [ALI])).rejects.toThrow(/shared_email/);
    expect(await one(pg, `(select owner from public.planner_projects where id = 'p1')`)).toBe(SARA);
  });

  it('بعد الترحيل ينقل المالك خطته: المالك الجديد يملكها، والسابق محرر، ومشاركة الجديد تُحذف', async () => {
    const pg = await db();
    expect(FIX.match(/CREATE OR REPLACE FUNCTION public\.planner_transfer_ownership[\s\S]*?end \$function\$/)[0]).not.toMatch(/shared_email/);
    await add(pg, SARA, 'p1');
    await pg.exec(`insert into public.planner_project_shares (project_id, shared_with, shared_by, permission) values ('p1', '${ALI}', '${SARA}', 'view')`);
    expect((await as(pg, SARA, `select public.planner_transfer_ownership('p1', $1) v`, [ALI]))[0].v).toBe(ALI);
    expect(await one(pg, `(select owner from public.planner_projects where id = 'p1')`)).toBe(ALI);
    expect((await pg.query(`select shared_with, shared_by, permission from public.planner_project_shares where project_id = 'p1'`)).rows)
      .toEqual([{ shared_with: SARA, shared_by: SARA, permission: 'edit' }]);
  });

  it('الحراسات باقية: غير المالك يُرفض، وغير المعتمد لا يُنقل إليه، ومشرف المنظومة ينقل', async () => {
    const pg = await db();
    await add(pg, SARA, 'p1');
    await expect(as(pg, ALI, `select public.planner_transfer_ownership('p1', $1)`, [ALI])).rejects.toThrow(/لمالك الخطة وحده/);
    await expect(as(pg, SARA, `select public.planner_transfer_ownership('p1', $1)`, [PENDING])).rejects.toThrow(/غير معتمَد/);
    await expect(as(pg, SARA, `update public.planner_projects set owner = $1 where id = 'p1'`, [ALI])).rejects.toThrow(/planner_transfer_ownership وحدها/);
    await as(pg, OWNER, `select public.planner_transfer_ownership('p1', $1)`, [ALI]);
    expect(await one(pg, `(select owner from public.planner_projects where id = 'p1')`)).toBe(ALI);
  });
});

describe('ترحيل 20261205190000 (ب) وسم manzuma', { timeout: 60000 }, () => {
  it('قبل الترحيل: العضو يتجاوز حد الخمسة بوسم manzuma، ويقلب خطته فتقرؤها أدوار المنظومة', async () => {
    const pg = await db({ fix: false });
    for (let i = 1; i <= 5; i += 1) await add(pg, SARA, `p${i}`);
    await expect(add(pg, SARA, 'p6')).rejects.toThrow(/ECO_PROJECT_LIMIT/);
    await add(pg, SARA, 'p6', 'manzuma');
    expect(await one(pg, `(select count(*)::int from public.planner_projects where owner = '${SARA}')`)).toBe(6);
    await as(pg, SARA, `update public.planner_projects set origin = 'manzuma' where id = 'p1'`);
    expect(await originOf(pg, 'p1')).toBe('manzuma');
    expect((await as(pg, MANZ, `select id from public.planner_projects where id = 'p1'`)).length).toBe(1);
  });

  it('بعد الترحيل: إدراج العضو بوسم manzuma يُحفظ native ويخضع للحد', async () => {
    const pg = await db();
    await add(pg, SARA, 'p1', 'manzuma');
    expect(await originOf(pg, 'p1')).toBe('native');
    for (let i = 2; i <= 5; i += 1) await add(pg, SARA, `p${i}`);
    await expect(add(pg, SARA, 'p6', 'manzuma')).rejects.toThrow(/ECO_PROJECT_LIMIT/);
    expect(await one(pg, `public.eco_projects_used('sara@x.sa', 'planner')`)).toBe(5);
  });

  it('بعد الترحيل: العضو لا يقلب وسم خطته، فلا يتحرر من حده ولا تنكشف لأدوار المنظومة، وباقي التعديل يُحفظ', async () => {
    const pg = await db();
    await add(pg, SARA, 'p1');
    await as(pg, SARA, `update public.planner_projects set origin = 'manzuma', name = 'تعديل' where id = 'p1'`);
    expect(await originOf(pg, 'p1')).toBe('native');
    expect(await one(pg, `(select name from public.planner_projects where id = 'p1')`)).toBe('تعديل');
    expect((await as(pg, MANZ, `select id from public.planner_projects where id = 'p1'`)).length).toBe(0);
  });

  it('مسار المنظومة الحقيقي يبقى: دور manzuma ومشرف المنظومة والخادم يضعون الوسم، وحفظ محرر مشارك لا يُسقطه', async () => {
    const pg = await db();
    await add(pg, MANZ, 'm1', 'manzuma');
    await add(pg, OWNER, 'm2', 'manzuma');
    for (let i = 1; i <= 5; i += 1) await add(pg, SARA, `p${i}`);
    // الخادم بمفتاح الخدمة: لا جلسة مستخدم، والحساب العضو فوق حده
    await pg.exec('set role service_role');
    try { await pg.exec(`insert into public.planner_projects (id, owner, origin) values ('m3', '${SARA}', 'manzuma')`); }
    catch (e) { await pg.exec('reset role'); throw e; }
    await pg.exec('reset role');
    await pg.exec(`insert into public.planner_projects (id, owner, origin) values ('m4', '${SARA}', 'manzuma')`);
    expect((await pg.query(`select id, origin from public.planner_projects where id like 'm%' order by id`)).rows.map((r) => r.origin))
      .toEqual(['manzuma', 'manzuma', 'manzuma', 'manzuma']);
    // محرر مشارك (عضو) يحفظ خطة منظومة بـupsert يعيد الصف كما قرأه: يُحفظ والوسم باقٍ
    await pg.exec(`insert into public.planner_project_shares (project_id, shared_with, shared_by, permission) values ('m1', '${ALI}', '${MANZ}', 'edit')`);
    // المالك لا يُرسل (افتراضه auth.uid() يمر على سياسة الإدراج) ولا يُحدَّث، كما يحفظ عميل المخطِّط
    await as(pg, ALI, `insert into public.planner_projects (id, origin, name) values ('m1', 'manzuma', 'حفظ')
      on conflict (id) do update set name = excluded.name, origin = excluded.origin`);
    expect(await one(pg, `(select name || ':' || origin from public.planner_projects where id = 'm1')`)).toBe('حفظ:manzuma');
    // ودور manzuma يعيد خطته إلى native
    await as(pg, MANZ, `update public.planner_projects set origin = 'native' where id = 'm1'`);
    expect(await originOf(pg, 'm1')).toBe('native');
  });

  it('إعادة التشغيل بلا أثر، وغياب الجداول والدوال لا يغير شيئًا', async () => {
    const pg = await db();
    await pg.exec(FIX);
    expect(await one(pg, `(select count(*)::int from pg_trigger where tgname = 'eco_planner_origin_guard')`)).toBe(1);
    const bare = new PGlite();
    await bare.exec('create schema leaders; create table leaders.schema_migrations (name text primary key);');
    await bare.exec(FIX);
    expect(await one(bare, `to_regprocedure('public.eco_planner_origin_guard()')`)).toBeNull();
  });
});
