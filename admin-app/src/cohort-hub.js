// ════════════════════════════════════════════════════════════════
// ملف الدفعة: كل ما يلزم لتعمل الدفعة، بندًا بندًا، مع زر الضبط لكل بند (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// لا يخزّن شيئًا ولا يكرر قاعدة: البنود نفسها (الالتحاق والبرنامج والمدة والجدول والمستشار والجلسات والأعضاء والاعتماد)
// في الخادم (cohort-readiness.js)، يقرؤها ملف الدفعة هنا ونبض الدفعات في «مكتب اليوم»، ويُضاف هنا رابط التسجيل وحده.
import { orgCohort } from '../../supabase/functions/leaders-api/logic.js';
import { orgCurrentCohort } from '../../supabase/functions/leaders-api/cohort-intake.js';
import { cohortKind, cohortReadiness } from '../../supabase/functions/leaders-api/cohort-readiness.js';
import { inviteUrl } from './leaders.js';
import { cohortErrors } from './methodology.js';
import { dayLong, dayOnly } from './dates.js';
import { peopleAr } from './cohort-now.js';
import { expertsAr } from './team.js';
import { countAr, VERSION_LOCK_AR } from '../../supabase/functions/leaders-api/labels.js';
import { undatedAr, usesHandbook } from '../../supabase/functions/leaders-api/cohort-setup.js';
import { planDaysOf, planPinned, planSchedule } from '../../supabase/functions/leaders-api/stage-windows.js';

export const KIND_AR = {
  org: 'دفعة جهة: يدخلها تلقائيًا كل من يسجّل برابط تسجيل الجهة',
  open: 'الدفعة المفتوحة: يدخلها تلقائيًا كل من يسجّل بلا جهة',
  individuals: 'دفعة أفراد: لا رابط لها، يدخلها من تلحقه بها يدويًا',
};

// قواعد البنود في الخادم (cohort-readiness.js)، يقرؤها ملف الدفعة ونبض الدفعات في «مكتب اليوم»
export { cohortKind, cohortReadiness, hubSummary, intake } from '../../supabase/functions/leaders-api/cohort-readiness.js';

// أسماء بنود الجاهزية في اللوحة كلها: «الإعداد» و«المتابعة» وقائمة الدفعات ومعالج الدفعة الجديدة. وأسماء الخادم تبقى له ولاختباراته
export const SETUP_TITLE_AR = { intake: 'التسجيل', program: 'البرنامج', period: 'مدة الدفعة', schedule: 'خطة المراحل', advisor: 'مستشار الدفعة', sessions: 'الجلسات', members: 'الأعضاء', approval: 'اعتماد المسارات' };
const setupTitle = (i) => SETUP_TITLE_AR[i.key] || i.title;

/** ملف الدفعة: بنود جاهزيتها (cohortReadiness) بأسمائها ورابط تسجيل جهتها
 * @param {{ cohort: any, cohorts?: any[], orgs?: any[], programs?: any[] }} d */
export function cohortHub(d) {
  if (!d?.cohort) return { kind: null, link: null, items: [] };
  const r = cohortReadiness(d);
  const items = r.items.map((i) => ({ ...i, title: setupTitle(i) }));
  const link = r.org?.invite_code && r.org.status === 'active' ? inviteUrl(r.org) : null;
  // تنبيه غير مانع (لا يدخل عدّ الجاهزية): نائب الفريق بانتظار اعتماد مدير ثانٍ
  const deputyNote = d.cohort.deputy_pending === true ? DEPUTY_PENDING_AR.note : null;
  return { ...r, items, link, deputyNote };
}

export const DEPUTY_PENDING_AR = {
  chip: 'نائب بانتظار الاعتماد',
  note: 'نائب الفريق بانتظار الاعتماد: لا يقرّر حتى يعتمده شخص آخر من الإدارة.',
  count: (n) => countAr(n, 'دفعة واحدة فيها نائب بانتظار الاعتماد', 'دفعتان فيهما نائب بانتظار الاعتماد', 'دفعات فيها نائب بانتظار الاعتماد', 'دفعة فيها نائب بانتظار الاعتماد'),
};
/** عدد الدفعات التي فيها نائب بانتظار الاعتماد */
export const deputyPendingCount = (cohorts = []) => cohorts.filter((c) => c?.deputy_pending === true).length;

