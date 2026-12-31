// ════════════════════════════════════════════════════════════════
// قراءة إثبات المستوى: نصوصها ومنطقها بلا واجهة، لبوابة الخبير ولوحة الإدارة معًا (ProofReading.jsx)
// ════════════════════════════════════════════════════════════════
// القواعد نفسها في level-proof.js على الخادم، وهو الحكم. هنا ما يُعرض وما يُفحص قبل الإرسال.
import { PROOF_NOTE_MAX, PROOF_NOTE_MIN, proofWork, TALK_REASON_AR, talkNeedsNote } from '../../supabase/functions/leaders-api/level-proof.js';
import { countAr, LEVEL_AR } from '../../supabase/functions/leaders-api/labels.js';

export { PROOF_NOTE_MAX, PROOF_NOTE_MIN };
export const PROOF_LEVELS = Object.freeze(['beginner', 'intermediate', 'advanced']);

export const PROOF_AR = Object.freeze({
  title: 'إثبات المستوى',
  lead: 'اقرأ كل إجابة واختر الوصف الأقرب إليها. تظهر نتيجة قياسه بعد قراءة الأطر كلها.',
  after: 'تظهر نتيجة قياسه بعد قراءة الأطر كلها.',
  yours: 'ينتظر قراءتك',
  going: 'رحلته مستمرة ولا تتوقف على هذا.',
  initiative: 'مبادرته',
  ask: 'السؤال',
  answer: 'إجابته',
  caseNote: 'أجاب عن موقف مشترك، لا عن مبادرته.',
  pick: 'أي وصف ينطبق على إجابته؟',
  pickTalk: 'أي وصف ينطبق على ما سمعته؟',
  pickFinal: 'المستوى بعد مراجعتك',
  note: 'ملاحظة (اختيارية)',
  noteMust: `ما الذي دلّك على هذا المستوى؟ (${PROOF_NOTE_MIN} أحرف على الأقل)`,
  notePrivate: 'لا يراها المشارك.',
  blind: 'لم أطّلع على نتيجة قياسه',
  blindWhy: 'القراءة لا تصح لمن رأى النتيجة. إن رأيتها فاتركها لغيرك.',
  save: 'احفظ القراءة',
  saveTalk: 'احفظ نتيجة الحديث',
  saveFinal: 'احسم الاعتراض',
  busy: 'لحظة…',
  reload: 'حدّث',
  failed: 'تعذّر الحفظ. ما كتبته باقٍ، فأعد المحاولة.',
  loadFailed: 'تعذّر التحميل.',
  retry: 'أعد المحاولة',
  missing: 'اختر الوصف أولًا.',
  missingBlind: 'أكّد أولًا أنك لم تطّلع على نتيجة قياسه.',
  missingNote: `اكتب ما دلّك على هذا المستوى (${PROOF_NOTE_MIN} أحرف على الأقل).`,
  waiting: 'لم يجب بعد',
  waitingWhy: 'تصل إجابته هنا حين يرسلها.',
  read: 'قراءتك المحفوظة',
  readBy: 'قراءة',
  exam: 'مستوى القياس',
  start: 'بدأ رحلته بمستوى',
  talkLevel: 'بعد الحديث',
  saved: 'حُفظت قراءتك. تظهر نتيجته حين تقرأ بقية الأطر.',
  offer: (level) => `عُرض عليه مستوى ${level}، وينتظر رده.`,
  done: (level) => `ثبت مستواه: ${level}`,
  talkTitle: 'حديث قصير معه',
  talkWhy: 'سببه',
  talkAsk: 'اسأله',
  startTalk: 'ابدأ حديثًا بلا إجابة مكتوبة',
  startTalkWhy: 'يُغلق السؤال المكتوب لهذا الإطار، ويثبت مستواه من حديث قصير. لا رجوع عنه.',
  startTalkYes: 'ابدأ الحديث',
  no: 'تراجع',
  objection: 'اعتراضه',
  objectionAdmin: 'اعترض على مستواه، وتحسم الإدارة اعتراضه.',
  objectionRule: 'يحسم الاعتراض من لم يقرأ الإجابة ولم يقرر.',
  objectionDone: 'حُسم اعتراضه.',
  nothing: 'لا شيء ينتظرك هنا الآن.',
});

