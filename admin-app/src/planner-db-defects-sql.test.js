// ترحيلا 20261205110000 و20261205110100 على قاعدة مؤقتة حقيقية (PGlite):
// زناد تنبيه منصة العمل لا يُسقط حفظ الخطة (قراءة NEW في الجسم لا في DECLARE) ويرسل المعرّف الصحيح لكل جدول،
// وسحب منح anon وauthenticated الزائدة على التسلسلات السبعة وجدولي رموز الدخول مع بقاء إدراج page_views بمفتاح anon.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const read = (n) => readFileSync(join(__dirname, `../../supabase/migrations/${n}.sql`), 'utf8');
const FIX = read('20261205110000_planner_save_trigger_fix');
const REVOKE = read('20261205110100_revoke_excess_grants');
const BASELINE = readFileSync(join(__dirname, '../../supabase/schema/baseline.sql'), 'utf8');

const fnOf = (sql) => sql.match(/CREATE OR REPLACE FUNCTION public\.planner_notify_workbench\(\)[\s\S]*?END \$function\$/)[0];
const declareOf = (fn) => fn.match(/AS \$function\$([\s\S]*?)\bBEGIN\b/)[1];
// الدالة المعيبة نصًّا ثابتًا كما كانت في اللقطة (baseline.sql قبل 2026-12-05) وكما هي على الإنتاج قبل الترحيل،
// لا تُقرأ من baseline.sql: اللقطة تُعاد توليدها بعد الترحيل فتحمل الدالة المصلحة، فيفقد الاختبار العيب الذي يحرسه.
const OLD = String.raw`CREATE OR REPLACE FUNCTION public.planner_notify_workbench()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE pid text := CASE WHEN TG_TABLE_NAME = 'planner_plan_summaries' THEN NEW.project_id ELSE NEW.id END;
BEGIN
  PERFORM net.http_post(
    url     := 'https://urdgaplsjirwqovpncbn.supabase.co/functions/v1/planner-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-planner-hook', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'planner_hook_secret')),
    body    := jsonb_build_object('mode', 'push', 'planId', pid),
    timeout_milliseconds := 20000);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;   -- التنبيه لا يُسقط حفظ الخطة أبداً
END $function$`;
const NEW_FN = fnOf(FIX);

