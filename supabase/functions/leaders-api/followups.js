// «موعد متابعة» على مشارك (اعتماد المالك 2026-12-31): القواعد وحدها، بلا قاعدة ولا واجهة. يقرؤها الخادم (followups.ts) واللوحة
export const FOLLOW_MIN = 3;
export const FOLLOW_MAX = 200;
/** ما نُسي يُحذف بعد هذه الأيام من موعده */
export const FOLLOW_KEEP_DAYS = 30;
const AHEAD_DAYS = 366;

const DAY = 864e5;
const ms = (d) => Date.parse(`${d}T00:00:00Z`);
export const shiftDay = (day, n) => new Date(ms(day) + n * DAY).toISOString().slice(0, 10);
const realDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(ms(d)) && new Date(ms(d)).toISOString().slice(0, 10) === d;

/** نص الموعد: سطر واحد. @returns {{ body?: string, error?: string }} */
export function cleanBody(v) {
  const body = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (body.length < FOLLOW_MIN) return { error: 'اكتب ما الذي ستفعله' };
  if (body.length > FOLLOW_MAX) return { error: `اختصره في سطر واحد (${FOLLOW_MAX} حرف على الأكثر)` };
  return { body };
}

/** يوم الموعد: من اليوم إلى سنة. undo: التراجع عن «تم» يعيد الموعد بيومه ولو فات. @returns {{ due_on?: string, error?: string }} */
export function cleanDay(v, today, { undo = false } = {}) {
  const d = String(v ?? '').trim();
  if (!realDay(d)) return { error: 'اختر يوم الموعد' };
  if (d < (undo ? shiftDay(today, -FOLLOW_KEEP_DAYS) : today)) return { error: 'اليوم المختار فات، اختر يومًا قادمًا' };
  if (d > shiftDay(today, AHEAD_DAYS)) return { error: 'اختر يومًا خلال سنة' };
  return { due_on: d };
}
