// ════════════════════════════════════════════════════════════════
// لوحة السبرنتات: حالة نقية بلا واجهة (تصور 2026-12-22 v2)
// ════════════════════════════════════════════════════════════════
// المسودة تُبنى من رد admin.sprint-board، وكل عملية دالة (مسودة، سياق، …) تعيد مسودة جديدة ولا تمس القديمة، فالتراجع حفظ المسودات.
// الحساب كله من المحرك نفسه الذي يحسب به الخادم رحلة المشارك (sprint.js وsprint-template.js): العدد والساعات والطي والفحص
// والتوزيع، فلا تعرض اللوحة رقمًا غير ما يصل المشارك.
// معرّف العنصر المحفوظ (id) ومفتاح السبرنت (key) يبقيان معه أينما نُقل، فلا يضيع تقدم مشارك بنقل أو بتغيير العدد.
import {
  autoCounts, isSprint, isSprintReading, personalSprints, SPRINT_CAP_DEFAULT, SPRINT_CAP_SLACK, SPRINT_MAX, SPRINT_MIN_DEFAULT, SPRINT_UNIT_DEFAULT,
  sprintHoursFor, sprintIssues, sprintRule, sprintSettings, TRACK_KEYS, tracksAt,
} from '../../supabase/functions/leaders-api/sprint.js';
import { CLOSING_MODELS, distribute, partition, sessionSplit } from '../../supabase/functions/leaders-api/sprint-template.js';
import { stagePhase, stageRules } from '../../supabase/functions/leaders-api/journey.js';
import { SYSTEM_REQUIREMENT_CODES } from '../../supabase/functions/leaders-api/content-lock.js';
import { LEVEL_AR, TRACK_COUNT, unitCount, unitFem, unitPlural } from '../../supabase/functions/leaders-api/labels.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const LEVEL_KEYS = LEVELS;
export const levelAr = (i) => LEVEL_AR[LEVELS[i]];
/** مفتاح المسار من ثلاثة مستويات (0 إلى 2): المشاريع والأثر والقيادة */
export const trackOf = ([m, i, l]) => `M${m + 1}I${i + 1}L${l + 1}`;
const DIM_AT = { milestone: 1, impact: 3, leadership: 5 };
const levelIn = (track, dim) => Number(track[DIM_AT[dim]]) - 1;
const seen = (track, dim, min) => !dim || levelIn(track, dim) >= Math.max(0, LEVELS.indexOf(min || 'beginner'));

// ── الأفعال الخمسة التي تُعرض بها مكونات السبرنت، بترتيبها عند المشارك ──
export const VERBS = Object.freeze([['read', 'اقرأ'], ['attend', 'احضر'], ['train', 'تدرّب'], ['apply', 'طبّق'], ['review', 'راجع'], ['more', 'أكمل']]);
const VERB_OF = { reading: 'read', curriculum: 'read', video: 'read', workshop: 'attend', meeting: 'attend', lab: 'train', model: 'apply', capstone: 'apply', upload: 'apply', coaching: 'review' };
export const verbOf = (kind) => VERB_OF[kind] || 'more';

/** المكونات الجديدة التي تُضاف من المكتبة بلا محتوى سابق. form: يلزمها إعداد قبل أن تُضاف */
export const PARTS = Object.freeze([
  { kind: 'workshop', title: 'يوم حي', config: { sessions_required: 1, verify: 'qr', minutes: 360 } },
  { kind: 'coaching', title: 'جلسات التوجيه', config: { sessions_required: 1, minutes: 60, mode: 'online' } },
  { kind: 'upload', title: 'رفع ملف', config: {} },
  { kind: 'survey', title: 'استبانة', config: {}, form: true, required: false },
  { kind: 'check', title: 'تأكيد إنجاز', config: {} },
  { kind: 'video', title: 'فيديو', config: { min_pct: 90 }, form: true },
  { kind: 'meeting', title: 'لقاء مع المستشار', config: { minutes: 60 } },
]);

// ── العدد والمعدود للوحدة بأي اسم: من labels.js، فتقرؤه اللوحة وبوابة الخبير بصيغة واحدة ──
export { unitCount, unitFem, unitPlural };
export const tracksAr = (n) => (n === 1 ? 'مسار واحد' : n === 2 ? 'مساران' : `${n} ${unitAr(n, 'مسارات', 'مسارًا')}`);
/** المعدود مجرورًا: «عند مسارين»، «لـ7 مسارات» */
export const ofTracksAr = (n) => (n === 2 ? 'مسارين' : tracksAr(n));
export const toTracksAr = (n) => `${n <= 2 ? 'ل' : 'لـ'}${ofTracksAr(n)}`;
export const hoursAr = (h) => {
  if (h <= 0) return 'بلا قراءة ولا كتابة';
  if (h < 1) return `${Math.max(5, Math.round((h * 60) / 5) * 5)} دقيقة`;
  const n = Math.round(h * 10) / 10;
  return n === 1 ? 'ساعة' : n === 2 ? 'ساعتان' : `${n} ${unitAr(n, 'ساعات', 'ساعة')}`;
};
export const daysAr = (d) => (d === 7 ? 'أسبوع' : d === 14 ? 'أسبوعان' : d > 14 && d % 7 === 0 && d <= 70 ? `${d / 7} أسابيع` : d === 1 ? 'يوم واحد' : d === 2 ? 'يومان' : `${d} ${unitAr(d, 'أيام', 'يومًا')}`);

