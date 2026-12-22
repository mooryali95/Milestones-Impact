// مسار المبادرة والتقييم الختامي للإدارة والمستشار (المرحلة 2.5): منطق خالص بلا قاعدة، مصدر واحد للخادم ولوحة الإدارة.
// المسار يُبنى من سجل التدقيق (لا يُعدَّل ولا يُحذف) ومن طوابع الوثيقة نفسها، فلا جدول ولا حقل جديد.
// ولكل خطوة: متى، ومن (اسم الفريق وصفته من دليل الفريق، ولا بريد في الناتج أبدًا: «الفريق» لمن لم يُعرف)، وبأي صفة،
// وكيف اعتُمدت (فرديًا، دفعة، بتأييد الراعي، تلقائيًا). القاعدة نفسها في journey-who.js وjourney-ledger.js (actorOf).

import { DECIDER_AR, doerKind, JOURNEY_WHO_AR } from './labels.js';
import { actorOf } from './journey-ledger.js';

// أفعال التدقيق التي يُقرأ منها المسار: قرارات الوثيقة، وقرارات الراعي، واعتماد البطاقة على تسليمها
export const PATH_ACTIONS = Object.freeze([
  'submission.review', 'capstone.submit', 'capstone.withdraw', 'capstone.return', 'capstone.accept',
  'capstone.sponsor-invite', 'capstone.sponsor-endorse', 'capstone.sponsor-decline',
  'capstone.approve-pending', 'capstone.approve-held', 'capstone.approve-waived', 'capstone.bulk-approve',
]);
const APPROVE_ACTIONS = ['capstone.approve-pending', 'capstone.approve-held', 'capstone.approve-waived', 'capstone.bulk-approve'];
// صفات المعتمد في عمود approved_role (ترحيل 20261204150000)
export const APPROVAL_ROLES = Object.freeze(['admin', 'advisor', 'supervisor', 'sponsor', 'system', 'deputy']);
export const APPROVAL_METHODS = Object.freeze(['single', 'bulk', 'auto', 'sponsor']);

export const PATH_STEP_AR = Object.freeze({
  card: 'بطاقة المبادرة', chapters: 'الفصول', submitted: 'التقديم', accepted: 'القبول', sponsor: 'تأييد الراعي', approved: 'الاعتماد',
});
export const PATH_ROLE_AR = Object.freeze({ participant: 'القائد', sponsor: 'الراعي', system: 'المنصة', ...DECIDER_AR });
// كيف اعتُمدت الوثيقة (قرار المالك 4). الدفعة اليوم زر «اعتمد المقبولات» (capstone.approve-pending)
export const APPROVAL_METHOD_AR = Object.freeze({ single: 'فرديًا', bulk: 'ضمن دفعة', sponsor: 'بتأييد الراعي', auto: 'تلقائيًا بعد المهلة', waived: 'دون تأييد الراعي' });

const last = (events, actions, since = null) => {
  let out = null;
  for (const e of events) {
    if (!actions.includes(e.action)) continue;
    if (since && String(e.created_at || '') < since) continue;
    if (!out || String(e.created_at || '') >= String(out.created_at || '')) out = e;
  }
  return out;
};
// صفة من قرر: after.as أولًا (المستشار من بوابته يُكتب system مع as)، ثم نوع الفاعل
const staffRole = (e) => doerKind(e?.after?.as || (e?.actor_type === 'admin' ? 'admin' : 'advisor'));
// بريد الفريق مرجعًا داخليًا وحده (لا يخرج)؛ الراعي والمشارك بالدور (ولا بريد «sponsor:» من approved_by)
const staffBy = (v) => (typeof v === 'string' && v.includes('@') && !v.startsWith('sponsor:') ? v : null);
// fb: ما يحل محل البريد بحسب مصدره: «الفريق» لفاعل من الفريق، و«الراعي» لاسم راعٍ كُتب بريدًا (فلا تُنسب خطوته إلى الفريق)
const noMail = (v, fb = JOURNEY_WHO_AR.team) => (typeof v === 'string' && v.includes('@') ? fb : v);

/** البُرُد التي يلزم حلّ أسمائها لخطوات الفريق في المسار (استعلام واحد لدليل الفريق)
 * @param {{ capstone?: any, events?: any[] }} [x] @returns {string[]} */
