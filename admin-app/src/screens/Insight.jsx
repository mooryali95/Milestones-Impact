// ════════════════════════════════════════════════════════════════
// الرؤية الشاملة: أين توقف المشاركون (بالجهة وبالدفعة)، ومقارنة الدفعات، وحِمل الخبراء، وماذا تغيّر
// ════════════════════════════════════════════════════════════════
// قراءة فقط. الحساب كله في الخادم (insight.js): لا تعريف هنا لمرحلة ولا لحِمل ولا لنص حدث.
// كل رقم في الجدول رابط إلى قائمة المشاركين بالفلتر نفسه، فالرقم وما وراءه مصدر واحد.
// «التحليل العام» (Analytics.jsx) كان تحتها، وصار قسمًا مستقلًا في «الأثر» (تصور لوحة الإدارة، المرحلة 6)، فلا يُحسب هنا شيء منه.
import { openFromList } from '../review-queue.js';
import { PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, encodeState, rememberState, sortRows } from '../filters.js';
import { ActionError, Empty, LoadError, NoMatch, Spinner } from '../ui.jsx';
import { ACTOR_AR, CHANGE_AREAS, LOAD_AR, LOAD_TONE, PIPELINE, PIPELINE_AR, stageFilter, STUCK_STAGES, WAITING_STAGES } from '../../../supabase/functions/leaders-api/insight.js';
import { ADMIN_NAV_AR, EXPERT_ROLE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { cohortStateAr } from '../methodology.js';
import { parseRoute, readQuery, writeQuery } from '../route.js';
import { MetricLabel, metricValue } from '../MetricInfo.jsx';

const VIEWS = [['org', 'بالجهة'], ['cohort', 'بالدفعة'], ['experts', 'حِمل الخبراء'], ['changes', 'ماذا تغيّر']];
// التبويب في الرابط (‎?tab=changes‎) فيُحفظ ويُرسل. «بالجهة» بلا سؤال، ورابط الدفعة (‎?cohort=‎) يفتح «بالدفعة»
const tabFromQuery = () => { const t = new URLSearchParams(readQuery()).get('tab'); return VIEWS.some(([k]) => k === t) ? t : null; };
const writeTab = (v) => writeQuery(v === 'org' ? '' : `tab=${v}`);
const viewHref = (group, key, view) => `#/leaders/participants?${encodeState({ view, ...(key === 'all' ? {} : { [group]: key }) })}`;
// من ينتظر فوق أعمدة مراحله: مجموعات متتالية من ترتيب الخط نفسه
const GROUP_AR = { stuck: 'ينتظر المشارك', wait: 'ينتظر الإدارة' };
const tone = (stage) => (STUCK_STAGES.includes(stage) ? 'stuck' : WAITING_STAGES.includes(stage) ? 'wait' : stage === 'out' ? 'out' : 'ok');
const listHref = (group, key, stage) => `#/leaders/participants?${encodeState({ ...(key === 'all' ? {} : { [group]: key }), ...(stage ? stageFilter(stage) : {}) })}`;

// الدفعة من الرابط (#/leaders/insight?cohort=<id>، من بطاقة «أين توقفوا» في ملف الدفعة): تُفتح «بالدفعة» عليها وحدها
export const cohortFromQuery = (qs = readQuery()) => new URLSearchParams(qs).get('cohort') || null;
const HEAD_GROUPS = PIPELINE.reduce((out, k) => { const g = GROUP_AR[tone(k)] || '', last = out.at(-1); if (last?.g === g) last.n += 1; else out.push({ g, n: 1 }); return out; }, []);
// صف الدفعة المختارة من «بالدفعة»، أو null إن لم تُختر أو خلت أو أُغلقت
export const focusedGroup = (byCohort, focus) => (focus ? (byCohort?.groups || []).find((g) => g.key === focus) || null : null);
// صفوف الجدول: المجموعة المختارة وحدها، وإلا كلها
export const pipelineRows = (groups, only) => (only ? groups.filter((g) => g.key === only) : groups);

// دفعات فلتر «ماذا تغيّر»: دفعات «بالدفعة» بأسمائها، بلا «بلا دفعة» (لا أعضاء يُسأل عنهم السجل)
export const changeCohorts = (d) => (d?.success ? (d.by_cohort?.groups || []).filter((g) => g.key !== 'none') : []);

// جدول المراحل: صف لكل جهة أو دفعة، وعمود لكل مرحلة، والخانة رابط إلى أصحابها. only: صف مجموعة واحدة بلا الإجمالي
function Pipeline({ data, group, noun, extra, only = null }) {
  const [f, setF] = useFilters(['sort'], {}, { scope: `insight-${group}`, url: false });
  const sorts = useMemo(() => ({ name: (g) => g.name, total: (g) => g.total, stuck: (g) => g.stuck, waiting: (g) => g.waiting, approved: (g) => g.approved_pct, active: (g) => g.active_pct, ...Object.fromEntries(PIPELINE.map((k) => [k, (g) => g.stages[k]])) }), []);
  const rows = sortRows(pipelineRows(data.groups, only), sorts, f.sort);
  const cols = [
    { key: 'name', label: noun, width: 28, get: (g) => g.name }, { key: 'total', label: 'المشاركون', width: 12, get: (g) => g.total },
    ...PIPELINE.map((k) => ({ key: k, label: PIPELINE_AR[k], width: 16, get: (g) => g.stages[k] })),
    { key: 'approved', label: 'اعتُمد مسارهم %', width: 14, get: (g) => g.approved_pct }, { key: 'completed', label: 'أتمّوا %', width: 10, get: (g) => g.completed_pct },
    { key: 'active', label: 'نشطون هذا الأسبوع %', width: 16, get: (g) => g.active_pct },
    ...(extra || []),
  ];
  if (!data.total.total) return <Empty title="لا مشاركين بعد" hint="يظهر هنا توزيعهم على مراحل الرحلة حين يسجّل أولهم." />;
  const cell = (g, k) => (g.stages[k]
    ? <a className={`ins-n ${tone(k)}`} href={listHref(group, g.key, k)} title={`${g.stages[k]} · ${PIPELINE_AR[k]} · ${g.name}`}>{g.stages[k]}</a>
    : <span className="la-muted">·</span>);
  return (
    <>
      <div className="la-row between ins-bar">
        <p className="la-muted">كل رقم يفتح أصحابه في قائمة المشاركين.</p>
        <ExportButton scope={`insight-${group}`} className="btn-sm ghost" meta={{ kind: 'INS', title: `أين توقف المشاركون ${group === 'org' ? 'بالجهة' : 'بالدفعة'}`, sheet: 'المراحل', file: group === 'org' ? 'Pipeline-Orgs' : 'Pipeline-Cohorts' }} columns={cols} all={data.groups} noun={noun} />
      </div>
      <div className="table-wrap"><table className="data-table ins-table">
        <thead><tr className="ins-groups">
          <td colSpan={2} />{HEAD_GROUPS.map(({ g, n }, i) => (g ? <th key={i} scope="colgroup" colSpan={n}>{g}</th> : <td key={i} colSpan={n} />))}<td colSpan={2} />
        </tr><tr>
          <SortTh k="name" state={f} set={setF}>{noun}</SortTh><SortTh k="total" state={f} set={setF}>المشاركون</SortTh>
          {PIPELINE.map((k) => <SortTh key={k} k={k} state={f} set={setF} className={`ins-h ${tone(k)}`}>{PIPELINE_AR[k]}</SortTh>)}
          <SortTh k="approved" state={f} set={setF}>اعتُمد مسارهم</SortTh><SortTh k="active" state={f} set={setF}>نشطون هذا الأسبوع</SortTh>
        </tr></thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g.key}>
              <td><a className="la-link" href={listHref(group, g.key)}><b>{g.name}</b></a>{g.status && <><br /><small className="la-muted">{cohortStateAr(g) || g.status}{g.org ? ` · ${g.org}` : ''}</small></>}</td>
              <td>{g.total}</td>
              {PIPELINE.map((k) => <td key={k}>{cell(g, k)}</td>)}
              <td>{g.approved_pct}%</td><td>{g.active_pct}%</td>
            </tr>
          ))}
        </tbody>
        {!only && <tfoot><tr>
          <th scope="row">{data.total.name}</th><td><b>{data.total.total}</b></td>
          {PIPELINE.map((k) => <td key={k}>{data.total.stages[k] ? <a className={`ins-n ${tone(k)}`} href={listHref(group, 'all', k)}>{data.total.stages[k]}</a> : <span className="la-muted">·</span>}</td>)}
          <td><b>{data.total.approved_pct}%</b></td><td><b>{data.total.active_pct}%</b></td>
        </tr></tfoot>}
      </table></div>
    </>
  );
}

