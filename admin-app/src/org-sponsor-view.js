// ════════════════════════════════════════════════════════════════
// سجل رعاية الجهة في الواجهة: نصوص البطاقة والصفحة وتبويب «سجل الرعاية» (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الأرقام كلها من ملخص الخادم الواحد (org-sponsor.js، يرسله admin.orgs وadmin.org في الحقل sponsor)، فلا عدّ هنا.
import { date, dayOnly, riyadhDay } from './dates.js';

import { CATEGORY_AR, contractEnding, contractState, EXCEPTION_AR, localDay } from '../../supabase/functions/leaders-api/org-sponsor.js';
import { countAr, ORG_SEATS_AR } from '../../supabase/functions/leaders-api/labels.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

export { CATEGORY_AR, EXCEPTION_AR };
export { breakdownAddsUp } from '../../supabase/functions/leaders-api/org-sponsor.js';

/** رابط تبويب «سجل الرعاية» في صفحة الجهة، مصفّى بفئة إن طُلبت */
export const registerHref = (orgId, cat = '') => `#/leaders/orgs/${encodeURIComponent(orgId)}?tab=sponsor${cat ? `&cat=${cat}` : ''}`;
/** طلبات رعاية الجهة في المدفوعات (تبويب الطلبات مصفّى بالجهة) */
export const requestsHref = (orgId) => `#/leaders/payments?tab=requests&org=${encodeURIComponent(orgId)}`;

const seatsFullOf = (c) => c?.seats != null && c.seats_used != null && c.seats_used >= c.seats;

/** حال العقد نصًا حين يحتاج انتباهًا: «العقد منتهٍ منذ …»، «العقد يبدأ في …»، «العقد ينتهي بعد …»، وإلا null */
export function contractNote(s) {
  const c = s?.contract;
  if (c?.state === 'ended') return `العقد منتهٍ منذ ${date(c.ends)}`;
  if (c?.state === 'before') return `العقد يبدأ في ${date(c.starts)}`;
  if (c?.ending) return `${ORG_SEATS_AR.ending(c.ending.left)} (${date(c.ending.ends)})`;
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
    ['covered', s.covered_elsewhere, s.covered_elsewhere === 1 ? 'مغطّى بغير الجهة' : 'مغطّون بغير الجهة'],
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
  // العقد سارٍ وفيه متسع والطلبات ما زالت معلقة (مُدّد العقد أو زيدت مقاعده): الفعل تثبيتهم معًا لا مراجعة كل واحد
  const settle = s.pending.sponsorship > 0 && !seatsClosed(s) && !seatsFullOf(s.contract);
  return lines.length ? { text: lines.join(' · '), requests: s.pending.sponsorship > 0, ...(settle ? { settle } : {}) } : null;
}

/** المقاعد في البطاقة حين لا يسري العقد: الباقي لا يُعرض متاحًا */
export const seatsClosed = (s) => !!s && (s.contract?.state === 'ended' || s.contract?.state === 'before');

/** ذيل سطر حال العقد في بطاقة الجهة حين لا يسري: الباقي لا يُمنح إلا بتمديد أو استثناء، و«لا مقاعد متاحة» حين امتلأت وحدها.
 * seats/used من الجهة (seats_used من الخادم، وإلا ملخص السجل) */
export function closedSeatsText(org) {
  const s = org?.sponsor;
  if (!org?.seats || !seatsClosed(s)) return '';
  const used = org.seats_used ?? s?.contract?.seats_used;
  if (used == null) return '';
  if (used >= org.seats) return ORG_SEATS_AR.full;
  return ORG_SEATS_AR.closedRoom(org.seats - used);
}

/** تلميح عداد المقاعد: من يشغل مقعدًا بإلحاقه في دفعة الجهة ورعايته معلقة، فلا يُقرأ المقعد قبولًا للرعاية */
export function seatsHint(s) {
  const n = s?.pending_holding_seat || 0;
  return n ? ORG_SEATS_AR.holdingPendingCount(n) : '';
}

/** زر «احسم طلبات الرعاية (N)» في البطاقة: N من ملخص الخادم الواحد، ورابطه تبويب الطلبات مصفّى بالجهة. null بلا طلبات */
export function decideRequestsLink(o) {
  const n = o?.sponsor?.pending?.sponsorship || 0;
  return n ? { label: ORG_SEATS_AR.decideRequests(n), href: requestsHref(o.id) } : null;
}

/** كم استثناءً من كل نوع، لا يُذكر إلا ما وقع: «2 بعد نهاية العقد، 1 فوق المقاعد» */
export const exceptionKindsText = (s) => Object.entries(EXCEPTION_AR).map(([k, l]) => [s?.seat_exception?.[k] || 0, l])
  .filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join('، ');

