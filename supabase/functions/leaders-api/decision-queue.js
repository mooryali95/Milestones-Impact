// ════════════════════════════════════════════════════════════════
// البريد المجمّع لما ينتظر القرار (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة أ): المنطق الصافي
// ════════════════════════════════════════════════════════════════
// المصدر الواحد صندوق «ينتظرك» عند الخبير (participant_notifications بمهلة action_until)، والبريد مشتق منه بالعدد:
// العنصر يُكتب في الصندوق كما كان، ويُمسك بريده الفوري (mail_held_at) لمن فُعّل له الطابور وتفضيله «مجمّع» أو «مرة يوميًا»،
// ثم يخرج بريد واحد بعدد ما ينتظر. «فوري لكل عنصر» يبقى خيارًا يعيد السلوك السابق كما هو (القوالب والمسار نفسهما).
// هنا ما لا يحتاج قاعدة (vitest وDeno): التفضيلات وافتراضياتها، وأي مرجع يدخل الطابور، وحكم الإرسال في لحظة بعينها
// (النافذة، ونافذة البطاقة القصيرة، والسقف اليومي، وساعات الهدوء)، ونص البريد. القراءة والكتابة في decision-queue.ts.

import { countAr } from './labels.js';

// ── التفضيلات ──
// mode: مجمّع (الافتراضي) أو فوري لكل عنصر أو مرة يوميًا. لا «مطفأ»: ما ينتظر القرار لا يُكتم كليًا (قرار المالك)
export const DQ_MODES = Object.freeze(['grouped', 'instant', 'daily']);
export const DQ_MODE_AR = Object.freeze({ grouped: 'مجمّع', instant: 'فوري لكل عنصر', daily: 'مرة يوميًا' });
// ملخص «للاطلاع» (ملخص النماذج اليومي، model-digest.ts): يومي أو أسبوعي أو مطفأ، ويُطبَّق لمن فُعّل له الطابور (المرحلة ب)
export const DQ_DIGESTS = Object.freeze(['daily', 'weekly', 'off']);
export const DQ_DIGEST_AR = Object.freeze({ daily: 'يومي', weekly: 'أسبوعي', off: 'لا يصلني' });

// افتراضيات المالك المعتمدة، ومصدرها للدوال مجموعة decision_queue في settings.js (تحررها الإدارة من «التوجيه»)
export const DQ_DEFAULTS = Object.freeze({
  enabled: false, experts: Object.freeze([]), default_mode: 'grouped',
  window_hours: 3, card_window_hours: 1, daily_cap: 3, quiet_from: 22, quiet_to: 7,
  // بريد الإدارة عن المبادرة (بلا مستشار، والمعلّقة بعد انتهاء الدفعة) يمر بـ«التوجيه» بدل البريد المباشر (المرحلة ب)
  admin_route: false,
});
// مرة يوميًا: أول دورة بعد الثامنة صباحًا بالرياض، مع ملخص «للاطلاع»، وخارج ساعات الهدوء
export const DQ_DAILY_HOUR = 8;
// المهمة الساعية في الدقيقة 17: العنصر يستحق حين يبلغ عمره النافذة إلا نصف ساعة، فيخرج في الدورة الأقرب إلى موعده لا بعده
// بساعة. والفاصل بين رسالتين النافذة إلا عشر دقائق (تفاوت بدء الدورة بين ساعة وأخرى)، فلا يقصر عنها فعلًا
export const DQ_AGE_GRACE_MIN = 30;
export const DQ_GAP_GRACE_MIN = 10;

