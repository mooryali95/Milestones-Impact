// ════════════════════════════════════════════════════════════════
// السبرنتات (تصور 2026-12-22 v2): محرك نقي بلا قاعدة ولا واجهة
// ════════════════════════════════════════════════════════════════
// السبرنت مرحلة عادية من مراحل البرنامج (journey_stages) تحمل rules.sprint. اسمه عنوان المرحلة، ومدته مدتها، ومكوناته بنودها.
// لا عدد ولا اسم ولا مكوّن مثبت هنا: كل ذلك من صفوف البرنامج، فيُضاف ويُحذف ويُعاد ترتيبه وتسميته من اللوحة.
//   for   مسارات تتلقاه (M1I1L1…)؛ غيابه = الجميع
//   ask   السؤال الذي يجيب عنه السبرنت
//   unit  اسم الوحدة كما يراه المشارك (سبرنت، دورة، محطة…)؛ غيابه = سبرنت
//   cap, min, auto  قاعدة العدد التلقائي: أقصى ساعات لسبرنت، وأقل عدد لمشارك، وهل تُحسب for آليًا
// من لا يتلقى سبرنتًا لا يفوته محتواه: ينطوي ما فيه من قراءة ووثائق وأدلة في آخر سبرنت قبله يتلقاه، وتبقى جلسات التوجيه
// بعددها موزعة على ما بقي. أما اليوم الحي وأداة المختبر واللقاء والاستبانة والفيديو فلمن يتلقاه وحده.
// برنامج بلا rules.sprint لا يمر بشيء هنا: تعيد الدوال مدخلها نفسه، فلا تتغير رحلة قائمة بحرف.

import { DIMENSION_SHORT_AR, DIMENSIONS, TRACK_COUNT } from './labels.js';
import { unitAr } from './count-ar.js';

/** @typedef {{ for: string[] | null, ask: string, unit: string, cap: number, min: number, auto: boolean }} SprintRule */

export const SPRINT_MAX = 12;
export const SPRINT_UNIT_DEFAULT = 'سبرنت';
export const SPRINT_UNITS = Object.freeze(['سبرنت', 'دورة', 'محطة', 'وحدة']);
export const SPRINT_CAP_DEFAULT = 4.5;
export const SPRINT_MIN_DEFAULT = 3;
export const SPRINT_ASK_MAX = 160;
export const SPRINT_UNIT_MAX = 20;
export const SPRINT_DIMS = Object.freeze(DIMENSIONS.map((d) => d.key));
export const SPRINT_DIM_AR = DIMENSION_SHORT_AR;
const TRACK_RE = /^M[1-3]I[1-3]L[1-3]$/;
export const TRACK_KEYS = Object.freeze([1, 2, 3].flatMap((m) => [1, 2, 3].flatMap((i) => [1, 2, 3].map((l) => `M${m}I${i}L${l}`))));

const num = (v, lo, hi, d) => { const n = Number(v); return v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);

/** هل المرحلة سبرنت؟ @param {any} stage */
export const isSprint = (stage) => !!(stage?.rules && typeof stage.rules === 'object' && stage.rules.sprint && typeof stage.rules.sprint === 'object');

/** قاعدة السبرنت كما تُقرأ، بافتراضاتها @param {any} stage @returns {SprintRule | null} */
export function sprintRule(stage) {
  if (!isSprint(stage)) return null;
  const r = stage.rules.sprint;
  return {
    for: Array.isArray(r.for) ? r.for.map(String) : null,
    ask: String(r.ask || ''), unit: String(r.unit || SPRINT_UNIT_DEFAULT),
    cap: num(r.cap, 0.5, 40, SPRINT_CAP_DEFAULT), min: Math.round(num(r.min, 1, SPRINT_MAX, SPRINT_MIN_DEFAULT)), auto: r.auto !== false,
  };
}

