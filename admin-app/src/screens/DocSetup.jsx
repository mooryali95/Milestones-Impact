// «إعداد الوثيقة» من رأس المبادرات: اختيار البرنامج ثم نافذة إعداده القائمة نفسها (CapstoneSettings.jsx).
// برنامج واحد يفتحها مباشرة: ما دامت البرامج تُقرأ فالظاهر إطار النافذة نفسها، لا سؤال الاختيار
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useEscape } from '../ui.jsx';
import CapstoneSettings, { DocFrame } from './CapstoneSettings.jsx';

export default function DocSetup({ canWrite, onClose }) {
  const [d, setD] = useState(null);
  const [pick, setPick] = useState(null);
  const load = () => { setD(null); L('admin.programs').then(setD); };
  useEffect(load, []);
  const programs = (d?.programs || []).filter((p) => !p.archived_at);
  const one = pick || (programs.length === 1 ? programs[0] : null);
  useEscape(() => onClose(false), !one);
  if (one) return <CapstoneSettings program={one} canWrite={canWrite} onClose={onClose} />;
  if (!d) return <DocFrame><Spinner /></DocFrame>;
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className="la-form mi-form dy-form ds-pick" role="dialog" aria-modal="true" aria-label="إعداد الوثيقة">
        <h3>{d.success && programs.length ? 'إعداد وثيقة أي برنامج؟' : 'إعداد الوثيقة'}</h3>
        {!d.success ? <LoadError message={d.message} onRetry={load} /> : !programs.length ? <p className="dy-sub">لا برنامج قائمًا. إعداد الوثيقة يتبع برنامجها، فيظهر هنا بعد إنشائه في «البرامج والدفعات».</p> : (
          <ul role="list">{programs.map((p) => (
            <li key={p.id}><button type="button" onClick={() => setPick(p)}><b>{p.name}</b><small>{p.capstone_settings && Object.keys(p.capstone_settings).length ? 'إعداد مخصص' : 'الإعداد الافتراضي'}</small></button></li>
          ))}</ul>
        )}
        <div><button type="button" className="btn-sm" onClick={() => onClose(false)}>إلغاء</button></div>
      </div>
    </div>
  );
}
