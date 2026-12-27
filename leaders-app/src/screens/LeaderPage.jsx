// ════════════════════════════════════════════════════════════════
// «صفحة القائد» العامة: leaders.sunkvalue.com/p/<المعرّف> (تصور صفحة القائد، اعتمده المالك 2026-11-29)
// ════════════════════════════════════════════════════════════════
// PublicLeader: الصفحة للزائر بلا دخول. تعرض ما يرده الخادم وحده (public-profile.js publicView)، ولا تعليقات ولا إعجابات ولا عداد.
// LeaderPageEditor: سطر في «ملفي» (row من step.jsx) قيمته حال الصفحة. مفتاح لكل حقل ومعاينة «كما يراها الزائر» من الدالة نفسها، والنشر والإيقاف بزر واحد.
// لا متجر ولا دفع ولا حجز ولا تواصل من الصفحة. الفهرسة ممنوعة (التطبيق كله noindex).
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { PUBLIC_PROFILE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }) : '');
const CHECKPOINT = { d90: 'مراجعة اليوم 90', d180: 'مراجعة اليوم 180' };
export const slugFromPath = () => decodeURIComponent(location.pathname.replace(/^\/p\/?/, '')).trim().toLowerCase();

export function LeaderView({ p }) {
  return (
    <article className="vf-card stack lp" aria-label={T.name}>
      <header>
        <p className="vf-name">{p.name_ar}</p>
        {p.name_en && <p className="vf-en">{p.name_en}</p>}
        {p.program_ar && <p className="muted small">{p.program_ar}{p.track_ar ? ` · ${p.track_ar}` : ''}</p>}
        {p.org && <p className="small">{p.org}</p>}
      </header>
      {p.bio && <p style={{ whiteSpace: 'pre-line' }}>{p.bio}</p>}
      {(p.initiative || p.initiative_summary) && <section className="stack">
        <h2 className="as-h3">{T.leads}</h2>
        {p.initiative && <p><b>{p.initiative}</b></p>}
        {p.initiative_summary && <p className="muted" style={{ whiteSpace: 'pre-line' }}>{p.initiative_summary}</p>}
      </section>}
      {p.impact?.length > 0 && <section className="stack">
        <h2 className="as-h3">الأثر المؤكد</h2>
        <ul>{p.impact.map((u, i) => <li key={i}>{CHECKPOINT[u.checkpoint] || 'تحديث الأثر'}: {T.confirmed} في {fmt(u.confirmed_at)}</li>)}</ul>
      </section>}
      {p.competencies?.length > 0 && <section className="stack">
        <h2 className="as-h3">أطر البرنامج</h2>
        <ul>{p.competencies.map((c) => <li key={c}>{c}</li>)}</ul>
      </section>}
      {(p.certificate_serial || p.linkedin_url) && <p className="small">
        {p.certificate_serial && <a className="link" href={`/v/${encodeURIComponent(p.certificate_serial)}`}>{T.verified}: <bdi dir="ltr">{p.certificate_serial}</bdi></a>}
        {p.certificate_serial && p.linkedin_url && ' · '}
        {p.linkedin_url && <a className="link" href={p.linkedin_url} target="_blank" rel="noopener noreferrer nofollow">LinkedIn</a>}
      </p>}
    </article>
  );
}

export default function PublicLeader() {
  const [r, setR] = useState(null);
  useEffect(() => { call('public.get', { slug: slugFromPath() }).then(setR); }, []);
  return (
    <div className="vf">
      <h1 className="eyebrow" style={{ textAlign: 'center' }}>{T.name}</h1>
      {!r ? <div className="spinner" aria-label="جارٍ التحميل" style={{ margin: '20px auto' }} />
        : r.success && r.found ? <LeaderView p={r.profile} />
          : <div className="vf-card"><p className="muted">{r.success ? T.unavailable : r.message}</p></div>}
    </div>
  );
}

// ── المحرر في الملف الشخصي ──
export function LeaderPageEditor({ row: R }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { call('public.state').then(setD); }, []);
  if (!d?.success || d.ready === false) return null;
  const save = async (patch) => {
    setBusy(true); setErr('');
    const r = await call('public.set', { fields: d.fields, ...patch });
    setBusy(false); setConfirm(false);
    if (r.success) setD(r); else setErr(r.message);
  };
  const toggle = (k) => (e) => {
    const fields = { ...d.fields, [k]: e.target.checked };
    setD({ ...d, fields });
    if (d.slug) call('public.set', { fields }).then((r) => (r.success ? setD(r) : setErr(r.message)));
  };
  const url = d.slug ? `${location.origin}/p/${d.slug}` : '';
  return (
    <R id="leader-page" title={T.name} value={!d.eligible ? 'بعد اعتماد مبادرتك' : d.hidden ? 'موقوفة' : d.enabled ? 'منشورة' : 'غير منشورة'} data-tour="leader-page">
      {!d.eligible ? <p className="muted">{T.locked}</p> : <>
        <p className="muted">{d.hidden ? `${T.hidden} ${d.hidden.contact}` : d.enabled ? T.on : T.off}. {T.noindex}.</p>
        <div className="row" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <fieldset className="stack" style={{ flex: '1 1 240px', border: 0, padding: 0 }} disabled={busy}>
            <legend className="small">ما يظهر في صفحتك</legend>
            {Object.entries(T.fields).map(([k, l]) => (
              <label key={k} className="small consent-check"><input type="checkbox" checked={!!d.fields[k]} onChange={toggle(k)} /><span>{l}</span></label>
            ))}
          </fieldset>
          <div style={{ flex: '1 1 280px' }}>
            <p className="small muted">كما يراها الزائر</p>
            <LeaderView p={d.preview} />
          </div>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        {d.enabled ? <div className="row">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => save({ enabled: false })}>أوقف الصفحة</button>
          <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(url)}>انسخ الرابط</button>
          <a className="btn ghost" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">أضف إلى LinkedIn</a>
          <small className="muted ltr">{url}</small>
        </div> : !d.hidden && (confirm ? <div className="stack">
          <p className="small">{T.consent}</p>
          <div className="row"><button type="button" className="btn" disabled={busy} onClick={() => save({ enabled: true })}>أوافق، انشر صفحتي</button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>تراجع</button></div>
        </div> : <div className="row"><button type="button" className="btn" onClick={() => setConfirm(true)}>انشر صفحتي</button></div>)}
      </>}
    </R>
  );
}
