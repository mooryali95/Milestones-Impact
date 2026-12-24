// طلب إعادة القياس لمن رحلته مفتوحة: نص الخادم نفسه (retake.js). في الرحلة، وفوق صفحة الدفع لمن لم يكمل رسمه بعد
import React from 'react';

export default function RetakeOpen({ retake, onGo }) {
  if (!retake || !onGo) return null;
  return (
    <div className="card retake-card" role="alert" data-testid="retake-open">
      <h2>{retake.title}</h2>
      <p>{retake.text}</p>
      <div className="row"><button type="button" className="btn sm" onClick={onGo}>أعد القياس</button></div>
    </div>
  );
}
