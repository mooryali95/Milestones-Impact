// ════════════════════════════════════════════════════════════════
// صف نتائج الدفعة وقائمة التعثر (تصور لوحة الإدارة 2026-12-14، المرحلتان 2 و3): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// لا تعريف جديد: المرحلة من خط «أين توقفوا» (pipelineStage وpipelineBy في insight.js)، و«في موعدهم» من اللقطة اليومية للدفعة
// (cohort_snapshots: members وlate من جدول المتابعة نفسه)، وفرق الأثر من مقارنة الأثر (compareFor في impact.ts: overall
// للقبلي والبعدي، وrater لكل إطار لتقدير المقيّمين)، والمبادرة من حالة صفها. ما لم يُقس يُرد null لا صفرًا.
// «منذ متى» في التعثر من تواريخ قائمة في صف المشارك وقياسه ومبادرته، فلا عمود جديد ولا ترحيل.
import { isStale } from './coord-groups.js';
import { PIPELINE, PIPELINE_AR, pipelineBy, pipelineStage, STUCK_STAGES } from './insight.js';

const DAY = 864e5;

/** سبب التعثر ← مالك الخطوة التالية. ما على المشارك وحده يُذكَّر بالبريد (admin.remind-stuck بالمحرك نفسه) */
export const STUCK_REASONS = Object.freeze({
  profile: Object.freeze({ owner: 'participant' }),
  assessment_todo: Object.freeze({ owner: 'participant' }),
  assessment_doing: Object.freeze({ owner: 'participant' }),
  approval: Object.freeze({ owner: 'admin' }),
  capstone: Object.freeze({ owner: 'expert' }),
});
export const STUCK_REASON_KEYS = Object.keys(STUCK_REASONS);
/** أسباب قائمة الجهة: أسباب الإدارة نفسها، ومعها «توقف عن الدخول» (isStale في coord-groups.js) لمن له صلاحية النشاط */
export const ORG_STUCK_REASON_KEYS = [...STUCK_REASON_KEYS, 'idle'];
/** ما يُذكَّر: أسباب يملك المشارك خطوتها، وهي مراحل التعثر قبل الاعتماد نفسها (STUCK_STAGES) */
export const REMINDABLE = STUCK_STAGES;
export const remindable = (reason) => STUCK_REASONS[reason]?.owner === 'participant';

const daysSince = (at, now) => {
  const t = Date.parse(at || '');
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
};
const first = (...xs) => xs.find((x) => x && !Number.isNaN(Date.parse(x))) || null;

/**
 * سبب تعثر مشارك واحد وتاريخ بدئه، أو null إن لم يتعثر
 * @param {any} p صف الخط (عليه onboarding وprogram_state)
 * @param {{ progress?: any, capstone?: any }} [o] progress: تقدمه في القياس القبلي (baselineProgress)، capstone: صف مبادرته
 */
export function stuckOf(p, { progress = null, capstone = null } = {}) {
  const stage = pipelineStage(p);
  if (stage === 'out') return null;
  if (stage === 'profile') return { reason: 'profile', since: first(p.created_at) };
  if (stage === 'assessment_todo') return { reason: 'assessment_todo', since: first(p.profile_completed_at, p.created_at) };
  if (stage === 'assessment_doing') return { reason: 'assessment_doing', since: first(progress?.started_at, p.profile_completed_at, p.created_at) };
  if (stage === 'approval') return { reason: 'approval', since: first(progress?.submitted_at, p.profile_completed_at, p.created_at) };
  if (capstone?.status === 'submitted') return { reason: 'capstone', since: first(capstone.submitted_at, capstone.updated_at) };
  return null;
}

/**
 * قائمة التعثر: صف لكل متعثر بسببه ومنذ متى ومالك خطوته، الأقدم أولًا
 * @param {{ rows: any[], cohortOf: (p: any) => ({ key: string, name: string }), progress?: Record<string, any>, capstones?: Map<string, any>, now?: number }} o
 */
