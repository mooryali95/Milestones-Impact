import { RUBRIC_ONE_AR, VERSION_HOLD_AR } from '../../supabase/functions/leaders-api/labels.js';

// المعيار المقفل بعد أول تقييم (الخيار أ): الخادم يرد rubric_locked، فيُطلب سبب مكتوب ويُعاد الإرسال به
// وحدة خفيفة يستوردها كل من يحفظ ما قد يمس المعيار (الإعداد، الترقية، الورشة الموجهة) دون جلب شاشة الإعداد كلها
const asking = (code, field, T) => async (send, ask, min = 10) => {
  const r = await send({});
  if (!r || r.success || r.code !== code) return r;
  let short = '';
  for (;;) {
    const reason = await ask(`${T.ask(min)}${short}`, '', { ok: T.askOk });
    if (reason === null) return { success: false, cancelled: true, message: T.askCancelled };
    if (reason.trim().length >= min) return send({ [field]: reason.trim() });
    short = T.askShort;
  }
};
export const withRubricReason = asking('rubric_locked', 'rubric_reason', RUBRIC_ONE_AR);
// قواعد التقييم تتغير على دفعة بدأت (rulesLock في programs.ts): المدير الأعلى يكتب السبب، وغيره يرده الخادم برسالته
export const withRulesReason = asking('rules_locked', 'rules_reason', VERSION_HOLD_AR);
