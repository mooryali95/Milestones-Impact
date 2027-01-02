// ════════════════════════════════════════════════════════════════
// إعدادات الحكم: من القيم المحفوظة والمكتوبة إلى حدود الحكم كما يحسبها الخادم (تصميم اعتمده المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// الحد لا يُحسب هنا: يؤخذ من دالتي المقارنة المشتركتين نفسيهما (compareAssessments وoverallChange). وما هنا يعرف أي قيم تدخلهما:
// المحفوظة، أو قيم المشاركين التي تحل محلها في الخادم (impactConfig في impact.ts) حين يكفي عددهم وثباتهم.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { compareAssessments, DEFAULT_MODEL, DIMENSIONS, IMPACT_DEFAULTS, overallChange } from '../../supabase/functions/leaders-api/logic.js';
import { isNum } from './impact-view.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

export const pointsAr = (n) => (unitAr(n, 'نقاط', 'نقطة'));
const peopleUnit = (n) => unitAr(n, 'مشاركين', 'مشاركًا');

// المدى كما تقبله القاعدة (قيود placement_model)، والقيمة الافتراضية كما يحسب بها الخادم حين لا تُحفظ قيمة
export const RULE_FIELDS = [
  { k: 'rci_reliability', part: 'error', name: 'ثبات القياس', hint: 'من 0 إلى 1، وكلما زاد صغر الخطأ', step: 0.01, def: IMPACT_DEFAULTS.rci_reliability, ok: (n) => n >= 0.01 && n <= 0.99, range: 'من 0.01 إلى 0.99', say: 'اكتب رقمًا بين 0 و1، مثل 0.75' },
  { k: 'rci_sd', part: 'error', name: 'الانحراف المعياري للمؤشر', hint: 'تباعد درجات المشاركين', step: 0.1, def: IMPACT_DEFAULTS.rci_sd, ok: (n) => n >= 0.1 && n <= 100, range: 'من 0.1 إلى 100', say: 'اكتب رقمًا بين 0.1 و100' },
  { k: 'rci_practice', part: 'error', name: 'أثر تكرار الأسئلة', hint: 'يُطرح من تحسن من أعاد المواقف نفسها', unit: pointsAr, step: 0.5, def: IMPACT_DEFAULTS.rci_practice, ok: (n) => n >= 0 && n <= 30, range: 'من 0 إلى 30', say: 'اكتب رقمًا بين 0 و30' },
  { k: 'impact_min_n', part: 'when', name: 'العدد الكافي من المشاركين', hint: 'عنده تحل قيم المشاركين محل ما فوق', unit: peopleUnit, step: 1, def: IMPACT_DEFAULTS.min_n, ok: (n) => Number.isInteger(n) && n >= 5 && n <= 10000, range: 'من 5 إلى 10000', say: 'اكتب عددًا صحيحًا بين 5 و10000' },
  { k: 'rater_threshold', part: 'when', name: 'فرق تقدير المدير والذاتي', hint: 'أقل فرق يُعد تغيرًا', unit: pointsAr, step: 0.5, def: IMPACT_DEFAULTS.rater_threshold, ok: (n) => n >= 0 && n <= 50, range: 'من 0 إلى 50', say: 'اكتب رقمًا بين 0 و50' },
  { k: 'min_behavior_items', part: 'when', name: 'عبارات الممارسة المجابة', hint: 'وما دونها لا يُحسب', unit: () => 'على الأقل', step: 1, def: DEFAULT_MODEL.min_behavior_items, ok: (n) => Number.isInteger(n) && n >= 0 && n <= 10, range: 'من 0 إلى 10', say: 'اكتب عددًا صحيحًا بين 0 و10' },
];
export const blank = (v) => v == null || String(v).trim() === '';
export const savedOf = (model) => Object.fromEntries(RULE_FIELDS.map(({ k }) => [k, model?.[k] ?? '']));
/** ما تغيّر عن المحفوظ. الفراغ فوق قيمة تغيّر، و15 و15.0 واحد */
export const changedFields = (saved, draft) => RULE_FIELDS.filter(({ k }) => (blank(draft[k]) || blank(saved[k]) ? blank(draft[k]) !== blank(saved[k]) : Number(draft[k]) !== Number(saved[k])));
/** ما لا يُحفظ مما تغيّر: الفارغ والخارج عن مداه */
export const badFields = (changed, draft) => changed.filter((x) => blank(draft[x.k]) || !x.ok(Number(draft[x.k])));

// هل تحل قيم المشاركين بعد هذا العدد الكافي؟ null: بلغوا عددًا أصغر من المحفوظ، وكفاية ثباتهم يقررها الخادم وحده بعد الحفظ
const takes = (has, n, was, next) => {
  if (next === was) return has;
  if (!isNum(n)) return null;
  if (has) return Number(n) >= next;
  return Number(n) >= next && Number(n) < was ? null : false;
};

