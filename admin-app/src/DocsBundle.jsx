// ════════════════════════════════════════════════════════════════
// «تنزيل الوثائق (ZIP)» من قائمة المبادرات (تصور ZIP، اعتمده المالك 2026-12-06)
// ════════════════════════════════════════════════════════════════
// النطاق ما يراه المدير: المحدد، وإلا كل نتائج الفلاتر (من الخادم بالفلاتر نفسها، admin.docs-bundle). المحتوى والصيغة من
// export-plan.js والتنظيم والتقسيم من docs-bundle.js (مصدر واحد مع الخادم)، والتشغيل runBundle بملف لكل مبادرة من
// admin.doc-export وfinalDocument نفسيهما. تأكيد العدد قبل البدء، وتقدم وإيقاف، وقائمة ما تعذّر وإعادة المحاولة له وحده.
import React, { useMemo, useRef, useState } from 'react';
import { L } from './leaders.js';
import { useEscape } from './ui.jsx';
import { allowedFormats, ANNEX_PICK_AR, CONTENT_AR, docOptionsFor, EXPORT_ANNEXES, EXPORT_CONTENTS, FORMAT_AR, FORMAT_HINT_AR, splitEligible } from '../../supabase/functions/leaders-api/export-plan.js';
import { BUNDLE_AR, BUNDLE_LAYOUTS, BUNDLE_PART, bundleScope, chunks, cleanTemplate, DEFAULT_TEMPLATE, LAYOUT_AR } from '../../supabase/functions/leaders-api/docs-bundle.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

/** الزر بجانب زر Excel: «وثائق المحدد (k)» أو «وثائق كل النتائج (N)» */
export function DocsBundleButton({ filters, selectedIds = [], selectedAll = false, total = 0, canWrite = false, className = 'refresh-btn' }) {
  const [open, setOpen] = useState(false);
  const picked = !selectedAll && selectedIds.length > 0;
  const n = picked ? selectedIds.length : total;
  return (
    <>
      <button className={className} type="button" data-testid="docs-bundle" aria-disabled={!n ? 'true' : undefined} onClick={() => { if (n) setOpen(true); }}>{BUNDLE_AR.button(n, picked)}</button>
      {open && <DocsBundle filters={filters} selectedIds={selectedIds} selectedAll={selectedAll} canWrite={canWrite} onClose={() => setOpen(false)} />}
    </>
  );
}

