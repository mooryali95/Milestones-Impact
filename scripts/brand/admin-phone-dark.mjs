// يولّد كتلة الوضع الداكن لطبقة الهاتف في admin-app/src/mobile-ui.css (بين علامتي phone-dark):
//   node scripts/brand/admin-phone-dark.mjs          يكتب الكتلة
//   node scripts/brand/admin-phone-dark.mjs --check  يفشل إن كانت الكتلة المودعة لا تطابق المصدر، أو استُعمل رمز بدور يخالف دوره
//
// المنهج (مصدر واحد لكل لون، ولا لون جديد):
// 1. اللوحة الداكنة رموز --adm-dk-* مبنية من ألوان الهوية (brand.css) والحالات (status.css)، تُعرَّف على <html> فتبقى قيمها ثابتة.
// 2. كل رمز فاتح يُعاد تعيينه على <body> بقيمة دوره (سطح، نص، تلميح، خط)، فيتبعه كل ما يستعمله بلا قاعدة جديدة ولا تغيير في التتالي.
// 3. والرمز الذي يُستعمل بغير دوره (الأبيض نصًا فوق زر داكن، أو حالة الخطأ خلفية مصمتة) يُكتب في المصدر برمز الدور:
//    --ui-on-fill و--st-bad-fill و--petrol-fill وأمثالها، بالقيمة نفسها في الوضع الفاتح، فلا يتغير الحاسوب ولا الوضع الفاتح.
//    ويرفض --check (ومعه mobile-ui-dark.test.js) أي استعمال جديد لرمز بدور تختلف قيمته الداكنة فيه، ويسمّي رمز الدور البديل.
// كل ذلك داخل @media (max-width: 640px) وتحت :root[data-mobile-ui="on"]، ثم @media screen and (prefers-color-scheme: dark).
import postcss from 'postcss';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const TARGET = 'admin-app/src/mobile-ui.css';
export const SCOPE = ':root[data-mobile-ui="on"]';
export const DARK_MQ = 'screen and (prefers-color-scheme: dark)';
export const BEGIN = '  /* <phone-dark> مولَّد من scripts/brand/admin-phone-dark.mjs، لا يُحرَّر يدويًا */';
export const END = '  /* </phone-dark> */';

// ملفات CSS التي تحمّلها لوحة الإدارة (main.jsx وما تستورده الشاشات)، وطبقة الهاتف نفسها
export const SOURCES = [
  'shared/css/lab-board.css', 'shared/css/journey-map.css', 'shared/css/journey-timeline.css', 'shared/css/presenter-qr.css',
  'shared/css/attendance-sheet.css', 'shared/css/update-bar.css', 'admin-app/src/admin.css', 'admin-app/src/leaders-admin.css', 'admin-app/src/admin-side.css', 'admin-app/src/people.css', 'admin-app/src/calm.css', 'admin-app/src/stage.css', 'admin-app/src/guidance-stage.css', 'admin-app/src/admin-home.css', 'admin-app/src/login.css', 'admin-app/src/contacts.css', 'admin-app/src/payments.css', 'admin-app/src/daily.css', 'admin-app/src/caps.css', 'admin-app/src/experts.css', 'admin-app/src/programs.css', 'admin-app/src/cohort-page.css', 'admin-app/src/program-journey.css', 'admin-app/src/cohort-setup.css', 'admin-app/src/cohort-team.css', 'admin-app/src/sessions-page.css', 'admin-app/src/certs.css', 'admin-app/src/impact.css', 'admin-app/src/insight.css', 'admin-app/src/mail.css', 'admin-app/src/health.css', 'admin-app/src/settings.css', 'admin-app/src/doc-settings.css', 'admin-app/src/people-stage.css', 'admin-app/src/progress-table.css', 'admin-app/src/mail-gallery.css', 'admin-app/src/person-stage.css', 'admin-app/src/cap-detail.css', 'admin-app/src/orgs.css', 'admin-app/src/level-proofs.css', 'admin-app/src/review-stage.css', 'admin-app/src/help-choose.css', 'admin-app/src/sprint-guide.css', 'admin-app/src/build-demo.css', 'admin-app/src/notify-rules.css', 'admin-app/src/org-sponsor.css', 'admin-app/src/impact-rules.css', 'admin-app/src/tracks.css', 'admin-app/src/content-bank.css', 'admin-app/src/questions.css', 'admin-app/src/levels.css', 'admin-app/src/ai-nav.css', 'admin-app/src/square-switch.css', 'admin-app/src/lab-stage.css', 'admin-app/src/katon.css', 'admin-app/src/f360-stage.css', 'admin-app/src/hall-stage.css',
  'shared/css/app-motion.css', 'admin-app/src/agent-admin.css', 'admin-app/src/cohort-editor.css', 'admin-app/src/cohort-journey.css',
  'admin-app/src/days-grid.css', 'admin-app/src/ecosystem.css', 'admin-app/src/ops-health.css', 'admin-app/src/sprint-board.css', 'admin-app/src/mobile-ui.css', 'admin-app/src/agent-stage.css',
];