// ── السياق والمسودة ──
/** ما لا يتغير أثناء التحرير: المكتبة، والأحمال، وصفوف البرنامج كما حُملت */
export function boardContext(board) {
  const lib = board.library || {};
  const library = { modules: lib.modules || [], models: (lib.models || []).filter((m) => m.active !== false), labs: (lib.labs || []).filter((x) => x.active !== false) };
  const stages = [...(board.stages || [])].sort(bySort);
  const live = stages.filter((s) => s.active !== false);
  const sprintKeys = new Set(stages.filter(isSprint).map((s) => s.key));
  const rows = board.requirements || [];
  // ما هو في مراحل أخرى (تقرير الأثر في التقييم مثلًا) ليس «خارج البرنامج»
  const other = rows.filter((r) => r.active !== false && live.some((s) => s.key === r.stage_key) && !sprintKeys.has(r.stage_key));
  return {
    library, loads: board.loads || {}, stages: live,
    pool: rows.filter((r) => sprintKeys.has(r.stage_key) && !isSprintReading(r)).sort((a, b) => Number(b.active !== false) - Number(a.active !== false) || bySort(a, b)),
    keys: live.filter(isSprint).map((s) => s.key),
    elsewhere: new Set(other.flatMap((r) => (r.kind === 'model' ? [`model:${r.config?.model_key}`] : r.kind === 'lab' ? [`lab:${r.config?.lab_key}`] : []))),
    mod: new Map(library.modules.map((m, i) => [m.id, { ...m, at: i }])),
    model: new Map((lib.models || []).map((m) => [m.key, m])), lab: new Map((lib.labs || []).map((m) => [m.key, m])),
  };
}

const itemOf = (r, uid) => ({
  uid, id: r.id ?? null, code: r.code || null, kind: r.kind, title_ar: r.title_ar || '', required: r.required !== false, config: r.config || {},
  dimension: r.dimension || null, level: r.level || null, needs_review: !!r.needs_review, help_ar: r.help_ar || null,
});

export function draftFrom(board) {
  const rows = (board.requirements || []).filter((r) => r.active !== false);
  const sprints = (board.stages || []).filter((s) => s.active !== false && isSprint(s)).sort(bySort).map((s) => {
    const r = sprintRule(s);
    const mine = rows.filter((x) => x.stage_key === s.key).sort(bySort);
    return {
      uid: `s:${s.key}`, key: s.key, title_ar: s.title_ar || '', ask: r.ask, duration_days: Number(s.duration_days) || 14, for: r.for,
      reads: [...new Set(mine.filter(isSprintReading).flatMap((x) => x.config?.module_ids || []))],
      items: mine.filter((x) => !isSprintReading(x)).map((x) => itemOf(x, `i:${x.id}`)),
    };
  });
  return { seq: 0, settings: { ...sprintSettings(board.stages || []), ...(board.settings || {}) }, sprints };
}

const nextUid = (d) => { d.seq += 1; return `n${d.seq}`; };
const clone = (d) => ({ ...d, settings: { ...d.settings }, sprints: d.sprints.map((s) => ({ ...s, reads: [...s.reads], items: [...s.items] })) });
const at = (d, uid) => d.sprints.findIndex((s) => s.uid === uid);
const isSystem = (it) => !!it?.code && SYSTEM_REQUIREMENT_CODES.includes(it.code);
export { isSystem as isSystemItem };
export const sprintName = (d, uidOrIndex) => {
  const i = typeof uidOrIndex === 'number' ? uidOrIndex : at(d, uidOrIndex);
  const s = d.sprints[i];
  return s ? String(s.title_ar || '').trim() || `${d.settings.unit} ${i + 1}` : '';
};

// ── التاريخ: تراجع وإعادة ──
const HISTORY = 100;
export const startHistory = (draft) => ({ past: [], now: draft, next: [] });
export const pushHistory = (h, draft) => (draft === h.now ? h : { past: [...h.past, h.now].slice(-HISTORY), now: draft, next: [] });
export const undo = (h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], next: [h.now, ...h.next] } : h);
export const redo = (h) => (h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h);

// ── الحساب ──
const bare = (d) => d.sprints.map((s) => ({
  key: s.key || s.uid, title_ar: s.title_ar, for: s.for, reads: s.reads,
  docs: s.items.filter((x) => x.kind === 'model').map((x) => String(x.config?.model_key || '')),
  others: s.items.filter((x) => x.kind !== 'model'),
}));
/** كل ما تعرضه اللوحة من أرقام لمسودة: التوزيع ومن يتلقى كل سبرنت، والساعات، والملاحظات */
export function analyse(d, ctx) {
  const { cap, min, auto, unit } = d.settings;
  const layout = bare(d);
  let counts;
  if (auto) {
    counts = autoCounts(layout, ctx.loads, { cap, min }).counts;
    layout.forEach((s, i) => { s.for = layout.length ? tracksAt(counts, i) : null; });
  } else counts = Object.fromEntries(TRACK_KEYS.map((k) => [k, layout.filter((s) => !s.for || s.for.includes(k)).length]));
  const hours = Object.fromEntries(TRACK_KEYS.map((k) => {
    const kept = layout.map((s, i) => (!s.for || s.for.includes(k) ? i : -1)).filter((i) => i >= 0);
    return [k, sprintHoursFor(layout, ctx.loads[k], kept)];
  }));
  const range = layout.map((_, i) => {
    let lo = Infinity, hi = 0, top = null;
    for (const k of TRACK_KEYS) { const h = hours[k].get(i); if (h == null) continue; if (h < lo) lo = h; if (h > hi || !top) { hi = h; top = k; } }
    return { lo: Number.isFinite(lo) ? lo : 0, hi, top };
  });
  const issues = sprintIssues(layout, { library: ctx.library, loads: ctx.loads, cap, unit });
  // فصول الوثيقة خارج البرنامج: الوثيقة تُعتمد بفصولها كلها، فيُنبَّه إلى ما لا مكان له كالأبواب
  const missing = libraryOf(d, ctx).docs.filter((x) => x.chapter);
  if (missing.length) issues.push({ level: 'warn', code: 'unplaced_docs', at: null, fix: 'place_docs',
    msg: `${missing.length === 1 ? 'فصل واحد' : missing.length === 2 ? 'فصلان' : `${missing.length} ${unitAr(missing.length, 'فصول', 'فصلًا')}`} من وثيقة المبادرة خارج البرنامج` });
  const spread = new Map();
  for (const k of TRACK_KEYS) spread.set(counts[k], (spread.get(counts[k]) || 0) + 1);
  return { layout, fors: layout.map((s) => s.for), counts, hours, range, issues, errors: issues.filter((x) => x.level === 'error'), spread: [...spread].sort((a, b) => a[0] - b[0]) };
}

