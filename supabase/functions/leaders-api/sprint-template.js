// قوالب برنامج السبرنتات: نقطة بداية مملوءة تُعدَّل كلها بعد الإنشاء. لا شيء هنا يُقرأ بعد إنشاء البرنامج: الصفوف هي المصدر.
// نقي: يأخذ برنامجًا قائمًا (القبول والأثر والخدمات منه كما هي) والمكتبة، ويعيد صفوف برنامج جديد بلا معرّفات قاعدة.
import { GATE_STAGE_KEYS, stagePhase, stageRules } from './journey.js';
import { autoCounts, cleanSprintRule, isSprint, SPRINT_CAP_DEFAULT, SPRINT_MAX, SPRINT_MIN_DEFAULT, SPRINT_UNIT_DEFAULT, sprintHours, TRACK_KEYS, tracksAt } from './sprint.js';

export const SPRINT_TEMPLATES = Object.freeze([
  Object.freeze({ key: 'leader', title: 'قيادي متكامل', note: 'خمسة سبرنتات، كل منها يجمع المشاريع والأثر والقيادة، ويُحسب عدد كل مشارك من مستواه', count: 5 }),
  Object.freeze({ key: 'intensive', title: 'مكثف', note: 'المحتوى نفسه في ثلاثة سبرنتات للجميع', count: 3 }),
  Object.freeze({ key: 'blank', title: 'فارغ', note: 'القبول والأثر جاهزان، وتبني السبرنتات من المكتبة', count: 1 }),
]);

/** مدة السبرنت من القالب بالأيام: يقرؤها المولّد ومساعد الاختيار في الإدارة (journey-advice.js) */
export const SPRINT_DAYS = 14;

// المحتوى بترتيبه: عشر قطع، كل منها يجمع الأطر الثلاثة ما أمكن. تُقسم على أي عدد بلا تغيير ترتيبها
const PIECES = Object.freeze([
  { ch: ['intro', 'ch1'], docs: ['initiative-charter'], labs: [], base: 0 },
  { ch: ['ch2'], docs: ['options-analysis', 'theory-of-change', 'stakeholder-map'], labs: ['stakeholder-map'], base: 0 },
  { ch: ['ch3'], docs: ['milestone-register', 'wbs'], labs: [], base: 1 },
  { ch: ['ch4'], docs: ['benefits-register'], labs: ['raci-delegation'], base: 1 },
  { ch: ['labs'], docs: ['schedule', 'evidence-plan'], labs: ['schedule-critical-path'], base: 2 },
  { ch: ['close'], docs: ['governance'], labs: [], base: 2 },
  { ch: ['ch5'], docs: ['raid', 'cost-plan', 'procurement'], labs: ['indicator-check'], base: 3 },
  { ch: [], docs: ['change-sustain', 'roadmap'], labs: [], base: 3 },
  { ch: ['ch6'], docs: ['stage-gate', 'value-for-money'], labs: ['red-gate'], base: 4 },
  { ch: [], docs: ['development-plan', 'portfolio-review'], labs: [], base: 4 },
]);
// والثالث معلم إتمامه: بما أُنجز لا باسم السبرنت، فلا يكذب بعد إعادة التسمية. بلا معالم لا تكتمل أدلة التقييم الختامي
const NAMES = Object.freeze([
  ['الجدوى', 'لماذا هذه المبادرة، ولمن؟', 'سبب المبادرة وأصحابها مكتوبان'], ['البناء', 'ماذا نبني، وما قيمته؟', 'المعالم والمنافع مسجلة'],
  ['الضبط', 'متى، وكيف نثبت، ومن يقرر؟', 'الجدول وخطة الأدلة والحوكمة جاهزة'], ['الصمود', 'بكم، وما الذي قد يعيقنا؟', 'المخاطر والتكلفة محسوبة'],
  ['الدفاع', 'هل تستحق القرار؟', 'المبادرة جاهزة لقرار الاعتماد'],
]);
// جلسات التوجيه سبع في المجموع أيًا كان العدد
const SESSIONS = 7;
const SESSION_SPLIT = Object.freeze({ 3: [2, 2, 3], 4: [2, 2, 2, 1], 5: [2, 1, 2, 1, 1] });
export const sessionSplit = (n) => SESSION_SPLIT[n] || Array.from({ length: n }, (_, i) => Math.floor(SESSIONS / n) + (i < SESSIONS % n ? 1 : 0));