/** القاعدة كما تُحفظ: قيم معروفة وحدها، وما يساوي الافتراضي يسقط. تُرمى رسالة بالعربية لما لا يصح @param {any} raw */
export function cleanSprintRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('إعداد السبرنت غير صالح');
  /** @type {any} */
  const out = {};
  if (raw.for != null) {
    if (!Array.isArray(raw.for)) throw new Error('مسارات السبرنت قائمة');
    const list = [...new Set(raw.for.map(String))];
    const bad = list.find((k) => !TRACK_RE.test(k));
    if (bad) throw new Error(`مسار غير معروف: ${bad}`);
    if (!list.length) throw new Error('اختر مسارًا واحدًا على الأقل يتلقى هذا السبرنت، أو اجعله للجميع');
    // الجميع هو غياب القائمة، فلا يُكتب بصيغتين
    if (list.length < TRACK_KEYS.length) out.for = TRACK_KEYS.filter((k) => list.includes(k));
  }
  const ask = String(raw.ask ?? '').trim();
  if (ask.length > SPRINT_ASK_MAX) throw new Error(`سؤال السبرنت حتى ${SPRINT_ASK_MAX} حرفًا`);
  if (ask) out.ask = ask;
  const unit = String(raw.unit ?? '').trim();
  if (unit.length > SPRINT_UNIT_MAX) throw new Error(`اسم الوحدة حتى ${SPRINT_UNIT_MAX} حرفًا`);
  if (unit && unit !== SPRINT_UNIT_DEFAULT) out.unit = unit;
  if (raw.cap != null && raw.cap !== '') {
    const c = num(raw.cap, 0.5, 40, null);
    if (c == null) throw new Error('أقصى ساعات للسبرنت بين نصف ساعة و40 ساعة');
    if (c !== SPRINT_CAP_DEFAULT) out.cap = Math.round(c * 10) / 10;
  }
  if (raw.min != null && raw.min !== '') {
    const m = num(raw.min, 1, SPRINT_MAX, null);
    if (m == null || !Number.isInteger(m)) throw new Error(`أقل عدد للمشارك من 1 إلى ${SPRINT_MAX}`);
    if (m !== SPRINT_MIN_DEFAULT) out.min = m;
  }
  if (raw.auto === false) out.auto = false;
  return out;
}

/** إعداد البرنامج المشترك بين سبرنتاته (اسم الوحدة وقاعدة العدد): يكتبه حفظ اللوحة على كلها، ويُقرأ من أولها */
export function sprintSettings(stages) {
  const first = [...(stages || [])].filter((s) => s.active !== false && isSprint(s)).sort(bySort)[0];
  const r = first ? sprintRule(first) : null;
  return { unit: r?.unit || SPRINT_UNIT_DEFAULT, cap: r?.cap ?? SPRINT_CAP_DEFAULT, min: r?.min ?? SPRINT_MIN_DEFAULT, auto: r ? r.auto : true };
}

// ── الطي ──
// ما يخص من يتلقى السبرنت وحده، ولا ينطوي في غيره. وما سواه (قراءة ووثائق وأدلة وبنود يحسمها النظام) ينطوي فلا يضيع
// استبانة رضا المشاركين: نوعها لا ينطوي، ويقرؤها تقرير الأثر، فلا توضع حيث لا يصل الجميع
export const SPRINT_EVERYONE_CODE = 'T-REACT';
export const SPRINT_LIVE_KINDS = Object.freeze(['workshop', 'lab', 'meeting', 'survey', 'video']);

// إلى أين ينطوي سبرنت لا يُتلقى: آخر سبرنت قبله يُتلقى، وإلا أول سبرنت بعده
function foldTargets(sprints, kept) {
  const map = new Map();
  sprints.forEach((s, i) => {
    if (kept.has(s.key)) return;
    const back = sprints.slice(0, i).reverse().find((x) => kept.has(x.key));
    const to = back || sprints.slice(i + 1).find((x) => kept.has(x.key));
    if (to) map.set(s.key, to.key);
  });
  return map;
}

