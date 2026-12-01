// ════════════════════════════════════════════════════════════════
// المنظومة: الصورة الشاملة (قرار المالك 2026-12-01). آخر تبويب في شريط السياق
// ════════════════════════════════════════════════════════════════
// صف لكل شخص له حساب في أداة واحدة على الأقل: أين هو، ومن أين أتى، وهل انضم إلى المنظومة وهل يستحق أدواتها.
// للقراءة فقط، ومن بيانات كل أداة مباشرة (public.eco_admin_overview عبر admin-api). لا يُعرض محتوى خطة ولا مشروع.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../PageHeader.jsx';
import { call } from '../api.js';
import { dateOnly } from '../dates.js';
import { Empty, LoadError, NoMatch, SkeletonRows } from '../ui.jsx';
import { APPS, APP_AR, VIA_AR, VIEWS, eligible, filterPeople, isMember, origin, presence, summarize } from '../ecosystem.js';
import '../ecosystem.css';

const COLS = 7;
const DESC = 'كل من له حساب في إحدى الأدوات: أين هو، ومن أين أتى، وهل انضم إلى المنظومة. تُقرأ من بيانات كل أداة مباشرة.';

function Fact({ n, label }) {
  return <li><b className="tnum">{n}</b><span>{label}</span></li>;
}

function Origin({ p }) {
  const o = origin(p);
  if (!o) return <span className="la-muted">غير معروف</span>;
  return (
    <span className="eco-origin">
      <span>{APP_AR[o.app] || o.app}{o.via ? ` · ${VIA_AR[o.via] || o.via}` : ''}</span>
      <small className="la-muted">{o.joined ? 'انضم' : 'أول ظهور'} {dateOnly(o.at)}</small>
    </span>
  );
}

export default function Ecosystem() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);
  const [q, setQ] = useState('');
  const [view, setView] = useState('all');
  const [app, setApp] = useState('');

  const load = useCallback(async () => {
    setBusy(true); setErr('');
    const r = await call('eco-overview');
    if (r.success) setD(r); else setErr(r.message || '');
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const people = d?.people || [];
  const sum = useMemo(() => summarize(people, d?.sspdf), [people, d]);
  const rows = useMemo(() => filterPeople(people, { q, app, view }), [people, q, app, view]);
  const filtered = !!(q || app || view !== 'all');

  return (
    <div className="dash-body">
      <PageHeader eyebrow="الصورة الشاملة" title="المنظومة" desc={DESC} />
      {err && <LoadError message={err} onRetry={load} stale={!!d} />}
      {d && d.ready === false && <p className="la-empty-note" role="status">قاعدة البيانات لم تُحدَّث بعد لهذا التبويب. يظهر بعد تطبيق ترحيل المنظومة.</p>}

      <section aria-label="ملخص المنظومة" aria-busy={busy}>
        <ul className="eco-facts">
          <Fact n={sum.total} label="أشخاص في الأدوات" />
          {APPS.map(([k, l]) => <Fact key={k} n={sum.per[k]} label={l} />)}
          <Fact n={sum.many} label="في أكثر من أداة" />
          <Fact n={sum.members} label="أعضاء المنظومة" />
          <Fact n={sum.entitled} label="مستحقون للأدوات" />
        </ul>
      </section>

      <section className="eco-list" aria-label="الأشخاص">
        <div className="eco-tools">
          <input className="search-input" type="search" aria-label="بحث بالاسم أو البريد" placeholder="ابحث بالاسم أو البريد" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="eco-views" role="group" aria-label="العرض">
            {VIEWS.map(([k, l]) => <button key={k} type="button" className={`la-chip${view === k ? ' on' : ''}`} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}
          </div>
          <label className="eco-app">الأداة
            <select value={app} onChange={(e) => setApp(e.target.value)}>
              <option value="">كل الأدوات</option>
              {APPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        </div>

        <div className="eco-scroll">
          <table className="la-table eco-table">
            <thead>
              <tr><th scope="col">الشخص</th><th scope="col">من أين أتى</th>{APPS.map(([k, l]) => <th key={k} scope="col">{l}</th>)}<th scope="col">المنظومة</th></tr>
            </thead>
            <tbody>
              {busy && !d ? <SkeletonRows rows={6} cols={COLS} /> : rows.map((p) => (
                <tr key={p.email}>
                  <th scope="row" className="eco-who"><span><span>{p.name || '—'}</span><bdi dir="ltr" className="la-muted">{p.email}</bdi></span></th>
                  <td><Origin p={p} /></td>
                  {APPS.map(([k]) => <td key={k}>{presence(p, k) ? <span className="eco-in">{presence(p, k)}</span> : <span className="eco-out" aria-label="ليس فيه">—</span>}</td>)}
                  <td>
                    {isMember(p) ? <span className="la-chip ok">عضو</span> : <span className="la-muted">لم ينضم</span>}
                    {eligible(p) && <span className="la-chip eco-ent">مستحق</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {d && !busy && !rows.length && (filtered
          ? <NoMatch what="أشخاص" />
          : <Empty title="لا أحد في الأدوات بعد" hint="يظهر هنا كل من يسجّل في إحدى الأدوات." />)}
      </section>
    </div>
  );
}