export function pathEmails({ capstone = null, events = [] } = {}) {
  const c = capstone || {};
  return [...new Set([...(events || []).map((e) => e?.actor), c.reviewed_by, c.approved_by]
    .map(staffBy).filter(Boolean).map((x) => String(x).trim().toLowerCase()))];
}

/** كيف اعتُمدت: من عمود approval_method أولًا (المصدر الواحد منذ المرحلة 5)، وإلا من فعل التدقيق، وإلا من approved_by.
 *  «دون تأييد الراعي» فرع من الفردي يُقرأ من سطر approve-waived */
export function approvalMethod(capstone, events = []) {
  if (!capstone?.approved_at) return null;
  const e = last(events, APPROVE_ACTIONS);
  const col = APPROVAL_METHODS.includes(capstone.approval_method) ? capstone.approval_method : null;
  if (col) return col === 'single' && e?.action === 'capstone.approve-waived' ? 'waived' : col;
  if (String(capstone.approved_by || '').startsWith('sponsor:')) return 'sponsor';
  if (e?.action === 'capstone.approve-pending' || e?.action === 'capstone.bulk-approve') return 'bulk';
  if (e?.action === 'capstone.approve-held' || capstone.approved_by === 'system') return 'auto';
  if (e?.action === 'capstone.approve-waived') return 'waived';
  return 'single';
}

/**
 * مسار المبادرة: بطاقة ← فصول ← تقديم ← قبول ← (تأييد الراعي حين يُشترط) ← اعتماد.
 * @param {{ capstone?: any, card?: { status?: string|null, reviewed_at?: string|null, submitted_at?: string|null, id?: string }|null, readiness?: number|null,
 *   cfg?: { sponsor_endorsement?: boolean, ready_min?: number }|null, events?: any[], participant?: { full_name?: string|null }|null, people?: Map<string, { name: string, role: string|null }> }} x
 * @returns {{ key: string, label: string, state: 'done'|'current'|'todo', at: string|null, by: string|null, by_role: string|null, method?: string|null, method_ar?: string|null, note?: string|null }[]}
 */