/** ما يصل مسارًا بعينه، بقاعدة الطي نفسها عند المشارك (personalSprints): سبرنتاته، وما انضم إليها من غيرها، بلا ما لا يخص مستواه */
export function trackView(d, ctx, an, track) {
  const def = {
    stages: d.sprints.map((s, i) => ({ key: s.uid, sort: i + 1, active: true, title_ar: s.title_ar, rules: { sprint: an.fors[i] ? { for: an.fors[i] } : {} } })),
    requirements: d.sprints.flatMap((s) => [
      ...s.reads.map((id, j) => ({ id: `r:${id}`, module: id, kind: 'reading', stage_key: s.uid, sort: j + 1, config: { scope: 'list', module_ids: [id] } })),
      ...s.items.map((x, j) => ({ ...x, id: x.uid, stage_key: s.uid, sort: 100 + j })),
    ]),
  };
  const me = personalSprints(def, track);
  const load = ctx.loads[track] || {};
  const visible = (r) => {
    if (r.module) return r.module in (load.read || {});
    if (r.dimension && r.level && LEVELS[levelIn(track, r.dimension)] !== r.level) return false;
    if (r.kind === 'model') { const m = ctx.model.get(r.config?.model_key); return m?.capstone_sort != null ? r.config.model_key in (load.write || {}) : !m || seen(track, m.dimension, m.min_level); }
    if (r.kind === 'lab') { const m = ctx.lab.get(r.config?.lab_key); return !m || seen(track, m.dimension, m.min_level); }
    return true;
  };
  const out = new Map(d.sprints.map((s, i) => [s.uid, { on: me.stages.some((x) => x.key === s.uid), hours: an.hours[track].get(i) ?? 0, reads: [], items: [] }]));
  for (const r of [...me.requirements].sort((a, b) => a.sort - b.sort)) {
    if (!visible(r)) continue;
    const to = out.get(r.stage_key);
    if (r.module) to.reads.push({ id: r.module, from: r.folded_from || null });
    else to.items.push({ ...r, uid: r.id, from: r.folded_from || null });
  }
  return { sprints: out, count: an.counts[track], hours: [...an.hours[track].values()].reduce((a, b) => a + b, 0) };
}
/** دقائق باب أو فصل: لمسار بعينه، أو لأثقل مسار */
export const spanAr = (days) => (days % 7 === 0 && days > 70 ? `${days / 7} أسبوعًا` : daysAr(days));
/** مدة الرحلة كلها: من أقصر مسار إلى أطوله، أو مدة المسار المعروض وحده */
export function spanOf(d, an, track = null) {
  const sum = (k) => [...an.hours[k].keys()].reduce((a, i) => a + (Number(d.sprints[i]?.duration_days) || 0), 0);
  const all = (track ? [track] : TRACK_KEYS).map(sum);
  const lo = Math.min(...all), hi = Math.max(...all);
  if (lo === hi) return spanAr(hi);
  return lo % 7 === 0 && hi % 7 === 0 && lo > 14 ? `من ${lo / 7} إلى ${hi / 7} ${hi / 7 <= 10 ? 'أسابيع' : 'أسبوعًا'}` : `من ${spanAr(lo)} إلى ${spanAr(hi)}`;
}
/** معالم كل سبرنت بأسمائها، بمفتاحه */
export const marksAt = (board, key) => (key ? (board?.milestones || []).filter((m) => m.stage_key === key).map((m) => m.title_ar) : []);

export function minutesOf(ctx, type, key, track = null) {
  const kind = type === 'read' ? 'read' : 'write';
  if (track) return ctx.loads[track]?.[kind]?.[key] ?? null;
  const all = TRACK_KEYS.map((k) => ctx.loads[k]?.[kind]?.[key]).filter((x) => x != null);
  return all.length ? Math.max(...all) : null;
}

// ── المكتبة ──
// ما لم يوضع بعد من الكتاب والوثيقة والمختبر، وما أُخرج من البرنامج من قبل. القطعة مكانها واحد: ما وُضع لا يظهر هنا، فلا يتكرر
export function libraryOf(d, ctx) {
  const reads = new Set(d.sprints.flatMap((s) => s.reads));
  const items = d.sprints.flatMap((s) => s.items);
  const models = new Set(items.filter((x) => x.kind === 'model').map((x) => x.config?.model_key));
  const labs = new Set(items.filter((x) => x.kind === 'lab').map((x) => x.config?.lab_key));
  const used = new Set(items.map((x) => x.id).filter(Boolean));
  return {
    reads: ctx.library.modules.filter((m) => !reads.has(m.id)).map((m) => ({ type: 'read', key: m.id, uid: `l:read:${m.id}`, title: m.title_ar, dim: m.dimension })),
    docs: ctx.library.models.filter((m) => !models.has(m.key) && !ctx.elsewhere.has(`model:${m.key}`) && !(CLOSING_MODELS.includes(m.key) && m.capstone_sort != null))
      .sort((a, b) => (a.capstone_sort ?? 999) - (b.capstone_sort ?? 999)).map((m) => ({ type: 'model', key: m.key, uid: `l:model:${m.key}`, title: m.title_ar, dim: m.dimension, chapter: m.capstone_sort != null })),
    labs: ctx.library.labs.filter((m) => !labs.has(m.key) && !ctx.elsewhere.has(`lab:${m.key}`)).map((m) => ({ type: 'lab', key: m.key, uid: `l:lab:${m.key}`, title: m.title_ar, dim: m.dimension })),
    gone: ctx.pool.filter((r) => !used.has(r.id) && r.kind !== 'model' && r.kind !== 'lab').map((r) => ({ type: 'gone', key: r.id, uid: `l:gone:${r.id}`, title: r.title_ar, kind: r.kind })),
  };
}
export const libraryCount = (lib) => lib.reads.length + lib.docs.length + lib.labs.length;

