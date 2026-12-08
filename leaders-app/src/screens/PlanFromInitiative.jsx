// «حوّل مبادرتك إلى خطة» (المنظومة، الاستمرارية 1، اعتماد المالك 2026-12-08): زر في بطاقة الوثيقة المعتمدة.
// يظهر حين يجيب الخادم أن النقلة ممكنة (eco.plan.state · can) والمشارك عضو في المنظومة والمخطِّط مفتوح له، وإلا لا يُرسم شيء.
// الضغطة عبور عادي إلى المخطِّط بإشارة ثابتة في جزء الرابط (ECO_PLAN_MARK): لا بيانات في الرابط، والمخطِّط يطلب البذرة بجلسته.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { toolsOf, toolState } from '../eco.js';
import { ECO_CROSSING, ECO_PLAN_MARK, ecoCross } from '../eco-cross.js';

export const PLAN_AR = {
  cta: 'حوّل مبادرتك إلى خطة',
  line: 'يفتح المخطِّط وينشئ خطة من أنشطة جدولك وتواريخها، مرة واحدة. بعدها تُدار الخطة هناك ولا تتغير وثيقتك.',
};

// أداة المخطِّط من حال المنظومة إن كان عضوًا وهي مفتوحة له، وإلا null
export function plannerTool(eco) {
  if (!eco?.success || !eco.ready || eco.member !== true) return null;
  const t = toolsOf(eco).find((x) => x.key === 'planner');
  return t && toolState(t, eco).open ? t : null;
}

export default function PlanFromInitiative({ ask = call, cross = ecoCross }) {
  const [tool, setTool] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    (async () => {
      const s = await Promise.resolve().then(() => ask('eco.plan.state')).catch(() => null);
      if (!s?.success || s.can !== true) return;
      const eco = await Promise.resolve().then(() => ask('eco.state')).catch(() => null);
      if (alive.current) setTool(plannerTool(eco));
    })();
    return () => { alive.current = false; };
  }, [ask]);
  if (!tool) return null;
  const go = async () => {
    if (busy) return;
    setErr(''); setBusy(true);
    const r = await cross(tool, { mark: ECO_PLAN_MARK });
    if (!alive.current) return;
    setBusy(false);
    if (!r.ok) setErr(r.message);
  };
  return (
    <div className="stack" data-testid="plan-from-initiative">
      <p className="small muted">{PLAN_AR.line}</p>
      <div><button type="button" className="btn sm" onClick={go} disabled={busy} aria-busy={busy}>{busy ? ECO_CROSSING : PLAN_AR.cta}</button></div>
      {err && <p className="small" role="alert">{err}</p>}
    </div>
  );
}
