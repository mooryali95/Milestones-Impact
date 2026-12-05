// ════════════════════════════════════════════════════════════════
// طلب التعديل (الوثيقة الحية، المرحلة الثانية، قرار المالك 2026-12-03): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// القرار الثالث في لوحة القرار بعد القبول والإعادة. الإعادة طلب تعديل نطاقه الوثيقة كلها بلا موعد، وهذا الطلب يضيف إليها:
//   النطاق: فصول محددة أو الوثيقة كلها. السبب: خلاصة المراجع نفسها. الموعد: تاريخ يراه المشارك ولا يغلق الإرسال.
//   الحالة: open حتى يرسل المشارك التعديل فيُغلق closed بنسخة التسليم، أو cancelled إن حلّ محله طلب أحدث.
//   المصدر: الخبير (بوابة الخبراء) أو الإدارة (لوحة القرار في الإدارة).
// الوثيقة تُعاد بالمسار القائم نفسه، ويُحسب من جولات التحسين نفسها (max_revisions لكل برنامج)، فلا يتغير حق إعادة التقديم
// ولا التظلم. وما خارج النطاق يبقى مقفلًا للمشارك (participant.ts modelSave). يُفعَّل لكل برنامج (change_requests)، والافتراض مطفأ.

export const CHANGE_REQUEST_SCOPES = Object.freeze(['chapters', 'whole']);
export const CHANGE_REQUEST_STATUSES = Object.freeze(['open', 'closed', 'cancelled']);
export const CHANGE_REQUEST_SOURCES = Object.freeze(['expert', 'admin']);
// الموعد بعد اليوم وفي حدود تسعين يومًا، وافتراض الواجهة أسبوعان
export const DUE_MAX_DAYS = 90;
export const DUE_DEFAULT_DAYS = 14;
export const CHAPTER_NOTE_MAX = 1500;

export const CHANGE_REQUEST_AR = Object.freeze({
  action: 'اطلب تعديلًا',
  send: 'أرسل طلب التعديل',
  sent: 'أُرسل طلب التعديل للمشارك بموعده.',
  scope: 'نطاق التعديل',
  chapters: 'فصول محددة',
  whole: 'الوثيقة كلها',
  due: 'آخر موعد للتعديل',
  chapterNote: 'ملاحظتك على هذا الفصل (تصل المشارك)',
  reason: 'سبب التعديل وما المطلوب (إلزامي)',
  title: 'مطلوب تعديله',
  note: 'افتح كل فصل وعدّله، ثم أرسل الوثيقة. ما سوى ذلك يبقى كما هو.',
  noteWhole: 'عدّل وثيقتك، ثم أعد تقديمها.',
  overdue: 'تجاوز الموعد',
  staffOpen: 'طلب تعديل مفتوح',
  disabled: 'طلب التعديل غير مفعّل في برنامج هذا المشارك',
  chaptersRequired: 'اختر فصلًا واحدًا على الأقل، أو اطلب تعديل الوثيقة كلها',
  unknownChapter: 'فصل غير موجود في وثيقة المشارك',
  dueRequired: `حدد موعدًا للتعديل بعد اليوم وفي حدود ${DUE_MAX_DAYS} يومًا`,
  reasonRequired: 'اكتب للمشارك سبب التعديل وما المطلوب',
  outside: 'هذا الفصل خارج ما طُلب تعديله في وثيقتك، فيبقى كما هو. المطلوب تعديله في صفحة وثيقتك',
  summaryOutside: 'الخلاصة خارج ما طُلب تعديله في وثيقتك، فتبقى كما هي. المطلوب تعديله في صفحة وثيقتك',
  busy: 'تعذّر التحقق من نطاق التعديل الآن، حاول بعد قليل',
  locked: 'مقفل، خارج ما طُلب تعديله',
  saveFailed: 'أُعيدت الوثيقة للمشارك، وتعذّر حفظ نطاق الطلب وموعده فصارت الوثيقة كلها مفتوحة له',
  confirm: 'يُطلب من المشارك تعديل ما اخترت قبل الموعد، ويبقى ما سواه مقفلًا. ويُحسب من التحسين المتاح كالإعادة. متابعة؟',
  confirmSponsor: 'يُطلب من المشارك تعديل ما اخترت قبل الموعد، ويبقى ما سواه مقفلًا، ولا يُحسب من التحسين المتاح لأنه بعد ملاحظات الراعي. متابعة؟',
});
// الملخص التنفيذي: جزء من كل نسخة، فيُطلب تعديله كالفصل بمفتاحه، ويُقفل خارج طلب بفصول لا يشمله (capstone.ts saveSummary)
export const SUMMARY_CHAPTER = Object.freeze({ key: 'summary', title: 'الملخص التنفيذي' });
/** سطر الموعد للمشارك @param {string} date بصيغة العرض */
export const dueLineAr = (date) => `مطلوب تعديله قبل ${date}`;

