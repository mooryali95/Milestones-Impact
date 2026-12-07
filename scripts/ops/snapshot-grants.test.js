// لقطة البنية تحمل الصلاحيات وحالة المحفزات (introspect.sql، الأقسام 8 إلى 12): منح الجداول وأعمدتها والتسلسلات والدوال
// لـ anon وauthenticated وservice_role، والصلاحيات الافتراضية، والمحفز غير المفعّل. قبلها كان انحراف المنح غير مرئي لفحص
// schema-check.yml الليلي، لأن اللقطة لا تحملها أصلًا.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { LIVE_FUNCTION_DEFAULTS, PRELUDE } from '../db/local-db.mjs';
import { diffSnapshots } from '../db/snapshot-diff.mjs';

const INTROSPECT = readFileSync(join(__dirname, '../db/introspect.sql'), 'utf8');
const BASELINE = readFileSync(join(__dirname, '../../supabase/schema/baseline.sql'), 'utf8');
const HEAD = 'set check_function_bodies = off;\ncreate schema if not exists leaders;\n\n';

const snap = async (db) => (await db.query(INTROSPECT)).rows.map((r) => r.ddl).join('\n\n');
// كما يبني snapshot.mjs اللقطة: PRELUDE والافتراض العام المستنتج في الحية
const fresh = async (sql) => { const db = new PGlite(); await db.exec(PRELUDE); await db.exec(LIVE_FUNCTION_DEFAULTS); await db.exec(sql); return db; };

const SCHEMA = `create schema leaders;
  create table leaders.items (id bigint generated always as identity primary key, owner_id uuid, note text);
  create table leaders.log (id serial primary key, body text);
  create table public.visits (id bigint primary key, path text, lang text);
  create function leaders.touch() returns trigger language plpgsql as $$ begin return new; end $$;
  create function leaders.secret() returns int language sql security definer set search_path = '' as 'select 1';
  create function public.plain(x int) returns int language sql as 'select x';
  grant execute on function public.plain(int) to public;
  create function public.fresh_fn() returns int language sql as 'select 1';
  create trigger items_touch before update on leaders.items for each row execute function leaders.touch();
  create trigger log_touch before update on leaders.log for each row execute function leaders.touch();
  alter table leaders.log disable trigger log_touch;
  grant all on leaders.items, leaders.log to service_role;
  revoke all on leaders.log from service_role;
  grant select, insert, delete on leaders.log to service_role;
  grant update (body) on leaders.log to service_role;
  grant insert (path, lang) on public.visits to anon;
  grant usage on sequence leaders.log_id_seq to service_role;
  revoke all on function leaders.secret() from public, anon, authenticated;
  grant execute on function leaders.secret() to service_role;
  alter default privileges for role postgres in schema leaders grant all on tables to service_role;
  alter default privileges for role postgres in schema leaders grant usage, select on sequences to service_role;`;

const blockOf = (sql, start) => sql.split(/\n{2,}/).find((b) => b.startsWith(start)) || '';

