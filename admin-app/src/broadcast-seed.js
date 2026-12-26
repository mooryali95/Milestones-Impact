// من جدول المشاركين إلى «أرسل تنبيهًا»: المحددون يُسلَّمون في الذاكرة، لا في الرابط ولا في تخزين المتصفح
import { session } from './api.js';
import { BROADCAST_MAX } from '../../supabase/functions/leaders-api/broadcast.js';

export const SEND_HREF = '#/leaders/mailcenter/send';
let waiting = [];

/** يحفظ المحددين للنموذج ويعيد رابطه، أو null فوق حد الإرسال الواحد */
export function seedBroadcast(ids) {
  if (!ids.length || ids.length > BROADCAST_MAX) return null;
  waiting = [...ids];
  return SEND_HREF;
}
export const seededIds = () => waiting;
export const clearSeed = () => { waiting = []; };

// من اختيروا في نموذج لم يُرسل: يبقون في الذاكرة وحدها لصاحب الجلسة، ونصه في مسودة الجلسة (Broadcast.jsx)
let kept = { who: '', ids: [] };
const who = () => session.load()?.user?.email || '';
export const keepIds = (ids) => { kept = { who: who(), ids: [...ids] }; };
export const keptIds = () => (kept.who === who() ? kept.ids : []);
