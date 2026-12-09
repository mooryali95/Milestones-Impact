// مظهر بوابة الخبير بما يختاره المستخدم (شرط المالك 2026-12-09 مع تصور لوحة الخبير، المرحلة 2):
// «فاتح» افتراضيًا و«داكن» و«حسب الجهاز»، محفوظ في المتصفح، مطبَّق قبل أول رسم بسكربت من الأصل نفسه، وتباين السمتين مقيس.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/js/brand.js';
import { XP_THEME_AR } from '../../supabase/functions/leaders-api/labels.js';
import { applyTheme, clearTheme, resolveTheme, saveTheme, savedTheme, SCHEME, THEME_KEY, THEME_PATH, THEME_PREFS } from './xp-theme.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const html = read('../index.html');
const boot = read('../public/theme-boot.js');
const css = read('./styles.css');
const src = read('./screens/ExpertPortal.jsx');

const memStore = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
// مستند صغير يكفي لما تكتبه الدوال: سمة الجذر ووسم color-scheme
function fakeDoc(scheme = 'only light') {
  const attrs = new Map();
  const meta = { content: scheme, setAttribute: (k, v) => { if (k === 'content') meta.content = v; } };
  return {
    attrs, meta,
    documentElement: { setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), getAttribute: (k) => attrs.get(k) ?? null },
    querySelector: (q) => (q === 'meta[name="color-scheme"]' ? meta : null),
  };
}
// يشغّل سكربت الإقلاع كما يشغّله المتصفح، بمسار وتخزين وتفضيل جهاز معطاة
function runBoot({ path = '/x', saved = null, dark = false, storage = null } = {}) {
  const doc = fakeDoc();
  const store = storage || { getItem: (k) => (k === THEME_KEY ? saved : null) };
  vm.runInNewContext(boot, { location: { pathname: path }, localStorage: store, document: doc, window: { matchMedia: () => ({ matches: dark }) }, matchMedia: () => ({ matches: dark }) });
  return { theme: doc.attrs.get('data-theme') ?? null, scheme: doc.meta.content };
}

// تباين WCAG من قيم الهوية نفسها (shared/js/brand.js)
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const darkBlock = css.match(/:root\[data-theme="dark"\] \{([^}]*)\}/)?.[1] || '';
// قيمة متغير في كتلة السمة الداكنة إلى لون هوية: var(--brand-<اسم>) ← BRAND[<اسم>]
const darkVar = (name) => { const m = darkBlock.match(new RegExp(`--${name}: var\\(--brand-([a-z-]+)\\)`)); return m ? BRAND[m[1]] : undefined; };

describe('تفضيل المظهر: ثلاثة خيارات، محفوظ في المتصفح، والفاتح افتراضي', () => {
  it('الخيارات ونصوصها من labels.js', () => {
    expect(THEME_PREFS).toEqual(['light', 'dark', 'system']);
    expect(XP_THEME_AR).toMatchObject({ label: 'المظهر', light: 'فاتح', dark: 'داكن', system: 'حسب الجهاز' });
    // مجموعة اختيار حقيقية بمفاتيح الأسهم ومحطة Tab واحدة، في قائمة الحساب
    expect(src).toContain('role="radiogroup" aria-label={XP_THEME_AR.label}');
    expect(src).toContain('tabIndex={rovingTab(values, value, k)}');
    expect(src).toContain('<ThemeSwitch value={theme} onChange={onTheme} />');
  });
  it('يُحفظ ويُقرأ، والقيمة الغريبة تُهمل، والتخزين المحجوب لا يُسقط شيئًا', () => {
    const s = memStore();
    expect(savedTheme(s)).toBeNull();
    for (const v of THEME_PREFS) { saveTheme(v, s); expect(savedTheme(s)).toBe(v); }
    saveTheme('purple', s);
    expect(savedTheme(s)).toBe('system');
    s.m.set(THEME_KEY, 'neon');
    expect(savedTheme(s)).toBeNull();
    expect(savedTheme(broken)).toBeNull();
    expect(() => saveTheme('dark', broken)).not.toThrow();
    expect(savedTheme(null)).toBeNull();
  });
  it('«حسب الجهاز» يتبع إعداد الجهاز، والفاتح افتراضي لما سواه', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme(null, true)).toBe('light');
    expect(read('./xp-theme.js')).toContain("mq?.addEventListener?.('change', on)");
  });
  it('التطبيق على الجذر ووسم color-scheme، والرفع عند إغلاق البوابة يعيد الفاتح بلا تعتيم', () => {
    const d = fakeDoc();
    applyTheme('dark', d);
    expect([d.attrs.get('data-theme'), d.meta.content]).toEqual(['dark', 'dark']);
    applyTheme('light', d);
    expect([d.attrs.get('data-theme'), d.meta.content]).toEqual(['light', 'only light']);
    applyTheme('dark', d);
    clearTheme(d);
    expect([d.attrs.has('data-theme'), d.meta.content]).toEqual([false, 'only light']);
    expect(SCHEME).toEqual({ light: 'only light', dark: 'dark' });
    expect(() => applyTheme('dark', null)).not.toThrow();
  });
});

