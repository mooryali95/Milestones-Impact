// الدفعة المركزة على المبادرة (تصور focus، اعتمده المالك 2026-11-29 بصيغة مبسطة):
// مفتاح واحد على الدفعة (cohorts.focus = 'initiative') يوجه الرحلة نحو إنهاء وثيقة المبادرة دون نسخ محتوى ولا كتابة في
// journey_stages. يُطبَّق على المراحل قبل الحل (resolveStages) لأن القفل يُحسب داخله: المرحلة المتتابعة الإلزامية التي لا
// تحمل الوثيقة ولا بوابة ولا قياسًا ولا 360 تصير «متاح لك أيضًا» (optional) فلا تقفل الطريق إلى الوثيقة ولا تُقفل هي.
// بلا محور يعود المدخل نفسه (المرجع ذاته)، فالدفعات غير المفعلة لا يتغير لها حرف. إلغاء المفتاح يعيد كل شيء، فالإنجاز
// محفوظ في صفوفه ولا يُمس.
import { GATE_STAGE_KEYS, stageRules } from './journey.js';

export const FOCUS_INITIATIVE = 'initiative';
export const FOCUS_VALUES = Object.freeze([FOCUS_INITIATIVE]);
export const FOCUS_AR = Object.freeze({ '': 'عام', initiative: 'ركّز على المبادرة' });
export const FOCUS_ALSO_AR = 'متاح لك أيضًا';
// ما يبقى إلزاميًا في دفعة المحور: القياس القبلي والبعدي (قرار المالك)، و360 (يدعم الأثر)، وما يحسمه الاعتماد والتقرير
export const FOCUS_KEEP_CODES = Object.freeze(['A-DONE', 'AP-OK', 'P-INFO', 'E-POST', 'E-360', 'T-360', 'R-ISSUE']);

export function cleanFocus(v) {
  if (v == null || v === '' || v === false) return null;
  if (v === true) return FOCUS_INITIATIVE;
  const s = String(v).trim();
  if (!FOCUS_VALUES.includes(s)) throw new Error('محور الدفعة غير معروف');
  return s;
}
export const focusOf = (cohort) => (cohort && FOCUS_VALUES.includes(cohort.focus) && !cohort.is_default ? cohort.focus : null);

// هل تبقى المرحلة إلزامية في دفعة المحور
export function focusKeeps(stage, requirements) {
  if (GATE_STAGE_KEYS.includes(stage.key)) return true;
  const reqs = (requirements || []).filter((r) => r && r.stage_key === stage.key && r.active !== false);
  return reqs.some((r) => r.kind === 'capstone' || FOCUS_KEEP_CODES.includes(r.code));
}

// المراحل كما تسري في دفعة المحور. بلا محور: المدخل نفسه
export function focusStages(stages, requirements, focus) {
  if (focus !== FOCUS_INITIATIVE || !Array.isArray(stages)) return stages;
  return stages.map((s) => {
    const r = stageRules(s);
    if (r.lane || r.mode !== 'required' || focusKeeps(s, requirements)) return s;
    const rules = s.rules && typeof s.rules === 'object' ? s.rules : {};
    // «بعد الإلزامية قبلها» لا يحبسها: تتاح مع ما قبلها لأن ما قبلها صار إضافيًا، والبوابات تبقى إلزامية فتسبقها
    return { ...s, rules: { ...rules, mode: 'optional' }, focus_also: true, focus_original_mode: 'required' };
  });
}

const capstoneItems = (journey) => (journey || []).flatMap((s) => (s.items || []).filter((i) => i.kind === 'capstone'));
const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);

// النسبتان المنفصلتان: «الوثيقة» من فصولها (أو اعتمادها)، و«الرحلة» من كل مرحلة متتابعة كانت إلزامية في البرنامج
export function focusProgress(journey) {
  const caps = capstoneItems(journey);
  let dDone = 0, dTotal = 0;
  for (const c of caps) {
    const sec = c.activity?.sections;
    if (Array.isArray(sec) && sec.length) { dTotal += sec.length; dDone += sec.filter((x) => x.saved).length; }
    else { dTotal += 1; dDone += c.status === 'done' ? 1 : 0; }
  }
  const stages = (journey || []).filter((s) => s.lane !== 'track' && s.lane !== 'service' && (s.focus_original_mode || s.stage_mode || 'required') === 'required');
  let score = 0;
  for (const s of stages) {
    if (s.status === 'done') score += 1;
    else if (s.total) score += (s.done || 0) / s.total;
  }
  return { document: pct(dDone, dTotal), journey: stages.length ? Math.round((score / stages.length) * 100) : 0 };
}

// ما يعرضه المشارك: المحور ونسبتاه ومفاتيح «متاح لك أيضًا»، أو null بلا محور
export function focusView(journey, focus) {
  if (focus !== FOCUS_INITIATIVE) return null;
  return { focus, label_ar: FOCUS_AR[focus], also_ar: FOCUS_ALSO_AR, also: (journey || []).filter((s) => s.focus_also).map((s) => s.key), progress: focusProgress(journey) };
}