// مراجع المراحل لسبرنت خرج من التوزيع تنتقل إلى أقرب سبرنت باقٍ. ما صار مرجعًا للمرحلة نفسها يسقط فتعود لترتيبها
/** @param {any} stage @param {(k: string) => string} ref @param {any[]} stages */
export function relinkRules(stage, ref, stages) {
  const r = { ...(stage.rules || {}) };
  if (Array.isArray(r.after)) {
    r.after = [...new Set(r.after.map(ref))].filter((k) => k !== stage.key);
    if (!r.after.length && r.unlock === 'stages') { delete r.unlock; delete r.after; }
  }
  if (r.with) {
    const to = ref(String(r.with));
    if (to === stage.key) { delete r.unlock; delete r.with; delete r.offset; }
    else if (to !== r.with) {
      r.with = to;
      // الإزاحة لا تتجاوز مدة المرجع الجديد (إلا للمسار المستمر)
      const days = Number(stages.find((s) => s.key === to)?.duration_days) || 0;
      if (r.offset > days && r.lane !== 'track') r.offset = days;
    }
  }
  if (Array.isArray(r.any)) {
    const any = r.any.map((c) => (c?.type === 'stage_done' ? { ...c, stage: ref(c.stage) } : c));
    r.any = any.filter((c, i) => any.findIndex((x) => x?.type === c?.type && x?.stage === c?.stage) === i);
  }
  if (typeof r.until === 'string' && r.until.startsWith('stage:')) r.until = `stage:${ref(r.until.slice(6))}`;
  if (r.due_before) r.due_before = ref(String(r.due_before));
  return r;
}
/** مراحل رحلة خرجت منها سبرنتات: من تنتظر سبرنتًا لا يصل صاحبها تنتظر ما انطوى فيه، فلا تبقى مقفلة عليه أبدًا
 * @param {any[]} stages المراحل كلها @param {Map<string, string>} target */
function withoutSprints(stages, target) {
  const left = stages.filter((s) => !target.has(s.key));
  const ref = (k) => target.get(k) || k;
  const hit = (r) => [...(Array.isArray(r?.after) ? r.after : []), r?.with, r?.due_before, ...(Array.isArray(r?.any) ? r.any.map((c) => c?.stage) : []), String(r?.until || '').replace(/^stage:/, '')].some((k) => target.has(k));
  return left.map((s) => (hit(s.rules) ? { ...s, rules: relinkRules(s, ref, left) } : s));
}
/** سبرنت لا بند فيه يخص المشارك يخرج من رحلته كأنه لم يتلقَّه @param {any[]} journey @param {(s: any) => boolean} empty */
export function dropEmptySprints(journey, empty) {
  const list = journey.filter(isSprint).sort(bySort);
  const kept = new Set(list.filter((s) => !empty(s)).map((s) => s.key));
  if (!list.length || kept.size === list.length) return journey;
  return kept.size ? withoutSprints(journey, foldTargets(list, kept)) : journey.filter((s) => !isSprint(s));
}

const sessionsOf = (r) => Math.max(1, Math.round(Number(r?.config?.sessions_required) || 1));

/** يوزّع جلسات زائدة على سبرنتات: يملأ الأقل أولًا (الأسبق عند التساوي)، فإن تساوت كلها فللأخير @param {number[]} counts @param {number} extra */
export function spreadSessions(counts, extra) {
  const out = [...counts];
  for (let n = 0; n < extra && out.length; n++) {
    const lo = Math.min(...out), hi = Math.max(...out);
    out[lo === hi ? out.length - 1 : out.indexOf(lo)] += 1;
  }
  return out;
}

/** بنود البرنامج بعد طي ما لا يُتلقى من السبرنتات. sprints مرتبة، وkept مفاتيح ما يُتلقى
 * near: جلسات ما خرج تذهب إلى السبرنت الذي ينطوي فيه وحده، فلا تزيد على سبرنت مضى
 * @param {any[]} requirements @param {any[]} sprints @param {Set<string>} kept @param {{ near?: boolean }} [o] */
