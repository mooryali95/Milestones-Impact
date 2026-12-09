// ════════════════════════════════════════════════════════════════
// تصدير مبادرات الدفعة (تصور 2026-11-27، المرحلة 1 باعتماد المالك): المنطق الصرف المشترك بين الخادم واللوحة
// ════════════════════════════════════════════════════════════════
// القرارات: المعتمد وحده، والنسخة المؤسسية، وتُحذف بيانات التواصل (بريد وهاتف) للراعي والمشارك في التصدير الجماعي، ومنسق
// الجهة لجهته وحدها، والجدول المصاحب XLSX من هذه الصفوف نفسها، والتقسيم التلقائي إلى مجلدات للدفعات الكبيرة.

// مفاتيح التواصل الشخصي: تُحذف من كل ما يخرج في التصدير الجماعي
import { DOC_EXPORT_STATUS_AR } from './labels.js';

const CONTACT = /(^|_)(email|emails|phone|mobile|whatsapp|tel|contact)(_|$)/i;
export function withoutContact(v) {
  if (Array.isArray(v)) return v.map(withoutContact);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => !CONTACT.test(k)).map(([k, x]) => [k, withoutContact(x)]));
}

// أعمدة الملخص: المصدر الواحد للجدول المصاحب، وللملخص التنفيذي في الكتاب لاحقًا
export const COHORT_EXPORT_COLUMNS = [
  { key: 'n', label: 'م' },
  { key: 'full_name', label: 'المشارك' },
  { key: 'organization', label: 'الجهة' },
  { key: 'initiative', label: 'عنوان المبادرة' },
  { key: 'sponsor', label: 'الراعي' },
  // جاهزية التقديم (نصفها فحوص اتساق، قرار المالك 2026-12-09): ليست نسبة اكتمال
  { key: 'readiness', label: 'جاهزية التقديم %' },
  { key: 'pass_tally', label: 'شروط الشهادة' },
  { key: 'score', label: 'الدرجة' },
  { key: 'approved_at', label: 'تاريخ الاعتماد' },
  { key: 'doc_status', label: 'حالة الوثيقة' },
];

// حد المبادرات في المجلد الواحد: نحو 40 مبادرة × 20 صفحة يبقى الملف دون 150MB تقريبًا (التصور، البند 7)
export const COHORT_EXPORT_VOLUME = 40;

const text = (v) => String(v ?? '').trim() || null;
const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// تصور الوثائق 2026-11-29 (المرحلة 3): فلتر الحالة من قائمة بيضاء. approved (الافتراضي) المعتمدة وحدها، وall كل من له وثيقة:
// المعتمدة، وغير المعتمدة بنسخة الإرسال المختومة «للاطلاع». المدير يصدّر الكل، ومنسق الجهة كل وثائق مشاركي جهته (قرار المالك)
export const COHORT_EXPORT_INCLUDE = Object.freeze(['approved', 'all']);
export const exportInclude = (v) => (COHORT_EXPORT_INCLUDE.includes(v) ? v : 'approved');
/** حالة الوثيقة في التصدير: approved أو preview (كل ما لم يُعتمد) */
export const docState = (status) => (status === 'approved' ? 'approved' : 'preview');
const byName = (a, b) => String(a.full_name || '').localeCompare(String(b.full_name || ''), 'ar');

// المحتوى «بطاقة المبادرة وحدها» يدخل فيه مع include='all' كل من له تسليم بطاقة ولو لم يبدأ الوثيقة (مرحلة «البطاقة» في
// initiativeStageKey: لا صف capstones مع تسليم بطاقة)، فيطابق المجتمع قائمة المبادرات. الوثيقة والملاحق تبقى لمن له صف capstones
const cardOnly = (content) => content === 'card';

