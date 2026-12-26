// ════════════════════════════════════════════════════════════════
// مصفوفة التأثير داخل لوحة الإدارة: نظرة عامة، والتسجيلات، والتقارير، والمحتوى، والإحصاءات
// ════════════════════════════════════════════════════════════════
// الخادم نفسه (admin-api: list-regs وunlock-reg) والجلسة نفسها، والعمليات من مصدرها
// الواحد (src/lib/procs.js) وتحليل الحجوزات من src/lib/analysis.js، فلا نسخة ثانية لأي منطق.
import { PageHeader } from '../PageHeader.jsx';
import { ImpactMatrixSymbol } from '../../../shared/brand/ImpactMatrixMark.jsx';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call } from '../api.js';
import { date } from '../dates.js';
import { Empty, LoadError, NoMatch, Spinner, useUI } from '../ui.jsx';
import { Icon } from '../icons.jsx';
import { apptsAr, attention, attentionSummary, booked, counted, excludedLine, IDLE_DAYS, isTest, testCount, idleSince, idleTone, MATRIX_PRESETS, regHref, regsHref, regTracks, rememberIdle, SITE_TEXT_AR, trackCounts } from '../matrix.js';
import { navigate, readQuery, writeQuery } from '../route.js';
import { useLeaveGuard } from '../leave-guard.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, presetCounts, sortRows } from '../filters.js';
import { buildProcs, PROC_COUNT } from '../../../src/lib/procs.js';
import { analyzeBookings } from '../../../src/lib/analysis.js';
import { publicRead } from '../../../src/lib/api.js';
import { TRACKS } from '../../../src/config/constants.js';
import { DEMO_KEY } from '../../../src/hooks/useDemographics.js';

// تبويب «الإحصاءات» دُمج في النظرة العامة (كان يكرر توزيع المسارات حرفيًا)، ورابطه القديم يفتح النظرة العامة
const TABS = [['overview', 'نظرة عامة'], ['regs', 'التسجيلات'], ['reports', 'التقارير'], ['content', 'المحتوى']];
const fmt = (d) => date(d) || '·';
const confirmedOf = (r) => Object.values(r.confirmed || {}).filter(Boolean).length;
const people = (r) => (r[DEMO_KEY] || []).filter((x) => x.name?.trim());
const statusOf = (r) => (r.reopenRequested ? 'reopen' : r.submitted ? 'submitted' : booked(r) ? 'progress' : 'new');
const STATUS_AR = { reopen: ['يطلب إعادة الفتح', 'bad'], submitted: ['خطة مكتملة', 'ok'], progress: ['قيد التخطيط', 'warn'], new: ['لم يبدأ', ''] };

const PRESETS = [...MATRIX_PRESETS, { key: 'nodemo', label: 'بلا تحليل الشبكة', test: (r) => !people(r).length }];

function useMatrix() {
  const [regs, setRegs] = useState(null);
  const [details, setDetails] = useState({});
  const [error, setError] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const load = useCallback(async () => {
    setError('');
    const r = await call('list-regs');
    if (!r.success) { setRegs([]); setError(r.message); return; }
    rememberIdle(r.registrations || []);
    setRegs((r.registrations || []).sort((a, b) => new Date(b.registeredAt) - new Date(a.registeredAt)));
  }, []);
  // فشل نصوص العمليات يُعلن ولا يُبتلع: تبقى العمليات بأسمائها من المصدر، ويظهر الخطأ مع إعادة المحاولة
  const loadDetails = useCallback(() => { setDetailsError(''); return publicRead('process_details?select=*').then((rows) => setDetails(Object.fromEntries((rows || []).map((x) => [x.process_key, x])))).catch(() => setDetailsError('تعذّر تحميل نصوص العمليات وتبعياتها، فالتحليل والمحتوى قد يكونان ناقصين.')); }, []);
  useEffect(() => { load(); loadDetails(); }, [load, loadDetails]);
  const procs = useMemo(() => buildProcs(details), [details]);
  return { regs, procs, error, detailsError, load, loadDetails };
}

// بطاقة رابط إلى التسجيلات مرشحة: لا تغيّر أي بيانات، والصفر خافت
function StatLink({ href, label, value, sub, tone = '' }) {
  return (
    <a className={`stat-card mx-stat${value ? '' : ' is-zero'}`} href={href}>
      <span className="stat-label">{label}</span><span className={`stat-value ${value ? tone : ''}`}>{value}</span><span className="stat-sub">{sub}</span>
    </a>
  );
}

