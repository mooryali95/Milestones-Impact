// ════════════════════════════════════════════════════════════════
// رحلة الجهة عند الإدارة: جاهزية دفعتها، وخريطة من يقف عند كل مرحلة
// ════════════════════════════════════════════════════════════════
// الخريطة هي مكوّن بوابة الجهة نفسه (shared/ui/JourneyMap.jsx) ببيانات الخادم نفسها (admin.org-journey)،
// فما تراه الإدارة هو ما يراه مسؤول الجهة، ومعه الأسماء وما ينقص كل شخص. والجاهزية من حقول الدفعة لا من عدّ ثانٍ.
import React, { useCallback, useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner } from '../ui.jsx';
import JourneyMap from '../../../shared/ui/JourneyMap.jsx';

// أين يُضبط كل بند ناقص في ملف الدفعة (تبويباته في cohort-journey.js)، بمفتاح البند من cohort-setup.js
const FIX = {
  members: ['follow', 'أضف الأعضاء'], advisor: ['team', 'عيّن مستشارًا'], period: ['setup', 'اضبط المدة'],
  schedule: ['journey', 'اضبط الجدول'], sessions: ['dates', 'أضف الجلسات'],
};
// data: إن قرأتها صفحة الجهة (لجاهزيتها) تُمرَّر هنا فلا تُقرأ مرتين
export default function OrgJourney({ orgId, canWrite = false, data = undefined, onRetry }) {
  const [own, setD] = useState(null);
  const load = useCallback(() => { setD(null); L('admin.org-journey', { organization_id: orgId }).then(setD); }, [orgId]);
  const given = data !== undefined;
  useEffect(() => { if (!given) load(); }, [given, load]);
  const d = data !== undefined ? data : own;
  if (!d) return <section className="oj-wait"><h2>رحلة الجهة</h2><Spinner /></section>;
  if (!d.success) return <section className="oj-wait"><h2>رحلة الجهة</h2><LoadError message={d.message} onRetry={given ? onRetry : load} /></section>;
  return (
    <section className="oj" aria-labelledby="oj-h">
      <h2 id="oj-h">رحلة الجهة{d.cohort && <> <small>{d.cohort.name}</small></>}</h2>
      {!d.cohort ? (
        <div className="stg-h">
          <p className="stg-m">لا دفعة مفتوحة أو جارية لهذه الجهة: مشاركوها يتبعون الدفعة المفتوحة العامة.</p>
          {canWrite && <a className="stg-act" href={`#/leaders/programs?new=${encodeURIComponent(orgId)}`}>أنشئ دفعة لهذه الجهة</a>}
        </div>
      ) : (
        <>
          <div className="stg-h">
            <p className="stg-m">{d.setup_missing ? `بقي ${d.setup_missing === 1 ? 'بند واحد' : d.setup_missing === 2 ? 'بندان' : `${d.setup_missing} بنود`} لتكتمل جاهزية الدفعة.` : d.setup.some((s) => s.unchecked) ? 'لم تُفحص جلسات الدفعة الآن.' : 'الدفعة مكتملة الإعداد.'} كل إعداداتها في ملفها.</p>
            <span className="stg-line-acts">
              <a className="stg-act" href={`#/leaders/programs/${encodeURIComponent(d.cohort.id)}`}>افتح ملف الدفعة</a>
              {canWrite && <a className="stg-act quiet" href={`#/leaders/programs?new=${encodeURIComponent(orgId)}`}>دفعة جديدة لهذه الجهة</a>}
            </span>
          </div>
          <ul className="stg-rows og-ready oj-setup">
            {d.setup.map((s) => (
              <li key={s.key} className={s.ok ? 'ok' : 'todo'}>
                <i className={`og-dm${s.ok ? ' is-full' : ''}`} aria-hidden="true" />
                <div><b>{s.title}<span className="sr-only">{s.ok ? '، تم' : s.unchecked ? '، لم يُفحص' : '، ناقص'}</span></b><span className="og-det">{s.detail}</span></div>
                {canWrite && !s.ok && !s.unchecked && FIX[s.key] && <a className="stg-act" href={`#/leaders/programs/${encodeURIComponent(d.cohort.id)}?view=${FIX[s.key][0]}`}>{FIX[s.key][1]}</a>}
              </li>
            ))}
          </ul>
        </>
      )}
      {d.journey_map?.stages?.length ? <JourneyMap map={d.journey_map} /> : <p className="stg-m">لا مراحل معرّفة لبرنامج هذه الجهة بعد.</p>}
    </section>
  );
}