const roleAr = (r) => EXPERT_ROLE_AR[r]?.[0] || r;
const LOAD_FIELDS = [{ key: 'state', label: 'الأحمال', aria: 'الحِمل', get: (e) => e.state, options: Object.entries(LOAD_AR) }, { key: 'role', label: 'الأدوار', aria: 'الدور', get: (e) => e.roles, options: Object.entries(EXPERT_ROLE_AR).map(([k, [l]]) => [k, l]) }];
const LOAD_SORTS = { name: (e) => e.name, hours: (e) => e.hours, requests: (e) => e.requests, upcoming: (e) => e.upcoming, people: (e) => e.people, share: (e) => e.share };
const LOAD_COLS = [
  { key: 'name', label: 'الخبير', width: 26, get: (e) => e.name }, { key: 'title', label: 'المسمى', width: 26, get: (e) => e.title }, { key: 'roles', label: 'الأدوار', width: 24, get: (e) => e.roles.map(roleAr) },
  { key: 'hours', label: 'ساعات أسبوعيًا', width: 14, get: (e) => e.hours }, { key: 'requests', label: 'طلبات قائمة', width: 12, get: (e) => e.requests },
  { key: 'upcoming', label: 'جلسات قادمة', width: 12, get: (e) => e.upcoming }, { key: 'people', label: 'مشاركون يخدمهم', width: 14, get: (e) => e.people },
  { key: 'share', label: 'الحِمل %', width: 10, get: (e) => e.share }, { key: 'state', label: 'الحالة', width: 16, get: (e) => LOAD_AR[e.state] },
];
function Load({ experts, onExpert }) {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'state', 'role', 'sort'], {}, { scope: 'insight-load', url: false });
  const rows = sortRows(applyFilters(experts, { fields: LOAD_FIELDS, text: (e) => [e.name, e.title].join(' ') }, f), LOAD_SORTS, f.sort);
  if (!experts.length) return <Empty title="لا خبراء نشطون" hint="يظهر هنا حِمل كل خبير معتمد: طلباته القائمة وجلساته القادمة مقابل ساعاته الأسبوعية." />;
  return (
    <>
      <p className="la-muted">الحِمل = الطلبات القائمة + الجلسات القادمة مقابل الساعات الأسبوعية، وهو العدّ نفسه الذي يرتّب به ترشيح الخبير عند الإسناد.</p>
      <FilterBar scope="insight-load" state={f} set={setF} clear={clearF} replace={replaceF} fields={LOAD_FIELDS} shown={rows.length} total={experts.length} noun="خبير" placeholder="ابحث بالاسم أو المسمى"
        actions={<ExportButton scope="insight-load" meta={{ kind: 'LOD', title: 'حِمل الخبراء', sheet: 'الحِمل', file: 'Expert-Load' }} columns={LOAD_COLS} all={experts} filtered={rows} noun="خبير" />} />
      <div className="table-wrap"><table className="data-table la-cards">
        <thead><tr><SortTh k="name" state={f} set={setF}>الخبير</SortTh><th>الأدوار</th><SortTh k="hours" state={f} set={setF}>ساعات أسبوعيًا</SortTh><SortTh k="requests" state={f} set={setF}>طلبات قائمة</SortTh><SortTh k="upcoming" state={f} set={setF}>جلسات قادمة</SortTh><SortTh k="people" state={f} set={setF}>يخدمهم</SortTh><SortTh k="share" state={f} set={setF}>الحِمل</SortTh></tr></thead>
        <tbody>{rows.length ? rows.map((e) => (
          <tr key={e.id}>
            <td data-label="الخبير"><button className="link" onClick={() => onExpert(e.id)}><b>{e.name}</b></button>{e.title && <><br /><small className="la-muted">{e.title}</small></>}</td>
            <td data-label="الأدوار">{e.roles.map(roleAr).join('، ') || '·'}</td>
            <td data-label="ساعات أسبوعيًا">{e.hours ?? '·'}</td><td data-label="طلبات قائمة">{e.requests}</td><td data-label="جلسات قادمة">{e.upcoming}</td><td data-label="يخدمهم">{e.people}</td>
            <td data-label="الحِمل">{e.share != null && <><progress className="la-mini" max={100} value={Math.min(100, e.share)} aria-label={`الحِمل ${e.share}%`} /> {e.share}% </>}<span className={`la-chip ${LOAD_TONE[e.state]}`}>{LOAD_AR[e.state]}</span></td>
          </tr>
        )) : <tr><td colSpan={7}><NoMatch what="خبراء" /></td></tr>}</tbody>
      </table></div>
    </>
  );
}

