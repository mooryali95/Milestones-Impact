// ════════════════════════════════════════════════════════════════
// تقدم الدفعات: صف لكل عضو في الدفعة بمقاييس الرحلة والبطاقة والوثيقة والجاهزية والاكتمال
// ════════════════════════════════════════════════════════════════
// لا حساب هنا: الصفوف والتصفية والترتيب والصفحات من admin.progress-table، والأعمدة من progress-table.js تعريفًا واحدًا للجدول
// والتنزيل. الدفعة والتصفية والترتيب في عنوان الصفحة (لا بحث بالاسم فلا بيانات شخصية فيه)، فتُشارك كما هي. التنزيل من النقطة نفسها
// بلا صفحات، والبريد والجوال فيه للكاتب وحده (يفرغهما الخادم لغيره).
// الشكل اعتمده المالك في 2026-12-26: مشهد يقول كم تأخر، ورسم بما اعتُمد للأعضاء، ثم جدول من ستة أعمدة بلا تمرير أفقي.
import { openFromList } from '../review-queue.js';
import { PERSON_QUEUE_AR, PROGRESS_TABLE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { date, L } from '../leaders.js';
import { restoreProgressWritten, takeProgressWritten } from '../query-cache.js';
import { ActionError, LoadError, Spinner, useUI } from '../ui.jsx';
import { PickList } from '../Daily.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import TableWrap from '../TableWrap.jsx';
import { decodeState, encodeState } from '../filters.js';
import { readQuery, writeQuery } from '../route.js';
import { ExportDialog } from '../ExportButton.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { membersAr } from '../eco-tool.js';
import { seenAr } from '../cohort-roster.js';
import {
  approvedSplit, chaptersAr, filterFields, headAr, hideableCols, layoutOf, pctOf, progressCols, readPrefs, readyAr, requestOf, screenCols, soleOrg, stayAr,
  summaryOf, tickUnit, ticksOf, toneOf, unitAr, URL_KEYS, writePrefs,
} from '../progress-table.js';
import '../progress-table.css';

const OFFLINE = 'تعذّر الاتصال بالخادم';

// الأعضاء بما اعتُمد لهم: عمود لكل عضو (أو لعدة أعضاء في الدفعة الكبيرة)، والعدد مكتوب تحت كل مجموعة
function ApprovedFig({ groups }) {
  const unit = tickUnit(groups);
  return (
    <div className="prt-fig" role="group" aria-label="ما اعتُمد لأعضاء الدفعة" data-testid="pt-fig">
      <ul>
        {groups.map((g) => (
          <li key={g.key} data-g={g.key}>
            <span className="prt-ticks" aria-hidden="true">{ticksOf(g.n, unit).map((v, i) => <i key={i} style={{ '--v': v }} />)}</span>
            <b>{g.n}</b> <span>{g.label}</span>
          </li>
        ))}
      </ul>
      {unit > 1 && <p>{unitAr(unit)}</p>}
    </div>
  );
}

// العروض الجاهزة صف تبويبات بأعدادها، وما لم يُحسب بعد نص خافت لا زر. المختار يبقى ظاهرًا في صف يتمرر على الهاتف
function Views({ counts, members, on, onPick }) {
  const row = useRef(null);
  useEffect(() => {
    const el = row.current?.querySelector('[aria-pressed="true"]');
    if (!el || row.current.scrollWidth <= row.current.clientWidth) return;
    const r = row.current.getBoundingClientRect(), t = el.getBoundingClientRect();
    if (t.left < r.left || t.right > r.right) row.current.scrollLeft += t.right - r.right + 22;
  }, [on]);
  return (
    <div className="stg-tabs" role="group" aria-label={T.presetsAria} ref={row} data-testid="pt-summary">
      <button type="button" aria-pressed={!on} data-testid="pt-preset-all" onClick={() => onPick('')}>{T.all} <b>{members}</b></button>
      {summaryOf(counts).map((p) => (p.count == null ? (
        <div key={p.key} className="prt-un" title={p.title} data-testid={`pt-preset-${p.key}`}>{p.label} <span>{T.uncounted}</span></div>
      ) : (
        <button key={p.key} type="button" aria-pressed={on === p.key} title={p.title} data-testid={`pt-preset-${p.key}`} onClick={() => onPick(on === p.key ? '' : p.key)}>{p.label} <b>{p.count}</b></button>
      )))}
    </div>
  );
}

// الفحوص المفتوحة لعضو واحد، تُحسب عند الطلب (admin.progress-readiness) وتُحفظ ما بقيت الصفحة. السبب في التنزيل وحده، والتفصيل هنا
function useChecks(id) {
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState(null);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && (!got || (!got.loading && !got.success))) {
      setGot({ loading: true });
      L('admin.progress-readiness', { participant_id: id }).then((r) => setGot(r || { success: false }), () => setGot({ success: false }));
    }
  };
  return { open, got, toggle, panel: `pt-checks-${id}` };
}
function Checks({ name, checks: { got, panel } }) {
  const list = (title, items, tid) => !!items?.length && (
    <div data-testid={tid}><b>{title}</b><ul>{items.map((x) => <li key={x.key}>{x.title}{x.detail ? ` (${x.detail})` : ''}</li>)}</ul></div>
  );
  return (
    <div id={panel} className="prt-checks" role="region" aria-label={T.checks.open(name || '')} aria-busy={!!got?.loading} data-testid="pt-checks">
      {!got || got.loading ? <p className="stg-m">{T.checks.loading}</p>
        : !got.success ? <p className="stg-late" role="alert">{got.message || OFFLINE}</p>
        : !got.required?.length && !got.improve?.length ? <p className="stg-m">{T.checks.none}</p>
        : <>{list(T.checks.required, got.required, 'pt-checks-required')}{list(T.checks.improve, got.improve, 'pt-checks-improve')}</>}
    </div>
  );
}

