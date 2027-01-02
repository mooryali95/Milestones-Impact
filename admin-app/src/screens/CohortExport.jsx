// ════════════════════════════════════════════════════════════════
// تصدير مبادرات الدفعة (تصور 2026-11-27، المرحلة 1): ملخص المعتمد وحده بالنسخة المؤسسية في ملف XLSX
// ════════════════════════════════════════════════════════════════
// الصفوف من admin.cohort-export وحده (بلا بيانات تواصل، والخادم يسجل cohort_export)، والأعمدة والتقسيم من cohort-export.js،
// والملف من نافذة التصدير الموحدة (ExportDialog) بهويتها.
// المرحلة 2: «الكتاب المدمج (PDF)»: كل مبادرة من admin.doc-export وfinalDocument (المصدر الواحد للوثيقة المؤسسية) بالتتابع، عبر
// العامل المتجهي بتذكرتها مع إعادة عند 429، وإلا المتصفح، ثم الدمج بـ pdf-lib بغلاف الدفعة والملخص التنفيذي (src/lib/brand/cohort-export.js).
// كل مجلد من d.volumes ملف مستقل (التقسيم التلقائي)، والإيقاف ممكن في أي لحظة، والمتعذر يُذكر بالاسم.
// المرحلة 3: فهرس في الغلاف بأرقام صفحات تقفز إلى بداية كل مبادرة، وإشارات بمستويين (المبادرة ثم فصولها)، وملف العامل
// يُخزن في IndexedDB ببصمة الوثيقة (docKey) فيعيد الاستئناف ما لم يتغير دون توليد جديد.
// المرحلة 4: ما يتجاوز نحو 80MB أو 600 صفحة يُنزّل أجزاء مرقمة بالغلاف والملخص نفسيهما، وخيار ZIP للمبادرات منفردة.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape } from '../ui.jsx';
import { ExportDialog } from '../ExportButton.jsx';
import { sheetColumns, volumesOf } from '../../../supabase/functions/leaders-api/cohort-export.js';
import { SKIP_REASON_AR } from '../../../supabase/functions/leaders-api/export-plan.js';

/** يبني مجلدًا واحدًا بالتشغيل المشترك (src/lib/brand/cohort-export.js buildVolume) من admin.doc-export */
async function buildVolume(args) {
  const B = await import('../../../src/lib/brand/cohort-export.js');
  return B.buildVolume({ ...args, splitLimits: splitLimits(B), fetchDoc: (r) => L('admin.doc-export', { participant_id: r.participant_id, preset: 'send', options: B.BOOK_OPTIONS }) });
}

/** السقف المعتمد، ويُخفض في الاختبارات الطرفية وحدها عبر window.__MI_COHORT_SPLIT */
function splitLimits(B) {
  const o = typeof window !== 'undefined' ? window.__MI_COHORT_SPLIT : null;
  return o && o.bytes > 0 && o.pages > 0 ? o : B.SPLIT_LIMITS;
}

function BookRunner({ cohort, rows, volumes, zip, onDone }) {
  const [p, setP] = useState({ done: 0, total: rows.length, name: '' });
  const [vol, setVol] = useState(1);
  const [report, setReport] = useState(null);
  const ac = useRef(null);
  useEffect(() => {
    ac.current = new AbortController();
    const signal = ac.current.signal;
    (async () => {
      const failed = [];
      let cancelled = false;
      let files = 0;
      const list = volumes.length ? volumes : [{ n: 1, ids: rows.map((r) => r.participant_id) }];
      for (const v of list) {
        if (signal.aborted) { cancelled = true; break; }
        setVol(v.n);
        const part = rows.filter((r) => v.ids.includes(r.participant_id));
        try {
          const r = await buildVolume({ cohort, rows: part, volume: { n: v.n, of: list.length }, signal, onProgress: setP, zip });
          failed.push(...r.failed);
          files += r.files || 0;
          if (r.cancelled) { cancelled = true; break; }
        } catch (e) { failed.push({ participant_id: `v${v.n}`, full_name: `المجلد ${v.n}`, message: e?.message || String(e) }); }
      }
      setReport({ failed, cancelled, files });
    })();
    return () => ac.current?.abort();
  }, []);
  if (report) {
    return (
      <div data-testid="cohort-book-report">
        <p>{report.cancelled ? 'أُوقف التصدير.' : report.failed.length ? 'اكتمل الكتاب، وتعذرت مبادرات:' : 'اكتمل الكتاب ونُزّل.'}{!report.cancelled && report.files > 1 ? ` نُزّل في ${report.files} أجزاء مرقمة لكبر حجمه.` : ''}</p>
        {report.failed.length > 0 && <ul>{report.failed.map((f) => <li key={f.participant_id}>{f.full_name}: {f.message}</li>)}</ul>}
        <button type="button" className="btn-sm ghost" onClick={onDone}>رجوع</button>
      </div>
    );
  }
  return (
    <div role="status" aria-live="polite" data-testid="cohort-book-progress">
      {p.merging ? <p>يُدمج الكتاب{volumes.length > 1 ? ` (المجلد ${vol} من ${volumes.length})` : ''}…</p>
        : <p>تُجهز المبادرة <b>{Math.min(p.done + 1, p.total)}</b> من <b>{p.total}</b>{volumes.length > 1 ? ` في المجلد ${vol} من ${volumes.length}` : ''}{p.name ? <>: {p.name}</> : null}</p>}
      <progress max={p.total || 1} value={p.done} />
      <div className="la-row"><button type="button" className="btn-sm ghost" onClick={() => ac.current?.abort()}>إيقاف</button></div>
    </div>
  );
}

