// ════════════════════════════════════════════════════════════════
// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): صف لكل عضو في الدفعة بمقاييس الرحلة والبطاقة والوثيقة والجاهزية والاكتمال
// ════════════════════════════════════════════════════════════════
// لا حساب هنا: الصفوف والتصفية والترتيب والصفحات من admin.progress-table، والأعمدة من progress-table.js تعريفًا واحدًا للجدول
// والتنزيل. الدفعة والتصفية والترتيب في عنوان الصفحة (لا بحث بالاسم فلا بيانات شخصية فيه)، فتُشارك كما هي. التنزيل من النقطة نفسها
// بلا صفحات، والبريد والجوال فيه للكاتب وحده (يفرغهما الخادم لغيره).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { date, L } from '../leaders.js';
import { Empty, NoMatch, Spinner, useUI } from '../ui.jsx';
import TableWrap from '../TableWrap.jsx';
import { decodeState, encodeState } from '../filters.js';
import { readQuery, writeQuery } from '../route.js';
import { ExportDialog } from '../ExportButton.jsx';
import { filterFields, PRESETS, progressCols, requestOf, screenCols, URL_KEYS } from '../progress-table.js';
import { PROGRESS_TABLE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

// خلية الجاهزية لغير الجاهزة: زر يفتح الفحوص المفتوحة لهذا العضو وحده، تُحسب عند الطلب (admin.progress-readiness) وتُحفظ
// في الخلية ما بقيت الصفحة. السبب يبقى سطرًا واحدًا في عموده، والتفصيل هنا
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

export default function ProgressTable({ canWrite = false, onPerson }) {
  const { toast } = useUI();
  const [state, setState] = useState(() => decodeState(readQuery(), URL_KEYS));
  const [cohorts, setCohorts] = useState(null);
  const [res, setRes] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dump, setDump] = useState(null);
  const set = (k, v) => setState((s) => ({ ...s, [k]: v }));
  useEffect(() => { writeQuery(encodeState(state)); }, [state]);
  useEffect(() => {
    L('admin.programs', {}).then((x) => setCohorts(x?.success ? (x.cohorts || []).filter((c) => !c.is_default) : []));
  }, []);
  const body = useMemo(() => requestOf(state), [state]);
  useEffect(() => {
    if (!state.cohort) { setRes(null); return undefined; }
    let live = true;
    setRes({ loading: true });
    L('admin.progress-table', body).then((r) => { if (live) setRes(r); });
    return () => { live = false; };
  }, [body, state.cohort]);
  const loadMore = useCallback(async () => {
    if (!res?.next_cursor) return;
    setMore(true);
    const r = await L('admin.progress-table', { ...body, cursor: res.next_cursor });
    setMore(false);
    if (r?.success) setRes((p) => ({ ...r, rows: [...(p?.rows || []), ...r.rows] }));
  }, [res, body]);
  const download = async () => {
    setBusy(true);
    try {
      const r = await L('admin.progress-table', { ...body, export: true });
      if (!r?.success) return toast(r?.message || T.export);
      setDump(r);
    } finally { setBusy(false); }
  };
  const cols = screenCols({ date });
  const rows = res?.rows || [];
  const fields = filterFields(rows);
  const filtered = Object.entries(state).some(([k, v]) => v && k !== 'cohort' && k !== 'sort');

  return (
    <div className="pt-progress" data-testid="progress-table">
      {dump && <ExportDialog scope="progress-table" meta={{ title: T.title, subtitle: dump.cohort?.name || '', file: 'Progress' }} columns={progressCols({ date })} contact={canWrite}
        sets={{ filtered: dump.rows, all: dump.rows }} noun={T.rowsNoun} onClose={() => setDump(null)} />}
      <div className="la-row">
        <label>{T.cohort}{' '}
          <select value={state.cohort} onChange={(e) => setState({ cohort: e.target.value })} data-testid="pt-cohort" aria-label={T.cohort}>
            <option value="">{T.pickCohort}</option>
            {(cohorts || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {state.cohort && <button type="button" className="btn-sm primary" disabled={busy || !res?.success} onClick={download} data-testid="pt-export">{busy ? T.exporting : T.export}</button>}
      </div>
      {!state.cohort ? <Empty title={T.pickCohort} /> : !res || res.loading ? <Spinner /> : !res.success ? <p className="la-err" role="alert">{res.message}</p> : <>
        <div className="flt-row flt-presets" role="group" aria-label={T.presetsAria}>
          {PRESETS.map((p) => (
            <button key={p.key} type="button" className={`flt-preset${state.preset === p.key ? ' on' : ''}`} aria-pressed={state.preset === p.key} data-testid={`pt-preset-${p.key}`}
              onClick={() => set('preset', state.preset === p.key ? '' : p.key)}>{p.label}{res.counts?.[p.key] != null && <b>{res.counts[p.key]}</b>}</button>
          ))}
        </div>
        <div className="flt-row">
          {fields.map((f) => (
            <select key={f.key} value={state[f.key] || ''} aria-label={f.label} data-testid={`pt-f-${f.key}`} onChange={(e) => set(f.key, e.target.value)}>
              <option value="">{f.label}: {T.all}</option>
              {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ))}
          <select value={state.sort || ''} aria-label={T.sort} onChange={(e) => set('sort', e.target.value)}>
            {Object.entries(T.sorts).map(([v, l]) => <option key={v} value={v === 'name' ? '' : v}>{l}</option>)}
          </select>
          {filtered && <button type="button" className="la-link" onClick={() => setState({ cohort: state.cohort })}>{T.clear}</button>}
        </div>
        <p className="la-muted small" role="status" data-testid="pt-count">{T.shown(rows.length, res.total)}</p>
        {!res.members ? <Empty title={T.empty} /> : !rows.length ? <NoMatch /> : (
          <div className="table-wrap"><TableWrap><table className="data-table la-cards">
            <thead><tr>{cols.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.participant_id}>
                  {cols.map((c) => {
                    const v = c.get(r);
                    return <td key={c.key} data-label={c.label}>{c.key === 'name' && onPerson
                      ? <button type="button" className="la-link" onClick={() => onPerson(r.participant_id)}>{v}</button>
                      : c.key === 'ready' && r.ready === false ? <ReadyChecks row={r} label={String(v)} />
                      : v == null || v === '' ? <span className="la-muted">·</span> : String(v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table></TableWrap></div>
        )}
        {res.next_cursor && <button type="button" className="btn-sm ghost" disabled={more} onClick={loadMore} data-testid="pt-more">{T.more}</button>}
      </>}
    </div>
  );
}