// الاسم يفتح الملف (وخليته كلها معه، وعلى الهاتف السطر كله)، وتحته ما يميز العضو: جهته حين تتعدد الجهات، ومساره
function Who({ r, parts, org, onPerson }) {
  const sub = [parts.includes('org') && !org && r.organization, parts.includes('track') && r.track].filter(Boolean);
  return (
    <div className="stg-n">
      {onPerson ? <button type="button" className="stg-open" data-pid={r.participant_id} onClick={() => onPerson(r.participant_id)}>{r.name}</button> : r.name}
      {sub.map((x) => <small key={x}>{x}</small>)}
    </div>
  );
}
function Trip({ r, parts }) {
  const pct = parts.includes('progress') ? pctOf(r) : null;
  const s = stayAr(r, parts);
  const text = [!s.quiet && s.state, s.days].filter(Boolean).join('، ');
  return (
    <div className={`prt-trip${s.late ? ' is-late' : ''}`}>
      {pct != null && <><span className="prt-line" aria-hidden="true"><i style={{ inlineSize: `${pct}%` }} /></span><b><bdi dir="ltr">{pct}%</bdi></b></>}
      {(s.late || s.state || text) && <p>{s.late && <em>{T.lateChip}</em>}{s.late && text && '، '}{s.quiet && s.state && <span className="sr-only">{s.state}، </span>}{text}</p>}
    </div>
  );
}
const Word = ({ tone, children }) => <span className="prt-w" data-tone={tone || undefined}>{children}</span>;
function Doc({ r, parts, label }) {
  const done = parts.includes('completeness') ? chaptersAr(r.completeness) : '';
  return <>{parts.includes('doc') && <Word tone={toneOf('doc', r)}>{label}</Word>}{done && <small>{done}</small>}</>;
}
function Ready({ r, checks }) {
  if (!readyAr(r)) return null;
  const n = <bdi dir="ltr">{r.readiness}٪</bdi>;
  if (r.ready === false) return <button type="button" className="stg-act" aria-expanded={checks.open} aria-controls={checks.panel} onClick={checks.toggle} data-testid="pt-ready-toggle"><span>{T.ready.no} {n}</span></button>;
  if (r.ready === true) return <Word tone="ok">{T.ready.yes} {n}</Word>;
  return <>{n}<small>{T.ready.after}</small></>;
}

