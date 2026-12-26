// ════════════════════════════════════════════════════════════════
// «الحضور والجلسات» في نظرة: ما ينتظر تأكيد حضوره، وأيام الأسبوع، والجلسة القادمة، وآخر جلستين (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// دوال صرفة تقرأ رد admin.activities نفسه: الورش (workshops)، والفردية (coaching)، والجماعية مع المستشار (coaching_groups).
// الأيام كلها بتوقيت الرياض. لا حالة تُخترع: «تنتظر تأكيد الحضور» لجلسة انتهت ولم تُؤكَّد، وليست حجزًا قادمًا ينتظر موافقة.
import { dayOnly, riyadhDay, riyadhTime, weekDay } from './dates.js';
import { isUndated } from '../../supabase/functions/leaders-api/logic.js';

const DAY = 864e5;
const ms = (d) => (d ? Date.parse(d) : NaN);
const OPEN = ['booked', 'requested'];
const HELD = ['attended', 'no_show'];
const num = (n) => (n == null || !Number.isFinite(Number(n)) ? null : Number(n));
const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);

/** جلسة فردية انتهت أو بلا نهاية معروفة ولم يُؤكَّد حضورها: التعريف الواحد للرأس والعمود الجانبي وتبويب الفردية */
export const coachWaiting = (s, now = Date.now()) => OPEN.includes(s?.status) && (!s.ends_at || ms(s.ends_at) < now);

/** ما ينتظر تأكيد الحضور من النوعين، الأقدم أولًا */
export function waitingOf(data, now = Date.now()) {
  const one = (data?.coaching || []).filter((s) => coachWaiting(s, now)).map((s) => ({ key: `c-${s.id}`, type: 'coaching', at: s.starts_at, title: s.participants?.full_name || 'مشارك', who: s.experts?.full_name || '', raw: s }));
  const group = (data?.coaching_groups || []).filter((g) => g.awaiting).map((g) => ({ key: `g-${g.id}`, type: 'group', at: g.starts_at, title: g.title, who: g.expert || '', raw: g }));
  return [...one, ...group].sort((a, b) => (ms(a.at) || 0) - (ms(b.at) || 0));
}

export const cohortAr = (cohorts, id) => (id ? (cohorts || []).find((c) => c.id === id)?.name || 'دفعة مغلقة' : 'لكل الدفعات');

// متطلب موقوف أو لبرنامج مؤرشف: جلساته مخفية في تبويب الجماعية (attendance-groups.js)، فلا تُعد هنا عملًا قادمًا
const hiddenReqs = (data) => {
  const gone = new Set((data?.archived_programs || []).map((p) => p.id));
  return new Set((data?.requirements || []).filter((r) => r.active === false || gone.has(r.program_id)).map((r) => r.id));
};

/** كل جلسة لها موعد ولم تُلغَ ولم توقف، بشكل واحد. وجلسة المتطلب الموقوف أو المؤرشف تبقى في سجل ما مضى وحده */
export function eventsOf(data, now = Date.now()) {
  const off = hiddenReqs(data);
  const ws = (data?.workshops || []).filter((s) => s.active !== false && !isUndated(s) && !(off.has(s.requirement_id) && !ended({ at: s.starts_at, end: s.ends_at }, now))).map((s) => ({
    key: `w-${s.id}`, type: 'workshop', at: s.starts_at, end: s.ends_at, title: s.title_ar, cohort: cohortAr(data.cohorts, s.cohort_id),
    mode: s.mode || 'in_person', place: s.location_ar || '', who: s.trainer || '', got: Number(s.attended) || 0, of: num(s.expected), req: s.requirement_id,
    verify: s.verify || (data.requirements || []).find((r) => r.id === s.requirement_id)?.config?.verify || 'qr', waiting: false, raw: s,
  }));
  const groups = (data?.coaching_groups || []).filter((g) => g.status === 'scheduled').map((g) => ({
    key: `g-${g.id}`, type: 'group', at: g.starts_at, end: g.ends_at, title: g.title, cohort: g.cohort || '', mode: g.mode || 'online', place: g.location || '',
    who: g.expert || '', got: Number(g.attended) || 0, of: num(g.count), waiting: !!g.awaiting, raw: g,
  }));
  const one = (data?.coaching || []).filter((s) => s.starts_at && s.status !== 'cancelled').map((s) => ({
    key: `c-${s.id}`, type: 'coaching', at: s.starts_at, end: s.ends_at || null, title: s.participants?.full_name || 'مشارك', cohort: '', who: s.experts?.full_name || '',
    mode: 'online', place: '', held: HELD.includes(s.status), status: s.status, waiting: coachWaiting(s, now), link: s.join_url || '', raw: s,
  }));
  return [...ws, ...groups, ...one].filter((e) => Number.isFinite(ms(e.at))).sort((a, b) => ms(a.at) - ms(b.at));
}

