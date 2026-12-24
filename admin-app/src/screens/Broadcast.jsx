// ════════════════════════════════════════════════════════════════
// «أرسل تنبيهًا» (تصور التنبيهات، المرحلة ب): لمن، وبأي قناة، والنص، ثم معاينة، ثم الإرسال، وتحته السجل
// ════════════════════════════════════════════════════════════════
// المستلمون والمستثنون والبريد كما سيصل من الخادم (broadcast.ts). وأي تعديل بعد المعاينة يلغيها: لا يُرسل ما لم يُرَ.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { Empty, Spinner, useUI } from '../ui.jsx';
import { clearSeed, seededIds } from '../broadcast-seed.js';
import { searchMatcher } from '../../../supabase/functions/leaders-api/search-text.js';
import {
  BROADCAST_AUDIENCE, BROADCAST_BODY_MAX, BROADCAST_CHANNEL, BROADCAST_RESULT, BROADCAST_TARGET, BROADCAST_TITLE_MAX, cleanAudience, cleanMessageDraft,
} from '../../../supabase/functions/leaders-api/broadcast.js';
import { deliveryAr } from '../../../supabase/functions/leaders-api/mail-center.js';

const EMPTY = { kind: 'people', id: '', ids: [], channel: 'both', title: '', body: '', target: 'home' };
const SHOWN = 8;
const CHIPS = 12;
const POLL_MS = 4000;
const TONE = { sent: 'ok', platform: 'ok', queued: 'warn', muted: '', bounced: 'bad', capped: '', failed: 'bad' };
const payload = (f) => ({ audience: { kind: f.kind, id: f.id, ids: f.ids }, channel: f.channel, title: f.title, body: f.body, target: f.target || null });

function PeoplePicker({ people, ids, onChange }) {
  const [q, setQ] = useState('');
  const [allNames, setAllNames] = useState(false);
  const hits = useMemo(() => {
    if (!q.trim()) return [];
    const hit = searchMatcher(q);
    return people.filter((p) => !ids.includes(p.id) && hit(`${p.name} ${p.org || ''}`)).slice(0, SHOWN);
  }, [q, people, ids]);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const picked = ids.map((id) => byId.get(id)).filter(Boolean);
  // من جدول المشاركين قد يأتي موقوف أو مدموج: لا اسم له هنا، وتذكره المعاينة بسببه
  const unnamed = ids.length - picked.length;
  return (
    <div className="bc-people">
      {ids.length > 1 && (
        <div className="la-row between"><span aria-live="polite">المختارون <b>{ids.length}</b>{unnamed > 0 && <small className="la-muted"> · {unnamed} لا يصلهم، والسبب في المعاينة</small>}</span>
          <button type="button" className="btn-sm ghost" onClick={() => onChange([])}>أزل الكل</button></div>
      )}
      {picked.length > 0 && (
        <ul className="bc-picked" aria-label="المختارون">{(allNames ? picked : picked.slice(0, CHIPS)).map((p) => (
          <li key={p.id} className="la-chip"><bdi>{p.name}</bdi>
            <button type="button" aria-label={`أزل ${p.name}`} onClick={() => onChange(ids.filter((x) => x !== p.id))}>×</button></li>
        ))}
        {!allNames && picked.length > CHIPS && <li><button type="button" className="bc-more" onClick={() => setAllNames(true)}>اعرض الباقين ({picked.length - CHIPS})</button></li>}</ul>
      )}
      <label className="of-field"><span>ابحث بالاسم أو الجهة</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></label>
      {q.trim() && (hits.length ? (
        <ul className="bc-hits">{hits.map((p) => (
          <li key={p.id}><button type="button" onClick={() => { onChange([...ids, p.id]); setQ(''); }}>
            <bdi>{p.name}</bdi><small className="la-muted">{[p.org, p.test && 'حساب اختبار'].filter(Boolean).join(' · ')}</small></button></li>
        ))}</ul>
      ) : <p className="la-muted small">لا أحد بهذا الاسم.</p>)}
    </div>
  );
}

