// ════════════════════════════════════════════════════════════════
// نافذة «تصدير المبادرات» الموحدة (قرار المالك 2026-11-30): واحدة من صفحة المبادرة وصف الدفعة وصفحة الجهة
// ════════════════════════════════════════════════════════════════
// النطاق والمحتوى والصيغة والصلاحية وأسماء الملفات من export-plan.js (المصدر الواحد مع الخادم)، والتشغيل من unified-export.js.
// الصفوف من admin.cohort-export (الدفعة أو الجهة بكل دفعاتها) بلا بيانات تواصل، وكل وثيقة من admin.doc-export بصيغتها فيُسجَّل
// كل تنزيل بفاعله وصيغته في الخادم. «الكتاب المدمج» القائم يبقى كما هو من زر في النافذة نفسها لنطاق الدفعة.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from './leaders.js';
import { Spinner, useEscape } from './ui.jsx';
import { ExportDialog } from './ExportButton.jsx';
import { sheetColumns } from '../../supabase/functions/leaders-api/cohort-export.js';
import {
  allowedFormats, ANNEX_PICK_AR, CONTENT_AR, docOptionsFor, EXPORT_ANNEXES, EXPORT_CONTENTS, exportCountAr, FORMAT_AR, FORMAT_HINT_AR, SCOPE_AR,
  SKIP_REASON_AR, splitEligible,
} from '../../supabase/functions/leaders-api/export-plan.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * targets: { initiative?: { id, name, row }, cohort?: { id, name }, organization?: { id, name } }، وأولها المفتوح عليه
 * canWrite: المدير ذو الكتابة (والمالك)، فتظهر نسخة المالك وWord؛ والخادم يحسمها في كل حال
 */
