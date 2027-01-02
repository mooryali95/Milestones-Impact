// ════════════════════════════════════════════════════════════════
// صفحة رحلة البرنامج: ما يُحسب لعرضها، دوال خالصة تقرأ الكتالوج ونموذج الخط الزمني القائم
// ════════════════════════════════════════════════════════════════
import { completionSource, durationAr, stageRules, stageRuleSummary } from '../../supabase/functions/leaders-api/logic.js';
import { ACTIVITY_KIND_AR, COMPLETION_AR, countAr, daysCountAr, daysGenAr, JOURNEY_KEY_AR } from '../../supabase/functions/leaders-api/labels.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

export const joinAr = (parts) => parts.filter(Boolean).join('، ');
const FEW = { 3: 'ثلاث', 4: 'أربع', 5: 'خمس', 6: 'ست', 7: 'سبع', 8: 'ثماني', 9: 'تسع', 10: 'عشر' };
/** بعد «في»: «في خمس مراحل» */
export const inStagesAr = (n) => (FEW[n] ? `${FEW[n]} مراحل` : countAr(n, 'مرحلة واحدة', 'مرحلتين', 'مراحل', 'مرحلة'));
export const issuesAr = (n) => countAr(n, 'ملاحظة واحدة على الرحلة', 'ملاحظتان على الرحلة', 'ملاحظات على الرحلة', 'ملاحظة على الرحلة');

/** «102 يومًا في خمس مراحل» من مدة الخط الزمني وعدد مراحله. المخفية والخدمة والمسار المستمر خارج العد كما في الخط نفسه */
export function journeyLeadAr(model) {
  if (!model || model.empty) return 'لا مرحلة ظاهرة في الرحلة';
  const n = model.counts.stages;
  if (!(model.total_days > 0)) return `${n === 2 ? 'مرحلتان' : inStagesAr(n)} بلا مدد بعد`;
  return `${daysCountAr(model.total_days)} في ${inStagesAr(n)}`;
}

const usual = (s) => { const r = stageRules(s); return !r.lane && r.mode === 'required' && r.unlock === 'previous' && r.complete === 'required'; };

/**
 * القاعدة تُقال مرة واحدة أعلى المراحل، وما خالفها تُكتب قاعدته تحته (odd). رحلة أكثرها مخالف لا قاعدة عامة لها، فكل مرحلة بقاعدتها
 * @param {any[]} stages @param {any[]} reqs @returns {{ text: string, odd: Set<string> }}
 */
export function journeyRule(stages = [], reqs = []) {
  const live = stages.filter((s) => s.active !== false && !stageRules(s).lane);
  const same = live.filter(usual);
  const common = live.length > 0 && same.length * 2 > live.length;
  const odd = new Set(stages.filter((s) => !common || !usual(s)).map((s) => s.key));
  if (!common) return { text: live.length ? 'لكل مرحلة قاعدتها، وهي مكتوبة تحت اسمها' : '', odd };
  const keys = new Set(live.map((s) => s.key));
  const acts = reqs.filter((r) => r.active !== false && keys.has(r.stage_key));
  const optional = acts.filter((r) => !r.required).length;
  return { odd, text: joinAr([
    'كل مرحلة تُفتح بعد ما قبلها', 'وتكتمل بأنشطتها',
    acts.length > 0 && (optional ? 'وكلها إلزامية إلا ما كُتب عنده اختياري' : 'وكلها إلزامية'),
    same.length < live.length && 'وما خالف ذلك مكتوب عند مرحلته',
  ]) };
}
export const ruleAr = (s, stages) => stageRuleSummary(s, stages).replaceAll(' · ', '، ');

/** النوع وطريقة الاكتمال: ما يكتمل من مكانه بدليله هو المعتاد فلا يُكتب، والآلي يكفيه اسمه */
export function activityLineAr(r) {
  const by = completionSource(r);
  return joinAr([r.kind !== 'auto' && (ACTIVITY_KIND_AR[r.kind] || 'نشاط'), by === 'auto' ? COMPLETION_AR.auto : by === 'manual' ? 'يُكمل يدويًا' : '', !r.required && JOURNEY_KEY_AR.optional]);
}

