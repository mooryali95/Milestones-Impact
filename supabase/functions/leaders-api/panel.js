// ════════════════════════════════════════════════════════════════
// لجنة التحكيم الديناميكية لوثيقة المبادرة (التصور المعتمد 2026-12-06، المرحلة الأولى): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// الإعدادات صف لكل دفعة (cohort_panels)، وغيابه يعني اللجنة مطفأة فيمضي مسار المقرّر الواحد القائم كما هو.
// حالة الدعوة والرئيس وطاقة المحكّم تُحسب عند القراءة ولا تُخزَّن. التجميع بالمتوسط لكل معيار ثم بوزن المعيار (rubricScore).
// قاعدة عدم التوقف: panelStep يقرر الخطوة التالية لكل مبادرة عند القراءة وفي النبضة كل ساعة، فكل مبادرة مسندة تصل حالة نهائية
// خلال «المهلة + المهلة الإضافية + ساعة» من الإسناد: تُجمَّع مما سُلّم، أو تعود إلى مسار المقرّر الواحد إن لم يُسلَّم شيء.
// اللجنة لا تمنع التقييم أبدًا، ولا يدخل الرأي الثاني ولا تجاوز الإدارة في المتوسط.

export const PANEL_DEFAULTS = Object.freeze({
  enabled: false, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2, spread_threshold: 20,
  call_closes_at: null, call_closed: false, call_announced_at: null, chair_expert_id: null, brief_note: null,
});
export const PANEL_QUORUM = 1;
export const PANEL_REMIND_HOURS = 48;
// النتيجة المؤقتة (أقل من المطلوب) تُنشر للمشارك تلقائيًا بعد 72 ساعة ما لم تتدخل الإدارة (قرار المالك)
export const PANEL_PROVISIONAL_HOURS = 72;
export const MEMBER_STATUSES = Object.freeze(['invited', 'volunteered', 'accepted', 'declined']);
export const ASSIGNMENT_STATUSES = Object.freeze(['assigned', 'submitted', 'released']);
export const RELEASE_REASONS = Object.freeze(['cannot', 'conflict', 'admin', 'expired', 'panel_off', 'removed']);
// صفة صف المحكّم في سجل التقييمات (author_role)، فيُعرف ويُحجب عن المشارك
export const PANEL_ROLE = 'panel';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const ms = (/** @type {any} */ t) => (t == null ? NaN : t instanceof Date ? t.getTime() : new Date(t).getTime());
const num = (/** @type {any} */ v, /** @type {number} */ d) => (v == null || !Number.isFinite(Number(v)) ? d : Number(v));
// تقريب إلى منزلة عشرية واحدة، والنصف إلى الأعلى
export const round1 = (/** @type {number} */ x) => Math.round((x + Number.EPSILON) * 10) / 10;

/** الإعدادات الفعلية: غياب الصف لجنة مطفأة بالقيم الافتراضية @param {any} row */
export function effectiveSettings(row) {
  if (!row) return { ...PANEL_DEFAULTS };
  return {
    ...PANEL_DEFAULTS, ...row,
    enabled: row.enabled === true,
    seats: num(row.seats, PANEL_DEFAULTS.seats),
    per_initiative: num(row.per_initiative, PANEL_DEFAULTS.per_initiative),
    review_days: num(row.review_days, PANEL_DEFAULTS.review_days),
    grace_days: num(row.grace_days, PANEL_DEFAULTS.grace_days),
    spread_threshold: num(row.spread_threshold, PANEL_DEFAULTS.spread_threshold),
  };
}

/** تحذير لا منع: المحكّمون لكل مبادرة أكثر من المقاعد @param {any} s */
export const settingsWarnings = (s) => (num(s?.per_initiative, 2) > num(s?.seats, 3) ? ['per_initiative_over_seats'] : []);

const accepted = (/** @type {any[]} */ members) => (members || []).filter((m) => m.status === 'accepted');

/** المقاعد الباقية @param {any} settings @param {any[]} members */
export const seatsLeft = (settings, members) => Math.max(0, num(settings?.seats, PANEL_DEFAULTS.seats) - accepted(members).length);

/** قائمة الانتظار بترتيب التطوع (الأقدم أولًا) @param {any[]} members */
export const waitlist = (members) => (members || []).filter((m) => m.status === 'volunteered')
  .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.expert_id).localeCompare(String(b.expert_id)));
