// ════════════════════════════════════════════════════════════════
// بيانات الجهة الناقصة (إجراء مالك، تصور المرحلة 4، H4/H5): جهة العمل الفعلية والدولة لا تُسترجعان آليًا
// (اسم الجهة في الملف يستبدله اسم الجهة الراعية)، فهذه قائمة من ينقصه أحدهما لجمعه منه أو من منسق جهته
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner } from '../ui.jsx';
import { Dlg } from '../Daily.jsx';
import { Names } from '../BulkPeople.jsx';
import { participantsAr } from '../../../supabase/functions/leaders-api/labels.js';
import { ExportDialog, exportLabel } from '../ExportButton.jsx';

export const GAP_AR = { employer: 'جهة العمل', country: 'الدولة' };

export default function EmployerGaps({ onClose, onOpen }) {
  const [r, setR] = useState(null);
  const [only, setOnly] = useState('');
  const [exporting, setExporting] = useState(false);
  useEffect(() => { L('admin.employer-gaps', {}).then(setR); }, []);
  const rows = useMemo(() => (r?.rows || []).filter((x) => !only || x.gaps.includes(only)), [r, only]);
  const cols = [
    { key: 'name', label: 'الاسم', width: 26, get: (x) => x.full_name },
    { key: 'email', label: 'البريد', width: 30, sensitive: true, get: (x) => x.email },
    { key: 'sponsor', label: 'الجهة الراعية', width: 24, get: (x) => x.organization_name },
    { key: 'gaps', label: 'ينقصه', width: 20, get: (x) => x.gaps.map((g) => GAP_AR[g]).join('، ') },
  ];
  const some = r?.success && r.missing > 0;
  const tabs = some ? [['', 'الكل', r.missing], ['employer', 'بلا جهة عمل', r.missing_employer], ['country', 'بلا دولة', r.missing_country]] : [];
  return (
    <>
      <Dlg title="بيانات الجهة الناقصة" sub="تُطلب من المشارك، أو تُكتب من «تعديل البيانات» في ملفه." wide onClose={onClose}
        foot={<>
          {some && <button type="button" className="dy-gold" onClick={() => setExporting(true)} disabled={!rows.length}>{exportLabel({ label: 'تصدير Excel', all: r.rows.length, filtered: rows.length }).text}</button>}
          <button type="button" className={some ? 'dy-txt' : 'dy-gold'} onClick={onClose}>إغلاق</button>
        </>}>
        {!r ? <Spinner /> : !r.success ? <p className="dy-note act-err" role="alert">{r.message}</p> : !r.missing ? <p className="dy-note">لا نقص: كل المشاركين المحسوبين لهم جهة عمل ودولة.</p> : (
          <>
            <div className="dy-tabs" role="group" aria-label="ما ينقص">
              {tabs.map(([k, l, n]) => <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}>{l} ({n})</button>)}
            </div>
            <p className="dy-s dy-note">من أصل {participantsAr(r.total)}{r.capped ? `، أحدث ${r.limit} فقط` : ''}</p>
            <Names key={only} rows={rows} onOpen={onOpen} line={(x) => `${x.organization_name ? `${x.organization_name}، ` : ''}ينقصه: ${x.gaps.map((g) => GAP_AR[g]).join('، ')}`} />
          </>
        )}
      </Dlg>
      {exporting && <ExportDialog scope="employer-gaps" meta={{ kind: 'PPL', title: 'بيانات الجهة الناقصة', sheet: 'الناقص', file: 'EmployerGaps' }} columns={cols} sets={{ selected: [], filtered: rows, all: r.rows }} noun="مشارك" onClose={() => setExporting(false)} />}
    </>
  );
}
