import { RUBRIC_ONE_AR } from '../../supabase/functions/leaders-api/labels.js';

// المعيار المقفل بعد أول تقييم (الخيار أ): الخادم يرد rubric_locked، فيُطلب سبب مكتوب ويُعاد الإرسال به
// وحدة خفيفة يستوردها كل من يحفظ ما قد يمس المعيار (الإعداد، الترقية، الورشة الموجهة) دون جلب شاشة الإعداد كلها
export async function withRubricReason(send, ask, min = 10) {
  const r = await send({});
  if (!r || r.success || r.code !== 'rubric_locked') return r;
  let short = '';
  for (;;) {
    const reason = await ask(`${RUBRIC_ONE_AR.ask(min)}${short}`, '', { ok: RUBRIC_ONE_AR.askOk });
    if (reason === null) return { success: false, cancelled: true, message: RUBRIC_ONE_AR.askCancelled };
    if (reason.trim().length >= min) return send({ rubric_reason: reason.trim() });
    short = RUBRIC_ONE_AR.askShort;
  }
}
