// ════════════════════════════════════════════════════════════════
// ملخص وثيقة المبادرة (توحيد التقدم، المرحلة 4): دوال صرفة يقرؤها الخادم (سطر الوثيقة في الرحلة) وصفحة المبادرة
// ════════════════════════════════════════════════════════════════
// لا حساب جديد: عدّ الفصول بقاعدة رأس الصفحة (chapterState)، والجاهزية والفحوص كما يبنيها الخادم، والدرجة والعتبة من الوثيقة.
// الجاهزية ثانوية دائمًا: لا تقيس جودة المحتوى، والدرجة بعد التقييم وحدها حكم الجودة.
import { chapterState, isClosingSection, isRequiredChapter } from './chapter-state.js';
import { STAGE_STEPS } from './capstone-stage.js';
import { countAr, DOC_TERMS_AR } from './labels.js';

// ── نموذج التقدم الواحد (تدقيق المصدر الواحد 2026-12-04) ──
// المقام: الفصول المطلوبة (isRequiredChapter). «أنجزت»: منتهٍ بقاعدة الخط (chapterState). «مكتمل، لم تُنهه»: حقوله تامة ولم يُنهه
// المشارك، فلا يقول الرأس «أنجزت 1 من 8» بجوار «جاهزة للتقديم» بلا تفسير. الجاهزية ومنع التقديم من complete نفسه.
/** @param {any[]} sections فصول sectionView */
export function docProgress(sections) {
  const req = (sections || []).filter(isRequiredChapter);
  const st = req.map((s) => chapterState(s));
  const unfinished = req.filter((s, i) => s.complete && st[i] === 'writing');
  return {
    done: st.filter((x) => x === 'done').length, total: req.length,
    complete: req.filter((s) => s.complete).length,
    unfinished: unfinished.map((s) => s.title),
    left: req.filter((s) => !s.complete).map((s) => s.title),
  };
}

// ── اكتمال الوثيقة (قرار المالك 2026-12-09): المحور الثالث بجانب جاهزية التقديم وحالة المراجعة، ولا يُدمج معهما ──
// المقام: الفصول المطلوبة (isRequiredChapter)، ومعها الفصلان الختاميان (isClosingSection) متى فُتحا (لا deferred) أو اعتُمدت
// الوثيقة. البسط: المكتمل الحقول (complete). بلا فحوص اتساق، فمعناه حرفيًا «كم من بنودها كُتب». 100 = كل المطلوب والختامي مكتمل
/** @param {any[]} sections فصول sectionView @param {{ status?: string | null }} [opts] حالة الوثيقة
 *  @returns {{ done: number, total: number, pct: number, closing_left: number }} */
export function docCompleteness(sections, { status = null } = {}) {
  const list = sections || [];
  const approved = String(status || '') === 'approved';
  const req = list.filter(isRequiredChapter);
  const closing = list.filter((s) => isClosingSection(s) && (approved || !s.deferred));
  const counted = [...req, ...closing];
  const done = counted.filter((s) => s.complete).length;
  const total = counted.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0, closing_left: closing.filter((s) => !s.complete).length };
}
/** «مكتملة»: معتمدة واكتملت كل بنودها. التعريف الواحد لعمود «أتمّ» وإحصاء الجهة وشارة «مكتملة»
 *  @param {string | null | undefined} status @param {{ done: number, total: number } | null | undefined} c من docCompleteness */
export const fullyComplete = (status, c) => String(status || '') === 'approved' && !!c && c.total > 0 && c.done === c.total;
/** «اكتمال وثيقتك 8 من 10»، ومعه ما بقي من الختاميين @param {{ done: number, total: number, closing_left?: number } | null} c */
export function completenessAr(c) {
  if (!c?.total) return '';
  const head = `اكتمال وثيقتك ${c.done} من ${c.total}`;
  const n = c.closing_left || 0;
  return n ? `${head} · ${n === 1 ? 'بقي فصل ختامي واحد' : n === 2 ? 'بقي الفصلان الختاميان' : `بقي ${n} فصول ختامية`}` : head;
}

/** الفصول المطلوبة والمنتهي منها @param {any[]} sections فصول sectionView */
export function chapterTally(sections) {
  const { done, total } = docProgress(sections);
  return { done, total };
}

/** حالة الفصل كما تُكتب للمشارك: «مكتمل، لم تُنهه» لفصل تامّ الحقول لم يُنهه، وإلا اسم حالته على الخط */
export const chapterStateAr = (s, names) => (isRequiredChapter(s) && s.complete && chapterState(s) === 'writing' ? DOC_TERMS_AR.unfinished : names[chapterState(s)]);

/** «3 من 8 فصول أساسية»: العدّ الواحد في رأس الوثيقة والخط وسطر «ملخصك». المقام الفصول المطلوبة وحدها (isRequiredChapter) */
export const ofChaptersAr = (p) => `${p.done} من ${countAr(p.total, 'فصل أساسي واحد', 'فصلين أساسيين', 'فصول أساسية', 'فصلًا أساسيًا')}`;

/** سطر التقدم الواحد: «أنجزت 3 من 8 فصول أساسية»، ومعه «2 مكتملة لم تُنهها» حين توجد */
export function progressAr(p) {
  if (!p?.total) return '';
  const head = `${DOC_TERMS_AR.progress} ${ofChaptersAr(p)}`;
  const n = p.unfinished?.length || 0;
  return n ? `${head} · ${countAr(n, 'فصل مكتمل لم تُنهه', 'فصلان مكتملان لم تُنهِهما', 'فصول مكتملة لم تُنهها', 'فصلًا مكتملًا لم تُنهها')}` : head;
}