const IDLE_ICON = { bad: 'alert', warn: 'clock' };
function IdleRow({ r, days }) {
  const tone = idleTone(days);
  return (
    <li className="mx-att-row">
      <a className="mx-att-name" href={regHref(r.id)}>{r.name}</a>
      <span className="mx-att-prog"><span className="mx-prog" aria-hidden="true"><i style={{ width: `${Math.round((booked(r) / PROC_COUNT) * 100)}%` }} /></span> <span className="mx-num">{booked(r)} من {PROC_COUNT}</span></span>
      <span className={`mx-num mx-idle${tone ? ` tag tag-${tone}` : ''}`}>{tone && <Icon name={IDLE_ICON[tone]} size={13} />}{idleSince(days)}{tone === 'bad' ? ' (طويل جدًا)' : tone === 'warn' ? ' (طويل)' : ''}</span>
    </li>
  );
}

const MAX_IDLE = 8;
function Overview({ regs: all, procs }) {
  // الإحصاءات والقسم بقاعدة العد: حساب الاختبار خارجها، ويبقى في التسجيلات بشارة
  const regs = counted(all);
  const tests = testCount(all);
  const done = regs.filter((r) => r.submitted).length;
  const att = attention(regs);
  const shownIdle = att.idle.slice(0, MAX_IDLE);
  const keep = new Set(shownIdle.map((x) => x.r.id));
  const groups = [['لم تبدأ', att.notStarted.filter((x) => keep.has(x.r.id)), att.notStarted.length], ['توقفت في المنتصف', att.midway.filter((x) => keep.has(x.r.id)), att.midway.length]];
  const rest = att.idle.length - shownIdle.length;
  return (
    <>
      <div className="stats-grid">
        <StatLink href={regsHref({ view: 'real' })} label="الجهات المسجلة" value={regs.length} sub="في مصفوفة التأثير" />
        <StatLink href={regsHref({ view: 'submitted' })} label="خطط مكتملة" value={done} tone="s-replied" sub={`${regs.length ? Math.round((done / regs.length) * 100) : 0}% من المسجلين`} />
        <StatLink href={regsHref({ view: 'reopen' })} label="تطلب إعادة الفتح" value={att.reopen.length} tone="s-new" sub="بانتظار قرارك" />
        <StatLink href={regsHref({ view: 'idle' })} label="متوقفة" value={att.idle.length} sub={`لم تُقدَّم ولم تُعدَّل منذ ${IDLE_DAYS} يومًا`} />
      </div>
      {tests > 0 && <p className="la-muted small mx-tests">{excludedLine(tests)}. <a className="la-link" href={regsHref({ view: 'test' })}>اعرضها</a></p>}
      <section className="la-card mx-att" aria-labelledby="mx-att-h">
        <h3 id="mx-att-h">متوقفون وطلبات إعادة فتح</h3>
        <p className={att.reopen.length || att.idle.length ? 'mx-att-sum' : 'la-muted'}>{attentionSummary(att, regs.length)}</p>
        {att.reopen.length > 0 && <>
          <h4 className="mx-att-g">بانتظار قرارك <span className="la-muted">({att.reopen.length})</span></h4>
          <ul className="mx-att-list">{att.reopen.map(({ r }) => (
            <li key={r.id} className="mx-att-row"><a className="mx-att-name" href={regHref(r.id)}>{r.name}</a><span>طلب إعادة فتح خطته المكتملة</span></li>
          ))}</ul>
        </>}
        {att.idle.length > 0 && <h4 className="mx-att-g">متوقفون <span className="la-muted">({att.idle.length})</span></h4>}
        {groups.map(([label, list, n]) => list.length > 0 && (
          <div key={label}>
            <h5 className="mx-att-sub">{label} <span className="la-muted">({n})</span></h5>
            <ul className="mx-att-list">{list.map(({ r, days }) => <IdleRow key={r.id} r={r} days={days} />)}</ul>
          </div>
        ))}
        {rest > 0 && <a className="la-link mx-att-more" href={regsHref({ view: 'idle' })}>و{rest === 1 ? ' واحدة' : ` ${rest}`} أخرى، عرض الكل</a>}
      </section>
      <Stats regs={regs} procs={procs} />
    </>
  );
}

const REG_SORTS = { name: (r) => r.name, booked: (r) => booked(r), confirmed: (r) => confirmedOf(r), network: (r) => people(r).length, joined: (r) => r.registeredAt, status: (r) => STATUS_AR[statusOf(r)][0] };
const REG_COLS = [
  { key: 'name', label: 'الاسم', width: 26, get: (r) => r.name }, { key: 'email', label: 'البريد', width: 30, get: (r) => r.email, sensitive: true }, { key: 'phone', label: 'الجوال', width: 16, get: (r) => r.phone, sensitive: true },
  { key: 'booked', label: 'بموعد', width: 10, get: (r) => booked(r) }, { key: 'confirmed', label: 'مؤكدة', width: 10, get: (r) => confirmedOf(r) }, { key: 'network', label: 'الشبكة', width: 10, get: (r) => people(r).length },
  { key: 'status', label: 'الحالة', width: 18, get: (r) => STATUS_AR[statusOf(r)][0] }, { key: 'joined', label: 'التسجيل', width: 16, get: (r) => fmt(r.registeredAt) },
  { key: 'submitted', label: 'التقديم', width: 16, get: (r) => (r.submittedAt ? fmt(r.submittedAt) : '') },
];

