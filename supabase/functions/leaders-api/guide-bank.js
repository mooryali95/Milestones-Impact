// ════════════════════════════════════════════════════════════════
// «التوجيه والإرشاد»: يجيب مما نعرفه قبل أي نموذج، المرحلة 2: الحقائق الحية (تصور 2026-11-30، قرار المالك)
// ════════════════════════════════════════════════════════════════
// نقي بلا قاعدة ولا Deno. أربع نيات جوابها في بيانات المشارك نفسها لا في نص مخزّن: خطوته التالية، ومواعيد مرحلته، وما بقي
// من أسئلته، وكيف يطلب استشارة. الجواب يُحسب في كل مرة من الرحلة (journeyFor ثم currentStages) والحد (left)، فلا يُخزن
// منه نص ولا يتقادم. الموجّه (routeQuestion) يسبقه دائمًا، وvalidateCases يمنع أن يلتقط البنك حالة يرفضها الموجّه.
// الصياغة محافظة عمدًا: سؤال قصير بصيغة المتكلم، فسؤال المفهوم («ما الخطوة التالية بعد البوابة في المنهجية؟») يبقى للكتاب.
import { normAr, quizLeak } from './guide.js';
import { currentStages } from './journey-map.js';
import { dateAr } from './capstone.js';
import { countedItems } from './optional.js';

