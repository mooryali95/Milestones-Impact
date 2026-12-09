// علامة «مصفوفة التأثير» الفرعية: تُقرأ من مجلد الهوية brand/ نفسه (المصدر الواحد) ولا تُنسخ.
// يستعملها تطبيق المصفوفة (src/) ولوحة الإدارة (admin-app/). تُعرض الملفات الرسمية بألوانها، ويُحذف منها
// مستطيل الخلفية وحده وتُقص مسافتها الآمنة لتأخذ لون السطح الذي تقع عليه (على نهج leaders-app/src/BrandMark.jsx).
import React from 'react';
import horizontalDark from '../../brand/sub-brands/impact-matrix/svg/impact-matrix-horizontal-dark.svg?raw';
import symbolDark from '../../brand/sub-brands/impact-matrix/svg/impact-matrix-symbol-dark.svg?raw';
import symbolLight from '../../brand/sub-brands/impact-matrix/svg/impact-matrix-symbol-light.svg?raw';

export const IMPACT_MATRIX_NAME = 'مصفوفة التأثير، Impact Matrix، من Milestone Impact';

// يحذف مستطيل الخلفية الأول ومقاسات العرض الثابتة، ويضع صندوق عرض يقص المسافة الآمنة
export function plainMark(svg, viewBox) {
  return svg
    .replace(/<rect width="[\d.]+" height="[\d.]+" fill="#[0-9A-Fa-f]{6}"\/>/, '')
    .replace(/ width="\d+" height="\d+"/, '')
    .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}" focusable="false" aria-hidden="true"`);
}

const H_DARK = plainMark(horizontalDark, '16 16 250.12 64');
// المعيَّن المقسوم أربعًا وحده، بهامش نصف سُمك الخط
const S_BOX = '23.4 23.4 49.2 49.2';
const S_DARK = plainMark(symbolDark, S_BOX);
const S_LIGHT = plainMark(symbolLight, S_BOX);

// الشعار الأفقي للسطح الداكن، ويحمل «by Milestone Impact» في داخله
export function ImpactMatrixLogo({ className = '', label = IMPACT_MATRIX_NAME }) {
  return <span className={`mx-logo ${className}`.trim()} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: H_DARK }} />;
}

// الرمز وحده بجوار اسم مكتوب: زخرفي فلا يقرؤه قارئ الشاشة. onDark للسطح الداكن، وإلا فنسق السطح الفاتح
export function ImpactMatrixSymbol({ className = '', onDark = false }) {
  return <span className={`mx-symbol ${className}`.trim()} aria-hidden="true" dangerouslySetInnerHTML={{ __html: onDark ? S_DARK : S_LIGHT }} />;
}