export function foldSprints(requirements, sprints, kept, { near = false } = {}) {
  const target = foldTargets(sprints, kept);
  if (!target.size) return requirements;
  const order = new Map(sprints.map((s, i) => [s.key, i]));
  const coach = (r) => r.kind === 'coaching' && r.active !== false;
  // بند التوجيه الأول في كل سبرنت باقٍ يستقبل الجلسات، إن كان إلزاميًا وللجميع: جلسات تُضاف إلى بند اختياري أو لمستوى بعينه تضيع.
  // وبند موجه لمستوى بعينه لا يوزَّع على الجميع: ينطوي كغيره بشرطه. سبرنتات بلا توجيه لا تُعطى بندًا لم يضعه أحد
  // optional-exempt: توزيع الجلسات المطلوبة عند الطي لا عدّ إنجاز، والاختياري لا يزيد عدد المطلوب
  const open = (r) => coach(r) && r.required !== false && !r.dimension && !r.level;
  const hosts = sprints.filter((s) => kept.has(s.key)).map((s) => requirements.filter((r) => r.stage_key === s.key && open(r)).sort(bySort)[0]).filter(Boolean);
  let extra = 0;
  const direct = new Map();
  const moved = [];
  const stay = [];
  for (const r of requirements) {
    const to = target.get(r.stage_key);
    if (!to) { stay.push(r); continue; }
    if (SPRINT_LIVE_KINDS.includes(r.kind)) continue;
    const host = near && open(r) ? hosts.find((h) => h.stage_key === to) : null;
    if (host) { direct.set(host, (direct.get(host) || 0) + sessionsOf(r)); continue; }
    if (open(r) && hosts.length) { extra += sessionsOf(r); continue; }
    // الترتيب بعد بنود السبرنت الذي ينطوي فيه، بترتيب سبرنته الأصلي ثم ترتيبه فيه
    moved.push(r.folded_from ? { ...r, stage_key: to } : { ...r, stage_key: to, folded_from: r.stage_key, sort: 1000 * (1 + (order.get(r.stage_key) ?? 0)) + (Number(r.sort) || 0) });
  }
  if (!extra && !direct.size) return [...stay, ...moved];
  const next = spreadSessions(hosts.map(sessionsOf), extra);
  const add = new Map(hosts.map((h, i) => [h, next[i] - sessionsOf(h) + (direct.get(h) || 0)]));
  return [...stay.map((r) => {
    const n = add.get(r) || 0;
    if (!n) return r;
    const max = Number(r.config?.max_sessions);
    return { ...r, config: { ...(r.config || {}), sessions_required: sessionsOf(r) + n, ...(max > 0 ? { max_sessions: max + n } : {}) } };
  }), ...moved];
}

/** السبرنتات التي يتلقاها مسار. key فارغ (قبل اعتماد المستوى): المشترك بين الجميع وحده
 * overrides: { مفتاح السبرنت: 'include' | 'exclude' } لتعديل المستشار عدد سبرنتات مشارك بعينه
 * @param {any[]} sprints مرتبة @param {string | null} key @param {Record<string, string>} [overrides] @returns {Set<string>} */
export function receivedSprints(sprints, key, overrides = {}) {
  const out = new Set(sprints.filter((s) => {
    const ov = overrides?.[s.key];
    // لكل مرحلة تدخل واحد: فتح سبرنت مضاف أو إكماله بعد إضافته لا يسحبه من صاحبه، فكل تدخل غير الاستبعاد إبقاء له
    if (ov === 'exclude') return false;
    if (ov) return true;
    const f = sprintRule(s)?.for;
    return !f || (!!key && f.includes(key));
  }).map((s) => s.key));
  // إعداد لا يعطي مسارًا أي سبرنت لا يُخرج رحلة بلا محتوى: يبقى الأول وينطوي فيه الباقي (واللوحة تمنع حفظه أصلًا)
  if (!out.size && sprints.length) out.add(sprints[0].key);
  return out;
}

/** ما تراه الجهة من رحلة موظف باسمه: السبرنتات المشتركة وحدها، فموضعه في سبرنت لا يصل الجميع يكشف مستواه، وهو لا يخرج إلا بصلاحيته
 * @template T @param {T[]} stages @returns {T[]} */
export const sharedStages = (stages) => (stages || []).filter((s) => !sprintRule(/** @type {any} */ (s))?.for);

/** تعريف الرحلة كما يسري على مشارك: سبرنتاته هو، ومحتوى غيرها مطوي فيها. بلا سبرنتات يعود المدخل نفسه بلا نسخ
 * @template {{ stages: any[], requirements: any[] }} D @param {D} def @param {string | null} key
 * @param {{ overrides?: Record<string, string> }} [o] @returns {D & { sprints_out?: string[] }} */
export function personalSprints(def, key, { overrides = {} } = {}) {
  const sprints = (def?.stages || []).filter((s) => s.active !== false && isSprint(s)).sort(bySort);
  if (!sprints.length) return def;
  const kept = receivedSprints(sprints, key, overrides);
  const out = sprints.filter((s) => !kept.has(s.key)).map((s) => s.key);
  if (!out.length) return def;
  // ما أنقصه المستشار في أثناء الرحلة يُطوى فوق توزيع المسار نفسه: جلساته إلى جاره وحده، فلا يُعاد فتح سبرنت اكتمل بعدد جلساته
  const own = receivedSprints(sprints, key, Object.fromEntries(Object.entries(overrides || {}).filter(([, v]) => v !== 'exclude')));
  const base = foldSprints(def.requirements || [], sprints, own);
  const cut = [...own].some((k) => !kept.has(k));
  const requirements = cut ? foldSprints(base, sprints.filter((s) => own.has(s.key)), kept, { near: true }) : base;
  return { ...def, stages: withoutSprints(def.stages, foldTargets(sprints, kept)), requirements, sprints_out: out };
}

