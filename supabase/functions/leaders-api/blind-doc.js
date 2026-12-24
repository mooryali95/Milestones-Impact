// ════════════════════════════════════════════════════════════════
// الوثيقة كما يقرؤها المراجع المستقل (محكّم اللجنة، والرأي الثاني): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// المصدر الواحد للخادم (panel-judge.ts، capstone-second.ts، file.ts) وللواجهة (blindDoc في CapstoneReview.jsx). الخادم هو المرجع:
// ما يخص تقييم غيره لا يصل المستقل في وثيقة ولا في ملفها، والواجهة تعيد التطبيق نفسه قبل الرسم.
import { CLOSING_CHAPTERS, norm, STATUS_TITLES } from './capstone.js';
import { blindNo } from './blind-name.js';
import { BEGINNER_CHAPTER_TITLES, BLIND_AR, LEVEL_HIDDEN_AR } from './labels.js';

// أجزاء الوثيقة التي تحمل تقييم غيره أو قراره. الجديد منها يُضاف هنا وحده
export const REVIEW_PARTS = Object.freeze(['review', 'ai', 'ai_review', 'sponsor', 'second', 'panel', 'self', 'self_scores', 'compare', 'assessments']);
// حالتان تقولان قرار المراجع: تُقرآن «قُدّمت» عند المستقل. المعتمدة من لقطتها المنشورة فتبقى حالتها
const DECIDED = Object.freeze(['accepted', 'returned', 'resubmitting']);
/** حالة الوثيقة عند المستقل، لصف القائمة كما للوثيقة @param {any} status */
export const blindStatus = (status) => (DECIDED.includes(status) ? 'submitted' : status);

/** تسليم نموذج أو بطاقة عند المستقل: المحتوى ووقت التسليم، بلا نتيجة المراجعة ولا نصها
 * @template {Record<string, any>} T @param {T} s @returns {T} */
export const blindSubmission = (s) => ({ ...s, status: ['reviewed', 'returned'].includes(s.status) ? 'submitted' : s.status, rating: null, feedback_ar: null, reviewed_at: null, reviewed_by: null });

/** محتوى تسليم عند المستقل (submissionForScope): الإجابات بأسئلتها، بلا ملاحظة الإعادة السابقة ولا سلسلة الملاحظات
 * @param {any} s @returns {any} */
export const blindContent = (s) => { if (!s) return s; const out = { ...s }; for (const k of ['prev', 'thread', 'threads_ready']) delete out[k]; return out; };

/** @param {any} doc @returns {any} */
export function blindReviewDoc(doc) {
  if (!doc) return doc;
  const out = { ...doc, decisions: [] };
  // review وai وai_review تبقى null صريحة (العارض يقرؤها)، وما سواها يُسقط إن وُجد
  for (const k of REVIEW_PARTS) if (k in out) out[k] = null;
  out.review = null; out.ai = null; out.ai_review = null;
  if (out.meta && DECIDED.includes(out.meta.status)) out.meta = { ...out.meta, status: blindStatus(out.meta.status), status_title: /** @type {Record<string, string>} */ (STATUS_TITLES).submitted };
  return out;
}

