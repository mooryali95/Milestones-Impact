// ════════════════════════════════════════════════════════════════
// لحظة حدث وقع بتوقيت المشاهد (مشترك بين لوحة الإدارة وتطبيق القادة، ملف الرحلة الموحد المرحلة 5)
// ════════════════════════════════════════════════════════════════
// سجل الرحلة ومن اعتمد ومتى: بتوقيت المشاهد نفسه بالتاريخ والوقت، وتلميح بتوقيت الرياض إن اختلفت منطقته.
// مواعيد البرنامج ومهله ووثائقه باقية بتوقيت الرياض ولا تمر من هنا.
// التاريخ والوقت يُجمعان بفاصلة بأيدينا: محركات ICU تختلف في الفاصل (Chromium يكتب «في» فيتكرر بعد «اعتمده … في»)
import { LOCAL_MOMENT_AR } from '../../supabase/functions/leaders-api/labels.js';

const DLOC = 'ar-SA-u-ca-gregory-nu-latn';
const valid = (d) => d && !Number.isNaN(new Date(d).getTime());
const momentIn = (t, timeZone) => `${t.toLocaleDateString(DLOC, { year: 'numeric', month: 'long', day: 'numeric', timeZone })}، ${t.toLocaleTimeString(DLOC, { hour: 'numeric', minute: '2-digit', timeZone })}`;
/** منطقة المتصفح (Asia/Kuala_Lumpur مثلًا) */
export const viewerZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
/**
 * 15 ديسمبر 2026، 3:40 م بتوقيت المشاهد، و{ riyadh } نص التلميح إن اختلفت منطقته عن الرياض (وإلا null).
 * timeZone اختياري للاختبار؛ يُترك فارغًا في العرض فيُقرأ من المتصفح.
 * @param {string|Date} d @param {string} [timeZone] @returns {{ iso: string, text: string, riyadh: string|null } | null}
 */
export function localMoment(d, timeZone) {
  if (!valid(d)) return null;
  const t = new Date(d);
  const zone = timeZone || viewerZone();
  const text = momentIn(t, zone);
  const inRiyadh = momentIn(t, 'Asia/Riyadh');
  // المنطقة تختلف اسمًا وقد توافق الرياض إزاحةً (Asia/Kuwait): يُقارن الناتج لا الاسم
  return { iso: t.toISOString(), text, riyadh: zone === 'Asia/Riyadh' || inRiyadh === text ? null : `${LOCAL_MOMENT_AR.riyadh} ${inRiyadh}` };
}