/** موضع الفصل في الوثيقة: رقمه بين فصول الوثيقة المرقمة (لا الختاميين)، وهو الرقم نفسه على الخط (unitsFor)
 * @returns {{ n: number, total: number, closing: boolean } | null} */
export function chapterPosition(sections, id) {
  const x = (sections || []).find((s) => s.id === id);
  if (!x) return null;
  const core = (sections || []).filter((s) => !isClosingSection(s));
  return { n: isClosingSection(x) ? 0 : core.indexOf(x) + 1, total: core.length, closing: isClosingSection(x) };
}
/** «الفصل 3 من 8»، أو «فصل ختامي بعد التنفيذ». short: «3 من 8» أو «ختامي» لشريط الهاتف */
export const positionAr = (pos, short = false) => (!pos ? '' : pos.closing ? (short ? 'ختامي' : DOC_TERMS_AR.closing) : short ? `${pos.n} من ${pos.total}` : `الفصل ${pos.n} من ${pos.total}`);

/** «قبل التقديم»: جاهزة، أو ما بقي بأسمائه بقاعدة الخادم نفسها (canSubmit وsubmitTasks): فصول مطلوبة ناقصة ثم فحوص مانعة،
 * وحين لا يبقى غيرها والجاهزية دون حدها: الفحوص المفتوحة التي ترفعها. can_submit من الخادم إن وُجد هو الحكم الأخير
 * @param {{ sections?: any[], checks?: any[], readiness?: number, ready_min?: number, can_submit?: boolean }} [o] */
export function beforeSubmit({ sections = [], checks = [], readiness = 0, ready_min = 0, can_submit = undefined } = {}) {
  const failing = (checks || []).filter((x) => !x.ok);
  let left = [...docProgress(sections).left, ...failing.filter((x) => x.blocking).map((x) => x.title)].filter(Boolean);
  const short = Number(readiness) < Number(ready_min);
  if (!left.length && short) left = failing.filter((x) => !x.blocking).map((x) => x.title).filter(Boolean);
  return { ready: !left.length && !short && can_submit !== false, left };
}

/** سطر الوثيقة في رأس الرحلة: «وثيقة مبادرتك: ٤ من ٧ فصول · بناء الفصول»، وبعد التقييم «درجتها ٧٢ من ١٠٠»
 * @param {{ chapters?: { done: number, total: number }|null, step?: number, score?: number|null }} [o] */
export function docLineAr({ chapters = null, step = 0, score = null } = {}) {
  const st = STAGE_STEPS[Math.max(0, Math.min(STAGE_STEPS.length - 1, Number(step) || 0))][1];
  const ch = chapters?.total ? `${ofChaptersAr(chapters)} · ` : '';
  return { line: `وثيقة مبادرتك: ${ch}${st}`, score: score != null ? `درجتها ${Math.round(Number(score))} من 100` : null };
}

/** صندوق الدرجة: «درجة وثيقتك ٧٢ من ١٠٠ · تجاوزت الحد (٦٠)» */
export function docScoreAr(score, threshold) {
  if (score == null) return null;
  const s = Math.round(Number(score));
  if (threshold == null) return `درجة وثيقتك ${s} من 100`;
  return `درجة وثيقتك ${s} من 100 · ${s >= Number(threshold) ? 'تجاوزت الحد' : 'دون الحد'} (${threshold})`;
}

/** موقع الوثيقة من الشهادة: شرط في الصيغة 2، ووزن من نتيجتك في الصيغة 1 */
export function docRoleAr(formula, weight) {
  if (formula === 2) return 'وثيقتك شرط من شروط شهادتك';
  return weight != null ? `${weight}٪ من نتيجتك الختامية` : null;
}

/** زر الإكمال الواحد في الفصل: «أنهيت ثم التالي»، و«أنهيت الوحدة ثم التالي» لآخر فصل في وحدته، وبلا تالٍ «أنهيت الفصل» */
export const finishAr = ({ unitLast = false, hasNext = false } = {}) => (hasNext ? `${unitLast ? DOC_TERMS_AR.finishUnit : DOC_TERMS_AR.finished} ${DOC_TERMS_AR.then}` : unitLast ? DOC_TERMS_AR.finishUnit : DOC_TERMS_AR.finish);

/** الفصل التالي في الإجراء الرئيس وخط الوثيقة: فعله بحاله («افتح ملاحظة خبيرك» أو «تابع» أو «ابدأ») */
export const continueAr = (next) => (!next ? '' : chapterState(next) === 'note' ? DOC_TERMS_AR.openNote : chapterState(next) === 'writing' ? DOC_TERMS_AR.continue : DOC_TERMS_AR.start);

export const DOC_READY_AR = DOC_TERMS_AR.ready;
export const READINESS_NOT_QUALITY_AR = 'لا تقيس جودة المحتوى';
/** ظهور الجاهزية للمشارك والجهة بقاعدة واحدة: تغيب بعد القرار (مقيَّمة أو معتمدة) فلا تجاور الدرجة. شاشة الإدارة تبقيها للفريق */
export const readinessShown = (status) => !['accepted', 'approved'].includes(String(status || 'draft'));
