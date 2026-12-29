// ════════════════════════════════════════════════════════════════
// مكتبة مسؤول الجهة: دليله بقارئ مكتبة المشارك نفسه (المرحلة 4 من تصور الكتب، بدأها المالك 2026-12-29)
// ════════════════════════════════════════════════════════════════
// لا نص يُكتب هنا: الدليل من library/v1، ومكتبة الإدارة تقرؤه من هنا (admin-app/src/library-items.js).
import GUIDE_MD from '../../supabase/content/library/v1/org-guide.md?raw';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { partImage } from '../../src/lib/brand/book.js';
import { stationsText } from './library.js';

export const ORG_GROUPS = Object.freeze({ guide: 'دليلك في المنصة' });
export const orgGuide = (md = GUIDE_MD) => stationsText(md, { id: 'oguide', group: 'guide', title: 'دليل مسؤول الجهة', art: partImage('impact'), kicker: ORG_GROUPS.guide }, (n) => countAr(n, 'قسم', 'قسمان', 'أقسام', 'قسمًا'));