// اسم نافذة CohortVisibility في اللوحة (قرار المالك: كانت «الرؤية»)
export const VIS_AR = 'ما يراه المستشار والخبير';
export const IDENT_AR = 'هويتها في وثيقة المبادرة';
// اسم فعل البند في «المتابعة» وفي «قبل الدفعة القادمة»، وما يفتحه من يطّلع ولا يكتب
export const ACTION_LABEL = {
  edit: 'تحرير الدفعة', plan: 'افتح الرحلة', team: 'افتح الفريق', participants: 'المشاركون', approve: 'اعتمد المسارات',
  org: 'افتح الجهة', other: 'افتح الدفعة الأحدث', journey: 'حرّر الرحلة', upgrade: 'رقِّ النسخة', pin: 'اربطها بنسخة', activities: 'أضف جلسة',
};
export const OPEN_TO_ALL = new Set(['participants', 'approve', 'org', 'other', 'journey', 'activities', 'team', 'plan']);

// ══ تبويب «الإعداد»: الناقص بفعله، والمكتمل بقيمته الحالية ══
const joinAr = (xs) => xs.filter(Boolean).join('، ');
// نص بند الجاهزية من الخادم بتواريخه المخزنة (2026-09-10) وفواصله النقطية: يُعرض بتواريخ مقروءة وفاصلة
export const plain = (t) => String(t || '').replace(/\d{4}-\d{2}-\d{2}/g, (d) => dayOnly(d)).replaceAll(' · ', '، ');
const THINGS = ['ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'];
const thingsAr = (n) => (n === 1 ? 'أمر واحد' : n === 2 ? 'أمران' : THINGS[n - 3] ? `${THINGS[n - 3]} أمور` : `${n} أمرًا`);
/** الجملة الأولى في التبويب. ما لم يُفحص لا يقال معه «مكتملة» (hubSummary) */
export const setupLead = (hub) => (hub.missing ? `${hub.missing > 2 ? 'بقيت' : 'بقي'} ${thingsAr(hub.missing)} لتكتمل الدفعة` : hub.unchecked ? 'لم تُفحص الجلسات' : 'الدفعة مكتملة الإعداد');
export const doneLead = (n) => (n === 1 ? 'أمر واحد اكتمل' : n === 2 ? 'أمران اكتملا' : `${thingsAr(n)} اكتملت`);

const enrolledAr = (n) => (!n ? '' : n === 1 ? 'واحد أُلحق يدويًا' : n === 2 ? 'اثنان أُلحقا يدويًا' : `${n} أُلحقوا يدويًا`);
// من يطّلع لا يعتمد، فلا يُقال له «اعتمادك»
const waitAr = (n, mine) => `${n === 1 ? 'مشارك واحد لا يرى رحلته' : n === 2 ? 'اثنان لا يريان رحلتهما' : `${n} لا يرون رحلتهم`} قبل ${mine ? 'اعتمادك' : 'الاعتماد'}.`;
const theirs = (n, one, two, many) => (n === 1 ? one : n === 2 ? two : many);

