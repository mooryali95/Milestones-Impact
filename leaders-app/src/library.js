// ════════════════════════════════════════════════════════════════
// مكتبة المشارك: ما يُقرأ بجانب كتابه، بقارئه نفسه (المرحلة 4 من تصور الكتب، اعتمدها المالك 2026-12-28)
// ════════════════════════════════════════════════════════════════
// لا نص يُكتب هنا: كل نص من مصدره القائم، فيتغير معه. المبادرات المحلولة من initiative-guide/sectors، ومصطلحات الوثيقة من
// anatomy.json، ومصطلحات الأطر من بطاقة المسار، و«كيف يُقيَّم عملك» من سياسة البرنامج، ودليل بناء الوثيقة من library/v1.
// النص: { id, group, title, unit, kicker, art, html, sections: [{ key, text }] }، ومفاتيح أقسامه عناوينها بترتيبها.
import GUIDE_MD from '../../supabase/content/library/v1/initiative-guide.md?raw';
import { GLOSSARY } from '../../supabase/content/initiative-guide/v1/anatomy.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { searchBook } from '../../shared/master-book/reader.js';
import { mdHtml, partImage } from '../../src/lib/brand/book.js';
import { polish } from '../../src/lib/brand/book-file.js';
import START_ART from '../../src/assets/book/chapters/dea820d3.webp';
import GOV_ART from '../../src/assets/book/chapters/bf397d30.webp';
import HEALTH_ART from '../../src/assets/book/chapters/9a326405.webp';
import STARTUP_ART from '../../src/assets/book/chapters/5e7635a2.webp';
import { examplesFor } from './guide.js';
import { howParts } from './how-evaluated.js';
import { DIMENSIONS } from './labels.js';

export const GROUPS = Object.freeze({ start: 'قبل أن تكتب وثيقتك', example: 'مبادرات محلولة كاملة', ref: 'مراجع تعود إليها' });
const EXAMPLE_ART = { gov: GOV_ART, health: HEALTH_ART, startup: STARTUP_ART };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const DAY = new Intl.DateTimeFormat('ar-u-nu-latn-ca-gregory', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// التاريخ كما يُقرأ لا كما يُخزَّن، ولا ينكسر بين سطرين
const days = (t) => t.replace(/(?<!\d)(\d{4})-(\d\d)-(\d\d)(?!\d)/g, (a) => (Number.isNaN(Date.parse(a)) ? a : DAY.format(new Date(a)).replace(/ /g, '\u00a0')));
const cell = (v) => days(esc(Array.isArray(v) ? v.join('، ') : v));
// تعليمات العمود بين قوسين للكاتب، لا للقارئ
const col = (c) => esc(String(c?.label || c).replace(/\s*\([^)]*\)\s*$/, ''));