// القسم الداخلي في العنوان (‎?part=‎)، فالتحديث والرابط المنسوخ يفتحانه. الأول بلا سؤال
function usePart(keys) {
  const [part, setPart] = useState(() => { const p = new URLSearchParams(readQuery()).get('part'); return keys.includes(p) ? p : keys[0]; });
  return [part, (k) => { setPart(k); writeQuery(k === keys[0] ? '' : `part=${k}`); }];
}

// التسجيل المفتوح شاشة وحده، فلا تكتب فلاتر القائمة فوق سؤاله في العنوان. والقائمة تستعيد فلاترها من scope
function Registrations({ id, ...p }) {
  if (id == null) return <RegList {...p} />;
  const reg = p.regs.find((r) => String(r.id) === String(id));
  if (reg) return <RegDetail key={reg.id} r={reg} procs={p.procs} canWrite={p.canWrite} onBack={() => p.onOpen(null)} reload={p.reload} />;
  return <Empty title="هذا التسجيل غير موجود" hint="قد يكون الرابط قديمًا أو حُذف التسجيل."><button type="button" className="btn-sm ghost" onClick={() => p.onOpen(null)}>→ كل التسجيلات</button></Empty>;
}

function RegList({ regs, procs, onOpen }) {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'view', 'track', 'joined', 'sort'], {}, { scope: 'matrix' });
  const fields = useMemo(() => [
    { key: 'track', label: 'المسار', all: 'كل المسارات', options: TRACKS.map((tr) => [tr.id, tr.nameAr]), get: (r) => regTracks(r, procs) },
    { key: 'joined', label: 'التسجيل', all: 'أي تاريخ تسجيل', type: 'period', get: (r) => r.registeredAt },
  ], [procs]);
  const rows = useMemo(() => sortRows(applyFilters(regs, { fields, presets: PRESETS, text: (r) => [r.name, r.email, r.phone, r.org].join(' ') }, f), REG_SORTS, f.sort), [regs, f, fields]);
  const counts = useMemo(() => presetCounts(regs, PRESETS), [regs]);
  return (
    <section className="la-card">
      <FilterBar scope="matrix" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} presets={PRESETS} counts={counts}
        shown={rows.length} total={regs.length} noun="تسجيل" placeholder="ابحث بالاسم أو البريد أو الجوال"
        actions={<ExportButton scope="matrix" meta={{ kind: 'MTX', title: 'تسجيلات مصفوفة التأثير', sheet: 'التسجيلات', file: 'Impact-Matrix' }} columns={REG_COLS} all={regs} filtered={rows} noun="تسجيل" />} />
      <div className="table-wrap"><table className="data-table la-cards mx-table">
        <thead><tr><SortTh k="name" state={f} set={setF}>المسجّل</SortTh><SortTh k="booked" state={f} set={setF}>الإنجاز</SortTh><SortTh k="confirmed" state={f} set={setF}>التأكيد</SortTh><SortTh k="network" state={f} set={setF}>الشبكة</SortTh><SortTh k="joined" state={f} set={setF}>التسجيل</SortTh><SortTh k="status" state={f} set={setF}>الحالة</SortTh></tr></thead>
        <tbody>{rows.length ? rows.map((r) => {
          const [l, t] = STATUS_AR[statusOf(r)];
          const pct = Math.round((booked(r) / PROC_COUNT) * 100);
          return (
            <tr key={r.id} className="la-click" onClick={() => onOpen(r.id)}>
              <td data-label="المسجّل"><a className="mx-row-link" href={regHref(r.id)} onClick={(e) => e.stopPropagation()}><b>{r.name}</b></a>{isTest(r) && <> <TestChip /></>}</td>
              <td data-label="الإنجاز"><span className="mx-prog"><i style={{ width: `${pct}%` }} /></span> {booked(r)}/{PROC_COUNT}</td>
              <td data-label="التأكيد">{confirmedOf(r)}</td>
              <td data-label="الشبكة">{people(r).length || <span className="la-muted">·</span>}</td>
              <td data-label="التسجيل">{fmt(r.registeredAt)}</td>
              <td data-label="الحالة"><span className={`la-chip ${t}`}>{l}</span></td>
            </tr>
          );
        }) : <tr><td colSpan={6}>{regs.length ? <NoMatch what="تسجيلات" /> : <Empty compact title="لا تسجيلات بعد" hint="يظهر هنا كل من يسجّل في مصفوفة التأثير بمواعيده وشبكته." />}</td></tr>}</tbody>
      </table></div>
    </section>
  );
}

