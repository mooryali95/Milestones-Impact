// ════════════════════════════════════════════════════════════════
// صفحة الأداة في القارئ (تصور استقبال الأدوات v2، T3): تهيئة المتن للرسم على اللوحة، والهبوط على المرساة
// ════════════════════════════════════════════════════════════════
// المتن يصل من tools.get مرشّحًا بمستوى المشارك. هنا يُنزع ما لا يُقرأ: مرساة العنوان {#what} تصير خريطة إلى نص العنوان
// (sectionTop يهبط بالنص)، وإحالة [[sec:هوية]] تصير اسم القسم في الكتاب، و[[tool:هوية]] اسم الأداة إن عُرفت، ووسم الرقم {=9:copied} رقمه.
import { SECTION_IDS } from '../../supabase/functions/leaders-api/handbook-section-ids.js';

const SEC = Object.fromEntries(SECTION_IDS.map((s) => [s.id, s]));
export const TOOL_ANCHORS = ['what', 'flow', 'how', 'example', 'mistakes', 'good', 'consult', 'source'];

/** @param {string} md @param {Record<string, string>} [toolTitles] هوية الأداة ← عنوانها @returns {{ md: string, anchors: Record<string, string> }} */
export function prepareToolMd(md, toolTitles = {}) {
  const anchors = {};
  const out = String(md || '').split('\n').map((line) => {
    const h = line.match(/^(#{2,3})\s+(.+?)\s*\{#([a-z]+)\}\s*$/);
    if (h) { anchors[h[3]] = h[2].trim(); return `${h[1]} ${h[2].trim()}`; }
    return line
      .replace(/\[\[sec:([^\]]+)\]\]/g, (_, id) => (SEC[id] && !SEC[id].retired ? `«${SEC[id].key}» في الكتاب` : ''))
      .replace(/\[\[tool:([^\]]+)\]\]/g, (_, id) => (toolTitles[id] ? `أداة «${toolTitles[id]}»` : ''))
      .replace(/\{=([0-9٠-٩.,٫٬]+%?):(?:copied|derived|illus)(?:=[^}]*)?\}/g, '$1');
  });
  return { md: out.join('\n'), anchors };
}

/** الأداة التي تخدم فصلًا من فهرس tools.index، أو null */
export const toolForChapter = (tools, chapterKey) => (tools || []).find((t) => (t.chapters || []).includes(chapterKey)) || null;
