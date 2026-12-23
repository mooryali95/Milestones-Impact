// ترحيل 20261223130000 (المعالم وقواعد التقييم داخل النسخة، وcohorts.version_locked) على قاعدة مؤقتة: يكمل كل نسخة لا تحملهما
// بشكل milestonesSnapshot وrulesSnapshot نفسه، ولا يمس نسخة تحملهما، ويغلق منفذ التصحيح بعده، وإعادته بلا أثر
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { milestonesSnapshot, rulesSnapshot, versionDiff } from '../../supabase/functions/leaders-api/version-rules.js';

const NAME = '20261223130000_leaders_version_rules_and_lock';
const SQL = readFileSync(join(__dirname, `../../supabase/migrations/${NAME}.sql`), 'utf8');
const U = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const [PA, PB, OLD, USED, LAST, BV, M1, M2, M3] = [1, 2, 11, 12, 13, 14, 21, 22, 23].map(U);
const RULES = { weights: { continuous: 30, milestones: 20, project: 30, post: 20 }, thresholds: { pass: 70 }, approval: 'committee_majority', committee: ['who@x.sa'], committee_size: 3, version: 4 };
const BEFORE = `create schema leaders;
  create table leaders.schema_migrations (name text primary key);
  create table leaders.programs (id uuid primary key, name text not null, final_eval jsonb);
  create table leaders.program_versions (id uuid primary key, program_id uuid not null, number int not null, data jsonb not null);
  create table leaders.cohorts (id uuid primary key default gen_random_uuid(), name text, program_id uuid not null, program_version_id uuid);
  create table leaders.program_milestones (id uuid primary key, program_id uuid not null, stage_key text, title_ar text not null, offset_days int not null default 0, weight numeric,
    active boolean not null default true, sort smallint not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
  create function leaders.frozen() returns trigger language plpgsql as $f$ begin
    if coalesce(current_setting('leaders.program_version_fix', true), '') <> 'on' then raise exception 'frozen'; end if; return new; end $f$;
  create trigger program_version_frozen before update on leaders.program_versions for each row execute function leaders.frozen();
  insert into leaders.programs values ('${PA}', 'القادة', '${JSON.stringify(RULES)}'), ('${PB}', 'سفراء', null);
  insert into leaders.program_milestones (id, program_id, stage_key, title_ar, offset_days, weight, active, sort) values
    ('${M2}', '${PA}', 's2', 'الثاني', 7, 10, true, 2), ('${M1}', '${PA}', 's1', 'الأول', 0, null, true, 1), ('${M3}', '${PA}', 's1', 'موقوف', 0, null, false, 3);
  insert into leaders.program_versions values
    ('${OLD}', '${PA}', 1, '{"stages":[],"requirements":[]}'),
    ('${USED}', '${PA}', 2, '{"stages":[],"requirements":[],"milestone_stages":{"${M2}":"s1"}}'),
    ('${LAST}', '${PA}', 3, '{"stages":[],"requirements":[]}'), ('${BV}', '${PB}', 1, '{"stages":[],"requirements":[]}');
  insert into leaders.cohorts (name, program_id, program_version_id) values ('دفعة', '${PA}', '${USED}');`;
const rows = async (d, q) => (await d.query(q)).rows;
const data = async (d, id) => (await rows(d, `select data from leaders.program_versions where id = '${id}'`))[0].data;

describe(`ترحيل ${NAME}`, { timeout: 30000 }, () => {
  it('يكمل كل نسخة لا تحملهما بشكل اللقطة نفسه، وإعادته بلا أثر، والنسخ مجمّدة بعده', async () => {
    const d = new PGlite(); await d.exec(BEFORE); await d.exec(SQL);
    // الصف كما يصل الخادم من PostgREST (JSON من القاعدة نفسها، فالوزن رقم لا نص)
    const live = (await rows(d, `select to_jsonb(m) j from leaders.program_milestones m where program_id = '${PA}'`)).map((r) => r.j);
    const last = await data(d, LAST);
    // الشكل نفسه الذي يكتبه النشر: فلا فرق زائف بين النسخة والمسودة
    expect(last.milestones).toEqual(milestonesSnapshot(live));
    expect(last.final_eval).toEqual(rulesSnapshot(RULES));
    const now = versionDiff(last, { stages: [], requirements: [], milestones: milestonesSnapshot(live), final_eval: rulesSnapshot(RULES) });
    expect([now.rules, now.milestones]).toEqual([[], { added: [], removed: [], changed: [], moves: false }]);
    // موضع المعلم كما جمّدته نسخة السبرنتات
    expect((await data(d, USED)).milestones.map((m) => [m.id, m.stage_key])).toEqual([[M1, 's1'], [M2, 's1']]);
    // والقديمة غير العاملة كذلك: لا تُختار لدفعة نسخة تقرأ مسودة البرنامج
    expect((await data(d, OLD)).milestones).toEqual(last.milestones);
    expect(await data(d, BV)).toMatchObject({ milestones: [], final_eval: {} });
    // نسخة الأصل قبل الترحيل لما مُسّ وحده، وتبقى كما هي عند الإعادة
    expect((await rows(d, 'select number, data from leaders.backup_20261223_version_rules order by program_id, number')).map((r) => [r.number, 'milestones' in r.data])).toEqual([[1, false], [2, false], [3, false], [1, false]]);
    expect(await rows(d, 'select version_locked from leaders.cohorts')).toEqual([{ version_locked: false }]);
    // تعديل لاحق على البرنامج لا يدخل نسخة تحملهما
    await d.exec(`update leaders.program_milestones set offset_days = 99; update leaders.programs set final_eval = '{}'; ${SQL}`);
    expect(await data(d, LAST)).toEqual(last);
    await expect(d.exec(`update leaders.program_versions set data = '{}'`)).rejects.toThrow('frozen');
  });
});
