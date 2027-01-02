// ════════════════════════════════════════════════════════════════
// نص تنبيه العطل كما يصل المالك: عنوان عربي، وما الذي يفعله، ومكان الإصلاح (تنبيهات الأعطال، الدفعة الثانية، 2026-12-28)
// ════════════════════════════════════════════════════════════════
// مصدر واحد لكل القنوات: البريد (leaders-api/core.ts alertMail) وسلاك (slack.ts alertLine) والرابط (mail.ts alertWebhook) وقائمة
// «تنبيهات لم تصلك» في صحة المنصة. العنوان والشاشة من فهرس الأحداث (notify-routing.js) وحده، وهنا خطوة الإصلاح وأسماء
// الحقول. منطق خالص بلا قاعدة. الطمس على من ينشر خارج البريد (slack.ts maskAlertDetail) قبل أن يستدعي alertFacts.
// نوع يُضاف بلا خطوة إصلاح هنا يُسقط اختبار الفهرس (alert_copy_test.ts).
import { eventOf } from './notify-routing.js';
import { SITES } from './sites.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALLBACK_SCREEN = '#/leaders/health';

// ماذا يفعل قارئ التنبيه. جملة أو جملتان، بلا اسم حقل تقني إلا سرًّا يُضبط باسمه
export const ALERT_FIX = {
  // المال
  payment_mismatch: 'راجع العملية: ما دُفع لا يطابق المطلوب، أو سعر المنتج في بوابة الدفع لا يطابق سعره هنا.',
  payment_unmatched: 'وصل استرداد لا نعرف صاحبه. ابحث برقم الطلب في Creem، ثم عن صاحبه في المدفوعات.',
  'creem-webhook': 'قد تكون عملية دفع وصلت ولم تُسجَّل. قارن آخر العمليات في Creem بما في المدفوعات، وطابق سر الإشعارات بينهما.',
  agent_spend_cap: 'توقف مساعد الموقع عن الرد حتى الغد. لعودته الآن ارفع LEADERS_AGENT_DAILY_CAP_CENTS في أسرار دوال Supabase.',
  agent_spend_80: 'لا شيء عاجل. إن تكرر كل يوم فراجع المحادثات، أو ارفع سقفه.',
  agent_ledger_error: 'توقف مساعد الموقع عن الرد لأن إنفاقه لا يُسجَّل. تحقق من حال قاعدة البيانات في Supabase.',
  // البريد
  mail_failed: 'لم يقبل مزود البريد رسالة. افتح صحة البريد: إن بقيت حمراء فراجع حساب Resend.',
  mail_unconfigured: 'لا يخرج أي بريد، ومنه رموز الدخول. اضبط RESEND_API_KEY في أسرار دوال Supabase.',
  mail_cap: 'بلغ البريد حد اليوم، فقد لا تصل رموز الدخول. يتجدد الحد 3:00 صباحًا بتوقيت الرياض، أو ارفع LEADERS_MAIL_DAILY_CAP في أسرار دوال Supabase بعد التأكد من خطة Resend.',
  mail_rejected: 'رفض Resend عنوان المرسل. تحقق من توثيق النطاق في حسابك هناك.',
  mail_counter_unavailable: 'الرموز تخرج، وبقية البريد متوقفة حتى تُقرأ أعداد اليوم. إن بقي ساعة فراجع قاعدة البيانات.',
  mail_quota_70: 'لا شيء عاجل. ما يزيد على حد اليوم يخرج غدًا، والرموز لها حصتها.',
  mail_queue_stuck: 'رسائل لم تخرج رغم توفر الحصة. افتح البريد واقرأ سبب كل رسالة.',
  mail_queue_carryover: 'لا يلزمك شيء: تخرج وحدها حين يتجدد حد اليوم.',
  // المنصة
  internal: 'لا يُصلح من شاشة الإدارة. أرسل رقم المرجع أدناه لمن يطوّر المنصة، فبه يُعرف السبب.',
  client_boot_failures: 'لم تفتح المنصة عند أجهزة كثيرة في دقائق. افتح موقع المشارك بنفسك، ثم فحوص المنصة.',
  audit_failed: 'العمليات تفشل حتى يعود سجل التدقيق. تحقق من حال قاعدة البيانات في Supabase.',
  captcha_unconfigured: 'الدخول برمز البريد متوقف. اضبط مفتاحي Turnstile في أسرار دوال Supabase.',
  edge_cap: 'زيارات كثيرة في دقيقة واحدة، فلم يُعد بعضها. لا أثر على المستخدمين.',
  edge_cap_day: 'توقف عد الزيارات إلى الغد. لا أثر على المستخدمين.',
  'leaders-hooks': 'قد لا يصل حجز جلسة أو حال تسليم البريد. راجع الإشعارات الفاشلة في منصة الحجز أو Resend.',
  alert_test: 'هذه تجربة من لوحة الإدارة لا عطل. وصولها يعني أن القناة تعمل.',
  alerts_missed: 'تعذر إرسالها حين وقعت. اضغط أي تنبيه لتفتح مكان إصلاحه. الأوقات بتوقيت الرياض.',
  // الشهادات والتقييم الختامي
  cert_key_missing: 'لا تصدر أي شهادة حتى يُضبط LEADERS_CERT_SIGNING_KEY في أسرار دوال Supabase.',
  certificate_issue: 'النجاح مسجل والشهادة لم تصدر. أصدرها من صفحة الشهادات، من «لم تصدر شهاداتهم».',
  final_sign_mail: 'لم يصل الموقّعَ بريدُ طلب التوقيع. ذكّره بنفسك، والتوقيع مفتوح في صفحته.',
  final_sign_mail_log: 'توقف تذكير الموقّعين هذه الساعة ويُعاد وحده. إن تكرر فراجع من ينتظر التوقيع.',
  decision_log: 'القرار محفوظ، ونسخته في سجل القرارات لم تُكتب. راجع التقييم الختامي للمشارك.',
  pass_floor_null: 'للمشارك درجة بلا مستويات كاملة، فلا يُحكم بحد المعايير. أكمل مستويات تقييمه الختامي.',
  // المبادرات
  capstone_no_reviewer: 'عيّن مستشارًا لهذا المشارك، فالوثيقة تنتظر ولا يعلم بها أحد.',
  card_no_reviewer: 'عيّن مستشارًا لهذا المشارك، فالبطاقة تنتظر ولا يعلم بها أحد.',
  // الحجوزات والمقاعد
  booking_not_eligible: 'ألغِ هذا الموعد من منصة الحجز وتقويم الموجّه: لم يُسجَّل في البرنامج.',
  booking_over_max: 'سُجّل الحجز كما هو رغم تجاوز الحد. أبقه، أو ألغه من منصة الحجز.',
  seat_check_unavailable: 'لم يُثبَّت مقعد المشارك على حساب جهته، فقد يُطلب منه الدفع. راجع مقاعد الجهة ثم حق المشارك.',
  // الحذف
  erase_request: 'افتح الطلب من ملف المشارك وقرر قبل المهلة.',
  erase_reminder: 'افتح الطلب من ملف المشارك وقرر قبل المهلة.',
  erase_files_failed: 'حُذف الحساب وبقيت ملفاته. احذف المجلد المذكور من Storage في Supabase.',
  erase_close_failed: 'حُذف الحساب وبقي الطلب مفتوحًا. أغلقه برقمه.',
  erase_audit_failed: 'حُذف الحساب ولم يُكتب ذلك في السجل. احتفظ بهذا التنبيه إثباتًا.',
  // المساعد
  agent_model_unknown: 'المساعد متوقف. اضبط LEADERS_AGENT_MODEL على نموذج معروف في أسرار دوال Supabase.',
  agent_model_config: 'المساعد لا يرد. راجع مفتاحه ونموذجه.',
  agent_eval_stale: 'توقف مساعد الموقع لأن إعداده تغيّر بعد آخر تقييم. أعد التقييم ليعود.',
  agent_enabled: 'إن لم يكن هذا منك فأوقفه وغيّر مفتاحه.',
  agent_disabled: 'إن لم يكن هذا منك فراجع حسابات الإدارة.',
  agent_key_changed: 'إن لم يكن هذا منك فأوقف المساعد وراجع حسابات الإدارة.',
  agent_key_reverted: 'إن لم يكن هذا منك فأوقف المساعد وراجع حسابات الإدارة.',
};

