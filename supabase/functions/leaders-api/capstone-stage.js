// ════════════════════════════════════════════════════════════════
// حالة وثيقة المبادرة: المصدر الواحد (تصور بطاقة «مبادرتي» 2026-12-02، المرحلة 2)
// ════════════════════════════════════════════════════════════════
// دالة واحدة يقرؤها الخادم (capstone.ts) والواجهة (Capstone.jsx ولوحة الجهة ولوحة الإدارة) وملف PDF (ختم الحالة واسم الملف):
// الشارة ولونها، والمرحلة في الشريط، والسطر الشارح بمهلة واحدة، وختم الملف. لا يُكتب نص حالة في مكان آخر.
// المراحل ثلاث بعد قرار المالك 2026-12-02: بناء الفصول، ثم مراجعة المستشار، ثم الاعتماد. الراعي لا يؤيد.
import { CHARTER_KEY, cardGate, dateAr, sponsorState } from './capstone.js';
import { CARD_STATE_AR, DOC_STATE_AR, TERMS } from './labels.js';
import { unitAr } from './count-ar.js';

/** مراحل الشريط: البناء ثم المراجعة ثم الاعتماد */
export const STAGE_STEPS = Object.freeze([['build', 'بناء الفصول'], ['review', 'مراجعة المستشار'], ['approved', 'الاعتماد']]);
/** مرحلة «تأييد الراعي» ظاهرة؟ القاعدة الواحدة لشريط المراحل ومحطات الخط وسطر ما بعد التقديم: برنامج أبقى تأييد الراعي
 *  صراحة (sponsor_endorsement === true) ولهذه الوثيقة راعٍ (بريده في البطاقة أو حالة تأييد مسجلة). وجود البريد وحده لا يكفي
 * @param {{ sponsor_endorsement?: boolean, sponsor_email?: string|null, capstone?: { sponsor_status?: string|null, sponsor?: { status?: string|null }|null }|null }|null|undefined} d رد capstone.get */
export const sponsorStepOn = (d) => d?.sponsor_endorsement === true && (!!d.sponsor_email || !!d.capstone?.sponsor_status || !!d.capstone?.sponsor?.status);
/** شارة التظلم المفتوح، تُضاف إلى أي حالة */
export const APPEAL_BADGE_AR = 'تظلم قيد النظر';

// الجدول المعتمد (قرار المالك 2026-12-02): التسمية (من DOC_STATE_AR في labels.js، مصدرها الواحد) واللون والمرحلة والختم وما يُكتب على زر التحميل ولاحقة اسم الملف
const TABLE = Object.freeze({
  draft: { label: DOC_STATE_AR.draft, tone: '', step: 0, stamp: 'مسودة', download: 'تحميل المسودة', file: 'مسودة' },
  submitted: { label: DOC_STATE_AR.submitted, tone: 'blue', step: 1, stamp: 'مقدَّمة للمراجعة', download: 'تحميل النسخة المقدَّمة', file: 'مقدمة' },
  returned: { label: DOC_STATE_AR.returned, tone: 'bad', step: 0, stamp: 'معادة للتحسين', download: 'تحميل المسودة', file: 'معادة' },
  resubmitting: { label: DOC_STATE_AR.resubmitting, tone: 'warn', step: 0, stamp: 'مسودة إعادة تقديم', download: 'تحميل المسودة', file: 'اعادة-تقديم' },
  rated: { label: DOC_STATE_AR.accepted, tone: 'gold', step: 1, stamp: 'مقيَّمة', download: 'تحميل النسخة المقيَّمة', file: 'مقيمة' },
  // برنامج أبقى تأييد الراعي (sponsor_endorsement) ودعوته قائمة: الحالة نفسها مقيَّمة، والسطر يقول من ينتظر
  approved: { label: DOC_STATE_AR.approved, tone: 'ok', step: 2, stamp: null, download: 'تحميل الوثيقة المعتمدة', file: 'معتمدة' },
});

// ما بعد الدرجة: إعادة التقديم لمن يحق له وحده، وغيره يعرف ما ينتظره الاعتماد (نص المالك 2026-12-29)
const ratedNextAr = (ctx) => ctx.hold === 'resubmit' && ctx.resubmitUntil ? ` لك إعادة التقديم حتى نهاية ${dateAr(ctx.resubmitUntil)}، ثم تُعتمد بدرجتها.`
  : ctx.hold === 'appeal_open' ? ' تُعتمد بعد قرار التظلّم.'
  : ctx.hold === 'appeal_window' ? ' تُعتمد بعد انتهاء مهلة التظلّم.'
  : ' تُعتمد بدرجتها.';

