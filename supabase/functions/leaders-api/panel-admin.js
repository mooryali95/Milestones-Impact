// ════════════════════════════════════════════════════════════════
// لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية: رقابة الإدارة): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// حالة البند في اللجنة، ورقابة «من قيّم ومن فتح ماذا» (opened_at أول فتح وحده، لا آخر ظهور ولا تدفق مشاهدات)، وعدالة الحمل،
// وبنود صندوق «ينتظرني» للإدارة، وتصدير CSV. المصدر الواحد للخادم (panel-admin.ts) ولوحة الإدارة (CohortPanel.jsx وDecisionPanel).
import { PANEL_ADVISORY_AR } from './labels.js';
import { aggregate, callState, expectedLoad, panelCurrent, resolveChair, seatsLeft, settingsWarnings } from './panel.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const ms = (/** @type {any} */ t) => (t == null ? NaN : new Date(t).getTime());

export const PANEL_MEMBER_ACTIONS = Object.freeze(['accept', 'decline', 'invite', 'chair', 'remove']);
export const PANEL_ITEM_STATES = Object.freeze(['open', 'late', 'closed', 'provisional', 'overridden', 'routed']);
export const PANEL_STATE_AR = Object.freeze({
  open: 'قيد التحكيم', late: 'متأخر', closed: 'أُغلقت النتيجة', provisional: 'نتيجة مؤقتة', overridden: 'تجاوزتها الإدارة', routed: 'عادت إلى المقرّر الواحد',
});
export const MEMBER_STATUS_AR = Object.freeze({ invited: 'مرشَّح', volunteered: 'متطوع', accepted: 'مقبول', declined: 'معتذر/مرفوض', waiting: 'في الانتظار' });
export const CLOSE_REASON_AR = Object.freeze({
  all_submitted: 'سلّم الجميع', deadline: 'انقضت المهلة', panel_off: 'أُطفئت اللجنة', admin: 'أغلقته الإدارة',
});
export const CONFIDENCE_AR = Object.freeze({ full: 'كاملة', quorum: 'بالنصاب', below: 'دون المطلوب', none: 'لا تقييم' });
// إعلان الدعوة مرة في اليوم الواحد (حد المعدل): الإعادة في اليوم نفسه لا ترسل شيئًا
export const CALL_GAP_HOURS = 24;
export const REASON_MIN = 10;
// ما بعده يُعد «لا ملخص» بعد الإغلاق، وما قبله نافذة البند في الصندوق
export const NO_SUMMARY_AFTER_DAYS = 2;
export const INBOX_WINDOW_DAYS = 30;

/** هل يحق إعلان الدعوة الآن؟ @param {any} settings @param {Date|number|string} now */
export function callAllowed(settings, now) {
  const last = ms(settings?.call_announced_at);
  return !Number.isFinite(last) || ms(now) - last >= CALL_GAP_HOURS * HOUR;
}

/** حالة بند (نسخة) في اللجنة من إسناداته وصفوف نتيجتها @param {any[]} assignments @param {any[]} panelRows @param {number} now */
export function itemState(assignments, panelRows, now) {
  const rows = panelRows || [];
  if (rows.some((r) => r.kind === 'panel' && r.decision === 'override')) return 'overridden';
  const close = rows.find((r) => r.kind === 'panel' && r.decision === 'panel_close');
  if (close) return panelCurrent([close], now) ? 'closed' : 'provisional';
  const as = assignments || [];
  if (!as.length) return null;
  const open = as.filter((a) => a.status === 'assigned');
  if (!open.length && !as.some((a) => a.status === 'submitted')) {
    // أُعيد كل محكّم (فات الموعد أو اعتذر) والمهلة الإضافية قائمة: متأخر ينتظر إعادة الإسناد، لا «عاد إلى المقرّر الواحد»
    const stalled = as.some((a) => ['expired', 'cannot', 'conflict'].includes(a.release_reason));
    const due = Math.min(...as.map((a) => ms(a.due_date)).filter(Number.isFinite));
    const grace = Number(as[0]?.settings_snapshot?.grace_days ?? 2) * DAY;
    return stalled && Number.isFinite(due) && now < due + grace ? 'late' : 'routed';
  }
  return open.some((a) => ms(a.due_date) <= now) ? 'late' : 'open';
}

/**
 * رقابة الأعضاء: لكل خبير مسند/مسلَّم/متأخر/لم يُفتح، ومقياس عدالة الحمل (أعلى وأدنى بين المقبولين).
 * @param {any[]} members @param {any[]} assignments @param {number} now
 */
