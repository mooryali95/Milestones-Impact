// ════════════════════════════════════════════════════════════════
// متابعة الفصل في صفحة المبادرة (المرحلة 5، 2026-12-15): من كتب الملاحظة ومتى، وما تغيّر منذ القراءة.
// دوال نقية بلا قاعدة: الخادم يمرر لها سجل التدقيق ونسخ الوثيقة، ولا يُخزَّن شيء جديد ولا ترحيل.
// ════════════════════════════════════════════════════════════════
import { chapterDiff } from './capstone-versions.js';

/**
 * كاتب الملاحظة القائمة من سجل submission.review: reviewed_at وreviewed_by يصفان آخر قراءة لا الملاحظة،
 * فـ«علّمه مقروءًا» (has_note: false) لا يغيّر كاتبها. الأقدم من has_note كان يكتب الملاحظة مع كل مراجعة فيُعدّ كاتبًا.
 * @param {{ actor?: string|null, created_at?: string|null, after?: any }[]} events أحداث التسليم نفسه، الأحدث أولًا
 * @param {{ feedback_ar?: string|null, reviewed_by?: string|null, reviewed_at?: string|null }} sub
 * لا سجل أصلًا (أقدم من السجل): آخر من راجع احتياطًا.
 * @returns {{ by: string|null, as: string|null, at: string|null } | null}
 */
export function noteAuthorOf(events, sub) {
  if (!sub?.feedback_ar) return null;
  const e = (events || []).find((x) => x?.after?.has_note !== false && !x?.after?.read_only);
  if (e) return { by: e.actor || null, as: e.after?.as || null, at: e.created_at || null };
  // لا سجل إلا القراءة: reviewed_by صار القارئ لا الكاتب، فالكاتب غير معروف ولا يُنسب لغيره
  if ((events || []).length) return { by: null, as: null, at: null };
  return { by: sub.reviewed_by || null, as: null, at: sub.reviewed_at || null };
}

/**
 * وسم كاتب الملاحظة للعرض بلا بريد: الإدارة بصفتها وحدها، والخبير باسمه، و«ملاحظتك» لمن يقرأ.
 * @param {{ by: string|null, as: string|null, at: string|null } | null} author
 * @param {Map<string, { name?: string, kind?: string }>} people دليل الفريق (staffDirectory) بالبريد مصغّرًا
 * @param {string|null} me بريد المدير القارئ
 */
export function noteByView(author, people, me) {
  if (!author) return null;
  const low = (s) => String(s || '').trim().toLowerCase();
  // لا كاتب معروف (تعذّر السجل أو لم يبق إلا القراءات): unknown بوسم محايد في الواجهة
  if (!author.by && !author.as) return { kind: 'unknown', name: null, mine: false, at: author.at };
  const p = author.by ? people?.get?.(low(author.by)) : null;
  const kind = author.as ? (author.as === 'admin' ? 'admin' : 'expert') : p?.kind === 'admin' ? 'admin' : p?.kind === 'expert' ? 'expert' : 'team';
  return { kind, name: kind === 'expert' ? p?.name || null : null, mine: !!me && !!author.by && low(author.by) === low(me), at: author.at };
}

/**
 * ما تغيّر في فصل منذ آخر نسخة مسلّمة قبل القراءة (تقريبي، معلن): النسخ تُحفظ عند التقديم والاعتماد والتحديث لا مع كل حفظ.
 * @param {{ version: number, created_at: string, snapshot: any } | null} row آخر نسخة غير خط الأساس created_at <= reviewed_at
 * @param {any} now لقطة الفصل الحالية (sectionsFromBuild أو versionSnapshot)
 * @param {string} key مفتاح الفصل
 */
export function chapterSinceView(row, now, key) {
  if (!row?.snapshot) return { from: null, fields: [] };
  const pick = (snap) => ({ summary: '', sections: (snap?.sections || []).filter((s) => s.key === key) });
  const diff = chapterDiff(pick(row.snapshot), pick(now));
  return { from: { version: row.version, at: row.created_at || null }, fields: diff[0]?.fields || [] };
}
