// «موعد متابعة» (اعتماد المالك 2026-12-31): قراءة المواعيد وما أُنجز منها قبل قليل، تشترك فيها الرئيسية وملف المشارك.
// ما أُنجز يُحذف في الخادم فورًا، ونصه يبقى هنا في ذاكرة الصفحة وحدها ليعمل «تراجع»، ولا يُحفظ في المتصفح
import { useCallback, useEffect, useState } from 'react';
import { L } from './leaders.js';
import { session } from './api.js';
import { daysAr, weekName } from './dates.js';
import { shiftDay } from '../../supabase/functions/leaders-api/followups.js';

const EVENT = 'mi:followups';
let done = [], owner = null;
const me = () => session.load()?.user?.email || '';
const doneNow = () => { if (owner !== me()) { done = []; owner = me(); } return done; };
const tell = () => window.dispatchEvent(new Event(EVENT));
const undone = (id) => { done = doneNow().filter((x) => x.id !== id); };

const NET = 'تعذّر الاتصال، حاول مرة أخرى';
const send = (action, body) => L(action, body).catch(() => null).then((r) => r || { success: false, message: NET });

/** يحفظ ثم يحدّث كل ما يعرض المواعيد. تأكيد الهوية قد يعيد رسم الشاشة، فالخبر يصلها أينما كانت */
export async function saveFollow(body) { const r = await send('admin.followup-save', body); if (r.success) tell(); return r; }
export async function finishFollow(f) {
  const r = await send('admin.followup-done', { id: f.id });
  if (r.success) { done = [...doneNow().filter((x) => x.id !== f.id), { ...f, done: true }]; tell(); }
  return r;
}
export async function undoFollow(f) {
  const r = await send('admin.followup-save', { participant_id: f.participant_id, body: f.body, due_on: f.due_on, undo: true });
  if (r.success) { undone(f.id); tell(); }
  return r;
}
/** «أضف ملاحظة» بعد الإنجاز: فُتح الملف، فلا يبقى السطر المنجز */
export const dropDone = (f) => { undone(f.id); tell(); };

/** مواعيد صاحب الجلسة، أو مواعيد مشارك واحد. d: null قبل الرد، وهو الرد نفسه بعده ومعه ما أُنجز قبل قليل */
export function useFollows(pid = null) {
  const [d, setD] = useState(null);
  const load = useCallback(() => send('admin.followups', pid ? { participant_id: pid } : {}).then((r) => ({ pid, r })), [pid]);
  useEffect(() => {
    let live = true, turn = 0;
    const read = () => { const my = turn += 1; load().then((x) => live && my === turn && setD(x)); };
    read();
    window.addEventListener(EVENT, read);
    return () => { live = false; window.removeEventListener(EVENT, read); };
  }, [load]);
  // انتقل إلى ملف آخر وردّ الأول ما زال محفوظًا: لا يُعرض موعد شخص في ملف غيره
  const r = d?.pid === pid ? d.r : null;
  const items = Array.isArray(r?.items) ? r.items : [];
  const past = pid ? doneNow().filter((x) => x.participant_id === pid && !items.some((i) => i.mine)) : doneNow().filter((x) => !items.some((i) => i.id === x.id));
  // خادم لم يصله الأمر بعد (نشر جارٍ) كترحيل لم يُطبَّق: لا يظهر شيء، ولا يُقال تعذّر
  const ready = !!r && (r.success ? r.ready !== false : r.code !== 'unknown_action');
  return { loaded: !!r, ready, failed: ready && !r.success, message: r?.message, canAct: !!(r?.success && r.can_act), items: [...items, ...past].sort((a, b) => a.due_on.localeCompare(b.due_on)), retry: tell };
}

const weekend = (day) => [5, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());
/** أيام الاختيار السريع: أقرب ثلاثة أيام عمل بأسمائها، ثم بعد أسبوع (أو أول يوم عمل بعده) */
export function quickDays(today) {
  const out = [];
  for (let i = 1; out.length < 3; i += 1) { const day = shiftDay(today, i); if (!weekend(day)) out.push({ day, label: i === 1 ? `غدًا ${weekName(day)}` : weekName(day) }); }
  let week = shiftDay(today, 7);
  while (weekend(week)) week = shiftDay(week, 1);
  return [...out, { day: week, label: 'بعد أسبوع' }];
}
/** كم فات من موعده: منذ أمس، منذ يومين، منذ 5 أيام */
export const lateAr = (due, today) => { const n = Math.round((Date.parse(today) - Date.parse(due)) / 864e5); return n === 1 ? 'منذ أمس' : `منذ ${daysAr(n)}`; };
