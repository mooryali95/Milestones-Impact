// ════════════════════════════════════════════════════════════════
// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): صف لكل عضو في الدفعة بمقاييس الرحلة والبطاقة والوثيقة والجاهزية والاكتمال
// ════════════════════════════════════════════════════════════════
// لا حساب هنا: الصفوف والتصفية والترتيب والصفحات من admin.progress-table، والأعمدة من progress-table.js تعريفًا واحدًا للجدول
// والتنزيل. الدفعة والتصفية والترتيب في عنوان الصفحة (لا بحث بالاسم فلا بيانات شخصية فيه)، فتُشارك كما هي. التنزيل من النقطة نفسها
// بلا صفحات، والبريد والجوال فيه للكاتب وحده (يفرغهما الخادم لغيره).
import { openFromList } from '../review-queue.js';
import { PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { date, L } from '../leaders.js';
import { restoreProgressWritten, takeProgressWritten } from '../query-cache.js';
import { ActionError, Empty, LoadError, Spinner, useUI } from '../ui.jsx';
import { PickList } from '../Daily.jsx';
import TableWrap from '../TableWrap.jsx';
import { decodeState, encodeState } from '../filters.js';
import { readQuery, writeQuery } from '../route.js';
import { ExportDialog } from '../ExportButton.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { CHIP_COLS, filterFields, hideableCols, NUM_COLS, pctOf, progressCols, readPrefs, requestOf, screenCols, summaryOf, toneOf, URL_KEYS, writePrefs } from '../progress-table.js';
import { PROGRESS_TABLE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import '../progress-table.css';

// خلية الجاهزية لغير الجاهزة: زر يفتح الفحوص المفتوحة لهذا العضو وحده، تُحسب عند الطلب (admin.progress-readiness) وتُحفظ
// في الخلية ما بقيت الصفحة. السبب في التنزيل وحده، والتفصيل هنا
export function ReadyChecks({ row, label }) {
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState(null);
  const id = `pt-checks-${row.participant_id}`;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && (!got || (!got.loading && !got.success))) {
      setGot({ loading: true });
      L('admin.progress-readiness', { participant_id: row.participant_id }).then((r) => setGot(r || { success: false }), () => setGot({ success: false }));
    }
  };
  const list = (title, items, tid) => !!items?.length && (
    <div data-testid={tid}><b className="small">{title}</b><ul className="small">{items.map((x) => <li key={x.key}>{x.title}{x.detail ? ` (${x.detail})` : ''}</li>)}</ul></div>
  );
  return (
    <div className="pt-ready">
      <button type="button" className="la-link" aria-expanded={open} aria-controls={id} onClick={toggle} data-testid="pt-ready-toggle">{label}</button>
      {open && (
        <div id={id} role="region" aria-label={T.checks.open(row.name || '')} aria-busy={!!got?.loading} data-testid="pt-checks">
          {!got || got.loading ? <span className="la-muted small">{T.checks.loading}</span>
            : !got.success ? <p className="la-err small" role="alert">{got.message || T.checks.none}</p>
            : !got.required?.length && !got.improve?.length ? <span className="la-muted small">{T.checks.none}</span>
            : <>{list(T.checks.required, got.required, 'pt-checks-required')}{list(T.checks.improve, got.improve, 'pt-checks-improve')}</>}
        </div>
      )}
    </div>
  );
}

// منتقي الأعمدة: كل أعمدة الشاشة إلا الاسم، والاختيار محفوظ لهذا المدير. التركيز الأول على أول خانة، وEscape يغلق ويعيد التركيز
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
    <div className="pt-cols" ref={ref}>
      <button ref={btn} type="button" className="refresh-btn" aria-expanded={open} aria-controls="prg-cols-menu" onClick={() => setOpen((x) => !x)} data-testid="pt-cols">
        {T.columns}{off ? ` (${cols.length - off} من ${cols.length})` : ''}
      </button>
      {open && (
        <div id="prg-cols-menu" className="pt-cols-menu" role="group" aria-label={T.columnsAria}>
          {cols.map((c) => (
            <label key={c.key}><input type="checkbox" checked={!hidden.includes(c.key)} data-testid={`pt-col-${c.key}`}
              onChange={() => onChange(hidden.includes(c.key) ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])} /> {c.label}</label>
          ))}
          <small className="la-muted">{T.columnsHint}</small>
        </div>
      )}
    </div>
  );
}

