// ورقة القرار على الهاتف في بوابة الخبير (الهاتف أولًا، قرار المالك): لوحة القرار المركزة تُعرض ورقة بملء الشاشة حتى 620px
// (الحد نفسه في styles.css)، ولها مدخل في سجل المتصفح فيغلقها زر الرجوع في أندرويد بدل مغادرة الصفحة. الحاسوب لا يتغير.
import { useEffect, useRef, useState } from 'react';

export const PHONE_SHEET_Q = '(max-width: 620px)';
const TAG = 'xpSheet';

// المتحكم: open يدفع مدخلًا ويستمع للرجوع، وrelease عند الإغلاق من الواجهة يستهلك المدخل بخطوة رجوع واحدة
export function createSheetHistory(win) {
  let handler = null;
  return {
    get active() { return !!handler; },
    open(onBack) {
      if (handler || !win?.history) return false;
      try { win.history.pushState({ ...(win.history.state || {}), [TAG]: true }, ''); } catch { return false; }
      handler = () => { if (!handler) return; win.removeEventListener('popstate', handler); handler = null; onBack(); };
      win.addEventListener('popstate', handler);
      return true;
    },
    release() {
      if (!handler) return false;
      win.removeEventListener('popstate', handler);
      handler = null;
      try { if (win.history.state?.[TAG]) win.history.back(); } catch { /* لا سجل */ }
      return true;
    },
  };
}

export function usePhone(q = PHONE_SHEET_Q) {
  const mq = () => { try { return window.matchMedia(q); } catch { return null; } };
  const [on, setOn] = useState(() => !!mq()?.matches);
  useEffect(() => {
    const m = mq();
    if (!m) return undefined;
    const f = () => setOn(m.matches);
    f();
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, [q]);
  return on;
}

// open: الورقة معروضة على الهاتف. onClose يُستدعى حين يغلقها زر الرجوع
export function useSheetHistory(open, onClose) {
  const ctl = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    ctl.current = ctl.current || createSheetHistory(window);
    const c = ctl.current;
    c.open(() => close.current?.());
    return () => { c.release(); };
  }, [open]);
}

// ما خارج الورقة (الترويسة والتذييل) خامل ومخفي ما دامت مفتوحة، فلا يعلو نصها شيء ولا يصله اللمس أو Tab
export function useSheetShell(on) {
  useEffect(() => {
    if (!on) return undefined;
    const outside = [...document.querySelectorAll('body footer, body header')].filter((el) => !el.closest('[aria-modal="true"]'));
    document.body.classList.add('xp-sheet-open');
    outside.forEach((el) => el.setAttribute('inert', ''));
    return () => { document.body.classList.remove('xp-sheet-open'); outside.forEach((el) => el.removeAttribute('inert')); };
  }, [on]);
}

// حبس Tab داخل الورقة على الهاتف (aria-modal): من آخر عنصر قابل للتركيز إلى أوله وبالعكس
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
export function trapTab(e, root) {
  if (e.key !== 'Tab' || !root) return;
  const els = [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[hidden]') && el.checkVisibility?.() !== false);
  if (!els.length) return;
  const first = els[0];
  const last = els[els.length - 1];
  const at = root.ownerDocument.activeElement;
  if (e.shiftKey && (at === first || !root.contains(at) || at === root.querySelector('[tabindex="-1"]'))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}

// اختصارات لوحة البطاقة في الحاسوب (سرعة القرار، قرار المالك 2026-12-13): A اعتمد، R ملاحظة الإعادة، J وK التالية والسابقة،
// ? قائمة الاختصارات، Esc أغلق. الكتابة في حقل لا تُقرأ اختصارًا (إلا Esc)، ولا تُقرأ مع Ctrl أو Alt أو Meta. الحروف بموضعها (e.code)
// فتعمل باللوحة العربية كذلك. الهاتف بلا اختصارات أصلًا (لا يُستدعى عليه)
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
export function cardKey(e) {
  if (!e) return null;
  if (e.isComposing) return null;
  if (e.key === 'Escape') return 'close';
  // ضغطة ممسوكة لا تكرر القرار: A الممسوكة كانت ستعتمد البطاقة ثم ترسل معلّقها فورًا عند التالية فيضيع التراجع
  if (e.repeat) return null;
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  const t = e.target;
  if (t && (TYPING_TAGS.has(String(t.tagName || '').toUpperCase()) || t.isContentEditable === true)) return null;
  if (e.key === '?' || e.key === '؟' || (e.code === 'Slash' && e.shiftKey)) return 'help';
  if (e.shiftKey) return null;
  const is = (c, ch) => e.code === c || e.key === ch || e.key === ch.toUpperCase();
  if (is('KeyA', 'a')) return 'approve';
  if (is('KeyR', 'r')) return 'note';
  if (is('KeyJ', 'j')) return 'next';
  if (is('KeyK', 'k')) return 'prev';
  return null;
}
