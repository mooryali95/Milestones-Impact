// ════════════════════════════════════════════════════════════════
// إثبات المستوى: مستوى مبدئي يفتح الرحلة، ثم مستوى يثبته إنسان من عمل المشارك (منطق خالص بلا قاعدة، مشترك بين الخادم والواجهتين)
// ════════════════════════════════════════════════════════════════
// التصور: docs/content/2026-12-24-تصور-إثبات-المستوى-وتدقيق-القياس-المبدئي-v1.md (الأقسام 3 و4 و7، اعتماد المالك 2026-12-24)
// المبدئي: تسكين بمصدر provisional وبلا approved_at. والمثبت: approved_at. approvalOf (logic.js) يقرؤهما: opened وapproved
import { DIMENSIONS, LEVELS } from './logic.js';

/** مفتاح app_settings: { mode: 'provisional' | 'approval' }. بلا صف: الاعتماد أولًا كما كان */
export const OPENING_KEY = 'level_opening';
export const OPENING_MODES = ['approval', 'provisional'];
export const PROVISIONAL = 'provisional';
export const PROVISIONAL_CAP = 'intermediate';
/** مهلة الدليل: بعدها يبقى مبدئيًا ويواصل، والتسليم يبقى متاحًا */
export const PROOF_DAYS = 14;
export const PROOF_MIN = 40;
export const PROOF_MAX = 2000;
export const PROOF_NOTE_MIN = 10;
export const PROOF_NOTE_MAX = 1000;
export const PROOF_SAMPLE = 0.1;
export const PROOF_STATUSES = ['open', 'submitted', 'offer', 'talk', 'confirmed'];

const rank = (l) => LEVELS.indexOf(l);
/** المستوى الذي تُفتح به الرحلة: لا يتجاوز المتوسط @param {string} level */
export const provisionalLevel = (level) => (rank(level) > rank(PROVISIONAL_CAP) ? PROVISIONAL_CAP : level);

// الأسئلة الثلاثة عن مبادرته هو، وحالة موحدة لمن لا تتيح وظيفته الموقف
export const PROOF_ASKS = {
  milestone: {
    own: 'أي بديل استبعدته في مبادرتك؟ وما الذي كان سيجعلك تختاره؟',
    case: 'جهة أمامها خياران لإطلاق خدمة جديدة: إطلاق كامل في ستة أشهر، أو تجربة في فرع واحد خلال شهرين. أي الخيارين تستبعد؟ وما الذي كان سيجعلك تختاره؟',
  },
  impact: {
    own: 'ما أضعف افتراض بين نشاط مبادرتك وأثرها؟ وكيف تعرف أنه خاطئ؟',
    case: 'برنامج يدرّب موظفين على خدمة العملاء، والأثر المقصود أن تقل الشكاوى. ما أضعف افتراض بين التدريب وقلة الشكاوى؟ وكيف تعرف أنه خاطئ؟',
  },
  leadership: {
    own: 'من أصعب صاحب مصلحة في مبادرتك؟ وماذا فعلت معه فعلًا؟ اكتب صفته لا اسمه.',
    case: 'مدير إدارة أخرى يؤخر بيانات يحتاجها مشروعك، ويقول إن فريقه مشغول. ماذا تفعل معه أولًا؟ ولماذا؟',
  },
};

