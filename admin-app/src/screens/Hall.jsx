// ════════════════════════════════════════════════════════════════
// القاعة الحية: شاشة العرض وتحكم الخبير (من اللوحة)
// ════════════════════════════════════════════════════════════════
// تُعرض على البروجكتر أو بمشاركة الشاشة في Meet. المكوّن المشترك HallControl (shared/hall) هو نفسه في بوابة الخبير بلا تغيير:
// هنا يُربط بإجراءات admin.hall-*، وتُمرَّر إليه أصناف المشهد (UI) فلا يمس شكله هناك. وبجواره طلبات الأقران (المرحلة 8).
import React, { useCallback, useEffect, useState } from 'react';
import '../hall-stage.css';
import { peopleAr } from '../cohort-now.js';
import { L } from '../leaders.js';
import { Stage, StagePage } from '../Stage.jsx';
import { LoadError, Spinner, useUI } from '../ui.jsx';
import { cohortStateAr } from '../../../supabase/functions/leaders-api/cohort-running.js';
import HallControl from '../../../shared/hall/HallControl.jsx';
import HallPeers from './HallPeers.jsx';

const ACTION = { state: 'admin.hall', open: 'admin.hall-open', step: 'admin.hall-step', split: 'admin.hall-split', assign: 'admin.hall-assign', close: 'admin.hall-close' };
const UI = Object.freeze({ card: 'hl-sec', row: 'hl-row', muted: 'stg-m', chip: 'hl-mode', link: 'stg-act', btn: 'hl-btn', ghost: 'hl-ghost', fields: 'hl-fields', ok: '' });
const TITLE = 'القاعة الحية';
const membersOf = (c) => c.members ?? c.enrolled ?? null;

// بلا دفعة مختارة: الصفحة تقول ما القاعة وتعرض الدفعات صفوفًا، بدل قائمة منسدلة وحدها في صفحة فارغة
function Pick({ cohorts, onPick }) {
  return (
    <section aria-label={TITLE}>
      <Stage low className="hl-stage" title={TITLE} say={cohorts.length ? 'اختر الدفعة التي تدير قاعتها' : 'لا دفعة مفتوحة'}
        sub="جلسة مباشرة لدفعة واحدة: توزيع الطاولات، وعرض الجمل، ومتابعة الإجابات والحضور لحظة بلحظة" />
      <StagePage className="hl-pg">
        {!cohorts.length ? <p className="stg-m">أنشئ دفعة من «البرامج والدفعات» ثم عد إلى هنا.</p> : (
          <ul className="stg-rows hl-cohorts">{cohorts.map((c) => {
            const n = membersOf(c);
            return (
              <li key={c.id}>
                <p className="stg-n"><button type="button" className="stg-open" onClick={() => onPick(c.id)}>{c.name}</button><small>{cohortStateAr(c)}</small></p>
                <p className="stg-m">{n == null ? '' : n === 0 ? 'لا مشارك بعد' : peopleAr(n)}</p>
                <span className="stg-verb" aria-hidden="true">أدر قاعتها</span>
              </li>
            );
          })}</ul>
        )}
      </StagePage>
    </section>
  );
}

export default function Hall({ canWrite }) {
  const { toast, prompt, confirm } = useUI();
  const [cohorts, setCohorts] = useState(null);
  const [failed, setFailed] = useState(null); // رسالة تعذّر القائمة: ليست «لا دفعة مفتوحة»
  const [cid, setCid] = useState(() => { try { return localStorage.getItem('hall.cohort') || ''; } catch { return ''; } });
  const load = useCallback(() => {
    setFailed(null);
    return L('admin.programs').then((r) => (r.success && Array.isArray(r.cohorts) ? setCohorts(r.cohorts.filter((c) => c.status !== 'closed')) : setFailed({ message: r.success ? 'لم تصل الدفعات.' : r.message })));
  }, []);
  useEffect(() => { load(); }, [load]);
  const call = useCallback((key, body) => L(ACTION[key], body), []);
  const pickCohort = (id) => { setCid(id); try { localStorage.setItem('hall.cohort', id); } catch { /* اختياري */ } };
  // دفعة واحدة مفتوحة تُختار وحدها، ودفعة محفوظة لم تعد في القائمة تُنسى
  useEffect(() => {
    if (!cohorts) return;
    if (cid && !cohorts.some((c) => c.id === cid)) pickCohort('');
    else if (!cid && cohorts.length === 1) pickCohort(cohorts[0].id);
  }, [cohorts]);
  if (failed || !cohorts) {
    return <><Stage low className="hl-stage" title={TITLE} busy={!failed} say={failed ? 'تعذّرت قراءة الدفعات' : 'نقرأ الدفعات'} />
      <StagePage className="hl-pg">{failed ? <LoadError message={failed.message} onRetry={load} /> : <Spinner />}</StagePage></>;
  }
  const c = cohorts.find((x) => x.id === cid);
  if (!c) return <Pick cohorts={cohorts} onPick={pickCohort} />;
  const n = membersOf(c);
  return (
    <>
      <Stage low className="hl-stage" title={TITLE} say={c.name} sub={[cohortStateAr(c), n > 0 && peopleAr(n)].filter(Boolean).join('، ')}
        act2={<label className="hl-switch"><span>الدفعة</span>
          <select aria-label="الدفعة" value={cid} onChange={(e) => pickCohort(e.target.value)}>
            <option value="">اختر الدفعة</option>
            {cohorts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select></label>} />
      <StagePage className="hl-pg" sideLabel="للاطلاع" side={<HallPeers key={cid} cohortId={cid} />}>
        <HallControl cohortId={cid} call={call} canWrite={canWrite} toast={toast} prompt={prompt} confirm={confirm} ui={UI} />
      </StagePage>
    </>
  );
}