/**
 * حالة الوثيقة كما تُعرض وتُطبع.
 * @param {{ status?: string|null, score?: number|null, sponsor_status?: string|null }|null|undefined} doc صف الوثيقة أو capstone في رد الخادم
 * @param {{ resubmission?: { used?: boolean, until?: string|null, submitted_at?: string|null }|null, appealOpen?: boolean, hold?: string|null,
 *   resubmitUntil?: string|null, finalUntil?: string|null, canWithdraw?: boolean, reviewer?: string, sponsorPending?: boolean, secondPending?: boolean, reviewDays?: number|null, submittedAt?: string|null }} [ctx]
 *   resubmission: doc_options.review.resubmission. hold: سبب بقائها «مقيَّمة» (holdReason في pass.js). resubmitUntil: آخر يوم لإعادة
 *   التقديم (reviewRights). finalUntil: مهلة التقييم الختامي للمعادة بعد انتهاء الدفعة. reviewer: «المستشار» أو «الخبير» في السطر
 */
export function capstoneStage(doc, ctx = {}) {
  const status = String(doc?.status || 'draft');
  const reviewer = ctx.reviewer || 'المستشار';
  const rs = ctx.resubmission || null;
  // إعادة طلبها المشارك نفسه (#641): لم يعدها المراجع، فلا «أعاد المستشار وثيقتك» ولا ملاحظات المراجعة السابقة كأنها جديدة
  const self = status === 'returned' && !!rs?.used && !rs?.submitted_at;
  const key = status === 'returned' ? (self ? 'resubmitting' : 'returned')
    : status === 'accepted' ? 'rated'
    : Object.hasOwn(TABLE, status) ? status : 'draft';
  const t = TABLE[key];
  // المهلة المعروضة واحدة دائمًا: مهلة إعادة التقديم إن وُجدت، وإلا مهلة التقييم الختامي
  const deadline = (self ? rs?.until : key === 'rated' && ctx.hold === 'resubmit' ? ctx.resubmitUntil : null) || (key === 'returned' || key === 'resubmitting' ? ctx.finalUntil || null : null);
  const by = deadline ? ` قبل نهاية ${dateAr(deadline)}` : '';
  const score = doc?.score != null ? Math.round(Number(doc.score)) : null;
  const line = key === 'draft' ? 'تكتب وتحفظ، ولم تُقدَّم بعد.'
    : key === 'submitted' ? (ctx.canWithdraw ? `وثيقتك عند ${reviewer}، ولك سحبها للتعديل ما دامت المراجعة لم تبدأ.` : `وثيقتك عند ${reviewer}.`)
    : key === 'returned' ? `أعاد ${reviewer} وثيقتك بملاحظاته. عدّل الفصول ثم أعد تقديمها${by}.`
    : key === 'resubmitting' ? `طلبتَ إعادة التقديم. حسّن وثيقتك وأعد تقديمها${by}.`
    // الرأي الثاني المعلق (المرحلة الرابعة): لا تُذكر الدرجة ولا الرأي الثاني، فقد يتغير التقييم قبل الاعتماد
    : key === 'rated' && ctx.secondPending ? `قيّم ${reviewer} وثيقتك، ويستكمل فريق البرنامج اعتمادها.`
    : key === 'rated' ? (ctx.sponsorPending ? `قيّم ${reviewer} وثيقتك${score != null ? ` بدرجة ${score} من 100` : ''}، وتنتظر تأييد راعيها.`
      : `قيّم ${reviewer} وثيقتك${score != null ? ` بدرجة ${score} من 100` : ''}.${ratedNextAr(ctx)}`)
    : 'اعتُمدت وثيقة مبادرتك.';
  return {
    key, status, label: t.label, tone: t.tone, step: t.step, steps: STAGE_STEPS.map(([k, title]) => ({ key: k, title })),
    // المراجعة مكتملة في «مقيَّمة»، والكل مكتمل في المعتمدة
    reviewDone: key === 'rated' || key === 'approved', done: key === 'approved',
    returned: key === 'returned', self_resubmit: self,
    appeal: !!ctx.appealOpen, appeal_label: ctx.appealOpen ? APPEAL_BADGE_AR : null,
    line, deadline: deadline || null, stamp: t.stamp, download: t.download, file: t.file,
    // توقع القرار (تقرير خبراء الوثيقة، المرحلة 2): من مدة المراجعة المعلنة في إعداد البرنامج (review_days_announced، المرحلة 5)
    // وحدها، بأيام العمل. مطفأة افتراضيًا فلا سطر، ومهلة المراجع الداخلية (sla_reviewer_days) لا تُعلن للمشارك
    expect: expectLineAr(key, ctx.reviewDays, ctx.submittedAt),
  };
}