// صف محفوظ للنموذج أو الأداة نفسها لا يستعمله أحد الآن: يعود بمعرّفه فيعود معه ما أنجزه المشاركون فيه
const reclaim = (d, ctx, kind, field, key) => {
  const used = new Set(d.sprints.flatMap((s) => s.items).map((x) => x.id).filter(Boolean));
  return ctx.pool.find((r) => r.kind === kind && r.config?.[field] === key && !used.has(r.id));
};
function libraryItem(d, ctx, entry) {
  if (entry.type === 'gone') { const r = ctx.pool.find((x) => x.id === entry.key); return r ? itemOf(r, nextUid(d)) : null; }
  const lab = entry.type === 'lab';
  const field = lab ? 'lab_key' : 'model_key';
  const row = reclaim(d, ctx, entry.type, field, entry.key);
  if (row) return itemOf(row, nextUid(d));
  const m = (lab ? ctx.lab : ctx.model).get(entry.key);
  return itemOf({ kind: entry.type, title_ar: m?.title_ar || entry.key, required: !lab, config: lab ? { lab_key: entry.key, accept: 'mastery' } : { model_key: entry.key, accept: entry.key === 'initiative-charter' ? 'reviewed' : 'submitted' } }, nextUid(d));
}

// الباب يدخل في موضعه من الكتاب ما لم يُحدد له موضع، فلا يُقرأ الخامس قبل الثاني
function insertRead(ctx, reads, id, before = null) {
  const list = reads.filter((x) => x !== id);
  const i = before ? list.indexOf(before) : list.findIndex((x) => (ctx.mod.get(x)?.at ?? 999) > (ctx.mod.get(id)?.at ?? 999));
  return i < 0 ? [...list, id] : [...list.slice(0, i), id, ...list.slice(i)];
}
function insertItem(items, it, before = null) {
  const list = items.filter((x) => x.uid !== it.uid);
  const i = before ? list.findIndex((x) => x.uid === before) : -1;
  if (i >= 0) return [...list.slice(0, i), it, ...list.slice(i)];
  // بعد آخر ما يشبهه في الفعل، وإلا آخر السبرنت
  const last = list.map((x) => verbOf(x.kind)).lastIndexOf(verbOf(it.kind));
  return last < 0 ? [...list, it] : [...list.slice(0, last + 1), it, ...list.slice(last + 1)];
}

// ── العمليات على العناصر ──
// what: { type: 'read', key } باب · { type: 'stack', uid } كل أبواب سبرنت · { type: 'item', uid } عنصر · وقطع المكتبة (libraryOf)
/** أين العنصر الآن: معرّف السبرنت، أو null في المكتبة */
export function homeOf(d, what) {
  if (what.type === 'stack') return what.uid;
  return (what.type === 'read' ? d.sprints.find((s) => s.reads.includes(what.key)) : what.type === 'item' ? d.sprints.find((s) => s.items.some((x) => x.uid === what.uid)) : null)?.uid || null;
}
export const itemBy = (d, uid) => d.sprints.flatMap((s) => s.items).find((x) => x.uid === uid) || null;
export function titleOf(d, ctx, what) {
  if (what.type === 'read') return ctx.mod.get(what.key)?.title_ar || 'باب';
  if (what.type === 'stack') return `أبواب «${sprintName(d, what.uid)}»`;
  if (what.type === 'item') return itemBy(d, what.uid)?.title_ar || '';
  if (what.type === 'part') return PARTS.find((p) => p.kind === what.key)?.title || '';
  return what.title || '';
}

/** ينقل أو يضيف إلى سبرنت (to: معرّفه) أو يخرج إلى المكتبة (to: null)، قبل عنصر بعينه إن حُدد */
export function place(d, ctx, what, to, before = null) {
  const n = clone(d);
  const target = to ? n.sprints[at(n, to)] : null;
  if (to && !target) return d;
  if (what.type === 'read') {
    n.sprints.forEach((s) => { s.reads = s.reads.filter((x) => x !== what.key); });
    if (target) target.reads = insertRead(ctx, target.reads, what.key, before);
    return n;
  }
  if (what.type === 'stack') {
    if (what.uid === to) return d;
    const from = n.sprints[at(n, what.uid)];
    const ids = from.reads;
    from.reads = [];
    if (target) for (const id of ids) target.reads = insertRead(ctx, target.reads, id);
    return n;
  }
  if (what.type === 'item') {
    const it = itemBy(n, what.uid);
    if (!it) return d;
    n.sprints.forEach((s) => { if (s !== target) s.items = s.items.filter((x) => x.uid !== what.uid); });
    if (target) target.items = insertItem(target.items, it, before);
    return n;
  }
  if (!target) return d;
  if (what.type === 'part') {
    const p = PARTS.find((x) => x.kind === what.key);
    target.items = insertItem(target.items, itemOf({ title_ar: p.title, required: p.required !== false, ...(what.init || {}), kind: p.kind, config: what.init?.config || { ...p.config } }, nextUid(n)), before);
    return n;
  }
  const it = libraryItem(n, ctx, what);
  if (it) target.items = insertItem(target.items, it, before);
  return n;
}
/** يقدّم العنصر أو يؤخره بين ما يشبهه في سبرنته (dir: -1 أو 1) */
export function nudge(d, what, dir) {
  const n = clone(d);
  if (what.type === 'read') {
    const s = n.sprints.find((x) => x.reads.includes(what.key));
    if (!s) return d;
    const i = s.reads.indexOf(what.key), j = i + dir;
    if (j < 0 || j >= s.reads.length) return d;
    [s.reads[i], s.reads[j]] = [s.reads[j], s.reads[i]];
    return n;
  }
  const s = n.sprints.find((x) => x.items.some((y) => y.uid === what.uid));
  if (!s) return d;
  const i = s.items.findIndex((x) => x.uid === what.uid);
  const v = verbOf(s.items[i].kind);
  let j = i + dir;
  while (s.items[j] && verbOf(s.items[j].kind) !== v) j += dir;
  if (!s.items[j]) return d;
  [s.items[i], s.items[j]] = [s.items[j], s.items[i]];
  return n;
}
/** عدد جلسات التوجيه أو الأيام في العنصر، ولا يقل حد الحجز عنه */
export const setSessions = (d, uid, k) => { const it = itemBy(d, uid); return it ? patchItem(d, uid, withSessions(it, Math.max(1, Math.min(30, k)))) : d; };
export function patchItem(d, uid, patch) {
  const n = clone(d);
  n.sprints.forEach((s) => { s.items = s.items.map((x) => (x.uid === uid ? { ...x, ...patch, uid: x.uid, id: x.id, code: x.code } : x)); });
  return n;
}

