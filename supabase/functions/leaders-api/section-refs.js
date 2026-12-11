// ════════════════════════════════════════════════════════════════
// الإحالة إلى أقسام الكتاب بالهوية (المرحلة 2 من «الكتاب الأم»): الهوية ثابتة، والعنوان والباب يُقرآن منها الآن
// ════════════════════════════════════════════════════════════════
// السجل: supabase/content/handbook/sections.json، والوحدة المولّدة منه handbook-section-ids.js (scripts/handbook/sections.mjs).
// تعديل عنوان قسم يغيّر key في السجل وحده، فتتبعه كل إحالة: وثيقة المبادرة، وتعليقات الكتاب الأم.
import { SECTION_IDS } from './handbook-section-ids.js';

/** @typedef {{ id: string, dim: string, chapter: string, level: number, key: string, aliases?: string[], retired?: boolean }} SectionId */
/** @type {SectionId[]} */
const LIST = SECTION_IDS;
/** @type {Record<string, SectionId>} */
const BY_ID = Object.fromEntries(LIST.map((s) => [s.id, s]));
/** @param {string} id @returns {SectionId | null} */
export const sectionById = (id) => BY_ID[id] || null;
/** هوية القسم من بابه ومفتاحه (العنوان الحالي أو قديم في aliases)، أو null */
export const sectionIdOf = (dim, chapter, key) => LIST.find((s) => !s.retired && s.dim === dim && s.chapter === chapter
  && (s.key === key || (s.aliases || []).includes(key)))?.id || null;
/** إحالة إلى الكتاب بالهوية ← الباب والعنوان الحاليان، بالصيغة التي يقرؤها القارئ ({ dimension, chapter_key, look_for }) */
export function handbookRef(h) {
  if (!h?.section_id) return null;
  const s = BY_ID[h.section_id];
  return s && !s.retired ? { section_id: s.id, dimension: s.dim, chapter_key: s.chapter, look_for: s.key } : null;
}

// ════════════════════════════════════════════════════════════════
// الإحالة بحسب المستوى (تصور تنضيج الكتاب v3، المرحلة 1أ، اعتمده المالك 2026-12-11)
// ════════════════════════════════════════════════════════════════
// الكتاب يُرشَّح بمستوى المشارك في إطار الباب ونطاقه (filterHandbookMd)، فقسم محال إليه قد يغيب عن نسخته. الوحدة المولّدة تحمل
// لكل قسم من يراه (seen وscope)، فلا تُعرض إحالة إلى قسم غائب أبدًا.
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const SCOPE_RANK = { project: 0, program: 1, portfolio: 2 };

/**
 * هل القسم ظاهر في نسخة المشارك من الكتاب؟
 * @param {string} id @param {Record<string, string> | null | undefined} levels مستوى المشارك في كل إطار @param {string | null} [scope]
 */
export function sectionVisible(id, levels, scope = null) {
  const s = BY_ID[id];
  if (!s || s.retired) return false;
  const lv = levels?.[s.dim];
  if (!LEVELS.includes(lv)) return false;
  if (s.seen && !s.seen.includes(lv)) return false;
  if (s.scope && (SCOPE_RANK[scope] ?? 0) < SCOPE_RANK[s.scope]) return false;
  return true;
}

/**
 * إحالة فصل في وثيقة المبادرة بحسب المستوى. h إما { section_id } (هوية واحدة لكل المستويات) أو { levels: { beginner, intermediate, advanced } }
 * يُقرأ منها بمستوى المشارك في إطار الفصل (level). يعيد الإحالة بصيغة القارئ إن كان القسم ظاهرًا في نسخته، وإلا null
 * (والواجهة تعرض حينها المثال المحلول بدل باب يُطلب فيه قسم غائب أو لا يكفي)
 * @param {{ section_id?: string, levels?: Record<string, string | null> } | null | undefined} h
 * @param {string | null | undefined} level مستوى المشارك في إطار الفصل
 * @param {Record<string, string> | null | undefined} levels مستوى المشارك في كل إطار @param {string | null} [scope]
 */
export function handbookRefFor(h, level, levels, scope = null) {
  const id = h?.section_id || h?.levels?.[level] || null;
  return id && sectionVisible(id, levels, scope) ? handbookRef({ section_id: id }) : null;
}
