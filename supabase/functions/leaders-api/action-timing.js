// زمن كل فعل (المرحلة 0، أرضية القياس): منطق خالص بلا قاعدة ولا شبكة. يجمع العينات في الذاكرة بمفتاح (الساعة، الفعل)
// ثم تُدفع صفوفًا إلى leaders.action_timings (action-timing.ts). أعداد وأزمنة واسم الفعل وحدها: لا مستخدم ولا جسم طلب.
export const SLOW_MS = [800, 1500, 3000];
// أقل فاصل بين دفعتين من النسخة نفسها. أول طلب للنسخة يُدفع فورًا، فالإقلاع البارد لا يضيع إن ماتت النسخة بعده
export const FLUSH_EVERY_MS = 5000;

export const hourOf = (at) => new Date(Math.floor(at / 36e5) * 36e5).toISOString();

/** يضيف عينة إلى المجمّع. ok=false لرد 5xx وحده: الرفض (4xx) جواب صحيح لا خطأ.
 * @param {Map<string, any>} map @param {string | undefined} action @param {number} ms
 * @param {{ ok?: boolean, cold?: boolean, at?: number, db?: { n: number, ms: number } | null }} [opts] */
export function addSample(map, action, ms, { ok = true, cold = false, at = Date.now(), db = null } = {}) {
  if (!action || !Number.isFinite(ms)) return map;
  const d = Math.max(0, Math.round(ms)), hour = hourOf(at), key = `${hour}|${action}`;
  const r = map.get(key) || { hour, action, n: 0, errors: 0, sum_ms: 0, max_ms: 0, over_800: 0, over_1500: 0, over_3000: 0, cold: 0, cold_ms: 0, db_n: 0, db_ms: 0, db_max: 0 };
  r.n += 1; r.sum_ms += d; r.max_ms = Math.max(r.max_ms, d);
  if (!ok) r.errors += 1;
  if (d >= SLOW_MS[0]) r.over_800 += 1;
  if (d >= SLOW_MS[1]) r.over_1500 += 1;
  if (d >= SLOW_MS[2]) r.over_3000 += 1;
  if (cold) { r.cold += 1; r.cold_ms += d; }
  // استعلامات القاعدة في هذا الطلب (db-count.ts): عددها ومجموع زمنها وأكثر ما بلغه طلب واحد
  if (db && Number.isFinite(db.n)) { const q = Math.max(0, Math.round(db.n)); r.db_n += q; r.db_ms += Math.max(0, Math.round(db.ms || 0)); r.db_max = Math.max(r.db_max, q); }
  map.set(key, r);
  return map;
}

/** يفرّغ المجمّع ويعيد صفوفه. */
export function takeRows(map) {
  const rows = [...map.values()];
  map.clear();
  return rows;
}

/** هل تُدفع الآن؟ أول دفعة للنسخة فورًا، ثم مرة كل FLUSH_EVERY_MS على الأكثر. */
export const flushDue = (size, lastFlushAt, now = Date.now()) => size > 0 && (!lastFlushAt || now - lastFlushAt >= FLUSH_EVERY_MS);

// ── المهمة الساعية: أي خطواتها فشل؟ ──
// كل خطوة بحارسها تعيد { ..., error } عند الرمي (index.ts cron.expert-offers)، ومسح العروض يعيد offers_error في أعلى النتيجة.
/** @returns {{ failed: string[], errors: Record<string, string> }} */
export function failedSteps(result) {
  const failed = [], errors = {};
  for (const [k, v] of Object.entries(result || {})) {
    let msg = null;
    if (k.endsWith('_error') && v) msg = String(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && v.error) msg = String(v.error);
    else if (v === 'failed') msg = 'failed';
    if (msg === null) continue;
    const name = k.endsWith('_error') ? k.slice(0, -'_error'.length) : k;
    failed.push(name); errors[name] = msg.slice(0, 300);
  }
  return { failed: failed.sort(), errors };
}