// ── النسخة والدفعات ──
/** المعالم كما كانت مواضعها في نسخة الدفعة: حفظ اللوحة ينقل معلمًا إلى سبرنت آخر، ولا يصل دفعة جارية قبل النشر.
 * نسخة بلا milestone_stages (قبل السبرنتات) تقرأ البرنامج الحي كما كانت @template {{ id: string, stage_key?: string|null }} M @param {M[]} list @param {any} data @returns {M[]} */
export function pinnedMilestones(list, data) {
  // نسخة تحمل معالمها كاملة (version-rules.js): مواعيدها وأوزانها كما نُشرت، فلا يصل تعديل البرنامج إلى الدفعة قبل نشره
  if (Array.isArray(data?.milestones)) {
    // معلم على مرحلة ليست في النسخة يسقط من نسخة السبرنتات وحدها كما كان، فلا تغيّر تكملة النسخ القائمة (20261223130000) معلمًا يراه أحد
    const on = data.milestone_stages ? new Set((data.stages || []).map((s) => s.key)) : null;
    return data.milestones.filter((m) => m.active !== false && (!on || !m.stage_key || on.has(m.stage_key))).sort(bySort);
  }
  const pin = data?.milestone_stages;
  if (!pin) return list;
  const keys = new Set((data.stages || []).map((s) => s.key));
  return list.map((m) => (m.id in pin ? { ...m, stage_key: pin[m.id] } : m)).filter((m) => !m.stage_key || keys.has(m.stage_key));
}
/** هل تغيّر النسخة سبرنتات دفعة بدأت: من يتلقاها، أو مددها وترتيبها، أو موضع بند قائم؟ عندها يراجعها المدير ولا تُرقّى وحدها.
 * الأسماء والنصوص والبنود الجديدة لا تُعد @param {any} from @param {any} to */
export function sprintsMove(from, to) {
  const list = (v) => (v?.stages || []).filter((s) => s.active !== false && isSprint(s)).sort(bySort);
  const sig = (v) => JSON.stringify(list(v).map((s) => [s.key, sprintRule(s)?.for || null, Number(s.duration_days) || 0]));
  if (!list(from).length && !list(to).length) return false;
  if (sig(from) !== sig(to)) return true;
  const was = new Map((from?.requirements || []).filter((r) => r.active !== false).map((r) => [r.id, r.stage_key]));
  return (to?.requirements || []).some((r) => r.active !== false && was.has(r.id) && was.get(r.id) !== r.stage_key);
}

/** محتوى سبرنتات أوقفتها دفعة ينطوي في جاراتها بدل أن يسقط @param {any[]} stages @param {any[]} requirements @param {Set<string>} off */
export function foldOffSprints(stages, requirements, off) {
  const sprints = (stages || []).filter((s) => s.active !== false && isSprint(s)).sort(bySort);
  if (!sprints.some((s) => off.has(s.key))) return requirements;
  const kept = new Set(sprints.filter((s) => !off.has(s.key)).map((s) => s.key));
  return kept.size ? foldSprints(requirements, sprints, kept) : requirements;
}

/** الرحلة المبنية بموضع كل سبرنت من سبرنتات المشارك («2 من 5»)، وبلا سبرنت لا بند فيه يخصه. بلا سبرنتات تعود كما هي
 * @param {any[]} journey */
export function numberSprints(journey) {
  const mine = (journey || []).filter(isSprint);
  if (!mine.length) return journey;
  const pos = new Map(mine.map((s, i) => [s.key, i + 1]));
  return journey.map((s) => {
    const n = pos.get(s.key);
    if (!n) return s;
    const r = /** @type {SprintRule} */ (sprintRule(s));
    return { ...s, sprint: { n, of: mine.length, unit: r.unit, ask: r.ask } };
  });
}

