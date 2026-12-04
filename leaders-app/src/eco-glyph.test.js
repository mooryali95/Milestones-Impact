// رموز الأدوات (قرار المالك 2026-12-03): جدول واحد بالنص نفسه في القادة وSSPDF والمخطِّط، يُرسم داخل معيّن كل أداة في الشبكة.
// يحرس تطابقه هذا الاختبار ببصمة مثبتة هنا وفي المخطِّط (tests/eco.test.js هناك)، فأي تغيير في أحد المستودعين يُسقط الاختبارين.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { ECO_GLYPH, ECO_GLYPH_ANY, glyphPaths } from './eco.js';
import { ECO_GLYPH as TOOL_GLYPH, ECO_GLYPH_ANY as TOOL_ANY, ecoGlyph } from '../../SSPDF/src/lib/ecoHub.js';

// بصمة JSON.stringify([ECO_GLYPH, ECO_GLYPH_ANY])، وهي نفسها GLYPH_SHA في المخطِّط
const GLYPH_SHA = '50acf7dc1b9a9ff55968bd20d1d1ec58929b7bdf772090b043d50f86bf0735b2';
const sha = (g, any) => createHash('sha256').update(JSON.stringify([g, any])).digest('hex');
const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');

describe('رموز أدوات المنظومة: مصدر واحد في كل تطبيق، والنص نفسه في الثلاثة', () => {
  it('جدول القادة هو جدول SSPDF حرفًا بحرف، وبالبصمة المثبتة في المخطِّط', () => {
    expect(ECO_GLYPH).toEqual(TOOL_GLYPH);
    expect(ECO_GLYPH_ANY).toBe(TOOL_ANY);
    expect(Object.keys(ECO_GLYPH)).toEqual(['leaders', 'planner', 'sspdf', 'matrix']);
    expect(Object.keys(TOOL_GLYPH)).toEqual(['leaders', 'planner', 'sspdf', 'matrix']);
    expect(sha(ECO_GLYPH, ECO_GLYPH_ANY)).toBe(GLYPH_SHA);
    expect(sha(TOOL_GLYPH, TOOL_ANY)).toBe(GLYPH_SHA);
    // والمخطِّط متى وُجد مستودعه بجوار هذا: البصمة نفسها مثبتة في اختباره، وجدوله يحمل السطور نفسها
    const planner = join(process.cwd(), '../planner');
    if (existsSync(join(planner, 'src/ui/eco.js'))) {
      expect(readFileSync(join(planner, 'tests/eco.test.js'), 'utf8')).toContain(`const GLYPH_SHA = '${GLYPH_SHA}';`);
      const other = readFileSync(join(planner, 'src/ui/eco.js'), 'utf8');
      for (const [k, v] of Object.entries(ECO_GLYPH)) expect(other, k).toContain(`  ${k}: '${v}',`);
      expect(other).toContain(`export const ECO_GLYPH_ANY = '${ECO_GLYPH_ANY}';`);
    }
  });
  it('القيم مسارات SVG وحدها في إطار 24: لا وسم غير path ولا سمة غير سمات الرسم', () => {
    for (const v of [...Object.values(ECO_GLYPH), ECO_GLYPH_ANY]) {
      expect(v.replace(/<path [^<>]*\/>/g, '')).toBe('');
      for (const a of v.matchAll(/ ([a-z-]+)="([^"]*)"/g)) {
        expect(['d', 'fill', 'stroke', 'stroke-width']).toContain(a[1]);
        if (a[1] !== 'd') expect(['currentColor', 'none', '1.5']).toContain(a[2]);
        else expect(a[2]).toMatch(/^[MmLlHhVvZz0-9 .-]+$/);
      }
    }
  });
  it('القادة: المسارات سمات React جاهزة، ومفتاح لا يعرفه الجدول (ولو كان اسمًا موروثًا) يأخذ المعيّن البسيط', () => {
    expect(glyphPaths('planner')).toEqual([{ d: 'M4 7h9' }, { d: 'M9 12h11' }, { d: 'M6 17h7' }]);
    expect(glyphPaths('leaders')[1]).toEqual({ d: 'M12 3.2l2.3 2.3-2.3 2.3-2.3-2.3z', fill: 'currentColor', stroke: 'none' });
    expect(glyphPaths('sspdf')[4]).toEqual({ d: 'M6.5 4.4l1.8 1.8-1.8 1.8-1.8-1.8z', strokeWidth: '1.5' });
    expect(glyphPaths('matrix').length).toBe(4);
    for (const k of ['notes', 'constructor', '__proto__', undefined]) expect(glyphPaths(k)).toEqual([{ d: 'M12 6l6 6-6 6-6-6z' }]);
    // الرسم بمكوّن صغير من الثابت المحلي، بلا حقن نص
    const gate = read('leaders-app/src/EcoGate.jsx');
    expect(gate).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);
    expect(gate).toContain('{glyphPaths(k).map((a, i) => <path key={i} {...a} />)}');
    expect(gate).toContain('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">');
  });
  it('SSPDF: الرمز عناصر SVG حقيقية تُبنى من الثابت المحلي، للزينة وحدها، وبلا innerHTML', () => {
    const doc = new JSDOM('<!doctype html><body></body>').window.document;
    const svg = ecoGlyph(doc, 'sspdf');
    expect([svg.namespaceURI, svg.getAttribute('viewBox'), svg.getAttribute('fill'), svg.getAttribute('stroke'), svg.getAttribute('stroke-width'), svg.getAttribute('stroke-linecap'), svg.getAttribute('stroke-linejoin'), svg.getAttribute('aria-hidden')])
      .toEqual(['http://www.w3.org/2000/svg', '0 0 24 24', 'none', 'currentColor', '1.9', 'round', 'round', 'true']);
    expect([...svg.children].map((n) => [n.tagName, n.namespaceURI === svg.namespaceURI, n.getAttribute('d')])).toEqual(glyphPaths('sspdf').map((a) => ['path', true, a.d]));
    expect(svg.lastChild.getAttribute('stroke-width')).toBe('1.5');
    for (const k of ['notes', 'constructor']) expect([...ecoGlyph(doc, k).children].map((n) => n.getAttribute('d'))).toEqual(['M12 6l6 6-6 6-6-6z']);
    expect(read('SSPDF/src/lib/ecoHub.js')).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
  });
});
