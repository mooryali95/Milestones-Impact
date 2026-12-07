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
import { ECO_GLYPH, ECO_GLYPH_ANY, ECO_TOOLS } from '../../leaders-app/src/eco.js';
import { SITES } from '../../supabase/functions/_shared/sites.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PLATFORMS_PATH = 'home/platforms/index.html';
export const PLATFORMS_URL = `${SITES.mi}/platforms/`;
export const PLATFORMS_TEXT = {
  title: 'منصات Milestone Impact',
  word: 'منصات', brand: 'Milestone Impact',
  bridgeTitle: 'العبور بين المنصات',
  eyebrow: 'منظومة واحدة · منصات متكاملة',
  lead: 'برنامج القادة، ومنصتا القرار والتخطيط، ومصفوفة التأثير. كل منصة تعمل وحدها، وتتكامل مع أخواتها لمن أراد.',
  description: 'منصات Milestone Impact في مكان واحد: برنامج القادة، والمخطِّط لجدولة المشروعات، وSSPDF لقرار محفظة الخدمات، ومصفوفة التأثير. تعريف بكل منصة وباب إليها.',
  open: 'افتح',
  lookTitle: 'نظرة على كل منصة',
  shotNote: 'اللقطات ببيانات نموذجية.',
  bridge: 'من دخل أي منصة يجد معيّن المنظومة بجوار حسابه، ومنه يعبر إلى أخواتها.',
};
// وسم كل منصة بحسب بوابتها في سجل المنظومة. بلا أرقام: السعر شأن كل منصة ومصدره صفحتها
export const GATE_LABEL = { home: 'برنامج تطوير القادة', free: 'مجانية', program: 'ضمن البرنامج', subscription: 'باشتراك' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// لقطة كل منصة (المرحلة د3): home/assets/platforms/<key>.webp بقياس 1440×900 من الواجهة الحقيقية ببيانات نموذجية.
// منصة بلا لقطة هنا تبقى ببطاقتها وحدها، فإضافة منصة إلى السجل لا تكسر الصفحة
export const SHOTS = ['leaders', 'planner', 'sspdf', 'matrix'];
export const SHOT_SIZE = { w: 1440, h: 900 };
const STYLE = `  <style>
    .pf-look{margin-top:56px}
    .pf-look__title{font-size:24px;font-weight:700;color:var(--petrol-deepest);margin:0 0 6px}
    .pf-look__note{font-size:14px;color:var(--ink-mid);margin:0 0 28px}
    .pf-shot{margin:0 0 44px}
    .pf-shot__frame{display:block;border:1px solid var(--line-gold);background:#fff;box-shadow:0 18px 44px rgba(11,39,47,.12)}
    .pf-shot__frame img{display:block;width:100%;height:auto}
    .pf-shot figcaption{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px;margin-top:14px}
    .pf-shot__name{font-size:18px;font-weight:700;color:var(--petrol-deepest)}
    .pf-shot__about{flex:1 1 280px;font-size:15px;line-height:1.8;color:var(--petrol-deep)}
    .pf-shot__go{font-size:14px;font-weight:700;color:var(--gold-text);text-decoration:underline;text-underline-offset:3px}
    .pf-shot__go:hover,.pf-shot__go:focus-visible{color:var(--petrol-deepest)}
  </style>
`;

export const platforms = () => ECO_TOOLS.map((t) => ({ ...t, url: t.url || SITES[t.key], label: GATE_LABEL[t.gate] }));

function card(t) {
  const glyph = Object.prototype.hasOwnProperty.call(ECO_GLYPH, t.key) ? ECO_GLYPH[t.key] : ECO_GLYPH_ANY;
  const name = t.latin ? `<bdi dir="ltr" lang="en">${esc(t.name)}</bdi>` : esc(t.name);
  return `      <article class="plan" aria-labelledby="pf-${t.key}">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyph}</svg>
        <span class="plan__tier">${esc(t.label)}</span>
        <h2 class="plan__name" id="pf-${t.key}">${name}</h2>
        <p class="plan__desc">${esc(t.about)}</p>
        <a href="${esc(t.url)}" class="plan__cta" data-platform="${t.key}">${esc(PLATFORMS_TEXT.open)} ${name}</a>
      </article>`;
}

function shot(t) {
  const name = t.latin ? `<bdi dir="ltr" lang="en">${esc(t.name)}</bdi>` : esc(t.name);
  return `      <figure class="pf-shot" id="look-${t.key}">
        <a class="pf-shot__frame" href="${esc(t.url)}" tabindex="-1" aria-hidden="true"><img src="/assets/platforms/${t.key}.webp" alt="" width="${SHOT_SIZE.w}" height="${SHOT_SIZE.h}" loading="lazy" decoding="async" /></a>
        <figcaption>
          <span class="pf-shot__name">${name}</span>
          <span class="pf-shot__about">${esc(t.about)}</span>
          <a class="pf-shot__go" href="${esc(t.url)}" aria-label="${esc(PLATFORMS_TEXT.open)} ${esc(t.name)}">${esc(PLATFORMS_TEXT.open)}</a>
        </figcaption>
      </figure>`;
}

export function mainOf(list = platforms()) {
  const T = PLATFORMS_TEXT;
  return `  <main id="main">
  <section class="doc-hero" aria-labelledby="doc-title">
    <div class="doc-hero__inner">
      <span class="doc-hero__eyebrow">${esc(T.eyebrow)}</span>
      <h1 class="doc-hero__title" id="doc-title">${esc(T.word)}<br><span dir="ltr" lang="en">${esc(T.brand)}</span></h1>
      <div class="doc-hero__divider" aria-hidden="true"><span></span><i></i><span></span></div>
      <p class="doc-hero__lead">${esc(T.lead)}</p>
    </div>
  </section>

  <section class="doc-section" aria-label="${esc(T.title)}">
    <div class="plans">
${list.map(card).join('\n\n')}
    </div>
${list.some((t) => SHOTS.includes(t.key)) ? `    <div class="pf-look" role="region" aria-labelledby="pf-look">
      <h2 class="pf-look__title" id="pf-look">${esc(T.lookTitle)}</h2>
      <p class="pf-look__note">${esc(T.shotNote)}</p>
${list.filter((t) => SHOTS.includes(t.key)).map(shot).join('\n')}
    </div>
` : ''}    <aside class="doc-note" aria-labelledby="pf-bridge">
      <h2 class="doc-note__title" id="pf-bridge">${esc(T.bridgeTitle)}</h2>
      <p class="plan__desc">${esc(T.bridge)}</p>
    </aside>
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
    .split(`${SITES.mi}/privacy.html`).join(PLATFORMS_URL)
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