// اللوحة الداكنة على <html>، والمزج بفضاء srgb ليُحسب التباين في الاختبار بدقة
export const PALETTE = {
  page: 'var(--brand-ink)',
  surface: 'var(--brand-graphite)',
  raised: 'color-mix(in srgb, var(--brand-graphite) 72%, var(--brand-slate))',
  band: 'var(--brand-slate)',
  'band-hi': 'color-mix(in srgb, var(--brand-slate) 80%, var(--brand-mist-dark))',
  fg: 'var(--brand-mist)',
  'fg-soft': 'color-mix(in srgb, var(--brand-mist) 55%, var(--brand-mist-dark))',
  hint: 'var(--brand-mist-dark)',
  line: 'color-mix(in srgb, var(--brand-mist) 12%, transparent)',
  'line-strong': 'color-mix(in srgb, var(--brand-mist) 22%, transparent)',
  'line-solid': 'color-mix(in srgb, var(--brand-graphite) 70%, var(--brand-mist-dark))',
  accent: 'var(--brand-gold-light)',
  'gold-tint': 'color-mix(in srgb, var(--brand-copper) 18%, var(--brand-graphite))',
  ok: 'var(--st-ok-dark)', warn: 'var(--st-warn-dark)', bad: 'var(--st-bad-dark)', info: 'var(--st-info-dark)',
  'ok-tint': 'color-mix(in srgb, var(--st-ok) 24%, var(--brand-graphite))',
  'warn-tint': 'color-mix(in srgb, var(--st-warn) 24%, var(--brand-graphite))',
  'bad-tint': 'color-mix(in srgb, var(--st-bad) 24%, var(--brand-graphite))',
  'info-tint': 'color-mix(in srgb, var(--st-info) 60%, var(--brand-graphite))',
};
const P = (k) => `var(--adm-dk-${k})`;

