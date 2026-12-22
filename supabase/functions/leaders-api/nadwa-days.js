// ════════════════════════════════════════════════════════════════
// أيام التدريب بالمجموعات (باني الرحلة v4، المرحلة 1 «الندوة»): القواعد النقية في مكان واحد
// ════════════════════════════════════════════════════════════════
// يوم التدريب جلسة ورشة عادية (workshop_sessions) تحمل مجموعتها (group_id) ومفتاح يومها (day_key) وهدفها (day_goal_ar).
// المصدر الواحد: الجلسات نفسها. لا جدول أيام موازٍ ولا نمط مخزن؛ المكثف والممتد نتائج قائمة الأيام لا أنماط.
// 1. المولّد (generateDays): تاريخ بداية وأيام أسبوع وعدد، فيعطي قائمة أيام بمفاتيح «يوم 1»... بتوقيت الرياض. مقترح يُعدَّل بعده.
// 2. «كرّر لمجموعة» (copyDays): الأيام نفسها بالمفاتيح نفسها لمجموعة أخرى، بإزاحة أيام اختيارية.
// 3. الدمج مع القائم (mergeDays): ما لم يبدأ ولا حضور فيه يُنقل، وما بدأ أو فيه حضور يبقى كما هو، والزائد يُلغى ولا يُحذف.
// 4. العد (dayCount): عدد المفاتيح المختلفة. المطلوب أيام مجموعة المشارك، وحضوره مع مجموعة أخرى بالمفتاح نفسه يُحتسب.
//    بلا مجموعة للمشارك أو بلا علَم الدفعة أو بلا مفاتيح: لا يُستدعى هذا العد أصلًا، فالسلوك القديم حرفيًا (workshopStatus).

export const DAY_KEY_MAX = 40;
export const DAY_GOAL_MAX = 300;
export const DAYS_MAX = 30;
export const EVERY_WEEKS_MAX = 8;
export const RIYADH_OFFSET = '+03:00';
export const WEEKDAYS_AR = Object.freeze(['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']);
// النمط وحالة اليوم من labels.js وحده
export { DAY_STATE_AR, SESSION_MODE_AR as DAY_MODE_AR } from './labels.js';
import { blockedAt } from './blackout.js';
import { countAr } from './labels.js';
import { isSprint, sprintRule } from './sprint.js';
export const dayKeyOf = (i) => `يوم ${i}`;
export const DAYS_NOT_READY_AR = 'شبكة الأيام غير مفعّلة بعد: تحتاج تحديث قاعدة البيانات.';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const cleanText = (v, max) => String(v ?? '').trim().slice(0, max);