// ── القارئ قبل أن يحفظ قراءة دليل المستوى (level-proof.js): لا مستوى ولا مسار ولا نتيجة قياس، ولو بالإشارة ──
// شكل النسخة المؤسسية وملف التعريف وتلميح ضم الفصول مشتقة من المستوى، فتُسقط معه، وتُرسم الوثيقة بشكلها الافتراضي
/** @param {any} doc @returns {any} */
export function hideDocLevels(doc) {
  if (!doc) return doc;
  const out = { ...doc, review_levels: null, meta: { ...(doc.meta || {}), track_key: null, track: null, profile: null, priority: null, doc_form: null, level_hidden: true } };
  if (out.review) out.review = { ...out.review, priority: null };
  if (out.issued?.meta) out.issued = { ...out.issued, meta: { ...out.issued.meta, doc_form: null } };
  // وأعلام الفصل الختامي وعناوين فصول بعينها تُكتب للتأسيسي وحده، فتصير واحدة للجميع
  out.sections = (doc.sections || []).map((/** @type {any} */ s) => {
    if (!s) return s;
    const { level: _l, joins: _j, closing: _c, later: _t, deferred: _d, opens_at: _o, ...rest } = s;
    const title = /** @type {Record<string, string>} */ (BEGINNER_CHAPTER_TITLES)[s.key];
    if (title) rest.title = title;
    return CLOSING_CHAPTERS.includes(s.key) ? { ...rest, optional: false, closing: true } : rest;
  });
  return out;
}
/** الختامي عنده: مكوّن القياس النهائي يحمل نسب القبلي والبعدي وسببها، فيُحجب في الحي وفي لقطته @param {any} final @returns {any} */
export function hideFinalExam(final) {
  if (!final) return final;
  const view = (/** @type {any} */ x) => (Array.isArray(x?.components)
    ? { ...x, components: x.components.map((/** @type {any} */ c) => (c?.key === 'post' ? { ...c, value: null, auto: null, reason: LEVEL_HIDDEN_AR } : c)) } : x);
  const rec = final.record;
  return { ...final, live: view(final.live), ...(rec ? { record: rec.snapshot ? { ...rec, snapshot: view(rec.snapshot) } : rec } : {}), level_hidden: true };
}