export default function CohortExport({ cohort, onClose }) {
  const [d, setD] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [book, setBook] = useState(false);
  const [zip, setZip] = useState(false);
  // تصور الوثائق 2026-11-29: فلتر الحالة (المعتمدة افتراضًا، أو الكل)، وتحديد مشاركين بعينهم، وعد مسبق قبل البدء
  const [include, setInclude] = useState('approved');
  const [picked, setPicked] = useState(null);
  useEscape(() => { if (!sheet && !book) onClose(); });
  useEffect(() => { setD(null); setPicked(null); L('admin.cohort-export', { cohort_id: cohort.id, include }).then(setD); }, [cohort.id, include]);
  const all = d?.success ? d.rows : [];
  const rows = useMemo(() => (picked ? all.filter((r) => picked.has(r.participant_id)) : all), [all, picked]);
  const volumes = useMemo(() => (picked ? volumesOf(rows) : d?.volumes || []), [rows, picked, d]);
  const columns = useMemo(() => sheetColumns(rows), [rows]);
  const nApproved = rows.filter((r) => r.doc_status !== 'preview').length;
  const nPreview = rows.length - nApproved;
  const skipped = d?.skipped || [];
  const toggle = (id) => setPicked((cur) => { const n = new Set(cur || all.map((r) => r.participant_id)); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const subtitle = include === 'all' ? 'المبادرات بكل حالاتها، النسخة المؤسسية' : 'المبادرات المعتمدة، النسخة المؤسسية';
  if (sheet) {
    return <ExportDialog scope="cohort-initiatives" noun="مبادرة" columns={columns} sets={{ all: rows, filtered: rows }}
      meta={{ title: `مبادرات ${d.cohort?.name || cohort.name}`, subtitle, file: 'Cohort-Initiatives', kind: 'XLS', sheet: 'ملخص الدفعة' }}
      onClose={() => setSheet(false)} />;
  }
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form dy-form cv-form" role="dialog" aria-modal="true" aria-label={`تصدير مبادرات ${cohort.name}`}>
        <h3>تصدير مبادرات «{cohort.name}»</h3>
        {!book && (
          <fieldset className="la-row cx-include" data-testid="cohort-export-include">
            <legend className="la-muted">الحالة</legend>
            <label className="la-check"><input type="radio" name="cx-include" checked={include === 'approved'} onChange={() => setInclude('approved')} /> المعتمدة وحدها</label>
            <label className="la-check"><input type="radio" name="cx-include" checked={include === 'all'} onChange={() => setInclude('all')} /> الكل (غير المعتمدة مختومة «للاطلاع»)</label>
          </fieldset>
        )}
        {!d ? <Spinner /> : !d.success ? <div className="la-err">{d.message}</div> : (
          <>
            <p className="la-muted">بالنسخة المؤسسية للإرسال، ومن غير بريد أو هاتف للراعي أو المشارك. غير المعتمدة بختم على الغلاف وفي تذييل كل صفحة وعلامة «للاطلاع»، ورمز التحقق للمعتمدة وحدها.</p>
            {rows.length ? (
              <p data-testid="cohort-export-count">معتمدة <b>{nApproved}</b>{include === 'all' ? <> · للاطلاع <b>{nPreview}</b></> : null}{skipped.length ? <> · تُستثنى <b>{skipped.length}</b></> : null}{volumes.length > 1 && <> · تُقسم تلقائيًا إلى <b>{volumes.length}</b> مجلدات</>}.</p>
            ) : <p className="la-muted" data-testid="cohort-export-empty">{include === 'all' ? 'لا وثيقة في هذه الدفعة بعد.' : 'لا مبادرة معتمدة في هذه الدفعة بعد.'}</p>}
            {skipped.length > 0 && !book && (
              <details data-testid="cohort-export-skipped"><summary className="la-muted">المستثنون ({skipped.length})</summary>
                <ul>{skipped.map((x) => <li key={x.participant_id}>{x.full_name || '·'}: {SKIP_REASON_AR[x.reason] || x.reason}</li>)}</ul>
              </details>
            )}
            {all.length > 0 && !book && (
              <details data-testid="cohort-export-pick"><summary className="la-muted">تحديد مشاركين ({rows.length} من {all.length})</summary>
                <ul className="la-list">{all.map((r) => (
                  <li key={r.participant_id}><label className="la-check"><input type="checkbox" checked={!picked || picked.has(r.participant_id)} onChange={() => toggle(r.participant_id)} /> {r.full_name || '·'}{r.initiative ? `: ${r.initiative}` : ''} <span className="la-muted">({r.doc_status === 'preview' ? 'للاطلاع' : 'معتمدة'})</span></label></li>
                ))}</ul>
              </details>
            )}
            {book ? <BookRunner cohort={d.cohort || cohort} rows={rows} volumes={volumes} zip={zip} onDone={() => setBook(false)} /> : (
            <>
            <label className="la-check"><input type="checkbox" checked={zip} disabled={!rows.length} onChange={(e) => setZip(e.target.checked)} /> ومعه المبادرات منفردة (ZIP بأسماء منتظمة وملف بيان)</label>
            <div className="la-row">
              <button type="button" className="btn-sm primary" disabled={!rows.length} onClick={() => setBook(true)}>الكتاب المدمج (PDF)</button>
              <button type="button" className="btn-sm ghost" disabled={!rows.length} onClick={() => setSheet(true)}>ملخص الدفعة (Excel)</button>
              <button type="button" className="btn-sm ghost" onClick={() => onClose()}>إغلاق</button>
            </div>
            </>)}
          </>
        )}
      </div>
    </div>
  );
}
