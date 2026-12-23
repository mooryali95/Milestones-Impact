// ════════════════════════════════════════════════════════════════
// القرار المؤجَّل بنافذة تراجع (سرعة القرار في بوابة الخبير، قرار المالك 2026-12-13)
// ════════════════════════════════════════════════════════════════
// القرار لا يُرسل فور تأكيده: يبقى عند العميل UNDO_MS، فالتراجع يلغيه قبل أن يصل الخادم، فلا إجراء عكسي ولا سجل ولا بريد.
// انتهاء العدّ أو «أرسل الآن» أو مغادرة الصفحة (pagehide، أو إخفاؤها) يرسله مرة واحدة: الإرسال محروس بعلم، فلا يتكرر
// ولو اجتمعت أسبابه. المغادرة ترسل بطلب keepalive (api.js) فيكمل بعد الإغلاق؛ sendBeacon لا يحمل ترويسات الجلسة فلا يصلح.
// ضمانات الموثوقية (decideWithCheck: انتظار محدود وإعادة الجسم نفسه و«محفوظ من قبل») داخل send نفسها كما هي.
export const UNDO_MS = 10_000;

// كل قرار معلّق أو في الطريق، من أي سطح (البطاقة، نموذج القرار): الخروج يُتمّها قبل أن تنتهي الجلسة
const OPEN = new Set();
/**
 * يرسل كل قرار معلّق الآن وينتظر ما أُرسل ولم يصل رده. true: حُفظت كلها، وfalse: رُفض أحدها، و'unsure': انقضت المهلة وأحدها
 * بلا رد، فلا يُعامل كأنه حُفظ: إعادة إرساله (decideWithCheck) تحتاج الجلسة. المستدعي يقارن بـtrue صراحة
 * @returns {Promise<true | false | 'unsure'>}
 */
export async function flushPending({ wait = 8000 } = {}) {
  const list = [...OPEN];
  if (!list.length) return true;
  let t;
  let refused = false;
  const late = new Promise((res) => { t = setTimeout(() => res('unsure'), wait); });
  const one = (p) => Promise.resolve(p.flush()).catch(() => ({ success: false })).then((r) => { if (r?.success === false) refused = true; });
  const got = await Promise.race([Promise.all(list.map(one)).then(() => true), late]);
  clearTimeout(t);
  return refused ? false : got;
}

/**
 * @param {{ send: (o: { keepalive: boolean }) => any, ms?: number, onTick?: (left: number) => void,
 *   timers?: { setTimeout: Function, clearTimeout: Function, setInterval: Function, clearInterval: Function } }} o
 */
export function createUndoSend({ send, ms = UNDO_MS, onTick = () => {}, timers = globalThis }) {
  let state = 'idle';
  let t = null;
  let iv = null;
  let left = Math.ceil(ms / 1000);
  let result = null;
  const stop = () => { if (t) timers.clearTimeout(t); if (iv) timers.clearInterval(iv); t = null; iv = null; };
  const fire = (keepalive) => {
    if (state !== 'waiting') return result;
    state = 'sent';
    stop();
    result = Promise.resolve().then(() => send({ keepalive }));
    const done = () => { OPEN.delete(api); };
    result.then(done, done);
    return result;
  };
  const api = {
    get state() { return state; },
    get left() { return left; },
    start() {
      if (state !== 'idle') return;
      state = 'waiting';
      OPEN.add(api);
      onTick(left);
      iv = timers.setInterval(() => { left = Math.max(0, left - 1); onTick(left); }, 1000);
      t = timers.setTimeout(() => fire(false), ms);
    },
    /** التراجع: ينجح ما دام لم يُرسل، ويعيد false بعد الإرسال */
    cancel() {
      if (state !== 'waiting') return false;
      state = 'cancelled';
      OPEN.delete(api);
      stop();
      return true;
    },
    /** أرسل الآن (أو عند المغادرة بـ keepalive)، مرة واحدة */
    flush({ keepalive = false } = {}) { return fire(keepalive); },
  };
  return api;
}

/**
 * يرسل القرار المعلّق فور مغادرة الصفحة أو إخفائها، ويعيد دالة الفك.
 * stay: الإخفاء من فتحٍ منا (الدليل في تبويب آخر) لا مغادرة، فتبقى المهلة. والإغلاق يرسل في كل حال
 */
export function flushOnLeave(win, getPending, stay = () => false) {
  if (!win?.addEventListener) return () => {};
  const go = () => { const p = getPending(); if (p && p.state === 'waiting') p.flush({ keepalive: true }); };
  const vis = () => { if (win.document?.visibilityState === 'hidden' && !stay()) go(); };
  win.addEventListener('pagehide', go);
  win.document?.addEventListener?.('visibilitychange', vis);
  return () => { win.removeEventListener('pagehide', go); win.document?.removeEventListener?.('visibilitychange', vis); };
}
