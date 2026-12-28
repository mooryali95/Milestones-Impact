// ════════════════════════════════════════════════════════════════
// صفحة «منصات Milestone Impact» في الموقع الأم (المرحلة د1، اعتماد المالك 2026-12-07)
// ════════════════════════════════════════════════════════════════
// صفحة عامة ثابتة: تعريف بكل منصة وباب إلى دخولها المعتاد. بلا دخول ولا بيانات ولا نداء خادم.
// المصدر واحد: قائمة المنصات ورموزها من leaders-app/src/eco.js (ECO_TOOLS وECO_GLYPH، وهي القائمة التي يطابقها سجل المنظومة)،
// وعناوينها من supabase/functions/_shared/sites.js. والهيكل (الرأس والترويسة والتذييل) من home/privacy.html نفسه، فلا نسخة ثانية منه.
//   node scripts/site/build-platforms.mjs          يكتب home/platforms/index.html
//   node scripts/site/build-platforms.mjs --check  يفشل إن خالف الملف المودع ناتج المولّد
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ECO_GLYPH_ANY, ECO_TOOLS } from '../../leaders-app/src/eco.js';
import { SITES } from '../../supabase/functions/_shared/sites.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PLATFORMS_PATH = 'home/platforms/index.html';
export const PLATFORMS_URL = `${SITES.mi}/platforms/`;
export const PLATFORMS_TEXT = {
  title: 'منصات Milestone Impact',
  word: 'منصات', brand: 'Milestone Impact',
  bridgeTitle: 'معيّن واحد يجمعها',
  lead: 'كل منصة تعمل وحدها، وتتكامل مع أخواتها لمن أراد.',
  description: 'منصات Milestone Impact في مكان واحد: برنامج القادة، والمخطِّط لجدولة المشروعات، وSSPDF لقرار محفظة الخدمات، ومصفوفة التأثير. تعريف بكل منصة وباب إليها.',
  open: 'افتح',
  index: 'المنصات',
  shotNote: 'اللقطات ببيانات نموذجية.',
  bridge: 'من دخل أي منصة يجد معيّن المنظومة بجوار حسابه، ومنه يعبر إلى أخواتها.',
};
// وسم كل منصة بحسب بوابتها في سجل المنظومة. بلا أرقام: السعر شأن كل منصة ومصدره صفحتها
export const GATE_LABEL = { home: 'برنامج تطوير القادة', free: 'مجانية', program: 'ضمن البرنامج', subscription: 'باشتراك' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// لقطة كل منصة: home/assets/platforms/<key>.webp للحاسوب و<key>-m.webp للهاتف، مقتطعة من واجهتها الحقيقية ببيانات نموذجية
// بلا إطار، وأرضية قسمها من لون واجهتها، فتظهر جزءًا من الصفحة. منصة بلا لقطة هنا يبقى قسمها بشعارها ونصه، فلا تنكسر الصفحة
export const SHOTS = {
  leaders: { w: 2480, h: 1140, mw: 780, mh: 464 },
  planner: { w: 2880, h: 740, mw: 952, mh: 740 },
  sspdf: { w: 2240, h: 1232, mw: 704, mh: 728 },
  matrix: { w: 2058, h: 612, mw: 630, mh: 1404 },
};
// شعار كل منصة: القادة والمصفوفة من ملفي الهوية المسلَّمين كما هما (brand/sub-brands)، بلا أرضيتهما.
// والمخطِّط وSSPDF بلغة العائلة نفسها (خط 1.2 ومعيّن ذهبي واحد) من رمزيهما المعتمدين في ECO_GLYPH
const official = (brand) => readFileSync(join(root, `brand/sub-brands/${brand}/svg/${brand}-symbol-dark.svg`), 'utf8')
  .match(/<g transform="translate\(16 16\)">([\s\S]*?)<\/g>/)[1].replace(/#F7F8F6/g, 'currentColor');
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="miter"';
export const MARKS = {
  leaders: official('pm-leaders'),
  planner: `<path d="M35 12.5H57V20H35Z" ${LINE}/><path d="M21 28.2H45V35.7H21Z" ${LINE}/><path d="M14 40.6L20.6 47.2L14 53.8L7.4 47.2Z" fill="#A97A2E"/>`,
  sspdf: `<path d="M32 57V37" ${LINE}/><path d="M32 37L21 26" ${LINE}/><path d="M32 37L43 26" ${LINE}/><path d="M16.8 14.8L22.8 20.8L16.8 26.8L10.8 20.8Z" ${LINE}/><path d="M47.2 14.2L53.8 20.8L47.2 27.4L40.6 20.8Z" fill="#A97A2E"/>`,
  matrix: official('impact-matrix'),
};
// السطر اللاتيني تحت الاسم كما في الشعارين المعتمدين، وفي SSPDF معنى الاختصار (SSPDF/README.md)
export const MARK_LINE = { leaders: 'Project Management for Leaders', planner: 'Project Planner', sspdf: 'Strategic Service Portfolio Decision Framework', matrix: 'Impact Matrix' };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const mark = (key, cls = 'pf-mark') => (has(MARKS, key)
  ? `<svg class="${cls}" viewBox="4 4 56 56" aria-hidden="true">${MARKS[key]}</svg>`
  : `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true">${ECO_GLYPH_ANY}</svg>`);
const STYLE = `  <style>
${readFileSync(join(root, 'scripts/site/platforms.css'), 'utf8').trimEnd().replace(/^/gm, '    ').replace(/^ +$/gm, '')}
  </style>
`;

export const platforms = () => ECO_TOOLS.map((t) => ({ ...t, url: t.url || SITES[t.key], label: GATE_LABEL[t.gate] }));

const nameOf = (t) => (t.latin ? `<bdi dir="ltr" lang="en">${esc(t.name)}</bdi>` : esc(t.name));
const doorOf = (t) => `<a href="${esc(t.url)}" class="pf-go" data-platform="${t.key}">${esc(PLATFORMS_TEXT.open)} ${nameOf(t)}</a>`;

// فهرس الواجهة: المنصات كلها على خط واحد، كل اسم ينزل إلى قسمه
const indexItem = (t) => `        <li><a href="#look-${t.key}">${mark(t.key)}<span class="pf-index__name">${nameOf(t)}</span><span class="pf-index__tier">${esc(t.label)}</span></a></li>`;

function chapter(t) {
  const s = has(SHOTS, t.key) ? SHOTS[t.key] : null, src = `/assets/platforms/${t.key}`;
  return `  <section class="pf-ch pf-ch--${s ? t.key : 'plain'}" id="look-${t.key}" aria-labelledby="pf-${t.key}">
    <div class="pf-ch__text">
      <h2 class="pf-lock" id="pf-${t.key}">${mark(t.key)}<span class="pf-lock__names"><span class="pf-lock__name">${nameOf(t)}</span>${has(MARK_LINE, t.key) ? `<span class="pf-lock__line" dir="ltr" lang="en">${esc(MARK_LINE[t.key])}</span>` : ''}</span></h2>
      <p class="pf-ch__about">${esc(t.about)}</p>
      <p class="pf-ch__door">${doorOf(t)}<span class="pf-ch__tier">${esc(t.label)}</span></p>
    </div>${s ? `
    <a class="pf-shot" href="${esc(t.url)}" tabindex="-1" aria-hidden="true"><picture><source media="(max-width: 760px)" srcset="${src}-m.webp" width="${s.mw}" height="${s.mh}" /><img src="${src}.webp" alt="" width="${s.w}" height="${s.h}" loading="lazy" decoding="async" /></picture></a>` : ''}
  </section>`;
}

export function mainOf(list = platforms()) {
  const T = PLATFORMS_TEXT;
  return `  <main id="main">
  <section class="pf-hero" aria-labelledby="doc-title">
    <img class="pf-hero__gem" src="/assets/platforms/gem.webp" alt="" width="800" height="800" fetchpriority="high" decoding="async" />
    <div class="pf-hero__text">
      <h1 class="pf-hero__title" id="doc-title">${esc(T.word)}<br><span dir="ltr" lang="en">${esc(T.brand)}</span></h1>
      <p class="pf-hero__lead">${esc(T.lead)}</p>
    </div>
    <nav class="pf-index" aria-label="${esc(T.index)}">
      <ul>
${list.map(indexItem).join('\n')}
      </ul>
    </nav>
  </section>

${list.map(chapter).join('\n\n')}

  <section class="pf-bridge" aria-labelledby="pf-bridge">
    <div class="pf-bridge__gem" aria-hidden="true">${list.slice(0, 4).map((t) => `<span>${mark(t.key)}</span>`).join('')}</div>
    <div class="pf-bridge__text">
      <h2 class="pf-bridge__title" id="pf-bridge">${esc(T.bridgeTitle)}</h2>
      <p class="pf-bridge__about">${esc(T.bridge)}</p>${list.some((t) => has(SHOTS, t.key)) ? `
      <p class="pf-bridge__note">${esc(T.shotNote)}</p>` : ''}
    </div>
  </section>
  </main>`;
}

// الهيكل من صفحة الخصوصية: كل ما قبل <main> وما بعد </main> كما هو، ومعرّفات الصفحة في الرأس تُبدَّل
export function build(shell = readFileSync(join(root, 'home/privacy.html'), 'utf8')) {
  const a = shell.indexOf('  <main id="main">'), b = shell.indexOf('</main>');
  if (a < 0 || b < 0) throw new Error('هيكل الصفحة تغيّر: لا <main> في home/privacy.html');
  const T = PLATFORMS_TEXT, full = `${T.title}`;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: T.title, url: PLATFORMS_URL, inLanguage: 'ar',
    isPartOf: { '@type': 'WebSite', name: 'Milestone Impact', url: SITES.mi },
    hasPart: platforms().map((t) => ({ '@type': 'WebApplication', name: t.name, url: t.url, description: t.about })) }, null, 2).replace(/^/gm, '  ');
  let head = shell.slice(0, a)
    .split(`${SITES.mi}/privacy`).join(PLATFORMS_URL)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(full)}</title>`)
    .replace(/(<meta (?:name|property)="(?:og:|twitter:)?title" content=")[^"]*"/g, `$1${esc(full)}"`)
    .replace(/(<meta (?:name|property)="(?:og:|twitter:)?description" content=")[^"]*"/g, `$1${esc(T.description)}"`)
    .replace(/(<meta property="og:image:alt" content=")[^"]*"/, `$1${esc(full)}"`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">\n${ld}\n  </script>`)
    .replace(/<body data-product="[^"]*">/, '<body data-product="MI-PLATFORMS">')
    .replace(/<!--[^>]*META & SEO[^>]*-->/, `<!-- ${T.title}: يولّده scripts/site/build-platforms.mjs، لا يُحرَّر باليد -->`);
  if (!head.includes('</head>')) throw new Error('هيكل الصفحة تغيّر: لا </head>');
  head = head.replace('</head>', `${STYLE}</head>`);
  return head + mainOf() + shell.slice(b + '</main>'.length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = build(), file = join(root, PLATFORMS_PATH);
  if (process.argv.includes('--check')) {
    let now = '';
    try { now = readFileSync(file, 'utf8'); } catch { /* غير موجود */ }
    if (now !== out) { console.error(`✗ ${PLATFORMS_PATH} يخالف ناتج المولّد: شغّل node scripts/site/build-platforms.mjs`); process.exit(1); }
    console.log(`✓ ${PLATFORMS_PATH} يطابق مصدره`);
  } else { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, out); console.log(`كُتب ${PLATFORMS_PATH}`); }
}
