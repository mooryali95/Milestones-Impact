// ترحيل 20261207110000 (T-04، ت2): صفوف لجنة التحكيم إلحاقية على البنية المرجعية في PGlite. الحذف المباشر لصف لجنة مرفوض،
// والمتسلسل من المشارك ومن مسح البيانات (erasure_purge) يمر، وحذف صف غير اللجنة (الرأي الثاني) يبقى كما كان، وإعادة التشغيل آمنة.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const BASELINE = readFileSync(join(root, 'supabase/schema/baseline.sql'), 'utf8');
const MIG = readFileSync(join(root, 'supabase/migrations/20261207110000_leaders_panel_rows_append_only.sql'), 'utf8');
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P1 = U(1), P2 = U(2), REQ = U(3);
const row = (p, kind, decision, role) =>
  `insert into leaders.capstone_assessments (participant_id, kind, decision, rubric_fingerprint, scale, author_role, score)
   values ('${p}', '${kind}', '${decision}', 'fp', '100', ${role ? `'${role}'` : 'null'}, ${decision === 'opinion' ? 70 : 80});`;

async function db() {
  const pg = new PGlite();
  await pg.exec(SUPABASE);
  await pg.exec(BASELINE);
  await pg.exec(MIG);
  await pg.exec(MIG); // آمن لإعادة التشغيل
  await pg.exec(`insert into leaders.participants (id, email, full_name) values ('${P1}', 'p1@example.test', 'أول'), ('${P2}', 'p2@example.test', 'ثانٍ');
    ${row(P1, 'panel', 'panel_close', 'panel')} ${row(P1, 'panel', 'override', 'admin')} ${row(P1, 'panel', 'panel_summary', 'panel')}
    ${row(P1, 'second', 'opinion', 'expert')}
    ${row(P2, 'panel', 'panel_close', 'panel')} ${row(P2, 'expert', 'accept', 'expert')}`);
  return pg;
}
const count = async (pg, p) => (await pg.query(`select count(*)::int n from leaders.capstone_assessments where participant_id = '${p}'`)).rows[0].n;

describe('صفوف لجنة التحكيم إلحاقية (20261207110000)', { timeout: 120_000 }, () => {
  it('يرفض الحذف المباشر لكل صف لجنة: النتيجة والتجاوز والملخص', async () => {
    const pg = await db();
    for (const d of ['panel_close', 'override', 'panel_summary']) {
      await expect(pg.exec(`delete from leaders.capstone_assessments where participant_id = '${P1}' and decision = '${d}'`)).rejects.toThrow(/لا تُحذف/);
    }
    expect(await count(pg, P1)).toBe(4);
  });

  it('حذف صف غير اللجنة (الرأي الثاني، capstone-second.ts) يمر كما كان', async () => {
    const pg = await db();
    await pg.exec(`delete from leaders.capstone_assessments where participant_id = '${P1}' and kind = 'second'`);
    expect(await count(pg, P1)).toBe(3);
  });

  it('حذف المشارك الذي له صفوف لجنة يمر متسلسلًا (removeParticipant والعرض التجريبي)', async () => {
    const pg = await db();
    await pg.exec(`delete from leaders.participants where id = '${P1}'`);
    expect(await count(pg, P1)).toBe(0);
    expect(await count(pg, P2)).toBe(2);
  });

  it('erasure_purge يمر على مشارك له صفوف لجنة', async () => {
    const pg = await db();
    await pg.exec(`insert into leaders.erasure_requests (id, participant_id, status) values ('${REQ}', '${P2}', 'pending')`);
    const r = await pg.query(`select leaders.erasure_purge('${P2}', '${REQ}', 'admin', 'h') n`);
    expect(r.rows[0].n).toBe(1);
    expect(await count(pg, P2)).toBe(0);
  });

  it('سطر الإرجاع يزيل المحفّز فيعود الحذف المباشر', async () => {
    const pg = await db();
    const restore = MIG.split('\n').find((l) => l.startsWith('-- restore:')).replace('-- restore:', '').trim();
    await pg.exec(restore);
    await pg.exec(`delete from leaders.capstone_assessments where participant_id = '${P1}' and decision = 'panel_close'`);
    expect(await count(pg, P1)).toBe(3);
  });
});