describe('سكربت الإقلاع قبل أول رسم (لا وميض، ولا سكربت مضمّن يخالف CSP)', () => {
  it('ملف من الأصل نفسه في رأس الصفحة، قبل الأنماط والتطبيق، ولا سكربت مضمّن', () => {
    const head = html.slice(0, html.indexOf('</head>'));
    const at = head.indexOf('<script src="/theme-boot.js"></script>');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(head.indexOf('<link rel="stylesheet"'));
    expect(at).toBeLessThan(html.indexOf('src="/src/main.jsx"'));
    // كل <script> في الصفحة له src: سياسة المحتوى (script-src 'self') تحجب المضمّن
    for (const tag of html.match(/<script\b[^>]*>/g) || []) expect(tag, tag).toMatch(/\ssrc="/);
  });
  it('يطابق المرجع: المفتاح والمسار والقيم', () => {
    expect(boot).toContain(`'${THEME_KEY}'`);
    expect(boot).toContain(THEME_PATH.source.replace(/\\\//g, '\\/'));
    expect(boot).toContain("'only light'");
  });
  it('يطبّق المحفوظ على مسارات البوابة وحدها، ويتبع الجهاز في «حسب الجهاز»، ويبقى فاتحًا عند أي تعذّر', () => {
    expect(runBoot({ saved: 'dark' })).toEqual({ theme: 'dark', scheme: 'dark' });
    expect(runBoot({ path: '/x/p/abc', saved: 'dark' })).toEqual({ theme: 'dark', scheme: 'dark' });
    expect(runBoot({ saved: 'system', dark: true })).toEqual({ theme: 'dark', scheme: 'dark' });
    expect(runBoot({ saved: 'system', dark: false })).toEqual({ theme: 'light', scheme: 'only light' });
    expect(runBoot({ saved: null, dark: true })).toEqual({ theme: 'light', scheme: 'only light' });
    expect(runBoot({ storage: broken })).toEqual({ theme: 'light', scheme: 'only light' });
    // رحلة المشارك وغيرها لا تُمس
    for (const path of ['/', '/p', '/xyz', '/expert']) expect(runBoot({ path, saved: 'dark' })).toEqual({ theme: null, scheme: 'only light' });
  });
});

describe('وسم color-scheme: لا تعتيم قسري، والداكن معلن حين يُختار', () => {
  it('الوسم والجذر «only light» افتراضيًا، والسمة الداكنة «dark»', () => {
    expect(html).toContain('<meta name="color-scheme" content="only light" />');
    expect(css).toMatch(/:root \{[^}]*color-scheme: only light;/);
    expect(darkBlock).toContain('color-scheme: dark;');
  });
  it('السمة الداكنة من رموز الهوية وحدها: خلفية حبر وسطوح جرافيت ونص ضبابي ولكنة نحاسية', () => {
    expect(darkVar('bg')).toBe(BRAND.ink);
    expect(darkVar('surface')).toBe(BRAND.graphite);
    expect(darkVar('fg')).toBe(BRAND.mist);
    expect(darkVar('muted')).toBe(BRAND['mist-dark']);
    expect(darkVar('accent')).toBe(BRAND.copper);
    expect(darkVar('gold-text')).toBe(BRAND['gold-light']);
    // كل قواعدها مقيدة بالجذر: لا تمس عنصرًا آخر يحمل data-theme (بوابة المنظومة EcoGate)
    const rules = css.match(/^[^\n{]*data-theme="dark"[^\n{]*\{/gm) || [];
    expect(rules.length).toBeGreaterThan(5);
    for (const r of rules) for (const sel of r.replace('{', '').split(',')) expect(sel.trim(), sel).toMatch(/^:root\[data-theme="dark"\]/);
  });
});

describe('التباين AA (4.5:1) للأزواج الرئيسية في السمتين', () => {
  const AA = 4.5;
  const pairs = {
    'داكن: النص على الخلفية': [darkVar('fg'), darkVar('bg')],
    'داكن: النص على السطح': [darkVar('fg'), darkVar('surface')],
    'داكن: الثانوي على السطح': [darkVar('muted'), darkVar('surface')],
    'داكن: الثانوي على الخلفية': [darkVar('muted'), darkVar('bg')],
    'داكن: الروابط النحاسية على السطح': [BRAND.copper, darkVar('surface')],
    'داكن: نص الزر على النحاس': [BRAND.ink, BRAND.copper],
    'داكن: النص الذهبي على السطح': [darkVar('gold-text'), darkVar('surface')],
    'داكن: شارة ذهبية': [BRAND['gold-deep'], BRAND.cream],
    'رأس «يومك»: الرقم على الجرافيت': [BRAND.white, BRAND.graphite],
    'رأس «يومك»: التسمية على الجرافيت': [BRAND['mist-dark'], BRAND.graphite],
    'رأس «يومك»: المتأخر على الجرافيت': [BRAND['gold-light'], BRAND.graphite],
    'فاتح: النص على السطح': [BRAND.graphite, BRAND.white],
    'فاتح: الثانوي على الخلفية': [BRAND.muted, BRAND.bg],
    'فاتح: النص الذهبي على السطح': [BRAND['gold-deep'], BRAND.white],
    'فاتح: الخيار المختار في المبدّل': [BRAND.ink, BRAND.copper],
  };
  for (const [name, [fg, bg]] of Object.entries(pairs)) {
    it(name, () => {
      expect(fg, name).toMatch(/^#[0-9A-F]{6}$/i);
      expect(bg, name).toMatch(/^#[0-9A-F]{6}$/i);
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(AA);
    });
  }
});

describe('الداكن لا يترك نصًّا فاتحًا فوق سطح فاتح في شاشات /x', () => {
  const css = read('./styles.css');
  it('رابط التذييل وأسطح ملف المشارك (ما ينتظرك وإجابات الأقران) تُعاد بالداكن', () => {
    expect(css).toMatch(/:root\[data-theme="dark"\] \.foot a \{ color: var\(--brand-copper\); \}/);
    for (const sel of ['.xf-needs', '.xf-answer', '.xf-nudge-text', '.pr-answer']) expect(css, sel).toContain(`:root[data-theme="dark"] ${sel}`);
  });
});