// فعل البند الناقص باسم ما يفعله: لمن يكتب، ثم لمن يطّلع (يفتح المكان ولا يَعِد بفعل)
const FIX_AR = { ...ACTION_LABEL, edit: 'حرّر الدفعة', participants: 'افتح المشاركين' };
const SEE_AR = { ...FIX_AR, journey: 'افتح الرحلة', activities: 'افتح الجلسات' };
function fixOf(x, c, canWrite) {
  if (!x.action || (!canWrite && !OPEN_TO_ALL.has(x.action))) return null;
  const n = Number(c.pending_approval) || 0;
  if (x.key === 'approval') return { run: 'approve', label: canWrite ? theirs(n, 'اعتمد المسار', 'اعتمد المسارين', 'اعتمد المسارات') : theirs(n, 'اعرض الاسم', 'اعرض الاسمين', 'اعرض الأسماء') };
  // الدفعة المفتوحة بلا فريق خاص (team.ts يرفض الإضافة)، فلا وعد بتعيين فيها
  if (x.key === 'advisor') return canWrite && !c.is_default ? { run: 'advisor', label: c.advisor_expert_id ? 'غيّر المستشار' : 'عيّن مستشارًا' } : { run: 'team', label: SEE_AR.team, soft: true };
  if (canWrite && x.action === 'edit' && x.key === 'period') return { run: 'edit', label: 'حدّد المدة' };
  if (canWrite && x.action === 'edit' && x.key === 'schedule') return { run: 'edit', label: 'حدّد تاريخ البداية' };
  return { run: x.action, label: (canWrite ? FIX_AR : SEE_AR)[x.action] };
}
const missingAr = (x, c, state, canWrite) => {
  if (x.key === 'approval') return waitAr(Number(c.pending_approval) || 0, canWrite);
  if (x.key === 'advisor' && !c.advisor_expert_id) return 'لا أحد في هذا الدور بعد.';
  // ما كان يُقرأ في «عن الدفعة» ولا مكان له حين يكون بنده ناقصًا: الحالة مع المدة، والملحقون يدويًا مع الأعضاء
  return [plain(x.detail).replace(/[.،\s]+$/, ''), x.key === 'period' && state ? `حالها: ${state}` : x.key === 'members' ? enrolledAr(Number(c.enrolled) || 0) : ''].filter(Boolean).map((t) => `${t}.`).join(' ');
};

// قيمة البند المكتمل، وما يُعرف معها، والمكان الذي يفتحه. كيف يُدخل ما بلا رابط يقوله العمود الجانبي (KIND_AR) فلا يُكرر في «التسجيل»
function valueOf(x, { c, kind, name, program, version, newer, state }) {
  const n = Number(c.members) || 0;
  switch (x.key) {
    case 'intake': return c.status === 'closed' ? { value: 'مغلق', note: 'لا تستقبل أحدًا', open: 'edit' }
      : kind === 'org' ? { value: 'مفتوح برابط تسجيل الجهة', note: 'من يسجّل به يدخلها تلقائيًا', open: 'org' }
        : kind === 'open' ? { value: 'مفتوح لمن بلا جهة', note: '', open: 'edit' } : { value: 'بإلحاق يدوي', note: '', open: 'participants' };
    case 'program': return { value: joinAr([name, version && `النسخة ${version.number}`]), open: 'journey', upgrade: x.action === 'upgrade',
      note: joinAr([program?.requirements > 0 && countAr(program.requirements, 'متطلب واحد', 'متطلبان', 'متطلبات', 'متطلبًا'), newer && `والأحدث النسخة ${newer.number}`]), locked: !!c.version_locked && VERSION_LOCK_AR.chip };
    case 'period': return { value: `${dayOnly(c.starts_on)} إلى ${dayOnly(c.ends_on)}`, note: state, open: 'edit' };
    case 'schedule': {
      if (c.is_default) return { value: 'بمدد البرنامج', note: 'من دخول كل مشارك', open: 'plan' };
      const plan = Object.values(planSchedule(c));
      const pinned = plan.filter(planPinned).length;
      const days = plan.filter((e) => !planPinned(e) && planDaysOf(e) != null).length;
      return { value: days ? `${countAr(days, 'مرحلة واحدة', 'مرحلتان', 'مراحل', 'مرحلة')} بمدة خاصة` : 'بمدد البرنامج', note: pinned ? `${countAr(pinned, 'مرحلة واحدة مثبتة', 'مرحلتان مثبتتان', 'مراحل مثبتة', 'مرحلة مثبتة')} بتاريخ` : '', open: 'plan' };
    }
    case 'advisor': { const t = (c.team_expert_ids || []).filter((id) => id !== c.advisor_expert_id).length; return { value: c.advisor_name || 'معيّن', note: t ? `ومعه ${expertsAr(t)} في الفريق` : '', open: 'team' }; }
    case 'sessions': {
      const p = c.session_plan, up = Number(c.upcoming_sessions) || 0, u = Math.min(Number(c.undated_sessions) || 0, up);
      if (p) return p.total ? { value: `${p.set} من ${p.total} لها موعد أو طريق حجز`, note: p.later?.length ? `${countAr(p.later.length, 'موعد واحد', 'موعدان', 'مواعيد', 'موعدًا')} يُحدد لاحقًا` : '', open: 'activities' } : { value: 'لا تلزمها جلسات', note: '', open: 'activities' };
      if (up) return { value: `${countAr(up, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة')} قادمة أو حديثة`, note: u ? undatedAr(u) : '', open: 'activities' };
      return usesHandbook(c) ? { value: 'بصيغة الكتاب', note: 'يكتمل التدريب بالقراءة', open: 'activities' } : { value: plain(x.detail), note: '', open: 'activities' };
    }
    case 'members': return { value: Number(c.capacity) > 0 ? `${n} من ${countAr(Number(c.capacity), 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')}` : peopleAr(n), note: enrolledAr(Number(c.enrolled) || 0), open: 'participants' };
    case 'approval': return { value: 'لا أحد ينتظر', note: '', open: 'participants' };
    default: return { value: plain(x.detail), note: '', open: null };
  }
}

