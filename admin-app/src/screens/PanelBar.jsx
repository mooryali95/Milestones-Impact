// ════════════════════════════════════════════════════════════════
// شريط لجنة التحكيم في قائمة المبادرات (التصور 2026-12-06، المرحلة الثانية)
// ════════════════════════════════════════════════════════════════
// يظهر وحده حين تُصفّى القائمة بدفعة لجنتها مفعّلة (panelInScope)، فلا يتغير شيء لمن لا لجنة عنده: سطر الحالة وعدّ البنود بحالتها،
// و«أسند المحددة للجنة» أو «وزّع كل الدفعة» بمعاينة أولًا ثم تطبيق (admin.panel-assign، نافذة التحديد نفسها في القائمة).
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { PANEL_PRESET, panelInScope } from '../../../supabase/functions/leaders-api/capstone-views.js';
import { PANEL_STATE_AR } from '../../../supabase/functions/leaders-api/panel-admin.js';

export default function PanelBar({ cohortId, sel, canWrite, onDone }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => setD(await L('admin.panel-get', { cohort_id: cohortId }));
  useEffect(() => { setD(null); setPlan(null); if (cohortId) load(); }, [cohortId]);
  // تغيّر التحديد يُبطل المعاينة: لا يُطبَّق إلا ما عوين
  const selKey = sel?.all ? '*' : (sel?.ids || []).join(',');
  useEffect(() => { setPlan(null); }, [selKey]);
  if (!panelInScope(cohortId, d)) return null;
  const ids = sel?.all ? null : sel?.ids || [];
  const body = { cohort_id: cohortId, mode: 'auto', ...(ids?.length ? { participant_ids: ids } : {}) };
  const preview = async () => {
    setBusy(true);
    const r = await L('admin.panel-assign', { ...body, dry_run: true });
    setBusy(false);
    if (!r.success) return toast(r.message);
    setPlan(r);
  };
  const apply = async () => {
    if (!(await confirm(`يُسند ${plan.plan.length} تحكيمًا كما في المعاينة. متابعة؟`, { ok: 'أسند' }))) return;
    setBusy(true);
    const r = await L('admin.panel-assign', { ...body, dry_run: false, expect_plan: plan.plan.map((p) => ({ version_id: p.version_id, expert_id: p.expert_id })) });
    setBusy(false);
    if (!r.success) { if (r.code === 'plan_changed') setPlan(null); return toast(r.message); }
    toast(`أُسند ${r.assigned}${r.failed?.length ? `، وتعذّر ${r.failed.length}` : ''}`);
    setPlan(null); await load(); onDone?.();
  };
  return (
    <div className="la-card stack" data-testid="panel-bar" aria-label={PANEL_PRESET.label}>
      <p><b>{PANEL_PRESET.label}:</b> {d.line}</p>
      {Object.keys(d.states || {}).length > 0 && <p className="la-muted small">{PANEL_PRESET.states.filter((k) => d.states[k]).map((k) => `${PANEL_STATE_AR[k]}: ${d.states[k]}`).join(' · ')}</p>}
      {canWrite && (
        <div className="la-row">
          <button type="button" className="btn-sm" disabled={busy || d.accepted < 1} data-testid="panel-bar-preview" onClick={preview}>
            {ids?.length ? `أسند المحددة (${ids.length}) للجنة — معاينة` : 'وزّع وثائق الدفعة على اللجنة — معاينة'}</button>
        </div>
      )}
      {plan && (
        <div className="stack small" data-testid="panel-bar-plan">
          <p>معاينة: {plan.plan.length} إسنادًا على {plan.docs} مبادرة{plan.short ? ` · ${plan.short} تنقصها محكّمون` : ''}</p>
          <div className="la-row">
            {plan.plan.length > 0 && <button type="button" className="btn-sm primary" disabled={busy} onClick={apply}>طبّق</button>}
            <button type="button" className="btn-sm ghost" onClick={() => setPlan(null)}>إلغاء</button>
          </div>
        </div>
      )}
    </div>
  );
}
