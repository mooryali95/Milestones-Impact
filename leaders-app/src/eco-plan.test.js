// «حوّل مبادرتك إلى خطة» (الاستمرارية 1): البذرة المحضة، وحال الزر، وعقد الخادم المغلق، والترحيل على قاعدة مؤقتة (PGlite).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { PLAN_ALLOW_MAX, PLAN_HEALTH, PLAN_MAX_TASKS, PLAN_PROJECT_RE, planAllow, planGate, planOpenFor, planProgress, planSeed, planState } from '../../supabase/functions/leaders-api/eco-plan.js';

const api = (f) => readFileSync(join(__dirname, '../../supabase/functions/leaders-api', f), 'utf8');
const COLS = ['الرمز', 'النشاط', 'البداية', 'النهاية', 'يعتمد على'];
const NOW = Date.UTC(2026, 11, 8, 15);

describe('البذرة', () => {
  it('العنوان والتاريخان والأنشطة واعتمادها، ولا شيء غيرها', () => {
    const seed = planSeed({ title: '  رقمنة الطلبات ', start: '2027-01-03', end: '2027-03-31', sponsor_email: 's@x.sa' }, COLS,
      [['A', 'تحليل', '2027-01-03', '2027-01-10', ''], ['B', 'بناء', '2027-01-11', '2027-02-01', 'A'], ['', '', '', '', '']], NOW);
    expect(seed).toEqual({ v: 1, title: 'رقمنة الطلبات', start: '2027-01-03', end: '2027-03-31', tasks: [
      { code: 'A', name: 'تحليل', start: '2027-01-03', end: '2027-01-10', deps: [] },
      { code: 'B', name: 'بناء', start: '2027-01-11', end: '2027-02-01', deps: [{ code: 'A', type: 'FS', lag: 0 }] },
    ] });
    expect(JSON.stringify(seed)).not.toContain('s@x.sa');
  });

  it('الأسابيع تُحسب من تاريخ البدء، وبلا تاريخ بدء من يوم الطلب', () => {
    const rows = [['A', 'تحليل', 'الأسبوع 1', 'الأسبوع 2', '']];
    expect(planSeed({ title: 'م', start: '2027-01-03' }, COLS, rows, NOW).tasks[0]).toMatchObject({ start: '2027-01-03', end: '2027-01-16' });
    const free = planSeed({ title: 'م' }, COLS, rows, NOW);
    expect([free.start, free.tasks[0].start, free.tasks[0].end, free.end]).toEqual(['2026-12-08', '2026-12-08', '2026-12-21', null]);
  });

  it('اعتماد على رمز ليس في الجدول أو على النشاط نفسه يُسقط، والنشاط بلا اسم لا ينتقل', () => {
    const seed = planSeed({ title: 'م', start: '2027-01-03' }, COLS, [['A', 'تحليل', '2027-01-03', '2027-01-10', 'Z، A'], ['B', '', '2027-01-11', '2027-01-12', 'A']], NOW);
    expect(seed.tasks).toEqual([{ code: 'A', name: 'تحليل', start: '2027-01-03', end: '2027-01-10', deps: [] }]);
  });

  it('بلا عنوان أو بلا نشاط مسمى: لا بذرة. والأنشطة والنصوص بسقف', () => {
    expect(planSeed({ title: '' }, COLS, [['A', 'تحليل', '', '', '']], NOW)).toBe(null);
    expect(planSeed({ title: 'م' }, COLS, [], NOW)).toBe(null);
    const many = Array.from({ length: PLAN_MAX_TASKS + 20 }, (_, i) => [`T${i}`, 'ن'.repeat(400), '', '', '']);
    const seed = planSeed({ title: 'ع'.repeat(400) }, COLS, many, NOW);
    expect([seed.tasks.length, seed.tasks[0].name.length, seed.title.length]).toEqual([PLAN_MAX_TASKS, 200, 200]);
  });
});

describe('حال الزر ورقم الخطة', () => {
  it('الزر للمعتمد صاحب البذرة بلا خطة قائمة، والمفتاح المغلق يخفي كل شيء', () => {
    expect(planState(true, true, {}, null)).toEqual({ success: true, ready: true, can: true, linked: false });
    expect(planState(true, true, {}, 'p1')).toMatchObject({ can: false, linked: true });
    expect(planState(true, false, null, null)).toMatchObject({ ready: true, can: false, linked: false });
    expect(planState(false, true, {}, 'p1')).toEqual({ success: true, ready: false, can: false, linked: false });
  });
  it('رقم الخطة حروف وأرقام وشرطتان وحدها', () => {
    expect(['p_1-A', 'a'.repeat(100)].every((v) => PLAN_PROJECT_RE.test(v))).toBe(true);
    expect(['', 'a b', "x';--", 'a'.repeat(101), '../x'].some((v) => PLAN_PROJECT_RE.test(v))).toBe(false);
  });
});

