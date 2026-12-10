// علامة «إدارة المشروعات للقادة» الفرعية: تُقرأ من مجلد الهوية brand/ نفسه (المصدر الواحد) ولا تُنسخ.
// تُعرض الملفات الرسمية كما هي بألوانها، ويُحذف منها مستطيل الخلفية وحده وتُقص مسافتها الآمنة
// لتأخذ لون السطح الذي تقع عليه (المسافة الآمنة يحفظها هامش العنصر في الأنماط).
import React, { useCallback, useEffect, useRef } from 'react';
import horizontalLight from '../../brand/sub-brands/pm-leaders/svg/pm-leaders-horizontal-light.svg?raw';
import horizontalDark from '../../brand/sub-brands/pm-leaders/svg/pm-leaders-horizontal-dark.svg?raw';
import symbolDark from '../../brand/sub-brands/pm-leaders/svg/pm-leaders-symbol-dark.svg?raw';

export const PM_LEADERS_NAME = 'إدارة المشروعات للقادة';

// يحذف مستطيل الخلفية الأول ومقاسات العرض الثابتة، ويضع صندوق عرض يقص المسافة الآمنة
export function plainMark(svg, viewBox) {
  return svg
    .replace(/<rect width="[\d.]+" height="[\d.]+" fill="#[0-9A-Fa-f]{6}"\/>/, '')
    .replace(/ width="\d+" height="\d+"/, '')
    .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}" focusable="false" aria-hidden="true"`);
}

const H_BOX = '16 16 328.77 64';
const H_LIGHT = plainMark(horizontalLight, H_BOX);
const H_DARK = plainMark(horizontalDark, H_BOX);
// المعيَّنات الثلاثة وحدها بلا فراغ حولها
const SYMBOL = plainMark(symbolDark, '22 28 54 39');

// الشعار الأفقي: نسق الفاتح للسطح الفاتح، والداكن للسطح الداكن، والسمة تختار بينهما في الأنماط
export function PmLeadersLogo({ className = '', label = PM_LEADERS_NAME }) {
  return (
    <span className={`pm-logo ${className}`.trim()} role="img" aria-label={label}>
      <span className="pm-logo-on-light" dangerouslySetInnerHTML={{ __html: H_LIGHT }} />
      <span className="pm-logo-on-dark" dangerouslySetInnerHTML={{ __html: H_DARK }} />
    </span>
  );
}

// رمز العلامة في الترويسة الداكنة: زخرفة بجوار اسمها المكتوب، فلا يقرؤه قارئ الشاشة
export function PmLeadersSymbol() {
  return <span className="pm-symbol" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SYMBOL }} />;
}

// شعار المنظومة الأم في آخر الترويسة الداكنة (نسق العلامة المؤيَّدة): رابط إلى الموقع الأم في تبويب جديد.
// لمعة ذهبية هادئة على معيّنه مرة عند التحميل، وتُعاد عند التحويم أو التركيز فقط، ولا شيء منها مع تقليل الحركة (الأنماط)
export const MASTER_LABEL = 'Milestone Impact — المنظومة الأم (يفتح في تبويب جديد)';
// بلا href (صفحات الرمز التي تصل غير المشاركين بالبريد): الشعار صورة لا رابط، فلا مخرج من الصفحة
export function MasterLink({ src, href = null }) {
  const ref = useRef(null);
  const glint = useCallback(() => {
    const n = ref.current;
    if (!n) return;
    n.classList.remove('is-glint');
    void n.offsetWidth; // يعيد تشغيل الحركة من أولها
    n.classList.add('is-glint');
  }, []);
  useEffect(() => { glint(); }, [glint]);
  if (!href) return <span ref={ref} className="topbar-mi" onMouseEnter={glint} onAnimationEnd={(e) => e.currentTarget.classList.remove('is-glint')}><img src={src} alt="Milestone Impact" /></span>;
  return (
    <a ref={ref} className="topbar-logo topbar-mi" href={href} target="_blank" rel="noopener" aria-label={MASTER_LABEL}
      onMouseEnter={glint} onFocus={glint} onAnimationEnd={(e) => e.currentTarget.classList.remove('is-glint')}>
      <img src={src} alt="" />
    </a>
  );
}
