// ════════════════════════════════════════════════════════════════
// «تنزيل الوثائق (ZIP)» من قائمة المبادرات (تصور ZIP، اعتمده المالك 2026-12-06)
// ════════════════════════════════════════════════════════════════
// النطاق ما يراه المدير: المحدد، وإلا كل نتائج الفلاتر (من الخادم بالفلاتر نفسها، admin.docs-bundle). المحتوى والصيغة من
// export-plan.js والتنظيم والتقسيم من docs-bundle.js (مصدر واحد مع الخادم)، والتشغيل runBundle بملف لكل مبادرة من
// admin.doc-export وfinalDocument نفسيهما. تأكيد العدد قبل البدء، وتقدم وإيقاف، وقائمة ما تعذّر وإعادة المحاولة له وحده.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { date, L } from './leaders.js';
import { useEscape } from './ui.jsx';
import { allowedFormats, ANNEX_PICK_AR, CONTENT_AR, docOptionsFor, EXPORT_ANNEXES, EXPORT_CONTENTS, FORMAT_AR, FORMAT_HINT_AR, splitEligible } from '../../supabase/functions/leaders-api/export-plan.js';
import { BUNDLE_AR, BUNDLE_LAYOUTS, bundleScope, chunks, cleanTemplate, DEFAULT_TEMPLATE, DOC_CHAPTER_AR, DOC_OMITTABLE, LAYOUT_AR, partSizeFor, sameTemplate, viewOptions } from '../../supabase/functions/leaders-api/docs-bundle.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

/** الزر بجانب زر Excel: «وثائق المحدد (k)» أو «وثائق كل النتائج (N)». عند الصفر كزر Excel (المرحلة 15): بلا «(0)»، والسبب في title وsr-only */
export function DocsBundleButton({ filters, selectedIds = [], selectedAll = false, total = 0, canWrite = false, className = 'refresh-btn' }) {
  const [open, setOpen] = useState(false);
  const picked = !selectedAll && selectedIds.length > 0;
  const n = picked ? selectedIds.length : total;
  return (
    <>
      <button className={className} type="button" data-testid="docs-bundle" aria-disabled={!n ? 'true' : undefined} title={!n ? BUNDLE_AR.empty : undefined} onClick={() => { if (n) setOpen(true); }}>
        {n ? BUNDLE_AR.button(n, picked) : BUNDLE_AR.label(picked)}{!n && <span className="sr-only">: {BUNDLE_AR.empty}</span>}
      </button>
      {open && <DocsBundle filters={filters} selectedIds={selectedIds} selectedAll={selectedAll} canWrite={canWrite} onClose={() => setOpen(false)} />}
    </>
  );
}

