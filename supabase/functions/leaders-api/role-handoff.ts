// ════════════════════════════════════════════════════════════════
// التسليم من شاشة دخول المشارك إلى لوحة الخبير أو لوحة الجهة، دون دخول ثانٍ
// ════════════════════════════════════════════════════════════════
// بعد إثبات البريد في شاشة المشارك (رمز أو رابط أو Google) يُعرض لصاحب بريد الخبير أو المنسق اختيار وجهته (RoleChoice.jsx).
// اختيار لوحة يرسل الإثبات نفسه مرة أخرى مع الوجهة، فيتحقق منه الخادم من جديد بفحوص auth.verify نفسها،
// ثم يتأكد أن للبريد نفسه حسابًا صالحًا في الوجهة، ثم يستهلك التحدي ذريًا ويفتح جلسة الوجهة بدالتها نفسها.
// لا جلسة بلا إثبات في الطلب نفسه، ولا جلسة لمن لا حساب له في الوجهة، ولا يُنشأ حساب في الوجهة من هنا.
// الوجهة المرفوضة لا تستهلك التحدي، فيبقى لصاحبه أن يكمل مشاركًا.
import { db, Fail, hash, reserveCodeAttempt } from './core.ts';
import { googleIdentity, latinDigits, normalizeEmail } from './logic.js';
import { GOOGLE_CLIENT_ID } from '../_shared/sites.js';
import { verifyGoogleToken } from './google.ts';
import { openSession as openExpertSession, portalOk } from './experts.ts';
import { coordinatorUsableByEmail, openCoordSession } from './coordinator.ts';

type Body = Record<string, any>;
type Ctx = { ip: string | null; ua?: string | null; keep?: boolean };
const NO_ROLE = 'لا حساب لك في هذه اللوحة بهذا البريد';

// التحدي يُقبل من التسجيل وحده (purpose = register)، وهو وحده ما يعرض اختيار الوجهة؛ فرابط الدخول اليدوي الذي يصدره المدير لمشارك
// (mail-center.ts، purpose = login) لا يفتح لوحة أخرى.
// الإثبات: يعيد البريد الموثَّق، ومستهلِك التحدي إن كان رمزًا أو رابطًا (Google بلا تحدٍّ يُستهلك)
async function proven(b: Body): Promise<{ email: string; consume: () => Promise<void> }> {
  if (b.credential) {
    const credential = String(b.credential);
    if (credential.length < 100) throw new Fail('لم يكتمل الدخول بحساب Google، حاول مرة أخرى');
    const id: any = googleIdentity(await verifyGoogleToken(credential), GOOGLE_CLIENT_ID);
    if (id.error) throw new Fail(id.error, 401, 'google');
    return { email: id.email, consume: async () => {} };
  }
  const email = normalizeEmail(b.email);
  let ch: any = null;
  if (b.link) {
    const { data } = await db.from('email_challenges').select('*').eq('link_token_hash', await hash(String(b.link))).maybeSingle();
    if (data && data.email === email && data.purpose === 'register') ch = data;
  } else if (b.code) {
    const { data } = await db.from('email_challenges').select('*').eq('email', email).eq('purpose', 'register').is('consumed_at', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    ch = data;
    if (ch) {
      // المحاولة تُحجز ذريًا قبل المقارنة، كما في auth.verify (الملحق 1، M2)
      await reserveCodeAttempt('email_challenges', ch);
      if (ch.code_hash !== await hash(latinDigits(b.code || '').trim())) throw new Fail('الرمز غير صحيح. اطلب رمزًا جديدًا.', 400, 'code');
    }
  }
  if (!ch || ch.consumed_at || new Date(ch.expires_at) < new Date()) throw new Fail('انتهت صلاحية الإثبات أو استُخدم. ادخل إلى اللوحة من صفحتها.', 400, 'expired');
  return {
    email,
    consume: async () => {
      const { data: used } = await db.from('email_challenges').update({ consumed_at: new Date().toISOString() })
        .eq('id', ch.id).is('consumed_at', null).select('id');
      if (!used?.length) throw new Fail('استُخدم هذا الإثبات من قبل. ادخل إلى اللوحة من صفحتها.', 400, 'used');
    },
  };
}

export async function roleHandoff(b: Body, ctx: Ctx) {
  const role = String(b.role || '');
  if (role !== 'expert' && role !== 'org') throw new Fail('وجهة غير معروفة');
  const { email, consume } = await proven(b);
  // journey-guard: باب /x للخدمتين كالدخول من صفحته، وأفعال الرحلة يحرسها journeyApproved في index.ts
  if (role === 'expert') {
    const { data: e } = await db.from('experts').select('*').eq('email', email).maybeSingle();
    if (!portalOk(e) || e.email !== email) throw new Fail(NO_ROLE, 403, 'no_role');
    await consume();
    return { success: true, role, token: await openExpertSession(e, ctx, 'handoff') };
  }
  const c = await coordinatorUsableByEmail(email);
  if (!c || c.email !== email) throw new Fail(NO_ROLE, 403, 'no_role');
  await consume();
  return { success: true, role, token: await openCoordSession(c, { ip: ctx.ip, ua: ctx.ua ?? null, keep: ctx.keep }, 'handoff', 'coordinator.login.handoff') };
}
