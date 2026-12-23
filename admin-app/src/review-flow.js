// ════════════════════════════════════════════════════════════════
// شاشة المراجعة: منطق الطابور والحقول، خالص بلا React ولا خادم
// ════════════════════════════════════════════════════════════════
// البنود من صندوق «ينتظرني» نفسه (admin.inbox) بترتيبه، فلا قائمة ثانية. ما يُقرَّر هنا يبقى في الطابور معلَّمًا «تم»
// حتى تُغادر الشاشة، وما قرره غيرك يخرج منه.

import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';

// معرّف البند وحده يتكرر في بنود اللجنة (صف لكل محكّم)، فالمفتاح بالنوع والمعرّف والوصف
export const keyOf = (i) => `${i.kind}|${i.id}|${i.sub || ''}`;

/**
 * الطابور بعد كل تحديث للصندوق: الترتيب الأول ثابت، والجديد في آخره، وما خرج من الصندوق يسقط ما لم يُقرَّر هنا.
 * @param {any[]} before ما كان معروضًا
 * @param {any[]} items بنود الصندوق الآن
 * @param {Record<string, any>} log ما قُرّر هنا بمفتاحه
 */
export function mergeQueue(before, items, log) {
  const now = new Map(items.map((i) => [keyOf(i), i]));
  const kept = before.filter((i) => now.has(keyOf(i)) || log[keyOf(i)]).map((i) => now.get(keyOf(i)) || i);
  const have = new Set(kept.map(keyOf));
  return [...kept, ...items.filter((i) => !have.has(keyOf(i)))];
}

/** البند المفتوح التالي بعد key، ثم من أول القائمة. لا شيء بقي: null */
export function nextOpen(queue, key, log) {
  const at = Math.max(0, queue.findIndex((i) => keyOf(i) === key));
  return [...queue.slice(at + 1), ...queue.slice(0, at)].find((i) => !log[keyOf(i)]) || null;
}

/** نافذة القائمة حول المفتوح، فلا تُرسم مئات الصفوف */
export function around(queue, key, size = 60) {
  const at = Math.max(0, queue.findIndex((i) => keyOf(i) === key));
  const from = Math.min(Math.max(0, at - 20), Math.max(0, queue.length - size));
  return { from, rows: queue.slice(from, from + size), after: Math.max(0, queue.length - from - size) };
}

/** أول حقل لم يستوفِ شرطه، بنصه: حد الخادم نفسه يُفحص قبل العدّ، فلا يعود الرفض بعد الانتقال إلى البند التالي */
export function fieldBlock(fields, values = {}) {
  for (const f of fields || []) {
    const v = String(values[f.name] ?? '').trim();
    if (!v && f.optional) continue;
    if (f.options) { if (!v) return { name: f.name, text: `اختر ${f.label}` }; continue; }
    const min = f.min || 1;
    if (v.length < min) return { name: f.name, text: min > 1 ? `${f.label}: ${min} أحرف على الأقل` : `اكتب ${f.label}` };
  }
  return null;
}

export const valuesOf = (fields, typed = {}) => Object.fromEntries((fields || []).map((f) => [f.name, typed[f.name] ?? f.value ?? '']));
export const typedSomething = (typed) => Object.values(typed || {}).some((v) => String(v ?? '').trim());

// قراره أكبر من شريط واحد (معيار كامل، أو توقيعات، أو تأكيد بالاسم، أو ورقة حضور): يُفتح في صفحته، وسطره يقول ما يجري هناك
export const OPEN_ONLY = {
  capstone: ['اقرأ الوثيقة', 'تُقيَّم الوثيقة بمعيارها في صفحتها، ومنها تُعتمد أو تُعاد'],
  final: ['افتح التقييم الختامي', 'يُعتمد التقييم الختامي من ملف المشارك بعد قراءة مكوّناته'],
  erasure: ['افتح طلب الحذف', 'يُنفَّذ الحذف أو يُرد من ورقة الطلب، والحذف نهائي'],
  f360: ['افتح قوائم 360', 'تُعتمد قائمة المقيّمين من صفحتها'],
  coaching_group_confirm: ['افتح ورقة الحضور', 'يُسجَّل حضور كل مدعو من ورقة الجلسة'],
  panel_overdue: ['افتح ملف المشارك', 'محكّم تجاوز موعده: ذكّره أو أعد الإسناد'],
  panel_stuck: ['افتح ملف المشارك', 'المبادرة متوقفة في لجنة التحكيم'],
  panel_below_quorum: ['افتح ملف المشارك', 'النتيجة مؤقتة لأن المحكّمين أقل من النصاب، وتُنشر وحدها في موعدها'],
  panel_no_summary: ['افتح ملف المشارك', 'خلاصة رئيس اللجنة لم تُكتب بعد'],
};
export const isNative = (kind) => !!INBOX_KINDS[kind] && !OPEN_ONLY[kind];

/** سؤال رابط الشاشة: نوع الطابور والبند المفتوح */
export const reviewQuery = (i) => new URLSearchParams({ kind: i.kind, ...(i.id ? { item: String(i.id) } : {}) }).toString();
export const readReview = (qs) => { const p = new URLSearchParams(qs || ''); return { kind: p.get('kind') || '', item: p.get('item') || '' }; };