const TestChip = () => <span className="la-chip s-muted mx-test-chip">اختبار<span className="sr-only">: حساب اختبار، خارج الإحصاءات و«متوقفون وطلبات إعادة فتح»</span></span>;

const REG_PARTS = [['schedule', 'المواعيد'], ['analysis', 'التحليل'], ['network', 'الشبكة']];
const planOf = (r) => ({ dates: { ...(r.dates || {}) }, confirmed: { ...(r.confirmed || {}) } });
function RegDetail({ r, procs, canWrite, onBack, reload }) {
  const { toast, confirm } = useUI();
  const [tab, setTab] = usePart(REG_PARTS.map(([k]) => k));
  // المحفوظ للمقارنة: يتقدم مع الحفظ الناجح. وإعادة تحميل بعد قرار آخر (رفض، علامة اختبار) لا تمحو موعدًا لم يُحفظ
  const [kept, setKept] = useState(() => planOf(r));
  const [dates, setDates] = useState(kept.dates);
  const [conf, setConf] = useState(kept.confirmed);
  const [busy, setBusy] = useState(false);
  const reset = (p) => { setDates({ ...p.dates }); setConf({ ...p.confirmed }); };
  const dirty = JSON.stringify([dates, conf]) !== JSON.stringify([kept.dates, kept.confirmed]);
  const server = JSON.stringify(planOf(r));
  const seen = useRef(server);
  useEffect(() => { if (seen.current === server) return; seen.current = server; const p = JSON.parse(server); setKept(p); if (!dirty) reset(p); }, [server]); // eslint-disable-line
  useLeaveGuard(dirty, confirm, 'في المواعيد');
  const a = analyzeBookings(procs, r.dates || {}, r.confirmed || {});
  const save = async (fields, ok) => {
    setBusy(true);
    const res = await call('update-reg', { id: r.id, fields });
    setBusy(false);
    toast(res.success ? ok : res.message, !res.success && 'error');
    if (res.success) reload();
    return res.success;
  };
  const saveDates = async () => { const p = { dates, confirmed: conf }; if (await save(p, 'حُفظت المواعيد')) setKept(p); };
  const refuse = async () => {
    if (await confirm(`رفض طلب ${r.name} إعادة الفتح؟`, { ok: 'رفض الطلب', lines: ['تبقى الخطة مكتملة، ولا تُعدَّل حتى تُفتح من هنا.'] })) save({ reopenRequested: false }, 'رُفض طلب إعادة الفتح، وبقيت الخطة مكتملة');
  };
  const unlock = async () => {
    if (!(await confirm(`فتح خطة ${r.name} للتعديل؟ تعود إلى «قيد التخطيط» حتى يقدّمها من جديد.`, { ok: 'افتح الخطة' }))) return;
    const res = await call('unlock-reg', { id: r.id });
    toast(res.success ? 'فُتحت الخطة للتعديل' : res.message, !res.success && 'error');
    if (res.success) reload();
  };
  const [l, t] = STATUS_AR[statusOf(r)];
  return (
    <div className="ex-profile">
      <button className="la-link" onClick={onBack}>→ كل التسجيلات</button>
      <section className="la-card ex-head">
        <div><h3>{r.name}</h3><p className="la-muted" dir="ltr">{[r.email, r.phone].filter(Boolean).join(' · ')}</p>
          <small className="la-muted">سُجّل {fmt(r.registeredAt)}{r.submittedAt ? ` · قُدّمت ${fmt(r.submittedAt)}` : ''}</small></div>
        <div className="ex-side"><span className={`la-chip ${t}`}>{l}</span>{isTest(r) && <TestChip />}
          {canWrite && <div className="la-row">
            {r.submitted && <button className="btn-sm primary" disabled={busy} onClick={unlock}>{r.reopenRequested ? 'اقبل إعادة الفتح' : 'افتح للتعديل'}</button>}
            {r.reopenRequested && <button className="btn-sm ghost" disabled={busy} onClick={refuse}>ارفض الطلب</button>}
            {!r.submitted && <button className="btn-sm ghost" disabled={busy} onClick={async () => { if (await confirm(`اعتماد خطة ${r.name} مكتملة نيابة عنه؟`, { ok: 'اعتمد الخطة' })) save({ submitted: true, submittedAt: new Date().toISOString() }, 'اعتُمدت الخطة مكتملة'); }}>اعتمدها مكتملة</button>}
            <button className="btn-sm ghost" disabled={busy} aria-pressed={isTest(r)}
              onClick={async () => { if (!isTest(r) && !(await confirm(`جعل ${r.name} حساب اختبار؟ يُستبعد من الإحصاءات و«متوقفون وطلبات إعادة فتح»، ويبقى في القوائم بشارة. لا يُحذف شيء.`, { ok: 'اجعله اختبارًا' }))) return; save({ is_test: !isTest(r) }, isTest(r) ? 'عاد محسوبًا في الإحصاءات' : 'صار حساب اختبار، خارج الإحصاءات'); }}>{isTest(r) ? 'إلغاء علامة الاختبار' : 'اجعله حساب اختبار'}</button>
          </div>}
        </div>
      </section>
      <div className="ex-kpis">
        <span><b>{booked(r)}/{PROC_COUNT}</b>عملية بموعد</span>
        <span><b>{confirmedOf(r)}</b>مؤكدة</span>
        <span><b>{a ? a.trackCoverage.covered : 0}/{TRACKS.length}</b>مسارات مغطاة</span>
        <span><b>{a ? a.pattern.nameAr : '·'}</b>نمط التخطيط</span>
        <span><b>{people(r).length}</b>شخص في الشبكة</span>
      </div>
      <nav className="flt-presets la-row" aria-label="أقسام التسجيل">
        {REG_PARTS.map(([k, v]) => <button key={k} className={`flt-preset${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{v}</button>)}
      </nav>
      <section className="la-card">
        {tab === 'schedule' && <>
          {canWrite && <p className="la-muted">عدّل الموعد أو التأكيد لأي عملية ثم احفظ. حذف الموعد يُسقط تأكيده.</p>}
          <div className="table-wrap"><table className="data-table mx-sch">
            <thead><tr><th>#</th><th>العملية</th><th>المسار</th><th>الموعد</th><th>مؤكد</th></tr></thead>
            <tbody>{procs.map((p, j) => (
              <tr key={p.key}><td>{j + 1}</td><td><b>{p.nameAr}</b></td><td className="mx-tk" style={{ '--mx-tk': p.trackColor }}>{p.trackNameAr}</td>
                <td>{canWrite
                  ? <input type="date" className="mx-date" aria-label={`موعد ${p.nameAr}`} value={(dates[p.key] || '').slice(0, 10)}
                      onChange={(e) => { const v = e.target.value; setDates((d) => { const n = { ...d }; if (v) n[p.key] = v; else { delete n[p.key]; } return n; }); if (!v) setConf((c) => { const n = { ...c }; delete n[p.key]; return n; }); }} />
                  : dates[p.key] ? fmt(dates[p.key]) : <span className="la-muted">·</span>}</td>
                <td>{canWrite
                  ? <input type="checkbox" aria-label={`تأكيد ${p.nameAr}`} disabled={!dates[p.key]} checked={!!conf[p.key]} onChange={(e) => setConf((c) => { const n = { ...c }; if (e.target.checked) n[p.key] = true; else delete n[p.key]; return n; })} />
                  : conf[p.key] ? <span className="la-chip ok">مؤكد</span> : <span className="la-muted">·</span>}</td></tr>
            ))}</tbody>
          </table></div>
          {canWrite && <div className={`la-row mx-save${dirty ? ' is-dirty' : ''}`}>
            <button className="btn-sm primary" disabled={!dirty || busy} onClick={saveDates}>{busy ? 'لحظة…' : 'احفظ المواعيد'}</button>
            {dirty && <button className="btn-sm ghost" onClick={() => reset(kept)}>تراجع</button>}
            {dirty && <small className="la-muted">تعديلات لم تُحفظ</small>}
          </div>}
        </>}
        {tab === 'analysis' && (!a ? <p className="la-muted">يظهر التحليل بعد ثلاثة مواعيد على الأقل.</p> : <>
          <p><b>{a.pattern.nameAr}</b> · الجاهزية: {a.readinessAr}</p>
          {a.depGaps.length > 0 && <div className="la-err">تبعيات مفقودة: {a.depGaps.map((g) => `${g.process} يحتاج ${g.missing}`).join('، ')}</div>}
          {a.recommendations.length > 0 && <ul className="la-reqs">{a.recommendations.map((x, i) => <li key={i}><span>{typeof x === 'string' ? x : x.text}</span></li>)}</ul>}
        </>)}
        {tab === 'network' && (!people(r).length ? <p className="la-muted">لم يكمل تحليل الشبكة بعد.</p> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>الشخص</th><th>الدور</th><th>معرفي</th><th>مجتمعي</th><th>مالي</th><th>اقتصادي</th><th>سيادي</th></tr></thead>
            <tbody>{people(r).map((x, i) => (
              <tr key={i}><td><b>{x.name}</b></td><td>{x.role || x.relation || '·'}</td>
                {['knowledge', 'social', 'financial', 'economic', 'sovereign'].map((k) => <td key={k}>{x.power?.[k] ?? x[k] ?? '·'}</td>)}</tr>
            ))}</tbody>
          </table></div>
        ))}
      </section>
    </div>
  );
}

function Reports({ regs, procs, onOpen }) {
  const list = regs.map((r) => ({ r, a: analyzeBookings(procs, r.dates || {}, r.confirmed || {}) }));
  return (
    <section className="la-card">
      <h3>تقارير الجهات</h3>
      <p className="la-muted">نمط تخطيط كل جهة وجاهزيتها وتغطيتها للمسارات، من تحليل حجوزاتها. يظهر لمن حدد ثلاثة مواعيد فأكثر.</p>
      <div className="table-wrap"><table className="data-table la-cards">
        <thead><tr><th>الجهة</th><th>النمط</th><th>المسارات</th><th>الجاهزية</th><th>تبعيات مفقودة</th></tr></thead>
        <tbody>{list.map(({ r, a }) => (
          <tr key={r.id} className="la-click" onClick={() => onOpen(r.id)}>
            <td data-label="الجهة"><b>{r.name}</b></td>
            <td data-label="النمط">{a ? a.pattern.nameAr : <span className="la-muted">أقل من 3 مواعيد</span>}</td>
            <td data-label="المسارات">{a ? `${a.trackCoverage.covered}/${TRACKS.length}` : '·'}</td>
            <td data-label="الجاهزية">{a ? a.readinessAr : '·'}</td>
            <td data-label="تبعيات مفقودة">{a ? a.depGaps.length : '·'}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}

// محتوى العمليات ونصوص الموقع: تحرير كامل، ويُحفظ في الخادم نفسه (save-process وsave-content)
// التبعيات مربعات اختيار مجمعة بالمسار: النقرة تضيف أو تزيل واحدة ولا تمس غيرها. المختار عند الفتح أول مجموعته، ولا يقفز صف تحت المؤشر
function DepPick({ label, hint, value, onChange, others }) {
  const [first] = useState(() => new Set(value));
  const flip = (k, on) => { const s = new Set(value); if (on) s.add(k); else s.delete(k); onChange([...others.filter((x) => s.has(x.key)).map((x) => x.key), ...[...s].filter((k2) => !others.some((x) => x.key === k2))]); };
  const names = others.filter((x) => value.includes(x.key)).map((x) => x.nameAr);
  return (
    <fieldset className="of-field mx-deps">
      <legend className="of-label">{label}</legend>
      {hint && <small className="la-muted">{hint}</small>}
      <small className="la-muted" role="status">{names.length ? `المختار: ${names.join('، ')}` : 'لا شيء مختار'}</small>
      {TRACKS.map((tr) => {
        const list = others.filter((x) => x.trackId === tr.id);
        return list.length > 0 && (
          <div key={tr.id} role="group" aria-label={tr.nameAr}>
            <b>{tr.nameAr}</b>
            {[...list.filter((x) => first.has(x.key)), ...list.filter((x) => !first.has(x.key))].map((x) => (
              <label key={x.key}><input type="checkbox" checked={value.includes(x.key)} onChange={(e) => flip(x.key, e.target.checked)} /> <span>{x.nameAr}</span></label>
            ))}
          </div>
        );
      })}
    </fieldset>
  );
}

// يبلّغ «المحتوى» أن هنا تعديلًا لم يُحفظ، فيسأل قبل تبديل القسم أو العملية وقبل مغادرة الصفحة
function useReportDirty(dirty, onDirty) {
  useEffect(() => { onDirty?.(dirty); return () => onDirty?.(false); }, [dirty]); // eslint-disable-line
}

function ProcessEditor({ p, procs, canWrite, onSaved, onDirty }) {
  const { toast } = useUI();
  const init = () => ({ insight: p.insight, why_it_matters: p.whyItMatters, description: p.fullDesc, duration: p.duration, outputs: (p.outputs || []).join('\n'), feeds: p.feeds || [], fed_by: p.fedBy || [] });
  const [v, setV] = useState(init);
  const [kept, setKept] = useState(v);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(kept);
  // ما كُتب بعد الحفظ وقبل وصول النص الجديد يبقى
  const server = JSON.stringify(init());
  const seen = useRef(server);
  useEffect(() => { if (seen.current === server) return; seen.current = server; const next = JSON.parse(server); setKept(next); if (!dirty) setV(next); }, [server]); // eslint-disable-line
  useReportDirty(dirty, onDirty);
  const others = procs.filter((x) => x.key !== p.key);
  const save = async () => {
    setBusy(true);
    const r = await call('save-process', { process_key: p.key, updates: { ...v, outputs: v.outputs.split('\n') } });
    setBusy(false);
    toast(r.success ? `حُفظت «${p.nameAr}»` : r.message, !r.success && 'error');
    if (r.success) { setKept(v); onSaved(); }
  };
  return (
    <fieldset className="mx-edit" disabled={!canWrite || busy}>
      {[['insight', 'البصيرة المنهجية', 2], ['why_it_matters', 'لماذا يهم', 2], ['description', 'الوصف التفصيلي', 4]].map(([k, l, rows]) => (
        <label key={k} className="of-field"><span className="of-label">{l}</span><textarea rows={rows} value={v[k] || ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
      ))}
      <div className="ex-grid">
        <label className="of-field"><span className="of-label">المدة</span><input value={v.duration || ''} onChange={(e) => setV({ ...v, duration: e.target.value })} /></label>
        <label className="of-field"><span className="of-label">المخرجات (سطر لكل مخرج)</span><textarea rows={3} value={v.outputs} onChange={(e) => setV({ ...v, outputs: e.target.value })} /></label>
        <DepPick label="تغذّي" value={v.feeds} onChange={(x) => setV({ ...v, feeds: x })} others={others} />
        <DepPick label="تتغذّى من" hint="يدخل في تحليل «التبعيات المفقودة»" value={v.fed_by} onChange={(x) => setV({ ...v, fed_by: x })} others={others} />
      </div>
      {canWrite && <div className="la-row mx-save"><button type="button" className="btn-sm primary" disabled={!dirty || busy} onClick={save}>{busy ? 'لحظة…' : 'احفظ العملية'}</button>
        {dirty && <button type="button" className="btn-sm ghost" onClick={() => setV(kept)}>تراجع</button>}</div>}
    </fieldset>
  );
}

// حفظ نص واحد يُسقط تعديله وحده ويعيد التحميل، فلا يمسح ما لم يُحفظ بعد من تعديلات النصوص الأخرى
export function SiteText({ canWrite, onDirty }) {
  const { toast } = useUI();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState({});
  const [q, setQ] = useState('');
  const load = useCallback(() => publicRead('app_content?select=key,value&order=key').then((r) => { setRows(r || []); }).catch(() => setRows((x) => x || [])), []);
  useEffect(() => { load(); }, [load]);
  const changed = (x) => x.key in edit && edit[x.key] !== String(x.value ?? '');
  useReportDirty((rows || []).some(changed), onDirty);
  if (!rows) return <Spinner />;
  const save = async (key) => {
    const value = edit[key];
    const r = await call('save-content', { key, value });
    toast(r.success ? 'حُفظ النص، ويظهر فورًا في المصفوفة' : r.message, !r.success && 'error');
    if (!r.success) return;
    setRows((rs) => rs.map((x) => (x.key === key ? { ...x, value } : x)));
    // ما كُتب في الخانة نفسها أثناء الحفظ يبقى تعديلًا لم يُحفظ
    setEdit((e) => { if (e[key] !== value) return e; const n = { ...e }; delete n[key]; return n; });
    load();
  };
  const shown = rows.filter((x) => !q || `${x.key} ${(SITE_TEXT_AR[x.key] || []).join(' ')} ${x.value}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <input className="search-input mx-q" type="search" placeholder="ابحث في النصوص" aria-label="بحث في نصوص الموقع" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mx-texts">{shown.map((x) => {
        const v = edit[x.key] ?? String(x.value ?? '');
        const dirty = changed(x);
        const name = SITE_TEXT_AR[x.key];
        return (
          <div key={x.key} className="mx-text">
            {name ? <div title={x.key}><b>{name[0]}</b><small className="la-muted">{name[1]}</small></div> : <code dir="ltr">{x.key}</code>}
            <textarea rows={v.length > 70 ? 3 : 1} value={v} disabled={!canWrite} aria-label={name ? name[0] : x.key} onChange={(e) => setEdit({ ...edit, [x.key]: e.target.value })} />
            {dirty && <div className="la-row"><button className="btn-sm primary" onClick={() => save(x.key)}>احفظ</button><button className="btn-sm ghost" onClick={() => { const n = { ...edit }; delete n[x.key]; setEdit(n); }}>تراجع</button></div>}
          </div>
        );
      })}</div>
    </>
  );
}