const hourOk = (v) => Number.isInteger(v) && v >= 0 && v <= 23;
// تفضيل الخبير كما يُحفظ (participant_mail_prefs.delivery): ما صحّ من الحقول وحده، وما غاب يبقى لافتراضي الإدارة.
// { ok, value } أو { ok: false, error }
/** @param {any} input @returns {{ ok: true, value: Record<string, any>, error?: undefined } | { ok: false, error: string, value?: undefined }} */
export function cleanDelivery(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'اختيار غير صالح' };
  const out = {};
  if (input.mode !== undefined) {
    if (!DQ_MODES.includes(input.mode)) return { ok: false, error: 'طريقة وصول غير معروفة' };
    out.mode = input.mode;
  }
  if (input.digest !== undefined) {
    if (!DQ_DIGESTS.includes(input.digest)) return { ok: false, error: 'اختيار الملخص غير معروف' };
    out.digest = input.digest;
  }
  for (const k of ['quiet_from', 'quiet_to']) {
    if (input[k] === undefined) continue;
    const n = typeof input[k] === 'string' && input[k].trim() !== '' ? Number(input[k]) : input[k];
    if (!hourOk(n)) return { ok: false, error: 'ساعة بين 0 و23' };
    out[k] = n;
  }
  return { ok: true, value: out };
}

// إعداد الإدارة بعد الدمج فوق الافتراضي (القيمة المحلولة من app_settings، أو لا شيء قبل حفظها)
export const dqSettings = (s) => ({ ...DQ_DEFAULTS, ...(s && typeof s === 'object' ? s : {}) });

// التفضيل الفعلي للخبير: ما حفظه فوق افتراضي الإدارة. القيمة التالفة في المخزن تُهمل حقلًا حقلًا
export function resolveDelivery(saved, settings) {
  const s = dqSettings(settings);
  const c = saved && typeof saved === 'object' ? cleanDelivery(Object.fromEntries(Object.entries(saved).filter(([k, v]) => cleanDelivery({ [k]: v }).ok))) : { ok: true, value: {} };
  const v = c.ok ? c.value : {};
  return {
    mode: v.mode ?? (DQ_MODES.includes(s.default_mode) ? s.default_mode : 'grouped'),
    quiet_from: v.quiet_from ?? s.quiet_from,
    quiet_to: v.quiet_to ?? s.quiet_to,
    digest: v.digest ?? 'daily',
  };
}

// الطابور مفعّل لهذا الخبير: المفتاح العام، أو الخبير في قائمة التجربة (المالك أولًا). مطفأ افتراضيًا للجميع
export const queueOn = (settings, expertId) => {
  const s = dqSettings(settings);
  return s.enabled === true || (Array.isArray(s.experts) && !!expertId && s.experts.includes(String(expertId)));
};

// ── ما يدخل الطابور ──
// مراجع «ينتظرك» التي يُجمع بريدها، ولكل منها اسمه بالعدد. عرض الخدمة (offer:) خارجه: مهلته ساعات ورابطه رمز لمرة واحدة
// لا يُحفظ إلا في بريده، فيبقى فوريًا كما كان. وما لا يُعرف مرجعه فوري كذلك، فلا يُمسك بريد لم يُصمَّم له
export const DQ_KINDS = Object.freeze({
  card: { prefix: 'model:', label: 'بطاقات المبادرة' },
  capstone: { prefix: 'capstone:', label: 'وثائق المبادرة' },
  peer: { prefix: 'peer:', label: 'طلبات التوجيه' },
  f360: { prefix: 'f360:', label: 'قوائم المقيّمين' },
  rater: { prefix: 'rater-confirm:', label: 'تأكيد المقيّمين' },
  // إسناد لجنة التحكيم (panel-notes.ts hold): يُمسك دائمًا، ويخرج وحده مرة في اليوم (planSend)
  panel: { prefix: 'panel:a:', label: 'مبادرات للتحكيم' },
});
export const DQ_KIND_KEYS = Object.freeze(Object.keys(DQ_KINDS));
export const kindOfRef = (ref) => DQ_KIND_KEYS.find((k) => String(ref || '').startsWith(DQ_KINDS[k].prefix)) || null;
export const isQueueRef = (ref) => !!kindOfRef(ref);
// بطاقة المبادرة تحبس المشارك حتى تُعتمد: تدخل التجميع بنافذة قصيرة
export const isCardRef = (ref) => kindOfRef(ref) === 'card';