// ── الحكم على العمل لا على صاحبه (قرار المالك): محكّم اللجنة والرأي الثاني ──
// فوق ما سبق: لا اسم ولا جهة ولا شعار ولا بريد، ولا أسماء الفريق في أعمدة المالك والمسؤوليات، ولا رقم نسخة ولا حالة اعتماد
// ولا وزن من قياس صاحبه. نص المشارك الحر يبقى كما كتبه (حد معلوم: قد يذكر فيه نفسه أو جهته)
/** حقول تعرّف بالجهة والأشخاص في بطاقة المبادرة: لا تصل من يحكم على العمل ولا الرأي الآلي (capstone-ai.js) */
export const IDENTITY_FIELDS = Object.freeze({ 'initiative-charter': Object.freeze(['host', 'sponsor', 'sponsor_email']) });
/** ما يبقى من بيانات الوثيقة: قائمة سماح، فالحقل الجديد محجوب حتى يُضاف هنا */
const META_KEEP = Object.freeze(['generated_at', 'submitted_at', 'track_key', 'doc_form', 'app_url', 'profile', 'scope', 'scope_title', 'context', 'initiative', 'start', 'end', 'readiness', 'cohort']);
/** أجزاء الوثيقة التي تصل من يحكم على العمل: قائمة سماح كذلك (بلا لقطة الإصدار issued ولا المتابعة ولا خيارات الرمز) */
const DOC_KEEP = Object.freeze(['summary', 'sections', 'cost', 'checks', 'rubric', 'review_levels']);
const OWNER_COLUMN = /^(المالك|المسؤول|المسوول|المحاسب|المستشار|المطلع|صاحب|العضو|الاسم|[RACI]$)/;
// كلمات الدور والإدارة تبقى (المحكّم يقيّم وضوح المسؤوليات)، وما سواها في العمود يُعدّ اسمًا: الفشل مغلق، فالكلمة المجهولة بعد كلمة
// دور («المهندس العتيبي») اسم ولو بدأت بأل
const words = (/** @type {string} */ s) => new Set(s.split(/\s+/).filter(Boolean).map((w) => norm(w)));
const ROLE = words(`مدير مديره مديري مدراء اداره ادارات قسم اقسام فريق فرق لجنه لجان مجلس مكتب وحده وحدات مركز مسؤول مسؤوله مسؤولو منسق منسقه مشرف مشرفه قايد قايده قائد قائده محلل محلله مهندس مهندسه
مطور مطوره مصمم مصممه مورد موردون مقاول مقاولون استشاري استشاريه مستشار مستشاره راعي ممثل ممثلو رييس رئيس رئيسه نايب نائب نائبه مساعد مساعده وكيل مالك مالكه صاحب جهه جهات شركه شركاء شريك عميد اخصائي اخصائيه اخصايي اخصاييه خبير خبيره خبراء
مراجع مراجعه مدقق مدققه محاسب محاسبه موظف موظفه موظفو موظفون ضابط طبيب طبيبه اطباء ممرض ممرضه ممرضات ممرضون مدرب مدربه مدربون مُعلّم مَعلم مَعلمه معلمون معلمات باحث باحثه كاتب مبرمج مبرمجه فني فنيه فنيون اداري عضو اعضاء كل جميع مستفيد مستفيدون عملاء عميل
صيدلي صيدلانيه سكرتير سكرتيره مشغل مشغلون سائق مفتش مفتشه مراقب مراقبه كبير كبار على في من و او مع لا يوجد لم يحدد بعد
manager owner lead team sponsor pmo it hr office director committee vendor supplier head project product finance legal`);
// إدارات ومجالات وصفات عمل تُعرف كذلك، مفردة أو بعد كلمة الدور («مدير الجودة والتميز»)
const DEPARTMENT = words(`تنفيذي تنفيذيه توجيهيه توجيهي تقنيه تقني تقنيات معلومات خدمه خدمات تجربه مشروع مشاريع مشروعات برنامج برامج مبادره مبادرات منتج منتجات جوده تميز بيانات تطوير تخطيط استراتيجيه استراتيجي ماليه مالي مشتريات مناقصات عقود قانونيه قانوني تدريب تعليم تعلم معرفه تشغيل تشغيلي تشغيليه عمليات دعم
اتصال اتصالات تواصل اعلام اعلامي تسويق مبيعات موارد بشريه بشري توظيف مواهب رواتب امن سلامه صحه صحيه صحي بيئه بيئيه رقمي رقميه تحول ابتكار بحث بحوث ابحاث مستودع مستودعات مخزون صندوق سر امداد امدادات سلاسل نقل حركه لوجستي لوجستيه صيانه نظم انظمه نظام علاقات عامه عام خاصه محتوى حوكمه مخاطر التزام مراجعه تدقيق رقابه متابعه تقييم قياس
اداء احصاء تحليل تحليلات تصميم هندسه هندسي هندسيه انشاءات مرافق تمريض طبيه طبي طوارئ عيادات مختبر مختبرات اشعه صيدليه مرضى مستشفى رعايه تاهيل طلاب قبول تسجيل مدرسه جامعه كليه فرع فروع منطقه مناطق ميداني ميدانيه داخلي داخليه خارجي خارجيه مستفيدين موظفين شراكات استثمار ميزانيه خزينه محاسبه اداريه ارشفه وثائق سكرتاريه اول ثاني ثانيه ثالث رئيسي رئيسيه
اعلى عليا شبكات برمجيات تطبيقات سيبراني سيبرانيه ذكاء اصطناعي`);
// كلمات من القائمتين تكون اسم شخص كذلك. «أمين» دور حين تتبعها إدارة معروفة وحدها («أمين المستودع» لا «أمين الحربي»)، وما سواها
// إدارة حين تُعرَّف بأل أو تُضاف إلى دور نكرة («مسؤول سلامة» لا «سلامة» ولا «المدير سلامة»)
const KEEPER = words('امين امينه'), NAMELIKE = words('سلامه عليا جوده');
const plain = (/** @type {string} */ w) => norm(w).replace(/[.«»"'()]/g, '').toLowerCase();
const inList = (/** @type {Set<string>} */ set, /** @type {string} */ w) => { const t = plain(w); return set.has(t) || set.has(t.replace(/^(وال|بال|لل|ال|و)/, '')); };
const defined = (/** @type {string} */ w) => /^(وال|بال|لل|ال)/.test(plain(w));
const roleWord = (/** @type {string} */ w, /** @type {string | undefined} */ prev, /** @type {string | undefined} */ next) => {
  if (!/\p{L}/u.test(plain(w))) return true;
  if (inList(KEEPER, w)) return !!next && inList(DEPARTMENT, next) && !NAMELIKE.has(plain(next));
  if (NAMELIKE.has(plain(w))) return !!prev && !defined(prev);
  return inList(ROLE, w) || inList(DEPARTMENT, w);
};
const SPLIT = /(\s*[،,؛;|/+&\n]\s*|\s+-\s+|:\s*)/;

/** خلية المالك أو المسؤول: الدور يبقى، والاسم يصير «عضو 2» بالرقم نفسه أينما تكرر @param {unknown} cell @param {(name: string) => string} alias */
export function blindOwnerCell(cell, alias) {
  if (typeof cell !== 'string' || !cell.trim()) return cell;
  return cell.split(SPLIT).map((part, i) => {
    if (i % 2) return part;
    const words = part.split(/\s+/).filter(Boolean);
    let k = 0;
    while (k < words.length && roleWord(words[k], words[k - 1], words[k + 1])) k += 1;
    return k === words.length ? part : [...words.slice(0, k), alias(words.slice(k).join(' '))].join(' ');
  }).join('');
}
function blindSections(/** @type {any[]} */ sections) {
  /** @type {Map<string, number>} */ const seen = new Map();
  const alias = (/** @type {string} */ name) => { const k = norm(name).toLowerCase(); if (!seen.has(k)) seen.set(k, seen.size + 1); return BLIND_AR.owner(/** @type {number} */ (seen.get(k))); };
  return (sections || []).map((s) => {
    const closed = /** @type {Record<string, readonly string[]>} */ (IDENTITY_FIELDS)[s?.key] || [];
    return { ...s, fields: (s?.fields || []).map((/** @type {any} */ f) => {
      if (closed.includes(f?.key)) return { ...f, value: String(f.value ?? '').trim() ? BLIND_AR.hidden : f.value ?? null };
      if (f?.type !== 'table' || !Array.isArray(f.value)) return f;
      const cols = (f.columns || []).map((/** @type {any} */ c, /** @type {number} */ i) => OWNER_COLUMN.test(norm(c)) || OWNER_COLUMN.test(norm(f.labels?.[i])));
      return cols.some(Boolean) ? { ...f, value: f.value.map((/** @type {any} */ r) => (Array.isArray(r) ? r.map((v, i) => (cols[i] ? blindOwnerCell(v, alias) : v)) : r)) } : f;
    }) };
  });
}

/**
 * الوثيقة عند من يحكم على العمل: بلا تقييم غيره (blindReviewDoc) وبلا هوية صاحبها. البصمة وتذكرة الملف تُحسبان منها.
 * @param {any} doc @param {string} name الاسم المحايد (blind-name.js) @param {{ cohort?: boolean }} [o] cohort: false للرأي الثاني، فهو خارج الدفعات
 */
export function blindJudgeDoc(doc, name, { cohort = true } = {}) {
  if (!doc) return doc;
  const d = blindReviewDoc(doc), m = d.meta || {};
  /** @type {Record<string, any>} */ const meta = {};
  for (const k of META_KEEP) if (k in m) meta[k] = m[k];
  const no = blindNo(name);
  Object.assign(meta, {
    // المرجع برقمه المحايد، وversion: null فلا يُطبع رقم نسخة (institutional.js وcapstone.js)
    ref: no ? `MI-CP-${no}` : 'MI-CP', version: null, blind: true, status: 'submitted', status_title: /** @type {Record<string, string>} */ (STATUS_TITLES).submitted,
    participant: { name, name_en: null, job_title: null }, org: null, host: null, employer: null, sponsor: null, cohort_brand: null, priority: null, approved_at: null,
    track: m.track ? { title: m.track.title ?? null, priority: null } : null, ...(cohort ? {} : { cohort: null }),
  });
  /** @type {Record<string, any>} */ const out = { meta };
  for (const k of DOC_KEEP) if (k in d) out[k] = d[k];
  out.sections = blindSections(d.sections);
  // «الحالة الآن» علامة وثيقة معتمدة: لا تُقال
  if (out.review_levels) out.review_levels = { ...out.review_levels, live: false };
  return Object.assign(out, { decisions: [], review: null, ai: null, ai_review: null, sponsor: null });
}
/** حالة الوثيقة عند من يحكم على العمل: ما قُدّم «قُدّم»، ولو اعتُمد @param {any} status */
export const judgeStatus = (status) => (!status || status === 'draft' ? status : 'submitted');
