// عدّاد اتفاق التعلم لكل دفعة (المرحلة 3، اعتمدها المالك): قراءة للعرض وحده في ملف الدفعة (admin.programs)، لا تدخل بوابة ولا تقدمًا.
// مستقل عن agreement-confirm.ts عمدًا: ملف البرامج لا يمس تأكيد المدير (حارس agreement-confirm.test.js «never blocks»)
import { all, db } from './core.ts';
import { AGREEMENT_KEY } from './learning-agreement.js';

/** من سلّم اتفاقه (غير المسودة) ومن أكّده مديره: معرّفات فقط بلا نص */
export async function agreementSets() {
  const subs = await all((f, t) => db.from('model_submissions').select('participant_id, learning_models!inner(key)')
    .eq('learning_models.key', AGREEMENT_KEY).neq('status', 'draft').order('id').range(f, t));
  const conf = await all((f, t) => db.from('agreement_confirmations').select('participant_id').not('confirmed_at', 'is', null).order('participant_id').range(f, t));
  return { submitted: new Set<string>(subs.map((x: any) => x.participant_id)), confirmed: new Set<string>(conf.map((x: any) => x.participant_id)) };
}
