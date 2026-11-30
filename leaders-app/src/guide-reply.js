// ════════════════════════════════════════════════════════════════
// المساعد الذكي، المرحلة 4: ما يُعرض تحت رد المساعد (تصور 2026-11-30)
// ════════════════════════════════════════════════════════════════
// جواب البطاقة (source local مع ref): سطر مصدر «من كتابك: ...» يفتح الباب، ثم «هل أجاب هذا؟».
// «لا، أريد تطبيقًا على حالتي» يعيد السؤال نفسه متجاوزًا البنك إلى النموذج إن كان مفعّلًا، وإلا يفتح الاستشارة.
// «هل تقصد» (verdict suggest): زر يختار البطاقة المقترحة بمعرّفها، وآخر يرفضها فيكمل السؤال مساره.
import { cardSourceLine } from '../../supabase/functions/leaders-api/guide-bank.js';

// حدث فتح الكتاب على باب وقسم: يلتقطه App.jsx (openBook)، فلا يُمرر فتح الكتاب عبر كل لوحة تحوي المحادثة
export const OPEN_BOOK = 'leaders:open-book';

export const GUIDE_REPLY_AR = {
  helped: 'هل أجاب هذا؟',
  yes: 'نعم',
  no: 'لا، أريد تطبيقًا على حالتي',
  thanks: 'سرّنا ذلك.',
  pick: 'نعم، هذا ما أقصد',
  other: 'لا، سؤالي مختلف',
};

/** نوع ما تحت الرد: suggest لـ«هل تقصد»، وcard لجواب البطاقة بموضعه في الكتاب، وplain لما سواهما */
export function replyKind(m) {
  if (!m || m.role !== 'assistant') return 'plain';
  if (m.verdict === 'suggest' && m.suggest?.card_id != null) return 'suggest';
  if (m.source === 'local' && m.ref?.chapter) return 'card';
  return 'plain';
}

/** سطر المصدر بنص الخادم نفسه (cardSourceLine)، ونص الجواب بلا هذا السطر فلا يتكرر تحت الرابط */
export function cardParts(m) {
  const line = cardSourceLine(m.ref.chapter, m.ref.section);
  const body = String(m.body || '');
  return { line, body: body.endsWith(line) ? body.slice(0, -line.length).trim() : body };
}

/** «لا، أريد تطبيقًا على حالتي»: النموذج إن كان مفعّلًا وبقي من الحد، وإلا الاستشارة */
export const notEnoughAction = (m, left) => (m?.model && left?.day !== 0 && left?.month !== 0 ? 'model' : 'consult');

/** إحالة الكتاب من موضع القسم: الباب نفسه وفوقه القسم المقصود، بلا طريق عودة إلى المبادرة */
export const bookTarget = (ref) => ({ dimension: ref.dimension, chapter_key: ref.chapter_key, look_for: ref.section, from: ref.chapter, via: 'guide' });
