// شريط الإجراءات الجماعية على المبادرات (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4): «{n} محددة» و«ذكّر» و«أسند مراجعًا» و«اعتمد المحددة».
// كل فعل: معاينة من الخادم (admin.capstones-bulk dry) ثم تأكيد يسمّي من سيُنفَّذ عليه ومن يُستثنى وسببه، ثم تنفيذ بدفعات من 50 بمؤشر تقدم،
// ثم قائمة ما تعذّر و«أعد المحاولة للفاشلة». القواعد والنصوص من capstone-bulk.js، الملف نفسه الذي يقرؤه الخادم وبوابة الخبير.
import React, { useState } from 'react';
import { L } from './leaders.js';
import { useUI } from './ui.jsx';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { BULK_ACTION_AR, BULK_DONE_AR, BULK_SKIP_AR, bulkConfirmAr, REVIEWER_DEFAULT_AR, runBulk } from '../../supabase/functions/leaders-api/capstone-bulk.js';

/** sel: { all: boolean, ids: string[] }، وfilters: فلاتر القائمة حين «كل نتائج الفلتر». reviewers: [{id,name}] لاختيار المراجع
 *  (المعتمدون للرحلة)، ومعهم «أعد إلى المراجع الافتراضي» (DEFAULT_PICK) فيُرسل expert_id: null */
export const DEFAULT_PICK = '__default__';
export default function BulkBar({ sel, total, filters, reviewers = [], canWrite, onClear, onDone, endpoint = 'admin.capstones-bulk', call = L, actions = ['remind', 'assign_reviewer', 'approve'] }) {
  const { toast, confirm } = useUI();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [expert, setExpert] = useState('');
  const n = sel.all ? total : sel.ids.length;
  if (!canWrite || (!n && !result)) return null;
  const target = (ids = null) => (ids ? { ids } : sel.all ? { filters } : { ids: sel.ids });
  const go = async (action, ids = null) => {
    if (action === 'assign_reviewer' && !expert) return toast('اختر المراجع أولًا');
    const body = { op: action, ...target(ids), ...(action === 'assign_reviewer' ? { expert_id: expert === DEFAULT_PICK ? null : expert } : {}) };
    setBusy(true); setResult(null);
    const dry = await call(endpoint, { ...body, dry: true }).catch((e) => ({ success: false, message: e?.message }));
    setBusy(false);
    if (!dry?.success) return toast(dry?.message || 'تعذّرت المعاينة');
    if (!dry.eligible) return toast(`لا شيء يُنفَّذ: ${(dry.skipped || []).length} مستثناة`);
    const names = (dry.names || []).join('، ');
    const lines = [
      ...(names ? [`${names}${dry.eligible > (dry.names || []).length ? ` و${dry.eligible - dry.names.length} غيرها` : ''}`] : []),
      ...(dry.skipped || []).slice(0, 20).map((s) => ({ text: `يُستثنى ${s.name || '—'}: ${BULK_SKIP_AR[s.reason] || s.reason}`, tone: 'warn' })),
      ...((dry.skipped || []).length > 20 ? [`و${dry.skipped.length - 20} مستثناة غيرها`] : []),
    ];
    if (!(await confirm(`${bulkConfirmAr(action, dry)}. متابعة؟`, { lines }))) return;
    setBusy(true); setProgress({ done: 0, total: dry.eligible });
    const r = await runBulk((b) => call(endpoint, b), body, (p) => setProgress({ ...p, total: p.total ?? dry.eligible }));
    setBusy(false); setProgress(null);
    setResult({ action, ...r });
    if (!r.success) toast(r.message);
    else toast(`${BULK_DONE_AR[action]} ${r.done}${r.failed.length ? `، وتعذّر ${r.failed.length}` : ''}`);
    onDone?.(r);
  };
  return (
    <div className="la-row cps-bulk" role="region" aria-label="الإجراءات الجماعية" data-testid="bulk-bar">
      {n > 0 && <b data-testid="bulk-count" aria-live="polite">{countAr(n, 'مبادرة واحدة محددة', 'مبادرتان محددتان', 'مبادرات محددة', 'مبادرة محددة')}</b>}
      {actions.includes('remind') && n > 0 && <button type="button" className="btn-sm" disabled={busy} onClick={() => go('remind')}>{BULK_ACTION_AR.remind}</button>}
      {actions.includes('assign_reviewer') && n > 0 && reviewers.length > 0 && (
        <span className="la-row">
          <select aria-label="المراجع" value={expert} onChange={(e) => setExpert(e.target.value)} disabled={busy}>
            <option value="">اختر المراجع</option>
            {reviewers.map((r) => <option key={r.id} value={r.id}>{r.name || r.id}</option>)}
            <option value={DEFAULT_PICK}>{REVIEWER_DEFAULT_AR}</option>
          </select>
          <button type="button" className="btn-sm" disabled={busy || !expert} onClick={() => go('assign_reviewer')}>{BULK_ACTION_AR.assign_reviewer}</button>
        </span>
      )}
      {actions.includes('approve') && n > 0 && <button type="button" className="btn-sm primary" disabled={busy} onClick={() => go('approve')} data-testid="bulk-approve">{BULK_ACTION_AR.approve}</button>}
      {n > 0 && <button type="button" className="btn-sm ghost" disabled={busy} onClick={onClear}>إلغاء التحديد</button>}
      {progress && <span role="status" aria-live="polite" data-testid="bulk-progress"><progress max={progress.total || 1} value={progress.done} /> {progress.done} من {progress.total}</span>}
      {result && !progress && (
        <div className="cps-bulk-result" data-testid="bulk-result">
          <span role="status">{BULK_DONE_AR[result.action]} {result.done}{result.failed.length ? `، وتعذّر ${result.failed.length}` : ''}</span>
          {result.failed.length > 0 && (
            <>
              <ul className="cps-bulk-failed" data-testid="bulk-failed">{result.failed.map((f) => <li key={f.id}><bdi>{f.name || f.id}</bdi>: {f.error}</li>)}</ul>
              {result.failed.some((f) => f.code !== 403)
                ? <button type="button" className="btn-sm" disabled={busy} data-testid="bulk-retry" onClick={() => go(result.action, result.failed.filter((f) => f.code !== 403).map((f) => f.id))}>أعد المحاولة للفاشلة</button>
                : <span className="muted">ما تعذّر خارج صلاحيتك، فلا تُعاد محاولته</span>}
            </>
          )}
          <button type="button" className="btn-sm ghost" onClick={() => setResult(null)}>إغلاق</button>
        </div>
      )}
    </div>
  );
}