/** يقسم أوزانًا متتابعة على n مجموعات متجاورة بأصغر حمل أقصى، بلا مجموعة فارغة ما وُجد ما يكفي @param {number[]} weights @param {number} n @returns {number[][]} فهارس كل مجموعة */
export function partition(weights, n) {
  const k = Math.max(1, Math.min(n, weights.length || 1));
  const sum = [0]; for (const w of weights) sum.push(sum[sum.length - 1] + w);
  const best = Array.from({ length: k + 1 }, () => new Array(weights.length + 1).fill(Infinity));
  const cut = Array.from({ length: k + 1 }, () => new Array(weights.length + 1).fill(0));
  best[0][0] = 0;
  for (let g = 1; g <= k; g++) for (let i = g; i <= weights.length; i++) for (let j = g - 1; j < i; j++) {
    const v = Math.max(best[g - 1][j], sum[i] - sum[j]);
    if (v < best[g][i] - 1e-9) { best[g][i] = v; cut[g][i] = j; }
  }
  const out = [];
  for (let g = k, i = weights.length; g > 0; g--) { const j = cut[g][i]; out.unshift(Array.from({ length: i - j }, (_, x) => j + x)); i = j; }
  while (out.length < n) out.push([]);
  return out;
}

/** يوزع محتوى الكتاب والوثيقة على n سبرنت: [{ title_ar, ask, reads, docs, labs }]. خمسة = التقسيم المعتمد، وغيرها أقرب توازن
 * library: { modules: [{id, dimension, chapter_key}], models: [{key}], labs: [{key}] } @param {number} n */
export function distribute(n, library, loads = {}, unit = SPRINT_UNIT_DEFAULT) {
  const count = Math.max(1, Math.min(SPRINT_MAX, Math.round(Number(n) || 1)));
  const has = new Set((library.models || []).filter((m) => m.active !== false).map((m) => m.key));
  const lab = new Set((library.labs || []).filter((x) => x.active !== false).map((x) => x.key));
  let pieces = PIECES.map((p) => ({
    ...p, reads: p.ch.flatMap((c) => (library.modules || []).filter((m) => m.chapter_key === c).map((m) => m.id)),
    docs: p.docs.filter((k) => has.has(k)), labs: p.labs.filter((k) => lab.has(k)),
  }));
  const weight = (p) => TRACK_KEYS.reduce((a, k) => a + sprintHours([p], loads[k], 1)[0], 0) || 1;
  // عدد أكبر من القطع: تُقسم القطعة الأكثر فصولًا، فلا يخرج سبرنت فارغ
  while (pieces.length < count) {
    const i = pieces.reduce((a, p, x) => (p.docs.length > pieces[a].docs.length ? x : a), 0);
    if (pieces[i].docs.length < 2) break;
    pieces = [...pieces.slice(0, i), { ...pieces[i], docs: pieces[i].docs.slice(0, -1) }, { ...pieces[i], ch: [], reads: [], labs: [], docs: pieces[i].docs.slice(-1) }, ...pieces.slice(i + 1)];
  }
  const groups = count === 5 ? [0, 1, 2, 3, 4].map((b) => pieces.map((p, i) => (p.base === b ? i : -1)).filter((i) => i >= 0)) : partition(pieces.map(weight), count);
  const used = new Set();
  return groups.map((g, i) => {
    // الاسم من أول قطعة لم يُستعمل اسمها، وإلا رقم الوحدة. الأخير في التقسيم الأقل من خمسة هو «الدفاع» لأنه يحمله
    const prefer = count === 1 ? -1 : count < 5 && i === groups.length - 1 && g.length ? pieces[g[g.length - 1]].base : g.length ? pieces[g[0]].base : -1;
    const at = (count === 1 ? [] : [prefer, ...g.map((x) => pieces[x].base)]).find((b) => b >= 0 && !used.has(b));
    if (at != null) used.add(at);
    return {
      title_ar: at != null ? NAMES[at][0] : `${unit} ${i + 1}`, ask: at != null ? NAMES[at][1] : '', mark: at != null ? NAMES[at][2] : '',
      reads: g.flatMap((x) => pieces[x].reads), docs: g.flatMap((x) => pieces[x].docs), labs: g.flatMap((x) => pieces[x].labs),
    };
  });
}

