// الشعار الأفقي لعلامة «إدارة المشروعات للقادة»: من مجلد الهوية brand/ نفسه (المصدر الواحد)، بقاعدة plainMark في BrandMark.jsx.
// في ملفه لأن ملفيه نحو 38 ك.ب ولا تعرضه إلا شاشة الدخول
import React from 'react';
import horizontalLight from '../../brand/sub-brands/pm-leaders/svg/pm-leaders-horizontal-light.svg?raw';
import horizontalDark from '../../brand/sub-brands/pm-leaders/svg/pm-leaders-horizontal-dark.svg?raw';
import { plainMark, PM_LEADERS_NAME } from './BrandMark.jsx';

const H_BOX = '16 16 328.77 64';
const H_LIGHT = plainMark(horizontalLight, H_BOX);
const H_DARK = plainMark(horizontalDark, H_BOX);

// الشعار الأفقي: نسق الفاتح للسطح الفاتح، والداكن للسطح الداكن، والسمة تختار بينهما في الأنماط
export function PmLeadersLogo({ className = '', label = PM_LEADERS_NAME }) {
  return (
    <span className={`pm-logo ${className}`.trim()} role="img" aria-label={label}>
      <span className="pm-logo-on-light" dangerouslySetInnerHTML={{ __html: H_LIGHT }} />
      <span className="pm-logo-on-dark" dangerouslySetInnerHTML={{ __html: H_DARK }} />
    </span>
  );
}
