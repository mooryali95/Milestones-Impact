// بوابة m2.sessions لرحلة السبرنتات: كانت تمر بجلسة واحدة، وملف الدفعة نفسها يسمي سبعة نواقص. الاستعلامات هنا على PostgreSQL
// بالبنية المرجعية، والحكم هو حكم ملف الدفعة على الخطة نفسها، وتعذّر القراءة «تعذّر الفحص» لا نجاح
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { gateCohorts, gateOfItem, judge, STAGES } from '../../scripts/ops/stage-gates.mjs';
import { launchReadiness } from '../../supabase/functions/leaders-api/readiness.js';
import { cohortReadiness } from '../../supabase/functions/leaders-api/cohort-readiness.js';

const root = join(__dirname, '../..');
// ما توفره Supabase لكل مشروع قبل أي ترحيل
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ORG, PROG, VER, PLAIN, K, OLD, P1, P2, G1, G2, W, C] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(U);
const at = (d) => new Date(Date.now() + d * 864e5).toISOString();
const data = (sprint) => ({
  stages: [{ key: 's1', title_ar: 'الأولى', sort: 1, active: true, phase: 'qualification', rules: sprint ? { sprint: { ask: '' } } : {} }],
  requirements: [[W, 'workshop'], [C, 'coaching']].map(([id, kind], sort) => ({ id, code: `X${sort}`, stage_key: 's1', kind, title_ar: kind, required: true, active: true, sort, config: {} })),
});

let db;
const query = async (q) => (await db.query(q)).rows;
const listed = () => query('select id, name, organization_id, status, is_default, program_version_id, delivery from leaders.cohorts where organization_id is not null order by name');
const sessions = () => query("select cohort_id, active, starts_at, ends_at, (to_jsonb(w)->>'optional')::boolean as optional from leaders.workshop_sessions w where active");
const add = (table, row) => {
  const cols = Object.keys(row);
  return db.query(`insert into leaders.${table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
};
const item = async (cohorts) => launchReadiness({ cohorts, sessions: await sessions() }).find((x) => x.check === 'm2.sessions');
const file = (cohort) => cohortReadiness({ cohort: { ...cohort, upcoming_sessions: 1 } }).items.find((x) => x.key === 'sessions');

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE);
  await db.exec(readFileSync(join(root, 'supabase/schema/baseline.sql'), 'utf8'));
  // بلا محفّزات ولا مفاتيح أجنبية: الصفوف التي تقرؤها الاستعلامات وحدها
  await db.exec('set session_replication_role = replica');
  await add('organizations', { id: ORG, name: 'جهة' });
  await add('programs', { id: PROG, name: 'برنامج' });
  await add('program_versions', { id: VER, program_id: PROG, number: 1, label: 'س', data: data(true) });
  await add('program_versions', { id: PLAIN, program_id: PROG, number: 2, label: 'ك', data: data(false) });
  await add('cohorts', { id: K, name: 'أ', organization_id: ORG, program_id: PROG, program_version_id: VER, status: 'running' });
  await add('cohorts', { id: OLD, name: 'ب', organization_id: ORG, program_id: PROG, program_version_id: PLAIN, status: 'open' });
  for (const [id, g, name] of [[P1, G1, 'مجموعة 1'], [P2, G2, 'مجموعة 2']]) {
    await add('participants', { id, full_name: 'اسم', email: `${id}@example.sa`, status: 'enrolled' });
    await add('enrollments', { participant_id: id, cohort_id: K, status: 'active' });
    await add('cohort_groups', { id: g, cohort_id: K, name });
    await add('cohort_group_members', { cohort_id: K, participant_id: id, group_id: g });
  }
  await add('workshop_sessions', { requirement_id: W, cohort_id: K, group_id: G1, title_ar: 'يوم', secret: 'x', starts_at: at(3), ends_at: at(3.1) });
  await add('workshop_sessions', { requirement_id: W, cohort_id: OLD, title_ar: 'يوم', secret: 'x', starts_at: at(3), ends_at: at(3.1) });
  await add('coaching_sessions', { participant_id: P1, requirement_id: C, status: 'attended', kind: 'manual', provider: 'manual' });
}, 60000);

describe('بوابة m2.sessions لرحلة السبرنتات', () => {
  it('دفعة سبرنتات ينقصها موعد لا تمر، والكلاسيكية على قاعدتها، والحكم حكم ملف الدفعة', async () => {
    const raw = await listed();
    expect((await item(raw)).ok).toBe(true);
    const planned = await gateCohorts(raw, query);
    expect(planned[1]).toEqual(raw[1]);
    // يوم للمجموعة الأولى وحدها، وجلسة لعضو واحد من اثنين
    expect(planned[0].session_plan).toMatchObject({ total: 2, set: 0 });
    const x = await item(planned);
    expect([x.ok, x.label]).toEqual([false, 'دفعات جهات لم تكتمل مواعيدها: أ (0 من 2)']);
    expect(gateOfItem(x).ok).toBe(false);
    for (const c of planned) expect(file(c).ok).toBe(c.id !== K);
  });

  it('تعذّر قراءة واحدة: «تعذّر الفحص» لا نجاح ولا فشل، ولا تُمس الكلاسيكية', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = async (q) => { if (/from leaders\.placements/.test(q)) throw new Error('SQL 500'); return query(q); };
    const planned = await gateCohorts(await listed(), down);
    quiet.mockRestore();
    expect(planned.map((c) => !!c.session_plan_failed)).toEqual([true, false]);
    const fact = gateOfItem(await item(planned));
    const check = STAGES[1].checks.find((c) => c.id === 'm2.sessions');
    expect(judge(check, { 'm2.sessions': fact }, {}).status).toBe('unknown');
    expect(fact.reason).toContain('أ');
    expect(file(planned[0])).toMatchObject({ ok: false, unchecked: true });
  });

  it('بلا دفعة على نسخة لا يُسأل شيء زائد', async () => {
    const ask = vi.fn();
    const rows = [{ id: 'x', organization_id: 'o', status: 'running', program_version_id: null }];
    expect(await gateCohorts(rows, ask)).toBe(rows);
    expect(ask).not.toHaveBeenCalled();
  });

  it('حين تكتمل مواعيدها تمر البوابة ويكتمل بندها', async () => {
    await add('workshop_sessions', { requirement_id: W, cohort_id: K, group_id: G2, title_ar: 'يوم', secret: 'x', starts_at: at(4), ends_at: at(4.1) });
    await add('coaching_sessions', { participant_id: P2, requirement_id: C, status: 'booked', kind: 'manual', provider: 'manual' });
    const planned = await gateCohorts(await listed(), query);
    expect(planned[0].session_plan).toEqual({ total: 2, set: 2, later: [], missing: [] });
    expect((await item(planned)).ok).toBe(true);
    expect(planned.every((c) => file(c).ok)).toBe(true);
  });

  it('استعلام الدفع في البوابات يقرأ تاريخيها، فتُعرف الجارية منها ولا تُقال «لا دفعة جارية» وهي جارية', async () => {
    const src = readFileSync(join(root, 'scripts/ops/stage-gates.mjs'), 'utf8');
    const q = /sql\(`(select id, name, organization_id[^`]*from leaders\.cohorts)`\)/.exec(src)[1];
    const rows = (await query(q)).map((c) => ({ ...c, status: 'running', starts_on: at(-5).slice(0, 10), ends_on: null, content_release: null }));
    expect(q).toMatch(/starts_on, ends_on/);
    expect(launchReadiness({ cohorts: rows.slice(0, 1) }).find((x) => x.check === 'm2.release-pinned')).toMatchObject({ ok: false });
  });
});