export function capstonePath({ capstone = null, card = null, readiness = null, cfg = null, events = [], participant = null, people = new Map() } = {}) {
  const c = capstone || {};
  const ev = (events || []).filter(Boolean);
  const st = String(c.status || 'draft');
  const leader = participant?.full_name || null;
  const steps = [];
  const push = (key, done, extra = {}) => steps.push({ key, label: PATH_STEP_AR[key], state: done ? 'done' : 'todo', at: null, by: null, by_role: null, ...extra });
  // من الفريق: الاسم والصفة من دليل الفريق (people)، والصفة من سجل التدقيق احتياطًا، و«الفريق» لمن لم يُعرف. البريد لا يخرج
  const staff = (raw, role) => {
    const mail = staffBy(raw);
    if (!mail) return { by: null, by_role: role };
    const a = actorOf(mail, { people, role });
    // الصفة التي تصرّف بها فعلًا (سجل التدقيق: after.as ونوع الفاعل) أولًا، ولقبه في الدليل حين لا يُعرف ذلك؛ والاسم من الدليل
    return { by: a?.name || JOURNEY_WHO_AR.team, by_role: role || a?.role || null };
  };

  // البطاقة: معتمدة على تسليمها (submission.review)، ومن اعتمدها بصفته
  const cardEv = card?.id ? last(ev.filter((e) => String(e.entity_id) === String(card.id)), ['submission.review']) : null;
  const cardDone = card?.status === 'reviewed';
  push('card', cardDone, cardDone ? { at: card.reviewed_at || cardEv?.created_at || null, ...staff(cardEv?.actor, cardEv ? PATH_ROLE_AR[staffRole(cardEv)] : null),
    note: cardEv?.after?.via === 'with_document' ? 'اعتُمدت مع الوثيقة' : null } : { note: card?.status === 'submitted' ? 'بانتظار الاعتماد' : card?.status === 'returned' ? 'أُعيدت للتحسين' : null });

  // الفصول: تكتمل ببلوغ حد الجاهزية أو بالتقديم
  const submittedOnce = !!c.submitted_at || ['submitted', 'returned', 'accepted', 'approved'].includes(st);
  const rd = Number.isFinite(Number(readiness)) ? Number(readiness) : null;
  const chaptersDone = submittedOnce || (rd != null && rd >= Number(cfg?.ready_min ?? 80));
  push('chapters', chaptersDone, { by: null, by_role: chaptersDone ? PATH_ROLE_AR.participant : null, note: rd != null ? `الجاهزية ${rd}٪` : null });

  // التقديم: آخر capstone.submit، والقائد فاعله
  const sub = last(ev, ['capstone.submit']);
  const inReview = ['submitted', 'accepted', 'approved'].includes(st);
  const ret = last(ev, ['capstone.return']);
  push('submitted', inReview, inReview || sub ? { at: c.submitted_at || sub?.created_at || null, by: leader, by_role: PATH_ROLE_AR.participant,
    note: st === 'returned' ? `أُعيدت للتحسين${ret ? ` (${PATH_ROLE_AR[staffRole(ret)]})` : ''}` : null } : {});

  // القبول: آخر capstone.accept وصفة من قبل
  const acc = last(ev, ['capstone.accept']);
  const accepted = ['accepted', 'approved'].includes(st);
  push('accepted', accepted, accepted ? { at: acc?.created_at || c.reviewed_at || null, ...staff(staffBy(acc?.actor) || staffBy(c.reviewed_by), acc ? PATH_ROLE_AR[staffRole(acc)] : null),
    note: c.score != null ? `بمعيار ${c.score} من 100` : null } : {});

  // تأييد الراعي حين يُشترط في البرنامج وحده
  if (cfg?.sponsor_endorsement) {
    const end = last(ev, ['capstone.sponsor-endorse']);
    const waived = last(ev, ['capstone.approve-waived']);
    const done = c.sponsor_status === 'endorsed' || !!c.sponsor_waived || (st === 'approved' && !!waived);
    push('sponsor', done, done
      ? (c.sponsor_status === 'endorsed' ? { at: c.sponsor_at || end?.created_at || null, by: noMail(c.sponsor_name || null, PATH_ROLE_AR.sponsor), by_role: PATH_ROLE_AR.sponsor }
        : { at: waived?.created_at || c.approved_at || null, ...staff(waived?.actor, waived ? PATH_ROLE_AR[staffRole(waived)] : null), note: 'أُعفي من التأييد' })
      : { note: c.sponsor_status === 'pending' ? 'بانتظار الراعي' : c.sponsor_status === 'declined' ? 'طلب الراعي تعديلًا' : null });
  }

  // الاعتماد: من وكيف (approved_by وفعل التدقيق)
  const approved = st === 'approved';
  const method = approvalMethod(c, ev);
  const apEv = last(ev, APPROVE_ACTIONS);
  const colRole = APPROVAL_ROLES.includes(c.approved_role) ? c.approved_role : null;
  const apRole = !approved ? null : colRole ? PATH_ROLE_AR[colRole] : method === 'sponsor' ? PATH_ROLE_AR.sponsor : method === 'auto' ? PATH_ROLE_AR.system
    : apEv ? PATH_ROLE_AR[staffRole(apEv)] : acc ? PATH_ROLE_AR[staffRole(acc)] : null;
  push('approved', approved, approved ? { at: c.approved_at || null, ...(method === 'sponsor' ? { by: noMail(c.sponsor_name || null, PATH_ROLE_AR.sponsor), by_role: apRole } : staff(c.approved_by, apRole)),
    method, method_ar: method ? APPROVAL_METHOD_AR[method] : null } : {});

  // الخطوة الحالية: أول ما لم يتم
  const cur = steps.find((s) => s.state !== 'done');
  if (cur) cur.state = 'current';
  // حارس أخير: لا بريد في أي حقل نصي من الخطوة (اسم الراعي أو القائد إن كُتب بريدًا)
  return steps.map((s) => ({ ...s, by: noMail(s.by), by_role: noMail(s.by_role), note: noMail(s.note) }));
}

