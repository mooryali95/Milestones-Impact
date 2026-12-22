// منطق لوحة المنسق بلا واجهة، ليُختبر وحده
import { stageOf } from '../../supabase/functions/leaders-api/participant-stage.js';
import { inProgram } from '../../supabase/functions/leaders-api/logic.js';

// من سجّل ولم يكمل القياس، ومن توقف: مصدر واحد مع الخادم (coord-groups.js) لعدّ «يحتاج تدخلك» ولمرشّح القائمة
// ولمن يذكّرهم المنسق (nudges.ts)
import { isStale, PRE_BASELINE, STALE_DAYS } from '../../supabase/functions/leaders-api/coord-groups.js';
export { isStale, PRE_BASELINE, STALE_DAYS };
export const NOT_STARTED = '@pre';
// المرحلة كما يعرضها عمود «المرحلة»: المصدر الواحد نفسه في ملف Excel وتقرير الجهة المطبوع (participant-stage.js)
export { stageOf };
// خيارات مرشّح «المرحلة» من المراحل الظاهرة في الصفوف نفسها، بترتيب مراحل البرنامج ثم البقية،
// فلا يُختار خيار يعرض صفوفًا بعنوان مرحلة غيره (org-2)
// ومن يسير في مرحلتين معًا (stages، التوازي 2) يظهر تحت كل منهما في المرشّح، لا تحت خيار باسميهما معًا
export const stagesOf = (p) => (Array.isArray(p.stages) && p.stages.length > 1 ? p.stages : [stageOf(p)]);
export function stageOptions(rows, order = []) {
  const seen = [...new Set(rows.flatMap(stagesOf).filter(Boolean))];
  const rank = (t) => { const i = order.indexOf(t); return i < 0 ? order.length : i; };
  return seen.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'ar'));
}

export const STALE = '@stale';

export function filterRows(rows, { q = '', stage = '', track = '' }, now = Date.now()) {
  const s = q.trim().toLowerCase();
  const byStage = (p) => !stage || (stage === NOT_STARTED ? PRE_BASELINE.includes(p.status) : stage === STALE ? isStale(p, now) : stagesOf(p).includes(stage));
  return rows.filter((p) => byStage(p) && (!track || p.track === track)
    && (!s || `${p.full_name} ${p.job_title || ''} ${p.track_title || ''}`.toLowerCase().includes(s)));
}

/** حال المشارك في قائمة الجهة: متوقف (من قائمة التعثر نفسها)، أو أنهى، أو يتقدم. والخارج من البرنامج بلا حال
 * @param {any} p @param {Map<string, any>} stuck @returns {'stuck'|'done'|'moving'|''} */
export const stateOf = (p, stuck) => (stuck.has(p.id) ? 'stuck' : p.status === 'completed' ? 'done' : inProgram(p.status) ? 'moving' : '');
/** قائمة التعثر بمعرّف المشارك @param {any} sc @returns {Map<string, any>} */
export const stuckById = (sc) => new Map((sc?.success && sc.stuck ? sc.stuck : []).map((s) => [s.participant_id, s]));

export function sortRows(rows, key) {
  const by = {
    name: (a, b) => a.full_name.localeCompare(b.full_name, 'ar'),
    progress: (a, b) => b.progress - a.progress,
    recent: (a, b) => Date.parse(b.last_login_at || 0) - Date.parse(a.last_login_at || 0),
  }[key];
  return by ? [...rows].sort(by) : rows;
}

// ── نطاق الصفحة: كل الجهة أو دفعة واحدة (مبدّل واحد) ──
/** اللوحة بنطاق دفعة: أرقامها كما حسبها الخادم (by_cohort)، وصفوفها. بلا دفعة أو بدفعة لا نعرفها: اللوحة كما هي
 * @param {any} d @param {string|null} cohort */
export function scopeOf(d, cohort) {
  const g = cohort ? (d?.by_cohort || []).find((x) => x.cohort_id === cohort) : null;
  if (!g) return { ...d, scope: null };
  const participants = (d.participants || []).filter((p) => p.cohort_id === cohort);
  const ids = new Set(participants.map((p) => p.id));
  return {
    ...d, scope: { id: g.cohort_id, name: g.name }, participants, kpis: { ...d.kpis, ...g.kpis }, funnel: g.funnel, by_track: g.by_track, by_via: g.by_via,
    outcomes: g.outcomes ?? null, initiative_stats: d.initiative_stats ? g.initiative_stats ?? null : null,
    initiatives: (d.initiatives || []).filter((x) => x.cohort_id === cohort),
    raters_pending: (d.raters_pending || []).filter((x) => !x.participant_id || ids.has(x.participant_id)),
    program_team: Array.isArray(d.program_team) ? d.program_team.filter((t) => !t.cohort?.id || t.cohort.id === cohort) : d.program_team,
  };
}
/** عدد من توقف من عدّ الخادم الكامل (stuck_counts)، لا من القائمة المقصوصة. مصدر المؤشر وبطاقات الدفعات ومرشّح السبب معًا.
 *  خادم أقدم بلا العدّ: من القائمة. وnull حين لم تصل @param {any} sc @param {{ cohort?: string|null, reason?: string }} [o] */
export function stuckTotal(sc, { cohort = null, reason = '' } = {}) {
  if (!sc?.success) return null;
  const rows = Array.isArray(sc.stuck_counts) ? sc.stuck_counts : (sc.stuck || []).map((s) => ({ cohort_id: s.cohort_id, reason: s.reason, n: 1 }));
  return rows.filter((x) => (!cohort || x.cohort_id === cohort) && (!reason || x.reason === reason)).reduce((a, x) => a + x.n, 0);
}

export function csv(head, rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}