/** حالة صف السجل نصًا */
export const rowStatusAr = (r) => (r.category === 'exception' ? 'بمقعد استثناءً'
  : r.category === 'pending' ? `${CATEGORY_AR.pending} · ${r.holds_seat ? ORG_SEATS_AR.holdingPending : ORG_SEATS_AR.awaitingDecision}`
    : CATEGORY_AR[r.category] || r.category);
/** نوع الاستثناء نصًا، وعلامة «محسوب» لما ثُبّت قبل وسم الاستثناء */
export const exceptionAr = (r) => (r.exception_kind ? `${EXCEPTION_AR[r.exception_kind] || r.exception_kind}${r.derived ? ' (محسوب)' : ''}` : '');

// ── تبويب الرعاية: المقاعد ومدة العقد في المشهد، والقائمة الواحدة تحته ──
/** صيغة الكلمة بعد رقم مكتوب وحده: [مفرد، مثنى، جمع من 3 إلى 10، ما فوقها] */
const wordOf = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : unitAr(n, few, many));
const SEAT_WORDS = {
  fixed: ['مثبت', 'مثبتان', 'مثبتة', 'مثبتًا'], held: ['مشغول', 'مشغولان', 'مشغولة', 'مشغولًا'],
  wait: ['ينتظر قرارك', 'ينتظران قرارك', 'ينتظرون قرارك', 'ينتظرون قرارك'],
  free: ['متاح', 'متاحان', 'متاحة', 'متاحًا'], shut: ['لا يُمنح الآن', 'لا يُمنحان الآن', 'لا تُمنح الآن', 'لا يُمنح الآن'],
};

