// ════════════════════════════════════════════════════════════════
// سؤال قبل مغادرة صفحة فيها تعديل لم يُحفظ: القائمة الجانبية، والبحث، وأي رابط، وزر الرجوع في المتصفح
// ════════════════════════════════════════════════════════════════
// useUnsavedGuard (ui.jsx) يحرس إغلاق نافذة. وهذا يحرس الصفحة نفسها: يُسمع تغيّر العنوان قبل كل مستمع آخر (capture)، فإن كان
// في الصفحة تعديل أُعيد العنوان كما كان وسُئل المستخدم، ولا تُفكَّك الشاشة قبل جوابه.
// تغيّر ما بعد «?» وحده (فلتر أو تبويب داخل الصفحة نفسها) لا يُسأل عنه هنا.
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { registerUnsaved } from '../../shared/ui/unsaved-registry.js';

const guards = [];
let passUntil = 0;
let asking = false;

/** يسمح بالانتقال التالي بلا سؤال: بعد حفظ ناجح ينقل إلى صفحة أخرى، أو بعد سؤال أُجيب عنه في مكان آخر */
export const allowLeave = (now = Date.now()) => { passUntil = now + 1000; };

const pathOfUrl = (u) => (String(u || '').split('#').slice(1).join('#') || '/').split('?')[0].split('#')[0];
const dirtyGuard = () => [...guards].reverse().find((g) => { const d = g.dirty.current; return typeof d === 'function' ? !!d() : !!d; });

export function onLeaveHash(e, now = Date.now()) {
  if (!e.oldURL || pathOfUrl(e.oldURL) === pathOfUrl(e.newURL)) return;
  if (now < passUntil) { passUntil = 0; return; }
  const g = dirtyGuard();
  if (!g) return;
  e.stopImmediatePropagation();
  const to = window.location.hash;
  window.history.replaceState(window.history.state, '', `#${String(e.oldURL).split('#').slice(1).join('#')}`);
  if (asking) return;
  asking = true;
  Promise.resolve(g.ask.current()).then((ok) => {
    if (!ok) return;
    // العنوان المطلوب يحل محل القيد الذي أعدناه، ثم يُعلن لكل من يقرأ العنوان
    window.history.replaceState(null, '', to);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }).finally(() => { asking = false; });
}

export function registerLeave(g) {
  if (!guards.length) window.addEventListener('hashchange', onLeaveHash, true);
  guards.push(g);
  return () => {
    const i = guards.lastIndexOf(g);
    if (i >= 0) guards.splice(i, 1);
    if (!guards.length) window.removeEventListener('hashchange', onLeaveHash, true);
  };
}

/**
 * dirty: قيمة أو دالة. confirm: من useUI. what: أين التعديل («في الأسعار») ليسمّيه السؤال.
 * يعيد دالة تُنتظر قبل انتقال داخل الصفحة (تبويب أو «رجوع»): true تعني تابع.
 */
export function useLeaveGuard(dirty, confirm, what = '') {
  const latest = useRef(dirty);
  const ask = useRef(null);
  useLayoutEffect(() => {
    latest.current = dirty;
    ask.current = () => confirm(`لديك تعديلات لم تُحفظ${what ? ` ${what}` : ''}. المغادرة دون حفظ؟`, { danger: true, ok: 'مغادرة دون حفظ' });
  });
  useEffect(() => {
    const off = registerLeave({ dirty: latest, ask });
    const unflag = registerUnsaved(() => (typeof latest.current === 'function' ? !!latest.current() : !!latest.current));
    const unload = (e) => {
      const d = latest.current;
      if (!(typeof d === 'function' ? d() : d)) return;
      e.preventDefault(); e.returnValue = '';
    };
    window.addEventListener('beforeunload', unload);
    return () => { off(); unflag(); window.removeEventListener('beforeunload', unload); };
  }, []);
  return useCallback(async () => {
    const d = latest.current;
    if (!(typeof d === 'function' ? d() : d)) return true;
    const ok = await ask.current();
    if (ok) allowLeave();
    return !!ok;
  }, []);
}
