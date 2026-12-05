// رمز تطبيق المصادقة عامل ثانٍ بعد رمز البريد لا بديل عنه (login_factors.ts)
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { verifyLoginFactors } from './login_factors.ts';

const EMAIL = '111111', TOTP = '222222';
function deps() {
  const otps = [{ id: 'o1', code: EMAIL, used: false }];
  const totpCalls: string[] = [];
  return {
    otps, totpCalls,
    d: {
      findEmailOtp: async (c: string) => otps.find((o) => o.code === c && !o.used)?.id ?? null,
      consumeEmailOtp: async (id: string) => { const o = otps.find((x) => x.id === id && !x.used); if (!o) return false; o.used = true; return true; },
      useTotp: async (_u: string, _s: string, c: string) => { totpCalls.push(c); return c === TOTP; },
    },
  };
}
const totpUser = { id: 'u1', is_active: true, totp_enabled: true, totp_secret: 'SECRET' };
const emailUser = { id: 'u2', is_active: true, totp_enabled: false, totp_secret: null };

Deno.test('من فعّل التطبيق لا يدخل برمز التطبيق وحده', async () => {
  const { d } = deps();
  // رمز التطبيق الصحيح في خانة الرمز بلا رمز البريد: مرفوض
  assertEquals((await verifyLoginFactors(totpUser, { code: TOTP }, d)).verified, false);
  assertEquals((await verifyLoginFactors(totpUser, { code: TOTP, totp: TOTP }, d)).verified, false);
});

Deno.test('رمز البريد ثم رمز التطبيق: يُطلب الثاني دون استهلاك الأول، والخطأ فيه لا يُدخل', async () => {
  const { d, otps } = deps();
  assertEquals(await verifyLoginFactors(totpUser, { code: EMAIL }, d), { verified: false, method: 'totp', needTotp: true });
  assertEquals(otps[0].used, false);
  assertEquals((await verifyLoginFactors(totpUser, { code: EMAIL, totp: '999999' }, d)).verified, false);
  assertEquals(otps[0].used, false);
  assertEquals(await verifyLoginFactors(totpUser, { code: EMAIL, totp: TOTP }, d), { verified: true, method: 'totp' });
  assertEquals(otps[0].used, true);
  // الرمز المستعمل لا يُعاد
  assertEquals((await verifyLoginFactors(totpUser, { code: EMAIL, totp: TOTP }, d)).verified, false);
});

Deno.test('بلا تطبيق: رمز البريد وحده كما كان، والحساب الموقوف ووضع المفتاح وحده لا يدخلان برمز', async () => {
  const { d } = deps();
  assertEquals(await verifyLoginFactors(emailUser, { code: EMAIL }, d), { verified: true, method: 'email' });
  const x = deps();
  assertEquals((await verifyLoginFactors({ ...emailUser, is_active: false }, { code: EMAIL }, x.d)).verified, false);
  assertEquals((await verifyLoginFactors({ ...emailUser, passkey_only: true }, { code: EMAIL }, x.d)).verified, false);
  assertEquals((await verifyLoginFactors(null, { code: EMAIL }, x.d)).verified, false);
  assertEquals(x.otps[0].used, false);
});

Deno.test('admin-api يمر بالعاملين: رمز البريد يُرسل لمن فعّل التطبيق، والتحقق من login_factors، ولا أصل للموقع العام', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  const send = src.slice(src.indexOf('action === "login-send"'), src.indexOf('action === "recovery-request"'));
  assertEquals(/totp_enabled/.test(send), false);
  const verify = src.slice(src.indexOf('action === "login-verify"'), src.indexOf('action === "passkey-login-options"'));
  assertEquals(verify.includes('verifyLoginFactors('), true);
  assertEquals(/useTotp\(sb, String\(user\.id\)/.test(verify), false);
  assertEquals(/const ORIGINS[^;]*SITES\.mi/.test(src), false);
});