const CHANGE_COLS = [
  { key: 'at', label: 'الوقت', width: 22, get: (c) => dateTime(c.at) }, { key: 'area', label: 'المجال', width: 16, get: (c) => c.area_ar }, { key: 'text', label: 'ما حدث', width: 36, get: (c) => c.text },
  { key: 'who', label: 'المشارك', width: 26, get: (c) => c.who }, { key: 'by', label: 'من', width: 28, get: (c) => c.by }, { key: 'detail', label: 'تفصيل', width: 40, get: (c) => c.detail },
];
// سجل التدقيق كله: الفلترة على الخادم (المجال والفاعل والمدة والدفعة) لأن السجل أكبر من أن يُحمَّل كله، والبحث في ما حُمّل.
// cohorts: دفعات «بالدفعة» نفسها. فلتر الدفعة يعرض ما جرى على أعضائها وما فعلوه، وما جرى عليها وعلى جلساتها
function Changes({ onPerson, cohorts = [] }) {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'area', 'actor', 'days', 'cohort'], {}, { scope: 'insight-changes', url: false, defaults: { days: '7' } });
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const [moreErr, setMoreErr] = useState('');
  const query = useCallback((before) => L('admin.changes', { area: f.area || undefined, actor_type: f.actor || undefined, days: f.days ? Number(f.days) : undefined, cohort_id: f.cohort || undefined, ...(before ? { before } : {}) }), [f.area, f.actor, f.days, f.cohort]);
  useEffect(() => { let on = true; setD(null); setMoreErr(''); query().then((r) => { if (on) setD(r); }); return () => { on = false; }; }, [query, tries]);
  const more = async () => { setBusy(true); const r = await query(d.next); setBusy(false); setMoreErr(r.success ? '' : r.message || 'تعذّر الاتصال بالخادم'); if (r.success) setD({ ...r, changes: [...d.changes, ...r.changes] }); };
  const fields = useMemo(() => [
    // الثلاثة الأولى ظاهرة والباقي خلف «+ فلاتر» (FilterBar): الفاعل أقلها استعمالًا
    { key: 'area', label: 'المجالات', aria: 'المجال', get: (c) => c.area, options: Object.entries(CHANGE_AREAS) },
    { key: 'cohort', label: 'الدفعات', aria: 'الدفعة', get: () => f.cohort, options: cohorts.map((c) => [c.key, c.name]) },
    { key: 'days', label: 'المدة', all: 'كل المدة', get: () => f.days, options: [['1', 'آخر يوم'], ['7', 'آخر 7 أيام'], ['30', 'آخر 30 يومًا'], ['90', 'آخر 90 يومًا']] },
    { key: 'actor', label: 'الفاعلين', aria: 'الفاعل', all: 'كل الفاعلين', get: (c) => c.actor_type, options: Object.entries(ACTOR_AR) },
  ], [f.days, f.cohort, cohorts]);
  const all = (d?.success && d.changes) || [];
  const rows = applyFilters(all, { fields: [], text: (c) => [c.text, c.who, c.by, c.detail, c.area_ar].join(' ') }, { q: f.q });
  // تعذّر التحميل ليس «لا أحداث»: الرسالة وزرها وحدهما
  if (d && !d.success) return <LoadError message={d.message} onRetry={() => setTries((n) => n + 1)} />;
  return (
    <>
      <FilterBar scope="insight-changes" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} shown={rows.length} total={all.length} known={!!d} noun="حدث" placeholder="ابحث في ما حُمّل: بالمشارك أو الفاعل أو الحدث"
        actions={<ExportButton scope="insight-changes" meta={{ kind: 'LOG', title: 'سجل التغييرات', sheet: 'السجل', file: 'Changes' }} columns={CHANGE_COLS} all={all} filtered={rows} noun="حدث" />} />
      {!d ? <Spinner /> : !rows.length ? <Empty compact title={all.length ? 'لا أحداث لهذا البحث' : 'لا أحداث في هذه المدة'} hint="وسّع المدة أو غيّر المجال." /> : (
        <ol className="ins-log">
          {rows.map((c) => (
            <li key={c.id}>
              <time dateTime={c.at}>{dateTime(c.at)}</time>
              <span className="la-chip">{c.area_ar}</span>
              <span className="ins-log-t">{c.known ? c.text : <code dir="ltr">{c.text}</code>}{c.participant_id && <> · <button className="link" onClick={() => { openFromList(c.participant_id, { ids: rows.map((x) => x.participant_id), label: PERSON_QUEUE_AR.changes }); onPerson(c.participant_id); }}>{c.who || 'ملف المشارك'}</button></>}{c.detail && <small className="la-muted"> · {c.detail}</small>}</span>
              <small className="la-muted" dir="auto">{c.by}</small>
            </li>
          ))}
        </ol>
      )}
      <ActionError lead="تعذّر تحميل الأقدم" message={moreErr} onRetry={more} busy={busy} />
      {d?.success && d.more && !moreErr && <button className="btn-sm ghost" type="button" disabled={busy} onClick={more}>{busy ? 'جارٍ التحميل…' : 'حمّل الأقدم'}</button>}
    </>
  );
}

