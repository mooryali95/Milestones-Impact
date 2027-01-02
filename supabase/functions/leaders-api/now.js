// ════════════════════════════════════════════════════════════════
// «أين هو الآن»: أربع حقائق عن المشارك في سطر واحد، لملفه في الإدارة ولعمود «بانتظار» في قائمة المشاركين
// ════════════════════════════════════════════════════════════════
// دالة نقية واحدة (المرحلة 2 من تصور ملف المشارك، 2026-11-24): الخادم يمرر ما قرأه، والواجهة تعرض ولا تحسب.
// المرحلة من currentStages (ما يراه المشارك في رحلته)، والانتظار من حالات التسليم في جداولها، وآخر نشاط من
// last_active_at، والتالي من أقرب جلسة توجيه محجوزة وإلا أقرب معلم مستحق. لا يُخزَّن شيء.
import { effectiveDue } from './due-extensions.js';
import { attendanceHold, currentStages, GAP_AR, handedIn, STAGE_GRACE_DAYS } from './journey-map.js';
import { countAr } from './labels.js';
import { STUCK_STEPS } from './onboarding.js';

const DAY = 864e5;
// «متوقف» تعريف واحد لكل الإدارة: الخطوة التالية بيد المشارك ولا نشاط له منذ أكثر من IDLE_WARN_DAYS يومًا (يظهر في اليوم الحادي عشر).
// لا يُعد متوقفًا: من ينتظر الإدارة أو الخبير، ومن أتم أو خرج، ومن سجّل منذ عشرة أيام أو أقل. وهو وحده ما يُلوَّن بالأحمر
export const IDLE_WARN_DAYS = 10;
/** @param {any} p صف المشارك وعليه waiting.verdict من whereNow */
export const isStopped = (p) => p?.waiting?.verdict?.state === 'stuck';
// قبل الاعتماد: القرار عند الإدارة (حالات المشارك في labels.js)
const BEFORE_APPROVAL = ['registered', 'profiled', 'assessing'];

const n = (xs, st, pick = () => true) => (xs || []).filter((x) => x?.status === st && pick(x)).length;
const chapter = (m) => m?.learning_models?.capstone_sort != null || m?.chapter === true;

/** ما ينتظر من، من حالات التسليم في جداولها. المصدر نفسه للملف وللقائمة
 * @param {{ status?: string, requirements?: {status:string}[], models?: any[], capstone?: {status?:string}|null }} x */
export function waitingCounts({ status = null, requirements = [], models = [], capstone = null } = {}) {
  const admin = {
    decision: status === 'pending_approval' ? 1 : 0,
    journey: n(requirements, 'submitted'),
    learning: n(models, 'submitted', (m) => !chapter(m)),
    initiative: n(models, 'submitted', chapter) + (capstone?.status === 'submitted' ? 1 : 0),
  };
  const participant = {
    journey: n(requirements, 'returned'),
    learning: n(models, 'returned', (m) => !chapter(m)),
    initiative: n(models, 'returned', chapter) + (capstone?.status === 'returned' ? 1 : 0),
  };
  return { admin, participant };
}
// المبادرة من مصدريها: البطاقة تسليم نموذج initiative-charter، والوثيقة صف capstones. ما لم يُسلَّم بعد لا يظهر في
// waitingCounts (يعد المسلَّم والمُعاد وحدهما)، فكان الملف يقول «لا شيء معلق» والعمل متوقف عند المشارك (تصور 2026-12-13)
export const CARD_KEY = 'initiative-charter';
const DOC_SENT = ['submitted', 'accepted', 'approved'];
/** @param {any[]} models @param {any} capstone */
export function initiativeOf(models = [], capstone = null) {
  const c = (models || []).find((m) => m?.learning_models?.key === CARD_KEY) || null;
  return {
    card: c ? { status: c.status || 'draft', at: c.updated_at || c.submitted_at || null } : null,
    doc: capstone ? { status: capstone.status || 'draft', at: capstone.updated_at || null, readiness: typeof capstone.readiness === 'number' ? capstone.readiness : null } : null,
  };
}
/** ما ينتظر المشارك في مبادرته ولم يسلّمه بعد. المسلَّم والمُعاد يعدّهما waitingCounts فلا يُعدّان هنا */
export function initiativePending(ini) {
  if (!ini || (!ini.card && !ini.doc)) return null;
  const card = ini.card;
  if (card && !['reviewed', 'submitted', 'returned'].includes(card.status)) return { text: 'المشارك: بطاقة المبادرة لم تُسلَّم', since: card.at, tab: 'initiative' };
  if ((!card || card.status === 'reviewed') && ini.doc && !DOC_SENT.includes(ini.doc.status) && ini.doc.status !== 'returned') {
    const r = ini.doc.readiness;
    return { text: `المشارك: وثيقة المبادرة لم تُقدَّم${r != null ? ` (جاهزيتها ${Math.round(r)}٪)` : ''}`, since: ini.doc.at, tab: 'initiative' };
  }
  return null;
}
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const firstTab = (o) => Object.entries(o).find(([, v]) => v > 0)?.[0] || null;