/** مقدمة قائمة الانتظار: المتطوعون الأقدم بعدد المقاعد الشاغرة، وهم من يُرقَّون إلى قبول الإدارة عند شغور مقعد
 * @param {any} settings @param {any[]} members @returns {string[]} */
export const waitlistFront = (settings, members) => waitlist(members).slice(0, seatsLeft(settings, members)).map((m) => m.expert_id);

/**
 * حمل المحكّم: كل ما بين يديه من عمل غير مُعاد، أي المسند (فُتح أو لم يُفتح) والمسلَّم، لا المسند غير المفتوح وحده.
 * به يُوزَّع بالأقل حملًا، وبه تُقاس العدالة في لوحة الدفعة. @param {any[]} assignments @returns {Record<string, number>}
 */
export function judgeLoad(assignments) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const a of assignments || []) if (a?.expert_id && a.status !== 'released') out[a.expert_id] = (out[a.expert_id] || 0) + 1;
  return out;
}

/** حالة الدعوة عند القراءة: open | full | closed @param {any} settings @param {any[]} members @param {Date|string|number} now */
export function callState(settings, members, now) {
  const s = effectiveSettings(settings);
  if (!s.enabled || s.call_closed) return 'closed';
  const closes = ms(s.call_closes_at);
  if (Number.isFinite(closes) && ms(now) >= closes) return 'closed';
  return seatsLeft(s, members) > 0 ? 'open' : 'full';
}

/** رئيس اللجنة: اختيار الإدارة إن كان مقبولًا، ثم مرشد الدفعة إن كان مقبولًا، ثم أقدم المقبولين، وإلا null
 * @param {any} settings @param {any[]} members @param {any} cohort */
export function resolveChair(settings, members, cohort) {
  const acc = accepted(members);
  const has = (/** @type {any} */ id) => !!id && acc.some((m) => m.expert_id === id);
  if (has(settings?.chair_expert_id)) return settings.chair_expert_id;
  if (has(cohort?.advisor_expert_id)) return cohort.advisor_expert_id;
  const first = [...acc].sort((a, b) => String(a.decided_at || a.created_at || '').localeCompare(String(b.decided_at || b.created_at || '')) || String(a.expert_id).localeCompare(String(b.expert_id)))[0];
  return first?.expert_id || null;
}

/** طاقة المحكّم المشتقة @param {number} initiatives @param {number} perInit @param {number} acceptedCount */
export const expectedLoad = (initiatives, perInit, acceptedCount) => Math.ceil((Math.max(0, Number(initiatives) || 0) * Math.max(0, Number(perInit) || 0)) / Math.max(Number(acceptedCount) || 0, 1));

/**
 * المحكّمون المؤهلون لمبادرة: المقبولون وحدهم، بلا من هو من جهة المشارك، ولا صاحب الرأي الثاني السابق، ولا مرشد المبادرة
 * (افتراضيًا، والإدارة تتجاوز بسبب: ctx.allowAdvisor)، ولا من بلغ طاقته ولا من أُسند إليه البند نفسه.
 * @param {{ version_id: string, organization_id?: string|null, advisor_expert_id?: string|null, second_expert_id?: string|null, own_expert_ids?: string[], assigned?: string[] }} item
 * @param {any[]} members @param {{ load?: Record<string, number>, capacity?: number, orgOf?: Record<string, string|null>, allowAdvisor?: boolean }} ctx
 */
export function eligibleJudges(item, members, ctx = {}) {
  const load = ctx.load || {};
  const cap = ctx.capacity ?? Infinity;
  const taken = new Set(item.assigned || []);
  return accepted(members).filter((m) => {
    const id = m.expert_id;
    if (taken.has(id)) return false;
    const org = ctx.orgOf?.[id] ?? m.organization_id ?? null;
    if (org && item.organization_id && org === item.organization_id) return false;
    if (item.second_expert_id && id === item.second_expert_id) return false;
    if ((item.own_expert_ids || []).includes(id)) return false;
    if (!ctx.allowAdvisor && item.advisor_expert_id && id === item.advisor_expert_id) return false;
    return (load[id] || 0) < cap;
  }).map((m) => m.expert_id);
}

/**
 * التوزيع بالأقل حملًا، حتمي (التعادل بمعرّف الخبير). كل مبادرة تأخذ حتى need محكّمين (per_initiative ناقصًا ما أُسند)، وما نقص
 * يُسند لمن هو موجود ولا يمنع شيئًا. @returns {{ version_id: string, expert_id: string }[]}
 * @param {any[]} items @param {any[]} members @param {{ per_initiative: number, load?: Record<string, number>, capacity?: number, orgOf?: Record<string, string|null>, allowAdvisor?: boolean }} ctx
 */