// ── العمليات على السبرنتات ──
export function addSprint(d, index = d.sprints.length, init = {}) {
  if (d.sprints.length >= SPRINT_MAX) return d;
  const n = clone(d);
  const near = n.sprints[Math.max(0, index - 1)];
  n.sprints.splice(index, 0, { uid: nextUid(n), key: null, title_ar: freshTitle(n, index), ask: '', duration_days: near?.duration_days || 14, for: null, reads: [], items: [], ...init });
  return n;
}
function freshTitle(d, index) {
  const used = new Set(d.sprints.map((s) => s.title_ar));
  for (let i = index + 1; ; i++) { const t = `${d.settings.unit} ${i}`; if (!used.has(t)) return t; }
}
/** نسخة من بنية السبرنت: مدته ومتلقوه ومكوناته المتكررة (اليوم والجلسات والرفع…)، بلا أبواب ولا فصول ولا أدوات لأن مكانها واحد */
export function duplicateSprint(d, uid) {
  const i = at(d, uid);
  if (i < 0 || d.sprints.length >= SPRINT_MAX) return d;
  const src = d.sprints[i];
  const n = addSprint(d, i + 1, { duration_days: src.duration_days, for: src.for ? [...src.for] : null, ask: src.ask });
  const copy = n.sprints[i + 1];
  copy.items = src.items.filter((x) => !['model', 'lab', 'capstone', 'auto', 'form'].includes(x.kind) && !isSystem(x)).map((x) => ({ ...x, uid: nextUid(n), id: null, code: null }));
  return n;
}
/** يحذف سبرنتًا. to: 'near' ينضم محتواه إلى جاره (ما قبله، وإلا ما بعده)، أو 'library' يعود إلى المكتبة. ما يحسمه النظام ينضم دائمًا */
export function removeSprint(d, uid, to = 'near') {
  const i = at(d, uid);
  if (i < 0 || d.sprints.length < 2) return d;
  const n = clone(d);
  const [gone] = n.sprints.splice(i, 1);
  const near = n.sprints[Math.max(0, i - 1)];
  const keep = to === 'near' ? gone.items : gone.items.filter(isSystem);
  if (to === 'near') near.reads = i ? [...near.reads, ...gone.reads.filter((x) => !near.reads.includes(x))] : [...gone.reads.filter((x) => !near.reads.includes(x)), ...near.reads];
  for (const it of keep) near.items = insertItem(near.items, it);
  return n;
}
export const nearOf = (d, uid) => { const i = at(d, uid); return d.sprints[i > 0 ? i - 1 : 1]?.uid || null; };
export function moveSprint(d, uid, index) {
  const i = at(d, uid);
  const to = Math.max(0, Math.min(d.sprints.length - 1, index));
  if (i < 0 || i === to) return d;
  const n = clone(d);
  const [s] = n.sprints.splice(i, 1);
  n.sprints.splice(to, 0, s);
  return n;
}
export function patchSprint(d, uid, patch) {
  const i = at(d, uid);
  if (i < 0 || Object.entries(patch).every(([k, v]) => d.sprints[i][k] === v)) return d;
  const n = clone(d);
  n.sprints[i] = { ...n.sprints[i], ...patch };
  return n;
}
// من التلقائي إلى اليدوي: يبقى كل سبرنت لمن كان يتلقاه بالحساب، ويتغير ما اختير وحده
function freeze(n, fors) {
  if (!n.settings.auto) return;
  n.settings.auto = false;
  n.sprints.forEach((s, i) => { s.for = fors[i] ? [...fors[i]] : null; });
}
/** من يتلقى السبرنت: 'auto' الحساب للبرنامج كله، أو null للجميع، أو قائمة مسارات */
export function setFor(d, ctx, uid, who) {
  if (who === 'auto') return setSettings(d, { auto: true });
  const n = clone(d);
  freeze(n, analyse(d, ctx).fors);
  n.sprints[at(n, uid)].for = !who || who.length >= TRACK_KEYS.length ? null : TRACK_KEYS.filter((k) => who.includes(k));
  return n;
}
export function setSettings(d, patch, fors = null) {
  const next = { ...d.settings, ...patch };
  if (Object.keys(next).every((k) => next[k] === d.settings[k])) return d;
  const n = clone(d);
  if (patch.auto === false && fors) freeze(n, fors);
  n.settings = next;
  // «سبرنت 6» يتبع اسم الوحدة الجديد، والاسم الذي كتبه المدير يبقى
  if (patch.unit && patch.unit !== d.settings.unit) {
    const old = d.settings.unit;
    n.sprints.forEach((s) => { if (autoTitle(s.title_ar, old)) s.title_ar = `${patch.unit} ${s.title_ar.slice(old.length + 1)}`; });
  }
  return n;
}

// ── تغيير العدد بتوزيع المحتوى تلقائيًا ──
// أسماء القوالب وأسئلتها، ليُعرف ما كتبه المدير فيبقى، وما جاء من القالب فيتبع التوزيع الجديد
const defaults = (() => {
  let memo = null;
  return () => {
    if (!memo) {
      memo = { titles: new Set(), asks: new Set() };
      for (let n = 1; n <= SPRINT_MAX; n++) for (const s of distribute(n, { modules: [], models: [], labs: [] })) { memo.titles.add(s.title_ar); if (s.ask) memo.asks.add(s.ask); }
    }
    return memo;
  };
})();
/** «سبرنت 2»: اسم وضعته اللوحة لا المدير */
export const autoTitle = (t, unit) => String(t || '').startsWith(`${unit} `) && /^\d+$/.test(String(t).slice(unit.length + 1));
const ownTitle = (t, unit) => !!t && !defaults().titles.has(t) && !autoTitle(t, unit);
export const sessions = (it) => Math.max(1, Math.round(Number(it.config?.sessions_required) || 1));
const withSessions = (it, k) => {
  if (sessions(it) === k) return it;
  const max = Number(it.config?.max_sessions);
  return { ...it, config: { ...it.config, sessions_required: k, ...(max > 0 && max < k ? { max_sessions: k } : {}) } };
};