/** «يصلك القرار عادةً خلال 7 أيام عمل، وقُدّمت في 3 ديسمبر» للوثيقة قيد المراجعة وحدها
 * @param {string} key @param {number|null|undefined} days المدة المعلنة بأيام العمل (0 أو غيابها: لا سطر) @param {string|null|undefined} at وقت التقديم */
export function expectLineAr(key, days, at) {
  const n = Math.round(Number(days));
  if (key !== 'submitted' || !Number.isFinite(n) || n < 1) return null;
  return `يصلك القرار عادةً خلال ${workDaysAr(n)}${at ? `، وقُدّمت في ${dateAr(String(at).slice(0, 10))}` : ''}.`;
}
/** «يوم عمل واحد، يومي عمل، 3 أيام عمل، 11 يوم عمل» (doc-loop.js يعيد تصديرها) @param {number} n */
export const workDaysAr = (n) => (n === 1 ? 'يوم عمل واحد' : n === 2 ? 'يومي عمل' : `${n} ${unitAr(n, 'أيام عمل', 'يوم عمل')}`);

/** سياق الحالة من صف الوثيقة كما يخزنه الخادم: إعادة التقديم والتظلم من doc_options.review */
export function stageCtxOf(row, extra = {}) {
  const review = row?.doc_options?.review || {};
  return { resubmission: review.resubmission || null, appealOpen: review.appeal?.status === 'open', sponsorPending: row?.sponsor_status === 'pending', secondPending: review.second?.status === 'pending', ...extra };
}

// ════════════════════════════════════════════════════════════════
// مرحلة المبادرة لكل مشارك: مفتاح واحد لقائمة المبادرات وقائمة المشاركين (تصور صفحة المبادرات، المرحلة 1أ)
// ════════════════════════════════════════════════════════════════
// لا قاعدة جديدة: المفتاح من capstoneStage نفسها ومعها وجود الصف والبطاقة. التسميات المتداخلة تُعاد من TABLE فلا تتكرر
export const INITIATIVE_STAGE_KEYS = Object.freeze(['not_started', 'card', 'chapters', 'submitted', 'returned', 'accepted', 'sponsor', 'approved']);
export const INITIATIVE_STAGE_LABEL = Object.freeze({
  not_started: 'لم يبدأ', card: 'البطاقة', chapters: 'الفصول',
  submitted: TABLE.submitted.label, returned: TABLE.returned.label, accepted: TABLE.rated.label,
  sponsor: 'بانتظار الراعي', approved: TABLE.approved.label,
});

/**
 * مفتاح مرحلة المبادرة (INITIATIVE_STAGE_KEYS).
 * @param {{ status?: string|null, has_card?: boolean, sponsor_status?: string|null, sponsor_expires_at?: string|null, doc_options?: any }|null|undefined} row
 *   صف capstones بأعمدته (status فارغ: لا صف)، وhas_card: للمشارك تسليم بطاقة المبادرة
 * @param {{ sponsor_endorsement?: boolean }|null} [cfg] إعداد برنامج المشارك (capstoneConfig)
 */
export function initiativeStageKey(row, cfg = null) {
  if (!row?.status) return row?.has_card ? 'card' : 'not_started';
  const key = capstoneStage(row, stageCtxOf(row)).key;
  if (key === 'draft' || key === 'resubmitting') return 'chapters';
  if (key === 'rated') {
    const s = sponsorState(row);
    return cfg?.sponsor_endorsement === true && (s === 'pending' || s === 'expired') ? 'sponsor' : 'accepted';
  }
  return key;
}

// ── حالة البطاقة (قرار المالك 2026-12-09، وتسمياتها الأربع بتصور البطاقة والوثيقة 2026-12-12): مسودة، بانتظار الاعتماد، معادة، معتمدة ──
// من cardGate نفسها (حالة تسليم نموذج البطاقة)، فلا قاعدة ثانية. عدد «البطاقة» الكلي لا يتغير، والمعادة صارت حالة باسمها
export const CARD_STATE_KEYS = Object.freeze(['draft', 'waiting', 'returned', 'approved']);
export const CARD_STATE_LABEL = CARD_STATE_AR;
/** @param {string | null | undefined} status حالة تسليم نموذج البطاقة (model_submissions.status) @returns {'draft'|'waiting'|'returned'|'approved'} */
export function cardStateKey(status) {
  const s = cardGate(status).state;
  return s === 'approved' || s === 'waiting' || s === 'returned' ? s : 'draft';
}
// حالة البوابة كما يرسلها الخادم للمشارك (card.state من cardGate: none | waiting | returned | approved) بمفاتيح CARD_STATE_KEYS
const GATE_TO_CARD = Object.freeze({ none: 'draft', waiting: 'waiting', returned: 'returned', approved: 'approved' });

