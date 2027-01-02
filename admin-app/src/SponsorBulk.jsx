// شريط القرار الواحد لعدة طلبات رعاية من جهة واحدة: ما سيحدث، ثم السبب، ثم فعل واحد بارز (المنطق في sponsor-bulk.js)
import React, { useState } from 'react';
import { L } from './leaders.js';
import { useUI } from './ui.jsx';
import { bulkPlan, peopleAr, REASON_MIN, runDecisions } from './sponsor-bulk.js';

export default function SponsorBulk({ rows, orgName, onClear, onDone, call = L }) {
  const { toast, confirm } = useUI();
  const [why, setWhy] = useState('');
  const [step, setStep] = useState(null);
  const [result, setResult] = useState(null);
  const plan = bulkPlan(rows);
  const reason = why.trim();
  const short = plan.needReason && reason.length < REASON_MIN;
  const go = async (approve) => {
    const names = rows.slice(0, 20).map((x) => x.participants?.full_name || '').filter(Boolean);
    const more = rows.length - names.length;
    const title = approve ? `قبول رعاية ${peopleAr(plan.n)} من «${orgName}»؟` : `تحويل ${peopleAr(plan.n)} إلى الدفع الفردي؟`;
    if (!(await confirm(title, { ok: approve ? 'اقبل المحددين' : 'ارفض المحددين', lines: [`${names.join('، ')}${more > 0 ? ` و${more} غيرهم` : ''}`, ...(approve ? plan.lines : []), 'يصل كل واحد منهم بريد بالقرار.'] }))) return;
    setResult(null); setStep(0);
    const r = await runDecisions(call, rows, { approve, reason }, setStep);
    setStep(null); setResult(r);
    toast(`${approve ? 'قُبلت رعاية' : 'حُوّل إلى الدفع الفردي'} ${peopleAr(r.done)}${r.failed.length ? `، وتعذّر ${r.failed.length}` : ''}${r.stayed ? `، وبقي ${r.stayed} خارج دفعة الجهة` : ''}`);
    if (!r.failed.length) setWhy('');
    onDone(r);
  };
  if (!rows.length) return null;
  const busy = step != null;
  return (
    <div className="sp-bulk" role="region" aria-label="قرار واحد للمحددين" data-testid="sponsor-bulk">
      <p><b aria-live="polite">{peopleAr(plan.n)} من «{orgName}»</b> <span className="la-muted">{plan.lines.join(' ')}</span></p>
      {plan.needReason && <label className="small">سبب القبول، يُحفظ في سجل كل واحد منهم
        <textarea rows={2} maxLength={300} value={why} disabled={busy} onChange={(e) => setWhy(e.target.value)} /></label>}
      <div className="la-row">
        <button type="button" className="btn-sm primary" disabled={busy || short} onClick={() => go(true)}>اقبل المحددين</button>
        <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => go(false)}>حوّلهم إلى الدفع الفردي</button>
        <button type="button" className="btn-sm ghost" disabled={busy} onClick={onClear}>ألغِ التحديد</button>
        {short && <span className="la-muted small">اكتب السبب لتفعيل القبول</span>}
        {busy && <span role="status"><progress max={rows.length} value={step} /> {step} من {rows.length}</span>}
      </div>
      {result?.failed.length > 0 && !busy && <div role="alert"><b>بقي معلقًا:</b>
        <ul>{result.failed.map((f) => <li key={f.id}><bdi>{f.name || f.id}</bdi>: {f.error}</li>)}</ul></div>}
    </div>
  );
}
