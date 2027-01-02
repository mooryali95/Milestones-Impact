// ════════════════════════════════════════════════════════════════
// تحرير خطة الدفعة وأثره (R2a في تصور محرر رحلة الدفعة): منطق نقي بلا قاعدة ولا واجهة
// ════════════════════════════════════════════════════════════════
// يقرؤه الإجراء admin.cohort-plan (cohort-plan.ts) قبل الحفظ وتبويب «الرحلة» في اللوحة لمعاينته الحية، فتعديل المدة
// يُحسب في مكان واحد: planEdit يكتب الخطة الجديدة، وcohortPlan (stage-windows.js) يحسب تواريخها، وplanImpact يقول من
// يتأثر. لا حساب تاريخ هنا: كل تاريخ من cohortPlan وmilestoneDueInfo وmilestoneStatuses.
// تملك الدفعة المدة (days، R2a) والإيقاف (off، R2b)، و«حرّر التواريخ لتتبع المدد» للمثبت قديمًا، والتوازي (with وoffset،
// R3a): «تسير مع» مرحلة سابقة في المحور بإزاحة من بدايتها، تخطيطًا للتواريخ وحدها (القرار 6).
import {
  cohortPlan, PLAN_DAYS_MAX, PLAN_WITH_UNLOCKS, planDaysMin, planDaysOf, planDaysOnly, planOff, planOffKeys, planPinned, planRules, planSchedule,
  planService, planTrack, planWithOf, planWithRules,
} from './stage-windows.js';
import { addDays, cohortMilestones, daysBetween, distributeSchedule, lateNoticeAllowed, MILESTONE_GRACE_DAYS, milestoneDueInfo, milestoneStatuses } from './milestones.js';
import { stageRules, daysAr, durationAr, GATE_STAGE_KEYS, untilAr, untilOf, withPlacementIssue } from './journey.js';
import { latinDigits, plainInt } from './digits.js';
import { SYSTEM_REQUIREMENT_CODES } from './content-lock.js';
import { foldOffSprints, isSprint, SPRINT_LIVE_KINDS, sprintSettings } from './sprint.js';
import { blockedAt, freeBetween, freeEnd, rangesIn } from './blackout.js';
import { daysInWindow, sprintDayItems, SPRINT_WEEKDAYS } from './nadwa-days.js';
import { unitAr } from './count-ar.js';

// الوحدات (القرار 9): أيام وأسابيع، والأسبوع 7 أيام. «أيام العمل» في R5
export const PLAN_UNITS = Object.freeze({ days: 1, weeks: 7 });
export const PLAN_UNIT_AR = Object.freeze({ days: 'أيام', weeks: 'أسابيع' });
export const PLAN_SOURCE_AR = Object.freeze({ program: 'من البرنامج', cohort: 'معدّلة لهذه الدفعة', pinned: 'مثبتة بتاريخ' });
// وحدة العرض الأنسب لمدة: أسابيع إن كانت أسابيع تامة، وإلا أيام
export const unitFor = (days) => (Number(days) > 0 && Number(days) % 7 === 0 ? 'weeks' : 'days');
export const planDurationAr = (d) => (Number(d) ? durationAr(d) || daysAr(d) : 'بلا مدة');

// مقارنة خطتين بلا اعتبار لترتيب المفاتيح: «لم يتغير شيء»، و«تغيّرت الخطة بعد آخر حفظ» قبل التراجع
const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
export const sameSchedule = (a, b) => JSON.stringify(stable(a || {})) === JSON.stringify(stable(b || {}));

// ══ الإيقاف لهذه الدفعة (R2b، البند 4.6 والقرار 5) ══
// بوابات القبول: الملف وتحديد المستوى (ONBOARDING_GATE وGATE_CODE) واعتماده (AP-OK يحسمه النظام من اعتماد المستوى)
export const PLAN_GATE_STAGES = GATE_STAGE_KEYS;
const SYSTEM_CODES = new Set(SYSTEM_REQUIREMENT_CODES);
/** لماذا لا تُوقف هذه المرحلة في الدفعة، أو null. المحمية: بوابات القبول، وكل مرحلة فيها بند يحسمه النظام (قياس أو 360 أو
 * مشروع أو تقرير أو حالة أو رضا). ومرجع «تبدأ مع» لمرحلة تعمل: «أوقف أولًا ما يسير معها أو انقله» (القرار 22).
 * أما مرحلة مذكورة في «بعد مراحل» لغيرها فلا تُمنع: تُعاد كتابة القاعدة (planRules) وتسميها نافذة الأثر
 * والسبرنت يُوقف ولو كان فيه بند يحسمه النظام: محتواه ينطوي في جاره (foldOffSprints) فلا يسقط قفله، إلا ما لا ينطوي (استبانة أو
 * لقاء). ولا يُوقف آخر سبرنت يعمل، فلا يبقى للمحتوى مكان
 * @param {any} stage @param {{ stages?: any[], requirements?: any[], schedule?: any }} o
 * schedule: الخطة كما ستُحفظ، فما يُوقف معها في التعديل نفسه لا يمنعها */
export function planOffBlock(stage, { stages = [], requirements = [], schedule = {} } = {}) {
  if (!stage) return null;
  const name = stage.title_ar || stage.key;
  if (PLAN_GATE_STAGES.includes(stage.key)) {
    return { code: 'protected', msg: `«${name}» من بوابات القبول، فلا تُوقف في دفعة: عليها يُبنى المسار وفتح ما بعدها` };
  }
  const sprint = isSprint(stage);
  const sys = (requirements || []).filter((r) => r.active !== false && r.stage_key === stage.key && SYSTEM_CODES.has(r.code) && (!sprint || SPRINT_LIVE_KINDS.includes(r.kind)));
  if (sys.length) {
    return { code: 'protected', msg: `«${name}» فيها ${sys.map((r) => `«${r.title_ar || r.code}»`).join(' و')} يحسمه النظام (قياس أو تقرير أو 360 أو مشروع)، فإيقافها يفتح ما بعدها بلا قفله أو يكسر التقرير` };
  }
  const off = planOffKeys(schedule);
  if (sprint && !(stages || []).some((s) => s.active !== false && isSprint(s) && s.key !== stage.key && !off.has(s.key))) {
    return { code: 'last_sprint', msg: `إيقاف «${name}» لا يبقي لهذه الدفعة أي ${sprintSettings(stages).unit}، فلا يكون لمحتواها مكان. أعد غيره أولًا` };
  }
  // «تسير مع» الفعلية في الدفعة (R3a): من خطتها فوق قاعدة النسخة
  const eff = planWithRules((stages || []).filter((s) => !off.has(s.key) || s.key === stage.key), schedule);
  const riders = eff.filter((s) => s.key !== stage.key && s.active !== false && !off.has(s.key) && stageRules(s).unlock === 'with' && stageRules(s).with === stage.key);
  if (riders.length) {
    return { code: 'with_target', msg: `${riders.map((s) => `«${s.title_ar || s.key}»`).join(' و')} تبدأ مع «${name}»: أوقف أولًا ما يسير معها أو انقله` };
  }
  return null;
}

/** لماذا لا تعود هذه المرحلة الموقوفة في الخطة schedule (كما ستُحفظ)، أو null: «تبدأ مع» مرجعًا موقوفًا (القرار 22). بلا هذا
 * الحارس تعود وقاعدتها تُعاد كتابتها «بعد السابقة» بصمت (planRules)، وهي الحال التي يمنعها الحارس عند الإيقاف
 * @param {any} stage @param {{ stages?: any[], schedule?: any }} o */
export function planRestartBlock(stage, { stages = [], schedule = {} } = {}) {
  if (!stage) return null;
  // قاعدتها الفعلية في الدفعة (R3a)، والمرجع الموقوف حاضر في القائمة ليُعرف
  const r = stageRules(planWithRules(stages.some((s) => s.key === stage.key) ? stages : [...stages, stage], schedule).find((s) => s.key === stage.key) || stage);
  if (r.unlock !== 'with' || !r.with || !planOffKeys(schedule).has(r.with)) return null;
  const target = (stages || []).find((s) => s.key === r.with);
  const name = stage.title_ar || stage.key, tname = target?.title_ar || r.with;
  return { code: 'with_target_off', msg: `«${name}» تبدأ مع «${tname}» وهي موقوفة: أعد «${tname}» معها أو انقلها` };
}

/** المراحل الموقوفة لهذه الدفعة التي تصير محمية في نسخة أخرى (ترقية النسخة): بند يحسمه النظام أو بوابة قبول. الترقية تُمنع
 * بها، فلا يسقط من رحلة الأعضاء بند يحسمه النظام بصمت، ويعيدها المدير من تبويب «الرحلة» بأثرها ثم يرقّي
 * @param {{ stages?: any[], requirements?: any[], schedule?: any }} o @returns {string} نص المنع أو '' */
export function planUpgradeBlock({ stages = [], requirements = [], schedule = {} } = {}) {
  const off = planOffKeys(schedule);
  const blocks = (stages || []).filter((s) => s.active !== false && off.has(s.key)).map((s) => planOffBlock(s, { stages, requirements, schedule }));
  // نسخة لا يبقى فيها سبرنت يعمل لهذه الدفعة: تُذكر مرة واحدة ولو أُوقف فيها أكثر من سبرنت
  const last = blocks.find((b) => b?.code === 'last_sprint');
  const msgs = blocks.filter((b) => b && (b.code === 'protected' || b === last)).map((b) => b.msg);
  return msgs.length ? `${msgs.join('، و')}. وهي موقوفة لهذه الدفعة: أعدها من تبويب «الرحلة» ثم رقِّ النسخة` : '';
}

// ══ التوازي لهذه الدفعة (R3a، البند 4.6 والقرار 6) ══
// قاعدة الفتح بكلمات تُقرأ في سبب المنع
const UNLOCK_LOCK_AR = Object.freeze({ day: 'بيوم ثابت من بداية الدفعة', stages: 'بعد اكتمال مراحل محددة', always: 'متاحة من البداية', approval: 'بيد الأدمن أو الخبير' });
const sortOf = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
/** لماذا لا تُضبط «تسير مع» لهذه المرحلة في دفعة، أو null: بوابات القبول (عليها يُبنى فتح ما بعدها)، وقاعدة فتح من البرنامج
 * غير «بعد ما قبلها» و«تبدأ مع» (قواعد الفتح للبرنامج وحده، القرار 2) @param {any} stage */
