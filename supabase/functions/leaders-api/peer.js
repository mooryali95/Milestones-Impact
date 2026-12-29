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
import { delayOf } from './milestones.js';
import { isGateModel } from './model-review.js';
import { countAr } from './labels.js';

export const SUPERVISION_AR = {
  peers_expert: 'الأقران يجيبون ويؤكّد الخبير',
  expert_only: 'الخبير وحده يجيب',
  mixed: 'الأقران والخبير يجيبان معًا',
};
export const SUPERVISION_DEFAULT = 'peers_expert';
// «جملة نقاش» لا اسم ميزة: الجملة من بنك النقاش، والوسم يبقى صحيحًا أُظهرت الميزة أو أُخفيت (مفاتيح الميزات P3)
export const PEER_SOURCE_AR = { sentence: 'جملة نقاش', milestone: 'مَعلم', capstone: 'المبادرة', free: 'سؤال حر' };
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

// ما ينتظر الخبير في طلب واحد (ملاحظة الخبير N11): مصدر واحد للعدّاد والقائمة وصندوق «مشاركوك» وشارة الملف.
// الطلب غير المغلق فيه إجابة حية بانتظار تأكيده، ولو صار الطلب «مؤكَّدًا» بإجابة أخرى: تأكيدها يُحسب لصاحبها
/** @param {any} request @param {any[]} [answers] */
export function pendingFor(request, answers = []) {
  if (!request || request.status === 'closed') return 0;
  return answers.filter((a) => a.status === 'pending').length;
}
/** @param {any} request @param {any[]} [answers] */
export const awaitingExpert = (request, answers = []) => pendingFor(request, answers) > 0;
// ما تعرضه قائمة طلبات الأقران للخبير وعدّادها معًا: المفتوح والمجاب، والمؤكَّد الذي بقيت فيه إجابة تنتظره.
// العدّاد مجموع ما ينتظر في المعروض نفسه، فلا يقول «2 بانتظارك» والقائمة فارغة
/** @template {{ status: string, pending?: number }} T @param {T[]} [items] @returns {{ shown: T[], pending: number }} */
export function peerQueueView(items = []) {
  const shown = items.filter((x) => x.status !== 'closed' && (x.status !== 'confirmed' || (x.pending || 0) > 0));
  return { shown, pending: shown.reduce((n, x) => n + (x.pending || 0), 0) };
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
 * @param {{ submissions?: any[], milestones?: any[], final?: any, peerAnswers?: any[], sessions?: any[], capstone?: { status?: string | null } | null, cardReopen?: { created_at?: string } | null, sprintReview?: { text: string } | null, viewer?: string | null }} [src] */
export function needsFor(src = {}) {
  return queueItemsFor(src).map(({ type: _t, since: _s, ...x }) => x);
}

// ── صندوق الخبير الموحد (المرحلة 2، expertQueue) ──
// أنواع ما ينتظر الخبير، بترتيب عرضها: gate إجراء على تقدم المشارك (معلم منجز بلا معيار، جلسة بلا تقدير)، model تسليم
// نموذج، capstone وثيقة المبادرة، final_vote التقييم الختامي، peer إجابة زميل، offer عرض خدمة بانتظار رده (ليس لمشارك بعينه)
// card بطاقة المبادرة: قرار يحبس المشارك حتى يُعتمد (تصور لوحة الخبير، المرحلة 3، البند 8)، لا «تسليم بانتظار تقييمك» كبقية النماذج
export const QUEUE_TYPES = ['capstone', 'card', 'gate', 'model', 'final_vote', 'peer', 'offer'];
export const QUEUE_TYPE_AR = { card: 'بطاقة المبادرة', gate: 'اعتماد وتقييم', model: 'تسليمات', capstone: 'وثيقة المبادرة', final_vote: 'التقييم الختامي', peer: 'إجابات الزملاء', offer: 'عروض خدمة' };

/** بنود ما ينتظر الخبير في مشارك واحد، مطبوعة بنوعها. needsFor غلاف رقيق عليها، فالسطر والعدد من مصدر واحد
 * @param {{ submissions?: any[], milestones?: any[], final?: any, peerAnswers?: any[], sessions?: any[], capstone?: { status?: string | null } | null, cardReopen?: { created_at?: string } | null, sprintReview?: { text: string } | null, viewer?: string | null }} [src] */
export function queueItemsFor({ submissions = [], milestones = [], final = null, peerAnswers = [], sessions = [], capstone = null, cardReopen = null, sprintReview = null, viewer = null } = {}) {
  const out = [];
  // since: أقدم ما ينتظر في البند (ساعة تسليمه أو إنجازه)، منه عمر الانتظار في لوحة الفرز «ينتظرني»؛ null إن لم يُعرف
  const add = (x, dates) => out.push({ ...x, since: oldestAt(dates) });
  // تحديث وثيقة معتمدة أُرسل للقرار («اقترح تحديثًا»): القرار بالإبقاء أو القبول في شاشة الوثيقة
  if (capstone?.status === 'approved' && capstone.pending_update?.sent_at) add({ type: 'capstone', key: 'core_update', n: 1, gate: true, text: 'تحديث وثيقة معتمدة بانتظار قرارك في ملفه' }, [capstone.pending_update.sent_at]);
  // طلب تعديل البطاقة المعتمدة (طلبات إعادة الفتح، المرحلة ب): قرار لمن يحكم المبادرة، في ملف المشارك
  if (cardReopen?.created_at) add({ type: 'card', key: 'card_reopen', n: 1, gate: true, text: 'طلب تعديل بطاقة معتمدة بانتظار قرارك في ملفه' }, [cardReopen.created_at]);
  if (capstone?.status === 'submitted') add({ type: 'capstone', key: 'capstone', n: 1, gate: true, text: 'وثيقة المبادرة بانتظار مراجعتك: اعتمدها بالمعيار أو أعدها بملاحظة' }, [capstone.submitted_at]);
  // البطاقة (gate من isGateModel عند القراءة، أو مفتاح نموذجها) بند قرار مستقل، وما عداها تسليمات للقراءة
  const pending = submissions.filter((s) => s.status === 'submitted');
  const isCard = (s) => (s.gate != null ? !!s.gate : isGateModel(s.learning_models?.key));
  const cards = pending.filter(isCard);
  if (cards.length) add({ type: 'card', key: 'card', n: cards.length, gate: true, text: 'بطاقة المبادرة بانتظار اعتمادك' }, cards.map((s) => s.submitted_at));
  const subs = pending.filter((s) => !isCard(s));
  if (subs.length) add({ type: 'model', key: 'submissions', n: subs.length, text: `${countAr(subs.length, 'تسليم واحد', 'تسليمان', 'تسليمات', 'تسليمًا')} بانتظار تقييمك` }, subs.map((s) => s.submitted_at));
  const unrated = milestones.filter((m) => m.done && !Object.keys(m.scores || {}).length);
  if (unrated.length) add({ type: 'gate', key: 'rubric', n: unrated.length, text: `${countAr(unrated.length, 'مَعلم منجز', 'مَعلمان منجزان', 'معالم منجزة', 'مَعلمًا منجزًا')} بلا تقييم بالمعيار` }, unrated.map((m) => m.done_at));
  if (final?.status === 'pending' && finalAwaitsViewer(final, viewer)) add({ type: 'final_vote', key: 'final', n: 1, text: 'تقييم ختامي بانتظار اعتمادك' }, [final.submitted_at || final.updated_at]);
  if (final?.status === 'returned' && !final.locked) add({ type: 'final_vote', key: 'final_returned', n: 1, text: 'تقييم ختامي أُعيد للمراجعة' }, [final.updated_at]);
  // مراجعة عدد السبرنتات بموعدها (sprintReviewNeed في sprint.js): لمستشار دفعته، حتى يراجعها
  if (sprintReview) add({ type: 'gate', key: 'sprint_review', n: 1, text: sprintReview.text }, []);
  const pa = peerAnswers.filter((a) => a.status === 'pending');
  if (pa.length) add({ type: 'peer', key: 'peer', n: pa.length, text: `${countAr(pa.length, 'إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة')} من زملائه بانتظار تأكيدك` }, pa.map((a) => a.updated_at || a.created_at));
  const toRate = sessions.filter((s) => s.to_rate);
  if (toRate.length) add({ type: 'gate', key: 'rate', n: toRate.length, text: `${countAr(toRate.length, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة')} بانتظار تقديرك` }, toRate.map((s) => s.ends_at || s.starts_at));
  return out;
}
const oldestAt = (dates) => (dates || []).filter((d) => d && !Number.isNaN(Date.parse(d))).sort((a, b) => Date.parse(a) - Date.parse(b))[0] || null;

// عالق بلا تقدم (لوحة الفرز «عالقون»): من مضت على آخر تقدم له (آخر معلم أنجزه، أو انضمامه إن لم ينجز شيئًا) سبعة أيام فأكثر.
// يختلف عن «متأخر فعليًا» (stuck من delayOf): ذاك معلم تجاوز موعده، وهذا سكون ولو لم يحن موعد
export const IDLE_DAYS = 7;
// active_at: آخر عمل فعلي له من جداوله (تسليم أو حضور أو قراءة، lastWorkAt)، فلا يُعد ساكنًا لأن معلمه لم يؤكَّد بعد.
// handed: سلّم كل ما بيده وينتظر مراجعًا أو موعدًا، فلا يُقال عنه عالق مهما طال الانتظار
export function idleDaysOf({ milestones = [], joined_at = null, active_at = null, handed = false } = {}, now = Date.now()) {
  if (handed) return null;
  const at = (v) => { const n = Date.parse(v); return Number.isNaN(n) ? -Infinity : n; };
  const last = [...(milestones || []).map((m) => m.done_at), active_at].filter(Boolean).sort((a, b) => at(a) - at(b)).pop() || joined_at;
  if (!last || Number.isNaN(Date.parse(last))) return null;
  if ((milestones || []).length && milestones.every((m) => m.done)) return null;
  return Math.max(0, Math.floor((now - Date.parse(last)) / 864e5));
}

/** صندوق الخبير: كل عداد له (رأس اللوحة، شارة المشارك في القائمة، «المطلوب منك الآن»، عداد «بانتظارك») يُقرأ من هنا.
 * people: مشاركوه بمصدر كل منهم (src كما يأخذه queueItemsFor) ومعالمه المحسوبة (milestones، لـdelayOf)
 * offers: عروض الخدمة المعلقة له. idle: الساكن بلا تقدم IDLE_DAYS فأكثر (idleDaysOf)، منفصل عن العالق المتأخر. العالق قائمة منفصلة (H2): دين على المشارك لا إجراء للخبير، فلا يدخل في total.
 * حساب الاختبار (is_test) يظهر بنوده في الصندوق بعلامته ولا يدخل في الأعداد ولا في العالقين (C4)
 * scope: موضع كل مشارك (جهته المسجلة ودفعته، person-scope.ts) على بنوده وصفوف متابعته. والعرض بند مستقل لا تُذكر له جهة
 * @param {{ people?: { id: string, name?: string | null, is_test?: boolean, src?: any, milestones?: any[], joined_at?: string | null, active_at?: string | null, handed?: boolean, mentor?: boolean, scope?: any }[], offers?: { id: string, role?: string, role_ar?: string, participant_id?: string | null, expires_at?: string | null }[], viewer?: string | null, now?: number }} [input] */
export function expertQueue({ people = [], offers = [], viewer = null, now = Date.now() } = {}) {
  const items = [];
  const stuck = [];
  const idle = [];
  /** @type {Record<string, number>} */
  const per = {};
  for (const p of people || []) {
    const its = queueItemsFor({ ...(p.src || {}), viewer: p.src?.viewer ?? viewer });
    per[p.id] = its.reduce((n, x) => n + x.n, 0);
    for (const x of its) items.push({ ...x, participant_id: p.id, name: p.name || null, is_test: !!p.is_test, ...(p.scope || {}) });
    const d = p.is_test ? null : delayOf(p.milestones || []);
    if (d) stuck.push({ participant_id: p.id, name: p.name || null, days: d.days, milestone_id: d.id, title: d.title, due: d.due, mentor: !!p.mentor, ...(p.scope || {}) });
    const idleDays = p.is_test ? null : idleDaysOf({ milestones: p.milestones || [], joined_at: p.joined_at || null, active_at: p.active_at || null, handed: !!p.handed }, now);
    if (idleDays != null && idleDays >= IDLE_DAYS) idle.push({ participant_id: p.id, name: p.name || null, days: idleDays, mentor: !!p.mentor, ...(p.scope || {}) });
  }
  for (const o of offers || []) items.push({ type: 'offer', key: 'offer', n: 1, request_id: o.id, participant_id: o.participant_id || null, role: o.role || null, expires_at: o.expires_at || null, is_test: false, independent: true, text: `عرض خدمة بدور ${o.role_ar || o.role || 'خبير'} بانتظار ردك` });
  const rank = (t) => QUEUE_TYPES.indexOf(t);
  items.sort((a, b) => (a.is_test ? 1 : 0) - (b.is_test ? 1 : 0) || rank(a.type) - rank(b.type));
  stuck.sort((a, b) => b.days - a.days);
  idle.sort((a, b) => b.days - a.days);
  const counted = items.filter((x) => !x.is_test);
  const by_type = Object.fromEntries(QUEUE_TYPES.map((t) => [t, counted.filter((x) => x.type === t).reduce((n, x) => n + x.n, 0)]));
  // by_key: العدّ نفسه بمفتاح البند (الصندوق الواحد في البوابة يأخذ منه ما لا تحمله xp.reviews: طلبات التعديل وتقييم المعيار)
  /** @type {Record<string, number>} */
  const by_key = {};
  for (const x of counted) by_key[x.key] = (by_key[x.key] || 0) + x.n;
  const waiting = new Set(counted.filter((x) => x.participant_id && x.type !== 'offer').map((x) => x.participant_id));
  return { items, stuck, idle, per, by_type, by_key, total: counted.reduce((n, x) => n + x.n, 0), participants_waiting: waiting.size };
}

/** هل التقييم الختامي المرفوع ينتظر هذا الناظر؟ لا لمن أعدّه أو عدّله، ولا لمن صوّت (ينتظر توقيعًا ثانيًا من غيره)، ولا لمن حُجب
 * صوته (vote_block) أو لا يقرّر الختامي (locked، كلاهما من gateFinals في final-await.ts). بلا ناظر معروف: نعم
 * @param {any} final @param {string | null | undefined} viewer */
export function finalAwaitsViewer(final, viewer) {
  if (final?.vote_block || final?.locked) return false;
  if (!viewer) return true;
  const me = String(viewer).toLowerCase();
  if ((final?.votes || []).some((/** @type {any} */ v) => String(v?.by || '').toLowerCase() === me)) return false;
  return !finalEditors(final).includes(me);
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
// الصندوق يُحسب من القائمة المقطوعة نفسها (قراءة الرحلة لكل مشارك)، فيقال حيث يظهر عدده أنه يشمل المعروضين وحدهم
export const queueCutAr = (q) => (q?.truncated ? `يشمل هذا ${q.covered ?? ROSTER_MAX} من ${q.roster_total} مشاركًا، من لديهم عمل ينتظرك أولًا، فقد لا يظهر فيه عالق أو متأخر من الباقين` : '');
