// آخر قائمة «مشاركوك» ناجحة في هذه الجلسة (ملاحظة الخبير N2، 2026-12-12): تعذّر التحديث بعدها يُبقيها معروضة بسطر وزر
// «أعد المحاولة»، لا هيكلًا فارغًا ولا خطأً يُسقط القسم وما فوقه. في ذاكرة الصفحة وحدها (لا تخزين على الجهاز)، فتُنسى بتحديث
// الصفحة أو الخروج، ولا يرى خبير آخر على الجهاز نفسه قائمة غيره. RetryLine وحده لمن لا قراءة سابقة له
export const rosterMemory = { last: null };

/** @param {any} prev المعروض الآن @param {any} r الرد الجديد @returns {{ d: any, stale: any }} */
// انتهاء الجلسة أو إيقافها ليس تعذّرًا لحظيًا: تُنسى القائمة ويُعرض الرد نفسه، فلا تبقى قائمة خبير بعد خروج جلسته
const ENDED = new Set(['session', 'suspended']);
export function rosterState(prev, r, memory = rosterMemory) {
  if (r?.success) { memory.last = r; return { d: r, stale: null }; }
  if (ENDED.has(r?.code)) { memory.last = null; return { d: r, stale: null }; }
  const base = (prev?.success ? prev : null) || memory.last;
  return base ? { d: base, stale: r || { success: false } } : { d: r, stale: null };
}
export const forgetRoster = (memory = rosterMemory) => { memory.last = null; };