export function stuckRows({ rows, cohortOf, progress = {}, capstones = new Map(), now = Date.now() }) {
  const out = [];
  for (const p of rows || []) {
    const s = stuckOf(p, { progress: progress[p.id] || null, capstone: capstones.get(p.id) || null });
    if (!s) continue;
    const c = cohortOf(p);
    out.push({
      participant_id: p.id, name: p.full_name || '', organization_id: p.organization_id || null, cohort_id: c.key, cohort: c.name,
      reason: s.reason, since: s.since, days: daysSince(s.since, now), owner: STUCK_REASONS[s.reason].owner, remindable: remindable(s.reason),
    });
  }
  return out.sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || String(a.name).localeCompare(String(b.name), 'ar'));
}

/**
 * قائمة الجهة الواحدة لمن توقف: أسباب الإدارة أولًا، ثم من لم يدخل منذ STALE_DAYS وهو غير معدود بسبب غيره، فلا يظهر أحد مرتين.
 * رتبتها الأقدم أولًا
 * @param {any[]} stuck صفوف stuckRows لمشاركي الجهة @param {{ rows: any[], cohortOf: (p: any) => ({ key: string, name: string }), now?: number }} o
 */
export function withIdle(stuck, { rows, cohortOf, now = Date.now() }) {
  const has = new Set((stuck || []).map((s) => s.participant_id));
  const idle = (rows || []).filter((p) => !has.has(p.id) && pipelineStage(p) !== 'out' && isStale(p, now)).map((p) => {
    const c = cohortOf(p);
    return { participant_id: p.id, name: p.full_name || '', organization_id: p.organization_id || null, cohort_id: c.key, cohort: c.name,
      reason: 'idle', since: p.last_login_at, days: daysSince(p.last_login_at, now), owner: 'participant', remindable: true };
  });
  return [...(stuck || []), ...idle].sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || String(a.name).localeCompare(String(b.name), 'ar'));
}

/**
 * قائمة الإدارة: كل صف من stuckRows ومعه stopped (الحكم الواحد في now.js) وأيام سكوته، ويُضاف من توقف بعد الاعتماد بلا سبب آخر («idle»).
 * المتوقفون أولًا ثم الأقدم. where: ناتج whereNowFor لكل مشارك
 * @param {any[]} stuck @param {{ rows: any[], cohortOf: (p: any) => ({ key: string, name: string }), where: Map<string, any> }} o
 */
export function deskRows(stuck, { rows, cohortOf, where }) {
  const mark = (id) => { const w = where.get(id); return { stopped: w?.verdict?.state === 'stuck', quiet_days: w?.quiet_days ?? null }; };
  const has = new Set((stuck || []).map((s) => s.participant_id));
  const more = (rows || []).filter((p) => !has.has(p.id) && mark(p.id).stopped).map((p) => {
    const c = cohortOf(p), m = mark(p.id);
    return { participant_id: p.id, name: p.full_name || '', organization_id: p.organization_id || null, cohort_id: c.key, cohort: c.name,
      reason: 'idle', since: null, days: m.quiet_days, owner: 'participant', remindable: true, ...m };
  });
  return [...(stuck || []).map((s) => ({ ...s, ...mark(s.participant_id) })), ...more]
    .sort((a, b) => Number(b.stopped) - Number(a.stopped) || ((b.stopped ? b.quiet_days : b.days) ?? -1) - ((a.stopped ? a.quiet_days : a.days) ?? -1) || String(a.name).localeCompare(String(b.name), 'ar'));
}

/** عدد من توقف لكل دفعة وسبب من القائمة كاملة: مصدر كل رقم «متوقفون» في صفحة الجهة */
export function stuckCounts(stuck) {
  const m = new Map();
  for (const s of stuck || []) { const k = `${s.cohort_id || ''}|${s.reason}`; m.set(k, (m.get(k) || 0) + 1); }
  return [...m].map(([k, n]) => { const [cohort_id, reason] = k.split('|'); return { cohort_id: cohort_id || null, reason, n }; });
}