// سلم القراءة: واحد لكل القراء. ينتظر توقيع اللجنة (المرحلة أ3)
export const PROOF_RUBRIC = {
  milestone: {
    beginner: 'يذكر ما اختاره، ولا يسمّي بديلًا حقيقيًا أو لا يعلل استبعاده',
    intermediate: 'يسمّي بديلًا حقيقيًا وسبب استبعاده من ظروف المبادرة',
    advanced: 'يسمّي ثمن قراره، ويحدد الشرط الذي يقلبه وكيف يرصده',
  },
  impact: {
    beginner: 'يصف النشاط أو النتيجة، ولا يظهر الافتراض الذي يربطهما',
    intermediate: 'يسمّي افتراضًا محددًا وعلامة تدل على خطئه',
    advanced: 'يختار الأضعف بسبب، ويحدد قياسًا بحد وموعد، وما يغيّره إن ظهر الخطأ',
  },
  leadership: {
    beginner: 'يصف الشخص أو الخلاف، ولا يذكر فعلًا قام به',
    intermediate: 'يذكر فعلًا محددًا بُني على ما يهم الطرف الآخر',
    advanced: 'يذكر الفعل وأثره وما عدّله بعده، ويميّز ما يملكه مما لا يملكه',
  },
};
/** سؤال الحديث الحي: يغيّر القارئ شرطًا ويسأل */
export const TALK_ASK = 'غيّر شرطًا واحدًا في مبادرته واسأله: أي قرار يتغير أولًا ولماذا؟ مثال: خُفضت ميزانيتك الثلث.';

/** أسباب الحديث: للإدارة والقارئ بعد حفظ قراءته، والمشارك يرى نصه وحده */
export const TALK_REASON_AR = {
  advanced: 'احترافي في القياس أو في الدليل',
  below: 'الدليل أدنى من القياس',
  sample: 'عينة عشوائية',
  no_proof: 'حديث بلا دليل مكتوب',
};
export const TALK_REASON_ME_AR = {
  advanced: 'المستوى الاحترافي يثبت بحديث قصير دائمًا.',
  below: 'نريد أن نسمع منك أكثر مما كتبت.',
  sample: 'اختيار عشوائي لواحد من كل عشرة، ولا علاقة له بإجابتك.',
  no_proof: 'يثبت مستواك من حديث قصير عن مبادرتك.',
};

/**
 * قاعدة القرار لإطار واحد بعد قراءة إنسان لم ير نتيجة القياس.
 * @param {{ exam: string, read: string, sampled?: boolean }} x
 * @returns {{ status: 'confirmed'|'offer'|'talk', level: string|null, reason: string|null }}
 */
export function proofOutcome({ exam, read, sampled = false }) {
  if (!LEVELS.includes(exam) || !LEVELS.includes(read)) throw new Error('proof level');
  if (exam === 'advanced' || read === 'advanced') return { status: 'talk', level: null, reason: 'advanced' };
  if (rank(read) < rank(exam)) return { status: 'talk', level: null, reason: 'below' };
  if (sampled) return { status: 'talk', level: null, reason: 'sample' };
  if (rank(read) > rank(exam)) return { status: 'offer', level: read, reason: null };
  return { status: 'confirmed', level: exam, reason: null };
}
/** العينة تُسحب مرة عند التسليم وتُحفظ، فلا تتغير بإعادة القراءة */
export const drawSample = (rnd = Math.random) => rnd() < PROOF_SAMPLE;
/** الخفض عما بدأ به، والاحترافي، يلزمهما سبب مكتوب @param {string} from المستوى المبدئي @param {string} to */
export const talkNeedsNote = (from, to) => to === 'advanced' || rank(to) < rank(from);

const clean = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, PROOF_MAX);
/** تنظيف مسودة أو تسليم: { dimension: { variant, answer } } للأطر المعروفة وحدها @param {any} raw */
export function cleanAnswers(raw) {
  const out = {};
  for (const d of DIMENSIONS) {
    const x = raw?.[d];
    if (!x || typeof x !== 'object') continue;
    out[d] = { variant: x.variant === 'case' ? 'case' : 'own', answer: clean(x.answer) };
  }
  return out;
}
/** الأطر التي لم تكتمل إجابتها @param {any} answers @param {string[]} dims */
export const answersMissing = (answers, dims) => dims.filter((d) => (answers?.[d]?.answer || '').length < PROOF_MIN);

