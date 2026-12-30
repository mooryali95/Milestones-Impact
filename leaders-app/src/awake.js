// الشاشة لا تنطفئ والقاعة قائمة (Screen Wake Lock): جوال الخبير وهو يقودها، وحاسوب العرض. المتصفح يلغيه حين تُخفى الصفحة فيُطلب ثانية
// عند العودة، وما لا يدعمه يبقى كما كان
import { useEffect } from 'react';

export function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock?.request) return undefined;
    let lock = null, dead = false;
    const ask = () => {
      if (document.hidden || dead) return;
      navigator.wakeLock.request('screen').then((l) => { if (dead) l.release().catch(() => {}); else lock = l; }).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { dead = true; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}); };
  }, [on]);
}
