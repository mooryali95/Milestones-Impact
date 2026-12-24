// ════════════════════════════════════════════════════════════════
// التواصل من ملف المشارك (المرحلة 3، H13/H11): راسله، اقترح جلسة. «ذكّره» يمر بمحرك التذكير الموحد (nudges.ts)
// فيأخذ حده المشترك وسجله. هنا المنطق الخالص وحده: النصوص والحدود والتحقق، ليُختبر بلا قاعدة
// ════════════════════════════════════════════════════════════════

import { countedItems } from './optional.js';

/** الحد لكل خبير ولكل مشارك في يوم: ثلاث رسائل وثلاثة اقتراحات جلسة. يُعد من سجل التدقيق نفسه، فلا جدول جديد */
export const CONTACT_LIMITS = { message: 3, session: 3 };
export const CONTACT_WINDOW_MS = 24 * 3600e3;
export const CONTACT_ACTIONS = { message: 'expert.contact-message', session: 'expert.contact-session' };
// ما لم يُرسل يُلغى بسطر ثانٍ في السجل (audit-claim.ts)، فلا يُحسب من الحد
export const CONTACT_FAILED_ACTIONS = { message: 'expert.contact-message-failed', session: 'expert.contact-session-failed' };
export const MESSAGE_MIN = 10, MESSAGE_MAX = 1500, NOTE_MAX = 500;
export const SESSION_MAX_DAYS = 90;

import { STOP_AR } from './mail-delivery.js';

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
  // أوقف المشارك بريد «الخبراء» من تفضيلاته: لا يُقال «أُرسل إلى بريده»
  muted: 'أوقف المشارك هذا البريد، فوصله إشعار في المنصة وحده. أبلغه بنفسك.',
  // بعد اقتراح الجلسة: ما حدث فعلًا، أسُجّلت في «الجلسات والحضور» أم أُرسلت بالبريد وحده
  sessionHint: 'بالموعد تُسجَّل الجلسة في «الجلسات والحضور» إن كنت توجّهه وكانت له جلسة توجيه مطلوبة مفتوحة، واقتراح موعد آخر ينقلها إليه. ولإلغائها راسل فريق البرنامج. وبالرابط وحده لا تُسجَّل.',
  linkOnly: 'أُرسل الرابط إلى بريده، ولم تُسجَّل جلسة في «الجلسات والحضور». حين تتفقان على الموعد أرسله من «اقترح جلسة» لتُسجَّل وتُحسب ساعاتها.',
  noItem: 'أُرسل الموعد إلى بريده، ولم تُسجَّل الجلسة في «الجلسات والحضور» لأنه لا جلسة توجيه مطلوبة مفتوحة له الآن. راسل فريق البرنامج إن أردت أن تُسجَّل وتُحسب ساعاتها.',
  role: 'أُرسل الموعد إلى بريده، ولم تُسجَّل الجلسة في «الجلسات والحضور» لأن دورك معه التقييم لا التوجيه.',
  outside: 'أُرسل الموعد إلى بريده، ولم تُسجَّل الجلسة في «الجلسات والحضور» لأن المشارك خارج البرنامج الآن.',
  demo: 'لم تُسجَّل الجلسة لأنه حساب عرض.',
  busy: 'أُرسل الموعد إلى بريده، ولم تُسجَّل الجلسة في «الجلسات والحضور» لأن له جلسة محجوزة لم تُعقد بعد. راسل فريق البرنامج إن أردت تغيير موعدها.',
  full: 'أُرسل الموعد إلى بريده، ولم تُسجَّل الجلسة في «الجلسات والحضور» لأن كل جلساته في هذا البند محجوزة أو منعقدة. أكّد حضور ما انعقد منها، أو راسل فريق البرنامج لإضافة جلسة.',
  unread: 'أُرسل الموعد إلى بريده، ولم تُسجَّل الجلسة في «الجلسات والحضور» لتعذّر قراءة رحلته الآن. أعد إرسال الموعد بعد قليل لتُسجَّل.',
  raced: 'تغيّرت جلسات هذا المشارك للتو. حدّث الصفحة وأعد المحاولة',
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

/** رابط غرفة عند مزود اجتماعات معروف @param {string|null|undefined} url */
export const isMeetingLink = (url) => /(^|\.)(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com)$/i.test(linkHost(url));
const BOOKING_HOST = /(^|\.)(cal\.com|cal\.eu|calendly\.com|calendar\.app\.google|calendar\.google\.com|outlook\.office\.com|outlook\.office365\.com|bookings\.cloud\.microsoft|tidycal\.com|savvycal\.com|zcal\.co|meetings\.hubspot\.com)$/i;
/** رابط أُرسل مع موعد: رابط الجلسة نفسها، إلا رابط منصة حجز معروفة أو نطاق حجز البند في البرنامج (bookingUrl)
 * @param {string|null|undefined} url @param {string|null} [bookingUrl] */
