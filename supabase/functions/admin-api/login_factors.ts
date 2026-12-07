// عوامل دخول الإدارة برمز (login-verify): رمز البريد عامل أول دائمًا، ومن فعّل تطبيق المصادقة يتبعه رمز التطبيق عاملًا ثانيًا.
// كان رمز التطبيق يحل محل رمز البريد، فيدخل من يملك السر وحده بلا البريد، وجلسة TOTP تفتح الكتابة (تدقيق الأمن 2026-12-05).
// الترتيب: رمز البريد يُتحقق منه ولا يُستهلك، ثم رمز التطبيق، ثم يُستهلك رمز البريد. فإن أخطأ رمز التطبيق بقي رمز البريد صالحًا
// لإعادة المحاولة في مدته، تحت قفل المحاولات نفسه (reserveAttempt). ومفتاح المرور مسار مستقل لا يمر من هنا.
// totp_secret هو السر المقروء (totp_store.ts، مشفرًا في القاعدة منذ 20261207100100)، وtotp_error أن السر موجود وتعذر فكه:
// عندها لا يُعامل الحساب كأنه بلا عامل ثانٍ، بل يُرد totpUnavailable بعد رمز بريد صحيح وحده، فلا يُكشف حال الحساب لغيره.

export type LoginUser = { id: unknown; is_active?: boolean; passkey_only?: boolean; totp_enabled?: boolean; totp_secret?: string | null; totp_error?: boolean };
export type FactorDeps = {
  /** معرّف رمز بريد صالح غير مستعمل يطابق الرمز، أو null */
  findEmailOtp: (code: string) => Promise<string | null>;
  consumeEmailOtp: (id: string) => Promise<boolean>;
  useTotp: (userId: string, secret: string, code: string) => Promise<boolean>;
};
export type FactorResult = { verified: boolean; method: 'email' | 'totp'; needTotp?: boolean; totpUnavailable?: boolean };

export async function verifyLoginFactors(user: LoginUser | null | undefined, input: { code: string; totp?: string }, deps: FactorDeps): Promise<FactorResult> {
  const twoFactor = !!(user?.totp_enabled && (user?.totp_secret || user?.totp_error));
  const method = twoFactor ? 'totp' : 'email';
  if (!user?.is_active || user.passkey_only) return { verified: false, method };
  const otpId = await deps.findEmailOtp(input.code);
  if (!otpId) return { verified: false, method };
  if (!twoFactor) return { verified: await deps.consumeEmailOtp(otpId), method };
  // السر مشفر وتعذر فكه: لا دخول برمز البريد وحده، ولا يُستهلك رمز البريد
  if (user.totp_error) return { verified: false, method, totpUnavailable: true };
  const totp = String(input.totp || '');
  // رمز البريد صحيح وينقص رمز التطبيق: يُطلب ولا يُستهلك رمز البريد
  if (!totp) return { verified: false, method, needTotp: true };
  if (!/^\d{6}$/.test(totp)) return { verified: false, method };
  if (!(await deps.useTotp(String(user.id), String(user.totp_secret), totp))) return { verified: false, method };
  return { verified: await deps.consumeEmailOtp(otpId), method };
}