/** يغيّر العدد ويوزع المحتوى من جديد. كل باب وفصل وأداة يُعرف بمفتاحه فيبقى صفه نفسه، والجلسات بمجموعها، والأيام الحية وما أضافه
 * المدير بموضعها النسبي. السبرنت الباقي يحتفظ بمفتاحه، والعائد يستعيد مفتاحه المحفوظ */
export function setCount(d, ctx, count) {
  const n = Math.max(1, Math.min(SPRINT_MAX, Math.round(Number(count) || 1)));
  const old = d.sprints;
  const next = clone(d);
  const used = new Set(old.map((s) => s.key).filter(Boolean));
  const spare = ctx.keys.filter((k) => !used.has(k));
  const days = old[old.length - 1]?.duration_days || 14;
  next.sprints = Array.from({ length: n }, (_, i) => {
    const s = old[i];
    if (s) return { ...s, reads: [], items: [] };
    const key = spare.shift() || null;
    return { uid: key ? `s:${key}` : nextUid(next), key, title_ar: '', ask: '', duration_days: days, for: null, reads: [], items: [] };
  });
  const reads = new Set(old.flatMap((s) => s.reads));
  const all = old.flatMap((s, i) => s.items.map((it) => ({ it, i })));
  const docs = new Map(all.filter((x) => x.it.kind === 'model').map((x) => [x.it.config?.model_key, x]));
  const labs = new Map(all.filter((x) => x.it.kind === 'lab').map((x) => [x.it.config?.lab_key, x]));
  // الموضع النسبي: الأول أول والأخير أخير وما بينهما بنسبته
  const slot = (i) => (old.length < 2 ? 0 : Math.round((i * (n - 1)) / (old.length - 1)));
  // التوزيع على ما في البرنامج الآن وحده: ما أخرجه المدير لا يعود بتغيير العدد
  const mine = { modules: ctx.library.modules.filter((m) => reads.has(m.id)), models: ctx.library.models.filter((m) => docs.has(m.key)), labs: ctx.library.labs.filter((m) => labs.has(m.key)) };
  let parts = distribute(n, mine, ctx.loads, d.settings.unit);
  const units = (p) => [...p.reads.map((k) => ['reads', k]), ...p.docs.map((k) => ['docs', k])];
  const flat = parts.flatMap(units);
  if (parts.some((p) => !units(p).length) && flat.length >= n) {
    // عدد أكبر من قطع القالب: يُقسم المحتوى نفسه بترتيبه على حمله، فلا يبقى سبرنت فارغ
    const w = flat.map(([t, k]) => 1 + TRACK_KEYS.reduce((a, tr) => a + (Number(ctx.loads[tr]?.[t === 'reads' ? 'read' : 'write']?.[k]) || 0), 0));
    parts = partition(w, n).map((g, i) => ({ ...parts[i], reads: g.filter((x) => flat[x][0] === 'reads').map((x) => flat[x][1]), docs: g.filter((x) => flat[x][0] === 'docs').map((x) => flat[x][1]) }));
  }
  const placed = new Set();
  parts.forEach((p, i) => {
    const s = next.sprints[i];
    s.reads = [...p.reads];
    for (const [map, keys] of [[labs, p.labs], [docs, p.docs]]) for (const k of keys) { const x = map.get(k); if (x) { s.items.push(x.it); placed.add(x.it.uid); } }
    if (!ownTitle(s.title_ar, d.settings.unit)) s.title_ar = p.title_ar;
    if (!s.ask || defaults().asks.has(s.ask)) s.ask = p.ask;
  });
  // باب خارج القالب (أضيف إلى الكتاب بعده)
  const got = new Set(next.sprints.flatMap((s) => s.reads));
  old.forEach((s, i) => { for (const id of s.reads) if (!got.has(id)) { got.add(id); next.sprints[slot(i)].reads = insertRead(ctx, next.sprints[slot(i)].reads, id); } });
  const coach = [];
  const live = [];
  for (const x of all) {
    if (placed.has(x.it.uid)) continue;
    if (x.it.kind === 'coaching' && x.it.required && !isSystem(x.it)) coach.push(x.it);
    else if (x.it.kind === 'workshop') live.push(x);
    else next.sprints[slot(x.i)].items.push(x.it);
  }
  // اليوم الحي يبقى حيث هو ما بقي سبرنته، فلا ينتقل من مشترك إلى ما لا يصل الجميع
  for (const x of live) next.sprints[Math.min(x.i, n - 1)].items.push(x.it);
  spreadCoaching(next, coach);
  next.sprints.forEach((s) => { s.items = inOrder(s.items); });
  return next;
}
/** هل رُتّب المحتوى باليد؟ أي هل يغيّر التوزيع الآلي على العدد نفسه موضع باب أو فصل أو أداة أو يوم أو جلسة */
export function arranged(d, ctx) {
  if (!d.sprints.length) return false;
  // الترتيب داخل السبرنت من عمل اليد أيضًا، بما يُرى منه (الأفعال الخمسة)
  const of = (x) => JSON.stringify(x.sprints.map((s) => [s.reads, inOrder(s.items).map((it) => (it.kind === 'coaching' ? `c${sessions(it)}` : it.uid))]));
  return of(d) !== of(setCount(d, ctx, d.sprints.length));
}
// الجلسات بمجموعها: صف لكل سبرنت ما كفت، والمحفوظ منها لا يُحذف ولو زاد على العدد (يجتمع اثنان في سبرنت)
function spreadCoaching(next, coach) {
  if (!coach.length) return;
  const n = next.sprints.length;
  const total = coach.reduce((a, x) => a + sessions(x), 0);
  const saved = coach.filter((x) => x.id);
  const hosts = Math.min(n, total);
  if (saved.length > hosts) {
    const groups = partition(saved.map(() => 1), n);
    const extra = total - saved.reduce((a, x) => a + sessions(x), 0);
    groups.forEach((g, i) => g.forEach((k) => next.sprints[i].items.push(k === saved.length - 1 ? withSessions(saved[k], sessions(saved[k]) + extra) : saved[k])));
    return;
  }
  const split = total === 7 && n <= 7 ? sessionSplit(n) : Array.from({ length: hosts }, (_, i) => Math.floor(total / hosts) + (i < total % hosts ? 1 : 0));
  const fresh = coach.filter((x) => !x.id);
  for (let i = 0; i < hosts; i++) {
    const it = saved[i] || fresh.shift() || { ...coach[coach.length - 1], uid: nextUid(next), id: null, code: null };
    next.sprints[i].items.push(withSessions(it, split[i] || 1));
  }
}
const RANK = Object.fromEntries(VERBS.map(([k], i) => [k, i]));
const inOrder = (items) => items.map((x, i) => [x, i]).sort((a, b) => RANK[verbOf(a[0].kind)] - RANK[verbOf(b[0].kind)] || a[1] - b[1]).map(([x]) => x);