export function balance(items, members, ctx) {
  const load = { ...(ctx.load || {}) };
  const out = [];
  const sorted = [...(items || [])].sort((a, b) => String(a.version_id).localeCompare(String(b.version_id)));
  for (const item of sorted) {
    const need = Math.max(0, num(ctx.per_initiative, 2) - (item.assigned || []).length);
    const got = [];
    for (let i = 0; i < need; i++) {
      const pool = eligibleJudges({ ...item, assigned: [...(item.assigned || []), ...got] }, members, { ...ctx, load });
      if (!pool.length) break;
      pool.sort((a, b) => (load[a] || 0) - (load[b] || 0) || String(a).localeCompare(String(b)));
      const pick = pool[0];
      got.push(pick);
      load[pick] = (load[pick] || 0) + 1;
      out.push({ version_id: item.version_id, expert_id: pick });
    }
  }
  return out;
}

/**
 * التجميع: صفوف expert المربوطة بإسناد وحدها، والأحدث لكل إسناد (إعادة التقييم قبل الإغلاق تأخذ الأحدث). المتوسط لكل معيار أولًا
 * ثم الوزن (كما rubricScore بلا تقريب المستوى)، والمعيار الغائب عند محكّم يُتجاهل له وحده.
 * @param {any[]} rows صفوف التقييم، لكل منها assignment_id حين يكون مربوطًا @param {any[]} rubric المعيار المطبَّق (appliedRubric)
 * @param {{ n_assigned?: number, per_initiative?: number, reason?: string }} [o]
 */
export function aggregate(rows, rubric, o = {}) {
  const latest = new Map();
  for (const r of rows || []) {
    // قرار بلا درجات (إعادة أو طلب تعديل) ليس حكمًا يدخل المتوسط ولا العدد
    if (r?.kind !== 'expert' || !r.assignment_id || !r.scores || !Object.keys(r.scores).length) continue;
    const prev = latest.get(r.assignment_id);
    if (!prev || String(r.created_at || '') >= String(prev.created_at || '')) latest.set(r.assignment_id, r);
  }
  const judged = [...latest.values()];
  const n = judged.length;
  const nAssigned = Math.max(num(o.n_assigned, n), n);
  const per = /** @type {Record<string, number>} */ ({});
  let got = 0, max = 0;
  for (const c of rubric || []) {
    const vals = judged.map((r) => Number(r.scores?.[c.key])).filter((v) => v >= 1 && v <= 4);
    if (!vals.length) continue;
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    per[c.key] = round1(mean);
    const w = num(c.weight, 1);
    got += w * mean; max += w * 4;
  }
  const score = n && max ? round1((got / max) * 100) : null;
  const totals = judged.map((r) => Number(r.score)).filter((v) => Number.isFinite(v));
  const spread = totals.length > 1 ? round1(Math.max(...totals) - Math.min(...totals)) : 0;
  const required = num(o.per_initiative, nAssigned || 1);
  const confidence = n === 0 ? 'none' : n >= required ? 'full' : n >= PANEL_QUORUM ? 'quorum' : 'below';
  return { score, n, n_assigned: nAssigned, spread, per_criterion: per, confidence, reason: o.reason || null };
}

/** التباين العالي علامة حافة لا توقف @param {{ spread: number }} agg @param {any} settings */
export const highSpread = (agg, settings) => Number(agg?.spread) > num(settings?.spread_threshold, PANEL_DEFAULTS.spread_threshold);

/** موعد الاستحقاق الأساس للبند: أقدم موعد بين إسناداته (منه تُحسب المهلة الإضافية) @param {any[]} assignments */
export function itemDue(assignments) {
  const ds = (assignments || []).map((a) => ms(a.due_date)).filter(Number.isFinite);
  return ds.length ? Math.min(...ds) : NaN;
}

/**
 * سُلّم عدم التوقف لمبادرة واحدة (التصور، القسم هـ).
 * item: { assignments: [{ id, status, due_date, expert_id, release_reason }], closed?: boolean, per_initiative?: number }
 * @returns {{ action: 'none'|'remind'|'release_expired'|'close'|'close_provisional'|'route_single'|'stuck', reason: string, ids?: string[] }}
 * @param {any} item @param {Date|string|number} now @param {any} settings
 */
