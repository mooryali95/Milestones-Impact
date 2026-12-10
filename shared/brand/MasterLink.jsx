// شعار المنظومة الأم في نسق «العلامة المؤيَّدة»، مشترك بين تطبيق القادة (leaders-app) وتطبيق المصفوفة (src/).
// الصورة يمررها كل تطبيق (src)، واللمعة في shared/css/master-glint.css.
import React, { useCallback, useEffect, useRef } from 'react';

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
