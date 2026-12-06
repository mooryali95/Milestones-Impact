// ترحيل 20261206110000 (بريد المشارك مطبَّع) على البنية المرجعية كاملة في PGlite: يطبّع البريد القائم حيث لا يصطدم، ويترك
// المصطدم (بحساب آخر، أو بصفّين يؤولان إلى القيمة نفسها، أو ببريد بديل) كما هو، ولا يضيف القيد ما بقي مخالف فلا يكسر تحديث
// الصف المصطدم، ثم يضيفه متحققًا منه عند إعادة التشغيل بعد حل التصادم. الإشعار أعداد بلا بريد.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const BASELINE = readFileSync(join(root, 'supabase/schema/baseline.sql'), 'utf8');
const M = readFileSync(join(root, 'supabase/migrations/20261206110000_leaders_participant_email_normalized.sql'), 'utf8');
const VERIFY = readFileSync(join(root, 'scripts/db/verify-participant-email-collisions.sql'), 'utf8');
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MIX = U(1), PAD = U(2), OK = U(3), COL_A = U(4), COL_B = U(5), ALIAS_OWNER = U(6), ALIAS_COL = U(7), TWIN1 = U(8), TWIN2 = U(9);

// الحالة قبل الترحيل: البنية المرجعية بلا القيد (إن حملته اللقطة بعد إعادة توليدها) ولا جدول النسخة
const PRE = `alter table leaders.participants drop constraint if exists participants_email_normalized;
  drop table if exists leaders.backup_20261206_participant_email;`;
const CLEAN = `insert into leaders.participants (id, email, full_name) values
  ('${MIX}', 'Mixed.Case@Example.TEST', 'أحرف كبيرة'),
  ('${PAD}', '  padded@example.test ', 'فراغات'),
  ('${OK}', 'ok@example.test', 'سليم');`;
// تصادمات لا يحلها الترحيل: ' a@…' وبجانبه 'a@…' (الفهرس الفريد على lower(email) لا يمنعهما)، وبريد يؤول إلى بديل لحساب آخر،
// وصفّان يؤولان معًا إلى قيمة ليست لأحد
const COLLIDE = `insert into leaders.participants (id, email, full_name) values
  ('${COL_A}', 'a@example.test', 'قائم'), ('${COL_B}', ' A@example.test', 'مصطدم بقائم'),
  ('${ALIAS_OWNER}', 'owner@example.test', 'صاحب بديل'), ('${ALIAS_COL}', 'Alias@example.test ', 'مصطدم ببديل'),
  ('${TWIN1}', ' twin@example.test', 'توأم أول'), ('${TWIN2}', 'twin@example.test ', 'توأم ثانٍ');
  insert into leaders.participant_emails (participant_id, email, source) values ('${ALIAS_OWNER}', 'alias@example.test', 'admin_link');`;

async function db(seed) {
  const d = new PGlite();
  await d.exec(SUPABASE); await d.exec(BASELINE); await d.exec(PRE); await d.exec(seed);
  return d;
}
async function migrate(d) {
  const notices = [];
  await d.exec(M, { onNotice: (n) => notices.push(n.message) });
  return notices.filter((m) => m.startsWith('participant email normalize'));
}
const emailOf = async (d, id) => (await d.query(`select email from leaders.participants where id = '${id}'`)).rows[0].email;
const constraint = async (d) => (await d.query(`select convalidated from pg_constraint where conname = 'participants_email_normalized'`)).rows[0] || null;

