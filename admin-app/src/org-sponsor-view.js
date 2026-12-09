// ════════════════════════════════════════════════════════════════
// سجل رعاية الجهة في الواجهة: نصوص البطاقة والصفحة وتبويب «سجل الرعاية» (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الأرقام كلها من ملخص الخادم الواحد (org-sponsor.js، يرسله admin.orgs وadmin.org في الحقل sponsor)، فلا عدّ هنا.
import { date } from './dates.js';

import { CATEGORY_AR, EXCEPTION_AR } from '../../supabase/functions/leaders-api/org-sponsor.js';

export { CATEGORY_AR, EXCEPTION_AR };
export { breakdownAddsUp } from '../../supabase/functions/leaders-api/org-sponsor.js';

/** رابط تبويب «سجل الرعاية» في صفحة الجهة، مصفّى بفئة إن طُلبت */
export const registerHref = (orgId, cat = '') => `#/leaders/orgs/${encodeURIComponent(orgId)}?tab=sponsor${cat ? `&cat=${cat}` : ''}`;
/** طلبات رعاية الجهة في المدفوعات (تبويب الطلبات مصفّى بالجهة) */
export const requestsHref = (orgId) => `#/leaders/payments?tab=requests&org=${encodeURIComponent(orgId)}`;

const seatsFullOf = (c) => c?.seats != null && c.seats_used != null && c.seats_used >= c.seats;

/** حال العقد نصًا حين لا يكون ساريًا: «العقد منتهٍ منذ …» أو «العقد يبدأ في …»، وإلا null */
export function contractNote(s) {
  const c = s?.contract;
  if (c?.state === 'ended') return `العقد منتهٍ منذ ${date(c.ends)}`;
  if (c?.state === 'before') return `العقد يبدأ في ${date(c.starts)}`;
  return null;
}
const SHORT = { ended: 'انتهى العقد', before: 'لم يبدأ العقد' };

/** عدد طلبات الرعاية المعلقة (طلبات، لا فئة السجل): يفصل غير المرتبطين بالجهة فلا يُخلط بـ«رعاية معلّقة» في سطر «سجّل» */
export function pendingReqText(p) {
  const total = p?.sponsorship || 0;
  const unlinked = p?.unlinked || 0;
  return `طلبات رعاية معلّقة: ${total}${unlinked ? ` (منها ${unlinked} غير مرتبط بالجهة)` : ''}`;
}

/** «ينتظرك»: مسارات بانتظار الاعتماد ورعاية معلّقة معًا، وسبب الرعاية المعلقة إن كان العقد غير سارٍ أو المقاعد ممتلئة */
export function waitingOf(o) {
  const s = o?.sponsor;
  const approvals = s ? s.pending.approvals : (o?.stats?.pending_approval || 0);
  const sponsorship = s?.pending.sponsorship || 0;
  const unlinked = s?.pending.unlinked || 0;
  const parts = [];
  if (approvals) parts.push(`مسارات بانتظار اعتمادك: ${approvals}`);
  if (sponsorship) {
    const why = SHORT[s.contract?.state] || (seatsFullOf(s.contract) ? 'اكتملت المقاعد' : '');
    parts.push(`${pendingReqText(s.pending)}${why ? ` · ${why}` : ''}`);
  }
  return { n: approvals + sponsorship, approvals, sponsorship, unlinked, text: parts.join(' · ') };
}

/** أجزاء سطر «سجّل»: «48 مسجلًا: 44 بمقعد · 1 رعاية معلّقة · 3 مغطّون بغير الجهة»، كل جزء برابط تبويب السجل مصفّى بفئته */
export function registerParts(o) {
  const s = o?.sponsor;
  if (!s || !s.total) return null;
  const parts = [
    ['inside', s.seat_inside, 'بمقعد'],
    ['exception', s.seat_exception?.total || 0, 'بمقعد استثناءً'],
    ['pending', s.pending_sponsorship, 'رعاية معلّقة'],
    ['covered', s.covered_elsewhere, 'مغطّون بغير الجهة'],
    ['rejected', s.rejected_or_revoked, 'مرفوضة أو مسحوبة'],
    ['other', s.other, 'غير مصنّف'],
  ].filter(([, n]) => n > 0).map(([key, n, label]) => ({ key, n, label, href: registerHref(o.id, key) }));
  return { total: s.total, parts };
}

/** شريط تنبيه رأس صفحة الجهة: العقد غير سارٍ، أو المقاعد ممتلئة، أو رعاية معلّقة. null حين لا شيء */
export function orgAlert(s) {
  if (!s) return null;
  const lines = [];
  const note = contractNote(s);
  if (note) lines.push(note);
  if (seatsFullOf(s.contract)) lines.push(`المقاعد ممتلئة (${s.contract.seats_used} من ${s.contract.seats})`);
  if (s.pending.sponsorship) lines.push(pendingReqText(s.pending));
  return lines.length ? { text: lines.join(' · '), requests: s.pending.sponsorship > 0 } : null;
}

/** المقاعد في البطاقة حين لا يسري العقد: الباقي لا يُعرض متاحًا */
export const seatsClosed = (s) => !!s && (s.contract?.state === 'ended' || s.contract?.state === 'before');

/** ملخص تبويب «سجل الرعاية»: أرقامه من الملخص نفسه، فيطابق البطاقة */
export function registerChips(s) {
  if (!s) return [];
  const ex = s.seat_exception || {};
  const out = [['after', 'بعد النهاية'], ['before', 'قبل البدء']].filter(([k]) => ex[k]).map(([k, l]) => `${l} ${ex[k]}`).join('، ');
  return [
    { key: 'inside', label: `داخل المدة ${s.seat_inside}` },
    { key: 'outside', label: `خارج المدة ${(ex.after || 0) + (ex.before || 0)}${out ? ` (${out})` : ''}` },
    { key: 'over_seats', label: `فوق المقاعد ${ex.over_seats || 0}` },
    { key: 'pending', label: `معلّقة ${s.pending_sponsorship}` },
    { key: 'covered', label: `مغطّون بغير الجهة ${s.covered_elsewhere}` },
    { key: 'rejected', label: `مرفوضة/مسحوبة ${s.rejected_or_revoked}` },
    ...(s.other ? [{ key: 'other', label: `غير مصنّف ${s.other}` }] : []),
  ];
}

/** حالة صف السجل نصًا */
export const rowStatusAr = (r) => (r.category === 'exception' ? 'بمقعد استثناءً' : CATEGORY_AR[r.category] || r.category);
/** نوع الاستثناء نصًا، وعلامة «محسوب» لما ثُبّت قبل وسم الاستثناء */
export const exceptionAr = (r) => (r.exception_kind ? `${EXCEPTION_AR[r.exception_kind] || r.exception_kind}${r.derived ? ' (محسوب)' : ''}` : '');
