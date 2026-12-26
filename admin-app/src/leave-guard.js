// ════════════════════════════════════════════════════════════════
// سؤال قبل مغادرة صفحة فيها تعديل لم يُحفظ: القائمة الجانبية، والبحث، وأي رابط، وزر الرجوع في المتصفح
// ════════════════════════════════════════════════════════════════
// useUnsavedGuard (ui.jsx) يحرس إغلاق نافذة. وهذا يحرس الصفحة نفسها: يُسمع تغيّر العنوان قبل كل مستمع آخر (capture)، فإن كان
// في الصفحة تعديل أُعيد العنوان كما كان وسُئل المستخدم، ولا تُفكَّك الشاشة قبل جوابه.
// تغيّر ما بعد «?» وحده (فلتر أو تبويب داخل الصفحة نفسها) لا يُسأل عنه هنا.
// موضع كل قيد في سجل المتصفح يُكتب في حالته (laPos)، فيُعرف الرجوع من الرابط الجديد: الرجوع يُعاد بالتقدم مثله، فلا يُكتب
// عنوان هذه الصفحة فوق عنوان الصفحة السابقة.
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { registerUnsaved } from '../../shared/ui/unsaved-registry.js';

const guards = [];
let passUntil = 0;
let asking = false;
let here = 0;          // موضع القيد المعروض
let restoring = false; // تقدم أو رجوع نعيد به القيد، فلا يُعلن لأحد

/** يسمح بالانتقال التالي بلا سؤال: بعد حفظ ناجح ينقل إلى صفحة أخرى، أو بعد سؤال أُجيب عنه في مكان آخر */
export const allowLeave = (now = Date.now()) => { passUntil = now + 1000; };
/** حالة القيد التي تبقى حين يُستبدل عنوانه (route.js) */
export const keptPos = () => { const p = window.history.state?.laPos; return Number.isInteger(p) ? { laPos: p } : null; };

const hashOf = (u) => `#${String(u || '').split('#').slice(1).join('#')}`;
const pathOfUrl = (u) => (hashOf(u).slice(1) || '/').split('?')[0].split('#')[0];
const val = (d) => (typeof d.current === 'function' ? !!d.current() : !!d.current);
const dirtyGuard = () => [...guards].reverse().find((g) => val(g.dirty));
const passed = (now) => { if (now >= passUntil) return false; passUntil = 0; return true; };

function settle() {
  const p = keptPos();
  if (p) { here = p.laPos; return; }
  here += 1;
  window.history.replaceState({ ...window.history.state, laPos: here }, '', window.location.href);
}

const askOnce = (g, yes, no = () => {}) => {
  if (asking) { no(); return; }
  asking = true;
  Promise.resolve(g.ask.current()).then((ok) => { asking = false; if (ok) yes(); else no(); }, () => { asking = false; no(); });
};

export function onLeaveHash(e, now = Date.now()) {
  if (restoring) { restoring = false; e.stopImmediatePropagation(); return; }
  if (!e.oldURL || pathOfUrl(e.oldURL) === pathOfUrl(e.newURL) || passed(now)) { settle(); return; }
  const g = dirtyGuard();
  if (!g) { settle(); return; }
  e.stopImmediatePropagation();
  const to = window.location.hash, pos = keptPos()?.laPos;
  if (pos != null && pos !== here) {
    const step = pos - here;
    restoring = true;
    window.history.go(-step);
    askOnce(g, () => { allowLeave(); window.history.go(step); });
    return;
  }
  // رابط جديد: قيده يحمل عنوان هذه الصفحة حتى يُجاب، ثم يأخذ المطلوب أو يُزال
  window.history.replaceState({ laPos: here + 1 }, '', hashOf(e.oldURL));
  askOnce(g, () => {
    window.history.replaceState({ laPos: here + 1 }, '', to);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, () => window.history.back());
}

/** انتقال يستبدل العنوان (route.js): run ينفّذه الآن، أو بعد موافقة من في صفحته تعديل */
export function holdReplace(next, run, now = Date.now()) {
  const g = pathOfUrl(next) === pathOfUrl(window.location.hash) || passed(now) ? null : dirtyGuard();
  if (g) askOnce(g, run); else run();
}

// مستمع واحد من أول تحميل: يعرف مواضع كل الصفحات، لا صفحات النماذج وحدها
if (typeof window !== 'undefined' && window.addEventListener) {
  const p = keptPos();
  if (p) here = p.laPos;
  window.addEventListener('hashchange', onLeaveHash, true);
}

export function registerLeave(g) {
  guards.push(g);
  if (!keptPos()) window.history.replaceState({ ...window.history.state, laPos: here }, '', window.location.href);
  return () => { const i = guards.lastIndexOf(g); if (i >= 0) guards.splice(i, 1); };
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
    const unflag = registerUnsaved(() => val(latest));
    const unload = (e) => { if (val(latest)) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', unload);
    return () => { off(); unflag(); window.removeEventListener('beforeunload', unload); };
  }, []);
  return useCallback(async () => {
    if (!val(latest)) return true;
    const ok = await ask.current();
    if (ok) allowLeave();
    return !!ok;
  }, []);
}