/**
 * القيم التي يحسب بها الخادم، ومن أين جاءت. config: إعدادات الحكم في رد admin.impact، وبدونها لا يُعرف إن حلت قيم المشاركين (from: null).
 * @returns {{ cfg: any, from: { overall: boolean | null, dims: Record<string, boolean | null>, practice: Record<string, boolean | null> } | null }}
 */
export function rulesInUse(values, config) {
  const v = Object.fromEntries(RULE_FIELDS.map(({ k, def }) => [k, blank(values[k]) ? def : Number(values[k])]));
  const cfg = { rci_reliability: v.rci_reliability, rci_sd: v.rci_sd, rci_practice: v.rci_practice, reliability: {}, sd: {}, practice: {} };
  if (!config) return { cfg, from: null };
  const src = config.source || {}, next = v.impact_min_n, was = isNum(config.min_n) ? Number(config.min_n) : next;
  const has = (x) => x != null;
  const from = { overall: takes(has(config.overall_reliability), src.overall?.n, was, next), dims: {}, practice: {} };
  if (from.overall) { cfg.overall_reliability = config.overall_reliability; cfg.overall_sd = config.overall_sd; }
  for (const d of DIMENSIONS) {
    from.dims[d] = takes(has(config.reliability?.[d]), src[d]?.n, was, next);
    if (from.dims[d]) { cfg.reliability[d] = config.reliability[d]; cfg.sd[d] = config.sd?.[d]; }
    from.practice[d] = takes(has(config.practice?.[d]), src[d]?.practice_n, was, next);
    if (from.practice[d]) cfg.practice[d] = config.practice[d];
  }
  return { cfg, from };
}

// درجتان متساويتان: الحد لا يتبع الدرجة، فيُقرأ من الدالة المشتركة كما هو
const EVEN = Object.fromEntries(DIMENSIONS.map((d) => [d, { knowledge: 50, skill: 50, behavior: 50 }]));
const limitsAt = (cfg, model, repeat) => {
  const dims = compareAssessments({ pre: EVEN, post: EVEN, model, impact: cfg, repeat });
  return { overall: overallChange(dims, cfg)?.threshold ?? null, dims: dims.map((x) => x.threshold) };
};
// الدرجات من 0 إلى 100، فحد فوقها لا يبلغه أحد
const reach = (x) => isNum(x) && Number(x) <= 100;
const ends = (xs) => (xs.every(reach) ? [Math.min(...xs), Math.max(...xs)] : [null, null]);

/**
 * حدود الحكم بنقاط المؤشر: up للتحسن (وفيه أثر التكرار لمن أعاد المواقف)، وdown للتراجع ولتحسن من لم يُعدها.
 * الإطار الواحد حدان (أدنى وأعلى) حين تختلف الأطر. null: لا يبلغه أحد أو لا يُحسب.
 * open: ما لا يُعرف حده قبل الحفظ، لأن الخادم يقرر كفاية قيم المشاركين
 */
export function limitsOf(values, config, model) {
  const { cfg, from } = rulesInUse(values, config);
  const up = limitsAt(cfg, model, true), down = limitsAt(cfg, model, false);
  const one = (x) => (reach(x) ? [x, x] : [null, null]);
  const unsure = (o) => !!from && Object.values(o).some((x) => x === null);
  const loose = unsure(from?.practice || {});
  return { from, open: { overall: loose || from?.overall === null, dims: loose || unsure(from?.dims || {}) }, raw: up.overall, overall: { up: one(up.overall), down: one(down.overall) }, dims: { up: ends(up.dims), down: ends(down.dims) } };
}

/** نصف عرض الرسم بالنقاط: 30 كالمعتاد، ويتسع حين يبتعد حد فيبقى ما وراءه مرسومًا */
export const scaleOf = (...limits) => Math.max(30, ...limits.filter(Boolean).flatMap((l) => [l.overall, l.dims].flatMap((b) => [b.up[1], b.down[1]])).filter(isNum).map((x) => Math.ceil((x * 1.2) / 10) * 10));

const pts = (n) => `${n} ${pointsAr(n)}`;
export const pendingAr = (n) => countAr(n, 'تعديل واحد ينتظر الحفظ', 'تعديلان ينتظران الحفظ', 'تعديلات تنتظر الحفظ', 'تعديلًا تنتظر الحفظ');
/** الرسم يقولها بجوار الرقم، فلا تزاحم سطر الدفعة الجارية */
export const SCOPE = 'على المؤشر الكلي للمشارك';
const FROM_PEOPLE = 'محسوب من قيم المشاركين';
/**
 * جملة الصدر وسطرها: الحد القائم، أو ما يصير إليه بعد الحفظ. ولا يُقال إن الحد مستعمل ما لم يصل رد الأثر (read: 'ok' أو 'loading' أو 'failed').
 * @param {{ now: any, next: any, changed: number, bad: number, read: 'ok' | 'loading' | 'failed' }} o
 */
