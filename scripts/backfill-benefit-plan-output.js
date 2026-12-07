// مخرجات --quiet لتعبئة خط أساس المنافع (scripts/backfill-benefit-plan.ts): أعداد وحدها، بلا معرّف مشارك ولا عنوان منفعة ولا قيمة ولا نص خطأ،
// لأنها تُطبع في سجل سير GitHub (.github/workflows/backfill-benefit-plan-dry-run.yml).
export const categoriesLine = (r) =>
  `الفئات: مطابقة ${r.kinds.match} · قيم وحدها ${r.kinds.values} (منها ${r.valuesConfirmed} أكّد راعيها مراجعة بعد التحديث) · بنية ${r.kinds.structure} · تعذرت قراءتها ${r.failed}`;

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function quietReport(r, limit) {
  const kinds = { match: n(r.kinds?.match), values: n(r.kinds?.values), structure: n(r.kinds?.structure) };
  const safe = { kinds, valuesConfirmed: n(r.valuesConfirmed), failed: n(r.failed) };
  const totals = { candidates: n(r.candidates), pinned: n(r.pinned), rebuilt: n(r.rebuilt), changed: n(r.changed), failed: safe.failed,
    kinds, valuesConfirmed: safe.valuesConfirmed, dry: r.dry === true };
  const lines = [categoriesLine(safe), JSON.stringify(totals)];
  if (totals.candidates === limit) lines.push(`قد يوجد أكثر من ${limit} مرشح، العدّ ناقص`);
  return lines;
}