// ── الساعات والعدد ──
// loads: { [مسار]: { read: { [معرف الباب]: دقائق }, write: { [مفتاح النموذج]: دقائق } } } من المحتوى الحي (sprint-load.ts)
// layout: [{ reads: [معرف], docs: [مفتاح] }] بترتيب السبرنتات

/** ساعات القراءة والكتابة في كل سبرنت لمسار يتلقى أول n، وما بعدها مطوي في آخرها @returns {number[]} */
export function sprintHours(layout, load, n) {
  const out = Array.from({ length: Math.min(n, layout.length) }, () => 0);
  if (!out.length) return out;
  layout.forEach((s, i) => {
    const at = Math.min(i, out.length - 1);
    for (const id of s.reads || []) out[at] += Number(load?.read?.[id]) || 0;
    for (const k of s.docs || []) out[at] += Number(load?.write?.[k]) || 0;
  });
  return out.map((m) => m / 60);
}

/** ساعات كل سبرنت لمسار يتلقى مجموعة بعينها (kept: فهارس)، بقاعدة الطي نفسها @param {any[]} layout @param {any} load @param {number[]} kept */
export function sprintHoursFor(layout, load, kept) {
  const on = new Set(kept);
  const out = new Map(kept.map((i) => [i, 0]));
  if (!kept.length) return out;
  layout.forEach((s, i) => {
    let at = i;
    if (!on.has(i)) { at = -1; for (let j = i - 1; j >= 0; j--) if (on.has(j)) { at = j; break; } if (at < 0) at = Math.min(...kept.filter((j) => j > i)); }
    const m = (s.reads || []).reduce((a, id) => a + (Number(load?.read?.[id]) || 0), 0) + (s.docs || []).reduce((a, k) => a + (Number(load?.write?.[k]) || 0), 0);
    out.set(at, (out.get(at) || 0) + m / 60);
  });
  return out;
}

/** العدد التلقائي: لكل مسار أصغر عدد لا يتجاوز فيه سبرنت الحد، ولا يقل عن min. من يتجاوز الحد بكل السبرنتات يأخذها كلها ويُذكر في over
 * @param {any[]} layout @param {Record<string, any>} loads @param {{ cap?: number, min?: number }} [o] */
export function autoCounts(layout, loads, { cap = SPRINT_CAP_DEFAULT, min = SPRINT_MIN_DEFAULT } = {}) {
  /** @type {Record<string, number>} */
  const counts = {};
  /** @type {string[]} */
  const over = [];
  const total = layout.length;
  for (const key of TRACK_KEYS) {
    let n = Math.min(Math.max(1, min), total);
    while (n < total && Math.max(0, ...sprintHours(layout, loads?.[key], n)) > cap + 1e-9) n += 1;
    counts[key] = n;
    if (total && Math.max(0, ...sprintHours(layout, loads?.[key], n)) > cap + 1e-9) over.push(key);
  }
  // سبرنت أضافه المدير ولا يبلغه أحد بالحساب لا يبقى بلا متلقٍّ: يتلقاه أثقل المسارات عددًا
  const top = Math.max(0, ...Object.values(counts));
  if (top < total) for (const key of TRACK_KEYS) if (counts[key] === top) counts[key] = total;
  return { counts, over };
}
/** المسارات التي تتلقى السبرنت i من العدد لكل مسار، أو null للجميع @param {Record<string, number>} counts @param {number} i @returns {string[] | null} */
export function tracksAt(counts, i) {
  const list = TRACK_KEYS.filter((k) => (counts[k] || 0) > i);
  return list.length === TRACK_KEYS.length ? null : list;
}

// ── التوزيع كما تعرضه اللوحة ويفحصه الخادم ──
/** بند قراءة السبرنت: أبواب بعينها، وهو ما تحرره اللوحة بابًا بابًا. قراءة بنطاق آخر بند كغيره @param {any} r */
export const isSprintReading = (r) => r?.kind === 'reading' && r.config?.scope === 'list' && !r.dimension;
/** سبرنتات البرنامج بمكوناتها من صفوفه: reads أبواب بنود القراءة، وdocs مفاتيح النماذج، وitems كل البنود عدا قراءة الأبواب
 * @param {any[]} stages @param {any[]} requirements */
