// نقاط «كاتون» في العمود الجانبي: لكل درجة ثقة ما يكسبه الصواب وما يخسره الخطأ
import React from 'react';
import { CONF_AR, sign, thresholdsSay } from '../katon-view.js';

export default function KatonPoints({ d, canWrite, onEdit }) {
  const p = d.points, check = d.points_check, when = thresholdsSay(check);
  const cell = (n) => (n == null ? 'لم تصل' : <bdi dir="ltr">{sign(n)}</bdi>);
  return (
    <div className="kt-side">
      <h2>النقاط</h2>
      {d.program_name && <p className="stg-m">{d.program_name}</p>}
      {!p ? <p className="stg-late">لم يصل جدول النقاط</p> : (
        <>
          {check && !check.ok && <div className="stg-late" role="alert"><p>جدول النقاط ليس قاعدة تسجيل سليمة.</p>{Array.isArray(check.issues) && check.issues.map((i) => <p key={i}>{i}</p>)}</div>}
          <div className="kt-ph" aria-hidden="true"><span>درجة الثقة</span><span>أصاب</span><span>أخطأ</span></div>
          <ul className="kt-points">{[1, 2, 3].map((c) => <li key={c}><b>{CONF_AR[c]}</b><span><span className="sr-only">، من أصاب </span>{cell(p.right?.[c])}</span><span className="is-off"><span className="sr-only">، ومن أخطأ </span>{cell(p.wrong?.[c])}</span></li>)}</ul>
          {when && <p className="stg-m">{when}</p>}
          {canWrite && d.program_id && <button type="button" className="stg-act" onClick={onEdit}>تعديل النقاط</button>}
        </>
      )}
    </div>
  );
}
