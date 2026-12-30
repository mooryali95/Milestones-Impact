// ════════════════════════════════════════════════════════════════
// المنظومة: الصورة الشاملة (قرار المالك 2026-12-01). آخر تبويب في شريط السياق
// ════════════════════════════════════════════════════════════════
// صف لكل شخص له حساب في أداة واحدة على الأقل: أين هو، ومن أين أتى، وهل انضم إلى المنظومة وهل يستحق أدواتها.
// للقراءة فقط، ومن بيانات كل أداة مباشرة (public.eco_admin_overview عبر admin-api). لا يُعرض محتوى خطة ولا مشروع.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../PageHeader.jsx';
import { call } from '../api.js';
import { dateOnly } from '../dates.js';
import { Empty, LoadError, Mail, NoMatch, SkeletonRows } from '../ui.jsx';
import { APPS, APP_AR, GATE_AR, GRANT_SOURCE_AR, REQ_STATUS_AR, VIA_AR, VIEWS, canDisconnect, crossingRows, eligible, emailOk, filterPeople, grantable, isMember, linksAr, origin, pendingOf, presence, suggestLimit, summarize, usageAr } from '../ecosystem.js';
import '../ecosystem.css';

const COLS = 7;
const DESC = 'كل من له حساب في إحدى المنصات: أين هو، ومن أين أتى، وهل انضم إلى المنظومة. تُقرأ من بيانات كل منصة مباشرة.';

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

// قراءة قسم من المنظومة: قبل الترحيل (ready ليست true) لا قسم، والتعذّر يُعلن تحت عنوانه، فلا يختفي طلب ينتظر قرارًا
function useSection(action) {
  const [d, setD] = useState(null);
  const [fail, setFail] = useState('');
  const load = useCallback(async () => {
    const r = await call(action);
    setFail(r.success ? '' : r.message || 'لم يصل رد من الخادم');
    if (r.success && r.ready) setD(r);
  }, [action]);
  useEffect(() => { load(); }, [load]);
  return { d, setD, fail, load };
}
// quiet: الصفحة كلها تعذّرت ورسالتها ظاهرة بزرها، فلا تتكرر تحت كل عنوان
const SectionFail = ({ title, fail, load }) => (
  <section className="eco-list" aria-label={title}>
    <h2 className="eco-h">{title}</h2>
    <LoadError message={fail} onRetry={load} />
  </section>
);