// net.http_post وvault بديلان يسجلان الطلب، فيُرى ما يُرسل
const PLANNER = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
  create schema net; create table net.sent (body jsonb, headers jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint
    language sql as $$ insert into net.sent values (body, headers) returning 1::bigint $$;
  create schema vault; create view vault.decrypted_secrets as select 'planner_hook_secret'::text as name, 's3cret'::text as decrypted_secret;
  create table public.planner_projects (id text primary key, name text default '' not null, data jsonb not null, updated bigint default 0 not null);
  create table public.planner_plan_summaries (project_id text primary key references public.planner_projects(id), summary jsonb not null);`;
const TRIGGERS = `
  create trigger planner_summaries_notify_wb after insert or update on public.planner_plan_summaries for each row execute function public.planner_notify_workbench();
  create trigger planner_projects_notify_wb after insert or update of data, updated, name on public.planner_projects for each row execute function public.planner_notify_workbench();`;

async function planner(fn) {
  const d = new PGlite();
  await d.exec(PLANNER); await d.exec(fn); await d.exec(TRIGGERS);
  return d;
}
const save = async (d) => {
  await d.exec(`insert into public.planner_projects (id, data) values ('plan-1', '{}')`);
  await d.exec(`insert into public.planner_plan_summaries values ('plan-1', '{}')`);
  await d.exec(`update public.planner_projects set name = 'خطة' where id = 'plan-1'`);
};

describe('ترحيل 20261205110000 زناد حفظ المخطِّط', { timeout: 60000 }, () => {
  it('نص الدالة الجديد لا يذكر NEW في DECLARE، والقديم يذكره (سبب العيب)', () => {
    expect(declareOf(OLD)).toMatch(/\bNEW\./);
    expect(declareOf(NEW_FN)).not.toMatch(/\bNEW\b/i);
    expect(NEW_FN).toMatch(/EXCEPTION WHEN OTHERS THEN\s+RETURN NULL;/);
    expect(NEW_FN).toMatch(/SECURITY DEFINER/);
  });

  it('اللقطة إما ما زالت بالنص المعيب قبل إعادة توليدها، وإما تحمل دالة لا تذكر NEW في DECLARE بعدها', () => {
    const snap = fnOf(BASELINE);
    if (snap !== OLD) expect(declareOf(snap)).not.toMatch(/\bNEW\b/i);
  });

  it('الدالة المعيبة تُسقط حفظ الخطة (الخطأ في DECLARE لا يلتقطه EXCEPTION)', async () => {
    const d = await planner(OLD);
    await expect(d.exec(`insert into public.planner_projects (id, data) values ('plan-1', '{}')`)).rejects.toThrow(/has no field/);
    expect((await d.query('select count(*)::int n from public.planner_projects')).rows[0].n).toBe(0);
  });

  it('بعد الترحيل يُحفظ الجدولان ويُرسل معرّف الخطة الصحيح من كل منهما بالسر نفسه', async () => {
    const d = await planner(OLD);
    await d.exec(FIX);
    await save(d);
    const sent = (await d.query(`select body->>'planId' id, body->>'mode' mode, headers->>'x-planner-hook' h from net.sent`)).rows;
    expect(sent).toEqual([
      { id: 'plan-1', mode: 'push', h: 's3cret' }, { id: 'plan-1', mode: 'push', h: 's3cret' }, { id: 'plan-1', mode: 'push', h: 's3cret' },
    ]);
  });

  it('تعذّر التنبيه لا يُسقط الحفظ، وإعادة التشغيل بلا أثر، وغياب الدالة لا يغير شيئًا', async () => {
    const d = await planner(OLD);
    await d.exec(FIX); await d.exec(FIX);
    await d.exec('drop function net.http_post(text, jsonb, jsonb, int)');
    await save(d);
    expect((await d.query('select count(*)::int n from public.planner_plan_summaries')).rows[0].n).toBe(1);
    const bare = new PGlite();
    await bare.exec('create schema leaders; create table leaders.schema_migrations (name text primary key);');
    await bare.exec(FIX);
    expect((await bare.query(`select to_regprocedure('public.planner_notify_workbench()') f`)).rows[0].f).toBeNull();
  });
});

const SEQS = ['admin_audit_log_id_seq', 'admin_role_permissions_id_seq', 'email_otps_id_seq', 'mail_log_id_seq', 'page_views_id_seq', 'process_details_id_seq', 'reports_id_seq'];
// منح Supabase الافتراضي كما وجده الفحص الليلي على الإنتاج
const LIVE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
  create table public.admin_audit_log (id bigserial primary key);
  create table public.admin_role_permissions (id serial primary key);
  create table public.email_otps (id serial primary key);
  create table public.process_details (id serial primary key, process_key text);
  create table public.reports (id serial primary key);
  create table public.mail_log (id bigint generated always as identity primary key, kind text);
  create table public.page_views (id bigint generated always as identity primary key, site text not null);
  alter table public.page_views enable row level security;
  create policy "anon can insert page views" on public.page_views for insert to anon with check (char_length(site) <= 40);
  grant insert on public.page_views to anon;
  create table public.planner_login_otps (id uuid primary key default gen_random_uuid(), email text not null);
  create table public.planner_otp_attempts (id uuid primary key default gen_random_uuid(), email text not null);
  alter table public.planner_login_otps enable row level security; alter table public.planner_otp_attempts enable row level security;
  grant usage, select, update on all sequences in schema public to anon, authenticated, service_role;
  grant select, insert, update, delete on public.planner_login_otps, public.planner_otp_attempts to anon, authenticated, service_role;`;
const seqPriv = (d, role, seq, p) => d.query(`select has_sequence_privilege('${role}', 'public.${seq}', '${p}') ok`).then((r) => r.rows[0].ok);
const tabPriv = (d, role, t, p) => d.query(`select has_table_privilege('${role}', 'public.${t}', '${p}') ok`).then((r) => r.rows[0].ok);

describe('ترحيل 20261205110100 سحب المنح الزائدة', { timeout: 60000 }, () => {
  it('قبل الترحيل: المنح الزائدة قائمة (ما وجده الفحص الليلي)', async () => {
    const d = new PGlite(); await d.exec(LIVE);
    for (const s of SEQS) expect(await seqPriv(d, 'anon', s, 'UPDATE')).toBe(true);
    expect(await tabPriv(d, 'authenticated', 'planner_login_otps', 'SELECT')).toBe(true);
  });

  it('بعده: لا USAGE ولا UPDATE ولا SELECT لـ anon وauthenticated على السبعة ولا منح على جدولي الرموز، وservice_role باق', async () => {
    const d = new PGlite(); await d.exec(LIVE); await d.exec(REVOKE); await d.exec(REVOKE);
    for (const s of SEQS) for (const r of ['anon', 'authenticated']) for (const p of ['USAGE', 'UPDATE', 'SELECT']) expect(await seqPriv(d, r, s, p)).toBe(false);
    for (const t of ['planner_login_otps', 'planner_otp_attempts']) {
      for (const r of ['anon', 'authenticated']) for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) expect(await tabPriv(d, r, t, p)).toBe(false);
      expect(await tabPriv(d, 'service_role', t, 'INSERT')).toBe(true);
    }
    for (const s of SEQS) expect(await seqPriv(d, 'service_role', s, 'USAGE')).toBe(true);
  });

  it('إدراج page_views بمفتاح anon يبقى يعمل بعد سحب التسلسل (identity لا يفحص صلاحيته)', async () => {
    const d = new PGlite(); await d.exec(LIVE); await d.exec(REVOKE);
    await d.exec(`set role anon; insert into public.page_views (site) values ('leaders'); reset role;`);
    expect((await d.query('select count(*)::int n from public.page_views')).rows[0].n).toBe(1);
  });

  it('غياب الكائنات لا يُفشل الترحيل', async () => {
    const d = new PGlite();
    await d.exec('create role anon; create role authenticated; create schema leaders; create table leaders.schema_migrations (name text primary key);');
    await d.exec(REVOKE);
    expect((await d.query('select count(*)::int n from leaders.schema_migrations')).rows[0].n).toBe(1);
  });
});
