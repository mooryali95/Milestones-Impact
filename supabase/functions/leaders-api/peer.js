// ════════════════════════════════════════════════════════════════
// طلبات الأقران وتأكيد الخبير (المرحلة 8): المنطق النقي المشترك بين الخادم والتطبيقين والاختبارات
// ════════════════════════════════════════════════════════════════
// المشارك يرفع «طلب توجيه» (سؤال أو جزء من مشروعه)، فيظهر لأعضاء الفريق المعني في دفعته فيجيبون،
// ثم يؤكّد الخبير الإجابة أو يصحّحها أو يخفيها. نمط الإشراف لكل دفعة (cohorts.supervision):
//   peers_expert  الأقران يجيبون ويؤكّد الخبير (الافتراضي)
//   expert_only   الطلب يذهب إلى مستشار الدفعة وحده ولا يجيب الأقران
//   mixed         الأقران والخبير يجيبان معًا
// الاسم يظهر دائمًا على الإسهام (قرار «احترام اسم صاحب الإسهام» في التصور المعتمد)؛ يُغيَّر من PEER_NAMES.
import { HALL_TEAMS, HALL_TEAM_AR } from './hall.js';
import { finalEditors } from './final.js';

export const SUPERVISION_AR = {
  peers_expert: 'الأقران يجيبون ويؤكّد الخبير',
  expert_only: 'الخبير وحده يجيب',
  mixed: 'الأقران والخبير يجيبان معًا',
};
export const SUPERVISION_DEFAULT = 'peers_expert';
// «جملة نقاش» لا اسم ميزة: الجملة من بنك النقاش، والوسم يبقى صحيحًا أُظهرت الميزة أو أُخفيت (مفاتيح الميزات P3)
export const PEER_SOURCE_AR = { sentence: 'جملة نقاش', milestone: 'معلم', capstone: 'المبادرة', free: 'سؤال حر' };
export const PEER_STATUS_AR = { open: 'بانتظار إجابة', answered: 'أُجيب، بانتظار تأكيد الخبير', confirmed: 'أكّده الخبير', closed: 'أُغلق' };
export const PEER_ANSWER_STATUS_AR = { pending: 'بانتظار تأكيد الخبير', confirmed: 'أكّده الخبير', corrected: 'صحّحه الخبير', hidden: 'أخفاه الخبير' };
// الإسهام المؤكَّد مصدر في التقييم المستمر: مؤكَّد كاملًا، ومصحَّح جزئيًا، والمخفي لا يُحتسب
export const PEER_PCT = { confirmed: 100, corrected: 60 };
export const PEER_NAMES = 'always';   // always | after_confirm
export const PEER_TEXT_MAX = 2000;

const TEXT_MIN = 10;

/** نص الطلب أو الإجابة: بلا فراغات زائدة، بين 10 و2000 حرف */
export function cleanPeerText(raw, what = 'النص') {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (t.length < TEXT_MIN) throw new Error(`${what} قصير جدًا؛ اكتب عشرة أحرف على الأقل`);
  return t.slice(0, PEER_TEXT_MAX);
}

/** نمط الإشراف كما يُحفظ: قيمة معروفة أو الافتراضي */
export const cleanSupervision = (v) => (Object.hasOwn(SUPERVISION_AR, v) ? v : SUPERVISION_DEFAULT);

// الفرق لا تُكتب إلا من القاعة (cohort_roles)، فحين تُخفى القاعة أو لا فريق للمشارك لا طلب يُوجَّه إلى فريق:
// الطلب إلى الجميع، والطلب القديم الموجّه إلى فريق يجيبه الجميع، فلا يبقى طلب لا يجيبه أحد (مفاتيح الميزات P3)
/** هل يُختار الفريق المستهدف الآن؟ القاعة ظاهرة وللمشارك فريق */
export const peerTeamsOn = (hallOn, team) => !!hallOn && !!team;

/** الطلب كما يُحفظ: المصدر والمرجع والفريق المستهدف بحسب نمط الإشراف
 * @param {{ teams?: boolean }} [opts] teams: false حين تُخفى القاعة، فالطلب إلى الجميع */
export function cleanPeerRequest(b, supervision = SUPERVISION_DEFAULT, { teams = true } = {}) {
  const text = cleanPeerText(b?.text, 'الطلب');
  const source = Object.hasOwn(PEER_SOURCE_AR, b?.source) ? b.source : 'free';
  const ref_id = source !== 'free' && /^[0-9a-f-]{36}$/.test(String(b?.ref_id || '')) ? String(b.ref_id) : null;
  // في «الخبير وحده» لا فريق: الطلب للمستشار مباشرة
  const target_team = supervision === 'expert_only' || !teams ? null : HALL_TEAMS.includes(b?.target_team) ? b.target_team : null;
  return { text, source, ref_id, target_team };
}

/** هل يحق لهذا العضو أن يجيب عن الطلب؟ null = نعم، وإلا السبب
 * @param {{ teams?: boolean }} [opts] teams: false حين تُخفى القاعة، فالفريق المستهدف لا يحجب أحدًا */
export function answerBlock(request, member, supervision = SUPERVISION_DEFAULT, { teams = true } = {}) {
  if (supervision === 'expert_only') return 'في هذه الدفعة يجيب الخبير وحده';
  if (!request || request.status === 'closed') return 'الطلب مغلق';
  if (request.participant_id === member?.id) return 'لا تجيب عن طلبك';
  if (teams && request.target_team && member?.team !== request.target_team) return `الطلب موجّه إلى ${HALL_TEAM_AR[request.target_team]}`;
  return null;
}