describe('عقد الخادم', () => {
  const ts = api('eco-plan.ts'), index = api('index.ts');
  it('المفتاح مغلق، وكل طريق يفحصه قبل أي قراءة', () => {
    expect(ts).toContain('export const ECO_PLAN = { open: false };');
    for (const fn of ['state', 'toolSeed', 'toolLink']) {
      const body = ts.slice(ts.indexOf(`export async function ${fn}(`));
      expect(body.slice(0, body.indexOf('\n}'))).toMatch(/^[^\n]*\n\s*if \(!gate\(sw\)/);
      expect(body.slice(0, body.indexOf('\n}'))).toContain('openFor(sw, ');
    }
  });
  it('قائمة السماح: من متغير بيئة وحده، ولا بريد في الشفرة', () => {
    expect(ts).toContain("Deno.env.get('ECO_PLAN_ALLOW')");
    expect(ts + api('eco-plan.js')).not.toMatch(/['"`][^'"`\s@]+@[^'"`\s@]+\.[a-z]{2,}['"`]/i);
  });
  it('planAllow وplanGate وplanOpenFor', () => {
    expect(planAllow(' A@x.io, b@y.io\nA@X.IO bad @no x@y ')).toEqual(['a@x.io', 'b@y.io']);
    expect(planAllow(Array.from({ length: 30 }, (_, i) => `u${i}@x.io`).join(',')).length).toBe(PLAN_ALLOW_MAX);
    for (const v of [undefined, null, '', ' , ']) { expect(planAllow(v)).toEqual([]); expect(planGate(false, v)).toBe(false); expect(planOpenFor(false, v, 'a@x.io')).toBe(false); }
    expect(planGate(true, '')).toBe(true);
    expect(planGate(false, 'a@x.io')).toBe(true);
    expect(planOpenFor(false, 'a@x.io', ' A@X.io ')).toBe(true);
    for (const e of ['b@x.io', '', null, undefined, 7]) expect(planOpenFor(false, 'a@x.io', e)).toBe(false);
    expect(planOpenFor(true, '', null)).toBe(true);
  });
  it('التقدم (م3): نسبة وحال وتاريخ وحدها، والفاسد null، ولا يُقرأ إلا لخطة مرتبطة', () => {
    const full = { v: 1, planId: 'p', name: 'سر', start: '2026-01-01', finish: '2026-03-01', pct: 41.6, health: 'at_risk', phases: [{ name: 'x' }], milestones: [{ name: 'y' }], taskCount: 9, asOf: '2026-12-08' };
    expect(planProgress(full)).toEqual({ pct: 42, health: 'at_risk', as_of: '2026-12-08' });
    expect(planProgress({ pct: 250, health: 'late', asOf: 'x' })).toEqual({ pct: 100, health: 'late', as_of: null });
    expect(planProgress({ pct: -3, health: 'on_track' })).toEqual({ pct: 0, health: 'on_track', as_of: null });
    for (const v of [null, undefined, 'x', {}, { pct: 'a', health: 'late' }, { pct: 5, health: 'great' }, { pct: 5 }]) expect(planProgress(v)).toBeNull();
    expect(PLAN_HEALTH).toEqual(['on_track', 'at_risk', 'late']);
    expect(ts).toContain("select('summary').eq('project_id', projectId)");
    expect(ts).toContain('return linked ? { ...st, progress: await progressOf(linked) } : st;');
    expect(ts.match(/planner_plan_summaries/g).length).toBe(1);
  });
  it('الهوية من جلسة المخطِّط لا من الطلب، والخطة تُربط لمالكها وحده', () => {
    expect(ts).toContain('const u = await toolUser(b);');
    expect(ts).toContain('String(plan.owner) !== u.id');
    expect(ts).not.toMatch(/b\.email|b\.participant/);
  });
  it('الإجراءات الثلاثة موصولة', () => {
    for (const line of ["'eco.tool.plan-seed': (b) => ECOPLAN.toolSeed(b),", "'eco.tool.plan-link': (b) => ECOPLAN.toolLink(b),", "'eco.plan.state': (p) => ECOPLAN.state(p),"]) expect(index).toContain(line);
  });
});

describe('ترحيل جدول الربط', async () => {
  const pg = new PGlite();
  await pg.exec(`create role anon; create role authenticated; create role service_role; create schema leaders;
    create table leaders.schema_migrations (name text primary key);
    create table leaders.participants (id uuid primary key);
    insert into leaders.participants values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');`);
  const sql = readFileSync(join(__dirname, '../../supabase/migrations/20261208100000_ecosystem_plan_links.sql'), 'utf8');
  await pg.exec(sql);
  await pg.exec(sql);
  const P1 = '00000000-0000-0000-0000-000000000001', P2 = '00000000-0000-0000-0000-000000000002';

  it('صف واحد لكل مبادرة، وخطة واحدة لا تُربط بمبادرتين، وحذف المشارك يحذف رابطه', async () => {
    await pg.query('insert into public.eco_plan_links (participant_id, project_id) values ($1, $2)', [P1, 'plan-1']);
    await expect(pg.query('insert into public.eco_plan_links (participant_id, project_id) values ($1, $2)', [P1, 'plan-2'])).rejects.toThrow();
    await expect(pg.query('insert into public.eco_plan_links (participant_id, project_id) values ($1, $2)', [P2, 'plan-1'])).rejects.toThrow();
    await pg.query('delete from leaders.participants where id = $1', [P1]);
    expect((await pg.query('select count(*)::int as n from public.eco_plan_links')).rows[0].n).toBe(0);
  });
  it('لا يصله زائر ولا مستخدم، وسياسات الصفوف مفعّلة، والترحيل مسجَّل', async () => {
    const r = (await pg.query(`select has_table_privilege('anon', 'public.eco_plan_links', 'select') as anon, has_table_privilege('authenticated', 'public.eco_plan_links', 'select') as auth,
      has_table_privilege('service_role', 'public.eco_plan_links', 'insert') as svc, (select relrowsecurity from pg_class where oid = 'public.eco_plan_links'::regclass) as rls,
      (select count(*)::int from leaders.schema_migrations where name = '20261208100000_ecosystem_plan_links') as rec`)).rows[0];
    expect(r).toEqual({ anon: false, auth: false, svc: true, rls: true, rec: 1 });
  });
});