export function sprintLayout(stages, requirements) {
  return (stages || []).filter((s) => s.active !== false && isSprint(s)).sort(bySort).map((s) => {
    const r = /** @type {SprintRule} */ (sprintRule(s));
    const mine = (requirements || []).filter((x) => x.active !== false && x.stage_key === s.key).sort(bySort);
    const items = mine.filter((x) => !isSprintReading(x));
    return {
      key: s.key, title_ar: s.title_ar, ask: r.ask, duration_days: Number(s.duration_days) || 0, for: r.for,
      reads: mine.filter(isSprintReading).flatMap((x) => x.config?.module_ids || []),
      docs: items.filter((x) => x.kind === 'model').map((x) => String(x.config?.model_key || '')),
      others: items.filter((x) => x.kind !== 'model'), items,
    };
  });
}

// ── الفحص ──
/** @param {number} n */
const tracksAr = (n) => (n === 1 ? 'مسار واحد' : n === 2 ? 'مسارين' : `${n} ${unitAr(n, 'مسارات', 'مسارًا')}`);
// الساعات تقدير من عدد الكلمات وزمن الحقول، فزيادة عشر دقائق على الحد لا تستحق تنبيهًا
export const SPRINT_CAP_SLACK = 1 / 6;
/** ما يمنع حفظ التوزيع (error) وما ينبه إليه (warn)، بسبب وحل. يقرؤه الخادم واللوحة من هنا فلا يختلفان
 * sprints: [{ key, title_ar, for: string[]|null, reads, docs, others: [{kind}] }]
 * library: { modules: [{ id, dimension, title_ar }], models: [{ key, dimension, title_ar }] }
 * @returns {{ level: 'error'|'warn', code: string, at: number | null, msg: string, fix?: string }[]} */
export function sprintIssues(sprints, { library = { modules: [], models: [] }, loads = {}, cap = SPRINT_CAP_DEFAULT, unit = SPRINT_UNIT_DEFAULT } = {}) {
  /** @type {any[]} */
  const out = [];
  const add = (level, code, at, msg, fix) => out.push({ level, code, at, msg, ...(fix ? { fix } : {}) });
  const list = sprints || [];
  const name = (i) => `«${String(list[i]?.title_ar || '').trim() || `${unit} ${i + 1}`}»`;
  if (!list.length) add('error', 'none', null, `أضف ${unit} واحدًا على الأقل`, 'add');
  if (list.length > SPRINT_MAX) add('error', 'too_many', null, `الحد ${SPRINT_MAX} في البرنامج الواحد`);
  const mod = new Map(library.modules.map((m) => [m.id, m]));
  const mdl = new Map(library.models.map((m) => [m.key, m]));
  const seen = new Map();
  const titles = new Map();
  list.forEach((s, i) => {
    const t = String(s.title_ar || '').trim();
    if (!t) add('error', 'title', i, `اكتب اسم ${unit} ${i + 1}`);
    else if (titles.has(t)) add('warn', 'same_title', i, `${name(i)} مكرر في ${unit} ${titles.get(t) + 1}`);
    else titles.set(t, i);
    if (Array.isArray(s.for) && !s.for.length) add('error', 'nobody', i, `${name(i)} لا يتلقاه أي مسار`, 'all');
    for (const [kind, arr, map] of [['read', s.reads || [], mod], ['doc', s.docs || [], mdl]]) {
      for (const k of arr) {
        const id = `${kind}:${k}`;
        if (seen.has(id)) add('error', 'duplicate', i, `«${map.get(k)?.title_ar || k}» في ${name(seen.get(id))} و${name(i)} معًا`, 'dedupe');
        else seen.set(id, i);
      }
    }
    if (!(s.reads || []).length && !(s.docs || []).length && !(s.others || []).length) add('error', 'empty', i, `${name(i)} فارغ: ضع فيه محتوى أو احذفه`, 'remove');
    else {
      const dims = new Set([...(s.reads || []).map((k) => mod.get(k)?.dimension), ...(s.docs || []).map((k) => mdl.get(k)?.dimension)]);
      const miss = SPRINT_DIMS.filter((d) => !dims.has(d));
      if (miss.length && miss.length < 3) add('warn', 'integration', i, `${name(i)} بلا ${miss.map((d) => SPRINT_DIM_AR[d]).join(' ولا ')}: الأطر الثلاثة تُتعلم معًا`);
    }
  });
  // كل مسار يتلقى سبرنتًا واحدًا على الأقل، ولا يتجاوز أحدها الحد
  // بند يحسمه النظام ولا ينطوي (استبانة أيام التدريب) في سبرنت لا يصل الجميع يضيع على بقيتهم
  list.forEach((s, i) => {
    const lost = Array.isArray(s.for) && (s.others || []).find((r) => r.code === SPRINT_EVERYONE_CODE);
    // optional-exempt: تنبيه للمدير في اللوحة لا عدّ إنجاز، واليوم الاختياري لا يستحقه
    const day = Array.isArray(s.for) && s.for.length && (s.others || []).find((r) => ['workshop', 'meeting'].includes(r.kind) && r.required !== false);
    if (day) add('warn', 'live_partial', i, `«${day.title_ar}» في ${name(i)} لا يصل ${tracksAr(TRACK_COUNT - s.for.length)}: انقله إلى ما يصل الجميع، أو أبقه لمن يتلقاه`);
    if (lost) add('error', 'system_partial', i, `«${lost.title_ar}» يخص الجميع، و${name(i)} لا يصل إليهم كلهم: انقله إلى ما يصل الجميع`);
  });
  const none = TRACK_KEYS.filter((k) => list.length && !list.some((s) => !s.for || s.for.includes(k)));
  if (none.length) add('error', 'track_none', null, `${none.length === TRACK_COUNT ? 'لا مسار يتلقى أي سبرنت' : `${none.length} من ${TRACK_COUNT} مسارًا بلا أي ${unit}`}`, 'all');
  const heavy = new Map();
  for (const k of TRACK_KEYS) {
    const kept = list.map((s, i) => (!s.for || s.for.includes(k) ? i : -1)).filter((i) => i >= 0);
    for (const [i, h] of sprintHoursFor(list, loads[k], kept)) if (h > cap + SPRINT_CAP_SLACK) heavy.set(i, [...(heavy.get(i) || []), h]);
  }
  for (const [i, hs] of [...heavy].sort((a, b) => a[0] - b[0])) add('warn', 'heavy', i, `${name(i)} يبلغ ${Math.max(...hs).toFixed(1)} ساعة في ${tracksAr(hs.length)}، والحد ${cap}`);
  const left = library.modules.filter((m) => !seen.has(`read:${m.id}`)).length;
  if (left) add('warn', 'unplaced', null, `${left === 1 ? 'باب واحد' : left === 2 ? 'بابان' : `${left} ${unitAr(left, 'أبواب', 'بابًا')}`} من الكتاب خارج البرنامج`, 'place');
  return out;
}

