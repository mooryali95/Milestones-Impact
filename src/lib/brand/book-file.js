// ════════════════════════════════════════════════════════════════
// كتاب القائد ملفًا جاهزًا (اعتمد المالك تصوره 2026-12-24): PDF حقيقي ينزل بضغطة، لا صفحة تُطبع
// ════════════════════════════════════════════════════════════════
// المصدر واحد: نص الكتاب كما يعيده handbook.export، ومحلله وإخراجه من book.js. هنا إخراج الصفحة وحده: نسختان من النص نفسه
// (الهاتف بعرض شاشته، والطباعة بمقاس كتاب)، فهرس تعمل روابطه وتُكتب أرقامه (workers/pdf-render/toc.js)، والاسم ورقم النسخة في كل صفحة.
// يولّده مولّد PDF القائم (workers/pdf-render) بتذكرة جلسة المشارك. الصور JPEG من assets/book/print: Chromium يضمّن webp بلا ضغط فيبلغ الملف 30 ميجابايت.
import COVER from '../../assets/book/print/cover.jpg';
import P_MILESTONE from '../../assets/book/print/milestone.jpg';
import P_IMPACT from '../../assets/book/print/impact.jpg';
import P_LEADERSHIP from '../../assets/book/print/leadership.jpg';
import NASKH from '../../../shared/master-book/fonts/NotoNaskhArabic-400-arabic.woff2';
import NASKH_BOLD from '../../../shared/master-book/fonts/NotoNaskhArabic-700-arabic.woff2';
import { BRAND as B } from '../../../shared/js/brand.js';
import { BOOK_COUNT_AR, BOOK_FILE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { esc } from './doc.js';
import { chapterBody, frameworkLine, inlineHtml, logoInverted, mdHtml, PART_ORDINALS } from './book.js';
import { fetchAsset, readPdf } from './pdf.js';

const PART_ART = { milestone: P_MILESTONE, impact: P_IMPACT, leadership: P_LEADERSHIP };
const CH_ART = import.meta.glob('../../assets/book/print/chapters/*.jpg', { eager: true, query: '?url', import: 'default' });
export const chapterArt = (id) => CH_ART[`../../assets/book/print/chapters/${String(id || '').slice(0, 8)}.jpg`] || null;
const NTH = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const cssStr = (v) => String(v ?? '').replace(/[\\"\n\r<>]/g, ' ');
const fmt = (d) => new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });

/** النسختان: مقاس الصفحة بالمليمتر */
export const EDITIONS = Object.freeze({ phone: { w: 105, h: 187 }, print: { w: 170, h: 240 } });

// العنوان المكرر بين القسم ورسمه يُكتب مرة، وعلامة التنصيص الزخرفية تُترك للون النص، والتنصيص عربي، والسهم رسم لأن خطوط الكتاب بلا رمزه
const polish = (html) => html
  .replace(/<h3>([^<]*)<\/h3><figure([^>]*)><figcaption>([^<]*)<\/figcaption>/g, (all, h, at, cap) => (h.includes(cap) || cap.includes(h) ? `<h3>${h}</h3><figure${at}>` : all))
  .replace(/<span dir="ltr">«<\/span>/g, '')
  .replace(/&quot;([^&<>]{2,80})&quot;/g, '«$1»')
  .replace(/[←→](?![^<]*>)/g, '<i class="ar" role="img" aria-label="ثم"></i>');

const ARABIC = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+2010-2011,U+FB50-FDFF,U+FE70-FEFC';
const FACES = [
  ['N', NASKH, 400, ARABIC], ['N', NASKH_BOLD, 700, ARABIC],
  ['A', '/fonts/Amiri-400-arabic.woff2', 400, ARABIC], ['A', '/fonts/Amiri-700-arabic.woff2', 700, ARABIC],
  ['K', '/fonts/NotoKufiArabic-arabic-s1.woff2', '300 800', ARABIC], ['L', '/fonts/NotoSans-latin.woff2', '100 900', null],
];
/** الخطوط داخل الملف نفسه: المولّد يرسم صفحة بلا أصل فلا يجلب خطًا من أصل آخر. ما تعذر جلبه يُرمى، فلا يخرج كتاب بخط بديل بصمت */
export async function bookFaces(get = fetchAsset) {
  const data = await Promise.all(FACES.map(([, path]) => get(path, 'data')));
  return FACES.map(([name, , weight, range], i) => `@font-face{font-family:${name};src:url(${data[i]}) format("woff2");font-weight:${weight}${range ? `;unicode-range:${range}` : ''}}`).join('\n');
}

const css = (P, { w, h }, owner, ref) => `
@page{size:${w}mm ${h}mm;margin:${P ? '11mm 9mm 13mm' : '17mm 19mm 19mm'};
 @bottom-right{content:"${cssStr(`${T.copyOf(owner)}  ${ref}`)}";font:400 ${P ? 6.2 : 7}pt K,L;color:${B.muted}}@bottom-left{content:counter(page);font:400 ${P ? 9 : 10}pt L;color:${B['gold-deep']}}}
@page full{margin:0;background:${B.night};@bottom-right{content:none}@bottom-left{content:none}}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{background:#fff}
body{font:400 ${P ? 12.2 : 11.2}pt/${P ? 1.95 : 1.86} N,L,serif;color:${B.graphite};overflow-wrap:break-word}
ul,ol{list-style:none}b,strong{font-weight:700}a{color:inherit;text-decoration:none}
.ar{display:inline-block;width:.42em;height:.42em;border:solid currentColor;border-width:0 0 .09em .09em;transform:rotate(45deg);margin:0 .25em .12em}
.full{page:full;break-inside:avoid;width:${w}mm;height:${h - (P ? 0.3 : 0.4)}mm;position:relative;overflow:hidden;break-before:page;break-after:page;color:#fff;background:${B.night} center/cover}
.full::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgb(6 26 32/.12) 25%,rgb(6 26 32/.8) 66%,rgb(6 26 32/.96))}
.full>*{position:absolute;z-index:1}.full.cv{break-before:auto}.cv svg{top:${P ? 14 : 20}mm;right:${P ? 11 : 21}mm;width:${P ? 26 : 34}mm;height:auto}
.cap{inset:auto ${P ? 11 : 21}mm ${P ? 16 : 24}mm}.cap small{font:400 ${P ? 9.5 : 11}pt K,L;color:${B.copper};display:block}
.cap h1{font:400 ${P ? 43 : 62}pt/1.35 A,L,serif}.cap h2{font:400 ${P ? 28 : 42}pt/1.4 A,L,serif}.cap p{font:400 ${P ? 9 : 10.5}pt/1.9 K,L;color:${B.line}}
.intro,.toc,.last{break-after:page}.last{break-after:auto;break-before:page}
.intro h2,.toc h2,.last h2{font:400 ${P ? 24 : 30}pt/1.4 A,L;margin-bottom:${P ? 3 : 5}mm}
.fw{border-top:1.2pt solid ${B.gold};padding:2.5mm 0 1mm;margin-top:4mm;break-inside:avoid}.fw b{font:400 ${P ? 16 : 19}pt/1.5 A,L;color:${B['gold-deep']};display:block}
.toc h3{font:400 ${P ? 15 : 17}pt/1.4 A,L;color:${B['gold-deep']};margin:${P ? 3 : 2}mm 0 0;break-after:avoid}
.toc a{display:flex;align-items:baseline;gap:2.5mm;line-height:${P ? 1.62 : 1.34};break-inside:avoid;font-size:${P ? 10.6 : 10.8}pt}
.toc a i{flex:1;border-bottom:.8pt dotted ${B['line-strong']}}.toc a u{text-decoration:none;font:400 9.5pt L;color:${B['gold-deep']};min-width:5mm}
.op{break-before:page}.art{height:64mm;background:${B.night} center/cover}
.hd{margin:5mm 0 6mm}.hd small{font:400 9.5pt K,L;color:${B['gold-deep']}}.hd h2{font:400 ${P ? 24 : 33}pt/1.4 A,L;color:${B.graphite}}
h3{font:700 ${P ? 16 : 17.5}pt/1.6 A,L,serif;margin:${P ? 5 : 6.5}mm 0 1mm;break-after:avoid}h4{font:700 12pt/1.8 N,L;margin:3mm 0 0;break-after:avoid}
p{orphans:3;widows:3;margin-bottom:2mm}.f>:first-child{margin-top:0}.keep{break-inside:avoid}
figure{margin:3mm 0 5mm;break-inside:avoid}figcaption{font:600 ${P ? 8.6 : 9}pt/1.8 K,L;color:${B['gold-deep']};margin-bottom:1mm;break-after:avoid}
table{width:100%;border-collapse:collapse;font-size:${P ? 9.6 : 10.2}pt;line-height:1.75}thead{break-after:avoid}thead th{font:600 ${P ? 8.2 : 8.6}pt K,L;color:${B['gold-deep']};border-bottom:1pt solid ${B.gold};padding:0 0 1.5mm 3mm;text-align:start}
tbody th,td{text-align:start;vertical-align:top;padding:1.8mm 0 1.8mm 3mm;border-bottom:.5pt solid ${B['line-strong']};font-weight:400}tbody th{font-weight:700;width:27%}tr{break-inside:avoid}.f-compare-w{break-inside:auto}
.pull{font:400 ${P ? 17 : 18.5}pt/1.7 A,L;color:${B['gold-deep']};margin:5mm 0;break-inside:avoid}
.cards{margin:2mm 0 4mm;${P ? '' : 'display:grid;grid-template-columns:1fr 1fr;column-gap:9mm'}}.card{break-inside:avoid;padding:1.6mm 0}.card .n{display:none}.card p{margin:0;line-height:1.8;font-size:.95em}
.steps li,.bul li{position:relative;padding-inline-start:8mm;margin-bottom:1.4mm;break-inside:avoid}.steps .dot{position:absolute;right:0;top:1.9mm;font:400 14pt/1 L;color:${B.gold}}
.bul li{padding-inline-start:5.5mm}.bul li::before{content:"";position:absolute;right:.5mm;top:3.5mm;width:1.7mm;height:1.7mm;background:${B.gold};transform:rotate(45deg)}.steps p,.bul p{margin:0}
.f-chain{display:${P ? 'block' : 'flex'}}.arw{display:none}.node b{display:block;line-height:1.6}.node p{font-size:.84em;line-height:1.65;margin:0;color:${B.slate}}
${P ? `.node{border-inline-start:1.4pt solid ${B.gold};padding:.4mm 4mm 2mm 0}.node span{display:none}` : `.node{flex:1;border-top:1.4pt solid ${B.gold};padding:2mm 0 0 3mm}.node span{font:400 9pt L;color:${B['gold-deep']};display:block}`}
.f-pyramid{display:grid;justify-items:center;gap:.8mm}.lvl{background:${B.graphite};color:#fff;text-align:center;padding:2mm;min-width:${P ? 48 : 36}%;line-height:1.55}.lvl:first-child{background:${B['gold-deep']}}.lvl b,.lvl span{display:block}.lvl span{font-size:.82em;color:${B.mist}}
.f-cycle{position:relative;height:96mm;width:${P ? 74 : 104}mm;margin:0 auto}.f-cycle svg{position:absolute;inset:12mm 18mm;width:calc(100% - 36mm);height:calc(100% - 24mm)}
.cnode{position:absolute;transform:translate(-50%,-50%);width:${P ? 25 : 34}mm;text-align:center;background:#fff;padding:1mm;line-height:1.55}.cnode span{font:400 9pt L;color:${B['gold-deep']}}.cnode b{display:block}.cnode p{font-size:.78em;line-height:1.55;margin:0;color:${B.slate}}
.ly{border-inline-start:1.6pt solid ${B.gold};padding:.4mm 4mm .8mm 0;margin-bottom:2mm}.ly b{margin-inline-end:2mm}.ly span{color:${B.slate}}
.f-timeline{display:${P ? 'block' : 'flex'};gap:5mm}.t{flex:1;border-top:1.4pt solid ${B.gold};padding-top:2mm}.t p{font-size:.86em;line-height:1.7;margin:0}
.f-stat{display:flex;gap:7mm}.f-stat b{display:block;font:300 24pt/1.4 L,K;color:${B['gold-deep']}}.f-stat span{font-size:.86em;color:${B.slate}}
.f-matrix .grid{display:grid;grid-template-columns:1fr 1fr;gap:0 7mm}.f-matrix .q{border-top:.8pt solid ${B.gold};padding:2mm 0 3mm}.f-matrix p{margin:0;font-size:.9em;line-height:1.7}
.f-matrix .ay,.f-matrix .ax{font:400 8pt K,L;color:${B['gold-deep']};display:flex;justify-content:center;gap:3mm}.f-matrix .ay span,.f-matrix .ax span{color:${B.muted}}
.key{margin-top:6mm;break-inside:avoid;font:400 ${P ? 18 : 20}pt/1.65 A,L;color:${B['gold-deep']}}.key.lg{font-size:${P ? 14.5 : 15}pt;line-height:1.75}
.refl{margin-top:5mm;break-inside:avoid;border-top:1pt solid ${B.gold};padding-top:3mm}.refl b.h{font:600 9pt K,L;color:${B['gold-deep']}}.refl i.l{display:block;height:7.5mm;border-bottom:.8pt dotted ${B['muted-faint']}}
.tool{margin-top:7mm;border-top:1pt solid ${B.gold};padding-top:3mm}.tool>h3{margin-top:0}.tool .in{font:400 8.6pt K,L;color:${B['gold-deep']}}.tool .src{font-size:.82em;color:${B.muted}}.tool .when b{color:${B['gold-deep']}}
.last p{color:${B.slate}}`;

const chapterHtml = (c, i, part, P) => {
  const b = chapterBody(c.md);
  const art = chapterArt(c.id);
  const no = `الباب ${NTH[i] || i + 1}`;
  const open = P && art
    ? `<section class="full" style="background-image:url('${art}')"><div class="cap"><small>${esc(part.title)}، ${no}</small><h2>${esc(c.title)}</h2></div></section>`
    : `${art ? `<div class="art" style="background-image:url('${art}')"></div>` : ''}<header class="hd"><small>${no}</small><h2>${esc(c.title)}</h2></header>`;
  const key = b.key ? `<p class="key${b.key.length > 150 ? ' lg' : ''}">${polish(inlineHtml(b.key))}</p>` : '';
  const refl = c.reflection ? `<div class="refl"><b class="h">تأمل</b><p>${polish(inlineHtml(c.reflection))}</p>${P ? '' : '<i class="l"></i><i class="l"></i>'}</div>` : '';
  return `<article class="op" id="c-${esc(String(c.id).slice(0, 8))}">${open}<div class="f">${polish(b.html)}</div><div class="keep">${key}${refl}</div></article>`;
};

const toolHtml = (t, parts) => `<div class="tool"><span class="in">${esc(parts.find((p) => p.key === t.dimension)?.title || '')}</span><h3>${esc(t.title)}</h3>
${t.summary ? `<p>${polish(inlineHtml(t.summary))}</p>` : ''}${t.when ? `<p class="when"><b>متى:</b> ${polish(inlineHtml(t.when))}</p>` : ''}
${t.steps ? `<ol class="steps">${String(t.steps).split('\n').map((s) => s.trim()).filter(Boolean).map((s, i) => `<li><span class="dot">${i + 1}</span><p>${polish(inlineHtml(s.replace(/^\d+[.)]\s*/, '')))}</p></li>`).join('')}</ol>` : ''}
${t.source ? `<p class="src">${esc(t.source)}</p>` : ''}</div>`;

/**
 * HTML الملف. book: رد handbook.export، parts: [{ key, title }] بترتيبها، edition: 'phone' | 'print'، only: جزء واحد أو null للكتاب كله،
 * faces: ناتج bookFaces، base: أصل التطبيق (الصور منه)
 */
export function bookFileHtml(book, parts, { edition = 'print', only = null, faces = '', base = '/' } = {}) {
  const P = edition === 'phone';
  const size = EDITIONS[P ? 'phone' : 'print'];
  const inPart = (x) => !only || x.dimension === only;
  const groups = parts.map((p, i) => ({ ...p, nth: PART_ORDINALS[i], items: book.chapters.filter((c) => c.dimension === p.key && inPart(c)) })).filter((p) => p.items.length);
  const tools = (book.tools || []).filter(inPart);
  const pages = (book.tool_pages || []).filter(inPart);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const link = (id, title) => `<a href="#${id}">${esc(title)}<i></i><u data-page-of="${id}"></u></a>`;
  const extra = [tools.length && link('x-kit', T.kit), pages.length && link('x-tools', T.toolPages)].filter(Boolean).join('');
  const name = esc(book.name);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><base href="${esc(base)}"><title>${esc(bookFileName(book, parts, { only }))}</title><style>${faces}
${css(P, size, book.name, book.ref)}</style></head><body>
<section class="full cv" style="background-image:url('${COVER}')">${logoInverted}<div class="cap"><h1>كتاب القائد</h1><p>${only ? `${esc(groups[0]?.title || '')}<br>` : ''}${T.copyOf(name)}<br>صدرت في ${esc(fmt(book.issued_at))}</p></div></section>
<section class="intro"><h2>كيف تقرأ هذا الكتاب</h2><p>في هذا الملف ${BOOK_COUNT_AR.chapters(total)} على مستواك. اقرأ الأبواب بترتيبها، وقف عند كل «تأمل» قبل أن تمضي إلى الذي يليه.</p>${groups.map((g) => `<div class="fw"><b>${esc(g.title)}</b><p>${esc(frameworkLine[g.key] || '')}</p></div>`).join('')}</section>
<nav class="toc"><h2>المحتويات</h2>${groups.map((g) => `<h3>${esc(g.title)}</h3>${g.items.map((c) => link(`c-${esc(String(c.id).slice(0, 8))}`, c.title)).join('')}`).join('')}${extra ? `<h3>${T.appendix}</h3>${extra}` : ''}</nav>
${groups.map((g) => `<section class="full" style="background-image:url('${PART_ART[g.key] || COVER}');background-position:58% 50%"><div class="cap"><small>${esc(g.nth || '')}</small><h2>${esc(g.title)}</h2></div></section>${g.items.map((c, i) => chapterHtml(c, i, g, P)).join('')}`).join('')}
${tools.length ? `<section class="op" id="x-kit"><header class="hd"><small>${T.appendix}</small><h2>${T.kit}</h2></header><p>أدوات عملية مرافقة للأبواب: متى تستعمل كل أداة وكيف تطبقها.</p>${tools.map((t) => toolHtml(t, parts)).join('')}</section>` : ''}
${pages.length ? `<section class="op" id="x-tools"><header class="hd"><small>${T.appendix}</small><h2>${T.toolPages}</h2></header>${pages.map((t) => `<div class="tool"><h3>${esc(t.title)}</h3>${polish(mdHtml(t.md))}</div>`).join('')}</section>` : ''}
<section class="last"><h2>${T.copyOf(name)}</h2><p>صدرت في ${esc(fmt(book.issued_at))} برقم <bdi dir="ltr">${esc(book.ref)}</bdi>.</p><p>هذا المحتوى ملكية فكرية لـ <bdi dir="ltr">Milestone Impact</bdi>، ومرخص لصاحب النسخة للاستخدام الشخصي وحده، فلا يُنشر ولا يُشارك مع غيره.</p></section>
</body></html>`;
}

export const bookFileName = (book, parts, { only = null } = {}) => ['كتاب القائد', only ? parts.find((p) => p.key === only)?.title : '', book.name].filter(Boolean).join('، ');

/** عدد صفحات ملف Chromium: أكبر /Count في شجرة الصفحات. null إن لم يُقرأ، فلا يُعرض رقم مختلق */
export function pdfPages(bytes) {
  const s = new TextDecoder('latin1').decode(bytes);
  const n = [...s.matchAll(/\/Type \/Pages\b[\s\S]{0,60}?\/Count (\d+)/g)].map((m) => Number(m[1]));
  return n.length ? Math.max(...n) : null;
}

/** يولّد الملف ويعيده: { blob, pages, name }. يرمي خطأ برمزه (code) إن تعذّر، ولا بديل مصورًا هنا: نافذة الطباعة بديله (writeBook) */
export async function makeBookFile(book, parts, { edition, only = null, server, onProgress = () => {}, get = fetchAsset, origin = location.origin }) {
  const fail = (code) => Object.assign(new Error(`book file: ${code}`), { code });
  if (!server?.url || !server?.ticket) throw fail('unconfigured');
  onProgress(T.preparing);
  const html = bookFileHtml(book, parts, { edition, only, faces: await bookFaces(get), base: `${origin}/` });
  const name = bookFileName(book, parts, { only });
  onProgress(T.making);
  const r = await fetch(`${server.url}/pdf`, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ ticket: server.ticket, html, name }) });
  if (!r.ok || !/pdf/.test(r.headers.get('content-type') || '')) throw fail(await r.json().then((j) => j?.code, () => null) || `status-${r.status}`);
  const blob = await readPdf(r, (_text, info) => onProgress(T.receiving, info?.pct ?? null));
  return { blob, name, pages: pdfPages(await blob.arrayBuffer()) };
}