// حين تختلف الخطوة بحال التنبيه نفسه: مراجع لم يصله البريد غير مشارك بلا مستشار، وخطأ بلا رقم مرجع لا يُطلب رقمه
const REASON_AR = { send_failed: 'تعذر إرسال البريد إلى المستشار', advisor_unknown: 'تعذرت معرفة المستشار', no_recipient: 'لا بريد يُرسل إليه' };
const NO_REVIEWER = ['capstone_no_reviewer', 'card_no_reviewer'];
function fixOf(kind, d) {
  const k = kindOf(kind);
  if (k === 'internal' && !d?.ref) return 'لا يُصلح من شاشة الإدارة. أرسل هذا التنبيه كما هو لمن يطوّر المنصة.';
  if (NO_REVIEWER.includes(k) && ['send_failed', 'advisor_unknown'].includes(d?.reason)) return 'لم يصل المستشارَ إشعارٌ بما ينتظره. افتح الملف واعرف مستشاره، ثم أبلغه بنفسك.';
  if (NO_REVIEWER.includes(k) && d?.reason === 'no_recipient') return 'عيّن مستشارًا لهذا المشارك، أو أكمل بريد مستشاره، فلا يعلم أحد بما ينتظر.';
  return ALERT_FIX[k];
}

// زر مكان الإصلاح باسم الشاشة التي يفتحها، من بداية رابطها (الأدق أولًا)
const BUTTONS = [
  ['#/leaders/participants/', 'افتح ملف المشارك'], ['#/leaders/payments/', 'افتح العملية'], ['#/leaders/payments', 'افتح المدفوعات'],
  ['#/leaders/mailcenter', 'افتح صحة البريد'], ['#/leaders/capstones', 'افتح وثائق المبادرات'], ['#/leaders/certs', 'افتح الشهادات'],
  ['#/leaders/ai', 'افتح المساعد'], ['#/leaders/activities', 'افتح الجلسات'], ['#/leaders/health', 'افتح صحة المنصة'], ['#/visits', 'افتح زيارات الموقع'],
];
const buttonOf = (screen) => BUTTONS.find(([p]) => screen.startsWith(p))?.[1] || 'افتح لوحة الإدارة';

