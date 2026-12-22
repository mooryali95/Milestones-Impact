// ════════════════════════════════════════════════════════════════
// لجنة التحكيم (التصور 2026-12-06، المرحلة الثالثة): تجربة المحكّم ومركز الإشعارات، منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// ما يراه المحكّم من بنوده: بنده وحده (حالته واستحقاقه وفتحه وتقييمه هو)، ولا شيء من زملائه قبل الإغلاق ولا بعده:
// لا درجات الزملاء ولا المتوسط ولا التباين ولا مسودة الرئيس (judgeItem يبني الحمولة من حقول مسماة، لا بنسخ الصف).
// القائمة تُرشَّح وتُرتَّب وتُقسَّم صفحات هنا (pageItems) بلا سقف، والعنوان التقدمي من progressLine.
// الإشعار: عنصر واحد لكل إسناد بمرجعه (panelRef) يُحدَّث في مكانه، ونصوصه من PANEL_AR.notes في labels.js.
import { BLIND_AR, PANEL_AR } from './labels.js';
import { callState, seatsLeft, expectedLoad, effectiveSettings } from './panel.js';

const DAY = 86400000;
const ms = (/** @type {any} */ t) => (t == null ? NaN : new Date(t).getTime());
export const PANEL_PAGE_SIZE = 20;
export const PANEL_ITEM_STATUSES = Object.freeze(['open', 'submitted', 'released', 'closed']);
export const PANEL_VOLUNTEER_OPS = Object.freeze(['volunteer', 'withdraw', 'accept_invite', 'decline']);
export const PANEL_JUDGE_RELEASE = Object.freeze(['cannot', 'conflict']);
export const SUMMARY_MAX = 1500;
export const SUMMARY_MIN = 20;

// مرجع الإشعار في الصندوق: بند الإسناد، وملخص الرئيس للنسخة، والعضوية للدفعة
export const panelRef = Object.freeze({
  item: (/** @type {string} */ id) => `panel:a:${id}`,
  summary: (/** @type {string} */ versionId) => `panel:s:${versionId}`,
  member: (/** @type {string} */ cohortId) => `panel:m:${cohortId}`,
});

/** حالة البند عند المحكّم: مسلَّم، أو أُعيد، أو أُغلق دون تسليمه، أو مفتوح @param {any} a @param {boolean} closed */
export function judgeState(a, closed) {
  if (a.status === 'submitted') return 'submitted';
  if (a.status === 'released') return 'released';
  return closed ? 'closed' : 'open';
}

/**
 * حمولة البند للمحكّم: حقول مسماة وحدها. own: تقييمه هو إن سلّم (درجته)، ولا شيء عن غيره أبدًا.
 * name: الاسم المحايد (blind-name.js). لا جهة ولا معرّف مشارك في الحمولة، فالمحكّم يقيّم العمل لا صاحبه.
 * chair: هو رئيس اللجنة، فيرى بعد الإغلاق أن الملخص مطلوب منه (لا الدرجات ولا المتوسط).
 * @param {any} a صف الإسناد @param {{ name?: string, cohort?: string, closed?: boolean, own?: any, chair?: boolean, summary?: boolean, now?: number }} x
 */
export function judgeItem(a, x = {}) {
  const now = x.now ?? Date.now();
  const state = judgeState(a, !!x.closed);
  const due = ms(a.due_date);
  return {
    id: a.id, version_id: a.version_id, cohort_id: a.cohort_id || null,
    name: x.name || BLIND_AR.unknown, cohort: x.cohort || '',
    state, due_date: a.due_date || null, overdue: state === 'open' && Number.isFinite(due) && now >= due,
    due_soon: state === 'open' && Number.isFinite(due) && now < due && due - now <= 3 * DAY,
    opened: !!a.opened_at, no_conflict: !!a.no_conflict_at, release_reason: a.status === 'released' ? a.release_reason || null : null,
    my_score: state === 'submitted' && x.own?.score != null ? Number(x.own.score) : null,
    chair: !!x.chair, summary_needed: !!x.chair && !!x.closed && !x.summary,
  };
}

/** رأس التقدم: «سلّمت 7 من 12 · 2 تستحق خلال 3 أيام» (المُعاد لا يُعد) @param {any[]} items */
export function progressLine(items) {
  const live = (items || []).filter((i) => i.state !== 'released');
  const done = live.filter((i) => i.state === 'submitted').length;
  const soon = live.filter((i) => i.due_soon).length;
  const late = live.filter((i) => i.overdue).length;
  // المفتوح الذي ينتظر تسليمه: عمل في صندوق الخبير الواحد (panelCount)، والمغلق خارجه
  const open = live.filter((i) => i.state === 'open').length;
  return { done, total: live.length, open, soon, late, text: PANEL_AR.progress(done, live.length, soon, late) };
}

