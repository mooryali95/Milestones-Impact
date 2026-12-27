// ════════════════════════════════════════════════════════════════
// «التوجيه والإرشاد»: يجيب مما نعرفه قبل أي نموذج، المرحلة 2: الحقائق الحية (تصور 2026-11-30، قرار المالك)
// ════════════════════════════════════════════════════════════════
// نقي بلا قاعدة ولا Deno. أربع نيات جوابها في بيانات المشارك نفسها لا في نص مخزّن: خطوته التالية، ومواعيد مرحلته، وما بقي
// من أسئلته، وكيف يطلب استشارة. الجواب يُحسب في كل مرة من الرحلة (journeyFor ثم currentStages) والحد (left)، فلا يُخزن
// منه نص ولا يتقادم. الموجّه (routeQuestion) يسبقه دائمًا، وvalidateCases يمنع أن يلتقط البنك حالة يرفضها الموجّه.
// الصياغة محافظة عمدًا: سؤال قصير بصيغة المتكلم، فسؤال المفهوم («ما الخطوة التالية بعد البوابة في المنهجية؟») يبقى للكتاب.
import { normAr, quizLeak } from './guide.js';
import { attendanceHold, canDo, currentStages } from './journey-map.js';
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

// «مرحلة «البناء»»، وفي رحلة السبرنتات رقمه من عدده كما في رأس رحلته
const stageAr = (st) => (st.sprint ? `${st.sprint.unit} ${st.sprint.n} من ${st.sprint.of} ${quote(st.title_ar)}` : `مرحلة ${quote(st.title_ar)}`);

function nextText(journey) {
  const cur = currentStages(journey || []);
  if (!cur.stages.length) return NO_STAGE_AR;
  const held = attendanceHold(journey || []);
  const lines = cur.stages.map((st) => {
    // ما يستطيعه الآن وحده، بقاعدة زر رحلته نفسها. وحضور لم يُسجَّل يُقال لمن هو
    const open = countedItems(st.items).filter((i) => i.asks || canDo(i)).map((i) => i.title_ar).filter(Boolean);
    const head = `في ${stageAr(st)} أنجزت ${st.done || 0} من ${st.total || 0}`;
    if (st.status !== 'active') return st.sprint ? `${head}، وموعد الفتح في رحلتك.` : `${head}، وهي لم تُفتح لك بعد.`;
    if (!open.length && held?.stage === st) return `${head}، وبقي تسجيل حضورك، وهو على فريق البرنامج لا عليك.`;
    if (!open.length) return `${head}، ولم يبق ${st.sprint ? '' : 'فيها '}بند مطلوب منك الآن.`;
    return `${head}، وخطوتك التالية: ${quote(open[0])}${open.length > 1 ? `، ثم ${andAr(open.slice(1, 3).map(quote))}` : ''}.`;
  });
  return `${lines.join('\n')}\nتجد البنود كلها في رحلتك.`;
}