export default function DocsBundle({ filters = {}, selectedIds = [], selectedAll = false, canWrite = false, onClose }) {
  const who = useMemo(() => ({ kind: 'admin', role: canWrite ? 'admin' : 'viewer' }), [canWrite]);
  const formats = allowedFormats(who).filter((f) => f !== 'excel');
  const [t0, setT] = useState(() => ({ ...DEFAULT_TEMPLATE }));
  // الصيغة كما في النموذج: لا تُستبدل بغيرها، فإن لم تتحها الصلاحية (نموذج اعتمده كاتب بصيغة مميزة) فلا معاينة ولا تنزيل
  const t = cleanTemplate(t0);
  const formatOk = formats.includes(t.format);
  const set = (patch) => setT((x) => ({ ...x, ...patch }));
  const [plan, setPlan] = useState(null); // { rows, total, truncated, cap } بعد طلب العدد
  const [run, setRun] = useState(null);
  const ac = useRef(null);
  useEscape(() => { if (!run?.busy) onClose(); });
  const scope = bundleScope({ selectedIds, selectedAll, filters });
  // غير الكاتب لا يرسل نموذجًا: الخادم يطبق المعتمد (أو الافتراض)
  const body = (extra) => ({ filters: scope.filters, ...(scope.manual ? { ids: scope.ids } : {}), ...(canWrite ? { template: t } : {}), ...extra });
  const split = plan?.rows ? splitEligible(plan.rows, t.format) : null;

  const count = async () => {
    setPlan({ busy: true });
    try {
      const r = await L('admin.docs-bundle', body({ dry: true }));
      setPlan(r.success ? r : { error: r.message || 'تعذّر حساب العدد' });
    } catch (e) { setPlan({ error: e?.message || 'تعذّر حساب العدد' }); }
  };
  // النموذج المعتمد (المرحلة 5): يُحمَّل عند الفتح فتبدأ الإعدادات منه. الكاتب يعدّل ويعتمد قبل التنزيل، وغيره يرى المعتمد ويستعمله
  const [tpl, setTpl] = useState({ loading: true });
  const [saving, setSaving] = useState(false);
  const loadTemplate = async () => {
    try {
      const r = await L('admin.docs-template', {});
      if (!r?.success) return setTpl({ error: r?.message || 'تعذّر تحميل النموذج المعتمد' });
      setTpl(r);
      if (r.template) setT({ ...r.template });
    } catch (e) { setTpl({ error: e?.message || 'تعذّر تحميل النموذج المعتمد' }); }
  };
  const approve = async () => {
    setSaving(true);
    try {
      const r = await L('admin.docs-template-save', { template: t });
      if (r?.success) setTpl(r); else setTpl((x) => ({ ...x, saveError: r?.message || 'تعذّر الاعتماد' }));
    } catch (e) { setTpl((x) => ({ ...x, saveError: e?.message || 'تعذّر الاعتماد' })); } finally { setSaving(false); }
  };
  // العدد والصفوف عند الفتح (بلا تدقيق)، ومنها عينة المعاينة
  useEffect(() => { loadTemplate(); count(); }, []);
  const approvedOk = !!tpl.template && sameTemplate(t, tpl.template);
  // الكاتب ينزّل بالمعتمد وحده؛ وغيره بالمعتمد أو بالافتراض إن لم يُعتمد نموذج بعد
  const ready = !tpl.loading && !tpl.error && formatOk && (canWrite ? approvedOk : true);
  const outside = scope.manual && plan?.rows ? scope.ids.length - plan.total : 0;
  const size = partSizeFor(t.format);
  const options = docOptionsFor({ content: t.content, annexes: t.annexes, format: t.format, who });
  // السبب الوحيد لتعطيل التنزيل أن النموذج لم يُعتمد أو تغيّر بعده: الزر يبقى قابلًا للتركيز (aria-disabled) ويشرح سببه وينقل إلى «اعتماد النموذج»
  const annexMissing = t.content === 'annexes' && !t.annexes.length;
  const onlyApproval = canWrite && !approvedOk && !tpl.loading && !tpl.error && formatOk && !!split?.ok.length && !annexMissing && !run?.busy;
  const goDisabled = !ready || !split?.ok.length || annexMissing || !!run?.busy;
  const [why, setWhy] = useState('');
  useEffect(() => { if (!onlyApproval) setWhy(''); }, [onlyApproval]);
  const approveRef = useRef(null);
  const blockedClick = () => {
    setWhy(tpl.template ? 'اعتمد النموذج أولًا؛ غيّرت الإعدادات بعد الاعتماد' : 'اعتمد النموذج أولًا قبل التنزيل');
    approveRef.current?.focus();
  };
  const go = async (only = null) => {
    if (run?.busy) return;
    // تغذية فورية قبل انتظار الخادم: «يُجهَّز التنزيل…» وإيقاف يلغي طلب البدء، ولا نقر مزدوج
    const start = new AbortController();
    ac.current = start;
    setRun({ busy: true, phase: 'prep' });
    setPlan((x) => (x?.error ? { ...x, error: null } : x));
    try {
      // سطر التدقيق بالنطاق المؤكد نفسه، ثم الوثائق. الإعادة والمتابعة سطر مثله بمعرّفاتها وعلامة retry
      let r;
      try { r = await L('admin.docs-bundle', body(only ? { dry: false, ids: only.map((x) => x.participant_id), retry: true } : { dry: false })); } catch (e) { r = { message: e?.message }; }
      // L لا يقبل إشارة إلغاء، فبعد الإيقاف يُتجاهل الرد
      if (start.signal.aborted) return;
      if (!r?.success) { setRun(null); return setPlan((x) => ({ ...x, error: r?.message || 'تعذّر بدء التنزيل' })); }
      const rows = splitEligible(r.rows, t.format).ok;
      setRun({ busy: true, phase: 'run', p: { done: 0, total: rows.length, name: '', part: 1, parts: chunks(rows, size).length } });
      const U = await import('../../src/lib/brand/unified-export.js');
      const preset = options.annex || options.decision || options.appendix ? 'full' : 'send';
      const report = await U.runBundle({
        rows, format: t.format, content: t.content, options: { ...options, ...viewOptions(t) }, layout: t.layout, date: todayIso(), signal: start.signal,
        onProgress: (p) => setRun((x) => ({ ...x, phase: 'run', p })),
        fetchDoc: (x) => L('admin.doc-export', { participant_id: x.participant_id, preset, options, format: t.format, scope: 'initiative', content: t.content, bundle: true }),
      });
      setRun({ report, rows });
    } catch (e) {
      setRun(null);
      setPlan((x) => ({ ...x, error: e?.message ? `تعذّر التنزيل: ${e.message}` : 'تعذّر التنزيل' }));
    } finally {
      // لا يبقى الحوار مشغولًا بعد أي خطأ، فيغلقه Escape والخلفية
      if (ac.current === start) setRun((x) => (x?.busy ? null : x));
    }
  };
  const stop = () => {
    const prep = run?.phase === 'prep';
    ac.current?.abort();
    if (prep) setRun(null);
  };

  const radio = (name, val, cur, onPick, label) => (
    <label className="la-check ux-opt" key={val}><input type="radio" name={name} checked={cur === val} onChange={() => onPick(val)} /> <span>{label}</span></label>
  );
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && !run?.busy && onClose()}>
      <div className="la-form mi-form dy-form cv-form ux-form db-form" role="dialog" aria-modal="true" aria-label={BUNDLE_AR.title} data-testid="docs-bundle-dialog">
        <h3>{BUNDLE_AR.title}</h3>
        {run?.report ? (
          <div data-testid="docs-bundle-report">
            <p>{run.report.cancelled ? BUNDLE_AR.cancelled(run.report.saved.length, run.report.pending?.length || 0) : run.report.saved.length ? `نُزّل ${run.report.files} وثيقة في ${run.report.saved.length > 1 ? `${run.report.saved.length} أجزاء` : `«${run.report.saved[0]}»`}.` : 'لم يُنزّل ملف.'}</p>
            {run.report.failed.length > 0 && (
              <>
                <p className="la-err">تعذّر {run.report.failed.length}، وهي في الفهرس بسببها:</p>
                <ul data-testid="docs-bundle-failed">{run.report.failed.map((f) => <li key={f.participant_id}>{f.full_name ? `${f.full_name}: ` : ''}{f.message}</li>)}</ul>
              </>
            )}
            <div className="la-row">
              {(run.report.failed.length > 0 || run.report.pending?.length > 0) && (
                <button type="button" className="btn-sm primary" data-testid="docs-bundle-retry" onClick={() => go([...(run.report.pending || []), ...run.rows.filter((r) => run.report.failed.some((f) => f.participant_id === r.participant_id))])}>{run.report.cancelled ? 'متابعة ما لم يُنزَّل' : 'إعادة المحاولة للمتعذرة'}</button>
              )}
              <button type="button" className="btn-sm ghost" onClick={() => setRun(null)}>رجوع</button>
              <button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button>
            </div>
          </div>
        ) : run?.busy ? (
          <div role="status" aria-live="polite" data-testid="docs-bundle-progress">
            {run.phase === 'prep' || !run.p ? (
              <>
                <p data-testid="docs-bundle-prep">يُجهَّز التنزيل…</p>
                <progress />
              </>
            ) : (
              <>
                <p>يُجهز الملف <b>{Math.min(run.p.done + 1, run.p.total)}</b> من <b>{run.p.total}</b>{run.p.parts > 1 ? <> · الجزء {run.p.part} من {run.p.parts}</> : null}{run.p.name ? <>: {run.p.name}</> : null}</p>
                <progress max={run.p.total || 1} value={run.p.done} />
              </>
            )}
            <div className="la-row"><button type="button" className="btn-sm ghost" data-testid="docs-bundle-stop" onClick={stop}>إيقاف</button></div>
          </div>
        ) : (
          <div className="db-cols">
            <div className="db-settings">
              <p className="la-muted">النطاق: {scope.manual ? `المحدد (${scope.ids.length})` : 'كل نتائج الفلاتر الحالية'}</p>
              <p className="la-muted" data-testid="docs-bundle-template">{tpl.loading ? 'يُحمَّل النموذج المعتمد…' : tpl.error ? tpl.error : tpl.approved ? BUNDLE_AR.approvedBy(tpl.approved.by, date(tpl.approved.at)) : BUNDLE_AR.noTemplate}{!canWrite ? ` · ${BUNDLE_AR.readOnly}` : ''}</p>
              <fieldset className="db-edit" disabled={!canWrite || tpl.loading}>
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
              {t.content !== 'card' && (
                <fieldset className="la-row" data-testid="docs-bundle-view"><legend className="la-muted">بنود العرض <small>(ما يظهر من الوثيقة، والترتيب ثابت)</small></legend>
                  <label className="la-check"><input type="checkbox" checked={t.toc} onChange={(e) => set({ toc: e.target.checked })} /> الفهرس</label>
                  {DOC_OMITTABLE.map((k) => (
                    <label key={k} className="la-check"><input type="checkbox" checked={!t.omit.includes(k)} onChange={(e) => set({ omit: e.target.checked ? t.omit.filter((x) => x !== k) : [...t.omit, k] })} /> {DOC_CHAPTER_AR[k]}</label>
                  ))}
                </fieldset>
              )}
              <fieldset className="la-row ux-formats" data-testid="docs-bundle-format"><legend className="la-muted">الصيغة</legend>
                {formats.map((k) => (
                  <label key={k} className={`la-card ux-format${t.format === k ? ' on' : ''}`}>
                    <input type="radio" name="db-format" checked={t.format === k} onChange={() => set({ format: k })} />
                    <b>{FORMAT_AR[k]}</b><small className="la-muted">{FORMAT_HINT_AR[k]}</small>
                  </label>
                ))}
              </fieldset>
              <fieldset className="la-row" data-testid="docs-bundle-layout"><legend className="la-muted">التنظيم</legend>
                {BUNDLE_LAYOUTS.map((k) => radio('db-layout', k, t.layout, (v) => set({ layout: v }), LAYOUT_AR[k]))}
              </fieldset>
              </fieldset>
              {!formatOk && !tpl.loading && <p className="la-err" role="status" data-testid="docs-bundle-format-blocked">{BUNDLE_AR.formatBlocked}</p>}
              {canWrite && !tpl.loading && !approvedOk && <p className="la-err" role="status" data-testid="docs-bundle-stale">{tpl.template ? BUNDLE_AR.changed : 'اعتمد النموذج أولًا، فيُطبَّق على كل تنزيل'}</p>}
              {tpl.saveError && <div className="la-err">{tpl.saveError}</div>}
              {plan?.error && <div className="la-err">{plan.error}</div>}
              {split && (
                <div data-testid="docs-bundle-confirm" role="status">
                  <p>{BUNDLE_AR.confirm(split.ok.length, split.skipped.length, chunks(split.ok, size).length, size)}</p>
                  {outside > 0 && <p className="la-err" data-testid="docs-bundle-outside">{BUNDLE_AR.outside(outside)}</p>}
                  {plan.truncated && <p className="la-err">{BUNDLE_AR.capped(plan.cap, plan.total)}</p>}
                  {split.skipped.length > 0 && (
                    <details><summary className="la-muted">المستثنون ({split.skipped.length})</summary><ul>{split.skipped.map((x) => <li key={x.participant_id}>{x.full_name || '·'}</li>)}</ul></details>
                  )}
                </div>
              )}
              {onlyApproval && why && <p className="la-err" id="docs-bundle-why" data-testid="docs-bundle-why">{why}</p>}
              <p className="la-muted">كل {size} وثيقة في جزء مستقل، وفي كل جزء فهرس بالملفات وحالتها.</p>
              <div className="la-row">
                {plan?.error && <button type="button" className="btn-sm ghost" onClick={count}>أعد المحاولة</button>}
                {canWrite && <button type="button" className={`btn-sm ${approvedOk ? 'ghost' : 'primary'}`} data-testid="docs-bundle-approve" ref={approveRef} disabled={saving || tpl.loading || approvedOk || (t.content === 'annexes' && !t.annexes.length)} onClick={approve}>{saving ? 'يُعتمد…' : approvedOk ? 'النموذج معتمد' : 'اعتماد النموذج'}</button>}
                <button type="button" className="btn-sm primary" data-testid="docs-bundle-go"
                  disabled={goDisabled && !onlyApproval} aria-disabled={onlyApproval ? 'true' : undefined} aria-describedby={onlyApproval && why ? 'docs-bundle-why' : undefined}
                  onClick={() => (onlyApproval ? blockedClick() : !goDisabled && go())}>{split ? `تنزيل ${split.ok.length} وثيقة` : 'لحظة…'}</button>
                <button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button>
              </div>
            </div>
            <Preview rows={!formatOk ? [] : split?.ok.length ? split.ok : plan?.rows || []} t={t} options={options} />
          </div>
        )}
      </div>
    </div>
  );
}

