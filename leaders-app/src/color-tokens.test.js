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
  return statSync(p).isDirectory() ? walk(p) : /\.(css|jsx?)$/.test(p) ? [p] : [];
});
// الاستثناءات المعللة: ملف ومعه سبب، ولا يُضاف ملف بلا سبب
const ALLOW = {
  'admin-app/src/screens/OrgForm.jsx': 'ألوان هوية تختارها الجهة: بيانات تُحفظ قيمتها لا ألوان واجهة',
  'leaders-app/src/GoogleButton.jsx': 'ألوان شعار Google الرسمية بشروط علامته',
  'leaders-app/src/screens/Handbook.jsx': 'رسم على canvas لا يقرأ متغيرات CSS، وألوانه مشتقة من BRAND في JS',
};
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
// في CSS: القيم وحدها (#id في المحدد ليس لونًا)، وروابط data: مرمزة لا تُفحص
const values = (s) => (s.match(/:[^;{}]*/g) || []).map((v) => v.replace(/url\([^)]*\)/g, '')).join('\n');
const LITERAL = /(^|[\s,(:'"])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|rgba?\(\s*\d/;

describe('توحيد الألوان في التطبيقين', () => {
  const files = ['admin-app/src', 'leaders-app/src'].flatMap((d) => walk(join(ROOT, d))).map((p) => p.slice(ROOT.length + 1));
  it('لا لون حرفي خارج ملفات الرموز', () => {
    const bad = files.filter((p) => !ALLOW[p]).flatMap((p) => {
      const s = strip(readFileSync(join(ROOT, p), 'utf8'));
      return (p.endsWith('.css') ? values(s) : s).split('\n').filter((l) => LITERAL.test(l)).map((l) => `${p}: ${l.trim().slice(0, 120)}`);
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
    const used = new Set(files.flatMap((p) => [...readFileSync(join(ROOT, p), 'utf8').matchAll(/var\(--((?:ui|rgb)-[a-z0-9-]+)\)/g)].map((m) => m[1])));
    for (const t of used) expect(tokens, t).toContain(`--${t}:`);
  });
});