/** المرحلة التي يقف فيها أكثر الأعضاء (عند التساوي الأبعد في الخط)، بلا الموقوفين */
export function dominantStage(stages = {}) {
  let best = null;
  for (const k of PIPELINE) {
    if (k === 'out' || !(stages[k] > 0)) continue;
    if (!best || stages[k] >= stages[best]) best = k;
  }
  return best;
}

const mean = (xs) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : null);

/**
 * فرق الأثر لأعضاء دفعة من صفوف المقارنة (compareFor): القبلي والبعدي من المؤشر الكلي، والمقيّمون من متوسط فرق أطرهم
 * @param {string[]} ids @param {Record<string, any>} compare
 */
export function impactOf(ids, compare = {}) {
  const pre = [], rater = [];
  for (const id of ids) {
    const r = compare[id];
    const o = r?.overall;
    if (o && o.composite_pre != null && o.composite_post != null) pre.push(Number(o.composite_post) - Number(o.composite_pre));
    const ds = (r?.dimensions || []).map((d) => d?.rater).filter((x) => x && x.now != null && x.before != null).map((x) => Number(x.now) - Number(x.before));
    if (ds.length) rater.push(ds.reduce((a, x) => a + x, 0) / ds.length);
  }
  return { impact: pre.length ? { delta: mean(pre), n: pre.length } : null, rater: rater.length ? { delta: mean(rater), n: rater.length } : null };
}

/**
 * حضور الدفعة: الحاضرون من المتوقعين في جلساتها التي انعقدت (المتوقع في كل جلسة: أعضاؤها القائمون)
 * @param {any[]} sessions جلسات الدفعة @param {Set<string>} attended مفاتيح «الجلسة|المشارك» الحاضرة @param {(string | { id: string, since?: string | null })[]} live أعضاؤها القائمون (ومعها تاريخ الانضمام)
 */
export function attendanceOf(sessions, attended, live, now = Date.now()) {
  const held = (sessions || []).filter((s) => s.active !== false && s.status !== 'cancelled' && s.starts_at && Date.parse(s.starts_at) <= now);
  if (!held.length || !live.length) return null;
  // العضو متوقع في الجلسة من يوم انضمامه وحده: من أُضيف بعد جلسة لا يُعد غائبًا عنها
  const members = live.map((m) => (typeof m === 'object' && m ? { id: m.id, since: m.since ? Date.parse(m.since) : NaN } : { id: m, since: NaN }));
  let came = 0, expected = 0;
  for (const s of held) {
    const at = Date.parse(s.starts_at);
    for (const m of members) {
      if (attended.has(`${s.id}|${m.id}`)) { came += 1; expected += 1; } else if (!(m.since > at)) expected += 1;
    }
  }
  if (!expected) return null;
  return { pct: Math.min(100, Math.round((came / expected) * 100)), held: held.length };
}

/** «في موعدهم» من اللقطة اليومية: من لم يتأخر من أعضائها */
export function onTrackOf(snap) {
  const m = Number(snap?.members) || 0;
  if (!snap || !m) return null;
  const late = Math.min(m, Number(snap.late) || 0);
  return { pct: Math.round(((m - late) / m) * 100), late, members: m, at: snap.taken_at || null };
}

/** المبادرات المقدَّمة (أُرسلت مرة على الأقل) والمعتمدة */
export const SUBMITTED_CAPSTONE = ['submitted', 'returned', 'accepted', 'approved'];

