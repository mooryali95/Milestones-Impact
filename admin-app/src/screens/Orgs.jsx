// ════════════════════════════════════════════════════════════════
// الجهات: البطاقات، ولوحة الجهة بمصادرها ومشاركيها وتقريرها
// ════════════════════════════════════════════════════════════════
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OrgFinance from './OrgFinance.jsx';
import {
  date, domainsOf, FUNNEL, inviteUrl, L, orgColor, STATUS, validCampaign, VIA,
} from '../leaders.js';
import { assignOrgGuarded, movedAny, tellOrgMove } from '../cohort-guard.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, presetCounts, sortRows } from '../filters.js';
import { Empty, Meter, NoMatch, Spinner, StatusChip, useCopy, useUI } from '../ui.jsx';
import { keepSpot, takeSpot } from '../review-queue.js';
import { OrgSelect } from './Participants.jsx';
import OrgForm from './OrgForm.jsx';
import UnifiedExport from '../UnifiedExport.jsx';
import { CARD_FILTER_AR, CARD_STATE_AR, DOC_SUBMITTED_AR, markProvisional, participantsAr, participantStatusAr, PROVISIONAL_MARK_AR, PROVISIONAL_STATUS_AR, trackName } from '../../../supabase/functions/leaders-api/labels.js';
import CoordinatorPanel from './CoordinatorPanel.jsx';
import OrgTeam from './OrgTeam.jsx';
import OrgJourney from './OrgJourney.jsx';
import SponsorCodes from './SponsorCodes.jsx';
import { NUMBER_DEFS, orgReadiness, readinessSummary, seatsUsedOf, seatsView } from '../org-hub.js';
import { navigate, readQuery, writeQuery } from '../route.js';
import { MENU_TEXT, MoreMenu } from './PersonShell.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { CATEGORY_AR, closedSeatsText, contractNote, decideRequestsLink, exceptionAr, orgAlert, registerChips, registerParts, requestsHref, rowStatusAr, seatsHint, waitingOf } from '../org-sponsor-view.js';


// القمع بمقام صريح (المرحلة 10): كل مرحلة «من المسجلين»، والمقام مكتوب في النص لا مضمر في طول الشريط
export const FUNNEL_UNIT = 'من المسجلين';
export function Funnel({ f, big }) {
  const top = f.registered || 0;
  return (
    <div className={`la-funnel${big ? ' big' : ''}`}>{FUNNEL.map(([k, l]) => (
      <div key={k} className="la-fn"><span className="la-fn-l">{l}</span><Meter value={f[k] || 0} max={top} unit="مسجلًا" label={`${l} ${FUNNEL_UNIT}`} /></div>
    ))}</div>
  );
}
// المقاعد المستهلكة من seats_used (seatsView)، لا من عدد المسجلين
function Seats({ org, members }) {
  const v = seatsView(org, members);
  // العقد غير سارٍ (سجل الرعاية): يُقال حاله، والمقاعد الباقية لا تُعرض متاحة
  const note = contractNote(org?.sponsor);
  const closed = closedSeatsText(org);
  const hint = seatsHint(org?.sponsor);
  return (
    <div className="la-seats">
      {org?.seats
        ? <div className="la-row between" title={hint ? `${NUMBER_DEFS.seats}\n${hint}` : NUMBER_DEFS.seats}><span>{v.label}</span><Meter value={seatsUsedOf(org, members)} max={org.seats} unit="مقعدًا" label="المقاعد المشغولة" /></div>
        : <div className="la-row between"><span>{v.label}</span><b>{v.value}{v.hint ? <small> · {v.hint}</small> : null}</b></div>}
      {note && <small className="la-chip warn org-contract-note">{note}{closed ? ` · ${closed}` : ''}</small>}
      {hint && <small className="la-muted org-seats-hint">{hint}</small>}
    </div>
  );
}

// سطر «سجّل» تحت القمع: كيف يجتمع عدد المسجلين، وكل جزء يفتح تبويب «سجل الرعاية» مصفّى بفئته
export function RegisterLine({ o }) {
  const r = registerParts(o);
  if (!r || !r.parts.length) return null;
  return (
    <p className="la-muted small org-register-line" title={NUMBER_DEFS.registered}>{r.total} مسجلًا: {r.parts.map((x, i) => (
      <React.Fragment key={x.key}>{i ? ' · ' : ''}<a className="la-link" href={x.href}>{x.n} {x.label}</a></React.Fragment>
    ))}</p>
  );
}

