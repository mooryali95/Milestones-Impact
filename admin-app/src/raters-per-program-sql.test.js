// ترحيل 20270103100000 على قاعدة مؤقتة حقيقية (PGlite): المقيّم نفسه يُدعى لبرنامج ثانٍ ولا يُمس تقديره الأول، والجاري يبقى واحدًا، وإعادة التطبيق بلا خطأ
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20270103100000_leaders_raters_per_program.sql'), 'utf8');
const P = '00000000-0000-4000-8000-000000000001';
let db;
const q = async (s, p) => (await db.query(s, p)).rows;
const add = (x = {}) => q('insert into leaders.raters (participant_id, email, phase, cycle_id, answers) values ($1, $2, $3, $4, $5) returning id', [P, x.email || 'boss@x.sa', x.phase || 'post', x.cycle || null, x.answers || '{"q1":4}']);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create schema leaders; create table leaders.schema_migrations (name text primary key);
    create table leaders.raters (id serial primary key, participant_id uuid, email text, phase text, cycle_id uuid, answers jsonb);
    create unique index raters_impact_email_phase_key on leaders.raters (participant_id, email, phase) where cycle_id is null;`);
  await add();
  await db.exec(SQL);
  await db.exec(SQL);
}, 60_000);

it('الصف القائم كما هو، والقيد الجديد محل القديم، والترحيل مسجّل مرة', async () => {
  expect(await q('select answers, superseded_at from leaders.raters')).toEqual([{ answers: { q1: 4 }, superseded_at: null }]);
  expect((await q("select indexname from pg_indexes where tablename = 'raters' and indexname like 'raters_impact%'")).map((r) => r.indexname)).toEqual(['raters_impact_current_key']);
  expect(await q('select count(*)::int n from leaders.schema_migrations')).toEqual([{ n: 1 }]);
});
it('لا جاريان للمقيّم نفسه، وبعد تأريخ الأول يُفتح الثاني ويبقى الأول بإجابته', async () => {
  await expect(add()).rejects.toThrow(/raters_impact_current_key/);
  await add({ phase: 'pre' });
  await q("update leaders.raters set superseded_at = now() where phase = 'post'");
  await add({ answers: '{"q1":5}' });
  await expect(add()).rejects.toThrow(/raters_impact_current_key/);
  expect((await q("select answers from leaders.raters where phase = 'post' order by id")).map((r) => r.answers.q1)).toEqual([4, 5]);
});