describe('ترحيل 20261206110000: بريد المشارك مطبَّع', () => {
  it('يطبّع القائم ويحفظ ما قبله في النسخة، ويضيف القيد متحققًا منه، فيجد البحث الحرفي بالقيمة المطبَّعة الصف', async () => {
    const d = await db(CLEAN);
    // قبل الترحيل: البحث بالمطبَّع (كما يفعل participantByEmail) لا يجد الصفين القديمين
    expect((await d.query(`select id from leaders.participants where email = 'mixed.case@example.test'`)).rows).toEqual([]);
    const notes = await migrate(d);
    expect(await emailOf(d, MIX)).toBe('mixed.case@example.test');
    expect(await emailOf(d, PAD)).toBe('padded@example.test');
    expect(await emailOf(d, OK)).toBe('ok@example.test');
    expect((await d.query(`select id from leaders.participants where email = 'mixed.case@example.test'`)).rows).toEqual([{ id: MIX }]);
    expect((await d.query('select id, email from leaders.backup_20261206_participant_email order by id')).rows)
      .toEqual([{ id: MIX, email: 'Mixed.Case@Example.TEST' }, { id: PAD, email: '  padded@example.test ' }]);
    expect(await constraint(d)).toEqual({ convalidated: true });
    expect(notes).toEqual(['participant email normalize: fixed=2, skipped_collisions=0, remaining_unnormalized=0, constraint=validated']);
    // بعده: كتابة بريد غير مطبَّع يردها القيد
    await expect(d.exec(`insert into leaders.participants (email, full_name) values ('New@Example.test', 'جديد')`)).rejects.toThrow(/participants_email_normalized/);
    await expect(d.exec(`update leaders.participants set email = ' ok@example.test' where id = '${OK}'`)).rejects.toThrow(/participants_email_normalized/);
  });

  it('إعادة التشغيل لا تغيّر شيئًا ولا تكرر النسخة', async () => {
    const d = await db(CLEAN);
    await migrate(d);
    const notes = await migrate(d);
    expect(notes).toEqual(['participant email normalize: fixed=0, skipped_collisions=0, remaining_unnormalized=0, constraint=validated']);
    expect(Number((await d.query('select count(*) n from leaders.backup_20261206_participant_email')).rows[0].n)).toBe(2);
  });

  it('المصطدم يُترك كما هو، والقيد يؤجَّل فيبقى تحديث الصف المصطدم ممكنًا، والإشعار أعداد بلا بريد', async () => {
    const d = await db(CLEAN + COLLIDE);
    const notes = await migrate(d);
    expect(notes).toEqual(['participant email normalize: fixed=2, skipped_collisions=4, remaining_unnormalized=4, constraint=deferred']);
    expect(notes.join(' ')).not.toMatch(/@/);
    expect(await emailOf(d, MIX)).toBe('mixed.case@example.test');
    expect(await emailOf(d, COL_A)).toBe('a@example.test');
    expect(await emailOf(d, COL_B)).toBe(' A@example.test');
    expect(await emailOf(d, ALIAS_COL)).toBe('Alias@example.test ');
    expect(await emailOf(d, TWIN1)).toBe(' twin@example.test');
    expect(await emailOf(d, TWIN2)).toBe('twin@example.test ');
    expect(await constraint(d)).toBe(null);
    // الصف المصطدم يُحدَّث كما كان (دخوله مثلًا)
    await d.exec(`update leaders.participants set last_login_at = now() where id = '${COL_B}'`);
    expect((await d.query('select id from leaders.backup_20261206_participant_email order by id')).rows).toEqual([{ id: MIX }, { id: PAD }]);
  });

  it('بعد حل التصادم يضيف تنفيذ نص الملف يدويًا مرة ثانية (المسجَّل لا يعيده خط النشر) القيد متحققًا منه وتحفظ النسخة الصفوف الجديدة', async () => {
    const d = await db(CLEAN + COLLIDE);
    await migrate(d);
    // الإدارة تحل التصادم: يُحذف البديل، ويُغيَّر بريد المصطدم بقائم ومصطدم التوأم
    await d.exec(`delete from leaders.participant_emails where participant_id = '${ALIAS_OWNER}';
      update leaders.participants set email = 'b@example.test' where id = '${COL_B}';
      update leaders.participants set email = 'twin2@example.test' where id = '${TWIN2}';`);
    const notes = await migrate(d);
    expect(notes).toEqual(['participant email normalize: fixed=2, skipped_collisions=0, remaining_unnormalized=0, constraint=validated']);
    expect(await emailOf(d, ALIAS_COL)).toBe('alias@example.test');
    expect(await emailOf(d, TWIN1)).toBe('twin@example.test');
    expect(await constraint(d)).toEqual({ convalidated: true });
    expect((await d.query('select id from leaders.backup_20261206_participant_email order by id')).rows.map((r) => r.id)).toEqual([MIX, PAD, ALIAS_COL, TWIN1]);
  });

  it('فحص ما قبل النشر (قراءة فقط) يعطي عدد التصادم نفسه الذي يتخطاه الترحيل، بلا بريد ولا كتابة', async () => {
    for (const [seed, ok, detail] of [
      [CLEAN, true, 'غير مطبَّع=2 · يصطدم=0 · سيُطبَّع=2'],
      [CLEAN + COLLIDE, false, 'غير مطبَّع=6 · يصطدم=4 · سيُطبَّع=2'],
    ]) {
      const d = await db(seed);
      const before = (await d.query('select id, email from leaders.participants order by id')).rows;
      const r = (await d.query(VERIFY)).rows[0];
      expect(r).toEqual({ ok, detail });
      expect(r.detail).not.toMatch(/@/);
      expect((await d.query('select id, email from leaders.participants order by id')).rows).toEqual(before);
      expect(await constraint(d)).toBe(null);
    }
  });

  it('سطر الإرجاع يعيد البريد كما كان ويزيل القيد', async () => {
    const d = await db(CLEAN);
    await migrate(d);
    const restore = M.split('\n').filter((l) => /^--\s+(restore:)?\s*(alter|update) /.test(l)).map((l) => l.replace(/^--\s+(restore:)?\s*/, '')).join('\n');
    await d.exec(restore);
    expect(await emailOf(d, MIX)).toBe('Mixed.Case@Example.TEST');
    expect(await emailOf(d, PAD)).toBe('  padded@example.test ');
    expect(await constraint(d)).toBe(null);
  });
});