export function oversightOf(members, assignments, now) {
  const by = /** @type {Record<string, { assigned: number, submitted: number, late: number, unopened: number, released: number }>} */ ({});
  const row = (/** @type {string} */ id) => (by[id] ||= { assigned: 0, submitted: 0, late: 0, unopened: 0, released: 0 });
  for (const a of assignments || []) {
    if (!a.expert_id) continue;
    const r = row(a.expert_id);
    if (a.status === 'released') { r.released++; continue; }
    r.assigned++;
    if (a.status === 'submitted') r.submitted++;
    else {
      if (ms(a.due_date) <= now) r.late++;
      if (!a.opened_at) r.unopened++;
    }
  }
  const acc = (members || []).filter((m) => m.status === 'accepted');
  const loads = acc.map((m) => by[m.expert_id]?.assigned || 0);
  return {
    by,
    load: { max: loads.length ? Math.max(...loads) : 0, min: loads.length ? Math.min(...loads) : 0 },
  };
}

/**
 * لوحة الدفعة: الإعدادات والدعوة والمقاعد والرئيس والطاقة والأعضاء (بالمتطوعين وقائمة الانتظار) وسطر الحالة.
 * @param {{ settings: any, members: any[], experts: Record<string, any>, cohort: any, assignments: any[], panelRows: any[], initiatives: number, now: number }} x
 */
export function panelView(x) {
  const { settings, members, experts, cohort, assignments, panelRows, initiatives, now } = x;
  const acc = members.filter((m) => m.status === 'accepted');
  const left = seatsLeft(settings, members);
  // المتطوعون بترتيب تطوعهم: من يتجاوز المقاعد الباقية «في الانتظار»
  const vols = members.filter((m) => m.status === 'volunteered').sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const waiting = new Set(vols.slice(left).map((m) => m.expert_id));
  const ov = oversightOf(members, assignments, now);
  const chair = resolveChair(settings, members, cohort);
  const byVersion = new Map();
  for (const a of assignments) { if (!byVersion.has(a.version_id)) byVersion.set(a.version_id, []); byVersion.get(a.version_id).push(a); }
  const states = /** @type {Record<string, number>} */ ({});
  for (const [v, as] of byVersion) {
    const st = itemState(as, panelRows.filter((r) => r.version_id === v), now);
    if (st) states[st] = (states[st] || 0) + 1;
  }
  const judged = (states.closed || 0) + (states.provisional || 0) + (states.overridden || 0);
  return {
    settings, warnings: settingsWarnings(settings), call: callState(settings, members, now), call_allowed: callAllowed(settings, now),
    seats_left: left, accepted: acc.length, chair, capacity: expectedLoad(initiatives, settings.per_initiative, acc.length),
    members: members.map((m) => ({
      ...m, expert: experts[m.expert_id] || null, waiting: waiting.has(m.expert_id), chair: m.expert_id === chair,
      ...(ov.by[m.expert_id] || { assigned: 0, submitted: 0, late: 0, unopened: 0, released: 0 }),
    })).sort((a, b) => String(a.status).localeCompare(String(b.status)) || String(a.expert?.full_name || '').localeCompare(String(b.expert?.full_name || ''))),
    load: ov.load, states, items: byVersion.size, judged, initiatives,
  };
}

/** سطر الحالة: «مفعّلة · 3/5 مقاعد · 41/60 قُيّمت · 4 متأخرة · 2 أُغلقت بالبديل» @param {ReturnType<typeof panelView>} v */
export function statusLine(v) {
  const parts = [v.settings.enabled ? 'مفعّلة' : 'مطفأة', `${v.accepted}/${v.settings.seats} مقاعد`, `${v.judged}/${v.items} قُيّمت`];
  if (v.states.late) parts.push(`${v.states.late} متأخرة`);
  if (v.states.routed) parts.push(`${v.states.routed} عادت إلى المقرّر الواحد`);
  if (v.states.provisional) parts.push(`${v.states.provisional} مؤقتة`);
  return parts.join(' · ');
}

/**
 * كتلة البند في لوحة القرار: لكل محكّم الإسناد والفتح والتسليم والدرجة والملاحظة، والنتيجة (المغلقة أو معاينة التجميع الآن).
 * @param {{ assignments: any[], rows: any[], experts: Record<string, any>, rubric: any[], now: number }} x
 */
