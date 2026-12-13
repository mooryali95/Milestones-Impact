// ════════════════════════════════════════════════════════════════
// «تحكيمي» في لوحة الخبير (لجنة التحكيم، المرحلة الثالثة): بطاقة الدعوة والموجز، والبنود المسندة بصفحات بلا سقف، وملخص الرئيس
// ════════════════════════════════════════════════════════════════
// لا يظهر شيء لمن لا دعوة له ولا بنود (اللجنة مطفأة: لا تغيير في اللوحة). البيانات من xp.panel-calls وxp.panel-items
// (panel-judge.ts)، والترشيح والترتيب والصفحات في الخادم. تقييم البند بنمط اللجنة في CapstoneReview (PanelJudgeForm):
// إقرار عدم التضارب أولًا، ولا يرى المحكّم شيئًا من زملائه. النصوص من PANEL_AR في labels.js.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { xpCall } from '../api.js';
import { PANEL_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { PanelJudgeForm, PanelSummaryForm } from './CapstoneReview.jsx';
import { panelCount } from '../xp-inbox.js';

const F = PANEL_AR.filters;

function CallCard({ c, brief, onOp, busy }) {
  // الموجز مفتوح لمن ينتظر إقراره: التسليم محجوب في الخادم حتى يُقر (xp.panel-submit ← brief_ack)
  const [open, setOpen] = useState(!!c.can?.ack);
  return (
    <div className="xpp-torate stack" style={{ gap: 6 }} data-testid="panel-call">
      <div className="row between wrap">
        <span><b>{PANEL_AR.callTitle(c.cohort)}</b> <small className="muted">· {c.status ? PANEL_AR.member[c.status] : PANEL_AR.callState[c.state]}{c.waiting ? ` · ${PANEL_AR.waiting}` : ''}</small></span>
      </div>
      <p className="small muted">{c.line}</p>
      {c.can?.ack && <p className="small" role="status" data-testid="panel-brief-needed"><b>{PANEL_AR.briefNeeded}</b></p>}
      <div className="row wrap">
        {['volunteer', 'accept_invite', 'withdraw', 'decline'].filter((k) => c.can[k]).map((k) => (
          <button key={k} type="button" className={`btn sm${k === 'withdraw' || k === 'decline' ? ' ghost' : ''}`} disabled={busy} onClick={() => onOp(c.cohort_id, k)}>{PANEL_AR.ops[k]}</button>
        ))}
        <button type="button" className="link small" aria-expanded={open} onClick={() => setOpen(!open)}>{PANEL_AR.ops.brief}</button>
      </div>
      {open && (
        <section className="card stack" aria-label={PANEL_AR.brief.title} data-testid="panel-brief">
          <h3 className="as-h4">{PANEL_AR.brief.title}</h3>
          <ul className="small">{(brief || PANEL_AR.brief.lines).map((l) => <li key={l}>{l}</li>)}</ul>
          {c.brief_note && <p className="small"><b>{PANEL_AR.brief.note}:</b> <span style={{ whiteSpace: 'pre-wrap' }}>{c.brief_note}</span></p>}
          {c.can.ack && <div className="row"><button type="button" className="btn sm" disabled={busy} onClick={() => onOp(c.cohort_id, 'ack')}>{PANEL_AR.ops.ack}</button></div>}
        </section>
      )}
    </div>
  );
}

// initial: من طلب اللوحة المجمّع (preload.panel_calls وpanel_items)، فلا طلب ثانٍ عند التحميل الأول
export default function PanelWork({ rev = 0, onChanged, initialCalls, initialItems, onCount = null }) {
  const preCalls = initialCalls?.success ? initialCalls : null;
  const preItems = initialItems?.success ? initialItems : null;
  const [calls, setCalls] = useState(preCalls ? preCalls.calls || [] : null);
  const [brief, setBrief] = useState(preCalls?.brief || null);
  const [d, setD] = useState(preItems);
  const [f, setF] = useState({ cohort: '', org: '', status: '', due: '', sort: 'due', page: 1 });
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const loadCalls = useCallback(() => xpCall('xp.panel-calls').then((r) => { setCalls(r?.success ? r.calls || [] : []); if (r?.brief) setBrief(r.brief); }, () => setCalls([])), []);
  const loadItems = useCallback((q) => xpCall('xp.panel-items', q).then((r) => setD(r?.success ? r : null), () => setD(null)), []);
  const first = useRef(true);
  useEffect(() => { if (first.current && preCalls) return; loadCalls(); }, [rev]);
  useEffect(() => { if (first.current && preItems) { first.current = false; return; } first.current = false; loadItems(f); }, [f, rev]);
  const refresh = () => { loadCalls(); loadItems(f); onChanged?.(); };
  const op = async (cohortId, k) => {
    setBusy(true); setMsg(null);
    const r = k === 'ack' ? await xpCall('xp.panel-brief-ack', { cohort_id: cohortId }) : await xpCall('xp.panel-volunteer', { cohort_id: cohortId, op: k });
    setBusy(false);
    if (!r?.success) setMsg({ err: r?.message || 'تعذّر الحفظ' });
    refresh();
  };
  // العدد للصندوق الواحد في اللوحة (شريحة «تحكيم»): الدعوات والملخصات والبنود المفتوحة (panelCount)
  useEffect(() => { if (calls || d) onCount?.(panelCount(calls, d)); }, [calls, d]);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, page: k === 'page' ? v : 1 }));
  const hasItems = (d?.total || 0) > 0 || (d?.progress?.total || 0) > 0 || (d?.summaries || []).length > 0;
  if (!calls?.length && !hasItems) return null;
  return (
    <section className="card stack" aria-labelledby="xp-panel-h" data-testid="panel-work">
      <h2 className="as-h3" id="xp-panel-h">{PANEL_AR.tab} <small className="muted">· {PANEL_AR.title}</small></h2>
      {d?.progress?.total > 0 && <p className="small" data-testid="panel-progress"><b>{d.progress.text}</b></p>}
      {msg?.ok && <p className="alert ok small" role="status">{msg.ok}</p>}
      {msg?.err && <p className="alert err small" role="alert">{msg.err}</p>}
      {(calls || []).map((c) => <CallCard key={c.cohort_id} c={c} brief={brief} onOp={op} busy={busy} />)}
      {(d?.summaries || []).map((s) => (
        <div key={s.version_id} className="xpp-torate stack" style={{ gap: 4 }}>
          <span><b>{PANEL_AR.summary}</b> · {s.name || 'مشارك'}{s.cohort ? <small className="muted"> · {s.cohort}</small> : null}</span>
          <PanelSummaryForm versionId={s.version_id} onDone={(m) => { setMsg({ ok: m }); refresh(); }} />
        </div>
      ))}
      {hasItems && (
        <>
          <p className="small muted">{PANEL_AR.lead}</p>
          <div className="row wrap" role="group" aria-label="تصفية">
            {(d?.cohorts || []).length > 1 && (
              <label className="small row">{F.cohort}
                <select value={f.cohort} onChange={(e) => set('cohort', e.target.value)}><option value="">{F.all}</option>{d.cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            )}
            {(d?.orgs || []).length > 1 && (
              <label className="small row">{F.org}
                <select value={f.org} onChange={(e) => set('org', e.target.value)}><option value="">{F.all}</option>{d.orgs.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
            )}
            <label className="small row">{F.status}
              <select value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">{F.all}</option>{Object.entries(PANEL_AR.states).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="small row">{F.due}
              <select value={f.due} onChange={(e) => set('due', e.target.value)}><option value="">{F.all}</option><option value="soon">{F.soon}</option><option value="late">{F.late}</option></select></label>
            <label className="small row"><span className="sr-only">الترتيب</span>
              <select value={f.sort} onChange={(e) => set('sort', e.target.value)}><option value="due">{F.sortDue}</option><option value="name">{F.sortName}</option></select></label>
          </div>
          {!d?.items?.length ? <p className="small muted">{PANEL_AR.empty}</p> : d.items.map((x) => (
            <div key={x.id} className="xpp-torate" data-testid="panel-item">
              <div className="row between wrap">
                <span><b>{x.name || 'مشارك'}</b>{(x.cohort || x.org) && <small className="muted"> · {[x.cohort, x.org].filter(Boolean).join(' · ')}</small>}
                  <small className={x.overdue ? ' bad' : ' muted'}> · {PANEL_AR.states[x.state]}{x.due_date && x.state === 'open' ? ` · ${dateAr(x.due_date)}` : ''}</small></span>
                {open !== x.id && (x.state === 'open' || x.state === 'submitted') && (
                  <button type="button" className={`btn sm${x.state === 'submitted' ? ' ghost' : ''}`} onClick={() => { setOpen(x.id); setMsg(null); }}>{x.state === 'submitted' ? PANEL_AR.view : PANEL_AR.open}</button>
                )}
              </div>
              {open === x.id && <PanelJudgeForm item={x} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); if (m) setMsg({ ok: m }); refresh(); }} />}
            </div>
          ))}
          {d?.pages > 1 && (
            <div className="row" role="navigation" aria-label="الصفحات">
              <button type="button" className="btn ghost sm" disabled={d.page <= 1} onClick={() => set('page', d.page - 1)}>السابقة</button>
              <small className="muted">{d.page} / {d.pages}</small>
              <button type="button" className="btn ghost sm" disabled={d.page >= d.pages} onClick={() => set('page', d.page + 1)}>التالية</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