/** بنود التبويب كما تُعرض: { missing: [{ key, title, text, fix }], unchecked: [{ key, title, text }], done: [{ key, title, value, note, open }] }
 * @param {any} hub cohortHub @param {any} c @param {{ canWrite?: boolean, name?: string, program?: any, version?: any, state?: string }} [d] */
export function setupView(hub, c, { canWrite = false, name = '', program = null, version = null, state = '' } = {}) {
  const latest = program?.versions?.[0];
  const x = { c, kind: hub.kind, name, program, version, state, newer: version && latest && latest.id !== version.id ? latest : null };
  return {
    missing: hub.items.filter((i) => !i.ok && !i.unchecked).map((i) => ({ key: i.key, title: setupTitle(i), text: missingAr(i, c, state, canWrite), fix: fixOf(i, c, canWrite), item: i })),
    unchecked: hub.items.filter((i) => i.unchecked).map((i) => ({ key: i.key, title: setupTitle(i), text: plain(i.detail) })),
    done: hub.items.filter((i) => i.ok).map((i) => ({ key: i.key, title: setupTitle(i), ...valueOf(i, x) })),
  };
}

// ══ «دفعة جديدة»: نافذة واحدة، ولكل حقل شرطه ══
// ما يمنع الإنشاء، كل سبب تحت حقله بجملة تُقرأ؛ وكائن فارغ يعني «أنشئ»
// programs: برنامج بلا متطلب فعّال لا تُنشأ عليه دفعة (لا نسخة تُثبَّت عليها، cohortSave)، فيُقال هنا لا عند الإنشاء
/** @param {any} v @param {any[]} programs @returns {{ organization_id?: string, program_id?: string, name?: string, ends_on?: string }} */
export function wizardErrors(v, programs = []) {
  const p = programs.find((x) => x.id === v.program_id);
  return {
    ...(v.kind === 'org' && !v.organization_id ? { organization_id: 'اختر الجهة' } : {}),
    ...(!v.program_id ? { program_id: 'اختر البرنامج' }
      : p && !p.requirements ? { program_id: `البرنامج «${p.name}» بلا متطلبات بعد، فلا تُنشأ عليه دفعة. ابنِ رحلته أولًا أو اختر برنامجًا آخر.` } : {}),
    // تحقق الاسم والتاريخين هو تحقق المحرر نفسه (cohortErrors)، فلا تختلف قاعدة بين الإنشاء والتحرير
    ...cohortErrors(v),
  };
}

// من يدخلها المسجل الجديد بعد الإنشاء: بترتيب الخادم نفسه (place_participant)، فقد تبقى الدفعة القائمة هي الوجهة لأن بدايتها أبعد
const target = (v, cohorts, orgId) => orgCurrentCohort([{ ...wizardBody(v), id: 'new', created_at: new Date().toISOString() }, ...cohorts], orgId);

