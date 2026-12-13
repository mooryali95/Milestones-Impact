// لوحة الفرز في بوابة الخبير (المرحلة 2، القسم 4 من التصور): ثلاثة أعمدة تُقرأ كلها من صندوق الخبير (expertQueue في peer.js)،
// فلا عدّ ثانٍ في الواجهة:
//   ينتظرني       بنود الصندوق المحسوبة (بلا حساب الاختبار)، الأقدم أولًا بعمر انتظارها (since)
//   عالقون        من سكن بلا تقدم سبعة أيام فأكثر (queue.idle، idleDaysOf)
//   متأخرون فعليًا من تجاوز معلمٌ له موعده النسبي (queue.stuck، delayOf)
// الإجراء لكل بطاقة: «راجع» لما يُراجع في اللوحة نفسها (على صف المشارك)، و«ردّ» لعرض الخدمة، و«افتح الملف» لغيرهما، و«ذكّر» للمرشد وحده
// (xp.nudge يقبل من يرشدهم فقط، nudges.ts assignedMentees)

import { XP_QUEUE_AR } from '../../supabase/functions/leaders-api/labels.js';

const DAY = 864e5;

/** تعذّر عابر (انقطاع الشبكة أو انشغال الخادم): يُعاد مرة تلقائيًا ثم يُعرض زر «أعد المحاولة» (R7) */
export const transientFail = (r) => !!r && !r.success && (r.code === 'network' || r.code === 'busy' || !!r.offline);
/** قراءة قسم بإعادة تلقائية واحدة عند التعذر العابر. للقراءات وحدها، فالكتابة لا تُكرر */
export async function readWithRetry(call) {
  const r = await call();
  return transientFail(r) ? call() : r;
}

// اللوحة الكاملة تجمع أقسامها في رحلة واحدة؛ إن تعذّرت لثقلها (مهلة أو عامل أُنهي فبدا انقطاعًا) فالخفيفة بدلها،
// وكل قسم يحمّل نفسه بعدها بقراءته وإعادته، فلا يحجب قسمٌ ثقيل اللوحة كلها
export async function readFullThenLite(full, lite) {
  const r = await full();
  return transientFail(r) ? readWithRetry(lite) : r;
}

/** أيام الانتظار منذ since، أو null إن لم يُعرف */
export function waitDays(since, now = Date.now()) {
  const t = Date.parse(since || '');
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
}

/** عمر الانتظار بالعربية: «اليوم» و«منذ يوم» و«منذ يومين» و«منذ 5 أيام» و«منذ 12 يومًا» */
export function waitAgeAr(days) {
  if (days == null) return '';
  if (days === 0) return 'اليوم';
  if (days === 1) return 'منذ يوم';
  if (days === 2) return 'منذ يومين';
  if (days <= 10) return `منذ ${days} أيام`;
  return `منذ ${days} يومًا`;
}

/** إجراء بطاقة «ينتظرني» بنوعها: التسليم والوثيقة في قسم «راجع» على صف المشارك نفسه (row) لا رأس القسم، والعرض في
 *  «طلبات بانتظار ردك»، وغيرهما في ملف المشارك. النص «راجع» من labels.js (XP_QUEUE_AR): البند يجمع البطاقة وما للقراءة،
 *  فلا يُقال «قيّم» لما هو ملاحظة (تصور لوحة الخبير، المرحلة 1، العلة 9) */
export function waitingAction(item) {
  if (item.type === 'offer') return { kind: 'anchor', anchor: 'xp-offers', label: 'ردّ' };
  // تحديث وثيقة معتمدة (core_update): قراره في ملف المشارك (CoreUpdateReview)، لا في قسم «راجع» الذي لا يحمل إلا الوثائق المسلّمة
  if (item.type === 'capstone' && item.key === 'core_update') return { kind: 'file', label: XP_QUEUE_AR.review };
  // طلب تعديل بطاقة معتمدة (card_reopen، المرحلة ب): قراره في ملف المشارك كذلك
  if (item.type === 'card' && item.key === 'card_reopen') return { kind: 'file', label: XP_QUEUE_AR.review };
  // card بطاقة المبادرة (المرحلة 3، البند 8): قرار في الطابور على صفها نفسه، كالوثيقة
  if (item.type === 'model' || item.type === 'capstone' || item.type === 'card') return { kind: 'anchor', anchor: 'xp-reviews', label: XP_QUEUE_AR.review, row: item.participant_id ? { pid: item.participant_id, type: item.type } : null };
  if (item.type === 'peer') return { kind: 'anchor', anchor: 'xp-peer', label: 'أكّد' };
  return { kind: 'file', label: 'افتح الملف' };
}

/** الأعمدة الثلاثة من الصندوق. حساب الاختبار خارج الأعمدة كلها كما هو خارج الأعداد (C4) */
export function triageBoard(queue, now = Date.now()) {
  if (!queue) return null;
  const waiting = (queue.items || []).filter((x) => !x.is_test)
    .map((x) => ({ ...x, days: waitDays(x.since, now) }))
    .sort((a, b) => (a.days == null) - (b.days == null) || (b.days ?? 0) - (a.days ?? 0));
  return { waiting, idle: queue.idle || [], late: queue.stuck || [] };
}
