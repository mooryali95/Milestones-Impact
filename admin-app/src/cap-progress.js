// عمود «التقدم» في جدول المبادرات على الحاسوب (قرار المالك 2026-12-17): الجاهزية والاكتمال والدرجة في خلية واحدة،
// كل محور بقيمته منفصلًا (لا رقم مدمج). يُطبق بعد طي الأعمدة الفارغة، ولا يمس بطاقات الهاتف ولا التصدير.
export const PROGRESS_PARTS = ['ready', 'completeness', 'score'];

/** يستبدل أعمدة المحاور الظاهرة بعمود واحد في موضع أولها. make(parts) يبني العمود المدمج */
export function mergeProgressCols(cols = [], make = (parts) => ({ key: 'progress', parts })) {
  const parts = cols.filter((c) => PROGRESS_PARTS.includes(c.key));
  if (!parts.length) return cols;
  const at = cols.indexOf(parts[0]);
  const rest = cols.filter((c) => !PROGRESS_PARTS.includes(c.key));
  return [...rest.slice(0, at), make(parts), ...rest.slice(at)];
}

/** مفتاح ترتيب العمود المدمج: أول محور قابل للترتيب بترتيب المحاور (الجاهزية ثم الدرجة) */
export const mergedSortKey = (col, sortKey) => (col.parts ? col.parts.map(sortKey).find(Boolean) || null : sortKey(col));

const clampPct = (n) => Math.max(0, Math.min(100, Math.round(Number(n))));
/** نسبة الشريط: الجاهزية متى عُرضت، وإلا نسبة الاكتمال، وإلا لا شريط */
export function progressPct(x, readyShown) {
  if (readyShown && x?.readiness != null && !Number.isNaN(Number(x.readiness))) return clampPct(x.readiness);
  const c = x?.completeness;
  if (c?.total) return clampPct((c.done / c.total) * 100);
  return null;
}
