// ════════════════════════════════════════════════════════════════
// مكتبة الإدارة: كل ما يُقرأ في المنصة في قائمة واحدة، بقارئه وحاله (المرحلة 4 من تصور الكتب، اعتمدها المالك 2026-12-28)
// ════════════════════════════════════════════════════════════════
// كل نص من مصدره الذي يقرؤه صاحبه منه، فما يراه المدير هنا هو ما يراه القارئ. وللإدارة ثلاثة أدلة: المشغّل ويوم الجلسة من library/v1،
// وبناء الرحلة من صفحاته المصممة (docs/journey/program-guide/guide.html) التي يتحقق منها e2e/admin-program-guide.spec.js.
// تاريخ مراجعة كل دليل على الصفحات في reviewed.json، وما مضى عليه نصف سنة يُعلَّم «يحتاج مراجعة».
import OPERATOR_MD from '../../supabase/content/library/v1/operator-guide.md?raw';
import SESSION_MD from '../../supabase/content/library/v1/session-day-guide.md?raw';
import REVIEWED from '../../supabase/content/library/v1/reviewed.json';
import PROGRAM_HTML from '../../docs/journey/program-guide/guide.html?raw';
import { FINAL_DEFAULTS } from '../../supabase/functions/leaders-api/final.js';
import { BOOK_COUNT_AR, countAr } from '../../supabase/functions/leaders-api/labels.js';
import { coverImage, partImage } from '../../src/lib/brand/book.js';
import SESSION_ART from '../../src/assets/book/chapters/bf397d30.webp';
import PROGRAM_ART from '../../src/assets/book/chapters/dea820d3.webp';
import { EXAMPLES } from '../../leaders-app/src/guide.js';
import { exampleText, guideText, howTextOf, stationsText, termsText } from '../../leaders-app/src/library.js';
import { expertGuide, judgeText } from '../../leaders-app/src/xp-library.js';
import { orgGuide } from '../../leaders-app/src/org-library.js';
import { dayOnly } from './dates.js';

export const GROUPS = Object.freeze({ participant: 'يقرؤها المشارك', expert: 'يقرؤها الخبير', org: 'يقرؤها مسؤول الجهة', admin: 'تقرؤها الإدارة' });
/** أبواب الكتاب الأم (library-items.test.js يطابقها بمصدر الكتاب) */
export const BOOK_CHAPTERS = 27;
const FRESH_DAYS = 183;

/** حال دليل من تاريخ مراجعته */
export function reviewState(date, now = new Date()) {
  const at = new Date(`${date}T00:00:00Z`);
  if ((now - at) / 86_400_000 > FRESH_DAYS) return { state: 'يحتاج مراجعة', due: true };
  return { state: `روجع في ${dayOnly(date, now)}` };
}

const sections = (n) => countAr(n, 'قسم', 'قسمان', 'أقسام', 'قسمًا');
const adminGuide = (md, id, title, art) => stationsText(md, { id, group: 'admin', title, art, kicker: 'للإدارة' }, sections);

const flat = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeName === 'B' ? `**${n.textContent}**` : flat(n))).join('').replace(/\s+/g, ' ');
/** نص «دليل بناء الرحلة» من صفحاته المصممة: عناوينه أقسام، ولقطاته تبقى في نسخته المصممة */
export function programGuideMd(html = PROGRAM_HTML) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('figure, .foot, .way, .d, .n').forEach((x) => x.remove());
  const out = [];
  const line = (b, rest) => out.push(`- **${b.replace(/[.:]$/, '')}:** ${rest}`);
  const walk = (el) => {
    for (const x of el.children) {
      const t = flat(x).trim();
      if (x.matches('h2, .ref h3')) out.push('', `### ${x.dataset.title || t.replace(/\*\*/g, '')}`, '');
      else if (x.matches('h3')) out.push('', `**${t}**`, '');
      else if (x.matches('p')) out.push('', t, '');
      else if (x.matches('ol')) out.push('', ...[...x.children].map((li, i) => `${i + 1}. ${flat(li).trim()}`), '');
      else if (x.matches('dl')) { out.push(''); x.querySelectorAll('dt').forEach((dt) => line(flat(dt).trim(), flat(dt.nextElementSibling).trim())); out.push(''); } else if (x.matches('table')) {
        const rows = [...x.rows].map((r) => [...r.cells].map((c) => flat(c).trim().replace(/\*\*/g, '')));
        const head = x.querySelector('th') ? rows.shift() : null;
        out.push('');
        rows.forEach((r) => line(r[0], head ? r.slice(1).map((c, i) => `${head[i + 1]} ${c}`).join('، ') : r[1]));
        out.push('');
      } else if (!x.matches('h1')) walk(x);
    }
  };
  walk(doc.body);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** بنود القائمة بترتيب قرائها. book: يفتح شاشة الكتاب الأم */
export function adminLibrary(now = new Date()) {
  const by = (t, group, key) => ({ ...t, group, ...(key ? reviewState(REVIEWED[key], now) : {}) });
  return [
    { id: 'book', group: 'participant', title: 'كتاب القائد', unit: BOOK_COUNT_AR.chapters(BOOK_CHAPTERS), art: coverImage, open: true },
    by(guideText(), 'participant', 'initiative-guide'),
    { ...howTextOf(FINAL_DEFAULTS), group: 'participant', unit: 'بالأوزان الأصلية', size: 'بالأوزان الأصلية، ولكل برنامج أن يغيّر أوزانه' },
    ...EXAMPLES.map((e) => { const t = exampleText(e); return { ...t, group: 'participant', label: `مبادرة محلولة، ${e.sector_title}`, unit: t.size }; }),
    by(termsText(null), 'participant'),
    by(expertGuide(), 'expert', 'expert-guide'), by(judgeText(), 'expert'),
    by(orgGuide(), 'org', 'org-guide'),
    by(adminGuide(OPERATOR_MD, 'operator', 'دليل المشغّل', partImage('milestone')), 'admin', 'operator-guide'),
    by(adminGuide(SESSION_MD, 'session', 'دليل يوم الجلسة', SESSION_ART), 'admin', 'session-day-guide'),
    by(adminGuide(programGuideMd(), 'program', 'دليل بناء الرحلة', PROGRAM_ART), 'admin', 'program-guide'),
  ].filter(Boolean);
}
