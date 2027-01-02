// ختم التسجيل (20270102100000) على البنية المرجعية: بالدوال القائمة نفسها (transfer_participant) وكتابة الختامي والحالة كما تكتبها الخوادم
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { PRELUDE } from '../../scripts/db/local-db.mjs';

const BASELINE = readFileSync(join(__dirname, '../../supabase/schema/baseline.sql'), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const G1 = U(101), G2 = U(102), C1 = U(201), C2 = U(202);
let pg;
const rows = async (sql) => (await pg.query(sql)).rows;
const of = async (p, c) => (await rows(`select status, closed_reason reason, closed_at, summary from leaders.enrollments where participant_id = '${p}' and cohort_id = '${c}'`))[0];
const move = (p, c) => pg.exec(`select * from leaders.transfer_participant('${p}', 'a@example.test', null, false, '${c}')`);
const final = (p, decision, status = 'approved') => pg.exec(`insert into leaders.final_evaluations (participant_id, program_id, decision, score, status, decided_at)
  values ('${p}', '${G1}', '${decision}', 82, '${status}', ${status === 'approved' ? "'2027-01-10T09:00:00Z'" : 'null'})
  on conflict (participant_id, program_id) do update set decision = excluded.decision, status = excluded.status, decided_at = excluded.decided_at`);
const person = async (n) => {
  await pg.exec(`insert into leaders.participants (id, email, full_name) values ('${U(n)}', 'p${n}@example.test', 'مشارك');
    insert into leaders.enrollments (participant_id, cohort_id, status) values ('${U(n)}', '${C1}', 'active');
    insert into leaders.placements (participant_id, dimension, level, source) values ('${U(n)}', 'leadership', 'advanced', 'admin')`);
  return U(n);
};

describe('ختم التسجيل', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(PRELUDE);
    await pg.exec(BASELINE);
    await pg.exec(`insert into leaders.dimensions (key, title_ar, title_en, sort) values ('leadership', 'القيادة', 'Leadership', 1) on conflict do nothing;
      insert into leaders.programs (id, name) values ('${G1}', 'الأول'), ('${G2}', 'الثاني');
      insert into leaders.cohorts (id, name, program_id, status) values ('${C1}', 'دفعة أولى', '${G1}', 'running'), ('${C2}', 'دفعة ثانية', '${G2}', 'running');`);
  }, 120_000);

  it('اعتماد الختامي يختم الإلحاق الجاري وهو باقٍ فيه، وإعادة فتحه تمسح الختم، والمسودة والتمديد لا يختمان', async () => {
    const p = await person(1);
    expect(await of(p, C1)).toMatchObject({ status: 'active', reason: null, summary: null });
    await final(p, 'pass', 'pending');
    expect((await of(p, C1)).reason).toBe(null);
    await final(p, 'pass');
    const e = await of(p, C1);
    expect(e).toMatchObject({ status: 'active', reason: 'completed', summary: { program_name: 'الأول', cohort_name: 'دفعة أولى', levels: { leadership: 'advanced' }, decision: 'pass', score: 82 } });
    expect(new Date(e.closed_at).toISOString()).toBe('2027-01-10T09:00:00.000Z');
    await final(p, 'pass', 'draft');
    expect(await of(p, C1)).toMatchObject({ reason: null, closed_at: null, summary: null });
    await final(p, 'extend');
    expect((await of(p, C1)).reason).toBe(null);
  });

  it('من أنهى ثم انتقل: خلاصته تُقفل ومعها مرجع أرشيفه، ولا يغيّرها مستوى جديد، ودفعته الجديدة جارية', async () => {
    const p = await person(2);
    await final(p, 'pass_notes');
    await move(p, C2);
    await pg.exec(`update leaders.placements set level = 'beginner' where participant_id = '${p}'`);
    const [{ id }] = await rows(`insert into leaders.capstone_resets (participant_id, archived, reset_by) values ('${p}', '{"context":{"reason":"new_program","cohort_id":"${C1}"}}', 'a') returning id`);
    expect(await of(p, C1)).toMatchObject({ status: 'withdrawn', reason: 'completed', summary: { decision: 'pass_notes', levels: { leadership: 'advanced' }, initiative_archive_id: id } });
    expect(await of(p, C2)).toMatchObject({ status: 'active', reason: null, summary: null });
    // عاد إليها ثم خرج: مرجع أرشيفه باقٍ
    await move(p, C1); await move(p, C2);
    expect((await of(p, C1)).summary.initiative_archive_id).toBe(id);
  });

  it('من نُقل قبل أن ينهي «انتقل»، وعودته تفتح تسجيله', async () => {
    const p = await person(3);
    await move(p, C2);
    expect(await of(p, C1)).toMatchObject({ reason: 'transferred', summary: null });
    await move(p, C1);
    expect(await of(p, C1)).toMatchObject({ status: 'active', reason: null, closed_at: null });
    expect((await of(p, C2)).reason).toBe('transferred');
  });

  it('المنسحب «انسحب» وإلحاقه كما هو، وعودته تفتحه، ومن أنهى يبقى «أنهى»', async () => {
    const p = await person(4), status = (s) => pg.exec(`update leaders.participants set status = '${s}' where id = '${p}'`);
    await status('withdrawn');
    expect(await of(p, C1)).toMatchObject({ status: 'active', reason: 'withdrawn' });
    await status('enrolled');
    expect(await of(p, C1)).toMatchObject({ status: 'active', reason: null, closed_at: null });
    await final(p, 'pass'); await status('withdrawn');
    expect((await of(p, C1)).reason).toBe('completed');
  });

  it('الختم يُحذف مع المشارك', async () => {
    const p = await person(5);
    await final(p, 'pass');
    await pg.exec(`delete from leaders.participants where id = '${p}'`);
    expect(await of(p, C1)).toBeUndefined();
  });

  it('فحص الإنتاج (verify-learner-record.sql) يقرأ الختم بعد هذه الحالات كلها ولا يجد ناقصًا', async () => {
    const sql = readFileSync(join(__dirname, '../../scripts/db/verify-learner-record.sql'), 'utf8').split('-- 7)')[1];
    const [r] = await rows('-- 7)' + sql);
    expect(r.ok).toBe(true);
    expect(r.detail).toContain('خارج بلا سبب=0 · معتمد الختامي بلا خلاصة=0');
    expect(r.detail).not.toContain('أنهى=0');
  });
});
