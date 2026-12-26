// ════════════════════════════════════════════════════════════════
// مسودة ما كُتب ولم يُحفظ: تبقى في هذه النافذة وحدها، وتعود عند الرجوع إلى الشاشة، وتُمسح بعد الحفظ
// ════════════════════════════════════════════════════════════════
// في sessionStorage لا في الجهاز، وباسم صاحب الجلسة، فلا يراها حساب آخر دخل من النافذة نفسها.
import { useCallback, useEffect, useRef, useState } from 'react';
import { session } from './api.js';

const full = (key) => `la.draft.${session.load?.()?.user?.email || ''}.${key}`;
export function readSessionDraft(key) {
  try { return JSON.parse(sessionStorage.getItem(full(key)) || 'null'); } catch { return null; }
}
/** قيمة فارغة (نص بلا حروف أو null) تمسح المسودة */
export function writeSessionDraft(key, v) {
  const empty = v === null || v === undefined || (typeof v === 'string' && !v.trim());
  try { if (empty) sessionStorage.removeItem(full(key)); else sessionStorage.setItem(full(key), JSON.stringify(v)); } catch { /* تخزين ممتلئ أو ممنوع */ }
}
export const clearSessionDraft = (key) => writeSessionDraft(key, null);

/**
 * حالة تُحفظ مسودتها: const [text, setText, { clear, restored }] = useSessionDraft(`note.${id}`, '')
 * saved: القيمة المحفوظة على الخادم؛ مساواتها تمسح المسودة. restored: عادت مسودة سابقة (اكتب «استعدنا مسودتك»).
 * clear(v) بعد الحفظ الناجح: يمسح المسودة ويضع v (أو saved). key فارغ: حالة عادية بلا مسودة.
 */
export function useSessionDraft(key, saved = '') {
  const same = (v) => JSON.stringify(v) === JSON.stringify(saved);
  const [st, setSt] = useState(() => { const d = key ? readSessionDraft(key) : null; return d !== null && !same(d) ? { key, v: d, restored: true } : { key, v: saved, restored: false }; });
  // تغيّر الشخص أو البند والشاشة مفتوحة: مسودته هو لا مسودة من قبله
  let cur = st;
  if (st.key !== key) { const d = key ? readSessionDraft(key) : null; cur = d !== null && !same(d) ? { key, v: d, restored: true } : { key, v: saved, restored: false }; setSt(cur); }
  const now = useRef(cur);
  useEffect(() => { now.current = cur; });
  const set = useCallback((x) => {
    const v = typeof x === 'function' ? x(now.current.v) : x;
    now.current = { ...now.current, key, v };
    if (key) writeSessionDraft(key, JSON.stringify(v) === JSON.stringify(saved) ? null : v);
    setSt((s) => ({ ...s, key, v }));
  }, [key, saved]);
  const clear = useCallback((v = saved) => { if (key) clearSessionDraft(key); now.current = { key, v, restored: false }; setSt({ key, v, restored: false }); }, [key, saved]);
  return [cur.v, set, { clear, restored: cur.restored }];
}
