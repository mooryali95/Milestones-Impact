// «نظرة المشرف» في بوابة الخبير (قرار المالك 2026-11-30): كل محكّم ومن لديه، وكل ما ينتظر قرارًا بنوعه وصاحبه
// ومحكّمه وأيام انتظاره، والمتأخر أولًا. المشرف العام يرى الكل ويتصرف بصفته، والخبير العادي نطاقه وحده.
// تُطلب عند الفتح وحده (xp.overview)، فلا تثقل اللوحة لمن لا يحتاجها.
import React, { useCallback, useEffect, useState } from 'react';
import { xpCall } from '../api.js';
import { OVERVIEW_ACTION_AR } from '../../../supabase/functions/leaders-api/supervisor-view.js';

const TEXT = {
  supervisor: { title: 'نظرة المشرف', hint: 'كل ما ينتظر قرارًا على المنصة، والمتأخر أولًا. ما تتخذه هنا يُسجَّل باسم «المشرف العام».' },
  expert: { title: 'نظرة على مشاركيك', hint: 'ما ينتظر قرارًا من مشاركيك ودفعاتك وحدهم، والمتأخر أولًا.' },
};

function Act({ item, onDone }) {
  const [open, setOpen] = useState(null);
  const [note, setNote] = useState('');
  const [opts, setOpts] = useState(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const start = async (a) => {
    setOpen(a); setErr(''); setNote('');
    if (a === 'reassign' && item.kind === 'consultation') {
      const r = await xpCall('xp.overview-reassign-options', { id: item.id });
      setOpts(r.success ? (r.options || []) : []);
      if (!r.success) setErr(r.message);
    }
  };
  const send = async () => {
    setBusy(true); setErr('');
    const r = await xpCall('xp.overview-act', { kind: item.kind, id: item.id, action: open, note, expert_id: pick || undefined });
    setBusy(false);
    if (!r.success) { setErr(r.message); return; }
    setOpen(null); onDone(`${OVERVIEW_ACTION_AR[open]}: ${item.participant}`);
  };
  if (!item.actions?.length) return null;
  if (!open) return <div className="row">{item.actions.map((a) => <button key={a} type="button" className={a === 'approve' ? 'btn sm' : 'btn ghost sm'} onClick={() => start(a)}>{OVERVIEW_ACTION_AR[a]}</button>)}</div>;
  const needsNote = open === 'return' || (open === 'reassign' && item.kind === 'consultation');
  return (
    <div className="stack" data-testid="xp-ov-act">
      {open === 'reassign' && item.kind === 'consultation' && (
        <label className="stack small">الخبير
          <select value={pick} onChange={(ev) => setPick(ev.target.value)}>
            <option value="">اختر خبيرًا</option>
            {(opts || []).filter((o) => !o.current).map((o) => <option key={o.id} value={o.id}>{o.full_name}{o.why ? ` (${o.why})` : ''}</option>)}
          </select>
        </label>
      )}
      {open === 'reassign' && item.kind === 'model_gate' && <p className="small muted">تنتقل البطاقة إلى مراجعة الفريق وتخرج من قائمة المحكّم.</p>}
      {needsNote && <label className="stack small">{open === 'return' ? 'ملاحظتك للمشارك' : 'سبب التغيير'}
        <textarea rows={2} value={note} onChange={(ev) => setNote(ev.target.value)} /></label>}
      {err && <p className="small err" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn sm" disabled={busy || (needsNote && note.trim().length < 5) || (open === 'reassign' && item.kind === 'consultation' && !pick)} onClick={send}>تأكيد {OVERVIEW_ACTION_AR[open]}</button>
        <button type="button" className="btn ghost sm" onClick={() => setOpen(null)}>إلغاء</button>
      </div>
    </div>
  );
}

export default function SupervisorOverview({ supervisor = false, say }) {
  const t = supervisor ? TEXT.supervisor : TEXT.expert;
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  const [f, setF] = useState({ cohort: '', org: '', judge: '', kind: '' });
  const load = useCallback(async (filters) => { setD(null); setD(await xpCall('xp.overview', filters)); }, []);
  useEffect(() => { if (open) load(f); }, [open, f, load]);
  const sel = (key, label, list) => (
    <label className="stack small">{label}
      <select value={f[key]} onChange={(ev) => setF((x) => ({ ...x, [key]: ev.target.value }))} data-testid={`xp-ov-${key}`}>
        <option value="">الكل</option>
        {(list || []).map((o) => <option key={o.id} value={o.id}>{o.name || 'بلا اسم'}</option>)}
      </select>
    </label>
  );
  return (
    <details className="card stack" onToggle={(ev) => setOpen(ev.currentTarget.open)} data-testid="xp-overview">
      <summary><h2 className="as-h3" style={{ display: 'inline' }}>{t.title}</h2></summary>
      <p className="small muted">{t.hint}</p>
      {open && !d && <p className="small muted">جارٍ التحميل</p>}
      {d && !d.success && <div className="alert err" role="alert">{d.message} <button type="button" className="btn ghost sm" onClick={() => load(f)}>أعد المحاولة</button></div>}
      {d?.success && (
        <>
          <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
            {sel('cohort', 'الدفعة', d.options.cohorts)}
            {sel('org', 'الجهة', d.options.orgs)}
            {supervisor && sel('judge', 'المحكّم', d.options.judges)}
            {sel('kind', 'النوع', d.options.kinds)}
          </div>
          {supervisor && d.judges.length > 0 && (
            <div className="stack" data-testid="xp-ov-judges">
              <h3 className="as-h4">المحكّمون ومن لديهم</h3>
              {d.judges.map((j) => (
                <div key={j.id || 'none'} className="row between small">
                  <b>{j.name || 'بلا محكّم'}</b>
                  <span className="muted">{j.participants} مشارك · {j.pending} ينتظر{j.late ? ` · ${j.late} تجاوز المهلة` : ''}</span>
                </div>
              ))}
            </div>
          )}
          <p className="small"><b>{d.total}</b> ينتظر قرارًا{d.late ? `، منها ${d.late} تجاوز المهلة` : ''}</p>
          {d.items.length ? d.items.map((x) => (
            <div key={`${x.kind}:${x.id}`} className="xpp-person stack" data-testid="xp-ov-item">
              <div className="row between">
                <span><b>{x.participant}</b> <small className="muted">{x.kind_ar}{x.sub ? ` · ${x.sub}` : ''}</small></span>
                {x.late > 0 && <span className="chip warn" data-testid="xp-ov-late">{x.late_ar}</span>}
              </div>
              <small className="muted">{[x.judge ? `المحكّم: ${x.judge}` : null, x.org || null, x.waiting_ar ? `ينتظر ${x.waiting_ar}` : null].filter(Boolean).join(' · ')}</small>
              <Act item={x} onDone={(m) => { say?.(m); load(f); }} />
            </div>
          )) : <p className="muted small">لا شيء ينتظر قرارًا هنا.</p>}
        </>
      )}
    </details>
  );
}
