// ════════════════════════════════════════════════════════════════
// بيانات الجهة الناقصة (إجراء مالك، تصور المرحلة 4، H4/H5): جهة العمل الفعلية والدولة لا تُسترجعان آليًا
// (اسم الجهة في الملف يستبدله اسم الجهة الراعية)، فهذه قائمة من ينقصه أحدهما لجمعه منه أو من منسق جهته
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape } from '../ui.jsx';
import { participantsAr } from '../../../supabase/functions/leaders-api/labels.js';
import ExportButton from '../ExportButton.jsx';

export const GAP_AR = { employer: 'جهة العمل', country: 'الدولة' };

export default function EmployerGaps({ onClose, onOpen }) {
  const [r, setR] = useState(null);
  const [only, setOnly] = useState('');
  useEscape(onClose, true);
  useEffect(() => { L('admin.employer-gaps', {}).then(setR); }, []);
  const rows = useMemo(() => (r?.rows || []).filter((x) => !only || x.gaps.includes(only)), [r, only]);
  const cols = [
    { key: 'name', label: 'الاسم', width: 26, get: (x) => x.full_name },
    { key: 'email', label: 'البريد', width: 30, sensitive: true, get: (x) => x.email },
    { key: 'sponsor', label: 'الجهة الراعية', width: 24, get: (x) => x.organization_name },
    { key: 'gaps', label: 'ينقصه', width: 20, get: (x) => x.gaps.map((g) => GAP_AR[g]).join('، ') },
  ];
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form bulk-approve" role="dialog" aria-modal="true" aria-label="بيانات الجهة الناقصة">
        <h3>بيانات الجهة الناقصة</h3>
        <div className="ba-body">
          <p className="la-muted small">جهة العمل الفعلية والدولة لا تُستعادان آليًا: اسم الجهة في الملف يستبدله اسم الجهة الراعية عند الربط. اطلبهما من المشارك (ملفه الشخصي) أو أدخلهما من «تعديل البيانات» في ملفه.</p>
          {!r ? <Spinner /> : !r.success ? <p className="la-err" role="alert">{r.message}</p> : !r.missing ? <p className="la-muted">لا نقص: كل المشاركين المحسوبين لهم جهة عمل ودولة.</p> : (
            <>
              <div className="la-subtabs" role="group" aria-label="ما ينقص">
                <button type="button" className={!only ? 'on' : ''} aria-pressed={!only} onClick={() => setOnly('')}>الكل ({r.missing})</button>
                <button type="button" className={only === 'employer' ? 'on' : ''} aria-pressed={only === 'employer'} onClick={() => setOnly('employer')}>بلا جهة عمل ({r.missing_employer})</button>
                <button type="button" className={only === 'country' ? 'on' : ''} aria-pressed={only === 'country'} onClick={() => setOnly('country')}>بلا دولة ({r.missing_country})</button>
              </div>
              <p className="la-muted small">{participantsAr(rows.length)} من {r.total}{r.capped ? ` (أحدث ${r.limit} فقط)` : ''}.</p>
              <ul className="ba-list">{rows.map((x) => (
                <li key={x.id}><button type="button" className="la-link" onClick={() => onOpen(x.id)}><b>{x.full_name || x.email}</b></button>
                  <small>{x.organization_name ? `${x.organization_name} · ` : ''}ينقصه: {x.gaps.map((g) => GAP_AR[g]).join('، ')}</small></li>
              ))}</ul>
            </>
          )}
        </div>
        <div className="la-row between ba-foot">
          {r?.success && r.missing > 0 && <ExportButton scope="employer-gaps" meta={{ kind: 'PPL', title: 'بيانات الجهة الناقصة', sheet: 'الناقص', file: 'EmployerGaps' }} columns={cols} all={r.rows} filtered={rows} selected={[]} noun="مشارك" />}
          <button className="btn-sm ghost" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}
