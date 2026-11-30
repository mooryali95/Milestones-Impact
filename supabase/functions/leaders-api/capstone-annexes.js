// ════════════════════════════════════════════════════════════════
// ملاحق وثيقة المبادرة بعد اعتمادها (تصور تعديل الوثيقة بعد التقديم، المرحلة 3، قرار المالك 2026-11-30)
// ════════════════════════════════════════════════════════════════
// المعتمد ثابت في لقطته ببصمتها، وما بعده ملاحق مؤرخة لا تغير الدرجة ولا البصمة ولا تُرسل للمستشار إشعارًا:
//   تحديثات التنفيذ والأدلة: capstone_updates القائم (tracking.ts)، بلا ترحيل.
//   الفصلان الختاميان: إجاباتهما في model_submissions كما هي، ويُفتحان بعد الاعتماد بقاعدة closingState نفسها.
// هنا القواعد وحدها (تُختبر في vitest وDeno)، والقراءة في capstone.ts annexesFor.
import { CLOSING_CHAPTERS } from './capstone.js';

export const ANNEX_AR = Object.freeze({
  // ما يراه المشارك في بطاقة الاعتماد: سطر واحد بلا أرقام نسخ
  open: 'اعتُمدت وثيقتك. أضف تحديثات التنفيذ والأدلة واكتب الفصول الختامية، وتُحفظ ملاحق مؤرخة لا تغير وثيقتك المعتمدة ولا درجتها.',
  openTitle: 'ما يبقى مفتوحًا بعد الاعتماد',
  tracking: 'تحديثات التنفيذ والأدلة: من «متابعة التنفيذ» أدناه، تحديث كل شهر.',
  write: (/** @type {string} */ t) => `اكتب «${t}»`,
  edit: (/** @type {string} */ t) => `عدّل «${t}»`,
  opensAt: (/** @type {string} */ t, /** @type {string} */ d) => `«${t}» يُفتح في ${d}`,
  opensLater: (/** @type {string} */ t) => `«${t}» يُفتح لاحقًا`,
  // الخط الزمني للمستشار المسند والإدارة
  timeline: 'ملاحق ما بعد الاعتماد',
  timelineNote: 'ملاحق مؤرخة أضافها المشارك بعد الاعتماد. لا تغير الدرجة ولا البصمة، ولا تحتاج قرارًا منك.',
  empty: 'لم يُضف ملحق بعد الاعتماد حتى الآن.',
});

export const ANNEX_KIND_AR = Object.freeze({ tracking: 'تحديث تنفيذ', checkpoint: 'مراجعة أثر', closing: 'فصل ختامي' });

const ts = (/** @type {unknown} */ v) => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : null; };
const filled = (/** @type {unknown} */ v) => v != null && (Array.isArray(v) ? v.some(filled) : typeof v === 'object' ? Object.values(/** @type {object} */ (v)).some(filled) : String(v).trim() !== '');

/** الفصل الختامي المكتوب بعد الاعتماد ملحق؟ (حفظ بعد approved_at وفيه إجابة)
 * @param {{ updated_at?: string | null, answers?: any, learning_models?: { key?: string } | null, key?: string }} row @param {string | null | undefined} approvedAt */
export function isClosingAnnex(row, approvedAt) {
  const key = row?.learning_models?.key ?? row?.key;
  const at = ts(row?.updated_at), since = ts(approvedAt);
  return !!key && CLOSING_CHAPTERS.includes(key) && at != null && since != null && at > since && filled(row?.answers);
}

/** الخط الزمني للملاحق، الأحدث أولًا. updates: صفوف capstone_updates، وclosing: تسليمات الفصلين الختاميين بعناوينهما
 * لا يحمل إلا ما في الصفوف أصلًا (التاريخ والعنوان والأدلة والسرد)، وما قبل الاعتماد لا يُعد ملحقًا
 * @param {{ approvedAt?: string | null, updates?: any[], closing?: any[], checkpoints?: { key: string, title: string }[] }} x */
export function annexTimeline({ approvedAt = null, updates = [], closing = [], checkpoints = [] } = {}) {
  if (ts(approvedAt) == null) return [];
  const out = [];
  for (const u of updates || []) {
    const evidence = Object.values(u?.benefits || {}).filter((b) => b && String(b.evidence || '').trim()).length;
    const cp = u?.checkpoint ? checkpoints.find((c) => c.key === u.checkpoint) : null;
    out.push({
      id: `u:${u.id || u.period}`, kind: u?.checkpoint ? 'checkpoint' : 'tracking',
      at: u.updated_at || u.created_at || null, created_at: u.created_at || null,
      title: cp?.title || `تحديث ${u.period}`, period: u.period || null,
      evidence, narrative: u?.narrative || null, verify: u?.checkpoint ? (u.verify_status || 'pending') : null,
    });
  }
  for (const c of closing || []) {
    if (!isClosingAnnex(c, approvedAt)) continue;
    out.push({ id: `c:${c.learning_models?.key ?? c.key}`, kind: 'closing', at: c.updated_at, created_at: c.submitted_at || null, title: c.learning_models?.title_ar ?? c.title ?? '', status: c.status || null });
  }
  return out.sort((a, b) => (ts(b.at) ?? 0) - (ts(a.at) ?? 0));
}

/** ما يبقى مفتوحًا للمشارك بعد الاعتماد: الفصلان الختاميان من أقسام الوثيقة (closing أو deferred أو later من الخادم)
 * @param {any[]} sections @returns {{ id: string, title: string, open: boolean, opens_at: string | null, written: boolean }[]} */
export function annexOpenItems(sections) {
  return (sections || []).filter((s) => s && CLOSING_CHAPTERS.includes(s.key) && (s.closing || s.deferred || s.later))
    .map((s) => ({ id: s.id, title: s.title, open: !s.deferred, opens_at: s.deferred ? s.opens_at || null : null, written: !!s.updated_at }));
}

/** الملخص اليومي لا يذكّر المستشار بملحق ختامي بعد الاعتماد (لا إشعار للملاحق). approved: participant_id ← approved_at
 * @param {any[]} rows @param {Map<string, string | null> | Record<string, string | null>} approved */
export function withoutAnnexes(rows, approved) {
  const get = (/** @type {string} */ id) => (approved instanceof Map ? approved.get(id) : approved?.[id]) ?? null;
  return (rows || []).filter((r) => !isClosingAnnex({ ...r, answers: r.answers ?? true }, get(r.participant_id)));
}
