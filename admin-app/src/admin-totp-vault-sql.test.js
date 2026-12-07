// @vitest-environment node
// ترحيل 20261207100100 (تشفير أسرار تطبيق المصادقة للإدارة) على قاعدة PGlite حقيقية: pgcrypto في مخطط extensions كما في
// Supabase، وVault محاكى بجدول ودالة ومنظر كما في agent-admin-sql.test.js. يحرس: الذهاب والإياب، وتفريغ النص بعد التحقق
// وحده، وبقاء النص يعمل بلا Vault أو pgcrypto، والخطأ الثابت عند فقد المفتاح، والمنح لدور الخدمة وحده.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { describe, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261207100100_admin_totp_secret_vault.sql'), 'utf8');
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
const SA = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const SB = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const BEFORE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
  create table public.admin_users (id uuid primary key, email text not null, totp_secret text, totp_enabled boolean default false);
  revoke all on table public.admin_users from public, anon, authenticated, service_role;
  grant select, insert, update, delete on table public.admin_users to service_role;
  insert into public.admin_users values ('${A}', 'a@x.sa', '${SA}', true), ('${B}', 'b@x.sa', '${SB}', false), ('${C}', 'c@x.sa', null, false);`;
const VAULT = `create schema vault;
  create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, description text, secret text);
  create function vault.create_secret(s text, n text, d text) returns uuid language sql as $$ insert into vault.secrets (secret, name, description) values (s, n, d) returning id $$;
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;`;
const CRYPTO = 'create schema extensions; create extension pgcrypto schema extensions;';

async function db({ vault = true, crypto = true } = {}) {
  const d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(BEFORE);
  if (vault) await d.exec(VAULT);
  if (crypto) await d.exec(CRYPTO);
  await d.exec(SQL);
  await d.exec(SQL);
  return d;
}
const one = async (d, q, p = []) => (await d.query(q, p)).rows[0];
const row = (d, id) => one(d, 'select totp_secret, totp_secret_enc is not null as enc, totp_enabled from public.admin_users where id = $1', [id]);
const get = async (d, id) => (await one(d, 'select public.totp_secret_get($1) s', [id])).s;
const as = async (d, role, q, p = []) => {
  await d.exec(`set role ${role}`);
  try { return await d.query(q, p); } finally { await d.exec('reset role'); }
};

describe('ترحيل 20261207100100_admin_totp_secret_vault', { timeout: 30000 }, () => {
  it('يولّد مفتاحًا واحدًا في Vault، ويشفّر القائم ويفرغ النص بعد التحقق، ويعيد السر نفسه، ويُعاد بأمان', async () => {
    const d = await db();
    expect((await one(d, `select count(*)::int n from vault.secrets where name = 'admin_totp_key'`)).n).toBe(1);
    const key = (await one(d, `select secret from vault.secrets where name = 'admin_totp_key'`)).secret;
    expect(Buffer.from(key, 'base64')).toHaveLength(32);
    expect(await row(d, A)).toEqual({ totp_secret: null, enc: true, totp_enabled: true });
    expect(await row(d, B)).toEqual({ totp_secret: null, enc: true, totp_enabled: false });
    expect(await row(d, C)).toEqual({ totp_secret: null, enc: false, totp_enabled: false });
    expect(await get(d, A)).toBe(SA);
    expect(await get(d, B)).toBe(SB);
    expect(await get(d, C)).toBe(null);
    // المشفر لا يحمل السر نصًا
    const raw = (await one(d, 'select encode(totp_secret_enc, \'escape\') e from public.admin_users where id = $1', [A])).e;
    expect(raw).not.toContain(SA);
    // النسخة الاحتياطية بلا أسرار
    const cols = (await d.query(`select column_name from information_schema.columns where table_name = 'backup_20261207_admin_totp' order by 1`)).rows.map((r) => r.column_name);
    expect(cols).toEqual(['had_plain', 'id', 'taken_at', 'totp_enabled']);
    expect((await one(d, `select count(*)::int n from public.backup_20261207_admin_totp where had_plain`)).n).toBe(2);
    expect((await one(d, `select count(*)::int n from leaders.schema_migrations where name = '20261207100100_admin_totp_secret_vault'`)).n).toBe(1);
    // تشغيل ثانٍ للتشفير لا يجد شيئًا ولا يغيّر المفتاح
    expect((await one(d, 'select public.totp_secrets_encrypt() n')).n).toBe(0);
    expect((await one(d, `select secret from vault.secrets where name = 'admin_totp_key'`)).secret).toBe(key);
  });

  it('totp_secret_set يحفظ مشفرًا ويمسح، ويرفض الصيغة الخاطئة برسالة ثابتة، ولا يمس totp_enabled', async () => {
    const d = await db();
    expect((await one(d, 'select public.totp_secret_set($1, $2) r', [C, SA])).r).toBe('encrypted');
    expect(await row(d, C)).toEqual({ totp_secret: null, enc: true, totp_enabled: false });
    expect(await get(d, C)).toBe(SA);
    expect((await one(d, 'select public.totp_secret_set($1, null) r', [A])).r).toBe('cleared');
    expect(await row(d, A)).toEqual({ totp_secret: null, enc: false, totp_enabled: true });
    expect(await get(d, A)).toBe(null);
    await expect(d.query('select public.totp_secret_set($1, $2)', [C, 'not-a-secret'])).rejects.toThrow(/^invalid_secret$/);
    expect((await one(d, 'select public.totp_secret_set($1, $2) r', ['00000000-0000-0000-0000-0000000000ff', SA])).r).toBe('missing');
  });

  it('بلا Vault: لا يتغير شيء، والنص يعمل قراءة وكتابة، ثم يُشفَّر حين يتاح Vault', async () => {
    const d = await db({ vault: false });
    expect(await row(d, A)).toEqual({ totp_secret: SA, enc: false, totp_enabled: true });
    expect(await get(d, A)).toBe(SA);
    expect((await one(d, 'select public.totp_secret_set($1, $2) r', [C, SB])).r).toBe('plain');
    expect(await row(d, C)).toEqual({ totp_secret: SB, enc: false, totp_enabled: false });
    await d.exec(VAULT);
    expect((await one(d, 'select public.totp_secrets_encrypt() n')).n).toBe(3);
    expect(await row(d, A)).toEqual({ totp_secret: null, enc: true, totp_enabled: true });
    expect(await get(d, A)).toBe(SA);
    expect(await get(d, C)).toBe(SB);
  });

  it('بلا pgcrypto: لا مفتاح ولا تشفير، والنص باقٍ يعمل', async () => {
    const d = await db({ crypto: false });
    expect((await one(d, 'select count(*)::int n from vault.secrets')).n).toBe(0);
    expect(await row(d, A)).toEqual({ totp_secret: SA, enc: false, totp_enabled: true });
    expect(await get(d, A)).toBe(SA);
    expect((await one(d, 'select public.totp_secret_set($1, $2) r', [C, SB])).r).toBe('plain');
  });

  it('فقد المفتاح أو تغيّره: خطأ ثابت totp_decrypt_failed لا يقتبس السر ولا المفتاح، ولا يُعاد مفتاح جديد فوق المشفر', async () => {
    const d = await db();
    await d.exec(`update vault.secrets set secret = 'b3RoZXI=' where name = 'admin_totp_key'`);
    await expect(get(d, A)).rejects.toThrow(/^totp_decrypt_failed$/);
    await d.exec(`delete from vault.secrets where name = 'admin_totp_key'`);
    await expect(get(d, A)).rejects.toThrow(/^totp_decrypt_failed$/);
    // الاستعادة (RUNBOOK): مسح السر وتعطيل التطبيق يعيد الدخول برمز البريد
    await d.exec(`update public.admin_users set totp_enabled = false, totp_secret = null, totp_secret_enc = null where id = '${A}'`);
    expect(await get(d, A)).toBe(null);
    // الضبط من جديد ينشئ مفتاحًا جديدًا ويشفّر به
    expect((await one(d, 'select public.totp_secret_set($1, $2) r', [A, SB])).r).toBe('encrypted');
    expect((await one(d, `select count(*)::int n from vault.secrets where name = 'admin_totp_key'`)).n).toBe(1);
    expect(await get(d, A)).toBe(SB);
  });

  it('مالك الدوال بلا صلاحية على Vault: لا خطأ صلاحية، بل لا مفتاح، والنص يعمل والقراءة ترد السر', async () => {
    const d = await db({ vault: true });
    // صاحب دالتي المفتاح دور بلا قراءة لمنظر Vault ولا كتابة فيه، ومفتاحه غير موجود بعد
    await d.exec(`delete from vault.secrets; update public.admin_users set totp_secret = '${SA}', totp_secret_enc = null where id = '${A}';
      create role keyless; grant usage on schema vault, extensions to keyless;
      alter function public.totp_key() owner to keyless; alter function public.totp_key_ensure() owner to keyless;`);
    expect((await one(d, 'select public.totp_key() k')).k).toBe(null);
    expect((await one(d, 'select public.totp_key_ensure() k')).k).toBe(false);
    expect((await one(d, 'select public.totp_secrets_encrypt() n')).n).toBe(0);
    expect((await one(d, 'select public.totp_secret_set($1, $2) r', [C, SB])).r).toBe('plain');
    expect(await get(d, C)).toBe(SB);
    expect(await get(d, A)).toBe(SA);
  });

  it('يطلب إعادة تحميل مخطط PostgREST فتظهر الدالتان لـ admin-api فورًا', () => {
    expect(SQL).toMatch(/^notify pgrst, 'reload schema';$/m);
  });

  it('المنح: القراءة والكتابة لدور الخدمة وحده، والمفتاح وأدوات التشفير لا يصلها حتى دور الخدمة', async () => {
    const d = await db();
    for (const r of ['anon', 'authenticated']) {
      await expect(as(d, r, 'select public.totp_secret_get($1)', [A])).rejects.toThrow(/permission denied/);
      await expect(as(d, r, 'select public.totp_secret_set($1, $2)', [A, SB])).rejects.toThrow(/permission denied/);
    }
    expect((await as(d, 'service_role', 'select public.totp_secret_get($1) s', [A])).rows[0].s).toBe(SA);
    expect((await as(d, 'service_role', 'select public.totp_secret_set($1, $2) r', [C, SB])).rows[0].r).toBe('encrypted');
    for (const q of ['select public.totp_key()', 'select public.totp_key_ensure()', `select public.totp_encrypt('X')`, 'select public.totp_secrets_encrypt()']) {
      await expect(as(d, 'service_role', q)).rejects.toThrow(/permission denied/);
    }
    await expect(as(d, 'service_role', 'select * from public.backup_20261207_admin_totp')).rejects.toThrow(/permission denied/);
  });
});