/** ما ينتظر القارئ في صف: حديث أو قراءة. لعنوان الصف وشارته */
export const PROOF_WORK_AR = Object.freeze({ read: 'قراءة', talk: 'حديث', objection: 'اعتراض', waiting_offer: 'ينتظر رده', waiting_answer: 'لم يجب بعد' });
export const PROOF_WORK_TONE = Object.freeze({ read: 'warn', talk: 'warn', objection: 'bad', waiting_offer: '', waiting_answer: '' });
export const proofPeopleAr = (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');

export const levelAr = (l) => LEVEL_AR[l] || '';
export const talkReasonAr = (r) => TALK_REASON_AR[r] || '';

/** ما يُعرض في بطاقة الإطار: read نموذج القراءة، وtalk نموذج الحديث، وobjection حسم الاعتراض، وoffer انتظار رد، وsaved قُرئ وبقية الأطر لم تُقرأ، وopen لم يجب، وdone ثبت */
export function proofStep(d) {
  const work = proofWork({ ...d, objected_at: d.objected_at || null, objection_at: d.objection_at || null });
  if (work) return work;
  return d.status === 'saved' ? 'saved' : d.status === 'offer' ? 'offer' : d.status === 'confirmed' ? 'done' : 'open';
}

/** ما يمنع الحفظ، أو null. kind: read أو talk أو objection */
export function proofBlock({ kind, level, note = '', from = null, reason = null, needBlind = false, blind = false }) {
  if (kind === 'read' && needBlind && !blind) return PROOF_AR.missingBlind;
  if (!level) return PROOF_AR.missing;
  if (noteMust(kind, from, level, reason) && note.trim().length < PROOF_NOTE_MIN) return PROOF_AR.missingNote;
  return null;
}
/** الملاحظة إلزامية: في حسم الاعتراض دائمًا، وفي حديث بلا إجابة مكتوبة، وفي الحديث حين يثبت احترافيًا أو دون ما بدأ به */
export const noteMust = (kind, from, level, reason = null) => kind === 'objection' || (kind === 'talk' && !!level && (reason === 'no_proof' || talkNeedsNote(from, level)));

/** سطور النتيجة بعد القراءة: [عنوان، قيمة]. لا سطر قبلها، فالخادم لا يرسل شيئًا منها */
export function proofFacts(d) {
  const out = [];
  if (d.read_level) out.push([PROOF_AR.readBy, levelAr(d.read_level)]);
  if (d.exam_level) out.push([PROOF_AR.exam, levelAr(d.exam_level)]);
  if (d.provisional_level && d.provisional_level !== d.exam_level) out.push([PROOF_AR.start, levelAr(d.provisional_level)]);
  if (d.talk_level) out.push([PROOF_AR.talkLevel, levelAr(d.talk_level)]);
  return out;
}

// ── إطار واحد ظاهر في الشاشة، وحال كل إطار بجوار اسمه: للإدارة وللخبير على الهاتف ──
/** حال الإطار في تبويبه. ما ينتظر قراءة لا يحتاج كلمة */
export const STEP_AR = Object.freeze({ open: PROOF_AR.waiting, saved: 'قُرئت', talk: 'حديث', offer: 'ينتظر رده', objection: 'اعتراض', done: 'ثبت' });
/** أول إطار ينتظر فعلًا: قراءة ثم حديث أو اعتراض. except: ما هو مفتوح الآن، وafter: ما يفعله هذا الدور بعد القراءة (الاعتراض للإدارة وحدها) */
export function nextDim(dims, except = null, after = ['talk', 'objection']) {
  const left = (dims || []).filter((d) => d.dimension !== except);
  return left.find((d) => proofStep(d) === 'read') || left.find((d) => after.includes(proofStep(d))) || null;
}
/** الإطار الذي تُفتح عليه القراءة: ما فُتح السطر لأجله في قائمته، وإلا أول ما ينتظر فعلًا، وإلا الأول */
const STEP_OF = { waiting_offer: 'offer', waiting_answer: 'open' };
export const firstDim = (dims, want = null, after = undefined) => (dims || []).find((d) => want && proofStep(d) === (STEP_OF[want] || want)) || nextDim(dims, null, after) || dims?.[0] || null;
