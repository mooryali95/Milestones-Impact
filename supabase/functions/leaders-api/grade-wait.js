// ════════════════════════════════════════════════════════════════
// ما ينتظر قرار الإدارة على درجة وثيقة قُيّمت: التظلّم والرأي الثاني (قرار المالك 2026-12-29). منطق خالص بلا قاعدة ولا استيراد
// ════════════════════════════════════════════════════════════════
/** ما يُوعد به المشارك حين يتظلّم من درجة وثيقته، بأيام العمل. مصدره هنا وحده */
export const APPEAL_REPLY_DAYS = 5;
/** مهلة الإدارة بأيام العمل قبل أن يُعد القرار متأخرًا. دون APPEAL_REPLY_DAYS */
export const GRADE_SLA_DAYS = 3;
/** الطلب عند خبيره: مفتوح ولم ينقض موعده @param {any} request صف capstone_second_opinions أو null @param {string} today */
export const withSecondExpert = (request, today) => request?.status === 'open' && (!request.due_date || today <= String(request.due_date));
/**
 * القاعدة الواحدة لصندوق الإدارة وقائمة المبادرات وصفحة المبادرة: التظلّم المفتوح أولًا، فقراره يحسم الرأي الثاني المعلّق معه.
 * والرأي الثاني المعلّق للإدارة ما لم يكن عند خبيره. at: منذ متى ينتظر الإدارة (قُدّم، أو وصل رأي الخبير، أو انقضى موعده).
 * @param {any} cap صف الوثيقة (status وdoc_options) @param {any} [request] طلب الرأي الثاني القائم @param {string} [today]
 * @returns {{ kind: 'appeal'|'second', at: string|null, why?: 'arrived'|'overdue'|'new' } | null}
 */
export function gradeWait(cap, request = null, today = new Date().toISOString().slice(0, 10)) {
  const r = cap?.doc_options?.review;
  if (r?.appeal?.status === 'open' && ['accepted', 'approved'].includes(cap.status)) return { kind: 'appeal', at: r.appeal.at || null };
  if (r?.second?.status !== 'pending' || cap.status !== 'accepted' || withSecondExpert(request, today)) return null;
  if (request?.status === 'submitted') return { kind: 'second', at: request.submitted_at || r.second.at || null, why: 'arrived' };
  if (request?.status === 'open') return { kind: 'second', at: `${String(request.due_date).slice(0, 10)}T00:00:00Z`, why: 'overdue' };
  return { kind: 'second', at: r.second.at || null, why: 'new' };
}
/** سطر البند في الصندوق: أين وصل الرأي الثاني */
export const SECOND_WHY_AR = Object.freeze({ arrived: 'وصل رأي الخبير الثاني', overdue: 'انقضى موعد الخبير الثاني', new: 'لم يُسند إلى خبير' });

/** البريد كما يُقارن: بحروف صغيرة وبلا بادئة الصفة التي يكتبها بعض الأسطر @param {unknown} v */
export const mailKey = (v) => String(v || '').trim().toLowerCase().replace(/^[a-z]+:/, '');
/** سطر بند التظلّم في الصندوق: الصندوق واحد للفريق، فيُقال فيه من يحسم */
export const APPEAL_WHO_AR = 'يحسمه مدير غير من أعطى الدرجة';

/** من أعطى الدرجة التي يُتظلَّم منها: من قيّم الوثيقة، ومن غيّر درجتها بعده في قرار الرأي الثاني أو مع تحديث الوثيقة المعتمدة.
 *  وما سبق آخر تقييم كان على درجة قبلها، فلا يُحسب @param {any} cap صف الوثيقة @returns {string[]} */
export function gradeAuthors(cap) {
  const { second, regraded } = cap?.doc_options?.review || {};
  const since = Date.parse(cap?.reviewed_at || '');
  const current = (/** @type {string} */ at) => !(Date.parse(at || '') < since);
  return [...new Set([cap?.reviewed_by, second?.outcome === 'adjust' && current(second.decided_at) ? second.decided_by : null,
    regraded && current(regraded.at) ? regraded.by : null].map(mailKey).filter(Boolean))];
}
/** أعطى هذا الشخص الدرجة، فلا يحسم التظلّم منها ولا الرأي الثاني عليها ما دام غيره قادرًا @param {any} cap @param {unknown} email */
export const isGradeAuthor = (cap, email) => gradeAuthors(cap).includes(mailKey(email));
/** ما يُقال لمن له يد في الدرجة حين يأتي ليحسم. kind: ما يُحسم. part: أعطى الدرجة (grade) أو كتب الرأي الثاني (opinion).
 *  blocked: يحسمه غيره. alone: لا مدير غيره. ask: السؤال قبل أن يحسم وحده
 * @param {'appeal'|'second'} kind @param {'grade'|'opinion'} part @returns {{ blocked: string, alone: string, ask: string }} */
export function sameDeciderAr(kind, part) {
  const me = part === 'opinion' ? 'أنت من كتب الرأي الثاني' : 'أنت من أعطى هذه الدرجة';
  const it = kind === 'appeal' ? 'يحسم التظلّم' : part === 'opinion' ? 'يحسمه' : 'يحسم الرأي الثاني';
  return {
    blocked: `${me}، ف${it} مدير غيرك`,
    alone: `${me}، ولا مدير غيرك. لك أن تحسم بعد تأكيد يُسجَّل`,
    ask: `${me}، ولا مدير غيرك ${it}. إن حسمته سُجّل أنك أنت من ${part === 'opinion' ? 'كتب الرأي' : 'قيّم'} وحسم. متابعة؟`,
  };
}
/** لماذا لا يُرفع التقييم الختامي ولا يُعتمد: درجة الوثيقة أحد مكوّناته، وقد يغيّرها تظلّم مفتوح أو رأي ثانٍ لم يُحسم، ولو كان
 *  عند خبيره. والخبير لا يُخبَر بأيهما @param {any} cap @param {boolean} [expert] @returns {string|null} */
export function docHoldAr(cap, expert = false) {
  const kind = gradeWait(cap)?.kind;
  if (!kind) return null;
  if (expert) return 'درجة وثيقة المبادرة قيد المراجعة عند الإدارة. يُرفع التقييم الختامي ويُعتمد بعد حسمها';
  return `${kind === 'appeal' ? 'على درجة وثيقة المبادرة تظلّم مفتوح' : 'على درجة وثيقة المبادرة رأي ثانٍ لم يُحسم'}. يُرفع التقييم الختامي ويُعتمد بعد حسمه`;
}
