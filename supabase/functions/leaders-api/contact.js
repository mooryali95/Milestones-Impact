// ════════════════════════════════════════════════════════════════
// التواصل من ملف المشارك (المرحلة 3، H13/H11): راسله، اقترح جلسة. «ذكّره» يمر بمحرك التذكير الموحد (nudges.ts)
// فيأخذ حده المشترك وسجله. هنا المنطق الخالص وحده: النصوص والحدود والتحقق، ليُختبر بلا قاعدة
// ════════════════════════════════════════════════════════════════

/** الحد لكل خبير ولكل مشارك في يوم: ثلاث رسائل وثلاثة اقتراحات جلسة. يُعد من سجل التدقيق نفسه، فلا جدول جديد */
export const CONTACT_LIMITS = { message: 3, session: 3 };
export const CONTACT_WINDOW_MS = 24 * 3600e3;
export const CONTACT_ACTIONS = { message: 'expert.contact-message', session: 'expert.contact-session' };
// ما لم يُرسل يُلغى بسطر ثانٍ في السجل (audit-claim.ts)، فلا يُحسب من الحد
export const CONTACT_FAILED_ACTIONS = { message: 'expert.contact-message-failed', session: 'expert.contact-session-failed' };
export const MESSAGE_MIN = 10, MESSAGE_MAX = 1500, NOTE_MAX = 500;
export const SESSION_MAX_DAYS = 90;

export const CONTACT_AR = {
  remind: 'ذكّره',
  message: 'راسله',
  session: 'اقترح جلسة',
  limited: 'بلغت حد التواصل مع هذا المشارك اليوم؛ حاول غدًا',
  short: `اكتب رسالتك في ${MESSAGE_MIN} أحرف على الأقل`,
  sessionNeed: 'حدد موعدًا أو ضع رابط الحجز',
  sessionPast: 'اختر موعدًا قادمًا',
  sessionFar: `اختر موعدًا خلال ${SESSION_MAX_DAYS} يومًا`,
  badLink: 'رابط الحجز يبدأ بـ https://',
  sent: 'أُرسلت إلى بريده',
  afterAccept: 'قبلت الخدمة. الخطوة التالية: اقترح عليه موعد الجلسة الأولى',
};

/** نص الرسالة بعد التنظيف، أو سبب رفضها */
export function cleanMessage(v) {
  const text = String(v ?? '').replace(/\r/g, '').trim().slice(0, MESSAGE_MAX);
  return text.length < MESSAGE_MIN ? { ok: false, error: CONTACT_AR.short } : { ok: true, text };
}

/** اقتراح الجلسة: موعد قادم خلال المهلة، أو رابط حجز https، أو كلاهما، وملاحظة اختيارية */
export function cleanSession(b = {}, now = Date.now()) {
  const raw = String(b.starts_at ?? '').trim();
  const link = String(b.link ?? '').trim();
  const note = String(b.note ?? '').replace(/\r/g, '').trim().slice(0, NOTE_MAX);
  if (!raw && !link) return { ok: false, error: CONTACT_AR.sessionNeed };
  let startsAt = null;
  if (raw) {
    const t = Date.parse(raw);
    if (!Number.isFinite(t)) return { ok: false, error: CONTACT_AR.sessionNeed };
    if (t < now + 30 * 60e3) return { ok: false, error: CONTACT_AR.sessionPast };
    if (t > now + SESSION_MAX_DAYS * 86400e3) return { ok: false, error: CONTACT_AR.sessionFar };
    startsAt = new Date(t).toISOString();
  }
  if (link && !/^https:\/\/[^\s<>"']{4,500}$/i.test(link)) return { ok: false, error: CONTACT_AR.badLink };
  return { ok: true, starts_at: startsAt, link: link || null, note: note || null };
}

/** الموعد بتوقيت الرياض بالأرقام اللاتينية، كبقية بريد البرنامج */
export function sessionWhenAr(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
    .format(new Date(iso)) + ' بتوقيت الرياض';
}

export const messageSubject = (expertName) => `رسالة من ${expertName} في برنامج القادة`;
export const sessionSubject = (expertName) => `${expertName} يقترح عليك جلسة`;

/** نطاق رابط الحجز يُعرض نصًا في البريد */
export const linkHost = (url) => { try { return new URL(url).host; } catch { return ''; } };
