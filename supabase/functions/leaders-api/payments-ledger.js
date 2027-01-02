// ════════════════════════════════════════════════════════════════
// سجل المدفوعات: ما يُستخرج من إشعار Creem، والخط الزمني للعملية، ومفاتيح البريد (منطق خالص بلا قاعدة)
// ════════════════════════════════════════════════════════════════
// السجل هو جدول payments نفسه (المصدر الواحد)، وهذه الحقول أعمدة فيه تُملأ من الإشعار المحفوظ بنصه في payment_events.
// الحقول من حمولة checkout.completed الحقيقية (2026-11-13): object.order.{sub_total, tax_amount, transaction}،
// وobject.customer.{name, country}. ما لا يرسله Creem (رسومه والصافي، وسيلة الدفع، رابط الإيصال) يبقى في لوحته.

const int = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.round(Number(v)) : null);
const str = (v, max = 200) => (v == null || v === '' ? null : String(v).trim().slice(0, max) || null);
const idOf = (v) => (typeof v === 'string' ? v : v?.id) || null;

/** أعمدة السجل من حمولة دفع مؤكد. الغائب null ولا يُخمَّن */
export function ledgerFields(obj) {
  const o = obj || {};
  return {
    subtotal_cents: int(o.order?.sub_total), tax_cents: int(o.order?.tax_amount),
    country: str(o.customer?.country, 8), customer_name: str(o.customer?.name, 120),
    transaction_id: str(idOf(o.order?.transaction), 80),
  };
}
// ── الدفع الزائد: المدفوع قبل الضريبة (order.amount) أعلى من المطلوب. قرار المالك 2026-11-23: يُمنح الحق ويُنبَّه،
// وamount_cents يصير المدفوع الفعلي (الإيراد والاسترداد يقرآنه)، والمطلوب يُحفظ في note بصيغة ثابتة فلا يضيع ──
const OVER_RE = /^overpaid expected=(\d+) paid=(\d+)/;
/** المطلوب والمدفوع حين يزيد المدفوع، وإلا null */
export function overpaidBy(pay, obj) {
  const paid = int(obj?.order?.amount);
  const expected = int(pay?.amount_cents);
  return paid != null && expected != null && paid > expected ? { expected, paid } : null;
}
export const overpaidNote = (o) => `overpaid expected=${o.expected} paid=${o.paid}`;
/** علامة الدفع الزائد من ملاحظة الدفعة: { expected, paid } أو null */
export function overpaidOf(pay) {
  const m = OVER_RE.exec(String(pay?.note || ''));
  return m ? { expected: Number(m[1]), paid: Number(m[2]) } : null;
}
/** ملاحظة آلية لاحقة (استرداد مثلًا) لا تمحو علامة الدفع الزائد */
export function keepOverpaid(prev, next) {
  const m = OVER_RE.exec(String(prev || ''));
  return m ? `${m[0]} · ${next}` : next;
}
// ── الدفعة المعلّقة: وصل المال ولم يطابق المطلوب (payments.ts settle)، والقرار للإدارة: تُقبل فيُفتح الحق، أو تُغلق بلا فتح ──
// العلامة في note، فلا عمود جديد: held حتى يُقرَّر، ثم accepted أو closed ومعها السبب نفسه
export const SETTLEABLE = ['pending', 'expired', 'failed'];
export const HELD_LIKE = 'held:%';
export const heldNote = (issues) => `held: ${issues.join('؛ ')}`.slice(0, 300);
export const isHeld = (p) => SETTLEABLE.includes(p?.status) && String(p?.note || '').startsWith('held:');
export const decidedNote = (note, how) => String(note || '').replace(/^(held|closed):/, `${how}:`);
// المبلغ كما تقرؤه الإدارة: بلا كسور للصحيح، والعملة بكلمتها وصيغة العدد («99 دولارًا»). وما لا كلمة له يبقى برمزه.
// أما money أدناه فللمشارك وبريده بصيغة الفاتورة
const UNIT_AR = { USD: ['دولار', 'دولارات', 'دولارًا'], SAR: ['ريال', 'ريالات', 'ريالًا'], EUR: ['يورو', 'يورو', 'يورو'] };
const numAr = (cents) => (Number(cents) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const coinAr = (code) => (UNIT_AR[code] ? `ال${UNIT_AR[code][0]}` : code);
export function amountAr(cents, code = 'USD') {
  if (cents == null) return '';
  const u = UNIT_AR[code], v = Number(cents) / 100, r = v % 100;
  const unit = !u ? code : !Number.isInteger(v) || r >= 11 ? u[2] : r >= 3 ? u[1] : u[0];
  return unit ? `${numAr(cents)} ${unit}` : numAr(cents);
}
/** سبب التعليق بلغة تُفهم: المبلغان بعملتهما، والمنتج بلا رقمه */
export function heldReasons(note, unit = '') {
  return String(note || '').replace(/^\w+:\s*/, '').split('؛').map((x) => x.trim()).filter(Boolean).map((x) => {
    let m = /^المبلغ (\d+) أقل من (\d+)$/.exec(x);
    if (m) return `المدفوع ${numAr(m[1])} والمطلوب ${amountAr(m[2], unit)}`;
    m = /^العملة (\S+) لا (\S+)$/.exec(x);
    if (m) return `دُفع بعملة ${coinAr(m[1])} والمطلوب ${coinAr(m[2])}`;
    if (/^المنتج /.test(x)) return 'دُفع عن منتج غير المطلوب';
    if (/^الوضع test/.test(x)) return 'عملية تجريبية لا مال فيها';
    if (/^الوضع /.test(x)) return 'دفع حقيقي على عملية تجريبية';
    return { 'بلا مبلغ': 'لم يصل مبلغ الدفع في إشعار Creem', 'بلا عملة': 'لم تصل عملة الدفع في إشعار Creem', 'بلا منتج': 'لم يصل المنتج في إشعار Creem' }[x] || x;
  });
}
/** وصل مالها ولم يُفتح بها شيء: معلّقة، أو أغلقتها الإدارة. amount_cents فيها هو المطلوب لا المدفوع */
export const unopened = (p) => SETTLEABLE.includes(p?.status) && /^(held|closed):/.test(String(p?.note || ''));
/** استُردّت كلها وهي معلّقة أو مغلقة */
export const neverOpened = (p) => p?.status === 'refunded' && /^returned:/.test(String(p?.note || ''));
export const HELD_PAY_AR = 'له عملية دفع وصل مالها وهي معلّقة لقرارك. اقبلها أو أغلقها من المدفوعات قبل الحذف';
/** ما يمنع قبول المعلّقة، ونصه ما يفعله المدير بدل القبول: لا مال فيها، أو مال لا يصح جمعه مع الإيراد (عملة أخرى، أو عملية تجريبية) */
export function acceptBlock(p) {
  if (/الوضع test/.test(p?.note)) return 'عملية تجريبية لا مال فيها، فأغلقها بلا فتح.';
  if (/العملة \S+ لا |الوضع live/.test(p?.note)) return 'لا تُجمع هذه العملية مع الإيراد. إن قبلتها فامنح الحق من ملف المشارك، ثم أغلقها هنا.';
  if (p?.participant_id === null) return 'حساب صاحبها محذوف فلا يُفتح له شيء. استرد المبلغ من Creem، أو أغلقها هنا.';
  return '';
}
/** مال حقيقي وصل على عملية تجريبية */
export const heldLive = (p) => isHeld(p) && /الوضع live/.test(p.note);
/** ملاحظة العملية كما تُعرض: المعلّقة وما قُرِّر فيها بنصها، وما سواها كما كُتب */
export function payNoteAr(note, unit = '') {
  const how = /^(held|accepted|closed|returned):/.exec(String(note || ''))?.[1];
  if (!how) return note || '';
  const why = heldReasons(note, unit).join('، ');
  return { held: `وصل المال ولم يُفتح به شيء: ${why}`, accepted: `قبلتها الإدارة: ${why}`, closed: `أغلقتها الإدارة بلا فتح: ${why}`, returned: `استُردّت ولم يُفتح بها شيء: ${why}` }[how];
}
/** ما دفعه العميل فعلًا من حمولة checkout.completed: order.amount_paid (شامل الضريبة) وorder.tax_amount.
 * غياب المدفوع الكلي null، فيبقى البريد على المبلغ المسجل ولا يُحسب رقم من تخمين */
export function paidTotal(obj) {
  const total = int(obj?.order?.amount_paid);
  if (total == null || total <= 0) return null;
  const tax = int(obj?.order?.tax_amount);
  return { total, tax: tax != null && tax > 0 ? tax : 0, sub: int(obj?.order?.amount) };
}

/** مبلغ الاسترداد وسببه من إشعار استرداد أو نزاع. صيغة الحمولة تختلف بين النوعين، فتُقرأ بأكثر من اسم */
export function refundFields(obj, type = '') {
  const o = obj || {};
  return {
    refund_cents: int(o.refund_amount ?? o.amount_refunded ?? o.refunded_amount ?? (String(type).startsWith('refund') ? o.amount : null)),
    refund_reason: str(o.reason ?? o.refund_reason ?? (type === 'dispute.created' ? 'نزاع من حامل البطاقة' : null), 200),
  };
}

/** مفتاح الاسترداد الواحد: معرّف كائن الاسترداد في Creem إن وُجد، وإلا معرّف الإشعار. إشعاران عن الاسترداد نفسه
 * (إعادة المحاولة، أو نوعان للحدث نفسه) مفتاحهما واحد فلا يُحسب المبلغ مرتين */
export function refundKey(eventId, type, obj) {
  const id = typeof obj?.id === 'string' ? obj.id : '';
  return String(type).startsWith('refund') && id && !id.startsWith('ch_') && !id.startsWith('ord_') ? `refund:${id}` : `event:${eventId}`;
}
/** ما استُرد جزئيًا قبل هذا الاسترداد، من إشعارات الاسترداد المحفوظة لهذه الدفعة (payment_events، المصدر الواحد):
 * كل مفتاح مرة واحدة، والاسترداد الحالي خارج المجموع. فإعادة الإشعار نفسه لا تضيف مبلغه ثانية
 * @param {{ event_id: string, type: string, payload: any }[]} events @param {string} current مفتاح الاسترداد الحالي */
export function refundedBefore(events, current) {
  const seen = new Map();
  for (const e of events || []) {
    if (!String(e?.type || '').startsWith('refund')) continue;
    const obj = e.payload?.object || e.payload?.data || {};
    const key = refundKey(e.event_id, e.type, obj);
    if (key === current || seen.has(key)) continue;
    const cents = refundFields(obj, e.type).refund_cents;
    seen.set(key, cents != null && cents > 0 ? cents : 0);
  }
  return [...seen.values()].reduce((t, c) => t + c, 0);
}

/** الاسترداد كامل أم جزئي. المسترد يُجمع عبر الإشعارات (كل إشعار استرداد بمعرّفه، وتكراره لا يُعالج مرتين) حتى المدفوع.
 * كامل: ما بلغ المدفوع، أو نزاع (يسحب Creem المبلغ كله)، أو استرداد بلا مبلغ معروف أو لدفعة بلا مبلغ (السلوك السابق
 * الآمن: يُقفل الحق ولا يُترك مفتوحًا على تخمين). جزئي: الدفعة تبقى paid وحقها قائم، والمسترد في refund_cents.
 * @param {{ status?: string, amount_cents?: number|null, refund_cents?: number|null }} pay
 * @param {{ refund_cents: number|null }} rf من refundFields @param {string} type
 * @param {number|null} [prior] ما استُرد قبله من refundedBefore */
export function refundOutcome(pay, rf, type = '', prior = null) {
  const paid = int(pay?.amount_cents);
  const now = int(rf?.refund_cents);
  // ما استُرد قبل هذا الإشعار: جزئيًا وحده (الدفعة ما زالت مدفوعة)؛ المستردة كاملة لا تُجمع ثانية.
  // prior من refundedBefore (بمفتاح كل استرداد) هو المصدر، وrefund_cents المخزن احتياط حين لا يُمرر
  const before = pay?.status === 'paid' ? (prior != null ? int(prior) || 0 : int(pay?.refund_cents) || 0) : 0;
  // دفعة مستردة كاملة من قبل: أي إشعار بعدها (استرداد بمبلغ أصغر أو نزاع) تكرار للكامل، فلا ينزل
  // refund_cents عما سُجل، ولا يُرسل بريد جزئي عن حق سُحب فعلًا
  if (pay?.status === 'refunded') {
    return { full: true, repeat: true, cents: now ?? paid, total: Math.max(int(pay?.refund_cents) || 0, paid ?? 0, now ?? 0) };
  }
  if (type === 'dispute.created' || now == null || now <= 0 || paid == null || paid <= 0) {
    return { full: true, cents: now ?? paid, total: paid ?? now };
  }
  const total = Math.min(before + now, paid);
  return { full: total >= paid, cents: now, total };
}

// صافي الدفعة المدفوعة بعد ما استُرد منها جزئيًا: الكامل يخرج من الإيراد بحالته، والجزئي يُنقص بمبلغه،
// فيقرأ الإيراد والمسترد بالمعنى نفسه في الحالتين (مدفوعتان 99 واسترداد 20 من إحداهما: 178 · مسترد 20)
export const netCents = (p) => Math.max(0, (int(p?.amount_cents) || 0) - Math.min(int(p?.refund_cents) || 0, int(p?.amount_cents) || 0));
// ما استُرد ولم يُفتح به شيء (neverOpened) لم يدخل الإيراد، فلا يُعدّ في المسترد منه
export function revenueKpis(live) {
  const rows = live || [];
  const paid = rows.filter((x) => x?.status === 'paid');
  const full = rows.filter((x) => x?.status === 'refunded' && !neverOpened(x)).reduce((t, x) => t + (int(x.amount_cents) || 0), 0);
  const partial = paid.reduce((t, x) => t + ((int(x.amount_cents) || 0) - netCents(x)), 0);
  return { revenue_cents: paid.reduce((t, x) => t + netCents(x), 0), refunds_cents: full + partial };
}

// ── مفاتيح البريد: كلها مغلقة حتى يفتحها المدير (قرار المالك 2026-11-13) ──
export const NOTIFY = {
  receipt: { label: 'تأكيد الدفع للعميل', hint: 'بريد من المنصة عند كل عملية دفع مؤكدة: البند والمبلغ ورقم الطلب وخطوته التالية.' },
  refund: { label: 'إشعار الاسترداد للعميل', hint: 'بريد عند استرداد دفعته: المبلغ وما أُقفل بسببه.' },
  owner: { label: 'تنبيه الإدارة عند كل عملية دفع', hint: 'بريد إلى بريد تنبيهات المنصة عند كل عملية دفع مؤكدة أو مستردة.' },
};
export const NOTIFY_KEYS = Object.keys(NOTIFY);
/** المحفوظ: المفاتيح المعروفة بقيم منطقية وحدها، والغائب مغلق */
export const cleanNotify = (v) => Object.fromEntries(NOTIFY_KEYS.map((k) => [k, !!(v && typeof v === 'object' && v[k] === true)]));

// ── صفحات الدفع المتروكة ──
export const ABANDON_AFTER_MIN = 60;   // معلّقة أقدم من ساعة = تُركت
export const EXPIRE_AFTER_DAYS = 3;    // وبعدها تُعلَّم «انتهت» فلا تبقى معلّقة إلى الأبد
export const REMIND_GAP_HOURS = 24;    // لا يُذكَّر العميل نفسه مرتين في أقل منها
// معلّقة للمراجعة: وصل مالها ولم يطابق المطلوب، فلا حق حتى تقرر الإدارة. ليست متروكة ولا تنتهي بمرور الأيام
export const isAbandoned = (p, now = Date.now()) => p?.status === 'pending' && !isHeld(p) && now - Date.parse(p.created_at) > ABANDON_AFTER_MIN * 6e4;
export const isExpirable = (p, now = Date.now()) => p?.status === 'pending' && !isHeld(p) && now - Date.parse(p.created_at) > EXPIRE_AFTER_DAYS * 864e5;

// ── الخط الزمني: ما جرى للعملية بترتيبه، من صفها وإشعاراتها وما مُنح بها ──
export const PAY_EVENT_AR = { 'checkout.completed': 'إشعار Creem: اكتمل الدفع', 'refund.created': 'إشعار Creem: استرداد', 'dispute.created': 'إشعار Creem: نزاع على العملية' };
export const payEventAr = (type) => PAY_EVENT_AR[type] || `إشعار Creem: ${type}`;
/** @param {any} pay @param {any[]} [events] @param {any[]} [ents] @param {any[]} [log] سجل التدقيق لهذه العملية */
export function paymentTimeline(pay, events = [], ents = [], log = []) {
  const rows = [];
  const add = (at, tone, text, detail = '') => { if (at) rows.push({ at, tone, text, detail }); };
  add(pay.created_at, 'info', 'فُتحت صفحة الدفع');
  for (const e of events) add(e.received_at, e.error ? 'bad' : 'info', payEventAr(e.type), e.error ? `تعذّرت معالجته: ${e.error}` : e.processed_at ? 'عولج' : 'لم يُعالج بعد');
  add(pay.paid_at, 'ok', 'تأكد الدفع');
  for (const g of ents) {
    add(g.created_at, 'ok', 'مُنح الحق');
    add(g.revoked_at, 'warn', 'سُحب الحق', g.revoked_by ? `بواسطة ${g.revoked_by}` : '');
  }
  add(pay.receipt_sent_at, 'info', 'أُرسل تأكيد الدفع للعميل');
  add(pay.refunded_at, 'warn', 'استُردّت العملية', pay.refund_reason || '');
  const LOG_AR = { 'payment.partially-refunded': 'استُردّ جزء من العملية، وبقي الحق قائمًا', 'payment.held': 'عُلّقت للمراجعة', 'payment.held-accepted': 'قبلتها الإدارة وفُتح الحق', 'payment.held-closed': 'أغلقتها الإدارة بلا فتح', 'payment.overpaid': 'المدفوع أعلى من المطلوب، ومُنح الحق', 'payment.remind': 'ذُكِّر العميل بإكمال الدفع', 'payment.note': 'ملاحظة إدارية', 'payment.reconcile': 'طوبقت مع Creem', 'payment.expired': 'انتهت صفحة الدفع المتروكة' };
  const partialAr = (h) => { const c = h.after?.currency || pay.currency || undefined; return `${amountAr(h.after?.refund_cents, c)} من ${amountAr(h.after?.paid_cents, c)}، والمسترد كله ${amountAr(h.after?.total_refunded_cents, c)}`; };
  for (const h of log) if (LOG_AR[h.action]) add(h.created_at, h.action === 'payment.held' || h.action === 'payment.partially-refunded' || h.action === 'payment.overpaid' ? 'warn' : 'info', h.after?.unopened ? 'استُردّ جزء من العملية، ولم يُفتح بها شيء' : LOG_AR[h.action], h.action === 'payment.held' ? heldReasons((h.after?.issues || []).join('؛ '), pay.currency).join('، ') : h.action === 'payment.overpaid' ? `المطلوب ${amountAr(h.after?.expected_cents, h.after?.currency || undefined)} والمدفوع ${amountAr(h.after?.paid_cents, h.after?.currency || undefined)}` : h.action === 'payment.partially-refunded' ? partialAr(h) : h.actor && h.actor !== 'creem' ? `بواسطة ${h.actor}` : '');
  return rows.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

// ── التواصل مع العميل ──
/** رابط واتساب من جوال سعودي أو دولي. غير الصالح null فلا يظهر الزر */
export function whatsappUrl(phone) {
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (/^05\d{8}$/.test(d)) d = `966${d.slice(1)}`;
  return /^\d{9,15}$/.test(d) ? `https://wa.me/${d}` : null;
}
export const money = (cents, cur = 'USD') => (cents == null ? '' : `${(Number(cents) / 100).toFixed(2)} ${cur || 'USD'}`);
/** رابط الطلب في لوحة Creem لما لا يصلنا (الرسوم والإيصال) */
export const creemOrderUrl = (pay) => (pay?.order_id ? `https://www.creem.io/dashboard/orders/${encodeURIComponent(pay.order_id)}` : null);

/** خصم القادم من أداة (المرحلة ج1): نسبة الإعداد، من 0 إلى 90، وغير الصحيح صفر */
export const ecoPct = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 90) : 0; };
/** الأدوات التي يُخصم لمن دخل المنظومة منها. القادة نفسها ليست منها */
export const ECO_DISCOUNT_ORIGINS = ['planner', 'sspdf', 'matrix'];
/** السعر بعد الخصم بالوحدة الصغرى، ولا ينزل عن أدنى ما تقبله بوابة الدفع (min) */
export const ecoDiscounted = (cents, pct, min = 100) => { const p = ecoPct(pct); return p ? Math.max(min, Math.round(Number(cents) * (100 - p) / 100)) : Number(cents); };

// حقل السعر في لوحة الإعداد (دولار نصًا) إلى سنتات، أو null لما ليس سعرًا. الفارغ وغير الرقمي والسالب null فلا يُرسل
// صفرًا صامتًا (كان Number('') صفرًا). منزلتان عشريتان على الأكثر، والأرقام العربية والفاصلة العشرية تُقبل، والصفر المكتوب صفر مقصود
export function priceInputCents(text) {
  const t = String(text ?? '').trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[٫,](?=\d{1,2}$)/, '.');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(n) ? n : null;
}