const Muted = () => <span className="la-muted">·</span>;
const Chip = ({ tone, children }) => <span className={`la-chip prg-chip${tone ? ` ${tone}` : ''}`}>{children}</span>;
const Bar = ({ pct, children }) => (
  <span className="prg-num"><span className="prg-val">{children}</span><span className="prg-bar" aria-hidden="true"><i style={{ inlineSize: `${pct}%` }} /></span></span>
);

// خلية واحدة بسطر واحد: الحالات شرائح ملونة، والنسب رقم وشريط صغير، والتأخر نقطة حمراء، والنص الطويل يُقص ويُقرأ كاملًا في title
function Cell({ c, r, onPerson }) {
  const v = c.get(r);
  const text = v == null || v === '' ? '' : String(v);
  if (c.key === 'name') {
    return onPerson ? <button type="button" className="la-link prg-name" data-pid={r.participant_id} title={text} onClick={() => onPerson(r.participant_id)}>{text}</button> : <span className="prg-name" title={text}>{text}</span>;
  }
  if (c.key === 'ready' && r.ready === false) return <ReadyChecks row={r} label={text} />;
  if (!text) return <Muted />;
  if (c.key === 'ready') return <Chip tone={r.ready ? 'ok' : ''}>{text}</Chip>;
  if (CHIP_COLS.includes(c.key)) return <span title={text}><Chip tone={toneOf(c.key, r)}>{text}</Chip></span>;
  if (c.key === 'late') return r.late ? <span className="prg-late" title={T.lateChip}><i aria-hidden="true" />{T.yes}</span> : <span className="la-muted">{text}</span>;
  const pct = pctOf(c.key, r);
  if (pct != null) return <Bar pct={pct}>{c.key === 'progress' ? `${text}%` : text}</Bar>;
  return <span className="prg-txt" title={text}>{text}</span>;
}