/** ملاحظة الاتساق عند مرحلتها أو نشاطها: أثرها إن ذُكر، وإلا أول جملتها بلا الاسم الذي فوقها ولا ما بين القوسين. النص كاملًا في قائمة الملاحظات */
export const issueShortAr = (msg) => (/إن كان يمنع اكتمال المرحلة/.test(msg || '') ? 'قد يمنع اكتمال المرحلة'
  : String(msg || '').replace(/^«[^»]*»: /, '').split(/؛|، ويراه المشارك/)[0].replace(/\s*\([^)]*\)/g, '').trim());
/** الملاحظات مفهرسة بصاحبها: رمز النشاط، أو مفتاح المرحلة لما لا نشاط له */
export function issuesByOwner(issues = []) {
  const reqs = new Map(), stages = new Map();
  const add = (map, k, x) => { const list = map.get(k) || []; if (!list.some((y) => y.msg === x.msg)) map.set(k, [...list, x]); };
  for (const x of issues) { if (x.req) add(reqs, x.req, x); else if (x.stage) add(stages, x.stage, x); }
  return { reqs, stages };
}

/** الوحدة وحدها بجانب الرقم الكبير: «يومًا» أو «أيام» */
export const dayUnitAr = (n) => (unitAr(n, 'أيام', 'يومًا'));
export const stageDaysAr = (days) => (Number(days) > 0 ? durationAr(days) || daysCountAr(Number(days)) : '');

/** موعد المَعلم: «نهاية المرحلة 3» أو «بعد نهاية الدفعة بيومين». fmt يصوغ التاريخ المحدد */
export function milestoneWhenAr(m, stages = [], fmt = (d) => String(d || '')) {
  if (m.anchor === 'date') return m.fixed_date ? fmt(m.fixed_date) : 'بلا تاريخ';
  const st = stages.find((s) => s.key === m.stage_key);
  const edge = m.anchor === 'stage_start' || m.anchor === 'cohort_start' ? 'بداية' : 'نهاية';
  const base = m.anchor === 'cohort_start' || m.anchor === 'cohort_end' ? `${edge} الدفعة` : st ? `${edge} المرحلة ${st.sort}` : `${edge} مرحلة غير موجودة`;
  const n = Math.abs(Number(m.offset_days) || 0);
  if (!n) return base;
  return `${m.offset_days > 0 ? 'بعد' : 'قبل'} ${base} ${n === 1 ? 'بيوم' : n === 2 ? 'بيومين' : `بـ${daysGenAr(n)}`}`;
}

/** عرض عمود المحور من عدد مراحله: الفارغ (في التحرير) يكفيه زر الإضافة، والطويل يأخذ عمودين */
export const axisCols = (phases) => phases.map((p) => (!p.stages.length && phases.some((x) => x.stages.length) ? '170px' : `minmax(0, ${p.stages.length > 6 ? 2 : 1}fr)`)).join(' ');

// أيام كل محور في المشهد = مجموع خاناته المرسومة تحته، لا المدى من أول مراحله إلى آخرها: مرحلة تأهيل مرتبة بعد الأثر
// كانت تُدخل أيام الأثر في التأهيل فلا تجمع الأرقام مدة الرحلة. ومحور كل مراحله في خانة غيره يبقى بمداه
export const axisDays = (model) => {
  const phaseOf = new Map(model.stages.map((s) => [s.key, s.phase]));
  return model.phases.map((ph) => {
    const slots = model.slots.filter((x) => phaseOf.get(x.stages[0]) === ph.key);
    return { ...ph, slots, days: slots.length ? slots.reduce((n, x) => n + x.days, 0) : ph.days };
  });
};