export function planWithLock(stage) {
  if (!stage) return null;
  const name = stage.title_ar || stage.key;
  if (PLAN_GATE_STAGES.includes(stage.key)) return { code: 'with_gate', msg: `«${name}» من بوابات القبول، فلا تسير مع غيرها في دفعة` };
  // الخدمة (T2) لا نافذة لها في الدفعة، وإتاحتها من البرنامج
  if (planService(stage)) return { code: 'with_service', msg: `«${name}» خدمة لمن يريد بلا أيام في الرحلة، فلا تسير مع غيرها. إتاحتها من البرنامج` };
  const r = stageRules(stage);
  if (!PLAN_WITH_UNLOCKS.includes(r.unlock)) {
    return { code: 'with_rule', msg: `«${name}» تُفتح ${UNLOCK_LOCK_AR[r.unlock] || 'بقاعدة خاصة'} (قاعدة البرنامج)، فلا تسير مع غيرها في دفعة` };
  }
  return null;
}
// المراحل الظاهرة العاملة في الخطة مرتبة، بقواعد التوازي الفعلية فيها
const liveWith = (stages, schedule) => {
  const off = planOffKeys(schedule);
  return planWithRules([...(stages || [])].filter((s) => s.active !== false && !off.has(s.key)).sort(sortOf), schedule);
};
/** المراجع المقبولة لـ«تسير مع» في الدفعة: ظاهرة تعمل قبلها في الترتيب من محورها، لا يفصلها عنها إلا من يسير معها
 * (withPlacementIssue نفسها التي يفحص بها البرنامج)، وليست بوابة قبول. قائمة البطاقة والحارس من هنا
 * @param {any[]} stages @param {any} schedule @param {string} key */
export function planWithCandidates(stages, schedule, key) {
  const live = liveWith(stages, schedule);
  const self = live.find((s) => s.key === key);
  if (!self || planWithLock(self)) return [];
  const idx = live.indexOf(self);
  return live.slice(0, idx).filter((s) => !PLAN_GATE_STAGES.includes(s.key) && !planTrack(s) && !planService(s) && !withPlacementIssue(live, self, s.key));
}
// أخطاء التوازي في خطة واحدة، بمفتاح المرحلة ورمز الخطأ والمرجع الذي يخصه، فمرجع آخر خاطئ بالرمز نفسه خطأ جديد
function withErrors(stages, schedule, cohort) {
  const out = new Map();
  const add = (stage, code, msg, ref = '') => { const id = `${stage}:${code}:${ref}`; if (!out.has(id)) out.set(id, { stage, code, msg }); };
  const sorted = [...(stages || [])].filter((s) => s.active !== false).sort(sortOf);
  const byKey = new Map(sorted.map((s) => [s.key, s]));
  const title = (k) => byKey.get(k)?.title_ar || k;
  const off = planOffKeys(schedule);
  const live = liveWith(sorted, schedule);
  const at = new Map(sorted.map((s, i) => [s.key, i]));
  const plan = cohortPlan(sorted, { ...(cohort || {}), schedule });
  for (const [k, e] of Object.entries(schedule && typeof schedule === 'object' ? schedule : {})) {
    const self = byKey.get(k);
    if (!self || off.has(k) || !e || typeof e !== 'object' || (!('with' in e) && !('offset' in e) && !('until' in e))) continue;
    const p = planWithOf(e);
    // المسار المستمر (T1): يبدأ مع مرجع دائمًا، ونهايته لهذه الدفعة من قيمها المعروفة، ولا until لمرحلة متتابعة
    const track = planTrack(self);
    if ('until' in e && e.until !== undefined && e.until !== null && e.until !== '') {
      if (!track) { add(k, 'until_alone', `«${title(k)}» مرحلة متتابعة، فلا نهاية مسار لها. نهايتها من مدتها`); continue; }
      const u = untilOf(e.until);
      if (!u) { add(k, 'until_value', `نهاية «${title(k)}»: نهاية الرحلة، أو مدته بالأيام، أو نهاية طور، أو نهاية مرحلة`); continue; }
      if (u.startsWith('stage:')) {
        const t = u.slice(6);
        if (!byKey.has(t) || off.has(t) || t === k || planTrack(byKey.get(t)) || planService(byKey.get(t))) { add(k, 'until_value', `«${title(k)}» ينتهي بنهاية «${title(t)}» وهي ليست مرحلة متتابعة تعمل في هذه الدفعة`, t); continue; }
      }
    }
    if (track && e.with === false) { add(k, 'track_with', `«${title(k)}» مسار مستمر يبدأ مع مرحلة قبله دائمًا؛ اختر مرجعه أو ارجع لقاعدة البرنامج`); continue; }
    if ('with' in e && e.with !== undefined && p.with === undefined) { add(k, 'with_value', `«${title(k)}»: «تسير مع» مفتاح مرحلة أو لا شيء`); continue; }
    const lock = planWithLock(self);
    if (lock) { add(k, lock.code, lock.msg); continue; }
    if (typeof p.with === 'string') {
      const t = byKey.get(p.with);
      const name = title(p.with);
      if (!t) { add(k, 'with_unknown', `«${title(k)}» تسير مع مرحلة ليست في رحلة الدفعة (${p.with})`, p.with); continue; }
      if (p.with === k) { add(k, 'with_self', `«${title(k)}» لا تسير مع نفسها`, p.with); continue; }
      if (off.has(p.with)) { add(k, 'with_off', `«${title(k)}» تسير مع «${name}» وهي موقوفة لهذه الدفعة: أعدها أو اختر غيرها`, p.with); continue; }
      if (PLAN_GATE_STAGES.includes(p.with)) { add(k, 'with_gate', `«${name}» من بوابات القبول، فلا تسير معها مرحلة في دفعة`, p.with); continue; }
      if (planTrack(t)) { add(k, 'with_track', `«${name}» مسار مستمر، فلا تسير معه مرحلة`, p.with); continue; }
      if (planService(t)) { add(k, 'with_service', `«${name}» خدمة بلا أيام في الرحلة، فلا تسير معها مرحلة`, p.with); continue; }
      // مرجع قبلها في الترتيب وحده، فلا حلقة: كل تابع يشير إلى ما سبقه
      if (!(at.get(p.with) < at.get(k))) { add(k, 'with_order', `«${name}» بعد «${title(k)}» في الترتيب، فلا تسير معها. اختر مرحلة قبلها`, p.with); continue; }
      const why = withPlacementIssue(live, live.find((s) => s.key === k) || self, p.with);
      if (why) { add(k, 'with_place', `«${title(k)}»: ${why}`, p.with); continue; }
    }
    if ('offset' in e && e.offset !== undefined && e.offset !== null && e.offset !== '') {
      if (p.offset === undefined) { add(k, 'offset_range', `إزاحة «${title(k)}» عدد أيام صحيح من 0 إلى ${PLAN_DAYS_MAX}`); continue; }
      const r = stageRules(live.find((s) => s.key === k) || self);
      if (r.unlock !== 'with' || !r.with) { add(k, 'offset_alone', `«${title(k)}» لا تسير مع مرحلة، فلا إزاحة لها`); continue; }
      // إزاحة الدفعة على مرجع النسخة: بوابة القبول لا يسير معها شيء في دفعة، بمرجع الدفعة أو بمرجع النسخة
      if (PLAN_GATE_STAGES.includes(r.with)) { add(k, 'with_gate', `«${title(r.with)}» من بوابات القبول، فلا تسير معها مرحلة في دفعة ولا إزاحة عليها`, r.with); continue; }
      const cap = Math.max(0, plan.byKey[r.with]?.days ?? 0);
      // المسار المستمر يبدأ بعد مرجعه بأي عدد أيام (T1)
      if (p.offset > cap && !track) add(k, 'offset_range', `إزاحة «${title(k)}» من 0 إلى مدة «${title(r.with)}» (${cap ? daysAr(cap) : 'صفر'})`, r.with);
    }
  }
  // كل «تسير مع» فعلية صارت بلا موضع صالح بالخطة (مرحلة أُخرجت من مجموعة فصارت تفصل مرجعًا عن تابعه)
  for (const s of live) {
    const r = stageRules(s);
    if (r.unlock !== 'with' || !r.with || !live.some((x) => x.key === r.with)) continue;
    const why = withPlacementIssue(live, s, r.with);
    if (why) add(s.key, 'with_place', `«${title(s.key)}»: ${why}`, r.with);
  }
  return out;
}
/** أخطاء التوازي التي تحدثها الخطة الجديدة (schedule) ولم تكن في السابقة (before): ما كان قبلها (نسخة رُقّيت) لا يمنع تعديلًا
 * آخر، وما يحدثه التعديل يُرفض باسمه. يستعملها planEdit والتراجع على الخادم. touched: مراحل مس التعديل «تسير مع» أو
 * إزاحتها، فخطؤها يُرفض ولو كان قبله (التعديل لمسه فلم يصلحه)
 * @param {{ stages: any[], schedule: any, before?: any, cohort?: any, touched?: string[] }} o @returns {{ stage: string, code: string, msg: string }[]} */
export function planWithIssues({ stages = [], schedule = {}, before = null, cohort = {}, touched = [] }) {
  const now = withErrors(stages, schedule, cohort);
  const was = before ? withErrors(stages, before, cohort) : new Map();
  const mine = new Set(touched);
  return [...now.entries()].filter(([k, v]) => !was.has(k) || mine.has(v.stage)).map(([, v]) => v);
}

/** الخطة بعد تعديل المدير، وأسباب الرفض إن وُجدت.
 * with: { مفتاح: مفتاح مرجع، أو false لـ«لا شيء»، أو null لقاعدة البرنامج } (R3a). offset: { مفتاح: أيام من بداية المرجع، أو null }.
 *  ما يساوي قاعدة النسخة لا يُكتب، فلا يبقى فرق بلا أثر
 * @param {{ stages: any[], schedule?: any, edit?: { days?: Record<string, any>, follow?: boolean, off?: Record<string, any>, with?: Record<string, any>, offset?: Record<string, any>, until?: Record<string, any>, dates?: Record<string, any> }, cohort?: any, requirements?: any[] }} o
 *  stages: مراحل تعريف الدفعة الظاهرة بمدد النسخة. days: { مفتاح: عدد أيام، أو null لـ«ارجع لمدة البرنامج» }.
 *  follow: «حرّر التواريخ لتتبع المدد»: كل مرحلة مثبتة تصير مدة بطولها الحالي فتتبع ما قبلها.
 *  off: { مفتاح: true لـ«أوقف لهذه الدفعة» أو false لإعادتها }. الإيقاف يبقي مدتها الخاصة إن كانت، فتعود بها بنقرة.
 *  requirements: بنود تعريف الدفعة، تُعرف منها المراحل المحمية (planOffBlock).
 *  dates: { مفتاح: { start, end } لكتابة بداية المرحلة ونهايتها مباشرة، أو null لـ«اتبع المدد» } (planDatesResolve) */