/** صفوف الملخص: المعتمد وحده من أعضاء الدفعة (أو الكل مع include='all')، ومع orgId صفوف تلك الجهة وحدها، مرتبة بالاسم */
export function exportRows({ people = [], capstones = [], charters = [], orgId = null, include = 'approved', pass = {}, content = 'document' } = {}) {
  const byP = new Map(people.map((p) => [p.id, p]));
  const title = new Map(charters.map((c) => [c.participant_id, text(c.answers?.title)]));
  const all = exportInclude(include) === 'all';
  const has = new Set(capstones.map((c) => c.participant_id));
  // صاحب البطاقة بلا صف capstones: صف بحالة غير معتمدة (status فارغ)، فيُعامل في الصيغ كغير المعتمدة
  const cards = all && cardOnly(content) ? [...new Set(charters.map((c) => c.participant_id))].filter((id) => !has.has(id)).map((id) => ({ participant_id: id, status: null })) : [];
  return [...capstones, ...cards]
    .filter((c) => (all || c.status === 'approved') && byP.has(c.participant_id))
    .filter((c) => !orgId || byP.get(c.participant_id).organization_id === orgId)
    .map((c) => {
      const p = byP.get(c.participant_id);
      return {
        participant_id: c.participant_id, full_name: text(p.full_name), organization: text(p.organization_name),
        initiative: title.get(c.participant_id) || null, sponsor: text(c.sponsor_name),
        readiness: num(c.readiness), score: num(c.score), approved_at: c.status === 'approved' && c.approved_at ? String(c.approved_at).slice(0, 10) : null,
        doc_status: docState(c.status), pass_tally: pass[c.participant_id] ?? null,
      };
    })
    // المعتمدة أولًا ثم غير المعتمدة في قسم مستقل من الكتاب، وبالاسم داخل كل قسم
    .sort((a, b) => (a.doc_status === b.doc_status ? byName(a, b) : a.doc_status === 'approved' ? -1 : 1));
}

/**
 * أعضاء النطاق الذين لا يدخلون التصدير (يُستثنون ويُسمَّون في العد المسبق) بسببهم (SKIP_REASONS في export-plan.js):
 * no_card لم يبدأ البطاقة، no_doc له بطاقة بلا وثيقة والمحتوى وثيقة، not_approved غير معتمدة حين يقتصر التصدير على المعتمدة
 */
export function skippedRows({ people = [], capstones = [], charters = [], orgId = null } = {}, rows = []) {
  const inRows = new Set(rows.map((r) => r.participant_id));
  const has = new Set(capstones.map((c) => c.participant_id));
  const card = new Set(charters.map((c) => c.participant_id));
  return people
    .filter((p) => (!orgId || p.organization_id === orgId) && !inRows.has(p.id))
    .map((p) => ({ participant_id: p.id, full_name: text(p.full_name), reason: has.has(p.id) ? 'not_approved' : card.has(p.id) ? 'no_doc' : 'no_card' }))
    .sort(byName);
}

/** العد المسبق بحسب الحالة: { approved, preview, skipped } */
export function exportCounts(rows = [], skipped = []) {
  return {
    approved: rows.filter((r) => r.doc_status === 'approved').length,
    preview: rows.filter((r) => r.doc_status !== 'approved').length,
    skipped: skipped.length,
  };
}

/** أعمدة نافذة التصدير الموحدة (ExportDialog): الأعمدة نفسها بقارئ لكل منها، والترقيم المتصل من موضع الصف */
export function sheetColumns(rows) {
  const at = new Map(rows.map((r, i) => [r, i + 1]));
  return COHORT_EXPORT_COLUMNS.map((c) => ({ ...c, get: (r) => (c.key === 'n' ? at.get(r) ?? null : c.key === 'doc_status' ? DOC_EXPORT_STATUS_AR[r.doc_status] ?? null : r[c.key] ?? null) }));
}

/** التقسيم التلقائي: مجلدات متتالية لا يتجاوز كل منها الحد، بأرقام المبادرات التي يضمها */
export function volumesOf(rows, max = COHORT_EXPORT_VOLUME) {
  const out = [];
  for (let i = 0; i < rows.length; i += max) {
    const part = rows.slice(i, i + max);
    out.push({ n: out.length + 1, from: i + 1, to: i + part.length, count: part.length, ids: part.map((r) => r.participant_id) });
  }
  return out;
}
