// الترحيل 20261228100000: دمج الحسابين لا يمس تقرير 360 مُعدًّا. الدورة الأبعد حالًا تبقى بتقريرها، ومقيّمو الأخرى لا يُنقلون إليها
// فلا تظهر ملاحظاتهم في تقرير لم يدخلوه، ويعودون كما كانوا بفك الدمج
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { PRELUDE } from '../../scripts/db/local-db.mjs';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const NEW = read('supabase/migrations/20261228100000_leaders_f360_merge_guard.sql');
const fn = (file, from, end) => { const t = read(`supabase/migrations/${file}.sql`), a = t.indexOf(from); return t.slice(a, t.indexOf(end, a) + end.length); };
const OLD = `${fn('20261224140000_leaders_level_proofs', 'CREATE OR REPLACE FUNCTION leaders.merge_rank', '$function$;')}\n${fn('20261128190000_leaders_account_emails_merge', 'create or replace function leaders.merge_rehome', 'end $f$;')}`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const K = U(1), D = U(2), KC = U(11), DC = U(12), INS = U(21);
const RULES = { min_group: 3, min_others: 3 };

async function world(keep, dup, sql = NEW) {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(read('supabase/schema/baseline.sql'));
  await db.exec(sql);
  if (sql === NEW) await db.exec(sql);
  await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'keep@example.sa', 'قائد'), ($2, 'dup@example.sa', 'قائد')`, [K, D]);
  await db.query(`insert into leaders.instruments (id, key, kind, version, title_ar) values ($1, 'f360-merge', 'baseline', 1, 'أداة')`, [INS]);
  for (const [id, p, c] of [[KC, K, keep], [DC, D, dup]]) {
    await db.query(`insert into leaders.feedback_cycles (id, participant_id, wave, instrument_id, status, rules, report) values ($1, $2, 't1', $3, $4, $5, $6)`, [id, p, INS, c.status, JSON.stringify({ ...RULES, ...c.rules }), c.report ? JSON.stringify(c.report) : null]);
    for (const n of [1, 2]) await db.query(`insert into leaders.raters (participant_id, cycle_id, instrument_id, phase, email, relation, status, open_answers, token_hash) values ($1, $2, $3, 'f360', $4, 'peer', 'submitted', '{"start":"x"}', $4)`, [p, id, INS, `${p === K ? 'k' : 'd'}${n}@example.sa`]);
  }
  return db;
}
const merge = async (db) => (await db.query(`select leaders.merge_participants($1, $2, 't') mid`, [K, D])).rows[0].mid;
const state = async (db) => ({
  cycles: (await db.query(`select id, participant_id p, status, report from leaders.feedback_cycles order by id`)).rows,
  raters: (await db.query(`select email, cycle_id c, participant_id p from leaders.raters order by email`)).rows,
});
const emails = (s) => s.raters.map((r) => r.email.split('@')[0]);

describe('دمج الحسابين وتقرير 360', () => {
  it('قبل الترحيل: كان تقرير المكرر المُسلَّم يضيع، ومقيّموه يدخلون دورة أخرى', async () => {
    const db = await world({ status: 'open' }, { status: 'released', report: { releasable: true } }, OLD);
    await merge(db);
    const s = await state(db);
    expect(s.cycles).toMatchObject([{ id: KC, status: 'open' }]);
    expect(emails(s)).toEqual(['d1', 'd2', 'k1', 'k2']);
  }, 60000);

  it('المُسلَّم يبقى بتقريره ومقيّميه وحدهم، أيًا كان حسابه، والفك يعيد كل شيء', async () => {
    for (const [keep, dup, id, who] of [
      [{ status: 'open' }, { status: 'released', report: { a: 1 } }, DC, ['d1', 'd2']],
      [{ status: 'released', report: { a: 1 } }, { status: 'closed' }, KC, ['k1', 'k2']],
    ]) {
      const db = await world(keep, dup);
      const before = await state(db);
      const mid = await merge(db);
      const s = await state(db);
      expect(s.cycles).toEqual([{ id, p: K, status: 'released', report: { a: 1 } }]);
      expect(emails(s)).toEqual(who);
      expect(s.raters.every((r) => r.c === id && r.p === K)).toBe(true);
      const { rows: [u] } = await db.query(`select leaders.unmerge_participants($1, 'admin', 't') r`, [mid]);
      expect(u.r.skipped).toBe(0);
      expect(await state(db)).toEqual(before);
    }
  }, 60000);

  it('دورتان مفتوحتان: يُنقل المقيّمون كما كان، إلا إلى دورة حدّها أدنى مما وُعدوا به', async () => {
    const same = await world({ status: 'open' }, { status: 'open' });
    await merge(same);
    expect(emails(await state(same))).toEqual(['d1', 'd2', 'k1', 'k2']);
    const lower = await world({ status: 'open' }, { status: 'open', rules: { min_group: 5, min_others: 5 } });
    await merge(lower);
    expect(emails(await state(lower))).toEqual(['k1', 'k2']);
  }, 60000);
});