export default function DocsBundle({ filters = {}, selectedIds = [], selectedAll = false, canWrite = false, onClose }) {
  const who = useMemo(() => ({ kind: 'admin', role: canWrite ? 'admin' : 'viewer' }), [canWrite]);
  const formats = allowedFormats(who).filter((f) => f !== 'excel');
  const [t0, setT] = useState(() => ({ ...DEFAULT_TEMPLATE }));
  const t = cleanTemplate({ ...t0, format: formats.includes(t0.format) ? t0.format : formats[0] });
  const set = (patch) => setT((x) => ({ ...x, ...patch }));
  const [plan, setPlan] = useState(null); // { rows, total, truncated, cap } بعد طلب العدد
  const [run, setRun] = useState(null);
  const ac = useRef(null);
  useEscape(() => { if (!run?.busy) onClose(); });
  const scope = bundleScope({ selectedIds, selectedAll, filters });
  const body = (extra) => ({ filters: scope.filters, ...(scope.manual ? { ids: scope.ids } : {}), template: t, ...extra });
  const split = plan?.rows ? splitEligible(plan.rows, t.format) : null;

  const count = async () => {
    setPlan({ busy: true });
    try {
      const r = await L('admin.docs-bundle', body({ dry: true }));
      setPlan(r.success ? r : { error: r.message || 'تعذّر حساب العدد' });
    } catch (e) { setPlan({ error: e?.message || 'تعذّر حساب العدد' }); }
  };
  const go = async (only = null) => {
    let rows = only;
    if (!rows) {
      // سطر التدقيق الواحد بالنطاق المؤكد نفسه، ثم الوثائق
      const r = await L('admin.docs-bundle', body({ dry: false }));
      if (!r.success) return setPlan({ error: r.message || 'تعذّر بدء التنزيل' });
      rows = splitEligible(r.rows, t.format).ok;
    }
    ac.current = new AbortController();
    setRun({ busy: true, p: { done: 0, total: rows.length, name: '', part: 1, parts: chunks(rows).length } });
    const U = await import('../../src/lib/brand/unified-export.js');
    const options = docOptionsFor({ content: t.content, annexes: t.annexes, format: t.format, who });
    const preset = options.annex || options.decision || options.appendix ? 'full' : 'send';
    const report = await U.runBundle({
      rows, format: t.format, content: t.content, options, layout: t.layout, date: todayIso(), signal: ac.current.signal,
      onProgress: (p) => setRun((x) => ({ ...x, p })),
      fetchDoc: (r) => L('admin.doc-export', { participant_id: r.participant_id, preset, options, format: t.format, scope: 'initiative', content: t.content }),
    });
    setRun({ report, rows });
  };

  const radio = (name, val, cur, onPick, label) => (
    <label className="la-check ux-opt" key={val}><input type="radio" name={name} checked={cur === val} onChange={() => onPick(val)} /> <span>{label}</span></label>
  );
  const stale = () => setPlan(null);
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && !run?.busy && onClose()}>
      <div className="la-form mi-form cv-form ux-form db-form" role="dialog" aria-modal="true" aria-label={BUNDLE_AR.title} data-testid="docs-bundle-dialog">
        <h3>{BUNDLE_AR.title}</h3>
        {run?.report ? (
          <div data-testid="docs-bundle-report">
            <p>{run.report.cancelled ? 'أُوقف التنزيل.' : run.report.saved.length ? `نُزّل ${run.report.files} وثيقة في ${run.report.saved.length > 1 ? `${run.report.saved.length} أجزاء` : `«${run.report.saved[0]}»`}.` : 'لم يُنزّل ملف.'}</p>
            {run.report.failed.length > 0 && (
              <>
                <p className="la-err">تعذّر {run.report.failed.length}، وهي في الفهرس بسببها:</p>
                <ul data-testid="docs-bundle-failed">{run.report.failed.map((f) => <li key={f.participant_id}>{f.full_name ? `${f.full_name}: ` : ''}{f.message}</li>)}</ul>
              </>
            )}
            <div className="la-row">
              {run.report.failed.length > 0 && !run.report.cancelled && (
                <button type="button" className="btn-sm primary" data-testid="docs-bundle-retry" onClick={() => go(run.rows.filter((r) => run.report.failed.some((f) => f.participant_id === r.participant_id)))}>إعادة المحاولة للمتعذرة</button>
              )}
              <button type="button" className="btn-sm ghost" onClick={() => setRun(null)}>رجوع</button>
              <button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button>
            </div>
          </div>
        ) : run?.busy ? (
          <div role="status" aria-live="polite" data-testid="docs-bundle-progress">
            <p>يُجهز الملف <b>{Math.min(run.p.done + 1, run.p.total)}</b> من <b>{run.p.total}</b>{run.p.parts > 1 ? <> · الجزء {run.p.part} من {run.p.parts}</> : null}{run.p.name ? <>: {run.p.name}</> : null}</p>
            <progress max={run.p.total || 1} value={run.p.done} />
            <div className="la-row"><button type="button" className="btn-sm ghost" onClick={() => ac.current?.abort()}>إيقاف</button></div>
          </div>
        ) : (
          <div className="db-cols">
            <div className="db-settings">
              <p className="la-muted">النطاق: {scope.manual ? `المحدد (${scope.ids.length})` : 'كل نتائج الفلاتر الحالية'}</p>
              <fieldset className="la-row" data-testid="docs-bundle-content"><legend className="la-muted">المحتوى</legend>
                {EXPORT_CONTENTS.map((k) => radio('db-content', k, t.content, (v) => set({ content: v }), CONTENT_AR[k]))}
              </fieldset>
              {t.content === 'annexes' && (
                <fieldset className="la-row"><legend className="la-muted">الملاحق</legend>
                  {EXPORT_ANNEXES.map((k) => (
                    <label key={k} className="la-check"><input type="checkbox" checked={t.annexes.includes(k)} onChange={(e) => set({ annexes: e.target.checked ? [...t.annexes, k] : t.annexes.filter((x) => x !== k) })} /> {ANNEX_PICK_AR[k]}</label>
                  ))}
                </fieldset>
              )}
              <fieldset className="la-row ux-formats" data-testid="docs-bundle-format"><legend className="la-muted">الصيغة</legend>
                {formats.map((k) => (
                  <label key={k} className={`la-card ux-format${t.format === k ? ' on' : ''}`}>
                    <input type="radio" name="db-format" checked={t.format === k} onChange={() => { set({ format: k }); stale(); }} />
                    <b>{FORMAT_AR[k]}</b><small className="la-muted">{FORMAT_HINT_AR[k]}</small>
                  </label>
                ))}
              </fieldset>
              <fieldset className="la-row" data-testid="docs-bundle-layout"><legend className="la-muted">التنظيم</legend>
                {BUNDLE_LAYOUTS.map((k) => radio('db-layout', k, t.layout, (v) => set({ layout: v }), LAYOUT_AR[k]))}
              </fieldset>
              {plan?.error && <div className="la-err">{plan.error}</div>}
              {split && (
                <div data-testid="docs-bundle-confirm" role="status">
                  <p>{BUNDLE_AR.confirm(split.ok.length, split.skipped.length, chunks(split.ok).length)}</p>
                  {plan.truncated && <p className="la-err">{BUNDLE_AR.capped(plan.cap, plan.total)}</p>}
                  {split.skipped.length > 0 && (
                    <details><summary className="la-muted">المستثنون ({split.skipped.length})</summary><ul>{split.skipped.map((x) => <li key={x.participant_id}>{x.full_name || '·'}</li>)}</ul></details>
                  )}
                </div>
              )}
              <p className="la-muted">كل {BUNDLE_PART} وثيقة في جزء مستقل، وفي كل جزء فهرس بالملفات وحالتها.</p>
              <div className="la-row">
                {!split
                  ? <button type="button" className="btn-sm primary" data-testid="docs-bundle-count" disabled={plan?.busy || (t.content === 'annexes' && !t.annexes.length)} onClick={count}>{plan?.busy ? 'لحظة…' : 'احسب العدد'}</button>
                  : <button type="button" className="btn-sm primary" data-testid="docs-bundle-go" disabled={!split.ok.length || (t.content === 'annexes' && !t.annexes.length)} onClick={() => go()}>تنزيل {split.ok.length} وثيقة</button>}
                <button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
