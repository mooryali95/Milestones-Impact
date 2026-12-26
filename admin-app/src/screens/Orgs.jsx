// ════════════════════════════════════════════════════════════════
// الجهات: قائمتها، وملف الجهة بتبويباته ومشاركيه وتقريره (المشهد والأسطر في OrgStage.jsx)
// ════════════════════════════════════════════════════════════════
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OrgFinance from './OrgFinance.jsx';
import {
  date, domainsOf, inviteUrl, L, STATUS, validCampaign, VIA,
} from '../leaders.js';
import { assignOrgGuarded, movedAny, tellOrgMove } from '../cohort-guard.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, isFiltered, presetCounts, sortRows } from '../filters.js';
import { Empty, LoadError, Meter, NoMatch, Spinner, StatusChip, useCopy, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { keepSpot, takeSpot } from '../review-queue.js';
import { OrgSelect } from './Participants.jsx';
import OrgForm from './OrgForm.jsx';
import UnifiedExport from '../UnifiedExport.jsx';
import { CARD_FILTER_AR, CARD_STATE_AR, countAr, DOC_SUBMITTED_AR, markProvisional, participantsAr, participantStatusAr, PROVISIONAL_MARK_AR, PROVISIONAL_STATUS_AR, trackName } from '../../../supabase/functions/leaders-api/labels.js';
import CoordinatorPanel from './CoordinatorPanel.jsx';
import OrgTeam from './OrgTeam.jsx';
import OrgJourney from './OrgJourney.jsx';
import SponsorCodes from './SponsorCodes.jsx';
import { orgReadiness, readinessSummary } from '../org-hub.js';
import { navigate, readQuery, writeQuery } from '../route.js';
import { ALL_TAB, InviteBox, NONE_TAB, ORG_PRESETS, OrgHead, OrgRows, OrgsHead, orgTabs } from './OrgStage.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { CATEGORY_AR, exceptionAr, registerChips, rowStatusAr, waitingOf } from '../org-sponsor-view.js';

export { Funnel, FUNNEL_UNIT, OrgAlert, RegisterLine } from './OrgStage.jsx';

// ترتيب الأسطر من قائمة في الشريط
// معدود الأعداد من 3 إلى 10 جمع، وما فوقها مفرد منصوب
const few = (n) => n >= 3 && n <= 10;
const ORG_SORTS = { name: (o) => o.name, total: (o) => o.stats?.total || 0, pending: (o) => waitingOf(o).n, active: (o) => o.stats?.active_week || 0 };

// تبويب «بلا جهة»: ليست جهة بل عمل ينتظر. ما كتبوه في خانة الجهة يُربط بجهته بنقرة، والبقية من قائمتهم. يختفي عند الصفر، ومن لا
// يملك canWrite يرى العدد وحده. الربط بالمسار القائم (assignOrgGuarded) مع confirm يسمي الجهة.
export function UnassignedTask({ un, list, canWrite, onOpen, onLinked }) {
  const { toast, confirm } = useUI();
  const [typedTo, setTypedTo] = useState({});
  const n = un?.total || 0;
  if (!n) return null;
  const typed = canWrite && list.length ? (un.typed || []) : [];
  const linkTyped = async (t) => {
    const org = list.find((o) => o.id === typedTo[t.name]);
    if (!org) return toast('اختر الجهة');
    if (!(await confirm(`ربط من كتبوا «${t.name}» (${participantsAr(t.n)}) بجهة «${org.name}»؟ يُنسَبون إليها، ويُثبَّت لهم إعفاء رعايتها إن كانت ترعى مشاركيها.`, { ok: 'اربطهم' }))) return;
    const r = await assignOrgGuarded({ typed_name: t.name, organization_id: org.id }, confirm);
    await tellOrgMove(r, { toast, confirm });
    if (movedAny(r)) onLinked?.();
  };
  return (
    <section className="org-unassigned" aria-labelledby="og-un">
      <div className="stg-h">
        <h2 id="og-un">{countAr(n, 'مشارك واحد بلا جهة', 'مشاركان بلا جهة', 'مشاركين بلا جهة', 'مشاركًا بلا جهة')}</h2>
        {canWrite && <button type="button" className="stg-act" onClick={() => onOpen('none')}>افتح قائمتهم وانقلهم</button>}
      </div>
      {typed.length > 0 && (<>
        <p className="stg-m">هذا ما كتبوه في خانة الجهة. اختر لكل اسم جهته واربطه.</p>
        <ul className="stg-rows og-typed">
          {typed.map((t) => (
            <li key={t.name}>
              <p className="stg-v">{t.n}</p><p className="stg-n">{t.name}</p>
              <select aria-label={`جهة ${t.name}`} value={typedTo[t.name] || ''} onChange={(e) => setTypedTo({ ...typedTo, [t.name]: e.target.value })}>
                <option value="">اختر جهة…</option>
                {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <button type="button" className="stg-act" disabled={!typedTo[t.name]} onClick={() => linkTyped(t)}>ربط</button>
            </li>
          ))}
        </ul>
      </>)}
    </section>
  );
}

function OrgList({ data, canWrite, onOpen, onEdit, onAdd, reload }) {
  const { toast } = useUI();
  const phoneUi = usePhoneUi();
  const copy = useCopy();
  // جهة بلا إحصاءات (ردّ أقدم أو ناقص) تُعدّ صفرًا لا تكسر الفلاتر والبطاقات
  const list = useMemo(() => (data.orgs || []).map((o) => (o.stats ? o : { ...o, stats: { total: 0, pending_approval: 0, active_week: 0 } })), [data.orgs]);
  const un = data.unassigned || {};
  const [f, setF, clearF, replaceF] = useFilters(['q', 'view', 'sector', 'state', 'sort', 'tab'], {}, { scope: 'orgs' });
  const fields = useMemo(() => [
    { key: 'sector', label: 'القطاعات', near: 'القطاع', get: (o) => o.sector || '', options: [...new Set(list.map((o) => o.sector).filter(Boolean))].sort().map((x) => [x, x]) },
    // على الهاتف: العروض الأقل استعمالًا هنا بأسمائها، والمختار منها يظهر تبويبًا
    ...(phoneUi ? [{ key: 'view', label: 'العروض', get: (o) => ORG_PRESETS.filter((p) => p.test(o)).map((p) => p.key), options: ORG_PRESETS.map((p) => [p.key, p.label]) }] : []),
    { key: 'state', label: 'الحالات', get: (o) => (o.status === 'inactive' ? 'inactive' : 'active'), options: [['active', 'نشطة'], ['inactive', 'موقوفة']] },
  ], [list, phoneUi]);
  const shown = useMemo(() => sortRows(applyFilters(list, { fields, presets: ORG_PRESETS, text: (o) => [o.name, o.short_name, o.sector, o.contact_name, o.contact_email, ...domainsOf(o)].join(' ') }, { ...f, tab: '' }), ORG_SORTS, f.sort), [list, f, fields]);
  const counts = useMemo(() => presetCounts(list, ORG_PRESETS), [list]);
  // التبويب عرض من عروض القائمة، و«بلا جهة» وحده قسم مستقل (tab)
  const on = f.tab === NONE_TAB ? NONE_TAB : f.view || ALL_TAB;
  const pickTab = (k) => setF(k === NONE_TAB ? { tab: NONE_TAB, view: '' } : { tab: '', view: k === ALL_TAB ? '' : k });
  const inTab = on === ALL_TAB ? list.length : counts[on] || 0;
  const clearList = () => { const { tab, view } = f; clearF(); setF({ tab, view }); };

  // الرجوع من لوحة الجهة: التمرير نفسه والتركيز على زر آخر جهة فُتحت (keepSpot العام، نطاق الجهات)
  const openOrg = (id) => { keepSpot(window.scrollY, id, 'orgs'); onOpen(id); };
  const spot = useRef(undefined);
  if (spot.current === undefined) spot.current = takeSpot('orgs');
  useEffect(() => {
    const s = spot.current;
    if (!s) return;
    spot.current = null;
    requestAnimationFrame(() => {
      window.scrollTo({ top: s.y });
      const btn = s.id && document.querySelector(`[data-org="${CSS.escape(s.id)}"] .og-open`);
      btn?.focus({ preventScroll: true });
    });
  }, []);

  return (
    <div className="og">
      <OrgsHead {...{ list, un, counts, on }} tabs={orgTabs({ total: list.length, counts, unassigned: un.total || 0, on, brief: phoneUi })} onTab={pickTab} onAdd={canWrite ? onAdd : null} />
      <StagePage className="og-pg">
        <div role="tabpanel" id={`orgs-panel-${on}`} aria-labelledby={`orgs-tab-${on}`}>
          {on === NONE_TAB ? (un.total ? <UnassignedTask un={un} list={list} canWrite={canWrite} onOpen={openOrg} onLinked={reload} /> : <p className="og-none" role="status">لا أحد بلا جهة.</p>)
            : !list.length ? <Empty title="لا جهات بعد" hint="الجهة ترعى مشاركيها: لها رابط دعوة ومقاعد ومسؤول يتابعهم." /> : (<>
              <FilterBar scope="orgs" calm state={{ ...f, tab: '' }} set={setF} clear={clearList} replace={replaceF} fields={fields} inline={['sector', 'sort']} quiet={['view']}
                shown={shown.length} total={inTab} noun={few(inTab) ? 'جهات' : 'جهة'} placeholder="ابحث باسم الجهة أو القطاع أو النطاق أو جهة التواصل"
                sorts={[['', 'الترتيب: الأحدث'], ['name', 'بالاسم'], ['-total', 'الأكثر مشاركين'], ['-pending', 'الأكثر انتظارًا لاعتمادك'], ['-active', 'الأنشط هذا الأسبوع']]} />
              {shown.length ? <OrgRows rows={shown} {...{ canWrite, phoneUi, onEdit, copy, toast }} onOpen={openOrg} />
                : isFiltered({ ...f, tab: '', view: '', sort: '' }) ? <NoMatch what="جهات" /> : <p className="og-none" role="status">لا جهة هنا الآن.</p>}
              <details className="og-how"><summary>كيف يُنسب المشارك إلى جهته؟</summary><p>تلقائيًا إن جاء برابطها أو من موقعها، ويبقى الانتساب محفوظًا 30 يومًا حتى يسجّل.</p></details>
            </>)}
        </div>
      </StagePage>
    </div>
  );
}

function Sources({ d, total }) {
  const Bars = ({ obj, label = (k) => k, ltr }) => {
    const list = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (!list.length) return <p className="stg-m">لا بيانات بعد.</p>;
    return <ul>{list.map(([k, n]) => (
      <li key={k}><span dir={ltr ? 'ltr' : undefined}>{label(k)}</span><Meter value={n} max={total} unit="مشاركًا" label={label(k)} /></li>
    ))}</ul>;
  };
  return (
    <section className="stg-sec" aria-labelledby="og-src"><h2 id="og-src">كيف وصلوا</h2><div className="og-src">
      <div><h3>طريقة الانتساب</h3><Bars obj={d.by_via} label={(k) => VIA[k] || k} /></div>
      <div><h3>الحملات</h3><Bars obj={d.by_campaign} ltr /></div>
      <div><h3>المواقع المُحيلة</h3><Bars obj={d.by_site} ltr /></div>
    </div></section>
  );
}

// جاهزية الجهة في رأس صفحتها: سبعة بنود، لكل ناقص زر ضبطه (org-hub.js). الدفعة بند واحد يقود إلى ملفها
const ORG_ACTION = { edit: 'تحرير الجهة', cohort: 'افتح ملف الدفعة', 'new-cohort': 'أنشئ دفعة لها', coordinator: 'قسم مسؤول الجهة', approve: 'اعتمدهم' };
const WRITE_ONLY = new Set(['edit', 'new-cohort']);
function OrgReadiness({ org, r, canWrite, onEdit }) {
  const run = (x) => {
    if (x.action === 'edit') return onEdit();
    if (x.action === 'cohort') return navigate({ ctx: 'leaders', tab: 'programs', id: x.other });
    if (x.action === 'new-cohort') { window.location.hash = `#/leaders/programs?new=${encodeURIComponent(org.id)}`; return undefined; }
    if (x.action === 'coordinator') return document.getElementById('org-coordinator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });   // في تبويب الجاهزية نفسه
    if (x.action === 'approve') { window.location.hash = `#/leaders/participants?org=${encodeURIComponent(org.id)}&status=pending_approval`; }
    return undefined;
  };
  return (
    <section className="org-ready" aria-labelledby="org-ready-h">
      <div className="stg-h"><h2 id="org-ready-h">جاهزية الجهة</h2><p className={r.missing || r.unchecked ? 'og-gap' : 'stg-m'}>{readinessSummary(r)}</p></div>
      <ul className="stg-rows og-ready">
        {r.items.map((x) => (
          <li key={x.key} className={x.ok ? 'ok' : 'no'}>
            <i className={`og-dm${x.ok ? ' is-full' : ''}`} aria-hidden="true" />
            <div><b>{x.title}</b><span className="sr-only">{x.ok ? ' (تم)' : ' (ناقص)'}</span><span className="og-det">{x.detail}</span></div>
            {x.action && (canWrite || !WRITE_ONLY.has(x.action)) && <button type="button" className={`stg-act${x.ok ? ' quiet' : ''}`} onClick={() => run(x)}>{ORG_ACTION[x.action]}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// تبويبات صفحة الجهة (تدقيق اللوحة 2026-11-23، المرحلة 3): بنمط ملف المشارك، بدل تسعة أقسام في تمرير واحد.
// كل قسم قائم في تبويب: الجاهزية ومعها منسق الجهة، والرحلة والدفعة، والفريق، والرعاية (العقد والسجل والرموز)،
// والمشاركون ومعهم المسارات ومصادر الانتساب. التبويب في العنوان (?tab=) فيُشارك رابطه، وآخره في الجلسة
export const ORG_TABS = [
  ['ready', 'الجاهزية'],
  ['journey', 'الرحلة'],
  ['team', 'الفريق'],
  ['members', 'المشاركون'],
  ['sponsor', 'الرعاية'],
];
// الرعاية موضع واحد بأقسامه الثلاثة: العقد وقيمته، ومن تغطيهم، ورموزها. والروابط القديمة تفتح قسمها فيه
const SPONSOR_PART = { finance: 'org-finance', codes: 'org-sponsor-codes' };
const ORG_TAB_KEY = 'mi_admin_org_tab';
const tabFromUrl = () => new URLSearchParams(readQuery()).get('tab');
/** تبويب الفتح: ما في الرابط، ثم آخر تبويب في هذه الجلسة، وإلا الجاهزية */
export function orgStartTab(url, kept) {
  const ok = (t) => ORG_TABS.some(([k]) => k === t);
  if (SPONSOR_PART[url]) return 'sponsor';
  return ok(url) ? url : ok(kept) ? kept : 'ready';
}
// تبويب «سجل الرعاية»: ملخص بأرقام البطاقة نفسها (الخادم الواحد)، وجدول بالحالة ونوع الاستثناء ومن قرره وسببه
const REG_SORTS = { name: (r) => r.full_name, joined: (r) => r.created_at, status: (r) => rowStatusAr(r), kind: (r) => r.exception_kind || '', by: (r) => r.approved_by || '', at: (r) => r.decided_at || '' };
export const REGISTER_COLS = [
  { key: 'name', label: 'الاسم', width: 26, get: (r) => r.full_name },
  { key: 'joined', label: 'تاريخ التسجيل', width: 16, get: (r) => date(r.created_at) },
  { key: 'status', label: 'الحالة', width: 20, get: (r) => rowStatusAr(r) },
  { key: 'kind', label: 'نوع الاستثناء', width: 22, get: (r) => exceptionAr(r) },
  { key: 'by', label: 'اعتمده', width: 24, get: (r) => r.approved_by || '' },
  { key: 'reason', label: 'السبب', width: 30, get: (r) => r.reason || '' },
  { key: 'at', label: 'تاريخ القرار', width: 16, get: (r) => date(r.decided_at) },
];
const catFromUrl = () => new URLSearchParams(readQuery()).get('cat') || '';
export function SponsorRegister({ o, d, onPerson }) {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'cat', 'sort'], catFromUrl() ? { cat: catFromUrl() } : {}, { url: false });
  const all = d?.rows || [];
  const fields = useMemo(() => [
    { key: 'cat', label: 'الحالات', aria: 'الحالة', get: (r) => r.category, options: Object.entries(CATEGORY_AR) },
  ], []);
  const rows = useMemo(() => sortRows(applyFilters(all, { fields, text: (r) => [r.full_name, r.approved_by, r.reason].join(' ') }, f), REG_SORTS, f.sort), [all, f, fields]);
  if (!d) return <section className="stg-sec" id="org-sponsor-register"><h2>سجل الرعاية</h2><p className="stg-m">تعذّر قراءة سجل الرعاية الآن.</p></section>;
  const s = d.summary;
  return (
    <section className="stg-sec" id="org-sponsor-register">
      <div className="stg-h">
        <h2>سجل الرعاية <small>{s.total} مسجلًا</small></h2>
        <ExportButton scope="org-sponsor" className="stg-act" meta={{ kind: 'ORG', title: `سجل رعاية ${o.name}`, subtitle: 'برنامج القادة', for: o.name, sheet: 'سجل الرعاية', file: 'Sponsorship', code: o.invite_code }}
          columns={REGISTER_COLS} all={all} filtered={rows} noun="مشارك" />
      </div>
      <p className="og-chips">{registerChips(s).map((c, i) => <React.Fragment key={c.key}>{i > 0 && '، '}<span>{c.label}</span></React.Fragment>)}</p>
      <FilterBar scope="org-sponsor" calm inline={['cat']} state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} shown={rows.length} total={all.length} noun={few(all.length) ? 'مشاركين' : 'مشاركًا'} placeholder="بحث بالاسم أو من اعتمد أو السبب…" />
      <div className="table-wrap"><table className="data-table">
        <thead><tr>
          <SortTh k="name" state={f} set={setF}>الاسم</SortTh><SortTh k="joined" state={f} set={setF}>تاريخ التسجيل</SortTh><SortTh k="status" state={f} set={setF}>الحالة</SortTh>
          <SortTh k="kind" state={f} set={setF}>نوع الاستثناء</SortTh><SortTh k="by" state={f} set={setF}>اعتمده</SortTh><th>السبب</th><SortTh k="at" state={f} set={setF}>تاريخ القرار</SortTh>
        </tr></thead>
        <tbody>{rows.length ? rows.map((r) => (
          <tr key={r.id}>
            <td><button className="la-link" onClick={() => onPerson(r.id)}><b>{r.full_name}</b></button></td>
            <td>{date(r.created_at)}</td>
            <td>{rowStatusAr(r)}</td>
            <td>{r.exception_kind ? <>{exceptionAr(r).replace(' (محسوب)', '')}{r.derived && <> <span className="la-chip" title="ثُبّت قبل وسم الاستثناء، فنوعه محسوب من تاريخه ومدة العقد">محسوب</span></>}</> : <span className="la-muted">·</span>}</td>
            <td dir="auto">{r.approved_by || ''}</td>
            <td>{r.reason || ''}</td>
            <td>{date(r.decided_at)}</td>
          </tr>
        )) : <tr><td colSpan={7}>{all.length ? <NoMatch what="مشاركين" /> : <Empty compact title="لا مشاركين في هذه الجهة بعد" />}</td></tr>}</tbody>
      </table></div>
    </section>
  );
}

// jump: كل نقرة على جزء من سطر «سجّل» في الرأس تعيد بناء السجل فيقرأ فئته من الرابط من جديد، ولو كانت الفئة نفسها
function SponsorPanel({ o, d, jump, canWrite, onPerson }) {
  useEffect(() => { document.getElementById(SPONSOR_PART[tabFromUrl()])?.scrollIntoView({ block: 'start' }); }, []);
  return (
    <div>
      <div id="org-finance"><OrgFinance id={o.id} onPerson={onPerson} /></div>
      <SponsorRegister key={jump} o={o} d={d} onPerson={onPerson} />
      <div id="org-sponsor-codes"><SponsorCodes key={`codes-${o.id}`} org={o} canWrite={canWrite} /></div>
    </div>
  );
}

// من مستواه مبدئي خيار مستقل في الحالة، فلا تجمعه الشارة ولا المرشّح مع «معتمد المستوى»
const memberStatus = (p) => (p.level_provisional && p.status === 'placed' ? 'provisional' : p.status);
const MEMBER_STATUS = { ...STATUS, provisional: PROVISIONAL_STATUS_AR };
const MEMBER_SORTS = { name: (p) => p.full_name, title: (p) => p.job_title, track: (p) => p.track, status: (p) => participantStatusAr(p) || p.status, seen: (p) => p.last_login_at, joined: (p) => p.created_at };

function OrgView({ id, orgs, canWrite, onBack, onPerson, onEdit }) {
  const { toast, confirm } = useUI();
  const copy = useCopy();
  const [d, setD] = useState(null);
  // «تصدير المبادرات» الموحد للجهة بكل دفعاتها (قرار المالك 2026-11-30)
  const [ux, setUx] = useState(false);
  // قائمة داخل صفحة الجهة ولها عنوانها، فلا يكتب شريطها في العنوان
  const [f, setF, clearF, replaceF] = useFilters(['q', 'status', 'track', 'sort'], {}, { scope: 'org-members', url: false });
  const [campaign, setCampaign] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [withHidden, setWithHidden] = useState(false);
  const [moveTo, setMoveTo] = useState('');
  const [tab, setTabRaw] = useState(() => { let kept = null; try { kept = sessionStorage.getItem(ORG_TAB_KEY); } catch { /* محجوب */ } return orgStartTab(tabFromUrl(), kept); });
  const setTab = (t) => {
    setTabRaw(t);
    const q = new URLSearchParams(readQuery()); q.set('tab', t); writeQuery(q.toString());
  };
  // جزء من سطر «سجّل» في الرأس: تبويب الرعاية وسجله مصفّى بالفئة، والعنوان عنوان الجزء نفسه
  const [jump, setJump] = useState(0);
  const openPart = (cat) => { writeQuery(new URLSearchParams({ tab: 'sponsor', cat }).toString()); setTabRaw('sponsor'); setJump((n) => n + 1); };
  useEffect(() => { if (jump) document.getElementById('org-sponsor-register')?.scrollIntoView({ block: 'start' }); }, [jump]);
  // التبويب المفتوح (ومنه ما فُتح برابط) هو آخر تبويب في الجلسة
  useEffect(() => { try { sessionStorage.setItem(ORG_TAB_KEY, tab); } catch { /* محجوب */ } }, [tab]);

  const load = useCallback(async () => { setD(null); setD(await L('admin.org', { id })); }, [id]);
  useEffect(() => { load(); }, [load]);
  // قرار رعاية (في المدفوعات أو نافذة أخرى) يغيّر المقاعد والطلبات: تُعاد قراءة الجهة بلا مؤشر عند العودة إلى النافذة وبعد القرار
  useEffect(() => {
    const refresh = () => { L('admin.org', { id }).then((r) => { if (r?.success) setD(r); }); };
    window.addEventListener('focus', refresh);
    window.addEventListener('leaders:sponsor-decided', refresh);
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('leaders:sponsor-decided', refresh); };
  }, [id]);
  // رحلة الجهة تُقرأ مرة لقسمها ولجاهزية الجهة معًا (الدفعة وما بقي فيها)
  const [journey, setJourney] = useState(null);
  const loadJourney = useCallback(() => { setJourney(null); if (id !== 'none') L('admin.org-journey', { organization_id: id }).then(setJourney); }, [id]);
  useEffect(() => { loadJourney(); }, [loadJourney]);

  const all = d?.participants || [];
  // اسم المسار بدالة trackName المشتركة (المرحلة 9)، بأسماء المسارات التي يرسلها الخادم مع كل عضو
  const tt = useMemo(() => Object.fromEntries(all.filter((p) => p.track && p.track_title).map((p) => [p.track, p.track_title])), [all]);
  const memberFields = useMemo(() => [
    { key: 'status', label: 'الحالات', aria: 'الحالة', get: memberStatus, options: Object.entries(all.some((p) => memberStatus(p) === 'provisional') ? MEMBER_STATUS : STATUS) },
    { key: 'track', label: 'المسارات', aria: 'المسار', get: (p) => p.track, options: [...new Set(all.map((p) => p.track).filter(Boolean))].sort().map((k) => [k, trackName(k, tt)]) },
  ], [all, tt]);
  const rows = useMemo(() => sortRows(applyFilters(all, { fields: memberFields, text: (p) => [p.full_name, p.email, p.job_title, p.track, trackName(p.track, tt)].join(' ') }, f), MEMBER_SORTS, f.sort), [all, f, memberFields, tt]);

  if (!d?.success) {
    const name = orgs.find((x) => x.id === id)?.name;
    return (<>
      <Stage title="الجهات" className="ogf" busy={!d} back={{ label: 'كل الجهات', onClick: onBack }} say={d ? 'تعذّرت قراءة الجهة' : name || 'نقرأ الجهة'} />
      <StagePage className="og-pg">{d ? <LoadError message={d.message} onRetry={load} /> : <Spinner />}</StagePage>
    </>);
  }

  const { org: o, funnel: fn, by_track: bt } = d;
  const isNone = o.id === 'none';
  const tracks = Object.entries(bt).sort((a, b) => b[1] - a[1]);
  const titleOf = (k) => all.find((p) => p.track === k)?.track_title || '';
  const allOn = rows.length > 0 && rows.every((p) => picked.has(p.id));
  // المحدد يبقى بعد تغيير البحث، والنقل لمن يظهر وحده إلا أن يطلب المدير المخفيين معهم
  const chosen = all.filter((p) => picked.has(p.id));
  const seen = rows.filter((p) => picked.has(p.id));
  const hidden = chosen.length - seen.length;
  const going = withHidden && hidden ? chosen : seen;
  const unpick = () => { setPicked(new Set()); setWithHidden(false); };

  const memberCols = [
    { key: 'name', label: 'الاسم', width: 26, get: (p) => p.full_name }, { key: 'email', label: 'البريد', width: 30, get: (p) => p.email, sensitive: true, contact: true },
    { key: 'phone', label: 'الجوال', width: 16, get: (p) => p.phone, sensitive: true, contact: true }, { key: 'title', label: 'المسمى', width: 22, get: (p) => p.job_title },
    { key: 'status', label: 'الحالة', width: 18, get: (p) => participantStatusAr(p) || p.status }, { key: 'track_title', label: 'المسار', width: 28, get: (p) => markProvisional(trackName(p.track, tt), p.level_provisional) },
    { key: 'track', label: 'رمز المسار', width: 10, get: (p) => p.track }, { key: 'approved', label: 'معتمد', width: 8, get: (p) => (p.approved ? 'نعم' : 'لا') },
    // أعمدة المبادرة من الخادم (initiativeStatusFor، قرار المالك 2026-12-02 ثم 2026-12-09): «أتمّ» المعتمدة المكتملة بكل بنودها،
    // و«نسبة الإكمال» الاكتمال لا الجاهزية (يُحسب بلا بناء حي للمعتمدة وحدها، وما سواها فارغ)، و«قُدّمت» منفصلة
    { key: 'initiative', label: 'اسم المبادرة', width: 30, get: (p) => p.initiative }, { key: 'doc_stage', label: 'حالة الوثيقة', width: 16, get: (p) => p.doc_stage },
    { key: 'card_state', label: CARD_FILTER_AR.column, width: 16, get: (p) => CARD_STATE_AR[p.card_state] || '' },
    { key: 'doc_submitted', label: DOC_SUBMITTED_AR, width: 8, get: (p) => (p.doc_submitted ? 'نعم' : 'لا') },
    { key: 'doc_done', label: 'أتمّ', width: 8, get: (p) => (p.doc_done ? 'نعم' : 'لا') }, { key: 'completion', label: 'نسبة الإكمال', width: 12, get: (p) => p.completion ?? null },
    { key: 'seen', label: 'آخر دخول', width: 16, get: (p) => date(p.last_login_at) }, { key: 'joined', label: 'التسجيل', width: 16, get: (p) => date(p.created_at) },
    { key: 'via', label: 'طريقة الانتساب', width: 16, get: (p) => VIA[p.org_via || 'none'] }, { key: 'campaign', label: 'الحملة', width: 14, get: (p) => p.campaign },
    { key: 'referrer', label: 'الموقع المُحيل', width: 22, get: (p) => p.referrer_host },
  ];
  const printReport = async () => {
    const win = window.open('', '_blank');
    const [{ writeDocument }, { orgReport }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/reports.js')]);
    const { meta, body } = orgReport(d, 'admin');
    if (!writeDocument(win, meta, body)) toast('اسمح بالنوافذ المنبثقة لعرض التقرير');
  };
  const copyCampaign = () => {
    const c = campaign.trim().toLowerCase();
    if (!validCampaign(c)) return toast('اسم الحملة: أحرف إنجليزية صغيرة وأرقام و _ أو -');
    copy(inviteUrl(o, c), 'نُسخ رابط الحملة');
  };
  const move = async () => {
    if (!moveTo) return toast('اختر الجهة');
    if (!going.length) return undefined;
    const who = going.length === 1 ? going[0].full_name || 'مشارك واحد' : participantsAr(going.length);
    const out = moveTo === 'none';
    const target = orgs.find((x) => x.id === moveTo)?.name;
    if (!(await confirm(out ? `فك ارتباط ${who} بالجهة «${o.name}»؟` : `نقل ${who}${going.length === 1 && !isNone ? ` من «${o.name}»` : ''} إلى «${target}»؟`, { ok: out ? 'فك الارتباط' : 'انقل' }))) return undefined;
    const r = await assignOrgGuarded({ participant_ids: going.map((p) => p.id), organization_id: out ? null : moveTo }, confirm);
    await tellOrgMove(r, { toast, confirm });
    // من بقي مخفيًا ولم يُنقل يبقى محددًا
    if (r.success) { const gone = new Set(going.map((p) => p.id)); setPicked((s) => new Set([...s].filter((x) => !gone.has(x)))); setWithHidden(false); }
    if (movedAny(r)) load();
  };

  const row = orgs.find((x) => x.id === o.id);
  const editIt = () => onEdit(row || o);
  const ready = orgReadiness({ org: o, access: row?.access || null, journey: journey?.success ? journey : null, members: all.length, seatsUsed: row?.seats_used ?? null, pending: fn.pending_approval || 0 });
  const badge = { ready: ready.missing || null, members: all.length || null, sponsor: d.sponsor?.summary?.pending?.sponsorship || null };
  const hint = { ready: `${ready.missing} ناقصة`, members: `${all.length} مشاركًا`, sponsor: `${badge.sponsor} رعاية معلّقة` };
  const panel = isNone ? 'members' : tab;

  return (
    <div className="og">
      {ux && <UnifiedExport start="organization" canWrite={canWrite} targets={{ organization: { id: o.id, name: o.name } }} onClose={() => setUx(false)} />}
      <OrgHead o={o} summary={d.sponsor?.summary} fn={fn} members={all.length} seatsUsed={row?.seats_used ?? null} onBack={onBack}
        tabs={isNone ? undefined : ORG_TABS.map(([key, label]) => ({ key, label, n: badge[key], hint: hint[key] }))} on={tab} onTab={setTab} onPart={openPart}
        links={<>
          {!isNone && <button type="button" onClick={() => copy(inviteUrl(o), 'نُسخ رابط الدعوة')}>نسخ رابط الدعوة</button>}
          {/* ما يكتبه المشارك في «رشّحتك جهة؟» رموز الرعاية وحدها (قسم «رموز الرعاية»)، لا رمز رابط الدعوة */}
          <ExportButton scope="org-members" meta={{ kind: 'ORG', title: `مشاركو ${o.name}`, subtitle: 'برنامج القادة', for: o.name, sheet: 'المشاركون', file: 'Organization', code: o.invite_code }}
            columns={memberCols} contact={canWrite} all={all} filtered={rows} selected={all.filter((p) => picked.has(p.id))} noun="مشارك" />
          {!isNone && <button type="button" onClick={() => setUx(true)}>تصدير المبادرات</button>}
          <button type="button" onClick={printReport}>تقرير الجهة</button>
          {canWrite && !isNone && <button type="button" onClick={editIt}>تحرير</button>}
        </>} />
      <StagePage className={`og-pg og-file is-${panel}`} sideLabel="رابط الدعوة والحملات"
        side={panel === 'ready' ? <InviteBox {...{ o, canWrite, copy, campaign, setCampaign }} onCampaign={copyCampaign} /> : null}>
        <div role={isNone ? undefined : 'tabpanel'} id={`org-panel-${panel}`} aria-labelledby={isNone ? undefined : `org-tab-${panel}`}>
          {panel === 'ready' && (<>
            <OrgReadiness org={o} r={ready} canWrite={canWrite} onEdit={editIt} />
            <div id="org-coordinator" className="stg-sec"><CoordinatorPanel key={o.id} org={o} canWrite={canWrite} onEdit={editIt} /></div>
          </>)}
          {panel === 'journey' && <div id="org-journey"><OrgJourney key={`journey-${o.id}`} orgId={o.id} canWrite={canWrite} data={journey} onRetry={loadJourney} /></div>}
          {panel === 'team' && <div id="org-team"><OrgTeam key={`team-${o.id}`} orgId={o.id} canWrite={canWrite} /></div>}
          {panel === 'sponsor' && <SponsorPanel o={o} d={d.sponsor} jump={jump} canWrite={canWrite} onPerson={onPerson} />}
          {panel === 'members' && (<>
            <section id="org-members" aria-labelledby="og-mem">
              <h2 id="og-mem" className="sr-only">المشاركون</h2>
              <FilterBar scope="org-members" calm inline={['status', 'sort']} state={f} set={setF} clear={clearF} replace={replaceF} fields={memberFields}
                shown={rows.length} total={all.length} noun={few(all.length) ? 'مشاركين' : 'مشاركًا'} placeholder="بحث بالاسم أو البريد أو المسمى…" />
              {canWrite && chosen.length > 0 && (
                <div className="og-bulk"><b role="status">{!hidden ? countAr(chosen.length, 'مشارك واحد محدد', 'مشاركان محددان', 'محددون', 'محددًا')
                  : !seen.length ? `${countAr(hidden, 'مشارك واحد محدد، لا يظهر', 'مشاركان محددان، لا يظهران', 'محددون، لا يظهرون', 'محددًا، لا يظهرون')} في هذا البحث`
                    : `${countAr(chosen.length, 'مشارك واحد محدد', 'مشاركان محددان', 'محددون', 'محددًا')}، منهم ${countAr(hidden, 'واحد لا يظهر', 'اثنان لا يظهران', 'لا يظهرون', 'لا يظهرون')} في هذا البحث`}</b>
                  <OrgSelect orgs={orgs} value={moveTo} onChange={setMoveTo} all="نقل إلى جهة…" label="نقل إلى جهة" />
                  {hidden > 0 && <label className="og-hidden"><input type="checkbox" checked={withHidden} onChange={(e) => setWithHidden(e.target.checked)} /> انقل من لا يظهر أيضًا</label>}
                  <button type="button" className="stg-act" disabled={!going.length} onClick={move}>نقل</button>
                  <button type="button" className="stg-act quiet" onClick={unpick}>ألغِ التحديد</button></div>
              )}
              <div className="table-wrap"><table className="data-table t24 og-mt">
          <thead><tr>
            {canWrite && <th><input type="checkbox" aria-label="تحديد الكل" checked={allOn} onChange={() => setPicked((s) => { const n = new Set(s); rows.forEach((p) => (allOn ? n.delete(p.id) : n.add(p.id))); return n; })} /></th>}
            <SortTh k="name" state={f} set={setF}>الاسم</SortTh><SortTh k="title" state={f} set={setF}>المسمى</SortTh><SortTh k="track" state={f} set={setF}>المسار</SortTh><SortTh k="status" state={f} set={setF}>الحالة</SortTh><SortTh k="seen" state={f} set={setF}>آخر دخول</SortTh><SortTh k="joined" state={f} set={setF}>التسجيل</SortTh>
          </tr></thead>
          <tbody>{rows.length ? rows.map((p) => (
            <tr key={p.id}>
              {canWrite && <td><input type="checkbox" aria-label={`تحديد ${p.full_name}`} checked={picked.has(p.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} /></td>}
              <td><button className="la-link" onClick={() => onPerson(p.id)}><b>{p.full_name}</b></button><br /><small className="la-muted" dir="ltr">{p.email}</small></td>
              <td className="og-mt-more">{p.job_title}</td>
              <td className="og-mt-more">{p.track ? <><span className="pt-track" title={p.track}>{trackName(p.track, tt)}<span className="sr-only"> ({p.track})</span></span> {!p.approved && <small className="la-muted">{PROVISIONAL_MARK_AR}</small>}</> : <span className="la-muted">·</span>}</td>
              <td>{memberStatus(p) === 'provisional' ? <StatusChip status="provisional" labels={MEMBER_STATUS} /> : <StatusChip status={p.status} />}</td>
              <td data-label="آخر دخول">{date(p.last_login_at) || 'لم يدخل'}</td>
              <td data-label="انضم" className="og-mt-join">{date(p.created_at)}{p.org_via && <> <br /><small className="la-muted">{VIA[p.org_via]}{p.campaign && <> · <span dir="ltr">{p.campaign}</span></>}</small></>}</td>
            </tr>
          )) : <tr><td colSpan={7}>{all.length ? <NoMatch what="مشاركين" /> : <Empty compact title="لا مشاركين في هذه الجهة بعد" hint="يظهرون هنا حين يسجّلون برابط دعوتها أو تنقلهم إليها." />}</td></tr>}</tbody>
              </table></div>
            </section>
            <section className="stg-sec" id="org-tracks" aria-labelledby="og-tr">
              <h2 id="og-tr">توزيعهم على المسارات</h2>
              {tracks.length ? <ul className="og-tracks">{tracks.map(([k, n]) => (
                <li key={k}><button type="button" className={f.track === k ? 'on' : ''} aria-pressed={f.track === k} onClick={() => setF({ track: f.track === k ? '' : k })}><b>{n}</b><span>{titleOf(k) || k}<small>{k}</small></span></button></li>
              ))}</ul> : <p className="stg-m">{fn.provisional > 0 ? 'لم يثبت مستوى أحد من هذه الجهة بعد.' : 'لم يُسكَّن أحد من هذه الجهة بعد.'}</p>}
            </section>
            <div id="org-sources"><Sources d={d} total={all.length} /></div>
          </>)}
        </div>
      </StagePage>
    </div>
  );
}

export default function Orgs({ data, reload, canWrite, orgId, onOpen, onPerson }) {
  const { confirm } = useUI();
  const [form, setForm] = useState(null);   // null | { org?, coordinator? }
  const [ver, setVer] = useState(0);        // يعيد تحميل لوحة الجهة بعد الحفظ
  const orgs = data?.orgs || [];
  const edit = async (o) => {
    // تعذّر القراءة لا يُقرأ «لا مسؤول لها»: لا يُفتح النموذج حتى يُعرف مسؤولها
    let c = null;
    while (o) {
      c = await L('admin.coordinator', { organization_id: o.id });
      if (c?.success !== false) break;
      if (!(await confirm('تعذّرت قراءة مسؤول الجهة، فلم يُفتح التحرير', { ok: 'حاول مرة أخرى', no: 'إغلاق', lines: c.message ? [c.message] : [] }))) return;
    }
    setForm({ org: o, coordinator: c?.coordinator || null });
  };
  // saved: true بعد الحفظ، و'deleted' بعد الحذف فنعود لقائمة الجهات
  const close = (saved) => {
    setForm(null);
    if (!saved) return;
    if (saved === 'deleted') onOpen(null);
    reload(); setVer((n) => n + 1);
  };

  if (!data && !orgId) return <Stage low title="الجهات" busy say="نقرأ الجهات" />;
  if (data?.failed && !orgId) return <><Stage low title="الجهات" say="تعذّرت قراءة الجهات" /><StagePage className="og-pg"><LoadError message={data.failed} onRetry={reload} /></StagePage></>;
  return (
    <>
      {orgId
        ? <OrgView key={`${orgId}-${ver}`} id={orgId} orgs={orgs} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} onEdit={edit} />
        : <OrgList data={data} canWrite={canWrite} onOpen={onOpen} reload={reload} onAdd={() => edit(null)} onEdit={edit} />}
      {form && <OrgForm org={form.org} coordinator={form.coordinator} onClose={close} companionReady={orgs.some((x) => 'companion_allowed' in x)} />}
    </>
  );
}
