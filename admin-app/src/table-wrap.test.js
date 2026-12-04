// كل جدول في الإدارة داخل حاوية تمرير، فطبقة الهاتف تمرر الحاوية ويبقى الجدول جدولًا لقارئ الشاشة
// (لا display: block على الجدول نفسه). الحاوية: TableWrap المشتركة، أو .table-wrap، أو حاوية تمرير خاصة بشاشتها
// مسماة في mobile-ui.css. وجدول المصفوفة (.la-matrix) له تخطيطه الخاص في الطبقة.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';

const DIR = dirname(fileURLToPath(import.meta.url));
const OWN_SCROLL = ['table-wrap', 'la-table-wrap', 'ag-scroll', 'gd-table-wrap', 'eco-scroll', 'dg-scroll', 'mp-table-wrap', 'sd-table', 'today-pulse-wrap', 'la-import-table'];

function jsxFiles(d) {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsxFiles(join(d, e.name)) : /\.jsx$/.test(e.name) ? [join(d, e.name)] : []));
}
const tag = (el) => (el.openingElement.name.type === 'JSXIdentifier' ? el.openingElement.name.name : '');
const classes = (el) => {
  const a = el.openingElement.attributes.find((x) => x.name?.name === 'className');
  return a?.value?.type === 'StringLiteral' ? a.value.value.split(/\s+/) : [];
};

function unwrappedTables(src, file = '') {
  const ast = parse(src, { sourceType: 'module', plugins: ['jsx'] });
  const bad = [];
  (function visit(node, parent) {
    if (!node || typeof node.type !== 'string') return;
    let next = parent;
    if (node.type === 'JSXElement') {
      if (tag(node) === 'table' && !classes(node).includes('la-matrix')) {
        const ok = parent && (tag(parent) === 'TableWrap' || (tag(parent) === 'div' && classes(parent).some((c) => OWN_SCROLL.includes(c))));
        if (!ok) bad.push(`${file}:${node.loc.start.line}`);
      }
      next = node;
    }
    for (const k of Object.keys(node)) {
      if (k === 'loc') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((c) => visit(c, next));
      else if (v && typeof v === 'object' && v.type) visit(v, next);
    }
  })(ast.program, null);
  return bad;
}

describe('جداول الإدارة في حاويات تمرير', () => {
  it('كل جدول ابن مباشر لحاوية تمرير معروفة', () => {
    const bad = jsxFiles(DIR).flatMap((f) => {
      const src = readFileSync(f, 'utf8');
      return src.includes('<table') ? unwrappedTables(src, relative(DIR, f)) : [];
    });
    expect(bad).toEqual([]);
  });
  it('الحارس يلتقط الجدول بلا حاوية ويقبل الحاويات المعروفة', () => {
    expect(unwrappedTables('const a = <section><table /></section>;')).toEqual([':1']);
    expect(unwrappedTables('const a = <section>{x ? <><table /></> : null}</section>;')).toEqual([':1']);
    expect(unwrappedTables('const a = <TableWrap><table /></TableWrap>;')).toEqual([]);
    expect(unwrappedTables('const a = <div className="ag-scroll"><table /></div>;')).toEqual([]);
    expect(unwrappedTables('const a = <section><table className="la-matrix" /></section>;')).toEqual([]);
  });
  it('TableWrap بلا صندوق على الحاسوب، وطبقة الهاتف تمررها وتعرف كل حاوية خاصة', () => {
    expect(readFileSync(join(DIR, 'TableWrap.jsx'), 'utf8')).toContain('<div className="la-tscroll">{children}</div>');
    expect(readFileSync(join(DIR, 'admin.css'), 'utf8')).toContain('.la-tscroll { display: contents; }');
    const mobile = readFileSync(join(DIR, 'mobile-ui.css'), 'utf8');
    // والاحتياط العام دون 720 (.la-card table) يُبطَل تحت العلم لكل حاوية، سوى جداول البطاقات
    expect(mobile).toMatch(/\.dash-body :is\([^)]*\) > table:not\(\.la-matrix, \.la-cards\) \{ display: table; max-width: none; overflow: visible; \}/);
    for (const c of OWN_SCROLL.filter((x) => x !== 'table-wrap')) expect(mobile, c).toMatch(new RegExp(`\\.dash-body :is\\([^)]*\\.${c}[,)][^{]*\\{ max-width: 100%; overflow-x: auto; \\}`));
  });
});
