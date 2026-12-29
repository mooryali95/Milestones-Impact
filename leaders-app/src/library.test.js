// مكتبة المشارك (المرحلة 4 من تصور الكتب): ما يظهر فيها ولمن، ونصوصها من مصادرها بلا نقص، وبحثها، وموضعها على الجهاز
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exampleText, guideText, howTextOf, libraryOf, searchLibrary, TERM_GROUPS, termsText } from './library.js';
import { EXAMPLES } from './guide.js';
import { GLOSSARY } from '../../supabase/content/initiative-guide/v1/anatomy.js';
import { libraryExamples } from '../../supabase/functions/leaders-api/visibility.js';
import { trackManifest } from '../../supabase/functions/leaders-api/track-manifest.js';
import { cleanPrefs } from '../../shared/master-book/reader.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const dom = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const ALL = { sectors: ['gov', 'health', 'startup'], context: null, one: false };
const POLICY = { weights: { continuous: 30, milestones: 10, project: 40, post: 20 }, thresholds: { pass: 80, pass_notes: 70, extend: 60 }, measure: { mode: 'mastery', mastery_cut: 70 }, version: 3 };
const ids = (o) => libraryOf(o).map((t) => t.id);

describe('ما يظهر في المكتبة ولمن', () => {
  it('المبادرات المحلولة بكثافة المسار ومفاتيح الرؤية كما في صفحة المبادرة', () => {
    const view = { doc: true, sectors: ['gov', 'health'], context: 'public' };
    expect(libraryExamples('adjacent', view)).toBeNull();
    expect(libraryExamples('sector', view)).toEqual({ sectors: ['gov', 'health'], context: 'public', one: true });
    expect(libraryExamples('all', view)).toEqual({ sectors: ['gov', 'health'], context: 'public', one: false });
    expect(libraryExamples('all', { ...view, doc: false })).toBeNull();
    expect(libraryExamples('all', null)).toBeNull();
    expect(libraryExamples(undefined, view)).toBeNull();
    expect(['M1I1L1', 'M2I2L2', 'M3I3L3'].map((k) => libraryExamples(trackManifest(k).density.examples, view)?.one)).toEqual([undefined, true, false]);
  });
  it('التأسيسي بلا مبادرات، والمتوسط واحدة من قطاعه، والمتقدم كلها وقطاعه أولها', () => {
    expect(ids({})).toEqual(['guide', 'terms']);
    expect(ids({ examples: { ...ALL, one: true }, sector: 'الصحة' })).toEqual(['guide', 'example-health', 'terms']);
    expect(ids({ examples: ALL, sector: 'الصحة' })).toHaveLength(5);
    expect(ids({ examples: ALL, sector: 'الصحة' })[1]).toBe('example-health');
    expect(ids({ examples: { ...ALL, sectors: [] } })).toEqual(['guide', 'terms']);
  });
  it('«كيف يُقيَّم عملك» لمن أرسل له الخادم سياسة، بأرقامها', () => {
    expect(howTextOf(null)).toBeNull();
    expect(ids({ policy: POLICY })).toEqual(['guide', 'how', 'terms']);
    const t = dom(howTextOf(POLICY).html).textContent;
    for (const n of ['30%', '40%', '20%', 'محك 70%', 'من 80', 'من 60', 'إصدار المعادلة 3']) expect(t).toContain(n);
    expect(t).not.toMatch(/undefined|\*\*/);
  });
});