export default function UnifiedExport({ targets, start, canWrite = false, onClose, onBook = null, verb = 'تصدير' }) {
  const scopes = ['initiative', 'cohort', 'organization'].filter((k) => targets?.[k]?.id);
  const [content, setContent] = useState('document');
  const [annexes, setAnnexes] = useState([]);
  const who = useMemo(() => ({ kind: 'admin', role: canWrite ? 'admin' : 'viewer' }), [canWrite]);
  const [picked, setFormat] = useState('approved');
  const [scope, setScope] = useState(start && targets?.[start]?.id ? start : scopes[0]);
  // Excel ملخص صفوف من الخادم (مسجَّل)، فلا معنى له لمبادرة واحدة
  const formats = allowedFormats(who).filter((f) => scope !== 'initiative' || f !== 'excel');
  const format = formats.includes(picked) ? picked : formats[0];
  const [d, setD] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [run, setRun] = useState(null);
  const ac = useRef(null);
  const t = targets[scope];
  useEscape(() => { if (!sheet && !run?.busy) onClose(); });
  // طلب الدفعة أو الجهة: كل الحالات، والمحتوى والصيغة يحددان مجتمعه وأهليته في الخادم (Excel ملخص الصفوف بلا محتوى)
  const ask = (extra = {}) => ({
    ...(scope === 'cohort' ? { cohort_id: t.id } : { scope: 'organization', organization_id: t.id }), include: 'all',
    ...(format === 'excel' ? {} : { content }), format, ...extra,
  });
  // العد المسبق عند الفتح وعند تغيير المحتوى أو الصيغة: count_only فلا يُكتب سطر cohort_export لتصدير لم يقع، والصفوف عند «تصدير»
  useEffect(() => {
    setD(null);
    if (scope === 'initiative') {
      const p = splitEligible([t.row || { participant_id: t.id, full_name: t.name, doc_status: 'approved' }], format);
      setD({ success: true, ok: p.ok.length, skipped: p.skipped, rows: p.ok });
      return undefined;
    }
    let live = true;
    L('admin.cohort-export', ask({ count_only: true }))
      .then((x) => live && setD(x?.success ? { ...x, ok: (x.counts?.approved || 0) + (x.counts?.preview || 0), skipped: x.skipped || [] } : x))
      .catch((e) => live && setD({ success: false, message: e?.message || 'تعذر التحميل' }));
    return () => { live = false; };
  }, [scope, t?.id, content, format]);
  const ok = d?.success ? d.ok || 0 : 0;
  const skipped = d?.success ? d.skipped || [] : [];
  const frame = scope === 'initiative' ? (t.row?.organization || '') : t.name;
  const options = docOptionsFor({ content, annexes, format, who });
  const fail = (message) => setRun({ report: { failed: [{ participant_id: 'x', full_name: '', message }], files: [] } });
  const go = async () => {
    if (format === 'excel') {
      const r = await L('admin.cohort-export', ask());
      if (!r.success) return fail(r.message);
      return setSheet(r.rows);
    }
    ac.current = new AbortController();
    // الصفوف بطلب التصدير نفسه (سطر cohort_export واحد بالصيغة والمحتوى)، ثم أهلية الصيغة من splitEligible نفسها
    let rows = d.rows;
    if (scope !== 'initiative') {
      setRun({ busy: true, p: { done: 0, total: ok, name: '' } });
      const r = await L('admin.cohort-export', ask()).catch((e) => ({ success: false, message: e?.message || 'تعذر التحميل' }));
      if (!r.success) return fail(r.message);
      rows = splitEligible(r.rows || [], format).ok;
    }
    setRun({ busy: true, p: { done: 0, total: rows.length, name: '' } });
    const U = await import('../../src/lib/brand/unified-export.js');
    const preset = options.annex || options.decision || options.appendix ? 'full' : 'send';
    const report = await U.runExport({
      rows, format, content, options, frame, date: todayIso(), signal: ac.current.signal,
      onProgress: (p) => setRun((x) => ({ ...x, p })),
      fetchDoc: (r) => L('admin.doc-export', { participant_id: r.participant_id, preset, options, format, scope, content }),
    });
    setRun({ report });
  };
  if (sheet) {
    return <ExportDialog scope="cohort-initiatives" noun="مبادرة" columns={sheetColumns(sheet)} sets={{ all: sheet, filtered: sheet }}
      meta={{ title: `مبادرات ${t.name || ''}`, subtitle: SCOPE_AR[scope], file: 'Initiatives', kind: 'XLS', sheet: 'ملخص المبادرات' }}
      onClose={() => setSheet(null)} />;
  }
  const radio = (name, val, cur, set, label, extra = {}) => (
    <label className="la-check ux-opt" key={val}><input type="radio" name={name} checked={cur === val} onChange={() => set(val)} {...extra} /> <span>{label}</span></label>
  );
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && !run?.busy && onClose()}>
      <div className="la-form mi-form dy-form cv-form ux-form" role="dialog" aria-modal="true" aria-label={`${verb} المبادرات`} data-testid="unified-export">
        <h3>{verb} المبادرات</h3>
        {run?.report ? (
          <div data-testid="unified-export-report">
            <p>{run.report.cancelled ? 'أُوقف التصدير.' : run.report.saved ? `نُزّل «${run.report.saved}».` : 'لم يُنزّل ملف.'}</p>
            {run.report.failed.length > 0 && <ul>{run.report.failed.map((f) => <li key={f.participant_id}>{f.full_name ? `${f.full_name}: ` : ''}{f.message}</li>)}</ul>}
            <div className="la-row"><button type="button" className="btn-sm ghost" onClick={() => setRun(null)}>رجوع</button><button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button></div>
          </div>
        ) : run?.busy ? (
          <div role="status" aria-live="polite" data-testid="unified-export-progress">
            <p>يُجهز الملف <b>{Math.min(run.p.done + 1, run.p.total)}</b> من <b>{run.p.total}</b>{run.p.name ? <>: {run.p.name}</> : null}</p>
            <progress max={run.p.total || 1} value={run.p.done} />
            <div className="la-row"><button type="button" className="btn-sm ghost" onClick={() => ac.current?.abort()}>إيقاف</button></div>
          </div>
        ) : (
          <>
            {scopes.length > 1 && (
              <fieldset className="la-row" data-testid="unified-export-scope"><legend className="la-muted">النطاق</legend>
                {scopes.map((k) => radio('ux-scope', k, scope, setScope, `${SCOPE_AR[k]}${targets[k].name ? `: ${targets[k].name}` : ''}`))}
              </fieldset>
            )}
            {scopes.length === 1 && <p className="la-muted">النطاق: {SCOPE_AR[scope]}{t.name ? `: ${t.name}` : ''}</p>}
            {format !== 'excel' && (
              <fieldset className="la-row" data-testid="unified-export-content"><legend className="la-muted">المحتوى</legend>
                {EXPORT_CONTENTS.map((k) => radio('ux-content', k, content, setContent, CONTENT_AR[k]))}
              </fieldset>
            )}
            {format !== 'excel' && content === 'annexes' && (
              <fieldset className="la-row"><legend className="la-muted">الملاحق</legend>
                {EXPORT_ANNEXES.map((k) => (
                  <label key={k} className="la-check"><input type="checkbox" checked={annexes.includes(k)} onChange={(e) => setAnnexes((a) => (e.target.checked ? [...a, k] : a.filter((x) => x !== k)))} /> {ANNEX_PICK_AR[k]}</label>
                ))}
              </fieldset>
            )}
            <fieldset className="la-row ux-formats" data-testid="unified-export-format"><legend className="la-muted">الصيغة</legend>
              {formats.map((k) => (
                <label key={k} className={`la-card ux-format${format === k ? ' on' : ''}`}>
                  <input type="radio" name="ux-format" checked={format === k} onChange={() => setFormat(k)} />
                  <b>{FORMAT_AR[k]}</b><small className="la-muted">{FORMAT_HINT_AR[k]}</small>
                </label>
              ))}
            </fieldset>
            {!d ? <Spinner /> : !d.success ? <div className="la-err">{d.message}</div> : (
              <p data-testid="unified-export-count">
                {format === 'excel' ? <>صفوف الملخص <b>{ok}</b>.</> : exportCountAr(ok, skipped, d.counts?.merged || 0)}
              </p>
            )}
            {skipped.length > 0 && format !== 'excel' && (
              <details data-testid="unified-export-skipped"><summary className="la-muted">المستثنون ({skipped.length})</summary>
                <ul>{skipped.map((x) => <li key={x.participant_id}>{x.full_name || '·'}{x.reason ? <span className="la-muted">: {SKIP_REASON_AR[x.reason] || x.reason}</span> : null}</li>)}</ul>
              </details>
            )}
            <div className="la-row">
              <button type="button" className="btn-sm primary" disabled={!d?.success || !ok || (content === 'annexes' && !annexes.length && format !== 'excel')} onClick={go}>{verb}</button>
              {onBook && scope === 'cohort' && <button type="button" className="btn-sm ghost" onClick={onBook}>الكتاب المدمج (PDF)</button>}
              <button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
