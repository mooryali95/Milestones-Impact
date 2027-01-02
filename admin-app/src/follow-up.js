// «موعد متابعة» (اعتماد المالك 2026-12-31): قراءة المواعيد وما أُنجز منها قبل قليل، تشترك فيها الرئيسية وملف المشارك.
// ما أُنجز يُحذف في الخادم فورًا، ونصه يبقى هنا في ذاكرة الصفحة وحدها ليعمل «تراجع»، ولا يُحفظ في المتصفح
import { useCallback, useEffect, useState } from 'react';
import { L } from './leaders.js';
import { session } from './api.js';
import { daysAr, riyadhDay, weekDay, weekName } from './dates.js';
import { shiftDay } from '../../supabase/functions/leaders-api/followups.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const EVENT = 'mi:followups';
// ما أُنجز قبل قليل: يبقى للتراجع حيث أُنجز (home أو file) خمس دقائق، ولا يُعدّ من القائم في أي مكان
const KEEP_MS = 5 * 6e4;
let done = [], owner = null, target = null;
const me = () => session.load()?.user?.email || '';
const doneNow = () => { if (owner !== me()) { done = []; owner = me(); } done = done.filter((x) => Date.now() - x.at < KEEP_MS); return done; };
const tell = () => window.dispatchEvent(new Event(EVENT));
const undone = (id) => { done = doneNow().filter((x) => x.id !== id); };

const NET = 'تعذّر الاتصال، حاول مرة أخرى';
const send = (action, body) => L(action, body).catch(() => null).then((r) => r || { success: false, message: NET });

// الزر المضغوط يختفي مع الفعل: السطر الذي حلّ محله يأخذ التركيز حين يُرسم، فلا يعود قارئ لوحة المفاتيح إلى أول الصفحة
export const aimFocus = (id) => { target = id; };
export const takeFocus = (id) => { if (!id || target !== id) return false; target = null; return true; };

/** يحفظ ثم يحدّث كل ما يعرض المواعيد. تأكيد الهوية قد يعيد رسم الشاشة، فالخبر يصلها أينما كانت */
export async function saveFollow(body) {
  const r = await send('admin.followup-save', body);
  // موعد جديد على المشارك: ما أُنجز قبله انتهى أمره
  if (r.success) { if (body.participant_id) done = doneNow().filter((x) => x.participant_id !== body.participant_id); aimFocus(r.id); tell(); }
  return r;
}
export async function finishFollow(f, place) {
  const r = await send('admin.followup-done', { id: f.id });
  if (r.success) { done = [...doneNow().filter((x) => x.id !== f.id), { ...f, mine: true, done: true, place, at: Date.now() }]; tell(); }
  return r;
}
/** إغلاق موعد من لم يعد يكتب في اللوحة: لا تراجع له، فصاحبه غير من أغلقه */
export async function closeFollow(f) { const r = await send('admin.followup-done', { id: f.id }); if (r.success) tell(); return r; }
export const undoFollow = (f) => saveFollow({ participant_id: f.participant_id, body: f.body, due_on: f.due_on, undo: true });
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
  // في الملف آخر ما أُنجز فيه وحده، ما لم يُكتب بعده موعد. وفي الرئيسية ما أُنجز فيها
  const past = pid ? (items.some((i) => i.mine) ? [] : doneNow().filter((x) => x.place === 'file' && x.participant_id === pid).slice(-1)) : doneNow().filter((x) => x.place === 'home' && !items.some((i) => i.id === x.id));
  // خادم لم يصله الأمر بعد (نشر جارٍ) كترحيل لم يُطبَّق: لا يظهر شيء، ولا يُقال تعذّر
  const ready = !!r && (r.success ? r.ready !== false : r.code !== 'unknown_action');
  return { loaded: !!r, ready, failed: ready && !r.success, message: r?.message, canAct: !!(r?.success && r.can_act), items: [...items, ...past].sort((a, b) => a.due_on.localeCompare(b.due_on)), retry: tell };
}

/** من يتابع من، لقوائم المشاركين: { people, failed }. تُقرأ مرة وتُحدّث مع كل موعد يُكتب أو يُنجز. on=false لا تقرأ */
export function useFollowMarks(on = true) {
  const [r, setR] = useState(null);
  useEffect(() => {
    if (!on) return undefined;
    let live = true, turn = 0;
    const read = () => { const my = turn += 1; send('admin.followups', { marks: true }).then((x) => live && my === turn && setR(x)); };
    read();
    window.addEventListener(EVENT, read);
    return () => { live = false; window.removeEventListener(EVENT, read); };
  }, [on]);
  return { people: (on && r?.success && r.people) || {}, failed: on && !!r && !r.success && r.code !== 'unknown_action', retry: tell };
}

const moreAr = (n) => (n < 1 ? '' : n === 1 ? '، ومتابعة أخرى' : n === 2 ? '، ومتابعتان أخريان' : `، و${n} ${unitAr(n, 'متابعات أخرى', 'متابعة أخرى')}`);
/** سطر من يتابعه: متابعتي أولًا، ثم أقربها موعدًا. { text, late } أو null */
export function markOf(list, today = riyadhDay(new Date())) {
  if (!list?.length) return null;
  const x = list.find((m) => m.mine) || list[0], late = x.due_on < today;
  const when = late ? lateAr(x.due_on, today) : x.due_on === today ? 'اليوم' : weekDay(x.due_on);
  return { late, text: `${x.mine ? `متابعتك ${late ? 'متأخرة ' : ''}${when}` : `بمتابعة ${x.by || 'الإدارة'}، ${late ? 'فات الموعد ' : ''}${when}`}${moreAr(list.length - 1)}` };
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