/** الأسبوع الحالي من عدد أسابيع الدفعة، إن كان لها تاريخ بدء وبدأت. الدفعة المفتوحة بلا أسابيع */
export function weekOf(cohort, now = Date.now()) {
  if (!cohort?.starts_on || cohort.is_default) return null;
  const start = Date.parse(cohort.starts_on);
  if (!Number.isFinite(start) || now < start) return null;
  const end = cohort.ends_on ? Date.parse(cohort.ends_on) : NaN;
  const of = Number.isFinite(end) && end > start ? Math.ceil((end - start + DAY) / (7 * DAY)) : null;
  const week = Math.floor((now - start) / (7 * DAY)) + 1;
  return { week: of ? Math.min(week, of) : week, of };
}

/**
 * @param {{ participant: any, onboarding?: any, journey?: any[], cohort?: any, waiting?: ReturnType<typeof waitingCounts>, sessions?: any[], milestones?: any[], initiative?: ReturnType<typeof initiativeOf> | null }} x
 * @returns {{ stage: {text:string, week:number|null, of:number|null, tab:string}, waiting_on: {who:'admin'|'participant'|null, n:number, text:string, tab:string|null, since?:string|null},
 *   last_activity: {at:string|null, days:number|null, quiet_days:number|null, tone:'warn'|null, text:string, tab:string}, next: {text:string, at:string|null, tab:string|null}, verdict: {state:string, who?:string|null, text:string, tab?:string|null} }}
 */
