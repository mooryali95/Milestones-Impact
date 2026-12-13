// ════════════════════════════════════════════════════════════════
// البريد الفوري للحابس وحده، وتجميع إعادات التسليم (تصور بريد الخبير وأرقامه، القسم 4، اعتمده المالك 2026-12-13)
// ════════════════════════════════════════════════════════════════
// منطق خالص بلا قاعدة. عنصر «ينتظرك» للخبير مرجعه ثابت للبند نفسه (gateNoteRef للبطاقة، capstoneNoteRef للوثيقة...):
//   - نوع البند من بادئة مرجعه، وقسمه من أعداد الخبير (expert-counts.js bucketOf): الحابس وحده بريده فوري
//   - بريد فوري واحد لكل بند وخبير في كل نافذة BLOCKING_WINDOW_MS (الخيار ب)، وما سُلّم ثانيةً داخلها لا بريد له:
//     يُحدَّث إشعار الصندوق نفسه ويظهر في قسم «يحبس مشاركًا» في ملخص الغد (الخيار أ)
//   - كل رسائل البند الواحد سلسلة واحدة في برنامج البريد: الأولى بمعرّف ثابت، وما بعدها يرد عليها (In-Reply-To وReferences)
// لا يُخزَّن من البريد إلا المرجع ووقت الإرسال (سطر تدقيق BLOCKING_MAILED_ACTION مفتاحه المرجع والخبير)
import { bucketOf } from './expert-counts.js';

export const BLOCKING_WINDOW_MS = 24 * 3600e3;
export const BLOCKING_MAILED_ACTION = 'expert.blocking-mailed';

// بادئة المرجع ← نوع البند في أعداد الخبير
const REF_KINDS = Object.freeze({ model: 'model_gate', capstone: 'capstone', 'card-reopen': 'card_reopen', f360: 'f360', final: 'final', peer: 'guidance', offer: 'consultation' });
export const refKind = (ref) => REF_KINDS[String(ref || '').split(':')[0]] || null;
/** مرجع بند يحبس مشاركًا؟ (بطاقة، وثيقة، تحديث وثيقة معتمدة بمرجعها، إعادة فتح بطاقة، قائمة 360، تقييم ختامي) */
export const isBlockingRef = (ref) => bucketOf(refKind(ref)) === 'blocking';

/** مفتاح سطر التدقيق: البند والخبير، فإعادة التعيين لخبير آخر بريد جديد له */
export const blockingKey = (ref, expertId) => `${ref}:${expertId}`;

/** هل في النافذة بريد لهذا البند؟ sentAt وقت آخر إرسال (أو لا شيء) */
export const withinWindow = (sentAt, now = Date.now(), win = BLOCKING_WINDOW_MS) => {
  const t = Date.parse(sentAt || '');
  return Number.isFinite(t) && now - t < win;
};

// معرّف سلسلة ثابت للبند والخبير، بلا اسم ولا عنوان: بصمة قصيرة للمفتاح (FNV-1a مرتين، 64 بتًا)
function hash64(s) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193 + 2) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
export const threadRootId = (ref, expertId, domain = 'milestone-impact.org') => `<xp.${hash64(blockingKey(ref, expertId))}@${domain}>`;

/**
 * ترويسات السلسلة: الأولى (first) تحمل المعرّف الثابت، وما بعدها معرّفها الخاص ويرد على الأولى
 * @param {string} ref @param {string} expertId
 * @param {{ first?: boolean; now?: number; domain?: string }} [opts]
 * @returns {Record<string, string>}
 */
export function threadHeaders(ref, expertId, { first = true, now = Date.now(), domain = undefined } = {}) {
  const root = threadRootId(ref, expertId, domain);
  if (first) return { 'Message-ID': root };
  return { 'Message-ID': root.replace('<xp.', `<xp.${now.toString(36)}.`), 'In-Reply-To': root, References: root };
}