// ── المساران: البطاقة ← الوثيقة (تصور البطاقة والوثيقة، المرحلة 2) ──
// شريط واحد يقرؤه المشارك (Capstone.jsx) والإدارة (InitiativeStepper): البطاقة لاختيار المبادرة واعتمادها، والوثيقة لبنائها وتقييمها.
// لا قاعدة جديدة: حالة البطاقة من cardGate، وحالة الوثيقة من capstoneStage
/**
 * @param {{ card?: { status?: string|null, state?: string|null }|null, doc?: { status?: string|null }|null, stage?: ReturnType<typeof capstoneStage>|null }} input
 *   card: حالة تسليم البطاقة (status من model_submissions) أو حالة البوابة (state من حمولة capstone.get)؛ غيابها: وثيقة بلا فصل بطاقة.
 *   doc: صف الوثيقة (أو capstone في الرد)، وstage إن حسبها الخادم (c.stage)
 * @returns {{ key: 'card'|'doc', title: string, state: string, label: string, done: boolean, current: boolean }[]}
 */
export function initiativeTracks({ card = null, doc = null, stage = null } = {}) {
  const st = stage || capstoneStage(doc);
  const docTrack = { key: 'doc', title: TERMS.capstone, state: st.key, label: st.label, done: !!st.done, current: false };
  if (!card) return [{ ...docTrack, current: !docTrack.done }];
  const ck = card.state && GATE_TO_CARD[card.state] ? GATE_TO_CARD[card.state] : cardStateKey(card.status ?? null);
  const cardTrack = { key: 'card', title: TERMS.card, state: ck, label: CARD_STATE_AR[ck], done: ck === 'approved', current: false };
  // الحالي: البطاقة ما لم تُعتمد والوثيقة لم تُقدَّم بعد، وإلا الوثيقة ما لم تكتمل (with_document: تُقدَّم الوثيقة والبطاقة بانتظار)
  const docMoved = st.key !== 'draft';
  if (!cardTrack.done && !docMoved) cardTrack.current = true;
  else if (!docTrack.done) docTrack.current = true;
  return [cardTrack, docTrack];
}
/** لافتة «بطاقتك معتمدة، ابدأ وثيقتك»: البطاقة معتمدة والوثيقة مسودة لم يُحفظ فيها بعد أي فصل غير البطاقة
 * @param {{ state?: string|null }|null|undefined} card حمولة البطاقة (cardGate) @param {string|null|undefined} docStatus
 * @param {{ key?: string, updated_at?: string|null, status?: string|null }[]} [sections] فصول الوثيقة @param {string} [charterKey] مفتاح فصل البطاقة */
export const cardNextVisible = (card, docStatus, sections = [], charterKey = CHARTER_KEY) => card?.state === 'approved'
  && String(docStatus || 'draft') === 'draft'
  && !(sections || []).some((x) => x?.key !== charterKey && (!!x?.updated_at || ['draft', 'submitted', 'reviewed', 'returned'].includes(String(x?.status || ''))));
/** وسم المرحلة مع حالة البطاقة: «البطاقة: بانتظار الاعتماد»، وما سوى «البطاقة» بوسمه وحده
 * @param {string} key مفتاح المرحلة @param {string | null} [cardState] حالة البطاقة (CARD_STATE_KEYS) */
export const initiativeStageLabel = (key, cardState = null) => {
  const base = INITIATIVE_STAGE_LABEL[key] || '';
  return key === 'card' && cardState && CARD_STATE_AR[cardState] ? `${base}: ${CARD_STATE_AR[cardState]}` : base;
};
/** صفوف شريط المراحل بالأعداد لإحصاء الجهة ومعاينة الإدارة (orgInitiativeStats): { key, label, n, sub } بترتيب الرحلة،
 *  وsub تفصيل «البطاقة» بحالتها («مسودة 3 · بانتظار الاعتماد 2»). الأعداد من الخادم وحده */
/** @param {Record<string, number>} [byStage] @param {Record<string, number>} [cardStates] */
export function stageCountRows(byStage = {}, cardStates = {}) {
  return INITIATIVE_STAGE_KEYS.map((k) => ({
    key: k, label: INITIATIVE_STAGE_LABEL[k], n: Number(byStage?.[k]) || 0,
    sub: k === 'card' ? CARD_STATE_KEYS.filter((c) => Number(cardStates?.[c]) > 0).map((c) => `${CARD_STATE_AR[c]} ${cardStates[c]}`).join(' · ') : '',
  }));
}
