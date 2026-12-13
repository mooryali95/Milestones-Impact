// ════════════════════════════════════════════════════════════════
// القرار المؤجَّل بنافذة تراجع (سرعة القرار في بوابة الخبير، قرار المالك 2026-12-13)
// ════════════════════════════════════════════════════════════════
// القرار لا يُرسل فور تأكيده: يبقى عند العميل UNDO_MS، فالتراجع يلغيه قبل أن يصل الخادم، فلا إجراء عكسي ولا سجل ولا بريد.
// انتهاء العدّ أو «أرسل الآن» أو مغادرة الصفحة (pagehide، أو إخفاؤها) يرسله مرة واحدة: الإرسال محروس بعلم، فلا يتكرر
// ولو اجتمعت أسبابه. المغادرة ترسل بطلب keepalive (api.js) فيكمل بعد الإغلاق؛ sendBeacon لا يحمل ترويسات الجلسة فلا يصلح.
// ضمانات الموثوقية (decideWithCheck: انتظار محدود وإعادة الجسم نفسه و«محفوظ من قبل») داخل send نفسها كما هي.
export const UNDO_MS = 10_000;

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
    return result;
  };
  return {
    get state() { return state; },
    get left() { return left; },
    start() {
      if (state !== 'idle') return;
      state = 'waiting';
      onTick(left);
      iv = timers.setInterval(() => { left = Math.max(0, left - 1); onTick(left); }, 1000);
      t = timers.setTimeout(() => fire(false), ms);
    },
    /** التراجع: ينجح ما دام لم يُرسل، ويعيد false بعد الإرسال */
    cancel() {
      if (state !== 'waiting') return false;
      state = 'cancelled';
      stop();
      return true;
    },
    /** أرسل الآن (أو عند المغادرة بـ keepalive)، مرة واحدة */
    flush({ keepalive = false } = {}) { return fire(keepalive); },
  };
}

/** يرسل القرار المعلّق فور مغادرة الصفحة أو إخفائها، ويعيد دالة الفك */
export function flushOnLeave(win, getPending) {
  if (!win?.addEventListener) return () => {};
  const go = () => { const p = getPending(); if (p && p.state === 'waiting') p.flush({ keepalive: true }); };
  const vis = () => { if (win.document?.visibilityState === 'hidden') go(); };
  win.addEventListener('pagehide', go);
  win.document?.addEventListener?.('visibilitychange', vis);
  return () => { win.removeEventListener('pagehide', go); win.document?.removeEventListener?.('visibilitychange', vis); };
}