// خلايا السطر الواحد، يقرؤها صف الجدول وسطر الهاتف معًا
function cellOf(c, r, { org, onPerson, checks, label }) {
  if (c.key === 'name') return <Who r={r} parts={c.parts} org={org} onPerson={onPerson} />;
  if (c.key === 'journey') return <Trip r={r} parts={c.parts} />;
  if (c.key === 'card') return <Word tone={toneOf('card', r)}>{label.card(r)}</Word>;
  if (c.key === 'doc') return <Doc r={r} parts={c.parts} label={label.doc(r)} />;
  if (c.key === 'ready') return <Ready r={r} checks={checks} />;
  return <span title={date(r.last_active_at) || undefined}>{seenAr(r, date)}</span>;
}

function Row({ r, cols, ...rest }) {
  const checks = useChecks(r.participant_id);
  return (
    <>
      <tr className={checks.open ? 'is-open' : undefined}>
        {cols.map((c) => <td key={c.key} data-label={c.label} className={`prt-c-${c.key}`}>{cellOf(c, r, { ...rest, checks })}</td>)}
      </tr>
      {checks.open && <tr className="prt-more"><td colSpan={cols.length}><Checks name={r.name} checks={checks} /></td></tr>}
    </>
  );
}
// سطر الهاتف: الاسم والرحلة، ثم البطاقة والوثيقة والجاهزية، بلا جهة ولا مسار ولا آخر نشاط
const PHONE_COLS = layoutOf(['org', 'track', 'seen']);
function PhoneRow({ r, ...rest }) {
  const checks = useChecks(r.participant_id);
  return (
    <li data-testid="pt-card">
      {PHONE_COLS.map((c) => {
        const x = c.key === 'ready' && !readyAr(r) ? null : cellOf(c, r, { ...rest, checks });
        return x && <div key={c.key} className={`prt-c-${c.key}`}>{(c.key === 'card' || c.key === 'doc') && <span className="prt-l">{c.label} </span>}{x}</div>;
      })}
      {checks.open && <Checks name={r.name} checks={checks} />}
    </li>
  );
}

// منتقي الأعمدة: كل حقول الجدول إلا الاسم، والاختيار محفوظ لهذا المدير. التركيز الأول على أول خانة، وEscape يغلق ويعيد التركيز
function ColumnMenu({ cols, hidden, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    ref.current?.querySelector('#prg-cols-menu input')?.focus();
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const off = cols.filter((c) => hidden.includes(c.key)).length;
  return (
    <div className="prt-cols" ref={ref}>
      <button ref={btn} type="button" className="prt-tool" aria-expanded={open} aria-controls="prg-cols-menu" onClick={() => setOpen((x) => !x)} data-testid="pt-cols">
        {T.columns}{off ? ` (${cols.length - off} من ${cols.length})` : ''}
      </button>
      {open && (
        <div id="prg-cols-menu" className="prt-menu" role="group" aria-label={T.columnsAria}>
          {cols.map((c) => (
            <label key={c.key}><input type="checkbox" checked={!hidden.includes(c.key)} data-testid={`pt-col-${c.key}`}
              onChange={() => onChange(hidden.includes(c.key) ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])} /> {c.label}</label>
          ))}
          <small>{T.columnsHint}</small>
        </div>
      )}
    </div>
  );
}

