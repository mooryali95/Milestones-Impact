// ════════════════════════════════════════════════════════════════
// المنظومة: تبويب أداة واحدة («المخطِّط» أو «SSPDF») في شريط السياق (قرار المالك 2026-12-01)
// ════════════════════════════════════════════════════════════════
// أعداد وحالات من بيانات الأداة نفسها (public.eco_admin_tool عبر admin-api: eco-tool). للقراءة فقط:
// لا اسم مشروع ولا محتوى خطة ولا تقييم. إدارة كل أداة تبقى فيها.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../PageHeader.jsx';
import { call } from '../api.js';
import { dateOnly } from '../dates.js';
import { Empty, LoadError, Mail, NoMatch, SkeletonRows } from '../ui.jsx';
import { SSPDF_STATUS_AR, TOOLS, accountState, facts, filterAccounts, membersAr, projectsAr } from '../eco-tool.js';
import '../ecosystem.css';

export default function EcoTool({ app }) {
  const tool = TOOLS[app];
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setBusy(true); setErr('');
    const r = await call('eco-tool', { app });
    if (r.success) setD(r); else setErr(r.message || 'لم يصل رد من الخادم');
    setBusy(false);
  }, [app]);
  useEffect(() => { setD(null); setQ(''); load(); }, [load]);

  const people = d?.people || [];
  const rows = useMemo(() => filterAccounts(people, q), [people, q]);
  const projects = d?.projects || [];

  return (
    <div className="dash-body calm">
      <PageHeader eyebrow="المنظومة" title={tool.title} desc={tool.desc} />
      {err && <LoadError message={err} onRetry={load} stale={!!d} />}
      {d && d.ready === false && <p className="la-empty-note" role="status">قاعدة البيانات لم تُحدَّث بعد لهذا التبويب. يظهر بعد تطبيق ترحيل المنظومة.</p>}

      {/* بلا رد لا أرقام: الصفر هنا يُقرأ عددًا حقيقيًا */}
      {d && <section aria-label={`ملخص ${tool.title}`} aria-busy={busy}>
        <ul className="eco-facts">
          {facts(app, d.totals).map(([n, l]) => <li key={l}><b className="tnum">{n}</b><span>{l}</span></li>)}
        </ul>
      </section>}

      {(d || !err) && <section className="eco-list" aria-label="الحسابات">
        <div className="eco-tools">
          <input className="search-input" type="search" aria-label="بحث بالبريد" placeholder="ابحث بالبريد" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="eco-scroll">
          <table className="la-table eco-table eco-table-tool">
            <thead>
              <tr><th scope="col">الحساب</th><th scope="col">الحالة</th><th scope="col">المشاريع</th><th scope="col">{app === 'planner' ? 'آخر نشاط' : 'ربط الدخول'}</th><th scope="col">منذ</th><th scope="col">المنظومة</th></tr>
            </thead>
            <tbody>
              {busy && !d ? <SkeletonRows rows={4} cols={6} /> : rows.map((p, i) => (
                <tr key={p.email || i}>
                  <th scope="row" className="eco-who"><Mail v={p.email} /></th>
                  <td>{accountState(app, p)}</td>
                  <td>{projectsAr(p.projects)}{app === 'planner' && Number(p.shared) > 0 ? ` · شورك معه ${p.shared}` : ''}</td>
                  <td>{app === 'planner' ? (p.last_at ? dateOnly(p.last_at) : <span className="eco-out">—</span>) : (p.linked ? 'مرتبط' : <span className="la-muted">لم يدخل بعد</span>)}</td>
                  <td>{dateOnly(p.at)}</td>
                  <td>{p.member ? <span className="la-chip ok">عضو</span> : <span className="la-muted">لم ينضم</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {d && !busy && !rows.length && (q ? <NoMatch what="حسابات" /> : <Empty title="لا حسابات بعد" hint={`يظهر هنا كل من له حساب في ${tool.title}.`} />)}
      </section>}

      {app === 'sspdf' && projects.length > 0 && (
        <section className="eco-list" aria-label="المشاريع">
          <h2 className="eco-h">المشاريع</h2>
          <div className="eco-scroll">
            <table className="la-table eco-table eco-table-tool">
              <thead><tr><th scope="col">المشروع</th><th scope="col">الحالة</th><th scope="col">الأعضاء</th><th scope="col">أُنشئ</th><th scope="col">آخر تعديل</th></tr></thead>
              <tbody>
                {projects.map((p, i) => (
                  <tr key={`${p.at}-${i}`}>
                    <th scope="row" className="eco-who">مشروع <span className="tnum">{projects.length - i}</span></th>
                    <td>{SSPDF_STATUS_AR[p.status] || p.status}</td>
                    <td>{membersAr(p.members)}</td>
                    <td>{dateOnly(p.at)}</td>
                    <td>{p.updated_at ? dateOnly(p.updated_at) : <span className="eco-out">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
