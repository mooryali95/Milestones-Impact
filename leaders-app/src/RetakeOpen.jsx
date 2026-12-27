// طلب إعادة القياس لمن رحلته مفتوحة: نص الخادم نفسه (retake.js). في الرحلة، وفي صفحة الدفع لمن لم يكمل رسمه بعد.
// زره هادئ: الزر البارز في الصفحتين لخطوته هو، والطلب يقول إن رحلته لا تُغلق به
import React from 'react';

export default function RetakeOpen({ retake, onGo }) {
  if (!retake || !onGo) return null;
  return (
    <div className="retake-card" role="alert" data-testid="retake-open">
      <h2>{retake.title}</h2>
      <p>{retake.text}</p>
      <button type="button" className="btn ghost" onClick={onGo}>أعد القياس</button>
    </div>
  );
}
