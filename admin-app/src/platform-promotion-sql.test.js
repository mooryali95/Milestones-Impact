// الترقية من المنصة العامة إلى دفعة الجهة (20261212110000) على قاعدة مؤقتة حقيقية (PGlite) فوق 20261128160000:
// الدالة الذرية (نقل، امتلاء، دفعة جهة أخرى، تجريبي، موقوف، تكرار، تزامن)، والمعالجة لمرة واحدة وسطر restore، وفحص المعاينة.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const read = (n) => readFileSync(join(root, `supabase/migrations/${n}.sql`), 'utf8');
const INTAKE = read('20261128160000_leaders_cohort_intake');
const NAME = '20261212110000_leaders_platform_promotion';
const MIG = read(NAME);
const VERIFY = readFileSync(join(root, 'scripts/db/verify-platform-promotion.sql'), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PROG = U(1), ORG = U(2), ORG2 = U(3), V1 = U(11), V2 = U(12);
const P = (n) => U(100 + n);
const C_PLAT = U(60), C_ORG = U(61), C_ORG2 = U(62), G1 = U(70);

// المنصة العامة، ودفعة منظومة الجارية (سعة 2، نسخة 2)، ودفعة الجهة الثانية.
// في المنصة: 1 و2 و3 بجهة منظومة، 4 بجهة منظومة موقوف، 5 بلا جهة. 6 في دفعة الجهة الثانية وجهته منظومة. 7 في المنصة بجهة ثانية
// مخطط ما قبل 20261128160000 كما في single-cohort-sql.test.js (نسخة: استيراد ملف اختبار يعيد تشغيل اختباراته)
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.audit_log (id bigint generated always as identity primary key, actor_type text not null, actor text, action text not null,
    entity text not null, entity_id text, before jsonb, after jsonb, created_at timestamptz not null default now());
  create table leaders.programs (id uuid primary key, name text not null, is_default boolean not null default false, archived_at timestamptz);
  create table leaders.program_versions (id uuid primary key, program_id uuid not null, number int not null);
  create table leaders.organizations (id uuid primary key, name text not null, status text not null default 'active');
  create table leaders.participants (id uuid primary key, full_name text, email text, phone text, organization_id uuid,
    is_demo boolean not null default false, is_test boolean not null default false, status text not null default 'registered',
    source text, org_via text, last_login_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
  create table leaders.cohorts (id uuid primary key default gen_random_uuid(), name text not null, track text not null default 'individual', organization_id uuid,
    program_id uuid not null, program_version_id uuid, status text not null default 'planned', capacity smallint, is_default boolean not null default false,
    starts_on date, created_at timestamptz not null default now());
  create unique index cohorts_one_default on leaders.cohorts ((true)) where is_default;
  create table leaders.enrollments (id uuid primary key default gen_random_uuid(), participant_id uuid not null, cohort_id uuid not null,
    status text not null default 'nominated', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
    constraint enrollments_participant_id_cohort_id_key unique (participant_id, cohort_id));
  create table leaders.sponsor_codes (id uuid primary key default gen_random_uuid(), organization_id uuid not null, code text not null);
  create table leaders.cohort_group_members (cohort_id uuid not null, participant_id uuid not null, group_id uuid not null, created_at timestamptz not null default now(), primary key (cohort_id, participant_id));
  create table leaders.cohort_roles (cohort_id uuid not null, participant_id uuid not null, team text, primary key (cohort_id, participant_id));
  insert into leaders.programs (id, name, is_default) values ('${PROG}', 'برنامج القادة', true);
  insert into leaders.program_versions (id, program_id, number) values ('${V1}', '${PROG}', 1);
  insert into leaders.organizations (id, name) values ('${ORG}', 'منظومة'), ('${ORG2}', 'جهة ثانية');`;

const SEED = `insert into leaders.program_versions (id, program_id, number) values ('${V2}', '${PROG}', 2);
  insert into leaders.cohorts (id, name, organization_id, program_id, program_version_id, status, capacity, is_default, created_at) values
    ('${C_PLAT}', 'المنصة العامة', null, '${PROG}', '${V1}', 'open', null, true, '2026-09-01'),
    ('${C_ORG}', 'دفعة منظومة', '${ORG}', '${PROG}', '${V2}', 'running', 2, false, '2026-10-01'),
    ('${C_ORG2}', 'دفعة الثانية', '${ORG2}', '${PROG}', '${V1}', 'open', null, false, '2026-10-01');
  insert into leaders.participants (id, full_name, organization_id, status) values
    ('${P(1)}', 'أ', '${ORG}', 'registered'), ('${P(2)}', 'ب', '${ORG}', 'registered'), ('${P(3)}', 'ج', '${ORG}', 'registered'),
    ('${P(4)}', 'د', '${ORG}', 'suspended'), ('${P(5)}', 'هـ', null, 'registered'), ('${P(6)}', 'و', '${ORG}', 'registered'),
    ('${P(7)}', 'ز', '${ORG2}', 'registered');
  insert into leaders.enrollments (participant_id, cohort_id, status, created_at) values
    ('${P(1)}', '${C_PLAT}', 'active', '2026-10-02'), ('${P(2)}', '${C_PLAT}', 'active', '2026-10-02'), ('${P(3)}', '${C_PLAT}', 'active', '2026-10-02'),
    ('${P(4)}', '${C_PLAT}', 'active', '2026-10-02'), ('${P(5)}', '${C_PLAT}', 'active', '2026-10-02'), ('${P(6)}', '${C_ORG2}', 'active', '2026-10-02'),
    ('${P(7)}', '${C_PLAT}', 'active', '2026-10-02');
  insert into leaders.cohort_group_members (cohort_id, participant_id, group_id) values ('${C_PLAT}', '${P(1)}', '${G1}');
  insert into leaders.cohort_roles (cohort_id, participant_id, team) values ('${C_PLAT}', '${P(1)}', 'lead');`;

// قاعدة قبل الترحيل، أو بعده بلا المعالجة (الدوال وحدها: ما قبل سطر «4) المعالجة لمرة واحدة»)
const FUNCS = MIG.slice(0, MIG.indexOf('-- 4) المعالجة لمرة واحدة'));
async function db({ migrate = 'none', extra = '' } = {}) {
  const d = new PGlite();
  await d.exec(BEFORE); await d.exec(INTAKE); await d.exec(SEED);
  if (extra) await d.exec(extra);
  if (migrate === 'funcs') await d.exec(FUNCS);
  if (migrate === 'full') await d.exec(MIG);
  return d;
}
const rows = async (d, sql) => (await d.query(sql)).rows;
const n = async (d, sql) => (await rows(d, sql))[0].n;
const active = async (d, pid) => (await rows(d, `select cohort_id from leaders.enrollments where participant_id = '${pid}' and status <> 'withdrawn'`)).map((r) => r.cohort_id);
const place = async (d, pid, source, wanted = null) =>
  (await rows(d, `select * from leaders.place_participant('${pid}', '${source}', ${wanted ? `'${wanted}'` : 'null'}, null)`))[0];
const checksOf = (sql) => sql.split(/;\s*\n/).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
const verify = async (d) => {
  const out = [];
  for (const q of checksOf(VERIFY)) { const r = await rows(d, q); expect(r).toHaveLength(1); out.push(r[0]); }
  return out;
};

describe(`ترحيل ${NAME}: الترقية الذرية`, { timeout: 60000 }, () => {
  it('الرمز ينقل من المنصة العامة إلى دفعة الجهة: يسحب إلحاق المنصة ويحذف مجموعتها ودورها ويسجل moved ومن أين', async () => {
    const d = await db({ migrate: 'funcs' });
    expect(await place(d, P(1), 'code')).toEqual({ cohort_id: C_ORG, outcome: 'moved' });
    expect(await active(d, P(1))).toEqual([C_ORG]);
    expect(await n(d, `select count(*)::int n from leaders.enrollments where participant_id = '${P(1)}' and cohort_id = '${C_PLAT}' and status = 'withdrawn'`)).toBe(1);
    expect(await n(d, `select count(*)::int n from leaders.cohort_group_members where participant_id = '${P(1)}'`)).toBe(0);
    expect(await n(d, `select count(*)::int n from leaders.cohort_roles where participant_id = '${P(1)}'`)).toBe(0);
    expect(await rows(d, `select source, outcome, from_cohort_id, cohort_id, organization_id from leaders.cohort_placements`)).toEqual([
      { source: 'code', outcome: 'moved', from_cohort_id: C_PLAT, cohort_id: C_ORG, organization_id: ORG }]);
    // الرحلة تتبع نسخة الدفعة الجديدة
    expect(await n(d, `select c.program_version_id n from leaders.enrollments e join leaders.cohorts c on c.id = e.cohort_id where e.participant_id = '${P(1)}' and e.status <> 'withdrawn'`)).toBe(V2);
  });

  it('الدفعة ممتلئة: يبقى في المنصة ولا يتغير شيء، وسطر overflow full لقائمة الانتظار لا يتكرر', async () => {
    const d = await db({ migrate: 'funcs' });
    await place(d, P(1), 'link'); await place(d, P(2), 'link');
    expect(await place(d, P(3), 'link')).toEqual({ cohort_id: C_PLAT, outcome: 'overflow' });
    expect(await place(d, P(3), 'code')).toEqual({ cohort_id: C_PLAT, outcome: 'overflow' });
    expect(await active(d, P(3))).toEqual([C_PLAT]);
    expect(await rows(d, `select outcome, reason, organization_id from leaders.cohort_placements where participant_id = '${P(3)}'`)).toEqual([
      { outcome: 'overflow', reason: 'full', organization_id: ORG }]);
  });

  it('الدفعة مغلقة: يبقى بالسبب closed', async () => {
    const d = await db({ migrate: 'funcs', extra: `update leaders.cohorts set status = 'closed' where id = '${C_ORG}'` });
    // لا دفعة جارية فالاستقبال يُنشأ وفيه متسع؛ فلتكن دفعة الرمز المغلقة هي المطلوبة
    expect(await place(d, P(1), 'code', C_ORG)).toEqual({ cohort_id: C_PLAT, outcome: 'overflow' });
    expect((await rows(d, `select reason from leaders.cohort_placements`))[0].reason).toBe('closed');
  });

  it('لا ينقل من في دفعة جهة أخرى، ولا الموقوف، ولا التجريبي، ولا بالمصدر platform أو manual في place_participant', async () => {
    const d = await db({ migrate: 'funcs', extra: `insert into leaders.participants (id, full_name, is_demo) values ('${P(9)}', 'تجريبي', true);
      insert into leaders.enrollments (participant_id, cohort_id, status) values ('${P(9)}', '${C_PLAT}', 'active');` });
    expect(await place(d, P(6), 'code')).toEqual({ cohort_id: C_ORG2, outcome: 'already' });
    expect(await place(d, P(4), 'code')).toEqual({ cohort_id: C_PLAT, outcome: 'already' });
    expect(await place(d, P(9), 'code')).toEqual({ cohort_id: null, outcome: 'demo' });
    expect(await place(d, P(5), 'code')).toEqual({ cohort_id: C_PLAT, outcome: 'already' });   // بلا جهة
    expect(await place(d, P(1), 'manual')).toEqual({ cohort_id: C_PLAT, outcome: 'already' });
    expect(await place(d, P(1), 'platform')).toEqual({ cohort_id: C_PLAT, outcome: 'already' });
    expect(await active(d, P(9))).toEqual([C_PLAT]);
    expect(await n(d, 'select count(*)::int n from leaders.cohort_placements')).toBe(0);
  });

  it('متكرر وآمن مع التزامن: النداء الثاني already، وتُحترم السعة بالضبط', async () => {
    const d = await db({ migrate: 'funcs' });
    const outs = await Promise.all([P(1), P(1), P(2), P(3), P(7), P(1)].map((p) => place(d, p, 'code')));
    expect(outs.map((o) => o.outcome)).toEqual(['moved', 'already', 'moved', 'overflow', 'moved', 'already']);
    expect(await n(d, `select count(*)::int n from leaders.enrollments where cohort_id = '${C_ORG}' and status <> 'withdrawn'`)).toBe(2);
    expect(await active(d, P(7))).toEqual([C_ORG2]);
    expect(await n(d, `select count(*)::int n from (select participant_id from leaders.enrollments where status <> 'withdrawn' group by 1 having count(*) > 1) x`)).toBe(0);
  });

  it('المسجل الجديد بلا إلحاق يُلحق كما كان (placed)', async () => {
    const d = await db({ migrate: 'funcs', extra: `insert into leaders.participants (id, full_name, organization_id) values ('${P(8)}', 'ح', '${ORG}')` });
    expect(await place(d, P(8), 'link')).toEqual({ cohort_id: C_ORG, outcome: 'placed' });
  });
});

describe(`ترحيل ${NAME}: المعالجة لمرة واحدة`, { timeout: 60000 }, () => {
  it('تنقل من له متسع وتبقي من امتلأت دفعته والموقوف ومن بلا جهة ومن في دفعة غيرها، ولا تنشئ دفعة', async () => {
    const d = await db();
    const cohorts = await n(d, 'select count(*)::int n from leaders.cohorts');
    await d.exec(MIG);
    expect(await active(d, P(1))).toEqual([C_ORG]);
    expect(await active(d, P(2))).toEqual([C_ORG]);
    expect(await active(d, P(3))).toEqual([C_PLAT]);   // السعة 2
    expect(await active(d, P(4))).toEqual([C_PLAT]);
    expect(await active(d, P(5))).toEqual([C_PLAT]);
    expect(await active(d, P(6))).toEqual([C_ORG2]);
    expect(await active(d, P(7))).toEqual([C_ORG2]);
    expect(await n(d, 'select count(*)::int n from leaders.cohorts')).toBe(cohorts);
    expect(await rows(d, `select distinct source, actor from leaders.cohort_placements`)).toEqual([{ source: 'manual', actor: 'migration:20261212110000' }]);
    expect(await n(d, `select count(*)::int n from leaders.audit_log where action = 'participant.platform_promoted'`)).toBe(3);
    expect(await n(d, `select count(*)::int n from leaders.backup_20261212_platform_promotion where kind in ('group', 'role')`)).toBe(2);
    expect(await n(d, `select count(*)::int n from leaders.schema_migrations where name = '${NAME}'`)).toBe(1);
  });

  it('إعادة التشغيل لا تغيّر شيئًا', async () => {
    const d = await db({ migrate: 'full' });
    const snap = async () => JSON.stringify([await rows(d, 'select participant_id, cohort_id, status from leaders.enrollments order by participant_id, cohort_id'),
      await n(d, 'select count(*)::int n from leaders.audit_log'), await n(d, 'select count(*)::int n from leaders.cohort_placements'),
      await n(d, 'select count(*)::int n from leaders.backup_20261212_platform_promotion')]);
    const before = await snap();
    await d.exec(MIG);
    expect(await snap()).toBe(before);
  });

  it('سطر restore يعيد الإلحاقات والمجموعات والأدوار ويحذف سجل الإلحاق', async () => {
    const d = await db();
    const enr = 'select participant_id, cohort_id, status from leaders.enrollments order by participant_id, cohort_id';
    const before = [await rows(d, enr), await rows(d, 'select cohort_id, participant_id, group_id from leaders.cohort_group_members'),
      await rows(d, 'select cohort_id, participant_id, team from leaders.cohort_roles')];
    await d.exec(MIG);
    await d.exec(MIG.match(/^-- restore: (.*)$/m)[1]);
    expect([await rows(d, enr), await rows(d, 'select cohort_id, participant_id, group_id from leaders.cohort_group_members'),
      await rows(d, 'select cohort_id, participant_id, team from leaders.cohort_roles')]).toEqual(before);
    expect(await n(d, 'select count(*)::int n from leaders.cohort_placements')).toBe(0);
  });
});

describe(`ترحيل ${NAME}: إلحاق منسحب سابق في الدفعة الهدف`, { timeout: 60000 }, () => {
  it('يُعاد تفعيله بالترقية، ويعيده restore منسحبًا كما كان', async () => {
    const d = await db({ extra: `insert into leaders.enrollments (participant_id, cohort_id, status, created_at) values ('${P(2)}', '${C_ORG}', 'withdrawn', '2026-09-15')` });
    const enr = 'select id, participant_id, cohort_id, status from leaders.enrollments order by participant_id, cohort_id';
    const before = await rows(d, enr);
    await d.exec(MIG);
    expect(await active(d, P(2))).toEqual([C_ORG]);
    expect(await n(d, `select count(*)::int n from leaders.backup_20261212_platform_promotion where kind = 'target_prior'`)).toBe(1);
    await d.exec(MIG.match(/^-- restore: (.*)$/m)[1]);
    expect(await rows(d, enr)).toEqual(before);
  });
});

describe('scripts/db/verify-platform-promotion.sql', { timeout: 60000 }, () => {
  it('أربعة فحوص قراءة فقط، كل منها صف واحد ok/detail', () => {
    const checks = checksOf(VERIFY);
    expect(checks).toHaveLength(4);
    for (const q of checks) expect(q).toMatch(/^(select|with)\b/i);
    expect(VERIFY).not.toMatch(/\b(insert|update|delete|alter|drop|create|truncate|grant)\b/i);
  });

  it('قبل الترحيل يعد من سيُنقل، وبعده لا أحد', async () => {
    const d = await db();
    const [mig, count, preview, dbl] = await verify(d);
    expect(mig.detail).toBe('promote_from_platform=false · from_cohort_id=false · 20261212110000=false');
    expect(count.ok).toBe(false);
    expect(count.detail).toBe('في المنصة بجهة=4 · جهتهم بلا دفعة مفتوحة أو جارية=0 · سيُنقلون (حد أعلى قبل السعة الكلية)=4 · دفعتهم ممتلئة=0');
    expect(preview.detail).toContain('أ → دفعة منظومة (0/2)');
    expect(dbl.ok).toBe(true);
    await d.exec(MIG);
    const [mig2, count2] = await verify(d);
    expect(mig2.detail).toBe('promote_from_platform=true · from_cohort_id=true · 20261212110000=true');
    expect(count2.ok).toBe(true);
    expect(count2.detail).toContain('دفعتهم ممتلئة=1');
  });
});