// ── مراجعة المستشار للعدد (التصور 5.2) ──
// تُفتح في آخر أسبوع من السبرنت الثاني، وبلا تواريخ حين يُفتح الثاني، وتنتهي بانتهاء آخر سبرنت في رحلته
export const SPRINT_REVIEW_LEAD = 7;
/** هل حان وقت مراجعة العدد؟ journey كما يراها المشارك، وtoday بتوقيت الرياض @param {any[]} journey @param {string} today */
export function sprintReviewOpen(journey, today) {
  const list = (journey || []).filter((s) => !!s?.sprint);
  if (!list.length) return false;
  const two = list[Math.min(1, list.length - 1)], last = list[list.length - 1];
  if (last.status === 'done' || (last.window?.to && today > last.window.to)) return false;
  if (!two.window?.to) return two.status !== 'locked';
  const from = new Date(Date.parse(`${two.window.to}T00:00:00Z`) - (SPRINT_REVIEW_LEAD - 1) * 864e5).toISOString().slice(0, 10);
  return today >= from;
}
/** بند المراجعة في «المطلوب منك الآن» بموعده: نهاية الثاني، وبعدها ما بقي مفتوحًا منها @param {any[]} journey @param {string} today */
export function sprintReviewNeed(journey, today) {
  if (!sprintReviewOpen(journey, today)) return null;
  const list = (journey || []).filter((s) => !!s?.sprint);
  const due = list[Math.min(1, list.length - 1)].window?.to || null;
  const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return { due, text: !due ? 'راجع عدد رحلته' : today <= due ? `راجع عدد رحلته قبل نهاية ${day(due)}` : `راجع عدد رحلته: مضى موعدها في ${day(due)} وما زالت مفتوحة` };
}
