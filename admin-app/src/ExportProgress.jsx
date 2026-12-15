// مؤشر تقدم التنزيل الواحد في الصفحة (src/lib/brand/export-progress.js): بدور status، يبقى بعد إغلاق قائمة «تنزيل ▾»،
// بنسبة حقيقية أو شريط غير محدد بنص المرحلة، ثم رسالة الانتهاء أو التعذر
import React, { useSyncExternalStore } from 'react';
import { exportProgress } from '../../src/lib/brand/export-progress.js';
import { EXPORT_PROGRESS_AR as T } from '../../supabase/functions/leaders-api/labels.js';

export default function ExportProgress({ store = exportProgress }) {
  const st = useSyncExternalStore(store.subscribe, store.get, store.get);
  const on = st.phase !== 'idle';
  return (
    <div className={`xp-bar${on ? ` xp-${st.phase}` : ''}`} role="status" aria-live="polite" aria-label={T.region} data-testid="export-progress" data-phase={st.phase} data-pct={st.pct ?? ''}>
      {on && (
        <>
          <div className="xp-line">
            <span className="xp-text">{st.label ? <b>{st.label}: </b> : null}{st.text}</span>
            {st.pct != null && <span className="xp-pct" data-testid="export-progress-pct">{T.pct(st.pct)}</span>}
            {st.phase !== 'run' && <button type="button" className="btn-sm ghost xp-x" onClick={store.clear}>{T.close}</button>}
          </div>
          {st.phase === 'run' && (st.pct != null
            ? <progress className="xp-meter" max="100" value={st.pct} aria-hidden="true" />
            : <span className="xp-meter xp-indet" aria-hidden="true"><span /></span>)}
          {st.note && <p className="xp-note" data-testid="export-progress-note">{st.note}</p>}
        </>
      )}
    </div>
  );
}