export function planEdit({ stages = [], schedule = {}, edit = {}, cohort = {}, requirements = [] }) {
  const next = JSON.parse(JSON.stringify(schedule && typeof schedule === 'object' ? schedule : {}));
  const errors = [];
  const anchored = [];
  const byKey = new Map((stages || []).map((s) => [s.key, s]));
  const title = (k) => byKey.get(k)?.title_ar || k;
  const setDays = (k, d) => {
    const s = byKey.get(k);
    const e = { ...(next[k] || {}) };
    delete e.days;
    if (d != null && d !== (Math.round(Number(s.duration_days) || 0))) e.days = d;
    if (Object.keys(e).length) next[k] = e; else delete next[k];
  };
  if (edit.follow) {
    // كل مرحلة مثبتة تصير مدة بطولها الحالي فتتبع ما قبلها. ذلك لا يحرك تاريخًا إلا إن كانت تبدأ في اليوم التالي لنهاية
    // ما قبلها: بين المثبتة وما قبلها فجوة أو تداخل (جدول «وزّع» القديم أو يدوي) تبقى بدايتها مرساة وتُحرر نهايتها وحدها
    // (مدة بطولها)، فلا يتحرك تاريخ أي مرحلة بالتحرير. ما بقي مرساة يُسمّى في anchored
    const plan = cohortPlan(stages, { ...cohort, schedule: next });
    const same = (a, b) => (a?.from || null) === (b?.from || null) && (a?.to || null) === (b?.to || null);
    for (const s of stages) {
      const e = next[s.key];
      if (!planPinned(e)) continue;
      const row = plan.byKey[s.key];
      const { start, end, ...rest } = e;
      const keep = JSON.parse(JSON.stringify(next));
      next[s.key] = rest;
      setDays(s.key, row?.from ? row.days : planDaysOf(e) ?? null);
      if (!row?.from) continue;
      const now = cohortPlan(stages, { ...cohort, schedule: next });
      const moved = stages.some((x) => !same(now.byKey[x.key], plan.byKey[x.key]));
      if (!moved) continue;
      // البداية تبقى مرساة (من الخطة الحالية)، والمدة بطولها، فلا تثبت النهاية ولا يتحرك شيء
      Object.keys(next).forEach((k) => delete next[k]);
      Object.assign(next, keep);
      const { end: _e, days: _d, ...anchor } = keep[s.key];
      next[s.key] = { ...anchor, start: row.from, days: row.days };
      if (row.days === Math.round(Number(byKey.get(s.key)?.duration_days) || 0)) delete next[s.key].days;
      anchored.push(s.key);
    }
  }
  // «اتبع المدد» لمرحلة واحدة (dates: null): المثبتة تصير مدة بطولها الحالي وتتبع ما قبلها. قبل المدد، فتُعدَّل مدتها في التعديل نفسه
  const datesEdit = edit.dates && typeof edit.dates === 'object' ? edit.dates : {};
  for (const [k, raw] of Object.entries(datesEdit)) {
    const e = next[k];
    if (raw !== null || !byKey.has(k) || !planPinned(e)) continue;
    const row = cohortPlan(stages, { ...cohort, schedule: next }).byKey[k];
    const { start: _s, end: _e, ...rest } = e;
    if (Object.keys(rest).length) next[k] = rest; else delete next[k];
    setDays(k, row?.from ? row.days : planDaysOf(e) ?? null);
  }
  for (const [k, raw] of Object.entries(edit.days && typeof edit.days === 'object' ? edit.days : {})) {
    const s = byKey.get(k);
    if (!s) { errors.push({ stage: k, code: 'unknown', msg: `«${k}» ليست من مراحل رحلة الدفعة الظاهرة` }); continue; }
    if (raw === null || raw === '') { setDays(k, null); continue; }
    // الخدمة (T2) لا أيام لها في الرحلة: تُتاح حتى نهايتها، فلا مدة تُكتب لها
    if (planService(s)) { errors.push({ stage: k, code: 'service_days', msg: `«${title(k)}» خدمة لمن يريد بلا أيام في الرحلة، فلا مدة لها` }); continue; }
    const n = Number(latinDigits(raw));
    const min = planDaysMin(s);
    if (!Number.isInteger(n) || n < min || n > PLAN_DAYS_MAX) {
      errors.push({ stage: k, code: 'range', msg: `مدة «${title(k)}» من ${min} إلى ${PLAN_DAYS_MAX} يومًا${min ? '، لأنها إلزامية' : ''}` });
      continue;
    }
    const e = next[k];
    if (e && ISO_PAIR(e)) {
      errors.push({ stage: k, code: 'pinned', msg: `«${title(k)}» مثبتة بتاريخين، فلا تتبع مدتها. حرّر التواريخ لتتبع المدد أولًا` });
      continue;
    }
    setDays(k, n);
  }
  // التوازي (R3a): المرجع ثم الإزاحة، وما يساوي قاعدة النسخة يُحذف من الخطة
  const put = (k, e) => { if (Object.keys(e).length) next[k] = e; else delete next[k]; };
  const withEdit = edit.with && typeof edit.with === 'object' ? edit.with : {};
  const offsetEdit = edit.offset && typeof edit.offset === 'object' ? edit.offset : {};
  for (const [k, v] of Object.entries(withEdit)) {
    const s = byKey.get(k);
    if (!s) { errors.push({ stage: k, code: 'unknown', msg: `«${k}» ليست من مراحل رحلة الدفعة الظاهرة` }); continue; }
    const r = stageRules(s);
    const prog = r.unlock === 'with' ? r.with : null;
    const e = { ...(next[k] || {}) };
    delete e.with;
    if (!(k in offsetEdit)) delete e.offset;
    if (v === null || v === undefined) { put(k, e); continue; }
    if ((v === false || v === '') && planTrack(s)) { errors.push({ stage: k, code: 'track_with', msg: `«${title(k)}» مسار مستمر يبدأ مع مرحلة قبله دائمًا؛ اختر مرجعه أو ارجع لقاعدة البرنامج` }); continue; }
    if (v === false || v === '') { if (prog) e.with = false; delete e.offset; put(k, e); continue; }
    if (typeof v !== 'string') { errors.push({ stage: k, code: 'with_value', msg: `«${title(k)}»: «تسير مع» مفتاح مرحلة أو لا شيء` }); continue; }
    if (v !== prog) e.with = v;
    put(k, e);
  }
  for (const [k, raw] of Object.entries(offsetEdit)) {
    const s = byKey.get(k);
    if (!s) { errors.push({ stage: k, code: 'unknown', msg: `«${k}» ليست من مراحل رحلة الدفعة الظاهرة` }); continue; }
    const r = stageRules(s);
    const e = { ...(next[k] || {}) };
    delete e.offset;
    if (raw !== null && raw !== '') {
      const n = plainInt(raw);
      if (!Number.isInteger(n) || n < 0 || n > PLAN_DAYS_MAX) { errors.push({ stage: k, code: 'offset_range', msg: `إزاحة «${title(k)}» عدد أيام صحيح من 0 إلى ${PLAN_DAYS_MAX}` }); continue; }
      if (e.with === false) { errors.push({ stage: k, code: 'offset_alone', msg: `«${title(k)}» لا تسير مع مرحلة، فلا إزاحة لها` }); continue; }
      // مرجع النسخة نفسه: إزاحة النسخة لا تُكتب. ومرجع الدفعة: الصفر هو الافتراضي فلا يُكتب
      const same = e.with === undefined ? n === r.offset : n === 0;
      if (!same) e.offset = n;
    }
    put(k, e);
  }
  // نهاية المسار المستمر لهذه الدفعة (T1): until، وما يساوي قاعدة النسخة لا يُكتب، وnull يعيدها
  const untilEdit = edit.until && typeof edit.until === 'object' ? edit.until : {};
  for (const [k, raw] of Object.entries(untilEdit)) {
    const s = byKey.get(k);
    if (!s) { errors.push({ stage: k, code: 'unknown', msg: `«${k}» ليست من مراحل رحلة الدفعة الظاهرة` }); continue; }
    if (!planTrack(s)) { errors.push({ stage: k, code: 'until_alone', msg: `«${title(k)}» مرحلة متتابعة، فلا نهاية مسار لها. نهايتها من مدتها` }); continue; }
    const e = { ...(next[k] || {}) };
    delete e.until;
    if (raw !== null && raw !== undefined && raw !== '') {
      const u = untilOf(raw);
      if (!u) { errors.push({ stage: k, code: 'until_value', msg: `نهاية «${title(k)}»: نهاية الرحلة، أو مدته بالأيام، أو نهاية طور، أو نهاية مرحلة` }); continue; }
      if (u !== stageRules(s).until) e.until = u;
    }
    put(k, e);
  }
  // الإيقاف والإعادة، ثم الحراس على الخطة كما ستُحفظ: ما يُوقف مع مرجعه في التعديل نفسه لا يمنعه
  const offEdit = edit.off && typeof edit.off === 'object' ? edit.off : {};
  const stopping = [];
  for (const [k, raw] of Object.entries(offEdit)) {
    const s = byKey.get(k);
    if (!s) { errors.push({ stage: k, code: 'unknown', msg: `«${k}» ليست من مراحل رحلة الدفعة الظاهرة` }); continue; }
    if (raw !== true && raw !== false) { errors.push({ stage: k, code: 'off_value', msg: `إيقاف «${title(k)}» بنعم أو لا` }); continue; }
    const e = { ...(next[k] || {}) };
    if (raw) { if (!planOff(e)) stopping.push(k); e.off = true; } else delete e.off;
    if (Object.keys(e).length) next[k] = e; else delete next[k];
  }
  // التواريخ المباشرة: بداية ونهاية من بطاقة المرحلة. تُحل على الخطة كما صارت بعد ما سبق (planDatesResolve): من «تسير مع» مرجعًا
  // إزاحة ومدة، وما لم تتحرك بدايته مدة وحدها، وغيرهما تثبيت بتاريخين
  const datesTouched = [];
  for (const [k, raw] of Object.entries(datesEdit)) {
    const s = byKey.get(k);
    if (!s) { errors.push({ stage: k, code: 'unknown', msg: `«${k}» ليست من مراحل رحلة الدفعة الظاهرة` }); continue; }
    if (raw === undefined || raw === null) continue;
    const plan = cohortPlan(stages, { ...cohort, schedule: next });
    const res = planDatesResolve({ stage: s, plan, cohort, entry: next[k], start: raw?.start, end: raw?.end, title });
    if (res.error) { errors.push({ stage: k, ...res.error }); continue; }
    const e = { ...(next[k] || {}) };
    delete e.start; delete e.end;
    if (res.kind === 'pin') { delete e.days; next[k] = { ...e, start: res.start, end: res.end }; continue; }
    if (res.kind === 'offset') {
      // كما تُكتب الإزاحة من عدادها: إزاحة النسخة على مرجعها لا تُكتب، والصفر على مرجع الدفعة لا يُكتب
      delete e.offset;
      const same = e.with === undefined ? res.offset === stageRules(s).offset : res.offset === 0;
      if (!same) e.offset = res.offset;
      datesTouched.push(k);
    }
    put(k, e);
    setDays(k, res.days);
  }
  for (const k of stopping) {
    const block = planOffBlock(byKey.get(k), { stages, requirements, schedule: next });
    if (block) errors.push({ stage: k, code: block.code, msg: block.msg });
  }
  // الإعادة: مرحلة «تبدأ مع» مرجعًا يبقى موقوفًا لا تعود وحدها (القرار 22)، كما لا يُوقف مرجع يسير معه غيره
  for (const [k, raw] of Object.entries(offEdit)) {
    if (raw !== false || !byKey.has(k) || !planOff(schedule?.[k])) continue;
    const block = planRestartBlock(byKey.get(k), { stages, schedule: next });
    if (block) errors.push({ stage: k, code: block.code, msg: block.msg });
  }
  // حارس التوازي على الخطة كما ستُحفظ (البند 4.6): المرجع سابق في المحور يعمل، والإزاحة من 0 إلى مدته. يُفحص بعد المدد
  // والإيقاف، فتقصير المرجع تحت الإزاحة أو إيقاف ما بين المرجع وتابعه يُرفض أيضًا
  const seen = new Set(errors.map((x) => `${x.stage}:${x.code}`));
  // ما أعاده التعديل إلى قاعدة البرنامج (null) لا يُحسب لمسًا: خطأ قاعدة النسخة ليس من الدفعة
  const touched = [...[...Object.entries(withEdit), ...Object.entries(offsetEdit), ...Object.entries(untilEdit)].filter(([, v]) => v !== null && v !== undefined).map(([k]) => k), ...datesTouched];
  for (const x of planWithIssues({ stages, schedule: next, before: schedule, cohort, touched })) if (!seen.has(`${x.stage}:${x.code}`)) errors.push(x);
  return { schedule: next, errors, anchored, changed: !sameSchedule(schedule, next) };
}
const ISO_PAIR = (e) => /^\d{4}-\d{2}-\d{2}$/.test(e.start || '') && /^\d{4}-\d{2}-\d{2}$/.test(e.end || '');

