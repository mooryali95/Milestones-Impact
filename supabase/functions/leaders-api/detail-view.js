// ════════════════════════════════════════════════════════════════
// قواعد عرض صفحة المبادرة (تقرير وضوح صفحة المبادرة 2026-12-06): مصدر واحد تقرؤه شاشة الإدارة وخط الخبير
// (ExpertSpine) وملف المشارك، فلا قاعدة عرض مكررة في مكوّن. دوال نقية بلا React ولا قاعدة بيانات.
// ════════════════════════════════════════════════════════════════
import { CHAPTER_BOARD_AR } from './labels.js';

/** نص المعيار لصف واحد من levelCriteria: مراسيه مجموعة */
const anchorsOf = (s) => (s?.criteria || []).map((r) => r.anchor).filter(Boolean).join(' · ');

/**
 * معيار الإطار مرة واحدة لكل إطار (قرار المالك 2026-12-06): المعيار يتبع الإطار لا الفصل (capstone.js levelCriteria)،
 * فيُعرض في رأس الوحدة مرة لكل نص مختلف، لا تحت كل فصل. التلميح على شارة المستوى يبقى كما هو.
 * @returns {string[]} أسطر المعيار الفريدة بترتيب ظهورها
 */
export function frameCriteria(items) {
  const out = [];
  for (const s of items || []) {
    const t = anchorsOf(s);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/**
 * شارة الفحص على الفصل: لا تظهر على فصل لم يبدأ (كل فحص يفشل مع الحقول الفارغة)، واسمها اسم الفحص الفاشل
 * لا كلمة «فحص» المبهمة. warn: الفحوص الفاشلة لهذا الفصل (checksOn)، state: chapterState.
 * @returns {{ label: string, title: string, count: number }|null}
 */
export function chapterCheck(warn, state) {
  const list = (warn || []).filter((w) => w && w.title);
  if (!list.length || state === 'empty') return null;
  return { label: list.length > 1 ? `${list[0].title} +${list.length - 1}` : list[0].title, title: list.map((w) => w.title).join('، '), count: list.length,
    // كل فحص نصًا ظاهرًا لا تلميحًا (لوحة حالة الفصول، المرحلة 1): التلميح لا يعمل على الهاتف
    titles: list.map((w) => w.title) };
}

/**
 * سطر خلاصة الفصول فوق القائمة (لوحة حالة الفصول، تصور لوحة الفجوات م1): «2 من 9 مكتملة · 3 قيد الكتابة · 4 لم يبدأ
 * · 1 فيه ملاحظة · 1 فيه فحص · 12 حقول ناقصة إجمالًا». المكتملة من المطلوبة، والباقي لا يُذكر حين يكون صفرًا.
 * rows: [{ state, optional, check, missing }] حيث check ناتج chapterCheck وmissing عدد الحقول الناقصة
 */
export function chapterSummaryAr(rows) {
  const all = rows || [];
  const req = all.filter((r) => !r.optional);
  const count = (st) => req.filter((r) => r.state === st).length;
  const flagged = all.filter((r) => r.check).length;
  const missing = req.filter((r) => r.state !== 'done').reduce((a, r) => a + (Number(r.missing) || 0), 0);
  const parts = [CHAPTER_BOARD_AR.done(count('done'), req.length)];
  for (const [n, f] of [[count('writing'), CHAPTER_BOARD_AR.writing], [count('empty'), CHAPTER_BOARD_AR.empty], [count('note'), CHAPTER_BOARD_AR.note],
    [flagged, CHAPTER_BOARD_AR.check], [missing, CHAPTER_BOARD_AR.missing]]) if (n) parts.push(f(n));
  return parts.join(' · ');
}

// شارة حالة الصف: رمز ونص معًا ولون، فلا تُقرأ الحالة باللون وحده
const STATE_ICON = Object.freeze({ done: '✓', writing: '✎', empty: '○', note: '✉', optional: '–' });
const STATE_TONE = Object.freeze({ done: 'ok', writing: 'warn', empty: '', note: 'warn', optional: '' });
/**
 * صف لوحة حالة الفصول: الشارة، وأسماء الحقول الناقصة ظاهرة (لا خلف <details>)، والفحوص نصًا.
 * x: الفصل (sectionView: missing عدد، missing_fields أسماؤها إن وصلت)، state: chapterState، check: chapterCheck، stateAr: STATE_AR،
 * closing: فصل ختامي لا يُعد نقصه
 * @returns {{ chip: { key: string, icon: string, text: string, tone: string }, missing: string[], missingCount: number, checks: string[] }}
 */
export function chapterBoardRow(x, state, check, stateAr = {}, closing = false) {
  const key = x?.optional ? 'optional' : state;
  const text = x?.optional ? CHAPTER_BOARD_AR.optional : stateAr[state] || '';
  const show = !x?.optional && !x?.complete && !closing;
  const all = show && Array.isArray(x?.missing_fields) ? x.missing_fields : [];
  const names = all.filter(Boolean);
  // مفتاح كل اسم ناقص بترتيبه (missing_keys من الخادم)، فتقفز روابط اللوحة بالمفتاح
  const keys = all.map((f, i) => (f ? x?.missing_keys?.[i] ?? null : undefined)).filter((k) => k !== undefined);
  return {
    chip: { key, icon: STATE_ICON[key] || '•', text, tone: STATE_TONE[key] || '' },
    missing: names, missingKeys: keys, missingCount: show ? names.length || Number(x?.missing) || 0 : 0,
    checks: check?.titles || [],
  };
}

export const FINAL_VIEW_AR = Object.freeze({ pending: 'يُحسب بعد التقديم', how: 'كيف يُحسب؟', unmeasured: 'لم يُقس' });

/**
 * التقييم الختامي المضغوط (قرار المالك 2026-12-06): حين لا يُقاس شيء بعد فسطر واحد «يُحسب بعد التقديم»،
 * وحين يُقاس فشريط بمقاطع المكوّنات بأوزانها من البيانات (لا أوزان مكتوبة هنا)، والشرح خلف «كيف يُحسب؟».
 * @returns {{ mode: 'hidden'|'missing'|'pending'|'bar', segments: { key: string, label: string, weight: number, value: number|null, measured: boolean, share: number }[] }}
 */
export function finalCompact(lead, hidden = false) {
  if (hidden) return { mode: 'hidden', segments: [] };
  // لا بيانات تقييم أصلًا (قراءة فاشلة أو غائبة): تنبيه البيانات الناقصة لا «يُحسب بعد التقديم» المضلل
  if (!lead) return { mode: 'missing', segments: [] };
  const comps = (lead.components || []).filter(Boolean);
  const total = comps.reduce((a, x) => a + (Number(x.weight) || 0), 0);
  const segments = comps.map((x) => ({
    key: x.key, label: x.label || '', weight: Number(x.weight) || 0, value: x.value ?? null, measured: x.value != null,
    // أوزان كلها صفر: حصص متساوية كي لا يُرسم شريط فارغ
    share: total > 0 ? (Number(x.weight) || 0) / total * 100 : (comps.length ? 100 / comps.length : 0),
  }));
  const measured = segments.some((s) => s.measured) || lead.score != null;
  return { mode: measured ? 'bar' : 'pending', segments };
}

/**
 * شريط «الخطوة التالية» في رأس الصفحة من حالة القرار التي يحسبها الخادم (decision_state)، لا قاعدة ثانية:
 * من ينتظر منه الفعل وجملة المرحلة. waitingAr: DECISION_WAITING_AR من capstone.js.
 */
export function nextStepAr(s, waitingAr = {}) {
  if (!s || !s.line) return '';
  const who = s.waiting_on && s.waiting_on !== 'none' ? waitingAr[s.waiting_on] : '';
  return who ? `ينتظر ${who}: ${s.line}` : s.line;
}

/**
 * مسيرة الوثيقة الفارغة: سطر واحد بدل ثلاثة (staffNote وempty وbaselineMissing).
 * @returns {string|null} نص السطر حين لا محطات ولا خط أساس، وإلا null
 */
export function journeyEmptyAr(j, ar) {
  // optional-exempt: محطات مسيرة الوثيقة لا بنود البرنامج
  if (!j || j.items?.length || j.baseline) return null;
  return `${ar.empty} ${ar.baselineMissing}`.trim();
}

/** نموذج إعادة تحديد خط الأساس: لا قبل وجود خط أساس (قرار المالك 2026-12-06)، والخادم يرفض بـ409 أيضًا */
export const canResetBaseline = (j) => !!j?.baseline;
