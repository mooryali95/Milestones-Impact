// @vitest-environment node
// فصل المخطِّط (public.planner_*، مستودع آخر على القاعدة نفسها) عن فحوصنا: ما يخصه وحده يمر بتقرير، وما يخصنا يُفشل كما كان،
// وحدود الأمان تُفشل ولو كان الكائن له. القاعدة في scripts/db/planner-owned.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { report } from '../db/definer-privileges.mjs';
import { PRELUDE } from '../db/local-db.mjs';
import { definerReach, isPlanner } from '../db/planner-owned.mjs';
import { audit, CATALOG_QUERY, FUNC_QUERY, QUERY, TRIGGER_QUERY } from '../db/rls-audit.mjs';
import { liveVerdict, splitDiff, strictVerdict } from '../db/snapshot-diff.mjs';

const ROOT = join(__dirname, '../..');
const INTROSPECT = readFileSync(join(ROOT, 'scripts/db/introspect.sql'), 'utf8');

// قاعدة صغيرة فيها ما لنا وما للمخطِّط، ومحفز لنا على جدوله
const SCHEMA = `create schema leaders;
  create table leaders.items (id bigint primary key, note text);
  alter table leaders.items enable row level security;
  create table public.eco_grants (email text primary key);
  alter table public.eco_grants enable row level security;
  create table public.planner_projects (id text primary key, owner uuid, name text);
  alter table public.planner_projects enable row level security;
  create policy "own rows" on public.planner_projects for select to authenticated using (owner = auth.uid());
  grant select on public.planner_projects to authenticated;
  create function public.eco_planner_guard() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$;
  revoke all on function public.eco_planner_guard() from public;
  create trigger eco_planner_guard before insert on public.planner_projects for each row execute function public.eco_planner_guard();
  create function public.planner_ping(p text) returns text language plpgsql security definer set search_path = '' as $f$
begin

  -- سطر فارغ قبل هذا وبعده

  return p;
end $f$;
  revoke all on function public.planner_ping(text) from public;`;

let db, base;
// قاعدة واحدة للملف: كل حالة في معاملة تُلغى بعدها
async function within(extra, read) {
  await db.exec('begin');
  try { if (extra) await db.exec(extra); return await read(async (q) => (await db.query(q)).rows); } finally { await db.exec('rollback'); }
}
const live = (extra) => within(extra, async (rows) => `-- رأس\n-- as-of migration: 20261201000000_a\n\n${(await rows(INTROSPECT)).map((r) => r.ddl).join('\n\n')}\n\n-- ── بيانات مرجعية ──\n`);
const auditOf = (extra, allow = {}, opts = {}) => within(extra, async (rows) => {
  const r = audit([...(await rows(QUERY)), ...(await rows(FUNC_QUERY)), ...(await rows(TRIGGER_QUERY))], allow, { catalog: new Set((await rows(CATALOG_QUERY)).map((x) => x.id)), ...opts });
  return { ...r, fails: r.violations.map((v) => v.rule), notes: r.planner.map((v) => v.rule) };
});
beforeAll(async () => { db = new PGlite(); await db.exec(PRELUDE); await db.exec(SCHEMA); base = await live(); }, 60000);
afterAll(() => db.close());

// كل ما يغيّره إصدار للمخطِّط: جدول وعمود وفهرس وقيد وسياسة ومنحة وتسلسل ودالة ومحفز
const RELEASE = `alter table public.planner_projects add column rev bigint not null default 1;
  create table public.planner_log (id bigserial primary key, project_id text references public.planner_projects(id), who uuid references auth.users(id));
  alter table public.planner_log enable row level security;
  create index planner_log_idx on public.planner_log (project_id);
  create policy "log on leaders.items" on public.planner_log for all to authenticated using (who = auth.uid());
  grant select, insert on public.planner_log to authenticated;
  grant update (name) on public.planner_projects to authenticated;
  create function public.planner_bump() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$;
  create trigger any_name before update on public.planner_projects for each row execute function public.planner_bump();
  alter table public.planner_projects disable trigger any_name;
  create or replace function public.planner_ping(p text) returns text language plpgsql security definer set search_path = '' as $f$
begin

  -- نص جديد

  return p || '!';
end $f$;
  grant execute on function public.planner_ping(text) to authenticated;`;

