// ════════════════════════════════════════════════════════════════
// مولد الرحلة (المرحلتان 1 و2 في تصور مولد الرحلة): دالة نقية بلا قاعدة ولا واجهة
// ════════════════════════════════════════════════════════════════
// مدخلات قليلة (البداية، المدة أو النهاية، النوع، عدد المشاركين، وما تحت «متقدم») تعطي خطة تُكتب في أعمدة الدفعة القائمة
// وحدها: schedule (عبر planEdit)، ends_on، stage_modes، level_mode/content_level، project_mode، focus، identity.template.
// ولا تواريخ أيام فيها: يقترح المراحل ونوافذها وأنماطها و«خطة أيام» (dayPlan) هي مدخلات مولد الأيام، فتواريخ الأيام
// مصدرها الواحد workshop_sessions بكاتبها الواحد admin.days-generate (قرار المالك 1 في تصور المنظومة). المحرك قائم: suggestDays يوزع المدد، وplanEdit يكتب
// الخطة بحراسه، وcohortPlan يحسب تواريخها. يقرؤه admin.cohort-plan (op: generate) واللوحة للمعاينة الحية، فلا يختلفان.
// جدول القواعد لأربع مدد (30 و90 و180 و365 يومًا) مرجع قابل للمعايرة، وما بينها بالتناسب الخطي (قرار المالك). وكل ما
// يقترحه المولد يُعدَّل بعد الحفظ بالأدوات القائمة في تبويب «الرحلة».
// برنامج السبرنتات (rules.sprint) له توزيعه: المدة على سبرنتاته أيًا كان عددها، ثم يوم الختام، ثم الأثر (sprintSpread)، وdayPlan
// قائمة: لكل نشاط حضور نافذة مرحلته وعدد أيامه. وبرنامج بلا سبرنتات كما كان، ومعه تنبيه إن وقعت أيامه خارج مرحلتها.
import { cohortPlan, PLAN_DAYS_MAX, planOff, planPinned } from './stage-windows.js';
import { addDays, daysBetween } from './milestones.js';
import { blockedDays, hijriBreaks, rangesIn } from './blackout.js';
import { planEdit, planOffBlock, SPRINT_DAYS_MIN, sprintSpread, suggestDays } from './cohort-plan.js';
import { daysAr } from './journey.js';
import { cleanGenerator, EVERY_WEEKS_MAX, generateDays, placeDays, riyadhDayOf, sprintDayItems, SPRINT_WEEKDAYS } from './nadwa-days.js';
import { isSprint, sprintSettings } from './sprint.js';
import { countAr } from './labels.js';

export const JOURNEY_TEMPLATE_NAME = 'journey-gen';
export const JOURNEY_TEMPLATE_VERSION = 1;
export const JOURNEY_TYPES = Object.freeze(['org', 'self', 'initiative']);
export const JOURNEY_TYPE_AR = Object.freeze({ org: 'جهة بمجموعات', self: 'ذاتي', initiative: 'مبادرة للمبتدئين' });
export const JOURNEY_DAYS_MIN = 7;
export const JOURNEY_INTENSIVE_BELOW = 21;
export const GROUP_CAPACITY_DEFAULT = 25;
export const PARTICIPANTS_DEFAULT = 25;
// المدد المقترحة في المعالج: شهر و3 و6 أشهر وسنة
export const JOURNEY_PRESETS = Object.freeze([
  Object.freeze({ days: 30, label: 'شهر' }), Object.freeze({ days: 90, label: '3 أشهر' }),
  Object.freeze({ days: 180, label: '6 أشهر' }), Object.freeze({ days: 365, label: 'سنة' }),
]);

// جدول القواعد: لكل بند قيمته عند كل عمود (COLS). ما بين الأعمدة بالتناسب الخطي، وما قبل أولها بميل أول قطعة
const COLS = [30, 90, 180, 365];
export const JOURNEY_RULES = Object.freeze({
  prep: Object.freeze([3, 7, 10, 14]),          // التهيئة قبل أول يوم تدريب (أيام)
  training: Object.freeze([4, 6, 8, 12]),       // أيام التدريب
  workshops: Object.freeze([1, 3, 6, 12]),      // الورشة الشهرية للذاتي
});
const FLOORS = { prep: 1, training: 3, workshops: 1 };
const CEILS = { training: 12 };

