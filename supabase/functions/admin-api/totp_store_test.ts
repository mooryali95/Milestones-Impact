// سر تطبيق المصادقة عبر دالتي القاعدة (totp_store.ts وترحيل 20261207100100): التسجيل ثم الدخول بعاملين على قاعدة مشفرة،
// والرجوع إلى العمود النصي قبل الترحيل، وفشل فك التشفير لا يُسقط العامل الثاني صامتًا، ولا يُسجَّل السر.
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { readTotpSecret, TOTP_UNAVAILABLE, writeTotpSecret } from './totp_store.ts';
import { verifyLoginFactors } from './login_factors.ts';

type Row = Record<string, any>;
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

// قاعدة محاكاة: migrated=true تحاكي الدالتين (المشفر في enc ولا نص)، وfalse تحاكي ما قبل الترحيل (PGRST202 ولا عمود enc).
// stale: الترحيل طُبق (العمود enc موجود) وذاكرة مخطط PostgREST لم تُحدَّث فالدالتان تبدوان غائبتين.
// setFails: totp_secret_set تفشل بخطأ غير الغياب
function fakeDb(rows: Row[], o: { migrated?: boolean; broken?: boolean; stale?: boolean; setFails?: boolean } = {}) {
  const calls: string[] = [];
  const hasEnc = !!(o.migrated || o.stale);
  const rpc = async (fn: string, args: Row) => {
    calls.push(fn);
    if (!o.migrated) return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn}` } };
    const u = rows.find((r) => r.id === args.p_admin_id);
    if (fn === 'totp_secret_get') {
      if (!u) return { data: null, error: null };
      if (u.enc != null) return o.broken ? { data: null, error: { code: 'P0001', message: 'totp_decrypt_failed' } } : { data: atob(u.enc), error: null };
      return { data: u.totp_secret ?? null, error: null };
    }
    if (fn === 'totp_secret_set') {
      if (o.setFails) return { data: null, error: { code: 'XX000', message: 'boom' } };
      if (!u) return { data: 'missing', error: null };
      if (args.p_secret === null) { u.enc = null; u.totp_secret = null; return { data: 'cleared', error: null }; }
      u.enc = btoa(args.p_secret); u.totp_secret = null;
      return { data: 'encrypted', error: null };
    }
    return { data: null, error: { code: '42883' } };
  };
  const colErr = { code: '42703', message: 'column admin_users.totp_secret_enc does not exist' };
  const from = (_t: string) => {
    let payload: Row | null = null;
    let cols = '';
    const q: any = {
      update: (r: Row) => { payload = r; return q; },
      select: (c: string) => { cols = c; return q; },
      eq: (k: string, v: unknown) => {
        const hit = rows.filter((r) => r[k] === v);
        if (payload) {
          calls.push(`update:${Object.keys(payload).join(',')}`);
          if (!hasEnc && 'totp_secret_enc' in payload) return Promise.resolve({ error: { code: 'PGRST204' } });
          const p = { ...payload };
          if ('totp_secret_enc' in p) { p.enc = p.totp_secret_enc; delete p.totp_secret_enc; }
          hit.forEach((r) => Object.assign(r, p));
          return Promise.resolve({ error: null });
        }
        return { limit: () => Promise.resolve(
          cols.includes('totp_secret_enc') && !hasEnc ? { data: null, error: colErr }
            : { data: hit.map((r) => ({ totp_secret_enc: r.enc ?? null })), error: null }) };
      },
    };
    return q;
  };
  return { sb: { rpc, from }, calls };
}

// يلتقط ما يُكتب في السجل أثناء fn
async function logsOf(fn: () => Promise<unknown>): Promise<string> {
  const out: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => { out.push(a.map(String).join(' ')); };
  try { await fn(); } finally { console.error = orig; }
  return out.join('\n');
}

function login(sb: any, row: Row) {
  const otps = [{ id: 'o1', code: '111111', used: false }];
  return async (code: string, totp?: string) => {
    const material = row.totp_enabled ? await readTotpSecret(sb, row.id, row.totp_secret) : null;
    const user = { id: row.id, ...row, totp_secret: material?.state === 'ok' ? material.secret : null, totp_error: material?.state === 'error' };
    return verifyLoginFactors(user, { code, totp }, {
      findEmailOtp: async (c) => otps.find((x) => x.code === c && !x.used)?.id ?? null,
      consumeEmailOtp: async (id) => { const x = otps.find((y) => y.id === id && !y.used); if (!x) return false; x.used = true; return true; },
      // التطبيق يولّد الرمز من السر الذي سلّمه الإعداد: يطابق إن وصل السر نفسه
      useTotp: async (_u, s, c) => s === SECRET && c === '222222',
    });
  };
}

Deno.test('بعد الترحيل: الإعداد يحفظ مشفرًا بلا نص، والدخول برمز البريد ثم رمز التطبيق يعمل بالسر المفكوك', async () => {
  const rows: Row[] = [{ id: 'a1', is_active: true, totp_enabled: false, totp_secret: null }];
  const { sb, calls } = fakeDb(rows, { migrated: true });
  assertEquals(await writeTotpSecret(sb, 'a1', SECRET), true);
  assertEquals(rows[0].totp_secret, null);
  assert(rows[0].enc);
  assertEquals(await readTotpSecret(sb, 'a1', rows[0].totp_secret), { state: 'ok', secret: SECRET });
  rows[0].totp_enabled = true;
  const go = login(sb, rows[0]);
  assertEquals(await go('111111'), { verified: false, method: 'totp', needTotp: true });
  assertEquals((await go('111111', '999999')).verified, false);
  assertEquals(await go('111111', '222222'), { verified: true, method: 'totp' });
  assert(calls.includes('totp_secret_set') && calls.includes('totp_secret_get'));
  // التعطيل وإعادة الوصول يمسحان المشفر
  assertEquals(await writeTotpSecret(sb, 'a1', null), true);
  assertEquals([rows[0].enc, rows[0].totp_secret], [null, null]);
  assertEquals(await writeTotpSecret(sb, 'zz', SECRET), false);
});

Deno.test('قبل الترحيل (الدالتان غائبتان): القراءة والكتابة على العمود النصي كما كان، والدخول بعاملين يعمل', async () => {
  const rows: Row[] = [{ id: 'a1', is_active: true, totp_enabled: false, totp_secret: null }];
  const { sb } = fakeDb(rows);
  assertEquals(await writeTotpSecret(sb, 'a1', SECRET), true);
  assertEquals(rows[0].totp_secret, SECRET);
  assertEquals(await readTotpSecret(sb, 'a1', rows[0].totp_secret), { state: 'ok', secret: SECRET });
  assertEquals(await readTotpSecret(sb, 'a1', null), { state: 'none' });
  rows[0].totp_enabled = true;
  assertEquals(await login(sb, rows[0])('111111', '222222'), { verified: true, method: 'totp' });
  assertEquals(await writeTotpSecret(sb, 'a1', null), true);
  assertEquals(rows[0].totp_secret, null);
});

Deno.test('تعذر فك التشفير: لا دخول برمز البريد وحده، بل totp_unavailable بعد رمز بريد صحيح، ولا سر في السجل', async () => {
  const rows: Row[] = [{ id: 'a1', is_active: true, totp_enabled: true, totp_secret: null, enc: btoa(SECRET) }];
  const { sb } = fakeDb(rows, { migrated: true, broken: true });
  let m: unknown;
  const logs = await logsOf(async () => { m = await readTotpSecret(sb, 'a1', null); });
  assertEquals(m, { state: 'error' });
  assert(!logs.includes(SECRET) && !logs.includes('totp_decrypt_failed'));
  const go = login(sb, rows[0]);
  // رمز بريد خاطئ: رد عام لا يكشف حال الحساب
  assertEquals(await go('000000'), { verified: false, method: 'totp' });
  assertEquals(await go('111111'), { verified: false, method: 'totp', totpUnavailable: true });
  assertEquals((await go('111111', '222222')).verified, false);
  assertEquals(TOTP_UNAVAILABLE.code, 'totp_unavailable');
  assert(!/[–—]|\s-\s/.test(TOTP_UNAVAILABLE.message));
});

Deno.test('ذاكرة مخطط متأخرة بعد الترحيل (الدالة تبدو غائبة والنص فارغ والمشفر موجود): لا دخول برمز البريد وحده', async () => {
  const rows: Row[] = [{ id: 'a1', is_active: true, totp_enabled: true, totp_secret: null, enc: btoa(SECRET) },
    { id: 'a2', is_active: true, totp_enabled: false, totp_secret: null, enc: null }];
  const { sb } = fakeDb(rows, { stale: true });
  let m: unknown;
  const logs = await logsOf(async () => { m = await readTotpSecret(sb, 'a1', null); });
  assertEquals(m, { state: 'error' });
  assert(!logs.includes(SECRET));
  const go = login(sb, rows[0]);
  assertEquals(await go('111111'), { verified: false, method: 'totp', totpUnavailable: true });
  assertEquals((await go('111111', '222222')).verified, false);
  // بلا مشفر ولا نص: بلا عامل كما كان
  assertEquals(await readTotpSecret(sb, 'a2', null), { state: 'none' });
  // المسح في الحالة نفسها يمسح المشفر أيضًا
  assertEquals(await writeTotpSecret(sb, 'a1', null), true);
  assertEquals([rows[0].enc, rows[0].totp_secret], [null, null]);
});

Deno.test('تعذر totp_secret_set: الحفظ يفشل صراحة، والمسح يتم مباشرة بدور الخدمة فلا يبقى السر', async () => {
  const rows: Row[] = [{ id: 'a1', is_active: true, totp_enabled: false, totp_secret: null, enc: btoa(SECRET) }];
  const { sb, calls } = fakeDb(rows, { migrated: true, setFails: true });
  let ok: unknown;
  const logs = await logsOf(async () => { ok = await writeTotpSecret(sb, 'a1', SECRET); });
  assertEquals(ok, false);
  assert(!logs.includes(SECRET) && !logs.includes('boom'));
  await logsOf(async () => { ok = await writeTotpSecret(sb, 'a1', null); });
  assertEquals(ok, true);
  assertEquals([rows[0].enc, rows[0].totp_secret], [null, null]);
  assert(calls.includes('update:totp_secret,totp_secret_enc'));
});

Deno.test('admin-api يقرأ السر ويكتبه عبر totp_store وحده، ولا يكتب السر في العمود النصي مباشرة', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assertEquals(/update\(\{\s*totp_secret:\s*secret/.test(src), false);
  assertEquals(/totp_secret\s*\|\|\s*""/.test(src), false);
  const verify = src.slice(src.indexOf('action === "login-verify"'), src.indexOf('action === "passkey-login-options"'));
  assert(verify.includes('readTotpSecret(') && verify.includes('TOTP_UNAVAILABLE'));
  const manage = src.slice(src.indexOf('action === "setup-totp" ||'), src.indexOf('مفاتيح المرور وأمان الحساب'));
  assertEquals((manage.match(/readTotpSecret\(/g) || []).length, 2);
  assert(manage.includes('writeTotpSecret(sb, String(session.userId), secret)') && manage.includes('writeTotpSecret(sb, String(session.userId), null)'));
  const reset = src.slice(src.indexOf('field === "reset_access"'));
  assert(reset.slice(0, 1500).includes('const cleared = await writeTotpSecret(sb, tid, null)'));
  // نتيجة المسح لا تُهمل: لا يُدّعى النجاح والسر باقٍ
  assert(reset.slice(0, 3000).includes('if (!cleared) return json('));
  assert(manage.includes('const cleared = await writeTotpSecret(sb, String(session.userId), null)') && manage.includes('if (!cleared) return json('));
  assert(src.includes('totpSecret: (uid, plainSecret) => readTotpSecret(sb, uid, plainSecret)'));
});
