// طلب تعديل بطاقة المبادرة المعتمدة (طلبات إعادة الفتح، المرحلة ب، قرار المالك 2026-12-12): منطق خالص بلا خادم ولا قاعدة.
// البطاقة المعتمدة (model_submissions.status = reviewed لنموذج البطاقة) لا تُعاد إلا بهذا الطلب: يطلبه المشارك بسبب ما دامت
// وثيقته لم تُقدَّم (CAPSTONE_LOCKED)، ويقرّر فيه الخبير الحاكم أو نائبه المعتمد (decisionGate)، وللإدارة أن تتجاوز بسبب.
// القبول يعيدها «معادة» بعد حفظ إجاباتها المعتمدة في الطلب؛ وإعادة اعتمادها بالمراجعة العادية، وخط الأساس يبقى كما جُمِّد.

export const CARD_REOPEN_REASON_MAX = 2000;
export const CARD_REOPEN_NOTE_MAX = 2000;
export const CARD_REOPEN_ADMIN_REASON_MIN = 10;
// الوثيقة عند المراجعة أو بعدها: البطاقة جزء منها فلا تُفتح وحدها (القائمة نفسها في participant.ts CAPSTONE_LOCKED)
export const CARD_REOPEN_DOC_LOCKED = ['submitted', 'accepted', 'approved'];

export const CARD_REOPEN_AR = {
  reason: 'اكتب سبب طلب تعديل البطاقة',
  not_approved: 'البطاقة غير معتمدة، فتُعدَّل مباشرة دون طلب',
  doc_locked: 'وثيقتك عند المراجعة أو بعدها، فلا تُفتح البطاقة وحدها. للتعديل بعد الاعتماد: «اقترح تحديثًا» في الوثيقة',
  pending: 'لديك طلب تعديل للبطاقة بانتظار القرار',
  none: 'لا طلب تعديل للبطاقة بانتظار القرار',
  decision: 'اختر القرار: افتح البطاقة للتعديل أو أبقِها معتمدة',
  reject_note: 'اكتب سبب إبقاء البطاقة معتمدة ليعرفه المشارك',
  admin_reason: `اكتب سبب القرار (${CARD_REOPEN_ADMIN_REASON_MIN} أحرف على الأقل)`,
  required: 'البطاقة معتمدة: تُفتح للتعديل بطلب من المشارك يقرّره من يحكم مبادرته، لا بالإعادة المباشرة',
  busy: 'تعذّر قراءة طلب تعديل البطاقة الآن، حاول بعد قليل',
  unavailable: 'طلب تعديل البطاقة غير متاح قبل ترحيل قاعدة البيانات',
  sent: 'أُرسل طلب تعديل البطاقة إلى من يحكم مبادرتك',
  cancelled: 'سُحب طلب تعديل البطاقة',
  approved: 'فُتحت البطاقة للتعديل، ونسختها المعتمدة محفوظة',
  rejected: 'أُبقيت البطاقة معتمدة',
  approved_mail: 'فُتحت بطاقة مبادرتك للتعديل',
  rejected_mail: 'قرار طلب تعديل بطاقة مبادرتك',
  queue: 'طلب تعديل بطاقة معتمدة بانتظار قرارك في ملفه',
  overview: 'طلب تعديل بطاقة معتمدة',
};

export const cleanText = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** هل للمشارك أن يطلب الآن؟ null أو مفتاح السبب في CARD_REOPEN_AR */
export function requestError({ card, docStatus, pending }) {
  if (pending) return 'pending';
  if (card?.status !== 'reviewed') return 'not_approved';
  if (CARD_REOPEN_DOC_LOCKED.includes(docStatus)) return 'doc_locked';
  return null;
}

/** هل يجوز القرار؟ null أو مفتاح السبب. القبول يشترط أن البطاقة ما زالت معتمدة والوثيقة لم تُقدَّم (تغيّر بين الطلب والقرار) */
export function decisionError({ decision, pending, card, docStatus, note, admin, reason }) {
  if (!pending) return 'none';
  if (decision !== 'approve' && decision !== 'reject') return 'decision';
  if (admin && cleanText(reason, 500).length < CARD_REOPEN_ADMIN_REASON_MIN) return 'admin_reason';
  if (decision === 'reject' && !cleanText(note, CARD_REOPEN_NOTE_MAX)) return 'reject_note';
  if (decision === 'approve' && card?.status !== 'reviewed') return 'not_approved';
  if (decision === 'approve' && CARD_REOPEN_DOC_LOCKED.includes(docStatus)) return 'doc_locked';
  return null;
}

/** ما يُعرض للمشارك وللمقرِّر من الطلب: بلا النسخة المحفوظة ولا البريد */
export function reopenView(row) {
  if (!row) return null;
  return {
    id: row.id, status: row.status, reason: row.reason, created_at: row.created_at,
    decided_at: row.decided_at || null, decided_as: row.decided_as || null, decision_note: row.decision_note || null,
  };
}

/** حالة البطاقة للمشارك: هل له أن يطلب، وآخر طلب. can_request مع السبب حين لا يجوز */
export function reopenState({ card, docStatus, last }) {
  const pending = last?.status === 'pending' ? last : null;
  const err = requestError({ card, docStatus, pending });
  return { can_request: !err, reason: err, request: reopenView(last) };
}