describe('قاعدة الملكية', () => {
  it('المخطط public والبادئة planner_ حرفًا وحدهما', () => {
    expect(isPlanner('public', 'planner_projects')).toBe(true);
    for (const [s, n] of [['leaders', 'planner_x'], ['public', 'eco_planner_guard'], ['public', 'planner'], ['public', 'plannerx'], ['public', 'Planner_x']]) expect(isPlanner(s, n), `${s}.${n}`).toBe(false);
  });
});

describe('فحص البنية الليلي', () => {
  it('إصدار للمخطِّط وحده: ينجح، وفرقه مسمّى في قسمه، ولا يُطبع جسم دالة', async () => {
    const v = liveVerdict(base, await live(RELEASE));
    expect(v.ok).toBe(true);
    expect(v.planner).toBeGreaterThan(10);
    expect(v.text).toContain('── قسم المخطِّط');
    expect(v.text).toContain('create table if not exists public.planner_log (');
    expect(v.text).toContain('public.planner_ping(p text)');
    expect(v.text).not.toMatch(/نص جديد|return p/);
  });
  it('تطابق كامل ينجح بلا قسم، وسطر as-of وحده لا يعد فرقًا', () => {
    const v = liveVerdict(base, base.replace('20261201000000_a', '20261205000000_b'));
    expect(v).toMatchObject({ ok: true, planner: 0, text: 'اللقطة مطابقة للقاعدة الحية' });
  });
  it.each([
    ['عمود في جدول لنا', 'alter table leaders.items add column x int;', 'leaders.items'],
    ['منحة على جدول لنا في public', 'grant select on public.eco_grants to anon;', 'public.eco_grants'],
    ['دالة لنا اسمها يحوي planner', "create or replace function public.eco_planner_guard() returns trigger language plpgsql set search_path = '' as $$ begin return null; end $$;", 'eco_planner_guard'],
    ['سقوط محفزنا من جدول المخطِّط', 'drop trigger eco_planner_guard on public.planner_projects;', 'eco_planner_guard'],
    ['تعطيل محفزنا على جدول المخطِّط', 'alter table public.planner_projects disable trigger eco_planner_guard;', 'eco_planner_guard'],
    ['محفز للمخطِّط على جدول لنا', "create function public.planner_t() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$; create trigger planner_t before update on public.eco_grants for each row execute function public.planner_t();", 'planner_t'],
    ['مفتاح خارجي من المخطِّط إلى جدول لنا', 'alter table public.planner_projects add column item bigint references leaders.items(id);', 'public.planner_projects'],
    ['جدول في leaders ببادئة المخطِّط', 'create table leaders.planner_x (id int);', 'leaders.planner_x'],
  ])('%s: يُفشل، ولو جاء مع إصدار للمخطِّط', async (_n, sql, name) => {
    const v = liveVerdict(base, await live(`${RELEASE}\n${sql}`));
    expect(v.ok).toBe(false);
    expect(v.text.split('── قسم المخطِّط')[0]).toContain(name);
  });
  it('ترتيب كتلنا أو تكرارها فرق كما كان، ونص لا يُعرف صاحبه يُعد لنا', () => {
    const [a, b] = ['alter table leaders.items enable row level security;', 'alter table public.eco_grants enable row level security;'];
    expect(splitDiff(base, `${base}\n\n${a}`).ours.same).toBe(false);
    expect(liveVerdict(base, base.replace(a, '@').replace(b, a).replace('@', b)).ok).toBe(false);
    expect(splitDiff(base, `${base}\n\n-- planner_projects`).ours.same).toBe(false);
  });
  it('علامة دولار في جدول للمخطِّط لا تبتلع كتلة لنا بعدها', () => {
    const t = "create table if not exists public.planner_z (\n  a text default '$$'::text\n);";
    expect(splitDiff(base, `${base}\n\n${t}\n\ncreate table if not exists leaders.hidden (\n  id int\n);`).ours.onlyLive).toEqual(['create table if not exists leaders.hidden (\n  id int\n);']);
  });
  it('فحص CI يبقى حرفيًا على الكل: إصدار المخطِّط نفسه الذي يمر في الحية يُفشل --from-migrations --check', async () => {
    const release = await live(RELEASE);
    expect(liveVerdict(base, release).ok).toBe(true);
    const v = strictVerdict(base, release);
    expect(v.ok).toBe(false);
    expect(v.text).toContain('public.planner_log');
    expect(strictVerdict(base, base.replace('20261201000000_a', '20261205000000_b')).ok).toBe(true);
    expect(readFileSync(join(ROOT, 'scripts/db/snapshot.mjs'), 'utf8')).toContain("flag('--from-migrations') ? strictVerdict(committed(), sql) : liveVerdict(committed(), sql)");
  });
});