// أسماء الحقول. ما ليس هنا يظهر باسمه كما هو، فلا يضيع تفصيل
const FIELD_AR = {
  ref: 'رقم المرجع', message: 'السبب', error: 'السبب', action: 'أثناء', at: 'الوقت', day: 'اليوم', note: 'ملاحظة', reason: 'السبب', issues: 'ما لا يطابق',
  participant: 'المشارك', participant_id: 'المشارك', payment: 'العملية', item: 'البند', product: 'المنتج', event: 'الإشعار', type: 'نوع الإشعار', refs: 'أرقام العملية',
  org: 'الجهة', booking: 'رقم الحجز', previous: 'الحجز السابق', starts_at: 'الموعد', provider: 'المصدر', requirement: 'المتطلب', count: 'العدد', max: 'الحد',
  sent: 'أُرسل اليوم', cap: 'حد اليوم', waiting: 'تنتظر', messages: 'الرسائل', oldest_hours: 'أقدمها بالساعات', waiting_over_hours: 'تنتظر أكثر من ساعات', expected_clear_day: 'تخرج كلها يوم',
  spent_usd: 'أُنفق بالدولار', cap_usd: 'السقف بالدولار', model: 'النموذج', by: 'من', method: 'طريقة الدخول', devices: 'الأجهزة', events: 'المحاولات', window_min: 'خلال دقائق',
  day_count: 'زيارات اليوم', day_cap: 'حد اليوم', over_cap_last_hour: 'لم تُعد في آخر ساعة', files: 'الملفات', folder: 'المجلد', request: 'رقم الطلب', request_open: 'الطلب',
  seat: 'المقعد', reminder: 'تذكير', status: 'رد المزود', kind: 'النوع', kinds: 'الأنواع', from: 'المرسل', days_left: 'الأيام الباقية', due_at: 'المهلة',
};
// ما يفيد المطوّر وحده: سطر واحد صغير في آخر الرسالة، لا صفوف بين ما يقرؤه المالك
const TECH_KEYS = ['fn', 'build', 'builds', 'code', 'source', 'key_source', 'fingerprint', 'paths', 'url'];

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
export const riyadhTime = (iso) => (Number.isFinite(Date.parse(iso)) ? `${new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 16).replace('T', ' ')} بتوقيت الرياض` : String(iso ?? ''));
function valueAr(v) {
  if (v === true) return 'نعم';
  if (v === false) return 'لا';
  if (Array.isArray(v)) return v.map(valueAr).join('، ');
  if (v && typeof v === 'object') return Object.entries(v).filter(([, x]) => x != null && x !== '').map(([k, x]) => `${k}: ${valueAr(x)}`).join('، ');
  const s = String(v ?? '');
  return ISO.test(s) ? riyadhTime(s) : REASON_AR[s] || s;
}