const codeMaker = (used) => (base) => { let c = base, i = 2; while (used.has(c)) c = `${base}-${i++}`; used.add(c); return c; };

/** صفوف بنود سبرنت من محتواه، بلا معرّفات. code: مولد رموز فريدة في البرنامج */
export function sprintRequirements({ stage_key, n, reads = [], docs = [], labs = [], sessions = 0, day = false }, library, code) {
  const title = new Map([...(library.models || []), ...(library.labs || [])].map((x) => [x.key, x.title_ar]));
  let sort = 0;
  const row = (c, kind, title_ar, config, required = true) => ({ stage_key, code: code(`S${n}-${c}`), kind, title_ar, config, required, needs_review: false, active: true, dimension: null, level: null, help_ar: null, sort: (sort += 10) });
  return [
    ...(reads.length ? [row('READ', 'reading', 'أبواب الكتاب', { scope: 'list', quiz: true, module_ids: [...reads] })] : []),
    ...(day ? [row('DAY', 'workshop', 'اليوم الحي', { sessions_required: 1, verify: 'qr', minutes: 360 })] : []),
    ...labs.map((k) => row(`LAB-${k}`, 'lab', title.get(k) || 'أداة المختبر', { lab_key: k, accept: 'mastery' }, false)),
    ...docs.map((k) => row(`DOC-${k}`, 'model', title.get(k) || k, { model_key: k, accept: k === 'initiative-charter' ? 'reviewed' : 'submitted' })),
    ...(sessions > 0 ? [row('COACH', 'coaching', 'جلسات التوجيه', { sessions_required: sessions, minutes: 60, mode: 'online' })] : []),
  ];
}

// ما يُنقل من بنود التأهيل القائمة برمزه لأن النظام أو المستشار يقرؤه: أول سبرنت، أو الأخير، أو يوم الختام
const CARRY = Object.freeze({ 'T-AGREE': 'first', 'T-360': 'first', 'L-DIRECT': 'last', 'T-REACT': 'closing' });
export const CLOSING_MODELS = Object.freeze(['impact-report', 'transformation-story']);

/** برنامج سبرنتات كامل من قالب.
 * source: { stages, requirements, milestones } البرنامج الذي يُؤخذ منه القبول والأثر والخدمات
 * stamp: جزء فريد لمفاتيح المراحل (وقت الإنشاء)
 * @param {{ template?: string, count?: number, source: any, library: any, loads?: any, unit?: string, cap?: number, min?: number, days?: number, stamp: string }} o */
