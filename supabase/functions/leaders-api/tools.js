// ════════════════════════════════════════════════════════════════
// صفحات الأدوات: المنطق الصافي (تصور استقبال الأدوات v2، T2، اعتمده المالك 2026-12-12)
// ════════════════════════════════════════════════════════════════
// النص مصدره المستودع الخاص، ويصل جدول tool_pages بأداة التحميل هناك (إضافة فقط). لا يدخل المستودع العام ولا حزمة التطبيق:
// يُقرأ هنا من القاعدة ويُرشَّح بمستوى المشارك قبل الإرسال، ويرسمه القارئ على لوحة بعلامة مائية.
// قواعد فحص المتن (المراسي والكتل والإحالات والأرقام) في scripts/tools/validate.mjs، وتُطبَّق قبل الإدراج.
import { filterHandbookMd } from './logic.js';

export const TOOL_LEVELS = ['beginner', 'intermediate', 'advanced'];
const RANK = { beginner: 0, intermediate: 1, advanced: 2 };
export const TOOL_ID_RE = /^[MIL]-T-[a-z][a-z0-9-]*$/;
export const TOOL_VIA = ['field', 'book'];
// مفتاح الرؤية الذي يحكم كل طريق
export const VIA_KEY = { field: 'par_tools_field', book: 'par_tools_book' };

/** النسخة النافذة لكل أداة: أعلى نسخة منشورة. الأدوات غير المنشورة والمصطنعة لا تُعرض أبدًا */
export function latestPublished(rows) {
  const best = new Map();
  for (const r of rows || []) {
    if (r?.published !== true || r?.meta?.fixture === true || !TOOL_ID_RE.test(String(r?.tool_id || ''))) continue;
    const cur = best.get(r.tool_id);
    if (!cur || Number(r.version) > Number(cur.version)) best.set(r.tool_id, r);
  }
  return best;
}

/** هل يرى المشارك الأداة؟ مستواه في إطارها لا دون min_level، والأداة الخاصة بالبرامج لا تظهر لمن نطاقه مشروع */
export function toolVisibleTo(row, levels, scope) {
  const m = row?.meta || {};
  const lv = levels?.[m.dimension];
  if (!TOOL_LEVELS.includes(lv)) return false;
  if ((RANK[lv] ?? -1) < (RANK[m.min_level] ?? 0)) return false;
  if (m.program_only === true && (!scope || scope === 'project')) return false;
  return true;
}

/** الأداة كما يراها المشارك: الترويسة اللازمة للعرض والمتن مرشّحًا بمستواه ونطاقه، أو null إن لم تخصه */
export function toolView(row, levels, scope) {
  if (!row || !toolVisibleTo(row, levels, scope)) return null;
  const m = row.meta || {};
  return {
    id: row.tool_id,
    version: Number(row.version),
    title: String(m.title || ''),
    dimension: m.dimension,
    chapters: Array.isArray(m.chapters) ? m.chapters : [],
    md: filterHandbookMd(String(row.body || ''), levels[m.dimension], scope, levels),
  };
}

/** فهرس الأدوات التي يراها المشارك، بلا متن: الهوية والعنوان والفصول التي تخدمها (زر الحقل في وثيقة المبادرة) */
export function toolsIndexOf(rows, levels, scope) {
  return [...latestPublished(rows).values()].filter((r) => toolVisibleTo(r, levels, scope))
    .map((r) => ({ id: r.tool_id, title: String(r.meta?.title || ''), chapters: Array.isArray(r.meta?.chapters) ? r.meta.chapters : [] }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** عدد الأدوات المنشورة: تفعيل العلم يُرفض ما دام صفرًا */
export const publishedCount = (rows) => latestPublished(rows).size;
export const TOOLS_NONE_PUBLISHED_AR = 'لا تُظهَر صفحات الأدوات قبل نشر أداة واحدة على الأقل بشروط النشر الثلاثة: مراجعة خبير غير الكاتب، ومطابقة المصادر، والمراجعة القانونية.';