/** حالة الطلب بعد تغيّر إجاباته
 * @param {any[]} [answers] */
export function requestStatusFor(answers = [], current = 'open') {
  if (current === 'closed') return 'closed';
  const live = answers.filter((a) => a.status !== 'hidden');
  if (live.some((a) => a.status === 'confirmed' || a.status === 'corrected')) return 'confirmed';
  return live.length ? 'answered' : 'open';
}

/** اسم المجيب كما يراه الآخرون بحسب سياسة الأسماء */
export function authorNameFor(answer, name) {
  if (PEER_NAMES === 'always' || answer?.status === 'confirmed' || answer?.status === 'corrected') return name || 'زميل';
  return 'زميل (يظهر اسمه بعد التأكيد)';
}

/** أحداث التقييم المستمر من إسهامات العضو المؤكَّدة
 * @param {any[]} [answers] */
export function peerEvents(answers = []) {
  return answers.filter((a) => Object.hasOwn(PEER_PCT, a.status)).map((a) => ({
    at: a.confirmed_at || a.updated_at, status: a.status, pct: PEER_PCT[a.status],
    label: a.status === 'corrected' ? 'إسهام صحّحه الخبير' : 'إسهام أكّده الخبير',
  }));
}

/** «المطلوب منك الآن» للخبير: سطر لكل ما ينتظر فعله هو في ملف المشارك، والمصدر الواحد لعداد «بانتظارك» في القائمة والملف
 * capstone: حالة وثيقة المبادرة، تُمرَّر لمستشاره الفعلي وللإدارة وحدهما (من يراجعها). المسلّمة بوابة تتقدم السطور (R2، القسم 11)
 * المعلم المتأخر دين على المشارك لا إجراء للخبير، فلا يدخل هنا بل في مؤشر «عالق» المنفصل (delayOf في milestones.js، H2)
 * التقييم الختامي المرفوع ينتظر من يعتمده وحده: من أعدّه أو عدّله (finalEditors) أو حُجب صوته (vote_block) يرى
 * «بانتظار اعتماد…» في القسم نفسه، لا سطرًا هنا
 * @param {{ submissions?: any[], milestones?: any[], final?: any, peerAnswers?: any[], sessions?: any[], capstone?: { status?: string | null } | null, viewer?: string | null }} [src] */
export function needsFor({ submissions = [], milestones = [], final = null, peerAnswers = [], sessions = [], capstone = null, viewer = null } = {}) {
  const out = [];
  if (capstone?.status === 'submitted') out.push({ key: 'capstone', n: 1, gate: true, text: 'وثيقة المبادرة بانتظار مراجعتك: اعتمدها بالمعيار أو أعدها بملاحظة' });
  const sub = submissions.filter((s) => s.status === 'submitted').length;
  if (sub) out.push({ key: 'submissions', n: sub, text: `${sub} تسليم بانتظار تقييمك` });
  const unrated = milestones.filter((m) => m.done && !Object.keys(m.scores || {}).length).length;
  if (unrated) out.push({ key: 'rubric', n: unrated, text: `${unrated} معلم منجز بلا تقييم بالمعيار` });
  if (final?.status === 'pending' && finalAwaitsViewer(final, viewer)) out.push({ key: 'final', n: 1, text: 'تقييم ختامي بانتظار اعتمادك' });
  if (final?.status === 'returned') out.push({ key: 'final_returned', n: 1, text: 'تقييم ختامي أُعيد للمراجعة' });
  const pa = peerAnswers.filter((a) => a.status === 'pending').length;
  if (pa) out.push({ key: 'peer', n: pa, text: `${pa} إجابة من زملائه بانتظار تأكيدك` });
  const toRate = sessions.filter((s) => s.to_rate).length;
  if (toRate) out.push({ key: 'rate', n: toRate, text: `${toRate} جلسة بانتظار تقديرك` });
  return out;
}

/** هل التقييم الختامي المرفوع ينتظر هذا الناظر؟ لا لمن أعدّه أو عدّله، ولا لمن حُجب صوته. بلا ناظر معروف: نعم
 * @param {any} final @param {string | null | undefined} viewer */
export function finalAwaitsViewer(final, viewer) {
  if (final?.vote_block) return false;
  if (!viewer) return true;
  return !finalEditors(final).includes(String(viewer).toLowerCase());
}

// قائمة مشاركي الخبير (تصور المرحلة 1، البند 4): حدها ستون، والترتيب قبل القطع: من ينتظره عمل أولًا ثم بالاسم، فلا يسقط
// من القائمة من ينتظره عمل لأن اسمه آخر الأبجدية. ترقيم الصفحات مؤجل حتى يتجاوز مرشد فعلي الحد
export const ROSTER_MAX = 60;
/** @param {{ id: string, full_name?: string | null }[]} people @param {Set<string>} pending @param {number} [max] */
export function pickRoster(people, pending, max = ROSTER_MAX) {
  const list = [...(people || [])].sort((a, b) => (pending.has(b.id) ? 1 : 0) - (pending.has(a.id) ? 1 : 0) || String(a.full_name || '').localeCompare(String(b.full_name || ''), 'ar'));
  return { ids: list.slice(0, max).map((p) => p.id), total: list.length, truncated: list.length > max };
}
export const rosterLineAr = (d) => (d?.truncated ? `تظهر ${ROSTER_MAX} من ${d.total}، من لديهم عمل ينتظرك أولًا` : '');
