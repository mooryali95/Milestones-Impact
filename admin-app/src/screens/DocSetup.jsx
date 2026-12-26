// «إعداد الوثيقة» من رأس المبادرات: اختيار البرنامج ثم نافذة إعداده القائمة نفسها (CapstoneSettings.jsx). برنامج واحد يفتحها مباشرة
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useEscape } from '../ui.jsx';
import CapstoneSettings from './CapstoneSettings.jsx';

export default function DocSetup({ canWrite, onClose }) {
  const [d, setD] = useState(null);
  const [pick, setPick] = useState(null);
  const load = () => { setD(null); L('admin.programs').then(setD); };
  useEffect(load, []);
  const programs = (d?.programs || []).filter((p) => !p.archived_at);
  const one = pick || (programs.length === 1 ? programs[0] : null);
  useEscape(() => onClose(false), !one);
  if (one) return <CapstoneSettings program={one} canWrite={canWrite} onClose={onClose} />;
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className="la-form mi-form dy-form ds-pick" role="dialog" aria-modal="true" aria-label="إعداد الوثيقة">
        <h3>إعداد وثيقة أي برنامج؟</h3>
        {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} /> : (
          <ul role="list">{programs.map((p) => (
            <li key={p.id}><button type="button" onClick={() => setPick(p)}><b>{p.name}</b><small>{p.capstone_settings && Object.keys(p.capstone_settings).length ? 'إعداد مخصص' : 'الإعداد الافتراضي'}</small></button></li>
          ))}</ul>
        )}
        <div><button type="button" className="btn-sm" onClick={() => onClose(false)}>إلغاء</button></div>
      </div>
    </div>
  );
}