export function itemView(x) {
  const { assignments, rows, experts, rubric, now } = x;
  const byId = new Map((rows || []).map((r) => [r.id, r]));
  const judges = (assignments || []).map((a) => {
    const r = a.assessment_id ? byId.get(a.assessment_id) : null;
    return {
      id: a.id, expert_id: a.expert_id, name: experts[a.expert_id]?.full_name || '—', status: a.status, release_reason: a.release_reason || null,
      assigned_at: a.created_at || null, opened_at: a.opened_at || null, due_date: a.due_date || null, submitted_at: r?.created_at || null,
      score: r?.score ?? null, note: r?.note || null, late: a.status === 'assigned' && ms(a.due_date) <= now,
    };
  }).sort((a, b) => String(a.assigned_at || '').localeCompare(String(b.assigned_at || '')));
  const panelRows = (rows || []).filter((r) => r.kind === 'panel');
  const close = panelRows.find((r) => r.decision === 'panel_close') || null;
  const override = panelRows.filter((r) => r.decision === 'override').sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
  const linked = (assignments || []).filter((a) => a.status === 'submitted' && byId.has(a.assessment_id)).map((a) => ({ ...byId.get(a.assessment_id), assignment_id: a.id }));
  const per = Number(assignments?.[0]?.settings_snapshot?.per_initiative) || 2;
  const preview = aggregate(linked, rubric || [], { n_assigned: (assignments || []).filter((a) => a.status !== 'released' || a.assessment_id).length, per_initiative: per });
  return {
    state: itemState(assignments, rows, now), judges,
    result: close ? { advisory: true, score: close.score, ...(close.meta || {}), at: close.created_at, published: !!panelCurrent([close], now) } : null,
    override: override ? { advisory: true, score: override.score, reason: override.meta?.reason || override.note || null, by: override.author || null, at: override.created_at } : null,
    preview: close ? null : preview,
  };
}

/**
 * بنود صندوق الإدارة من بيانات اللجنة (inbox.js): متطوعون ينتظرون، إسناد متأخر، بند عالق، نتيجة دون المطلوب، بلا ملخص.
 * @param {{ members: any[], assignments: any[], closes: any[], capstones: Record<string, string>, names: Record<string, string>, experts: Record<string, any>, cohorts: Record<string, string>, now: number, seatsLeft?: Record<string, number> }} x
 */
