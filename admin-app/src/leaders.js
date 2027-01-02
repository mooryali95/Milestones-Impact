// ════════════════════════════════════════════════════════════════
// تطبيق القادة: الاتصال بـ leaders-api والمسميات والحسابات المشتركة
// ════════════════════════════════════════════════════════════════
// توكن جلسة الإدارة نفسه يُرسل إلى leaders-api، فتتحقق منه في api_sessions.
import { BRAND } from '../../shared/js/brand.js';
import { isReadAction } from '../../supabase/functions/_shared/action-kinds.js';
import { noteWrite } from './query-cache.js';
import { post, session } from './api.js';
import { withIdentity } from './identity.js';

let onExpired = () => {};
export const setLeadersExpired = (fn) => { onExpired = fn; };

// الأوامر التي تغيّر ما ينتظر قرار الإدارة: بعد نجاحها تُحدَّث الأعداد على التبويبات وصندوق «ينتظرني» (pending.js).
// كل نوع في INBOX_KINDS له هنا أوامر قراره: الاعتماد والمتطلبات والنماذج، وطلبات انضمام الخبراء وطلبات الإسناد بلا مطابق،
// وطلبات الرعاية والحذف، وتأكيد الجلسات. المعاينة (dry_run) لا تكتب شيئًا فلا تُحدِّث
export const CHANGES_PENDING = new Set([
  'admin.approve', 'admin.approve-bulk', 'admin.review', 'admin.review-submission', 'admin.card-action', 'admin.review-bulk', 'admin.status', 'admin.reset-assessment',
  'admin.capstone-review',
  // قرار الإدارة على درجة قُيّمت (grade-wait.js): التظلّم، والرأي الثاني وإسناده وإلغاؤه
  'admin.capstone-appeal', 'admin.capstone-second-decide', 'admin.capstone-second-request', 'admin.capstone-second-cancel',
  // بقية ما يشمله سلّم الملكية (inbox-ladder.js): تحديث وثيقة معتمدة، وطلب تعديل البطاقة، والتقييم الختامي، وقائمة 360
  'admin.capstone-update', 'admin.card-reopen', 'admin.final-eval-vote', 'admin.final-eval-save', 'admin.f360-decide',
  'admin.expert-set-status', 'admin.expert-invite', 'admin.expert-match', 'admin.expert-assign',
  'admin.expert-request-cancel', 'admin.expert-request-retry', 'admin.expert-request-complete',
  // «غيّر الخبير» قرار الطلب المفتوح بلا عرض (expert_unoffered) وبلا مطابق: يعرضه فورًا فيخرج من الصندوق
  'admin.expert-reassign',
  'admin.sponsor-decide',
  // المطابقة مع Creem قد تسوّي المعلّقة، والقرار يقبلها أو يغلقها
  'admin.payment-held', 'admin.payment-reconcile',
  'admin.erasure-execute', 'admin.erasure-decline', 'admin.erasure-withdrawn',
  'admin.coaching-mark', 'admin.coaching-add',
  // تأكيد حضور الجلسة الجماعية وإلغاؤها يغيّران بند «جلسة جماعية تنتظر تأكيد الحضور»
  'admin.coaching-group-mark', 'admin.coaching-group-cancel', 'admin.coaching-group-remove',
  // تسجيل الحضور من الورقة يخرج صاحبه من «حضور لم يُسجَّل»، وتجاوز المرحلة كذلك
  'admin.workshop-mark', 'admin.workshop-mark-bulk',
  // تأكيد المقيّم أو رفضه يغيّر بند «مقيّم ينتظر التأكيد»
  'admin.rater-confirm',
  // لجنة التحكيم: قبول المتطوع والإسناد والإعادة والإغلاق تغيّر بنودها في الصندوق (المعاينة dry_run لا تغيّر)
  // إثبات المستوى: القراءة والحديث وحسم الاعتراض تخرج المشارك من الصندوق أو تبدّل ما ينتظره
  'admin.proof-read', 'admin.proof-talk', 'admin.proof-start', 'admin.proof-objection',
  'admin.panel-member', 'admin.panel-assign', 'admin.panel-release', 'admin.panel-unassign', 'admin.panel-close',
]);
export const changesPending = (action, body = {}) => CHANGES_PENDING.has(action) && !body?.dry_run;

// اسم الإجراء والتوكن آخر الجسم، فلا يكتب فوقهما حقل بالاسم نفسه في body (تدقيق الجاهزية، admin-core-1:
// كان فعل المرحلة action يحل محل admin.stage-override فيرد الخادم «إجراء غير معروف»)
// opts.signal: إلغاء قراءة لم تعد مطلوبة (AbortController في الشاشة). opts.keepalive: كتابة تكمل ولو أُغلقت الصفحة (undo-send.js)
export async function L(action, body = {}, opts = {}) {
  const d = await withIdentity(() => post('leaders-api', { ...body, action, token: session.load()?.token }, 'تعذّر الاتصال بالخادم', { ...(opts.signal && { signal: opts.signal }), ...(opts.keepalive && { keepalive: true }) }), isReadAction('leaders-api', action));
  if (!d.success && d.code === 'session') { session.clear(); onExpired(); }
  if (d.success && changesPending(action, body) && typeof window !== 'undefined') window.dispatchEvent(new Event('mi:pending'));
  if (d.success && !isReadAction('leaders-api', action)) noteWrite();
  return d;
}