const DAY = 86400000;
const isDate = (/** @type {unknown} */ v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
/** اليوم بعد n يوم بصيغة YYYY-MM-DD @param {string} today @param {number} n */
export const addDays = (today, n) => new Date(Date.parse(`${today}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/**
 * الطلب منظفًا من جسم القرار، أو خطأ برسالة للمراجع.
 * @param {Record<string, any>} b scope وchapters وdue_date وchapter_notes
 * @param {string[]} chapterKeys فصول وثيقة المشارك
 * @param {string} today YYYY-MM-DD
 */
export function cleanChangeRequest(b, chapterKeys, today) {
  const scope = CHANGE_REQUEST_SCOPES.includes(b?.scope) ? b.scope : null;
  if (!scope) throw new Error(CHANGE_REQUEST_AR.chaptersRequired);
  const known = new Set(chapterKeys || []);
  const picked = [...new Set((Array.isArray(b?.chapters) ? b.chapters : []).map((k) => String(k || '').trim()).filter(Boolean))];
  if (picked.some((k) => !known.has(k))) throw new Error(CHANGE_REQUEST_AR.unknownChapter);
  const chapters = scope === 'whole' ? [] : picked.slice(0, 40);
  if (scope === 'chapters' && !chapters.length) throw new Error(CHANGE_REQUEST_AR.chaptersRequired);
  const due = String(b?.due_date || '').slice(0, 10);
  if (!isDate(due) || due <= today || due > addDays(today, DUE_MAX_DAYS)) throw new Error(CHANGE_REQUEST_AR.dueRequired);
  // ملاحظة كل فصل لفصول النطاق وحدها (وفي الوثيقة كلها لأي فصل منها)
  const allowed = scope === 'whole' ? known : new Set(chapters);
  const raw = b?.chapter_notes && typeof b.chapter_notes === 'object' && !Array.isArray(b.chapter_notes) ? b.chapter_notes : {};
  const notes = Object.fromEntries(Object.entries(raw).filter(([k]) => allowed.has(k))
    .map(([k, v]) => [k, String(v || '').trim().slice(0, CHAPTER_NOTE_MAX)]).filter(([, v]) => v));
  return { scope, chapters, due_date: due, notes };
}

/** الفصول المفتوحة للمشارك بطلب مفتوح: null يعني لا قيد (لا طلب، أو الوثيقة كلها) @param {any} req */
export function openChapters(req) {
  if (!req || req.status !== 'open' || req.scope !== 'chapters') return null;
  return Array.isArray(req.chapters) ? req.chapters : [];
}
/** هل الفصل مفتوح للتعديل بالطلب @param {any} req @param {string} key */
export const chapterOpen = (req, key) => { const only = openChapters(req); return !only || only.includes(key); };

/** تجاوز الموعد: اليوم بعد الموعد والطلب مفتوح @param {any} req @param {string} today */
export const overdue = (req, today) => !!req && req.status === 'open' && isDate(req.due_date) && today > req.due_date;

/**
 * عرض الطلب. participant: النطاق بعناوين الفصول وملاحظاتها والسبب والموعد، بلا معرّف ولا صاحب فعل.
 * staff: ومعها المعرّف والحالة والمصدر وصاحب الفعل والإغلاق.
 * @param {any} req صف capstone_change_requests @param {{ key: string, title: string }[]} sections @param {string} today
 * @param {'participant'|'staff'} audience
 */
export function changeRequestView(req, sections, today, audience = 'participant') {
  if (!req) return null;
  const title = Object.fromEntries((sections || []).map((s) => [s.key, s.title]));
  const notes = req.notes && typeof req.notes === 'object' ? req.notes : {};
  const keys = req.scope === 'whole' ? Object.keys(notes) : (req.chapters || []);
  const view = {
    scope: req.scope, reason: req.reason || null, due_date: req.due_date || null, overdue: overdue(req, today),
    chapters: keys.map((k) => ({ key: k, title: title[k] || k, note: notes[k] || null })),
  };
  if (audience !== 'staff') return view;
  return { ...view, id: req.id, status: req.status, source: req.source, by: req.created_by || null, at: req.created_at || null,
    closed_at: req.closed_at || null, close_version_id: req.close_version_id || null };
}
