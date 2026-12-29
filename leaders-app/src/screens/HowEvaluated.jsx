// ════════════════════════════════════════════════════════════════
// كيف تُقيَّم (D06 وD07 وD17): المعادلة كما تُطبَّق على برنامج المشارك، من الخادم، بلا مفاتيح
// ════════════════════════════════════════════════════════════════
// المكوّنات بأوزانها، والقياس النهائي بالإتقان المحكّي، وحدود القرار معلنة «مؤقتة» للدفعة الأولى،
// وما لا يدخل الدرجة، والمراجعة البشرية قرب الحدود، ومسار التظلم.
import React from 'react';
import { howParts } from '../how-evaluated.js';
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
  const x = howParts(policy);
  if (!x) return null;
  const cur = currentValues(checklist);
  return (
    <details className="card how-eval" id="how-eval">
      <summary>{howTitle(checklist)}</summary>
      <p className="small muted">{x.lead}</p>
      <ul className="pay-points">
        {x.weights.map(({ k, text }) => <li key={k} data-component={k}>{text}{cur && k in cur ? <span className="muted" data-testid="how-current"> · الآن: {cur[k] == null ? NOT_COUNTED_AR : cur[k]}</span> : null}</li>)}
      </ul>
      {x.mastery && <p className="small">{x.mastery}</p>}
      <p className="small">{x.decision.split('**').map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t))}</p>
      <p className="small">{x.out}</p>
      {panel && <p className="small" data-testid="how-panel">{PANEL_PARTICIPANT_AR.how}</p>}
      <p className="small muted">{x.appeal}</p>
    </details>
  );
}