// يُمسك البريد الفوري لهذا العنصر؟ الطابور مفعّل للخبير، والمرجع مما يُجمع، وتفضيله غير «فوري لكل عنصر»
export function shouldHold({ settings, expertId, ref, delivery }) {
  if (!queueOn(settings, expertId) || !isQueueRef(ref)) return false;
  return resolveDelivery(delivery, settings).mode !== 'instant';
}

// ── الوقت بالرياض (UTC+3 بلا توقيت صيفي) ──
const RIYADH_MS = 3 * 36e5;
export const riyadhHour = (t) => new Date(t + RIYADH_MS).getUTCHours();
export const riyadhDate = (t) => new Date(t + RIYADH_MS).toISOString().slice(0, 10);
// ساعات الهدوء من from إلى to (تلتف بعد منتصف الليل). from = to: لا ساعات هدوء
export function inQuiet(hour, from, to) {
  if (from === to) return false;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

// ── حكم الإرسال لخبير واحد في لحظة now ──
// pending: العناصر الممسَكة الحية (لم يُنجزها ولم يقرأها) { created_at, ref }. sent: أوقات ما أُرسل له من بريد مجمّع (ms).
// force: إعادة تعيين مستشار، يخرج فيها بريد واحد الآن بلا انتظار النافذة، ويبقى للهدوء والسقف حكمهما، وتنتظر «مرة يوميًا» موعدها.
// يعيد { send, reason } وdue (موعد الاستحقاق ms) حين ينتظر النافذة
/** @param {{ now: number, delivery?: any, settings?: any, pending?: { created_at: string, ref: string | null }[], sent?: number[], force?: boolean }} p
 *  @returns {{ send: boolean, reason: string, due?: number }} */
export function planSend({ now, delivery, settings, pending = [], sent = [], force = false }) {
  const s = dqSettings(settings);
  const d = resolveDelivery(delivery, s);
  if (!pending.length) return { send: false, reason: 'empty' };
  const hour = riyadhHour(now);
  if (inQuiet(hour, d.quiet_from, d.quiet_to)) return { send: false, reason: 'quiet' };
  const today = riyadhDate(now);
  const sentToday = sent.filter((t) => riyadhDate(t) === today).length;
  if (d.mode === 'daily') {
    if (sentToday >= 1) return { send: false, reason: 'cap' };
    return hour >= DQ_DAILY_HOUR ? { send: true, reason: 'daily' } : { send: false, reason: 'daily_wait' };
  }
  if (sentToday >= s.daily_cap) return { send: false, reason: 'cap' };
  if (force) return { send: true, reason: 'reassign' };
  // إسنادات اللجنة وحدها: بريد واحد في اليوم لكل محكّم (بعد الثامنة صباحًا)، ومعها غيرها تخرج بنافذة غيرها
  if (pending.every((i) => kindOfRef(i.ref) === 'panel')) {
    if (sentToday >= 1) return { send: false, reason: 'panel_daily' };
    return hour >= DQ_DAILY_HOUR ? { send: true, reason: 'panel_daily' } : { send: false, reason: 'daily_wait' };
  }
  const card = pending.some((i) => isCardRef(i.ref));
  const win = (card ? s.card_window_hours : s.window_hours) * 36e5;
  const oldest = Math.min(...pending.map((i) => Date.parse(i.created_at)));
  const last = sent.length ? Math.max(...sent) : null;
  if (now - oldest < win - DQ_AGE_GRACE_MIN * 6e4) return { send: false, reason: 'window', due: oldest + win };
  if (last != null && now - last < win - DQ_GAP_GRACE_MIN * 6e4) return { send: false, reason: 'gap', due: last + win };
  return { send: true, reason: card ? 'card' : 'window' };
}

// العنصر أُنجز أو قُرئ قبل الإرسال، أو فاتت مهلته: لا يُذكر في البريد (قرار المالك: لا يُرسل ما فعله الخبير في المنصة)
export const actedOn = (item, now) => !!item.resolved_at || !!item.read_at || (!!item.action_until && Date.parse(item.action_until) <= now);

// عدّ «ينتظرك» بالمصدر الواحد: عنصر واحد لكل مرجع لم يُغلق (oneActionPerRef في messages.ts)، مصنفًا بالنوع.
// ما ليس من أنواع الطابور (عرض الخدمة) يُعدّ في الإجمالي تحت «other»، فالعدد عدد الصندوق كما يراه الخبير
/** @param {any[]} items @returns {{ total: number, by: Record<string, number> }} */
export function countOpen(items = []) {
  const refs = new Map();
  for (const i of items) {
    if (!i?.ref || i.resolved_at || !i.action_until) continue;
    if (!refs.has(i.ref)) refs.set(i.ref, kindOfRef(i.ref) || 'other');
  }
  /** @type {Record<string, number>} */
  const by = {};
  for (const k of refs.values()) by[k] = (by[k] || 0) + 1;
  return { total: refs.size, by };
}

// ── ملخص «للاطلاع» (المرحلة ب) ──
// الأسبوعي يخرج يوم الأحد بالرياض (أول أيام العمل) بما تجمّع منذ ملخصه السابق
export const DQ_WEEKLY_DAY = 0;
export const riyadhWeekday = (t) => new Date(t + RIYADH_MS).getUTCDay();
// حكم ملخص الخبير اليوم: send يخرج، hold ينتظر يومه ويبقى ما فيه فيدخل ملخصه التالي، off لا يصله ويُعلَّم ما فيه فلا يتراكم.
// من لم يُفعَّل له الطابور يومي كما كان، فلا يتغير شيء بالمفتاح المطفأ
/** @returns {'send' | 'hold' | 'off'} */
export function digestDue({ now, delivery, settings, expertId }) {
  if (!queueOn(settings, expertId)) return 'send';
  const d = resolveDelivery(delivery, settings).digest;
  if (d === 'off') return 'off';
  if (d === 'weekly') return riyadhWeekday(now) === DQ_WEEKLY_DAY ? 'send' : 'hold';
  return 'send';
}
// سطر الملخص بعدد ما ينتظر القرار في «ينتظرك» (المصدر الواحد countOpen). صفر: لا سطر
export const pendingLineAr = (total) => (total > 0 ? `وفي «ينتظرك» ${itemsAr(total)} بانتظار قرارك.` : '');

// ── نص البريد (بلا أسماء مشاركين: عدد وحده، حد الخصوصية الأدنى) ──
export const itemsAr = (n) => countAr(n, 'عنصر واحد', 'عنصران', 'عناصر', 'عنصرًا');
export const DQ_MAIL = Object.freeze({
  subject: (total) => `بانتظار قرارك: ${itemsAr(total)}`,
  preheader: 'ما ينتظر قرارك في لوحة الخبير',
  lead: (total) => `في لوحة الخبير ${itemsAr(total)} بانتظار قرارك.`,
  other: 'عناصر أخرى',
  note: 'نجمع ما ينتظر قرارك في رسالة واحدة بدل رسالة لكل عنصر، ولا نرسل شيئًا في ساعات الهدوء. تغيّر ذلك من «الرسائل» في لوحتك.',
  button: 'افتح «ينتظرك»',
  footnote: 'يصلك هذا لأن عملًا في البرنامج ينتظر قرارك بصفتك خبيرًا فيه.',
});
// صفوف البريد [النوع، عدده] بترتيب الأنواع (البطاقة أولًا لأنها تحبس المشارك)، وما سواها سطر أخير
/** @param {Record<string, number>} by @returns {[string, string][]} */
export function mailRowsOf(by = {}) {
  /** @type {[string, string][]} */
  const rows = DQ_KIND_KEYS.filter((k) => by[k]).map((k) => /** @type {[string, string]} */ ([DQ_KINDS[k].label, String(by[k])]));
  if (by.other) rows.push([DQ_MAIL.other, String(by.other)]);
  return rows;
}

// ── تفضيل الخبير في لوحته («الرسائل»، المرحلة ب): النص من هنا وحده، والخيارات وأسماؤها من الخادم (deliveryView) ──
// الأعداد بالعربية من القيم الحية (تحررها الإدارة من «التوجيه»)، فلا يُكتب في نص رقم قد يتغير: ساعة، ساعتين، ثلاث ساعات، 11 ساعة
const FEW_AR = Object.freeze({ 3: 'ثلاث', 4: 'أربع', 5: 'خمس', 6: 'ست', 7: 'سبع', 8: 'ثماني', 9: 'تسع', 10: 'عشر' });
/** @param {number} h */
export const dqHoursAr = (h) => (h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : FEW_AR[h] ? `${FEW_AR[h]} ساعات` : `${h} ساعة`);
/** @param {number} n */
export const dqTimesAr = (n) => (n === 1 ? 'مرة' : n === 2 ? 'مرتين' : FEW_AR[n] ? `${FEW_AR[n]} مرات` : `${n} مرة`);
/** وصف كل طريقة وصول بقيم الإعداد الحية. @param {any} settings @returns {Record<string, string>} */
export function dqModeHints(settings) {
  const s = dqSettings(settings);
  const card = s.card_window_hours < s.window_hours ? '، وبطاقة المبادرة أسرع لأن المشارك ينتظرها' : '';
  return {
    grouped: `رسالة واحدة بعدد ما ينتظر، كل ${dqHoursAr(s.window_hours)} على الأكثر${card}.`,
    instant: 'رسالة لكل عنصر فور وصوله، كما كان.',
    daily: 'رسالة واحدة في الصباح بعدد ما ينتظر.',
  };
}
// بالافتراضيات المعتمدة (للاختبار وما لا يقرأ الإعداد)، والعرض الحي من dqModeHints(الإعداد)
export const DQ_MODE_HINT_AR = Object.freeze(dqModeHints(DQ_DEFAULTS));
/** متى يخرج البريد المجمّع، بقيم الإعداد الحية («رحلة البريد»). @param {any} settings */
export function dqWhenAr(settings) {
  const s = dqSettings(settings);
  const quiet = s.quiet_from === s.quiet_to ? '' : '، ولا شيء في ساعات الهدوء';
  return `بعدد ما ينتظره في «ينتظرك»: كل ${dqHoursAr(s.window_hours)} على الأكثر، و${s.card_window_hours === 1 ? 'ساعة' : `كل ${dqHoursAr(s.card_window_hours)}`} إن انتظرت بطاقة، و${dqTimesAr(s.daily_cap)} في اليوم${quiet}.`;
}
export const DQ_UI = Object.freeze({
  title: 'ما ينتظر قرارك',
  lead: 'يبقى كل ما ينتظر قرارك في «ينتظرك» هنا كما هو، وتختار كيف يصلك بريده. لا يُطفأ كليًا لأن مشاركين ينتظرونه.',
  mode: 'طريقة الوصول',
  quiet: 'ساعات الهدوء',
  quietLead: 'لا نرسل فيها شيئًا، ويخرج ما تجمّع بعدها. بتوقيت الرياض.',
  from: 'من',
  to: 'إلى',
  none: 'بلا ساعات هدوء',
  digest: 'ملخص «للاطلاع»',
  digestLead: 'ملخص ما سُلّم من نماذج لا تحتاج قرارًا، ومعه عدد ما ينتظر قرارك.',
  saved: 'حُفظ اختيارك',
});
