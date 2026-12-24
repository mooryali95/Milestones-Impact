// ════════════════════════════════════════════════════════════════
// المستوى المبدئي والمثبت في شاشات المشارك: دوال صرفة ونصوصها (تصور إثبات المستوى 2026-12-24، المرحلة أ2)
// ════════════════════════════════════════════════════════════════
// opened: فُتحت رحلته بمستوى معتمد أو مبدئي، ومنه كل بوابة. وapproved: مستوياته مثبتة، ومنه كل ما يقول «معتمد».
// رد أقدم بلا opened يُقرأ من approved كما كان، فلا تُقفل رحلة مفتوحة.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { feminine, fmtDate, riyadhDay } from './journey-copy.js';

/** @param {any} profile me.profile */
export const openedOf = (profile) => !!(profile?.opened ?? profile?.approved);
/** فُتحت رحلته ولم يثبت مستواه بعد @param {any} profile */
export const provisionalOf = (profile) => openedOf(profile) && !profile?.approved;
/** هل يفتح تسليم القياس الرحلة بمستوى مبدئي؟ me.level_opening من الخادم قبل الفتح، وبلا قيمة: الاعتماد أولًا كما كان @param {any} me */
export const opensProvisional = (me) => me?.level_opening === 'provisional' || provisionalOf(me?.profile);

/** أول سبرنت في رحلته: «السبرنت الأول» باسم الوحدة كما سمّاها البرنامج، أو null لرحلة بلا سبرنتات @param {any[]} journey */
export function firstSprintAr(journey) {
  const unit = (journey || []).find((s) => s?.sprint)?.sprint.unit;
  return unit ? `ال${unit} ${feminine(unit) ? 'الأولى' : 'الأول'}` : null;
}
/** السطر الواحد بجانب شارة «مبدئي» @param {any[]} journey */
export const provesAr = (journey) => {
  const first = firstSprintAr(journey);
  return first ? `يثبت مستواك من عملك في نهاية ${first}` : 'يثبت مستواك من عملك في مبادرتك';
};

const openCount = (proof) => (proof?.dims || []).filter((d) => d.status === 'open').length;
const past = (iso, now) => !!iso && new Date(iso).getTime() < new Date(now).getTime();
/** بطاقة إثبات المستوى في الرحلة، أو null حين لا شيء عليه الآن (لم تُفتح أسئلته، أو أرسلها، أو ثبت مستواه)
 * @param {any} proof me.level_proof @param {Date|number} [now]
 * @returns {{ state: 'open'|'offer'|'talk', title: string, text: string, button: string }|null} */
export function proofCard(proof, now = new Date()) {
  if (proof?.state === 'open') {
    const n = openCount(proof) || 3;
    return {
      state: 'open', title: 'أثبت مستواك من عملك', button: 'أجب عن الأسئلة',
      text: `${countAr(n, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')} عن مبادرتك أنت. ${proof.due_at && !past(proof.due_at, now) ? `أرسل إجابتك قبل ${fmtDate(riyadhDay(proof.due_at), new Date(now))}، ورحلتك مستمرة.` : 'ما زال الإرسال متاحًا، ورحلتك مستمرة.'}`,
    };
  }
  if (proof?.state === 'offer') return { state: 'offer', title: 'إجابتك أعلى من نتيجة قياسك', text: 'نعرض عليك مستوى أعلى، والقرار لك.', button: 'اختر مستواك' };
  if (proof?.state === 'talk') return { state: 'talk', title: 'بقي حديث قصير ليثبت مستواك', text: 'نتواصل معك لتحديد موعده، ورحلتك مستمرة.', button: 'اعرف السبب' };
  return null;
}
/** هل يسبق إثبات المستوى خطوته التالية في الشريط؟ بعد أن ينهي سبرنته الأول، وما دامت المهلة قائمة. وبعدها تتقدم رحلته ويبقى متاحًا في بطاقته
 * @param {any} proof @param {any} next خطوته التالية { stage, item } @param {any[]} journey @param {Date|number} [now] */
export function proofLeads(proof, next, journey, now = new Date()) {
  const card = proofCard(proof, now);
  if (!card || card.state === 'talk') return false;
  if (!next) return true;
  if (card.state === 'open' && past(proof.due_at, now)) return false;
  const first = (journey || []).find((s) => s?.sprint);
  return !(first && next.stage?.key === first.key);
}

// ── شاشة الأسئلة ──
/** ما يُكتب عنه الآن: الأطر المفتوحة بإجاباتها كما حفظها الخادم @param {any[]} dims @returns {Record<string, { variant: string, answer: string }>} */
export const answersOf = (dims) => Object.fromEntries((dims || []).filter((d) => d.status === 'open').map((d) => [d.dimension, { variant: d.variant === 'case' ? 'case' : 'own', answer: d.answer || '' }]));
/** هل تقبل الأسئلة إجابة الآن؟ العرض يسبق في الحالة، والمهلة لا تُحسب إلا لأسئلة فُتحت @param {any} proof */
export const canAnswer = (proof) => openCount(proof) > 0 && (proof.state === 'open' || !!proof.due_at);
// المقارنة بلا أطراف الفراغ: الخادم يقصها عند الحفظ
const bare = (a) => JSON.stringify(Object.keys(a || {}).sort().map((d) => [d, a[d].variant, String(a[d].answer || '').trim()]));
/** ما كُتب هنا فوق المحفوظ، للأسئلة التي ما زالت مفتوحة وحدها. null حين لا فرق @param {Record<string, any>} mine @param {Record<string, any>} saved */
export function keepAnswers(mine, saved) {
  const out = Object.fromEntries(Object.keys(saved).map((d) => [d, { ...saved[d], ...(mine?.[d] || {}) }]));
  return bare(out) === bare(saved) ? null : out;
}
/** نسخة كُتبت هنا ولم يؤكد الخادم حفظها: تعود إن بقي المحفوظ كما كان حين كُتبت، فلا تغلب ما كُتب بعدها من جهاز آخر
 * @param {any} backup { base, answers } @param {Record<string, any>} saved */
export const restoreAnswers = (backup, saved) => (backup?.answers && bare(backup.base) === bare(saved) ? keepAnswers(backup.answers, saved) : null);
