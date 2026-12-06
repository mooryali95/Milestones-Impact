// ════════════════════════════════════════════════════════════════
// كيف تُقيَّم (D06 وD07 وD17): المعادلة كما تُطبَّق على برنامج المشارك، من الخادم، بلا مفاتيح
// ════════════════════════════════════════════════════════════════
// المكوّنات بأوزانها، والقياس النهائي بالإتقان المحكّي، وحدود القرار معلنة «مؤقتة» للدفعة الأولى،
// وما لا يدخل الدرجة، والمراجعة البشرية قرب الحدود، ومسار التظلم.
import React from 'react';
import { FINAL_COMPONENT_AR, FINAL_DECISION_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { PANEL_PARTICIPANT_AR } from '../../../supabase/functions/leaders-api/labels.js';

// القيم الحالية (توحيد التقدم، المرحلة 4): من بنود «طريقك إلى الشهادة» نفسها (pass.js passChecklist)، المحتسب وحده،
// وما سواه «لم يُحتسب بعد». لا مجموع ولا توقع للنتيجة
export const NOT_COUNTED_AR = 'لم يُحتسب بعد';
export function currentValues(checklist) {
  const items = checklist?.formula === 1 ? checklist.items || [] : [];
  return items.length ? Object.fromEntries(items.filter((i) => i.key?.startsWith('c_')).map((i) => [i.key.slice(2), i.value ?? null])) : null;
}

/** عنوان القسم: بعمود القيم الحالية حين تصل بنود الصيغة 1 */
export const howTitle = (checklist) => (currentValues(checklist) ? 'كيف يُقيَّم عملك وأين أنت الآن' : 'كيف يُقيَّم عملك في نهاية البرنامج');

export default function HowEvaluated({ policy, checklist = null, panel = false }) {
  if (!policy?.weights) return null;
  const t = policy.thresholds || {};
  const mastery = policy.measure?.mode === 'mastery';
  const cur = currentValues(checklist);
  return (
    <details className="card how-eval" id="how-eval">
      <summary>{howTitle(checklist)}</summary>
      <p className="small muted">تقييم ختامي واحد من أربعة مكوّنات بأوزانها يُعتمد بعد مراجعته، ومنه وحده تصدر «شهادة الإتمام بنجاح».</p>
      <ul className="pay-points">
        {Object.entries(policy.weights).filter(([, w]) => w > 0).map(([k, w]) => <li key={k} data-component={k}>{FINAL_COMPONENT_AR[k] || k}: {w}%{cur && k in cur ? <span className="muted" data-testid="how-current"> · الآن: {cur[k] == null ? NOT_COUNTED_AR : cur[k]}</span> : null}</li>)}
      </ul>
      {mastery && <p className="small">القياس النهائي إتقان محكّي: نتيجتك في الاختبار الموضوعي بعد البرنامج (معرفة ومواقف، بلا تقدير ذاتي) مقابل محك {policy.measure.mastery_cut}%. تغيّرك عن القياس المبدئي يُعرض لك وصفًا ولا يدخل الدرجة.</p>}
      <p className="small">القرار بالدرجة: {FINAL_DECISION_AR.pass} من {t.pass}، و{FINAL_DECISION_AR.pass_notes} من {t.pass_notes}، و{FINAL_DECISION_AR.extend} من {t.extend}، و{FINAL_DECISION_AR.fail} دونها. <b>هذه الحدود مؤقتة للدفعة الأولى</b>، وتُراجع بعد بياناتها.</p>
      <p className="small">لا يدخل الدرجة: أنشطة التعلم التفاعلية، فهي للتعلم. وكل حالة في نطاق نقطتين حول حد قرار يراجعها الخبير مراجعة بشرية بتعليل.</p>
      {panel && <p className="small" data-testid="how-panel">{PANEL_PARTICIPANT_AR.how}</p>}
      <p className="small muted">إن لم يُرضِك القرار فاطلب مراجعته بالرد على بريد القرار خلال عشرة أيام عمل، فتراجعه لجنة لم تشارك فيه. إصدار المعادلة {policy.version}.</p>
    </details>
  );
}
