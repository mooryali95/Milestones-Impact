// أرشفة المبادرة على البنية المرجعية في PGlite: ترتيب الحذف نفسه الذي تنفذه الدالة (initiative-parts.js) يكتمل لمن قيّمت لجنة التحكيم
// مبادرته، وكل ما يُحذف بالتسلسل مع أجزائها داخل الأرشيف أو مستثنى بسببه
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCHIVE_PARTS, CASCADE_EXEMPT, DELETE_STEPS, NOTES_PART } from '../../supabase/functions/leaders-api/initiative-parts.js';
import { PRELUDE } from '../../scripts/db/local-db.mjs';

const BASELINE = readFileSync(join(__dirname, '../../supabase/schema/baseline.sql'), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(1), V = U(2), M = U(3), S = U(4);
let pg;
const n = async (t) => (await pg.query(`select count(*)::int n from leaders.${t} where participant_id = '${P}'`)).rows[0].n;
const assess = (kind, decision, version) => `insert into leaders.capstone_assessments (participant_id, version_id, kind, decision, rubric_fingerprint, scale, score)
  values ('${P}', ${version ? `'${version}'` : 'null'}, '${kind}', '${decision}', 'fp', '100', 80);`;
const seed = `insert into leaders.model_submissions (id, participant_id, model_id) values ('${S}', '${P}', '${M}');
      insert into leaders.chapter_notes (participant_id, submission_id, author_kind, author_ref, author_as, body) values ('${P}', '${S}', 'staff', 'e@example.test', 'expert', 'ملاحظة');
      insert into leaders.capstones (participant_id, status) values ('${P}', 'approved');
      insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot) values ('${V}', '${P}', 1, 'approve', '{}');
      ${assess('expert', 'accept', V)} ${assess('panel', 'panel_close', V)} ${assess('second', 'opinion', V)} ${assess('expert', 'return', null)}
      insert into leaders.capstone_second_opinions (participant_id, version_id, triggers, status) values ('${P}', '${V}', '{appeal}', 'decided'), ('${P}', null, '{borderline}', 'cancelled');
      insert into leaders.panel_assignments (participant_id, version_id, due_date, settings_snapshot) values ('${P}', '${V}', now(), '{}');`;

describe('أرشفة المبادرة على البنية الحقيقية', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(PRELUDE);
    await pg.exec(BASELINE);
    await pg.exec(`insert into leaders.participants (id, email, full_name) values ('${P}', 'p@example.test', 'أول');
      insert into leaders.dimensions (key, title_ar, title_en, sort) values ('leadership', 'القيادة', 'Leadership', 1) on conflict do nothing;
      insert into leaders.learning_models (id, dimension, key, title_ar, capstone_sort) values ('${M}', 'leadership', 'zz-chapter', 'فصل', 999);`);
    await pg.exec(seed);
  }, 120_000);

  it('كل جدول يُحذف بالتسلسل مع أجزاء المبادرة يدخل الأرشيف أو مستثنى بسببه', async () => {
    const removed = ['capstones', 'model_submissions', ...DELETE_STEPS.map((x) => x.table)];
    const { rows } = await pg.query(`select distinct c.relname t from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_class r on r.oid = k.confrelid
      join pg_namespace s on s.oid = r.relnamespace where k.contype = 'f' and k.confdeltype = 'c' and s.nspname = 'leaders' and r.relname = any($1)`, [removed]);
    expect(rows.length).toBeGreaterThan(4);
    expect(rows.map((r) => r.t).filter((t) => ![...ARCHIVE_PARTS, NOTES_PART].includes(t) && !CASCADE_EXEMPT[t])).toEqual([]);
    expect([...ARCHIVE_PARTS].sort()).toEqual(DELETE_STEPS.map((x) => x.table).sort());
  });

  it('الحذف المباشر لصف لجنة مرفوض، والحذف بترتيب الدالة يكتمل ولا يبقى من المبادرة شيء', async () => {
    await expect(pg.exec(`delete from leaders.capstone_assessments where participant_id = '${P}'`)).rejects.toThrow(/لا تُحذف/);
    for (const { table, not } of DELETE_STEPS) await pg.exec(`delete from leaders.${table} where participant_id = '${P}'${not ? ` and ${not[0]} <> '${not[1]}'` : ''}`);
    await pg.exec(`delete from leaders.model_submissions where participant_id = '${P}'; delete from leaders.capstones where participant_id = '${P}'`);
    for (const t of ['capstones', 'model_submissions', NOTES_PART, ...ARCHIVE_PARTS]) expect([t, await n(t)]).toEqual([t, 0]);
  });

  it('archive_initiative: أجزاؤها أجزاء initiative-parts.js نفسها، وتؤرشف من قيّمته اللجنة كاملًا، ومن لا مبادرة له لا أثر', async () => {
    await pg.exec(seed);
    const call = async (ctx = null) => (await pg.query(`select leaders.archive_initiative('${P}', 'a@example.test', array['${M}']::uuid[], $1) r`, [ctx])).rows[0].r;
    const r = await call();
    expect(Object.keys(r.counts).sort()).toEqual(['capstone', 'submissions', NOTES_PART, ...ARCHIVE_PARTS].sort());
    const { archived } = (await pg.query(`select archived from leaders.capstone_resets where id = '${r.archive_id}'`)).rows[0];
    expect(archived.context).toBeUndefined();
    expect([archived.capstone.status, archived.capstone_assessments.length, archived.capstone_second_opinions.length, archived.panel_assignments.length, archived[NOTES_PART].length]).toEqual(['approved', 4, 2, 1, 1]);
    for (const t of ['capstones', 'model_submissions', NOTES_PART, ...ARCHIVE_PARTS]) expect([t, await n(t)]).toEqual([t, 0]);
    expect((await call()).empty).toBe(true);
    expect(await n('capstone_resets')).toBe(1);
  });

  it('تعذّر خطوة في منتصفها: لا أرشيف ولا حذف', async () => {
    await pg.exec(`${seed}
      create function leaders.zz_block() returns trigger language plpgsql as $f$ begin raise exception 'توقف'; end $f$;
      create trigger zz_block before delete on leaders.capstones for each row execute function leaders.zz_block();`);
    await expect(pg.query(`select leaders.archive_initiative('${P}', 'a@example.test', array['${M}']::uuid[], null)`)).rejects.toThrow('توقف');
    expect([await n('capstone_resets'), await n('capstones'), await n('capstone_versions'), await n('capstone_assessments')]).toEqual([1, 1, 1, 4]);
    await pg.exec('drop trigger zz_block on leaders.capstones; drop function leaders.zz_block()');
  });
});