const ORG_PRESETS = [
  { key: 'waiting', label: 'لديها ما ينتظر اعتمادك', test: (o) => waitingOf(o).n > 0 },
  { key: 'sponsor-pending', label: 'لديها رعاية معلّقة', test: (o) => waitingOf(o).sponsorship > 0 },
  { key: 'quiet', label: 'بلا نشاط هذا الأسبوع', test: (o) => o.stats.total > 0 && !o.stats.active_week },
  { key: 'full', label: 'اكتملت مقاعدها', test: (o) => o.seats && seatsUsedOf(o, o.stats.total) >= o.seats },
  { key: 'empty', label: 'بلا مشاركين', test: (o) => !o.stats.total },
  { key: 'off', label: 'موقوفة', test: (o) => o.status === 'inactive' },
  { key: 'no-coord', label: 'مسؤولها لم يدخل بعد', test: (o) => o.status !== 'inactive' && ['none', 'contact', 'invited', 'lapsed'].includes(o.access?.state) },
];

// حالة منسق الجهة على بطاقتها (orgAccessState في الخادم): ما لم يدخل المنسق، تظهر الحالة وما يُفعل
const ACCESS = {
  none: ['warn', 'بلا مسؤول'],
  contact: ['warn', 'مسؤول الجهة بلا حساب: لم تصله دعوة'],
  invited: ['warn', 'دُعي مسؤول الجهة ولم يدخل بعد'],
  lapsed: ['', 'حساب مسؤول الجهة موقوف أو منتهٍ'],
};
function AccessLine({ o, canWrite, onEdit, toast }) {
  const a = o.access;
  if (!a || a.state === 'active' || o.status === 'inactive') return null;
  const [tone, label] = ACCESS[a.state] || ['', ''];
  const resend = async () => {
    const r = await L('admin.coordinator-invite', { organization_id: o.id, id: a.id });
    toast(r.success ? `أُعيدت الدعوة إلى ${a.email}` : r.message);
  };
  return (
    <div className="la-row la-org-access">
      <span className={`la-chip ${tone}`}>{label}{a.state === 'invited' && a.invited_at ? ` · ${date(a.invited_at)}` : ''}</span>
      {canWrite && (a.state === 'invited'
        ? <button className="la-link" onClick={resend}>أعد الدعوة</button>
        : <button className="la-link" onClick={() => onEdit(o)}>{a.state === 'contact' ? 'فعّل الحساب وأرسل الدعوة' : 'أضف مسؤول الجهة'}</button>)}
    </div>
  );
}

// الجهات بطاقات لا جدول، فالترتيب من قائمة في الشريط
const ORG_SORTS = { name: (o) => o.name, total: (o) => o.stats?.total || 0, pending: (o) => waitingOf(o).n, active: (o) => o.stats?.active_week || 0 };

