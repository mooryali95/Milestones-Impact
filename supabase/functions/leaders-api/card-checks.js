// ════════════════════════════════════════════════════════════════
// فحوص بطاقة المبادرة عند الإرسال للاعتماد (N5 إلى N9، اعتمدها المالك 2026-12-12)
// ════════════════════════════════════════════════════════════════
// منطق خالص واحد للخادم (participant.ts modelSave، وهو الحاكم) ولنموذج المشارك (Models.jsx) وقارئ الخبير (ModelAnswers.jsx).
// المسودة لا تُفحص أبدًا فلا يضيع شيء: الفحص عند بوابة الإرسال وحدها. والإلزام بحسب ما سُئل عنه المشارك فعلًا (fieldsFor):
// ما لم يُسأل عنه في مستواه، أو جاء من «لا فقد» (kept) أو «تعمّق إن شئت» (deepen) أو مربوطًا (bind)، لا يُطلب هنا.
// الراعي لا يُلزَم (قرار المالك «الراعي حافز لا شرط»، 20261104210000): «أو» فيه تلميح لا منع.
import { CARD_CHECKS_AR } from './labels.js';
import { fieldFilled, latinDigits, reqColumns } from './logic.js';
import { dateAr, parseDate, VIRTUAL_ANCHOR } from './capstone.js';

// حد اسم المبادرة: أمثلة الأسماء 30 إلى 45 حرفًا، والاسم يظهر في الرؤوس وأسماء الملفات، فسبعون حرفًا تسع اسمًا لا جملة مشكلة
export const CARD_NAME_MAX = 70;
// حقول تُكتب مسودة اختيارية وتُطلب عند الإرسال للاعتماد إن سُئل عنها المشارك: المستفيدون وعددهم، وخارج النطاق، ومشغّل الحل بعدها
export const CARD_SEND_REQUIRED = Object.freeze(['beneficiaries', 'out_scope', 'operator']);

const DAY = 864e5;
const WEEK_SPAN = /^(?:ال)?(?:أسبوع|اسبوع|week|wk|w)\s*[:.]?\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/i;
/** مدى زمني { from, to, week } لقيمة تاريخ أو «الأسبوع A» أو «الأسبوع A–B»، أو null. الأسبوع بلا مرساة يُقرأ بالمرساة الافتراضية
 * @param {unknown} v @param {number|null} [anchor] */
export function whenSpan(v, anchor = null) {
  const s = latinDigits(String(v ?? '')).trim();
  if (!s) return null;
  const d = parseDate(s);
  if (d != null) return { from: d, to: d + DAY - 1, week: false };
  const m = s.match(WEEK_SPAN);
  if (!m) return null;
  const a = +m[1], b = m[2] ? Math.max(+m[2], a) : a;
  if (a < 1) return null;
  const base = anchor ?? VIRTUAL_ANCHOR;
  return { from: base + (a - 1) * 7 * DAY, to: base + ((b - 1) * 7 + 7) * DAY - 1, week: true, virtual: anchor == null };
}
const anchorOf = (/** @type {unknown} */ c) => parseDate(String(c ?? '').slice(0, 10));
// مقارنة قيمتين لا تصح إن كانت إحداهما أسبوعًا بلا مرساة والأخرى تاريخًا
const comparable = (/** @type {any} */ x, /** @type {any} */ y) => x && y && !!x.virtual === !!y.virtual;

/** الحقول المطلوبة عند الإرسال من حقول fieldsFor كما سُئل عنها المشارك @param {any[]} fields */
export function sendRequiredFields(fields) {
  return (fields || []).filter((f) => f && CARD_SEND_REQUIRED.includes(f.key) && !f.kept && !f.deepen && !f.bind);
}
/** هل الحقل «مطلوب للإرسال» (يُكتب مسودة اختياريًا) @param {any} f */
// optional-exempt: حقل نموذج لا نشاط
export const isSendRequired = (f) => !!f && f.required === false && sendRequiredFields([f]).length === 1;

/** مشكلات البطاقة التي تمنع إرسالها للاعتماد: [{ key, row?, code, text }]
 * @param {any[]} fields حقول fieldsFor @param {any} answers @param {{ cohortStart?: string|null }} [o] */
