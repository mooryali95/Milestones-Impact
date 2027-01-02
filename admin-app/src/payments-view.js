// ما تعرضه صفحة المدفوعات من صفوف admin.payments: أشهرها، وما وصل من المعلّقة وما ينقصها. منطق خالص بلا واجهة
import { heldReasons, isHeld, netCents } from '../../supabase/functions/leaders-api/payments-ledger.js';
import { riyadhDay } from './dates.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const n2 = (c) => ((c || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
/** المبلغ رقمًا وحده، وعملته بصيغة العدد: «99» و«دولارًا»، وغير الدولار برمزه */
export const amountOf = (cents) => n2(cents);
export function unitOf(cents, cur = 'USD') {
  if ((cur || 'USD') !== 'USD') return cur;
  const v = (cents || 0) / 100;
  if (!Number.isInteger(v)) return 'دولارًا';
  return unitAr(v, 'دولارات', 'دولارًا');
}
export const amountAr = (cents, cur) => `${n2(cents)} ${unitOf(cents, cur)}`;

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthOf = (at) => (at ? riyadhDay(new Date(at)).slice(0, 7) : '');
export const monthAr = (key, year) => `${MONTHS[Number(key.slice(5, 7)) - 1]}${year && key.slice(0, 4) !== String(year) ? ` ${key.slice(0, 4)}` : ''}`;
const prevKey = (k) => { const [y, m] = k.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const lenOf = (k) => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

/** إيراد الشهر متراكمًا يومًا بيوم (الحقيقي المؤكد، صافيًا بعد المسترد)، والشهر الذي قبله كاملًا. الأيام بتوقيت الرياض */
export function monthLine(payments, now = Date.now()) {
  const today = riyadhDay(new Date(now));
  const key = today.slice(0, 7), prev = prevKey(key);
  const day = {};
  for (const p of payments || []) {
    if (p.mode !== 'live' || p.status !== 'paid' || !p.paid_at || (p.currency && p.currency !== 'USD')) continue;
    const d = riyadhDay(new Date(p.paid_at));
    day[d] = (day[d] || 0) + netCents(p);
  }
  const run = (k, len) => { let t = 0; return Array.from({ length: len }, (_, i) => (t += day[`${k}-${String(i + 1).padStart(2, '0')}`] || 0)); };
  const cur = run(key, Number(today.slice(8, 10))), before = run(prev, lenOf(prev));
  return { key, prev, cur, before, total: cur[cur.length - 1] || 0, beforeTotal: before[before.length - 1] || 0, days: Math.max(lenOf(key), lenOf(prev)) };
}
/** «إيراد ديسمبر حتى اليوم، أعلى من نوفمبر كله بـ 12%» */
export function monthSay(m) {
  const head = `إيراد ${monthAr(m.key)} حتى اليوم`;
  if (!m.beforeTotal) return head;
  const up = Math.round(((m.total - m.beforeTotal) / m.beforeTotal) * 100);
  return m.total >= m.beforeTotal ? `${head}، ${up ? `أعلى من ${monthAr(m.prev)} كله بـ ${up}٪` : `مثل ${monthAr(m.prev)} كله`}` : `${head}، و${monthAr(m.prev)} كله ${amountAr(m.beforeTotal)}`;
}

/** المعلّقة بأرقامها حين يكون سببها نقص المبلغ وحده: { paid, need, short, pct }، وغيره null فيُقال السبب نصًا */
export function heldGap(p) {
  const parts = String(p?.note || '').replace(/^\w+:\s*/, '').split('؛').map((x) => x.trim()).filter(Boolean);
  const m = parts.length === 1 && /^المبلغ (\d+) أقل من (\d+)$/.exec(parts[0]);
  if (!m) return null;
  const paid = Number(m[1]), need = Number(m[2]);
  return { paid, need, short: need - paid, pct: need ? Math.max(0, Math.min(100, (paid / need) * 100)) : 0 };
}
export const heldWhyAr = (p) => { const g = heldGap(p); return g ? `ينقص ${amountAr(g.short, p.currency)}` : heldReasons(p.note, p.currency || 'USD').join('، '); };
/** جملة رأس المعلّقة: ما المشكلة لا رقمها */
export function heldSay(p, itemAr) {
  if (heldGap(p)) return `المدفوع أقل من سعر ${itemAr}`;
  const r = heldReasons(p.note, p.currency || 'USD');
  return r.length === 1 ? r[0] : 'وصل المال ولم يطابق المطلوب';
}

// ما دخل ولم يكتمل: بدأ ولم يدفع، أو انتهت صفحته، أو تعذّر، أو أُغلق بلا فتح. المعلّقة ليست منه
export const isOpenEnded = (p) => ['pending', 'expired', 'failed'].includes(p?.status) && !isHeld(p);
export const isRefunded = (p) => p?.status === 'refunded' || (p?.status === 'paid' && p.refund_cents > 0);
