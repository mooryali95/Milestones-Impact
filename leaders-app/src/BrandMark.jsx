// علامة «إدارة المشروعات للقادة» الفرعية: تُقرأ من مجلد الهوية brand/ نفسه (المصدر الواحد) ولا تُنسخ.
// تُعرض الملفات الرسمية كما هي بألوانها، ويُحذف منها مستطيل الخلفية وحده وتُقص مسافتها الآمنة
// لتأخذ لون السطح الذي تقع عليه (المسافة الآمنة يحفظها هامش العنصر في الأنماط).
import React from 'react';
import symbolDark from '../../brand/sub-brands/pm-leaders/svg/pm-leaders-symbol-dark.svg?raw';

export const PM_LEADERS_NAME = 'إدارة المشروعات للقادة';

// يحذف مستطيل الخلفية الأول ومقاسات العرض الثابتة، ويضع صندوق عرض يقص المسافة الآمنة
export function plainMark(svg, viewBox) {
  return svg
    .replace(/<rect width="[\d.]+" height="[\d.]+" fill="#[0-9A-Fa-f]{6}"\/>/, '')
    .replace(/ width="\d+" height="\d+"/, '')
    .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}" focusable="false" aria-hidden="true"`);
}

// المعيَّنات الثلاثة وحدها بلا فراغ حولها
const SYMBOL = plainMark(symbolDark, '22 28 54 39');

// الشعار الأفقي في ملفه (PmLeadersLogo.jsx): تعرضه شاشة الدخول وحدها، فلا يحمل كل فتح للتطبيق ملفيه (نحو 38 ك.ب)

// رمز العلامة في الترويسة الداكنة: زخرفة بجوار اسمها المكتوب، فلا يقرؤه قارئ الشاشة
export function PmLeadersSymbol() {
  return <span className="pm-symbol" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SYMBOL }} />;
}

// شعار المنظومة الأم ولمعته مشتركان مع تطبيق المصفوفة: shared/brand/MasterLink.jsx
export { MasterLink, MASTER_LABEL } from '../../shared/brand/MasterLink.jsx';