export function whereNow({ participant: p = {}, onboarding = null, journey = [], cohort = null, waiting, sessions = [], milestones = [], initiative = null }, now = Date.now()) {
  // المرحلة
  const cur = currentStages(journey);
  const done = journey.length > 0 && journey.every((s) => s.status === 'done' || s.status === 'skipped');
  const names = cur.stage?.status === 'active' ? cur.stages.map((s) => s.title_ar).join(' و') : null;
  const w = weekOf(cohort, now);
  const stageText = p.status === 'pending_approval' ? 'بانتظار اعتماد المسار'
    : BEFORE_APPROVAL.includes(p.status) ? 'لم يكمل التسجيل والقياس'
    : names || (done ? 'أتم الرحلة' : journey.length ? 'لم تُفتح مرحلة بعد' : 'بلا رحلة بعد');
  const stage = { text: stageText, week: w?.week ?? null, of: w?.of ?? null, tab: BEFORE_APPROVAL.includes(p.status) || p.status === 'pending_approval' ? 'decision' : 'journey' };

  // بانتظار من: الإدارة أولًا (ما ينتظر قرارها يوقفه)، ثم المشارك (ما أُعيد له)
  const wa = waiting || waitingCounts({});
  const na = sum(wa.admin), np = sum(wa.participant);
  const waiting_on0 = na ? { who: 'admin', n: na, text: wa.admin.decision ? 'قرارك: اعتماد المسار' : `مراجعتك: ${countAr(na, 'بند واحد', 'بندان', 'بنود', 'بندًا')}`, tab: firstTab(wa.admin) }
    : np ? { who: 'participant', n: np, text: `المشارك: ${countAr(np, 'بند أُعيد له', 'بندان أُعيدا له', 'بنود أُعيدت له', 'بندًا أُعيد له')}`, tab: firstTab(wa.participant) }
    : null;
  const live = !['withdrawn', 'suspended', 'completed', 'graduated', 'pending_approval', ...BEFORE_APPROVAL].includes(p.status);
  const ip = !waiting_on0 && live ? initiativePending(initiative) : null;
  // لا شيء بيده وحضوره لم يُسجَّل: هو عند الإدارة، لا «لا شيء معلق»
  const hold = !waiting_on0 && live ? attendanceHold(journey, new Date(now)) : null;
  const waiting_on = waiting_on0 || (hold ? { who: 'admin', n: 1, text: `قرارك: ${GAP_AR[hold.kind]}`, tab: 'journey' } : null) || (ip ? { who: 'participant', n: 1, text: ip.text, tab: ip.tab, since: ip.since || null } : { who: null, n: 0, text: 'لا شيء معلق', tab: null });

  // آخر نشاط
  const at = p.last_active_at || p.last_login_at || null;
  const t = at ? Date.parse(at) : NaN;
  const days = Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / DAY)) : null;
  // من لم يدخل بعد يُعد سكوته من يوم تسجيله، فلا يكون من سجّل اليوم متوقفًا
  const q = Number.isFinite(t) ? t : Date.parse(p.created_at || '');
  const quiet_days = Number.isFinite(q) ? Math.max(0, Math.floor((now - q) / DAY)) : null;
  const active = !['withdrawn', 'suspended', 'completed', 'graduated'].includes(p.status);
  const last_activity = {
    at, days, quiet_days, tab: 'log',
    tone: active && (quiet_days == null || quiet_days > IDLE_WARN_DAYS) ? 'warn' : null,
    text: days == null ? 'لم يدخل بعد' : days === 0 ? 'اليوم' : days === 1 ? 'أمس' : `منذ ${countAr(days, 'يوم', 'يومين', 'أيام', 'يومًا')}`,
  };

  // التالي: أقرب جلسة محجوزة لم تبدأ، وإلا أقرب معلم لم يتم
  const iso = new Date(now).toISOString();
  const s = (sessions || []).filter((x) => x?.status === 'booked' && String(x.starts_at || '') > iso).sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))[0];
  const m = (milestones || []).filter((x) => x && !x.done && x.due).sort((a, b) => String(a.due).localeCompare(String(b.due)))[0];
  const next = s ? { text: `جلسة توجيه${s.expert ? ` مع ${s.expert}` : ''}`, at: s.starts_at, tab: 'initiative' }
    : m ? { text: `${String(m.due) < iso.slice(0, 10) ? 'متأخر: ' : ''}${m.title_ar || m.title || 'مَعلم'}`, at: m.due, tab: 'journey' }
    : { text: 'لا موعد قادم', at: null, tab: null };

  return { stage, waiting_on, last_activity, next, verdict: verdictOf({ waiting_on, last_activity, cohort, live, now, sprint: overdueSprint(journey, now),
    before: BEFORE_APPROVAL.includes(p.status) && STUCK_STEPS.includes(onboarding?.step) ? onboarding.label || stageText : null,
    finished: initiative?.doc?.status === 'approved' }) };
}

/** أقدم سبرنت انتهى موعده وبقي فيه عمل بيد المشارك: { title, days } أو null. ما سلّمه وينتظر غيره ليس تأخرًا، والتمديد (due_ext) يُحترم.
 * رحلة بلا سبرنتات: null دائمًا، فحكمها كما كان @param {any[]} journey @returns {{ title: string, days: number }|null} */