// قيمة كل رمز على <body> في الوضع الداكن (body)، والأدوار التي لا تصلح له فيها هذه القيمة ورمز الدور البديل (use).
// bg: الخلفيات، fg: النص والرسم، line: الحدود والإطار. والدور غير المذكور في use يصلح له body.
const text = (k, fill, edge) => ({ body: P(k), use: { ...(fill && { bg: fill }), ...(edge && { line: edge }) } });
const hint = { body: P('hint') };
const surf = (k, onFill) => ({ body: P(k), use: onFill ? { fg: onFill } : {} });
const lineSolid = (fgAlt) => ({ body: P('line-solid'), use: fgAlt ? { fg: fgAlt } : {} });
const status = (s) => ({ body: P(s), use: { bg: `st-${s}-fill` } });
export const MAP = {
  // النص
  ink: text('fg', 'ink-fill', 'ink-edge'), 'ink-soft': text('fg', 'ink-soft-fill', 'ink-soft-edge'), 'ink-mid': text('fg-soft', null, 'ink-mid-edge'),
  'brand-ink-deep': text('fg', 'ui-fill-ink-deep'), 'brand-ink-soft': text('fg'), 'brand-ink-text': text('fg'), 'brand-ink-blue': text('fg-soft'),
  'brand-ink-mid': text('fg-soft'), 'ui-text-strong': text('fg'), 'ui-text-navy': text('fg'),
  // التلميح
  'ink-light': hint, 'ink-muted': hint, 'brand-muted': hint, 'brand-muted-mid': hint, 'brand-muted-cool': hint, 'brand-muted-light': hint,
  'brand-muted-soft': hint, 'brand-muted-pale': hint, 'brand-muted-faint': hint, 'brand-muted-ghost': hint,
  'ui-text-muted': hint, 'ui-text-muted-cool': hint, 'ui-text-soft': hint, 'ui-text-slate': hint,
  // الأسطح
  'brand-white': surf('surface', 'ui-on-fill'), 'sand-paper': surf('page'), 'brand-sand-paper': surf('page'),
  'off-white': surf('raised', 'on-fill-off-white'), 'brand-off-white': surf('raised'), 'brand-paper': surf('raised', 'ui-on-fill-paper'),
  'brand-bg': surf('raised'), 'brand-bg-alt': surf('raised'), 'sand-light': surf('raised', 'on-fill-sand-light'), 'brand-sand-light': surf('raised'),
  'sand-cream': surf('raised', 'on-fill-sand'), 'brand-sand': surf('raised'), 'brand-sand-soft': surf('raised'), 'brand-cream': surf('raised'),
  'brand-cream-light': surf('raised', 'ui-on-fill-cream'), 'brand-cream-pale': surf('raised'), 'brand-cream-warm': surf('raised'),
  'brand-cream-hover': surf('raised'), 'brand-cream-neutral': surf('raised'), 'brand-cream-faint': surf('raised'), 'brand-mist': surf('raised'),
  'ui-surface-ice': surf('raised'), 'ui-surface-linen': surf('raised'), 'ui-surface-danger': surf('bad-tint'),
  'gold-pale': surf('gold-tint', 'on-fill-gold-pale'),
  // الخطوط
  line: { body: P('line') }, 'line-strong': { body: P('line-strong') },
  'ink-faint': lineSolid('ink-faint-text'), 'brand-line': lineSolid(), 'brand-line-soft': lineSolid(), 'brand-line-strong': lineSolid(),
  'brand-line-cool': lineSolid(), 'brand-line-faint': lineSolid(), 'ui-border-light': lineSolid(), 'ui-border-cool': lineSolid(),
  'ui-border-faint': lineSolid(), 'ui-rule-gray': lineSolid(),
  // درجات الهوية الداكنة: نص فاتح، وتعبئتها وحدها شريط داكن أفتح من السطح
  petrol: text('fg', 'petrol-fill', 'petrol-edge'), 'petrol-mid': text('fg', 'petrol-mid-fill', 'petrol-mid-edge'),
  'petrol-s': text('fg', 'petrol-s-fill', 'petrol-s-edge'), 'petrol-soft': text('info', 'petrol-soft-fill', 'petrol-soft-edge'),
  'brand-graphite': { body: P('band'), use: { fg: 'ui-text-graphite', line: 'ui-edge-graphite' } },
  'brand-slate': { body: P('band-hi'), use: { fg: 'ui-text-brand-slate' } },
  'brand-ink': { body: P('fg'), use: { bg: 'ui-fill-ink' } },
  // الذهبي الداكن نصًا يصير الذهبي الفاتح، وتعبئته تبقى
  'gold-text': text('accent', 'gold-text-fill'), 'gold-deep': text('accent', 'gold-deep-fill'), 'brand-gold-deep': text('accent'),
  'brand-gold-accent': text('accent'), 'brand-gold-dark': text('accent'), 'brand-gold-mid': text('accent'),
  // البني نصًا (تنبيه ورقة الحضور وحالة الأرشيف) تباينه على الداكن 2.1، فيصير الذهبي الفاتح
  'brand-umber': text('accent'),
  // الحالات: النص والحد بدرجة الأرضية الداكنة، والتعبئة المصمتة كما هي، والخلفية الفاتحة مزيج داكن
  'st-ok': status('ok'), 'st-warn': status('warn'), 'st-bad': status('bad'), 'st-info': status('info'),
  'st-ok-text': { body: P('ok') }, 'st-warn-text': { body: P('warn') },
  'st-ok-bg': { body: P('ok-tint') }, 'st-warn-bg': { body: P('warn-tint') }, 'st-bad-bg': { body: P('bad-tint') }, 'st-info-bg': { body: P('info-tint') },
  // رموز الدور التي تتغير قيمتها في الداكن. وما لم يُذكر منها يبقى بقيمته الفاتحة (النص فوق التعبئة، والتعبئات المصمتة للحالات والذهبي)
  'petrol-fill': { body: P('band') }, 'petrol-mid-fill': { body: P('band') }, 'petrol-s-fill': { body: P('band-hi') }, 'petrol-soft-fill': { body: P('band-hi') },
  'petrol-edge': { body: P('band-hi') }, 'petrol-mid-edge': { body: P('band-hi') }, 'petrol-s-edge': { body: P('band-hi') }, 'petrol-soft-edge': { body: P('band-hi') },
  'ink-fill': { body: P('band') }, 'ink-soft-fill': { body: P('band') }, 'ui-fill-ink': { body: P('band') }, 'ui-fill-ink-deep': { body: P('band') },
  'ink-edge': { body: P('line-strong') }, 'ink-soft-edge': { body: P('line-strong') }, 'ink-mid-edge': { body: P('line-strong') },
  'ink-faint-text': { body: P('hint') }, 'ui-text-graphite': { body: P('fg') }, 'ui-text-brand-slate': { body: P('fg') }, 'ui-edge-graphite': { body: P('band-hi') }, 'ui-bar': { body: P('hint') },
  'rgb-surface': { body: 'var(--rgb-brand-graphite)' },
};
// مكوّنات مشتركة بألوان ثابتة في مصدرها (لوحة المختبر وأرضيات ورقة الحضور): تأخذ أسطح اللوحة الداكنة نفسها.
// وتعريفات --lb-* الاحتياطية للوحة المختبر (رمادي التلميح 3.4:1 على الداكن) تأخذ تلميح اللوحة وحالاتها
export const COMPONENTS = [
  // صفحة الكتاب ورق في الوضعين كما يراها قارئها، ولها ورقها الليلي من «شكل النص»: ألوانها ألوان الهوية لا المقلوبة
  ['.page.book.br, .br-pn', { 'color-scheme': 'light', '--brand-white': 'rgb(var(--rgb-brand-white))', '--brand-paper': 'rgb(var(--rgb-brand-paper))', '--brand-mist': 'rgb(var(--rgb-brand-mist))', '--brand-cream': 'rgb(var(--rgb-brand-gold-pale))',
    '--brand-graphite': 'rgb(var(--rgb-brand-graphite))', '--brand-ink': 'rgb(var(--rgb-brand-ink))', '--brand-ink-deep': 'rgb(var(--rgb-brand-ink))', '--brand-ink-text': 'rgb(var(--rgb-brand-graphite))',
    '--brand-muted': 'rgba(var(--rgb-brand-slate), .88)', '--brand-gold-deep': 'color-mix(in srgb, rgb(var(--rgb-brand-gold-mid)) 86%, rgb(var(--rgb-brand-ink)))',
    '--brand-line': 'rgba(var(--rgb-brand-graphite), .14)', '--brand-line-strong': 'rgba(var(--rgb-brand-graphite), .24)', '--brand-line-cool': 'rgba(var(--rgb-brand-graphite), .14)' }],
  ['.lb', { '--lb-muted': P('hint'), '--lb-mist': P('raised'), '--lb-ok': P('ok'), '--lb-bad': P('bad'), '--lb-warn': P('warn') }],
  ['.lb-trayzone, .lb-card, .lb-back', { background: P('surface') }],
  ['.lb-card.is-ok, .lb-cell.solved, .lb-heat td.diag', { background: P('ok-tint') }],
  ['.lb-card.is-half', { background: P('warn-tint') }],
  ['.lb-card.is-bad', { background: P('bad-tint') }],
  ['.lb-card.is-revealed', { background: P('raised') }],
  ['.lb-hintq, .lb-cell.over', { background: P('gold-tint') }],
  ['.ats-result, .ats-chip.ok, .ats-row.is-add label, .gss-row.is-changed .gss-line', { background: P('ok-tint') }],
  ['.ats-result.bad, .ats-chip.gone, .ats-row.is-remove label', { background: P('bad-tint') }],
  ['.ats-result.warn', { background: P('raised') }],
  // اسم العضو في بطاقة جدول التقدم: رابط بلون النص الأساسي وتسطيره، فتباينه على سطح البطاقة الداكن كالنص
  // الخط الزمني المشترك: أسطحه قيم ثابتة لا رموز. وخريطة الرحلة نصها رمز سطح فوق خلفية داكنة أصلًا
  ['.jt', { '--jt-surface': P('raised'), '--jt-soft': P('band'), '--jt-line': P('line-strong') }],
  ['.jm', { '--mist': P('fg') }],
  // حاويات تمرير الجداول (طبقة الهاتف): غطاء الحافة بلون سطحها فلا يظهر شريطان على الحافتين، وظل الحافة ضوء خافت يُرى على الداكن
  [['table-wrap', 'la-tscroll', 'la-table-wrap', 'ag-scroll', 'gd-table-wrap', 'mp-table-wrap', 'sd-table', 'today-pulse-wrap'].map((c) => `.dash-body .${c}`).join(', '), {
    'background-color': P('surface'),
    'background-image': 'linear-gradient(to left, var(--adm-dk-surface) 30%, rgba(var(--rgb-brand-graphite), 0)), linear-gradient(to right, var(--adm-dk-surface) 30%, rgba(var(--rgb-brand-graphite), 0)), radial-gradient(farthest-side at 0 50%, rgba(var(--rgb-brand-mist), .16), rgba(var(--rgb-brand-mist), 0)), radial-gradient(farthest-side at 100% 50%, rgba(var(--rgb-brand-mist), .16), rgba(var(--rgb-brand-mist), 0))',
  }],
  // شريط المراجعة وقاعه جرافيت في الوضعين: الرجوع وعدد المتأخر ورسالة الخطأ بلون مقروء فوقه
  ['.rvw-back', { color: P('hint') }],
  ['.rvw-queue em, .rvw-foot .rvw-err', { color: 'var(--brand-gold-pale)' }],
];
const scoped = (sel) => sel.split(',').map((x) => `${SCOPE} ${x.trim()}`).join(',\n    ');

