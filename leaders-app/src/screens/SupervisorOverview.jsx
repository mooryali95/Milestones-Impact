// «نظرة المشرف» في بوابة الخبير (قرار المالك 2026-11-30): كل محكّم ومن لديه، وكل ما ينتظر قرارًا بنوعه وصاحبه
// ومحكّمه وأيام انتظاره، والمتأخر أولًا. المشرف العام يرى الكل ويتصرف بصفته، والخبير العادي نطاقه وحده.
// تُطلب عند الفتح وحده (xp.overview)، فلا تثقل اللوحة لمن لا يحتاجها.
import React, { useCallback, useEffect, useState } from 'react';
import { xpCall } from '../api.js';
import { OVERVIEW_ACTION_AR } from '../../../supabase/functions/leaders-api/supervisor-view.js';
import { COUNT_KINDS } from '../../../supabase/functions/leaders-api/expert-counts.js';
import { XP_COUNTS_AR } from '../../../supabase/functions/leaders-api/labels.js';

const TEXT = {
  supervisor: { title: 'نظرة المشرف', hint: 'كل ما يحبس مشاركًا على المنصة وما للقراءة وللعلم، والمتأخر أولًا. ما تتخذه هنا يُسجَّل باسم «المشرف العام».' },
  expert: { title: 'نظرة على مشاركيك', hint: 'ما يحبس مشاركيك ودفعاتك وما للقراءة وللعلم، والمتأخر أولًا.' },
};

