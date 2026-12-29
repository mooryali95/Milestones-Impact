// نص «كيف يُقيَّم عملك» من سياسة البرنامج كما يرسلها الخادم (final_policy): مصدر واحد تقرؤه «مسارك» (HowEvaluated.jsx) والمكتبة (library.js)
import { FINAL_COMPONENT_AR, FINAL_DECISION_AR } from '../../supabase/functions/leaders-api/logic.js';

/** أجزاء النص، أو null بلا سياسة. ما بين ** يُبرز */
export function howParts(policy) {
  if (!policy?.weights) return null;
  const t = policy.thresholds || {};
  return {
    lead: 'تقييم ختامي واحد من أربعة مكوّنات بأوزانها يُعتمد بعد مراجعته، ومنه وحده تصدر «شهادة الإتمام بنجاح».',
    weights: Object.entries(policy.weights).filter(([, w]) => w > 0).map(([k, w]) => ({ k, text: `${FINAL_COMPONENT_AR[k] || k}: ${w}%` })),
    mastery: policy.measure?.mode === 'mastery'
      ? `القياس النهائي إتقان محكّي: نتيجتك في الاختبار الموضوعي بعد البرنامج (معرفة ومواقف، بلا تقدير ذاتي) مقابل محك ${policy.measure.mastery_cut}%. تغيّرك عن القياس المبدئي يُعرض لك وصفًا ولا يدخل الدرجة.` : null,
    decision: `القرار بالدرجة: ${FINAL_DECISION_AR.pass} من ${t.pass}، و${FINAL_DECISION_AR.pass_notes} من ${t.pass_notes}، و${FINAL_DECISION_AR.extend} من ${t.extend}، و${FINAL_DECISION_AR.fail} دونها. **هذه الحدود مؤقتة للدفعة الأولى**، وتُراجع بعد بياناتها.`,
    out: 'لا يدخل الدرجة: أنشطة التعلم التفاعلية، فهي للتعلم. وكل حالة في نطاق نقطتين حول حد قرار يراجعها الخبير مراجعة بشرية بتعليل.',
    appeal: `إن لم يُرضِك القرار فاطلب مراجعته بالرد على بريد القرار خلال عشرة أيام عمل، فتراجعه لجنة لم تشارك فيه. إصدار المعادلة ${policy.version}.`,
  };
}
