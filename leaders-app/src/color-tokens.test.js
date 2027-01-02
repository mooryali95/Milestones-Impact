// حارس توحيد الألوان (البند 8 في الجاهزية): لا لون حرفي (hex أو rgb/rgba بأرقام) في admin-app وleaders-app
// خارج ملفات الرموز. الألوان من brand.css وstatus.css وui-tokens.css، والشفافية بثلاثية: rgba(var(--rgb-brand-gold), .2).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/js/brand.js';

const ROOT = join(__dirname, '../..');
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  if (/node_modules|\/public\/|\.test\.|\.spec\./.test(p)) return [];
  return statSync(p).isDirectory() ? walk(p) : /\.(css|[jt]sx?|html)$/.test(p) ? [p] : [];
});
// الاستثناءات المعللة: ملف ومعه سبب، ولا يُضاف ملف بلا سبب
const ALLOW = {
  'admin-app/src/screens/OrgForm.jsx': 'ألوان هوية تختارها الجهة: بيانات تُحفظ قيمتها لا ألوان واجهة',
  'leaders-app/src/GoogleButton.jsx': 'ألوان شعار Google الرسمية بشروط علامته',
  'leaders-app/src/eco-frame.js': 'إطار العبور يُرسم في تبويب جديد بلا أنماط التطبيق ورموزه، ونصه نص الأدوات حرفًا بحرف (يفحصه eco-cross.test.js)',
  'admin-app/index.html': 'meta theme-color يقرؤه المتصفح قبل تحميل أي CSS ولا يقبل var()',
  'leaders-app/index.html': 'meta theme-color يقرؤه المتصفح قبل تحميل أي CSS ولا يقبل var()',
};
// ثلاثيات --rgb-<hex> القديمة قائمة مغلقة: لا يضاف إليها، والجديد يسمى بدوره (--rgb-<دور> أو --ui-<دور>)
const LEGACY_RGB = ['000000', '061e2c', '0a1419', '0a2a3d', '0a3c50', '14495e', '2e6b8a', '2ecc71', '3c8d5a', '4a7a3a', '8b6914', 'a82828', 'b26b00', 'c8a45c', 'c9963c', 'c9a227', 'f2ebd9', 'f4eee2'];
// مقاسات الخط والمسافات والحواف الحرفية: لا مقياس معتمد بعد، فالتقريب إليه تغيير بصري يحتاج مرورًا باللقطات.
// هذا سقف لا يزيد: كل مقاس جديد يأخذ رمزًا قائمًا (--radius مثلًا)، ومن خفّض العدد خفّض السقف.
// eco.css: 63 ثم 67 مع لوحة الأدوات بمواصفة الأدوات (مقاساتها مقاسات كتلة eco-hub في SSPDF حرفًا، وبطاقات الأدوات القديمة أزيلت)
// ثم 74 مع رابط «كل المنصات» أسفل اللوحة (سطراه مقاسات كتلة eco-hub في SSPDF والمخطِّط حرفًا)
// ثم 69 مع ترتيب الهاتف (الأدوات أولًا): مسافتان تعيدان إيقاع الصفحة بعد أن انحلّ عمود الترحيب في شبكتها
// ثم 68 مع شبكة المعيّنات (قرار المالك 2026-12-03): أنماط الصفوف القديمة أزيلت
// ثم 72 مع سطر «داخل بحساب» في لوحة الأدوات (قرار المالك 2026-12-06): مقاساته مقاسات SSPDF حرفًا
// styles.css 1535 ثم 958 (بعد «ماذا تعني هذه الحالات؟») وspine.css 61 ثم 42 (المرحلة 4 من تقرير خبراء الوثيقة): مقاسات الخط والحواف رموز scale-tokens.css، ويمنع عودتها scale-tokens.test.js
// sprint.css (رئيسية رحلة السبرنتات) وsprint-board.css (لوحتها في الإدارة): 0، فمقاساتهما رموز
// mobile-ui.css (طبقة الهاتف التجريبية تحت العلم): 0، فقواعدها بالرموز القائمة وحدها
// book-reader.css: 29، كلها بوحدة em داخل متن الباب، فتكبر وتصغر مع حجم النص الذي يختاره القارئ
const SIZE_CEILING = {
  'admin-app/src/admin.css': 506, 'admin-app/src/admin-home.css': 0, 'admin-app/src/login.css': 0, 'admin-app/src/daily.css': 0, 'admin-app/src/dialogs.css': 0, 'admin-app/src/doc-settings.css': 0, 'shared/master-book/open-book.css': 0, 'admin-app/src/expert-match.css': 0, 'admin-app/src/katon.css': 0, 'admin-app/src/mail-gallery.css': 0, 'admin-app/src/level-card.css': 0, 'admin-app/src/progress-table.css': 0, 'admin-app/src/stuck.css': 0, 'admin-app/src/admin-side.css': 0, 'admin-app/src/people.css': 0, 'admin-app/src/cap-detail.css': 0, 'admin-app/src/calm.css': 0, 'admin-app/src/build-demo.css': 0, 'admin-app/src/stage.css': 0, 'admin-app/src/contacts.css': 0, 'admin-app/src/payments.css': 0, 'admin-app/src/caps.css': 0, 'admin-app/src/experts.css': 0, 'admin-app/src/programs.css': 0, 'admin-app/src/cohort-page.css': 0, 'admin-app/src/program-journey.css': 0, 'admin-app/src/cohort-setup.css': 0, 'admin-app/src/cohort-team.css': 0, 'admin-app/src/sessions-page.css': 0, 'admin-app/src/certs.css': 0, 'admin-app/src/impact.css': 0, 'admin-app/src/insight.css': 0, 'admin-app/src/mail.css': 0, 'admin-app/src/orgs.css': 0, 'admin-app/src/notify-rules.css': 0, 'admin-app/src/org-sponsor.css': 0, 'admin-app/src/impact-rules.css': 0, 'admin-app/src/tracks.css': 0, 'admin-app/src/content-bank.css': 0, 'admin-app/src/questions.css': 0, 'admin-app/src/levels.css': 0, 'admin-app/src/library.css': 0, 'admin-app/src/ai-nav.css': 0, 'admin-app/src/square-switch.css': 0, 'admin-app/src/agent-stage.css': 0, 'admin-app/src/guidance-stage.css': 0, 'admin-app/src/lab-stage.css': 0, 'admin-app/src/health.css': 0, 'admin-app/src/settings.css': 0, 'admin-app/src/people-stage.css': 0, 'admin-app/src/person-stage.css': 0, 'admin-app/src/follow-up.css': 0, 'admin-app/src/agent-admin.css': 17, 'admin-app/src/cohort-editor.css': 67, 'admin-app/src/cohort-journey.css': 6, 'admin-app/src/days-grid.css': 22, 'admin-app/src/ecosystem.css': 33, 'admin-app/src/leaders-admin.css': 937, 'admin-app/src/review-stage.css': 0, 'admin-app/src/past-returns.css': 0, 'admin-app/src/mobile-ui.css': 0, 'admin-app/src/ops-health.css': 64, 'admin-app/src/sprint-board.css': 0, 'admin-app/src/help-choose.css': 0, 'admin-app/src/level-proofs.css': 0, 'admin-app/src/sprint-guide.css': 0, 'admin-app/src/f360-stage.css': 0, 'admin-app/src/hall-stage.css': 0,
  'leaders-app/src/agreed-step.css': 0, 'leaders-app/src/attendance-hold.css': 0, 'leaders-app/src/book-copy.css': 0, 'leaders-app/src/book-notes.css': 0, 'leaders-app/src/book-reader.css': 29, 'leaders-app/src/calm.css': 0, 'leaders-app/src/link-pages.css': 0, 'leaders-app/src/reading.css': 0, 'leaders-app/src/entry.css': 0, 'leaders-app/src/eco.css': 74, 'leaders-app/src/hall-room.css': 0, 'leaders-app/src/org-view.css': 0, 'leaders-app/src/signin.css': 0, 'leaders-app/src/spine.css': 42, 'leaders-app/src/sprint.css': 0, 'leaders-app/src/styles.css': 908, 'leaders-app/src/xp-stage.css': 13,
};
const SIZE = /(?:^|[;{\s])(font-size|border-radius|padding(?:-[a-z-]+)?|margin(?:-[a-z-]+)?|gap|row-gap|column-gap)\s*:[^;{}]*?\d*\.?\d+(px|rem|em)\b/g;
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
// في CSS: القيم وحدها (#id في المحدد ليس لونًا)، وروابط data: مرمزة لا تُفحص
const values = (s) => (s.match(/:[^;{}]*/g) || []).map((v) => v.replace(/url\([^)]*\)/g, '')).join('\n');
const LITERAL = /(^|[\s,(:'"])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\(\s*[\d.]|hsla?\(/i;
// الألوان المسماة في قيم CSS (white-space وoff-white ليست ألوانًا)
const NAMED = /(^|[\s,(:])(white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|silver|navy)(?=[\s,);!]|$)/i;
const isLiteral = (l, css) => LITERAL.test(l) || (css && NAMED.test(l));

describe('توحيد الألوان في التطبيقين', () => {
  const files = ['admin-app/src', 'leaders-app/src'].flatMap((d) => walk(join(ROOT, d))).concat(['admin-app/index.html', 'leaders-app/index.html', 'shared/master-book/open-book.css'].map((f) => join(ROOT, f))).map((p) => p.slice(ROOT.length + 1));
  it('لا لون حرفي خارج ملفات الرموز', () => {
    const bad = files.filter((p) => !ALLOW[p]).flatMap((p) => {
      const s = strip(readFileSync(join(ROOT, p), 'utf8'));
      const css = p.endsWith('.css');
      return (css ? values(s) : s).split('\n').filter((l) => isLiteral(l, css)).map((l) => `${p}: ${l.trim().slice(0, 120)}`);
    });
    expect(bad).toEqual([]);
  });
  it('كل رمز مستعمل معرَّف، وثلاثيات brand-* تطابق ألوان الهوية', () => {
    const tokens = ['shared/css/brand.css', 'shared/css/status.css', 'shared/css/ui-tokens.css'].map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n');
    const ui = readFileSync(join(ROOT, 'shared/css/ui-tokens.css'), 'utf8');
    for (const m of ui.matchAll(/--rgb-brand-([a-z-]+):\s*(\d+), (\d+), (\d+);/g)) {
      const hex = '#' + [m[2], m[3], m[4]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
      expect(BRAND[m[1]]?.toUpperCase(), m[1]).toBe(hex);
    }
    const status = readFileSync(join(ROOT, 'shared/css/status.css'), 'utf8');
    const hexOf = (a) => [a[0], a[1], a[2]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
    for (const m of ui.matchAll(/--rgb-st-([a-z-]+):\s*(\d+), (\d+), (\d+);/g)) {
      expect(status.match(new RegExp(`--st-${m[1]}:\\s*#([0-9a-fA-F]{6});`))?.[1].toLowerCase(), `st-${m[1]}`).toBe(hexOf(m.slice(2)));
    }
    const hexNamed = [...ui.matchAll(/--rgb-([0-9a-f]{6}):\s*(\d+), (\d+), (\d+);/g)];
    for (const m of hexNamed) expect(hexOf(m.slice(2)), `rgb-${m[1]}`).toBe(m[1]);
    expect(hexNamed.map((m) => m[1]).sort()).toEqual([...LEGACY_RGB].sort());
    expect(ui.match(/--ui-[0-9a-fA-F]{3,8}:/g), 'رموز --ui-* تسمى بدورها لا بقيمتها').toBeNull();
    const used = new Set(files.flatMap((p) => [...readFileSync(join(ROOT, p), 'utf8').matchAll(/var\(--((?:ui|rgb)-[a-z0-9-]+)\)/g)].map((m) => m[1])));
    for (const t of used) expect(tokens, t).toContain(`--${t}:`);
  });
  it('مقاسات الخط والمسافات والحواف الحرفية لا تزيد عن سقفها', () => {
    const css = files.filter((p) => p.endsWith('.css'));
    expect(css.sort()).toEqual(Object.keys(SIZE_CEILING).sort());
    for (const p of css) {
      const n = (readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(SIZE) || []).length;
      expect(n, p).toBeLessThanOrEqual(SIZE_CEILING[p]);
    }
  });
  it('الحارس يلتقط كل صيغ اللون الحرفي', () => {
    for (const l of ['color: #fff8', 'color: hsl(10, 20%, 30%)', 'color: rgb(.5 0 0)', 'background: white', 'border: 1px solid black;'])
      expect(isLiteral(l, true), l).toBe(true);
    for (const l of ['white-space: nowrap', 'color: var(--off-white)'])
      expect(isLiteral(l, true), l).toBe(false);
  });
});