export function cardProblems(fields, answers, { cohortStart = null } = {}) {
  const a = answers && typeof answers === 'object' ? answers : {};
  const has = (/** @type {string} */ k) => (fields || []).find((f) => f?.key === k);
  /** @type {{ key: string, row?: number, code: string, text: string }[]} */
  const out = [];
  const title = has('title');
  const name = String(a.title ?? '').trim();
  if (title && !title.bind && [...name].length > CARD_NAME_MAX) out.push({ key: 'title', code: 'name_too_long', text: CARD_CHECKS_AR.nameTooLong(CARD_NAME_MAX) });
  for (const f of sendRequiredFields(fields)) {
    // optional-exempt: حقل نموذج لا نشاط
    if (f.required !== false) continue; // المطلوب أصلًا يرده missingFields برسالته
    if (!fieldFilled(f, a[f.key])) out.push({ key: f.key, code: 'send_required', text: CARD_CHECKS_AR.needed });
  }
  const anchor = anchorOf(cohortStart);
  const start = has('start') ? whenSpan(a.start, anchor) : null;
  const end = has('end') ? whenSpan(a.end, anchor) : null;
  // بعد النهاية: كلها بعد آخر النهاية، أو المديان كلاهما متأخر (5 إلى 9 مقابل 4 إلى 8). «الأسبوع 5» مع نهاية «4 إلى 8» سليمة
  if (comparable(start, end) && (start.from > end.to || (start.from > end.from && start.to > end.to))) out.push({ key: 'start', code: 'start_after_end', text: CARD_CHECKS_AR.startAfterEnd });
  const dl = has('deliverables');
  if (dl && Array.isArray(a.deliverables)) {
    const cols = reqColumns(dl);
    const due = (dl.columns || []).length > 2 ? 2 : -1;
    a.deliverables.forEach((/** @type {any} */ r, /** @type {number} */ i) => {
      if (!Array.isArray(r) || !String(r[0] ?? '').trim()) return;
      if (cols.includes(1) && !String(r[1] ?? '').trim()) out.push({ key: 'deliverables', row: i + 1, code: 'no_acceptance', text: CARD_CHECKS_AR.noAcceptance(i + 1) });
      const w = due >= 0 ? whenSpan(r[due], anchor) : null;
      if (comparable(w, end) && w.from > end.to) out.push({ key: 'deliverables', row: i + 1, code: 'due_after_end', text: CARD_CHECKS_AR.dueAfterEnd(i + 1) });
    });
  }
  return out;
}

/** تلميح «أو» في الراعي: نص أو null، لا يمنع شيئًا @param {unknown} v */
export const sponsorHint = (v) => (/(^|\s)(أو|او)(\s|$)/.test(String(v ?? '')) ? CARD_CHECKS_AR.sponsorOr : null);

/** التاريخ الحقيقي بجانب الأسبوع من بداية الدفعة: «من 4 يناير 2027 إلى 28 فبراير 2027»، أو null بلا بداية أو لغير الأسبوع
 * @param {unknown} v @param {unknown} cohortStart */
export function cardWeekDatesAr(v, cohortStart) {
  const anchor = anchorOf(cohortStart);
  if (anchor == null) return null;
  const sp = whenSpan(v, anchor);
  if (!sp?.week) return null;
  const iso = (/** @type {number} */ t) => dateAr(new Date(t).toISOString().slice(0, 10));
  const ranged = WEEK_SPAN.exec(latinDigits(String(v)).trim())?.[2];
  return CARD_CHECKS_AR.weekDates(iso(sp.from), ranged ? iso(sp.to) : null);
}

/** هل الإجابات كما أُعيدت (للتنبيه قبل إعادة الإرسال بلا تعديل، N9). مقارنة بعد تقليم الفراغ @param {any} x @param {any} y */
export function sameAnswers(x, y) {
  const norm = (/** @type {any} */ v) => {
    if (Array.isArray(v)) { const a = v.map(norm); while (a.length && (a[a.length - 1] === '' || (Array.isArray(a[a.length - 1]) && !a[a.length - 1].some((c) => c !== '')))) a.pop(); return a; }
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])]).filter(([, w]) => w !== '' && !(Array.isArray(w) && !w.length)));
    return v == null ? '' : String(v).trim();
  };
  return JSON.stringify(norm(x || {})) === JSON.stringify(norm(y || {}));
}
