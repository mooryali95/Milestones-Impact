// ════════════════════════════════════════════════════════════════
// مكتبة الخبير: ما يقرؤه الخبير وعضو اللجنة، بقارئ كتاب المشارك نفسه (المرحلة 4 من تصور الكتب، بدأها المالك 2026-12-29)
// ════════════════════════════════════════════════════════════════
// لا نص يُكتب هنا: دليل الخبير من library/v1، ومهام المحكّم من نصها الذي يقر به قبل التحكيم (PANEL_AR.brief)، والمبادرات المحلولة
// من مصدر مكتبة المشارك. والكتاب الأم بند يفتح قارئه، ولا يظهر إلا لمن له وصول إليه (book_access من الخادم).
import GUIDE_MD from '../../supabase/content/library/v1/expert-guide.md?raw';
import { countAr, PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { partImage } from '../../src/lib/brand/book.js';
import JUDGE_ART from '../../src/assets/book/chapters/9a326405.webp';
import { exampleText, GROUPS, libText, stationsText } from './library.js';
import { EXAMPLES } from './guide.js';

export const XP_GROUPS = Object.freeze({ guide: 'دليلك في المنصة', book: 'المرجع الذي بُني عليه البرنامج', example: GROUPS.example });
export const BOOK_ITEM = Object.freeze({ id: 'book', group: 'book', title: 'الكتاب الأم', unit: 'لأعضاء اللجان', art: partImage('impact'), open: true });

export const expertGuide = (md = GUIDE_MD) => stationsText(md, { id: 'xguide', group: 'guide', title: 'دليل الخبير', art: partImage('leadership'), kicker: XP_GROUPS.guide }, (n) => countAr(n, 'قسم', 'قسمان', 'أقسام', 'قسمًا'));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** مهام المحكّم: كل سطر من موجزها «عنوان: نص» قسم */
export function judgeText(brief = PANEL_AR.brief) {
  const parts = brief.lines.map((l) => { const i = l.indexOf(':'); return { title: l.slice(0, i).trim(), html: `<p>${esc(l.slice(i + 1).trim())}</p>` }; });
  return libText({ id: 'judge', group: 'guide', title: 'مهام المحكّم في العرض النهائي', unit: 'صفحة واحدة', size: '', art: JUDGE_ART, kicker: XP_GROUPS.guide, parts });
}

/** بنود مكتبته بترتيبها. service: يخدم في الرحلة، فله دليلها ومهام المحكّم. book: له وصول إلى الكتاب الأم */
export const expertLibrary = ({ service = true, book = false }) => [
  ...(service ? [expertGuide(), judgeText()] : []),
  ...(book ? [BOOK_ITEM] : []),
  ...EXAMPLES.map(exampleText),
].filter(Boolean);