function Preview({ p, busy, onSend, onBack }) {
  // النموذج أطول من الشاشة: التركيز ينقل النظر وقارئ الشاشة إلى المعاينة حين تظهر
  const head = useRef(null);
  useEffect(() => { head.current?.focus(); }, []);
  return (
    <section className="la-card bc-preview" aria-labelledby="bc-pv-h" data-testid="bc-preview">
      <h3 id="bc-pv-h" ref={head} tabIndex={-1}>قبل الإرسال</h3>
      <div className="la-row">
        <span className="la-chip ok">يصل إلى {p.count}</span>
        {p.skipped.length > 0 && <span className="la-chip warn">يُستثنى {p.skipped.length}</span>}
        {p.muted > 0 && <span className="la-chip">في المنصة وحدها {p.muted}: أوقفوا هذا البريد</span>}
        {p.bounced > 0 && <span className="la-chip warn">في المنصة وحدها {p.bounced}: بريدهم مرتد</span>}
      </div>
      {p.later > 0 && <p className="bc-note" role="note">حصة البريد اليوم لا تتسع للكل: {p.later} من {p.mails} رسالة تنتظر في الصندوق وتخرج حين تتسع.</p>}
      {p.count > 0 && <details open={p.count <= SHOWN}><summary>المستلمون ({p.count})</summary><p className="bc-names">{p.names.map((n, i) => <React.Fragment key={i}>{i > 0 && '، '}<bdi>{n}</bdi></React.Fragment>)}</p></details>}
      {p.skipped.length > 0 && <details open={p.count === 0}><summary>لا يصلهم ({p.skipped.length})</summary>
        <ul className="bc-skip">{p.skipped.map((s, i) => <li key={i}><bdi>{s.name}</bdi> <small className="la-muted">{s.why}</small></li>)}</ul></details>}
      {p.html && <>
        <p className="la-muted small">{p.mails > 0 ? 'البريد كما يصل أولهم:' : 'النص كما يصل أولهم في مركز رسائله، بلا بريد:'}</p>
        <iframe className="mg-frame bc-frame" title="معاينة التنبيه" srcDoc={p.html} sandbox="" />
      </>}
      <div className="la-row between">
        <button type="button" className="btn-sm ghost" onClick={onBack} disabled={busy}>عدّل</button>
        <button type="button" className="btn-sm primary" onClick={onSend} disabled={busy || !p.count}>{busy ? 'يُرسل…' : `أرسل إلى ${p.count}`}</button>
      </div>
    </section>
  );
}

function LogRow({ x }) {
  const [d, setD] = useState(null);
  const open = async (e) => { if (e.currentTarget.open && !d) setD(await L('admin.broadcast-log', { id: x.id })); };
  const one = d?.items?.[0];
  return (
    <li className="la-card bc-row">
      <div className="la-row between"><b><bdi>{x.title}</bdi></b><small className="la-muted">{dateTime(x.created_at)}</small></div>
      <small className="la-muted">إلى <bdi>{x.who}</bdi> · {BROADCAST_CHANNEL[x.channel]?.label} · أرسله <bdi>{x.sent_by}</bdi></small>
      <div className="la-row">
        {Object.entries(BROADCAST_RESULT).filter(([k]) => x.tally[k] > 0).map(([k, l]) => <span key={k} className={`la-chip ${TONE[k]}`}>{l} {x.tally[k]}</span>)}
        {Object.entries(x.delivery || {}).map(([k, n]) => { const [l, tone] = deliveryAr(k); return <span key={`d-${k}`} data-delivery={k} className={`la-chip ${tone === 'info' ? '' : tone}`}>{l} {n}</span>; })}
        {x.tally.pending > 0 && <span className="la-chip">قيد الإرسال {x.tally.pending}</span>}
      </div>
      <details onToggle={open}><summary>النص والمستلمون</summary>
        <p className="bc-body"><bdi>{x.body}</bdi></p>
        {!d ? <Spinner /> : !d.success ? <p className="la-err" role="alert">{d.message}</p>
          : <ul className="bc-skip">{(one?.people || []).map((p, i) => <li key={i}><bdi>{p.name}</bdi> <small className="la-muted">{BROADCAST_RESULT[p.result] || 'قيد الإرسال'}{p.delivery ? ` · ${p.delivery[0]}` : ''}</small></li>)}</ul>}
      </details>
    </li>
  );
}

