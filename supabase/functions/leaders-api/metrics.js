// ════════════════════════════════════════════════════════════════
// قاموس الأرقام الموحد (تصور لوحة الإدارة 2026-12-14، المرحلة 1): كل رقم في النظرة العامة والرؤية الشاملة والتحليل العام
// والأثر يُعرَّف هنا مرة واحدة، باسمه العربي وتعريفه بسطر ودالة حسابه. الخادم وحده يحسب (admin.overview وadmin.insight
// وadmin.impact ترد بـ metrics)، والواجهة تعرض القيمة وتعريفها ولا تحسب. حارس ذلك single-source.test.js.
// ════════════════════════════════════════════════════════════════
// قرار المالك 1 (2026-12-14) بالدليل من الشفرة: «ينتظرون الإدارة» في الرؤية الشاملة كان يعدّ مرحلتين من الخط (insight.js:
// WAITING_STAGES = approval وplaced، أي بانتظار اعتماد المستوى، ومن اعتُمد ولم تبدأ دفعته)، و«بانتظار الاعتماد» في التحليل العام
// والجهات والمشاركين يعدّ حالة واحدة (status = pending_approval). مجموعتان مختلفتان، فلا تُدمجان: سُمّيت كل منهما باسم صريح
// (awaiting_approval وawaiting_admin أدناه)، والثانية تحوي الأولى.
// السكان: من يُعدّون في الأرقام (orgVisible في counting.ts: بلا حساب العرض ولا الاختبار ولا المدموج في غيره)، في الشاشات كلها.
import { APPROVED_STATUSES } from './logic.js';
import { METRIC_AR } from './labels.js';

/** «في البرنامج»: الحالتان المخزنتان نفساهما اللتان يصفي بهما مرشح «في البرنامج» في قائمة المشاركين، فيتطابق الرقم والقائمة */
export const IN_PROGRAM_STATUSES = ['placed', 'enrolled'];

/** المقاييس بترتيب عرضها في «تعريفات الأرقام». الاسم والتعريف في METRIC_AR (labels.js)، وهنا قاعدة العدّ وحدها */
export const METRICS = {
  registered: {
    of: (p) => !!p,
  },
  approved: {
    // من مستواه مبدئي (level_provisional) داخل البرنامج ولم يُعتمد مستواه بعد
    of: (p) => APPROVED_STATUSES.includes(p?.status) && !p?.level_provisional,
  },
  started: {
    // الحالة المحسوبة programState (logic.js)؛ بلاها لا يُعرف من بدأ
    needs: 'program_state',
    of: (p) => p?.program_state === 'in_program' || p?.program_state === 'completed',
  },
  in_program: {
    of: (p) => IN_PROGRAM_STATUSES.includes(p?.status),
  },
  awaiting_approval: {
    of: (p) => p?.status === 'pending_approval',
  },
  awaiting_admin: {
    needs: 'program_state',
    of: (p) => p?.status === 'pending_approval' || p?.program_state === 'approved',
  },
};
export const METRIC_KEYS = Object.keys(METRICS);

/** الاسم والتعريف وحدهما (بلا الدوال) لما يخرج إلى الواجهة */
export const metricDefs = () => METRIC_KEYS.map((key) => ({ key, ...METRIC_AR[key] }));

/**
 * المقاييس كلها لمجموعة مشاركين يُعدّون. المقياس الذي يحتاج الحالة المحسوبة يُرد null حين لا تحملها الصفوف (لا صفر كاذب).
 * @param {{status?: string, program_state?: string}[]} rows
 * @param {{ states?: boolean }} [o] states: هل حُسبت program_state لكل صف
 * @returns {Record<string, number|null>}
 */
export function metricsOf(rows, { states = true } = {}) {
  const list = rows || [];
  return Object.fromEntries(METRIC_KEYS.map((k) => {
    const m = METRICS[k];
    if (m.needs === 'program_state' && !states) return [k, null];
    return [k, list.filter(m.of).length];
  }));
}

/**
 * المقاييس لكل مجموعة وللإجمالي (بالجهة أو بالدفعة في الرؤية الشاملة).
 * @param {any[]} rows
 * @param {(p: any) => { key: string }|null} groupOf
 */
export function metricsBy(rows, groupOf) {
  const by = new Map();
  for (const p of rows || []) {
    const g = groupOf(p);
    if (!g) continue;
    if (!by.has(g.key)) by.set(g.key, []);
    by.get(g.key).push(p);
  }
  return { groups: Object.fromEntries([...by].map(([k, list]) => [k, metricsOf(list)])), total: metricsOf((rows || []).filter((p) => groupOf(p))) };
}
