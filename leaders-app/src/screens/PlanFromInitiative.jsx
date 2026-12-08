// «حوّل مبادرتك إلى خطة» (المنظومة، الاستمرارية 1، اعتماد المالك 2026-12-08): زر في بطاقة الوثيقة المعتمدة.
// يظهر حين يجيب الخادم أن النقلة ممكنة (eco.plan.state · can) والمشارك عضو في المنظومة والمخطِّط مفتوح له، وإلا لا يُرسم شيء.
// بعد إنشاء الخطة (linked) يُعرض تقدمها لصاحبها وحده: نسبة وحال، ورابط يفتحها بعبور عادي بلا إشارة (م3).
// الضغطة عبور عادي إلى المخطِّط بإشارة ثابتة في جزء الرابط (ECO_PLAN_MARK): لا بيانات في الرابط، والمخطِّط يطلب البذرة بجلسته.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { toolsOf, toolState } from '../eco.js';
import { ECO_CROSSING, ECO_PLAN_MARK, ecoCross } from '../eco-cross.js';

export const PLAN_AR = {
  cta: 'حوّل مبادرتك إلى خطة',
  line: 'يفتح المخطِّط وينشئ خطة من أنشطة جدولك وتواريخها، مرة واحدة. بعدها تُدار الخطة هناك ولا تتغير وثيقتك.',
  linked: 'لمبادرتك خطة في المخطِّط.',
  open: 'افتح خطتك',
  health: { on_track: 'على المسار', at_risk: 'معرّضة للتأخر', late: 'متأخرة' },
  progress: (p) => `خطة مبادرتك في المخطِّط: ${p.pct}% · ${PLAN_AR.health[p.health]}`,
};
// سطر الخطة القائمة: بتقدمها إن نُشر ملخصها وكان سليمًا، وإلا الجملة العامة
export const linkedLine = (p) => (p && Number.isInteger(p.pct) && p.pct >= 0 && p.pct <= 100 && Object.prototype.hasOwnProperty.call(PLAN_AR.health, p.health) ? PLAN_AR.progress(p) : PLAN_AR.linked);

// أداة المخطِّط من حال المنظومة إن كان عضوًا وهي مفتوحة له، وإلا null
export function plannerTool(eco) {
  if (!eco?.success || !eco.ready || eco.member !== true) return null;
  const t = toolsOf(eco).find((x) => x.key === 'planner');
  return t && toolState(t, eco).open ? t : null;
}

export default function PlanFromInitiative({ ask = call, cross = ecoCross }) {
  const [tool, setTool] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    (async () => {
      const s = await Promise.resolve().then(() => ask('eco.plan.state')).catch(() => null);
      if (!s?.success || (s.can !== true && s.linked !== true)) return;
      const eco = await Promise.resolve().then(() => ask('eco.state')).catch(() => null);
      if (alive.current) { setPlan(s.linked === true ? { progress: s.progress || null } : null); setTool(plannerTool(eco)); }
    })();
    return () => { alive.current = false; };
  }, [ask]);
  if (!tool) return null;
  const go = async () => {
    if (busy) return;
    setErr(''); setBusy(true);
    const r = await cross(tool, plan ? {} : { mark: ECO_PLAN_MARK });
    if (!alive.current) return;
    setBusy(false);
    if (!r.ok) setErr(r.message);
  };
  return (
    <div className="stack" data-testid="plan-from-initiative">
      <p className="small muted" data-testid={plan ? 'plan-progress' : undefined}>{plan ? linkedLine(plan.progress) : PLAN_AR.line}</p>
      <div><button type="button" className={plan ? 'btn ghost sm' : 'btn sm'} onClick={go} disabled={busy} aria-busy={busy}>{busy ? ECO_CROSSING : (plan ? PLAN_AR.open : PLAN_AR.cta)}</button></div>
      {err && <p className="small" role="alert">{err}</p>}
    </div>
  );
}