/** «الإعادة المتاحة: {max-used} من {max}» */
export function returnsLeft(capstone, cfg) {
  const max = Math.max(0, Number(cfg?.max_revisions ?? 0) || 0);
  const used = Math.max(0, Number(capstone?.revisions || 0) || 0);
  return { used, max, left: Math.max(0, max - used) };
}
export const returnsLeftAr = (r) => (r ? `الإعادة المتاحة: ${r.left} من ${r.max}` : '');

// ── التقييم الختامي للإدارة والمستشار (قرار المالك 3) ──
const SUBMITTED = ['submitted', 'returned', 'accepted', 'approved'];
/** هل قُدّمت الوثيقة مرة على الأقل؟ */
export const docSubmitted = (row) => !!row?.submitted_at || SUBMITTED.includes(String(row?.status || row?.capstone_status || ''));
/** يظهر التقييم الختامي قبل التقديم بإعداد البرنامج وحده (show_final_before_submit، الافتراض true)، وبعده دائمًا */
export const finalScoreVisible = (row, cfg) => docSubmitted(row) || cfg?.show_final_before_submit !== false;

/**
 * التقييم الختامي كما يُعرض للإدارة والمستشار: null إن حُجب، وإلا هو نفسه مع partial وما لم يُقس.
 * جزئي: قبل التقديم، أو تغطية الأوزان دون 100٪، أو مكوّن بلا قيمة.
 * @param {{ score?: number|null, coverage?: number|null, components?: { label?: string, value?: number|null }[] }|null} leader
 */
export function finalScoreView(leader, row, cfg) {
  if (!leader) return null;
  if (!finalScoreVisible(row, cfg)) return null;
  const unmeasured = (leader.components || []).filter((x) => x?.value == null).map((x) => x.label || '');
  const before = !docSubmitted(row);
  const cov = leader.coverage == null ? null : Number(leader.coverage);
  const partial = before || unmeasured.length > 0 || (cov != null && cov < 100);
  return { ...leader, partial, unmeasured, before_submit: before, partial_note: partial ? finalPartialNote({ unmeasured, before, coverage: cov }) : null };
}
/** سطر التلميح لشارة «جزئي» */
export function finalPartialNote({ unmeasured = [], before = false, coverage = null } = {}) {
  const parts = [];
  if (before) parts.push('الوثيقة لم تُقدَّم بعد');
  if (unmeasured.length) parts.push(`لم يُقس بعد: ${unmeasured.filter(Boolean).join('، ')}`);
  if (coverage != null && coverage < 100) parts.push(`تغطية الأوزان ${coverage}٪`);
  return parts.join('. ') || null;
}

// سطر الاعتماد في صفحة المبادرة (المرحلة 5، قرار المالك 4): «اعتمدها {الاسم} ({الصفة}) في {التاريخ} · {فردي|ضمن دفعة}».
// الإدارة بلا اسم بصفتها وحدها، والتلقائي بلا فاعل. date: التاريخ منسقًا من الواجهة
// deputy: سطر الاعتماد في شاشة الإدارة وحدها، فلا يُنسب اعتماد النائب إلى الإدارة
export const APPROVAL_ROLE_AR = Object.freeze({ admin: 'الإدارة', deputy: DECIDER_AR.deputy, advisor: 'المستشار', supervisor: DECIDER_AR.supervisor, sponsor: 'الراعي', system: 'تلقائيًا' });
export const APPROVAL_METHOD_LINE_AR = Object.freeze({ single: 'فردي', waived: 'فردي', bulk: 'ضمن دفعة', auto: 'تلقائي بعد المهلة', sponsor: 'بتأييد الراعي' });
export function approvalLineAr(a, date = '') {
  if (!a) return '';
  const when = date ? ` في ${date}` : '';
  const how = APPROVAL_METHOD_LINE_AR[a.method] ? ` · ${APPROVAL_METHOD_LINE_AR[a.method]}` : '';
  if (a.role === 'system' || a.method === 'auto') return `اعتُمدت تلقائيًا${when}${how}`;
  const role = APPROVAL_ROLE_AR[a.role] || APPROVAL_ROLE_AR.admin;
  return a.name ? `اعتمدها ${a.name} (${role})${when}${how}` : `${role === APPROVAL_ROLE_AR.admin ? 'اعتمدتها' : 'اعتمدها'} ${role}${when}${how}`;
}
