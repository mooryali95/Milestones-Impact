// مهلة كل قسم في طلب اللوحة المجمّع (xp.dashboard): القسم الذي يتأخر لا يحجب الرد، بل يُرجأ فيطلبه قسمه وحده
// من الواجهة (اللوحة الخفيفة تفعل ذلك أصلًا). ويُسجَّل القسم البطيء باسمه وزمنه، فيُعرف أي قسم ثقل.

// 1.5 ث: اللوحة تصل سريعًا بما جهز، والقسم الأبطأ يطلب نفسه بعدها (كانت 4 ث فبقي الانتظار طويلًا)
export const PRELOAD_DEADLINE_MS = 1_500;
export const PRELOAD_SLOW_MS = 1_000;
export const DEFERRED = Object.freeze({ deferred: true });

/** يسابق وعد القسم مهلته. يرجع نتيجته، أو DEFERRED عند انقضاء المهلة. الرفض المتأخر يُبتلع فلا يبقى بلا معالج
 * @param {string} name @param {Promise<unknown>} p @param {{ ms?: number, slowMs?: number, log?: (m: string) => void, now?: () => number }} [o] */
export function withDeadline(name, p, { ms = PRELOAD_DEADLINE_MS, slowMs = PRELOAD_SLOW_MS, log = (m) => console.warn(m), now = () => performance.now() } = {}) {
  const t0 = now();
  let timer;
  const done = Promise.resolve(p).then((v) => {
    const dt = now() - t0;
    if (dt >= slowMs) log(`leaders-api slow-part ${name} ${Math.round(dt)}ms`);
    return v;
  });
  done.catch(() => {});
  const late = new Promise((r) => { timer = setTimeout(() => { log(`leaders-api deferred-part ${name} >${ms}ms`); r(DEFERRED); }, ms); });
  return Promise.race([done, late]).finally(() => clearTimeout(timer));
}

/** يبني preload من نتائج الأقسام: المرجأ يُحذف ويُسمّى في deferred، فتطلبه أقسامه وحدها
 * @param {Record<string, unknown>} parts */
export function preloadOf(parts) {
  /** @type {Record<string, unknown>} */ const out = {};
  const deferred = [];
  for (const [k, v] of Object.entries(parts)) { if (v === DEFERRED) deferred.push(k); else out[k] = v; }
  if (deferred.length) out.deferred = deferred;
  return out;
}
