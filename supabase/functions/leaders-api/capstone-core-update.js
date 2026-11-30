// ════════════════════════════════════════════════════════════════
// «اقترح تحديثًا» لفصول الجوهر بعد الاعتماد (تصور تعديل الوثيقة بعد التقديم، المرحلة 4، قرار المالك 2026-11-30): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// المعتمد ثابت والعمل حي: اللقطة ذات البصمة تبقى المنشورة والمحتسبة، ويعدّل المشارك على إجاباته الحية نسخةَ عمل
// ما دام طلبه معلقًا (capstones.pending_update، الترحيل 20261130700000). طلب واحد معلق في كل مرة، وسبب إلزامي.
// القرار للمستشار المسند أو الإدارة: اعتماد النسخة الجديدة (نسخة update ببصمة جديدة) أو إبقاء المعتمدة.
// الدرجة لا تتغير إلا بإعادة تقييم صريحة، والشهادة لا تُعاد تلقائيًا، وبعد نهاية الدفعة يُغلق الطلب.
// لا رقم نسخة يصل المشارك: يرى «لديك تحديث قيد المراجعة» وحده.

/** عدد تحديثات الجوهر المقبولة بعد الاعتماد: واحد افتراضيًا (قرار المالك)، ويُضبط لكل برنامج (capstone_settings.max_post_approval_revisions) */
export const MAX_CORE_UPDATES = 1;
export const REASON_MIN = 10;
export const REASON_MAX = 1000;

export const CORE_UPDATE_AR = {
  pending: 'لديك تحديث قيد المراجعة.',
  editing_line: 'عدّل الفصول التي تريد تحديثها، ثم أرسل التحديث للمراجعة. تبقى وثيقتك المعتمدة كما هي حتى يقرر مستشارك.',
  pending_line: 'لديك تحديث قيد المراجعة، وتبقى وثيقتك المعتمدة كما هي حتى يقرر مستشارك.',
  request: 'اقترح تحديثًا',
  start: 'ابدأ التحديث',
  send: 'أرسل التحديث للمراجعة',
  send_confirm: 'يُرسل التحديث إلى مستشارك، وتُقفل الفصول حتى يقرر فيه. متابعة؟',
  sent: 'أرسلت التحديث للمراجعة. يصلك بريد بالقرار.',
  reason: 'اكتب سبب التحديث (عشرة أحرف على الأقل).',
  not_approved: 'يُقترح التحديث على وثيقة معتمدة.',
  already: 'لديك تحديث قيد المراجعة، فانتظر قرار مستشارك فيه.',
  not_editing: 'لا تحديث مفتوح للإرسال الآن.',
  used: 'استُعمل التحديث المتاح بعد الاعتماد. تواصل مع فريق البرنامج إن احتجت غيره.',
  off: 'لا يتيح برنامجك تحديث فصول الوثيقة بعد اعتمادها. أضف ما يستجد في تحديثات التنفيذ.',
  closed: 'انتهت دفعتك، فلا يُقترح تحديث لفصول الوثيقة المعتمدة. أضف ما يستجد في تحديثات التنفيذ.',
  none: 'لا تحديث قيد المراجعة لهذه الوثيقة.',
  decision: 'قرار غير صالح.',
  regrade_closed: 'انتهت الدفعة، فالدرجة مجمدة ولا يُعاد التقييم.',
  expert_closed: 'انتهت الدفعة، فيبقى المعتمد. وللإدارة وحدها اعتماد التحديث بعدها.',
  accepted_mail: 'اعتُمد تحديث وثيقة مبادرتك',
  kept_mail: 'بقيت وثيقة مبادرتك المعتمدة كما هي',
  kept_line: 'بقيت وثيقتك المعتمدة كما هي، وعادت فصولها إلى نصها المعتمد.',
};

/** هل انتهت الدفعة؟ يومها الأخير محسوب لها. بلا نهاية معروفة: لم تنته */
/** @param {string | null | undefined} ends */
export function cohortEnded(ends, now = Date.now()) {
  if (!ends) return false;
  const end = String(ends).slice(0, 10);
  const day = new Date(now).toISOString().slice(0, 10);
  return day > end;
}

/** السبب الإلزامي منظفًا، أو null إن قصر */
export function cleanReason(v) {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, REASON_MAX);
  return [...s].length >= REASON_MIN ? s : null;
}

/** الطلب المعلق إن كان صالحًا (عمود pending_update)، وإلا null */
export const pendingOf = (c) => (c?.pending_update && typeof c.pending_update === 'object' ? c.pending_update : null);

/** هل أرسل المشارك تحديثه للمراجعة؟ قبل الإرسال يعدّل وحده، ولا يراه المستشار ولا يقرر فيه */
export const pendingSent = (pending) => !!(pending && pending.sent_at);

