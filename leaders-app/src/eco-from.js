// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: القادم من أداة (المرحلة 3 من علاج التباس الهوية، قرار المالك 2026-12-06)
// ════════════════════════════════════════════════════════════════
// القادة لا يُدخل بتذكرة من أداة أبدًا. الأداة تفتح القادة على «#eco-from=<إثبات>»: نص معتم قصير العمر يصدره الخادم
// لصاحب جلستها (supabase/functions/leaders-api/eco.ts · sealProof). هنا يُلتقط ويُمسح من العنوان قبل أول رسم، ثم:
//   بجلسة مشارك: يُسأل الخادم هل الإثبات لحسابه (eco.from.me). إن اختلفا يُعرض عليه أن يبقى أو يكمل بحساب المصدر.
//   بلا جلسة: يُسأل عن بريد الإثبات (eco.from) ليُعبأ به حقل الدخول المعتاد وحده. الدخول نفسه كما هو.
// البريد لا يظهر في العنوان، والإثبات لا يُخزَّن هنا ولا يُسأل عنه إلا مرة. أي تعذّر: لا كلمة، والقادة كما هو.
import { call, send } from './api.js';

export const ECO_FROM_RE = /^[A-Za-z0-9_-]{40,600}$/;
export const ECO_FROM_TEXT = {
  title: 'أنت داخل القادة بحساب غير حساب المنصة',
  here: 'داخل القادة بحساب',
  there: 'وجئت من المنصة بحساب',
  stay: 'ابقَ في الحساب الحالي',
  go: 'أكمل بحساب المصدر',
  hint: 'إن أكملت تخرج من هذا الحساب هنا، وتدخل بالآخر بدخول القادة المعتاد.',
};

// يفصل «eco-from=<إثبات>» عن بقية جزء #. الفاسد الشكل والمكرر يُمسح ولا يُستعمل
export function takeEcoFrom(hash) {
  const parts = String(hash || '').replace(/^#/, '').split('&').filter(Boolean);
  const mine = parts.filter((p) => p.startsWith('eco-from='));
  if (!mine.length) return { proof: null, found: false, rest: parts.join('&') };
  let v = '';
  try { v = decodeURIComponent(mine[0].slice('eco-from='.length)); } catch { v = ''; }
  return { proof: mine.length === 1 && ECO_FROM_RE.test(v) ? v : null, found: true, rest: parts.filter((p) => !p.startsWith('eco-from=')).join('&') };
}

let _proof = null;
// يُنادى مرة عند تحميل الصفحة قبل أول رسم (main.jsx): يمسح الإثبات من العنوان ويحفظه في الذاكرة وحدها
export function stashEcoFrom(win = window) {
  try {
    const t = takeEcoFrom(win.location.hash);
    if (!t.found) return false;
    win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search + (t.rest ? '#' + t.rest : ''));
    _proof = t.proof;
    return !!_proof;
  } catch { return false; }
}
export const ecoFromPending = () => !!_proof;
export const _resetEcoFrom = () => { _proof = null; };

// سؤال واحد عن الإثبات ثم يُنسى. signedIn: هل في القادة جلسة مشارك الآن.
// يعيد { conflict: بريد المصدر } حين يختلف عن الحساب الداخل، أو { prefill: بريد المصدر } بلا جلسة، وإلا null
export async function askEcoFrom(signedIn, { viaSession = call, open = (a, b) => send(a, null, b) } = {}) {
  const proof = _proof;
  _proof = null;
  if (!proof) return null;
  try {
    const r = signedIn ? await viaSession('eco.from.me', { proof }) : await open('eco.from', { proof });
    if (!r || r.success !== true || r.known !== true || typeof r.email !== 'string' || !r.email) return null;
    if (signedIn) return r.same === false ? { conflict: r.email } : null;
    return { prefill: r.email };
  } catch { return null; }
}
