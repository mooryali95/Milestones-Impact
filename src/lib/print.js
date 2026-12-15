import { gregorianToHijri, fmtGregorian } from "./dateUtils";
import { analyzeBookings } from "./analysis";
import { daysAr, DOC_EXPORT_FAILED_AR, REPORT_AR } from "../../supabase/functions/leaders-api/labels.js";

// ════════════════════════════════════════════════════════════════
// PRINT — نموذج الخطة النهائي (نافذة طباعة مستقلة)
// ════════════════════════════════════════════════════════════════

// صفوف الخطة: العمليات المجدولة مرتبة بموعدها
export function planRows(procs, dates, confirmed) {
  return procs
    .filter((p) => dates[p.key])
    .sort((a, b) => new Date(dates[a.key]) - new Date(dates[b.key]))
    .map((p) => ({
      name: p.nameAr, track: p.trackNameAr, trackColor: p.trackColor, weight: p.trackWeight, phase: p.phaseNameAr,
      duration: p.dur != null ? daysAr(p.dur) : "", gregorian: fmtGregorian(dates[p.key]), hijri: gregorianToHijri(dates[p.key]).formatted, confirmed: !!confirmed[p.key],
    }));
}

// النافذة تُفتح فور النقر قبل التحميل؛ وأي تعذر يغلقها ويُعلم بالعربية فلا تبقى نافذة فارغة
async function openReport(build) {
  const win = window.open("", "_blank");
  if (!win) { alert(REPORT_AR.popupBlocked); return false; }
  try {
    const [{ writeDocument }, reports] = await Promise.all([import("./brand/doc.js"), import("./brand/reports.js")]);
    const { meta, body } = build(reports);
    if (!writeDocument(win, meta, body)) { win.close(); alert(REPORT_AR.popupBlocked); return false; }
    return true;
  } catch {
    win.close(); alert(DOC_EXPORT_FAILED_AR); return false;
  }
}

export async function printFinalTable(user, procs, dates, confirmed) {
  const rows = planRows(procs, dates, confirmed);
  if (!rows.length) { alert(REPORT_AR.noRows); return false; }
  return openReport(({ planReport }) => planReport(user, rows, procs.length));
}

// التقرير التحليلي: من analyzeBookings نفسها التي تعرض التبويب، وبصيغة التاريخ نفسها التي في الخطة
export async function printAnalysis(user, procs, dates, confirmed) {
  const analysis = analyzeBookings(procs, dates, confirmed);
  if (!analysis) return false;
  const a = { ...analysis, timeline: analysis.timeline.map((t) => ({ ...t, gregorian: t.date ? fmtGregorian(t.date) : "" })) };
  return openReport(({ analysisReport }) => analysisReport(user, a));
}
