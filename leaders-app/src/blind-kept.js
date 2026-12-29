// ════════════════════════════════════════════════════════════════
// تقييم الرأي الثاني والتحكيم قبل إرساله: لا يضيع بالتنقل داخل اللوحة، ولا يُخزَّن على الجهاز
// ════════════════════════════════════════════════════════════════
// في ذاكرة الصفحة وحدها: يعود حين يفتح الخبير البند نفسه، ويزول بإرساله أو بحذفه أو بالخروج من الحساب أو بإغلاق الصفحة.
// وما دام فيها تقييم لم يُرسل يحذّر المتصفح قبل إغلاق الصفحة، ولا يعاد تحميلها للتحديث (unsaved-registry.js).
import { registerUnsaved } from '../../shared/ui/unsaved-registry.js';

const kept = new Map();
let owner = null;
let off = null;
const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
const sync = () => {
  if (kept.size && !off) {
    const un = registerUnsaved(() => kept.size > 0);
    window.addEventListener('beforeunload', warn);
    off = () => { un(); window.removeEventListener('beforeunload', warn); };
  } else if (!kept.size && off) { off(); off = null; }
};

/** ردود الخادم التي تقطع أن البند لم يعد له: سُحب أو أُغلق أو أُعيد. فلا يبقى له تقييم معلّق بلا باب إليه */
export const goneFor = (r) => !!r && !r.success && ['not_found', 'released', 'closed'].includes(r.code);

/** @typedef {{ scores: Record<string, number>, note: string }} BlindScore */
export const blindKept = {
  /** @returns {BlindScore | null} */
  get: (key) => kept.get(key) || null,
  /** @param {string} key @param {BlindScore} v */
  keep(key, v) { if (Object.keys(v.scores).length || v.note.trim()) kept.set(key, v); else kept.delete(key); sync(); },
  drop(key) { kept.delete(key); sync(); },
  clear() { kept.clear(); sync(); },
  // انتهت جلسة خبير ودخل غيره في الصفحة نفسها: ما كتبه الأول ليس للثاني. وإن عاد هو وجد ما كتبه
  forOwner(id) { if (owner !== null && owner !== id) blindKept.clear(); owner = id; },
  keys: (prefix) => [...kept.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
  any: () => kept.size > 0,
};
