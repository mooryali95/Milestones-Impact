// ترحيل 20261209100000 (الحساب المدموج يُعلَّم بالباقي، merged_into) على البنية المرجعية كاملة في PGlite: التعبئة من سجل الدمج
// غير المفكوك ومن سطر participant.merge لمن بقي منسحبًا، بلا المفكوك ولا من أُعيد، وإعادة التشغيل لا تغير شيئًا؛ ثم merge_participants
// تكتبه وunmerge_participants تمسحه، والمنسحب فعلًا بلا علامة.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const BASELINE = readFileSync(join(root, 'supabase/schema/baseline.sql'), 'utf8');
const M = readFileSync(join(root, 'supabase/migrations/20261209100000_leaders_participants_merged_into.sql'), 'utf8');
const IDX = readFileSync(join(root, 'supabase/migrations/20261209100100_leaders_participants_merged_into_idx.sql'), 'utf8');
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const KEEP = U(1), SQLDUP = U(2), UIDUP = U(3), GONE = U(4), UNDONE = U(5), BACK = U(6), FRESH_K = U(7), FRESH_D = U(8);

const PRE = `alter table leaders.participants drop column if exists merged_into cascade; drop table if exists leaders.backup_20261209_merged_into;`;
const SEED = `insert into leaders.participants (id, email, full_name, status) values
  ('${KEEP}', 'keep@example.test', 'الباقي', 'enrolled'),
  ('${SQLDUP}', 'merged-${SQLDUP}@merged.invalid', 'مدموج بالقاعدة', 'suspended'),
  ('${UIDUP}', 'ui@example.test', 'مدموج باللوحة', 'withdrawn'),
  ('${GONE}', 'gone@example.test', 'منسحب فعلًا', 'withdrawn'),
  ('${UNDONE}', 'undone@example.test', 'دمج مفكوك', 'enrolled'),
  ('${BACK}', 'back@example.test', 'دُمج باللوحة ثم أُعيد', 'enrolled'),
  ('${FRESH_K}', 'fk@example.test', 'باقٍ جديد', 'enrolled'),
  ('${FRESH_D}', 'fd@example.test', 'مكرر جديد', 'registered');
  insert into leaders.participant_merges (kept_id, merged_id, actor) values ('${KEEP}', '${SQLDUP}', 'test');
  insert into leaders.participant_merges (kept_id, merged_id, actor, restored_at) values ('${KEEP}', '${UNDONE}', 'test', now());
  insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, after) values
    ('admin', 'a@x', 'participant.merge', 'participants', '${KEEP}', '{"keep": "${KEEP}", "archived": "${UIDUP}"}'),
    ('admin', 'a@x', 'participant.merge', 'participants', '${KEEP}', '{"keep": "${KEEP}", "archived": "${BACK}"}');`;

async function db() {
  const d = new PGlite();
  await d.exec(SUPABASE); await d.exec(BASELINE); await d.exec(PRE); await d.exec(SEED);
  return d;
}
const marks = async (d) => Object.fromEntries((await d.query('select id, merged_into from leaders.participants order by id')).rows.map((r) => [r.id, r.merged_into]));

describe('ترحيل merged_into', () => {
  it('يعبّئ من سجل الدمج وسجل التدقيق وحدهما، وإعادة التشغيل لا تغير شيئًا، والترحيل مسجَّل', async () => {
    const d = await db();
    await d.exec(M);
    const once = await marks(d);
    expect(once).toEqual({ [KEEP]: null, [SQLDUP]: KEEP, [UIDUP]: KEEP, [GONE]: null, [UNDONE]: null, [BACK]: null, [FRESH_K]: null, [FRESH_D]: null });
    await d.exec(M);
    expect(await marks(d)).toEqual(once);
    // خارج معاملة كما يطبّقه migration-tx: كل أمر وحده
    for (const st of IDX.split(';').map((x) => x.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) await d.query(st);
    const r = (await d.query(`select (select count(*)::int from leaders.schema_migrations where name in ('20261209100000_leaders_participants_merged_into', '20261209100100_leaders_participants_merged_into_idx')) as rec,
      (select count(*)::int from leaders.backup_20261209_merged_into) as backup, has_table_privilege('anon', 'leaders.backup_20261209_merged_into', 'select') as anon`)).rows[0];
    expect(r).toEqual({ rec: 2, backup: 2, anon: false });
  });

  it('merge_participants تكتبه وunmerge_participants تمسحه', async () => {
    const d = await db();
    await d.exec(M);
    const mid = (await d.query(`select leaders.merge_participants('${FRESH_K}', '${FRESH_D}', 'test') as m`)).rows[0].m;
    expect((await marks(d))[FRESH_D]).toBe(FRESH_K);
    await d.query(`select leaders.unmerge_participants('${mid}', 'system', 'test')`);
    const after = (await d.query(`select merged_into, status from leaders.participants where id = '${FRESH_D}'`)).rows[0];
    expect(after).toEqual({ merged_into: null, status: 'registered' });
    // فك دمج قديم بلا سطر للعلامة في سجل الدمج يمسحها كذلك
    const old = (await d.query(`select id from leaders.participant_merges where merged_id = '${SQLDUP}'`)).rows[0].id;
    await d.query(`select leaders.unmerge_participants('${old}', 'system', 'test')`);
    expect((await marks(d))[SQLDUP]).toBe(null);
  });
});