// بطاقة الهاتف (usePhoneUi): الاسم والحالات الثلاث والجاهزية، بلا جدول
function PhoneCard({ r, cols, onPerson }) {
  const by = Object.fromEntries(cols.map((c) => [c.key, c]));
  const cell = (k) => by[k] && <Cell c={by[k]} r={r} onPerson={onPerson} />;
  return (
    <li className="prg-card" data-testid="pt-card">
      <div className="prg-card-head">{cell('name')}{r.late && <span className="prg-late"><i aria-hidden="true" />{T.lateChip}</span>}</div>
      <dl className="prg-card-states">
        {['state', 'card', 'doc', 'ready'].map((k) => by[k] && <div key={k}><dt>{by[k].label}</dt><dd>{cell(k)}</dd></div>)}
      </dl>
    </li>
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
  const set = (k, v) => setState((s) => ({ ...s, [k]: v }));
  useEffect(() => { writeQuery(encodeState(state)); }, [state]);
  useEffect(() => {
    setCohortsErr('');
    L('admin.programs', {}).then((x) => {
      if (x?.success) setCohorts((x.cohorts || []).filter((c) => !c.is_default)); else setCohortsErr(x?.message || 'تعذّر الاتصال بالخادم');
    });
  }, [tryCohorts]);
  const body = useMemo(() => requestOf(state), [state]);
  // تغيير التصفية أو الترتيب يُبقي صفوف الدفعة نفسها ظاهرة حتى يصل الرد (waiting)، فلا يومض الجدول بدوّار
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!state.cohort) { setRes(null); setWaiting(false); return undefined; }
    let live = true;
    setRes((p) => (p?.success && p.cohort?.id === state.cohort ? p : { loading: true }));
    setWaiting(true); setMoreErr('');
    // كتابة من اللوحة منذ آخر قراءة: الخادم يحسب من القاعدة لا من ذاكرته (query-cache.js)
    const fresh = takeProgressWritten();
    L('admin.progress-table', fresh ? { ...body, fresh: 1 } : body).then((r) => {
      if (fresh && !(live && r?.success)) restoreProgressWritten();
      if (live) { setRes(r); setWaiting(false); }
    });
    return () => { live = false; };
  }, [body, state.cohort, tryTable]);
  const loadMore = useCallback(async () => {
    if (!res?.next_cursor) return;
    setMore(true);
    const r = await L('admin.progress-table', { ...body, cursor: res.next_cursor });
    setMore(false);
    setMoreErr(r?.success ? '' : r?.message || 'تعذّر الاتصال بالخادم');
    if (r?.success) setRes((p) => ({ ...r, rows: [...(p?.rows || []), ...r.rows] }));
  }, [res, body]);
  const download = async () => {
    setBusy(true);
    try {
      const r = await L('admin.progress-table', { ...body, export: true });
      if (!r?.success) return toast(r?.message || T.export, 'error');
      setDump(r);
    } finally { setBusy(false); }
  };
  const all = screenCols({ date });
  const cols = all.filter((c) => !prefs.hidden.includes(c.key));
  const rows = res?.rows || [];
  // فتح المشارك يحفظ ترتيب الجدول الظاهر للسابق والتالي في ملفه، والرجوع إلى الجدول نفسه (openFromList)
  const openP = onPerson && ((id) => { openFromList(id, { ids: rows.map((x) => x.participant_id), label: PERSON_QUEUE_AR.progress }); onPerson(id); });
  const fields = filterFields(rows);
  const filtered = Object.entries(state).some(([k, v]) => v && k !== 'cohort' && k !== 'sort');
  // فعل الصفحة الذهبي: عرض «متأخر» القائم نفسه بعدده، ويغيب حين لا متأخر أو حين يكون مفتوحًا
  const lateN = (res?.success && res.counts?.late) || 0;
  const compact = prefs.density !== 'comfy';
  // عدد التصفيات المفعلة (الحرة وحدها؛ العرض الجاهز ظاهر في الملخص بحالته)، يُكتب على زر «تصفية» في الهاتف
  const active = fields.filter((f) => state[f.key]).length;
  const filterRow = (
    <div className="flt-row" id="pt-filters" role="group" aria-label={T.filtersAria} data-testid="pt-filters">
      {fields.map((f) => (
        <select key={f.key} value={state[f.key] || ''} aria-label={f.label} data-testid={`pt-f-${f.key}`} onChange={(e) => set(f.key, e.target.value)}>
          <option value="">{f.label}: {T.all}</option>
          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ))}
      {filtered && <button type="button" className="la-link" onClick={() => setState({ cohort: state.cohort })}>{T.clear}</button>}
    </div>
  );

  return (
    <div className="pt-progress" data-testid="progress-table">
      {dump && <ExportDialog scope="progress-table" meta={{ title: T.title, subtitle: dump.cohort?.name || '', file: 'Progress' }} columns={progressCols({ date })} contact={canWrite}
        sets={{ filtered: dump.rows, all: dump.rows }} noun={T.rowsNoun} onClose={() => setDump(null)} />}
      <div className="la-row prg-head dy">
        <label>{T.cohort}{' '}
          <select value={state.cohort} onChange={(e) => setState({ cohort: e.target.value })} data-testid="pt-cohort" aria-label={T.cohort}>
            <option value="">{T.pickCohort}</option>
            {(cohorts || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {lateN > 0 && state.preset !== 'late' && <button type="button" className="dy-gold" onClick={() => set('preset', 'late')} data-testid="pt-late">افتح المتأخرين ({lateN})</button>}
        {res?.success && <button type="button" className="dy-txt" disabled={busy} onClick={download} data-testid="pt-export">{busy ? T.exporting : T.export}</button>}
      </div>
      {cohortsErr && <LoadError message={cohortsErr} onRetry={() => setTryCohorts((n) => n + 1)} />}
      {/* الجملة في القائمة أعلاه وحدها، وهنا الدفعات نفسها أسطرًا تُضغط */}
      {!state.cohort ? !cohortsErr && cohorts?.length > 0 && (
        <ul className="dy dy-list prg-pick" aria-label={T.cohort} data-testid="pt-pick">
          {cohorts.map((c) => <li key={c.id}><p className="dy-n"><button type="button" onClick={() => setState({ cohort: c.id })}>{c.name}</button></p></li>)}
        </ul>
      ) : !res || res.loading ? <Spinner /> : !res.success ? <LoadError message={res.message} onRetry={() => setTryTable((n) => n + 1)} /> : <>
        <div className="prg-summary" role="group" aria-label={T.summaryAria} data-testid="pt-summary">
          {summaryOf(res.counts).map((p) => (p.count == null ? (
            <div key={p.key} className="prg-stat" title={p.title} data-testid={`pt-preset-${p.key}`}><span>{T.uncounted}</span><span>{p.label}</span></div>
          ) : (
            <button key={p.key} type="button" className={`prg-stat${state.preset === p.key ? ' on' : ''}${p.key === 'late' ? ' bad' : ''}`} aria-pressed={state.preset === p.key}
              title={p.title} data-testid={`pt-preset-${p.key}`} onClick={() => set('preset', state.preset === p.key ? '' : p.key)}>
              <b>{p.count}</b><span>{p.label}</span>
            </button>
          )))}
        </div>
        {phone ? (
          <div className="prg-phone-filters">
            <button type="button" className="btn-sm ghost" aria-expanded={filtersOpen} aria-controls="pt-filters-sheet" data-testid="pt-filter-toggle"
              onClick={() => setFiltersOpen((x) => !x)}>{T.filterCount(active)}</button>
            <div id="pt-filters-sheet" hidden={!filtersOpen}>{filterRow}</div>
          </div>
        ) : filterRow}
        <div className="prg-bar-row dy">
          <p className="la-muted small" role="status" data-testid="pt-count">{T.shown(rows.length, res.total)}</p>
          <PickList label={T.sort} value={state.sort || ''} onChange={(v) => set('sort', v)} data-testid="pt-sort">
            {Object.entries(T.sorts).map(([v, l]) => <option key={v} value={v === 'name' ? '' : v}>{T.sort}: {l}</option>)}
          </PickList>
          {!phone && <div className="prg-tools">
            <div className="prg-density" role="group" aria-label={T.density.aria} data-testid="pt-density">
              {['compact', 'comfy'].map((d) => (
                <button key={d} type="button" className={`refresh-btn${prefs.density === d ? ' on' : ''}`} aria-pressed={prefs.density === d} data-testid={`pt-density-${d}`}
                  onClick={() => setPrefs({ ...prefs, density: d })}>{T.density[d]}</button>
              ))}
            </div>
            <ColumnMenu cols={hideableCols({ date })} hidden={prefs.hidden} onChange={(hidden) => setPrefs({ ...prefs, hidden })} />
          </div>}
        </div>
        {!res.members ? <Empty title={T.empty} /> : !rows.length ? <p>{T.noMatch}. <button type="button" className="la-link" onClick={() => setState({ cohort: state.cohort, ...(state.sort ? { sort: state.sort } : {}) })}>{T.clear}</button></p> : phone ? (
          <ul className="prg-cards" aria-label={T.cardsAria} aria-busy={waiting} data-testid="pt-cards">
            {rows.map((r) => <PhoneCard key={r.participant_id} r={r} cols={all} onPerson={openP} />)}
          </ul>
        ) : (
          <div className="prg-scroll" aria-busy={waiting} data-testid="pt-scroll"><TableWrap><table className={`data-table la-cards prg-table${compact ? ' prg-compact' : ''}`}>
            <thead><tr>{cols.map((c) => <th key={c.key} scope="col" className={`prg-c-${c.key}${NUM_COLS.includes(c.key) ? ' prg-numcol' : ''}`}>{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.participant_id}>
                  {cols.map((c) => (
                    <td key={c.key} data-label={c.label} className={`prg-c-${c.key}${NUM_COLS.includes(c.key) ? ' prg-numcol' : ''}`}><Cell c={c} r={r} onPerson={openP} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table></TableWrap></div>
        )}
        <ActionError lead="تعذّر تحميل المزيد" message={moreErr} onRetry={loadMore} busy={more} />
        {res.next_cursor && !moreErr && <button type="button" className="btn-sm ghost" disabled={more} onClick={loadMore} data-testid="pt-more">{T.more}</button>}
      </>}
    </div>
  );
}