export function sprintProgram({ template = 'leader', count, source, library, loads = {}, unit = SPRINT_UNIT_DEFAULT, cap = SPRINT_CAP_DEFAULT, min = SPRINT_MIN_DEFAULT, days = SPRINT_DAYS, stamp }) {
  const t = SPRINT_TEMPLATES.find((x) => x.key === template);
  if (!t) throw new Error('قالب غير معروف');
  const n = Math.max(1, Math.min(SPRINT_MAX, Math.round(Number(count) || t.count)));
  const blank = t.key === 'blank';
  const parts = blank ? Array.from({ length: n }, (_, i) => ({ title_ar: `${unit} ${i + 1}`, ask: '', reads: [], docs: [], labs: [] })) : distribute(n, library, loads, unit);
  const live = (source.stages || []).filter((s) => s.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const lane = (s) => stageRules(s).lane || 'stage';
  const before = live.filter((s) => GATE_STAGE_KEYS.includes(s.key) || (stagePhase(s) === 'admission' && lane(s) === 'stage'));
  const after = live.filter((s) => !before.includes(s) && (stagePhase(s) === 'impact' || lane(s) === 'service') && !isSprint(s));
  const counts = blank ? null : autoCounts(parts, loads, { cap, min }).counts;
  const keys = parts.map((_, i) => `sp-${stamp}-${i + 1}`);
  const closing = `sp-${stamp}-end`;
  const base = { duration_label: '', description_ar: null, activities_ar: null, outcome_ar: null, mode: null, mode_note_ar: null, builds_on_ar: null, active: true };
  const sprints = parts.map((p, i) => ({
    ...base, key: keys[i], title_ar: p.title_ar, phase: 'qualification', duration_days: days,
    rules: { sprint: cleanSprintRule({ ask: p.ask, unit, cap, min, ...(counts && tracksAt(counts, i) ? { for: tracksAt(counts, i) } : {}) }) },
  }));
  const end = { ...base, key: closing, title_ar: 'يوم الختام', phase: 'qualification', duration_days: 1, rules: {} };
  const kept = new Set([...before, ...after].map((s) => s.key));
  // مرجع لمرحلة لم تُنقل: إلى أول سبرنت (بداية التأهيل) أو يوم الختام (نهايته)
  const first = (source.stages || []).find((s) => stagePhase(s) === 'qualification' && lane(s) === 'stage')?.key;
  const ref = (k) => (kept.has(k) ? k : k === first ? keys[0] : closing);
  const relink = (s) => {
    const r = { ...(s.rules || {}) };
    if (Array.isArray(r.after)) r.after = [...new Set(r.after.map(ref))];
    if (r.with) r.with = ref(r.with);
    if (r.due_before) r.due_before = ref(r.due_before);
    if (Array.isArray(r.any)) r.any = r.any.map((c) => (c?.type === 'stage_done' ? { ...c, stage: ref(c.stage) } : c));
    if (typeof r.until === 'string' && r.until.startsWith('stage:')) r.until = `stage:${ref(r.until.slice(6))}`;
    return { ...s, rules: r };
  };
  const strip = ({ program_id: _p, created_at: _c, updated_at: _u, updated_by: _b, ...s }) => s;
  const stages = [...before, ...sprints, end, ...after].map((s, i) => ({ ...strip(relink(s)), sort: i + 1 }));

  const liveReqs = (source.requirements || []).filter((r) => r.active !== false);
  const carried = liveReqs.filter((r) => kept.has(r.stage_key));
  const used = new Set(carried.map((r) => r.code));
  const code = codeMaker(used);
  const split = sessionSplit(n);
  const noId = (r) => { const { id: _i, ...rest } = strip(r); return rest; };
  const requirements = [
    ...carried.map(noId),
    ...parts.flatMap((p, i) => (blank ? [] : sprintRequirements({ stage_key: keys[i], n: i + 1, ...p, sessions: split[i], day: !counts || !tracksAt(counts, i) }, library, code))),
    ...liveReqs.filter((r) => CARRY[r.code] && !kept.has(r.stage_key) && !(blank && CARRY[r.code] !== 'closing')).map((r) => {
      used.add(r.code);
      const to = { first: keys[0], last: keys[n - 1], closing }[CARRY[r.code]];
      // الإتمام بتسليم المشارك لا باعتماد غيره (التصور 5.5)
      return { ...noId(r), ...(r.kind === 'model' && r.config?.accept === 'reviewed' ? { config: { ...r.config, accept: 'submitted' } } : {}), stage_key: to, sort: 500 + (Number(r.sort) || 0) };
    }),
    { stage_key: closing, code: code('CLOSE-DAY'), kind: 'workshop', title_ar: 'حضور يوم الختام وعرض مبادرتك', config: { sessions_required: 1, verify: 'qr', minutes: 360 }, required: true, needs_review: false, active: true, dimension: null, level: null, help_ar: null, sort: 10 },
  ];
  // تقرير الأثر وقصة التحول بعد التنفيذ: في المرحلة التي تُعتمد فيها الوثيقة
  const last = requirements.find((r) => r.kind === 'capstone' && !r.config?.sections?.length)?.stage_key || after.find((s) => lane(s) === 'stage')?.key;
  const models = new Map((library.models || []).filter((m) => m.active !== false).map((m) => [m.key, m]));
  if (last) CLOSING_MODELS.filter((k) => models.has(k)).forEach((k, i) => requirements.push({
    stage_key: last, code: code(`I-${k}`), kind: 'model', title_ar: models.get(k).title_ar, config: { model_key: k, accept: 'submitted' }, required: true, needs_review: false, active: true, dimension: null, level: null, help_ar: null, sort: 200 + i,
  }));
  const mark = (stage_key, title_ar, i) => ({ stage_key, title_ar, description_ar: null, anchor: 'stage_end', offset_days: 0, complete: 'stage', active: true, sort: 100 + i });
  const milestones = [...(source.milestones || []).filter((m) => m.active !== false && (!m.stage_key || kept.has(m.stage_key))).map(noId),
    ...parts.flatMap((p, i) => (p.mark ? [mark(keys[i], p.mark, i)] : [])), mark(closing, 'عرض المبادرة في يوم الختام', n)];
  return { stages, requirements, milestones, capstone_settings: { closing_for: 'all' } };
}