function Content({ procs, canWrite, reloadDetails }) {
  const { confirm } = useUI();
  const [open, setOpen] = useState(null);
  const [part, setPart] = usePart(['processes', 'texts']);
  const dirty = useRef(false);
  const onDirty = useCallback((x) => { dirty.current = x; }, []);
  const leave = useLeaveGuard(() => dirty.current, confirm, 'في المحتوى');
  const toPart = async (k) => { if (k !== part && await leave()) setPart(k); };
  const toggle = async (k) => { if (await leave()) setOpen(open === k ? null : k); };
  return (
    <section className="la-card">
      <div className="la-row between"><h3>المحتوى</h3>
        <nav className="flt-presets la-row">{[['processes', `العمليات (${procs.length})`], ['texts', 'نصوص الموقع']].map(([k, l]) => <button key={k} className={`flt-preset${part === k ? ' on' : ''}`} onClick={() => toPart(k)}>{l}</button>)}</nav></div>
      <p className="la-muted">{part === 'processes' ? 'نصوص كل عملية وتبعياتها كما تظهر للجهات في المصفوفة. التعديل يظهر لهم فور الحفظ.' : 'عناوين الموقع وأزراره ورسائله. التعديل يظهر فور الحفظ.'}</p>
      {part === 'texts' ? <SiteText canWrite={canWrite} onDirty={onDirty} /> : (
        <ul className="la-reqs">{procs.map((p) => (
          <li key={p.key} style={{ display: 'block' }}>
            <button className="la-link" aria-expanded={open === p.key} onClick={() => toggle(p.key)} style={{ color: p.trackColor }}>{p.trackNameAr} · {p.nameAr}{!p.insight && !p.fullDesc ? ' (بلا نص)' : ''}</button>
            {open === p.key && <ProcessEditor p={p} procs={procs} canWrite={canWrite} onSaved={reloadDetails} onDirty={onDirty} />}
          </li>
        ))}</ul>
      )}
    </section>
  );
}