const plus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** أيام الأسبوع من الأحد إلى السبت، shift: كم أسبوعًا قبله أو بعده */
export function weekDays(today, shift = 0) {
  const start = plus(today, -new Date(`${today}T00:00:00Z`).getUTCDay() + shift * 7);
  return Array.from({ length: 7 }, (_, i) => plus(start, i));
}

export const singlesAr = (n) => count(n, 'جلسة فردية', 'جلستان فرديتان', 'جلسات فردية', 'جلسة فردية');
const ended = (e, now) => (Number.isFinite(ms(e.end)) ? ms(e.end) : ms(e.at)) < now;

/** سطر الجلسة: وقتها قبل انتهائها، وحضورها بعده */
export function noteOf(e, now = Date.now()) {
  if (e.waiting) return { note: 'تنتظر تأكيد الحضور', warn: true };
  if (!ended(e, now)) return { note: riyadhTime(e.at) };
  if (e.type === 'coaching') return { note: e.status === 'no_show' ? 'لم يحضر' : 'حضر' };
  if (!e.got) return { note: 'لم يُسجَّل حضور' };
  return { note: e.of ? `حضر ${Math.min(e.got, e.of)} من ${e.of}` : `حضر ${e.got}` };
}

/** ما في يوم واحد: الورش والجماعية بأسمائها، والفردية سطرًا واحدًا بعددها. cut: ما زاد على سطرين */
export function dayLines(events, now = Date.now(), max = 2) {
  const singles = events.filter((e) => e.type === 'coaching');
  const lines = events.filter((e) => e.type !== 'coaching').map((e) => ({ key: e.key, title: e.title, ...noteOf(e, now) }));
  if (singles.length) {
    const wait = singles.filter((e) => e.waiting).length;
    const next = singles.find((e) => !e.held && !e.waiting);
    lines.push({ key: 'singles', title: singlesAr(singles.length), ...(wait ? { note: wait === singles.length ? noteOf(singles[0], now).note : `${wait === 1 ? 'واحدة' : wait === 2 ? 'اثنتان' : wait} منها ${wait === 2 ? 'تنتظران' : 'تنتظر'} تأكيد الحضور`, warn: true } : next ? { note: riyadhTime(next.at) } : { note: 'سُجّل حضورها' }) });
  }
  return { lines: lines.slice(0, max), cut: Math.max(0, lines.length - max) };
}

/** الأسبوع للعرض: كل يوم بسطوره */
export function weekOf(events, days, today, now = Date.now()) {
  return days.map((day) => {
    const list = events.filter((e) => riyadhDay(e.at) === day);
    return { day, today: day === today, past: day < today, n: list.length, ...dayLines(list, now) };
  });
}

/** أقرب جلسة لم تنتهِ */
export const nextEvent = (events, now = Date.now()) => events.find((e) => !ended(e, now)) || null;

/** متى: «اليوم» و«غدًا» ثم اليوم باسمه وتاريخه */
export function whenDay(at, today) {
  const day = riyadhDay(at);
  if (day === today) return 'اليوم';
  if (day === plus(today, 1)) return 'غدًا';
  return weekDay(day);
}
export const spanAr = (e) => (e.end ? `${riyadhTime(e.at)} إلى ${riyadhTime(e.end)}` : riyadhTime(e.at));