// تذكرة مولّد PDF على الخادم بجلسة الإدارة (المرحلة 3ب): post لا L، فتعذّرها يرجع إلى بناء المتصفح ولا يُخرج المدير
export async function pdfTicket() {
  const token = session.load()?.token;
  if (!token) return null;
  const d = await post('leaders-api', { action: 'pdf.ticket', token }, 'تعذّر الاتصال بالخادم');
  return d?.success ? d.pdf || null : null;
}

import { DIM_AR as DIM, DIM_ROMAN, FUNNEL, LEVEL_AR as LVL, PARTICIPANT_STATUS as STATUS, PARTICIPANT_STATUS_TONE as STATUS_TONE, REQ_STATUS as REQ, SUBMISSION_STATUS_ADMIN } from '../../supabase/functions/leaders-api/labels.js';
import { SITES } from '../../supabase/functions/_shared/sites.js';

// الإطار بالعربية وحدها (المرحلة 2 من تصور اللوحة): DIM_AR اسمه، وDIM_ROMAN رقمه حيث يضيق المكان، بلا Milestone وImpact وLeadership
export { DIM, DIM_ROMAN, FUNNEL, LVL, STATUS, STATUS_TONE, REQ };
export const VIA = { link: 'رابط تسجيل الجهة', domain: 'نطاق الجهة (موقعها أو بريدها)', admin: 'نقل يدوي', none: 'غير محدد' };
export const SUB_ST = Object.fromEntries(Object.entries({ submitted: 'warn', reviewed: 'ok', returned: '', draft: '' }).map(([k, tone]) => [k, [SUBMISSION_STATUS_ADMIN[k], tone]]));
export const DIMS = Object.keys(DIM);
const LVLS = Object.keys(LVL);

// رمز المسار من الأطر الثلاثة: M1I1L2 = تأسيسي، تأسيسي، متوسط (27 مسارًا)
export function trackOf(levels) {
  const n = DIMS.map((d) => LVLS.indexOf(levels?.[d]) + 1);
  return n.every((x) => x > 0) ? `M${n[0]}I${n[1]}L${n[2]}` : null;
}
export const trackOfPlacements = (pl) => trackOf(Object.fromEntries((pl || []).map((x) => [x.dimension, x.level])));

export { date, dateOnly, dateTime, dayMonth, riyadhDate, timeOnly, weekTime } from './dates.js';
import { date } from './dates.js';

export const APP_URL = SITES.leaders;
export const inviteUrl = (o, c) => `${APP_URL}/j/${encodeURIComponent(o.invite_code || '')}${c ? `/${encodeURIComponent(c)}` : ''}`;
export const validCampaign = (c) => /^[a-z0-9_-]{1,40}$/.test(c);
export const orgColor = (o) => o?.color || BRAND.gold;
export const domainsOf = (o) => (Array.isArray(o?.domains) ? o.domains : []);


export function filterPeople(list, { q = '', track = '' }) {
  const s = q.trim().toLowerCase();
  return list.filter((p) => (!track || trackOfPlacements(p.placements) === track || p.track === track)
    && (!s || [p.full_name, p.email, p.job_title, p.organization_name, trackOfPlacements(p.placements) || p.track].join(' ').toLowerCase().includes(s)));
}

// ── ما يُقفل أثناء دفعة جارية (D07 وD06): معيار التسكين وإعداداته، وإعداد التقييم الختامي ──
// يقبله الخادم من المدير العام وحده بتعليل مكتوب يُحفظ في السجل (cohort_running). كانت الرسالة تَعِد بالاستثناء
// ولا مكان في اللوحة لكتابة التعليل (التدقيق 2026-11-11، admin-program-2).
export const RUNNING_REASON_MIN = 10;
// المدير العام: مصدر واحد لكل شاشة (الإعدادات، ونموذج الجهة، وتعليل الدفعة الجارية)
export const isSuperAdminUser = (u) => (u?.role_id || u?.role) === 'super_admin';
export const isSuperAdmin = () => isSuperAdminUser(session.load()?.user);
export const placementLockAr = (cohort) => `دفعة «${cohort}» جارية، فمعيار التسكين وإعدادات الحكم بالتغير مقفلة أثناءها: لا يعدّلها إلا المدير العام بتعليل مكتوب يُحفظ في السجل.`;
// send(extra) يرسل الطلب. عند cohort_running يُسأل المدير العام عن التعليل ويُعاد الإرسال به؛ ولغيره تبقى رسالة الخادم.
// الإلغاء يعيد { cancelled: true } فلا يُعرض خطأ.
export async function withRunningReason(send, ask, superAdmin = isSuperAdmin()) {
  const r = await send({});
  if (r.success || r.code !== 'cohort_running' || !superAdmin) return r;
  let short = '';
  for (;;) {
    const reason = await ask(`${r.message}.${short} بصفتك المدير العام اكتب تعليل التعديل (${RUNNING_REASON_MIN} أحرف على الأقل)، ويُحفظ في السجل:`, '', { ok: 'احفظ بالتعليل' });
    if (reason === null) return { success: false, cancelled: true };
    if (reason.trim().length >= RUNNING_REASON_MIN) return send({ reason: reason.trim() });
    short = ' التعليل أقصر من المطلوب.';
  }
}
