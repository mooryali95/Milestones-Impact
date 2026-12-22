// زمن كل فعل وسجل المهمة الساعية (المرحلة 0): الكتابة إلى القاعدة. كل تعذّر هنا صامت: القياس لا يُفشل طلبًا ولا يؤخره،
// وقبل ترحيل 20261220100000 تُهمل الكتابة وتجري المهمة بلا سجل ولا قفل كما كانت.
import { alertOps, db } from './core.ts';
import { addSample, failedSteps, flushDue, takeRows } from './action-timing.js';

const samples = new Map();
let cold = true, lastFlushAt = 0, flushing: Promise<void> | null = null;

async function flush() {
  const rows = takeRows(samples);
  if (!rows.length) return;
  try {
    const { error } = await db.rpc('action_timings_add', { p_rows: rows });
    if (error) console.warn('action timings:', error.message);
  } catch (e) { console.warn('action timings:', String((e as Error)?.message || e)); }
}

/** عينة بعد الرد: تُجمع في الذاكرة وتُدفع في الخلفية (EdgeRuntime.waitUntil)، فلا ينتظرها الرد. */
export function observe(action: string | undefined, status: number, ms: number, tally?: { n: number; ms: number }) {
  if (!action) return;
  addSample(samples, action, ms, { ok: status < 500, cold, db: tally });
  cold = false;
  if (flushing || !flushDue(samples.size, lastFlushAt)) return;
  lastFlushAt = Date.now();
  flushing = flush().finally(() => { flushing = null; });
  try { (globalThis as any).EdgeRuntime?.waitUntil?.(flushing); } catch { /* بيئة بلا waitUntil */ }
}
/** للاختبارات: ينتظر الدفعة الجارية. */
export const settled = () => flushing ?? Promise.resolve();

// ── المهمة الدورية: قفل وسجل ──
export const CRON_LEASE_SECONDS = 15 * 60;
/** رقم التشغيل، أو 'busy' إن كان تشغيل سابق جاريًا، أو null إن تعذّر السجل (فتجري المهمة بلا سجل). */
export async function cronBegin(job: string): Promise<number | 'busy' | null> {
  try {
    const { data, error } = await db.rpc('cron_run_begin', { p_job: job, p_lease_seconds: CRON_LEASE_SECONDS });
    if (error) { console.warn('cron run begin:', error.message); return null; }
    return data === null || data === undefined ? 'busy' : Number(data);
  } catch (e) { console.warn('cron run begin:', String((e as Error)?.message || e)); return null; }
}
/** يسجّل نهاية التشغيل، ويعيد الخطوات التي بلغت فشلين متتاليين الآن (للتنبيه مرة واحدة). */
export async function cronEnd(id: number | null, result: unknown): Promise<{ failed: string[]; errors: Record<string, string>; repeated: string[] }> {
  const { failed, errors } = failedSteps(result);
  if (id === null) return { failed, errors, repeated: [] };
  try {
    const { data, error } = await db.rpc('cron_run_end', { p_id: id, p_failed: failed, p_errors: errors });
    if (error) { console.warn('cron run end:', error.message); return { failed, errors, repeated: [] }; }
    return { failed, errors, repeated: Array.isArray(data) ? data.map(String) : [] };
  } catch (e) { console.warn('cron run end:', String((e as Error)?.message || e)); return { failed, errors, repeated: [] }; }
}

/** يلف مهمة دورية بقفلها وسجلها: تتخطى إن كان تشغيل سابق جاريًا، وتنبّه مرة لخطوة فشلت في تشغيلين متتاليين. */
export async function guarded<T extends Record<string, unknown>>(job: string, action: string, body: () => Promise<T>) {
  const run = await cronBegin(job);
  if (run === 'busy') return { skipped: 'busy' as const };
  const result = await body();
  const { failed, repeated } = await cronEnd(run, result);
  if (repeated.length) {
    await alertOps('internal', { action, message: `خطوات فشلت في تشغيلين متتاليين: ${repeated.join('، ')}` }, { key: 'cron' })
      .catch((e) => console.error('cron alert', e));
  }
  return { ...result, failed_steps: failed };
}