/** آخر جلستين جماعيتين انتهتا ولهما حضور أو عدد متوقع: got من of، ومن لم يُسجَّل حضوره (لا «غاب»: لا يُخزَّن غياب للورشة) */
export function lastHeld(events, now = Date.now(), max = 2) {
  return events.filter((e) => e.type !== 'coaching' && !e.waiting && ended(e, now) && (e.got > 0 || e.of > 0)).slice(-max).reverse()
    .map((e) => ({ key: e.key, title: e.title, cohort: e.cohort, day: riyadhDay(e.at), got: e.of ? Math.min(e.got, e.of) : e.got, of: e.of, raw: e }));
}

/** ورش مفعّلة بلا موعد: لا مكان لها في الأسبوع فتُذكر بعددها */
export const undatedOf = (data) => { const off = hiddenReqs(data); return (data?.workshops || []).filter((s) => s.active !== false && isUndated(s) && !off.has(s.requirement_id)).length; };
export const undatedAr = (n) => count(n, 'جلسة واحدة بلا موعد', 'جلستان بلا موعد', 'جلسات بلا موعد', 'جلسة بلا موعد');

/** جملة الرأس: ما ينتظر، ثم اليوم، ثم القادم */
export function headSay({ waiting = 0, events = [], today, now = Date.now() }) {
  if (waiting) return count(waiting, 'جلسة تنتظر تأكيد الحضور', 'جلستان تنتظران تأكيد الحضور', 'جلسات تنتظر تأكيد الحضور', 'جلسة تنتظر تأكيد الحضور');
  const n = events.filter((e) => riyadhDay(e.at) === today && !ended(e, now)).length;
  if (n) return count(n, 'جلسة واحدة اليوم', 'جلستان اليوم', 'جلسات اليوم', 'جلسة اليوم');
  const next = nextEvent(events, now);
  if (!next) return 'لا جلسات قادمة';
  const d = whenDay(next.at, today);
  return d === 'غدًا' ? 'الجلسة القادمة غدًا' : `الجلسة القادمة ${weekDay(riyadhDay(next.at)).split('،')[0]}، ${dayOnly(riyadhDay(next.at), new Date(now))}`;
}

/** ما لا تحمله قراءة admin.activities في فترة تبدأ من from: الفردية المؤكدة لآخر 90 يومًا، والجماعية مع المستشار لآخر 120 */
export function readNote({ from, now = Date.now(), groupsFailed = false }) {
  const older = (n) => ms(`${from}T00:00:00+03:00`) < now - n * DAY;
  return [
    groupsFailed && 'تعذّرت قراءة الجلسات الجماعية مع المستشار، فليست في هذه القائمة.',
    older(90) && 'الجلسات الفردية الأقدم من 90 يومًا لا يظهر منها هنا إلا ما ينتظر تأكيد الحضور، وهي في ملف كل مشارك.',
    !groupsFailed && older(120) && 'الجلسات الجماعية مع المستشار الأقدم من 120 يومًا لا تظهر هنا، وتجدها في ملف كل مدعو إليها.',
  ].filter(Boolean).join(' ');
}

/** جلسات الشهر بأيامها */
export function monthOf(events, month) {
  const days = new Map();
  for (const e of events) { const d = riyadhDay(e.at); if (d.slice(0, 7) === month) days.set(d, [...(days.get(d) || []), e]); }
  return [...days].map(([day, list]) => ({ day, list }));
}
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
/** ما يعرضه الرابط (week أول الأسبوع، وday اليوم المختار، وmonth): قيمة لا تُقرأ تُهمل، واليوم وحده يكفي لأسبوعه */
export function viewOf(q, today) {
  const p = new URLSearchParams(q);
  const day = isDay(p.get('day')) ? p.get('day') : null;
  const month = isDay(`${p.get('month')}-01`) ? p.get('month') : null;
  const at = day || (isDay(p.get('week')) ? p.get('week') : today);
  return { shift: Math.round((Date.parse(weekDays(at)[0]) - Date.parse(weekDays(today)[0])) / 6048e5), day: month ? null : day, month };
}
/** والعكس: الأسبوع الحالي بلا اختيار لا يكتب شيئًا */
export const viewQuery = ({ shift = 0, day = null, month = null }, today) => [shift && `week=${weekDays(today, shift)[0]}`, day && `day=${day}`, month && `month=${month}`].filter(Boolean).join('&');

export const monthShift = (month, n) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
