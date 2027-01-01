// ════════════════════════════════════════════════════════════════
// «تحكيمي» في لوحة الخبير (لجنة التحكيم، المرحلة الثالثة): بطاقة الدعوة والموجز، والبنود المسندة بصفحات بلا سقف، وملخص الرئيس
// ════════════════════════════════════════════════════════════════
// لا يظهر شيء لمن لا دعوة له ولا بنود (اللجنة مطفأة: لا تغيير في اللوحة). البيانات من xp.panel-calls وxp.panel-items
// (panel-judge.ts)، والترشيح والترتيب والصفحات في الخادم. تقييم البند بنمط اللجنة في CapstoneReview (PanelJudgeForm):
// إقرار عدم التضارب أولًا، ولا يرى المحكّم شيئًا من زملائه. النصوص من PANEL_AR في labels.js.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { blindKept } from '../blind-kept.js';
import { xpCall } from '../api.js';
import { BLIND_AR, PANEL_AR, XP_INBOX_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { PanelJudgeForm, PanelSummaryForm } from './CapstoneReview.jsx';
import { BlindSheet } from './BlindSheet.jsx';
import { SECOND_AR } from '../../../supabase/functions/leaders-api/capstone-second.js';
import { panelCount, panelHas, panelLate, panelParts } from '../xp-inbox.js';
import { panelCohorts } from '../xp-scope.js';
import { transientFail } from '../xp-triage.js';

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
// كل كتابة تحدّث ما تغيّر بها وحده: الدعوة قائمة الدعوات (والقبول والاعتذار البنود معها)، وتسليم بند أو ملخص قائمة البنود، ولا شيء بعد
// فشل. onCount(العدد، المتأخر). onCalls وonItems: القراءة الكاملة للحمل بعد الرجوع، وnull حين لا تصلح (تعذّر أو قائمة مصفّاة)
// focused: لا عمل له غير التحكيم، فالتصفية لا تظهر حتى تطول القائمة
// cohort: مرشح الدفعة الواحد في «صندوقك»؛ يقصر الدعوات والملخصات والبنود، ومرشح الدفعة هنا يغيب ما دام مختارًا
export default function PanelWork({ focused = false, cohort = '', rev = 0, initialCalls, initialItems, onCount = null, onFail = null, onCalls = null, onItems = null, onRead = null }) {
  const preCalls = initialCalls?.success ? initialCalls : null;
  const preItems = initialItems?.success ? initialItems : null;
  const [calls, setCalls] = useState(preCalls ? preCalls.calls || [] : null);
  const [brief, setBrief] = useState(preCalls?.brief || null);
  const [d, setD] = useState(preItems);
  const [own, setF] = useState({ cohort: '', status: '', due: '', sort: 'due', page: 1 });
  const f = React.useMemo(() => (cohort ? { ...own, cohort } : own), [own, cohort]);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  // تعذّر عابر: يبقى المعروض كما هو ويُبلَّغ الرأس (onFail)، فلا يصير العدد صفرًا
  const lost = useRef({ calls: false, items: false });
  // onRead: وصل رد القراءتين معًا، فالعدد صفرًا كان أو غيره عددٌ مقروء
  const [got, setGot] = useState({ calls: !!preCalls, items: !!preItems });
  const bothRead = got.calls && got.items;
  useEffect(() => { if (bothRead) onRead?.(); }, [bothRead]);
  const report = (k, v) => { setGot((x) => (x[k] ? x : { ...x, [k]: true })); lost.current[k] = v; onFail?.(lost.current.calls || lost.current.items); };
  const net = (e) => ({ success: false, code: 'network', message: e?.message });
  const loadCalls = useCallback(() => xpCall('xp.panel-calls').catch(net).then((r) => { const bad = transientFail(r); report('calls', bad); onCalls?.(!bad && r?.success ? r : null, true); if (bad) return; setCalls(r?.success ? r.calls || [] : []); if (r?.brief) setBrief(r.brief); }), []);
  const loadItems = useCallback((q) => xpCall('xp.panel-items', q).catch(net).then((r) => { const bad = transientFail(r); report('items', bad); onItems?.(!bad && r?.success && !q.cohort && !q.status && !q.due && q.page === 1 ? r : null, true); if (bad) return; setD(r?.success ? r : null); }), []);
  const first = useRef(true);
  useEffect(() => { if (first.current && preCalls) return; loadCalls(); }, [rev]);
  useEffect(() => { if (first.current && preItems) { first.current = false; return; } first.current = false; loadItems(f); }, [f, rev]);
  useEffect(() => { setF((x) => (x.page === 1 ? x : { ...x, page: 1 })); }, [cohort]);
  const op = async (cohortId, k) => {
    setBusy(true); setMsg(null);
    const r = k === 'ack' ? await xpCall('xp.panel-brief-ack', { cohort_id: cohortId }) : await xpCall('xp.panel-volunteer', { cohort_id: cohortId, op: k });
    setBusy(false);
    if (!r?.success) { setMsg({ key: `call:${cohortId}`, err: r?.message || 'تعذّر الحفظ' }); return; }
    loadCalls();
    // الاعتذار يعيد بنوده المفتوحة في الدفعة إلى المجمع (setMemberStatus)، والقبول يغيّر الرئاسة والملخصات: فتُقرأ البنود معها
    if (k === 'decline' || k === 'accept_invite') loadItems(f);
  };
  // بند أُعيد أو أُغلق وفيه تقييم لم يُرسل: لا باب إليه، فلا يبقى معلّقًا
  useEffect(() => { for (const x of d?.items || []) if (x.state !== 'open' && x.state !== 'submitted') blindKept.drop(`panel:${x.id}`); }, [d]);
  // العدد للصندوق الواحد في اللوحة (شريحة «تحكيم»): الدعوات والملخصات والبنود المفتوحة (panelCount)
  useEffect(() => { if (calls || d) onCount?.(panelCount(calls, d), panelLate(d), { has: panelHas(calls, d), parts: panelParts(calls, d), cohorts: panelCohorts(calls, d), due: (d?.items || []).filter((x) => x.state === 'open' && x.due_date).map((x) => x.due_date).sort()[0] || null }); }, [calls, d]);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, page: k === 'page' ? v : 1 }));
  const hasItems = (d?.total || 0) > 0 || (d?.progress?.total || 0) > 0 || (d?.summaries || []).length > 0;
  if (!calls?.length && !hasItems && !msg) return null;
  const callsIn = (calls || []).filter((c) => !cohort || c.cohort_id === cohort);
  const sums = (d?.summaries || []).filter((s) => !cohort || s.cohort_id === cohort);
  if (cohort && !callsIn.length && !sums.length && !(d?.cohorts || []).some((c) => c.id === cohort) && !msg) return null;
  const shownKeys = [...callsIn.map((c) => `call:${c.cohort_id}`), ...sums.map((s) => `sum:${s.version_id}`), ...(d?.items || []).map((x) => `item:${x.id}`)];
  const said = (key) => (msg?.key === key ? <p className={`alert ${msg.err ? 'err' : 'ok'} small`} role={msg.err ? 'alert' : 'status'} data-testid="panel-msg">{msg.err || msg.ok}</p> : null);
  return (
    <section className="card stack" aria-labelledby="xp-panel-h" data-testid="panel-work">
      <h2 className="as-h3" id="xp-panel-h">{PANEL_AR.tab} <small className="muted">· {PANEL_AR.title}</small></h2>
      {!cohort && d?.progress?.total > 0 && <p className="small" data-testid="panel-progress"><b>{d.progress.text}</b></p>}
      {/* النتيجة في صفها، وما خرج صفه من القائمة (ملخص أُرسل أو بند خرج بالتصفية) نتيجته هنا */}
      {msg && !shownKeys.includes(msg.key) && said(msg.key)}
      {callsIn.map((c) => <React.Fragment key={c.cohort_id}><CallCard c={c} brief={brief} onOp={op} busy={busy} />{said(`call:${c.cohort_id}`)}</React.Fragment>)}
      {sums.map((s) => (
        <div key={s.version_id} className="xpp-torate stack" style={{ gap: 4 }}>
          <span><b>{PANEL_AR.summary}</b> · {s.name || BLIND_AR.unknown}</span>
          <PanelSummaryForm versionId={s.version_id} onDone={(m) => { setMsg({ key: `sum:${s.version_id}`, ok: m }); loadItems(f); }} />
        </div>
      ))}
      {hasItems && (
        <>
          <p className="small muted">{PANEL_AR.lead}</p>
          <p className="small muted" data-testid="panel-blind">{BLIND_AR.note}</p>
          {(!focused || (d?.progress?.total || d?.total || 0) > 5 || f.cohort || f.status || f.due) && <div className="row wrap" role="group" aria-label="تصفية">
            {!cohort && (d?.cohorts || []).length > 1 && (
              <label className="small row">{F.cohort}
                <select value={f.cohort} onChange={(e) => set('cohort', e.target.value)}><option value="">{F.all}</option>{d.cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            )}
            <label className="small row">{F.status}
              <select value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">{F.all}</option>{Object.entries(PANEL_AR.states).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="small row">{F.due}
              <select value={f.due} onChange={(e) => set('due', e.target.value)}><option value="">{F.all}</option><option value="soon">{F.soon}</option><option value="late">{F.late}</option></select></label>
            <label className="small row"><span className="sr-only">الترتيب</span>
              <select value={f.sort} onChange={(e) => set('sort', e.target.value)}><option value="due">{F.sortDue}</option><option value="name">{F.sortName}</option></select></label>
          </div>}
          {!d?.items?.length ? <p className="small muted">{PANEL_AR.empty}</p> : d.items.map((x) => (
            <div key={x.id} className="xpp-torate" data-inbox-key={`panel::${x.id}`} data-testid="panel-item">
              <div className="row between wrap">
                <span><b className="xpp-who">{x.name || BLIND_AR.unknown}</b>
                  <small className={x.overdue ? ' bad' : ' muted'}> · {PANEL_AR.states[x.state]}{x.due_date && x.state === 'open' ? ` · ${dateAr(x.due_date)}` : ''}</small>{x.overdue && <> <span className="chip xpp-age bad">{XP_INBOX_AR.overdue}</span></>}</span>
                {open !== x.id && (x.state === 'open' || x.state === 'submitted') && (
                  <button type="button" className={`btn sm${x.state === 'submitted' ? ' ghost' : ''}`} onClick={() => { setOpen(x.id); setMsg(null); }}>{x.state === 'submitted' ? PANEL_AR.view : PANEL_AR.open}</button>
                )}
              </div>
              {open === x.id && <BlindSheet kind={PANEL_AR.title} name={x.name} due={x.due_date ? `${SECOND_AR.due} ${dateAr(x.due_date)}` : null} onLeave={() => setOpen(null)}><PanelJudgeForm item={x} onClose={() => setOpen(null)} onFail={(m) => setMsg({ key: `item:${x.id}`, err: m })} onDone={(m) => { setOpen((c) => (c === x.id ? null : c)); if (m) setMsg({ key: `item:${x.id}`, ok: m }); loadItems(f); }} /></BlindSheet>}
              {said(`item:${x.id}`)}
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