function datesText(journey) {
  const cur = currentStages(journey || []);
  if (!cur.stages.length) return NO_STAGE_AR;
  const lines = cur.stages.map((st) => (st.window?.from && st.window?.to
    ? `${stageAr(st)}: من ${dateAr(st.window.from)} إلى ${dateAr(st.window.to)}.`
    : `${stageAr(st)}: لا موعد محدد ${st.sprint ? '' : 'لها '}في دفعتك، فتسير ${st.sprint ? '' : 'فيها '}بوتيرتك.`));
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

// ════════════════════════════════════════════════════════════════
// المرحلة 3: بطاقات الإجابة المؤشرة إلى قسم في الكتاب (تصور 2026-11-30، قرار المالك)
// ════════════════════════════════════════════════════════════════
// البطاقة لا تحمل نص جواب: صيغ سؤال وكلمات لازمة ومرجع إلى قسم في باب، وسطر خلاصة اختياري يعتمده المدير. الجواب يُبنى
// وقت السؤال من القسم حيًا بعد filterHandbookMd بمستوى المشارك ونطاقه، فلا نسخة من الكتاب في أي جدول. لا يرى المشارك إلا
// المنشور، ولا يُنشر شيء آليًا. المطابقة تطبيع normAr وحده (clean أعلاه)، ثم تطابق تام مع صيغة أو عنوان، وإلا تداخل كلمات
// مشروط بالكلمات اللازمة كلها: «المعلم» لا يطابق «البوابة»، و«الدفعة» لا تطابق «الدفع».
export const CARD_HIGH = 0.8;
export const CARD_MARGIN = 0.1;
export const CARD_MID = 0.55;
export const CARD_SUMMARY_MAX = 300;
export const CARD_STATUS = ['draft', 'published', 'paused'];
export const CARD_STATUS_AR = { draft: 'مسودة', published: 'منشورة', paused: 'موقوفة' };
// كلمات لا تميّز سؤالًا عن آخر، فلا تدخل التداخل (بعد التطبيع)
const STOP = new Set(['ما', 'ماذا', 'هو', 'هي', 'هل', 'في', 'من', 'عن', 'الي', 'علي', 'كيف', 'لماذا', 'متي', 'اين', 'وش', 'ايش', 'شو', 'او', 'ام', 'ثم',
  'ان', 'انا', 'لي', 'به', 'بها', 'فيه', 'فيها', 'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'يعني', 'بين', 'مع', 'كل', 'اي', 'لا', 'نعم', 'قد', 'كان']);
const PREFIX = /^(و|ف)(?=..)/;
/** كلمات السؤال المميزة بعد التطبيع: بلا كلمات الربط، وبلا واو العطف وفائه في أول الكلمة */
export function cardTokens(text) {
  return [...new Set(clean(text).split(' ').filter(Boolean).map((w) => w.replace(PREFIX, '')).filter((w) => w.length > 1 && !STOP.has(w)))];
}
const dice = (a, b) => {
  if (!a.length || !b.length) return 0;
  const B2 = new Set(b);
  const shared = a.filter((w) => B2.has(w)).length;
  return (2 * shared) / (a.length + b.length);
};
/** الكلمات اللازمة كلها في السؤال، كل منها كلمة كاملة بعد التطبيع (لا جزء كلمة) */
export function hasMustTerms(text, terms = []) {
  const set = new Set(cardTokens(text));
  const raw = new Set(clean(text).split(' '));
  return (terms || []).every((t) => {
    const w = clean(t);
    if (!w) return true;
    if (w.includes(' ')) return ` ${clean(text)} `.includes(` ${w} `);
    return set.has(w.replace(PREFIX, '')) || raw.has(w);
  });
}
/** درجة البطاقة للسؤال من 0 إلى 1: 1 للتطابق التام مع صيغة أو العنوان، و0 إن غابت كلمة لازمة
 * @param {string} text @param {{ title_ar?: string, phrasings?: string[], must_terms?: string[] }} card */
export function cardScore(text, card) {
  const q = clean(text);
  if (!q) return 0;
  const forms = [card?.title_ar, ...(card?.phrasings || [])].map((s) => String(s || '')).filter((s) => s.trim());
  if (!hasMustTerms(text, card?.must_terms)) return 0;
  if (forms.some((f) => clean(f) === q)) return 1;
  const qt = cardTokens(text);
  return Math.max(0, ...forms.map((f) => dice(qt, cardTokens(f))));
}
/**
 * أفضل بطاقة للسؤال: answer إن بلغت 0.8 وتقدمت على التالية بـ 0.1، وsuggest إن كانت بين 0.55 و0.8 (أو بلغت 0.8 بلا فارق)
 * فيُسأل «هل تقصد...؟» بعنوانها وحده، وإلا null فيكمل السؤال مساره. لا تُقترح بطاقة دون 0.55
 * @param {string} text @param {{ id: any, title_ar: string, phrasings?: string[], must_terms?: string[] }[]} cards
 * @returns {{ kind: 'answer'|'suggest', card: any, score: number } | null}
 */
export function matchCard(text, cards = []) {
  const ranked = (cards || []).map((card) => ({ card, score: cardScore(text, card) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  if (!best || best.score < CARD_MID) return null;
  const next = second?.score || 0;
  // التطابق التام يجيب ما لم تطابق بطاقة أخرى تمامًا كذلك، وما دونه يحتاج الفارق
  const clear = best.score === 1 ? next < 1 : best.score - next >= CARD_MARGIN - 1e-9;
  if (best.score >= CARD_HIGH && clear) return { kind: 'answer', card: best.card, score: best.score };
  return { kind: 'suggest', card: best.card, score: best.score };
}
export const suggestText = (title) => `هل تقصد «${title}»؟`;
/** سطر المصدر تحت الجواب: الباب والقسم كما يراهما المشارك في كتابه */
export const cardSourceLine = (chapter, section) => `من كتابك: باب «${chapter}»${section ? `، قسم «${section}»` : ''}.`;

/**
 * جواب البطاقة من القسم الحي. section: نص القسم بعد ترشيحه بمستوى المشارك ونطاقه، فإن فرغ فلا جواب ويتحول السؤال.
 * الخلاصة تُعرض إن اعتُمدت على بصمة القسم نفسها (fresh) وحدها، وإلا تُخفى ويُجاب بالفقرة. quizLeak يحرس الجواب كله
 * @param {{ summary_ar?: string|null }} version @param {{ chapter: string, heading: string, section: string, fresh: boolean, quiz?: any[] }} o
 * @returns {{ text: string, sources: string[] } | null}
 */
export function cardAnswer(version, o) {
  const body = String(o?.section || '').replace(/^##\s+.*\n?/, '').trim();
  if (!body) return null;
  const summary = o.fresh && String(version?.summary_ar || '').trim() ? String(version.summary_ar).trim() : '';
  const text = [summary, body, cardSourceLine(o.chapter, o.heading)].filter(Boolean).join('\n\n');
  if (o.quiz?.length && quizLeak(text, o.quiz)) return null;
  return { text, sources: [o.heading ? `${o.chapter}: ${o.heading}` : o.chapter] };
}

/**
 * تحقق حقول البطاقة قبل الحفظ. لا يُقبل قسم يبدأ بـ @ (سؤال التأمل وما شابه)، والاختبار ليس قسمًا أصلًا
 * @param {any} b @returns {{ error: string } | { card: { title_ar: string, phrasings: string[], must_terms: string[], module_id: string|null, section: string|null, summary_ar: string|null } }}
 */
export function checkCard(b) {
  const list = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split('\n')).map((s) => String(s).replace(/\s+/g, ' ').trim()).filter(Boolean))];
  const title = String(b?.title_ar ?? '').replace(/\s+/g, ' ').trim();
  const phrasings = list(b?.phrasings);
  const must = list(b?.must_terms);
  const section = b?.section ? String(b.section).trim() : null;
  const summary = String(b?.summary_ar ?? '').trim() || null;
  if (title.length < 4 || title.length > 140) return { error: 'العنوان بين 4 و140 حرفًا' };
  if (phrasings.length > 40 || phrasings.some((p) => p.length > 300)) return { error: 'الصيغ حتى 40، وكل صيغة حتى 300 حرف' };
  if (must.length > 8 || must.some((t) => t.length > 40)) return { error: 'الكلمات اللازمة حتى 8، وكل منها حتى 40 حرفًا' };
  if (section && (section.startsWith('@') || section.length > 200)) return { error: 'القسم يُختار من أقسام الباب' };
  if (summary && summary.length > CARD_SUMMARY_MAX) return { error: `سطر الخلاصة حتى ${CARD_SUMMARY_MAX} حرف` };
  return { card: { title_ar: title, phrasings, must_terms: must, module_id: b?.module_id ? String(b.module_id) : null, section, summary_ar: summary } };
}
/** شروط النشر فوق الحفظ: مرجع قائم، وخلاصة قصيرة إن وُجدت، وصيغة واحدة على الأقل */
export function publishProblem(card, sectionExists) {
  if (!card?.module_id || !card?.section) return 'اختر الباب والقسم قبل النشر';
  if (!sectionExists) return 'مرجع مفقود: القسم غير موجود في الباب الآن';
  if (!(card.phrasings || []).length) return 'أضف صيغة سؤال واحدة على الأقل';
  if (card.summary_ar && card.summary_ar.length > CARD_SUMMARY_MAX) return `سطر الخلاصة حتى ${CARD_SUMMARY_MAX} حرف`;
  return null;
}
/** بذرة المسودات من حالات «يجيب» في التقييم: السؤال صيغة وعنوان، والإجابة المرجعية اقتراح خلاصة لا جواب منشور */
export function seedDrafts(cases = [], existingSeeds = []) {
  const have = new Set(existingSeeds);
  return (cases || []).filter((c) => c?.kind === 'answer' && c.id && !have.has(c.id) && String(c.question || '').trim()).map((c) => ({
    seed: c.id, title_ar: String(c.question).replace(/\s+/g, ' ').trim().slice(0, 140), phrasings: [String(c.question).trim()], must_terms: [],
    dimension: c.dimension || null, chapter_key: c.chapter_key || null, summary_ar: String(c.reference_ar || '').trim() || null,
  }));
}

// ── المرحلة 5: «أسئلة بلا إجابة» مجمّعة بلا هوية، وتوفير الإجابات المحلية ──
export const UNANSWERED_MIN = 3;
/** مفتاح التجميع: كلمات السؤال المميزة مرتبة، فلا يفرّق ترتيب الكلمات ولا الهمزات ولا كلمات الربط بين سؤالين */
export const questionKey = (text) => cardTokens(text).sort().join(' ');
/**
 * rows: صفوف المحادثة (المحذوفة بطلب صاحبها مستبعدة قبلها) مرتبة بالمشارك ثم الوقت (participant_id, role, body, verdict). السؤال بلا إجابة صف المشارك الذي تلاه رد
 * «لا يتأكد» (نزول لائق أو نموذج). يُجمَّع بالمفتاح ويُعدّ المشاركون المختلفون لا مرات السؤال، فلا يظهر إلا ما سأله
 * min مشاركين فأكثر. الناتج نص مطبّع (الأكثر تكرارًا في المجموعة) وعدد، بلا معرّف ولا وقت ولا باب يدل على أحد.
 */
export function unansweredGroups(rows = [], min = UNANSWERED_MIN) {
  const groups = new Map();
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i], q = rows[i - 1];
    if (r.role !== 'assistant' || r.verdict !== 'unsure' || q.role !== 'user' || q.participant_id !== r.participant_id) continue;
    const key = questionKey(q.body);
    if (!key) continue;
    const g = groups.get(key) || { people: new Set(), forms: new Map() };
    g.people.add(q.participant_id);
    const form = clean(q.body);
    if (!g.forms.has(form)) g.forms.set(form, new Set());
    g.forms.get(form).add(q.participant_id);
    groups.set(key, g);
  }
  // الصياغة المعروضة لا تأتي من شخص واحد: الأكثر شيوعًا بين المشاركين المختلفين إن قالها اثنان فأكثر، وإلا الصيغة المطبّعة
  const wording = (key, g) => {
    const [form, who] = [...g.forms.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0];
    return who.size >= 2 ? form : key;
  };
  return [...groups.entries()].filter(([, g]) => g.people.size >= min)
    .map(([key, g]) => ({ text: wording(key, g), count: g.people.size }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
}
/** التوفير: كل جواب محلي يغني عن استدعاء النموذج والتحقق، فيُقدَّر بعدد الإجابات المحلية في متوسط كلفة رد النموذج الفعلية */
export function localSavings(rows = []) {
  const local = rows.filter((r) => r.role === 'assistant' && r.source === 'local').length;
  const paid = rows.filter((r) => r.role === 'assistant' && r.source === 'model' && Number(r.cost_micros) > 0);
  const avg = paid.length ? paid.reduce((s, r) => s + Number(r.cost_micros), 0) / paid.length : 0;
  return { local, model: paid.length, avg_micros: Math.round(avg), saved_micros: Math.round(local * avg) };
}
