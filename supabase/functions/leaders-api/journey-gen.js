// ════════════════════════════════════════════════════════════════
// مولد الرحلة (المرحلتان 1 و2 في تصور مولد الرحلة): دالة نقية بلا قاعدة ولا واجهة
// ════════════════════════════════════════════════════════════════
// مدخلات قليلة (البداية، المدة أو النهاية، النوع، عدد المشاركين، وما تحت «متقدم») تعطي خطة تُكتب في أعمدة الدفعة القائمة
// وحدها: schedule (عبر planEdit)، ends_on، stage_modes، level_mode/content_level، project_mode، focus، delivery.journey،
// identity.template. لا جدول موازٍ ولا جلسات (الجلسات المرحلة 3). المحرك قائم: suggestDays يوزع المدد، وplanEdit يكتب
// الخطة بحراسه، وcohortPlan يحسب تواريخها. يقرؤه admin.cohort-plan (op: generate) واللوحة للمعاينة الحية، فلا يختلفان.
// جدول القواعد لأربع مدد (30 و90 و180 و365 يومًا) مرجع قابل للمعايرة، وما بينها بالتناسب الخطي (قرار المالك). وكل ما
// يقترحه المولد يُعدَّل بعد الحفظ بالأدوات القائمة في تبويب «الرحلة».
import { cohortPlan, PLAN_DAYS_MAX, planOff, planPinned } from './stage-windows.js';
import { addDays, daysBetween } from './milestones.js';
import { planEdit, planOffBlock, suggestDays } from './cohort-plan.js';
import { daysAr } from './journey.js';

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
  coaching: Object.freeze([1, 2, 3, 6]),        // الكوتش: حد أدنى لكل مجموعة
  taskWindow: Object.freeze([3, 7, 10, 14]),    // مهلة مهام الكتيب بعد كل يوم
  silence: Object.freeze([3, 7, 10, 14]),       // عتبة المتابعة، والتصعيد بضعفها
  workshops: Object.freeze([1, 3, 6, 12]),      // الورشة الشهرية للذاتي
  milestones: Object.freeze([1, 2, 3, 4]),      // محطات الوثيقة (في السنة 3 محطات ثم عرض ختامي)
});
const FLOORS = { prep: 1, training: 3, coaching: 1, taskWindow: 2, silence: 2, workshops: 1, milestones: 1 };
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
  if (typeof a.time === 'string' && /^\d{2}:\d{2}$/.test(a.time)) adv.time = a.time;
  if (a.mode === 'in_person' || a.mode === 'online') adv.mode = a.mode;
  if (a.modes && typeof a.modes === 'object') {
    const m = {};
    for (const [k, v] of Object.entries(a.modes)) if (realDay(k) && (v === 'in_person' || v === 'online')) m[k] = v;
    if (Object.keys(m).length) adv.modes = m;
  }
  if (Array.isArray(a.holidays)) {
    const h = [...new Set(a.holidays.map(realDay).filter(Boolean))].sort();
    if (h.length) adv.holidays = h.slice(0, 60);
  }
  const cap = int(a.capacity, 2, 500); if (cap) adv.capacity = cap;
  if (a.document && typeof a.document === 'object') {
    const d = {};
    if (typeof a.document.on === 'boolean') d.on = a.document.on;
    if (a.document.mode === 'individual' || a.document.mode === 'group') d.mode = a.document.mode;
    if (Object.keys(d).length) adv.document = d;
  }
  if (['beginner', 'intermediate', 'advanced'].includes(a.level)) adv.level = a.level;
  const sil = int(a.silenceDays, 1, 60); if (sil) adv.silenceDays = sil;
  const co = int(a.coachingMin, 0, 24); if (co !== null) adv.coachingMin = co;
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

// أقرب يوم من الأيام المسموحة ليس عطلة، إلى الأمام أو الخلف
function snap(iso, allowed, holidays, dir = 1) {
  let d = iso;
  for (let i = 0; i < 14; i += 1) {
    if ((!allowed.length || allowed.includes(weekday(d))) && !holidays.has(d)) return d;
    d = addDays(d, dir);
  }
  return iso;
}