// شريط مهمة واحد (المرحلة 10) بدل بطاقة الإحصاء والبطاقة الوهمية: «بدون جهة» ليست جهة بل عمل ينتظر.
// يختفي عند الصفر، ومن لا يملك canWrite يرى العدد وحده. الربط بالمسار القائم (assignOrgGuarded) مع confirm يسمي الجهة.
export function UnassignedTask({ un, list, canWrite, onOpen, onLinked }) {
  const { toast, confirm } = useUI();
  const [typedTo, setTypedTo] = useState({});
  const n = un?.total || 0;
  if (!n) return null;
  const typed = canWrite && list.length ? (un.typed || []) : [];
  const linkTyped = async (t) => {
    const org = list.find((o) => o.id === typedTo[t.name]);
    if (!org) return toast('اختر الجهة');
    if (!(await confirm(`ربط من كتبوا «${t.name}» (${participantsAr(t.n)}) بجهة «${org.name}»؟ يُنسَبون إليها، ويُثبَّت لهم إعفاء رعايتها إن كانت ترعى مشاركيها.`))) return;
    const r = await assignOrgGuarded({ typed_name: t.name, organization_id: org.id }, confirm);
    await tellOrgMove(r, { toast, confirm });
    if (movedAny(r)) onLinked?.();
  };
  return (
    <section className="la-card la-task org-unassigned" aria-label="مشاركون بلا جهة">
      <div className="la-row between">
        <b>{n} بلا جهة{canWrite ? ' · اربطهم' : ''}</b>
        {canWrite && <button type="button" className="btn-sm primary" onClick={() => onOpen('none')}>اربطهم</button>}
      </div>
      {typed.length > 0 && (
        <div className="la-typed"><small className="la-muted">ما كتبوه في خانة الجهة، اربطه بجهته:</small>
          {typed.map((t) => (
            <div key={t.name} className="la-row between"><span>{t.name} <small className="la-muted">{t.n}</small></span>
              <span className="la-row">
                <select aria-label={`جهة ${t.name}`} value={typedTo[t.name] || ''} onChange={(e) => setTypedTo({ ...typedTo, [t.name]: e.target.value })}>
                  <option value="">اختر جهة…</option>
                  {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <button type="button" className="la-link" disabled={!typedTo[t.name]} onClick={() => linkTyped(t)}>ربط</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function OrgCards({ data, canWrite, onOpen, onEdit, onAdd, reload }) {
  const { toast } = useUI();
  const phoneUi = usePhoneUi();
  const copy = useCopy();
  // جهة بلا إحصاءات (ردّ أقدم أو ناقص) تُعدّ صفرًا لا تكسر الفلاتر والبطاقات
  const list = useMemo(() => (data.orgs || []).map((o) => (o.stats ? o : { ...o, stats: { total: 0, pending_approval: 0, active_week: 0 } })), [data.orgs]);
  const un = data.unassigned || {};
  const [f, setF, clearF, replaceF] = useFilters(['q', 'view', 'sector', 'state', 'sort'], {}, { scope: 'orgs' });
  const fields = useMemo(() => [
    { key: 'sector', label: 'القطاعات', get: (o) => o.sector || '', options: [...new Set(list.map((o) => o.sector).filter(Boolean))].sort().map((x) => [x, x]) },
    { key: 'state', label: 'الحالات', get: (o) => (o.status === 'inactive' ? 'inactive' : 'active'), options: [['active', 'نشطة'], ['inactive', 'موقوفة']] },
  ], [list]);
  const shown = useMemo(() => sortRows(applyFilters(list, { fields, presets: ORG_PRESETS, text: (o) => [o.name, o.short_name, o.sector, o.contact_name, o.contact_email, ...domainsOf(o)].join(' ') }, f), ORG_SORTS, f.sort), [list, f, fields]);
  const counts = useMemo(() => presetCounts(list, ORG_PRESETS), [list]);
  const inOrgs = list.reduce((a, o) => a + o.stats.total, 0);
  const total = inOrgs + (un.total || 0);
  const seats = list.reduce((a, o) => a + (o.seats || 0), 0);
  const filled = list.reduce((a, o) => a + (o.seats ? seatsUsedOf(o, o.stats.total) : 0), 0);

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
      const btn = s.id && document.querySelector(`[data-org="${CSS.escape(s.id)}"] .la-org-open`);
      btn?.focus({ preventScroll: true });
    });
  }, []);

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-label">الجهات</div><div className="stat-value">{list.length}</div><div className="stat-sub">{list.filter((o) => o.status !== 'inactive').length} نشطة</div></div>
        <div className="stat-card" title={NUMBER_DEFS.total}><div className="stat-label">المشاركون</div><div className="stat-value">{total}</div><div className="stat-sub">{inOrgs} في الجهات · {un.total || 0} بلا جهة</div></div>
        <div className="stat-card" title={NUMBER_DEFS.seats}><div className="stat-label">المقاعد المشغولة</div><div className="stat-value s-replied">{filled}{seats ? <small> من {seats}</small> : null}</div><div className="stat-sub">{seats ? 'في عقود الجهات' : 'لا حد مقاعد في العقود'}</div></div>
      </div>
      <UnassignedTask un={un} list={list} canWrite={canWrite} onOpen={openOrg} onLinked={reload} />
      <div className="la-row between la-tracks-bar">
        <p className="la-muted">يُنسب المشارك لجهته تلقائيًا إن جاء برابطها أو من موقعها، ويبقى الانتساب محفوظًا 30 يومًا حتى يسجّل.</p>
        {canWrite && <button className="btn-sm primary" onClick={onAdd}>+ جهة جديدة</button>}
      </div>
      <FilterBar scope="orgs" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} presets={ORG_PRESETS} counts={counts}
        shown={shown.length} total={list.length} noun="جهة" placeholder="ابحث باسم الجهة أو القطاع أو النطاق أو جهة التواصل"
        sorts={[['', 'الترتيب: الأحدث'], ['name', 'بالاسم'], ['-total', 'الأكثر مشاركين'], ['-pending', 'الأكثر انتظارًا لاعتمادك'], ['-active', 'الأنشط هذا الأسبوع']]} />
      {!shown.length && (list.length
        ? <NoMatch what="جهات" />
        : <Empty title="لا جهات بعد" hint="الجهة ترعى مشاركيها: لها رابط دعوة ومقاعد ومسؤول يتابعهم.">{canWrite && <button className="btn-sm primary" type="button" onClick={onAdd}>+ جهة جديدة</button>}</Empty>)}
      <div className="la-orgs">
        {shown.map((o) => (
          <article key={o.id} data-org={o.id} className={`la-org${o.status === 'inactive' ? ' off' : ''}`} style={{ '--org': orgColor(o) }}>
            <header onClick={() => openOrg(o.id)} style={{ cursor: 'pointer' }}>
              <span className="la-org-mark">{(o.short_name || o.name).slice(0, 2)}</span>
              <div><b>{o.name}</b><small>{o.sector}{o.status === 'inactive' ? ' · موقوفة' : ''}</small></div>
            </header>
            {domainsOf(o).length > 0 && <div className="la-domains">{domainsOf(o).map((d) => <span key={d} dir="ltr">{d}</span>)}</div>}
            <Seats org={o} members={o.stats.total} />
            <Funnel f={o.stats} />
            <RegisterLine o={o} />
            <AccessLine o={o} canWrite={canWrite} onEdit={onEdit} toast={toast} />
            <div className="la-org-foot">
              {waitingOf(o).n ? <span className="la-chip warn">{waitingOf(o).text}</span> : <span className="la-chip ok">لا شيء ينتظرك</span>}
              <span className="la-muted">{o.stats.active_week} نشط هذا الأسبوع</span>
            </div>
            <div className="la-row la-org-acts">
              <button className="btn-sm primary la-org-open" onClick={() => openOrg(o.id)}>لوحة الجهة</button>
              {decideRequestsLink(o) && <a className="btn-sm la-org-requests" href={decideRequestsLink(o).href}>{decideRequestsLink(o).label}</a>}
              {/* فعل أساسي واحد ظاهر والثانوية في «إجراءات ▾» (المرحلة 10)، وأفعال الكتابة خلف canWrite.
                  في طبقة الهاتف التجريبية وحدها «تحرير» زر ظاهر بجانب الفعل الأساسي (المرحلة 5 من تصور الهاتف) ويبقى النسخ في القائمة */}
              {phoneUi && canWrite && <button type="button" className="btn-sm ghost la-org-edit" aria-label={`تحرير جهة «${o.name}»`} onClick={() => onEdit(o)}>تحرير</button>}
              <MoreMenu text={MENU_TEXT} label={`جهة «${o.name}»`} items={[
                { label: 'نسخ رابط الدعوة', run: () => copy(inviteUrl(o), 'نُسخ رابط الدعوة') },
                !phoneUi && canWrite && { label: 'تحرير', run: () => onEdit(o) },
              ]} />
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function Sources({ d, total }) {
  const Bars = ({ obj, label = (k) => k, ltr }) => {
    const list = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (!list.length) return <p className="la-muted">لا بيانات بعد.</p>;
    return <div className="la-funnel">{list.map(([k, n]) => (
      <div key={k} className="la-fn"><span className="la-fn-l" dir={ltr ? 'ltr' : undefined}>{label(k)}</span>
        <Meter value={n} max={total} unit="مشاركًا" label={label(k)} /></div>
    ))}</div>;
  };
  return (
    <section className="la-card"><h3>مصادر الانضمام</h3><div className="la-sources">
      <div><h4>طريقة الانتساب</h4><Bars obj={d.by_via} label={(k) => VIA[k] || k} /></div>
      <div><h4>الحملات</h4><Bars obj={d.by_campaign} ltr /></div>
      <div><h4>المواقع المُحيلة</h4><Bars obj={d.by_site} ltr /></div>
    </div></section>
  );
}

// جاهزية الجهة في رأس صفحتها: سبعة بنود، لكل ناقص زر ضبطه (org-hub.js). الدفعة بند واحد يقود إلى ملفها
const ORG_ACTION = { edit: 'تحرير الجهة', cohort: 'افتح ملف الدفعة', 'new-cohort': 'أنشئ دفعة لها', coordinator: 'قسم مسؤول الجهة', approve: 'اعتمدهم' };
const WRITE_ONLY = new Set(['edit', 'new-cohort']);
function OrgReadiness({ org, access, journey, members, seatsUsed, pending, canWrite, onEdit }) {
  const r = orgReadiness({ org, access, journey, members, seatsUsed, pending });
  const run = (x) => {
    if (x.action === 'edit') return onEdit();
    if (x.action === 'cohort') return navigate({ ctx: 'leaders', tab: 'programs', id: x.other });
    if (x.action === 'new-cohort') { window.location.hash = `#/leaders/programs?new=${encodeURIComponent(org.id)}`; return undefined; }
    if (x.action === 'coordinator') return document.getElementById('org-coordinator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });   // في تبويب الجاهزية نفسه
    if (x.action === 'approve') { window.location.hash = `#/leaders/participants?org=${encodeURIComponent(org.id)}&status=pending_approval`; }
    return undefined;
  };
  return (
    <section className="la-card org-ready" aria-labelledby="org-ready-h">
      <div className="la-row between">
        <h3 id="org-ready-h">جاهزية الجهة</h3>
        <span className={`la-chip ${r.missing || r.unchecked ? 'warn' : 'ok'}`}>{readinessSummary(r)}</span>
      </div>
      <ol className="cohort-setup">
        {r.items.map((x, i) => (
          <li key={x.key} className={x.ok ? 'ok' : 'no'}>
            <span className="cs-n" aria-hidden="true">{x.ok ? '✓' : i + 1}</span>
            <b>{x.title}</b><span>{x.detail}</span>
            {x.action && (canWrite || !WRITE_ONLY.has(x.action)) && <button className={`btn-sm ${x.ok ? 'ghost' : 'primary'}`} onClick={() => run(x)}>{ORG_ACTION[x.action]}</button>}
          </li>
        ))}
      </ol>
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
function OrgTabs({ tab, setTab }) {
  const ref = React.useRef(null);
  // يمين ويسار بين التبويبات وHome وEnd لطرفيها (الصفحة من اليمين لليسار)، كتبويبات ملف المشارك
  const key = (e) => {
    const i = ORG_TABS.findIndex(([k]) => k === tab);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: ORG_TABS.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const k = ORG_TABS[(to + ORG_TABS.length) % ORG_TABS.length][0];
    setTab(k);
    ref.current?.querySelector(`#org-tab-${k}`)?.focus();
  };
  return (
    <div ref={ref} className="pf-tabs org-tabs" role="tablist" aria-label="أقسام صفحة الجهة" onKeyDown={key}>
      {ORG_TABS.map(([k, l]) => (
        <button key={k} id={`org-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls={`org-panel-${k}`} tabIndex={tab === k ? 0 : -1}
          onClick={() => setTab(k)}>{l}</button>
      ))}
    </div>
  );
}
// شريط تنبيه رأس الجهة (سجل الرعاية): العقد غير سارٍ أو المقاعد ممتلئة أو رعاية معلّقة، وزر طلبات الرعاية مصفّاة بالجهة
export function OrgAlert({ o, s }) {
  const a = orgAlert(s);
  if (!a) return null;
  return (
    <div className="la-row between la-task org-alert" role="status">
      <b>{a.text}</b>
      {a.requests && <a className="btn-sm primary" href={`${requestsHref(o.id)}${a.settle ? '&pick=1' : ''}`}>{a.settle ? 'ثبّت المعلقين' : 'راجع طلبات الرعاية'}</a>}
    </div>
  );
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
  if (!d) return <section className="la-card" id="org-sponsor-register"><h3>سجل الرعاية</h3><p className="la-muted">تعذّر قراءة سجل الرعاية الآن.</p></section>;
  const s = d.summary;
  return (
    <section className="la-card" id="org-sponsor-register">
      <div className="la-row between">
        <h3>سجل الرعاية <small className="la-muted">{s.total} مسجلًا</small></h3>
        <ExportButton scope="org-sponsor" className="btn-sm ghost" meta={{ kind: 'ORG', title: `سجل رعاية ${o.name}`, subtitle: 'برنامج القادة', for: o.name, sheet: 'سجل الرعاية', file: 'Sponsorship', code: o.invite_code }}
          columns={REGISTER_COLS} all={all} filtered={rows} noun="مشارك" />
      </div>
      <div className="la-pills org-register-chips">{registerChips(s).map((c) => <span key={c.key} className="la-chip">{c.label}</span>)}</div>
      <FilterBar scope="org-sponsor" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} shown={rows.length} total={all.length} noun="مشارك" placeholder="بحث بالاسم أو من اعتمد أو السبب…" />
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

function SponsorPanel({ o, d, canWrite, onPerson }) {
  useEffect(() => { document.getElementById(SPONSOR_PART[tabFromUrl()])?.scrollIntoView({ block: 'start' }); }, []);
  return (
    <div role="tabpanel" id="org-panel-sponsor" aria-labelledby="org-tab-sponsor" className="stack">
      <div id="org-finance"><OrgFinance id={o.id} onPerson={onPerson} /></div>
      <SponsorRegister o={o} d={d} onPerson={onPerson} />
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
  const [moveTo, setMoveTo] = useState('');
  const [tab, setTabRaw] = useState(() => { let kept = null; try { kept = sessionStorage.getItem(ORG_TAB_KEY); } catch { /* محجوب */ } return orgStartTab(tabFromUrl(), kept); });
  const setTab = (t) => {
    setTabRaw(t);
    const q = new URLSearchParams(readQuery()); q.set('tab', t); writeQuery(q.toString());
  };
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
  useEffect(() => { setJourney(null); if (id !== 'none') L('admin.org-journey', { organization_id: id }).then(setJourney); }, [id]);

  const all = d?.participants || [];
  // اسم المسار بدالة trackName المشتركة (المرحلة 9)، بأسماء المسارات التي يرسلها الخادم مع كل عضو
  const tt = useMemo(() => Object.fromEntries(all.filter((p) => p.track && p.track_title).map((p) => [p.track, p.track_title])), [all]);
  const memberFields = useMemo(() => [
    { key: 'status', label: 'الحالات', aria: 'الحالة', get: memberStatus, options: Object.entries(all.some((p) => memberStatus(p) === 'provisional') ? MEMBER_STATUS : STATUS) },
    { key: 'track', label: 'المسارات', aria: 'المسار', get: (p) => p.track, options: [...new Set(all.map((p) => p.track).filter(Boolean))].sort().map((k) => [k, trackName(k, tt)]) },
  ], [all, tt]);
  const rows = useMemo(() => sortRows(applyFilters(all, { fields: memberFields, text: (p) => [p.full_name, p.email, p.job_title, p.track, trackName(p.track, tt)].join(' ') }, f), MEMBER_SORTS, f.sort), [all, f, memberFields, tt]);

  if (!d) return <div className="la-load"><Spinner /></div>;
  if (!d.success) return <><button className="la-link" onClick={onBack}>→ كل الجهات</button><div className="la-err">{d.message} <button className="btn-sm ghost" onClick={load}>حاول مرة أخرى</button></div></>;

  const { org: o, funnel: fn, by_track: bt } = d;
  const isNone = o.id === 'none';
  const tracks = Object.entries(bt).sort((a, b) => b[1] - a[1]);
  const titleOf = (k) => all.find((p) => p.track === k)?.track_title || '';
  const allOn = rows.length > 0 && rows.every((p) => picked.has(p.id));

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
    if (!(await confirm(`نقل ${participantsAr(picked.size)} إلى الجهة المختارة؟`))) return;
    const r = await assignOrgGuarded({ participant_ids: [...picked], organization_id: moveTo === 'none' ? null : moveTo }, confirm);
    await tellOrgMove(r, { toast, confirm });
    if (r.success) setPicked(new Set());
    if (movedAny(r)) load();
  };

  return (
    <>
      <button className="la-link" onClick={onBack}>→ كل الجهات</button>
      {ux && <UnifiedExport start="organization" canWrite={canWrite} targets={{ organization: { id: o.id, name: o.name } }} onClose={() => setUx(false)} />}
      <section className="la-org-hero" style={{ '--org': orgColor(o) }}>
        <div className="la-row between">
          <div className="la-row"><span className="la-org-mark lg">{(o.short_name || o.name).slice(0, 2)}</span>
            <div><h2>{o.name}</h2><small>{[o.sector, o.contact_name, o.contact_email].filter(Boolean).join(' · ')}</small>
              {!isNone && 'companion_allowed' in o && <span className={`la-chip ${o.companion_allowed === false ? 'warn' : 'ok'} org-companion`}>المرافق: {o.companion_allowed === false ? 'غير مسموح' : 'مسموح'}</span>}</div></div>
          <div className="la-row">
            {!isNone && <button className="btn-sm ghost" onClick={() => copy(inviteUrl(o), 'نُسخ رابط الدعوة')}>نسخ رابط الدعوة</button>}
            {/* ما يكتبه المشارك في «رشّحتك جهة؟» رموز الرعاية وحدها (قسم «رموز الرعاية» أدناه)، لا رمز رابط الدعوة */}
            <ExportButton scope="org-members" className="btn-sm ghost" meta={{ kind: 'ORG', title: `مشاركو ${o.name}`, subtitle: 'برنامج القادة', for: o.name, sheet: 'المشاركون', file: 'Organization', code: o.invite_code }}
              columns={memberCols} contact={canWrite} all={all} filtered={rows} selected={all.filter((p) => picked.has(p.id))} noun="مشارك" />
            {!isNone && <button type="button" className="btn-sm ghost" onClick={() => setUx(true)}>تصدير المبادرات</button>}
            <button className="btn-sm ghost" onClick={printReport}>تقرير الجهة</button>
            {canWrite && !isNone && <button className="btn-sm ghost" onClick={() => onEdit(orgs.find((x) => x.id === o.id) || o)}>تحرير</button>}
          </div>
        </div>
        {!isNone && (
          <details className="org-link"><summary>رابط الدعوة والحملات</summary><div className="la-linkbar">
            <code className="la-invite" dir="ltr">{inviteUrl(o)}</code>
            {domainsOf(o).length ? <span className="la-domains">{domainsOf(o).map((x) => <span key={x} dir="ltr">{x}</span>)}</span>
              : <small>لا مواقع مرتبطة{canWrite ? '؛ أضف موقع الجهة من «تحرير» ليُنسب زوارها تلقائيًا' : ''}</small>}
            <span className="la-row la-campaign">
              <input dir="ltr" aria-label="اسم الحملة" placeholder="اسم الحملة: whatsapp, email…" maxLength={40} value={campaign} onChange={(e) => setCampaign(e.target.value)} />
              <button className="btn-sm ghost" onClick={copyCampaign}>نسخ رابط الحملة</button>
            </span>
          </div></details>
        )}
        <OrgAlert o={o} s={d.sponsor?.summary} />
        <div className="la-org-hero-grid">
          <div><Seats org={{ ...o, seats_used: orgs.find((x) => x.id === o.id)?.seats_used ?? null }} members={all.length} /><div className="la-org-kpis">
            <span><b>{fn.pending_approval}</b>مسارات بانتظار الاعتماد</span><span title={NUMBER_DEFS.approved}><b>{fn.approved}</b>اعتُمد مسارهم</span>
            {fn.provisional > 0 && <span><b>{fn.provisional}</b>{PROVISIONAL_STATUS_AR}</span>}
            <span><b>{fn.completed}</b>أنهوا</span><span><b>{fn.withdrawn}</b>منسحب أو موقوف</span></div></div>
          <div><Funnel f={fn} big /></div>
        </div>
      </section>

      {!isNone && <OrgTabs tab={tab} setTab={setTab} />}
      {!isNone && tab === 'ready' && (
        <div role="tabpanel" id="org-panel-ready" aria-labelledby="org-tab-ready" className="stack">
          <OrgReadiness org={o} access={orgs.find((x) => x.id === o.id)?.access || null} journey={journey?.success ? journey : null}
            members={all.length} seatsUsed={orgs.find((x) => x.id === o.id)?.seats_used ?? null} pending={fn.pending_approval || 0} canWrite={canWrite} onEdit={() => onEdit(orgs.find((x) => x.id === o.id) || o)} />
          <div id="org-coordinator"><CoordinatorPanel key={o.id} org={o} canWrite={canWrite} onEdit={() => onEdit(orgs.find((x) => x.id === o.id) || o)} /></div>
        </div>
      )}
      {!isNone && tab === 'journey' && <div role="tabpanel" id="org-panel-journey" aria-labelledby="org-tab-journey"><div id="org-journey"><OrgJourney key={`journey-${o.id}`} orgId={o.id} canWrite={canWrite} data={journey} /></div></div>}
      {!isNone && tab === 'team' && <div role="tabpanel" id="org-panel-team" aria-labelledby="org-tab-team"><div id="org-team"><OrgTeam key={`team-${o.id}`} orgId={o.id} canWrite={canWrite} /></div></div>}
      {!isNone && tab === 'sponsor' && <SponsorPanel o={o} d={d.sponsor} canWrite={canWrite} onPerson={onPerson} />}

      {(isNone || tab === 'members') && <div role={isNone ? undefined : 'tabpanel'} id="org-panel-members" aria-labelledby={isNone ? undefined : 'org-tab-members'} className="stack">
      <section className="la-card" id="org-tracks">
        <h3>توزيع المشاركين على المسارات</h3>
        {tracks.length ? <div className="la-pills">{tracks.map(([k, n]) => (
          <button key={k} className={`la-pill${f.track === k ? ' on' : ''}`} aria-pressed={f.track === k} title={titleOf(k)} onClick={() => setF({ track: f.track === k ? '' : k })}>
            <code>{k}</code> {titleOf(k)} <b>{n}</b></button>
        ))}</div> : <p className="la-muted">{fn.provisional > 0 ? 'لم يثبت مستوى أحد من هذه الجهة بعد.' : 'لم يُسكَّن أحد من هذه الجهة بعد.'}</p>}
      </section>

      <section className="la-card" id="org-members">
        <FilterBar scope="org-members" state={f} set={setF} clear={clearF} replace={replaceF} fields={memberFields}
          shown={rows.length} total={all.length} noun="مشارك" placeholder="بحث بالاسم أو البريد أو المسمى…" />
        {canWrite && picked.size > 0 && (
          <div className="la-bulk"><span><b>{picked.size}</b> محدد</span>
            <OrgSelect orgs={orgs} value={moveTo} onChange={setMoveTo} all="نقل إلى جهة…" label="نقل إلى جهة" />
            <button className="btn-sm primary" onClick={move}>نقل</button></div>
        )}
        <div className="table-wrap"><table className="data-table t24">
          <thead><tr>
            {canWrite && <th><input type="checkbox" aria-label="تحديد الكل" checked={allOn} onChange={() => setPicked((s) => { const n = new Set(s); rows.forEach((p) => (allOn ? n.delete(p.id) : n.add(p.id))); return n; })} /></th>}
            <SortTh k="name" state={f} set={setF}>الاسم</SortTh><SortTh k="title" state={f} set={setF}>المسمى</SortTh><SortTh k="track" state={f} set={setF}>المسار</SortTh><SortTh k="status" state={f} set={setF}>الحالة</SortTh><SortTh k="seen" state={f} set={setF}>آخر دخول</SortTh><SortTh k="joined" state={f} set={setF}>التسجيل</SortTh>
          </tr></thead>
          <tbody>{rows.length ? rows.map((p) => (
            <tr key={p.id}>
              {canWrite && <td><input type="checkbox" aria-label={`تحديد ${p.full_name}`} checked={picked.has(p.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} /></td>}
              <td><button className="la-link" onClick={() => onPerson(p.id)}><b>{p.full_name}</b></button><br /><small className="la-muted" dir="ltr">{p.email}</small></td>
              <td>{p.job_title}</td>
              <td>{p.track ? <><span className="pt-track" title={p.track}>{trackName(p.track, tt)}<span className="sr-only"> ({p.track})</span></span> {!p.approved && <small className="la-muted">{PROVISIONAL_MARK_AR}</small>}</> : <span className="la-muted">·</span>}</td>
              <td>{memberStatus(p) === 'provisional' ? <StatusChip status="provisional" labels={MEMBER_STATUS} /> : <StatusChip status={p.status} />}</td>
              <td>{date(p.last_login_at)}</td>
              <td>{date(p.created_at)}{p.org_via && <><br /><small className="la-muted">{VIA[p.org_via]}{p.campaign && <> · <span dir="ltr">{p.campaign}</span></>}</small></>}</td>
            </tr>
          )) : <tr><td colSpan={7}>{all.length ? <NoMatch what="مشاركين" /> : <Empty compact title="لا مشاركين في هذه الجهة بعد" hint="يظهرون هنا حين يسجّلون برابط دعوتها أو تنقلهم إليها." />}</td></tr>}</tbody>
        </table></div>
      </section>
      <div id="org-sources"><Sources d={d} total={all.length} /></div>
      </div>}
    </>
  );
}

export default function Orgs({ data, reload, canWrite, orgId, onOpen, onPerson }) {
  const [form, setForm] = useState(null);   // null | { org?, coordinator? }
  const [ver, setVer] = useState(0);        // يعيد تحميل لوحة الجهة بعد الحفظ
  const orgs = data?.orgs || [];
  const edit = async (o) => {
    const c = o ? await L('admin.coordinator', { organization_id: o.id }) : null;
    setForm({ org: o, coordinator: c?.coordinator || null });
  };
  // saved: true بعد الحفظ، و'deleted' بعد الحذف فنعود لقائمة الجهات
  const close = (saved) => {
    setForm(null);
    if (!saved) return;
    if (saved === 'deleted') onOpen(null);
    reload(); setVer((n) => n + 1);
  };

  if (!data) return <div className="la-load"><Spinner /></div>;
  return (
    <>
      {orgId
        ? <OrgView key={`${orgId}-${ver}`} id={orgId} orgs={orgs} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} onEdit={edit} />
        : <OrgCards data={data} canWrite={canWrite} onOpen={onOpen} reload={reload} onAdd={() => edit(null)} onEdit={edit} />}
      {form && <OrgForm org={form.org} coordinator={form.coordinator} onClose={close} companionReady={orgs.some((x) => 'companion_allowed' in x)} />}
    </>
  );
}
