// «ابقني داخلًا على هذا الجهاز» في شاشات الدخول الثلاث: معلَّم افتراضًا، ومن أزاله تنتهي جلسته بإغلاق النافذة (api.js)
import React, { useState } from 'react';
import { keepHere, kept } from './api.js';

export default function KeepBox() {
  const [on, setOn] = useState(kept);
  const pick = (v) => { keepHere.set(v); setOn(v); };
  return (
    <label className="keep-box">
      <input type="checkbox" checked={on} onChange={(e) => pick(e.target.checked)} />
      <span>ابقني داخلًا على هذا الجهاز{!on && <small role="status">تنتهي جلستك بإغلاق النافذة، أو بعد 12 ساعة.</small>}</span>
    </label>
  );
}
