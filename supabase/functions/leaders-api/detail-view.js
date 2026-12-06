// ════════════════════════════════════════════════════════════════
// قواعد عرض صفحة المبادرة (تقرير وضوح صفحة المبادرة 2026-12-06): مصدر واحد تقرؤه شاشة الإدارة وخط الخبير
// (ExpertSpine) وملف المشارك، فلا قاعدة عرض مكررة في مكوّن. دوال نقية بلا React ولا قاعدة بيانات.
// ════════════════════════════════════════════════════════════════

/** نص المعيار لصف واحد من levelCriteria: مراسيه مجموعة */
const anchorsOf = (s) => (s?.criteria || []).map((r) => r.anchor).filter(Boolean).join(' · ');

/**
 * معيار الإطار مرة واحدة لكل إطار (قرار المالك 2026-12-06): المعيار يتبع الإطار لا الفصل (capstone.js levelCriteria)،
 * فيُعرض في رأس الوحدة مرة لكل نص مختلف، لا تحت كل فصل. التلميح على شارة المستوى يبقى كما هو.
 * @returns {string[]} أسطر المعيار الفريدة بترتيب ظهورها
 */
export function frameCriteria(items) {
  const out = [];
  for (const s of items || []) {
    const t = anchorsOf(s);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/**
 * شارة الفحص على الفصل: لا تظهر على فصل لم يبدأ (كل فحص يفشل مع الحقول الفارغة)، واسمها اسم الفحص الفاشل
 * لا كلمة «فحص» المبهمة. warn: الفحوص الفاشلة لهذا الفصل (checksOn)، state: chapterState.
 * @returns {{ label: string, title: string, count: number }|null}
 */
export function chapterCheck(warn, state) {
  const list = (warn || []).filter((w) => w && w.title);
  if (!list.length || state === 'empty') return null;
  return { label: list.length > 1 ? `${list[0].title} +${list.length - 1}` : list[0].title, title: list.map((w) => w.title).join('، '), count: list.length };
}

/**
 * سطر خلاصة الفصول فوق القائمة المضغوطة: «2 من 9 مكتملة · 1 فيه فحص».
 * rows: [{ state, optional, check }] حيث check ناتج chapterCheck
 */
export function chapterSummaryAr(rows) {
  const req = (rows || []).filter((r) => !r.optional);
  const done = req.filter((r) => r.state === 'done').length;
  const flagged = (rows || []).filter((r) => r.check).length;
  const parts = [`${done} من ${req.length} مكتملة`];
  if (flagged) parts.push(`${flagged} فيه فحص`);
  return parts.join(' · ');
}

export const FINAL_VIEW_AR = Object.freeze({ pending: 'يُحسب بعد التقديم', how: 'كيف يُحسب؟', unmeasured: 'لم يُقس' });

/**
 * التقييم الختامي المضغوط (قرار المالك 2026-12-06): حين لا يُقاس شيء بعد فسطر واحد «يُحسب بعد التقديم»،
 * وحين يُقاس فشريط بمقاطع المكوّنات بأوزانها من البيانات (لا أوزان مكتوبة هنا)، والشرح خلف «كيف يُحسب؟».
 * @returns {{ mode: 'hidden'|'missing'|'pending'|'bar', segments: { key: string, label: string, weight: number, value: number|null, measured: boolean, share: number }[] }}
 */
export function finalCompact(lead, hidden = false) {
  if (hidden) return { mode: 'hidden', segments: [] };
  // لا بيانات تقييم أصلًا (قراءة فاشلة أو غائبة): تنبيه البيانات الناقصة لا «يُحسب بعد التقديم» المضلل
  if (!lead) return { mode: 'missing', segments: [] };
  const comps = (lead.components || []).filter(Boolean);
  const total = comps.reduce((a, x) => a + (Number(x.weight) || 0), 0);
  const segments = comps.map((x) => ({
    key: x.key, label: x.label || '', weight: Number(x.weight) || 0, value: x.value ?? null, measured: x.value != null,
    // أوزان كلها صفر: حصص متساوية كي لا يُرسم شريط فارغ
    share: total > 0 ? (Number(x.weight) || 0) / total * 100 : (comps.length ? 100 / comps.length : 0),
  }));
  const measured = segments.some((s) => s.measured) || lead.score != null;
  return { mode: measured ? 'bar' : 'pending', segments };
}

/**
 * شريط «الخطوة التالية» في رأس الصفحة من حالة القرار التي يحسبها الخادم (decision_state)، لا قاعدة ثانية:
 * من ينتظر منه الفعل وجملة المرحلة. waitingAr: DECISION_WAITING_AR من capstone.js.
 */
export function nextStepAr(s, waitingAr = {}) {
  if (!s || !s.line) return '';
  const who = s.waiting_on && s.waiting_on !== 'none' ? waitingAr[s.waiting_on] : '';
  return who ? `ينتظر ${who}: ${s.line}` : s.line;
}

/**
 * مسيرة الوثيقة الفارغة: سطر واحد بدل ثلاثة (staffNote وempty وbaselineMissing).
 * @returns {string|null} نص السطر حين لا محطات ولا خط أساس، وإلا null
 */
export function journeyEmptyAr(j, ar) {
  // optional-exempt: محطات مسيرة الوثيقة لا بنود البرنامج
  if (!j || j.items?.length || j.baseline) return null;
  return `${ar.empty} ${ar.baselineMissing}`.trim();
}

/** نموذج إعادة تحديد خط الأساس: لا قبل وجود خط أساس (قرار المالك 2026-12-06)، والخادم يرفض بـ409 أيضًا */
export const canResetBaseline = (j) => !!j?.baseline;