export const kindOf = (kind) => String(kind ?? '').split(':')[0];
export const alertTitle = (kind) => eventOf(kind).label;

// مكان الإصلاح: صفحة العملية أو ملف المشارك حين يُعرف رقمه، وإلا شاشة الحدث، وإلا صحة المنصة. حساب حُذف لا يُفتح ملفه
const PERSON_KINDS = ['final_sign_mail', 'decision_log', 'pass_floor_null', 'card_no_reviewer', 'capstone_no_reviewer', 'booking_not_eligible', 'booking_over_max', 'seat_check_unavailable', 'erase_request', 'erase_reminder'];
export function alertScreen(kind, detail = {}) {
  const k = kindOf(kind);
  const d = detail || {};
  const person = d.participant ?? d.participant_id;
  if (PERSON_KINDS.includes(k) && UUID.test(String(person ?? ''))) return `#/leaders/participants/${person}${k.startsWith('erase_re') ? '?erasure=open' : ''}`;
  if (k === 'payment_mismatch' && UUID.test(String(d.payment ?? ''))) return `#/leaders/payments/${d.payment}`;
  return eventOf(kind).screen || FALLBACK_SCREEN;
}

/**
 * @param {string} kind @param {Record<string, any>} [detail]
 * @returns {{ title: string, fix: string, screen: string, href: string, button: string }}
 */
export function alertCopy(kind, detail = {}) {
  const screen = alertScreen(kind, detail);
  return {
    title: alertTitle(kind),
    fix: fixOf(kind, detail) || 'افتح صحة المنصة وراجع فحوصها. إن لم يظهر فيها شيء فأرسل هذا التنبيه لمن يطوّر المنصة.',
    screen, href: `${SITES.admin}/${screen}`,
    button: buttonOf(screen),
  };
}

/**
 * صفوف التفاصيل بأسماء عربية، وما للمطوّر وحده في سطر tech.
 * @param {string} kind @param {Record<string, any>} [detail]
 * @returns {{ rows: [string, string][], tech: string }}
 */
export function alertFacts(kind, detail = {}) {
  // خطوة الإصلاح في الحجوزات تصل في action أيضًا: لا تُكتب مرتين
  const skip = kindOf(kind).startsWith('booking_') ? ['action'] : [];
  // رقم الملف أو العملية في رابط الزر، فلا يُعاد صفًا
  const at = alertScreen(kind, detail);
  const all = Object.entries(detail || {}).filter(([k, v]) => !skip.includes(k) && v !== null && v !== undefined && v !== '' && !(UUID.test(String(v)) && at.includes(String(v))));
  const known = (k) => (Object.hasOwn(FIELD_AR, k) ? FIELD_AR[k] : k);
  return {
    rows: all.filter(([k]) => !TECH_KEYS.includes(k)).map(([k, v]) => [known(k), valueAr(v)]),
    tech: [kindOf(kind), ...all.filter(([k]) => TECH_KEYS.includes(k)).map(([k, v]) => `${k}=${valueAr(v)}`)].join(' '),
  };
}

// نص القناة (سلاك والرابط): العنوان، ثم ماذا يفعل، ثم مكان الإصلاح، ثم التفاصيل. التفاصيل آخرها فلا يقتطع الحد غيرها
/** @param {string} kind @param {Record<string, any>} shown التفاصيل بعد طمسها @param {{ title?: (t: string) => string }} [as] @param {Record<string, any>} [raw] التفاصيل قبل الطمس، للرابط وحده */
export function alertText(kind, shown, { title = (t) => t } = {}, raw = shown) {
  const c = alertCopy(kind, raw);
  const list = missedList(raw);
  const f = alertFacts(kind, list.length ? {} : shown);
  return [title(c.title), c.fix, `${c.button}: ${c.href}`, ...list.map((x) => `• ${x.text}، ${x.time}: ${SITES.admin}/${x.screen}`), ...(list.length && raw.more ? [moreAr(raw.more)] : []), ...f.rows.map(([k, v]) => `${k}: ${v}`), f.tech].join('\n');
}

