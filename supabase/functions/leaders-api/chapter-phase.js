// مرحلة الفصل في قارئ الإدارة (تصور صفحة المبادرة، المرحلة ب، 2026-12-16): تُشتق مما يصل أصلًا (status وupdated_at وsubmitted_at)
// بلا حقل جديد في القاعدة. دالة نقية يقرؤها القارئ والعداد وشارات الفصول، ويختبرها vitest.
// والحد على الخادم (draftHidden): نص الفصل الذي لم يُسلَّم لا يصل الخبير إلا بمفتاح الرؤية adv_drafts (visibility.js)

/** @typedef {'not_started' | 'draft' | 'submitted' | 'edited' | 'returned' | 'reviewed'} ChapterPhase */

const t = (v) => { const n = Date.parse(String(v || '')); return Number.isFinite(n) ? n : null; };

/**
 * @param {{ status?: string | null, updated_at?: string | null, submitted_at?: string | null } | null | undefined} x
 * @returns {ChapterPhase}
 */
export function chapterPhase(x) {
  const s = x?.status || null;
  if (!s) return 'not_started';
  if (s === 'draft') return 'draft';
  if (s === 'returned') return 'returned';
  if (s === 'reviewed') return 'reviewed';
  // عُدّل بعد الإرسال: الحفظ التلقائي بعد التسليم يحدّث updated_at وحده (أكثر من دقيقة، فلا يُعد حفظ الإرسال نفسه تعديلًا)
  const u = t(x?.updated_at), sub = t(x?.submitted_at);
  return u != null && sub != null && u - sub > 60e3 ? 'edited' : 'submitted';
}

/** المسودة: فصل فيه حفظ ولم يُرسل */
export const isDraftPhase = (x) => chapterPhase(x) === 'draft';

/** العداد المقسوم: المُرسلة (غير المسودة ولا ما لم يبدأ) والمسودات */
export function phaseCounts(sections) {
  let submitted = 0, drafts = 0;
  for (const x of sections || []) {
    const p = chapterPhase(x);
    if (p === 'draft') drafts += 1;
    else if (p !== 'not_started') submitted += 1;
  }
  return { submitted, drafts };
}

/**
 * الخادم: نص فصل لم يُسلَّم لا يصل الخبير (قرار المالك 2026-12-16). الفصل «مُسلَّم» إن أُرسل هو، أو سُلّمت الوثيقة كلها مرة
 * (capstones.submitted_at، لا يمسحه السحب)، فلا يُحجب عن المراجع فصل وصله ضمن وثيقة مقدَّمة
 * @param {{ status?: string | null } | null | undefined} sub صف model_submissions
 * @param {{ submitted_at?: string | null } | null | undefined} capstone صف capstones
 */
export function draftHidden(sub, capstone) {
  if (!sub) return false;
  if (sub.status && sub.status !== 'draft') return false;
  return !capstone?.submitted_at;
}
