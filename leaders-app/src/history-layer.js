// طبقة داخل القسم في سجل المتصفح (تدقيق الهاتف، الجولة 2، قرار المالك: لكل العروض، سلوك بلا أثر مرئي): العرض الفرعي (المرئيات،
// المشاركة، فصل المبادرة، النموذج المفتوح في الكتاب، أداة المختبر، درج الاستشارة) مفتاح في history.state بجوار view، فزر الرجوع
// يعيد إلى ما قبله داخل القسم ولا يغادره، والتقدم يعيده. نمط xp-sheet.js وApp.jsx نفسه: pushState مع نشر الحالة القائمة، وpopstate.
// لا مدخل مكرر: فتح عرض وآخر مفتوح يستبدل المدخل، والإغلاق من الواجهة يستهلك المدخل بخطوة رجوع واحدة.
import { useEffect, useRef } from 'react';

export function historyLayer(win, tag) {
  const h = () => win?.history;
  const read = () => { try { const v = h()?.state?.[tag]; return v == null ? null : v; } catch { return null; } };
  return {
    read,
    // يزامن السجل مع القيمة الحالية في الواجهة. يعيد ما فعله: push | replace | back | null
    sync(value) {
      const cur = read();
      const v = value == null || value === false ? null : value;
      if (v === cur) return null;
      try {
        if (v == null) { h().back(); return 'back'; }
        const s = { ...(h().state || {}), [tag]: v };
        if (cur == null) { h().pushState(s, ''); return 'push'; }
        h().replaceState(s, ''); return 'replace';
      } catch { return null; }
    },
  };
}

// value: قيمة قابلة للتسلسل (نص أو رقم) أو null. onPop(v): يُستدعى عند الرجوع أو التقدم بقيمة المدخل الجديد
// restore: عند التركيب، إن كان المدخل الحالي يحمل الطبقة تُعاد (العودة إلى القسم بالرجوع تعيد العرض الفرعي كما تُرك)
export function useHistoryLayer(tag, value, onPop, { restore = true } = {}) {
  const ctl = useRef(null);
  if (!ctl.current && typeof window !== 'undefined') ctl.current = historyLayer(window, tag);
  const pop = useRef(onPop);
  pop.current = onPop;
  const synced = useRef(false);
  useEffect(() => {
    const c = ctl.current;
    if (!c) return undefined;
    const on = () => pop.current?.(c.read());
    window.addEventListener('popstate', on);
    const at = c.read();
    if (restore && at != null && (value == null || value === false)) pop.current?.(at);
    synced.current = true;
    return () => window.removeEventListener('popstate', on);
  }, [tag]);
  const first = useRef(true);
  useEffect(() => {
    const wasFirst = first.current;
    first.current = false;
    if (!synced.current || !ctl.current) return;
    // أول رسم بلا طبقة لا يمس السجل: المدخل الحالي قد يحمل طبقة تُعاد للتو (restore)، أو تُركت عمدًا (restore: false)
    if (wasFirst && (value == null || value === false)) return;
    ctl.current.sync(value);
  }, [value]);
}