// أيام مرتبة بلا تكرار: المواضع المتاحة (أيام الأسبوع المختارة بلا العطل) بين الأول والأخير، ولكل موضع مثالي متساوي الأبعاد
// أقرب موضع لم يُؤخذ. إن لم تسع المواضع العدد امتدت بعد الأخير (تنبيه tight عند المستدعي)
function spread(first, last, n, allowed, holidays, { pairFirst = false } = {}) {
  if (n <= 0) return [];
  const slots = [];
  for (let d = snap(first, allowed, holidays); slots.length < 400; d = snap(addDays(d, 1), allowed, holidays)) {
    if (d > last && slots.length >= n) break;
    slots.push(d);
  }
  const out = [];
  let from = slots[0];
  let k = n;
  if (pairFirst && n >= 2) {
    out.push(from, snap(addDays(from, 1), [], holidays));
    k -= 2;
    from = out[1];
  }
  const pool = slots.filter((d) => d > from || (!out.length && d === from));
  const end = pool.filter((d) => d <= last).pop() || pool[pool.length - 1];
  const span = Math.max(0, daysBetween(pool[0] || from, end || from));
  const used = new Set();
  for (let i = 0; i < k; i += 1) {
    const ideal = addDays(pool[0] || from, k === 1 ? 0 : Math.round((span * i) / (k - 1)));
    let best = null;
    for (const d of pool) {
      if (used.has(d)) continue;
      const dist = Math.abs(daysBetween(ideal, d));
      if (!best || dist < best.dist) best = { d, dist };
    }
    if (!best) break;
    used.add(best.d);
  }
  return [...out, ...[...used].sort()];
}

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
 * @param {{ stages?: any[], requirements?: any[], cohort?: any, today?: string|Date|null }} ctx
 *   stages وrequirements: تعريف الدفعة بمدد نسختها (كما يقرؤه admin.cohort-plan). cohort: الدفعة الحالية (خطتها ونهايتها).
 *   today: لحماية الجاري: ما بدأ أو ثُبّت لا يمسه المولد
 */
