import React, { useState } from 'react';
import { call } from './api.js';

// «لا يوجد مدير متاح» (القرار 3): زميل أعلى في خانة المدير، أو «ذاتي فقط»، أو العودة إلى خانة المدير
export function NoManager({ data, onChange }) {
  const [error, setError] = useState('');
  const pick = async (choice) => {
    setError('');
    const res = await call('impact.no-manager', { choice });
    if (res.success) onChange(res); else setError(res.message);
  };
  if (data.no_manager === 'self') {
    return <p className="small muted">اخترت «ذاتي فقط»، فيوسم تقريرك بذلك. <button type="button" className="link small" onClick={() => pick(null)}>أدعو مديري أو زميلًا أعلى</button>{error && <span className="bad"> {error}</span>}</p>;
  }
  return (
    <p className="small muted">
      {data.no_manager === 'senior' ? 'تدعو زميلًا أعلى في خانة المدير. ' : 'لا يوجد مدير متاح؟ '}
      {data.no_manager !== 'senior' && <button type="button" className="link small" onClick={() => pick('senior')}>{data.no_manager_options?.senior || 'زميل أعلى أختاره'}</button>}
      {' · '}<button type="button" className="link small" onClick={() => pick('self')}>{data.no_manager_options?.self || 'ذاتي فقط'}</button>
      {error && <span className="bad"> {error}</span>}
    </p>
  );
}