// ── الرفض بسببه وحله ──
/** هل يُقبل الإفلات؟ {} مقبول، وإلا { no: السبب، fixes: [{ label, to?, all?, force? }] }. to: معرّف سبرنت، أو null للمكتبة، أو 'admission' أو 'impact' */
export function refusal(d, ctx, an, what, to) {
  const first = d.sprints[0], last = d.sprints[d.sprints.length - 1];
  if (to === 'admission') return { no: 'القبول لتحديد المستوى فقط، فلا يوضع فيه محتوى.', fixes: [{ label: `ضعه في «${sprintName(d, 0)}»`, to: first?.uid }] };
  if (to === 'impact') return { no: 'هذه المراحل بعد التأهيل، وتُحرَّر من محرر الرحلة.', fixes: [{ label: `ضعه في «${sprintName(d, d.sprints.length - 1)}»`, to: last?.uid }] };
  const it = what.type === 'item' ? itemBy(d, what.uid) : null;
  if (to === null) {
    if (isSystem(it)) return { no: `«${it.title_ar}» يحسمه النظام من حالة المشارك، فلا يُخرج من البرنامج.`, fixes: d.sprints.length > 1 ? [{ label: 'انقله بدل ذلك', sheet: true }] : [{ label: 'أبقه في مكانه', keep: true }] };
    return {};
  }
  const i = at(d, to);
  const kind = it?.kind || (what.type === 'part' ? what.key : what.kind);
  if (kind === 'workshop' && an.fors[i] && homeOf(d, what) !== to) {
    const miss = TRACK_KEYS.length - an.fors[i].length;
    let shared = -1;
    an.fors.forEach((f, j) => { if (!f) shared = j; });
    return { no: `«${sprintName(d, i)}» لا يصل ${tracksAr(miss)} من ${TRACK_COUNT}، واليوم الحي للجميع عادة.`,
      fixes: [...(shared >= 0 ? [{ label: `ضعه في «${sprintName(d, shared)}»`, to: d.sprints[shared].uid }] : [{ label: `اجعل «${sprintName(d, i)}» للجميع`, all: to }]), { label: 'ضعه هنا لمن يتلقاه', to, force: true }] };
  }
  return {};
}
export const removeRefusal = (d) => (d.sprints.length < 2
  ? { no: `يبقى في البرنامج ${unitCount(1, d.settings.unit)} على الأقل.`, fixes: [{ label: 'أفرغه إلى المكتبة', empty: true }] } : null);
export const addRefusal = (d) => (d.sprints.length >= SPRINT_MAX
  ? { no: `الحد ${SPRINT_MAX} في البرنامج الواحد.`, fixes: [{ label: `ادمج الأخير في «${sprintName(d, d.sprints.length - 2)}»`, merge: true }] } : null);
export function emptySprint(d, uid) {
  const n = clone(d);
  const s = n.sprints[at(n, uid)];
  s.reads = []; s.items = s.items.filter(isSystem);
  return n;
}

// ── إصلاح الملاحظات بنقرة ──
export const FIX_AR = Object.freeze({ add: 'أضفه', all: 'اجعله للجميع', dedupe: 'أبقِ الأول', remove: 'احذفه', place: 'ضعها في أماكنها', place_docs: 'ضعها في أماكنها', heavy: 'وازن التوزيع', title: 'اكتب الاسم', same_title: 'غيّر الاسم' });
export const fixOf = (x) => x.fix || (['heavy', 'title', 'same_title'].includes(x.code) ? x.code : null);
/** ما فُعل بإصلاح الملاحظة، كما تقوله رسالته */
export const FIXED_AR = Object.freeze({ add: 'أُضيف ما ينقص.', all: 'صار للجميع.', dedupe: 'بقي الأول، وأُخرج المكرر.', remove: 'حُذف.', place: 'وُضعت الأبواب في أماكنها.', place_docs: 'وُضعت الفصول في أماكنها.' });
const heavyOf = (d, ctx) => analyse(d, ctx).issues.filter((x) => x.code === 'heavy').length;
/** تخفيف سبرنت يتجاوز السقف: { again: true } إن كفى توزيع العدد نفسه من جديد، وإلا { count } أقل عدد لا يتجاوزه أحد، وإلا { cap }
 * السقف الذي يسع المحتوى كما هو. فلا تُعرض زيادة لا تكفي، ولا يبقى المدير بلا مخرج */