/** ما سيحدث عند «أنشئ الدفعة» في جملة واحدة، من الحقول نفسها. لا بريد يُرسل: الإنشاء يكتب صف الدفعة وحده (cohortSave)
 * @param {{ v: any, cohorts?: any[], orgs?: any[], programs?: any[] }} d */
export function wizardEffect({ v, cohorts = [], orgs = [], programs = [] }) {
  const p = programs.find((x) => x.id === v.program_id);
  const org = v.kind === 'org' ? orgs.find((o) => o.id === v.organization_id) : null;
  if (!p?.requirements || (v.kind === 'org' && !org)) return '';
  const when = v.starts_on && v.ends_on && v.ends_on >= v.starts_on ? `، من ${dayLong(v.starts_on)} إلى ${dayLong(v.ends_on)}` : v.starts_on ? `، وتبدأ ${dayLong(v.starts_on)}` : '';
  const into = org && target(v, cohorts, org.id);
  const who = v.kind !== 'org' ? 'تلحق بها المشاركين بنفسك من صفحة المشاركين'
    : org.status && org.status !== 'active' ? `لا يدخلها أحد حتى تُفعَّل «${org.name}»`
      : v.status === 'planned' ? 'لا يدخلها أحد حتى تفتح التسجيل' : into && into.id !== 'new' ? `لا يدخلها أحد تلقائيًا: من يسجّل برابط «${org.name}» يبقى يدخل «${into.name}» لأن بدايتها أبعد`
          : `يدخلها تلقائيًا من يسجّل برابط «${org.name}»`;
  return `تُنشأ الدفعة على «${p.name}» بنسخته ${p.versions?.length ? p.versions[0].number : 1}${when}. ${who}، ولا يصل أحدًا بريد الآن. ثم يفتح ملفها.`;
}

// ما يحسن أن يعرفه المدير قبل الإنشاء: أثر الدفعة الجديدة على دفعة الجهة القائمة، وحالة البرنامج والجهة
/** @param {{ v: any, cohorts?: any[], orgs?: any[] }} d */
export function wizardNotes({ v, cohorts = [], orgs = [] }) {
  const out = [];
  const org = v.kind === 'org' ? orgs.find((o) => o.id === v.organization_id) : null;
  if (org && org.status && org.status !== 'active') out.push(`جهة «${org.name}» غير فعّالة: رابط تسجيلها لا يعمل حتى تُفعَّل.`);
  if (org) {
    const live = orgCohort(cohorts, org.id).cohort;
    // الدفعة إلحاق صريح (تصور المرحلة 4): أعضاء القائمة باقون فيها، والمسجلون الجدد يدخلون ما يختاره الخادم (target)
    if (live && live.organization_id === org.id) out.push(`لجهة «${org.name}» دفعة قائمة: «${live.name}». أعضاؤها باقون فيها، والمسجلون الجدد ${target(v, cohorts, org.id)?.id === 'new' ? 'يدخلون الدفعة الجديدة' : 'يدخلونها كما الآن'}.`);
  }
  if (v.status === 'planned' && v.kind === 'org') out.push('الحالة «مخطط لها»: لن يدخلها أحد تلقائيًا حتى تجعلها «التسجيل مفتوح».');
  return out;
}

// جسم الحفظ: الدفعة الجديدة تُثبَّت دائمًا على أحدث نسخة من برنامجها ('latest')، والخادم ينشئ النسخة 1 من البرنامج
// كما هو إن لم تُحفظ له نسخة بعد (cohortSave). لا دفعة جديدة «تتبع آخر تعديل»
export function wizardBody(v) {
  return {
    name: String(v.name || '').trim(), organization_id: v.kind === 'org' ? v.organization_id : null, program_id: v.program_id,
    program_version_id: 'latest', status: v.status || 'open',
    ...(v.starts_on ? { starts_on: v.starts_on } : {}), ...(v.ends_on ? { ends_on: v.ends_on } : {}),
    // دفعة الجهة بلا سعة من المعالج: مقاعدها من عقد الجهة (P3)، والسعة التشغيلية اختيار لاحق في «تحرير الدفعة»
    ...(v.capacity && v.kind !== 'org' ? { capacity: Number(v.capacity) } : {}),
  };
}