export default function Insight({ onPerson, onExpert, onTab }) {
  // دفعة من الرابط تفتح «بالدفعة» عليها، ولا تغيّر القسم المحفوظ للزيارة التالية
  const [focus, setFocus] = useState(() => cohortFromQuery());
  const [view, setView] = useState(() => { const t = tabFromQuery(); if (focus || t) return focus ? 'cohort' : t; try { return sessionStorage.getItem('mi_admin_insight_view') || 'org'; } catch { return 'org'; } });
  // القسم المحفوظ من زيارة سابقة يُكتب في الرابط، فالرابط يقول ما يُعرض
  useEffect(() => { if (!focus) writeTab(view); }, []); // eslint-disable-line
  const now = useRef(view);
  useEffect(() => { now.current = view; });
  const [d, setD] = useState(null);
  const load = useCallback(async () => { setD(null); setD(await L('admin.insight', {})); }, []);
  useEffect(() => { load(); }, [load]);
  // رابط دفعة أخرى والشاشة مفتوحة (زر الرجوع أو بطاقة ثانية)
  useEffect(() => {
    // الرابط هو المصدر: دفعة فيه تُفتح عليها، وغيابها (رجوع إلى #/leaders/insight أو حذفها من الرابط) يعيد كل الدفعات
    // وتبويب الرابط يُتبع كذلك. عنوان صفحة أخرى (مغادرة الشاشة) لا يُقرأ هنا
    const on = () => {
      if (parseRoute(window.location.hash).tab !== 'insight') return;
      const c = cohortFromQuery(), v = c ? 'cohort' : tabFromQuery() || now.current;
      setFocus(c); setView(v);
      if (!c) writeTab(v);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const clearFocus = () => { setFocus(null); writeTab('cohort'); };
  const tabs = useRef(null);
  const keys = (e) => {
    const i = VIEWS.findIndex(([k]) => `ins-tab-${k}` === e.target.id);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: VIEWS.length - 1 }[e.key];
    if (to == null || i < 0) return;
    e.preventDefault();
    const k = VIEWS[(to + VIEWS.length) % VIEWS.length][0];
    pick(k);
    tabs.current?.querySelector(`#ins-tab-${k}`)?.focus();
  };
  const pick = (v) => { setView(v); if (v !== 'cohort' && focus) setFocus(null); if (v !== 'cohort' || !focus) writeTab(v); try { sessionStorage.setItem('mi_admin_insight_view', v); } catch { /* اختياري */ } };
  const focused = d?.success ? focusedGroup(d.by_cohort, focus) : null;
  // البطاقات العليا للدفعة المختارة وحدها إن وُجدت، وإلا للجميع
  const t = d?.success ? (focused || d.by_org.total) : null;
  // أرقام القاموس كما ردها الخادم (metrics.js)، والمجهول نقطة
  const mv = (k) => metricValue(t?.metrics, k) ?? '·';
  // أصحاب الرقم: كلهم، أو أهل الدفعة المختارة
  const [by, who] = focused ? ['cohort', focused.key] : ['org', 'all'];
  // «المسجلون» رابط بلا فلتر: ما تُرك في قائمة المشاركين يُمحى، فلا تفتح على فلتر قديم وعدد غير هذا
  const fig = (n, href, text = n) => (Number(n) > 0 ? <a href={href} onClick={href.endsWith('?') ? () => rememberState('participants', {}) : undefined}>{text}</a> : text);
  // «بانتظار قرار إداري» مرحلتان في قائمتين: الرقم يفتح القبول، وسطره يفتح كلًّا منهما بعدده
  const waits = t ? [['approval', 'اعتماد القبول'], ['placed', 'بدء الدفعة']].filter(([k]) => t.stages?.[k] > 0) : [];
  return (
    <div className="ins">
      {(view === 'org' || view === 'cohort') && d?.success !== false && <div className="stats-grid">
        <div className="stat-card" data-metric="registered"><div className="stat-label"><MetricLabel k="registered" /></div><div className="stat-value">{fig(mv('registered'), listHref(by, who))}</div><div className="stat-sub">{t ? `${t.active_pct}% نشطون هذا الأسبوع` : ''}</div></div>
        <div className="stat-card"><div className="stat-label">ينتظرون أنفسهم</div><div className="stat-value s-new">{t ? fig(t.stuck, viewHref(by, who, 'stuck')) : '·'}</div><div className="stat-sub">لم يكملوا الملف أو القياس</div></div>
        <div className="stat-card" data-metric="awaiting_admin"><div className="stat-label"><MetricLabel k="awaiting_admin" /></div><div className="stat-value s-new">{fig(mv('awaiting_admin'), listHref(by, who, waits[0]?.[0] || 'approval'))}</div><div className="stat-sub">{waits.length > 1 ? waits.map(([k, l]) => <a key={k} href={listHref(by, who, k)}>{l} {t.stages[k]}</a>) : 'اعتماد القبول أو بدء الدفعة'}</div></div>
        <div className="stat-card"><div className="stat-label">اعتُمد مسارهم</div><div className="stat-value s-replied">{t ? `${t.approved_pct}%` : '·'}</div><div className="stat-sub">من القائمين (بلا المنسحبين)</div></div>
      </div>}
      <section className="la-card">
        <div className="la-subtabs" role="tablist" aria-label="أقسام الرؤية الشاملة" ref={tabs} onKeyDown={keys}>
          {VIEWS.map(([k, l]) => <button key={k} id={`ins-tab-${k}`} type="button" role="tab" aria-selected={view === k} aria-controls={view === k ? `ins-panel-${k}` : undefined} tabIndex={view === k ? 0 : -1} className={view === k ? 'on' : ''} onClick={() => pick(k)}>{l}</button>)}
        </div>
        <div role="tabpanel" id={`ins-panel-${view}`} aria-labelledby={`ins-tab-${view}`}>
        {view === 'changes' ? <Changes onPerson={onPerson} cohorts={changeCohorts(d)} />
          : !d ? <Spinner />
            : !d.success ? <LoadError message={d.message} onRetry={load} />
              : view === 'org' ? <Pipeline data={d.by_org} group="org" noun="الجهة" />
                : view === 'cohort' ? (
                  <>
                    {focus && (
                      <div className="la-row between ins-focus" role="status">
                        <p>{focused ? <>الدفعة: <b>{focused.name}</b>{focused.org ? ` · ${focused.org}` : ''}</> : 'لا مشاركين في هذه الدفعة بعد، أو لم تعد موجودة.'}</p>
                        <button type="button" className="btn-sm ghost" onClick={clearFocus}>كل الدفعات</button>
                      </div>
                    )}
                    {(!focus || focused) && <Pipeline data={d.by_cohort} group="cohort" noun="الدفعة" only={focused ? focus : null} />}
                  </>
                )
                  : <Load experts={d.experts} onExpert={onExpert} />}
        </div>
      </section>
      {/* التحليل العام خرج إلى قسمه في «الأثر» (المرحلة 6): هنا التعثر ومصفوفة المراحل وحدها، ورابط لمن اعتاد إيجاده هنا */}
      <p className="la-row ins-moved" data-testid="analytics-moved">
        <button type="button" className="btn-sm ghost" onClick={() => onTab?.('analytics')}>{ADMIN_NAV_AR.analyticsOpen}</button>
      </p>
    </div>
  );
}