/** حالة الإطار كما يراها المشارك، بلا مستوى القياس ولا مستوى القراءة قبل القرار @param {any} r */
export function proofForMe(r) {
  const objecting = !!r.objected_at && !r.objection_at;
  return {
    dimension: r.dimension, status: r.status, variant: r.variant, answer: r.answer || '', submitted_at: r.submitted_at || null,
    ask: PROOF_ASKS[r.dimension],
    offer: r.status === 'offer' ? r.offer_level : null,
    talk: r.status === 'talk' ? TALK_REASON_ME_AR[r.talk_reason] || null : null,
    level: r.status === 'confirmed' ? r.final_level : null,
    decided_at: r.status === 'confirmed' ? r.decided_at : null,
    objecting, can_object: r.status === 'confirmed' && !r.objected_at,
  };
}
/** ما يراه القارئ قبل حفظ قراءته: السؤال والإجابة والسلم. والمسودة قبل إرسالها لصاحبها وحده. لا نتيجة قياس ولا سبب ولا عينة. وبعدها يُضاف القرار */
export function proofForReader(r) {
  // ما يُحجب يظهر بعد حكم إنسان: قراءة محفوظة، أو حديث لمن لا دليل مكتوبًا له
  const read = !!r.read_at, judged = read || !!r.talk_at;
  return {
    id: r.id, dimension: r.dimension, status: r.status, variant: r.variant,
    ask: PROOF_ASKS[r.dimension]?.[r.variant] || PROOF_ASKS[r.dimension]?.own, answer: r.submitted_at ? r.answer || '' : '', submitted_at: r.submitted_at || null,
    rubric: PROOF_RUBRIC[r.dimension], read,
    ...(r.talk_reason === 'no_proof' ? { talk_reason: r.talk_reason } : {}),
    ...(judged ? {
      read_level: r.read_level || null, read_note: r.read_note || '', read_at: r.read_at || null,
      exam_level: r.exam_level, provisional_level: provisionalLevel(r.exam_level),
      talk_reason: r.talk_reason || null, talk_level: r.talk_level || null, talk_note: r.talk_note || '', talk_at: r.talk_at || null,
      final_level: r.final_level || null, offer_level: r.offer_level || null,
      objection: r.objection || null, objected_at: r.objected_at || null, objection_at: r.objection_at || null,
    } : {}),
  };
}
/** هل حُجبت نتيجة القياس عن قارئ محتمل: مبدئي ولم تُقرأ أدلته كلها بعد @param {any[]} rows */
export const examHidden = (rows) => (rows || []).some((r) => r.status !== 'confirmed' && !r.read_at);
/** إطار قُرئ وبقي لصاحبه إطار لم يُقرأ: ما آل إليه (ثبت، أو عُرض، أو حديث) يكشف نتيجة قياسه، فيُحجب حتى تُقرأ البقية.
 * الحديث بلا إجابة مكتوبة لا يكشف شيئًا فيبقى. admin: الاعتراض تحسمه الإدارة، فيبقى ظاهرًا لها
 * @param {any[]} rows @param {boolean} [admin] @returns {(r: any) => boolean} */
export function heldBack(rows, admin = false) {
  const unread = new Set((rows || []).filter((r) => r.status === 'submitted').map((r) => r.participant_id));
  return (r) => unread.has(r.participant_id) && !!r.read_at && !(admin && r.objected_at && !r.objection_at);
}
/** ما يراه القارئ من إطار محجوب: قراءته هو وحدها @param {any} r */
export function savedView(r) {
  const { id, dimension, variant, ask, answer, submitted_at, rubric, read, read_level, read_note, read_at } = proofForReader(r);
  return { id, dimension, variant, ask, answer, submitted_at, rubric, read, read_level, read_note, read_at, status: 'saved' };
}
/** ما ينتظر قارئًا: قراءة، أو حديث، أو اعتراض @param {any} r */
export const proofWork = (r) => (r.status === 'submitted' ? 'read' : r.status === 'talk' ? 'talk' : r.objected_at && !r.objection_at ? 'objection' : null);