export default function Broadcast({ canWrite }) {
  const { toast } = useUI();
  const [opt, setOpt] = useState(null);
  const [log, setLog] = useState(null);
  const [f, setF] = useState(() => ({ ...EMPTY, ids: seededIds() }));
  const [pv, setPv] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(crypto.randomUUID());
  useEffect(clearSeed, []);
  const loadLog = useCallback(() => L('admin.broadcast-log').then(setLog), []);
  const loadOpt = useCallback(() => { setOpt(null); L('admin.broadcast-options').then(setOpt); }, []);
  useEffect(() => { loadLog(); if (canWrite) loadOpt(); }, [loadLog, loadOpt, canWrite]);
  // ما زال يُرسل: يُقرأ السجل حتى يكتمل. ما انقطع تكمله المهمة الساعية، فلا يُسأل عنه بلا نهاية
  const sending = !!log?.items?.some((x) => !x.finished_at && Date.now() - Date.parse(x.created_at) < 5 * 60_000);
  useEffect(() => { if (!sending) return undefined; const t = setTimeout(loadLog, POLL_MS); return () => clearTimeout(t); }, [sending, log, loadLog]);
  const set = (x) => { setF((o) => ({ ...o, ...x })); setPv(null); setErr(''); };

  const look = async () => {
    const bad = cleanAudience(payload(f).audience).error || cleanMessageDraft(f).error;
    if (bad) { setErr(bad); return; }
    setBusy(true);
    const r = await L('admin.broadcast-preview', payload(f));
    setBusy(false);
    if (r.success) { setErr(''); setPv(r); } else setErr(r.message);
  };
  const send = async () => {
    setBusy(true);
    const r = await L('admin.broadcast-send', { ...payload(f), expect: pv.count, request_id: request.current });
    setBusy(false);
    if (!r.success) { setErr(r.message); if (r.code === 'changed') setPv(null); return; }
    toast(`يُرسل الآن إلى ${r.count}، ونتيجته في السجل`);
    request.current = crypto.randomUUID();
    setF(EMPTY); setPv(null); setErr('');
    loadLog();
  };
  const list = { cohort: opt?.cohorts, group: opt?.groups, org: opt?.orgs }[f.kind];

  return (
    <div className="bc" data-section="broadcast">
      {canWrite && log?.ready === false && <p className="la-err" role="alert">الإرسال ينتظر تطبيق ترحيل سجله في قاعدة البيانات.</p>}
      {canWrite && (!opt ? <Spinner /> : !opt.success ? <p className="la-err" role="alert">{opt.message} <button type="button" className="btn-sm ghost" onClick={loadOpt}>حاول مرة أخرى</button></p> : (
        <section className="la-card bc-form" aria-labelledby="bc-h">
          <h3 id="bc-h">أرسل تنبيهًا</h3>
          <fieldset className="bc-set"><legend>لمن؟</legend>
            <div className="la-row">{Object.entries(BROADCAST_AUDIENCE).map(([k, l]) => (
              <label key={k} className="bc-radio"><input type="radio" name="bc-kind" checked={f.kind === k} onChange={() => set({ kind: k, id: '', ids: [] })} /> {l}</label>
            ))}</div>
            {f.kind === 'people' ? <PeoplePicker people={opt.people} ids={f.ids} onChange={(ids) => set({ ids })} /> : (
              <label className="of-field"><span>اختر {BROADCAST_AUDIENCE[f.kind]}</span>
                <select value={f.id} onChange={(e) => set({ id: e.target.value })}>
                  <option value="">{list?.length ? 'اختر من القائمة' : 'لا شيء في القائمة'}</option>
                  {(list || []).map((x) => <option key={x.id} value={x.id}>{x.cohort ? `${x.name} · ${x.cohort}` : x.name}</option>)}
                </select></label>
            )}
          </fieldset>
          <fieldset className="bc-set"><legend>كيف يصل؟</legend>
            {Object.entries(BROADCAST_CHANNEL).map(([k, c]) => (
              <label key={k} className="bc-radio"><input type="radio" name="bc-channel" checked={f.channel === k} onChange={() => set({ channel: k })} />
                <span>{c.label} <small className="la-muted">{c.hint}</small></span></label>
            ))}
          </fieldset>
          <label className="of-field"><span>العنوان</span>
            <input value={f.title} maxLength={BROADCAST_TITLE_MAX} onChange={(e) => set({ title: e.target.value })} /></label>
          <label className="of-field"><span>النص <small className="la-muted">{f.body.length} من {BROADCAST_BODY_MAX}</small></span>
            <textarea rows={5} value={f.body} maxLength={BROADCAST_BODY_MAX} onChange={(e) => set({ body: e.target.value })} /></label>
          <label className="of-field"><span>زر يفتح في المنصة</span>
            <select value={f.target} onChange={(e) => set({ target: e.target.value })}>
              <option value="">بلا زر</option>
              {Object.entries(BROADCAST_TARGET).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </select></label>
          {err && <p className="la-err" role="alert">{err}</p>}
          {!pv && <div className="la-row"><button type="button" className="btn-sm primary" onClick={look} disabled={busy || log?.ready === false}>{busy ? 'تُحضَّر…' : 'عاين قبل الإرسال'}</button></div>}
        </section>
      ))}
      {pv && <Preview p={pv} busy={busy} onSend={send} onBack={() => setPv(null)} />}
      <section aria-labelledby="bc-log-h">
        <h3 id="bc-log-h">ما أُرسل</h3>
        {!log ? <Spinner /> : !log.success ? <p className="la-err" role="alert">{log.message}</p>
          : !log.items.length ? <Empty>لم يُرسل تنبيه بعد.</Empty>
            : <ul className="bc-log">{log.items.map((x) => <LogRow key={x.id} x={x} />)}</ul>}
      </section>
    </div>
  );
}