/**
 * صف نتائج لكل دفعة فيها أعضاء، الأحدث بدءًا أولًا. الدفعة المغلقة لا تُعرض
 * @param {{ rows: any[], cohortOfRow: (p: any) => any, cohorts: any[], orgName?: Record<string, string>, snapshots?: Map<string, any>,
 *   capstones?: Map<string, any>, compare?: Record<string, any>, sessions?: any[], attended?: Set<string>, stuck?: any[], now?: number }} o
 */
export function cohortScorecard({ rows, cohortOfRow, cohorts, orgName = {}, snapshots = new Map(), capstones = new Map(), compare = {}, sessions = [], attended = new Set(), stuck = [], now = Date.now() }) {
  const shown = new Map((cohorts || []).filter((c) => c.status !== 'closed').map((c) => [c.id, c]));
  const groupOf = (p) => { const c = cohortOfRow(p); return c && shown.has(c.id) ? { key: c.id, name: c.name } : null; };
  const pipe = pipelineBy(rows, groupOf, now);
  const members = new Map();
  for (const p of rows || []) { const g = groupOf(p); if (g) { if (!members.has(g.key)) members.set(g.key, []); members.get(g.key).push(p); } }
  const stuckN = new Map();
  for (const s of stuck || []) stuckN.set(s.cohort_id, (stuckN.get(s.cohort_id) || 0) + 1);
  const sessOf = new Map();
  for (const s of sessions || []) if (s.cohort_id) { if (!sessOf.has(s.cohort_id)) sessOf.set(s.cohort_id, []); sessOf.get(s.cohort_id).push(s); }
  return pipe.groups.map((g) => {
    const c = shown.get(g.key);
    const list = members.get(g.key) || [];
    const ids = list.map((p) => p.id);
    const live = list.filter((p) => pipelineStage(p) !== 'out').map((p) => ({ id: p.id, since: p.joined_at || p.created_at || null }));
    const caps = ids.map((id) => capstones.get(id)).filter(Boolean);
    const stage = dominantStage(g.stages);
    const { impact, rater } = impactOf(ids, compare);
    return {
      cohort_id: g.key, name: g.name, org: c.organization_id ? orgName[c.organization_id] || null : null, starts_on: c.starts_on || null, status: c.status || null,
      members: g.total, stage, stage_ar: stage ? PIPELINE_AR[stage] : null, stages: g.stages,
      completion: onTrackOf(snapshots.get(g.key)),
      initiatives: { submitted: caps.filter((x) => SUBMITTED_CAPSTONE.includes(x.status)).length, approved: caps.filter((x) => x.status === 'approved').length },
      impact, rater,
      attendance: attendanceOf(sessOf.get(g.key) || [], attended, live, now),
      stuck: stuckN.get(g.key) || 0,
    };
  }).sort((a, b) => String(b.starts_on || '').localeCompare(String(a.starts_on || '')) || String(a.name).localeCompare(String(b.name), 'ar'));
}

/**
 * من يُذكَّر من قائمة التعثر باختيار الدفعة والسبب: ما على المشارك وحده، وفي الدفعات المسموحة وحدها
 * @param {any[]} stuck @param {{ cohort_id?: string, reason?: string, allowed?: Set<string> | null }} o
 */
export function remindTargets(stuck, { cohort_id = '', reason = '', allowed = null } = {}) {
  return (stuck || []).filter((s) => s.remindable && (!cohort_id || s.cohort_id === cohort_id) && (!reason || s.reason === reason)
    && (!allowed || allowed.has(s.cohort_id))).map((s) => s.participant_id);
}

/** عدّ من يُذكَّر لكل دفعة وسبب من القائمة كاملة قبل قصها، فيطابق عدد التأكيد ما يرسله remindTargets */
export function remindCounts(stuck) {
  const m = new Map();
  for (const s of stuck || []) if (s.remindable) { const k = `${s.cohort_id}|${s.reason}`; m.set(k, (m.get(k) || 0) + 1); }
  return [...m].map(([k, n]) => { const [cohort_id, reason] = k.split('|'); return { cohort_id, reason, n }; });
}