export const SEAT_CELLS = 60;
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
/** يوزع الخانات على الفئات بنسبتها، ولا تختفي فئة فيها أحد */
function shareCells(counts, cells) {
  const total = counts.reduce((a, n) => a + n, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((n) => (n / total) * cells);
  const out = raw.map((x, i) => (counts[i] ? Math.max(1, Math.floor(x)) : 0));
  const sum = () => out.reduce((a, n) => a + n, 0);
  while (sum() < cells) { let k = 0; raw.forEach((x, i) => { if (counts[i] && x - out[i] > raw[k] - out[k]) k = i; }); out[k] += 1; }
  while (sum() > cells) out[out.indexOf(Math.max(...out))] -= 1;
  return out;
}

/**
 * مقاعد الجهة خانات: من ثبت مقعده، ثم من ينتظر القرار، ثم المتاح. من يشغل مقعدًا ورعايته معلقة يُعدّ منتظرًا لا مثبتًا.
 * per: كم مقعدًا في الخانة حين يكثر العدد. edge: أول خانة بعد آخر مقعد في العقد (ما بعدها فوق المقاعد).
 * null حين لم يصل عدد المقاعد المشغولة: لا يُرسم ما لا يُعرف.
 */
export function seatPlan({ seats = null, used = null, summary = null }) {
  if (used == null) return null;
  const waiting = summary?.pending?.sponsorship || 0;
  const holding = Math.min(used, waiting, summary?.pending_holding_seat || 0);
  const confirmed = used - holding;
  const claimed = confirmed + waiting;
  const free = seats == null ? 0 : Math.max(0, seats - claimed);
  const total = Math.max(seats || 0, claimed);
  const per = STEPS.find((x) => Math.ceil(total / x) <= SEAT_CELLS) || Math.ceil(total / SEAT_CELLS);
  const [a, b, c] = shareCells([confirmed, waiting, free], Math.ceil(total / per));
  // «مثبت» لمن له رعاية قائمة. ومن شغل مقعدًا بإلحاقه في دفعة وحده فالجملة «مشغول»
  const fixed = summary ? summary.seat_inside + (summary.seat_exception?.total || 0) === confirmed : false;
  const shut = seatsClosed(summary);
  return {
    seats, used, confirmed, waiting, free, per, over: seats == null ? 0 : Math.max(0, used - seats),
    left: seats == null ? null : Math.max(0, seats - used), shut,
    cells: [...Array(a).fill('in'), ...Array(b).fill('wait'), ...Array(c).fill('free')],
    edge: seats != null && claimed > seats ? Math.max(1, Math.round(seats / per)) : null,
    words: { confirmed: wordOf(confirmed, fixed ? SEAT_WORDS.fixed : SEAT_WORDS.held), waiting: wordOf(waiting, SEAT_WORDS.wait), free: wordOf(free, shut ? SEAT_WORDS.shut : SEAT_WORDS.free) },
  };
}

/** مدة العقد وموضع اليوم منها. pct: ما مضى منها، وnull حين ينقص أحد طرفيها */
export function termPlan(o, summary, today = localDay()) {
  const c = summary?.contract?.state ? summary.contract : { ...contractState(o, today), ending: contractEnding(o, today) };
  const starts = c.starts || null, ends = c.ends || null;
  const span = starts && ends ? Date.parse(ends) - Date.parse(starts) : 0;
  const pct = c.state === 'before' ? 0 : c.state === 'ended' ? 100 : span > 0 ? Math.min(100, Math.max(0, ((Date.parse(today) - Date.parse(starts)) / span) * 100)) : null;
  return { state: starts || ends ? c.state : 'none', starts, ends, pct: starts && ends && Number.isFinite(pct) ? Math.round(pct * 10) / 10 : null, note: contractNote({ contract: c }) };
}

/** زر المعلقين في تبويب الرعاية بعددهم: «ثبّت المعلّقتين» */
export const settleText = (n) => `ثبّت ${wordOf(n, ['المعلّقة', 'المعلّقتين', 'المعلّقات', 'المعلّقات'])}`;

/** القائمة الواحدة: سجل الرعاية وقيمة كل مشارك برقمه، ومن وُجد في أحدهما وحده يبقى.
 * @param {any[] | null | undefined} register @param {any[] | null | undefined} finance */
export function mergeSponsor(register, finance) {
  const byId = new Map((register || []).map((r) => [r.id, { id: r.id, full_name: r.full_name, reg: r, fin: null }]));
  for (const f of finance || []) {
    const x = byId.get(f.id);
    if (x) { x.fin = f; x.full_name = x.full_name || f.full_name; } else byId.set(f.id, { id: f.id, full_name: f.full_name, reg: null, fin: f });
  }
  return [...byId.values()];
}

// عوامل التصفية بترتيب ما يحتاج نظرك
export const REGISTER_VIEWS = [['pending', 'معلّقة'], ['exception', 'استثناء'], ['inside', 'بمقعد'], ['covered', 'مغطّى بغير الجهة'], ['rejected', 'مرفوضة أو مسحوبة'], ['other', 'غير مصنّف']]
  .map(([key, label]) => ({ key, label, main: true, test: (x) => x.reg?.category === key }));
const RANK = Object.fromEntries(REGISTER_VIEWS.map((v, i) => [v.key, i]));
const joinedOf = (x) => x.reg?.created_at || x.fin?.joined || '';
/** المعلّق أولًا، ثم الاستثناء، ثم الأحدث تسجيلًا */
export const pendingFirst = (rows) => [...rows].sort((a, b) => (RANK[a.reg?.category] ?? 9) - (RANK[b.reg?.category] ?? 9) || String(joinedOf(b)).localeCompare(String(joinedOf(a))));

// اليوم مختصرًا في السطر، وسنته تُكتب حين تبتعد. والتاريخ كاملًا في التفصيل
export const shortDay = (d) => (d ? dayOnly(riyadhDay(d)) : '');
const VIA_ROW = { link: 'برابط التسجيل', domain: 'بنطاق الجهة', admin: 'بنقل يدوي' };
/** سطر الشخص: متى سُجّل وكيف رُبط، ثم حال رعايته وما يشرحها. من اعتمد يُعرض في التفصيل وحده (يصل عنوان بريد لا اسمًا) */
export function personLine(x) {
  const { reg: r, fin: f } = x;
  const at = shortDay(joinedOf(x));
  const sub = [at && `التسجيل ${at}`, VIA_ROW[f?.via]].filter(Boolean).join('، ');
  const more = [f?.certified && 'صدرت الشهادة', f?.over_seats && r?.exception_kind !== 'over_seats' && 'فوق المقاعد'].filter(Boolean);
  if (!r) return { sub, status: 'لم تصل حال الرعاية', note: more.join('، '), late: false };
  if (r.category === 'pending') return { sub, status: CATEGORY_AR.pending, note: [r.holds_seat ? 'المقعد مشغول، والقرار عندك' : 'تنتظر قرارك', ...more].join('، '), late: true };
  const on = shortDay(r.decided_at);
  const decided = r.reason ? [on, r.reason].filter(Boolean).join(': ') : on && `القرار ${on}`;
  if (r.category === 'exception') return { sub, status: `استثناء، ${EXCEPTION_AR[r.exception_kind] || 'بلا نوع'}`, note: [decided, ...more].filter(Boolean).join('، '), late: false };
  return { sub, status: r.category === 'inside' ? 'بمقعد' : CATEGORY_AR[r.category] || CATEGORY_AR.other, note: [r.category === 'rejected' && decided, ...more].filter(Boolean).join('، '), late: false };
}

/** ما استُعمل من الرمز: «6 من 20»، و«لم يُستعمل»، وبلا حد «استُعمل 6 مرات» */
export function codeUse(c) {
  const used = Number(c?.used || 0);
  if (c?.max_uses != null) return { text: used ? `${used} من ${c.max_uses}` : `لم يُستعمل، حده ${c.max_uses}`, pct: Math.min(100, (used / Math.max(1, Number(c.max_uses))) * 100) };
  return { text: used ? `استُعمل ${countAr(used, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}` : 'لم يُستعمل', pct: null };
}