describe('فحص RLS والصلاحيات', () => {
  it('إصدار للمخطِّط بدالة لـ authenticated وحده وبلا مسار بحث: ملاحظات في قسمه لا مخالفات', async () => {
    const r = await auditOf(`${RELEASE}
      create function public.planner_loose() returns int language sql security definer as 'select 1';
      revoke all on function public.planner_loose() from public;
      create function public.planner_plain() returns int language sql as 'select 1';
      create table public.planner_private (id int);`);
    expect(r.violations).toEqual([]);
    expect(r.planner.map((v) => `${v.rule} ${v.id}`).sort()).toEqual([
      'definer-exposed public.planner_loose()', 'definer-exposed public.planner_ping(p text)', 'fn-search-path public.planner_plain()', 'no-rls public.planner_private']);
  });
  it('المخالفات نفسها على كائن لنا تُفشل كما كانت', async () => {
    const r = await auditOf(`create function public.eco_loose() returns int language sql security definer as 'select 1';
      revoke all on function public.eco_loose() from public;
      create function public.eco_plain() returns int language sql as 'select 1';
      create function public.eco_auth() returns int language sql security definer set search_path = '' as 'select 1';
      revoke all on function public.eco_auth() from public; grant execute on function public.eco_auth() to authenticated;
      create table public.eco_private (id int);`);
    expect(r.fails.sort()).toEqual(['definer-exposed', 'definer-exposed', 'fn-search-path', 'no-rls']);
    expect(r.notes).toEqual([]);
  });
  it.each([
    ['دالة SECURITY DEFINER ينفذها anon', "create function public.planner_open() returns int language sql security definer set search_path = '' as 'select 1';", 'planner-anon-exec'],
    ['دالة تقرأ من leaders', "create function public.planner_a() returns bigint language sql security definer set search_path = '' as 'select count(*) from leaders.items'; revoke all on function public.planner_a() from public;", 'planner-definer-leaders'],
    ['دالة تقرأ جدولًا لنا في public بلا مخطط', "create function public.planner_b() returns bigint language sql security definer set search_path = 'public' as 'select count(*) from planner_projects p, eco_grants g'; revoke all on function public.planner_b() from public;", 'planner-definer-reach'],
    ['جدول بلا RLS ممنوح لـ authenticated', 'create table public.planner_n (id int); grant select on public.planner_n to authenticated;', 'no-rls'],
    ['جدول بلا RLS ممنوح منه عمود لـ anon', 'create table public.planner_n (id int, b text); grant select (id) on public.planner_n to anon;', 'no-rls'],
    ['جدول بلا RLS ممنوح لـ PUBLIC', 'create table public.planner_n (id int); grant select on public.planner_n to public;', 'no-rls'],
    ['عرض يتجاوز RLS ممنوح لـ anon', 'create view public.planner_v as select * from leaders.items; grant select on public.planner_v to anon;', 'view-grant'],
    ['محفز للمخطِّط على جدول ليس له', "create function public.planner_t() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$; create trigger t before update on leaders.items for each row execute function public.planner_t();", 'planner-trigger-outside'],
  ])('حد أمان يُفشل ولو كان للمخطِّط: %s', async (_n, sql, rule) => {
    expect((await auditOf(sql)).fails).toEqual([rule]);
  });
  it('دالة محفز للمخطِّط ينفذها anon ملاحظة لأنها لا تُستدعى مباشرة، وتُفشل إن بلغت leaders، ودالة محفزنا تُفشل', async () => {
    const fn = (name, body) => `create function public.${name}() returns trigger language plpgsql security definer set search_path = '' as $$ begin ${body} return new; end $$;`;
    const r = await auditOf(fn('planner_guard', ''));
    expect(r.fails).toEqual([]);
    expect(r.notes).toContain('planner-anon-trigger');
    expect((await auditOf(fn('planner_guard', 'delete from leaders.items;'))).fails).toEqual(['planner-definer-leaders']);
    expect((await auditOf(fn('eco_guard', ''))).fails).toEqual(['definer-exposed']);
    const row = { public: true, anon: true, authenticated: true, service_role: true, trigger_fn: true };
    const p = report([{ fn: 'public.planner_guard()', ...row }, { fn: 'public.eco_guard()', ...row }]);
    expect([p.planner.map((x) => x.fn), p.exposed.map((x) => x.fn)]).toEqual([['public.planner_guard()'], ['public.eco_guard()']]);
  });
  it('استثناء definer-exposed لا يغطي anon ولا leaders، واستثناء الوجهة لا يغطي وجهة أخرى', async () => {
    const id = 'public.planner_c()';
    const sql = (body) => `create function public.planner_c() returns bigint language sql security definer set search_path = '' as '${body}';`;
    const all = { rules: ['definer-exposed', 'planner-anon-exec', 'planner-definer-reach'], reaches: ['public.eco_grants'], reason: 'سبب' };
    expect((await auditOf(sql('select 1'), { tables: { [id]: { rules: ['definer-exposed'], reason: 'سبب' } } })).fails).toEqual(['planner-anon-exec']);
    const ok = await auditOf(sql('select count(*) from public.eco_grants'), { tables: { [id]: all } });
    expect([ok.violations, ok.unused]).toEqual([[], []]);
    expect((await auditOf(`create table public.eco_other (id int); alter table public.eco_other enable row level security; ${sql('select count(*) from public.eco_grants, public.eco_other')}`, { tables: { [id]: all } })).violations.map((v) => v.target)).toEqual(['public.eco_other']);
    expect((await auditOf(sql('select count(*) from leaders.items'), { tables: { [id]: { rules: ['definer-exposed', 'planner-anon-exec', 'planner-definer-leaders'], reason: 'سبب' } } })).fails).toEqual(['planner-definer-leaders']);
  });
  it('استثناء لا يطابق شيئًا يُفشل للمخطِّط كذلك، وlive_only يُعفى محليًا وحده وللمخطِّط وحده', async () => {
    const e = { rules: ['definer-exposed'], reason: 'سبب' };
    const allow = (id, x = {}) => ({ tables: { [id]: { ...e, ...x } } });
    expect((await auditOf('', allow('public.planner_gone()'))).unused).toHaveLength(1);
    expect((await auditOf('', allow('public.planner_gone()', { live_only: true }), { live: true })).unused).toHaveLength(1);
    expect((await auditOf('', allow('public.planner_gone()', { live_only: true }), { live: false })).unused).toEqual([]);
    expect((await auditOf('', allow('public.planner_ping(p text)', { live_only: true }), { live: false })).unused).toHaveLength(1);
    expect((await auditOf('', allow('public.eco_gone()', { live_only: true }), { live: false })).unused.length).toBeGreaterThan(0);
  });
  it('وضع privileges: دالة المخطِّط لـ authenticated في قسمها، ولـ anon أو PUBLIC تُفشل، ودالتنا تُفشل كما كانت', () => {
    const row = (fn, on) => ({ fn, public: false, anon: false, authenticated: false, service_role: true, ...on });
    const rows = [row('public.planner_a()', { authenticated: true }), row('public.planner_b()', { anon: true, authenticated: true }), row('public.planner_c()', { public: 't', anon: 't' }),
      row('public.eco_a()', { authenticated: true }), row('leaders.planner_x()', { authenticated: true })];
    const r = report(rows, { tables: { 'public.planner_b()': { rules: ['definer-exposed'], reason: 'سبب' } } });
    expect(r.planner).toEqual([{ fn: 'public.planner_a()', roles: ['authenticated'] }]);
    expect(r.exposed.map((x) => x.fn)).toEqual(['public.planner_b()', 'public.planner_c()', 'public.eco_a()', 'leaders.planner_x()']);
    expect(report(rows.slice(1, 2), { tables: { 'public.planner_b()': { rules: ['definer-exposed', 'planner-anon-exec'], reason: 'سبب' } } })).toMatchObject({ exposed: [], planner: [] });
  });
});