export function panelStep(item, now, settings) {
  const s = effectiveSettings(settings);
  const t = ms(now);
  const as = item?.assignments || [];
  if (item?.closed) return { action: 'none', reason: 'closed' };
  const open = as.filter((a) => a.status === 'assigned');
  const submitted = as.filter((a) => a.status === 'submitted');
  const n = submitted.length;
  const required = num(item?.per_initiative, num(as[0]?.settings_snapshot?.per_initiative, s.per_initiative));
  // إطفاء اللجنة أثناء العمل: يُجمَّع مما سُلّم، وإلا يعود البند إلى المقرّر الواحد
  if (!s.enabled) {
    if (n >= 1) return { action: n >= required ? 'close' : 'close_provisional', reason: 'panel_off' };
    if (open.length) return { action: 'route_single', reason: 'panel_off', ids: open.map((a) => a.id) };
    return { action: as.length ? 'none' : 'route_single', reason: as.length ? 'routed' : 'panel_off' };
  }
  if (!as.length) return { action: 'route_single', reason: 'no_judges' };
  const due = itemDue(as);
  const grace = num(as[0]?.settings_snapshot?.grace_days, s.grace_days) * DAY;
  const end = due + grace;
  // سلّم الجميع
  if (!open.length && n >= 1 && (n >= required || !as.some((a) => a.status === 'released'))) return { action: n >= required ? 'close' : 'close_provisional', reason: 'all_submitted' };
  // انقضت المهلة والإضافية
  if (t >= end) {
    if (n >= 1) return { action: n >= required ? 'close' : 'close_provisional', reason: 'deadline' };
    if (open.length) return { action: 'route_single', reason: 'deadline', ids: open.map((a) => a.id) };
    return { action: 'none', reason: 'routed' };
  }
  // عند الاستحقاق: يُعاد إسناد من تأخر إلى المجمع وتُنبَّه الإدارة
  const late = open.filter((a) => t >= ms(a.due_date));
  if (late.length) return { action: 'release_expired', reason: 'due', ids: late.map((a) => a.id) };
  // قبل الاستحقاق بـ48 ساعة: تذكير لمن لم يسلّم
  const soon = open.filter((a) => t >= ms(a.due_date) - PANEL_REMIND_HOURS * HOUR);
  if (soon.length) return { action: 'remind', reason: 'due_soon', ids: soon.map((a) => a.id) };
  // لا أحد قائم على البند ولم يُسلَّم شيء: يظهر للإدارة (إظهار لا انتظار)
  if (!open.length && n === 0) return { action: 'stuck', reason: 'no_active_judge' };
  return { action: 'none', reason: 'waiting' };
}

/** معلومات الإغلاق المخزنة مع صف panel_close @param {ReturnType<typeof aggregate>} agg @param {Date|string|number} now @param {boolean} provisional */
export function closeMeta(agg, now, provisional) {
  return {
    n: agg.n, n_assigned: agg.n_assigned, spread: agg.spread, confidence: agg.confidence, reason: agg.reason,
    provisional_until: provisional ? new Date(ms(now) + PANEL_PROVISIONAL_HOURS * HOUR).toISOString() : null,
  };
}

/**
 * الحكم الحالي من سجل التقييمات: آخر تجاوز للإدارة، ثم نتيجة اللجنة المنشورة (المؤقتة بعد مهلتها)، ثم القائم (null فيعود المستدعي لمنطقه).
 * audience participant: النتيجة المؤقتة لا تظهر قبل نشرها. @param {any[]} rows @param {Date|string|number} now
 */
export function panelCurrent(rows, now = Date.now()) {
  const list = (rows || []).filter((r) => r?.kind === 'panel');
  const by = (/** @type {string} */ d) => list.filter((r) => r.decision === d).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
  const o = by('override');
  if (o) return o;
  // أحدث نتيجة منشورة لا أحدث إغلاق: نتيجة مؤقتة لنسخة أحدث لا تُخفي المنشورة قبلها خلال مهلتها
  const t = ms(now);
  return list.filter((r) => r.decision === 'panel_close').sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .find((c) => { const until = ms(c.meta?.provisional_until); return !(Number.isFinite(until) && t < until); }) || null;
}