/** قيمة بند عند مدة ما بالتناسب الخطي بين الأعمدة، بلا تقريب */
export function interpolate(values, days) {
  const d = Number(days);
  let i = 0;
  while (i < COLS.length - 2 && d > COLS[i + 1]) i += 1;
  const [x0, x1] = [COLS[i], COLS[i + 1]];
  const [y0, y1] = [values[i], values[i + 1]];
  return y0 + ((y1 - y0) * (Math.min(d, COLS[COLS.length - 1]) - x0)) / (x1 - x0);
}

/** قواعد مدة بعينها: كل بند مقرّب ومحصور */
export function journeyRules(days) {
  const out = {};
  for (const [k, v] of Object.entries(JOURNEY_RULES)) {
    const n = Math.round(interpolate(v, days));
    out[k] = Math.min(CEILS[k] ?? Infinity, Math.max(FLOORS[k] ?? 0, n));
  }
  out.impact = days >= 365 ? [90, 180] : [90];
  return out;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (v) => {
  const d = String(v ?? '').slice(0, 10);
  return ISO.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d ? d : null;
};
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const int = (v, lo, hi) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** المدخلات كما تُحفظ في القالب وتُقرأ في المولد: ما لا يصح يسقط إلى الافتراضي. عدد المشاركين لا يُحفظ (الحد الأدنى في البيانات) */
export function cleanJourneyInputs(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const a = r.advanced && typeof r.advanced === 'object' ? r.advanced : {};
  const adv = {};
  const td = int(a.trainingDays, 1, CEILS.training); if (td) adv.trainingDays = td;
  if (Array.isArray(a.weekdays)) {
    const w = [...new Set(a.weekdays.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort((x, y) => x - y);
    if (w.length) adv.weekdays = w;
  }
  if (a.mode === 'in_person' || a.mode === 'online') adv.mode = a.mode;
  const out = {
    start: realDay(r.start),
    type: JOURNEY_TYPES.includes(r.type) ? r.type : 'org',
    participants: int(r.participants, 1, 30000) ?? PARTICIPANTS_DEFAULT,
    advanced: adv,
  };
  const end = realDay(r.end);
  const days = int(r.days, 1, 100000);
  if (end) out.end = end; else if (days) out.days = days;
  return out;
}

// مرحلة الوثيقة: المرحلة التي فيها بند المشروع الختامي
const docStageOf = (stages, requirements) => {
  const keys = new Set((stages || []).filter((s) => s.active !== false).map((s) => s.key));
  const r = (requirements || []).find((x) => x.active !== false && x.kind === 'capstone' && keys.has(x.stage_key));
  return r ? r.stage_key : null;
};

const cadenceAr = (gap) => {
  const w = gap / 7;
  if (w < 0.8) return 'يومان أسبوعيًا';
  if (w < 1.5) return 'كل أسبوع';
  if (w < 2.5) return 'كل أسبوعين';
  if (w < 3.5) return 'كل 3 أسابيع';
  return 'شهريًا';
};
const dayShortAr = (iso) => {
  try { return new Date(`${iso}T12:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch { return iso; }
};

/** يقسم مدة أطول من الحد إلى دفعتين متتاليتين */
const splitOf = (start, end) => {
  const total = daysBetween(start, end) + 1;
  const half = Math.ceil(total / 2);
  return [{ start, end: addDays(start, half - 1) }, { start: addDays(start, half), end }];
};

/**
 * يولّد خطة رحلة دفعة. نقي وثابت: المدخلات نفسها تعطي الخطة نفسها.
 * @param {any} inputs { start, days أو end, type, participants, advanced }
 * @param {{ stages?: any[], requirements?: any[], cohort?: any, today?: string|Date|null, blocked?: any[]|null, probe?: boolean }} ctx
 *   stages وrequirements: تعريف الدفعة بمدد نسختها (كما يقرؤه admin.cohort-plan). cohort: الدفعة الحالية (خطتها ونهايتها).
 *   blocked: الأيام المحجوبة المحفوظة (blackout.js)، وغيابها لا يغيّر شيئًا. وprobe: نداء البحث عن أقصر مدة نفسه
 *   today: لحماية الجاري: ما بدأ أو ثُبّت لا يمسه المولد
 */
export function generateJourney(inputs, { stages = [], requirements = [], cohort = {}, today = null, blocked = null, probe = false } = {}) {
  const inp = cleanJourneyInputs(inputs);
  const adv = inp.advanced;
  const warnings = [];
  const fail = (code, msg, extra = {}) => ({ ok: false, error: { code, msg, ...extra }, inputs: inp, warnings });
  const now = today ? String(today instanceof Date ? today.toISOString() : today).slice(0, 10) : null;
  const curStart = realDay(cohort?.starts_on);
  const started = !!(curStart && now && curStart <= now);
  // الدفعة الجارية: بدايتها مضت فلا تتغير، والتوليد للمستقبل وحده
  let start = inp.start || curStart;
  if (started && start !== curStart) {
    warnings.push({ code: 'start_kept', msg: 'الدفعة بدأت، فتبقى بدايتها كما هي ويُعاد توزيع ما لم يبدأ وحده' });
    start = curStart;
  }
  if (!start) return fail('start', 'حدد تاريخ البدء');
  if (cohort?.is_default) return fail('open_cohort', 'الدفعة المفتوحة مددها نسبية من دخول كل مشارك، فلا تُولَّد لها رحلة بتواريخ');
  const end = inp.end || (inp.days ? addDays(start, inp.days - 1) : addDays(start, 89));
  if (end < start) return fail('order', 'تاريخ النهاية قبل البدء');
  const D = daysBetween(start, end) + 1;
  if (D > PLAN_DAYS_MAX) {
    const parts = splitOf(start, end);
    return fail('too_long', `المدة ${daysAr(D)} أطول من سنة، فلا تُبنى رحلة واحدة لها. قسّمها إلى دفعتين: الأولى حتى ${dayShortAr(parts[0].end)}، والثانية من ${dayShortAr(parts[1].start)}`, { split: parts });
  }
  if (D < JOURNEY_DAYS_MIN) return fail('too_short', `أقصر رحلة ${daysAr(JOURNEY_DAYS_MIN)}`);
  if (now && end < now) return fail('past', 'نهاية الرحلة مضت');

  // الأيام المحجوبة داخل المدة: كم هي وكم بقي من أيام العمل. ولم تُحفظ بعد: يُقال إن رمضان أو عيدًا في المدة
  const shut = rangesIn(blocked, start, end);
  const names = (list) => list.map((r) => `«${r.title}»`).join(' و');
  if (shut.length) {
    const off = blockedDays(start, end, blocked);
    const bySprint = (stages || []).some((s) => s.active !== false && isSprint(s));
    warnings.push({ code: 'blocked', msg: `${names(shut)} داخل المدة: ${daysAr(off)} بلا حضور${bySprint ? ' ولا نهاية سبرنت' : ''}. ${off < D ? `الباقي ${daysAr(D - off)}، فإن قلّت فأطل المدة` : 'فلا يبقى منها يوم'}` });
  } else if (blocked) {
    const near = hijriBreaks(start, end);
    if (near.length) warnings.push({ code: 'blocked_unset', msg: `${names(near)} داخل المدة، وليست في الأيام المحجوبة. أضفها من الإعدادات ليتخطاها التوزيع` });
  }

  const rules = journeyRules(D);
  const intensive = D < JOURNEY_INTENSIVE_BELOW;
  if (intensive && !(stages || []).some((s) => s.active !== false && isSprint(s))) warnings.push({ code: 'intensive', msg: `رحلة أقصر من 3 أسابيع: صيغة مكثفة بلا وثيقة، والتقييم الختامي يقوم مقامها في الاجتياز` });
  const type = inp.type;
  const sprintKeys = new Set((stages || []).filter((s) => s.active !== false && isSprint(s) && !planOff(cohort?.schedule?.[s.key])).map((s) => s.key));
  const groups = type === 'org' ? Math.max(1, Math.ceil(inp.participants / GROUP_CAPACITY_DEFAULT)) : 1;
  const training = type === 'self' ? 0 : (adv.trainingDays || rules.training);
  // الوثيقة شرط الاجتياز مع التدريب، والرحلة الأقصر من 3 أسابيع يقوم فيها التقييم الختامي مقامها (قرار المالك)
  const docOn = !intensive;
  const docMode = type === 'initiative' ? 'group' : 'individual';

  // ── الخطة في أعمدة الدفعة ──
  const live = (stages || []).filter((s) => s.active !== false);
  const cur = cohort?.schedule && typeof cohort.schedule === 'object' ? cohort.schedule : {};
  const ctxCohort = { ...cohort, starts_on: start, ends_on: end, is_default: false };
  const nowPlan = cohortPlan(live, { ...ctxCohort, starts_on: curStart || start, schedule: cur });
  // ما بدأ أو ثُبّت أو أوقفه المدير لا يمسه المولد
  const kept = new Set(live.filter((s) => planPinned(cur[s.key]) || planOff(cur[s.key])
    || (started && now && nowPlan.byKey[s.key]?.from && nowPlan.byKey[s.key].from <= now)).map((s) => s.key));
  if (sprintKeys.size) return sprintJourney();
  const edit = { days: {}, off: {} };
  const docKey = docStageOf(live, requirements);
  if (docKey && !kept.has(docKey)) {
    if (!docOn) {
      const block = planOffBlock(live.find((s) => s.key === docKey), { stages: live, requirements, schedule: { ...cur, [docKey]: { ...(cur[docKey] || {}), off: true } } });
      if (block) warnings.push({ code: 'doc_protected', msg: `${block.msg}. تبقى الوثيقة بصيغة مختصرة` });
      else edit.off[docKey] = true;
    } else if (planOff(cur[docKey])) edit.off[docKey] = false;
  }
  const offPreview = { ...cur };
  for (const [k, v] of Object.entries(edit.off)) offPreview[k] = v ? { ...(cur[k] || {}), off: true } : (() => { const { off: _o, ...rest } = cur[k] || {}; return rest; })();
  const suggested = suggestDays(live, start, end, offPreview);
  for (const [k, n] of Object.entries(suggested)) if (!kept.has(k)) edit.days[k] = n;
  if (!Object.keys(edit.off).length) delete edit.off;
  const res = planEdit({ stages: live, schedule: cur, edit, cohort: ctxCohort, requirements });
  for (const e of res.errors) warnings.push({ code: e.code, msg: e.msg, stage: e.stage });
  const plan = cohortPlan(live, { ...ctxCohort, schedule: res.schedule });
  if (plan.end && plan.end > end) warnings.push({ code: 'overflow', msg: `تنتهي المراحل ${dayShortAr(plan.end)} بعد نهاية الدفعة ${dayShortAr(end)}` });
  if (kept.size) warnings.push({ code: 'kept', msg: `${kept.size === 1 ? 'مرحلة واحدة بدأت أو ثُبّتت أو أُوقفت تبقى' : `${kept.size} مراحل بدأت أو ثُبّتت أو أُوقفت تبقى`} كما هي` });

  // ── خطة الأيام: مدخلات مولد الأيام (days-generate) لا تواريخ. التواريخ تحسبها شبكة الأيام وحدها، وهي كاتبها الوحيد ──
  const firstDay = addDays(start, rules.prep);
  const submit = docOn ? addDays(end, -Math.min(3, Math.max(0, D - 1))) : null;
  // آخر يوم قبل التسليم بأسبوع على الأقل (التباعد بالأسابيع الكاملة)
  const lastDay = docOn ? addDays(submit, -7) : addDays(end, -2);
  const count = type === 'self' ? rules.workshops : training;
  const weeks = Math.max(1, Math.floor(daysBetween(firstDay, lastDay > firstDay ? lastDay : firstDay) / 7) + 1);
  // يومان أسبوعيًا حين لا تسع الأسابيع المتاحة يومًا واحدًا لكل يوم
  const w0 = weekday(firstDay);
  const weekdays = adv.weekdays || (count > weeks ? [w0, (w0 + 1) % 7] : [w0]);
  const rounds = Math.ceil(count / weekdays.length);
  // تباعد متساوٍ بالأسابيع: آخر جولة في آخر أسبوع متاح أو قبله
  let every = rounds > 1 ? Math.round((weeks - 1) / (rounds - 1)) : 1;
  while (every > 1 && (rounds - 1) * every > weeks - 1) every -= 1;
  every = Math.max(1, Math.min(EVERY_WEEKS_MAX, every));
  if ((rounds - 1) * every > weeks - 1 && count > 0) warnings.push({ code: 'tight', msg: 'أيام الأسبوع المختارة لا تسع الأيام قبل موعدها، فيمتد آخرها. أضف يومًا في الأسبوع أو قلل الأيام' });
  const dayPlan = count > 0 ? {
    start: firstDay, count, weekdays, every_weeks: every,
    mode: type === 'self' ? 'online' : (adv.mode || (type === 'initiative' ? 'online' : 'in_person')),
    title: type === 'self' ? 'الورشة الشهرية' : 'يوم التدريب',
  } : null;

  // الأيام كما سيولدها مولد الأيام من المدخلات نفسها: ما يقع منها خارج مرحلتها يُنبَّه إليه، ولا يتغير ما يُولَّد.
  // والجارية تُوزَّع أيامها بحسب ما بدأ منها، فتنبيهها من الجلسات المحفوظة نفسها في تبويب «الرحلة»
  const outside = dayPlan && !started ? outsideDays({ ...dayPlan }, live, requirements, plan, blocked || []) : null;
  if (outside) warnings.push(outside);

  // ── الأعمدة الأخرى ──
  const { columns, template } = otherColumns(docKey, docOn);

  const parts = [];
  if (!dayPlan) parts.push('بلا أيام تدريب');
  else if (type === 'self') parts.push(`${count} ورش أونلاين ${cadenceAr(every * 7)}`);
  else parts.push(`${daysAr(count)} تدريب ${weekdays.length > 1 ? (every === 1 ? `${weekdays.length === 2 ? 'يومان' : `${weekdays.length} أيام`} أسبوعيًا` : `${weekdays.length === 2 ? 'يومين' : `${weekdays.length} أيام`} ${cadenceAr(every * 7)}`) : cadenceAr(every * 7)}`);
  parts.push(submit ? `التسليم ${dayShortAr(submit)}` : 'بلا وثيقة');
  if (groups > 1) parts.push(countAr(groups, 'مجموعة واحدة', 'مجموعتان', 'مجموعات', 'مجموعة'));
  const summary = parts.join('، ');

  return {
    ok: true, inputs: inp, days: D, start, end, type, intensive, groups, rules, warnings, started,
    edit, schedule: res.schedule, changed: res.changed, kept: [...kept], columns, template,
    plan: { start: plan.start, end: plan.end, total_days: plan.total_days, stages: plan.stages },
    dayPlan, summary,
  };

  function otherColumns(doc, on) {
    const docStageMode = doc && on ? (docMode === 'group' ? 'groups' : 'individual') : null;
    const stage_modes = { ...(cohort?.stage_modes || {}) };
    if (docStageMode && !started && !kept.has(doc)) stage_modes[doc] = docStageMode;
    const level = type === 'initiative' ? 'beginner' : null;
    // الدفعة الجارية: نوع المشروع والتركيز والمستوى ونمط الوثيقة تبقى كما هي، فلا يتغير على المشاركين في منتصف الرحلة
    const columns = {
      ends_on: end,
      ...(started ? {} : {
        starts_on: start,
        stage_modes,
        level_mode: level ? 'uniform' : 'mixed',
        content_level: level,
        project_mode: docMode === 'group' ? 'group' : 'individual',
        focus: type === 'initiative' ? 'initiative' : null,
      }),
    };
    const { participants: _p, ...stored } = inp;
    return { columns, template: { name: JOURNEY_TEMPLATE_NAME, version: JOURNEY_TEMPLATE_VERSION, inputs: { ...stored, start, end } } };
  }

  // ── برنامج السبرنتات ──
  function sprintJourney() {
    const unit = sprintSettings(live).unit;
    const weekdays = adv.weekdays || [...SPRINT_WEEKDAYS];
    const spread = sprintSpread(live, start, end, { schedule: cur, kept, prep: rules.prep, weekdays, requirements, cohort: ctxCohort, blocked: blocked || [] });
    if (spread.min_days) {
      // مع المحجوب تُجرَّب أقصر مدة ولا تُقدَّر: كل يوم يُزاد قد يُدخل فترة أخرى أو يطيل التهيئة
      if (shut.length && !spread.anchor && !probe) {
        for (let d = D + 1; d <= PLAN_DAYS_MAX; d++) {
          if (generateJourney({ ...inputs, start, end: null, days: d }, { stages, requirements, cohort, today, blocked, probe: true }).ok) { spread.min_days = d; break; }
        }
      }
      return fail('too_short', spread.anchor
        ? `«${spread.anchor}» مثبتة بتاريخ لا يترك لكل ${unit} قبلها ${daysAr(SPRINT_DAYS_MIN)}. حرّر تاريخها أو أخّره`
        : `المدة لا تسع الرحلة: لكل ${unit} ${daysAr(SPRINT_DAYS_MIN)} على الأقل، وأقصر مدة لها ${daysAr(spread.min_days)}. زد المدة أو أوقف بعضها لهذه الدفعة`, { min_days: spread.min_days });
    }
    const edit = { days: spread.days };
    const res = planEdit({ stages: live, schedule: cur, edit, cohort: ctxCohort, requirements });
    for (const e of res.errors) warnings.push({ code: e.code, msg: e.msg, stage: e.stage });
    const plan = cohortPlan(live, { ...ctxCohort, schedule: res.schedule });
    const chainEnd = live.filter((s) => s.phase !== 'impact').map((s) => (sprintKeys.has(s.key) || !planOff(res.schedule[s.key]) ? plan.byKey[s.key] : null))
      .filter((x) => x?.to && x.lane !== 'track').map((x) => x.to).sort().pop();
    if (chainEnd && chainEnd > end) warnings.push({ code: 'overflow', msg: `تنتهي المراحل ${dayShortAr(chainEnd)} بعد نهاية الدفعة ${dayShortAr(end)}` });
    else if (spread.impact_after) warnings.push({ code: 'impact_after', msg: `المدة تسع التأهيل ويوم ختامه، وتمتد متابعة الأثر بعد نهاية الدفعة حتى ${dayShortAr(spread.impact_after)}. اذكرها في الاتفاق مع الجهة` });
    if (kept.size) warnings.push({ code: 'kept', msg: `${kept.size === 1 ? 'مرحلة واحدة بدأت أو ثُبّتت أو أُوقفت تبقى' : `${kept.size} مراحل بدأت أو ثُبّتت أو أُوقفت تبقى`} كما هي` });

    // لكل نشاط حضور أيامه في نافذة مرحلته: مدخلات كاتب الأيام، والتواريخ يضعها placeDays نفسه هناك وفي المعاينة
    const items = sprintDayItems({ stages: live, requirements, windows: plan.windows, off: new Set(plan.off), cohort });
    const online = adv.mode ? adv.mode === 'online' : type !== 'org';
    const dayPlan = items.map((x) => ({ ...x, weekdays, mode: adv.mode || online ? (online ? 'online' : 'in_person') : x.mode }));
    const notBefore = started && now ? addDays(now, 1) : null;
    const ahead = dayPlan.filter((x) => !notBefore || !x.to || x.to >= notBefore);
    placeDays(ahead, { weekdays, notBefore, blocked: blocked || [] }).forEach((r, i) => {
      if (r.missing) warnings.push({ code: 'no_day', stage: ahead[i].stage_key, msg: `«${ahead[i].stage_title}» لا تتسع نافذتها لأيام «${ahead[i].title}» في أيام الأسبوع المختارة (ينقص ${daysAr(r.missing)}). زد مدتها أو أيام الأسبوع` });
    });
    const dated = live.filter((s) => sprintKeys.has(s.key));
    const bare = dated.filter((s) => !dayPlan.some((x) => x.stage_key === s.key));
    const { columns, template } = otherColumns(docStageOf(live, requirements), true);
    const n = dayPlan.reduce((a, x) => a + x.count, 0);
    const summary = [`${dated.length} × ${unit}`, n ? `${daysAr(n)} حضور` : 'بلا أيام حضور',
      ...(chainEnd ? [`ينتهي التأهيل ${dayShortAr(chainEnd)}`] : []), ...(groups > 1 ? [countAr(groups, 'مجموعة واحدة', 'مجموعتان', 'مجموعات', 'مجموعة')] : [])].join('، ');
    return {
      ok: true, inputs: inp, days: D, start, end, type, intensive: false, groups, rules, warnings, started,
      edit, schedule: res.schedule, changed: res.changed, kept: [...kept], columns, template,
      plan: { start: plan.start, end: plan.end, total_days: plan.total_days, stages: plan.stages },
      dayPlan, summary,
      sprints: { unit, not_before: notBefore, weekdays, mode: adv.mode || null, default_mode: online ? 'online' : null, bare: bare.map((s) => s.key),
        rows: live.filter((s) => !planOff(res.schedule[s.key]) && (sprintKeys.has(s.key) || dayPlan.some((x) => x.stage_key === s.key)))
          .map((s) => ({ key: s.key, title: s.title_ar || s.key, sprint: sprintKeys.has(s.key), from: plan.byKey[s.key]?.from || null, to: plan.byKey[s.key]?.to || null, days: plan.byKey[s.key]?.days || 0 })) },
    };
  }
}

// برنامج بلا سبرنتات: كم يومًا من خطة الأيام يقع خارج نافذة أول نشاط حضور (الذي تُكتب فيه الأيام). تنبيه وحده
function outsideDays(dayPlan, stages, requirements, plan, blocked) {
  const at = new Map(stages.map((s, i) => [s.key, i]));
  const req = (requirements || []).filter((r) => r.active !== false && r.kind === 'workshop' && plan.windows[r.stage_key])
    .sort((a, b) => at.get(a.stage_key) - at.get(b.stage_key) || (a.sort ?? 0) - (b.sort ?? 0))[0];
  const gen = req ? cleanGenerator(dayPlan) : null;
  if (!gen || 'error' in gen) return null;
  const w = plan.windows[req.stage_key];
  const out = generateDays({ ...gen, blocked }).map((d) => riyadhDayOf(d.starts_at)).filter((d) => d < w.from || d > w.to);
  if (!out.length) return null;
  const stage = stages.find((s) => s.key === req.stage_key);
  return { code: 'days_outside', stage: req.stage_key, msg: `${countAr(out.length, 'يوم تدريب واحد يقع', 'يوما تدريب يقعان', 'أيام تدريب تقع', 'يوم تدريب تقع')} خارج نافذة «${stage.title_ar || stage.key}» (${dayShortAr(w.from)} إلى ${dayShortAr(w.to)}). الحضور يُحسب، وراجع مدة المرحلة أو مواعيد الأيام` };
}

/** identity بعد التوليد: القالب في template وحده، وما عداه (اسم البرنامج وشعاره ولونه) لا يُمس */
export function identityWithTemplate(identity, template) {
  const id = identity && typeof identity === 'object' ? { ...identity } : {};
  id.template = template;
  return id;
}
