// ترحيل 20261225100000 على قاعدة مؤقتة حقيقية (PGlite): جدولا التمييز والأسئلة بقيودهما وصلاحياتهما، وبقاء الملاحظة بعد حذف الباب، وإعادة التطبيق بلا خطأ
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261225100000_leaders_book_notes.sql'), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(1), M = U(2), Q = U(3);
let db;
const q = async (s, p) => (await db.query(s, p)).rows;
const ask = (extra = {}) => { const r = { participant_id: P, module_id: M, chapter_title: 'باب', section_key: '', block_hash: 'h', quote: 'مقطع', author_kind: 'participant', body: 'سؤال', ...extra }; const k = Object.keys(r); return q(`insert into leaders.book_questions (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, k.map((x) => r[x])); };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema leaders; create table leaders.schema_migrations (name text primary key);
    create table leaders.participants (id uuid primary key); create table leaders.handbook_modules (id uuid primary key);
    insert into leaders.participants values ('${P}'); insert into leaders.handbook_modules values ('${M}');`);
  await db.exec(SQL);
  await db.exec(SQL);
}, 60_000);

describe('book_marks وbook_questions', () => {
  it('السؤال بموضعه، والرد من الفريق بكاتبه وبلا موضع', async () => {
    await ask({ id: Q });
    await q(`insert into leaders.book_questions (participant_id, parent_id, author_kind, author_ref, body) values ($1, $2, 'staff', 'n@x', 'جواب')`, [P, Q]);
    // سؤال بلا موضع، ورد بلا كاتب، ومشارك ببريد، وسؤال من الفريق، ونص فارغ: كلها تُرفض
    for (const bad of [{ quote: null }, { author_ref: 'p@x' }, { author_kind: 'staff', author_ref: 'n@x' }, { body: '  ' }, { body: 'م'.repeat(2001) }, { status: 'x' }]) await expect(ask(bad), JSON.stringify(bad).slice(0, 60)).rejects.toThrow();
    await expect(q(`insert into leaders.book_questions (participant_id, parent_id, author_kind, body) values ($1, $2, 'staff', 'بلا كاتب')`, [P, Q])).rejects.toThrow();
  });
  it('الملاحظة: نصها لا يفرغ ومقطعها بحده، والتمييز بلا نص', async () => {
    const mark = (quote, note) => q(`insert into leaders.book_marks (participant_id, module_id, chapter_title, block_hash, quote, note) values ($1, $2, 'باب', 'h', $3, $4)`, [P, M, quote, note]);
    await mark('مقطع', null); await mark('مقطع', 'ملاحظة');
    await expect(mark('مقطع', ' ')).rejects.toThrow();
    await expect(mark('م'.repeat(601), null)).rejects.toThrow();
  });
  it('حذف الباب يبقي ما كُتب باسمه، وحذف المشارك يمحو كل ما له', async () => {
    await q(`delete from leaders.handbook_modules`);
    expect(await q(`select distinct module_id, chapter_title from leaders.book_marks`)).toEqual([{ module_id: null, chapter_title: 'باب' }]);
    await q(`delete from leaders.participants`);
    expect((await q(`select (select count(*) from leaders.book_marks)::int + (select count(*) from leaders.book_questions)::int n`))[0].n).toBe(0);
  });
  it('مغلقان على الزائر والمسجّل، وRLS مفعّل', async () => {
    const r = await q(`select relname, relrowsecurity rls, has_table_privilege('anon', oid, 'select') a, has_table_privilege('authenticated', oid, 'select') u, has_table_privilege('service_role', oid, 'insert') s from pg_class where relname in ('book_marks', 'book_questions') order by 1`);
    expect(r).toEqual(['book_marks', 'book_questions'].map((relname) => ({ relname, rls: true, a: false, u: false, s: true })));
  });
});