/** ما يُحجب عن المشارك: صفوف المحكّمين ونتيجة اللجنة بتفاصيلها (يرى النتيجة والملخص وحدهما من مسارها) @param {any[]} rows */
export function participantSafe(rows, now = Date.now()) {
  // النتيجة المنشورة (أو تجاوزها) تبقى بلا تفاصيل اللجنة (meta)، وما سواها من صفوف اللجنة والمحكّمين يُحجب
  const pub = panelCurrent(rows, now);
  // ملخص الرئيس (المرحلة الثالثة): الأحدث وحده، ومع نتيجة منشورة وحدها، بلا كاتبه
  const sum = pub ? (rows || []).filter((r) => r?.kind === 'panel' && r.decision === 'panel_summary' && (!pub.version_id || r.version_id === pub.version_id))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null : null;
  return (rows || []).filter((r) => r === pub || r === sum || (r?.kind !== 'panel' && r?.author_role !== PANEL_ROLE))
    .map((r) => (r === pub || r === sum ? (({ meta: _m, author: _a, ...rest }) => rest)(r) : r));
}

/**
 * ما يراه المشارك في صفحة مبادرته (المرحلة الرابعة): حالة واحدة بلا هوية محكّم ولا عددهم ولا تفاصيل التجميع.
 * pending: أُسندت نسخته الأخيرة للجنة ولا نتيجة منشورة بعد (المؤقتة محجوبة حتى مهلتها). closed: الدرجة وملخص الرئيس إن وُجد.
 * نتيجة بلا درجة (أُحيلت إلى المقرر الواحد): null فيبقى العرض القائم. @param {any[]} rows صفوف نسخة الإسناد @param {boolean} assigned @param {Date|string|number} [now]
 */
export function participantPanelView(rows, assigned, now = Date.now()) {
  const safe = participantSafe(rows || [], now).filter((r) => r?.kind === 'panel');
  const pub = safe.find((r) => r.decision === 'override' || r.decision === 'panel_close') || null;
  if (pub) {
    if (pub.score == null) return null;
    const sum = safe.find((r) => r.decision === 'panel_summary');
    return { state: 'closed', advisory: true, score: Number(pub.score), summary: (sum && typeof sum.note === 'string' && sum.note.trim()) || null };
  }
  const closedRouted = (rows || []).some((r) => r?.kind === 'panel' && r.decision === 'panel_close' && r.score == null);
  return assigned && !closedRouted ? { state: 'pending' } : null;
}

/** مسيرة الوثيقة للفريق (المنسق والمرشد): لا هوية محكّم. تُحجب صفوف المحكّمين الأفراد، ويُنزع الكاتب وتفاصيل التجميع من صفوف اللجنة @param {any[]} rows */
export function staffSafe(rows) {
  return (rows || []).filter((r) => r?.author_role !== PANEL_ROLE)
    .map((r) => (r?.kind === 'panel' ? (({ meta: _m, author: _a, ...rest }) => rest)(r) : r));
}

const MEMBER_RANK = { declined: 0, invited: 1, volunteered: 2, accepted: 3 };
/** عند دمج عضويتين متصادمتين تبقى الحالة الأكثر تقدمًا @param {string} a @param {string} b */
export const mergeMemberStatus = (a, b) => ((MEMBER_RANK[/** @type {keyof typeof MEMBER_RANK} */ (b)] ?? -1) > (MEMBER_RANK[/** @type {keyof typeof MEMBER_RANK} */ (a)] ?? -1) ? b : a);
const ASSIGN_RANK = { released: 0, assigned: 1, submitted: 2 };
/** @param {string} a @param {string} b */
export const mergeAssignmentStatus = (a, b) => ((ASSIGN_RANK[/** @type {keyof typeof ASSIGN_RANK} */ (b)] ?? -1) > (ASSIGN_RANK[/** @type {keyof typeof ASSIGN_RANK} */ (a)] ?? -1) ? b : a);

/** لقطة الإعدادات وقت الإسناد @param {any} settings */
export const settingsSnapshot = (settings) => {
  const s = effectiveSettings(settings);
  return { per_initiative: s.per_initiative, review_days: s.review_days, grace_days: s.grace_days, spread_threshold: s.spread_threshold, quorum: PANEL_QUORUM };
};
/** موعد استحقاق إسناد جديد: لا يتجاوز «الاستحقاق الأساس + المهلة الإضافية» لإعادة الإسناد اليدوية
 * @param {any} settings @param {Date|string|number} now @param {number} [cap] */
export function assignDue(settings, now, cap = NaN) {
  const s = effectiveSettings(settings);
  const d = ms(now) + s.review_days * DAY;
  return new Date(Number.isFinite(cap) ? Math.min(d, cap) : d).toISOString();
}
