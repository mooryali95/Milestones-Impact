import { useEffect, useState } from 'react';

// ════════════════════════════════════════════════════════════════
// ارتفاع الترويسة في ‎--topbar-h‎: ليثبت تحتها شريط «تحديث جديد متاح» وشريط «أنت دون اتصال» عند التمرير
// ════════════════════════════════════════════════════════════════
// الترويسة ثابتة أعلى الصفحة وارتفاعها يتغير (الهاتف، شعار الجهة، حافة الشاشة الآمنة)، فلا رقم مكتوب في الأنماط.
// ومعه ‎--strips-h‎: ارتفاع ما ظهر من الشريطين، فتنزل تحته شاشة الدخول ولا تتجاوز طول الشاشة (signin.css).
// بلا ترويسة، أو في متصفح بلا ResizeObserver: القيمة 0 فيثبت الشريطان أعلى الصفحة (styles.css)
export function trackTopbarHeight(win = typeof window === 'undefined' ? null : window) {
  const doc = win?.document;
  const root = doc?.getElementById('root');
  if (!root) return () => {};
  let seen = null;
  let strips = [];
  const height = (el) => (el?.isConnected ? el.getBoundingClientRect().height : 0);
  const set = () => {
    doc.documentElement.style.setProperty('--topbar-h', `${Math.round(height(seen))}px`);
    doc.documentElement.style.setProperty('--strips-h', `${Math.round(strips.reduce((sum, el) => sum + height(el), 0))}px`);
  };
  const ro = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(set) : null;
  const find = () => {
    const el = root.querySelector(':scope > .topbar');
    if (el !== seen) { if (seen) ro?.unobserve(seen); seen = el; if (el) ro?.observe(el); }
    const now = [...root.querySelectorAll(':scope > :is(.update-bar, .offline-bar)')];
    for (const s of strips) if (!now.includes(s)) ro?.unobserve(s);
    for (const s of now) if (!strips.includes(s)) ro?.observe(s);
    strips = now;
    set();
  };
  // الترويسة ابن مباشر للجذر في كل الشاشات (App.jsx)، فيكفي رصد أبنائه المباشرين
  const mo = typeof win.MutationObserver === 'function' ? new win.MutationObserver(find) : null;
  mo?.observe(root, { childList: true });
  find();
  return () => { mo?.disconnect(); ro?.disconnect(); };
}

// الارتفاع نفسه رقمًا لبوابات العروض (الخبير والجهة): يلتصق تحت الترويسة شريط العروض وتقف عنده المراسي.
// وعلى الهاتف شريط العروض وحده لاصق (styles.css)
export function useTopbarHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const tb = document.querySelector('.topbar');
    if (!tb) return undefined;
    const m = () => setH(Math.round(tb.getBoundingClientRect().height || 0));
    m();
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(m);
    ro.observe(tb);
    return () => ro.disconnect();
  }, []);
  return h;
}