describe('ما تبلغه دالة SECURITY DEFINER من جسمها', () => {
  const catalog = new Set(['public.programs', 'public.admin_users', 'public.origin', 'leaders.items', 'vault.decrypted_secrets']);
  const reach = (body, searchPath = 'public, pg_temp') => { const r = definerReach(body, { catalog, searchPath }); return [...(r.leaders ? ['leaders'] : []), ...r.relations]; };
  it.each([
    ['select 1 from auth.users u join public.planner_profiles p on p.id = u.id'],
    ['-- from public.programs\nselect 1 /* join leaders.items */'],
    ["select 'https://leaders.sunkvalue.com/', case when true then 'leaders' end"],
    ['begin if new.origin is distinct from old.origin then select a.id into new.owner from public.planner_a a; end if; end'],
    ['select extract(epoch from p.created_at), substring(p.name from 1) from planner_projects p for update of p'],
    ['with programs as materialized (select * from planner_projects) select * from programs'],
    ['insert into public.planner_a (id) values (1) on conflict (id) do update set id = 2 returning id into v.id'],
    ['select * from public.eco_quota(1) q, unnest(array[1]) as programs'],
    ['select programs, admin_users from public.planner_a order by programs'],
  ])('لا يبلغ شيئًا: %s', (body) => { expect(reach(body)).toEqual([]); });
  it.each([
    ['select 1 from planner_a a, programs b', ['public.programs']],
    ['select 1 from planner_a a join planner_b b on a.id = b.id, "programs"', ['public.programs']],
    ['delete from planner_a using public.admin_users u where true', ['public.admin_users']],
    ['truncate table only public.programs', ['public.programs']],
    ['insert into public.programs(id) values (1)', ['public.programs']],
    ['lock table programs', ['public.programs']],
    ['update programs set id = 1', ['public.programs']],
    ['select * from (planner_a cross join programs)', ['public.programs']],
    ['select decrypted_secret from vault.decrypted_secrets', ['vault.decrypted_secrets']],
    ['select 1 from storage.objects', ['storage.objects']],
    ['declare r public.programs%rowtype; begin end', ['public.programs']],
    ["begin execute 'select 1 from programs'; end", ['public.programs']],
    ['begin execute $q$ select 1 from leaders.items $q$; end', ['leaders']],
    ["begin execute format('select 1 from %I.%I', 'leaders', t); end", ['leaders']],
    ["select 'leaders.items'::regclass", ['leaders']],
    ['select leaders.secret()', ['leaders']],
    ["begin set local search_path = leaders; end", ['leaders']],
  ])('يبلغ: %s', (body, want) => { expect(reach(body)).toEqual(want); });
  it('مسار بحث يحمل leaders بلوغ، وSQL المركّب يُعلَن، وexecute function ليس تركيبًا', () => {
    expect(reach('select 1', 'public, leaders')).toEqual(['leaders']);
    expect(definerReach('begin execute q; end').dynamic).toBe(true);
    expect(definerReach('select 1').dynamic).toBe(false);
  });
});
