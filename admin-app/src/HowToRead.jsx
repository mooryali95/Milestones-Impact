// «كيف تُقرأ»: إفصاح واحد مطوي لكل صفحة يحمل دليلها وشرحها الطويل (طلب المالك: الصفحة مليئة بالكلام)، فلا يقع الشرح بين البيانات.
// لا يحذف معلومة، يطويها. النص من labels.js (HOW_TO_READ_AR)، والنمط نمط «كيف يعمل؟» القائم (la-more)
import React from 'react';
import { HOW_TO_READ_AR } from '../../supabase/functions/leaders-api/labels.js';

export default function HowToRead({ id, children }) {
  return (
    <details className="la-more small muted" data-testid={`how-${id}`}>
      <summary>{HOW_TO_READ_AR.summary}</summary>
      {children}
    </details>
  );
}
