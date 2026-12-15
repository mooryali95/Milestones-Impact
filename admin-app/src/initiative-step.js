// المرحلة 6: تفاصيل خطوة «مسار المبادرة» وإجراؤها، منطق خالص من بيانات صفحة المبادرة نفسها (admin.capstone) بلا نداء جديد.
// الإجراء هنا اسم موضع قائم في الصفحة (لوحة القرار، بطاقة القرار، قارئ الفصول، تأييد الراعي) يُنقل إليه التركيز؛ لا قرار يُكرَّر.
import { APPROVAL_SLA_AR, CARD_STATE_AR, decidedByAr, STEP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { DECISION_WAITING_AR, SPONSOR_STATE_AR } from '../../supabase/functions/leaders-api/capstone.js';
import { cardStateKey } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { isRequiredChapter } from '../../supabase/functions/leaders-api/chapter-state.js';
import { cardWaitingFor, waitedDays } from '../../supabase/functions/leaders-api/capstone-views.js';
import { changedSinceRead, chapterState } from '../../supabase/content/initiative-guide/v1/spine.js';
import { readerOrder } from './chapter-reader.js';

// لا بريد في اللوح أبدًا (كالشريط): حارس العرض إن وصل بريد من حمولة قديمة
export const noMail = (v) => (typeof v === 'string' && v.includes('@') ? null : v);

// أيام الانتظار من مصدر الخادم نفسه (capstone-views.js waitedDays/cardWaitingFor)، فلا عدّ ثانٍ للرقم نفسه
export { waitedDays };

/** فصول تغيّرت بعد آخر قراءة، بترتيب القارئ الواحد (readerOrder) والفصول الختامية منها، كعدّاد «جديد» في العمود */
export const unreadChapters = (sections) => readerOrder(sections || []).filter(changedSinceRead);
/** أول فصل تغيّر بعد آخر قراءة، وإلا أول فصل فيه كتابة، وإلا null، بترتيب القارئ نفسه */
export function firstUnreadKey(sections) {
  const list = readerOrder(sections || []);
  return (list.find(changedSinceRead) || list.find((x) => chapterState(x) !== 'empty'))?.key || null;
}

/**
 * @param {{ key: string, state: string, label?: string, at?: string|null, by?: string|null, by_role?: string|null, method_ar?: string|null, note?: string|null }} step
 * @param {any} d حمولة admin.capstone
 * @param {{ canWrite?: boolean, now?: number, sponsorMounted?: boolean }} [o]
 * @returns {{ who: string|null, at: string|null, method: string|null, note: string|null, facts: { k: string, v?: string, at?: string }[], waiting: { party: string, since: string|null, days: number|null, limit: number|null, over: boolean, sla: string|null }|null, message: string|null, actions: { kind: string, label: string, chapter?: string }[] }}
 */
export function stepDetails(step, d, { now = Date.now(), sponsorMounted = false } = {}) {
  const s = step || /** @type {any} */ ({});
  const ds = d?.decision_state || null;
  const c = d?.capstone || {};
  const facts = /** @type {{ k: string, v?: string|null, at?: string }[]} */ ([]);
  const actions = [];
  let message = null;
  const isCur = s.state === 'current';
  const who = [noMail(s.by_role), noMail(s.by)].filter(Boolean).join(': ') || null;
  if (s.key === 'card') {
    const card = ds?.card;
    if (card) {
      facts.push({ k: STEP_PANEL_AR.cardStatus, v: CARD_STATE_AR[cardStateKey(card.status ?? null)] });
      if (card.decided_by) facts.push({ k: STEP_PANEL_AR.cardDecided, v: decidedByAr(card.decided_by, { returned: card.status === 'returned', obj: 'ها' }) });
      if (card.reviewed_at) facts.push({ k: STEP_PANEL_AR.cardDecidedAt, at: card.reviewed_at });
      else if (card.submitted_at) facts.push({ k: STEP_PANEL_AR.cardSubmittedAt, at: card.submitted_at });
      if (card.decidable) {
        message = card.reassign_open ? STEP_PANEL_AR.cardWindowOpen : STEP_PANEL_AR.cardWindowClosed;
        // نقل تركيز لا يغيّر شيئًا: متاح للعرض فقط أيضًا، وأزرار القرار نفسها تخفيها لوحة القرار بلا صلاحية
        if (ds.stage === 'draft') actions.push({ kind: 'card', label: STEP_PANEL_AR.act.card });
      }
    }
  } else if (s.key === 'chapters') {
    const req = (d?.sections || []).filter(isRequiredChapter);
    if (req.length) facts.push({ k: STEP_PANEL_AR.chaptersK, v: STEP_PANEL_AR.chapters(req.filter((x) => chapterState(x) === 'done').length, req.length) });
    const fresh = unreadChapters(d?.sections).length;
    if (fresh) facts.push({ k: STEP_PANEL_AR.unreadK, v: STEP_PANEL_AR.unread(fresh) });
    const k = firstUnreadKey(d?.sections);
    // القراءة تصفح لا يغيّر شيئًا: متاحة للعرض فقط أيضًا، والقارئ نفسه لا يكتب «قرأت» بلا صلاحية (follow.canWrite)
    if (k) actions.push({ kind: 'chapters', label: fresh ? STEP_PANEL_AR.act.chapters : STEP_PANEL_AR.act.chaptersAny, chapter: k });
  } else if (s.key === 'submitted' || s.key === 'accepted') {
    if (s.key === 'submitted' && d?.changes?.chapters) facts.push({ k: STEP_PANEL_AR.versionsK, v: STEP_PANEL_AR.versions(d.changes.chapters.length) });
    if (s.key === 'accepted' && c.score != null && s.state === 'done') facts.push({ k: STEP_PANEL_AR.scoreK, v: STEP_PANEL_AR.score(c.score) });
    if (ds) actions.push({ kind: 'decision', label: STEP_PANEL_AR.act.decision });
  } else if (s.key === 'sponsor') {
    if (c.sponsor_state) facts.push({ k: STEP_PANEL_AR.sponsorState, v: SPONSOR_STATE_AR[c.sponsor_state] || null });
    if (c.sponsor_invited_at) facts.push({ k: STEP_PANEL_AR.invited, at: c.sponsor_invited_at });
    if (c.sponsor_state === 'pending' && c.sponsor_expires_at) facts.push({ k: STEP_PANEL_AR.expires, at: c.sponsor_expires_at });
    // بلا بريد الراعي: الحال والتاريخان وحدهما. والنقل للقسم القائم متاح للعرض فقط أيضًا (إجراءاته تُخفى هناك بلا صلاحية)
    if (sponsorMounted) actions.push({ kind: 'sponsor', label: STEP_PANEL_AR.act.sponsor });
  }
  let waiting = null;
  if (isCur && ds && ds.waiting_on && ds.waiting_on !== 'none') {
    const days = waitedDays(ds.since, now);
    // البطاقة بانتظار المراجع: التجاوز بأيام العمل (cardWaitingFor، حد الخادم نفسه ونافذة إعادة الإسناد)
    const cw = s.key === 'card' && ds.card?.decidable ? cardWaitingFor({ status: ds.card.status, submitted_at: ds.card.submitted_at }, days, null, now) : null;
    waiting = {
      party: DECISION_WAITING_AR[ds.waiting_on] || ds.waiting_on,
      since: ds.since || null,
      days,
      limit: cw?.limit ?? null,
      over: !!cw?.over,
      sla: cw ? APPROVAL_SLA_AR : null,
    };
  }
  return { who, at: s.at || null, method: s.method_ar || null, note: noMail(s.note) || null, facts, waiting, message, actions };
}