/** مدخلات المولد بعد التنظيف، أو { error } برسالة للمدير */
export function cleanGenerator(input = {}) {
  const start = String(input.start || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(`${start}T00:00:00Z`))) return { error: 'اختر تاريخ البداية' };
  const weekdays = [...new Set((Array.isArray(input.weekdays) ? input.weekdays : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (!weekdays.length) return { error: 'اختر يومًا واحدًا من الأسبوع على الأقل' };
  const count = Math.round(Number(input.count));
  if (!(count >= 1 && count <= DAYS_MAX)) return { error: `عدد الأيام من 1 إلى ${DAYS_MAX}` };
  const time = String(input.time || '09:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: 'صيغة الوقت غير صحيحة' };
  const minutes = Math.round(Number(input.minutes) || 360);
  if (!(minutes >= 15 && minutes <= 720)) return { error: 'مدة اليوم من 15 دقيقة إلى 12 ساعة' };
  const mode = input.mode === 'online' ? 'online' : 'in_person';
  const join_url = mode === 'online' ? cleanText(input.join_url, 500) || null : null;
  if (join_url && !/^https:\/\/\S+$/.test(join_url)) return { error: 'رابط الاجتماع يبدأ بـ https، أو اتركه فارغًا ليُضاف لاحقًا' };
  const capRaw = input.capacity;
  const capacity = capRaw === '' || capRaw == null ? null : Math.round(Number(capRaw));
  if (capacity != null && !(capacity >= 1 && capacity <= 10000)) return { error: 'السعة من 1 إلى 10000، أو اتركها فارغة' };
  const goals = (Array.isArray(input.goals) ? input.goals : []).map((g) => cleanText(g, DAY_GOAL_MAX));
  // كل كم أسبوع (1 = كل أسبوع، 4 = شهريًا تقريبًا). مولد الرحلة يوزع به الأيام على المدة
  const ew = Math.round(Number(input.every_weeks ?? 1));
  if (!(ew >= 1 && ew <= EVERY_WEEKS_MAX)) return { error: `التكرار من كل أسبوع إلى كل ${EVERY_WEEKS_MAX} أسابيع` };
  return {
    start, weekdays, count, time, minutes, mode, join_url, capacity, every_weeks: ew,
    location_ar: mode === 'in_person' ? cleanText(input.location_ar, 300) || null : null,
    expert_id: /^[0-9a-f-]{36}$/.test(String(input.expert_id || '')) ? String(input.expert_id) : null,
    title: cleanText(input.title, 160) || 'يوم التدريب',
    goals,
  };
}

/** قائمة الأيام من مدخلات منظفة: أول «count» يوم من أيام الأسبوع المختارة ابتداءً من تاريخ البداية، بتوقيت الرياض.
 * blocked: الأيام المحجوبة تُتخطى إلى ما بعدها */
export function generateDays(g) {
  const out = [];
  const d = new Date(`${g.start}T00:00:00Z`);
  const every = g.every_weeks || 1;
  const keys = g.keys || null;
  const t0 = d.getTime();
  for (let guard = 0; out.length < g.count && guard < 400 * 7 * EVERY_WEEKS_MAX; guard++, d.setUTCDate(d.getUTCDate() + 1)) {
    if (!g.weekdays.includes(d.getUTCDay()) || blockedAt(ymd(d), g.blocked)) continue;
    if (Math.floor((d.getTime() - t0) / (7 * 864e5)) % every !== 0) continue;
    const i = keys ? dayOrder(keys[out.length]) : out.length + 1;
    const starts = new Date(`${ymd(d)}T${g.time}:00${RIYADH_OFFSET}`);
    const ends = new Date(starts.getTime() + g.minutes * 6e4);
    out.push({
      day_key: keys ? keys[out.length] : dayKeyOf(i), title_ar: `${g.title} ${i}`, starts_at: starts.toISOString(), ends_at: ends.toISOString(),
      mode: g.mode, join_url: g.join_url, location_ar: g.location_ar, capacity: g.capacity, expert_id: g.expert_id,
      day_goal_ar: g.goals[i - 1] || null,
    });
  }
  return out;
}

/** «أعد توزيع ما لم يبدأ»: لدفعة جارية. ما بدأ أو فيه حضور يبقى بمفتاحه وموعده، وما بقي من العدد يُوزَّع من الغد (أو من
 * بداية المولد إن كانت بعده) على أيام الأسبوع نفسها، بالمفاتيح التي لم تُقفل بالترتيب. الناتج يمر بـmergeDays كالمولد،
 * فلا يمس يومًا مقفلًا ولا يحذف شيئًا. today بتوقيت الرياض yyyy-mm-dd */
export function redistributeDays(g, existing, attendance = {}, now = Date.now()) {
  const live = (existing || []).filter((s) => s.day_key && s.active !== false);
  const locked = live.filter((s) => dayLocked(s, attendance, now));
  const lockedKeys = new Set(locked.map((s) => s.day_key));
  const tomorrow = ymd(new Date(now + 3 * 36e5 + 864e5));
  const lastLocked = locked.map((s) => (s.starts_at ? ymd(new Date(Date.parse(s.starts_at) + 3 * 36e5 + 864e5)) : '')).sort().pop() || '';
  const start = [g.start, tomorrow, lastLocked].sort().pop();
  const n = Math.max(0, g.count - locked.length);
  const keys = [];
  for (let i = 1; keys.length < n; i++) if (!lockedKeys.has(dayKeyOf(i))) keys.push(dayKeyOf(i));
  return generateDays({ ...g, start, count: n, keys });
}

// ── أيام السبرنتات: كل يوم داخل نافذة مرحلته ──
// برنامج السبرنتات لا يوزع أيامه على المدة كلها: لكل نشاط حضور في سبرنت (وفي يوم الختام بعده) أيامه داخل نافذة مرحلته هو،
// في أيام الأسبوع المسموحة. النافذة من cohortPlan، والعدد والمدة من البند. وسبرنت لا يخص الجميع لا يُضاف له يوم إلا إن كان
// فيه نشاط حضور وضعه المدير. يقرؤها مولد الرحلة ومعاينته وكاتب الأيام (nadwa-days.ts) فلا يختلف تاريخ بينها.
export const SPRINT_WEEKDAYS = Object.freeze([0, 1, 2, 3, 4]);
const DAY_MS = 864e5;
const wdOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const plusDays = (iso, n) => ymd(new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS));
const gapDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
/** يوم الجلسة بتوقيت الرياض @param {string | null | undefined} iso */
export const riyadhDayOf = (iso) => (iso ? ymd(new Date(Date.parse(iso) + 3 * 36e5)) : '');

/** أيام الأسبوع المسموحة بين تاريخين، شاملة الطرفين، بلا الأيام المحجوبة (blackout.js) @returns {string[]} */
export function daysInWindow(from, to, weekdays = SPRINT_WEEKDAYS, blocked = []) {
  const out = [];
  if (!from || !to) return out;
  for (let d = from, i = 0; d <= to && i < 800; d = plusDays(d, 1), i++) if (weekdays.includes(wdOf(d)) && !blockedAt(d, blocked)) out.push(d);
  return out;
}

/** أنشطة الحضور التي تُولَّد أيامها في برنامج السبرنتات، بترتيب مراحلها ونوافذها: في كل سبرنت عامل، وفي ما بعد أولها من
 * التأهيل (يوم الختام). بلا سبرنتات: []. الموقوف والمخفي وما حُوّل إلى قراءة لهذه الدفعة و«ورش إضافية» خارجها
 * @param {{ stages?: any[], requirements?: any[], windows?: Record<string, { from: string, to: string }>, off?: Set<string>, cohort?: any, any?: boolean }} o
 * any: المراحل المعطاة كلها من التأهيل بعد السبرنتات (مراحل الختام وحدها)، فلا يُشترط أن يكون بينها سبرنت */
export function sprintDayItems({ stages = [], requirements = [], windows = {}, off = new Set(), cohort = {}, any = false }) {
  const live = stages.filter((s) => s.active !== false && !off.has(s.key)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const first = any ? 0 : live.findIndex(isSprint);
  if (first < 0) return [];
  const hidden = new Set(Array.isArray(cohort?.hidden_requirements) ? cohort.hidden_requirements : []);
  const out = [];
  live.forEach((s, i) => {
    const lane = s.rules?.lane;
    if (!isSprint(s) && (i < first || s.phase === 'impact' || lane === 'track' || lane === 'service')) return;
    const rows = requirements.filter((r) => r.active !== false && r.kind === 'workshop' && r.stage_key === s.key && r.config?.each !== true
      && !r.hidden && !hidden.has(r.code) && cohort?.delivery?.[r.code]?.format !== 'handbook').sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    for (const r of rows) {
      const c = r.config || {};
      const w = windows[s.key] || null;
      const m = Math.round(Number(c.minutes));
      out.push({
        requirement_id: r.id, title: r.title_ar || 'يوم التدريب', stage_key: s.key, stage_title: s.title_ar || s.key, sprint: isSprint(s),
        from: w?.from || null, to: w?.to || null, count: Math.min(DAYS_MAX, Math.max(1, Math.round(Number(c.sessions_required) || 1))),
        minutes: m >= 15 && m <= 720 ? m : 360, mode: c.verify === 'join' ? 'online' : 'in_person', for: sprintRule(s)?.for || null,
      });
    }
  });
  return out;
}

/** تواريخ كل نشاط داخل نافذته: موزعة بالتساوي عليها، ولا يومان في تاريخ واحد، وفي يوم الأسبوع نفسه ما أمكن. ما لا يتسع يُعد في
 * missing ولا يُدفع خارج النافذة أبدًا.
 * items: [{ from, to, count, fixed?: تواريخ باقية كما هي من هذا النشاط }]. notBefore: أول تاريخ مسموح (الغد لدفعة جارية)
 * @param {any[]} items @param {{ weekdays?: number[], notBefore?: string | null, blocked?: any[] }} [o] @returns {{ dates: string[], missing: number }[]} */
export function placeDays(items, { weekdays = SPRINT_WEEKDAYS, notBefore = null, blocked = [] } = {}) {
  const used = new Set(items.flatMap((x) => x.fixed || []));
  let prefer = null;
  return items.map((it) => {
    const want = Math.max(0, it.count - (it.fixed || []).length);
    const lo = it.from && notBefore && notBefore > it.from ? notBefore : it.from;
    const free = daysInWindow(lo, it.to, weekdays, blocked).filter((d) => !used.has(d));
    const n = Math.min(want, free.length);
    const span = lo && it.to ? gapDays(lo, it.to) : 0;
    const dates = [];
    let at = 0;
    for (let i = 0; i < n; i++) {
      // الموضع المتساوي: يوم واحد في وسط النافذة، ويومان في ثلثيها. ويبقى بعده ما يكفي بقية أيام النشاط
      const goal = (span * (i + 1)) / (n + 1);
      const pool = free.slice(at, free.length - (n - i - 1));
      const off = (d) => Math.abs(gapDays(lo, d) - goal);
      const near = (list) => list.reduce((m, d) => (m === null || off(d) < off(m) ? d : m), null);
      const same = prefer === null ? null : near(pool.filter((d) => wdOf(d) === prefer && off(d) <= 3.5));
      const d = same || near(pool);
      dates.push(d); used.add(d);
      at = free.indexOf(d) + 1;
      if (prefer === null && span > 0) prefer = wdOf(d);
    }
    return { dates, missing: want - n };
  });
}

/** خطة أيام مجموعة واحدة لأنشطة السبرنتات كلها، بالعمليات التي يكتبها الكاتب نفسه (create وupdate وcancel وkeep):
 * ما بدأ أو فيه حضور يبقى، وما هو داخل نافذته وفي يوم مسموح يبقى في موعده (نقله المدير أو وُضع قبلًا)، وما خرج عنها يُنقل إليها
 * بمكانه ووقته ومدربه، والناقص يُنشأ. وما لا تتسع له نافذته يبقى كما هو ويُعد في missing، فلا يُلغى يوم لضيق النافذة.
 * @param {any[]} items من sprintDayItems @param {any[]} rows أيام المجموعة القائمة لكل الأنشطة
 * @param {{ weekdays?: number[], notBefore?: string | null, mode?: string | null, time?: string | null, attendance?: Record<string, number>, now?: number, blocked?: any[] }} [o]
 * @returns {{ item: any, missing: number, plan: any[] }[]} */
export function sprintGroupPlan(items, rows, { weekdays = SPRINT_WEEKDAYS, notBefore = null, mode = null, time = null, attendance = {}, now = Date.now(), blocked = [] } = {}) {
  const taken = new Set();
  const sets = items.map((item) => {
    const mine = (rows || []).filter((s) => s.requirement_id === item.requirement_id && s.day_key).sort((a, b) => dayOrder(a.day_key) - dayOrder(b.day_key));
    const live = mine.filter((s) => s.active !== false);
    const locked = live.filter((s) => dayLocked(s, attendance, now));
    const inside = [];
    for (const s of locked) taken.add(riyadhDayOf(s.starts_at));
    for (const s of live) {
      const d = riyadhDayOf(s.starts_at);
      if (locked.includes(s) || !d || !item.from || d < item.from || d > item.to || !weekdays.includes(wdOf(d)) || taken.has(d) || blockedAt(d, blocked) || (notBefore && d < notBefore)) continue;
      taken.add(d); inside.push(s);
    }
    return { item, mine, locked, inside, loose: live.filter((s) => !locked.includes(s) && !inside.includes(s)) };
  });
  const placed = placeDays(sets.map((x) => ({ ...x.item, fixed: [...x.locked, ...x.inside].map((s) => riyadhDayOf(s.starts_at)) })), { weekdays, notBefore, blocked });
  return sets.map(({ item, mine, locked, inside, loose }, i) => {
    const { dates, missing } = placed[i];
    const plan = [...locked.map((s) => ({ op: 'keep', id: s.id, day: s, why: (attendance[s.id] || 0) > 0 ? 'attended' : 'started' }))];
    for (const s of inside) {
      const day = placedDay(item, s, riyadhDayOf(s.starts_at), { mode, time });
      const same = Date.parse(day.starts_at) === Date.parse(s.starts_at) && day.mode === (s.mode || 'in_person');
      plan.push(same ? { op: 'keep', id: s.id, day: s, why: 'inside' } : { op: 'update', id: s.id, day });
    }
    // المفتاح: يوم قائم خارج نافذته أولًا، ثم يوم ملغى يعود، ثم مفتاح جديد
    const reuse = [...loose, ...mine.filter((s) => s.active === false && !((attendance[s.id] || 0) > 0))];
    const keys = new Set(mine.map((s) => s.day_key));
    let next = 1;
    for (const d of dates) {
      const s = reuse.shift();
      if (s) { plan.push({ op: 'update', id: s.id, day: { ...placedDay(item, s, d, { mode, time }), active: true } }); continue; }
      while (keys.has(dayKeyOf(next))) next += 1;
      keys.add(dayKeyOf(next));
      plan.push({ op: 'create', day: placedDay(item, { day_key: dayKeyOf(next) }, d, { mode, time }) });
    }
    const spare = reuse.filter((s) => s.active !== false);
    spare.forEach((s, k) => plan.push(k < missing ? { op: 'keep', id: s.id, day: s, why: 'no_room' } : { op: 'cancel', id: s.id, day: s }));
    return { item, missing, plan: plan.sort((a, b) => dayOrder(a.day.day_key) - dayOrder(b.day.day_key)) };
  });
}
// يوم في تاريخ بعينه: ما كان للقائم من عنوان ووقت ومدة ومكان وسعة ومدرب وهدف يبقى، والجديد من البند
function placedDay(item, prev, date, { mode, time }) {
  const old = prev.starts_at ? new Date(Date.parse(prev.starts_at) + 3 * 36e5).toISOString().slice(11, 16) : null;
  const length = prev.starts_at && prev.ends_at ? Date.parse(prev.ends_at) - Date.parse(prev.starts_at) : item.minutes * 6e4;
  const starts = new Date(`${date}T${time || old || '09:00'}:00${RIYADH_OFFSET}`);
  const how = mode || prev.mode || item.mode;
  const i = dayOrder(prev.day_key);
  const title = item.sprint ? `${item.title}: ${item.stage_title}` : item.title;
  return {
    day_key: prev.day_key, title_ar: prev.title_ar || cleanText(item.count > 1 ? `${title} ${i}` : title, 160),
    starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + length).toISOString(), mode: how === 'online' ? 'online' : 'in_person',
    join_url: how === 'online' ? prev.join_url || null : null, location_ar: how === 'online' ? null : prev.location_ar || null,
    capacity: prev.capacity ?? null, expert_id: prev.expert_id || null, day_goal_ar: prev.day_goal_ar || null,
  };
}
/** ملخص خطة السبرنتات بكلمات المدير: ما بقي داخل نافذته ليس «بدأ أو فيه حضور» @param {any[]} plan */
export function sprintSummaryAr(plan) {
  const n = (f) => plan.filter(f).length;
  const [a, u, c] = ['create', 'update', 'cancel'].map((op) => n((p) => p.op === op));
  const inside = n((p) => p.op === 'keep' && p.why === 'inside');
  const held = n((p) => p.op === 'keep' && (p.why === 'attended' || p.why === 'started'));
  const room = n((p) => p.op === 'keep' && p.why === 'no_room');
  return [a && `يُنشأ ${daysAr(a)}`, u && `يُحدَّث ${daysAr(u)}`, c && `يُلغى ولا يُحذف ${daysAr(c)}`, inside && `يبقى في موعده ${daysAr(inside)}`,
    held && `يبقى كما هو ${daysAr(held)} بدأ أو فيه حضور`, room && `يبقى خارج نافذته ${daysAr(room)} لا تتسع له`].filter(Boolean).join('، ') || 'لا تغيير';
}

/** «كرّر لمجموعة»: الأيام نفسها بمفاتيحها، مزاحة بعدد أيام (0 = الموعد نفسه). لا تحمل المعرّف ولا الحضور */
export function copyDays(days, shiftDays = 0) {
  const shift = Math.round(Number(shiftDays) || 0) * 864e5;
  return (days || []).filter((s) => s.day_key && s.active !== false).map((s) => ({
    day_key: s.day_key, title_ar: s.title_ar, mode: s.mode || 'in_person', join_url: s.join_url || null, location_ar: s.location_ar || null,
    capacity: s.capacity ?? null, expert_id: s.expert_id || null, day_goal_ar: s.day_goal_ar || null,
    starts_at: s.starts_at ? new Date(Date.parse(s.starts_at) + shift).toISOString() : null,
    ends_at: s.ends_at ? new Date(Date.parse(s.ends_at) + shift).toISOString() : null,
  }));
}

/** دمج أيام مولّدة مع أيام المجموعة القائمة. لا حذف أبدًا:
 * • مفتاح جديد: يُنشأ (create).
 * • مفتاح قائم لم يبدأ ولا حضور فيه: يُحدَّث بالجديد (update)، وإن كان ملغى يعود.
 * • مفتاح قائم بدأ أو فيه حضور: يبقى كما هو (keep).
 * • مفتاح قائم لم يرد في الجديد: يُلغى (cancel) إن لم يبدأ ولا حضور فيه، وإلا يبقى.
 * @param {any[]} next @param {any[]} existing صفوف المجموعة بمفاتيحها @param {Record<string, number>} attendance حضور كل جلسة */
export function mergeDays(next, existing, attendance = {}, now = Date.now()) {
  const byKey = new Map((existing || []).filter((s) => s.day_key).map((s) => [s.day_key, s]));
  const locked = (s) => dayLocked(s, attendance, now);
  const plan = [];
  const seen = new Set();
  for (const day of next) {
    seen.add(day.day_key);
    const prev = byKey.get(day.day_key);
    if (!prev) plan.push({ op: 'create', day });
    else if (locked(prev)) plan.push({ op: 'keep', id: prev.id, day: prev, why: (attendance[prev.id] || 0) > 0 ? 'attended' : 'started' });
    else plan.push({ op: 'update', id: prev.id, day: { ...day, active: true } });
  }
  for (const prev of byKey.values()) {
    if (seen.has(prev.day_key) || prev.active === false) continue;
    plan.push(locked(prev) ? { op: 'keep', id: prev.id, day: prev, why: 'outside' } : { op: 'cancel', id: prev.id, day: prev });
  }
  return plan;
}

/** قفل اليوم: فيه حضور أو بدأ، فلا يُنقل ولا يُلغى (المولّد والتكرار وتحرير اليوم الواحد بالقاعدة نفسها) */
export function dayLocked(s, attendance = {}, now = Date.now()) {
  return (attendance[s?.id] || 0) > 0 || (!!s?.starts_at && Date.parse(s.starts_at) <= now);
}

export const daysAr = (n) => countAr(n, 'يوم واحد', 'يومان', 'أيام', 'يومًا');

/** تحرير يوم واحد: الحقول المرسلة وحدها بعد التنظيف بقواعد المولّد، أو { error }. الموعد يُرسل كاملًا (بدء وانتهاء) أو لا يُرسل */
export function cleanDayEdit(input = {}) {
  const out = {};
  if ('active' in input) out.active = input.active !== false;
  if ('day_goal_ar' in input) out.day_goal_ar = cleanText(input.day_goal_ar, DAY_GOAL_MAX) || null;
  if ('title_ar' in input) { const t = cleanText(input.title_ar, 160); if (!t) return { error: 'عنوان اليوم مطلوب' }; out.title_ar = t; }
  if ('mode' in input) {
    out.mode = input.mode === 'online' ? 'online' : 'in_person';
    if (out.mode === 'online') {
      const u = cleanText(input.join_url, 500) || null;
      if (u && !/^https:\/\/\S+$/.test(u)) return { error: 'رابط الاجتماع يبدأ بـ https، أو اتركه فارغًا ليُضاف لاحقًا' };
      Object.assign(out, { join_url: u, location_ar: null });
    } else Object.assign(out, { join_url: null, location_ar: cleanText(input.location_ar, 300) || null });
  }
  if ('capacity' in input) {
    const c = input.capacity === '' || input.capacity == null ? null : Math.round(Number(input.capacity));
    if (c != null && !(c >= 1 && c <= 10000)) return { error: 'السعة من 1 إلى 10000، أو اتركها فارغة' };
    out.capacity = c;
  }
  if ('expert_id' in input) {
    const e = String(input.expert_id || '');
    if (e && !/^[0-9a-f-]{36}$/.test(e)) return { error: 'مدرب غير صالح' };
    out.expert_id = e || null;
  }
  if (input.starts_at || input.ends_at) {
    const [ts, te] = [Date.parse(String(input.starts_at || '')), Date.parse(String(input.ends_at || ''))];
    if (Number.isNaN(ts) || Number.isNaN(te) || !(te > ts)) return { error: 'حدد موعد البدء والانتهاء، والانتهاء بعد البدء' };
    out.starts_at = new Date(ts).toISOString();
    out.ends_at = new Date(te).toISOString();
  }
  return out;
}

/** «أضف يومًا»: المفتاح التالي بإعدادات آخر يوم قائم، بعد أسبوع منه (أو بلا موعد إن لم يكن له موعد). null إن لا أيام */
export function nextDayFrom(days) {
  const all = (days || []).filter((d) => d.day_key);
  if (!all.length) return null;
  const live = all.filter((d) => d.active !== false);
  const last = [...(live.length ? live : all)].sort((a, b) => dayOrder(a.day_key) - dayOrder(b.day_key)).pop();
  const i = Math.max(...all.map((d) => dayOrder(d.day_key))) + 1;
  const week = 7 * 864e5;
  const base = String(last.title_ar || 'يوم التدريب').replace(/\s*\d+$/, '') || 'يوم التدريب';
  return {
    day_key: dayKeyOf(i), title_ar: `${base} ${i}`, mode: last.mode === 'online' ? 'online' : 'in_person', join_url: last.join_url || null,
    location_ar: last.location_ar || null, capacity: last.capacity ?? null, expert_id: last.expert_id || null, day_goal_ar: null,
    starts_at: last.starts_at ? new Date(Date.parse(last.starts_at) + week).toISOString() : null,
    ends_at: last.ends_at ? new Date(Date.parse(last.ends_at) + week).toISOString() : null,
  };
}

/** ملخص الخطة بكلمات المدير */
export function planSummaryAr(plan) {
  const n = (op) => plan.filter((p) => p.op === op).length;
  const parts = [];
  if (n('create')) parts.push(`يُنشأ ${daysAr(n('create'))}`);
  if (n('update')) parts.push(`يُحدَّث ${daysAr(n('update'))}`);
  if (n('cancel')) parts.push(`يُلغى ولا يُحذف ${daysAr(n('cancel'))}`);
  if (n('keep')) parts.push(`يبقى كما هو ${daysAr(n('keep'))} بدأ أو فيه حضور`);
  return parts.join('، ') || 'لا تغيير';
}

/** عدّ الأيام لمشارك في مجموعة. sessions: صفوف workshopStatus بعد التحويل (attended وday_key وgroup_id)، والملغاة مستبعدة سلفًا.
 * live: الجلسات المحتسبة (الإلزامية). المطلوب: وحدات مجموعته (مفتاح يوم، أو جلسة بلا مفتاح بعينها). الحاضر: وحدة حضرها مع أي مجموعة
 * @returns {{ count: number, total: number, units: string[], attendedUnits: string[] }} */
export function dayCount(live, group) {
  const unitOf = (s) => (s.day_key ? `k:${s.day_key}` : `s:${s.id}`);
  // بلا مجموعة: كل يوم بمفتاحه مرة واحدة أيًا كانت مجموعته، فلا تُجمع أيام كل المجموعات مطلوبًا عليه
  const mine = group ? live.filter((s) => !s.group_id || s.group_id === group) : live;
  const units = [...new Set(mine.map(unitOf))];
  const want = new Set(units);
  const done = new Set(live.filter((s) => s.attended && want.has(unitOf(s))).map(unitOf));
  return { count: done.size, total: units.length, units, attendedUnits: [...done] };
}

/** هل يُقبل حضور مشارك في يوم مجموعة أخرى؟ بالمفتاح نفسه، وبسعة متاحة (بلا سعة معلنة = متاحة). وإلا فقرار المشرف بالتسجيل اليدوي
 * @returns {null | 'other_day' | 'full'} null: مقبول */
export function crossGroupRefusal(session, myGroup, myKeys, attendedCount) {
  if (!session?.group_id || !myGroup || session.group_id === myGroup) return null;
  if (!session.day_key || !myKeys.has(session.day_key)) return 'other_day';
  if (session.capacity != null && attendedCount >= Number(session.capacity)) return 'full';
  return null;
}
export const CROSS_GROUP_AR = Object.freeze({
  other_day: 'هذا اليوم لمجموعة أخرى وليس من أيام مجموعتك. احضر يوم مجموعتك، أو اطلب من المشرف تسجيلك',
  full: 'اكتمل عدد هذا اليوم في مجموعته. اطلب من المشرف تسجيل حضورك تعويضًا',
});

/** خط «تدريبك»: أيام مجموعة المشارك وحدها، لكل يوم حالة واحدة وهدفه. raw: جلسات المتطلب كلها (والملغاة معها)
 * @param {any[]} raw @param {any[]} shaped صفوف workshopStatus (بالحضور) @param {string} group */
export function trainingDays(raw, shaped, group, now = Date.now()) {
  const att = new Set(shaped.filter((s) => s.attended).map((s) => (s.day_key ? `k:${s.day_key}` : `s:${s.id}`)));
  const open = new Map(shaped.map((s) => [s.id, s]));
  const seen = new Set();
  return (raw || [])
    .filter((s) => s.day_key && (!s.group_id || s.group_id === group || (!group && !seen.has(s.day_key) && seen.add(s.day_key))))
    .map((s) => {
      const sh = open.get(s.id);
      const undated = !s.starts_at || !s.ends_at;
      const state = s.active === false ? 'cancelled' : att.has(`k:${s.day_key}`) ? 'attended' : sh?.open ? 'open'
        : undated ? 'undated' : Date.parse(s.ends_at) + 1800e3 < now ? 'missed' : 'upcoming';
      return { id: s.id, key: s.day_key, title: s.title_ar, starts_at: undated ? null : s.starts_at, ends_at: undated ? null : s.ends_at,
        mode: s.mode === 'online' ? 'online' : 'in_person', goal: s.day_goal_ar || null, state,
        // نُقل ولم يُحضر بعد: يرى المشارك «نُقل إلى …» بموعده الجديد (الترحيل 20261201600000)
        ...(s.day_moved_from && !undated && (state === 'upcoming' || state === 'open') ? { moved: true } : {}) };
    })
    .sort((a, b) => dayOrder(a.key) - dayOrder(b.key) || String(a.starts_at || '').localeCompare(String(b.starts_at || '')));
}
export const dayOrder = (key) => Number(String(key || '').match(/\d+/)?.[0] || 0);

// ── تعارض المواعيد (المرحلة د): المدرب نفسه أو المكان نفسه في وقت متداخل ──
// تنبيه لا منع: يرى المدير التفاصيل، وله أن يمضي بسبب يُكتب في السجل (override_reason).
export const OVERRIDE_MIN = 3;
const placeKey = (s) => (s?.mode === 'online' ? '' : String(s?.location_ar || '').trim().replace(/\s+/g, ' ').toLowerCase());
const overlaps = (a, b) => Date.parse(a.starts_at) < Date.parse(b.ends_at) && Date.parse(b.starts_at) < Date.parse(a.ends_at);
/** تعارضات يوم مع جلسات أخرى قائمة: [{ id, kind: 'trainer'|'place', title, starts_at, ends_at, cohort_id }]. اليوم الملغى أو بلا موعد لا يتعارض
 * @param {any} day @param {any[]} others @param {Set<string>|string[]} skip معرّفات لا تُقارن (اليوم نفسه، أو أيام تُعاد كتابتها في الخطة نفسها) */
export function dayConflicts(day, others, skip = []) {
  if (!day || day.active === false || !day.starts_at || !day.ends_at) return [];
  const no = new Set(skip);
  if (day.id) no.add(day.id);
  const place = placeKey(day);
  const out = [];
  for (const o of others || []) {
    if (no.has(o.id) || o.active === false || !o.starts_at || !o.ends_at || !overlaps(day, o)) continue;
    const base = { id: o.id, title: o.title_ar || '', starts_at: o.starts_at, ends_at: o.ends_at, cohort_id: o.cohort_id || null };
    if (day.expert_id && o.expert_id === day.expert_id) out.push({ ...base, kind: 'trainer' });
    if (place && placeKey(o) === place) out.push({ ...base, kind: 'place' });
  }
  return out;
}
/** يوم في الأيام المحجوبة: تعارض من نوع blocked يمضي بسبب مكتوب كغيره @param {any} day @param {any[]} blocked */
export function blockedConflicts(day, blocked) {
  if (!day || day.active === false || !day.starts_at || !day.ends_at) return [];
  const r = blockedAt(riyadhDayOf(day.starts_at), blocked);
  return r ? [{ id: null, kind: 'blocked', title: r.title, starts_at: day.starts_at, ends_at: day.ends_at, cohort_id: null }] : [];
}
/** سطر تعارض بكلمات المدير. when: منسق الموعد (للعرض بتوقيت الرياض) */
export function conflictAr(c, when = (iso) => iso) {
  if (c.kind === 'blocked') return `${when(c.starts_at)} داخل «${c.title}» من الأيام المحجوبة`;
  return `${c.kind === 'trainer' ? 'المدرب نفسه' : 'المكان نفسه'} في «${c.title}» ${when(c.starts_at)}${c.cohort ? ` (${c.cohort})` : ''}`;
}
export const CONFLICT_FAIL_AR = 'يتعارض الموعد مع جلسة أخرى للمدرب نفسه أو في المكان نفسه، أو يقع في الأيام المحجوبة. راجع التفاصيل، أو امضِ بذكر السبب';
/** سبب تجاوز التعارض بعد التنظيف، أو null */
export const cleanOverride = (v) => { const t = String(v ?? '').trim().slice(0, 300); return t.length >= OVERRIDE_MIN ? t : null; };
/** اختيار البريد عند نقل اليوم أو إلغائه: send (يُبلَّغ المتأثرون) أو silent. غيابه = send */
// غياب الاختيار لا يُرسل: الواجهة ترسل «send» صراحة، وغيرها (حزمة قديمة أو سكربت) لا يبلغ المشاركين دون قصد
export const dayMailOf = (v) => (v === 'send' ? 'send' : 'silent');