export function panelInboxSrc(x) {
  const { members, assignments, closes, capstones, names, experts, cohorts, now } = x;
  const since = now - INBOX_WINDOW_DAYS * DAY;
  const out = { panel_volunteers_pending: /** @type {any[]} */ ([]), panel_overdue: /** @type {any[]} */ ([]), panel_stuck: /** @type {any[]} */ ([]), panel_below_quorum: /** @type {any[]} */ ([]), panel_no_summary: /** @type {any[]} */ ([]) };
  // الترقية من قائمة الانتظار: مقدمتها بعدد المقاعد الشاغرة في دفعتها (x.seatsLeft) تتقدم البنود بسطر «شغر مقعد»
  const vols = (members || []).filter((m) => m.status === 'volunteered')
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.expert_id).localeCompare(String(b.expert_id)));
  const used = /** @type {Record<string, number>} */ ({});
  const promoted = [], rest = [];
  for (const m of vols) {
    const left = Number(x.seatsLeft?.[m.cohort_id] ?? 0);
    const front = (used[m.cohort_id] || 0) < left;
    if (front) used[m.cohort_id] = (used[m.cohort_id] || 0) + 1;
    const item = { id: `${m.cohort_id}:${m.expert_id}`, title: experts[m.expert_id]?.full_name || '', sub: front ? `${cohorts[m.cohort_id] || ''} · شغر مقعد: اقبله أو ارفضه`.replace(/^ · /, '') : cohorts[m.cohort_id] || '', at: m.created_at, ...(front ? { promoted: true } : {}) };
    (front ? promoted : rest).push(item);
  }
  out.panel_volunteers_pending.push(...promoted, ...rest);
  // البند بلا محكّم قائم (أُعيد بانقضاء الموعد أو اعتذار) والمهلة الإضافية قائمة: يُنبَّه به فيُعاد إسناده (التصور هـ.3 وهـ.5)
  const closedV = new Set((closes || []).filter((c) => c.decision === 'panel_close').map((c) => c.version_id));
  const liveV = new Set((assignments || []).filter((a) => a.status !== 'released').map((a) => a.version_id));
  const seen = new Set();
  for (const a of assignments || []) {
    if (a.status === 'released') {
      if (!['expired', 'cannot', 'conflict'].includes(a.release_reason) || closedV.has(a.version_id) || liveV.has(a.version_id) || seen.has(a.version_id)) continue;
      const grace = Number(a.settings_snapshot?.grace_days ?? 2) * DAY;
      if (!(now < ms(a.due_date) + grace)) continue;
      seen.add(a.version_id);
      out.panel_stuck.push({ id: a.participant_id, participant_id: a.participant_id, title: names[a.participant_id] || '', sub: 'لا محكّم قائم عليها: أعد إسنادها قبل انقضاء المهلة الإضافية', at: a.due_date });
      continue;
    }
    if (a.status !== 'assigned' || !(ms(a.due_date) <= now)) continue;
    out.panel_overdue.push({ id: a.participant_id, participant_id: a.participant_id, title: names[a.participant_id] || '', sub: `المحكّم: ${experts[a.expert_id]?.full_name || '—'}`, at: a.due_date });
  }
  // ملخص الرئيس صف panel_summary مستقل (المرحلة الثالثة) يُقرأ مع صفوف الإغلاق، ولا يُعد إغلاقًا
  const summarized = new Set((closes || []).filter((c) => c.decision === 'panel_summary').map((c) => c.version_id));
  for (const c of closes || []) {
    if (c.decision === 'panel_summary') continue;
    if (!(ms(c.created_at) >= since)) continue;
    const base = { id: c.participant_id, participant_id: c.participant_id, title: names[c.participant_id] || '' };
    // أُغلقت النتيجة ولم يتحرك القرار بعدها: الوثيقة ما زالت بانتظار المراجعة
    if (capstones[c.participant_id] === 'submitted') out.panel_stuck.push({ ...base, sub: `نتيجة اللجنة ${c.score ?? '—'} ولم يُقرَّر بعد`, at: c.created_at });
    const until = ms(c.meta?.provisional_until);
    if (Number.isFinite(until) && now < until) out.panel_below_quorum.push({ ...base, sub: `تُنشر تلقائيًا ${new Date(until).toISOString().slice(0, 10)} ما لم تتدخل`, at: c.created_at });
    if (!c.meta?.summary && !summarized.has(c.version_id) && now - ms(c.created_at) >= NO_SUMMARY_AFTER_DAYS * DAY) out.panel_no_summary.push({ ...base, sub: 'لم يُكتب ملخص اللجنة', at: c.created_at });
  }
  return out;
}

/** صفوف تصدير الإسنادات (يصدّرها زر التصدير الموحد في اللوحة): بلا بريد ولا ملاحظات المحكّمين (الحد الأدنى) @param {any[]} rows */
export const panelExportRows = (rows) => (rows || []).map((r) => ({
  participant: r.participant || '', expert: r.expert || '', status: r.status || '', assigned_at: r.assigned_at || null, opened_at: r.opened_at || null, due_date: r.due_date || null, score: r.score ?? null,
}));

/** سطر واحد في رحلة المشارك للإدارة (المرحلة الرابعة): الحالة والتسليم والدرجة المنشورة وأسماء المحكّمين (للإدارة وحدها) @param {any} p كتلة admin.panel-item */
export function journeyPanelLine(p) {
  if (!p) return null;
  const live = (p.judges || []).filter((j) => j.status !== 'released');
  const parts = [`لجنة التحكيم: ${PANEL_STATE_AR[p.state] || p.state || '—'}`, `سلّم ${live.filter((j) => j.status === 'submitted').length} من ${live.length}`];
  const score = p.override?.score ?? p.result?.score;
  if (score != null) parts.push(`الدرجة ${score} ${PANEL_ADVISORY_AR.tag}${p.override ? ' (تجاوز الإدارة)' : p.result && !p.result.published ? ' (مؤقتة)' : ''}`);
  if (live.length) parts.push(`المحكّمون: ${live.map((j) => j.name).join('، ')}`);
  return parts.join(' · ');
}

/** مطابقة خطة المعاينة بالخطة المحسوبة عند التطبيق (الترتيب لا يهم) @param {any[]} a @param {{ version_id: string, expert_id: string }[]} b */
export function samePlan(a, b) {
  const key = (/** @type {any} */ x) => `${x?.version_id}:${x?.expert_id}`;
  const A = new Set((a || []).map(key));
  return A.size === (b || []).length && (b || []).every((x) => A.has(key(x)));
}
