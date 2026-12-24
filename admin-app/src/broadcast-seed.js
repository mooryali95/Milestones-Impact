// من جدول المشاركين إلى «أرسل تنبيهًا»: المحددون يُسلَّمون في الذاكرة، لا في الرابط ولا في تخزين المتصفح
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