function Act({ item, onDone }) {
  const [open, setOpen] = useState(null);
  const [note, setNote] = useState('');
  const [opts, setOpts] = useState(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [optsFail, setOptsFail] = useState(false);
  const start = async (a) => {
    setOpen(a); setErr(''); setNote(''); setPick(''); setOpts(null);
    if (a === 'reassign' && item.kind === 'consultation') {
      await loadOpts();
    }
  };
  // تعذّر القراءة غير «لا خبير متاح»: يبقى opts فارغًا (null) ويُعرض الخطأ بزر إعادة المحاولة
  const loadOpts = async () => {
    setErr(''); setOptsFail(false);
    const r = await xpCall('xp.overview-reassign-options', { id: item.id });
    if (r.success) setOpts(r.options || []); else { setOptsFail(true); setErr(r.message); }
  };
  const send = async () => {
    setBusy(true); setErr('');
    const r = await xpCall('xp.overview-act', { kind: item.kind, id: item.id, decision: open, note, expert_id: pick || undefined });
    setBusy(false);
    if (!r.success) { setErr(r.message); return; }
    setOpen(null); onDone(`${OVERVIEW_ACTION_AR[open]}: ${item.participant}`);
  };
  if (!item.actions?.length) return null;
  if (!open) return <div className="row">{item.actions.map((a) => <button key={a} type="button" className={a === 'approve' ? 'btn sm' : 'btn ghost sm'} onClick={() => start(a)}>{OVERVIEW_ACTION_AR[a]}</button>)}</div>;
  const needsNote = open === 'return' || (open === 'reassign' && item.kind === 'consultation');
  const pickList = (opts || []).filter((o) => !o.current);
  const needsPick = open === 'reassign' && item.kind === 'consultation';
  const hintId = `xp-ov-hint-${item.kind}-${item.id}`;
  const why = needsPick && optsFail ? ''
    : needsPick && opts && !pickList.length ? 'لا خبير آخر متاح لهذا النوع الآن.'
    : needsPick && !pick ? 'اختر الخبير أولًا.'
    : needsNote && note.trim().length < 5 ? 'اكتب خمسة أحرف على الأقل.' : '';
  return (
    <div className="stack" data-testid="xp-ov-act">
      {needsPick && !opts && !optsFail && <p className="small muted" role="status">جارٍ تحميل الخبراء</p>}
      {needsPick && opts && (
        <label className="stack small" style={{ display: 'grid' }}>الخبير
          <select value={pick} onChange={(ev) => setPick(ev.target.value)}>
            <option value="">اختر خبيرًا</option>
            {pickList.map((o) => <option key={o.id} value={o.id}>{o.full_name}{o.why ? ` (${o.why})` : ''}</option>)}
          </select>
        </label>
      )}
      {open === 'reassign' && item.kind === 'model_gate' && <p className="small muted">تنتقل البطاقة إلى مراجعة الفريق وتخرج من قائمة المحكّم.</p>}
      {needsNote && <label className="stack small" style={{ display: 'grid' }}>{open === 'return' ? 'ملاحظتك للمشارك' : 'سبب التغيير'}
        <textarea rows={2} value={note} onChange={(ev) => setNote(ev.target.value)} /></label>}
      {err && <p className="small err" role="alert">{err}{optsFail && <> <button type="button" className="btn ghost sm" onClick={loadOpts}>أعد المحاولة</button></>}</p>}
      {why && <p id={hintId} className="small muted" data-testid="xp-ov-why">{why}</p>}
      <div className="row">
        <button type="button" className="btn sm" disabled={busy || !!why || (needsPick && !pick)} aria-describedby={why ? hintId : undefined} onClick={send}>تأكيد {OVERVIEW_ACTION_AR[open]}</button>
        <button type="button" className="btn ghost sm" onClick={() => setOpen(null)}>إلغاء</button>
      </div>
    </div>
  );
}

export default function SupervisorOverview({ supervisor: known = false }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  // صفته من رد النظرة نفسها حين يصل، وقبله من اللوحة
  const supervisor = typeof d?.supervisor === 'boolean' ? d.supervisor : known;
  const t = supervisor ? TEXT.supervisor : TEXT.expert;
  // نتيجة القرار فوق القائمة نفسها، لا في رأس اللوحة: صفه خرج منها
  const [done, setDone] = useState('');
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
      <summary className="as-h3">{t.title}</summary>
      <p className="small muted">{t.hint}</p>
      <div role="status" aria-live="polite" className="small muted">{open && !d ? XP_COUNTS_AR.counting : ''}</div>
      {d && !d.success && <div className="alert err" role="alert">{d.message} <button type="button" className="btn ghost sm" onClick={() => load(f)}>أعد المحاولة</button></div>}
      {d?.success && (
        <>
          <div className="xp-ov-filters">
            {sel('cohort', 'الدفعة', d.options.cohorts)}
            {sel('org', 'الجهة', d.options.orgs)}
            {supervisor && sel('judge', 'المحكّم', d.options.judges)}
            {sel('kind', 'النوع', d.options.kinds)}
          </div>
          {supervisor && d.judges.length > 0 && (
            <div className="stack" data-testid="xp-ov-judges">
              <h3 className="as-h4">المحكّمون ومن لديهم</h3>
              {d.judges.map((j) => (
                <div key={j.id || 'none'} className="row small" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
                  <b>{j.name || 'بلا محكّم'}</b>
                  <span className="muted">{XP_COUNTS_AR.judgeLine(j)}</span>
                </div>
              ))}
            </div>
          )}
          {/* الأقسام الثلاثة مفصولة بتعريف كل منها (expert-counts.js): الحابس ومتأخره كرأس لوحة الخبير، والقراءة لا تتأخر */}
          <div className="stack" data-testid="xp-ov-buckets">
            <p className="small" data-testid="xp-ov-blocking" title={XP_COUNTS_AR.blockingDef(COUNT_KINDS.model_gate.sla, COUNT_KINDS.capstone.sla)}><b>{XP_COUNTS_AR.blocking(d.blocking ?? 0, d.blocking_late ?? 0)}</b></p>
            <p className="small muted">{XP_COUNTS_AR.blockingDef(COUNT_KINDS.model_gate.sla, COUNT_KINDS.capstone.sla)}</p>
            <p className="small" data-testid="xp-ov-reading">{XP_COUNTS_AR.reading(d.reading ?? 0)} <span className="muted">{XP_COUNTS_AR.readingDef}</span></p>
            <p className="small" data-testid="xp-ov-fyi">{XP_COUNTS_AR.fyi(d.fyi ?? 0)} <span className="muted">{XP_COUNTS_AR.fyiDef}</span></p>
          </div>
          {done && <p className="alert ok small" role="status" data-testid="xp-ov-done">{done}</p>}
          {d.items.length ? d.items.map((x) => (
            <div key={`${x.kind}:${x.id}`} className="xpp-person stack" data-testid="xp-ov-item">
              <div className="row between">
                <span><b>{x.participant}</b> <small className="muted">{x.kind_ar}{x.sub ? ` · ${x.sub}` : ''}</small></span>
                {x.late > 0 && <span className="chip warn" data-testid="xp-ov-late">{x.late_ar}</span>}
              </div>
              <small className="muted">{[x.judge ? `المحكّم: ${x.judge}` : null, x.org || null, x.waiting_ar ? `ينتظر ${x.waiting_ar}` : null].filter(Boolean).join(' · ')}</small>
              <Act item={x} onDone={(m) => { setDone(m); load(f); }} />
            </div>
          )) : <p className="muted small">لا شيء ينتظر قرارًا هنا.</p>}
        </>
      )}
    </details>
  );
}