// لوح التصفية: القوائم السبع معًا خلف زر واحد بعدد المفعّل منها. Escape يطويه ويعيد التركيز إلى زره
function FilterPanel({ fields, state, set, onClose }) {
  return (
    <div className="prt-filters" id="pt-filters" role="group" aria-label={T.filtersAria} data-testid="pt-filters"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      {fields.map((f) => (
        <div key={f.key}>
          <span aria-hidden="true">{f.label}</span>
          <PickList label={f.label} value={state[f.key] || ''} onChange={(v) => set(f.key, v)} data-testid={`pt-f-${f.key}`}>
            <option value="">{T.all}</option>
            {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </PickList>
        </div>
      ))}
    </div>
  );
}

export default function ProgressTable({ canWrite = false, onPerson }) {
  const { toast } = useUI();
  const phone = usePhoneUi();
  const [state, setState] = useState(() => decodeState(readQuery(), URL_KEYS));
  const [prefs, setPrefsState] = useState(readPrefs);
  const setPrefs = (v) => { setPrefsState(v); writePrefs(v); };
  const [cohorts, setCohorts] = useState(null);
  // إعادة المحاولة: لقائمة الدفعات، وللجدول، ولـ«المزيد»
  const [cohortsErr, setCohortsErr] = useState('');
  const [tryCohorts, setTryCohorts] = useState(0);
  const [tryTable, setTryTable] = useState(0);
  const [moreErr, setMoreErr] = useState('');
  const [res, setRes] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dump, setDump] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterBtn = useRef(null);
  const top = useRef(null);
  const headRef = useRef(null);
  // رقم القراءة الجارية: صفحة «المزيد» التي تصل بعد تغيّر التصفية ليست من صفوفها فتُترك
  const run = useRef(0);
  // كل من وصل من أعضاء الدفعة في أي قراءة: خيارات الجهات والحالات لا تضيق بالتصفية المفعّلة، والجهة الواحدة تُعرف منهم
  const pool = useRef({ cohort: '', by: new Map() });
  const set = (k, v) => setState((s) => ({ ...s, [k]: v }));
  useEffect(() => { writeQuery(encodeState(state)); }, [state]);
  useEffect(() => {
    setCohortsErr('');
    L('admin.programs', {}).then((x) => {
      if (x?.success) setCohorts((x.cohorts || []).filter((c) => !c.is_default)); else setCohortsErr(x?.message || OFFLINE);
    });
  }, [tryCohorts]);
  // الدخول إلى دفعة أو العودة إلى قائمتها يزيل الزر المضغوط: التركيز إلى جملة الصفحة. والتبديل بين دفعتين يُبقيه على قائمته
  const inside = useRef(!!state.cohort);
  useEffect(() => {
    if (inside.current !== !!state.cohort) headRef.current?.focus();
    inside.current = !!state.cohort;
  }, [state.cohort]);
  const body = useMemo(() => requestOf(state), [state]);
  // تغيير التصفية أو الترتيب يُبقي صفوف الدفعة نفسها ظاهرة حتى يصل الرد (waiting)، فلا يومض الجدول بدوّار
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!state.cohort) { setRes(null); setWaiting(false); return undefined; }
    let live = true;
    setRes((p) => (p?.success && p.cohort?.id === state.cohort ? p : { loading: true }));
    run.current += 1;
    setWaiting(true); setMore(false); setMoreErr('');
    // كتابة من اللوحة منذ آخر قراءة: الخادم يحسب من القاعدة لا من ذاكرته (query-cache.js)
    const fresh = takeProgressWritten();
    L('admin.progress-table', fresh ? { ...body, fresh: 1 } : body).then((r) => {
      if (fresh && !(live && r?.success)) restoreProgressWritten();
      if (live) { setRes(r); setWaiting(false); }
    });
    return () => { live = false; };
  }, [body, state.cohort, tryTable]);
  const loadMore = useCallback(async () => {
    if (!res?.next_cursor || waiting) return;
    const at = run.current;
    setMore(true);
    const r = await L('admin.progress-table', { ...body, cursor: res.next_cursor });
    if (at !== run.current) return;
    setMore(false);
    setMoreErr(r?.success ? '' : r?.message || OFFLINE);
    if (r?.success) setRes((p) => ({ ...r, rows: [...(p?.rows || []), ...r.rows] }));
  }, [res, body, waiting]);
  const download = async () => {
    setBusy(true);
    try {
      const r = await L('admin.progress-table', { ...body, export: true });
      if (!r?.success) return toast(r?.message || T.export, 'error');
      setDump(r);
    } finally { setBusy(false); }
  };
  const rows = res?.rows || [];
  if (res?.success) {
    // برقم دفعة الرد لا الرابط: عند تبديل الدفعة يُرسم رد السابقة مرة قبل أن يُفرَّغ
    if (pool.current.cohort !== res.cohort?.id) pool.current = { cohort: res.cohort?.id, by: new Map() };
    rows.forEach((r) => pool.current.by.set(r.participant_id, r));
  }
  const known = [...pool.current.by.values()];
  // فتح المشارك يحفظ ترتيب الجدول الظاهر للسابق والتالي في ملفه، والرجوع إلى الجدول نفسه (openFromList)
  const openP = onPerson && ((id) => { openFromList(id, { ids: rows.map((x) => x.participant_id), label: PERSON_QUEUE_AR.progress }); onPerson(id); });
  const cohort = state.cohort;
  // مسح التصفية يمسح العرض الجاهز معها، ويبقي الترتيب: ليس تصفية
  // والزر الذي مسحها يغيب، فالتركيز إلى زر التصفية
  const clear = () => { setState({ cohort, ...(state.sort ? { sort: state.sort } : {}) }); filterBtn.current?.focus(); };
  if (!cohort) {
    return (
      <div className="prt" data-testid="progress-table">
        <Stage title={T.title} say={cohorts && !cohorts.length ? 'لا دفعات بعد' : 'أي دفعة تريد؟'} low headRef={headRef} />
        <StagePage>
          {cohortsErr ? <LoadError message={cohortsErr} onRetry={() => setTryCohorts((n) => n + 1)} />
            : !cohorts ? <Spinner />
            : !cohorts.length ? <p>تظهر هنا كل دفعة تُنشأ في «البرامج والدفعات».</p>
            : (
              <ul className="prt-pick" aria-label={T.cohort} data-testid="pt-pick">
                {cohorts.map((c) => <li key={c.id}><button type="button" onClick={() => setState({ cohort: c.id })}><span>{c.name}</span>{c.members != null && <small>{membersAr(c.members)}</small>}</button></li>)}
              </ul>
            )}
        </StagePage>
      </div>
    );
  }
  const ok = !!res?.success;
  const shownCols = layoutOf(prefs.hidden);
  const org = ok ? soleOrg(known, res.members) : '';
  const fields = filterFields(known, state);
  const active = fields.filter((f) => state[f.key]).length;
  const filtered = active > 0 || !!state.preset;
  const lateN = (ok && res.counts?.late) || 0;
  const groups = ok ? approvedSplit(res.counts, res.members) : null;
  const compact = prefs.density !== 'comfy';
  const label = Object.fromEntries(screenCols({ date }).map((c) => [c.key, c.get]));
  // الاسم لدفعة ليست في القائمة (رابط مباشر إلى الدفعة المفتوحة) من ردها
  const options = (cohorts || []).some((c) => c.id === cohort) ? cohorts : [...(cohorts || []), { id: cohort, name: res?.cohort?.name || T.cohort }];
  const toLate = () => { set('preset', 'late'); top.current?.querySelector('[data-testid="pt-preset-late"]')?.focus({ preventScroll: true }); };
  const cell = { org, onPerson: openP, label };

  return (
    <div className="prt" data-testid="progress-table" ref={top}>
      {dump && <ExportDialog scope="progress-table" meta={{ title: T.title, subtitle: dump.cohort?.name || '', file: 'Progress' }} columns={progressCols({ date })} contact={canWrite}
        sets={{ filtered: dump.rows, all: dump.rows }} noun={T.rowsNoun} onClose={() => setDump(null)} />}
      <Stage title={T.title} className="prt-stg" headRef={headRef} busy={!res || !!res.loading}
        say={!res || res.loading ? 'جارٍ حساب تقدم الدفعة' : !ok ? 'لم يصل تقدم هذه الدفعة' : headAr(res.members, res.counts?.late)}
        more={<div className="dy prt-scope">
          <PickList label={T.cohort} value={cohort} onChange={(v) => setState({ cohort: v })} title={options.find((c) => c.id === cohort)?.name} data-testid="pt-cohort">
            <option value="">كل الدفعات</option>
            {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </PickList>
          {org && !prefs.hidden.includes('org') && <span>{org}</span>}
        </div>}
        act={lateN > 0 && state.preset !== 'late' && <button type="button" className="stg-go" onClick={toLate} data-testid="pt-late">اعرض المتأخرين</button>}
        links={ok && <button type="button" disabled={busy} onClick={download} data-testid="pt-export">{busy ? T.exporting : 'تصدير Excel'}</button>}
        fig={ok && !!res.members && <>{groups && <ApprovedFig groups={groups} />}<Views counts={res.counts} members={res.members} on={state.preset || ''} onPick={(k) => set('preset', k)} /></>} />
      <StagePage>
        {cohortsErr && <LoadError message={cohortsErr} onRetry={() => setTryCohorts((n) => n + 1)} />}
        {!res || res.loading ? <Spinner /> : !ok ? <LoadError message={res.message} onRetry={() => setTryTable((n) => n + 1)} /> : !res.members ? <p>يظهر هنا كل من يُلحق بهذه الدفعة.</p> : <>
          <div className="dy dy-bar prt-bar">
            <button ref={filterBtn} type="button" className={`prt-tool prt-filter${active ? ' on' : ''}`} aria-expanded={filtersOpen} aria-controls="pt-filters" data-testid="pt-filter-toggle" onClick={() => setFiltersOpen((x) => !x)}>{T.filterCount(active)}</button>
            <PickList label={T.sort} value={state.sort || ''} onChange={(v) => set('sort', v)} data-testid="pt-sort">
              {Object.entries(T.sorts).map(([v, l]) => <option key={v} value={v === 'name' ? '' : v}>{T.sort}: {l}</option>)}
            </PickList>
            {active > 0 && rows.length > 0 && <button type="button" className="stg-act" onClick={clear}>{T.clear}</button>}
            {!phone && <span className="dy-end">
              <ColumnMenu cols={hideableCols({ date })} hidden={prefs.hidden} onChange={(hidden) => setPrefs({ ...prefs, hidden })} />
              <button type="button" className="prt-tool" data-testid={`pt-density-${compact ? 'comfy' : 'compact'}`} onClick={() => setPrefs({ ...prefs, density: compact ? 'comfy' : 'compact' })}>عرض {T.density[compact ? 'comfy' : 'compact']}</button>
            </span>}
          </div>
          {filtersOpen && <FilterPanel fields={fields} state={state} set={set} onClose={() => { setFiltersOpen(false); filterBtn.current?.focus(); }} />}
          {/* العدد يُقال حين لا يكون المعروض كل الأعضاء، وموضعه قائم ليُقرأ حين يتغير */}
          <p className="prt-count" role="status" data-testid="pt-count">{rows.length > 0 && (filtered || rows.length < res.total) ? T.shown(rows.length, res.total) : ''}</p>
          {!rows.length ? <p className="prt-none" role="status">{T.noMatch}. <button type="button" className="stg-act" onClick={clear}>{T.clear}</button></p> : phone ? (
            <ul className="prt-cards" aria-label={T.cardsAria} aria-busy={waiting} data-testid="pt-cards">
              {rows.map((r) => <PhoneRow key={r.participant_id} r={r} {...cell} />)}
            </ul>
          ) : (
            <div className="prt-scroll" aria-busy={waiting} data-testid="pt-scroll"><TableWrap><table className={`prt-table${compact ? ' is-compact' : ''}`}>
              <thead><tr>{shownCols.map((c) => <th key={c.key} scope="col" className={`prt-c-${c.key}`}>{c.label}</th>)}</tr></thead>
              <tbody>{rows.map((r) => <Row key={r.participant_id} r={r} cols={shownCols} {...cell} />)}</tbody>
            </table></TableWrap></div>
          )}
          <ActionError lead="تعذّر تحميل المزيد" message={moreErr} onRetry={loadMore} busy={more} />
          {res.next_cursor && !moreErr && <button type="button" className="stg-act" disabled={more || waiting} onClick={loadMore} data-testid="pt-more">{T.more}</button>}
        </>}
      </StagePage>
    </div>
  );
}
