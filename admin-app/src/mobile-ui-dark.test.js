// @vitest-environment node
// الوضع الداكن لطبقة الهاتف (البند 3): الكتلة مولّدة من scripts/brand/admin-phone-dark.mjs ومطابقة له، ومقيدة بالعلم وعرض الهاتف
// وتفضيل النظام الداكن معًا، ولا رمز يُستعمل بدور تختلف قيمته الداكنة فيه، ورموز الدور بقيمة أصلها نفسها فلا يتغير الحاسوب ولا الوضع الفاتح،
// والتلميح والنص بتباين 4.5:1 على الأقل فوق كل أسطح اللوحة الداكنة.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { BEGIN, COMPONENTS, DARK_MQ, MAP, PALETTE, ROLE_TOKENS, SCOPE, conflicts, render } from '../../scripts/brand/admin-phone-dark.mjs';

const ROOT = join(__dirname, '../..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const css = read('admin-app/src/mobile-ui.css');

// قيم الهوية والحالات كما في مصدرها الواحد
const BASE = {};
for (const f of ['shared/css/brand.css', 'shared/css/status.css']) for (const [, k, v] of read(f).matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) BASE[k] ??= v;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => `#${c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
// قيمة رمز اللوحة: var(--x) أو color-mix(in srgb, var(--a) p%, var(--b)) بفضاء srgb كما يحسبه المتصفح
function resolve(v) {
  let m = /^var\(--([a-z0-9-]+)\)$/.exec(v);
  if (m) return BASE[m[1]];
  m = /^color-mix\(in srgb, var\(--([a-z0-9-]+)\) (\d+)%, var\(--([a-z0-9-]+)\)\)$/.exec(v);
  if (m) { const a = hex(BASE[m[1]]); const b = hex(BASE[m[3]]); const p = m[2] / 100; return toHex(a.map((x, i) => x * p + b[i] * (1 - p))); }
  return null;
}
const lum = (h) => { const c = hex(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const C = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [k, resolve(v)]));

describe('الوضع الداكن لطبقة الهاتف', () => {
  it('الكتلة المودعة مطابقة للمولّد، ولا رمز بدور لا تصلح له قيمته الداكنة', () => {
    expect(css.includes(BEGIN)).toBe(true);
    expect(render(css)).toBe(css);
    expect(conflicts()).toEqual([]);
  });

  it('داخل عرض الهاتف ثم تفضيل الداكن، وكل محدد تحت العلم', () => {
    const dark = [];
    postcss.parse(css).walkAtRules('media', (a) => { if (a.params === DARK_MQ) dark.push(a); });
    expect(dark).toHaveLength(1);
    expect(dark[0].parent.type).toBe('atrule');
    expect(dark[0].parent.params.replace(/\s+/g, '')).toBe('(max-width:640px),(max-device-width:640px)');
    let n = 0;
    dark[0].walkRules((r) => r.selectors.map((s) => s.trim()).forEach((s) => { n++; expect(s === SCOPE || s.startsWith(`${SCOPE} `), s).toBe(true); }));
    expect(n).toBe(2 + COMPONENTS.reduce((t, [sel]) => t + sel.split(',').length, 0));
    // لا لون جديد: كل قيمة في اللوحة من ألوان الهوية والحالات
    // (والخطان الشفافان مزيج نص اللوحة بالشفافية)
    Object.entries(C).forEach(([k, v]) => {
      if (/^line(-strong)?$/.test(k)) expect(PALETTE[k], k).toMatch(/^color-mix\(in srgb, var\(--brand-mist\) \d+%, transparent\)$/);
      else expect(v, k).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });

  it('رموز الدور في الوضع الفاتح بقيمة أصلها نفسها، فلا يتغير الحاسوب', () => {
    const defs = {};
    for (const f of ['shared/css/ui-tokens.css', 'shared/css/status.css', 'admin-app/src/admin.css']) {
      postcss.parse(read(f)).walkRules((r) => {
        if (r.parent.type !== 'root' || r.selector.trim() !== ':root') return;
        r.walkDecls(/^--/, (d) => { (defs[d.prop.slice(2)] ??= []).push(d.value); });
      });
    }
    for (const t of ROLE_TOKENS) {
      expect(defs[t], t).toHaveLength(1);
      expect(defs[t][0], t).toMatch(/^var\(--[a-z0-9-]+\)$/);
    }
    // ورموز الدور المعرّفة في المصدر كلها معروفة للمولّد، فلا يفوته رمز
    expect(ROLE_TOKENS.size).toBeGreaterThan(20);
  });

  it('التلميح والنص بتباين 4.5:1 على الأقل فوق كل أسطح اللوحة الداكنة', () => {
    const surfaces = ['page', 'surface', 'raised', 'gold-tint', 'ok-tint', 'warn-tint', 'bad-tint'];
    for (const s of surfaces) {
      for (const t of ['hint', 'fg', 'fg-soft', 'accent']) expect(ratio(C[t], C[s]), `${t} على ${s}`).toBeGreaterThanOrEqual(4.5);
    }
    // نص الحالات فوق السطح والصفحة
    for (const s of ['page', 'surface']) for (const t of ['ok', 'warn', 'bad', 'info']) expect(ratio(C[t], C[s]), `${t} على ${s}`).toBeGreaterThanOrEqual(4.5);
    // النص الفاتح فوق الشريط الداكن (ترويسة اللوحة والأزرار الأساسية)
    for (const s of ['band', 'band-hi']) expect(ratio(C.fg, C[s]), `fg على ${s}`).toBeGreaterThanOrEqual(4.5);
  });

  it('كل رموز التلميح تأخذ تلميح اللوحة', () => {
    for (const t of ['ink-light', 'ink-muted', 'brand-muted', 'brand-muted-soft', 'ui-text-muted']) expect(MAP[t].body).toBe('var(--adm-dk-hint)');
    expect(css).toMatch(/--ink-light: var\(--adm-dk-hint\);/);
  });

  // الذهبي والنحاسي لا يتبدلان في الداكن، ولون النص يتبدل: رمز نص يُقلب فوق ذهبي مصمت يصير فاتحًا على فاتح (2.03)
  it('لا رمز نص يُقلب في الداكن فوق ذهبي مصمت', () => {
    const bad = [];
    for (const f of readdirSync(join(ROOT, 'admin-app/src')).filter((x) => x.endsWith('.css'))) postcss.parse(read(`admin-app/src/${f}`)).walkRules((r) => {
      let bg = '', color = '';
      r.each((d) => { if (/^background(-color)?$/.test(d.prop || '')) bg = d.value; if (d.prop === 'color') color = d.value; });
      if (/^var\(--(brand-copper|brand-gold|brand-gold-light|brand-gold-pale|gold)\)$/.test(bg) && /^var\(--(ui-text-graphite|brand-ink-text|ink|petrol-mid|petrol-deep)\)$/.test(color)) bad.push(`${f}: ${r.selector.slice(0, 80)}`);
    });
    expect(bad).toEqual([]);
  });
});