// ══ التواريخ المباشرة للمرحلة (واجهة التثبيت، R5 في تصور محرر رحلة الدفعة) ══
const realDay = (v) => { const d = String(v ?? ''); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d ? d : null; };
const dayAr = (iso) => { try { return new Date(`${iso}T12:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch { return iso; } };
/** بداية ونهاية كتبهما المدير لمرحلة، إلى ما يُكتب في خطة الدفعة. المصدر الواحد لمعنى التاريخ المباشر: يقرؤه planEdit (الخادم
 * والمعاينة الحية) وبطاقة المرحلة في اللوحة (planDatesPatch)، فلا يختلفان.
 *  offset: المرحلة «تسير مع» مرجعًا، فبدايتها إزاحة من بدايته (من 0 إلى مدته، البند 4.6) ونهايتها مدة. لا تثبيت.
 *  days:   مرحلة غير مثبتة لم تتحرك بدايتها: النهاية مدة وحدها، فتبقى تتبع ما قبلها.
 *  pin:    غير ذلك: تثبيت بتاريخين، والمرحلة مرساة يُزاح ما بعدها منها.
 * لا تواريخ للمسار المستمر (بدايته من مرجعه ونهايته من «يمتد حتى») ولا للخدمة ولا للموقوفة ولا للدفعة المفتوحة أو بلا بداية (القرار 21)
 * @param {{ stage: any, plan: any, cohort?: any, entry?: any, start: unknown, end: unknown, title?: (k: string) => string }} o plan: cohortPlan على الخطة الحالية
 * @returns {{ kind: 'offset', offset: number, days: number } | { kind: 'days', days: number } | { kind: 'pin', start: string, end: string } | { error: { code: string, msg: string } }} */
export function planDatesResolve({ stage, plan, cohort = {}, entry = null, start, end, title = (k) => k }) {
  const k = stage?.key;
  const name = title(k);
  const err = (code, msg) => ({ error: { code, msg } });
  if (planService(stage)) return err('dates_service', `«${name}» خدمة لمن يريد بلا أيام في الرحلة، فلا تواريخ لها`);
  if (planTrack(stage)) return err('dates_track', `«${name}» مسار مستمر: بدايته من «يبدأ مع» ونهايته من «يمتد حتى»، فلا تُكتب له تواريخ`);
  if (cohort?.is_default) return err('dates_open', 'الدفعة المفتوحة مددها نسبية من دخول كل مشارك، فلا تواريخ تُكتب لمراحلها');
  const c0 = realDay(String(cohort?.starts_on || '').slice(0, 10));
  if (!c0) return err('dates_undated', 'حدد تاريخ بداية الدفعة أولًا، ثم اكتب تواريخ مراحلها');
  const row = plan?.byKey?.[k];
  if (!row || row.off) return err('dates_off', `«${name}» موقوفة لهذه الدفعة، فلا تواريخ لها. أعدها أولًا`);
  const a = realDay(start), b = realDay(end);
  if (!a || !b) return err('dates_value', `اكتب بداية «${name}» ونهايتها بتاريخين صحيحين`);
  if (b < a) return err('dates_order', `نهاية «${name}» قبل بدايتها`);
  if (a < c0) return err('dates_before', `بداية «${name}» قبل بداية الدفعة (${dayAr(c0)})`);
  const days = daysBetween(a, b) + 1;
  if (days > PLAN_DAYS_MAX) return err('range', `مدة «${name}» من ${planDaysMin(stage)} إلى ${PLAN_DAYS_MAX} يومًا`);
  if (row.with) {
    const ref = plan.byKey[row.with];
    if (!ref?.from) return err('dates_with', `«${name}» تسير مع «${title(row.with)}» ولا تاريخ لها بعد`);
    const cap = Math.max(0, ref.days);
    const offset = daysBetween(ref.from, a);
    if (offset < 0 || offset > cap) {
      const last = addDays(ref.from, cap);
      return err('dates_with', `«${name}» تسير مع «${title(row.with)}»، فبدايتها من ${dayAr(ref.from)} إلى ${dayAr(last)}. اختر بداية في هذا المدى، أو اجعلها لا تسير مع شيء`);
    }
    return { kind: 'offset', offset, days };
  }
  if (!planPinned(entry) && row.from === a) return { kind: 'days', days };
  return { kind: 'pin', start: a, end: b };
}

// «اقترح مددًا تملأ مدة الدفعة» (كان «وزّع على مدة الدفعة»): التوزيع النسبي نفسه (distributeSchedule) لكن مددًا لا تواريخ،
// فتبقى الخطة نسبية ويتبع ما بعد كل مرحلة مدتها. يقترح للإلزامية وحدها، والاختيارية وعند الطلب تبقى بمدتها. وcohortPlan
// يضع كل مجموعة بعد سابقتها، الاختيارية منها أيضًا، فما تأخذه غير الإلزامية من المسار يُطرح من مدة الدفعة قبل التوزيع،
// ويُتحقق بcohortPlan نفسه أن الرحلة تنتهي يوم نهاية الدفعة. schedule: خطة الدفعة الحالية (مددها وحدها تُقرأ هنا)
export function suggestDays(stages, startsOn, endsOn, schedule = {}, blocked = []) {
  // برنامج السبرنتات له توزيعه: المدة على سبرنتاته هي، لا على يوم الختام
  if ((stages || []).some((s) => s.active !== false && isSprint(s) && !planOff(schedule?.[s.key]))) return sprintSpread(stages, startsOn, endsOn, { schedule, blocked }).days;
  // الموقوفة لهذه الدفعة لا تأخذ من مدتها شيئًا (R2b)
  const off = planOffKeys(schedule);
  // والتوازي الخاص بالدفعة (R3a): المجموعات وإزاحاتها من خطتها، فيقترح التوزيع ما ترسمه الخطة
  const live = planWithRules((stages || []).filter((s) => s.active !== false && !off.has(s.key)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), schedule);
  const required = live.filter((s) => stageRules(s).mode === 'required');
  const own = planDaysOnly(schedule);
  const daysFor = (end) => {
    const d = distributeSchedule(live, startsOn, end);
    const out = {};
    for (const s of required) if (d[s.key]) out[s.key] = daysBetween(d[s.key].start, d[s.key].end) + 1;
    return out;
  };
  let out = daysFor(endsOn);
  if (!required.length || !Object.keys(out).length) return out;
  // التصحيح في الاتجاهين: الزيادة تقصّر الهدف، والنقص يمده. النقص يأتي من الإزاحة: distributeSchedule يحسبها من نصيب
  // المجموعة فتتسع معه، وcohortPlan يبقيها أيامًا ثابتة، فتابع يتجاوز مرجعه بإزاحته تقصر مجموعته عما افتُرض (R3a)
  let reserve = 0, best = null;
  for (let i = 0; i < 6; i += 1) {
    const sched = { ...own };
    for (const [k, n] of Object.entries(out)) sched[k] = { days: n };
    const p = cohortPlan(live, { starts_on: startsOn, ends_on: endsOn, schedule: sched });
    const diff = p.end ? daysBetween(endsOn, p.end) : 0;
    // أقرب اقتراح، والتساوي للأقصر فلا تتجاوز الرحلة نهاية الدفعة إلا مضطرة
    if (!best || Math.abs(diff) < Math.abs(best.diff) || (Math.abs(diff) === Math.abs(best.diff) && diff < best.diff)) best = { out, diff };
    if (!diff) break;
    const next = reserve + diff;
    // لا يتسع ما بقي للإلزامية بيوم لكل منها: يبقى أقرب اقتراح، وتنبيه «تنتهي الرحلة بعد نهاية الدفعة» يقول الفرق
    if (daysBetween(startsOn, endsOn) + 1 - next < required.length) break;
    reserve = next;
    out = daysFor(addDays(endsOn, -reserve));
  }
  return best ? best.out : out;
}

// ══ توزيع مدة الدفعة على سبرنتاتها ══
// أقل سبرنت ثلاثة أيام، وفيها يوم عمل واحد على الأقل أيًا كان يوم بدايته
export const SPRINT_DAYS_MIN = 3;
// المتابعة بعد الختام تبقى داخل مدة الدفعة ما دام للسبرنتات هذه النسبة من مدتها في البرنامج على الأقل
const SPRINT_SHRINK = 0.6;
/** يوزع مجموعًا على أوزان، لكل منها حد أدنى، والباقي لأكبر الكسور ثم للأسبق @param {number} total @param {number[]} weights @param {number} min */
function shareDays(total, weights, min) {
  const out = weights.map(() => min);
  const rest = total - min * weights.length;
  if (rest <= 0) return out;
  // ما فوق الحد الأدنى يُوزع بما ينقص كلًا عن نصيبه النسبي
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const need = weights.map((w) => Math.max(0, (total * w) / sum - min));
  const all = need.reduce((a, b) => a + b, 0) || 1;
  const raw = need.map((x) => (rest * x) / all);
  raw.forEach((x, i) => { out[i] += Math.floor(x); });
  let left = total - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((x, k) => k).sort((a, b) => (raw[b] % 1) - (raw[a] % 1) || a - b)) { if (left <= 0) break; out[i] += 1; left -= 1; }
  return out;
}
/** مدد مراحل برنامج السبرنتات في دفعة: المدة على السبرنتات العاملة أيًا كان عددها، ثم يوم الختام بعد آخرها، ثم الأثر بعده.
 * ما يسع الأثر داخل المدة يبقى داخلها ويُمد معه، وما لا يسعه تأخذه السبرنتات كله ويمتد الأثر بعد نهاية الدفعة (impact_after).
 * المثبت بتاريخ وما في kept لا يُمس: السبرنتات قبل المثبت تنتهي قبله بيوم.
 * blocked: الأيام المحجوبة (blackout.js): لا ينتهي فيها سبرنت ولا يقع فيها ختام، ويُمد ما وقعت داخله بقدرها. بلا تقاطع لا تغيّر شيئًا
 * prep: أيام التهيئة قبل أول سبرنت (null: تبقى مراحل القبول كما هي). weekdays وrequirements: ليقع يوم الختام في يوم مسموح
 * @param {any[]} stages @param {string} start @param {string} end
 * @param {{ schedule?: any, kept?: Set<string>, prep?: number | null, weekdays?: number[], requirements?: any[], cohort?: any, blocked?: any[] }} [o]
 * @returns {{ days: Record<string, number>, impact_after: string | null, min_days: number | null, anchor?: string | null }} min_days: أقصر مدة
 *  تسع الرحلة إن ضاقت عنها، وanchor: المرحلة المثبتة التي ضاق ما قبلها */
export function sprintSpread(stages, start, end, { schedule = {}, kept = new Set(), prep = null, weekdays = [...SPRINT_WEEKDAYS], requirements = [], cohort = {}, blocked = [] } = {}) {
  const shut = rangesIn(blocked, start, end);
  const sched = schedule && typeof schedule === 'object' ? schedule : {};
  const live = (stages || []).filter((s) => s.active !== false && !planOff(sched[s.key])).sort(sortOf);
  const chain = live.filter((s) => !planTrack(s) && !planService(s));
  const free = (s) => !kept.has(s.key) && !planPinned(sched[s.key]);
  const required = (s) => stageRules(s).mode === 'required';
  const program = (s) => Math.max(0, Math.round(Number(s.duration_days) || 0));
  const first = chain.findIndex(isSprint);
  const last = chain.reduce((m, s, i) => (isSprint(s) ? i : m), -1);
  /** @type {Record<string, number>} */
  const days = {};
  const planOf = () => cohortPlan(live, { ...cohort, starts_on: start, ends_on: end, is_default: false,
    schedule: { ...sched, ...Object.fromEntries(Object.entries(days).map(([k, n]) => [k, { ...(sched[k] || {}), days: n }])) } });
  const endOf = (keys, p = planOf()) => keys.map((k) => p.byKey[k]?.to).filter(Boolean).sort().pop() || null;
  const out = (min_days = null, impact_after = null) => ({ days, impact_after, min_days });
  const mine = chain.filter((s) => isSprint(s) && free(s));
  if (first < 0 || !mine.length) return out();

  // التهيئة: أيامها على مراحل القبول الإلزامية بنسبة مددها. وما بعد السبرنتات بمدد برنامجه
  const before = chain.slice(0, first).filter((s) => free(s) && required(s));
  if (prep != null && before.length && before.length === chain.slice(0, first).filter(required).length) {
    const d = distributeSchedule(before, start, addDays(start, Math.max(prep, before.length) - 1));
    for (const s of before) if (d[s.key]) days[s.key] = daysBetween(d[s.key].start, d[s.key].end) + 1;
  }
  const tail = chain.slice(last + 1);
  const cut = tail.findIndex((s) => s.phase === 'impact');
  const closing = cut < 0 ? tail : tail.slice(0, cut);
  const impact = cut < 0 ? [] : tail.slice(cut);
  for (const s of tail) if (free(s)) days[s.key] = Math.max(planDaysMin(s), program(s));
  const avg = (() => { const k = mine.map(program).filter(Boolean); return k.length ? k.reduce((a, b) => a + b, 0) / k.length : 14; })();
  const weight = new Map([...mine, ...impact].map((s) => [s.key, program(s) || (isSprint(s) ? avg : 1)]));
  for (const s of mine) days[s.key] = Math.max(SPRINT_DAYS_MIN, Math.round(/** @type {number} */ (weight.get(s.key))));

  // الأيام المحجوبة: net مدة العمل، وdays مدتها على التقويم. السبرنت يُمد حتى يحوي أيام عمله ولا ينتهي في محجوب، ومثله الختام،
  // والسبرنت الذي يليه ختام يقع في محجوب يُمد إلى أول يوم بعده
  const net = { ...days };
  const flex = shut.length ? chain.filter((s) => free(s) && (isSprint(s) || closing.includes(s))) : [];
  const fit = () => {
    for (const s of flex) days[s.key] = net[s.key];
    flex.forEach((s, i) => {
      const w = planOf().byKey[s.key];
      if (!w?.from || !w.to) return;
      let to = freeEnd(w.from, net[s.key], shut);
      const next = flex[i + 1];
      // ولا هو نفسه في محجوب، ولو تجاورت فترتان
      const hit = () => blockedAt(addDays(to, 1), shut) || blockedAt(to, shut);
      if (next && closing.includes(next)) for (let r = hit(); r; r = hit()) to = addDays(r.to, 1);
      days[s.key] = Math.min(PLAN_DAYS_MAX, daysBetween(w.from, to) + 1);
    });
  };
  // ما بقي قبل النهاية بأيام العمل، وما تجاوزها بأيام التقويم: التجاوز داخل محجوب تجاوز
  const gap = (a, b) => (shut.length && a <= b ? freeBetween(a, b, shut) : daysBetween(a, b));
  fit();

  // المثبت بين السبرنتات أو بعدها يقطع التوزيع: ما قبله ينتهي قبله بيوم
  const segments = [];
  let seg = [];
  for (const s of chain.slice(first)) {
    if (seg.length && planPinned(sched[s.key]) && sched[s.key].start) { segments.push({ list: seg, until: addDays(sched[s.key].start, -1), anchor: s }); seg = []; }
    else if (isSprint(s) && free(s)) seg.push(s);
    else if (seg.length && !impact.includes(s)) seg.push(s);
  }
  if (seg.length) segments.push({ list: seg, until: null, anchor: null });

  let short = 0, after = null, anchored = null;
  for (const { list, until, anchor } of segments) {
    const spr = list.filter((s) => isSprint(s) && free(s));
    const core = list.map((s) => s.key);
    let grow = spr, keys = core, target = until && until < end ? until : end;
    if (!until) {
      const whole = [...core, ...impact.map((s) => s.key)];
      const spare = gap(/** @type {string} */ (endOf(whole)), end);
      const base = spr.reduce((a, s) => a + net[s.key], 0);
      if (impact.length && spare >= 0) { keys = whole; grow = [...spr, ...impact.filter((s) => free(s) && required(s))]; }
      else if (impact.length && base + spare >= Math.max(SPRINT_DAYS_MIN * spr.length, SPRINT_SHRINK * base)) keys = whole;
    }
    const w = grow.map((s) => /** @type {number} */ (weight.get(s.key)));
    let total = grow.reduce((a, s) => a + net[s.key], 0);
    let best = null, fits = 0, over = Infinity;
    const least = SPRINT_DAYS_MIN * grow.length;
    // المجموعة «تسير معًا» تجعل مجموع المدد أطول من مداها، فيُصحح بالفرق نفسه الذي تقوله الخطة
    for (let i = 0; i < (shut.length ? 24 : 8); i++) {
      const got = gap(/** @type {string} */ (endOf(keys)), target);
      const score = got < 0 ? 1e4 - got : got;
      if (!best || score < best.score) best = { score, got, days: { ...days }, net: { ...net } };
      if (!got) break;
      const had = total;
      total += got;
      // مع المحجوب يقفز اليوم الواحد فترة كاملة، فيُحصر المجموع بين ما وسعته المدة وما تجاوزها
      if (shut.length) {
        if (got > 0) fits = Math.max(fits, had); else over = Math.min(over, had);
        if (total <= fits || total >= over) total = Math.floor((fits + over) / 2);
        if (total < least && had > least) total = least;
        if (total === had || total === fits) break;
      }
      if (total < SPRINT_DAYS_MIN * grow.length) { short = Math.max(short, SPRINT_DAYS_MIN * grow.length - total); anchored = anchored || anchor; break; }
      shareDays(total, w, SPRINT_DAYS_MIN).forEach((n, k) => { net[grow[k].key] = days[grow[k].key] = Math.min(PLAN_DAYS_MAX, n); });
      fit();
    }
    if (best && !short) { Object.assign(days, best.days); Object.assign(net, best.net); }
  }
  if (short) return { ...out(daysBetween(start, addDays(end, short)) + 1), anchor: anchored ? anchored.title_ar || anchored.key : null };

  // يوم الختام في يوم مسموح: يُقصّر آخر سبرنت يومًا بعد يوم حتى يقع فيه، فلا يُفتح يوم حضوره في عطلة
  const closers = closing.filter(free);
  const tight = () => sprintDayItems({ stages: closers, requirements, windows: planOf().windows, off: planOffKeys(sched), cohort, any: true })
    .some((x) => x.from && daysInWindow(x.from, x.to, weekdays, shut).length < Math.min(x.count, daysBetween(x.from, x.to) + 1));
  if (closers.length && tight()) {
    const keep = { ...days };
    const inShut = (s) => shut.length > 0 && !!blockedAt(planOf().byKey[s.key]?.to, shut);
    let moved = null;
    for (let i = 0; i < 6; i++) {
      moved = [...mine].reverse().find((x) => days[x.key] > SPRINT_DAYS_MIN) || null;
      if (!moved) break;
      days[moved.key] -= 1;
      if (!tight() && !inShut(moved)) break;
    }
    if (tight() || (moved && inShut(moved))) {
      Object.assign(days, keep);
      // قبله أيام محجوبة فلا يُقصّر إليها: يُمد آخر سبرنت يومًا بعد يوم ما دام الختام داخل المدة
      const s = shut.length ? mine[mine.length - 1] : null;
      for (let i = 0; s && i < 6 && tight(); i++) days[s.key] += 1;
      if (s && (tight() || (endOf(closers.map((x) => x.key)) || '') > end)) Object.assign(days, keep);
    }
  }
  const fin = endOf(impact.map((s) => s.key));
  if (fin && fin > end) after = fin;
  return out(null, after);
}

// لماذا لا تُحفظ خطة هذه الدفعة، أو '' (البند 4.5 والقرار 21)
export function planLock(cohort) {
  const c = cohort || {};
  if (c.status === 'closed') return { code: 'cohort_closed', msg: 'الدفعة مغلقة: خطتها للقراءة فقط.' };
  if (c.is_default && !c.program_version_id) {
    return { code: 'open_unpinned', msg: 'الدفعة المفتوحة يدخلها كل من ليس في دفعة، فأي تعديل في خطتها يمس الجميع. لا تُعدَّل قبل تثبيتها على نسخة من برنامجها: اربطها بنسخة من ملفها أولًا.' };
  }
  return null;
}

const windowsFor = (stages, cohort) => (cohort?.starts_on && !cohort?.is_default ? cohortPlan(stages, cohort).windows : null);

/** أثر تعديل الخطة قبل الحفظ (نافذة الأثر، البند 4.2 هـ): ما تغيّر سطرًا سطرًا، ومن يقف في كل مرحلة تغيّرت، والمعالم
 * التي يتغير موعدها أو تنقلب متأخرة أو تُستبعد بالإيقاف، وبريد «معلم متأخر» الذي يمنعه الحارس.
 * people: [{ id, at, stagesDone, records, open, after }] من رحلة كل عضو كما يراها (journeyFor)، أو null إن لم تُحسب.
 *   at: موضعه الآن، وstagesDone: ما أكمل (منهما يُعرف من تجاوز مرحلة تعود)، وopen: مراحل ليست مقفلة عليه الآن، وafter: حالة كل مرحلة عليه بالخطة الجديدة (تُحسب حين يُعاد تشغيل مرحلة فقط)
 * booked: { مفتاح مرحلة: عدد جلسات التوجيه المحجوزة القادمة فيها } لما يُوقف (تحذير لا منع، البند 4.6)
 * @param {{ stages: any[], before?: any, after?: any, cohort?: any, milestones?: any[], people?: any[]|null, today?: any, cutoff?: string, booked?: Record<string, number>, endsOn?: string | null }} o */
export function planImpact({ stages = [], before = {}, after = {}, cohort = {}, milestones = [], people = null, today = null, cutoff = undefined, booked = {}, endsOn = undefined }) {
  const c0 = { ...cohort, schedule: before || {} };
  // نهاية الدفعة المسجلة بعد التعديل («اجعل نهاية الدفعة …»): تحرك معالم «نهاية الدفعة» والمسار الممتد إلى نهايتها
  const ends = endsOn !== undefined && (endsOn || null) !== (cohort.ends_on ? String(cohort.ends_on).slice(0, 10) : null) ? { before: cohort.ends_on ? String(cohort.ends_on).slice(0, 10) : null, after: endsOn || null } : null;
  const c1 = { ...cohort, schedule: after || {}, ...(ends ? { ends_on: ends.after } : {}) };
  const p0 = cohortPlan(stages, c0), p1 = cohortPlan(stages, c1);
  const titleOf = new Map(stages.map((s) => [s.key, s.title_ar || s.key]));
  const changes = stages.map((s) => {
    const a = p0.byKey[s.key], b = p1.byKey[s.key];
    if (!a || !b) return null;
    // المسار المستمر (T1): طبيعته ونهايته في الطرفين، فتسمي النافذة والبريد تغيّر امتداده
    const side = (x) => ({ days: x.days, from: x.from, to: x.to, source: x.source, off: !!x.off, with: x.with || null, with_title: x.with ? titleOf.get(x.with) || x.with : null, offset: x.offset || 0,
      ...(x.lane === 'track' ? { lane: 'track', until: x.until } : {}) });
    // الإيقاف والإعادة سطر واحد بلا مقارنة تواريخ: الموقوفة لا نافذة لها
    if (!!a.off !== !!b.off) return { key: s.key, title: titleOf.get(s.key), before: side(a), after: side(b), days_changed: false, off: b.off ? 'stop' : 'start' };
    const parChanged = (a.with || null) !== (b.with || null) || (a.offset || 0) !== (b.offset || 0);
    const untilChanged = b.lane === 'track' && (a.until !== b.until || a.to !== b.to);
    if (a.off || (a.days === b.days && a.from === b.from && a.to === b.to && !parChanged && !untilChanged)) return null;
    // المسار: مدته تتبع نهايته، فما تغيّر نهايته لا مدته
    if (b.lane === 'track') return { key: s.key, title: titleOf.get(s.key), before: side(a), after: side(b), days_changed: false, with_changed: parChanged, track: true, until_changed: untilChanged };
    return { key: s.key, title: titleOf.get(s.key), before: side(a), after: side(b), days_changed: a.days !== b.days, with_changed: parChanged };
  }).filter(Boolean);
  const stopped = changes.filter((x) => x.off === 'stop').map((x) => x.key);
  const started = changes.filter((x) => x.off === 'start').map((x) => x.key);
  const shift = p0.end && p1.end ? daysBetween(p0.end, p1.end) : 0;
  // «تُفتح يوم N» لا تتبع المدد (القرار 20): تُسمّى صراحة إن تحركت نافذتها
  const dayRules = changes.filter((x) => !x.off && stageRules(stages.find((s) => s.key === x.key)).unlock === 'day').map((x) => x.title);
  // «بعد مراحل» تنتظر موقوفة: يُحذف شرطها في هذه الدفعة (القرار 22)، وتُسمّى هنا ما صار فتحها لا ينتظرها
  const rewritesOf = (sched) => {
    const off = planOffKeys(sched);
    return planRules(stages.filter((s) => !off.has(s.key)), off).rewrites;
  };
  const r0 = new Map(rewritesOf(before).map((x) => [x.key, x]));
  const rewrites = rewritesOf(after).filter((x) => {
    const was = r0.get(x.key);
    return !was || x.dropped.some((k) => !was.dropped.includes(k));
  }).map((x) => ({ ...x, dropped_titles: x.dropped.map((k) => titleOf.get(k) || k) }));
  const w0 = windowsFor(stages, c0), w1 = windowsFor(stages, c1);
  // المعالم التي تسري قبل وبعد: معالم الموقوفة تُستبعد (cohortMilestones، القرار 15)، ومعالم المعادة ترجع
  const live = (milestones || []).filter((m) => m.active !== false);
  const in0 = new Set(cohortMilestones(live, c0).map((m) => m.id)), in1 = new Set(cohortMilestones(live, c1).map((m) => m.id));
  // الخطة كما تقرؤها المعالم (planSchedule): المفتوحة بلا تواريخ مثبتة، كما في milestoneStatuses
  const ctx = (w, cc) => ({ startsOn: cohort.starts_on || null, endsOn: cc.ends_on || null, schedule: planSchedule(cc), windows: w });
  const moved = live.filter((m) => in0.has(m.id) && in1.has(m.id)).map((m) => {
    const a = milestoneDueInfo(m, ctx(w0, c0)).due, b = milestoneDueInfo(m, ctx(w1, c1)).due;
    return a === b ? null : { id: m.id, title: m.title_ar, before: a, after: b };
  }).filter(Boolean);
  const excluded = live.filter((m) => in0.has(m.id) && !in1.has(m.id)).map((m) => ({ id: m.id, title: m.title_ar, stage: m.stage_key }));
  const restored = live.filter((m) => !in0.has(m.id) && in1.has(m.id)).map((m) => ({ id: m.id, title: m.title_ar, stage: m.stage_key, after: milestoneDueInfo(m, ctx(w1, c1)).due }));

  let who = null, late = null, mail = null, moving = null, reenabled = null, notify = null;
  if (Array.isArray(people)) {
    const here = {};
    let flips = 0, held = 0, cleared = 0;
    const flipped = new Set();
    const t = today ? String(new Date(today).toISOString()).slice(0, 10) : undefined;
    for (const p of people) {
      // كل مرحلة جارية عليه (ats من currentStages)، فمن يسير في مرحلتين معًا يُعدّ في كل منهما كما في الخريطة (R3b)
      for (const k of p.ats || (p.at ? [p.at] : [])) here[k] = (here[k] || 0) + 1;
      if (!live.length) continue;
      const o = { stagesDone: p.stagesDone instanceof Set ? p.stagesDone : new Set(p.stagesDone || []), records: p.records || {}, stages, today: t };
      const s0 = new Map(milestoneStatuses(live, { ...o, cohort: c0 }).map((m) => [m.id, m]));
      for (const m of milestoneStatuses(live, { ...o, cohort: c1 })) {
        const was = s0.get(m.id);
        if (m.status === 'late' && was?.status !== 'late') { flips += 1; flipped.add(p.id); }
        if (was?.status === 'late' && m.status !== 'late') cleared += 1;
        // بريد كان سيُرسل في التشغيلة التالية بلا حارس الخطة: صار متأخرًا فوق المهلة بهذا التعديل. موعده قبل يوم الحفظ
        // دائمًا، فيمنعه الحارس (يوم آخر حفظ للخطة في lateMilestoneNotices)، ويبقى ظاهرًا متأخرًا في الرحلة واللوحة
        if (lateNoticeAllowed(m, MILESTONE_GRACE_DAYS, cutoff) && !(was && lateNoticeAllowed(was, MILESTONE_GRACE_DAYS, cutoff))) held += 1;
      }
    }
    who = { total: people.length, by_stage: changes.filter((x) => !x.off).map((x) => ({ key: x.key, title: x.title, here: here[x.key] || 0 })).filter((x) => x.here > 0) };
    // من يقف الآن في مرحلة تُوقف: ينتقل إلى ما بعدها، وما أنجزه فيها محفوظ (البند 4.5، القاعدة 2)
    moving = stopped.map((k) => ({ key: k, title: titleOf.get(k), here: here[k] || 0 }));
    late = { milestones: flips, people: flipped.size, cleared };
    mail = { send: 0, held };
    // إعادة تشغيل مرحلة تجاوزها مشاركون وهي موقوفة (القرار 12): من فُتحت له مرحلة بعدها، وتصير هي نشطة عليه بالخطة الجديدة
    const order = new Map([...stages].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map((s, i) => [s.key, i]));
    reenabled = started.map((k) => {
      // «تجاوزها» بالتقدم لا بما ليس مقفلًا: موضعه الآن بعدها، أو أكمل مرحلة بعدها. فالقادم الجديد في الملف لا يُعد وإن
      // فُتحت مرحلة لاحقة بلا شرط تقدم (دائمًا أو يوم ثابت)، فلا يُعفى من مرحلة لم يصلها
      const ko = order.get(k) ?? 1e9;
      const later = (x) => (order.get(x) ?? -1) > ko;
      const ids = people.filter((p) => p.after && p.after[k] === 'active'
        && ((p.at && later(p.at)) || [...(p.stagesDone || [])].some(later))).map((p) => p.id);
      return { key: k, title: titleOf.get(k), passed: ids.length, ids };
    });
    // «أبلغ المشاركين» (القرار 13): من في الرحلة ولم ينهها
    notify = { members: people.filter((p) => p.at).length };
  }
  // السبرنت الموقوف: محتواه ينطوي في جاره. إلى أين، من قاعدة الطي نفسها
  const folds = foldsOf(stages, stopped, after, titleOf);
  const bookedRows = stopped.map((k) => ({ key: k, title: titleOf.get(k), sessions: Number(booked?.[k]) || 0 })).filter((x) => x.sessions > 0);
  // سبرنت فُتح بتاريخه ويتأخر موعده: يُقفل على من فُتح له حتى الموعد الجديد، فيُقال قبل الحفظ
  const day = today ? new Date(today).toISOString().slice(0, 10) : null;
  const relock = !day || cohort.is_default ? [] : changes.filter((x) => !x.off && !x.track && x.before.from && x.before.from <= day && x.after.from > day && isSprint(stages.find((s) => s.key === x.key)))
    .map((x) => ({ key: x.key, title: x.title, until: x.after.from }));
  return {
    ...(relock.length ? { relock } : {}),
    changes, stopped, started, end: { before: p0.end, after: p1.end, shift }, ...(ends ? { ends } : {}), total: { before: p0.total_days, after: p1.total_days },
    day_rules: dayRules, rewrites, milestones: moved, excluded, restored, people: who, moving, reenabled, booked: bookedRows, late, mail, notify, issues: p1.issues,
    open: cohort.is_default ? { members: Array.isArray(people) ? people.length : null } : null,
    ...(p1.tracks ? { titles: Object.fromEntries(titleOf) } : {}), ...(folds.length ? { folds } : {}),
  };
}

function foldsOf(stages, stopped, after, titleOf) {
  const keys = (stages || []).filter((s) => isSprint(s) && stopped.includes(s.key)).map((s) => s.key);
  if (!keys.length) return [];
  return foldOffSprints(stages, keys.map((k) => ({ id: k, kind: 'reading', stage_key: k })), planOffKeys(after)).filter((r) => r.folded_from)
    .map((r) => ({ key: r.folded_from, title: titleOf.get(r.folded_from), to: r.stage_key, to_title: titleOf.get(r.stage_key) }));
}

// سطور نافذة الأثر بالعربية، من planImpact وحده، فتقول اللوحة ما يقوله الخادم بالكلمات نفسها
export const peopleAr = (n) => (n === 1 ? 'مشارك واحد' : n === 2 ? 'مشاركان' : `${n} ${unitAr(n, 'مشاركين', 'مشاركًا')}`);
const msAr = (n) => (n === 1 ? 'مَعلم واحد' : n === 2 ? 'مَعلمان' : `${n} ${unitAr(n, 'معالم', 'مَعلمًا')}`);
const msgAr = (n) => (n === 1 ? 'رسالة واحدة' : n === 2 ? 'رسالتان' : `${n} ${unitAr(n, 'رسائل', 'رسالة')}`);
const sessionsAr = (n) => (n === 1 ? 'جلسة واحدة محجوزة' : n === 2 ? 'جلستان محجوزتان' : `${n} ${unitAr(n, 'جلسات محجوزة', 'جلسة محجوزة')}`);
/** opts.notify: «أبلغ المشاركين» مختار في نافذة الحفظ (القرار 13)، فيقول سطر البريد ما سيصل ومن يصله
 * @param {any} impact @param {(d: string) => string} [fmt] @param {{ notify?: boolean }} [opts] */
export function impactLines(impact, fmt = (d) => d, { notify = false } = {}) {
  if (!impact) return [];
  const out = [];
  const titleOf = (k) => (impact.changes.find((x) => x.key === k) || {}).title || (impact.titles || {})[k] || k;
  for (const x of impact.changes) {
    if (x.off === 'stop') { out.push({ key: `c-${x.key}`, kind: 'change', off: 'stop', text: `${x.title}: تُوقف لهذه الدفعة، فلا تأخذ من الرحلة وقتًا ويُزاح ما بعدها` }); continue; }
    if (x.off === 'start') {
      const when = x.after.from ? `، ${x.after.from === x.after.to ? fmt(x.after.from) : `من ${fmt(x.after.from)} إلى ${fmt(x.after.to)}`}` : '';
      out.push({ key: `c-${x.key}`, kind: 'change', off: 'start', text: `${x.title}: تعود إلى رحلة هذه الدفعة بمدة ${planDurationAr(x.after.days)}${when}` });
      continue;
    }
    if (x.track) {
      // المسار المستمر (T1): يسير بجانب الرحلة، فسطره امتداده من بدايته إلى نهايته ولا يُقال إنه يزيح ما بعده
      const span = x.after.from ? `من ${fmt(x.after.from)} إلى ${fmt(x.after.to)}` : '';
      const was = x.until_changed && x.before.until !== x.after.until ? `، بدل «${untilAr(x.before.until, titleOf)}»` : x.before.to && x.before.to !== x.after.to ? `، بدل ${fmt(x.before.to)}` : '';
      out.push({ key: `c-${x.key}`, kind: 'change', track: true, text: `${x.title} (مسار مستمر): ${untilAr(x.after.until, titleOf)}${span ? `، فيصير ${span}` : ''}${was}. لا يؤخر ما بعده` });
      continue;
    }
    const par = x.with_changed ? withChangeAr(x) : '';
    const dur = x.days_changed ? `${planDurationAr(x.before.days)} إلى ${planDurationAr(x.after.days)}` : par ? '' : 'بمدتها نفسها';
    const lead = [par, dur].filter(Boolean).join('، ومدتها ');
    const when = x.after.from ? `${x.days_changed || par ? '، فتصير' : '، وتصير'} ${x.after.from === x.after.to ? fmt(x.after.from) : `من ${fmt(x.after.from)} إلى ${fmt(x.after.to)}`}` : '';
    // التثبيت بتاريخ (التواريخ المباشرة) وتحريره: يُقال صراحة، لأن المثبتة لا تتحرك بعدها بتغيير ما قبلها
    const pin = x.after.source === 'pinned' && x.before.source !== 'pinned' ? '، مثبتة بتاريخها فلا تتبع ما قبلها' : x.before.source === 'pinned' && x.after.source !== 'pinned' ? '، وتتبع المدد بعد أن كانت مثبتة بتاريخ' : '';
    out.push({ key: `c-${x.key}`, kind: 'change', text: `${x.title}: ${lead}${when}${pin}` });
  }
  for (const x of impact.relock || []) out.push({ key: `relock-${x.key}`, kind: 'warn', text: `«${x.title}» مفتوح الآن، وبهذا التعديل يُقفل على المشاركين حتى ${fmt(x.until)}` });
  for (const f of impact.folds || []) {
    out.push({ key: `fold-${f.key}`, kind: 'note', text: `محتوى «${f.title}» لا يسقط: قراءته ووثائقه وأدلته تنتقل إلى «${f.to_title}»، وجلسات توجيهه تُوزع على ما بقي. ويتوقف ما فيه من يوم حي ومختبر ولقاء واستبانة وفيديو` });
  }
  // التوازي (R3a والقرار 6): متى تُفتح لأصحابها، والإزاحة تخطيط للتواريخ وحدها لا تقفل حتى موعدها
  for (const x of impact.changes.filter((c) => c.with_changed && !c.off && !c.track)) {
    const b = x.after, a = x.before;
    if ((a.with || null) === (b.with || null) && !b.offset) continue;
    const open = b.with ? `«${x.title}» تُفتح لأصحابها مع بداية «${b.with_title}»` : `«${x.title}» تُفتح لأصحابها بعد اكتمال الإلزامية قبلها`;
    out.push({ key: `par-${x.key}`, kind: 'note', text: b.with && b.offset ? `${open}، والإزاحة تخطيط للتواريخ وحدها فلا تقفلها حتى موعدها المخطط` : open });
  }
  if (impact.ends) {
    const e = impact.ends;
    out.push({ key: 'ends', kind: 'end', text: `نهاية الدفعة المسجلة تصير ${e.after ? fmt(e.after) : 'بلا تاريخ'}${e.before ? ` بدل ${fmt(e.before)}` : ''}، فتتبعها معالم «نهاية الدفعة» وما يمتد إلى نهايتها` });
  }
  const sh = impact.end.shift;
  if (sh) out.push({ key: 'end', kind: 'end', text: `${sh > 0 ? 'تتأخر' : 'تتقدم'} نهاية الرحلة ${daysAr(Math.abs(sh))}${impact.end.after ? `، فتنتهي ${fmt(impact.end.after)}` : ''}` });
  if (impact.day_rules.length) out.push({ key: 'day', kind: 'note', text: `${impact.day_rules.map((t) => `«${t}»`).join(' و')} تُفتح بيوم ثابت من بداية الدفعة (قاعدة البرنامج)، فلا يتحرك فتحها مع المدد` });
  // القرار 22: ما كان ينتظر الموقوفة بشرط «بعد مراحل» يُفتح في هذه الدفعة بلا انتظارها
  for (const r of impact.rewrites || []) {
    const names = r.dropped_titles.map((t) => `«${t}»`).join(' و');
    out.push({ key: `rw-${r.key}`, kind: 'note', text: r.rule === 'with'
      ? `«${r.title}» كانت تبدأ مع ${names}، فصارت في هذه الدفعة تُفتح بعد ما قبلها`
      : `«${r.title}» كانت تُفتح بعد اكتمال ${names}، فصار فتحها في هذه الدفعة لا ينتظرها${r.to === 'previous' ? ' (تُفتح بعد ما قبلها)' : ''}` });
  }
  if (impact.open) out.push({ key: 'open', kind: 'warn', text: `الدفعة المفتوحة: يمس التعديل ${impact.open.members == null ? 'كل من ليس في دفعة' : `${peopleAr(impact.open.members)} ليسوا في دفعة`}، والمدد نسبية من دخول كل منهم` });
  // من يقف الآن في مرحلة تُوقف (البند 4.5، القاعدة 2)
  for (const m of impact.moving || []) {
    out.push({ key: `mv-${m.key}`, kind: 'people', text: m.here ? `${peopleAr(m.here)} في «${m.title}» الآن ${m.here === 1 ? 'ينتقل' : m.here === 2 ? 'ينتقلان' : 'ينتقلون'} إلى ما بعدها، ${m.here === 1 ? 'وما أنجزه' : m.here === 2 ? 'وما أنجزاه' : 'وما أنجزوه'} فيها محفوظ ويعود إن أُعيد تشغيلها` : `لا أحد في «${m.title}» الآن` });
  }
  for (const r of impact.reenabled || []) {
    if (r.passed) out.push({ key: `re-${r.key}`, kind: 'reenable', stage: r.key, passed: r.passed, text: `${peopleAr(r.passed)} ${r.passed === 1 ? 'تجاوز' : r.passed === 2 ? 'تجاوزا' : 'تجاوزوا'} «${r.title}» وهي موقوفة، وإعادتها تجعلها نشطة عليهم وقد تقفل ما بعدها` });
  }
  for (const b of impact.booked || []) out.push({ key: `bk-${b.key}`, kind: 'warn', text: `${sessionsAr(b.sessions)} في «${b.title}» ستُحجب عن أصحابها ما دامت موقوفة` });
  if (impact.people) {
    const by = impact.people.by_stage;
    // بصيغة التصور (4.2 هـ): «12 مشاركًا في التدريب الآن، و3 في التوجيه». المراحل هنا كل ما تتغير مواعيده، لا ما تغيّرت مدته وحده
    if (by.length || !(impact.moving || []).length) {
      out.push({ key: 'people', kind: 'people', text: by.length
        ? `في المراحل التي تتغير مواعيدها: ${by.map((x, i) => (i ? `${x.here} في ${x.title}` : `${peopleAr(x.here)} في ${x.title} الآن`)).join('، و')}`
        : 'لا أحد الآن في المراحل التي تتغير مواعيدها' });
    }
  } else out.push({ key: 'people', kind: 'note', text: 'لم يُحسب أثره على كل عضو (الدفعة أكبر من أن تُحسب هنا). المعالم والمواعيد تتبع الخطة الجديدة' });
  out.push({ key: 'ms', kind: impact.milestones.length ? 'ms' : 'note', text: impact.milestones.length ? `${msAr(impact.milestones.length)} ${impact.milestones.length === 1 ? 'يتغير موعده' : impact.milestones.length === 2 ? 'يتغير موعدهما' : 'تتغير مواعيدها'}` : 'لا يتغير موعد أي مَعلم' });
  // القرار 15: معالم الموقوفة تُستبعد من الدفعة ومن درجة المعالم، ولا تُحذف من البرنامج
  if ((impact.excluded || []).length) {
    const n = impact.excluded.length;
    out.push({ key: 'excl', kind: 'ms', text: `${msAr(n)} للمراحل الموقوفة ${n === 1 ? 'يُستبعد' : n === 2 ? 'يُستبعدان' : 'تُستبعد'} من هذه الدفعة ومن درجة المعالم: ${impact.excluded.map((m) => `«${m.title}»`).join(' و')}، ولا ${n === 1 ? 'يُحذف' : 'تُحذف'} من البرنامج` });
  }
  if ((impact.restored || []).length) {
    const n = impact.restored.length;
    out.push({ key: 'rest', kind: 'ms', text: `${n === 1 ? 'يعود' : 'تعود'} ${msAr(n)} للمراحل المعادة: ${impact.restored.map((m) => `«${m.title}»${m.after ? ` (${fmt(m.after)})` : ''}`).join(' و')}` });
  }
  if (impact.late) {
    if (impact.late.milestones) out.push({ key: 'late', kind: 'warn', text: `${msAr(impact.late.milestones)} ${impact.late.milestones === 1 ? 'يصير متأخرًا' : impact.late.milestones === 2 ? 'يصيران متأخرين' : 'تصير متأخرة'} على أصحابها (عدد من يتأثر: ${impact.late.people})` });
    if (impact.late.cleared) out.push({ key: 'cleared', kind: 'ok', text: `ويعود في الموعد ما كان متأخرًا: ${msAr(impact.late.cleared)}` });
  }
  const held = impact.mail?.held ? ` ${msgAr(impact.mail.held)} «مَعلم متأخر» عن مواعيد صارت في الماضي تُحجب بحارس البريد.` : '';
  if (notify && impact.notify?.members) {
    out.push({ key: 'mail', kind: 'mail', text: `البريد: يصل ${peopleAr(impact.notify.members)} في الرحلة إشعار «تغيّرت مواعيد رحلتك» في ملفه وبريده.${held} والتذكيرات تُحسب من المواعيد الجديدة` });
  } else {
    out.push({ key: 'mail', kind: 'mail', text: impact.mail?.held
      ? `البريد: لن يُرسل شيء الآن.${held} والتذكيرات تُحسب من المواعيد الجديدة`
      : 'البريد: لن يُرسل شيء الآن، والتذكيرات تُحسب من المواعيد الجديدة' });
  }
  return out;
}

// سطر التوازي في نافذة الأثر: المرجع والإزاحة قبل وبعد
const startAr = (n) => (n ? `بعد ${daysAr(n)} من بدايتها` : 'من بدايتها');
function withChangeAr(x) {
  const a = x.before, b = x.after;
  if (!b.with) return `لم تعد تسير مع «${a.with_title}»، فتبدأ بعد ما قبلها`;
  if (!a.with) return `تسير مع «${b.with_title}» ${startAr(b.offset)}`;
  if (a.with !== b.with) return `تسير مع «${b.with_title}» بدل «${a.with_title}» ${startAr(b.offset)}`;
  return `تسير مع «${b.with_title}» ${startAr(b.offset)} بدل ${a.offset ? daysAr(a.offset) : 'بدايتها'}`;
}

// إشعار «أبلغ المشاركين» (القرار 13): نص واحد للدفعة من الأثر نفسه، يُكتب في ملف كل مشارك ويصله بريده بقالب الملاحظات القائم
// (observations.ts record، بمفتاح cohort_plan ومرجع الحفظ فلا يُكتب مرتين). لا أسماء ولا أرقام نسخ، ويصف ما تغيّر وحده
const dayLongAr = (iso) => { try { return new Date(`${iso}T00:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch { return iso; } };
/** @param {any} impact @param {(d: string) => string} [fmt] @returns {{ title: string, body: string }} */
export function planNotice(impact, fmt = dayLongAr) {
  const name = (k) => `«${(impact.changes.find((x) => x.key === k) || {}).title || k}»`;
  const list = (ks) => ks.map(name).join(' و');
  const parts = [];
  if (impact.stopped?.length) parts.push(`لم تعد ${list(impact.stopped)} ضمن رحلة دفعتك، وما أنجزته فيها محفوظ.`);
  for (const f of impact.folds || []) parts.push(`محتوى «${f.title}» صار ضمن «${f.to_title}».`);
  if (impact.started?.length) parts.push(`عادت ${list(impact.started)} إلى رحلة دفعتك.`);
  const dur = impact.changes.filter((x) => !x.off && x.days_changed).map((x) => x.key);
  if (dur.length) parts.push(`تغيّرت مدة ${list(dur)}.`);
  const par = impact.changes.filter((x) => !x.off && !x.track && x.with_changed && !x.days_changed).map((x) => x.key);
  if (par.length) parts.push(`تغيّر توقيت ${list(par)}.`);
  // المسار المستمر (T1): يسير معه طوال الرحلة، فيُقال ما تغيّر في امتداده لا في مدته
  const lane = impact.changes.filter((x) => !x.off && x.track).map((x) => x.key);
  if (lane.length) parts.push(`تغيّر امتداد ${list(lane)} الذي يسير معك.`);
  if (impact.end?.after && impact.end.shift) parts.push(`وتنتهي رحلتك الآن ${fmt(impact.end.after)}.`);
  else if (impact.ends?.after) parts.push(`وتنتهي دفعتك الآن ${fmt(impact.ends.after)}.`);
  parts.push('افتح رحلتك لترى المواعيد الجديدة لكل مرحلة ومَعلم.');
  return { title: 'تغيّرت مواعيد رحلتك', body: `حدّث فريق البرنامج خطة دفعتك. ${parts.join(' ')}` };
}

// ملخص الأثر الذي يُكتب في السجل مع كل حفظ (البند 4.6): أعداد لا أسماء
export const impactSummary = (impact) => (impact ? {
  changes: impact.changes.map((x) => ({
    key: x.key, before: x.before.days, after: x.after.days, ...(x.off ? { off: x.off } : {}),
    ...(x.with_changed ? { with: [x.before.with, x.after.with], offset: [x.before.offset, x.after.offset] } : {}),
    ...(x.track ? { track: true } : {}), ...(x.until_changed ? { until: [x.before.until || null, x.after.until || null] } : {}),
  })),
  stopped: impact.stopped || [], started: impact.started || [], excluded: (impact.excluded || []).length,
  shift: impact.end.shift, milestones: impact.milestones.length, ...(impact.ends ? { ends: [impact.ends.before, impact.ends.after] } : {}),
  late: impact.late ? impact.late.milestones : null, held: impact.mail ? impact.mail.held : null,
  people: impact.people ? impact.people.total : null,
} : null);

// «اجعل نهاية الدفعة …» (تصور محرر رحلة الدفعة 4.2 أ): نهاية الدفعة المسجلة تُضبط من التبويب على نهاية السلسلة المحسوبة،
// بمعاينة الأثر والحفظ نفسيهما. يوم صالح في دفعة مؤرخة غير مفتوحة، لا قبل بدايتها. null: لا تعديل
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** @param {any} cohort @param {unknown} v @returns {{ code: string, msg: string } | null} */
export function planEndsIssue(cohort, v) {
  const c = cohort || {};
  if (c.is_default) return { code: 'ends_open', msg: 'الدفعة المفتوحة بلا نهاية واحدة، فلا تُضبط نهايتها من هنا' };
  if (!c.starts_on) return { code: 'ends_undated', msg: 'حدد تاريخ بداية الدفعة أولًا' };
  const d = String(v ?? '');
  if (!ISO_DAY.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) return { code: 'ends_value', msg: 'نهاية الدفعة يوم بصيغة سنة-شهر-يوم' };
  if (d < String(c.starts_on).slice(0, 10)) return { code: 'ends_before', msg: 'نهاية الدفعة قبل بدايتها' };
  return null;
}
/** نهاية السلسلة المحسوبة حين تخالف نهاية الدفعة المسجلة (over_end بعدها، وchain_end_mismatch قبلها مع مسار ممتد)، وإلا null.
 * هي القيمة التي يقترحها زر «اجعل نهاية الدفعة …»
 * @param {any[]} stages @param {any} cohort */
export function chainEndOffer(stages, cohort) {
  const c = cohort || {};
  if (c.is_default || !c.starts_on || !c.ends_on) return null;
  const p = cohortPlan(stages, c);
  const ends = String(c.ends_on).slice(0, 10);
  if (!p.end || p.end === ends) return null;
  const why = (p.issues || []).find((x) => x.code === 'over_end' || x.code === 'chain_end_mismatch');
  return why ? { end: p.end, ends_on: ends, code: why.code } : null;
}

// أفعال حفظ خطة الدفعة في السجل: حارس بريد «معلم متأخر» يقرؤها (lateMilestoneNotices)
export const PLAN_ACTIONS = Object.freeze(['cohort.plan', 'cohort.plan-undo', 'journey.generate']);
// وما يقرؤه حارس البريد وحده: ترقية الدفعة إلى نسخة (cohort.upgrade) تحرك مواعيد المراحل كما يحركها حفظ الخطة (مسار مستمر
// يخرج من السلسلة فيتقدم ما بعده)، وسطرها بلا moved_ids فيُعامل كأنه حرّك كل معالم الدفعة يومها. لا يدخل PLAN_ACTIONS لأن
// تراجع الخطة يقرأ آخر سطر منها، والترقية لا يتراجع عنها التراجع
export const MAIL_GUARD_ACTIONS = Object.freeze([...PLAN_ACTIONS, 'cohort.upgrade']);
// الحارس لدفعة: الأحدث بين يوم البيئة (cutoffFrom) ويوم آخر حفظ لخطتها، فما صار متأخرًا بتعديل الخطة لا يُرسل عنه
export const planCutoff = (cutoff, planDay) => (planDay && (!cutoff || planDay > cutoff) ? planDay : cutoff);
/** حارس الخطة لدفعة من صفوف سجلها (cohort.plan وcohort.plan-undo، بعمود after): لكل معلم يوم آخر حفظ حرّك موعده
 * (after.moved_ids)، وما حفظه سطر بلا moved_ids (قبل تسجيلها) يُعامل كأنه حرّك كل المعالم يومها
 * @param {any[]} rows @returns {{ moved: Record<string, string>, all: string | null }} */
export function planGuard(rows) {
  /** @type {Record<string, string>} */
  const moved = {};
  let all = null;
  for (const r of rows || []) {
    const d = String(r.created_at || '').slice(0, 10);
    if (!d) continue;
    const ids = r.after && Array.isArray(r.after.moved_ids) ? r.after.moved_ids : null;
    if (!ids) { if (!all || d > all) all = d; continue; }
    for (const id of ids) { const k = String(id); if (!moved[k] || d > moved[k]) moved[k] = d; }
  }
  return { moved, all };
}
// يوم الحارس لمعلم واحد: الأحدث بين يوم البيئة ويوم آخر حفظ حرّك موعده. ما لم يحركه حفظ يبقى على يوم البيئة،
// فمعلم متأخر داخل المهلة في مرحلة لم يمسها التعديل يُرسل عنه كالمعتاد
export const planCutoffFor = (cutoff, guard, id) => {
  const a = guard?.moved?.[String(id)] || null, b = guard?.all || null;
  return planCutoff(cutoff, a && b ? (a > b ? a : b) : a || b);
};