// المنصات: سجل منتجات المنظومة، ووصل كل منها أو فصله بتأكيد. الفصل لا يحذف شيئًا: يوقف ظهور المنتج وعبوره حتى يُوصل من جديد
function Platforms({ quiet }) {
  const { d, setD, fail, load } = useSection('eco-apps');
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (fail && !d && !quiet) return <SectionFail title="المنصات" fail={fail} load={load} />;
  if (!d?.apps?.length) return null;
  const set = async (a, connected) => {
    setBusy(true); setErr('');
    const r = await call('eco-app-set', { app: a.key, connected });
    if (r.success) { setD(r); setAsk(null); } else setErr(r.message || 'تعذّر التغيير الآن');
    setBusy(false);
  };
  return (
    <section className="eco-list" aria-label="المنصات">
      <h2 className="eco-h">المنصات</h2>
      <ul className="eco-apps">
        {d.apps.map((a) => (
          <li key={a.key} className={a.connected ? undefined : 'off'}>
            <div className="eco-app-main">
              <b>{a.latin ? <bdi>{a.name}</bdi> : a.name}</b>
              <span className="la-muted">{GATE_AR[a.gate] || a.gate} · {linksAr(a.links)}{a.sso ? ' · عبور بلا دخول ثانٍ' : ''}</span>
            </div>
            <span className={`la-chip${a.connected ? ' ok' : ''}`}>{a.connected ? 'موصولة' : 'مفصولة'}</span>
            {d.can_manage && canDisconnect(a) && ask !== a.key && (
              <button type="button" className="btn-sm ghost eco-app-act" onClick={() => { setErr(''); setAsk(a.key); }}>{a.connected ? 'افصلها' : 'صِلها'}</button>
            )}
            {ask === a.key && (
              <div className="eco-app-ask" role="group" aria-label={`تأكيد ${a.connected ? 'فصل' : 'وصل'} ${a.name}`}>
                <span>{a.connected ? 'تختفي من صفحة المنظومة ويتوقف العبور إليها. حساباتها وبياناتها وروابط أعضائها تبقى كما هي.' : 'تعود إلى صفحة المنظومة لأعضائها.'}</span>
                <button type="button" className="btn-sm primary" disabled={busy} onClick={() => set(a, !a.connected)}>{busy ? 'جارٍ…' : a.connected ? 'افصل' : 'صِل'}</button>
                <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => setAsk(null)}>تراجع</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {err && <p className="la-err" role="alert">{err}</p>}
    </section>
  );
}

// طلبات الترقية: من بلغ حد مشاريعه في أداة وطلب رفعه. المنح يكتب حده الجديد، والرفض يغلق الطلب. المحسوم يبقى للاطلاع
function Upgrades({ quiet }) {
  const { d, setD, fail, load } = useSection('eco-upgrades');
  const [limit, setLimit] = useState({});
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (fail && !d && !quiet) return <SectionFail title="طلبات الترقية" fail={fail} load={load} />;
  if (!d?.requests?.length) return null;
  const decide = async (r, grant) => {
    setBusy(r.id); setErr('');
    const res = await call('eco-upgrade-decide', { id: r.id, limit: grant });
    if (res.success) setD(res); else setErr(res.message || 'تعذّر تنفيذ القرار');
    setBusy('');
  };
  const pending = pendingOf(d.requests);
  return (
    <section className="eco-list" aria-label="طلبات الترقية">
      <h2 className="eco-h">طلبات الترقية{pending.length > 0 && <span className="la-chip eco-ent">{pending.length}</span>}</h2>
      <ul className="eco-apps">
        {d.requests.map((r) => (
          <li key={r.id} className={r.status === 'pending' ? undefined : 'off'}>
            <div className="eco-app-main">
              <b><Mail v={r.email} /></b>
              <span className="la-muted">{APP_AR[r.app] || r.app} · يستعمل {usageAr(r)} · طُلب {dateOnly(r.requested_at)}</span>
            </div>
            {r.status === 'pending' && r.email ? (
              <div className="eco-app-ask" role="group" aria-label={`قرار طلب ${r.email}`}>
                <label className="eco-app">الحد الجديد
                  <input type="number" inputMode="numeric" min="1" max="1000" value={limit[r.id] ?? suggestLimit(r)} onChange={(e) => setLimit((m) => ({ ...m, [r.id]: e.target.value }))} />
                </label>
                <button type="button" className="btn-sm primary" disabled={busy === r.id} onClick={() => decide(r, Number(limit[r.id] ?? suggestLimit(r)))}>{busy === r.id ? 'جارٍ…' : 'امنح'}</button>
                <button type="button" className="btn-sm ghost" disabled={busy === r.id} onClick={() => decide(r, null)}>ارفض</button>
              </div>
            ) : <span className={`la-chip${r.status === 'granted' ? ' ok' : ''}`}>{REQ_STATUS_AR[r.status] || r.status}</span>}
          </li>
        ))}
      </ul>
      {err && <p className="la-err" role="alert">{err}</p>}
    </section>
  );
}

// منح الأدوات: يفتح المالك أداة لحساب لم يستحقها بالبرنامج، ويسحبها متى شاء. السحب لا يمس حسابه ولا مشاريعه في الأداة
function Grants({ quiet }) {
  const { d, setD, fail, load } = useSection('eco-grants');
  const reg = useSection('eco-apps');
  const apps = useMemo(() => grantable(reg.d?.apps || []), [reg.d]);
  const [email, setEmail] = useState('');
  const [app, setApp] = useState('');
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (fail && !d && !quiet) return <SectionFail title="منح المنصات" fail={fail} load={load} />;
  // لا أداة تُمنح ولا منحة قائمة (الأدوات كلها مفتوحة لكل عضو): لا قسم
  const noApps = !!reg.fail && !reg.d;
  if (!d || (d.grants.length === 0 && apps.length === 0 && !noApps)) return null;
  const send = async (action, body) => {
    setBusy(true); setErr('');
    const r = await call(action, body);
    if (r.success) { setD(r); setAsk(''); if (action === 'eco-grant-set') setEmail(''); } else setErr(r.message || 'تعذّر التنفيذ الآن');
    setBusy(false);
  };
  const pick = app || apps[0]?.key || '';
  const okMail = emailOk(email);
  return (
    <section className="eco-list" aria-label="منح المنصات">
      <h2 className="eco-h">منح المنصات</h2>
      {d.can_manage && noApps && <LoadError message={reg.fail} onRetry={reg.load} />}
      {d.can_manage && apps.length > 0 && (
        <form className="eco-app-ask eco-grant" onSubmit={(e) => { e.preventDefault(); if (okMail && pick) send('eco-grant-set', { email: email.trim().toLowerCase(), app: pick }); }}>
          <input className="search-input" type="email" dir="ltr" aria-label="بريد الحساب" placeholder="بريد الحساب" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="eco-app">المنصة
            <select value={pick} onChange={(e) => setApp(e.target.value)}>
              {apps.map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}
            </select>
          </label>
          <button type="submit" className="btn-sm primary" disabled={busy || !okMail} aria-describedby={okMail ? undefined : 'eco-grant-need'}>{busy ? 'جارٍ…' : 'امنح'}</button>
          {!okMail && <small id="eco-grant-need" className="la-muted">يلزم بريد صحيح أولًا</small>}
        </form>
      )}
      {d.grants.length === 0 ? <p className="la-muted">لا منح بعد. الاستحقاق الآن من البرنامج وحده.</p> : (
        <ul className="eco-apps">
          {d.grants.map((g, i) => {
            const id = `${g.email || i} ${g.app}`;
            return (
              <li key={id} className={g.active ? undefined : 'off'}>
                <div className="eco-app-main">
                  <b><Mail v={g.email} /></b>
                  <span className="la-muted">{APP_AR[g.app] || g.app} · {GRANT_SOURCE_AR[g.source] || g.source} · مُنحت {dateOnly(g.granted_at)}{g.expires_at ? ` · تنتهي ${dateOnly(g.expires_at)}` : ''}</span>
                </div>
                <span className={`la-chip${g.active ? ' ok' : ''}`}>{g.active ? 'سارية' : 'انتهت'}</span>
                {d.can_manage && ask !== id && <button type="button" className="btn-sm ghost eco-app-act" onClick={() => { setErr(''); setAsk(id); }}>اسحبها</button>}
                {ask === id && (
                  <div className="eco-app-ask" role="group" aria-label={`تأكيد سحب منحة ${g.email}`}>
                    <span>تُغلق المنصة لهذا الحساب إن لم يستحقها بالبرنامج. حسابه ومشاريعه فيها تبقى كما هي.</span>
                    <button type="button" className="btn-sm primary" disabled={busy} onClick={() => send('eco-grant-revoke', { email: g.email, app: g.app })}>{busy ? 'جارٍ…' : 'اسحب'}</button>
                    <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => setAsk('')}>تراجع</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {err && <p className="la-err" role="alert">{err}</p>}
    </section>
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
    if (r.success) setD(r); else setErr(r.message || 'لم يصل رد من الخادم');
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const people = d?.people || [];
  const sum = useMemo(() => summarize(people, d?.sspdf), [people, d]);
  const rows = useMemo(() => filterPeople(people, { q, app, view }), [people, q, app, view]);
  const filtered = !!(q || app || view !== 'all');
  const down = !!err && !d;
  const hops = useMemo(() => crossingRows(d?.crossings), [d]);

  return (
    <div className="dash-body calm">
      <PageHeader eyebrow="الصورة الشاملة" title="المنظومة" desc={DESC} />
      {err && <LoadError message={err} onRetry={load} stale={!!d} />}
      {d && d.ready === false && <p className="la-empty-note" role="status">قاعدة البيانات لم تُحدَّث بعد لهذا التبويب. يظهر بعد تطبيق ترحيل المنظومة.</p>}

      {/* بلا رد لا أرقام: الصفر هنا يُقرأ عددًا حقيقيًا */}
      {d && <section aria-label="ملخص المنظومة" aria-busy={busy}>
        <ul className="eco-facts">
          <Fact n={sum.total} label="أشخاص في المنصات" />
          {APPS.map(([k, l]) => <Fact key={k} n={sum.per[k]} label={l} />)}
          <Fact n={sum.many} label="في أكثر من منصة" />
          <Fact n={sum.members} label="أعضاء المنظومة" />
          <Fact n={sum.entitled} label="مستحقون للمنصات" />
        </ul>
      </section>}

      {hops && (
        <section className="eco-list" aria-label="العبور بين المنصات">
          <h2 className="eco-h">العبور في آخر 30 يومًا</h2>
          {hops.length
            ? <ul className="eco-facts">{hops.map((h) => <Fact key={h.key} n={`${h.done} / ${h.issued}`} label={`${h.label}: اكتمل من صدر${h.open ? `، ولم يكتمل ${h.open}` : ''}`} />)}</ul>
            : <p className="la-muted">لا عبور بعد.</p>}
        </section>
      )}

      <Upgrades quiet={down} />
      <Grants quiet={down} />
      <Platforms quiet={down} />

      {!down && <section className="eco-list" aria-label="الأشخاص">
        <div className="eco-tools">
          <input className="search-input" type="search" aria-label="بحث بالاسم أو البريد" placeholder="ابحث بالاسم أو البريد" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="eco-views" role="group" aria-label="العرض">
            {VIEWS.map(([k, l]) => <button key={k} type="button" className={`la-chip${view === k ? ' on' : ''}`} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}
          </div>
          <label className="eco-app">المنصة
            <select value={app} onChange={(e) => setApp(e.target.value)}>
              <option value="">كل المنصات</option>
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
              {busy && !d ? <SkeletonRows rows={6} cols={COLS} /> : rows.map((p, i) => (
                <tr key={p.email || i}>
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
          : <Empty title="لا أحد في المنصات بعد" hint="يظهر هنا كل من يسجّل في إحدى المنصات." />)}
      </section>}
    </div>
  );
}