export function rulesSay({ now, next, changed, bad, read }) {
  if (bad) return { line: bad === 1 ? 'قيمة تحتاج تصحيحًا قبل الحفظ' : 'قيم تحتاج تصحيحًا قبل الحفظ', sub: '' };
  const l = changed ? next : now, a = now.overall.up[0], b = l.overall.up[0], known = !!l.from;
  if (l.open.overall) return { line: pendingAr(changed), sub: 'العدد الكافي متحقق بعد الحفظ، فتحل قيم المشاركين محل الافتراضية إن كفت' };
  const others = l.overall.down[0], repeat = others !== b;
  const why = read === 'loading' ? 'نقرأ قيم المشاركين' : 'لم تصل قيم المشاركين، وقد تكون هي المستعملة';
  if (b == null) {
    const cause = l.raw == null ? 'ثبات القياس أعلى مما يقبله حساب المؤشر الكلي' : `الحد ${pts(l.raw)}، والمؤشر من 100`;
    const whom = repeat ? 'لمن أعاد المواقف نفسها' : '';
    if (!known) return { line: 'لا حد للتحسن الموثوق بالقيم الافتراضية', sub: [whom, cause, why].filter(Boolean).join('. ') };
    return { line: `${changed ? 'لن' : 'لا'} يُعد أي تحسن موثوقًا بهذه القيم`, sub: repeat ? `${whom}، ومن ${pts(others)} لغيره` : cause };
  }
  const who = repeat ? `لمن أعاد المواقف نفسها، ومن ${others} لغيره` : '';
  if (changed && a === b) {
    const kept = known && l.from.overall ? `حد المؤشر الكلي محسوب من قيم المشاركين، فيبقى ${pts(b)}` : known ? `يبقى التحسن موثوقًا من ${pts(b)} على المؤشر الكلي` : `يبقى الحد الافتراضي ${pts(b)}`;
    return { line: pendingAr(changed), sub: kept };
  }
  if (!known) {
    return { line: changed ? `يصير الحد الافتراضي للتحسن ${pts(b)}${a == null ? '' : ` بدل ${a}`}` : `الحد الافتراضي للتحسن الموثوق ${pts(b)}`, sub: [who, why].filter(Boolean).join('. ') };
  }
  const sub = [who, l.from.overall ? FROM_PEOPLE : who ? '' : SCOPE].filter(Boolean).join('. ');
  return { line: changed ? `يصير التحسن موثوقًا من ${pts(b)}${a == null ? '' : ` بدل ${a}`}` : `التحسن موثوق من ${pts(b)} فأكثر`, sub };
}

const listAr = (xs) => xs.map((x, i) => (i ? `و${x}` : x)).join(' ');
/** هل تحكم قيم المشاركين اليوم، وما الذي ينقصها. names: أسماء الأطر. null: لم يصل ما يُقال به */
export function peopleValuesSay(config, names) {
  if (!config) return null;
  const s = config.source?.overall, n = isNum(s?.n) ? Number(s.n) : null, min = isNum(config.min_n) ? Number(config.min_n) : null;
  const on = DIMENSIONS.filter((d) => config.reliability?.[d] != null), off = DIMENSIONS.filter((d) => !on.includes(d));
  const nm = (ds) => listAr(ds.map((d) => names[d] || d));
  const some = DIMENSIONS.filter((d) => config.practice?.[d] != null);
  const practice = some.length ? `أثر التكرار يُقدَّر من إجاباتهم${some.length < DIMENSIONS.length ? ` في: ${nm(some)}` : ''}` : '';
  if (config.overall_reliability != null) {
    const facts = [`ثباتها ${config.overall_reliability}`, isNum(config.overall_sd) && `وانحرافها ${config.overall_sd}`].filter(Boolean).join(' ');
    return { head: 'قيم المشاركين هي المستعملة الآن', lines: [`${facts}${n ? `، ممن أكملوا القياس المبدئي وعددهم ${n}` : ''}`, off.length ? `ولا تكفي بعد في: ${nm(off)}` : '', practice].filter(Boolean) };
  }
  const part = on.length ? `وتُستعمل في: ${nm(on)}` : '';
  if (n == null || min == null) return part || practice ? { head: 'قيم المشاركين تُستعمل في بعض الحكم', lines: [part, practice].filter(Boolean) } : null;
  return n < min ? { head: 'قيم المشاركين لم تكفِ بعد', lines: [`أكمل القياس المبدئي كاملًا ${n} من ${min}`, part, practice].filter(Boolean) }
    : { head: 'عدد المشاركين كافٍ، وثبات قياسهم لا يكفي', lines: [`فتبقى القيم الافتراضية${isNum(s.alpha) ? `. ثباتهم ${s.alpha}` : ''}`, part, practice].filter(Boolean) };
}

/** الإعداد الذي لا يدخل الحساب الآن لأن قيم المشاركين حلت محله في كل موضع */
export function replaced(k, from) {
  if (!from) return false;
  const all = (o) => DIMENSIONS.every((d) => o[d]);
  if (k === 'rci_practice') return all(from.practice);
  return (k === 'rci_reliability' || k === 'rci_sd') && !!from.overall && all(from.dims);
}
