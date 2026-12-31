// من أي صفحة إلى «أرسل تنبيهًا»: المستلمون وطريق العودة يُسلَّمون في الذاكرة، لا في الرابط ولا في تخزين المتصفح
import { session } from './api.js';
import { BROADCAST_MAX } from '../../supabase/functions/leaders-api/broadcast.js';

export const SEND_HREF = '#/leaders/mailcenter/send';
/** طريق العودة إلى الصفحة المفتوحة الآن بتبويبها وفلاترها. label: اسمها كما يُقرأ بعد «عُد إلى» */
export const backHere = (label) => ({ href: window.location.hash, label });
let waiting = { ids: [], aim: null, back: null };

/** يحفظ المحددين للنموذج ويعيد رابطه، أو null فوق حد الإرسال الواحد */
export function seedBroadcast(ids, back = null) {
  if (!ids.length || ids.length > BROADCAST_MAX) return null;
  waiting = { ids: [...ids], aim: null, back };
  return SEND_HREF;
}
/** دفعة أو مجموعة أو جهة بعينها: { kind, id, label: اسمها, note: من فيها }، ويعيد رابط النموذج */
export function seedAudience(aim, back = null) {
  waiting = { ids: [], aim, back };
  return SEND_HREF;
}
export const seeded = () => waiting;
export const seededIds = () => waiting.ids;
export const clearSeed = () => { waiting = { ids: [], aim: null, back: null }; };
// من ضغط «أرسل تنبيهًا» ثم آثر البقاء ليحفظ تعديله: ما سُلّم يسقط مع أول انتقال إلى غير النموذج، فلا يظهر فيه لاحقًا
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('hashchange', () => { if (!window.location.hash.startsWith(SEND_HREF)) clearSeed(); });
}

// من اختيروا في نموذج لم يُرسل: يبقون في الذاكرة وحدها لصاحب الجلسة، ونصه في مسودة الجلسة (Broadcast.jsx)
const NONE = { ids: [], aim: null, back: null };
let kept = { who: '', ...NONE };
const who = () => session.load()?.user?.email || '';
export const keepIds = (ids, { aim = null, back = null } = {}) => { kept = { who: who(), ids: [...ids], aim, back }; };
export const keptForm = () => (kept.who === who() ? kept : NONE);
export const keptIds = () => keptForm().ids;
