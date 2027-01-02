// ════════════════════════════════════════════════════════════════
// مسودة ما كُتب ولم يُحفظ: تبقى في هذه النافذة وحدها، وتعود عند الرجوع إلى الشاشة، وتُمسح بعد الحفظ
// ════════════════════════════════════════════════════════════════
// في sessionStorage لا في الجهاز، وباسم صاحب الجلسة، فلا يراها حساب آخر دخل من النافذة نفسها.
import { useCallback, useEffect, useRef, useState } from 'react';
import { session } from './api.js';

const PRE = 'la.draft.';
const full = (key, who = session.load?.()?.user?.email) => `${PRE}${who || ''}.${key}`;
/** who: صاحب المسودة حين يُعرف من غير الجلسة (طابور القرار)، وإلا فصاحب الجلسة */
export function readSessionDraft(key, who) {
  try { return JSON.parse(sessionStorage.getItem(full(key, who)) || 'null'); } catch { return null; }
}
/** قيمة فارغة (نص بلا حروف أو null) تمسح المسودة */
export function writeSessionDraft(key, v, who) {
  const empty = v === null || v === undefined || (typeof v === 'string' && !v.trim());
  try { if (empty) sessionStorage.removeItem(full(key, who)); else sessionStorage.setItem(full(key, who), JSON.stringify(v)); } catch { /* تخزين ممتلئ أو ممنوع */ }
}
export const clearSessionDraft = (key) => writeSessionDraft(key, null);
/** مسودة كُتبت على نسخة تغيّرت بعدها */
export const OLD_DRAFT_AR = 'ما كتبته كان لنسخة سابقة، فراجعه قبل الإرسال.';

// ما يُحفظ بمفتاحه هو: نموذج التقييم المشترك (shared/ui/DecisionForm.jsx)، وردود طلبات التواصل
const SHARED = ['mi_decision_draft:', 'la.ct.reply.'];
/** الخروج بطلب صاحبه: لا يبقى في الجهاز ما كُتب عن أحد. انتهاء الجلسة وحدها لا يمحو، فيعود ما كُتب بعد الدخول */
export function clearAllDrafts() {
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(PRE) || SHARED.some((x) => k.startsWith(x))) sessionStorage.removeItem(k); } catch { /* محجوب */ }
}

/**
 * حالة تُحفظ مسودتها: const [text, setText, { clear, restored }] = useSessionDraft(`note.${id}`, '')
 * saved: القيمة المحفوظة على الخادم؛ مساواتها تمسح المسودة. restored: عادت مسودة سابقة (اكتب «استعدنا مسودتك»).
 * clear(v) بعد الحفظ الناجح: يمسح المسودة ويضع v (أو saved). key فارغ: حالة عادية بلا مسودة.
 */
export function useSessionDraft(key, saved = '') {
  const same = (v) => JSON.stringify(v) === JSON.stringify(saved);
  // on: فيه ما كتبه المستخدم. وما لم يكتب يتبع القيمة المحفوظة إن تغيّرت
  const begin = () => { const d = key ? readSessionDraft(key) : null; return d !== null && !same(d) ? { key, v: d, restored: true, on: true } : { key, v: saved, restored: false, on: false }; };
  const [st, setSt] = useState(begin);
  // تغيّر الشخص أو البند والشاشة مفتوحة: مسودته هو لا مسودة من قبله
  let cur = st;
  if (st.key !== key) { cur = begin(); setSt(cur); }
  else if (!st.on && !st.held && !same(st.v)) { cur = { ...st, v: saved }; setSt(cur); }
  const now = useRef(cur);
  useEffect(() => { now.current = cur; });
  const set = useCallback((x) => {
    const v = typeof x === 'function' ? x(now.current.v) : x;
    now.current = { ...now.current, key, v, on: true };
    if (key) writeSessionDraft(key, JSON.stringify(v) === JSON.stringify(saved) ? null : v);
    setSt((s) => ({ ...s, key, v, on: true, held: false }));
  }, [key, saved]);
  const clear = useCallback((...given) => {
    if (key) clearSessionDraft(key);
    // قيمة معطاة تبقى معروضة حتى يُقرأ المحفوظ الجديد
    now.current = { key, v: given.length ? given[0] : saved, restored: false, on: false, held: given.length > 0 };
    setSt(now.current);
  }, [key, saved]);
  return [cur.v, set, { clear, restored: cur.restored, on: cur.on }];
}
