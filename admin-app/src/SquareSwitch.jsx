// مفتاح تشغيل مربع بلغة المشهد: زر بدور switch، واسمه نص الصفحة المجاور (labelledBy) أو اسم صريح (label)
import React from 'react';
import './square-switch.css';

export default function SquareSwitch({ id, checked, onChange, disabled = false, label, labelledBy, describedBy }) {
  return (
    <button type="button" role="switch" id={id} className="sq-sw" aria-checked={!!checked} aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy}
      aria-describedby={describedBy} disabled={disabled} onClick={() => onChange(!checked)} />
  );
}