export function overdueSprint(journey, now = Date.now()) {
  const today = Math.floor((now + 3 * 36e5) / DAY); // يوم الرياض
  for (const s of journey || []) {
    if (!s?.sprint || s.status !== 'active' || !s.window?.to || handedIn(s, new Date(now))) continue;
    const days = today - Math.floor(Date.parse(`${effectiveDue(s.window.to, s.due_ext)}T00:00:00Z`) / DAY);
    // المهلة نفسها التي تحسب بها متابعة الدفعة والبريد، فلا يكون متأخرًا في شاشة وفي موعده في أخرى
    if (days > STAGE_GRACE_DAYS) return { title: s.title_ar, days };
  }
  return null;
}

/** الحكم الواحد فوق الحقائق الأربع: على المسار، أو متأخر، أو متوقف، وعند من (تصور 2026-12-13، المرحلة 1).
 * متوقف: عمل معلق عند المشارك بلا نشاط منذ IDLE_WARN_DAYS. متأخر: عمل معلق عنده وبقي على نهاية الدفعة LATE_DAYS أو أقل.
 * وفي رحلة السبرنتات: متأخر من انتهى موعد سبرنته وبقي فيه عمل بيده (sprint من overdueSprint)، فلا يُنتظر قرب نهاية الدفعة ليُرى.
 * ما ينتظر الإدارة حكمه «بانتظار قرارك» فالكرة عندها لا عند المشارك */
export const LATE_DAYS = 14;
export function verdictOf({ waiting_on, last_activity, cohort = null, live = true, now = Date.now(), sprint = /** @type {{ title: string, days: number }|null} */ (null), before = /** @type {string|null} */ (null), finished = false }) {
  const end = cohort?.ends_on && !cohort.is_default ? Date.parse(cohort.ends_on) : NaN;
  const left = Number.isFinite(end) ? Math.ceil((end + DAY - now) / DAY) : null;
  const quiet = 'quiet_days' in last_activity ? last_activity.quiet_days : last_activity.days;
  const idle = quiet == null || quiet > IDLE_WARN_DAYS;
  const idleText = last_activity.days == null ? 'ولم يدخل بعد' : `ولا نشاط ${last_activity.text}`;
  if (waiting_on.who === 'admin') return { state: 'admin', who: 'admin', text: `بانتظار قرارك: ${waiting_on.text.replace(/^(قرارك|مراجعتك): /, '')}`, tab: waiting_on.tab };
  // قبل الاعتماد: خطوة التسجيل أو القياس بيده، فإن سكت عنها فهو متوقف كغيره
  if (before) return idle ? { state: 'stuck', who: 'participant', text: `متوقف عند المشارك: ${before} ${idleText}`, tab: 'decision' } : { state: 'none', text: '' };
  if (!live) return { state: 'none', text: '' };
  if (sprint && !idle) return { state: 'late', who: 'participant', text: `متأخر: لم يكمل «${sprint.title}»، وانتهى موعده منذ ${countAr(sprint.days, 'يوم', 'يومين', 'أيام', 'يومًا')}`, tab: 'journey' };
  if (waiting_on.who === 'participant') {
    const what = waiting_on.text.replace(/^المشارك: /, '');
    if (idle) return { state: 'stuck', who: 'participant', text: `متوقف عند المشارك: ${what} ${idleText}`, tab: waiting_on.tab };
    if (left != null && left <= LATE_DAYS) return { state: 'late', who: 'participant', text: `متأخر: ${what}، و${left <= 0 ? 'انتهت الدفعة' : `بقي ${countAr(left, 'يوم', 'يومان', 'أيام', 'يومًا')} على نهاية الدفعة`}`, tab: waiting_on.tab };
    return { state: 'on_track', who: 'participant', text: `على المسار: ${what}`, tab: waiting_on.tab };
  }
  // اعتُمدت مبادرته ولا شيء معلق عليه: انقطاعه ليس توقفًا
  if (finished && !sprint) return { state: 'on_track', who: null, text: 'على المسار', tab: null };
  if (idle) return { state: 'stuck', who: 'participant', text: sprint ? `متوقف عند المشارك: «${sprint.title}» لم يكتمل ${idleText}` : `متوقف: لا عمل معلق ${idleText}`, tab: sprint ? 'journey' : 'log' };
  return { state: 'on_track', who: null, text: 'على المسار', tab: null };
}