/**
 * ترشيح وترتيب وصفحات بلا سقف: الدفعة والحالة والاستحقاق (late|soon)، والترتيب الافتراضي بالاستحقاق.
 * @param {any[]} items @param {{ cohort?: string, status?: string, due?: string, sort?: string, page?: number, size?: number }} f
 */
export function pageItems(items, f = {}) {
  let list = [...(items || [])];
  if (f.cohort) list = list.filter((i) => i.cohort_id === f.cohort);
  if (f.status && PANEL_ITEM_STATUSES.includes(f.status)) list = list.filter((i) => i.state === f.status);
  if (f.due === 'late') list = list.filter((i) => i.overdue);
  else if (f.due === 'soon') list = list.filter((i) => i.due_soon || i.overdue);
  const byDue = (/** @type {any} */ a, /** @type {any} */ b) => (ms(a.due_date) || Infinity) - (ms(b.due_date) || Infinity) || String(a.id).localeCompare(String(b.id));
  if (f.sort === 'name') list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar', { numeric: true }) || byDue(a, b));
  else list.sort(byDue);
  const size = Math.min(Math.max(Number(f.size) || PANEL_PAGE_SIZE, 1), 100);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(Math.max(Number(f.page) || 1, 1), pages);
  // optional-exempt: بنود تحكيم المحكّم، لا نشاط ولا ورشة تُعد
  return { items: list.slice((page - 1) * size, page * size), page, pages, total: list.length };
}

/**
 * بطاقة الدعوة لخبير في فريق دفعة: «بقي 2 من 5 مقاعد · نحو 8 مبادرات لكل محكّم · 7 أيام لكل مبادرة · تُغلق 12 ديسمبر».
 * mine: حالة عضويته. الموجز يظهر لمن قُبل أو رُشّح أو تطوع.
 * @param {any} settings @param {any[]} members @param {{ id: string, name: string }} cohort @param {number} initiatives @param {string} me @param {number} now
 */
export function callCard(settings, members, cohort, initiatives, me, now) {
  const s = effectiveSettings(settings);
  const mine = (members || []).find((m) => m.expert_id === me) || null;
  const accepted = (members || []).filter((m) => m.status === 'accepted').length;
  const left = seatsLeft(s, members);
  const state = callState(s, members, now);
  const load = expectedLoad(initiatives, s.per_initiative, Math.max(accepted, s.seats, 1));
  const parts = [PANEL_AR.seats(left, s.seats), PANEL_AR.load(load), PANEL_AR.days(s.review_days)];
  if (s.call_closes_at) parts.push(PANEL_AR.closes(String(s.call_closes_at).slice(0, 10)));
  const status = mine?.status || null;
  return {
    cohort_id: cohort.id, cohort: cohort.name, state, seats: s.seats, seats_left: left, load, review_days: s.review_days,
    line: parts.join(' · '), status, waiting: status === 'volunteered' && left === 0,
    brief_ack: !!mine?.brief_ack_at, brief_note: status ? s.brief_note || null : null,
    can: {
      volunteer: state !== 'closed' && (!status || status === 'declined'),
      withdraw: status === 'volunteered',
      accept_invite: status === 'invited',
      decline: status === 'invited' || status === 'accepted',
      ack: status === 'accepted' && !mine?.brief_ack_at,
    },
  };
}

/** انتقال العضوية من فعل المحكّم، أو null إن لم يجز. الحالة الجديدة ومتى يُقر بالموجز @param {string} op @param {string|null} status @param {string} state */
export function volunteerMove(op, status, state) {
  if (op === 'volunteer') return state !== 'closed' && (!status || status === 'declined') ? 'volunteered' : null;
  if (op === 'withdraw') return status === 'volunteered' ? 'declined' : null;
  if (op === 'accept_invite') return status === 'invited' ? 'accepted' : null;
  if (op === 'decline') return status === 'invited' || status === 'accepted' ? 'declined' : null;
  return null;
}

/** نص الملخص بعد التنظيف، أو رسالة الخطأ @param {unknown} raw */
export function cleanSummary(raw) {
  const t = String(raw ?? '').replace(/\r/g, '').trim().slice(0, SUMMARY_MAX);
  if (t.length < SUMMARY_MIN) return { error: PANEL_AR.summaryShort };
  return { text: t };
}

/** صف إشعار البند في مكانه: العنوان والمقتطف ومهلة «ينتظرك» بحسب الحدث @param {string} kind @param {{ name?: string, due?: string|null }} x */
export function noteOf(kind, x = {}) {
  const t = PANEL_AR.notes[kind];
  if (!t) return null;
  const action = ['assigned', 'due_soon', 'late', 'invited', 'summary'].includes(kind);
  return { title: t.title(x.name || ''), excerpt: t.body(x.name || ''), action, resolve: !action };
}