// المعاينة الحية (المرحلة 3): وثيقة حقيقية لمبادرة من المجموعة نفسها، بالصيغة والمحتوى والبنود المختارة، من documentFor
// (finalDocument) وdocumentHtml نفسيهما، بعد 300ms من آخر تغيير. الوثيقة تُجلب مرة لكل مبادرة (admin.doc-export) وتُرسم بعدها محليًا
export const PREVIEW_DELAY = 300;
function Preview({ rows, t, options }) {
  const [i, setI] = useState(0);
  const [view, setView] = useState(null);
  const docs = useRef(new Map());
  const n = rows.length;
  const row = n ? rows[((i % n) + n) % n] : null;
  const key = JSON.stringify([row?.participant_id, t, options]);
  useEffect(() => {
    if (!row) return undefined;
    let live = true;
    const h = setTimeout(async () => {
      try {
        let x = docs.current.get(row.participant_id);
        if (!x) {
          x = await L('admin.doc-export', { participant_id: row.participant_id, preset: 'send', options: {}, preview: true });
          if (!x?.success) throw new Error(x?.message || 'تعذّر جلب الوثيقة');
          docs.current.set(row.participant_id, x);
        }
        const [{ documentFor }, { documentHtml }] = await Promise.all([import('../../src/lib/brand/unified-export.js'), import('../../src/lib/brand/doc.js')]);
        const d = await documentFor(x, row, { format: t.format, content: t.content, options: { ...options, ...viewOptions(t) } });
        if (live) setView({ html: documentHtml(d.meta, d.body, { embed: true }) });
      } catch (e) { if (live) setView({ error: e?.message || 'تعذّرت المعاينة' }); }
    }, PREVIEW_DELAY);
    return () => { live = false; clearTimeout(h); };
  }, [key]);
  return (
    <div className="db-preview" data-testid="docs-bundle-preview">
      <div className="la-row db-sample">
        <button type="button" className="btn-sm ghost" disabled={n < 2} onClick={() => setI((x) => x - 1)}>السابق</button>
        <span className="la-muted" data-testid="docs-bundle-sample">{row ? `عينة ${((i % n) + n) % n + 1} من ${n}: ${row.full_name || '·'}${row.initiative ? ` · ${row.initiative}` : ''}` : 'لا عينة بعد'}</span>
        <button type="button" className="btn-sm ghost" disabled={n < 2} onClick={() => setI((x) => x + 1)}>التالي</button>
        <button type="button" className="btn-sm ghost" disabled={n < 2} onClick={() => setI(Math.floor(Math.random() * n))}>عشوائي</button>
      </div>
      {view?.error ? <div className="la-err">{view.error}</div> : view?.html ? <iframe className="db-frame" title="معاينة الوثيقة" srcDoc={view.html} sandbox="allow-same-origin" /> : row ? <p className="la-muted">تُجهز المعاينة…</p> : null}
    </div>
  );
}
