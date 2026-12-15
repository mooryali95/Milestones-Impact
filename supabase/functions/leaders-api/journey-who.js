// ════════════════════════════════════════════════════════════════
// من اعتمد ومتى في تبويب «الرحلة» (ملف الرحلة الموحد، المرحلة 2)
// ════════════════════════════════════════════════════════════════
// خالصة بلا قاعدة: يقرؤها الخادم (admin.participant) ليضيف إلى رحلة المشارك اسم من راجع كل بند أو تدخّل في كل مرحلة
// وصفته ووقته، وتقرؤها الواجهة لتسمية حالة البند. المصادر قائمة: participant_requirements (reviewed_by/reviewed_at)
// وparticipant_stage_overrides (by_email/created_at/note). البريد لا يخرج منها أبدًا: الاسم والصفة وحدهما (الحد الأدنى)
import { expertRoleAr, JOURNEY_WHO_AR } from './labels.js';

const low = (e) => String(e || '').trim().toLowerCase();
/** يضيف حقولًا داخلية غير قابلة للعدّ (kind وby): لا تخرج في JSON ولا في النسخ بالنشر، ويقرؤها journey-scope.js وحده (المرحلة 5) */
export function withHidden(o, hidden) {
  if (!o || typeof o !== 'object') return o;
  for (const [k, v] of Object.entries(hidden)) Object.defineProperty(o, k, { value: v, enumerable: false, configurable: true, writable: true });
  return o;
}

/** دليل الفريق: البريد ← { name, role }. الإدارة أولى من الخبير إن اجتمعا لبريد واحد
 * @param {{ admins?: any[], roles?: any[], experts?: any[] }} [x] @returns {Map<string, { name: string, role: string|null }>} */
export function staffDirectory({ admins = [], roles = [], experts = [] } = {}) {
  const roleAr = Object.fromEntries((roles || []).map((r) => [r.id, r.name_ar]));
  const map = new Map();
  for (const x of experts || []) if (x?.email) map.set(low(x.email), withHidden({ name: x.full_name || JOURNEY_WHO_AR.team, role: x.roles?.length ? expertRoleAr(x.roles[0]) : null }, { kind: 'expert' }));
  for (const x of admins || []) if (x?.email) map.set(low(x.email), withHidden({ name: x.name || JOURNEY_WHO_AR.team, role: roleAr[x.role_id] || null }, { kind: 'admin' }));
  return map;
}

/** البُرُد التي يلزم حلّ أسمائها، في استعلام واحد لكل جدول. @param {any[]} [reqs] @param {any[]} [overrides] @returns {string[]} */
export const whoEmails = (reqs = [], overrides = []) => [...new Set([
  ...(reqs || []).map((r) => r?.reviewed_by), ...(overrides || []).map((o) => o?.by_email),
].filter(Boolean).map(low))];

// kind (admin|expert|team) وby (البريد مصغّرًا) داخليان: يقرؤهما journey-scope.js ليقرر الاسم أو الصفة، ثم يحذفهما لكل جمهور
const whoOf = (people, email) => {
  if (!email) return null;
  const p = people?.get(low(email));
  return withHidden({ name: p?.name || JOURNEY_WHO_AR.team, role: p?.role || null }, { kind: p?.kind || 'team', by: low(email) });
};

/**
 * يضيف إلى كل بند reviewed: { name, role, at, status } وإلى كل مرحلة عليها تدخّل override_by: { name, role, at, note, action }.
 * لا يغيّر حالة ولا ترتيبًا، ولا ينقل البريد.
 * @param {any[]} journey @param {{ reqs?: any[], overrides?: any[], people?: Map<string, { name: string, role: string|null }> }} [opts]
 */
export function annotateJourney(journey, { reqs = [], overrides = [], people = new Map() } = {}) {
  const byReq = new Map((reqs || []).filter((r) => r?.reviewed_by).map((r) => [String(r.requirement_id), r]));
  return (journey || []).map((s) => {
    const items = (s.items || []).map((it) => {
      const r = byReq.get(String(it.id));
      if (!r) return it;
      // إنجاز لاحق للمراجعة (أكمله المشارك أو النظام بعد إعادة أو إلغاء) لا يُنسب إلى من راجع: المراجعة تكتب الوقتين من لحظة واحدة
      if (r.status === 'done' && r.completed_at && (!r.reviewed_at || String(r.reviewed_at) < String(r.completed_at))) return it;
      const who = whoOf(people, r.reviewed_by);
      return { ...it, reviewed: withHidden({ name: who.name, role: who.role, at: r.reviewed_at || null, status: r.status || null }, { kind: who.kind, by: who.by }) };
    });
    const o = s.override ? (overrides || []).filter((x) => x.stage_key === s.key && x.action === s.override)
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] : null;
    const who = o ? whoOf(people, o.by_email) : null;
    return { ...s, items, ...(o ? { override_by: withHidden({ name: who?.name || JOURNEY_WHO_AR.team, role: who?.role || null, at: o.created_at || null, note: o.note || null, action: o.action }, { kind: who?.kind || 'team', by: who?.by || null }) } : {}) };
  });
}

/** حالة البند الواحدة: منجز (آليًا) أو معتمد (بمراجعة) أو معاد أو بانتظار المراجعة أو ناقص */
export function itemStateKey(it) {
  // بند آلي عليه مراجعة قائمة: اعتماد يدوي تجاوز الآلية، فيُعرض من فعله وسببه
  if (it?.status === 'done') return it.reviewed ? 'approved' : 'done';
  if (it?.status === 'submitted') return 'submitted';
  if (it?.status === 'returned') return 'returned';
  return 'missing';
}

/** سطر «من وكيف ومتى» للبند، أو null إن لم يراجعه أحد. fmt يحوّل الوقت إلى تاريخ الرياض للعرض */
export function itemWhoLine(it, fmt = (d) => d) {
  const r = it?.reviewed;
  if (!r) return null;
  const st = itemStateKey(it);
  const verb = st === 'approved' ? (it.auto ? JOURNEY_WHO_AR.verb.override : JOURNEY_WHO_AR.verb.approved) : st === 'returned' ? JOURNEY_WHO_AR.verb.returned : st === 'missing' ? JOURNEY_WHO_AR.verb.missing : null;
  if (!verb) return null;
  const line = JOURNEY_WHO_AR.by(verb, r, r.at ? fmt(r.at) : '');
  return st === 'approved' && it.auto && it.note ? `${line} · ${JOURNEY_WHO_AR.reason(it.note)}` : line;
}

/** سطر «من وكيف ومتى» للمرحلة: التدخّل اليدوي أولًا، وإلا آخر من اعتمد بندًا فيها إن اكتملت */
export function stageWhoLine(s, fmt = (d) => d) {
  const o = s?.override_by;
  if (o) return JOURNEY_WHO_AR.by(JOURNEY_WHO_AR.override[o.action] || JOURNEY_WHO_AR.verb.stage, o, o.at ? fmt(o.at) : '');
  if (s?.status !== 'done') return null;
  const last = (s.items || []).filter((it) => itemStateKey(it) === 'approved' && it.reviewed?.at)
    .sort((a, b) => String(b.reviewed.at).localeCompare(String(a.reviewed.at)))[0];
  return last ? JOURNEY_WHO_AR.by(JOURNEY_WHO_AR.verb.stage, last.reviewed, fmt(last.reviewed.at)) : null;
}
