// ترحيل 20261222100000 على قاعدة مؤقتة حقيقية (PGlite): بصمة التوزيع، وحفظه كله أو لا شيء (apply_sprint_layout)،
// وإنشاء البرنامج بمراحله وبنوده ومعالمه معًا (create_sprint_program)، والقيد الموسّع، وإعادة التشغيل بلا أثر.
// الجداول من اللقطة نفسها (supabase/schema/baseline.sql) بقيودها، فلا يختلف الاختبار عن القاعدة.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const NAME = '20261222100000_leaders_sprint_layout';
const SQL = readFileSync(join(__dirname, `../../supabase/migrations/${NAME}.sql`), 'utf8');
const BASE = readFileSync(join(__dirname, '../../supabase/schema/baseline.sql'), 'utf8');
const table = (t) => new RegExp(`create table if not exists leaders\\.${t} \\([\\s\\S]*?\\n\\);`).exec(BASE)[0];
const PROG = '00000000-0000-4000-8000-000000000700', OTHER = '00000000-0000-4000-8000-000000000701', P1 = '00000000-0000-4000-8000-000000000901';
const R = (n) => `00000000-0000-4000-8000-00000000010${n}`;
const M = '00000000-0000-4000-8000-000000000201';
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  ${['programs', 'journey_stages', 'stage_requirements', 'program_milestones', 'participant_stage_overrides'].map(table).join('\n')}
  alter table leaders.stage_requirements add constraint stage_requirements_stage_fk foreign key (program_id, stage_key) references leaders.journey_stages(program_id, key) on update cascade on delete cascade;
  alter table leaders.journey_stages add constraint journey_stages_program_id_fkey foreign key (program_id) references leaders.programs(id) on delete cascade;
  alter table leaders.participant_stage_overrides drop constraint participant_stage_overrides_action_check;
  alter table leaders.participant_stage_overrides add constraint participant_stage_overrides_action_check check (action in ('open', 'complete', 'skip'));
  insert into leaders.programs (id, name) values ('${PROG}', 'برنامج'), ('${OTHER}', 'آخر');
  insert into leaders.journey_stages (program_id, key, sort, title_ar, duration_label, duration_days, phase) values
    ('${PROG}', 'a', 1, 'أ', '', 7, 'qualification'), ('${PROG}', 'b', 2, 'ب', '', 7, 'qualification'), ('${OTHER}', 'a', 1, 'أ', '', 7, 'qualification');
  insert into leaders.stage_requirements (id, program_id, stage_key, code, title_ar, kind) values
    ('${R(1)}', '${PROG}', 'a', 'A-1', 'بند', 'check'), ('${R(2)}', '${PROG}', 'b', 'B-1', 'بند', 'check'), ('${R(3)}', '${OTHER}', 'a', 'A-1', 'بند', 'check');
  insert into leaders.program_milestones (id, program_id, stage_key, title_ar) values ('${M}', '${PROG}', 'b', 'معلم');`;

async function db() { const d = new PGlite(); await d.exec(BEFORE); await d.exec(SQL); return d; }
const stampOf = async (d, p = PROG) => (await d.query('select leaders.sprint_stamp($1) s', [p])).rows[0].s;
const apply = async (d, stamp, stages, reqs, ms = [], p = PROG) => (await d.query('select leaders.apply_sprint_layout($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6) s',
  [p, stamp, JSON.stringify(stages), JSON.stringify(reqs), JSON.stringify(ms), 'a@example.sa'])).rows[0].s;
const all = async (d) => JSON.stringify([
  (await d.query('select * from leaders.programs order by id')).rows, (await d.query('select * from leaders.journey_stages order by program_id, key')).rows,
  (await d.query('select * from leaders.stage_requirements order by id')).rows, (await d.query('select * from leaders.program_milestones order by id')).rows,
]);
const stage = (key, sort, extra = {}) => ({ key, sort, title_ar: `مرحلة ${key}`, duration_label: '', duration_days: 14, active: true, phase: 'qualification', rules: { sprint: { cap: 4.5 } }, ...extra });
const req = (id, stage_key, code, extra = {}) => ({ id, stage_key, code, kind: 'check', title_ar: 'بند', sort: 10, required: true, needs_review: false, active: true, config: {}, dimension: null, level: null, ...extra });

describe(`ترحيل ${NAME}`, { timeout: 60000 }, () => {
  it('يكتب السبرنتات وبنودها ومراجع المعالم معًا، ويعيد البصمة الجديدة، ولا يمس برنامجًا آخر', async () => {
    const d = await db();
    const s0 = await stampOf(d), other = await stampOf(d, OTHER);
    const s1 = await apply(d, s0, [stage('n', 1), stage('a', 2), stage('b', 3, { active: false })], [req(R(2), 'n', 'B-1', { title_ar: 'نُقل' }), req(null, 'n', 'N-1', { kind: 'model', config: { model_key: 'wbs' } })], [{ id: M, stage_key: 'n' }]);
    expect(s1).toBe(await stampOf(d));
    expect(s1).not.toBe(s0);
    expect((await d.query(`select key, sort, active, updated_by from leaders.journey_stages where program_id = '${PROG}' order by sort`)).rows).toEqual([
      { key: 'n', sort: 1, active: true, updated_by: 'a@example.sa' }, { key: 'a', sort: 2, active: true, updated_by: 'a@example.sa' }, { key: 'b', sort: 3, active: false, updated_by: 'a@example.sa' }]);
    expect((await d.query(`select id, stage_key, title_ar from leaders.stage_requirements where code = 'B-1'`)).rows).toEqual([{ id: R(2), stage_key: 'n', title_ar: 'نُقل' }]);
    expect((await d.query(`select config from leaders.stage_requirements where code = 'N-1'`)).rows).toEqual([{ config: { model_key: 'wbs' } }]);
    expect((await d.query('select stage_key from leaders.program_milestones')).rows).toEqual([{ stage_key: 'n' }]);
    expect(await stampOf(d, OTHER)).toBe(other);
  });

  it('صف واحد يفشل فلا يتغير شيء: رمز مكرر، وبند برنامج آخر، ومرحلة بلا اسم، ومعلم غريب', async () => {
    const d = await db();
    const s = await stampOf(d), before = await all(d);
    const good = [stage('n', 1), stage('a', 5, { title_ar: 'غيرها' })];
    await expect(apply(d, s, good, [req(null, 'n', 'NEW'), req(null, 'n', 'A-1')])).rejects.toThrow(/stage_requirements_program_code_key/);
    expect(await all(d)).toBe(before);
    await expect(apply(d, s, good, [req(R(1), 'n', 'A-1'), req(R(3), 'n', 'A-1')])).rejects.toMatchObject({ code: 'P0002' });
    expect(await all(d)).toBe(before);
    await expect(apply(d, s, [...good, stage('z', 9, { title_ar: null })], [])).rejects.toThrow(/title_ar/);
    expect(await all(d)).toBe(before);
    await expect(apply(d, s, good, [req(R(1), 'n', 'A-1')], [{ id: R(9), stage_key: 'n' }])).rejects.toMatchObject({ code: 'P0002' });
    expect(await all(d)).toBe(before);
  });

  it('بصمة قديمة تُرد P0006 بلا أثر، وبرنامج غير موجود P0002', async () => {
    const d = await db();
    const s = await stampOf(d);
    await d.exec(`update leaders.stage_requirements set title_ar = 'عدّله زميل' where id = '${R(1)}'`);
    const before = await all(d);
    await expect(apply(d, s, [stage('a', 1)], [])).rejects.toMatchObject({ code: 'P0006' });
    await expect(apply(d, null, [stage('a', 1)], [])).rejects.toMatchObject({ code: 'P0006' });
    expect(await all(d)).toBe(before);
    await expect(apply(d, s, [], [], [], '00000000-0000-4000-8000-000000000999')).rejects.toMatchObject({ code: 'P0002' });
  });

  it('البصمة للمحتوى وحده: الأختام وتوفر الاتصال الفوري لا يغيّرانها، والقاعدة والاسم يغيّرانها', async () => {
    const d = await db();
    const s = await stampOf(d);
    await d.exec(`update leaders.journey_stages set updated_at = now(), updated_by = 'x' where program_id = '${PROG}';
      update leaders.stage_requirements set updated_at = now(), config = '{"instant_until": "2026-12-22T10:00:00Z"}' where id = '${R(1)}'`);
    expect(await stampOf(d)).toBe(s);
    await d.exec(`update leaders.journey_stages set rules = '{"unlock": "approval"}' where program_id = '${PROG}' and key = 'a'`);
    expect(await stampOf(d)).not.toBe(s);
  });

  it('create_sprint_program: البرنامج ومراحله وبنوده ومعالمه وإعداداته معًا، وبند فاشل لا يترك برنامجًا', async () => {
    const d = await db();
    const make = (reqs) => d.query('select leaders.create_sprint_program($1::jsonb, $2::jsonb, $3::jsonb, $4::jsonb, $5) id', [
      JSON.stringify({ name: 'قيادي', description_ar: null, cert: { a: 1 }, final_eval: { b: 2 }, katon_points: { c: 3 }, capstone_settings: { closing_for: 'all' } }),
      JSON.stringify([stage('sp-1', 1), stage('end', 2, { phase: 'impact', rules: {} })]), JSON.stringify(reqs), JSON.stringify([{ stage_key: 'sp-1', title_ar: 'معلم', sort: 1 }]), 'a@example.sa']);
    const before = await all(d);
    await expect(make([req(null, 'sp-1', 'S1'), req(null, 'nowhere', 'S2')])).rejects.toThrow(/stage_requirements_stage_fk/);
    expect(await all(d)).toBe(before);
    const id = (await make([req(null, 'sp-1', 'S1'), req(null, 'end', 'S2')])).rows[0].id;
    expect((await d.query('select name, is_default, cert, final_eval, katon_points, capstone_settings, created_by from leaders.programs where id = $1', [id])).rows[0]).toEqual({
      name: 'قيادي', is_default: false, cert: { a: 1 }, final_eval: { b: 2 }, katon_points: { c: 3 }, capstone_settings: { closing_for: 'all' }, created_by: 'a@example.sa' });
    expect((await d.query('select stage_key, code from leaders.stage_requirements where program_id = $1 order by code', [id])).rows).toEqual([{ stage_key: 'sp-1', code: 'S1' }, { stage_key: 'end', code: 'S2' }]);
    expect((await d.query('select stage_key, anchor, complete, active from leaders.program_milestones where program_id = $1', [id])).rows).toEqual([{ stage_key: 'sp-1', anchor: 'stage_end', complete: 'stage', active: true }]);
  });

  it('التدخل يقبل include وexclude ومعهما القيم الثلاث، ويرفض غيرها، والدوال للخادم وحده، والإعادة بلا أثر', async () => {
    const d = await db();
    await d.exec(SQL);
    const put = (k, action) => d.query('insert into leaders.participant_stage_overrides (participant_id, program_id, stage_key, action) values ($1, $2, $3, $4)', [P1, PROG, k, action]);
    for (const a of ['open', 'complete', 'skip', 'include', 'exclude']) await put(a, a);
    await expect(put('x', 'burn')).rejects.toThrow(/action_check/);
    const can = (role, fn) => d.query('select has_function_privilege($1, $2, $3) ok', [role, `leaders.${fn}`, 'execute']).then((r) => r.rows[0].ok);
    for (const fn of ['sprint_stamp(uuid)', 'apply_sprint_layout(uuid, text, jsonb, jsonb, jsonb, text)', 'create_sprint_program(jsonb, jsonb, jsonb, jsonb, text)']) {
      expect([fn, await can('service_role', fn), await can('anon', fn), await can('authenticated', fn)]).toEqual([fn, true, false, false]);
    }
    expect((await d.query('select name from leaders.schema_migrations')).rows).toEqual([{ name: NAME }]);
  });
});
