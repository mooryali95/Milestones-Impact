// ترحيل 20261216100000 على قاعدة مؤقتة حقيقية (PGlite): جدول سلسلة ملاحظات الفصل بقيوده وصلاحياته، وتعبئة ملاحظة الفصل القائمة
// أول رسالة في سلسلتها مرة واحدة (فصول الوثيقة غير البطاقة وحدها)، وكاتبها من السجل، وإعادة التطبيق بلا خطأ ولا تكرار.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261216100000_leaders_chapter_threads.sql'), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(1), CH = U(2), CARD = U(3), LIB = U(4), S1 = U(11), S2 = U(12), S3 = U(13), S4 = U(14), S5 = U(15), S6 = U(16);
const PRE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
  create table leaders.participants (id uuid primary key);
  create table leaders.learning_models (id uuid primary key, key text, capstone_sort int);
  create table leaders.model_submissions (id uuid primary key, participant_id uuid not null references leaders.participants(id) on delete cascade,
    model_id uuid not null, feedback_ar text, reviewed_at timestamptz, reviewed_by text);
  create table leaders.experts (id uuid primary key default gen_random_uuid(), email text not null);
  create table leaders.audit_log (id bigint generated always as identity, actor_type text, actor text, action text, entity text, entity_id text, after jsonb, created_at timestamptz default now());`;

let db;
const q = async (s, p) => (await db.query(s, p)).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(PRE);
  await q(`insert into leaders.participants values ($1)`, [P]);
  await db.exec(`insert into leaders.learning_models values ('${CH}', 'problem', 2), ('${CARD}', 'initiative-charter', 1), ('${LIB}', 'lib', null);
    insert into leaders.model_submissions values
      ('${S1}', '${P}', '${CH}', 'ملاحظة الفصل', '2026-12-01', 'reader@x'),
      ('${S2}', '${P}', '${CARD}', 'ملاحظة البطاقة', '2026-12-01', 'a@x'),
      ('${S3}', '${P}', '${LIB}', 'ملاحظة النموذج', '2026-12-01', 'a@x'),
      ('${S4}', '${P}', '${CH}', '   ', null, null),
      ('${S5}', '${P}', '${CH}', '${'م'.repeat(3000)}', '2026-12-02', 'E@x'),
      ('${S6}', '${P}', '${CH}', 'ملاحظة الفريق بلا سجل', '2026-12-03', 'team@x');
    insert into leaders.experts (email) values ('e@x');
    insert into leaders.audit_log (actor, action, entity_id, after, created_at) values
      ('writer@x', 'submission.review', '${S1}', '{"has_note":true,"as":"admin"}', '2026-11-30'),
      ('reader@x', 'submission.review', '${S1}', '{"has_note":false,"read_only":true,"as":"advisor"}', '2026-12-01');`);
  await db.exec(SQL);
}, 60_000);

describe('chapter_notes', () => {
  it('التعبئة: فصول الوثيقة غير البطاقة وحدها، والكاتب من آخر من كتب لا آخر قارئ', async () => {
    const rows = await q(`select submission_id, author_kind, author_ref, author_as, char_length(body) n, status, created_at::date::text d from leaders.chapter_notes order by submission_id`);
    expect(rows.map((r) => r.submission_id)).toEqual([S1, S5, S6]);
    expect(rows[0]).toMatchObject({ author_kind: 'staff', author_ref: 'writer@x', author_as: 'admin', status: 'open', d: '2026-11-30' });
    // بلا سجل: الصفة من جدول الخبراء، والنص كاملًا كما في feedback_ar (حتى 4000)
    expect(rows[1]).toMatchObject({ author_ref: 'E@x', author_as: 'expert', n: 3000 });
    expect(rows[2]).toMatchObject({ author_ref: 'team@x', author_as: 'admin' });
  });
  it('إعادة التطبيق بلا خطأ ولا تكرار', async () => {
    await db.exec(SQL);
    expect((await q(`select count(*)::int c from leaders.chapter_notes`))[0].c).toBe(3);
    expect((await q(`select name from leaders.schema_migrations`)).map((r) => r.name)).toEqual(['20261216100000_leaders_chapter_threads']);
  });
  it('القيود: رد المشارك بلا بريد، والفريق بصفته، والرد لا يُغلق، والنص لا يفرغ', async () => {
    const [root] = await q(`select id from leaders.chapter_notes where submission_id = $1`, [S1]);
    await q(`insert into leaders.chapter_notes (participant_id, submission_id, parent_id, author_kind, body) values ($1, $2, $3, 'participant', 'رد')`, [P, S1, root.id]);
    await expect(q(`insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, body) values ($1, $2, 'participant', 'p@x', 'رد')`, [P, S1])).rejects.toThrow();
    await expect(q(`insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, body) values ($1, $2, 'staff', 'a@x', 'بلا صفة')`, [P, S1])).rejects.toThrow();
    await expect(q(`insert into leaders.chapter_notes (participant_id, submission_id, parent_id, author_kind, body, status) values ($1, $2, $3, 'participant', 'رد', 'resolved')`, [P, S1, root.id])).rejects.toThrow();
    await expect(q(`insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, author_as, body) values ($1, $2, 'staff', 'a@x', 'admin', '  ')`, [P, S1])).rejects.toThrow();
    await expect(q(`insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, author_as, body) values ($1, $2, 'staff', 'a@x', 'boss', 'x')`, [P, S1])).rejects.toThrow();
    // رد المشارك حتى 2000، ورسالة الفريق حتى 4000
    await expect(q(`insert into leaders.chapter_notes (participant_id, submission_id, parent_id, author_kind, body) values ($1, $2, $3, 'participant', $4)`, [P, S1, root.id, 'ر'.repeat(2001)])).rejects.toThrow();
    await q(`insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, author_as, body) values ($1, $2, 'staff', 'a@x', 'admin', $3)`, [P, S1, 'ف'.repeat(4000)]);
  });
  it('الصلاحيات: RLS مفعّلة ولا صلاحية لغير service_role', async () => {
    expect((await q(`select relrowsecurity r from pg_class where relname = 'chapter_notes'`))[0].r).toBe(true);
    const g = await q(`select grantee from information_schema.role_table_grants where table_name = 'chapter_notes' group by grantee`);
    const who = g.map((r) => r.grantee);
    expect(who).toContain('service_role');
    expect(who).not.toContain('anon');
    expect(who).not.toContain('authenticated');
  });
  it('الحذف مع التسليم والمشارك (on delete cascade)', async () => {
    await q(`delete from leaders.model_submissions where id = $1`, [S5]);
    expect((await q(`select count(*)::int c from leaders.chapter_notes where submission_id = $1`, [S5]))[0].c).toBe(0);
    await q(`delete from leaders.participants where id = $1`, [P]);
    expect((await q(`select count(*)::int c from leaders.chapter_notes`))[0].c).toBe(0);
  });
});