export function lighten(d, ctx) {
  const now = heavyOf(d, ctx);
  if (heavyOf(setCount(d, ctx, d.sprints.length), ctx) < now) return { again: true };
  for (let n = d.sprints.length + 1; n <= SPRINT_MAX; n++) if (!heavyOf(setCount(d, ctx, n), ctx)) return { count: n };
  const { range } = analyse(d, ctx);
  return { cap: Math.min(40, Math.ceil(Math.max(...range.map((r) => r.hi)) * 2) / 2) };
}
/** المسودة بعد إصلاح الملاحظة. تسمية السبرنت تُركز حقله في الشاشة، فلا مسودة لها */
export function fixIssue(d, ctx, issue) {
  const fix = fixOf(issue);
  const uid = issue.at != null ? d.sprints[issue.at]?.uid : null;
  if (fix === 'add') return addSprint(d);
  if (fix === 'all') return uid ? setFor(d, ctx, uid, null) : setSettings(d, { auto: true });
  if (fix === 'remove') return removeSprint(d, uid);
  if (fix === 'heavy') return setCount(d, ctx, d.sprints.length);
  if (fix === 'dedupe') {
    const n = clone(d);
    const got = new Set();
    // المكرر الأول يبقى، والمحفوظ بمعرّفه يسبق غير المحفوظ فلا يضيع تقدم
    const saved = new Set(n.sprints.flatMap((s) => s.items).filter((x) => x.kind === 'model' && x.id).map((x) => x.config?.model_key));
    n.sprints.forEach((s) => {
      s.reads = s.reads.filter((k) => !got.has(`r:${k}`) && got.add(`r:${k}`));
      s.items = s.items.filter((x) => {
        if (x.kind !== 'model') return true;
        const k = x.config?.model_key;
        if (got.has(`m:${k}`) || (!x.id && saved.has(k))) return false;
        got.add(`m:${k}`);
        return true;
      });
    });
    return n;
  }
  if (fix === 'place' || fix === 'place_docs') {
    const lib = libraryOf(d, ctx);
    const parts = distribute(d.sprints.length, ctx.library, ctx.loads, d.settings.unit);
    const list = fix === 'place' ? lib.reads : lib.docs.filter((x) => x.chapter);
    return list.reduce((acc, x) => {
      const i = parts.findIndex((p) => (x.type === 'read' ? p.reads : p.docs).includes(x.key));
      return place(acc, ctx, x, acc.sprints[i < 0 ? acc.sprints.length - 1 : i].uid);
    }, d);
  }
  return null;
}

// ── الحفظ ──
/** جسم admin.sprint-save بلا البرنامج والبصمة */
export function payloadOf(d, ctx) {
  const { fors } = analyse(d, ctx);
  const { unit, cap, min, auto } = d.settings;
  return {
    settings: { unit: unit || SPRINT_UNIT_DEFAULT, cap: cap ?? SPRINT_CAP_DEFAULT, min: min ?? SPRINT_MIN_DEFAULT, auto: auto !== false },
    sprints: d.sprints.map((s, i) => ({
      key: s.key, title_ar: String(s.title_ar || '').trim(), ask: String(s.ask || '').trim(), duration_days: Number(s.duration_days) || 0, for: fors[i], reads: [...s.reads],
      items: s.items.map((x) => ({ id: x.id, kind: x.kind, title_ar: x.title_ar, required: x.required, config: x.config, dimension: x.dimension, level: x.level, needs_review: x.needs_review, help_ar: x.help_ar })),
    })),
  };
}
/** هل محتوى هذا السبرنت (أبوابه وبنوده) هو المحفوظ نفسه؟ الترتيب والاسم لا يغيّران ما عمله المشارك */
export function sameContent(saved, s) {
  const was = saved?.sprints.find((x) => x.key === s.key);
  const of = (x) => JSON.stringify([[...x.reads].sort(), x.items.map((it) => String(it.id || it.uid)).sort()]);
  return !!was && of(was) === of(s);
}
// العرض وترتيب المشارك مجموعان بالأفعال الخمسة، فترتيب بطاقة توجيه قبل وثيقة أو بعدها ليس تعديلًا: يُوقَّع ما يُرى وحده
export function signature(d, ctx) {
  const p = payloadOf(d, ctx);
  return JSON.stringify({ ...p, sprints: p.sprints.map((s) => ({ ...s, items: inOrder(s.items) })) });
}
/** اللوحة بعد حفظها: الصفوف وبصمتها من الخادم، وإعداداتها من الصفوف نفسها، فلا يعود اسم وحدة أو سقف قديم مع الحفظ التالي */
export const afterSave = (board, r) => {
  const next = { ...board, stamp: r.stamp, milestones: r.milestones ?? board.milestones, published: r.published ?? null, stages: r.stages, requirements: r.requirements, settings: sprintSettings(r.stages) };
  if (!board.pulse) return next;
  // رأي السابقين لا ينتقل إلى محتوى حُفظ بعدهم
  const was = draftFrom(board);
  return { ...next, pulse: Object.fromEntries(draftFrom(next).sprints.filter((s) => board.pulse[s.key] && sameContent(was, s)).map((s) => [s.key, board.pulse[s.key]])) };
};

/** ما غيّره غيرك بين لوحة فتحتها ولوحة الآن: أسماء السبرنتات التي أضيفت أو حُذفت أو تغيّر فيها شيء */
export function othersChanges(was, now) {
  const of = (b) => new Map(draftFrom(b).sprints.map((s) => [s.key, s]));
  const [a, b] = [of(was), of(now)];
  const out = [];
  for (const [k, s] of b) if (!a.has(k)) out.push(`أضاف «${s.title_ar}»`); else if (JSON.stringify(a.get(k)) !== JSON.stringify(s)) out.push(`عدّل «${s.title_ar}»`);
  for (const [k, s] of a) if (!b.has(k)) out.push(`حذف «${s.title_ar}»`);
  return out;
}

// ── ما حول التأهيل: للعرض وحده ──
export function around(stages) {
  const rest = (stages || []).filter((s) => !isSprint(s));
  const service = rest.filter((s) => stageRules(s).lane === 'service');
  const admission = rest.filter((s) => !service.includes(s) && stagePhase(s) === 'admission');
  return { admission, service, after: rest.filter((s) => !service.includes(s) && !admission.includes(s)) };
}
export { SPRINT_CAP_SLACK, SPRINT_MAX, TRACK_KEYS, isSprint };