// أطول سؤال يُجاب محليًا بالكلمات: ما زاد عليه فيه تفاصيل حالة تستحق الكتاب أو النموذج
export const LOCAL_MAX_WORDS = 9;
const B = '(?:^|\\s)';
// النص مطبّع (normAr) ومنزوع الترقيم قبل المطابقة، فالأنماط بلا همزات ولا تاء مربوطة
const INTENTS = [
  { intent: 'quota', re: new RegExp(`${B}كم\\s+(سؤال\\s+)?(بقي|باقي|تبقي|يتبقي|متبقي|بقا|ظل|اقدر|يحق|مسموح)|${B}(حد|عدد)\\s+اسئلتي|${B}اسئلتي\\s+(الباقيه|المتبقيه|المتبقي)|${B}كم\\s+مره\\s+اقدر\\s+اسال`) },
  { intent: 'dates', re: new RegExp(`${B}(متي|موعد|مواعيد|تاريخ)\\s+(\\S+\\s+)?(مرحلتي|المرحله\\s+الحاليه|مرحلتي\\s+الحاليه)|${B}متي\\s+(تبدا|تنتهي|ينتهي|يبدا|يخلص|تخلص)\\s+(مرحلتي|المرحله)|${B}كم\\s+(باقي|بقي)\\s+علي\\s+(نهايه\\s+)?(مرحلتي|المرحله)`) },
  { intent: 'next', re: new RegExp(`${B}(خطوتي|مهمتي)\\s+(التاليه|القادمه|الجايه)|${B}(ما|وش|ايش|شو|ماذا)\\s+(هي\\s+)?(الخطوه\\s+)?(التاليه|القادمه)\\s+(لي|علي)|${B}(ماذا|وش|ايش|شو)\\s+(افعل|اسوي|اعمل)\\s+(الان|الحين|بعد\\s+كذا|الحين\\s+بالضبط)$|${B}(ما|وش|ايش)\\s+(المطلوب|المفروض)\\s+(مني|علي)\\s*(الان|الحين)?$`) },
  { intent: 'consult', re: new RegExp(`${B}(كيف|وين|اين|ابي|ابغي|اريد|ودي)\\s+(اطلب|احجز|ارسل|اقدم)?\\s*(طلب\\s+)?(استشاره|خبير|مستشار)|${B}كيف\\s+(اتواصل|اكلم|اسال)\\s+(مع\\s+)?(خبير|مستشار|الخبير|المستشار)`) },
];
export const LOCAL_INTENTS = INTENTS.map((x) => x.intent);
const clean = (s) => normAr(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/** النية المحلية للسؤال أو null. لا يُستدعى إلا بعد الموجّه
 * @param {string} text @returns {'quota'|'dates'|'next'|'consult'|null} */
export function localIntent(text) {
  const t = clean(text);
  if (!t || t.split(' ').length > LOCAL_MAX_WORDS) return null;
  for (const x of INTENTS) if (x.re.test(t)) return /** @type {any} */ (x.intent);
  return null;
}

// زر الاستشارة كما يسميه المشارك في لوحة التوجيه (GuidancePanel consultTitle)
export const CONSULT_AR = 'اضغط «اطلب استشارة» في التوجيه والإرشاد، واكتب سؤالك وما يخص عملك فيه، فيصل إلى خبير ليجيبك. والإرسال بيدك، فلا يصل شيء من محادثتك هنا إلا ما تكتبه في الطلب.';
const NO_STAGE_AR = 'لا مرحلة جارية لك الآن. افتح رحلتك لترى ما يُفتح لك بعد.';
const quote = (s) => `«${s}»`;
const andAr = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join('، ')} و${list.at(-1)}`);
const nAr = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);

function nextText(journey) {
  const cur = currentStages(journey || []);
  if (!cur.stages.length) return NO_STAGE_AR;
  const lines = cur.stages.map((st) => {
    const open = countedItems(st.items).filter((i) => i.status !== 'done' && !i.waits).map((i) => i.title_ar).filter(Boolean);
    const head = `في مرحلة ${quote(st.title_ar)} أنجزت ${st.done || 0} من ${st.total || 0}`;
    if (st.status !== 'active') return `${head}، وهي لم تُفتح لك بعد.`;
    if (!open.length) return `${head}، ولم يبق فيها بند مطلوب منك الآن.`;
    return `${head}، وخطوتك التالية: ${quote(open[0])}${open.length > 1 ? `، ثم ${andAr(open.slice(1, 3).map(quote))}` : ''}.`;
  });
  return `${lines.join('\n')}\nتجد البنود كلها في رحلتك.`;
}

function datesText(journey) {
  const cur = currentStages(journey || []);
  if (!cur.stages.length) return NO_STAGE_AR;
  const lines = cur.stages.map((st) => (st.window?.from && st.window?.to
    ? `مرحلة ${quote(st.title_ar)}: من ${dateAr(st.window.from)} إلى ${dateAr(st.window.to)}.`
    : `مرحلة ${quote(st.title_ar)}: لا موعد محدد لها في دفعتك، فتسير فيها بوتيرتك.`));
  return `${lines.join('\n')}\nالمواعيد من جدول دفعتك كما تراه في رحلتك.`;
}

function quotaText(left, limits) {
  const day = Math.max(0, Number(left?.day) || 0);
  const month = Math.max(0, Number(left?.month) || 0);
  const q = (n) => (n === 0 ? 'لا أسئلة' : nAr(n, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا'));
  const lim = day && limits?.day ? ` من ${limits.day} في اليوم` : '';
  return `بقي لك اليوم ${q(day)}${lim}، وفي هذا الشهر ${q(month)}. وأسئلة رحلتك ومواعيدك مثل هذا السؤال لا تُحسب منها.`;
}

/**
 * جواب النية من بيانات المشارك الحية. quizLeak يحرس كل جواب محلي كما يحرس رد النموذج: ما يكشف إجابة اختبار لا يُرسل
 * @param {string|null} intent
 * @param {{ journey?: any[], left?: { day: number, month: number }, limits?: { day: number, month: number } | null, quiz?: any[] }} facts
 * @returns {{ intent: string, text: string } | null}
 */
export function localAnswer(intent, facts = {}) {
  if (!intent) return null;
  const text = intent === 'next' ? nextText(facts.journey)
    : intent === 'dates' ? datesText(facts.journey)
    : intent === 'quota' ? quotaText(facts.left, facts.limits)
    : intent === 'consult' ? CONSULT_AR : null;
  if (!text) return null;
  if (facts.quiz?.length && quizLeak(text, facts.quiz)) return null;
  return { intent, text };
}

// بيانات ثابتة يُقيَّم بها «يجيب محليًا» بلا مشارك ولا نموذج (guide-eval): مرحلة جارية لها نافذة وبندان مفتوحان، وحد معروف.
// التقييم يتحقق من أن النية التُقطت وأن الجواب يحمل ما يُنتظر، والمجاني منه يعمل في CI مع كل طلب
export const EVAL_FACTS = Object.freeze({
  journey: [
    { key: 's1', title_ar: 'التهيئة', status: 'done', done: 2, total: 2, items: [] },
    { key: 's2', title_ar: 'التشخيص', status: 'active', done: 1, total: 3, window: { from: '2026-12-01', to: '2026-12-20' },
      items: [{ title_ar: 'القياس المبدئي', status: 'done' }, { title_ar: 'قراءة الباب الأول', status: 'pending' }, { title_ar: 'تحديد المبادرة', status: 'pending' }] },
    { key: 's3', title_ar: 'البناء', status: 'locked', done: 0, total: 2, items: [] },
  ],
  left: { day: 3, month: 20 },
  limits: { day: 5, month: 40 },
});