// ── تنبيهات لم تصل أي قناة ──
export const moreAr = (n) => (n === 1 ? 'ومعها تنبيه آخر يصلك في الساعة التالية.' : `ومعها تنبيهات أخرى عددها ${n}، تصلك في الساعة التالية.`);
// ما تحمله رسالة التجميع (detail.list) جاهزًا للعرض في البريد وسلاك. عناوينها وروابطها من الفهرس، فلا شيء فيها يُطمس
/** @param {any} detail @returns {{ text: string, time: string, screen: string }[]} */
export const missedList = (detail) => (Array.isArray(detail?.list) ? detail.list.map((x) => ({ text: String(x.title), time: riyadhTime(x.since).replace(' بتوقيت الرياض', ''), screen: String(x.screen) })) : []);
// سطر في سجل التدقيق لكل تنبيه أُريد إرساله ولم يصل (مرة كل LOST_GAP_MS للنوع والمكان ما دام باقيًا)، وسطر حين تُجمع
// وتصل: after.done ما شملته الرسالة وحده، { مفتاح السطر: وقت آخر وقوع فيه }، فما لم تتسع له يبقى للساعة التالية
export const LOST_ACTION = 'system.alert-lost';
export const RESENT_ACTION = 'system.alert-resent';
export const LOST_DAYS = 7;
export const LOST_LIMIT = 1000;
export const LOST_GAP_MS = 6 * 36e5;
// ما يعيده صاحبه كل ساعة حتى يصل، أو له بريده الأمني، أو تجربة تعرض نتيجتها في الشاشة: لا يُسجَّل مفقودًا
export const SELF_RETRY = ['mail_queue_stuck', 'erase_reminder', 'alerts_missed', 'alert_test', 'agent_key_changed', 'agent_key_reverted'];
export const lostKey = (x) => `${x.kind} ${x.screen}`;

/**
 * ما لم يصل بعد، سطر لكل نوع ومكان (كل مشارك أو عملية بصفحتها)، الأحرج ثم الأحدث أولًا. since أول وقوع، وat آخره.
 * وحوادث مختلفة في المكان نفسه (استردادان بلا مشارك) سطر بعددها، والحادث نفسه إن تكرر واحد.
 * @param {{ action: string, entity_id: string | null, after?: any, created_at: string }[]} rows أسطر الفعلين في المدة
 * @returns {{ kind: string, title: string, since: string, at: string, critical: boolean, screen: string, button: string, fix: string }[]}
 */
export function lostAlerts(rows) {
  const t = (iso) => Date.parse(iso);
  const done = new Map();
  for (const r of rows || []) {
    if (r.action !== RESENT_ACTION) continue;
    for (const [k, at] of Object.entries(r.after?.done || {})) if (!(done.get(k) >= t(at))) done.set(k, t(at));
  }
  const by = new Map();
  for (const r of rows || []) {
    if (r.action !== LOST_ACTION) continue;
    const kind = kindOf(r.entity_id);
    const screen = String(r.after?.screen || alertScreen(kind));
    const key = lostKey({ kind, screen });
    const at = String(r.created_at);
    if (done.get(key) >= t(at)) continue;
    const cur = by.get(key);
    if (cur) { cur.ids.add(r.entity_id); if (t(at) > t(cur.at)) cur.at = at; if (t(at) < t(cur.since)) cur.since = at; continue; }
    by.set(key, { kind, title: alertTitle(kind), since: at, at, critical: eventOf(kind).tier === 'critical', screen, button: buttonOf(screen), fix: alertCopy(kind).fix, ids: new Set([r.entity_id]) });
  }
  return [...by.values()].sort((a, b) => Number(b.critical) - Number(a.critical) || t(b.at) - t(a.at))
    .map(({ ids, ...x }) => (ids.size > 1 ? { ...x, title: `${x.title} (عددها ${ids.size})` } : x));
}
