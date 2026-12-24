// قرار رعاية واحد لعدة مشاركين من جهة واحدة (تنظيم الرعاية، المرحلة 2): منطق خالص بلا واجهة.
// لا مسار ثانٍ للقرار: كل طلب يمر بـadmin.sponsor-decide نفسه بفحوصه وقفله وسجله وبريده، واحدًا بعد واحد، فمن تعذّر يبقى معلقًا وحده.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

export const REASON_MIN = 5;
export const isHeld = (x) => x?.kind === 'seats' || x?.kind === 'contract';
export const canPick = (x) => x?.status === 'pending' && isHeld(x) && !!x.organization_id;
export const peopleAr = (n) => countAr(n, 'مشارك واحد', 'مشاركين اثنين', 'مشاركين', 'مشاركًا');

/** تحديد أو رفع، من جهة واحدة: العقد والسبب واحد. طلب جهة أخرى لا يُضاف */
export function togglePick(picked, x, requests) {
  if (picked.includes(x.id)) return picked.filter((id) => id !== x.id);
  return canPick(x) && sameOrg(picked, x, requests) ? [...picked, x.id] : picked;
}
export function sameOrg(picked, x, requests) {
  const first = requests.find((r) => picked.includes(r.id));
  return !first || first.organization_id === x.organization_id;
}
/** معلقو الجهة كلهم */
export const heldOf = (requests, orgId) => requests.filter((x) => canPick(x) && x.organization_id === orgId).map((x) => x.id);

/** ما سيحدث قبل حدوثه: عدد كل نوع، وأقصى مقاعد قد تُضاف (من يشغل مقعدًا بإلحاقه في دفعة لا يحتاج جديدًا، فهو حد أعلى)، وهل يلزم السبب */
export function bulkPlan(rows) {
  const c = rows[0]?.contract || {};
  const free = c.seats == null ? Infinity : Math.max(0, c.seats - (c.used || 0));
  const added = Math.max(0, rows.length - free);
  const outside = rows.filter((x) => x.exception === 'after' || x.exception === 'before').length;
  const lines = [];
  if (outside) lines.push(`${rows[0].exception === 'before' ? 'العقد لم يبدأ' : 'العقد منتهٍ'}: القبول استثناء لهم وحدهم، وتاريخ العقد لا يتغير.`);
  if (added) lines.push(`قد يُضاف إلى العقد حتى ${countAr(added, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')}.`);
  if (!lines.length) lines.push('العقد ساري وفيه متسع: قبول معتاد.');
  return { n: rows.length, outside, added, lines, needReason: !!outside || !!added || rows.some((x) => x.kind === 'seats') };
}

/** ينفّذ واحدًا بعد واحد، ويكمل بعد التعذّر، ويعيد ما تعذّر بسببه */
export async function runDecisions(call, rows, { approve, reason }, onStep = () => {}) {
  const failed = [];
  let done = 0, stayed = 0;
  for (const x of rows) {
    const r = await call('admin.sponsor-decide', { id: x.id, approve, organization_id: x.organization_id, reason }).catch((e) => ({ success: false, message: e?.message }));
    if (r?.success) { done += 1; stayed += r.result?.stayed || 0; }
    else failed.push({ id: x.id, name: x.participants?.full_name || '', error: r?.message || 'تعذّر الحفظ' });
    onStep(done + failed.length);
  }
  // stayed: من قُبلت رعايته ولم يدخل دفعة جهته، وأسبابه في قائمة انتظارها
  return { done, failed, ...(stayed ? { stayed } : {}) };
}