describe('النصوص من مصادرها كاملة', () => {
  it('كل قيمة مكتوبة في المبادرة المحلولة تُقرأ في نصها، وعناوين أقسامها فصولها بترتيبها', () => {
    const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
    for (const ex of EXAMPLES) {
      const t = exampleText(ex), d = dom(t.html), all = flat(d.textContent);
      expect([...d.querySelectorAll('h3')].map((h) => flat(h.textContent))).toEqual(ex.sections.map((s) => flat(s.title)));
      expect(new Set(t.sections.map((s) => s.key)).size, ex.sector).toBe(t.sections.length);
      expect(all).not.toMatch(/undefined|null|\[object|\d{4}-\d\d-\d\d/);
      const lost = ex.sections.flatMap((s) => s.fields.flatMap((f) => (Array.isArray(f.value) ? f.value.flat(2) : String(f.value ?? '').split(/\n+/))))
        .map(flat).filter((v) => v && !/\d{4}-\d\d-\d\d/.test(v) && !all.includes(v));
      expect(lost, ex.sector).toEqual([]);
    }
  });
  it('مسرد الوثيقة كله، كل مصطلح مرة واحدة وفي باب موضوع له، ومصطلحات الأطر بلا تكرار', () => {
    const placed = TERM_GROUPS.flatMap(([, l]) => l);
    const bare = (t) => t.replace(/[\u064b-\u0652]/g, '');
    expect(placed.map(bare).sort()).toEqual(GLOSSARY.map((g) => bare(g.term)).sort());
    const card = trackManifest('M3I2L2').card.handbook;
    const names = [...dom(termsText(card).html).querySelectorAll('p > b')].map((b) => b.textContent);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThan(GLOSSARY.length);
    for (const t of placed) expect(names).toContain(t);
    expect(names).toContain('المَعلم');
    expect(termsText(card).unit).toContain(String(names.length));
    expect(dom(termsText(card).html).textContent).not.toMatch(/undefined|null/);
  });
  it('دليل بناء الوثيقة: محطاته عناوينه، وبلا شرطات ولا أرقام فصول تختلف بالمسار', () => {
    const g = guideText();
    expect(dom(g.html).querySelectorAll('h3')).toHaveLength(9);
    const md = read('supabase/content/library/v1/initiative-guide.md');
    expect(md.replace(/^- /gm, '')).not.toMatch(/[—–·]|\s-\s/);
    expect(md).not.toMatch(/\d+ (فصل|فصول)|80%/);
  });
  // الدليل يسمي أزرارًا: زر تغيّر اسمه في الشاشة يُسقط هذا الفحص فيُحدَّث الدليل معه
  // «فيه ملاحظة من مستشارك» تُركَّب في الشاشة من جزأين، فتُستثنى
  it('كل زر يسميه الدليل موجود باسمه في شاشات المبادرة', () => {
    const src = ['leaders-app/src/screens/Capstone.jsx', 'leaders-app/src/screens/Models.jsx', 'supabase/functions/leaders-api/labels.js', 'leaders-app/src/labels.js', 'leaders-app/src/App.jsx', 'leaders-app/src/screens/Discovery.jsx', 'leaders-app/src/screens/ChapterChecks.jsx', 'leaders-app/src/screens/ChapterWriter.jsx', 'supabase/functions/leaders-api/capstone.js', 'supabase/functions/leaders-api/capstone-stage.js'].map(read).join('\n');
    const quoted = [...new Set([...read('supabase/content/library/v1/initiative-guide.md').matchAll(/«([^»]+)»/g)].map((m) => m[1]))];
    expect(quoted.length).toBeGreaterThan(20);
    expect(quoted.filter((q) => !src.includes(q) && q !== 'فيه ملاحظة من مستشارك')).toEqual([]);
  });
});

describe('البحث والموضع', () => {
  it('يجد الكلمة في كل نص ظاهر، ويعيد قسمها ومقتطفها بصيغة بحث الكتاب', () => {
    const texts = libraryOf({ examples: ALL });
    const hits = searchLibrary(texts, 'خط الاساس');
    expect(hits.length).toBeGreaterThan(1);
    expect(hits.every((h) => texts.some((t) => t.id === h.id && t.sections.some((s) => s.key === h.section)))).toBe(true);
    expect(hits.some((h) => h.snip?.match)).toBe(true);
    expect(searchLibrary(libraryOf({}), 'العيادات الخارجية')).toEqual([]);
    // عنوان النص نفسه يُبحث عنه ويفتح من أوله، ولو بدأ بقسم له عنوان
    for (const [q, id] of [['مصطلحات البرنامج', 'terms'], ['دليل بناء وثيقتك', 'guide']]) expect(searchLibrary(libraryOf({}), q)[0]).toMatchObject({ id, section: '' });
  });
  it('موضع المكتبة محفوظ وحده، فلا يغيّر موضع القارئ في الكتاب', () => {
    const p = cleanPrefs({ pos: { id: 'hm-1', section: 'أ' }, lib: { id: 'guide', section: 'ب' } });
    expect(p.pos).toEqual({ id: 'hm-1', section: 'أ' });
    expect(p.lib).toEqual({ id: 'guide', section: 'ب' });
    expect(cleanPrefs({ lib: { id: 5 } }).lib).toBeNull();
  });
  it('النصوص تُحمَّل عند فتح التبويب، والخادم يرسل ما يُعرض منها', () => {
    expect(read('leaders-app/src/screens/Handbook.jsx')).toContain("lazyRetry(() => import('./Library.jsx'))");
    expect(read('supabase/functions/leaders-api/participant.ts')).toMatch(/const ownKey = trackKey\(measured\);[\s\S]*library: \{ examples: libraryExamples\(ownKey \? trackManifest\(ownKey, null\)\.density\.examples : undefined, await examples\) \}/);
  });
});