export const isRoomLink = (url, bookingUrl = null) => {
  const host = linkHost(url);
  return !!host && (isMeetingLink(url) || (!BOOKING_HOST.test(host) && host !== linkHost(bookingUrl)));
};

/** أين تُسجَّل الجلسة المقترحة: أول بند توجيه إلزامي مفتوح في رحلته فيه متسع ولا جلسة قادمة له، والخدمة بعد المراحل.
 * وإلا فالسبب: none لا بند مفتوح، وbusy له جلسة قادمة، وfull لا متسع @param {any[]} journey
 * @returns {{ item: any, why: null } | { item: null, why: 'none'|'busy'|'full' }} */
export function sessionSlot(journey) {
  const open = (journey || []).filter((s) => s.status === 'active').sort((a, b) => Number(a.lane === 'service') - Number(b.lane === 'service'));
  const items = open.flatMap((s) => countedItems(s.items).filter((i) => i.kind === 'coaching' && i.status !== 'done' && i.activity?.type === 'coaching'));
  // optional-exempt: البنود بعد countedItems، والسؤال أيها يستقبل الجلسة لا عدّ تقدم
  if (!items.length) return { item: null, why: 'none' };
  const ahead = (i) => (i.activity.sessions || []).some((x) => ['booked', 'requested'].includes(x.status) && !x.awaiting);
  const item = items.find((i) => i.activity.can_book && !ahead(i));
  return item ? { item, why: null } : { item: null, why: items.some(ahead) ? 'busy' : 'full' };
}

const SAVED_AR = { created: 'سُجّلت الجلسة في «الجلسات والحضور»', moved: 'نُقلت جلستكما إلى الموعد الجديد في «الجلسات والحضور»', same: 'جلستكما مسجلة في هذا الموعد' };
const MAILED_AR = { sent: 'وأُرسل موعدها وملف التقويم إلى بريده.', queued: 'وبريد موعدها ينتظر في طابور الإرسال.', failed: 'وتعذّر إرسال البريد، فراسله بموعدها.', muted: 'وأوقف المشارك هذا البريد، فوصله إشعار في المنصة وحده. أبلغه بموعدها بنفسك.',
  bounced: 'وبريده لا يستقبل، فوصله إشعار في المنصة وحده. أبلغه بموعدها بنفسك.', capped: 'وبلغ حد رسائله اليوم، فوصله إشعار في المنصة وحده. أبلغه بموعدها بنفسك.' };
// ما وصل المشارك في المنصة وحدها ولماذا: كتمه، أو بريده مرتد، أو بلغ سقف يومه (mail-delivery.js)
/** @param {unknown} r نتيجة sendMail @returns {'muted'|'bounced'|'capped'|null} */
export const platformOnly = (r) => (r === 'muted' || r === 'bounced' || r === 'capped' ? r : null);
const ONLY_AR = { muted: CONTACT_AR.muted, ...STOP_AR };
/** @param {unknown} r */
export const messagedAr = (r) => { const w = platformOnly(r); return w ? ONLY_AR[w] : CONTACT_AR.sent; };
/** ما يُقال حين لا تُسجَّل الجلسة: السبب كما هو، ولا يُقال «أُرسل إلى بريده» لمن أوقف البريد
 * @param {'linkOnly'|'noItem'|'role'|'outside'|'demo'|'busy'|'full'|'unread'} why @param {boolean|'muted'|'bounced'|'capped'|null} [muted] */
export const unsavedAr = (why, muted = false) => (muted ? CONTACT_AR[why].replace(/^أُرسل (الموعد|الرابط) إلى بريده، و(.*)$/s, `$2 ${ONLY_AR[muted === true ? 'muted' : muted]}`) : CONTACT_AR[why]);
/** ما يُقال للخبير بعد تسجيل الجلسة @param {'created'|'moved'|'same'} did @param {'sent'|'queued'|'failed'|'muted'|'bounced'|'capped'} mail */
export const recordedAr = (did, mail) => `${SAVED_AR[did]}، ${MAILED_AR[mail]}`;

export const messageSubject = (expertName) => `رسالة من ${expertName} في برنامج القادة`;
export const sessionSubject = (expertName) => `${expertName} يقترح عليك جلسة`;

export const sessionMovedSubject = (expertName) => `تغيّر موعد جلستك مع ${expertName}`;

/** نطاق رابط الحجز يُعرض نصًا في البريد */
export const linkHost = (url) => { try { return new URL(url).host; } catch { return ''; } };