/** هل فصول الجوهر مفتوحة للكتابة على الإجابات الحية؟ في المعتمدة ذات الطلب المعلق قبل إرساله وحدها */
export const coreEditable = (status, pending) => status === 'approved' && !!pending && !pendingSent(pending);

/** الإجابات المعتمدة لفصول الجوهر عند الطلب (pending_update.base): الخلاصة وإجابات كل نموذج كما هي.
 * الختامية (closingKeys) خارجها لأنها مفتوحة بعد الاعتماد أصلًا. rows: {model_id, key, answers} لنماذج الوثيقة */
export function coreBase(rows, summary, closingKeys = []) {
  const answers = {};
  for (const r of rows || []) if (!closingKeys.includes(r.key)) answers[r.model_id] = r.answers ?? null;
  return { summary: summary ?? null, answers };
}

/** ما يُعاد إلى نصه المعتمد عند «أبقِ المعتمدة»: النماذج التي تغيّرت إجاباتها عن الأساس وحدها.
 * subs: صفوف model_submissions الحالية (model_id, answers) */
export function restorePlan(base, subs) {
  const now = new Map((subs || []).map((r) => [r.model_id, r.answers ?? null]));
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  return Object.entries(base?.answers || {}).filter(([id, v]) => now.has(id) && !same(now.get(id), v)).map(([id, v]) => ({ model_id: id, answers: v ?? {} }));
}

/**
 * حال الطلب للمشارك: هل يظهر زر «اقترح تحديثًا»، وهل عنده طلب معلق. بلا أرقام نسخ.
 * used: عدد تحديثات الجوهر المقبولة (نسخ update)، ends: نهاية الدفعة. max وedits من إعداد البرنامج (capstoneConfig):
 * edits غير revision_request يغلق الطلب الجديد، والمعلق قبل تغيير الإعداد يبقى حتى قراره
 * @param {{ status: string | null | undefined, pending?: any, used?: number, ends?: string | null, now?: number, max?: number, edits?: string }} a
 */
export function coreUpdateState({ status, pending = null, used = 0, ends = null, now = Date.now(), max = MAX_CORE_UPDATES, edits = 'revision_request' }) {
  if (status !== 'approved') return { can_request: false, pending: false, reason: 'not_approved' };
  if (pending) return pendingSent(pending) ? { can_request: false, pending: true, reason: 'already' } : { can_request: false, pending: false, editing: true, reason: 'already' };
  if (edits !== 'revision_request') return { can_request: false, pending: false, reason: 'off' };
  if (cohortEnded(ends, now)) return { can_request: false, pending: false, reason: 'closed' };
  if ((used || 0) >= max) return { can_request: false, pending: false, reason: 'used' };
  return { can_request: true, pending: false, reason: null };
}

/** ما يُرد للمشارك وحده: الزر والشارة، بلا سبب الرفض الداخلي ولا رقم نسخة */
/** editing: فتح التحديث ولم يرسله بعد، فيرى زر الإرسال. pending: أرسله وينتظر القرار */
export const participantView = (st) => ({ can_request: !!st.can_request, pending: !!st.pending, editing: !!st.editing, pending_ar: st.pending ? CORE_UPDATE_AR.pending : null });

/**
 * فحص قرار المستشار أو الإدارة. decision: accept أو keep. regrade: إعادة تقييم صريحة.
 * بعد نهاية الدفعة: لا إعادة تقييم، والمستشار يبقي المعتمد وحده، والإدارة تملك الاعتماد بسبب.
 * يرد مفتاح الخطأ أو null
 * @param {{ decision: any, pending: any, regrade?: boolean, ended?: boolean, admin?: boolean }} a
 */
export function decisionError({ decision, pending, regrade = false, ended = false, admin = false }) {
  if (!pending) return 'none';
  // المستشار يقرر فيما أُرسل إليه وحده، والإدارة في كل حال
  if (!admin && !pendingSent(pending)) return 'none';
  if (decision !== 'accept' && decision !== 'keep') return 'decision';
  if (regrade && decision !== 'accept') return 'decision';
  if (ended && regrade) return 'regrade_closed';
  if (ended && decision === 'accept' && !admin) return 'expert_closed';
  return null;
}

/** رد التحقق لبصمة نسخة سابقة: مسجلة، والحالية أحدث منها. لا محتوى ولا اسم */
export function earlierVerify(row, current) {
  if (!row) return null;
  return { earlier: true, version: row.version, current_version: current?.version || null, approved_at: row.created_at || null,
    message: `نسخة سابقة من وثيقة معتمدة، والحالية هي النسخة ${current?.version || ''}`.trim() };
}