// جدول من أربعة أعمدة فأقل تتسع له صفحة الكتاب، والأعرض يُقرأ بندًا بندًا: أول عموده عنوانه، وبقيته سطر لكل عمود
const NARROW = 4;
function tableHtml(f) {
  const cols = f.columns || [], rows = f.value.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim()));
  if (!rows.length) return '';
  if (cols.length > NARROW) return `<div class="lb-recs">${rows.map((r) => `<div class="lb-rec"><b>${cell(r[0])}</b>${r.slice(1).map((c, i) => (String(c ?? '').trim() ? `<p><span>${col(cols[i + 1])}:</span> ${cell(c)}</p>` : '')).join('')}</div>`).join('')}</div>`;
  return `<figure class="fig f-compare-w"><table class="f-compare"><thead><tr>${cols.map((c) => `<th scope="col">${col(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${cell(c)}</td>` : `<th scope="row">${cell(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></figure>`;
}
/** حقل من فصل محلول: القصير بجانب اسمه، والطويل تحته، والجدول جدولًا */
export function fieldHtml(f) {
  const label = esc(String(f.label).replace(/\s*:\s*$/, ''));
  if (Array.isArray(f.value) && f.type === 'table') { const t = tableHtml(f); return t && `<h4>${label}</h4>${t}`; }
  const v = cell(f.value).trim();
  if (!v) return '';
  if (v.length < 70 && !v.includes('\n')) return `<p><b>${label}${/[؟?]$/.test(label) ? '' : ':'}</b> ${v}</p>`;
  return `<h4>${label}</h4>${v.split(/\n+/).map((p) => `<p>${p}</p>`).join('')}`;
}

/** نص من مقدمة وأقسام، بصيغة القارئ والبحث */
export const libText = ({ lead = '', parts, ...x }) => ({
  ...x, html: polish(`${lead}${parts.map((s) => `<h3>${esc(s.title)}</h3>${s.html}`).join('')}`),
  sections: [...(lead ? [{ key: '', text: strip(lead) }] : []), ...parts.map((s) => ({ key: s.title, text: strip(s.html) }))],
});

export const exampleText = (ex) => libText({
  id: `example-${ex.sector}`, group: 'example', title: ex.initiative, unit: ex.sector_title, art: EXAMPLE_ART[ex.sector] || partImage('impact'),
  kicker: `مبادرة محلولة كاملة، ${ex.sector_title}`, size: countAr(ex.sections.length, 'فصل', 'فصلان', 'فصول', 'فصلًا'),
  lead: `<p>${esc(ex.about)}</p>`, parts: ex.sections.map((s) => ({ title: s.title, html: s.fields.map(fieldHtml).join('') })),
});

/** نص من ملف: مقدمته ما قبل أول عنوان، وأقسامه عناوينه «###» */
export function stationsText(md, meta, unitOf) {
  const [head, ...rest] = String(md).split(/^### /m);
  if (!rest.length) return null;
  const parts = rest.map((x) => { const i = x.indexOf('\n'); return { title: x.slice(0, i).trim(), html: mdHtml(x.slice(i + 1)) }; });
  const n = unitOf(parts.length);
  return libText({ ...meta, unit: n, size: n, lead: mdHtml(head), parts });
}
/** دليل بناء الوثيقة: عناوينه محطاته */
export const guideText = (md = GUIDE_MD) => stationsText(md, { id: 'guide', group: 'start', title: 'دليل بناء وثيقتك', art: START_ART, kicker: GROUPS.start }, (n) => countAr(n, 'محطة', 'محطتان', 'محطات', 'محطة'));

export function howTextOf(policy) {
  const x = howParts(policy);
  if (!x) return null;
  const p = (t) => mdHtml(t);
  return libText({
    id: 'how', group: 'start', title: 'كيف يُقيَّم عملك', unit: 'صفحة واحدة', size: '', art: partImage('leadership'), kicker: GROUPS.start, lead: p(x.lead),
    parts: [
      { title: 'مكوّنات الدرجة', html: mdHtml(x.weights.map((w) => `- ${w.text}`).join('\n')) },
      ...(x.mastery ? [{ title: 'القياس النهائي', html: p(x.mastery) }] : []),
      { title: 'القرار', html: p(x.decision) }, { title: 'ما لا يدخل الدرجة', html: p(x.out) }, { title: 'إن أردت مراجعة القرار', html: p(x.appeal) },
    ],
  });
}

// مسرد الوثيقة بأبوابه: كل مصطلح في باب واحد بلفظه كما يُعرض («المَعلم» بفتحته)، وما أضيف إلى المسرد ولم يوضع هنا يقع في الباب الأول (library.test.js يحرسه)
export const TERM_GROUPS = Object.freeze([
  ['المبادرة ومن حولها', ['المبادرة', 'قائد المبادرة', 'المستشار', 'الخبير', 'فريق البرنامج', 'الراعي', 'صاحب القرار', 'الجهة المستضيفة', 'المشغّل', 'أصحاب المصلحة', 'المشروع', 'البرنامج', 'المحفظة', 'الإطار ذو الأولوية']],
  ['لماذا المبادرة وماذا تحقق', ['الهدف الأعلى', 'مسوّغات المبادرة', 'عدم التدخل', 'النطاق', 'المخرج', 'المنفعة', 'الأثر', 'نظرية التغيير', 'المؤشر', 'خط الأساس', 'المستهدف', 'مؤشرات النجاح']],
  ['التخطيط والتكلفة', ['ميثاق المبادرة', 'المَعلم', 'البوابة', 'حزمة العمل', 'المسار الحرج', 'مصفوفة المسؤوليات', 'التكلفة', 'الموازنة المتاحة', 'الاحتياطي', 'التكلفة مقابل المنفعة']],
  ['المخاطر والافتراضات', ['الخطر', 'درجة الخطر', 'الافتراض', 'الاعتمادية']],
  ['التقديم والتسليم', ['تقديم الوثيقة', 'التسليم والتسلم', 'الدروس المستفادة']],
]);
const bare = (t) => String(t).replace(/[\u064b-\u0652\u0640]/g, '').trim();

/** المصطلحات: مسرد الوثيقة، ثم مصطلحات كل إطار بعمق مستواه فيه، بلا تعريف ثانٍ لمصطلح عُرّف قبله */
export function termsText(card) {
  const placed = new Set(TERM_GROUPS.flatMap(([, l]) => l.map(bare))), by = new Map(GLOSSARY.map((g) => [bare(g.term), g]));
  const seen = new Set(GLOSSARY.flatMap((g) => [g.term, ...g.aka]).map(bare));
  const line = (term, def, en) => `<p><b>${esc(term)}</b>${en ? ` <bdi dir="ltr" lang="en">${esc(en)}</bdi>` : ''}<br>${esc(def)}</p>`;
  const doc = TERM_GROUPS.map(([title, l], i) => ({ title, list: [...l.filter((t) => by.has(bare(t))).map((t) => ({ term: t, def: by.get(bare(t)).def })), ...(i ? [] : GLOSSARY.filter((g) => !placed.has(bare(g.term))))] }));
  const frames = (card?.order || DIMENSIONS.map((d) => d.key)).map((k) => {
    const list = (card?.frameworks?.[k]?.terms || []).filter((t) => !seen.has(bare(t.term)) && seen.add(bare(t.term)));
    return { title: DIMENSIONS.find((d) => d.key === k)?.title, list };
  });
  const all = [...doc, ...frames].filter((g) => g.title && g.list.length);
  const n = countAr(all.reduce((a, g) => a + g.list.length, 0), 'مصطلح', 'مصطلحان', 'مصطلحات', 'مصطلحًا');
  return libText({ id: 'terms', group: 'ref', title: 'مصطلحات البرنامج', unit: n, size: n, art: partImage('impact'), kicker: GROUPS.ref, parts: all.map((g) => ({ title: g.title, html: g.list.map((t) => line(t.term, t.def, t.en)).join('') })) });
}

/** نصوص مكتبته بترتيب حاجته. examples من الخادم (visibility.js libraryExamples): غيابها لا يعرض مبادرة محلولة */
export function libraryOf({ examples = null, sector = null, policy = null, card = null }) {
  const solved = examples ? examplesFor(sector, examples.sectors, examples.context) : [];
  return [guideText(), howTextOf(policy), ...(examples?.one ? solved.slice(0, 1) : solved).map(exampleText), termsText(card)].filter(Boolean);
}

/** البحث في نصوص المكتبة كلها وعناوينها، بصيغة نتائج بحث الكتاب نفسها */
export const searchLibrary = (texts, q, limit = 30) => searchBook(texts, q, (t) => (t.sections[0]?.key ? [{ key: '', text: '' }, ...t.sections] : t.sections).map((s) => ({ key: s.key, title: s.key, md: s.text })), limit)
  .map((h) => ({ id: h.c.id, chapter: h.c.title, section: h.s.key, snip: h.snip }));