export function generateJourney(inputs, { stages = [], requirements = [], cohort = {}, today = null } = {}) {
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

  const rules = journeyRules(D);
  const intensive = D < JOURNEY_INTENSIVE_BELOW;
  if (intensive) warnings.push({ code: 'intensive', msg: `رحلة أقصر من 3 أسابيع: صيغة مكثفة والوثيقة مطفأة. شغّلها من «متقدم» إن أردتها` });
  const type = inp.type;
  const capacity = adv.capacity || GROUP_CAPACITY_DEFAULT;
  const groups = type === 'org' ? Math.max(1, Math.ceil(inp.participants / capacity)) : 1;
  const training = type === 'self' ? 0 : (adv.trainingDays || rules.training);
  const coaching = adv.coachingMin ?? rules.coaching;
  const silence = adv.silenceDays || rules.silence;
  const docOn = adv.document?.on ?? !intensive;
  const docMode = adv.document?.mode || (type === 'initiative' ? 'group' : 'individual');
  const milestonesN = docOn ? rules.milestones : 0;

  // ── الخطة في أعمدة الدفعة ──
  const live = (stages || []).filter((s) => s.active !== false);
  const cur = cohort?.schedule && typeof cohort.schedule === 'object' ? cohort.schedule : {};
  const ctxCohort = { ...cohort, starts_on: start, ends_on: end, is_default: false };
  const nowPlan = cohortPlan(live, { ...ctxCohort, starts_on: curStart || start, schedule: cur });
  // ما بدأ أو ثُبّت أو أوقفه المدير لا يمسه المولد
  const kept = new Set(live.filter((s) => planPinned(cur[s.key]) || planOff(cur[s.key])
    || (started && now && nowPlan.byKey[s.key]?.from && nowPlan.byKey[s.key].from <= now)).map((s) => s.key));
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

  // ── الخط الزمني للمعاينة: أيام مقترحة لا تُنشأ جلساتها هنا (المرحلة 3) ──
  const holidays = new Set(adv.holidays || []);
  const firstDay = addDays(start, rules.prep);
  const close = end;
  const submit = docOn ? addDays(end, -Math.min(3, Math.max(0, D - 1))) : null;
  const lastDay = docOn ? addDays(submit, -14) : addDays(end, -2);
  // يومان أسبوعيًا حين لا تسع الأسابيع المتاحة يومًا واحدًا لكل يوم تدريب
  const twice = training / Math.max(1, (daysBetween(firstDay, lastDay) + 1) / 7) > 1;
  const w0 = weekday(firstDay);
  const allowed = adv.weekdays || (twice ? [w0, (w0 + 1) % 7] : [w0]);
  const items = [];
  const push = (kind, date, label, extra = {}) => { if (date >= start && date <= addDays(end, 365)) items.push({ kind, date, label, ...extra }); };
  push('prep', start, `التهيئة ${daysAr(rules.prep)}`, { to: addDays(firstDay, -1) });
  let days = [];
  if (type === 'self') {
    const gap = Math.max(7, Math.round(D / rules.workshops));
    for (let i = 0; i < rules.workshops; i += 1) {
      const d = snap(addDays(firstDay, i * gap), allowed, holidays);
      if (d <= end) days.push(d);
    }
    days.forEach((d, i) => push('workshop', d, `الورشة الشهرية ${i + 1}`, { mode: 'online' }));
  } else {
    const last = lastDay > firstDay ? lastDay : addDays(firstDay, Math.max(1, training - 1));
    days = spread(firstDay, last, training, allowed, holidays, { pairFirst: D >= 300 });
    if (days.length && days[days.length - 1] > last) warnings.push({ code: 'tight', msg: 'أيام الأسبوع المختارة لا تسع أيام التدريب قبل موعدها، فامتد آخرها. أضف يومًا في الأسبوع أو قلل الأيام' });
    days.forEach((d, i) => push('training', d, `يوم التدريب ${i + 1}`, { mode: adv.modes?.[d] || adv.mode || (type === 'initiative' ? 'online' : 'in_person') }));
  }
  // الكوتش في منتصف أوسع الفجوات بين الأيام (وبين آخرها والتسليم)، فلا يقع على يوم تدريب
  const anchors = [...days, submit || end];
  const gaps = [];
  for (let i = 0; i + 1 < anchors.length; i += 1) gaps.push({ i, a: anchors[i], b: anchors[i + 1], n: daysBetween(anchors[i], anchors[i + 1]) });
  if (!gaps.length) gaps.push({ i: 0, a: start, b: end, n: daysBetween(start, end) });
  const ranked = [...gaps].sort((x, y) => y.n - x.n || x.i - y.i);
  const coachDates = [];
  for (let c = 0; c < coaching; c += 1) {
    const g = ranked[c % ranked.length];
    const round = Math.floor(c / ranked.length);
    // الفجوة نفسها مرة ثانية: أجزاؤها بالتساوي
    const parts = Math.floor((coaching - 1 - (c % ranked.length)) / ranked.length) + 1;
    let d = addDays(g.a, Math.max(1, Math.round((g.n * (round + 1)) / (parts + 1))));
    while (coachDates.includes(d) || days.includes(d)) d = addDays(d, 1);
    coachDates.push(d);
  }
  coachDates.sort().forEach((d, i) => push('coaching', d, `الكوتش ${i + 1}`));
  const milestoneDates = [];
  if (docOn && submit) {
    const from = days[0] || firstDay;
    const span = daysBetween(from, submit);
    const names = milestonesN === 1 ? ['التسليم'] : milestonesN === 2 ? ['المسودة', 'التسليم'] : milestonesN === 3 ? ['الفكرة', 'المسودة', 'التسليم'] : ['المحطة 1', 'المحطة 2', 'المحطة 3', 'العرض الختامي'];
    for (let i = 1; i <= milestonesN; i += 1) {
      const d = i === milestonesN ? submit : addDays(from, Math.round((span * i) / milestonesN));
      milestoneDates.push(d);
      push(i === milestonesN ? 'submit' : 'milestone', d, `الوثيقة: ${names[i - 1]}`);
    }
  }
  push('close', close, 'الإغلاق');
  for (const n of rules.impact) push('impact', addDays(end, n), `متابعة الأثر بعد ${daysAr(n)}`);
  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // ── الأعمدة الأخرى ──
  const docStageMode = docKey && docOn ? (docMode === 'group' ? 'groups' : 'individual') : null;
  const stage_modes = { ...(cohort?.stage_modes || {}) };
  if (docStageMode && !started && !kept.has(docKey)) stage_modes[docKey] = docStageMode;
  const level = adv.level || (type === 'initiative' ? 'beginner' : null);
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
    delivery_journey: { silence_days: silence, coaching_min: coaching },
  };
  const { participants: _p, ...stored } = inp;
  const template = { name: JOURNEY_TEMPLATE_NAME, version: JOURNEY_TEMPLATE_VERSION, inputs: { ...stored, start, end } };

  const gapAvg = days.length > 1 ? daysBetween(days[0], days[days.length - 1]) / (days.length - 1) : 0;
  const parts = [];
  if (type === 'self') parts.push(`${days.length} ورش أونلاين شهرية`);
  else parts.push(`${daysAr(days.length)} تدريب${days.length > 1 ? ` ${cadenceAr(gapAvg)}` : ''}`);
  parts.push(`جلسات الكوتش ${coaching}`);
  parts.push(submit ? `التسليم ${dayShortAr(submit)}` : 'بلا وثيقة');
  if (groups > 1) parts.push(`${groups} مجموعات`);
  const summary = parts.join('، ');

  return {
    ok: true, inputs: inp, days: D, start, end, type, intensive, groups, rules, warnings,
    edit, schedule: res.schedule, changed: res.changed, kept: [...kept], columns, template,
    plan: { start: plan.start, end: plan.end, total_days: plan.total_days, stages: plan.stages },
    timeline: items, summary,
    dates: { training: type === 'self' ? [] : days, workshops: type === 'self' ? days : [], coaching: coachDates.sort(), milestones: milestoneDates, submit, close },
  };
}

/** delivery بعد التوليد: قيم الرحلة في مفتاح journey وحده، وما عداه (تنفيذ البنود) لا يُمس */
export function deliveryWithJourney(delivery, journey) {
  const d = delivery && typeof delivery === 'object' ? { ...delivery } : {};
  d.journey = { ...journey };
  return d;
}

/** identity بعد التوليد: القالب في template وحده، وما عداه (اسم البرنامج وشعاره ولونه) لا يُمس */
export function identityWithTemplate(identity, template) {
  const id = identity && typeof identity === 'object' ? { ...identity } : {};
  id.template = template;
  return id;
}