// المقياس على السعة (عمليات المسار × عدد الجهات) لا على أكبر قيمة، والضغط يفتح التسجيلات مرشحة بالمسار
function Stats({ regs, procs }) {
  const rows = trackCounts(regs, procs, TRACKS);
  const any = rows.some((x) => x.count > 0);
  return (
    <section className="la-card">
      <h3>توزيع المسارات</h3>
      {!any ? <p className="la-muted">لم تحدد أي جهة موعدًا بعد، فلا توزيع للمسارات.</p> : (
        <div className="la-funnel mx-tracks">{rows.map(({ track: tr, count, pct }) => (
          <a key={tr.id} className="la-fn mx-track" href={regsHref({ track: tr.id })} aria-label={`${tr.nameAr}: ${apptsAr(count)}، ${pct}% من الممكن. اعرض الجهات`}>
            <span className="la-fn-l" style={{ color: tr.color }}>{tr.nameAr}</span>
            <span className="la-fn-bar mx-track-bar"><i style={{ width: `${pct}%`, background: tr.color }} /></span>
            <span className="mx-num mx-track-v">{count} · {pct}% من الممكن</span>
          </a>
        ))}</div>
      )}
    </section>
  );
}

export default function Matrix({ canWrite, tab, id }) {
  const { regs, procs, error, detailsError, load, loadDetails } = useMatrix();
  // روابط الأقسام القديمة (مثل #/matrix/stats) تعود إلى نظرة عامة بهذا الفحص وحده
  const t = TABS.some(([k]) => k === tab) ? tab : 'overview';
  const go = (k, rid = null) => navigate({ ctx: 'matrix', tab: k, id: rid });
  return (
    <div className="dash-body calm">
      <PageHeader eyebrow="المنتج الثاني" title="مصفوفة التأثير" mark={<ImpactMatrixSymbol />} domain="matrix.sunkvalue.com" desc={<><bdi dir="ltr">matrix.sunkvalue.com</bdi> · التسجيلات وخطط الجهات وتقاريرها</>}
        status={!canWrite ? 'عرض فقط' : null} />
      <nav className="la-tabs" aria-label="أقسام المصفوفة">
        {TABS.map(([k, l]) => <button key={k} className={t === k ? 'on' : ''} aria-current={t === k ? 'page' : undefined} onClick={() => go(k)}>{l}</button>)}
      </nav>
      <div className="la-body">
        {detailsError && <LoadError message={detailsError} onRetry={loadDetails} />}
        {!regs ? <Spinner /> : error ? <LoadError message={error} onRetry={load} />
          : t === 'overview' ? <Overview regs={regs} procs={procs} />
          : t === 'regs' ? <Registrations regs={regs} procs={procs} canWrite={canWrite} id={id} onOpen={(rid) => go('regs', rid)} reload={load} />
          : t === 'reports' ? <Reports regs={regs} procs={procs} onOpen={(rid) => go('regs', rid)} />
          : t === 'content' ? <Content procs={procs} canWrite={canWrite} reloadDetails={loadDetails} />
          : null}
      </div>
    </div>
  );
}
