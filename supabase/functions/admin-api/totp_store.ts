// سر تطبيق المصادقة للإدارة: يُقرأ ويُكتب عبر دالتي القاعدة totp_secret_get وtotp_secret_set (ترحيل 20261207100100)،
// فيُحفظ مشفرًا بمفتاح في Vault ولا تمس هذه الدالة المفتاح ولا المشفر. قبل الترحيل (الدالتان غائبتان) يعود إلى العمود النصي
// totp_secret كما كان، فيعمل الدخول والتسجيل قبله وبعده (deploy-gate: tolerant).
// تعذر فك التشفير حالة error صريحة: لا يُعامل حساب مفعّل التطبيق كأنه بلا عامل ثانٍ، ويُرد totp_unavailable، والاستعادة
// في RUNBOOK (القسم 8). لا يُسجَّل السر ولا نص الخطأ، بل رمزه وحده.

// deno-lint-ignore no-explicit-any
type SB = any;
export type TotpMaterial = { state: 'none' } | { state: 'ok'; secret: string } | { state: 'error' };

export const TOTP_UNAVAILABLE = {
  success: false,
  code: 'totp_unavailable',
  message: 'تعذر التحقق من تطبيق المصادقة الآن. ادخل بمفتاح المرور، أو أبلغ مالك اللوحة لإعادة ضبطه',
};

// الدالة غير منشورة بعد (قبل الترحيل): PGRST202 من PostgREST، أو 42883 من القاعدة
const missingFn = (e: { code?: string } | null | undefined) => !!e && (e.code === 'PGRST202' || e.code === '42883');
// العمود المشفر غير موجود بعد (قبل الترحيل): 42703 من القاعدة، أو PGRST204 من ذاكرة مخطط PostgREST
const missingCol = (e: { code?: string } | null | undefined) => !!e && (e.code === '42703' || e.code === 'PGRST204');

/** السر المقروء لمدير. plain: قيمة العمود النصي من الصف المقروء، احتياط ما قبل الترحيل */
export async function readTotpSecret(sb: SB, adminId: string, plain?: string | null): Promise<TotpMaterial> {
  const { data, error } = await sb.rpc('totp_secret_get', { p_admin_id: adminId });
  if (!error) return typeof data === 'string' && data ? { state: 'ok', secret: data } : { state: 'none' };
  if (missingFn(error)) {
    if (plain) return { state: 'ok', secret: String(plain) };
    // الدالة غائبة والنص فارغ: قد يكون الترحيل طُبق وذاكرة مخطط PostgREST لم تُحدَّث بعد، أو طُبق قبل نشر هذه الشفرة.
    // إن وُجد مشفر فالحساب له عامل ثانٍ لا يُقرأ الآن: خطأ (totp_unavailable) لا «بلا عامل» فيدخل برمز البريد وحده
    const { data: rows, error: e2 } = await sb.from('admin_users').select('totp_secret_enc').eq('id', adminId).limit(1);
    if (!e2) {
      if (rows?.[0]?.totp_secret_enc == null) return { state: 'none' };
      console.error('admin-api totp_secret_get: enc_without_fn');
      return { state: 'error' };
    }
    if (missingCol(e2)) return { state: 'none' }; // قبل الترحيل: لا عمود مشفر
    console.error('admin-api totp_secret_enc:', String(e2.code || 'unknown'));
    return { state: 'error' };
  }
  console.error('admin-api totp_secret_get:', String(error.code || 'unknown'));
  return { state: 'error' };
}

/** يحفظ سرًا جديدًا (مشفرًا إن أمكن) أو يمسحه (null). true إن حُفظ أو مُسح */
export async function writeTotpSecret(sb: SB, adminId: string, secret: string | null): Promise<boolean> {
  const { data, error } = await sb.rpc('totp_secret_set', { p_admin_id: adminId, p_secret: secret });
  if (!error) return data !== 'missing';
  if (missingFn(error)) {
    const { error: e2 } = await sb.from('admin_users').update({ totp_secret: secret }).eq('id', adminId);
    if (e2) console.error('admin-api totp_secret (plain):', String(e2.code || 'unknown'));
    if (e2 || secret !== null) return !e2;
    // المسح والدالة غائبة: يُمسح المشفر أيضًا إن وُجد عموده (ذاكرة مخطط متأخرة)، فلا يبقى سر لا حاجة إليه
    const { error: e3 } = await sb.from('admin_users').update({ totp_secret_enc: null }).eq('id', adminId);
    if (e3 && !missingCol(e3)) { console.error('admin-api totp_secret_enc (clear):', String(e3.code || 'unknown')); return false; }
    return true;
  }
  console.error('admin-api totp_secret_set:', String(error.code || 'unknown'));
  if (secret !== null) return false;
  // المسح تعذر عبر الدالة: يمسحه دور الخدمة مباشرة، فالمسح لا يحتاج المفتاح
  const { error: e4 } = await sb.from('admin_users').update({ totp_secret: null, totp_secret_enc: null }).eq('id', adminId);
  if (e4) console.error('admin-api totp_secret (clear):', String(e4.code || 'unknown'));
  return !e4;
}