// ثلاثيات الشفافية الفاتحة لا تُعاد على <body>، فاستعمالها خلفيةً بغير رمز الدور مرفوض
const RGB_BG = { 'rgb-brand-white': 'rgb-surface', 'rgb-brand-off-white': 'rgb-surface', 'rgb-brand-paper': 'rgb-surface', 'rgb-brand-mist': 'rgb-surface' };

export const roleOf = (prop) => {
  if (/^--/.test(prop)) return 'var';
  if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color|text-emphasis-color|column-rule-color)$/.test(prop)) return 'fg';
  if (/^background/.test(prop)) return 'bg';
  if (/^(border|outline)/.test(prop)) return 'line';
  return 'other';
};

// ما في الكتلة الداكنة نفسها مكتوب لها، فلا يُفحص
const inDark = (n) => { for (let p = n.parent; p; p = p.parent) if (p.type === 'atrule' && p.params === DARK_MQ) return true; return false; };

// استعمال رمز بدور لا تصلح له قيمته الداكنة: «ملف:سطر خاصية: الرمز ← رمز الدور البديل»
export function conflicts() {
  const out = [];
  for (const f of SOURCES) {
    postcss.parse(readFileSync(ROOT + f, 'utf8')).walkDecls((d) => {
      const role = roleOf(d.prop);
      if (role === 'var' || role === 'other' || inDark(d)) return;
      // نقطة تدرّج شفافة كليًا (rgba(var(--rgb-…), 0)) لا لون لها، فلا دور لها
      const v = d.value.replace(/rgba\(var\(--[a-z0-9-]+\),\s*0\)/g, 'transparent');
      for (const [, t] of v.matchAll(/var\(--([a-z0-9-]+)/g)) {
        const alt = MAP[t]?.use?.[role] || (role === 'bg' && RGB_BG[t]);
        if (alt) out.push(`${f}:${d.source.start.line} ${d.prop}: --${t} ← --${alt}`);
      }
    });
  }
  return out;
}

// رموز الدور كلها: ما لم يُذكر منها في MAP يبقى بقيمته الفاتحة عمدًا، فلا يُحسب اسمًا مستعارًا
export const ROLE_TOKENS = new Set([...Object.values(MAP).flatMap((e) => Object.values(e.use || {})), ...Object.values(RGB_BG)]);

// أسماء مستعارة على :root في CSS اللوحة (--c-read: var(--st-ok) مثلًا) تُحسب على <html>، فتُعاد على <body> بقيمة رموزها هناك
function aliases() {
  const out = {};
  const sub = (v) => v.replace(/var\(--([a-z0-9-]+)\)/g, (m, t) => MAP[t]?.body || m);
  for (const f of SOURCES) {
    postcss.parse(readFileSync(ROOT + f, 'utf8')).walkRules((r) => {
      if (r.parent.type !== 'root' || !r.selectors.every((s) => s.trim() === ':root')) return;
      r.walkDecls(/^--/, (d) => {
        const t = d.prop.slice(2);
        if (MAP[t] || ROLE_TOKENS.has(t) || !/var\(--/.test(d.value)) return;
        const v = sub(d.value);
        if (v !== d.value) out[t] = v;
      });
    });
  }
  return out;
}

export function buildBlock() {
  const vars = [...Object.entries(MAP).filter(([, e]) => e.body).map(([t, e]) => [t, e.body]), ...Object.entries(aliases())];
  return [
    BEGIN,
    '  /* الوضع الداكن (البند 3): حين يفضّل النظام الداكن، تحت العلم وعرض الهاتف وحدهما. اللوحة من ألوان الهوية والحالات،',
    '     والتلميح بتباين 4.5:1 على الأقل فوق كل أسطحها (يفحصه mobile-ui-dark.test.js) */',
    `  @media ${DARK_MQ} {`,
    `    ${SCOPE} {`,
    ...Object.entries(PALETTE).map(([k, v]) => `      --adm-dk-${k}: ${v};`),
    '    }',
    `    ${SCOPE} body {`,
    '      color-scheme: dark;',
    `      background: ${P('page')};`,
    `      color: ${P('fg')};`,
    ...vars.map(([t, v]) => `      --${t}: ${v};`),
    '    }',
    ...COMPONENTS.map(([sel, d]) => `    ${scoped(sel)} { ${Object.entries(d).map(([k, v]) => `${k}: ${v};`).join(' ')} }`),
    '  }',
    END,
  ].join('\n');
}

export function render(css) {
  const block = buildBlock();
  const a = css.indexOf(BEGIN);
  if (a >= 0) return css.slice(0, a) + block + css.slice(css.indexOf(END) + END.length);
  const close = css.lastIndexOf('}');
  return `${css.slice(0, close)}\n${block}\n${css.slice(close)}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bad = conflicts();
  if (bad.length) { console.error(`رمز بدور لا تصلح له قيمته الداكنة، استعمل رمز الدور:\n${bad.join('\n')}`); process.exit(1); }
  const cur = readFileSync(ROOT + TARGET, 'utf8');
  const next = render(cur);
  if (process.argv.includes('--check')) {
    if (cur !== next) { console.error(`${TARGET}: كتلة الوضع الداكن لا تطابق المصدر: node scripts/brand/admin-phone-dark.mjs`); process.exit(1); }
    console.log('كتلة الوضع الداكن مطابقة');
  } else {
    writeFileSync(ROOT + TARGET, next);
    console.log(`كُتبت كتلة الوضع الداكن في ${TARGET}`);
  }
}