describe('لقطة البنية: الصلاحيات وحالة المحفزات', () => {
  it('تحمل منح الجداول والأعمدة والتسلسلات والدوال والافتراضية والمحفز المعطّل، بلا MAINTAIN', async () => {
    const out = await snap(await fresh(SCHEMA));
    expect(blockOf(out, 'revoke all on table leaders.items ')).toBe(
      'revoke all on table leaders.items from public, anon, authenticated, service_role;\n'
      + 'grant select, insert, update, delete, truncate, references, trigger on table leaders.items to service_role;');
    expect(blockOf(out, 'revoke all on table leaders.log ')).toBe(
      'revoke all on table leaders.log from public, anon, authenticated, service_role;\n'
      + 'grant select, insert, delete on table leaders.log to service_role;\n'
      + 'grant update (body) on table leaders.log to service_role;');
    expect(blockOf(out, 'revoke all on table public.visits ')).toContain('grant insert (path, lang) on table public.visits to anon;');
    expect(blockOf(out, 'revoke all on sequence leaders.log_id_seq ')).toContain('grant usage on sequence leaders.log_id_seq to service_role;');
    expect(blockOf(out, 'revoke all on function leaders.secret() ')).toBe(
      'revoke all on function leaders.secret() from public, anon, authenticated, service_role;\n'
      + 'grant execute on function leaders.secret() to service_role;');
    // PUBLIC تُكتب صراحةً حين تملك
    expect(blockOf(out, 'revoke all on function public.plain(')).toContain('to public, anon, authenticated, service_role;');
    // والدالة الجديدة بلا منحة صريحة لا يملكها PUBLIC، كما في الحية (LIVE_FUNCTION_DEFAULTS)
    expect(blockOf(out, 'revoke all on function public.fresh_fn(')).toBe('revoke all on function public.fresh_fn() from public, anon, authenticated, service_role;');
    expect(blockOf(out, 'alter default privileges for role postgres in schema leaders revoke all on tables ')).toContain(
      'grant select, insert, update, delete, truncate, references, trigger on tables to service_role;');
    expect(blockOf(out, 'alter default privileges for role postgres in schema leaders revoke all on sequences ')).toContain(
      'grant usage, select on sequences to service_role;');
    expect(out).toContain('alter table leaders.log disable trigger log_touch;');
    expect(out).not.toContain('items_touch;'); // المفعّل (الأصل) لا كتلة له
    expect(out).not.toMatch(/maintain/i);
  }, 60000);

  it('منحة Supabase الافتراضية الصريحة تساوي الموروث من PUBLIC، ومنح الأدوار الداخلية خارج اللقطة', async () => {
    const local = await snap(await fresh(SCHEMA));
    // ما تضيفه Supabase في الحية: منح صريحة للأدوار الثلاثة على الدوال، ومنح لأدوارها الداخلية
    const live = await snap(await fresh(`${SCHEMA}
      create role supabase_admin; create role authenticator;
      grant execute on function public.plain(int) to anon, authenticated, service_role;
      grant all on leaders.items to supabase_admin, authenticator;`));
    expect(live).toBe(local);
  }, 60000);

  it('الناتج نقطة ثابتة: إعادة تشغيله في قاعدة فارغة يعيده كما هو', async () => {
    const out = await snap(await fresh(SCHEMA));
    expect(await snap(await fresh(HEAD + out))).toBe(out);
  }, 60000);

  it('انحراف منحة في الحية يظهر كتلةً مسماة في مقارنة الفحص الليلي', async () => {
    const committed = await snap(await fresh(SCHEMA));
    const live = await snap(await fresh(`${SCHEMA}
      grant select on leaders.items to anon;
      alter table leaders.items disable trigger items_touch;`));
    const d = diffSnapshots(committed, live);
    expect(d.onlyCommitted.map((b) => b.split('\n')[0])).toEqual(['revoke all on table leaders.items from public, anon, authenticated, service_role;']);
    expect(d.onlyLive.join('\n')).toContain('grant select on table leaders.items to anon;');
    expect(d.onlyLive).toContain('alter table leaders.items disable trigger items_touch;');
  }, 60000);

  it('اللقطة المودعة تحمل كتلة صلاحيات لكل جدول ودالة، وللصلاحيات الافتراضية', () => {
    const count = (re) => (BASELINE.match(re) || []).length;
    const tables = count(/^create table if not exists /gm);
    const functions = count(/^CREATE OR REPLACE FUNCTION /gm);
    expect(tables).toBeGreaterThan(70);
    expect(count(/^revoke all on table /gm)).toBe(tables);
    expect(count(/^revoke all on function /gm)).toBe(functions);
    expect(count(/^alter default privileges for role postgres in schema (leaders|public) revoke all on /gm)).toBe(6);
    // الوصول بمفتاح الخدمة: جداول leaders كلها ممنوحة لـ service_role، ولا شيء منها لـ anon
    expect(BASELINE).toMatch(/^grant select, insert, update, delete, truncate, references, trigger on table leaders\.participants to service_role;$/m);
    expect(BASELINE).not.toMatch(/^grant [^\n]* on table leaders\.[^\n]* to anon;$/m);
  });

  // الحية: دالة leaders أنشأها ترحيل بلا سحب باسمها لا يملكها PUBLIC ولا أحد. كانت اللقطة تفترض العكس (افتراض Postgres العام)
  // فاحمرّ فحص schema-check الليلي (47817028005) على كل دالة منها، فالافتراض العام في الحية يسحب EXECUTE من PUBLIC لما ينشئه
  // postgres، ويحاكيه LIVE_FUNCTION_DEFAULTS في local-db.mjs لتوليد اللقطة وحده.
  it('دالة leaders من ترحيل بلا سحب صريح بلا منحة في اللقطة كما في الحية', () => {
    const root = join(__dirname, '../..');
    const read = (dir) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(join(root, dir, f), 'utf8')).join('\n');
    const server = read('server');
    const migrations = read('supabase/migrations');
    // الإلغاء بالاسم، أو بحلقة format('revoke ... function leaders.%s') على قائمة أسماء مقتبسة
    const dynamic = readdirSync(join(root, 'supabase/migrations')).map((f) => readFileSync(join(root, 'supabase/migrations', f), 'utf8'))
      .filter((t) => /revoke[^;]*function leaders\.%s/i.test(t)).join('\n');
    const names = [...new Set([...BASELINE.matchAll(/^revoke all on function leaders\.(\w+)\(/gm)].map((m) => m[1]))];
    const expected = names.filter((n) => {
      const create = new RegExp(`create\\s+(or\\s+replace\\s+)?function\\s+leaders\\.${n}\\s*\\(`, 'i');
      return !create.test(server) && create.test(migrations)
        && !new RegExp(`revoke[^;]*function[^;]*leaders\\.${n}\\b`, 'i').test(migrations)
        && !new RegExp(`'${n}\\(`).test(dynamic);
    });
    expect(expected).toEqual(expect.arrayContaining(['audit_append_only', 'certificate_decision_log_append_only']));
    const wrong = expected.filter((n) => blockOf(BASELINE, `revoke all on function leaders.${n}() `) !== `revoke all on function leaders.${n}() from public, anon, authenticated, service_role;`);
    expect(wrong).toEqual([]);
  });
});
