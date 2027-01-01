// ترحيل 20270101100000 على قاعدة مؤقتة حقيقية (PGlite): قيود موعد المتابعة وصلاحياته، وحذفه مع المشارك، وإعادة التطبيق بلا خطأ
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20270101100000_leaders_participant_followups.sql'), 'utf8');
const P = '00000000-0000-4000-8000-000000000001';
let db;
const q = async (s, p) => (await db.query(s, p)).rows;
const add = (x = {}) => { const r = { participant_id: P, author: 'a@x.sa', body: 'أتصل به', due_on: '2027-01-05', ...x }; return q('insert into leaders.participant_followups (participant_id, author, body, due_on) values ($1, $2, $3, $4)', [r.participant_id, r.author, r.body, r.due_on]); };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema leaders; create table leaders.schema_migrations (name text primary key);
    create table leaders.participants (id uuid primary key); insert into leaders.participants values ('${P}');`);
  await db.exec(SQL);
  await db.exec(SQL);
}, 60_000);

it('النص بحده، والكاتب ببريد مصغّر، واليوم لازم، ولا مشارك مجهول', async () => {
  await add();
  // كاتب واحد وموعدان على مشارك واحد: يحدث بعد دمج حسابين فلا تمنعه القاعدة
  await add();
  for (const bad of [{ body: ' ' }, { body: 'م'.repeat(201) }, { author: 'A@x.sa' }, { due_on: null }, { participant_id: '00000000-0000-4000-8000-000000000009' }]) await expect(add(bad), JSON.stringify(bad).slice(0, 60)).rejects.toThrow();
});
it('مغلق على الزائر والمسجّل، وRLS مفعّل، والخادم وحده يكتب', async () => {
  expect(await q(`select relrowsecurity rls, has_table_privilege('anon', oid, 'select') a, has_table_privilege('authenticated', oid, 'select') u, has_table_privilege('service_role', oid, 'delete') s from pg_class where relname = 'participant_followups'`)).toEqual([{ rls: true, a: false, u: false, s: true }]);
});
it('حذف المشارك يحذف مواعيده، والترحيل مسجّل مرة', async () => {
  await q('delete from leaders.participants');
  expect(await q('select (select count(*) from leaders.participant_followups)::int n, (select count(*) from leaders.schema_migrations)::int m')).toEqual([{ n: 0, m: 1 }]);
});
