// ════════════════════════════════════════════════════════════════
// ملف الدفعة: محطاتها في الرأس، ومن لم يكمل مرحلة اليوم، وأرقامها حتى الآن، وما يأتي (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// لا حساب لمرحلة ولا تأخر هنا: الأعداد والنوافذ من خريطة الرحلة (admin.cohort-journey)، ومرحلة اليوم today_stage منها، والصفوف roster نفسها.
import { countAr, PARTICIPANT_STATUS } from '../../supabase/functions/leaders-api/labels.js';
import { isUndated } from '../../supabase/functions/leaders-api/logic.js';
import { daysAr, dayOnly, riyadhDay, riyadhTime } from './dates.js';

const DAY = 864e5;
const day = (d) => String(d).slice(0, 10);
const gap = (from, to) => Math.round((Date.parse(`${day(to)}T00:00:00Z`) - Date.parse(`${day(from)}T00:00:00Z`)) / DAY);
export const peopleAr = (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');

/** محطات الرأس. من الخريطة بأعدادها، وقبل قراءتها من جدول الدفعة (cohort-line.js) بتواريخها
 * @param {any} map @param {any} line @param {string} today */
export function stations(map, line, today) {
  const st = (w) => (w.to < today ? 'done' : w.from <= today ? 'now' : 'next');
  if (!map) return (line?.marks || []).map((m) => ({ key: m.from, title: m.title, st: st(m), note: dayOnly(m.from, new Date(`${today}T00:00:00Z`)) }));
  const total = map.totals?.total || 0;
  const tracks = new Set(map.lanes?.tracks || []);
  const dated = !!map.cohort?.starts_on && !map.cohort?.is_default;
  return (map.stages || []).filter((s) => !s.service && !s.off && !tracks.has(s.key)).map((s) => {
    const of = s.of ?? total;
    const at = dated && s.window ? st(s.window) : of > 0 && s.done >= of ? 'done' : s.here > 0 ? 'now' : 'next';
    return { key: s.key, title: s.title, st: at, here: s.here, note: at === 'next' && dated && s.window ? dayOnly(s.window.from, new Date(`${today}T00:00:00Z`)) : of ? `${s.done} من ${of}` : '' };
  });
}

/** من يحتاج النظر الآن: من لم يجاوز مرحلة اليوم على جدول الدفعة، وبلا جدول أو بعد نهايته من تأخر. المتأخر أولًا ثم الأطول مكوثًا
 * @param {any} map @param {any[]} rows @param {string} today */
export function attention(map, rows, today) {
  const going = (rows || []).filter((m) => m.state !== 'out' && m.state !== 'finished');
  const keys = (map?.stages || []).map((s) => s.key);
  const at = map?.cohort?.is_default ? -1 : keys.indexOf(map?.cohort?.today_stage);
  const order = (xs) => [...xs].sort((a, b) => Number(b.late) - Number(a.late) || (b.days || 0) - (a.days || 0) || String(a.name).localeCompare(String(b.name), 'ar'));
  if (at < 0) return { kind: 'late', title: 'متأخرون عن موعد مرحلتهم', stage: null, left: null, rows: order(going.filter((m) => m.late)) };
  const s = map.stages[at];
  const left = s.window?.to ? gap(today, s.window.to) : null;
  return { kind: 'stage', title: `لم يكتمل ${s.title}`, stage: s, left, rows: order(going.filter((m) => (m.stage_keys || []).some((k) => keys.indexOf(k) <= at))) };
}
export const leftAr = (n) => (n == null || n < 0 ? '' : n === 0 ? 'تنتهي المرحلة اليوم' : n === 1 ? 'تنتهي المرحلة غدًا' : `تنتهي المرحلة بعد ${daysAr(n)}`);
/** من يفيده التذكير: الدور عليه هو */
export const remindable = (rows) => (rows || []).filter((m) => (m.turns || []).includes('participant')).map((m) => m.id);

/** ما ينقص الصف، بكلمات الخريطة نفسها، ومرحلته إن كانت غير مرحلة العنوان */
export function rowAr(m, stage) {
  const needs = [...new Set((m.stuck || []).map((x) => x.needs).filter(Boolean))].join('، ');
  const other = m.stage && m.stage !== stage?.title ? m.stage : '';
  const since = m.days == null ? '' : m.days === 0 ? 'منذ اليوم' : m.days === 1 ? 'منذ يوم' : `منذ ${daysAr(m.days)}`;
  return { needs: needs || other, where: needs ? other : '', since };
}

/** لا أحد في الرحلة: من في الدفعة خارجها (منسحب أو موقوف)، فلا يقال إن المرحلة اكتملت. فارغ حين يكون فيها أحد */
export function nobodyIn(rows) {
  if ((rows || []).some((m) => m.state !== 'out')) return '';
  return `لا أحد في رحلة هذه الدفعة الآن.${rows?.length ? ` من فيها حالته «${PARTICIPANT_STATUS.withdrawn}» أو «${PARTICIPANT_STATUS.suspended}».` : ''}`;
}

/** أرقام الدفعة حتى الآن، ولا يظهر إلا ما له بيانات */
export function soFar(rows) {
  const inside = (rows || []).filter((m) => m.state !== 'out');
  if (!inside.length) return [];
  const going = inside.filter((m) => m.state !== 'finished');
  const seats = inside.reduce((n, m) => n + (m.attendance?.total || 0), 0);
  const known = inside.filter((m) => m.progress != null);
  return [
    seats > 0 && { key: 'attend', n: Math.round((inside.reduce((n, m) => n + (m.attendance?.count || 0), 0) / seats) * 100), pct: true, label: 'حضور الجلسات' },
    known.length > 0 && { key: 'progress', n: Math.round(known.reduce((n, m) => n + m.progress, 0) / known.length), pct: true, label: 'متوسط التقدم في الرحلة' },
    going.length > 0 ? { key: 'ontime', n: going.filter((m) => !m.late).length, label: `على الموعد من ${going.length}` } : { key: 'finished', n: inside.length, label: 'أتموا الرحلة' },
  ].filter(Boolean);
}

const whenAr = (d, today) => { const n = gap(today, d); return n === 0 ? 'اليوم' : n === 1 ? 'غدًا' : dayOnly(d, new Date(`${today}T00:00:00Z`)); };
/** القادم: جلسات الدفعة المؤرخة ونهاية مرحلة اليوم وبداية ما بعدها، بترتيبها
 * @param {{ sessions?: any[], map?: any, line?: any, today: string, now?: number, max?: number }} d */
export function comingUp({ sessions = [], map = null, line = null, today, now = Date.now(), max = 4 }) {
  const out = (sessions || []).filter((s) => s.active !== false && !isUndated(s) && Date.parse(s.starts_at) > now)
    .map((s) => ({ key: s.id, at: riyadhDay(s.starts_at), t: s.starts_at, title: s.title_ar, sub: [riyadhTime(s.starts_at), s.location_ar || (s.mode === 'online' ? 'عن بعد' : '')].filter(Boolean).join('، ') }));
  const spans = map ? (map.stages || []).filter((s) => s.window && !s.service && !s.off && !(map.lanes?.tracks || []).includes(s.key) && !map.cohort?.is_default).map((s) => ({ ...s.window, title: s.title })) : line?.marks || [];
  const cur = spans.find((m) => m.from <= today && m.to >= today);
  const next = spans.filter((m) => m.from > today).sort((a, b) => a.from.localeCompare(b.from))[0];
  if (cur) out.push({ key: 'end', at: cur.to, t: `${cur.to}T23:59:00Z`, title: `نهاية ${cur.title}`, sub: '' });
  if (next) out.push({ key: 'next', at: next.from, t: `${next.from}T00:00:00Z`, title: `بداية ${next.title}`, sub: '' });
  return out.sort((a, b) => a.at.localeCompare(b.at) || String(a.t).localeCompare(String(b.t))).slice(0, max).map((x) => ({ ...x, when: whenAr(x.at, today) }));
}

/** المواعيد: القادمة بأقربها (والجارية منها حتى تنتهي)، وما بلا موعد، وما مضى بأحدثه */
export function splitDays(sessions = [], now = Date.now()) {
  const at = (s) => Date.parse(s.starts_at);
  const end = (s) => Date.parse(s.ends_at);
  return {
    next: sessions.filter((s) => !isUndated(s) && end(s) > now).sort((a, b) => at(a) - at(b)),
    undated: sessions.filter((s) => isUndated(s)),
    past: sessions.filter((s) => !isUndated(s) && end(s) <= now).sort((a, b) => at(b) - at(a)),
  };
}

/** الفعل الواحد في الرأس بترتيب ما يوقف الدفعة: إعدادها قبل بدايتها، ثم من ينتظر الاعتماد، ثم تذكير من بقي عليه شيء */
export function mainAct({ missing = 0, pending = 0, members = 0, started = true, focus = null, canWrite = false, max = 50 }) {
  if (!canWrite) return null;
  if (missing && (!members || !started)) return { key: 'setup', label: 'أكمل إعداد الدفعة' };
  if (pending) return { key: 'approve', label: pending === 1 ? 'اعتمد من ينتظر' : pending === 2 ? 'اعتمد الاثنين المنتظرين' : `اعتمد ${pending} ينتظرون` };
  const ids = remindable(focus?.rows).slice(0, max);
  if (ids.length) return { key: 'remind', ids, label: focus.kind === 'late' ? `ذكّر ${peopleAr(ids.length)}` : ids.length === 1 ? `ذكّر من لم يكمل ${focus.stage.title}` : `ذكّر ${ids.length} لم يكملوا ${focus.stage.title}` };
  return missing ? { key: 'setup', label: 'أكمل إعداد الدفعة' } : null;
}
